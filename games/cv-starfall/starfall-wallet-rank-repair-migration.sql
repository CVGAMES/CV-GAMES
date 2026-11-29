-- Repara o salvamento de CV Coins e recordes em bancos já existentes.
-- Pode ser executada novamente sem apagar saldos, desbloqueios ou recordes.
begin;

alter table public.starfall_settings
  add column if not exists cv_coins integer not null default 0;
alter table public.starfall_settings
  add column if not exists unlocked_store_ships text[] not null default '{}';
alter table public.starfall_settings drop constraint if exists starfall_settings_cv_coins_check;
alter table public.starfall_settings add constraint starfall_settings_cv_coins_check
  check (cv_coins between 0 and 10000000);
alter table public.starfall_settings drop constraint if exists starfall_settings_unlocked_store_ships_check;
alter table public.starfall_settings add constraint starfall_settings_unlocked_store_ships_check
  check (unlocked_store_ships <@ array[
    'aegis', 'chronos', 'tempest', 'flashblade', 'redshift', 'eclipse', 'saurion',
    'saurion-primal', 'megumi', 'flamestorm', 'vulture'
  ]::text[]);
alter table public.starfall_settings drop constraint if exists starfall_settings_nickname_check;
alter table public.starfall_settings add constraint starfall_settings_nickname_check
  check (nickname = lower(btrim(nickname)) and nickname in (
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'educvv dev', 'educvv dev1', 'adm', 'poder'
  ));

alter table public.starfall_settings enable row level security;
drop policy if exists "Anyone can read Starfall settings" on public.starfall_settings;
create policy "Anyone can read Starfall settings"
  on public.starfall_settings for select to anon, authenticated using (true);
drop policy if exists "Approved pilots can add Starfall settings" on public.starfall_settings;
drop policy if exists "Power account can add Starfall settings" on public.starfall_settings;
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
drop policy if exists "Power account can update Starfall settings" on public.starfall_settings;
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

alter table public.starfall_scores add column if not exists wave_started_at timestamptz;
alter table public.starfall_scores add column if not exists wave_ended_at timestamptz;
alter table public.starfall_scores add column if not exists rank_order integer;
alter table public.starfall_scores drop constraint if exists starfall_scores_nickname_check;
alter table public.starfall_scores add constraint starfall_scores_nickname_check
  check (nickname = lower(btrim(nickname)) and nickname in (
    'educvv', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'hiago a', 'poder'
  ));

alter table public.starfall_scores enable row level security;
drop policy if exists "Anyone can read Starfall top scores" on public.starfall_scores;
create policy "Anyone can read Starfall top scores"
  on public.starfall_scores for select to anon, authenticated using (true);
drop policy if exists "Test profile can add Starfall score" on public.starfall_scores;
drop policy if exists "Owner account can add Starfall score" on public.starfall_scores;
drop policy if exists "Approved test pilots can add Starfall scores" on public.starfall_scores;
drop policy if exists "Power account can add Starfall score" on public.starfall_scores;
create policy "Approved test pilots can add Starfall scores"
  on public.starfall_scores for insert to anon, authenticated
  with check (nickname in (
    'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k', 'johnata h',
    'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v', 'storm', 'hiago a'
  ));
create policy "Owner account can add Starfall score"
  on public.starfall_scores for insert to authenticated
  with check (nickname = 'educvv' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'educvv');
create policy "Power account can add Starfall score"
  on public.starfall_scores for insert to authenticated
  with check (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder');

drop policy if exists "Test profile can improve Starfall score" on public.starfall_scores;
drop policy if exists "Owner account can improve Starfall score" on public.starfall_scores;
drop policy if exists "Approved test pilots can improve Starfall scores" on public.starfall_scores;
drop policy if exists "Power account can improve Starfall score" on public.starfall_scores;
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
create policy "Power account can improve Starfall score"
  on public.starfall_scores for update to authenticated
  using (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder')
  with check (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder');

revoke all on public.starfall_scores from anon, authenticated;
grant select on public.starfall_scores to anon, authenticated;
grant insert (nickname, wave, score, elapsed_seconds, ship_id, ship_name, buff_summary, wave_started_at, wave_ended_at, updated_at) on public.starfall_scores to anon, authenticated;
grant update (wave, score, elapsed_seconds, ship_id, ship_name, buff_summary, wave_started_at, wave_ended_at, updated_at) on public.starfall_scores to anon, authenticated;

commit;

