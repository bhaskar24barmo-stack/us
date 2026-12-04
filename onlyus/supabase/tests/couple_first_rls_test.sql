-- Couple-first RLS & RPC verification suite (AGENTS.md Section 4 & P3)
-- Runs cleanly inside a rolled-back transaction in Supabase SQL Editor.
begin;
do $$
declare
  u1 uuid := gen_random_uuid();
  u2 uuid := gen_random_uuid();
  u3 uuid := gen_random_uuid();
  u4 uuid := gen_random_uuid();
  couple_a uuid;
  couple_b uuid;
  invite_hash text := encode(sha256('ONLYUS-TEST99:pepper'::bytea), 'hex');
  invite_hash_b text := encode(sha256('ONLYUS-BBB888:pepper'::bytea), 'hex');
  joined_cid uuid;
  wrong_cid uuid;
  attempts_count int;
  revealed_count int;
  cross_count int;
begin
  -- Seed 4 synthetic auth users for isolated couple A (u1, u2), stranger (u3), and couple B (u4)
  insert into auth.users (id, email) values
    (u1, 'u1@example.test'),
    (u2, 'u2@example.test'),
    (u3, 'u3@example.test'),
    (u4, 'u4@example.test')
  on conflict (id) do nothing;

  -- 1. u1 creates Couple A via create_couple(p_hash)
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  couple_a := public.create_couple(invite_hash);
  if couple_a is null then
    raise exception 'FAIL: create_couple returned null';
  end if;

  -- 2. u3 records failed guesses; join_couple records pair_attempts and returns NULL (never raises)
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u3, 'role', 'authenticated')::text, true);
  set local role authenticated;
  for i in 1..5 loop
    wrong_cid := public.join_couple('wrong-hash-' || i::text);
    if wrong_cid is not null then
      raise exception 'FAIL: wrong code returned couple_id';
    end if;
  end loop;

  reset role;
  select count(*) into attempts_count from public.pair_attempts where user_id = u3;
  if attempts_count < 5 then
    raise exception 'FAIL: expected 5 logged pair_attempts rows, found %', attempts_count;
  end if;

  -- 3. Valid invite hash fails for u3 after 5 failed attempts (rate-limited returns NULL)
  perform set_config('request.jwt.claims', json_build_object('sub', u3, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if public.join_couple(invite_hash) is not null then
    raise exception 'FAIL: rate-limited user allowed to join';
  end if;

  -- 4. u2 joins Couple A cleanly via valid hash
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  joined_cid := public.join_couple(invite_hash);
  if joined_cid <> couple_a then
    raise exception 'FAIL: u2 did not join Couple A';
  end if;

  -- 5. Third user cannot join a 2-member couple
  reset role;
  begin
    insert into public.couple_members (couple_id, user_id) values (couple_a, u3);
    raise exception 'FAIL: third member joined Couple A';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- 6. Daily Reflection auto-reveal trigger fires only when both answer
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.daily_answers (couple_id, day, user_id, answer) values (couple_a, current_date, u1, 'First answer');

  reset role;
  select count(*) into revealed_count from public.daily_answers where couple_id = couple_a and day = current_date and revealed = true;
  if revealed_count <> 0 then
    raise exception 'FAIL: revealed before both partners answered';
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.daily_answers (couple_id, day, user_id, answer) values (couple_a, current_date, u2, 'Second answer');

  reset role;
  select count(*) into revealed_count from public.daily_answers where couple_id = couple_a and day = current_date and revealed = true;
  if revealed_count <> 2 then
    raise exception 'FAIL: expected 2 revealed daily_answers rows, got %', revealed_count;
  end if;

  -- 7. Couple B (u4) cannot read Couple A rows via RLS
  perform set_config('request.jwt.claims', json_build_object('sub', u4, 'role', 'authenticated')::text, true);
  set local role authenticated;
  couple_b := public.create_couple(invite_hash_b);
  select count(*) into cross_count from public.daily_answers where couple_id = couple_a;
  if cross_count <> 0 then
    raise exception 'FAIL: Couple B read % rows from Couple A', cross_count;
  end if;

  raise notice 'COUPLE-FIRST RLS & RPC TESTS PASSED';
end $$;
rollback;
