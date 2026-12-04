-- Unified Connection Architecture Migration
-- Bridges couple-first pairing (couples / couple_members / pair_requests) with
-- conversation-scoped content & realtime tables (conversations / conversation_members / messages / etc.),
-- adds durable mutual-approval pair_requests, fixes messages.payload, and hardens RLS.

-- ============================================================================
-- 1. Schema Extensions
-- ============================================================================

alter table public.profiles
  add column if not exists aura_ring text default 'heartbeat';

alter table public.couples
  add column if not exists conversation_id uuid unique references public.conversations(id) on delete set null,
  add column if not exists pair_code text,
  add column if not exists status text not null default 'pending',
  add column if not exists created_by uuid references auth.users(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'couples_status_check'
  ) then
    alter table public.couples
      add constraint couples_status_check check (status in ('pending', 'connected'));
  end if;
end $$;

alter table public.messages
  add column if not exists payload jsonb not null default '{}'::jsonb;

alter table public.shared_notes
  add column if not exists color text not null default 'rose';

-- Ensure every existing auth user has a profile & notification_preferences row
insert into public.profiles (id, display_name)
select
  u.id,
  substring(
    coalesce(
      u.raw_user_meta_data->>'display_name',
      u.raw_user_meta_data->>'name',
      split_part(u.email, '@', 1),
      'You'
    ) from 1 for 40
  )
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

insert into public.notification_preferences (user_id)
select u.id
from auth.users u
where not exists (select 1 from public.notification_preferences np where np.user_id = u.id)
on conflict (user_id) do nothing;

-- ============================================================================
-- 2. Durable Pair Requests Table (Mutual Approval Handshake)
-- ============================================================================

create table if not exists public.pair_requests (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  invite_id uuid references public.pair_invites(id) on delete set null,
  requester_id uuid not null references auth.users(id) on delete cascade,
  requester_name text not null default 'Partner',
  requester_avatar text,
  requester_emoji text not null default '💖',
  requester_bio text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  created_at timestamptz not null default pg_catalog.now(),
  responded_at timestamptz
);

create unique index if not exists pair_requests_pending_uidx
  on public.pair_requests (couple_id, requester_id)
  where status = 'pending';

create index if not exists pair_requests_couple_status_idx
  on public.pair_requests (couple_id, status, created_at desc);

create index if not exists pair_requests_requester_idx
  on public.pair_requests (requester_id, created_at desc);

alter table public.pair_requests enable row level security;

drop policy if exists pair_requests_select on public.pair_requests;
create policy pair_requests_select on public.pair_requests
  for select to authenticated
  using (
    requester_id = (select auth.uid())
    or public.is_couple_member(couple_id)
  );

-- Allow couple members to update their couple metadata (e.g., started_on anniversary)
drop policy if exists couples_member_update on public.couples;
create policy couples_member_update on public.couples
  for update to authenticated
  using (public.is_couple_member(id))
  with check (public.is_couple_member(id));

-- ============================================================================
-- 3. Fix Two-Member Triggers & Ensure Couple <-> Conversation + Members Sync
-- ============================================================================

create or replace function public.enforce_two_couple_members()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.couple_members where couple_id = new.couple_id) >= 2 then
    raise exception 'couple is full';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_two_members on public.couple_members;
create trigger trg_two_members
  before insert on public.couple_members
  for each row execute function public.enforce_two_couple_members();

create or replace function public.enforce_two_conversation_members()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.conversation_members where conversation_id = new.conversation_id) >= 2 then
    raise exception 'A conversation has exactly two members';
  end if;
  return new;
end;
$$;

drop trigger if exists members_max2 on public.conversation_members;
create trigger members_max2
  before insert on public.conversation_members
  for each row execute function public.enforce_two_conversation_members();

create or replace function public._ensure_couple_conversation(p_couple_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv_id uuid;
  v_member_count int;
begin
  select conversation_id into v_conv_id
  from public.couples
  where id = p_couple_id;

  if v_conv_id is null then
    insert into public.conversations default values returning id into v_conv_id;
    update public.couples
    set conversation_id = v_conv_id
    where id = p_couple_id;
  end if;

  insert into public.couple_settings (conversation_id)
  values (v_conv_id)
  on conflict (conversation_id) do nothing;

  insert into public.conversation_members (conversation_id, user_id)
  select v_conv_id, cm.user_id
  from public.couple_members cm
  where cm.couple_id = p_couple_id
    and not exists (
      select 1 from public.conversation_members existing
      where existing.conversation_id = v_conv_id
        and existing.user_id = cm.user_id
    )
  on conflict (conversation_id, user_id) do nothing;

  select count(*) into v_member_count
  from public.couple_members
  where couple_id = p_couple_id;

  update public.couples
  set status = case when v_member_count >= 2 then 'connected' else 'pending' end
  where id = p_couple_id;

  return v_conv_id;
end;
$$;

revoke all on function public._ensure_couple_conversation(uuid) from public, anon, authenticated;

-- Backfill existing couples so every couple has a linked conversation & members
do $$
declare
  c_rec record;
begin
  for c_rec in select id from public.couples loop
    perform public._ensure_couple_conversation(c_rec.id);
  end loop;
end $$;

-- ============================================================================
-- 4. Couple Pairing & Connection RPCs
-- ============================================================================

-- Backward-compatible 1-arg signature (also used by couple_first_rls_test.sql)
create or replace function public.create_couple(p_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cid uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select couple_id into v_cid
  from public.couple_members
  where user_id = v_uid
  limit 1;

  if v_cid is null then
    insert into public.couples (created_by, status)
    values (v_uid, 'pending')
    returning id into v_cid;

    insert into public.couple_members (couple_id, user_id)
    values (v_cid, v_uid);
  end if;

  perform public._ensure_couple_conversation(v_cid);

  insert into public.pair_invites (couple_id, code_hash, created_by, expires_at)
  values (v_cid, p_hash, v_uid, pg_catalog.now() + interval '15 minutes');

  return v_cid;
end;
$$;

-- Rich invite creation storing the canonical room code on couples.pair_code
create or replace function public.create_couple_invite(p_hash text, p_pair_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cid uuid;
  v_conv_id uuid;
  v_member_count int;
  v_expires_at timestamptz := pg_catalog.now() + interval '15 minutes';
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select couple_id into v_cid
  from public.couple_members
  where user_id = v_uid
  limit 1;

  if v_cid is null then
    insert into public.couples (created_by, pair_code, status)
    values (v_uid, p_pair_code, 'pending')
    returning id into v_cid;

    insert into public.couple_members (couple_id, user_id)
    values (v_cid, v_uid);
  else
    select count(*) into v_member_count
    from public.couple_members
    where couple_id = v_cid;

    if v_member_count >= 2 then
      v_conv_id := public._ensure_couple_conversation(v_cid);
      return jsonb_build_object(
        'couple_id', v_cid,
        'conversation_id', v_conv_id,
        'pair_code', (select pair_code from public.couples where id = v_cid),
        'status', 'connected',
        'already_paired', true
      );
    end if;

    update public.couples
    set pair_code = coalesce(nullif(p_pair_code, ''), pair_code)
    where id = v_cid;

    -- Expire prior unused invites for this couple so only the latest code is active
    update public.pair_invites
    set used_at = pg_catalog.now()
    where couple_id = v_cid and used_at is null;
  end if;

  v_conv_id := public._ensure_couple_conversation(v_cid);

  insert into public.pair_invites (couple_id, code_hash, created_by, expires_at)
  values (v_cid, p_hash, v_uid, v_expires_at);

  return jsonb_build_object(
    'couple_id', v_cid,
    'conversation_id', v_conv_id,
    'pair_code', (select pair_code from public.couples where id = v_cid),
    'status', 'invite_ready',
    'expires_at', v_expires_at
  );
end;
$$;

-- Backward-compatible join_couple(p_hash) that also syncs conversation_members
create or replace function public.join_couple(p_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_recent_attempts int;
  v_invite record;
  v_existing_cid uuid;
  v_existing_conv_id uuid;
  v_existing_count int;
  v_target_count int;
begin
  if v_uid is null then
    return null;
  end if;

  select count(*) into v_recent_attempts
  from public.pair_attempts
  where user_id = v_uid
    and at > pg_catalog.now() - interval '15 minutes';

  if v_recent_attempts >= 5 then
    return null;
  end if;

  select * into v_invite
  from public.pair_invites
  where code_hash = p_hash
    and used_at is null
    and expires_at > pg_catalog.now()
  limit 1;

  if v_invite is null then
    insert into public.pair_attempts (user_id) values (v_uid);
    return null;
  end if;

  if v_invite.created_by = v_uid then
    raise exception 'Cannot use your own invite code — share it with your partner';
  end if;

  select count(*) into v_target_count
  from public.couple_members
  where couple_id = v_invite.couple_id;

  if v_target_count >= 2 then
    raise exception 'couple is full';
  end if;

  select couple_id into v_existing_cid
  from public.couple_members
  where user_id = v_uid
  limit 1;

  if v_existing_cid is not null then
    if v_existing_cid = v_invite.couple_id then
      perform public._ensure_couple_conversation(v_invite.couple_id);
      return v_invite.couple_id;
    end if;

    select count(*) into v_existing_count
    from public.couple_members
    where couple_id = v_existing_cid;

    if v_existing_count >= 2 then
      raise exception 'Already linked with a partner — unlink first before joining a new invite';
    end if;

    select conversation_id into v_existing_conv_id from public.couples where id = v_existing_cid;
    if v_existing_conv_id is not null then
      delete from public.conversation_members where user_id = v_uid and conversation_id = v_existing_conv_id;
    end if;
    delete from public.couple_members where couple_id = v_existing_cid and user_id = v_uid;
    delete from public.couples where id = v_existing_cid;
    if v_existing_conv_id is not null then
      delete from public.conversations where id = v_existing_conv_id;
    end if;
  end if;

  insert into public.couple_members (couple_id, user_id)
  values (v_invite.couple_id, v_uid);

  update public.pair_invites
  set used_at = pg_catalog.now()
  where id = v_invite.id;

  perform public._ensure_couple_conversation(v_invite.couple_id);

  return v_invite.couple_id;
end;
$$;

-- Durable mutual-approval request: Partner B submits request -> Partner A approves
create or replace function public.request_pair_join(p_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_recent_attempts int;
  v_invite record;
  v_existing_cid uuid;
  v_existing_conv_id uuid;
  v_existing_count int;
  v_target_count int;
  v_req_id uuid;
  v_profile record;
  v_host record;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED', 'error', 'Sign in first to connect.');
  end if;

  select count(*) into v_recent_attempts
  from public.pair_attempts
  where user_id = v_uid
    and at > pg_catalog.now() - interval '15 minutes';

  if v_recent_attempts >= 5 then
    return jsonb_build_object(
      'ok', false,
      'code', 'RATE_LIMITED',
      'error', 'Too many invalid attempts — wait 15 minutes before trying again.'
    );
  end if;

  select * into v_invite
  from public.pair_invites
  where code_hash = p_hash
    and used_at is null
    and expires_at > pg_catalog.now()
  limit 1;

  if v_invite is null then
    insert into public.pair_attempts (user_id) values (v_uid);
    return jsonb_build_object(
      'ok', false,
      'code', 'NOT_FOUND',
      'error', 'Invite code not found or expired — ask your partner to generate a new code.'
    );
  end if;

  if v_invite.created_by = v_uid then
    return jsonb_build_object(
      'ok', false,
      'code', 'SELF_INVITE',
      'error', 'Cannot use your own invite code — share it with your partner.'
    );
  end if;

  select count(*) into v_target_count
  from public.couple_members
  where couple_id = v_invite.couple_id;

  if v_target_count >= 2 then
    return jsonb_build_object(
      'ok', false,
      'code', 'COUPLE_FULL',
      'error', 'This couple room already has 2 members.'
    );
  end if;

  select couple_id into v_existing_cid
  from public.couple_members
  where user_id = v_uid
  limit 1;

  if v_existing_cid is not null then
    if v_existing_cid = v_invite.couple_id then
      return jsonb_build_object(
        'ok', true,
        'status', 'connected',
        'couple_id', v_invite.couple_id,
        'conversation_id', public._ensure_couple_conversation(v_invite.couple_id)
      );
    end if;

    select count(*) into v_existing_count
    from public.couple_members
    where couple_id = v_existing_cid;

    if v_existing_count >= 2 then
      return jsonb_build_object(
        'ok', false,
        'code', 'ALREADY_LINKED',
        'error', 'Already linked with a partner — unlink first before joining a new invite.'
      );
    end if;
  end if;

  select display_name, avatar_path, coalesce(avatar_emoji, '💖') as avatar_emoji, bio
  into v_profile
  from public.profiles
  where id = v_uid;

  -- Cancel any older pending request by this user to other couples
  update public.pair_requests
  set status = 'cancelled', responded_at = pg_catalog.now()
  where requester_id = v_uid
    and couple_id <> v_invite.couple_id
    and status = 'pending';

  select id into v_req_id
  from public.pair_requests
  where couple_id = v_invite.couple_id
    and requester_id = v_uid
    and status = 'pending'
  limit 1;

  if v_req_id is null then
    insert into public.pair_requests (
      couple_id,
      invite_id,
      requester_id,
      requester_name,
      requester_avatar,
      requester_emoji,
      requester_bio,
      status
    )
    values (
      v_invite.couple_id,
      v_invite.id,
      v_uid,
      coalesce(v_profile.display_name, 'Partner'),
      v_profile.avatar_path,
      coalesce(v_profile.avatar_emoji, '💖'),
      v_profile.bio,
      'pending'
    )
    returning id into v_req_id;
  else
    update public.pair_requests
    set invite_id = v_invite.id,
        requester_name = coalesce(v_profile.display_name, 'Partner'),
        requester_avatar = v_profile.avatar_path,
        requester_emoji = coalesce(v_profile.avatar_emoji, '💖'),
        requester_bio = v_profile.bio,
        created_at = pg_catalog.now()
    where id = v_req_id;
  end if;

  select p.id, p.display_name, p.avatar_path, p.avatar_emoji, p.bio
  into v_host
  from public.couple_members cm
  join public.profiles p on p.id = cm.user_id
  where cm.couple_id = v_invite.couple_id
  limit 1;

  return jsonb_build_object(
    'ok', true,
    'status', 'request_sent',
    'request_id', v_req_id,
    'couple_id', v_invite.couple_id,
    'host_name', coalesce(v_host.display_name, 'Partner'),
    'host_avatar', v_host.avatar_path,
    'host_emoji', coalesce(v_host.avatar_emoji, '💖')
  );
end;
$$;

create or replace function public.approve_pair_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_req record;
  v_target_count int;
  v_existing_cid uuid;
  v_existing_conv_id uuid;
  v_existing_count int;
  v_conv_id uuid;
  v_pair_code text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  select * into v_req
  from public.pair_requests
  where id = p_request_id
  for update;

  if v_req is null or v_req.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'Request is no longer pending.');
  end if;

  if not exists (
    select 1 from public.couple_members
    where couple_id = v_req.couple_id and user_id = v_uid
  ) then
    return jsonb_build_object('ok', false, 'error', 'Not authorized to approve this request.');
  end if;

  if v_req.requester_id = v_uid then
    return jsonb_build_object('ok', false, 'error', 'Cannot approve your own request.');
  end if;

  select count(*) into v_target_count
  from public.couple_members
  where couple_id = v_req.couple_id;

  if v_target_count >= 2 then
    return jsonb_build_object('ok', false, 'error', 'This couple room already has 2 members.');
  end if;

  select couple_id into v_existing_cid
  from public.couple_members
  where user_id = v_req.requester_id
  limit 1;

  if v_existing_cid is not null and v_existing_cid <> v_req.couple_id then
    select count(*) into v_existing_count
    from public.couple_members
    where couple_id = v_existing_cid;

    if v_existing_count >= 2 then
      return jsonb_build_object('ok', false, 'error', 'Your partner is already linked with another account.');
    end if;

    select conversation_id into v_conv_id from public.couples where id = v_existing_cid;
    if v_conv_id is not null then
      delete from public.conversation_members
      where user_id = v_req.requester_id
        and conversation_id = v_conv_id;
    end if;
    delete from public.couple_members where couple_id = v_existing_cid and user_id = v_req.requester_id;
    delete from public.couples where id = v_existing_cid;
    if v_conv_id is not null then
      delete from public.conversations where id = v_conv_id;
    end if;
  end if;

  insert into public.couple_members (couple_id, user_id)
  values (v_req.couple_id, v_req.requester_id)
  on conflict (couple_id, user_id) do nothing;

  update public.pair_requests
  set status = 'approved', responded_at = pg_catalog.now()
  where id = v_req.id;

  -- Mark other pending requests for this now-full couple as declined
  update public.pair_requests
  set status = 'declined', responded_at = pg_catalog.now()
  where couple_id = v_req.couple_id
    and id <> v_req.id
    and status = 'pending';

  if v_req.invite_id is not null then
    update public.pair_invites
    set used_at = pg_catalog.now()
    where id = v_req.invite_id and used_at is null;
  end if;

  v_conv_id := public._ensure_couple_conversation(v_req.couple_id);
  select pair_code into v_pair_code from public.couples where id = v_req.couple_id;

  return jsonb_build_object(
    'ok', true,
    'couple_id', v_req.couple_id,
    'conversation_id', v_conv_id,
    'pair_code', v_pair_code
  );
end;
$$;

create or replace function public.decline_pair_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_req record;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  select * into v_req
  from public.pair_requests
  where id = p_request_id;

  if v_req is null then
    return jsonb_build_object('ok', false, 'error', 'Request not found.');
  end if;

  if not (
    v_req.requester_id = v_uid
    or exists (
      select 1 from public.couple_members
      where couple_id = v_req.couple_id and user_id = v_uid
    )
  ) then
    return jsonb_build_object('ok', false, 'error', 'Not authorized.');
  end if;

  update public.pair_requests
  set status = case when v_req.requester_id = v_uid then 'cancelled' else 'declined' end,
      responded_at = pg_catalog.now()
  where id = v_req.id and status = 'pending';

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.leave_couple()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cid uuid;
  v_conv_id uuid;
  v_remaining int;
begin
  if v_uid is null then
    return;
  end if;

  -- Cancel any outgoing pending requests from this user
  update public.pair_requests
  set status = 'cancelled', responded_at = pg_catalog.now()
  where requester_id = v_uid and status = 'pending';

  select couple_id into v_cid
  from public.couple_members
  where user_id = v_uid
  limit 1;

  if v_cid is null then
    return;
  end if;

  select conversation_id into v_conv_id
  from public.couples
  where id = v_cid;

  if v_conv_id is not null then
    delete from public.conversation_members
    where conversation_id = v_conv_id and user_id = v_uid;
  end if;

  delete from public.couple_members
  where couple_id = v_cid and user_id = v_uid;

  select count(*) into v_remaining
  from public.couple_members
  where couple_id = v_cid;

  if v_remaining = 0 then
    if v_conv_id is not null then
      delete from public.conversations where id = v_conv_id;
    end if;
    delete from public.couples where id = v_cid;
  else
    update public.couples
    set status = 'pending'
    where id = v_cid;
  end if;
end;
$$;

create or replace function public.get_my_connection_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cid uuid;
  v_couple record;
  v_member_count int := 0;
  v_me jsonb;
  v_partner_id uuid;
  v_partner jsonb := null;
  v_incoming jsonb := null;
  v_outgoing jsonb := null;
  v_invite_expires timestamptz := null;
  v_conv_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('authenticated', false);
  end if;

  select to_jsonb(p.*) into v_me
  from public.profiles p
  where p.id = v_uid;

  select couple_id into v_cid
  from public.couple_members
  where user_id = v_uid
  limit 1;

  if v_cid is not null then
    v_conv_id := public._ensure_couple_conversation(v_cid);

    select id, conversation_id, pair_code, status, started_on, created_at
    into v_couple
    from public.couples
    where id = v_cid;

    select count(*) into v_member_count
    from public.couple_members
    where couple_id = v_cid;

    select user_id into v_partner_id
    from public.couple_members
    where couple_id = v_cid and user_id <> v_uid
    limit 1;

    if v_partner_id is not null then
      select jsonb_build_object(
        'id', p.id,
        'display_name', p.display_name,
        'nickname', coalesce(p.nickname, ''),
        'avatar_path', p.avatar_path,
        'avatar_emoji', coalesce(p.avatar_emoji, '🌸'),
        'bio', coalesce(p.bio, ''),
        'status_text', coalesce(p.status_text, ''),
        'accent_color', coalesce(p.accent_color, '#ff4d8d'),
        'birthday', coalesce(p.birthday::text, ''),
        'aura_ring', coalesce(p.aura_ring, 'heartbeat'),
        'online', coalesce(up.is_online, false),
        'last_seen', coalesce(up.last_seen_at, p.updated_at),
        'battery_level', up.battery_level,
        'is_charging', coalesce(up.is_charging, false)
      ) into v_partner
      from public.profiles p
      left join public.user_presence up on up.user_id = p.id
      where p.id = v_partner_id;
    end if;

    select jsonb_build_object(
      'id', pr.id,
      'couple_id', pr.couple_id,
      'code', coalesce(v_couple.pair_code, ''),
      'requester_id', pr.requester_id,
      'fromName', pr.requester_name,
      'fromAvatar', pr.requester_avatar,
      'fromEmoji', pr.requester_emoji,
      'fromBio', pr.requester_bio,
      'requestedAt', pr.created_at
    ) into v_incoming
    from public.pair_requests pr
    where pr.couple_id = v_cid
      and pr.requester_id <> v_uid
      and pr.status = 'pending'
    order by pr.created_at desc
    limit 1;

    select expires_at into v_invite_expires
    from public.pair_invites
    where couple_id = v_cid
      and used_at is null
      and expires_at > pg_catalog.now()
    order by expires_at desc
    limit 1;
  end if;

  select jsonb_build_object(
    'id', pr.id,
    'couple_id', pr.couple_id,
    'status', pr.status,
    'created_at', pr.created_at,
    'responded_at', pr.responded_at
  ) into v_outgoing
  from public.pair_requests pr
  where pr.requester_id = v_uid
    and pr.status = 'pending'
  order by pr.created_at desc
  limit 1;

  return jsonb_build_object(
    'authenticated', true,
    'user_id', v_uid,
    'me', v_me,
    'couple', case when v_cid is not null then jsonb_build_object(
      'id', v_couple.id,
      'conversation_id', v_couple.conversation_id,
      'pair_code', v_couple.pair_code,
      'status', v_couple.status,
      'started_on', v_couple.started_on,
      'member_count', v_member_count
    ) else null end,
    'partner', v_partner,
    'incoming_request', v_incoming,
    'outgoing_request', v_outgoing,
    'invite_expires_at', v_invite_expires
  );
end;
$$;

-- ============================================================================
-- 5. Security Hardening: Grants & Cleanup of Legacy Hardcoded/Public Policies
-- ============================================================================

revoke all on function public.create_couple(text) from public, anon;
grant execute on function public.create_couple(text) to authenticated;

revoke all on function public.create_couple_invite(text, text) from public, anon;
grant execute on function public.create_couple_invite(text, text) to authenticated;

revoke all on function public.join_couple(text) from public, anon;
grant execute on function public.join_couple(text) to authenticated;

revoke all on function public.request_pair_join(text) from public, anon;
grant execute on function public.request_pair_join(text) to authenticated;

revoke all on function public.approve_pair_request(uuid) from public, anon;
grant execute on function public.approve_pair_request(uuid) to authenticated;

revoke all on function public.decline_pair_request(uuid) from public, anon;
grant execute on function public.decline_pair_request(uuid) to authenticated;

revoke all on function public.leave_couple() from public, anon;
grant execute on function public.leave_couple() to authenticated;

revoke all on function public.get_my_connection_state() from public, anon;
grant execute on function public.get_my_connection_state() to authenticated;

revoke all on function public.is_couple_member(uuid) from public, anon;
grant execute on function public.is_couple_member(uuid) to authenticated;

revoke all on function public.reveal_daily_answers() from public, anon, authenticated;

-- Remove insecure legacy prototype policies (open media_attachments + hardcoded UUID policies)
drop policy if exists "Allow couple insert on media_attachments" on public.media_attachments;
drop policy if exists "Allow couple select on media_attachments" on public.media_attachments;
drop policy if exists "Allow public insert on messages for onlyus conversation" on public.messages;
drop policy if exists "Allow public select on messages for onlyus conversation" on public.messages;
drop policy if exists "Allow public update on messages for onlyus conversation" on public.messages;
drop policy if exists "Allow couple all on bucket_list_items" on public.bucket_list_items;
drop policy if exists "Allow couple all on countdowns" on public.countdowns;
drop policy if exists "Allow couple all on daily_answers" on public.daily_answers;
drop policy if exists "Allow couple all on journal_entries" on public.journal_entries;
drop policy if exists "Allow couple all on mood_checkins" on public.mood_checkins;
drop policy if exists "Allow couple all on user_presence" on public.user_presence;
drop policy if exists "Allow public read on private-media" on storage.objects;
drop policy if exists "Allow public update on private-media" on storage.objects;

-- Allow users to read their own presence + their conversation/couple partner's presence
drop policy if exists presence_read on public.user_presence;
create policy presence_read on public.user_presence
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.conversation_members a
      join public.conversation_members b on a.conversation_id = b.conversation_id
      where a.user_id = (select auth.uid())
        and b.user_id = user_presence.user_id
    )
  );

-- Allow couple members to insert/update call logs for their conversation
drop policy if exists calls_insert on public.calls;
create policy calls_insert on public.calls
  for insert to authenticated
  with check (
    public.is_member(conversation_id)
    and caller_id = (select auth.uid())
  );

drop policy if exists calls_update on public.calls;
create policy calls_update on public.calls
  for update to authenticated
  using (
    public.is_member(conversation_id)
    and (caller_id = (select auth.uid()) or callee_id = (select auth.uid()))
  )
  with check (
    public.is_member(conversation_id)
    and (caller_id = (select auth.uid()) or callee_id = (select auth.uid()))
  );

-- ============================================================================
-- 6. Realtime Publication Coverage
-- ============================================================================

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'couples',
    'couple_members',
    'pair_requests',
    'profiles',
    'user_presence',
    'messages',
    'message_reactions',
    'calls',
    'shared_notes',
    'countdowns',
    'bucket_list_items',
    'journal_entries',
    'important_dates',
    'daily_answers',
    'couple_settings',
    'notifications'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
