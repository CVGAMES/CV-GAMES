-- Botão de administração do perfil Poder para reabrir as missões diárias
-- e o resgate de login diário de todos os perfis Starfall autorizados.
-- As CV Coins já recebidas, naves, conquistas e recordes não são alterados.
begin;

alter table public.starfall_settings
  add column if not exists daily_mission_reset_at timestamptz;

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

  return jsonb_build_object(
    'profiles_reset', reset_count,
    'reset_at', reset_time,
    'mission_date', today_in_brazil
  );
end;
$$;

revoke all on function public.starfall_admin_reset_all_daily_missions() from public, anon, authenticated;
grant execute on function public.starfall_admin_reset_all_daily_missions() to authenticated;

commit;
notify pgrst, 'reload schema';
