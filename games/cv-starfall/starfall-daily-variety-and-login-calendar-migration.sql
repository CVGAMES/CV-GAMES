-- Missões diárias rotativas e calendário de acesso de dezembro de 2026.
-- Executar no SQL Editor do Supabase antes de publicar esta versão.
-- A migração preserva moedas e progresso existentes.
begin;

alter table public.starfall_settings
  add column if not exists daily_mission_state jsonb not null default '{}'::jsonb,
  add column if not exists daily_login_calendar jsonb not null
    default '{"season":"2026-12","claims":[],"last_claim_date":"","streak":0}'::jsonb;

alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_state_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_state_check
  check (jsonb_typeof(daily_mission_state) = 'object');
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_login_calendar_check;
alter table public.starfall_settings add constraint starfall_settings_daily_login_calendar_check
  check (
    jsonb_typeof(daily_login_calendar) = 'object'
    and coalesce(daily_login_calendar ->> 'season', '') = '2026-12'
    and jsonb_typeof(coalesce(daily_login_calendar -> 'claims', '[]'::jsonb)) = 'array'
  );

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
    if streak_count > 0 and streak_count % 7 = 0 then streak_bonus := 100; end if;
  end if;

  base_reward := rewards[day_number];
  credited_reward := least(base_reward + streak_bonus, greatest(0, 10000000 - current_balance));
  current_balance := current_balance + credited_reward;
  claim_record := jsonb_build_object(
    'day', day_number,
    'claim_date', to_char(today_sp, 'YYYY-MM-DD'),
    'reward', credited_reward,
    'streak', streak_count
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
    'streak', streak_count,
    'balance', current_balance,
    'calendar', calendar,
    'available_through', unlock_through,
    'claim_limit', claim_limit
  );
end;
$$;

revoke all on function public.starfall_claim_daily_calendar_reward() from public, anon;
grant execute on function public.starfall_claim_daily_calendar_reward() to authenticated;

notify pgrst, 'reload schema';
commit;
