-- CV GAMES: resgates únicos de recompensas de conquistas e nick reservado.
-- Executar no SQL Editor do Supabase após cv-shared-profile-economy-migration.sql.
begin;

-- O nick genérico representa somente o modo offline e não deve ser cadastrado
-- como uma identidade pública de conta. A regra fica também no servidor.
create or replace function public.cv_reject_generic_player_nickname()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if lower(btrim(regexp_replace(coalesce(new.nickname,''), '\s+', ' ', 'g')))='jogador' then
    raise exception 'O nick Jogador é reservado para o modo offline. Escolha outro nick.' using errcode='22023';
  end if;
  return new;
end; $$;
drop trigger if exists cv_profiles_reject_generic_player_nickname on public.cv_profiles;
create trigger cv_profiles_reject_generic_player_nickname
before insert or update on public.cv_profiles
for each row execute function public.cv_reject_generic_player_nickname();

alter table public.cv_wallet_ledger drop constraint if exists cv_wallet_ledger_kind_check;
alter table public.cv_wallet_ledger add constraint cv_wallet_ledger_kind_check
  check (kind in ('opening','daily','starfall_mission','ship_spin','cosmetic_purchase','achievement_reward','admin_adjustment'));

-- O JSON local fica encapsulado em texto na tabela de progresso. Estes helpers
-- aplicam a marcação por jogo no servidor também, evitando perder uma remoção
-- quando dois aparelhos atualizam favoritos quase ao mesmo tempo.
create or replace function public.cv_favorite_progress_time(p_entry jsonb)
returns bigint language sql immutable set search_path=public,pg_temp as $$
  select case when coalesce(p_entry->>'updatedAt','') ~ '^[0-9]{1,15}$'
    then (p_entry->>'updatedAt')::bigint else 0 end;
$$;
revoke all on function public.cv_favorite_progress_time(jsonb) from public,anon,authenticated;

create or replace function public.cv_merge_favorite_progress(p_existing jsonb,p_incoming jsonb)
returns jsonb language plpgsql immutable set search_path=public,pg_temp as $$
declare
  old_doc jsonb:='{}'::jsonb; new_doc jsonb:='{}'::jsonb;
  old_entries jsonb:='{}'::jsonb; new_entries jsonb:='{}'::jsonb;
  merged_entries jsonb:='{}'::jsonb; game_id text; old_item jsonb; new_item jsonb; chosen jsonb;
begin
  begin if jsonb_typeof(p_existing)='string' then old_doc:=(p_existing #>> '{}')::jsonb; end if; exception when others then old_doc:='{}'::jsonb; end;
  begin if jsonb_typeof(p_incoming)='string' then new_doc:=(p_incoming #>> '{}')::jsonb; end if; exception when others then new_doc:='{}'::jsonb; end;
  if jsonb_typeof(old_doc->'entries')='object' then old_entries:=old_doc->'entries'; end if;
  if jsonb_typeof(new_doc->'entries')='object' then new_entries:=new_doc->'entries'; end if;
  for game_id in select key from jsonb_object_keys(old_entries||new_entries) as keys(key) loop
    old_item:=old_entries->game_id; new_item:=new_entries->game_id;
    if old_item is null then chosen:=new_item;
    elsif new_item is null then chosen:=old_item;
    elsif public.cv_favorite_progress_time(new_item)>public.cv_favorite_progress_time(old_item)
      or (public.cv_favorite_progress_time(new_item)=public.cv_favorite_progress_time(old_item)
        and new_item->>'active'='false' and old_item->>'active'='true') then chosen:=new_item;
    else chosen:=old_item; end if;
    if jsonb_typeof(chosen)='object' and jsonb_typeof(chosen->'active')='boolean' then
      merged_entries:=merged_entries||jsonb_build_object(game_id,chosen);
    end if;
  end loop;
  return to_jsonb(jsonb_build_object('version',1,'entries',merged_entries)::text);
end; $$;
revoke all on function public.cv_merge_favorite_progress(jsonb,jsonb) from public,anon,authenticated;

create or replace function public.cv_favorite_progress_list(p_state jsonb)
returns jsonb language plpgsql immutable set search_path=public,pg_temp as $$
declare saved_doc jsonb:='{}'::jsonb; entries jsonb:='{}'::jsonb; ids jsonb;
begin
  begin if jsonb_typeof(p_state)='string' then saved_doc:=(p_state #>> '{}')::jsonb; end if; exception when others then saved_doc:='{}'::jsonb; end;
  if jsonb_typeof(saved_doc->'entries')='object' then entries:=saved_doc->'entries'; end if;
  select coalesce(jsonb_agg(to_jsonb(key) order by key),'[]'::jsonb) into ids
    from jsonb_each(entries) as favorite(key,value) where value->>'active'='true';
  return to_jsonb(ids::text);
end; $$;
revoke all on function public.cv_favorite_progress_list(jsonb) from public,anon,authenticated;

create or replace function public.cv_merge_progress_state(existing_state jsonb,incoming_state jsonb)
returns jsonb language plpgsql immutable set search_path=public,pg_temp as $$
declare merged jsonb; field_name text; old_value jsonb; new_value jsonb;
begin
  if existing_state is null then return coalesce(incoming_state,'{}'::jsonb); end if;
  if incoming_state is null then return existing_state; end if;
  if jsonb_typeof(existing_state)='object' and jsonb_typeof(incoming_state)='object' then
    merged:='{}'::jsonb;
    for field_name in select key from jsonb_object_keys(existing_state||incoming_state) as fields(key) loop
      old_value:=existing_state->field_name; new_value:=incoming_state->field_name;
      if field_name='cv-games-favorites-state-v1' and old_value is not null and new_value is not null then
        merged:=merged||jsonb_build_object(field_name,public.cv_merge_favorite_progress(old_value,new_value));
      else
        merged:=merged||jsonb_build_object(field_name,public.cv_merge_progress_state(old_value,new_value));
      end if;
    end loop;
    if merged ? 'cv-games-favorites-state-v1' then
      merged:=jsonb_set(merged,'{cv-games-favorites}',public.cv_favorite_progress_list(merged->'cv-games-favorites-state-v1'),true);
    end if;
    return merged;
  end if;
  if jsonb_typeof(existing_state)='array' and jsonb_typeof(incoming_state)='array' then
    select coalesce(jsonb_agg(items.item order by items.position),'[]'::jsonb) into merged
      from (select item,min(position) as position from (
        select item,ordinal::bigint as position from jsonb_array_elements(existing_state) with ordinality as old_items(item,ordinal)
        union all
        select item,jsonb_array_length(existing_state)::bigint+ordinal::bigint as position
          from jsonb_array_elements(incoming_state) with ordinality as new_items(item,ordinal)
      ) combined group by item) items;
    return merged;
  end if;
  if jsonb_typeof(existing_state)='number' and jsonb_typeof(incoming_state)='number' then
    return to_jsonb(greatest(existing_state::text::numeric,incoming_state::text::numeric));
  end if;
  return incoming_state;
end; $$;
revoke all on function public.cv_merge_progress_state(jsonb,jsonb) from public,anon,authenticated;

-- O registro existente de claims já tem chave única por conta e não permite
-- que o navegador edite recompensas diretamente.
create or replace function public.cv_economy_get_state()
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid(); current_balance integer;
begin
  if caller_id is null then raise exception 'Entre com o Google para usar a carteira compartilhada.' using errcode='42501'; end if;
  if not exists(select 1 from public.cv_profiles where user_id=caller_id and setup_complete) then
    raise exception 'Finalize seu perfil do CV GAMES.' using errcode='42501';
  end if;
  insert into public.cv_wallets(user_id) values(caller_id) on conflict(user_id) do nothing;
  select balance into current_balance from public.cv_wallets where user_id=caller_id;
  return jsonb_build_object(
    'balance',current_balance,
    'catalog',coalesce((select jsonb_agg(jsonb_build_object('id',cosmetic_id,'title',title,
      'description',description,'slot',slot,'price',price,'value',css_value)
      order by slot,sort_order,cosmetic_id) from public.cv_cosmetic_catalog where active),'[]'::jsonb),
    'owned',coalesce((select jsonb_agg(cosmetic_id order by acquired_at,cosmetic_id)
      from public.cv_owned_cosmetics where user_id=caller_id),'[]'::jsonb),
    'equipped',coalesce((select jsonb_object_agg(e.slot,c.cosmetic_id)
      from public.cv_equipped_cosmetics e join public.cv_cosmetic_catalog c on c.cosmetic_id=e.cosmetic_id
      where e.user_id=caller_id),'{}'::jsonb),
    'daily_calendar',coalesce((select calendar from public.cv_daily_calendars where user_id=caller_id),
      '{"season":"2026-12","claims":[],"last_claim_date":"","streak":0}'::jsonb),
    'achievement_claims',coalesce((select jsonb_agg(jsonb_build_object(
      'achievement_id',replace(claim_key,'achievement:',''),'reward',amount,'claimed_at',created_at)
      order by created_at,claim_key) from public.cv_wallet_claims
      where user_id=caller_id and claim_key like 'achievement:%'),'[]'::jsonb),
    'ledger',coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'amount',amount,
      'balance_after',balance_after,'details',details,'created_at',created_at) order by created_at desc)
      from (select kind,amount,balance_after,details,created_at from public.cv_wallet_ledger
        where user_id=caller_id order by created_at desc limit 12) recent),'[]'::jsonb)
  );
end; $$;
revoke all on function public.cv_economy_get_state() from public,anon;
grant execute on function public.cv_economy_get_state() to authenticated;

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
  achievement_title text;
  v_claim_key text;
begin
  if caller_id is null then raise exception 'Entre com Google para resgatar na conta.' using errcode='42501'; end if;
  if not exists(select 1 from public.cv_profiles where user_id=caller_id and setup_complete) then
    raise exception 'Finalize seu perfil antes de resgatar conquistas.' using errcode='42501';
  end if;

  select case p_achievement_id
    when 'primeiro-jogo' then 20 when 'explorador' then 30 when 'gamer' then 35
    when 'colecionador' then 25 when 'fiel' then 35 when 'aventureiro' then 40
    when 'veterano' then 50 when 'fa-cv-games' then 60 when 'quebra-gelo' then 35
    when 'combo-neon' then 50 when 'mestre-neon' then 75 else null end
    into reward;
  if reward is null then raise exception 'Conquista inválida.' using errcode='22023'; end if;
  v_claim_key:='achievement:'||p_achievement_id;

  select state into progress_state from public.cv_player_progress where user_id=caller_id;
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
    when 'mestre-neon' then 'Mestre Neon' else p_achievement_id end;
  insert into public.cv_wallet_ledger(user_id,event_key,kind,amount,balance_after,details)
    values(caller_id,v_claim_key,'achievement_reward',reward,resulting_balance,
      jsonb_build_object('achievement_id',p_achievement_id,'title',achievement_title));
  return jsonb_build_object('ok',true,'already_claimed',false,'amount',reward,'balance',resulting_balance);
end; $$;
revoke all on function public.cv_claim_game_achievement(text) from public,anon;
grant execute on function public.cv_claim_game_achievement(text) to authenticated;

commit;
