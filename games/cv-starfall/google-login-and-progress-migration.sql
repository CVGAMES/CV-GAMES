-- CV GAMES: contas Google, nick único, progresso por conta e recomeço geral.
-- Execute uma vez no SQL Editor do Supabase depois das migrações atuais do Starfall.
begin;

create table if not exists public.cv_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  nickname_display text not null,
  avatar_url text,
  setup_complete boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cv_profiles_nickname_format check (
    nickname = lower(btrim(regexp_replace(nickname, '\s+', ' ', 'g')))
    and char_length(nickname) between 3 and 24
    and nickname ~ '^[[:alnum:]_ .-]+$'
  )
);

create unique index if not exists cv_profiles_nickname_unique
  on public.cv_profiles (lower(nickname));

alter table public.cv_profiles enable row level security;
drop policy if exists "Players can read their own CV profile" on public.cv_profiles;
create policy "Players can read their own CV profile"
  on public.cv_profiles for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Poder can read CV profiles for account administration" on public.cv_profiles;
create policy "Poder can read CV profiles for account administration"
  on public.cv_profiles for select to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') = 'poder');
drop policy if exists "Players can update their CV avatar" on public.cv_profiles;
create policy "Players can update their CV avatar"
  on public.cv_profiles for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.cv_profiles from anon, authenticated;
grant select on public.cv_profiles to authenticated;
grant update (avatar_url, updated_at) on public.cv_profiles to authenticated;

create or replace function public.cv_claim_nickname(p_nickname text, p_avatar_url text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  display_name text := btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g'));
  normalized_name text := lower(display_name);
  existing public.cv_profiles%rowtype;
  saved public.cv_profiles%rowtype;
  safe_avatar text := nullif(left(coalesce(p_avatar_url, ''), 1000), '');
begin
  if caller_id is null then
    raise exception 'Entre com uma conta Google para escolher o nick.' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') <> 'google'
    and not (coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb) ? 'google')
    and not exists (
      select 1 from auth.identities linked_google_identity
      where linked_google_identity.user_id = caller_id and linked_google_identity.provider = 'google'
    ) then
    raise exception 'Use uma conta Google para criar o perfil do CV GAMES.' using errcode = '42501';
  end if;
  if char_length(display_name) < 3 or char_length(display_name) > 24
    or normalized_name !~ '^[[:alnum:]_ .-]+$' then
    raise exception 'O nick precisa ter de 3 a 24 caracteres e usar letras, números, espaço, ponto, hífen ou sublinhado.' using errcode = '22023';
  end if;
  if normalized_name in ('poder', 'admin', 'administrator', 'administrador', 'adm')
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Esse nick é reservado para o perfil Poder.' using errcode = '42501';
  end if;
  if safe_avatar is not null and safe_avatar !~ '^https://' then safe_avatar := null; end if;

  select * into existing from public.cv_profiles where user_id = caller_id for update;
  if found then
    if existing.nickname <> normalized_name then
      raise exception 'O nick de uma conta configurada não pode ser trocado por este formulário.' using errcode = '22023';
    end if;
    update public.cv_profiles set
      avatar_url = coalesce(safe_avatar, avatar_url),
      setup_complete = true,
      updated_at = now()
      where user_id = caller_id returning * into saved;
  else
    insert into public.cv_profiles (user_id, nickname, nickname_display, avatar_url, setup_complete)
      values (caller_id, normalized_name, display_name, safe_avatar, true)
      returning * into saved;
  end if;
  return jsonb_build_object(
    'user_id', saved.user_id,
    'nickname', saved.nickname,
    'nickname_display', saved.nickname_display,
    'avatar_url', saved.avatar_url,
    'setup_complete', saved.setup_complete,
    'updated_at', saved.updated_at
  );
end;
$$;
revoke all on function public.cv_claim_nickname(text, text) from public, anon;
grant execute on function public.cv_claim_nickname(text, text) to authenticated;

create or replace function public.cv_is_own_nickname(p_nickname text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null and exists (
    select 1 from public.cv_profiles p
    where p.user_id = auth.uid() and p.nickname = lower(btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g')))
      and p.setup_complete
  );
$$;
revoke all on function public.cv_is_own_nickname(text) from public, anon;
grant execute on function public.cv_is_own_nickname(text) to authenticated;

create table if not exists public.cv_player_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.cv_player_progress enable row level security;
drop policy if exists "Players manage their own CV progress" on public.cv_player_progress;
drop policy if exists "Players read their own CV progress" on public.cv_player_progress;
create policy "Players read their own CV progress"
  on public.cv_player_progress for select to authenticated using (auth.uid() = user_id);
revoke all on public.cv_player_progress from public, anon, authenticated;
grant select on public.cv_player_progress to authenticated;

create or replace function public.cv_merge_progress_state(existing_state jsonb, incoming_state jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  merged jsonb;
  field_name text;
begin
  if existing_state is null then return coalesce(incoming_state, '{}'::jsonb); end if;
  if incoming_state is null then return existing_state; end if;
  if jsonb_typeof(existing_state) = 'object' and jsonb_typeof(incoming_state) = 'object' then
    merged := '{}'::jsonb;
    for field_name in select key from jsonb_object_keys(existing_state || incoming_state) as fields(key) loop
      merged := merged || jsonb_build_object(field_name,
        public.cv_merge_progress_state(existing_state -> field_name, incoming_state -> field_name));
    end loop;
    return merged;
  end if;
  if jsonb_typeof(existing_state) = 'array' and jsonb_typeof(incoming_state) = 'array' then
    select coalesce(jsonb_agg(items.item order by items.position), '[]'::jsonb) into merged
      from (
        select item, min(position) as position
        from (
          select item, ordinal::bigint as position
            from jsonb_array_elements(existing_state) with ordinality as existing_items(item, ordinal)
          union all
          select item, jsonb_array_length(existing_state)::bigint + ordinal::bigint as position
            from jsonb_array_elements(incoming_state) with ordinality as incoming_items(item, ordinal)
        ) as combined_items
        group by item
      ) as items;
    return merged;
  end if;
  if jsonb_typeof(existing_state) = 'number' and jsonb_typeof(incoming_state) = 'number' then
    return to_jsonb(greatest(existing_state::text::numeric, incoming_state::text::numeric));
  end if;
  return incoming_state;
end;
$$;
revoke all on function public.cv_merge_progress_state(jsonb, jsonb) from public, anon, authenticated;

create or replace function public.cv_merge_player_progress(p_state jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  saved_state jsonb;
begin
  if caller_id is null then raise exception 'Entre com sua conta para sincronizar o progresso.' using errcode = '42501'; end if;
  if jsonb_typeof(p_state) <> 'object' then raise exception 'O progresso da conta tem formato inválido.' using errcode = '22023'; end if;
  if not exists (select 1 from public.cv_profiles where user_id = caller_id and setup_complete) then
    raise exception 'Finalize seu perfil antes de sincronizar o progresso.' using errcode = '42501';
  end if;
  insert into public.cv_player_progress (user_id, state, updated_at)
    values (caller_id, p_state, now())
    on conflict (user_id) do update set
      state = public.cv_merge_progress_state(public.cv_player_progress.state, excluded.state),
      updated_at = excluded.updated_at
    returning state into saved_state;
  return saved_state;
end;
$$;
revoke all on function public.cv_merge_player_progress(jsonb) from public, anon;
grant execute on function public.cv_merge_player_progress(jsonb) to authenticated;

-- O perfil Poder administra qualquer nick Google cadastrado, sem listas fixas.
create or replace function public.starfall_admin_reset_player_progress(p_nickname text, p_category text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  target_nickname text := lower(btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g')));
  target_category text := lower(btrim(coalesce(p_category, '')));
  reset_time timestamptz := clock_timestamp();
  target_user uuid;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas a conta autenticada Poder pode redefinir o progresso.' using errcode = '42501';
  end if;
  select user_id into target_user from public.cv_profiles where nickname = target_nickname and setup_complete;
  if target_user is null then raise exception 'O perfil Google informado não existe.' using errcode = '22023'; end if;
  if target_category not in ('coins', 'achievements', 'ships') then
    raise exception 'Escolha moedas, conquistas ou naves.' using errcode = '22023';
  end if;
  insert into public.starfall_settings (nickname) values (target_nickname) on conflict (nickname) do nothing;
  if target_category = 'coins' then
    update public.starfall_settings set cv_coins = 0, cv_coins_reset_at = reset_time, updated_at = reset_time where nickname = target_nickname;
    if to_regclass('public.starfall_championship_progress') is not null then
      execute 'update public.starfall_championship_progress set cv_coins = 0, tickets = 0, updated_at = $1 where nickname = $2' using reset_time, target_nickname;
    end if;
  elsif target_category = 'achievements' then
    update public.starfall_settings set achievements_reset_at = reset_time, updated_at = reset_time where nickname = target_nickname;
  else
    update public.starfall_settings set selected_ship = 'aurora', unlocked_special_ships = '{}', unlocked_store_ships = '{}', ships_reset_at = reset_time, updated_at = reset_time where nickname = target_nickname;
    if to_regclass('public.starfall_championship_progress') is not null then
      execute 'update public.starfall_championship_progress set unlocked_ships = ''{}'', updated_at = $1 where nickname = $2' using reset_time, target_nickname;
    end if;
    update public.starfall_profiles set unlocked_ships = array[1]::smallint[], selected_ship = 1,
      best_completed_wave = 0, updated_at = reset_time where user_id = target_user;
  end if;
  return jsonb_build_object('nickname', target_nickname, 'category', target_category, 'reset_at', reset_time);
end;
$$;
revoke all on function public.starfall_admin_reset_player_progress(text, text) from public, anon, authenticated;
grant execute on function public.starfall_admin_reset_player_progress(text, text) to authenticated;

create or replace function public.starfall_admin_reset_pilot_score(p_nickname text)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  target_nickname text := lower(btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g')));
  deleted_count integer;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas o perfil autenticado Poder pode zerar o rank de um piloto.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cv_profiles where nickname = target_nickname and setup_complete) then
    raise exception 'O perfil Google informado não existe.' using errcode = '22023';
  end if;
  delete from public.starfall_scores where nickname = target_nickname;
  get diagnostics deleted_count = row_count;
  return deleted_count > 0;
end;
$$;
revoke all on function public.starfall_admin_reset_pilot_score(text) from public, anon, authenticated;
grant execute on function public.starfall_admin_reset_pilot_score(text) to authenticated;

create or replace function public.starfall_admin_reset_all_players_progress(p_category text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  reset_time timestamptz := clock_timestamp();
  target_nicknames text[];
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas a conta autenticada Poder pode redefinir o progresso.' using errcode = '42501';
  end if;
  if lower(btrim(coalesce(p_category, ''))) <> 'all' then
    raise exception 'Esta ação em lote aceita somente a redefinição completa.' using errcode = '22023';
  end if;
  select coalesce(array_agg(nickname), '{}'::text[]) into target_nicknames from public.cv_profiles where setup_complete;
  insert into public.starfall_settings (nickname)
    select player_nickname from unnest(target_nicknames) as players(player_nickname) on conflict (nickname) do nothing;
  update public.starfall_settings set cv_coins = 0, cv_coins_reset_at = reset_time,
    achievements_reset_at = reset_time, ships_reset_at = reset_time, selected_ship = 'aurora',
    unlocked_special_ships = '{}', unlocked_store_ships = '{}', updated_at = reset_time
    where nickname = any(target_nicknames);
  if to_regclass('public.starfall_championship_progress') is not null then
    execute 'update public.starfall_championship_progress set cv_coins = 0, tickets = 0, unlocked_ships = ''{}'', updated_at = $1 where nickname = any($2)' using reset_time, target_nicknames;
  end if;
  update public.starfall_profiles as progress set unlocked_ships = array[1]::smallint[], selected_ship = 1,
    best_completed_wave = 0, updated_at = reset_time from public.cv_profiles as profile
    where progress.user_id = profile.user_id and profile.setup_complete;
  return jsonb_build_object('category', 'all', 'players_reset', cardinality(target_nicknames), 'reset_at', reset_time);
end;
$$;
revoke all on function public.starfall_admin_reset_all_players_progress(text) from public, anon, authenticated;
grant execute on function public.starfall_admin_reset_all_players_progress(text) to authenticated;

create or replace function public.starfall_admin_reset_all_daily_missions()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  reset_time timestamptz := clock_timestamp();
  today_in_brazil date := (reset_time at time zone 'America/Sao_Paulo')::date;
  target_nicknames text[];
  reset_count integer := 0;
begin
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Apenas a conta autenticada Poder pode redefinir as missões diárias.' using errcode = '42501';
  end if;
  select coalesce(array_agg(nickname), '{}'::text[]) into target_nicknames from public.cv_profiles where setup_complete;
  insert into public.starfall_settings (nickname)
    select player_nickname from unnest(target_nicknames) as players(player_nickname) on conflict (nickname) do nothing;
  update public.starfall_settings set daily_mission_date = today_in_brazil, daily_mission_kills = 0,
    daily_mission_waves = 0, daily_mission_score = 0, daily_mission_claimed = '{}', daily_login_date = null,
    daily_mission_reset_at = reset_time, updated_at = reset_time where nickname = any(target_nicknames);
  get diagnostics reset_count = row_count;
  return jsonb_build_object('profiles_reset', reset_count, 'reset_at', reset_time, 'mission_date', today_in_brazil);
end;
$$;
revoke all on function public.starfall_admin_reset_all_daily_missions() from public, anon, authenticated;
grant execute on function public.starfall_admin_reset_all_daily_missions() to authenticated;

-- O nick continua único na tabela de perfis; o placar agora aceita qualquer
-- nick cujo dono esteja autenticado e seja o dono daquela linha.
alter table public.starfall_scores drop constraint if exists starfall_scores_nickname_check;
alter table public.starfall_scores add constraint starfall_scores_nickname_check
  check (nickname = lower(btrim(regexp_replace(nickname, '\s+', ' ', 'g')))
    and char_length(nickname) between 3 and 24 and nickname ~ '^[[:alnum:]_ .-]+$');
alter table public.starfall_scores enable row level security;
do $$ declare policy_row record; begin
  for policy_row in select policyname from pg_policies where schemaname='public' and tablename='starfall_scores'
  loop execute format('drop policy if exists %I on public.starfall_scores', policy_row.policyname); end loop;
end $$;
create policy "Anyone can read Starfall top scores" on public.starfall_scores
  for select to anon, authenticated using (true);
create policy "Google players can add their own Starfall score" on public.starfall_scores
  for insert to authenticated with check (public.cv_is_own_nickname(nickname));
create policy "Google players can improve their own Starfall score" on public.starfall_scores
  for update to authenticated using (public.cv_is_own_nickname(nickname))
  with check (public.cv_is_own_nickname(nickname));
revoke all on public.starfall_scores from anon, authenticated;
grant select on public.starfall_scores to anon, authenticated;
grant insert (nickname, wave, score, elapsed_seconds, ship_id, ship_name, buff_summary, wave_started_at, wave_ended_at, updated_at) on public.starfall_scores to authenticated;
grant update (wave, score, elapsed_seconds, ship_id, ship_name, buff_summary, wave_started_at, wave_ended_at, updated_at) on public.starfall_scores to authenticated;

alter table public.starfall_settings drop constraint if exists starfall_settings_nickname_check;
alter table public.starfall_settings add constraint starfall_settings_nickname_check
  check (nickname = lower(btrim(regexp_replace(nickname, '\s+', ' ', 'g')))
    and char_length(nickname) between 3 and 24 and nickname ~ '^[[:alnum:]_ .-]+$');
alter table public.starfall_settings enable row level security;
do $$ declare policy_row record; begin
  for policy_row in select policyname from pg_policies where schemaname='public' and tablename='starfall_settings'
  loop execute format('drop policy if exists %I on public.starfall_settings', policy_row.policyname); end loop;
end $$;
create policy "Google players can read their own Starfall settings" on public.starfall_settings
  for select to authenticated using (public.cv_is_own_nickname(nickname));
create policy "Google players can add their own Starfall settings" on public.starfall_settings
  for insert to authenticated with check (public.cv_is_own_nickname(nickname));
create policy "Google players can update their own Starfall settings" on public.starfall_settings
  for update to authenticated using (public.cv_is_own_nickname(nickname))
  with check (public.cv_is_own_nickname(nickname));
revoke all on public.starfall_settings from anon, authenticated;
grant select, insert, update on public.starfall_settings to authenticated;

-- O arquivo do campeonato é instalado por uma migração própria existente.
do $$
begin
  if to_regclass('public.starfall_championship_progress') is not null then
    execute 'alter table public.starfall_championship_progress drop constraint if exists starfall_championship_progress_nickname_check';
    execute 'alter table public.starfall_championship_progress add constraint starfall_championship_progress_nickname_check check (nickname = lower(btrim(regexp_replace(nickname, ''\s+'', '' '', ''g''))) and char_length(nickname) between 3 and 24 and nickname ~ ''^[[:alnum:]_ .-]+$'')';
    execute 'alter table public.starfall_championship_progress enable row level security';
    execute 'drop policy if exists "Anyone can read championship progress" on public.starfall_championship_progress';
    execute 'drop policy if exists "Approved pilots can add championship progress" on public.starfall_championship_progress';
    execute 'drop policy if exists "Approved pilots can update championship progress" on public.starfall_championship_progress';
    execute 'create policy "Google players manage their own championship progress" on public.starfall_championship_progress for all to authenticated using (public.cv_is_own_nickname(nickname)) with check (public.cv_is_own_nickname(nickname))';
    execute 'revoke all on public.starfall_championship_progress from anon, authenticated';
    execute 'grant select, insert, update on public.starfall_championship_progress to authenticated';
  end if;
  if to_regclass('public.starfall_championship_scores') is not null then
    execute 'alter table public.starfall_championship_scores drop constraint if exists starfall_championship_scores_nickname_check';
    execute 'alter table public.starfall_championship_scores add constraint starfall_championship_scores_nickname_check check (nickname = lower(btrim(regexp_replace(nickname, ''\s+'', '' '', ''g''))) and char_length(nickname) between 3 and 24 and nickname ~ ''^[[:alnum:]_ .-]+$'')';
    execute 'alter table public.starfall_championship_scores enable row level security';
    execute 'drop policy if exists "Anyone can read championship scores" on public.starfall_championship_scores';
    execute 'drop policy if exists "Approved pilots can add championship scores" on public.starfall_championship_scores';
    execute 'drop policy if exists "Approved pilots can update championship scores" on public.starfall_championship_scores';
    execute 'create policy "Anyone can read championship scores" on public.starfall_championship_scores for select to anon, authenticated using (true)';
    execute 'create policy "Google players can add their own championship scores" on public.starfall_championship_scores for insert to authenticated with check (public.cv_is_own_nickname(nickname))';
    execute 'create policy "Google players can update their own championship scores" on public.starfall_championship_scores for update to authenticated using (public.cv_is_own_nickname(nickname)) with check (public.cv_is_own_nickname(nickname))';
    execute 'revoke all on public.starfall_championship_scores from anon, authenticated';
    execute 'grant select on public.starfall_championship_scores to anon, authenticated';
    execute 'grant insert, update on public.starfall_championship_scores to authenticated';
  end if;
end $$;

-- Apenas a conta com a claim app_metadata.cv_profile = "poder" conserva
-- ferramentas administrativas. A antiga conta proprietária deixa de ter um
-- segundo conjunto de permissões no jogo.
alter table public.starfall_profiles enable row level security;
do $$ declare policy_row record; begin
  for policy_row in select policyname from pg_policies where schemaname='public' and tablename='starfall_profiles'
  loop execute format('drop policy if exists %I on public.starfall_profiles', policy_row.policyname); end loop;
end $$;
create policy "Google players manage their own Starfall hangar" on public.starfall_profiles
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.starfall_profiles from anon, authenticated;
grant select, insert, update on public.starfall_profiles to authenticated;

-- Limpa o progresso legado solicitado. Perfis e nicks continuam reservados;
-- placares, moedas, conquistas e naves começam novamente do zero.
delete from public.starfall_scores;
delete from public.cv_player_progress;
update public.starfall_settings set
  cv_coins = 0,
  cv_coins_reset_at = now(),
  achievements_reset_at = now(),
  ships_reset_at = now(),
  selected_ship = 'aurora',
  unlocked_special_ships = '{}',
  unlocked_store_ships = '{}',
  daily_mission_date = (now() at time zone 'America/Sao_Paulo')::date,
  daily_mission_kills = 0,
  daily_mission_waves = 0,
  daily_mission_score = 0,
  daily_mission_claimed = '{}',
  daily_login_date = null,
  daily_mission_reset_at = now(),
  updated_at = now();
update public.starfall_profiles set
  unlocked_ships = array[1]::smallint[], selected_ship = 1,
  best_completed_wave = 0, updated_at = now();
do $$
begin
  if to_regclass('public.starfall_championship_scores') is not null then
    execute 'delete from public.starfall_championship_scores';
  end if;
  if to_regclass('public.starfall_championship_progress') is not null then
    execute 'update public.starfall_championship_progress set mission_date = (now() at time zone ''America/Sao_Paulo'')::date, kills = 0, waves = 0, score = 0, claimed = ''{}'', tickets = 0, cv_coins = 0, unlocked_ships = ''{}'', bonus_date = null, updated_at = now()';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
