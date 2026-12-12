-- Atualiza a validação do nick sem executar novamente a migração de reset inicial.
-- Aceita contas que entraram com Google mesmo quando o provedor principal no JWT é email.
begin;

create or replace function public.cv_claim_nickname(p_nickname text, p_avatar_url text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  display_name text := btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g'));
  normalized_name text := lower(display_name);
  existing public.cv_profiles%rowtype;
  saved public.cv_profiles%rowtype;
  safe_avatar text := nullif(left(coalesce(p_avatar_url, ''), 1000), '');
begin
  if caller_id is null then
    raise exception 'Entre com uma conta Google para escolher o nick.' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') <> 'google'
    and not (coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb) ? 'google')
    and not exists (
      select 1 from auth.identities linked_google_identity
      where linked_google_identity.user_id = caller_id and linked_google_identity.provider = 'google'
    ) then
    raise exception 'Use uma conta Google para criar o perfil do CV GAMES.' using errcode = '42501';
  end if;
  if char_length(display_name) < 3 or char_length(display_name) > 24
    or normalized_name !~ '^[[:alnum:]_ .-]+$' then
    raise exception 'O nick precisa ter de 3 a 24 caracteres e usar letras, números, espaço, ponto, hífen ou sublinhado.' using errcode = '22023';
  end if;
  if normalized_name in ('poder', 'admin', 'administrator', 'administrador', 'adm')
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'cv_profile', '') <> 'poder' then
    raise exception 'Esse nick é reservado para o perfil Poder.' using errcode = '42501';
  end if;
  if safe_avatar is not null and safe_avatar !~ '^https://' then safe_avatar := null; end if;

  select * into existing from public.cv_profiles where user_id = caller_id for update;
  if found then
    if existing.nickname <> normalized_name then
      raise exception 'O nick de uma conta configurada não pode ser trocado por este formulário.' using errcode = '22023';
    end if;
    update public.cv_profiles set
      avatar_url = coalesce(safe_avatar, avatar_url),
      setup_complete = true,
      updated_at = now()
      where user_id = caller_id returning * into saved;
  else
    insert into public.cv_profiles (user_id, nickname, nickname_display, avatar_url, setup_complete)
      values (caller_id, normalized_name, display_name, safe_avatar, true)
      returning * into saved;
  end if;
  return jsonb_build_object(
    'user_id', saved.user_id,
    'nickname', saved.nickname,
    'nickname_display', saved.nickname_display,
    'avatar_url', saved.avatar_url,
    'setup_complete', saved.setup_complete,
    'updated_at', saved.updated_at
  );
end;
$$;

revoke all on function public.cv_claim_nickname(text, text) from public, anon;
grant execute on function public.cv_claim_nickname(text, text) to authenticated;

commit;
