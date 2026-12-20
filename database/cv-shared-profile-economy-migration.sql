-- CV GAMES: perfil compartilhado, carteira central e coleção de cosméticos.
-- Executar no SQL Editor do Supabase depois das migrações de perfil e Starfall.
-- Valores e compras são alterados somente por funções SECURITY DEFINER abaixo.
begin;

alter table public.cv_profiles
  add column if not exists avatar_emoji text not null default '🎮',
  add column if not exists avatar_customized boolean not null default false;
alter table public.cv_profiles drop constraint if exists cv_profiles_avatar_emoji_check;
alter table public.cv_profiles add constraint cv_profiles_avatar_emoji_check
  check (avatar_emoji in ('🎮','👾','🕹️','🔥','⚡','🏆','🐉','🚀'));
grant update (avatar_url, updated_at) on public.cv_profiles to authenticated;
alter table public.starfall_profiles
  add column if not exists ship_spin_free_used boolean not null default false,
  add column if not exists ship_spin_bonus_credits integer not null default 0,
  add column if not exists ship_spin_last_at timestamptz;
alter table public.starfall_profiles drop constraint if exists starfall_profiles_ship_spin_bonus_credits_check;
alter table public.starfall_profiles add constraint starfall_profiles_ship_spin_bonus_credits_check
  check (ship_spin_bonus_credits between 0 and 10000);

create table if not exists public.cv_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 0 check (balance between 0 and 10000000),
  updated_at timestamptz not null default now()
);
create table if not exists public.cv_wallet_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null,
  kind text not null check (kind in ('opening','daily','starfall_mission','ship_spin','cosmetic_purchase','admin_adjustment')),
  amount integer not null check (amount between -10000000 and 10000000),
  balance_after integer not null check (balance_after between 0 and 10000000),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, event_key)
);
create index if not exists cv_wallet_ledger_user_created_idx
  on public.cv_wallet_ledger (user_id, created_at desc);

create table if not exists public.cv_cosmetic_catalog (
  cosmetic_id text primary key,
  title text not null,
  description text not null,
  slot text not null check (slot in ('frame','banner','badge')),
  price integer not null check (price between 0 and 10000000),
  css_value text not null,
  active boolean not null default true,
  sort_order integer not null default 0
);
create table if not exists public.cv_owned_cosmetics (
  user_id uuid not null references auth.users(id) on delete cascade,
  cosmetic_id text not null references public.cv_cosmetic_catalog(cosmetic_id),
  acquired_at timestamptz not null default now(),
  primary key (user_id, cosmetic_id)
);
create table if not exists public.cv_equipped_cosmetics (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null check (slot in ('frame','banner','badge')),
  cosmetic_id text not null references public.cv_cosmetic_catalog(cosmetic_id),
  updated_at timestamptz not null default now(),
  primary key (user_id, slot)
);
create table if not exists public.cv_wallet_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_key text not null,
  claim_date date not null,
  amount integer not null check (amount between 0 and 10000000),
  created_at timestamptz not null default now(),
  primary key (user_id, claim_key)
);
create index if not exists cv_wallet_claims_user_date_idx
  on public.cv_wallet_claims (user_id, claim_date);

create table if not exists public.cv_daily_calendars (
  user_id uuid primary key references auth.users(id) on delete cascade,
  calendar jsonb not null default '{"season":"2026-12","claims":[],"last_claim_date":"","streak":0}'::jsonb
    check (jsonb_typeof(calendar)='object' and calendar->>'season'='2026-12'
      and jsonb_typeof(coalesce(calendar->'claims','[]'::jsonb))='array'),
  updated_at timestamptz not null default now()
);

insert into public.cv_cosmetic_catalog (cosmetic_id,title,description,slot,price,css_value,sort_order) values
  ('frame-aurora','Moldura Aurora','Um contorno ciano com brilho suave para o avatar.','frame',250,'aurora',10),
  ('frame-orbit','Moldura Órbita','Aro violeta inspirado nas telas do Starfall.','frame',450,'orbit',20),
  ('frame-gold','Moldura Lendária','Acabamento dourado para destacar seu perfil.','frame',800,'gold',30),
  ('banner-nebula','Banner Nebulosa','Faixas de luz azul e violeta no cabeçalho do perfil.','banner',350,'nebula',10),
  ('banner-grid','Banner Neon Grid','Grade ciano com movimento discreto.','banner',600,'grid',20),
  ('badge-comet','Insígnia Cometa','Um cometa compacto ao lado do seu nick.','badge',200,'comet',10),
  ('badge-champion','Insígnia Campeão','Uma insígnia dourada para a coleção.','badge',700,'champion',20)
on conflict (cosmetic_id) do update set
  title=excluded.title, description=excluded.description, slot=excluded.slot,
  price=excluded.price, css_value=excluded.css_value, active=true, sort_order=excluded.sort_order;

-- Migra os saldos remotos já existentes uma única vez por conta. O valor do
-- navegador nunca é usado para inicializar ou atualizar a carteira da conta.
insert into public.cv_wallets (user_id,balance)
select p.user_id, greatest(0,least(10000000,coalesce(s.cv_coins,0)))
from public.cv_profiles p
left join public.starfall_settings s on lower(s.nickname)=p.nickname
where p.setup_complete
on conflict (user_id) do nothing;
insert into public.cv_wallet_ledger (user_id,event_key,kind,amount,balance_after,details)
select w.user_id,'migration-opening-v1','opening',w.balance,w.balance,
       jsonb_build_object('source','starfall_settings')
from public.cv_wallets w
where w.balance > 0
  and not exists (select 1 from public.cv_wallet_ledger l where l.user_id=w.user_id and l.event_key='migration-opening-v1');

-- Conserva o calendário remoto existente por conta Google, sem depender do nick.
insert into public.cv_daily_calendars(user_id,calendar)
select p.user_id,
  case when jsonb_typeof(s.daily_login_calendar)='object'
    and s.daily_login_calendar->>'season'='2026-12'
    and jsonb_typeof(coalesce(s.daily_login_calendar->'claims','[]'::jsonb))='array'
    then s.daily_login_calendar
    else '{"season":"2026-12","claims":[],"last_claim_date":"","streak":0}'::jsonb end
from public.cv_profiles p
left join public.starfall_settings s on lower(s.nickname)=p.nickname
where p.setup_complete
on conflict(user_id) do nothing;

alter table public.cv_wallets enable row level security;
alter table public.cv_wallet_ledger enable row level security;
alter table public.cv_cosmetic_catalog enable row level security;
alter table public.cv_owned_cosmetics enable row level security;
alter table public.cv_equipped_cosmetics enable row level security;
alter table public.cv_wallet_claims enable row level security;
alter table public.cv_daily_calendars enable row level security;
drop policy if exists "Read own CV wallet" on public.cv_wallets;
create policy "Read own CV wallet" on public.cv_wallets for select to authenticated using (auth.uid()=user_id);
drop policy if exists "Read own CV wallet history" on public.cv_wallet_ledger;
create policy "Read own CV wallet history" on public.cv_wallet_ledger for select to authenticated using (auth.uid()=user_id);
drop policy if exists "Read active CV cosmetics" on public.cv_cosmetic_catalog;
create policy "Read active CV cosmetics" on public.cv_cosmetic_catalog for select to anon,authenticated using (active);
drop policy if exists "Read own CV cosmetics" on public.cv_owned_cosmetics;
create policy "Read own CV cosmetics" on public.cv_owned_cosmetics for select to authenticated using (auth.uid()=user_id);
drop policy if exists "Read own equipped CV cosmetics" on public.cv_equipped_cosmetics;
create policy "Read own equipped CV cosmetics" on public.cv_equipped_cosmetics for select to authenticated using (auth.uid()=user_id);
drop policy if exists "Read own CV daily calendar" on public.cv_daily_calendars;
create policy "Read own CV daily calendar" on public.cv_daily_calendars for select to authenticated using (auth.uid()=user_id);
revoke all on public.cv_wallets,public.cv_wallet_ledger,public.cv_owned_cosmetics,
  public.cv_equipped_cosmetics,public.cv_wallet_claims,public.cv_daily_calendars from public,anon,authenticated;
grant select on public.cv_wallets,public.cv_wallet_ledger,public.cv_owned_cosmetics,
  public.cv_equipped_cosmetics,public.cv_daily_calendars to authenticated;
revoke all on public.cv_cosmetic_catalog from public;
grant select on public.cv_cosmetic_catalog to anon,authenticated;
revoke all on sequence public.cv_wallet_ledger_id_seq from public,anon,authenticated;

create or replace function public.cv_update_profile_avatar(p_avatar_emoji text)
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid(); saved public.cv_profiles%rowtype;
begin
  if caller_id is null then raise exception 'Entre na conta para salvar o avatar.' using errcode='42501'; end if;
  if p_avatar_emoji is null or p_avatar_emoji not in ('🎮','👾','🕹️','🔥','⚡','🏆','🐉','🚀') then
    raise exception 'Avatar indisponível.' using errcode='22023';
  end if;
  update public.cv_profiles set avatar_emoji=p_avatar_emoji,avatar_url=null,avatar_customized=true,updated_at=now()
    where user_id=caller_id and setup_complete returning * into saved;
  if not found then raise exception 'Finalize seu perfil do CV GAMES.' using errcode='42501'; end if;
  return jsonb_build_object('user_id',saved.user_id,'nickname',saved.nickname,
    'nickname_display',saved.nickname_display,'avatar_url',saved.avatar_url,
    'avatar_emoji',saved.avatar_emoji,'avatar_customized',saved.avatar_customized,
    'setup_complete',saved.setup_complete,'updated_at',saved.updated_at);
end; $$;
revoke all on function public.cv_update_profile_avatar(text) from public,anon;
grant execute on function public.cv_update_profile_avatar(text) to authenticated;

create or replace function public.cv_economy_get_state()
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid(); current_balance integer;
begin
  if caller_id is null then raise exception 'Entre com o Google para usar a coleção compartilhada.' using errcode='42501'; end if;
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
    'ledger',coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'amount',amount,
      'balance_after',balance_after,'details',details,'created_at',created_at) order by created_at desc)
      from (select kind,amount,balance_after,details,created_at from public.cv_wallet_ledger
        where user_id=caller_id order by created_at desc limit 12) recent),'[]'::jsonb)
  );
end; $$;
revoke all on function public.cv_economy_get_state() from public,anon;
grant execute on function public.cv_economy_get_state() to authenticated;

create or replace function public.cv_buy_cosmetic(p_cosmetic_id text)
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid(); item public.cv_cosmetic_catalog%rowtype;
  current_balance integer; resulting_balance integer; event_id text;
begin
  if caller_id is null then raise exception 'Entre com o Google para comprar cosméticos.' using errcode='42501'; end if;
  if not exists(select 1 from public.cv_profiles where user_id=caller_id and setup_complete) then
    raise exception 'Finalize seu perfil antes de comprar.' using errcode='42501';
  end if;
  select * into item from public.cv_cosmetic_catalog where cosmetic_id=p_cosmetic_id and active;
  if not found then raise exception 'Este cosmético não está disponível.' using errcode='22023'; end if;
  insert into public.cv_wallets(user_id) values(caller_id) on conflict(user_id) do nothing;
  select balance into current_balance from public.cv_wallets where user_id=caller_id for update;
  if exists(select 1 from public.cv_owned_cosmetics where user_id=caller_id and cosmetic_id=item.cosmetic_id) then
    return jsonb_build_object('ok',true,'already_owned',true,'balance',current_balance);
  end if;
  if current_balance < item.price then
    return jsonb_build_object('ok',false,'reason','insufficient_funds','balance',current_balance,'price',item.price);
  end if;
  resulting_balance:=current_balance-item.price;
  event_id:='cosmetic:'||item.cosmetic_id;
  update public.cv_wallets set balance=resulting_balance,updated_at=now() where user_id=caller_id;
  insert into public.cv_owned_cosmetics(user_id,cosmetic_id) values(caller_id,item.cosmetic_id);
  insert into public.cv_wallet_ledger(user_id,event_key,kind,amount,balance_after,details)
    values(caller_id,event_id,'cosmetic_purchase',-item.price,resulting_balance,
      jsonb_build_object('cosmetic_id',item.cosmetic_id,'title',item.title));
  return jsonb_build_object('ok',true,'already_owned',false,'balance',resulting_balance,'cosmetic_id',item.cosmetic_id);
end; $$;
revoke all on function public.cv_buy_cosmetic(text) from public,anon;
grant execute on function public.cv_buy_cosmetic(text) to authenticated;

create or replace function public.cv_equip_cosmetic(p_cosmetic_id text)
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid(); item public.cv_cosmetic_catalog%rowtype;
begin
  if caller_id is null then raise exception 'Entre com o Google para equipar cosméticos.' using errcode='42501'; end if;
  select c.* into item from public.cv_cosmetic_catalog c
    join public.cv_owned_cosmetics o on o.cosmetic_id=c.cosmetic_id and o.user_id=caller_id
    where c.cosmetic_id=p_cosmetic_id and c.active;
  if not found then raise exception 'Compre este cosmético antes de equipá-lo.' using errcode='42501'; end if;
  insert into public.cv_equipped_cosmetics(user_id,slot,cosmetic_id,updated_at)
    values(caller_id,item.slot,item.cosmetic_id,now())
    on conflict(user_id,slot) do update set cosmetic_id=excluded.cosmetic_id,updated_at=excluded.updated_at;
  return jsonb_build_object('ok',true,'slot',item.slot,'cosmetic_id',item.cosmetic_id,'value',item.css_value);
end; $$;
revoke all on function public.cv_equip_cosmetic(text) from public,anon;
grant execute on function public.cv_equip_cosmetic(text) to authenticated;

-- IDs, valores e limite diário são fixos no servidor. Como a partida ainda roda
-- no navegador, a conclusão não é uma prova inviolável; as recompensas ficam
-- limitadas aos objetivos do dia e a três resgates por conta por dia.
create or replace function public.cv_starfall_daily_seed(p_value text)
returns bigint language plpgsql immutable strict
set search_path=pg_catalog,pg_temp as $$
declare hash_value bigint:=2166136261; char_index integer;
begin
  for char_index in 1..char_length(p_value) loop
    hash_value:=mod(((hash_value # ascii(substr(p_value,char_index,1))) * 16777619),4294967296);
  end loop;
  return hash_value;
end; $$;
revoke all on function public.cv_starfall_daily_seed(text) from public,anon,authenticated;

create or replace function public.cv_starfall_daily_mission_ids(p_date date)
returns text[] language plpgsql immutable strict
set search_path=public,pg_catalog,pg_temp as $$
declare day_offset integer:=greatest(0,p_date-date '2026-12-01');
  categories text[]; remaining_categories text[]:=array['survival','boss','hunters','score'];
  category text; target_values integer[]; variant_index integer; target_value integer;
  mission_ids text[]:=array[]::text[]; category_index integer;
begin
  categories:=array['combat',case when day_offset%2=0 then 'boss' else 'survival' end];
  remaining_categories:=array_remove(remaining_categories,categories[2]);
  categories:=categories||remaining_categories[((public.cv_starfall_daily_seed(to_char(p_date,'YYYY-MM-DD'))%array_length(remaining_categories,1))+1)::integer];
  for category_index in 1..array_length(categories,1) loop
    category:=categories[category_index];
    target_values:=case category
      when 'combat' then array[20,30,40]
      when 'survival' then array[10,20,25]
      when 'boss' then array[10,20,25]
      when 'hunters' then array[8,12,16]
      when 'score' then array[12000,20000,30000]
    end;
    variant_index:=(day_offset+(public.cv_starfall_daily_seed(to_char(p_date,'YYYY-MM-DD')||category)%array_length(target_values,1))+(category_index-1))%array_length(target_values,1)+1;
    target_value:=target_values[variant_index];
    mission_ids:=array_append(mission_ids,category||'-'||target_value::text);
  end loop;
  return mission_ids;
end; $$;
revoke all on function public.cv_starfall_daily_mission_ids(date) from public,anon,authenticated;

create or replace function public.cv_wallet_claim_starfall_mission(p_mission_id text)
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid(); today_sp date:=(clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  reward integer; key text; current_balance integer; resulting_balance integer; claimed_count integer;
begin
  if caller_id is null then raise exception 'Entre no Google para resgatar moedas compartilhadas.' using errcode='42501'; end if;
  if not exists(select 1 from public.cv_profiles where user_id=caller_id and setup_complete) then
    raise exception 'Finalize seu perfil do CV GAMES.' using errcode='42501';
  end if;
  reward:=case p_mission_id
    when 'combat-20' then 45 when 'combat-30' then 65 when 'combat-40' then 85
    when 'survival-10' then 100 when 'survival-20' then 150 when 'survival-25' then 190
    when 'boss-10' then 125 when 'boss-20' then 190 when 'boss-25' then 240
    when 'hunters-8' then 60 when 'hunters-12' then 90 when 'hunters-16' then 120
    when 'score-12000' then 60 when 'score-20000' then 95 when 'score-30000' then 130
    else null end;
  if reward is null then raise exception 'Missão indisponível.' using errcode='22023'; end if;
  if not (p_mission_id=any(public.cv_starfall_daily_mission_ids(today_sp))) then
    raise exception 'Essa missão não faz parte dos objetivos de hoje.' using errcode='22023';
  end if;
  key:='starfall-mission:'||to_char(today_sp,'YYYY-MM-DD')||':'||p_mission_id;
  insert into public.cv_wallets(user_id) values(caller_id) on conflict(user_id) do nothing;
  select balance into current_balance from public.cv_wallets where user_id=caller_id for update;
  if exists(select 1 from public.cv_wallet_claims where user_id=caller_id and claim_key=key) then
    return jsonb_build_object('ok',false,'reason','already_claimed','balance',current_balance);
  end if;
  select count(*) into claimed_count from public.cv_wallet_claims where user_id=caller_id and claim_date=today_sp;
  if claimed_count>=3 then return jsonb_build_object('ok',false,'reason','daily_limit','balance',current_balance); end if;
  resulting_balance:=least(10000000,current_balance+reward);
  reward:=resulting_balance-current_balance;
  insert into public.cv_wallet_claims(user_id,claim_key,claim_date,amount) values(caller_id,key,today_sp,reward);
  update public.cv_wallets set balance=resulting_balance,updated_at=now() where user_id=caller_id;
  insert into public.cv_wallet_ledger(user_id,event_key,kind,amount,balance_after,details)
    values(caller_id,key,'starfall_mission',reward,resulting_balance,jsonb_build_object('mission_id',p_mission_id));
  return jsonb_build_object('ok',true,'reward',reward,'balance',resulting_balance);
end; $$;
revoke all on function public.cv_wallet_claim_starfall_mission(text) from public,anon;
grant execute on function public.cv_wallet_claim_starfall_mission(text) to authenticated;

-- A roleta passa a consultar e descontar a carteira central da conta.
create or replace function public.starfall_ship_spin_status()
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid(); current_balance integer:=0; free_used boolean:=false; bonus_credits integer:=0;
begin
  if caller_id is null or not exists(select 1 from public.cv_profiles where user_id=caller_id and setup_complete) then
    raise exception 'Entre com seu perfil Google completo para consultar a roleta.' using errcode='42501';
  end if;
  select ship_spin_free_used,ship_spin_bonus_credits into free_used,bonus_credits
    from public.starfall_profiles where user_id=caller_id;
  select balance into current_balance from public.cv_wallets where user_id=caller_id;
  return jsonb_build_object('ok',true,'free_available',not coalesce(free_used,false) or coalesce(bonus_credits,0)>0,
    'bonus_free_spins',greatest(0,coalesce(bonus_credits,0)),'balance',greatest(0,coalesce(current_balance,0)));
end; $$;

create or replace function public.starfall_consume_ship_spin()
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid(); free_used boolean:=false; bonus_credits integer:=0;
  current_balance integer:=0; resulting_balance integer; now_at timestamptz:=clock_timestamp(); event_key text;
begin
  if caller_id is null or not exists(select 1 from public.cv_profiles where user_id=caller_id and setup_complete) then
    raise exception 'Entre com seu perfil Google completo para girar a nave.' using errcode='42501';
  end if;
  insert into public.starfall_profiles(user_id) values(caller_id) on conflict(user_id) do nothing;
  select ship_spin_free_used,ship_spin_bonus_credits into free_used,bonus_credits
    from public.starfall_profiles where user_id=caller_id for update;
  insert into public.cv_wallets(user_id) values(caller_id) on conflict(user_id) do nothing;
  select balance into current_balance from public.cv_wallets where user_id=caller_id for update;
  if not coalesce(free_used,false) then
    update public.starfall_profiles set ship_spin_free_used=true,ship_spin_last_at=now_at,updated_at=now_at where user_id=caller_id;
    return jsonb_build_object('allowed',true,'free',true,'free_spin_type','welcome','cost',0,
      'free_available',coalesce(bonus_credits,0)>0,'bonus_free_spins',greatest(0,coalesce(bonus_credits,0)),'balance',current_balance);
  end if;
  if coalesce(bonus_credits,0)>0 then
    update public.starfall_profiles set ship_spin_bonus_credits=ship_spin_bonus_credits-1,ship_spin_last_at=now_at,updated_at=now_at
      where user_id=caller_id returning ship_spin_bonus_credits into bonus_credits;
    return jsonb_build_object('allowed',true,'free',true,'free_spin_type','streak','cost',0,
      'free_available',bonus_credits>0,'bonus_free_spins',greatest(0,bonus_credits),'balance',current_balance);
  end if;
  if current_balance<1000 then
    return jsonb_build_object('allowed',false,'free',false,'reason','insufficient_funds','cost',1000,
      'free_available',false,'bonus_free_spins',0,'balance',current_balance);
  end if;
  resulting_balance:=current_balance-1000;
  update public.cv_wallets set balance=resulting_balance,updated_at=now_at where user_id=caller_id;
  event_key:='starfall-ship-spin:'||gen_random_uuid()::text;
  insert into public.cv_wallet_ledger(user_id,event_key,kind,amount,balance_after,details)
    values(caller_id,event_key,'ship_spin',-1000,resulting_balance,jsonb_build_object('cost',1000));
  update public.starfall_profiles set ship_spin_last_at=now_at,updated_at=now_at where user_id=caller_id;
  return jsonb_build_object('allowed',true,'free',false,'cost',1000,'free_available',false,
    'bonus_free_spins',0,'balance',resulting_balance);
end; $$;
revoke all on function public.starfall_ship_spin_status() from public,anon;
revoke all on function public.starfall_consume_ship_spin() from public,anon;
grant execute on function public.starfall_ship_spin_status() to authenticated;
grant execute on function public.starfall_consume_ship_spin() to authenticated;

-- Calendário de dezembro conserva a sequência existente, mas usa o ID da conta
-- para funcionar com qualquer nick e credita direto na carteira compartilhada.
create or replace function public.starfall_claim_daily_calendar_reward()
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid();
  today_sp date:=(clock_timestamp() at time zone 'America/Sao_Paulo')::date;
  season_start date:=date '2026-12-01'; season_end date:=date '2027-01-10';
  unlock_through integer:=0; calendar_state jsonb; valid_claims jsonb:='[]'::jsonb; claim_item jsonb;
  day_number integer:=0; unclaimed_count integer:=0; claims_today integer:=0; claim_limit integer:=1;
  base_reward integer; streak_bonus integer:=0; streak_count integer:=0; last_claim_date date;
  current_balance integer:=0; credited_reward integer:=0; resulting_balance integer;
  claim_record jsonb; free_spin_awarded boolean:=false; free_spin_credits integer:=0; key text;
  rewards integer[]:=array[100,110,120,125,135,150,200,115,125,135,145,155,170,230,135,145,155,165,180,245,155,165,175,185,200,265,175,185,195,215,300];
begin
  if caller_id is null then raise exception 'Entre com o Google para coletar o calendário.' using errcode='42501'; end if;
  if not exists(select 1 from public.cv_profiles where user_id=caller_id and setup_complete) then
    raise exception 'Finalize seu perfil do CV GAMES.' using errcode='42501';
  end if;
  if today_sp<season_start or today_sp>season_end then return jsonb_build_object('ok',false,'message','O calendário está fechado.'); end if;
  insert into public.cv_daily_calendars(user_id) values(caller_id) on conflict(user_id) do nothing;
  select c.calendar into calendar_state from public.cv_daily_calendars c where c.user_id=caller_id for update;
  insert into public.starfall_profiles(user_id) values(caller_id) on conflict(user_id) do nothing;
  select ship_spin_bonus_credits into free_spin_credits from public.starfall_profiles where user_id=caller_id for update;
  insert into public.cv_wallets(user_id) values(caller_id) on conflict(user_id) do nothing;
  select balance into current_balance from public.cv_wallets where user_id=caller_id for update;
  if coalesce(calendar_state->>'season','')<>'2026-12' or jsonb_typeof(calendar_state->'claims')<>'array' then
    calendar_state:='{"season":"2026-12","claims":[],"last_claim_date":"","streak":0}'::jsonb;
  end if;
  for claim_item in select value from jsonb_array_elements(calendar_state->'claims') loop
    if coalesce(claim_item->>'day','')~'^[0-9]{1,2}$' and (claim_item->>'day')::integer between 1 and 31
      and coalesce(claim_item->>'claim_date','')~'^202[6-7]-[0-9]{2}-[0-9]{2}$'
      and not exists(select 1 from jsonb_array_elements(valid_claims) x where (x.value->>'day')::integer=(claim_item->>'day')::integer) then
      valid_claims:=valid_claims||jsonb_build_array(claim_item);
    end if;
  end loop;
  unlock_through:=least(31,(today_sp-season_start)+1);
  select count(*) into unclaimed_count from generate_series(1,unlock_through) d(day)
    where not exists(select 1 from jsonb_array_elements(valid_claims) x where (x.value->>'day')::integer=d.day);
  select min(d.day) into day_number from generate_series(1,unlock_through) d(day)
    where not exists(select 1 from jsonb_array_elements(valid_claims) x where (x.value->>'day')::integer=d.day);
  select count(*) into claims_today from jsonb_array_elements(valid_claims) x where x.value->>'claim_date'=to_char(today_sp,'YYYY-MM-DD');
  claim_limit:=case when unclaimed_count>1 then 2 else 1 end;
  if day_number is null or claims_today>=claim_limit then return jsonb_build_object('ok',false,'message','A próxima coleta estará disponível amanhã.'); end if;
  if coalesce(calendar_state->>'last_claim_date','')~'^202[6-7]-[0-9]{2}-[0-9]{2}$' then
    begin last_claim_date:=(calendar_state->>'last_claim_date')::date; exception when others then last_claim_date:=null; end;
  end if;
  streak_count:=case when coalesce(calendar_state->>'streak','')~'^[0-9]{1,4}$' then greatest(0,(calendar_state->>'streak')::integer) else 0 end;
  if last_claim_date is distinct from today_sp then
    if last_claim_date=today_sp-1 then streak_count:=streak_count+1; else streak_count:=1; end if;
    if streak_count>0 and streak_count%7=0 then streak_bonus:=100; free_spin_awarded:=true; end if;
  end if;
  key:='starfall-calendar-2026-12-day-'||day_number::text;
  if exists(select 1 from public.cv_wallet_ledger where user_id=caller_id and event_key=key) then
    return jsonb_build_object('ok',false,'message','Este dia já foi resgatado nesta conta.');
  end if;
  if free_spin_awarded then
    update public.starfall_profiles set ship_spin_bonus_credits=ship_spin_bonus_credits+1,updated_at=now()
      where user_id=caller_id and ship_spin_bonus_credits<10000 returning ship_spin_bonus_credits into free_spin_credits;
    if not found then free_spin_awarded:=false; end if;
  end if;
  base_reward:=rewards[day_number]; credited_reward:=least(base_reward+streak_bonus,greatest(0,10000000-current_balance));
  resulting_balance:=current_balance+credited_reward;
  claim_record:=jsonb_build_object('day',day_number,'claim_date',to_char(today_sp,'YYYY-MM-DD'),
    'reward',credited_reward,'streak',streak_count,'free_spin_awarded',free_spin_awarded);
  valid_claims:=valid_claims||jsonb_build_array(claim_record);
  calendar_state:=jsonb_build_object('season','2026-12','claims',valid_claims,
    'last_claim_date',to_char(today_sp,'YYYY-MM-DD'),'streak',streak_count);
  update public.cv_daily_calendars set calendar=calendar_state,updated_at=clock_timestamp() where user_id=caller_id;
  update public.cv_wallets set balance=resulting_balance,updated_at=clock_timestamp() where user_id=caller_id;
  insert into public.cv_wallet_ledger(user_id,event_key,kind,amount,balance_after,details)
    values(caller_id,key,'daily',credited_reward,resulting_balance,
      jsonb_build_object('season','2026-12','day',day_number,'streak',streak_count,'free_spin_awarded',free_spin_awarded));
  return jsonb_build_object('ok',true,'day',day_number,'reward',credited_reward,'streak_bonus',streak_bonus,
    'free_spin_awarded',free_spin_awarded,'free_spin_credits',free_spin_credits,'streak',streak_count,
    'balance',resulting_balance,'calendar',calendar_state,'available_through',unlock_through,'claim_limit',claim_limit);
end; $$;
revoke all on function public.starfall_claim_daily_calendar_reward() from public,anon;
grant execute on function public.starfall_claim_daily_calendar_reward() to authenticated;

-- A conta Poder continua sendo a única autorizada a redefinir saldos globais.
create or replace function public.cv_admin_reset_wallet(p_nickname text default null)
returns jsonb language plpgsql security definer
set search_path=public,auth,pg_temp as $$
declare caller_id uuid:=auth.uid(); target_id uuid; affected integer:=0;
begin
  if caller_id is null or coalesce(auth.jwt()->'app_metadata'->>'cv_profile','')<>'poder' then
    raise exception 'Apenas a conta Poder pode redefinir carteiras.' using errcode='42501';
  end if;
  if p_nickname is null then
    perform w.user_id from public.cv_wallets w order by w.user_id for update;
    insert into public.cv_wallet_ledger(user_id,event_key,kind,amount,balance_after,details)
      select user_id,'admin-reset:'||gen_random_uuid()::text,'admin_adjustment',-balance,0,jsonb_build_object('scope','all')
      from public.cv_wallets where balance>0;
    insert into public.cv_wallets(user_id,balance,updated_at)
      select user_id,0,now() from public.cv_profiles where setup_complete
      on conflict(user_id) do update set balance=0,updated_at=excluded.updated_at;
    get diagnostics affected=row_count;
    return jsonb_build_object('ok',true,'reset',affected,'scope','all');
  end if;
  select user_id into target_id from public.cv_profiles
    where nickname=lower(btrim(regexp_replace(p_nickname,'\s+',' ','g'))) and setup_complete;
  if target_id is null then raise exception 'Perfil não encontrado.' using errcode='P0002'; end if;
  perform 1 from public.cv_wallets where user_id=target_id for update;
  insert into public.cv_wallet_ledger(user_id,event_key,kind,amount,balance_after,details)
    select user_id,'admin-reset:'||gen_random_uuid()::text,'admin_adjustment',-balance,0,jsonb_build_object('scope','player')
      from public.cv_wallets where user_id=target_id and balance>0;
  insert into public.cv_wallets(user_id,balance) values(target_id,0)
    on conflict(user_id) do update set balance=0,updated_at=now();
  return jsonb_build_object('ok',true,'reset',1,'scope','player');
end; $$;
revoke all on function public.cv_admin_reset_wallet(text) from public,anon;
grant execute on function public.cv_admin_reset_wallet(text) to authenticated;

notify pgrst,'reload schema';
commit;
