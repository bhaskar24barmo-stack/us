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

  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const raw = (body.code ?? '').trim().toUpperCase().replace(/^ONLYUS-/, '');
  if (!/^[A-Z0-9]{6}$/.test(raw)) {
    return Response.json({ error: 'Invalid pairing code format' }, { status: 400, headers: CORS_HEADERS });
  }
  const normalized = `ONLYUS-${raw}`;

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

  const codeHash = await sha256Hex(`${normalized}:${pepper}`);

  if (serviceKey) {
    const admin = createClient(url, serviceKey);
    const windowIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count: recentAttempts } = await admin
      .from('pair_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gt('at', windowIso);

    if ((recentAttempts ?? 0) >= 5) {
      return Response.json(
        { error: 'Too many invalid attempts — wait 15 minutes before trying again.' },
        { status: 429, headers: CORS_HEADERS }
      );
    }

    const { data: invite } = await admin
      .from('pair_invites')
      .select('id, couple_id, created_by, expires_at, used_at')
      .eq('code_hash', codeHash)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .limit(1)
      .maybeSingle();

    if (invite) {
      if (invite.created_by === user.id) {
        return Response.json(
          { error: 'Cannot use your own invite code — share it with your partner.' },
          { status: 409, headers: CORS_HEADERS }
        );
      }

      const { count: targetCount } = await admin
        .from('couple_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('couple_id', invite.couple_id);

      if ((targetCount ?? 0) >= 2) {
        return Response.json(
          { error: 'This couple room already has 2 members.' },
          { status: 409, headers: CORS_HEADERS }
        );
      }

      const { data: existingMembership } = await admin
        .from('couple_members')
        .select('couple_id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (existingMembership?.couple_id) {
        if (existingMembership.couple_id === invite.couple_id) {
          return Response.json({ couple_id: invite.couple_id, joined: true }, { headers: CORS_HEADERS });
        }

        const { count: existingCount } = await admin
          .from('couple_members')
          .select('user_id', { count: 'exact', head: true })
          .eq('couple_id', existingMembership.couple_id);

        if ((existingCount ?? 0) >= 2) {
          return Response.json(
            { error: 'Already linked with a partner — unlink first before joining a new invite.' },
            { status: 409, headers: CORS_HEADERS }
          );
        }

        // Clean up caller's unlinked solo room created when viewing Invite tab
        await admin
          .from('couple_members')
          .delete()
          .eq('couple_id', existingMembership.couple_id)
          .eq('user_id', user.id);
        await admin.from('couples').delete().eq('id', existingMembership.couple_id);
      }
    }
  }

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

  return Response.json({ couple_id: coupleId, joined: true }, { headers: CORS_HEADERS });
});
