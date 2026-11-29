-- Sincronização de CV Coins e preferências pelo apelido autorizado do Starfall.
-- Aplica uma vez no SQL Editor do projeto Supabase antes de publicar.

alter table public.starfall_settings
  add column if not exists unlocked_store_ships text[] not null default '{}';
alter table public.starfall_settings
  add column if not exists cv_coins integer not null default 0;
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

drop policy if exists "Power account can add Starfall settings" on public.starfall_settings;
create policy "Power account can add Starfall settings"
  on public.starfall_settings for insert to authenticated
  with check (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder');
drop policy if exists "Power account can update Starfall settings" on public.starfall_settings;
create policy "Power account can update Starfall settings"
  on public.starfall_settings for update to authenticated
  using (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder')
  with check (nickname = 'poder' and (select auth.jwt() -> 'app_metadata' ->> 'cv_profile') = 'poder');
