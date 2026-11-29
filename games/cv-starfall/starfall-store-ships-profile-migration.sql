-- Persiste as naves conquistadas na roleta em starfall_settings por perfil.
-- Seguro para reaplicar e preserva os desbloqueios já gravados.
begin;

alter table public.starfall_settings
  add column if not exists unlocked_store_ships text[] not null default '{}';

alter table public.starfall_settings
  drop constraint if exists starfall_settings_unlocked_store_ships_check;
alter table public.starfall_settings
  add constraint starfall_settings_unlocked_store_ships_check
  check (unlocked_store_ships <@ array[
    'aegis', 'chronos', 'tempest', 'flashblade', 'redshift', 'eclipse', 'saurion',
    'saurion-primal', 'megumi', 'flamestorm', 'vulture'
  ]::text[]);

grant select, insert, update on public.starfall_settings to anon, authenticated;
commit;
