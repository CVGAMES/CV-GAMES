-- Ação em lote do perfil Poder: zera moedas, conquistas Starfall e naves de todos os perfis.
-- Execute uma vez no SQL Editor do Supabase após starfall-player-progress-admin-migration.sql.
begin;

-- Completa as colunas usadas pelo progresso diário em bancos que ainda estão
-- com uma versão anterior da tabela. Os valores existentes são preservados.
alter table public.starfall_championship_progress
  add column if not exists cv_coins integer not null default 0,
  add column if not exists tickets integer not null default 0,
  add column if not exists unlocked_ships text[] not null default '{}',
  add column if not exists updated_at timestamptz not null default now();

alter table public.starfall_championship_progress
  drop constraint if exists starfall_championship_progress_cv_coins_check;
alter table public.starfall_championship_progress
  add constraint starfall_championship_progress_cv_coins_check
  check (cv_coins between 0 and 10000000);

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
    set cv_coins = 0,
        cv_coins_reset_at = reset_time,
        achievements_reset_at = reset_time,
        ships_reset_at = reset_time,
        selected_ship = 'aurora',
        unlocked_special_ships = '{}',
        unlocked_store_ships = '{}',
        updated_at = reset_time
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

  return jsonb_build_object(
    'category', target_category,
    'players_reset', cardinality(target_nicknames),
    'reset_at', reset_time
  );
end;
$$;

revoke all on function public.starfall_admin_reset_all_players_progress(text) from public, anon, authenticated;
grant execute on function public.starfall_admin_reset_all_players_progress(text) to authenticated;

commit;

notify pgrst, 'reload schema';
