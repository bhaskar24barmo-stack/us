import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return new Response('Unauthorized', { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const raw = (body.code ?? '').trim().toUpperCase().replace(/^ONLYUS-/, '');
  if (!/^[A-Z0-9]{6}$/.test(raw)) {
    return Response.json({ error: 'Invalid pairing code format' }, { status: 400 });
  }
  const normalized = `ONLYUS-${raw}`;

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const pepper = Deno.env.get('PAIR_INVITE_PEPPER') ?? 'onlyus-default-pepper';

  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: authData } = await userClient.auth.getUser();
  const user = authData?.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const codeHash = await sha256Hex(`${normalized}:${pepper}`);
  const { data: coupleId, error: rpcErr } = await userClient.rpc('join_couple', { p_hash: codeHash });

  if (rpcErr) {
    return Response.json({ error: rpcErr.message }, { status: 409 });
  }
  if (!coupleId) {
    return Response.json({ error: 'Invalid, expired, or rate-limited pairing code' }, { status: 404 });
  }

  return Response.json({ couple_id: coupleId, joined: true });
});
