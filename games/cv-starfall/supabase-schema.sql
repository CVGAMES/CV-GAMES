-- Placar público de CV STARFALL.
-- educvv só grava pela conta autenticada do dono. Os demais apelidos abaixo são
-- gravações anônimas temporárias para testes; sem login individual, qualquer
-- pessoa pode reivindicar um desses apelidos e enviar um resultado.

create table if not exists public.starfall_scores (
  nickname text primary key check (nickname = lower(btrim(nickname)) and nickname in (
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'poder'
  )),
  wave integer not null check (wave > 0),
  score integer not null check (score >= 0),
  elapsed_seconds integer not null check (elapsed_seconds >= 0),
  ship_id text not null,
  ship_name text not null,
  buff_summary jsonb not null default '{}'::jsonb,
  wave_started_at timestamptz,
  wave_ended_at timestamptz,
  rank_order integer,
  updated_at timestamptz not null default now()
);

alter table public.starfall_scores add column if not exists wave_started_at timestamptz;
alter table public.starfall_scores add column if not exists wave_ended_at timestamptz;
alter table public.starfall_scores add column if not exists rank_order integer;

alter table public.starfall_scores enable row level security;
alter table public.starfall_scores drop constraint if exists starfall_scores_nickname_check;
alter table public.starfall_scores add constraint starfall_scores_nickname_check
  check (nickname = lower(btrim(nickname)) and nickname in (
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'poder'
  ));

drop policy if exists "Anyone can read Starfall top scores" on public.starfall_scores;
create policy "Anyone can read Starfall top scores"
  on public.starfall_scores for select to anon, authenticated using (true);

drop policy if exists "Test profile can add Starfall score" on public.starfall_scores;
drop policy if exists "Owner account can add Starfall score" on public.starfall_scores;
drop policy if exists "Approved test pilots can add Starfall scores" on public.starfall_scores;
create policy "Approved test pilots can add Starfall scores"
  on public.starfall_scores for insert to anon, authenticated
  with check (nickname in (
    'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k', 'johnata h',
    'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v', 'storm', 'hiago a'
  ));
create policy "Owner account can add Starfall score"
  on public.starfall_scores for insert to authenticated
  with check (nickname = 'educvv' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv');
drop policy if exists "Power account can add Starfall score" on public.starfall_scores;
create policy "Power account can add Starfall score"
  on public.starfall_scores for insert to authenticated
  with check (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder');

drop policy if exists "Test profile can improve Starfall score" on public.starfall_scores;
drop policy if exists "Owner account can improve Starfall score" on public.starfall_scores;
drop policy if exists "Approved test pilots can improve Starfall scores" on public.starfall_scores;
create policy "Approved test pilots can improve Starfall scores"
  on public.starfall_scores for update to anon, authenticated
  using (nickname in (
    'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k', 'johnata h',
    'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v', 'storm', 'hiago a'
  ))
  with check (nickname in (
    'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k', 'johnata h',
    'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v', 'storm', 'hiago a'
  ));
create policy "Owner account can improve Starfall score"
  on public.starfall_scores for update to authenticated
  using (nickname = 'educvv' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv')
  with check (nickname = 'educvv' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv');
drop policy if exists "Power account can improve Starfall score" on public.starfall_scores;
create policy "Power account can improve Starfall score"
  on public.starfall_scores for update to authenticated
  using (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder')
  with check (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder');

revoke all on public.starfall_scores from anon, authenticated;
grant select on public.starfall_scores to anon, authenticated;
grant insert (nickname, wave, score, elapsed_seconds, ship_id, ship_name, buff_summary, wave_started_at, wave_ended_at, updated_at) on public.starfall_scores to anon, authenticated;
grant update (wave, score, elapsed_seconds, ship_id, ship_name, buff_summary, wave_started_at, wave_ended_at, updated_at) on public.starfall_scores to anon, authenticated;

create or replace function public.starfall_admin_reset_scores()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  deleted_count integer;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas o perfil autenticado Poder pode zerar o placar.' using errcode = '42501';
  end if;

  delete from public.starfall_scores;
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

create or replace function public.starfall_admin_reset_pilot_score(p_nickname text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_nickname text := lower(btrim(coalesce(p_nickname, '')));
  deleted_count integer;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas o perfil autenticado Poder pode zerar o rank de um piloto.' using errcode = '42501';
  end if;
  if target_nickname not in (
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'poder'
  ) then
    raise exception 'O piloto informado não está na lista autorizada do placar.' using errcode = '22023';
  end if;

  delete from public.starfall_scores where nickname = target_nickname;
  get diagnostics deleted_count = row_count;
  return deleted_count = 1;
end;
$$;

create or replace function public.starfall_admin_reset_player_progress(p_nickname text, p_category text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_nickname text := lower(btrim(coalesce(p_nickname, '')));
  target_category text := lower(btrim(coalesce(p_category, '')));
  reset_time timestamptz := clock_timestamp();
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas a conta autenticada Poder pode redefinir o progresso.' using errcode = '42501';
  end if;
  if target_nickname not in (
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'educvv dev', 'educvv dev1', 'adm', 'poder'
  ) then
    raise exception 'O jogador informado não está na lista autorizada.' using errcode = '22023';
  end if;
  if target_category not in ('coins', 'achievements', 'ships') then
    raise exception 'Escolha moedas, conquistas ou naves.' using errcode = '22023';
  end if;

  insert into public.starfall_settings (nickname) values (target_nickname) on conflict (nickname) do nothing;
  if target_category = 'coins' then
    update public.starfall_settings set cv_coins = 0, cv_coins_reset_at = reset_time, updated_at = reset_time where nickname = target_nickname;
    update public.starfall_championship_progress set cv_coins = 0, tickets = 0, updated_at = reset_time where nickname = target_nickname;
  elsif target_category = 'achievements' then
    update public.starfall_settings set achievements_reset_at = reset_time, updated_at = reset_time where nickname = target_nickname;
  else
    update public.starfall_settings
      set selected_ship = 'aurora', unlocked_special_ships = '{}', unlocked_store_ships = '{}', ships_reset_at = reset_time, updated_at = reset_time
      where nickname = target_nickname;
    update public.starfall_championship_progress set unlocked_ships = '{}', updated_at = reset_time where nickname = target_nickname;
    update public.starfall_profiles as player_progress
      set unlocked_ships = array[1]::smallint[], selected_ship = 1,
          best_completed_wave = 0, updated_at = reset_time
      from auth.users as player_account
      where player_progress.user_id = player_account.id
        and lower(coalesce(player_account.raw_app_meta_data ->> 'cv_profile', '')) = target_nickname;
  end if;
  return jsonb_build_object('nickname', target_nickname, 'category', target_category, 'reset_at', reset_time);
end;
$$;

create or replace function public.starfall_admin_move_score(p_nickname text, p_direction integer)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  ordered_nicknames text[];
  current_position integer;
  target_position integer;
  swap_nickname text;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas o perfil autenticado Poder pode reorganizar o placar.' using errcode = '42501';
  end if;
  if p_direction not in (-1, 1) then
    raise exception 'A direção precisa ser -1 ou 1.' using errcode = '22023';
  end if;

  lock table public.starfall_scores in exclusive mode;
  select array_agg(nickname order by rank_order asc nulls last, wave desc, score desc, updated_at asc)
    into ordered_nicknames
    from public.starfall_scores;
  if ordered_nicknames is null then return false; end if;

  current_position := array_position(ordered_nicknames, lower(btrim(p_nickname)));
  if current_position is null then return false; end if;
  target_position := current_position + p_direction;
  if target_position < 1 or target_position > cardinality(ordered_nicknames) then return false; end if;

  swap_nickname := ordered_nicknames[current_position];
  ordered_nicknames[current_position] := ordered_nicknames[target_position];
  ordered_nicknames[target_position] := swap_nickname;
  update public.starfall_scores as scores
    set rank_order = positions.rank_index::integer
    from unnest(ordered_nicknames) with ordinality as positions(nickname, rank_index)
    where scores.nickname = positions.nickname;
  return true;
end;
$$;

create or replace function public.starfall_admin_reset_all_players_progress(p_category text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_category text := lower(btrim(coalesce(p_category, '')));
  reset_time timestamptz := clock_timestamp();
  target_nicknames text[] := array[
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'educvv dev', 'educvv dev1', 'adm', 'poder'
  ]::text[];
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas a conta autenticada Poder pode redefinir o progresso.' using errcode = '42501';
  end if;
  if target_category <> 'all' then
    raise exception 'Esta ação em lote aceita somente a redefinição completa.' using errcode = '22023';
  end if;
  insert into public.starfall_settings (nickname)
    select players.nickname from unnest(target_nicknames) as players(nickname)
    on conflict (nickname) do nothing;
  update public.starfall_settings
    set cv_coins = 0, cv_coins_reset_at = reset_time, achievements_reset_at = reset_time,
        ships_reset_at = reset_time, selected_ship = 'aurora', unlocked_special_ships = '{}',
        unlocked_store_ships = '{}', updated_at = reset_time
    where nickname = any(target_nicknames);
  update public.starfall_championship_progress
    set cv_coins = 0, tickets = 0, unlocked_ships = '{}', updated_at = reset_time
    where nickname = any(target_nicknames);
  update public.starfall_profiles as player_progress
    set unlocked_ships = array[1]::smallint[], selected_ship = 1,
        best_completed_wave = 0, updated_at = reset_time
    from auth.users as player_account
    where player_progress.user_id = player_account.id
      and lower(coalesce(player_account.raw_app_meta_data ->> 'cv_profile', '')) = any(target_nicknames);
  return jsonb_build_object('category', target_category, 'players_reset', cardinality(target_nicknames), 'reset_at', reset_time);
end;
$$;

create or replace function public.starfall_admin_reset_all_daily_missions()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  reset_time timestamptz := clock_timestamp();
  today_in_brazil date := (reset_time at time zone 'America/Sao_Paulo')::date;
  target_nicknames text[] := array[
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'educvv dev', 'educvv dev1', 'adm', 'poder'
  ]::text[];
  reset_count integer := 0;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas a conta autenticada Poder pode redefinir as missões diárias.' using errcode = '42501';
  end if;

  insert into public.starfall_settings (nickname)
    select players.nickname from unnest(target_nicknames) as players(nickname)
    on conflict (nickname) do nothing;

  update public.starfall_settings
    set daily_mission_date = today_in_brazil,
        daily_mission_kills = 0,
        daily_mission_waves = 0,
        daily_mission_score = 0,
        daily_mission_claimed = '{}',
        daily_login_date = null,
        daily_mission_reset_at = reset_time,
        updated_at = reset_time
    where nickname = any(target_nicknames);
  get diagnostics reset_count = row_count;

  return jsonb_build_object('profiles_reset', reset_count, 'reset_at', reset_time, 'mission_date', today_in_brazil);
end;
$$;

revoke all on function public.starfall_admin_reset_scores() from public, anon, authenticated;
revoke all on function public.starfall_admin_reset_pilot_score(text) from public, anon, authenticated;
revoke all on function public.starfall_admin_reset_all_players_progress(text) from public, anon, authenticated;
revoke all on function public.starfall_admin_reset_all_daily_missions() from public, anon, authenticated;
revoke all on function public.starfall_admin_reset_player_progress(text, text) from public, anon, authenticated;
revoke all on function public.starfall_admin_move_score(text, integer) from public, anon, authenticated;
grant execute on function public.starfall_admin_reset_scores() to authenticated;
grant execute on function public.starfall_admin_reset_pilot_score(text) to authenticated;
grant execute on function public.starfall_admin_reset_all_players_progress(text) to authenticated;
grant execute on function public.starfall_admin_reset_all_daily_missions() to authenticated;
grant execute on function public.starfall_admin_reset_player_progress(text, text) to authenticated;
grant execute on function public.starfall_admin_move_score(text, integer) to authenticated;

-- Progresso privado do hangar: códigos 1-15 identificam as naves pela ordem atual.
-- 1 Aurora, 2 Aegis, 3 Chronos, 4 Tempestade, 5 Flashblade,
-- 6 Bastião Rubro, 7 Eclipse, 8 Tigrum (ID interno saurion), 9 Prisma Real (somente educvv),
-- 10 Ferrum, 11 reservado para a forma interna Mahoraga, 12 Umbra,
-- 13 Flame Storm, 14 Saurion, 15 Vulture.
create table if not exists public.starfall_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  unlocked_ships smallint[] not null default array[1]::smallint[],
  selected_ship smallint not null default 1 check (selected_ship between 1 and 15),
  best_completed_wave integer not null default 0 check (best_completed_wave >= 0),
  ship_spin_free_used boolean not null default false,
  ship_spin_bonus_credits integer not null default 0 check (ship_spin_bonus_credits between 0 and 10000),
  ship_spin_last_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.starfall_profiles
  add column if not exists ship_spin_free_used boolean not null default false,
  add column if not exists ship_spin_bonus_credits integer not null default 0 check (ship_spin_bonus_credits between 0 and 10000),
  add column if not exists ship_spin_last_at timestamptz;

-- Atualiza a faixa para incluir Prisma Real, Ferrum e Umbra em projetos já existentes.
alter table public.starfall_profiles drop constraint if exists starfall_profiles_selected_ship_check;
alter table public.starfall_profiles add constraint starfall_profiles_selected_ship_check
  check (selected_ship between 1 and 15);

alter table public.starfall_profiles enable row level security;

drop policy if exists "Owner can manage Starfall profile" on public.starfall_profiles;
create policy "Owner can manage Starfall profile"
  on public.starfall_profiles for all to authenticated
  using (auth.uid() = user_id and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv')
  with check (auth.uid() = user_id and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv');

revoke all on public.starfall_profiles from anon, authenticated;
grant select, insert, update on public.starfall_profiles to authenticated;

-- Preferências sincronizadas pelo apelido para os perfis de teste do placar.
-- Os apelidos de teste não têm login individual; qualquer pessoa que use um
-- desses apelidos pode alterar suas preferências, como já ocorre no placar.
create table if not exists public.starfall_settings (
  nickname text primary key,
  constraint starfall_settings_nickname_check check (nickname = lower(btrim(nickname)) and nickname in (
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'educvv dev', 'educvv dev1', 'adm', 'poder'
  )),
  damage_counter_enabled boolean not null default true,
  damage_counter_x real not null default 0.89 check (damage_counter_x between 0.16 and 0.96),
  damage_counter_y real not null default 0.53 check (damage_counter_y between 0.12 and 0.88),
  eclipse_skip_video boolean not null default false,
  control_mode text not null default 'keys' check (control_mode in ('keys','touch','analog')),
  performance_mode text not null default 'normal' check (performance_mode in ('normal','light')),
  setup_complete boolean not null default false,
  selected_ship text check (selected_ship is null or selected_ship in (
    'aurora', 'training', 'aegis', 'chronos', 'tempest', 'flashblade',
    'redshift', 'eclipse', 'saurion', 'megumi', 'flamestorm', 'saurion-primal', 'vulture'
  )),
  unlocked_special_ships text[] not null default '{}'
    check (unlocked_special_ships <@ array['redshift', 'eclipse', 'saurion', 'megumi', 'vulture']::text[]),
  unlocked_store_ships text[] not null default '{}'
    check (unlocked_store_ships <@ array['aegis', 'chronos', 'tempest', 'flashblade', 'redshift', 'eclipse', 'saurion', 'saurion-primal', 'megumi', 'flamestorm', 'vulture']::text[]),
  cv_coins integer not null default 0 check (cv_coins between 0 and 10000000),
  daily_mission_date date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  daily_mission_kills integer not null default 0 check (daily_mission_kills between 0 and 10),
  daily_mission_waves integer not null default 0 check (daily_mission_waves between 0 and 3),
  daily_mission_score integer not null default 0 check (daily_mission_score between 0 and 5000),
  daily_mission_claimed text[] not null default '{}' check (daily_mission_claimed <@ array['kills', 'waves', 'score']::text[]),
  daily_mission_state jsonb not null default '{}'::jsonb check (jsonb_typeof(daily_mission_state) = 'object'),
  daily_login_date date,
  daily_login_calendar jsonb not null default '{"season":"2026-12","claims":[],"last_claim_date":"","streak":0}'::jsonb
    check (jsonb_typeof(daily_login_calendar) = 'object' and coalesce(daily_login_calendar ->> 'season', '') = '2026-12' and jsonb_typeof(coalesce(daily_login_calendar -> 'claims', '[]'::jsonb)) = 'array'),
  daily_mission_reset_at timestamptz,
  cv_coins_reset_at timestamptz,
  achievements_reset_at timestamptz,
  ships_reset_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Preferências de controle e desempenho também acompanham o apelido entre dispositivos.
alter table public.starfall_settings
  add column if not exists control_mode text not null default 'keys' check (control_mode in ('keys','touch','analog'));
alter table public.starfall_settings
  add column if not exists performance_mode text not null default 'normal' check (performance_mode in ('normal','light'));
alter table public.starfall_settings
  add column if not exists setup_complete boolean not null default false;
alter table public.starfall_settings
  add column if not exists selected_ship text;
alter table public.starfall_settings
  add column if not exists unlocked_special_ships text[] not null default '{}';
alter table public.starfall_settings
  add column if not exists unlocked_store_ships text[] not null default '{}';
alter table public.starfall_settings
  add column if not exists cv_coins integer not null default 0;
alter table public.starfall_settings
  add column if not exists daily_mission_date date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  add column if not exists daily_mission_kills integer not null default 0,
  add column if not exists daily_mission_waves integer not null default 0,
  add column if not exists daily_mission_score integer not null default 0,
  add column if not exists daily_mission_claimed text[] not null default '{}',
  add column if not exists daily_login_date date,
  add column if not exists daily_mission_reset_at timestamptz,
  add column if not exists daily_mission_state jsonb not null default '{}'::jsonb,
  add column if not exists daily_login_calendar jsonb not null default '{"season":"2026-12","claims":[],"last_claim_date":"","streak":0}'::jsonb;
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_state_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_state_check check (jsonb_typeof(daily_mission_state) = 'object');
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_login_calendar_check;
alter table public.starfall_settings add constraint starfall_settings_daily_login_calendar_check
  check (jsonb_typeof(daily_login_calendar) = 'object' and coalesce(daily_login_calendar ->> 'season', '') = '2026-12' and jsonb_typeof(coalesce(daily_login_calendar -> 'claims', '[]'::jsonb)) = 'array');
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_kills_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_kills_check check (daily_mission_kills between 0 and 10);
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_waves_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_waves_check check (daily_mission_waves between 0 and 3);
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_score_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_score_check check (daily_mission_score between 0 and 5000);
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_claimed_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_claimed_check check (daily_mission_claimed <@ array['kills', 'waves', 'score']::text[]);
alter table public.starfall_settings
  add column if not exists cv_coins_reset_at timestamptz,
  add column if not exists achievements_reset_at timestamptz,
  add column if not exists ships_reset_at timestamptz;
alter table public.starfall_settings drop constraint if exists starfall_settings_cv_coins_check;
alter table public.starfall_settings add constraint starfall_settings_cv_coins_check
  check (cv_coins between 0 and 10000000);
alter table public.starfall_settings drop constraint if exists starfall_settings_selected_ship_check;
alter table public.starfall_settings add constraint starfall_settings_selected_ship_check
  check (selected_ship is null or selected_ship in (
    'aurora', 'training', 'aegis', 'chronos', 'tempest', 'flashblade',
    'redshift', 'eclipse', 'saurion', 'megumi', 'flamestorm', 'saurion-primal', 'vulture'
  ));
alter table public.starfall_settings drop constraint if exists starfall_settings_unlocked_special_ships_check;
alter table public.starfall_settings add constraint starfall_settings_unlocked_special_ships_check
  check (unlocked_special_ships <@ array['redshift', 'eclipse', 'saurion', 'megumi', 'vulture']::text[]);
alter table public.starfall_settings drop constraint if exists starfall_settings_unlocked_store_ships_check;
alter table public.starfall_settings add constraint starfall_settings_unlocked_store_ships_check
  check (unlocked_store_ships <@ array['aegis', 'chronos', 'tempest', 'flashblade', 'redshift', 'eclipse', 'saurion', 'saurion-primal', 'megumi', 'flamestorm', 'vulture']::text[]);

-- Mantém a lista atualizada mesmo se a tabela já tiver sido criada anteriormente.
alter table public.starfall_settings drop constraint if exists starfall_settings_nickname_check;
alter table public.starfall_settings add constraint starfall_settings_nickname_check
  check (nickname = lower(btrim(nickname)) and nickname in (
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'educvv dev', 'educvv dev1', 'adm', 'poder'
  ));
alter table public.starfall_settings alter column damage_counter_enabled set default true;
alter table public.starfall_settings alter column eclipse_skip_video set default false;

alter table public.starfall_settings enable row level security;

drop policy if exists "Anyone can read Starfall settings" on public.starfall_settings;
create policy "Anyone can read Starfall settings"
  on public.starfall_settings for select to anon, authenticated using (true);

drop policy if exists "Approved pilots can add Starfall settings" on public.starfall_settings;
create policy "Approved pilots can add Starfall settings"
  on public.starfall_settings for insert to anon, authenticated
  with check (
    nickname in (
      'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k', 'johnata h',
      'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v', 'storm', 'hiago a',
      'educvv dev', 'educvv dev1', 'adm'
    )
    or (nickname = 'educvv' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv')
    or (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder')
  );

drop policy if exists "Approved pilots can update Starfall settings" on public.starfall_settings;
create policy "Approved pilots can update Starfall settings"
  on public.starfall_settings for update to anon, authenticated
  using (
    nickname in (
      'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k', 'johnata h',
      'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v', 'storm', 'hiago a',
      'educvv dev', 'educvv dev1', 'adm'
    )
    or (nickname = 'educvv' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv')
    or (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder')
  )
  with check (
    nickname in (
      'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k', 'johnata h',
      'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v', 'storm', 'hiago a',
      'educvv dev', 'educvv dev1', 'adm'
    )
    or (nickname = 'educvv' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv')
    or (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder')
  );

revoke all on public.starfall_settings from anon, authenticated;
grant select, insert, update on public.starfall_settings to anon, authenticated;

-- Padrão inicial para Nys. Se a linha ainda estiver com os valores antigos
-- do primeiro seed, atualiza uma vez sem sobrescrever preferências já alteradas.
insert into public.starfall_settings as current_settings (nickname, damage_counter_enabled, eclipse_skip_video)
values ('nys', true, false)
on conflict (nickname) do update
set damage_counter_enabled = true,
    eclipse_skip_video = false
where current_settings.damage_counter_enabled = false
  and current_settings.eclipse_skip_video = true;


