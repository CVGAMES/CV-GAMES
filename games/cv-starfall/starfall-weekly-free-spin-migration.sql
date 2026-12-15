-- Roleta do CV Starfall: 1.000 CV Coins por giro e um giro bônus a cada 7 resgates diários consecutivos.
-- Executar depois de starfall-daily-variety-and-login-calendar-migration.sql e starfall-ship-spin-first-free-migration.sql.
-- Preserva saldos, giros grátis iniciais, giros já liberados e progresso.

begin;

alter table public.starfall_profiles
  add column if not exists ship_spin_free_used boolean not null default false,
  add column if not exists ship_spin_bonus_credits integer not null default 0,
  add column if not exists ship_spin_last_at timestamptz;

alter table public.starfall_profiles drop constraint if exists starfall_profiles_ship_spin_bonus_credits_check;
alter table public.starfall_profiles add constraint starfall_profiles_ship_spin_bonus_credits_check
  check (ship_spin_bonus_credits between 0 and 10000);

create or replace function public.starfall_ship_spin_status()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  target_nickname text;
  free_used boolean := false;
  bonus_credits integer := 0;
  current_balance integer := 0;
begin
  if caller_id is null then
    raise exception 'Entre com sua conta Google para consultar a roleta.' using errcode = '42501';
  end if;

  select nickname into target_nickname
    from public.cv_profiles
    where user_id = caller_id and setup_complete;
  if target_nickname is null then
    raise exception 'Finalize seu perfil do CV GAMES antes de girar a nave.' using errcode = '42501';
  end if;

  select ship_spin_free_used, ship_spin_bonus_credits into free_used, bonus_credits
    from public.starfall_profiles where user_id = caller_id;
  select cv_coins into current_balance
    from public.starfall_settings where nickname = target_nickname;

  return jsonb_build_object(
    'ok', true,
    'free_available', not coalesce(free_used, false) or coalesce(bonus_credits, 0) > 0,
    'bonus_free_spins', greatest(0, coalesce(bonus_credits, 0)),
    'balance', greatest(0, coalesce(current_balance, 0))
  );
end;
$$;

create or replace function public.starfall_consume_ship_spin()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  target_nickname text;
  free_used boolean := false;
  bonus_credits integer := 0;
  current_balance integer := 0;
  spin_now timestamptz := clock_timestamp();
begin
  if caller_id is null then
    raise exception 'Entre com sua conta Google para girar a nave.' using errcode = '42501';
  end if;

  select nickname into target_nickname
    from public.cv_profiles
    where user_id = caller_id and setup_complete;
  if target_nickname is null then
    raise exception 'Finalize seu perfil do CV GAMES antes de girar a nave.' using errcode = '42501';
  end if;

  insert into public.starfall_profiles (user_id)
    values (caller_id) on conflict (user_id) do nothing;
  select ship_spin_free_used, ship_spin_bonus_credits into free_used, bonus_credits
    from public.starfall_profiles where user_id = caller_id for update;

  insert into public.starfall_settings (nickname)
    values (target_nickname) on conflict (nickname) do nothing;
  select coalesce(cv_coins, 0) into current_balance
    from public.starfall_settings where nickname = target_nickname for update;

  if not coalesce(free_used, false) then
    update public.starfall_profiles
      set ship_spin_free_used = true, ship_spin_last_at = spin_now, updated_at = spin_now
      where user_id = caller_id;
    return jsonb_build_object(
      'allowed', true, 'free', true, 'free_spin_type', 'welcome', 'cost', 0,
      'free_available', coalesce(bonus_credits, 0) > 0,
      'bonus_free_spins', greatest(0, coalesce(bonus_credits, 0)),
      'balance', greatest(0, coalesce(current_balance, 0))
    );
  end if;

  if coalesce(bonus_credits, 0) > 0 then
    update public.starfall_profiles
      set ship_spin_bonus_credits = ship_spin_bonus_credits - 1,
          ship_spin_last_at = spin_now,
          updated_at = spin_now
      where user_id = caller_id
      returning ship_spin_bonus_credits into bonus_credits;
    return jsonb_build_object(
      'allowed', true, 'free', true, 'free_spin_type', 'streak', 'cost', 0,
      'free_available', bonus_credits > 0,
      'bonus_free_spins', greatest(0, coalesce(bonus_credits, 0)),
      'balance', greatest(0, coalesce(current_balance, 0))
    );
  end if;

  if coalesce(current_balance, 0) < 1000 then
    return jsonb_build_object(
      'allowed', false, 'free', false, 'reason', 'insufficient_funds', 'cost', 1000,
      'free_available', false, 'bonus_free_spins', 0,
      'balance', greatest(0, coalesce(current_balance, 0))
    );
  end if;

  update public.starfall_settings
    set cv_coins = current_balance - 1000, updated_at = spin_now
    where nickname = target_nickname
    returning cv_coins into current_balance;
  update public.starfall_profiles
    set ship_spin_last_at = spin_now, updated_at = spin_now
    where user_id = caller_id;

  return jsonb_build_object(
    'allowed', true, 'free', false, 'cost', 1000,
    'free_available', false, 'bonus_free_spins', 0,
    'balance', greatest(0, coalesce(current_balance, 0))
  );
end;
$$;

create or replace function public.starfall_claim_daily_calendar_reward()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  pilot public.cv_profiles%rowtype;
  today_sp date := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  season_start date := date '2026-12-01';
  season_end date := date '2027-01-10';
  unlock_through integer := 0;
  calendar jsonb;
  valid_claims jsonb := '[]'::jsonb;
  claim_item jsonb;
  day_number integer := 0;
  unclaimed_count integer := 0;
  claims_today integer := 0;
  claim_limit integer := 1;
  base_reward integer;
  streak_bonus integer := 0;
  streak_count integer := 0;
  last_claim_date date;
  current_balance integer := 0;
  credited_reward integer := 0;
  claim_record jsonb;
  free_spin_awarded boolean := false;
  free_spin_credits integer := 0;
  rewards integer[] := array[
    100,110,120,125,135,150,200,115,125,135,145,155,170,230,135,145,
    155,165,180,245,155,165,175,185,200,265,175,185,195,215,300
  ];
begin
  if caller_id is null then
    raise exception 'Entre com sua conta Google para coletar o calendário.' using errcode = '42501';
  end if;

  select * into pilot from public.cv_profiles
    where user_id = caller_id and setup_complete for update;
  if not found then
    raise exception 'Finalize seu perfil do CV GAMES antes de coletar.' using errcode = '42501';
  end if;
  if today_sp < season_start or today_sp > season_end then
    return jsonb_build_object('ok', false, 'message', 'O calendário de dezembro está fechado.');
  end if;

  insert into public.starfall_profiles (user_id)
    values (caller_id) on conflict (user_id) do nothing;
  select ship_spin_bonus_credits into free_spin_credits
    from public.starfall_profiles where user_id = caller_id for update;

  insert into public.starfall_settings (nickname) values (pilot.nickname)
    on conflict (nickname) do nothing;
  select coalesce(daily_login_calendar, '{"season":"2026-12","claims":[],"last_claim_date":"","streak":0}'::jsonb),
         coalesce(cv_coins, 0)
    into calendar, current_balance
    from public.starfall_settings where nickname = pilot.nickname for update;

  if coalesce(calendar ->> 'season', '') <> '2026-12'
    or jsonb_typeof(calendar -> 'claims') <> 'array' then
    calendar := '{"season":"2026-12","claims":[],"last_claim_date":"","streak":0}'::jsonb;
  end if;
  for claim_item in select value from jsonb_array_elements(calendar -> 'claims') loop
    if coalesce(claim_item ->> 'day', '') ~ '^[0-9]{1,2}$'
      and (claim_item ->> 'day')::integer between 1 and 31
      and coalesce(claim_item ->> 'claim_date', '') ~ '^202[6-7]-[0-9]{2}-[0-9]{2}$' then
      if not exists (
        select 1 from jsonb_array_elements(valid_claims) as saved(value)
        where (saved.value ->> 'day')::integer = (claim_item ->> 'day')::integer
      ) then
        valid_claims := valid_claims || jsonb_build_array(claim_item);
      end if;
    end if;
  end loop;

  unlock_through := least(31, (today_sp - season_start) + 1);
  select count(*) into unclaimed_count
    from generate_series(1, unlock_through) available(day)
    where not exists (
      select 1 from jsonb_array_elements(valid_claims) as saved(value)
      where (saved.value ->> 'day')::integer = available.day
    );
  select min(available.day) into day_number
    from generate_series(1, unlock_through) available(day)
    where not exists (
      select 1 from jsonb_array_elements(valid_claims) as saved(value)
      where (saved.value ->> 'day')::integer = available.day
    );
  select count(*) into claims_today from jsonb_array_elements(valid_claims) as saved(value)
    where saved.value ->> 'claim_date' = to_char(today_sp, 'YYYY-MM-DD');
  claim_limit := case when unclaimed_count > 1 then 2 else 1 end;
  if day_number is null or claims_today >= claim_limit then
    return jsonb_build_object('ok', false, 'message', 'A próxima coleta estará disponível amanhã.');
  end if;

  if coalesce(calendar ->> 'last_claim_date', '') ~ '^202[6-7]-[0-9]{2}-[0-9]{2}$' then
    begin last_claim_date := (calendar ->> 'last_claim_date')::date;
    exception when others then last_claim_date := null;
    end;
  end if;
  streak_count := case when coalesce(calendar ->> 'streak', '') ~ '^[0-9]{1,4}$'
    then greatest(0, (calendar ->> 'streak')::integer) else 0 end;
  if last_claim_date is distinct from today_sp then
    if last_claim_date = today_sp - 1 then streak_count := streak_count + 1;
    else streak_count := 1;
    end if;
    if streak_count > 0 and streak_count % 7 = 0 then
      streak_bonus := 100;
      free_spin_awarded := true;
    end if;
  end if;

  if free_spin_awarded then
    update public.starfall_profiles
      set ship_spin_bonus_credits = ship_spin_bonus_credits + 1,
          updated_at = clock_timestamp()
      where user_id = caller_id and ship_spin_bonus_credits < 10000
      returning ship_spin_bonus_credits into free_spin_credits;
    if not found then free_spin_awarded := false; end if;
  end if;

  base_reward := rewards[day_number];
  credited_reward := least(base_reward + streak_bonus, greatest(0, 10000000 - current_balance));
  current_balance := current_balance + credited_reward;
  claim_record := jsonb_build_object(
    'day', day_number,
    'claim_date', to_char(today_sp, 'YYYY-MM-DD'),
    'reward', credited_reward,
    'streak', streak_count,
    'free_spin_awarded', free_spin_awarded
  );
  valid_claims := valid_claims || jsonb_build_array(claim_record);
  calendar := jsonb_build_object(
    'season', '2026-12',
    'claims', valid_claims,
    'last_claim_date', to_char(today_sp, 'YYYY-MM-DD'),
    'streak', streak_count
  );

  update public.starfall_settings set
    cv_coins = current_balance,
    daily_login_date = today_sp,
    daily_login_calendar = calendar,
    updated_at = clock_timestamp()
    where nickname = pilot.nickname;

  return jsonb_build_object(
    'ok', true,
    'day', day_number,
    'reward', credited_reward,
    'streak_bonus', streak_bonus,
    'free_spin_awarded', free_spin_awarded,
    'free_spin_credits', free_spin_credits,
    'streak', streak_count,
    'balance', current_balance,
    'calendar', calendar,
    'available_through', unlock_through,
    'claim_limit', claim_limit
  );
end;
$$;

revoke all on function public.starfall_ship_spin_status() from public, anon;
revoke all on function public.starfall_consume_ship_spin() from public, anon;
revoke all on function public.starfall_claim_daily_calendar_reward() from public, anon;
grant execute on function public.starfall_ship_spin_status() to authenticated;
grant execute on function public.starfall_consume_ship_spin() to authenticated;
grant execute on function public.starfall_claim_daily_calendar_reward() to authenticated;

notify pgrst, 'reload schema';
commit;
