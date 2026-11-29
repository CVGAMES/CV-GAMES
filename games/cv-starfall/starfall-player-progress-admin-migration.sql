-- Ferramentas do perfil Poder para redefinir moedas, conquistas ou naves de um piloto.
-- Execute uma vez no SQL Editor do Supabase antes de publicar a página Perfil.
begin;

alter table public.starfall_settings
  add column if not exists cv_coins_reset_at timestamptz,
  add column if not exists achievements_reset_at timestamptz,
  add column if not exists ships_reset_at timestamptz;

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

  insert into public.starfall_settings (nickname)
  values (target_nickname)
  on conflict (nickname) do nothing;

  if target_category = 'coins' then
    update public.starfall_settings
      set cv_coins = 0, cv_coins_reset_at = reset_time, updated_at = reset_time
      where nickname = target_nickname;
    update public.starfall_championship_progress
      set cv_coins = 0, tickets = 0, updated_at = reset_time
      where nickname = target_nickname;
  elsif target_category = 'achievements' then
    update public.starfall_settings
      set achievements_reset_at = reset_time, updated_at = reset_time
      where nickname = target_nickname;
  else
    update public.starfall_settings
      set selected_ship = 'aurora', unlocked_special_ships = '{}', unlocked_store_ships = '{}',
          ships_reset_at = reset_time, updated_at = reset_time
      where nickname = target_nickname;
    update public.starfall_championship_progress
      set unlocked_ships = '{}', updated_at = reset_time
      where nickname = target_nickname;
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

revoke all on function public.starfall_admin_reset_player_progress(text, text) from public, anon, authenticated;
grant execute on function public.starfall_admin_reset_player_progress(text, text) to authenticated;

commit;
