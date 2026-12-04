import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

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

  const body = (await req.json().catch(() => ({}))) as { code?: string; mode?: 'request' | 'direct' };
  const raw = (body.code ?? '').trim().toUpperCase().replace(/^ONLYUS-/, '');
  if (!/^[A-Z0-9]{6}$/.test(raw)) {
    return Response.json({ error: 'Invalid pairing code format' }, { status: 400, headers: CORS_HEADERS });
  }
  const normalized = `ONLYUS-${raw}`;

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const pepper = Deno.env.get('PAIR_INVITE_PEPPER') ?? 'onlyus-default-pepper';

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: authData } = await userClient.auth.getUser();
  const user = authData?.user;
  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401, headers: CORS_HEADERS });
  }

  const codeHash = await sha256Hex(`${normalized}:${pepper}`);

  if (body.mode === 'direct') {
    const { data: coupleId, error: rpcErr } = await userClient.rpc('join_couple', { p_hash: codeHash });
    if (rpcErr) {
      return Response.json({ error: rpcErr.message }, { status: 409, headers: CORS_HEADERS });
    }
    if (!coupleId) {
      return Response.json(
        { error: 'Invite code not found or expired — ask your partner to generate a new code.' },
        { status: 404, headers: CORS_HEADERS }
      );
    }
    return Response.json({ couple_id: coupleId, joined: true, status: 'connected' }, { headers: CORS_HEADERS });
  }

  const { data: reqRes, error: reqErr } = await userClient.rpc('request_pair_join', { p_hash: codeHash });
  if (reqErr) {
    return Response.json({ error: reqErr.message }, { status: 409, headers: CORS_HEADERS });
  }

  if (!reqRes?.ok) {
    const code = String(reqRes?.code ?? '');
    const status =
      code === 'RATE_LIMITED'
        ? 429
        : code === 'NOT_FOUND'
        ? 404
        : code === 'UNAUTHORIZED'
        ? 401
        : 409;
    return Response.json(
      { error: reqRes?.error ?? 'Could not verify invite code.' },
      { status, headers: CORS_HEADERS }
    );
  }

  return Response.json(
    {
      ok: true,
      joined: reqRes.status === 'connected',
      status: reqRes.status,
      request_id: reqRes.request_id,
      couple_id: reqRes.couple_id,
      conversation_id: reqRes.conversation_id,
      host_name: reqRes.host_name,
      host_avatar: reqRes.host_avatar,
      host_emoji: reqRes.host_emoji,
      code: normalized,
    },
    { headers: CORS_HEADERS }
  );
});
