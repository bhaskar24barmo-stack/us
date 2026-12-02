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
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const pepper = Deno.env.get('PAIR_INVITE_PEPPER') ?? 'onlyus-default-pepper';

  const admin = createClient(url, serviceKey);
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: authData } = await userClient.auth.getUser();
  const user = authData?.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const codeHash = await sha256Hex(`${normalized}:${pepper}`);
  const { data: invite } = await admin
    .from('pair_invites')
    .select('*')
    .eq('code_hash', codeHash)
    .is('used_at', null)
    .maybeSingle();

  if (!invite) {
    return Response.json({ error: 'Code not found or already used' }, { status: 404 });
  }
  if (invite.attempts >= 5) {
    return Response.json({ error: 'Too many attempts' }, { status: 429 });
  }
  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    return Response.json({ error: 'Invite code expired' }, { status: 410 });
  }

  await admin
    .from('pair_invites')
    .update({ attempts: (invite.attempts ?? 0) + 1 })
    .eq('id', invite.id);

  const { error: joinErr } = await admin
    .from('couple_members')
    .insert({ couple_id: invite.couple_id, user_id: user.id });

  if (joinErr) {
    return Response.json({ error: joinErr.message }, { status: 409 });
  }

  await admin
    .from('pair_invites')
    .update({ used_at: new Date().toISOString() })
    .eq('id', invite.id);

  return Response.json({ couple_id: invite.couple_id, joined: true });
});
