import { createClient } from 'npm:@supabase/supabase-js@2';

const ALLOWED_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: ALLOWED_CORS });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: ALLOWED_CORS });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Missing Supabase server env' }), { status: 500, headers: ALLOWED_CORS });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: authData, error: authErr } = await userClient.auth.getUser();
  if (authErr || !authData.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: ALLOWED_CORS });
  }

  const callerId = authData.user.id;
  const admin = createClient(supabaseUrl, serviceKey);

  // Authorize caller via couple_members (couple-first v2) or legacy approved_users
  const { data: callerCouple } = await admin
    .from('couple_members')
    .select('couple_id')
    .eq('user_id', callerId)
    .maybeSingle();

  const { data: legacyApproved } = callerCouple
    ? { data: callerCouple }
    : await admin.from('approved_users').select('id').eq('user_id', callerId).maybeSingle();

  if (!callerCouple && !legacyApproved) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: ALLOWED_CORS });
  }

  const {
    recipientId,
    coupleId,
    kind = 'message',
    title = 'ONLYUS',
    body = 'New private activity',
    route,
  } = (await req.json()) as {
    recipientId?: string;
    coupleId?: string;
    kind?: string;
    title?: string;
    body?: string;
    route?: string;
  };

  let targetUserId = recipientId;
  const targetCoupleId = coupleId ?? (callerCouple?.couple_id as string | undefined);

  if (!targetUserId && targetCoupleId) {
    const { data: partnerRow } = await admin
      .from('couple_members')
      .select('user_id')
      .eq('couple_id', targetCoupleId)
      .neq('user_id', callerId)
      .maybeSingle();
    targetUserId = partnerRow?.user_id as string | undefined;
  }

  if (!targetUserId) {
    return new Response(
      JSON.stringify({ skipped: 'no_partner_yet', inAppRecorded: false }),
      { headers: { ...ALLOWED_CORS, 'Content-Type': 'application/json' } }
    );
  }

  const { data: prefs } = await admin
    .from('notification_preferences')
    .select('hide_previews, muted_until')
    .eq('user_id', targetUserId)
    .maybeSingle();

  if (prefs?.muted_until && new Date(prefs.muted_until).getTime() > Date.now()) {
    return new Response(
      JSON.stringify({ skipped: 'muted' }),
      { headers: { ...ALLOWED_CORS, 'Content-Type': 'application/json' } }
    );
  }

  const resolvedRoute =
    route || (kind === 'incoming_call' || kind === 'missed_call' ? '/calls' : kind === 'pair_request' ? '/us' : '/chats');

  const safeBody = prefs?.hide_previews ? 'New private activity' : body.slice(0, 200);
  await admin.from('notifications').insert({
    user_id: targetUserId,
    kind,
    title: title.slice(0, 120),
    body: safeBody,
    action_route: resolvedRoute,
  });

  const { data: subs } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', targetUserId)
    .is('expired_at', null);

  return new Response(
    JSON.stringify({
      inAppRecorded: true,
      activePushSubscriptions: subs?.length ?? 0,
      vapidConfigured: Boolean(Deno.env.get('VAPID_PUBLIC_KEY') && Deno.env.get('VAPID_PRIVATE_KEY')),
      route: resolvedRoute,
    }),
    { headers: { ...ALLOWED_CORS, 'Content-Type': 'application/json' } }
  );
});
