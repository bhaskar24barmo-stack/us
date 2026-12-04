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

  const body = (await req.json().catch(() => ({}))) as {
    action?: 'create' | 'leave' | 'approve' | 'decline';
    request_id?: string;
  };

  if (body.action === 'leave') {
    const { error } = await userClient.rpc('leave_couple');
    if (error) {
      return Response.json({ error: error.message }, { status: 500, headers: CORS_HEADERS });
    }
    return Response.json({ left: true }, { headers: CORS_HEADERS });
  }

  if (body.action === 'approve' && body.request_id) {
    const { data, error } = await userClient.rpc('approve_pair_request', {
      p_request_id: body.request_id,
    });
    if (error) {
      return Response.json({ error: error.message }, { status: 400, headers: CORS_HEADERS });
    }
    if (!data?.ok) {
      return Response.json({ error: data?.error ?? 'Could not approve request' }, { status: 409, headers: CORS_HEADERS });
    }
    return Response.json(data, { headers: CORS_HEADERS });
  }

  if (body.action === 'decline' && body.request_id) {
    const { data, error } = await userClient.rpc('decline_pair_request', {
      p_request_id: body.request_id,
    });
    if (error) {
      return Response.json({ error: error.message }, { status: 400, headers: CORS_HEADERS });
    }
    return Response.json(data ?? { ok: true }, { headers: CORS_HEADERS });
  }

  const rawCode = generateSixCharCode();
  const code = `ONLYUS-${rawCode}`;
  const codeHash = await sha256Hex(`${code}:${pepper}`);

  const { data, error: rpcErr } = await userClient.rpc('create_couple_invite', {
    p_hash: codeHash,
    p_pair_code: code,
  });

  if (rpcErr || !data?.couple_id) {
    return Response.json(
      { error: rpcErr?.message ?? 'Failed to create couple invite' },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  return Response.json(
    {
      couple_id: data.couple_id,
      conversation_id: data.conversation_id,
      code: data.pair_code || code,
      expires_at: data.expires_at,
      status: data.status ?? 'invite_ready',
      already_paired: Boolean(data.already_paired),
    },
    { headers: CORS_HEADERS }
  );
});
