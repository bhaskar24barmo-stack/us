-- Couple-First Architecture Migration (Section 3 of Antigravity Build Pack)
-- Idempotent additive DDL for couple_id scoping, hard 2-member cap, hashed invites, and storage RLS.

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

alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.pair_invites enable row level security;

drop policy if exists couples_member_select on public.couples;
create policy couples_member_select on public.couples
  for select using (public.is_couple_member(id));

drop policy if exists couple_members_select on public.couple_members;
create policy couple_members_select on public.couple_members
  for select using (public.is_couple_member(couple_id));

drop policy if exists pair_invites_creator on public.pair_invites;
create policy pair_invites_creator on public.pair_invites
  for all using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));
