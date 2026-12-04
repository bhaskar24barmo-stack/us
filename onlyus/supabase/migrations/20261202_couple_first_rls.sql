-- Couple-First Architecture Migration (AGENTS.md Section 4)
-- Idempotent additive DDL for couple_id scoping, hard 2-member cap,
-- create_couple / join_couple RPCs with persistent pair_attempts tracking, and daily_answers auto-reveal.

create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  started_on date,
  created_at timestamptz default pg_catalog.now()
);

create table if not exists public.couple_members (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid unique not null references auth.users(id) on delete cascade,
  joined_at timestamptz default pg_catalog.now(),
  primary key (couple_id, user_id)
);

create or replace function public.enforce_two_members()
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
  for each row execute function public.enforce_two_members();

create table if not exists public.pair_invites (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  code_hash text not null,
  created_by uuid references auth.users(id),
  expires_at timestamptz not null,
  attempts int default 0,
  used_at timestamptz
);

create table if not exists public.pair_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default pg_catalog.now()
);

create or replace function public.is_couple_member(cid uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.couple_members
    where couple_id = cid and user_id = (select auth.uid())
  );
$$;

-- Security definer RPC: creates a couple for caller + stores hashed 15-min invite
create or replace function public.create_couple(p_hash text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cid uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select couple_id into v_cid from public.couple_members where user_id = v_uid limit 1;
  if v_cid is null then
    insert into public.couples default values returning id into v_cid;
    insert into public.couple_members (couple_id, user_id) values (v_cid, v_uid);
  end if;

  insert into public.pair_invites (couple_id, code_hash, created_by, expires_at)
  values (v_cid, p_hash, v_uid, pg_catalog.now() + interval '15 minutes');

  return v_cid;
end;
$$;

-- Security definer RPC: records wrong attempts in pair_attempts and RETURNS NULL (never raises on wrong code)
create or replace function public.join_couple(p_hash text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_recent_attempts int;
  v_invite record;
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

  insert into public.couple_members (couple_id, user_id)
  values (v_invite.couple_id, v_uid);

  update public.pair_invites
  set used_at = pg_catalog.now()
  where id = v_invite.id;

  return v_invite.couple_id;
end;
$$;

-- Dual-answer auto-reveal trigger for daily_answers (compatible with existing Phase-1 table)
create table if not exists public.daily_answers (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid references public.couples(id) on delete cascade,
  day date not null default current_date,
  user_id uuid not null references auth.users(id) on delete cascade,
  answer text not null,
  revealed boolean not null default false
);

alter table public.daily_answers
  add column if not exists couple_id uuid references public.couples(id) on delete cascade,
  add column if not exists day date not null default current_date,
  add column if not exists revealed boolean not null default false;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'daily_answers' and column_name = 'conversation_id' and is_nullable = 'NO'
  ) then
    alter table public.daily_answers alter column conversation_id drop not null;
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'daily_answers' and column_name = 'question_id' and is_nullable = 'NO'
  ) then
    alter table public.daily_answers alter column question_id drop not null;
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'daily_answers' and column_name = 'answer_date'
  ) then
    alter table public.daily_answers alter column answer_date set default current_date;
  end if;
end $$;

create unique index if not exists daily_answers_couple_day_user_uidx
  on public.daily_answers (couple_id, day, user_id)
  where couple_id is not null;

create or replace function public.reveal_daily_answers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if new.couple_id is null then
    return new;
  end if;

  select count(*) into v_count
  from public.daily_answers
  where couple_id = new.couple_id and day = new.day;

  if v_count >= 2 then
    update public.daily_answers
    set revealed = true
    where couple_id = new.couple_id and day = new.day and not revealed;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_reveal_daily_answers on public.daily_answers;
create trigger trg_reveal_daily_answers
  after insert or update on public.daily_answers
  for each row execute function public.reveal_daily_answers();

alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.pair_invites enable row level security;
alter table public.pair_attempts enable row level security;
alter table public.daily_answers enable row level security;

drop policy if exists couples_member_select on public.couples;
create policy couples_member_select on public.couples
  for select to authenticated
  using (public.is_couple_member(id));

drop policy if exists couple_members_select on public.couple_members;
create policy couple_members_select on public.couple_members
  for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists pair_invites_creator on public.pair_invites;
create policy pair_invites_creator on public.pair_invites
  for all to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

drop policy if exists pair_attempts_self on public.pair_attempts;
create policy pair_attempts_self on public.pair_attempts
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists daily_answers_couple_rw on public.daily_answers;
create policy daily_answers_couple_rw on public.daily_answers
  for all to authenticated
  using (couple_id is not null and public.is_couple_member(couple_id))
  with check (couple_id is not null and public.is_couple_member(couple_id) and user_id = (select auth.uid()));
