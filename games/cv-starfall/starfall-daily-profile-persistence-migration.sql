-- Salva o progresso diário e os resgates por perfil autorizado, sem depender
-- do armazenamento local nem da janela do campeonato.
-- Pode ser executada mais de uma vez; não apaga moedas nem progresso existente.
begin;

alter table public.starfall_settings
  add column if not exists cv_coins integer not null default 0,
  add column if not exists cv_coins_reset_at timestamptz,
  add column if not exists unlocked_store_ships text[] not null default '{}',
  add column if not exists daily_mission_date date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  add column if not exists daily_mission_kills integer not null default 0,
  add column if not exists daily_mission_waves integer not null default 0,
  add column if not exists daily_mission_score integer not null default 0,
  add column if not exists daily_mission_claimed text[] not null default '{}',
  add column if not exists daily_login_date date,
  add column if not exists daily_mission_reset_at timestamptz;

alter table public.starfall_settings drop constraint if exists starfall_settings_cv_coins_check;
alter table public.starfall_settings add constraint starfall_settings_cv_coins_check
  check (cv_coins between 0 and 10000000);
alter table public.starfall_settings drop constraint if exists starfall_settings_unlocked_store_ships_check;
alter table public.starfall_settings add constraint starfall_settings_unlocked_store_ships_check
  check (unlocked_store_ships <@ array[
    'aegis', 'chronos', 'tempest', 'flashblade', 'redshift', 'eclipse', 'saurion',
    'saurion-primal', 'megumi', 'flamestorm', 'vulture'
  ]::text[]);
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_kills_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_kills_check
  check (daily_mission_kills between 0 and 10);
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_waves_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_waves_check
  check (daily_mission_waves between 0 and 3);
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_score_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_score_check
  check (daily_mission_score between 0 and 5000);
alter table public.starfall_settings drop constraint if exists starfall_settings_daily_mission_claimed_check;
alter table public.starfall_settings add constraint starfall_settings_daily_mission_claimed_check
  check (daily_mission_claimed <@ array['kills', 'waves', 'score']::text[]);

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
      'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
      'storm', 'hiago a', 'educvv dev', 'educvv dev1', 'adm'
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
      'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
      'storm', 'hiago a', 'educvv dev', 'educvv dev1', 'adm'
    )
    or (nickname = 'educvv' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv')
    or (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder')
  )
  with check (
    nickname in (
      'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k', 'johnata h',
      'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
      'storm', 'hiago a', 'educvv dev', 'educvv dev1', 'adm'
    )
    or (nickname = 'educvv' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv')
    or (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder')
  );

revoke all on public.starfall_settings from anon, authenticated;
grant select, insert, update on public.starfall_settings to anon, authenticated;
commit;
