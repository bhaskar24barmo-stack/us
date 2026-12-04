import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

async function removeStoragePrefix(
  admin: ReturnType<typeof createClient>,
  bucket: string,
  prefix: string
): Promise<void> {
  const { data: items } = await admin.storage.from(bucket).list(prefix, { limit: 100 });
  if (!items || items.length === 0) return;

  const files: string[] = [];
  for (const item of items) {
    const childPath = `${prefix}/${item.name}`;
    if (item.id === null) {
      await removeStoragePrefix(admin, bucket, childPath);
    } else {
      files.push(childPath);
    }
  }
  if (files.length > 0) {
    await admin.storage.from(bucket).remove(files);
  }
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
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: authData } = await userClient.auth.getUser();
  const user = authData?.user;
  if (!user) {
    return Response.json({ error: 'Unauthorized' }, { status: 401, headers: CORS_HEADERS });
  }

  const admin = createClient(url, serviceKey);

  // Locate caller's couple membership
  const { data: membership } = await admin
    .from('couple_members')
    .select('couple_id')
    .eq('user_id', user.id)
    .maybeSingle();

  const coupleId = membership?.couple_id as string | undefined;

  // Clean up user-owned rows across all tables
  await admin.from('user_devices').delete().eq('user_id', user.id);
  await admin.from('daily_answers').delete().eq('user_id', user.id);
  await admin.from('messages').delete().eq('sender_id', user.id);
  await admin.from('pair_attempts').delete().eq('user_id', user.id);

  if (coupleId) {
    // Check if any partner still remains after deleting this user's membership
    const { data: remaining } = await admin
      .from('couple_members')
      .select('user_id')
      .eq('couple_id', coupleId)
      .neq('user_id', user.id);

    await admin.from('couple_members').delete().eq('user_id', user.id);

    if (!remaining || remaining.length === 0) {
      // Last member leaving: remove private-media storage objects and couple row (cascades shared content)
      await removeStoragePrefix(admin, 'private-media', coupleId);
      await admin.from('couples').delete().eq('id', coupleId);
    }
  }

  await admin.from('profiles').delete().eq('id', user.id);

  const { error: deleteUserErr } = await admin.auth.admin.deleteUser(user.id);
  if (deleteUserErr) {
    return Response.json({ error: 'Failed to delete user record' }, { status: 500, headers: CORS_HEADERS });
  }

  return Response.json({ deleted: true }, { headers: CORS_HEADERS });
});
