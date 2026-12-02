import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function base64Url(data: Uint8Array): string {
  let str = '';
  for (const byte of data) str += String.fromCharCode(byte);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeJson(obj: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(obj)));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return new Response('Unauthorized', { status: 401 });

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const lkKey = Deno.env.get('LIVEKIT_API_KEY') ?? '';
  const lkSecret = Deno.env.get('LIVEKIT_API_SECRET') ?? '';
  if (!lkKey || !lkSecret) {
    return Response.json({ error: 'LiveKit credentials missing' }, { status: 500 });
  }

  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: authData } = await userClient.auth.getUser();
  const user = authData?.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const admin = createClient(url, serviceKey);
  const { data: membership } = await admin
    .from('couple_members')
    .select('couple_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!membership?.couple_id) {
    return Response.json({ error: 'User does not belong to a couple' }, { status: 403 });
  }

  const room = `call:${membership.couple_id}`;
  const now = Math.floor(Date.now() / 1000);
  const header = encodeJson({ alg: 'HS256', typ: 'JWT' });
  const payload = encodeJson({
    iss: lkKey,
    sub: user.id,
    nbf: now,
    exp: now + 600,
    video: { roomJoin: true, room, canPublish: true, canSubscribe: true },
  });
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(lkSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(`${header}.${payload}`));
  const token = `${header}.${payload}.${base64Url(new Uint8Array(sig))}`;

  return Response.json({ token, room, expires_in: 600 });
});
