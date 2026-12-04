import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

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
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method Not Allowed' }, { status: 405, headers: CORS_HEADERS });
  }
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return Response.json({ error: 'Unauthorized' }, { status: 401, headers: CORS_HEADERS });
  }

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const pepper = Deno.env.get('PAIR_INVITE_PEPPER') ?? 'onlyus-default-pepper';

  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: authData } = await userClient.auth.getUser();
  const user = authData?.user;
  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401, headers: CORS_HEADERS });
  }

  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action === 'leave' && serviceKey) {
    const admin = createClient(url, serviceKey);
    const { data: membership } = await admin
      .from('couple_members')
      .select('couple_id')
      .eq('user_id', user.id)
      .maybeSingle();
    if (membership?.couple_id) {
      await admin
        .from('couple_members')
        .delete()
        .eq('couple_id', membership.couple_id)
        .eq('user_id', user.id);
      const { count } = await admin
        .from('couple_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('couple_id', membership.couple_id);
      if ((count ?? 0) === 0) {
        await admin.from('couples').delete().eq('id', membership.couple_id);
      }
    }
    return Response.json({ left: true }, { headers: CORS_HEADERS });
  }

  const rawCode = generateSixCharCode();
  const code = `ONLYUS-${rawCode}`;
  const codeHash = await sha256Hex(`${code}:${pepper}`);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const { data: coupleId, error: rpcErr } = await userClient.rpc('create_couple', { p_hash: codeHash });
  if (rpcErr || !coupleId) {
    return Response.json(
      { error: rpcErr?.message ?? 'Failed to create couple' },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  return Response.json({ couple_id: coupleId, code, expires_at: expiresAt }, { headers: CORS_HEADERS });
});
