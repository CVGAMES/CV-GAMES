-- Roleta do CV Starfall: cobra 400 CV Coins em cada giro, sem giro gratis nem espera.
-- Execute depois de starfall-ship-spin-economy-migration.sql.
-- Mantem o saldo, as naves e todo o progresso existentes.

begin;

create or replace function public.starfall_ship_spin_status()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  target_nickname text;
  current_balance integer := 0;
begin
  if caller_id is null then
    raise exception 'Entre com sua conta Google para consultar a roleta.' using errcode = '42501';
  end if;

  select nickname into target_nickname
    from public.cv_profiles
    where user_id = caller_id and setup_complete;
  if target_nickname is null then
    raise exception 'Finalize seu perfil do CV GAMES antes de girar a nave.' using errcode = '42501';
  end if;

  select coalesce(cv_coins, 0) into current_balance
    from public.starfall_settings where nickname = target_nickname;

  return jsonb_build_object('ok', true, 'balance', greatest(0, coalesce(current_balance, 0)));
end;
$$;

create or replace function public.starfall_consume_ship_spin()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  target_nickname text;
  current_balance integer := 0;
  spin_now timestamptz := clock_timestamp();
begin
  if caller_id is null then
    raise exception 'Entre com sua conta Google para girar a nave.' using errcode = '42501';
  end if;

  select nickname into target_nickname
    from public.cv_profiles
    where user_id = caller_id and setup_complete;
  if target_nickname is null then
    raise exception 'Finalize seu perfil do CV GAMES antes de girar a nave.' using errcode = '42501';
  end if;

  insert into public.starfall_settings (nickname)
    values (target_nickname) on conflict (nickname) do nothing;
  select coalesce(cv_coins, 0) into current_balance
    from public.starfall_settings where nickname = target_nickname for update;

  if coalesce(current_balance, 0) < 400 then
    return jsonb_build_object(
      'allowed', false,
      'free', false,
      'reason', 'insufficient_funds',
      'cost', 400,
      'balance', greatest(0, coalesce(current_balance, 0))
    );
  end if;

  update public.starfall_settings
    set cv_coins = current_balance - 400, updated_at = spin_now
    where nickname = target_nickname
    returning cv_coins into current_balance;

  return jsonb_build_object(
    'allowed', true,
    'free', false,
    'cost', 400,
    'balance', greatest(0, coalesce(current_balance, 0))
  );
end;
$$;

revoke all on function public.starfall_ship_spin_status() from public, anon;
revoke all on function public.starfall_consume_ship_spin() from public, anon;
grant execute on function public.starfall_ship_spin_status() to authenticated;
grant execute on function public.starfall_consume_ship_spin() to authenticated;

notify pgrst, 'reload schema';
commit;
