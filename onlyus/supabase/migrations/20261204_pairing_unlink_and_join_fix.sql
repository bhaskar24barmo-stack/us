-- Allow unlinked users who auto-created a 1-member solo room to join a partner's invite cleanly,
-- reject self-invites with a clear message, and expose leave_couple() for unlinking in Supabase.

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
      return v_invite.couple_id;
    end if;

    select count(*) into v_existing_count
    from public.couple_members
    where couple_id = v_existing_cid;

    if v_existing_count >= 2 then
      raise exception 'Already linked with a partner — unlink first before joining a new invite';
    end if;

    -- Clean up caller's auto-created solo room before joining partner's couple
    delete from public.couple_members where couple_id = v_existing_cid and user_id = v_uid;
    delete from public.couples where id = v_existing_cid;
  end if;

  insert into public.couple_members (couple_id, user_id)
  values (v_invite.couple_id, v_uid);

  update public.pair_invites
  set used_at = pg_catalog.now()
  where id = v_invite.id;

  return v_invite.couple_id;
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
  v_remaining int;
begin
  if v_uid is null then
    return;
  end if;

  select couple_id into v_cid
  from public.couple_members
  where user_id = v_uid
  limit 1;

  if v_cid is null then
    return;
  end if;

  delete from public.couple_members
  where couple_id = v_cid and user_id = v_uid;

  select count(*) into v_remaining
  from public.couple_members
  where couple_id = v_cid;

  if v_remaining = 0 then
    delete from public.couples where id = v_cid;
  end if;
end;
$$;
