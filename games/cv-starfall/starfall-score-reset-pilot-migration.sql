-- Permite que a conta administrativa Poder remova o recorde de um piloto por vez.
-- Execute uma vez no SQL Editor do Supabase antes de publicar a atualização.
begin;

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

revoke all on function public.starfall_admin_reset_pilot_score(text) from public, anon, authenticated;
grant execute on function public.starfall_admin_reset_pilot_score(text) to authenticated;

commit;

