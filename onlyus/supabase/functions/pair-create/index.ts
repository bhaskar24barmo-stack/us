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
  const pepper = Deno.env.get('PAIR_INVITE_PEPPER') ?? 'onlyus-default-pepper';

  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: authData } = await userClient.auth.getUser();
  const user = authData?.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const rawCode = generateSixCharCode();
  const code = `ONLYUS-${rawCode}`;
  const codeHash = await sha256Hex(`${code}:${pepper}`);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const { data: coupleId, error: rpcErr } = await userClient.rpc('create_couple', { p_hash: codeHash });
  if (rpcErr || !coupleId) {
    return new Response(rpcErr?.message ?? 'Failed to create couple', { status: 500 });
  }

  return Response.json({ couple_id: coupleId, code, expires_at: expiresAt });
});
