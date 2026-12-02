import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateSixCharCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return new Response('Unauthorized', { status: 401 });

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const pepper = Deno.env.get('PAIR_INVITE_PEPPER') ?? 'onlyus-default-pepper';

  const admin = createClient(url, serviceKey);
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: authData } = await userClient.auth.getUser();
  const user = authData?.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const { data: existingMember } = await admin
    .from('couple_members')
    .select('couple_id')
    .eq('user_id', user.id)
    .maybeSingle();

  let coupleId = existingMember?.couple_id as string | undefined;
  if (!coupleId) {
    const { data: couple, error: cErr } = await admin.from('couples').insert({}).select('id').single();
    if (cErr || !couple) return new Response(cErr?.message ?? 'Failed to create couple', { status: 500 });
    coupleId = couple.id;
    await admin.from('couple_members').insert({ couple_id: coupleId, user_id: user.id });
  }

  const rawCode = generateSixCharCode();
  const code = `ONLYUS-${rawCode}`;
  const codeHash = await sha256Hex(`${code}:${pepper}`);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  await admin.from('pair_invites').insert({
    couple_id: coupleId,
    code_hash: codeHash,
    created_by: user.id,
    expires_at: expiresAt,
  });

  return Response.json({ couple_id: coupleId, code, expires_at: expiresAt });
});
