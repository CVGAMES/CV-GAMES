-- CV STARFALL: resgates únicos de CV Coin por conquistas do jogo.
-- Executar no SQL Editor do Supabase após cv-profile-achievement-rewards-migration.sql.
begin;

create or replace function public.cv_claim_game_achievement(p_achievement_id text)
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare
  caller_id uuid:=auth.uid();
  reward integer;
  current_balance integer;
  resulting_balance integer;
  previous_reward integer;
  progress_state jsonb;
  achievement_state jsonb;
  raw_achievement_state jsonb;
  progress_entry record;
  achievement_title text;
  v_claim_key text;
  starfall_id text;
  starfall_unlocked boolean:=false;
begin
  if caller_id is null then raise exception 'Entre com Google para resgatar na conta.' using errcode='42501'; end if;
  if not exists(select 1 from public.cv_profiles where user_id=caller_id and setup_complete) then
    raise exception 'Finalize seu perfil antes de resgatar conquistas.' using errcode='42501';
  end if;

  select case p_achievement_id
    when 'primeiro-jogo' then 20 when 'explorador' then 30 when 'gamer' then 35
    when 'colecionador' then 25 when 'fiel' then 35 when 'aventureiro' then 40
    when 'veterano' then 50 when 'fa-cv-games' then 60 when 'quebra-gelo' then 35
    when 'combo-neon' then 50 when 'mestre-neon' then 75
    when 'starfall:first-flight' then 10 when 'starfall:guardian-hunter' then 25
    when 'starfall:clean-orbit' then 15 when 'starfall:daily-pilot' then 20
    when 'starfall:planet-hopper' then 30 when 'starfall:star-legend' then 40
    when 'starfall:ability-collector' then 25 else null end
    into reward;
  if reward is null then raise exception 'Conquista inválida.' using errcode='22023'; end if;
  v_claim_key:='achievement:'||p_achievement_id;

  select state into progress_state from public.cv_player_progress where user_id=caller_id;
  if p_achievement_id like 'starfall:%' then
    starfall_id:=substring(p_achievement_id from 10);
    for progress_entry in
      select key,value from jsonb_each(coalesce(progress_state,'{}'::jsonb))
      where key like 'cv-games-cv-starfall-achievements:%'
    loop
      achievement_state:='{}'::jsonb;
      begin
        if jsonb_typeof(progress_entry.value)='string' then
          achievement_state:=(progress_entry.value #>> '{}')::jsonb;
        elsif jsonb_typeof(progress_entry.value)='object' then
          achievement_state:=progress_entry.value;
        end if;
      exception when others then achievement_state:='{}'::jsonb;
      end;
      if jsonb_typeof(achievement_state->'unlocked')='object'
        and (achievement_state->'unlocked') ? starfall_id then
        starfall_unlocked:=true;
        exit;
      end if;
    end loop;
    if not starfall_unlocked then
      raise exception 'Sincronize o desbloqueio da conquista do Starfall e tente novamente.' using errcode='42501';
    end if;
  else
    raw_achievement_state:=progress_state->'cv-games-achievements';
    begin
      if jsonb_typeof(raw_achievement_state)='string' then
        achievement_state:=(raw_achievement_state #>> '{}')::jsonb;
      else achievement_state:=coalesce(raw_achievement_state,'{}'::jsonb); end if;
    exception when others then achievement_state:='{}'::jsonb;
    end;
    if not (coalesce(achievement_state->'unlocked','{}'::jsonb) ? p_achievement_id) then
      raise exception 'Sincronize o desbloqueio da conquista e tente novamente.' using errcode='42501';
    end if;
  end if;

  insert into public.cv_wallets(user_id) values(caller_id) on conflict(user_id) do nothing;
  select balance into current_balance from public.cv_wallets where user_id=caller_id for update;
  select amount into previous_reward from public.cv_wallet_claims
    where user_id=caller_id and cv_wallet_claims.claim_key=v_claim_key;
  if found then
    return jsonb_build_object('ok',true,'already_claimed',true,'amount',previous_reward,'balance',current_balance);
  end if;
  resulting_balance:=least(10000000,current_balance+reward);
  insert into public.cv_wallet_claims(user_id,claim_key,claim_date,amount)
    values(caller_id,v_claim_key,current_date,reward);
  update public.cv_wallets set balance=resulting_balance,updated_at=now() where user_id=caller_id;

  achievement_title:=case p_achievement_id
    when 'primeiro-jogo' then 'Primeiro jogo' when 'explorador' then 'Explorador'
    when 'gamer' then 'Gamer' when 'colecionador' then 'Colecionador'
    when 'fiel' then 'Fiel' when 'aventureiro' then 'Aventureiro'
    when 'veterano' then 'Veterano' when 'fa-cv-games' then 'Fã do CV GAMES'
    when 'quebra-gelo' then 'Quebra-gelo' when 'combo-neon' then 'Combo Neon'
    when 'mestre-neon' then 'Mestre Neon'
    when 'starfall:first-flight' then 'Primeiro voo · CV STARFALL'
    when 'starfall:guardian-hunter' then 'Caçador de guardiões · CV STARFALL'
    when 'starfall:clean-orbit' then 'Órbita perfeita · CV STARFALL'
    when 'starfall:daily-pilot' then 'Piloto diário · CV STARFALL'
    when 'starfall:planet-hopper' then 'Viajante galáctico · CV STARFALL'
    when 'starfall:star-legend' then 'Lenda das estrelas · CV STARFALL'
    when 'starfall:ability-collector' then 'Mestre das naves · CV STARFALL'
    else p_achievement_id end;
  insert into public.cv_wallet_ledger(user_id,event_key,kind,amount,balance_after,details)
    values(caller_id,v_claim_key,'achievement_reward',reward,resulting_balance,
      jsonb_build_object('achievement_id',p_achievement_id,'title',achievement_title));
  return jsonb_build_object('ok',true,'already_claimed',false,'amount',reward,'balance',resulting_balance);
end; $$;
revoke all on function public.cv_claim_game_achievement(text) from public,anon;
grant execute on function public.cv_claim_game_achievement(text) to authenticated;

commit;
