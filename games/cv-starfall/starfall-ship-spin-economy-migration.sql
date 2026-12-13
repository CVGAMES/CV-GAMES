-- Roleta de naves: um giro grátis por conta e, depois, um giro por 48 horas.
-- Execute depois do schema do CV Starfall e da migração de login Google/perfis.
-- Não remove moedas, naves, recordes ou progresso existente.

begin;

alter table public.starfall_profiles
  add column if not exists ship_spin_free_used boolean not null default false,
  add column if not exists ship_spin_last_at timestamptz;

create or replace function public.starfall_ship_spin_status()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  target_nickname text;
  free_used boolean := false;
  last_spin timestamptz;
  current_balance integer := 0;
  cooldown_ends timestamptz;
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

  select ship_spin_free_used, ship_spin_last_at into free_used, last_spin
    from public.starfall_profiles where user_id = caller_id;
  select cv_coins into current_balance
    from public.starfall_settings where nickname = target_nickname;

  if last_spin is not null then cooldown_ends := last_spin + interval '48 hours'; end if;
  return jsonb_build_object(
    'ok', true,
    'free_available', not coalesce(free_used, false),
    'last_spin_at', last_spin,
    'cooldown_ends_at', cooldown_ends,
    'remaining_seconds', case when cooldown_ends is null then 0 else greatest(0, ceil(extract(epoch from (cooldown_ends - now())))::integer) end,
    'balance', greatest(0, coalesce(current_balance, 0))
  );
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
  free_used boolean := false;
  last_spin timestamptz;
  current_balance integer := 0;
  cooldown_ends timestamptz;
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

  insert into public.starfall_profiles (user_id)
    values (caller_id) on conflict (user_id) do nothing;
  select ship_spin_free_used, ship_spin_last_at into free_used, last_spin
    from public.starfall_profiles where user_id = caller_id for update;

  insert into public.starfall_settings (nickname)
    values (target_nickname) on conflict (nickname) do nothing;
  select cv_coins into current_balance
    from public.starfall_settings where nickname = target_nickname for update;

  if not coalesce(free_used, false) then
    update public.starfall_profiles
      set ship_spin_free_used = true, ship_spin_last_at = spin_now, updated_at = spin_now
      where user_id = caller_id;
    return jsonb_build_object(
      'allowed', true, 'free', true, 'cost', 0,
      'free_available', false, 'last_spin_at', spin_now,
      'cooldown_ends_at', spin_now + interval '48 hours',
      'balance', greatest(0, coalesce(current_balance, 0))
    );
  end if;

  cooldown_ends := last_spin + interval '48 hours';
  if last_spin is not null and spin_now < cooldown_ends then
    return jsonb_build_object(
      'allowed', false, 'free', false, 'reason', 'cooldown',
      'free_available', false, 'last_spin_at', last_spin,
      'cooldown_ends_at', cooldown_ends,
      'balance', greatest(0, coalesce(current_balance, 0))
    );
  end if;

  if coalesce(current_balance, 0) < 400 then
    return jsonb_build_object(
      'allowed', false, 'free', false, 'reason', 'insufficient_funds',
      'free_available', false, 'last_spin_at', last_spin,
      'cooldown_ends_at', cooldown_ends,
      'balance', greatest(0, coalesce(current_balance, 0))
    );
  end if;

  update public.starfall_settings
    set cv_coins = cv_coins - 400, updated_at = spin_now
    where nickname = target_nickname
    returning cv_coins into current_balance;
  update public.starfall_profiles
    set ship_spin_last_at = spin_now, updated_at = spin_now
    where user_id = caller_id;

  return jsonb_build_object(
    'allowed', true, 'free', false, 'cost', 400,
    'free_available', false, 'last_spin_at', spin_now,
    'cooldown_ends_at', spin_now + interval '48 hours',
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
