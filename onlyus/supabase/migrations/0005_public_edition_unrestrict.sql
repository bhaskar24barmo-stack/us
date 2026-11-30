-- 0005_public_edition_unrestrict.sql
-- Converts ONLYUS from a private 2-person locked instance into a public multi-couple platform.

-- 1. Remove the signup gate trigger on auth.users that blocked non-whitelisted emails
drop trigger if exists auth_users_gate on auth.users;
drop function if exists gate_auth_signup();

-- 2. Remove the 2-approved-users hard cap
drop trigger if exists approved_users_max2 on approved_users;
drop function if exists enforce_two_approved();

-- 3. Remove the single conversation restriction so each couple gets their own conversation
drop index if exists conversations_single;

-- 4. Redefine is_approved() to allow any authenticated user
create or replace function is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null;
$$;

-- 5. Redefine handle_new_user() to create profiles dynamically for any new user
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  d_name text;
begin
  -- Resolve display name from metadata, approved_users, or email prefix
  select display_name into d_name from approved_users where email = lower(new.email) limit 1;
  if d_name is null then
    d_name := coalesce(
      new.raw_user_meta_data->>'display_name',
      new.raw_user_meta_data->>'name',
      split_part(new.email, '@', 1),
      'You'
    );
  end if;

  -- Ensure profile exists
  insert into public.profiles (id, display_name)
  values (new.id, substring(d_name from 1 for 40))
  on conflict (id) do update set
    display_name = coalesce(public.profiles.display_name, excluded.display_name);

  -- Create default notification preferences
  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end $$;

-- 6. Add insert policies so couples can create and join conversations
create policy conv_insert on conversations for insert with check (auth.uid() is not null);
create policy members_insert on conversation_members for insert with check (auth.uid() is not null and user_id = auth.uid());

-- 7. Allow users to read and insert their own profile
create policy profiles_insert on profiles for insert with check (id = auth.uid());
drop policy if exists profiles_read on profiles;
create policy profiles_read on profiles for select using (auth.uid() is not null);
