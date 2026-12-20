(function () {
  'use strict';

  const config = window.CV_GAMES_SUPABASE;
  const createClient = window.supabase?.createClient;
  const client = config?.url && config?.publicKey && createClient
    ? createClient(config.url, config.publicKey, {
      auth: {
        storageKey: 'cv-games-auth',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce'
      }
    })
    : null;

  const profileClaim = (user) => String(user?.app_metadata?.cv_profile || '').trim().toLocaleLowerCase('pt-BR');
  const isScoreAdmin = (user) => profileClaim(user) === 'poder';
  const isOwner = () => false;
  let profileCache = null;
  let profileCacheUserId = '';

  async function fetchProfile(userId) {
    let { data, error } = await client.from('cv_profiles')
      .select('user_id,nickname,nickname_display,avatar_url,avatar_emoji,avatar_customized,setup_complete,updated_at')
      .eq('user_id', userId).maybeSingle();
    if (error && ['42703','PGRST204'].includes(error.code)) {
      ({ data, error } = await client.from('cv_profiles')
        .select('user_id,nickname,nickname_display,avatar_url,setup_complete,updated_at')
        .eq('user_id', userId).maybeSingle());
      if (!error && data) data = { ...data, avatar_emoji:'🎮', avatar_customized:false };
    }
    if (error) throw error;
    return data;
  }

  async function getAuthorizedSession() {
    if (!client) return null;
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) return null;
    const { data: userData, error: userError } = await client.auth.getUser(data.session.access_token);
    if (userError || !userData.user) return null;
    return { ...data.session, user: userData.user };
  }

  async function getProfile(options = {}) {
    const session = options.session || await getAuthorizedSession();
    if (!session?.user?.id || !client) return null;
    if (!options.force && profileCacheUserId === session.user.id && profileCache) return profileCache;
    const data = await fetchProfile(session.user.id);
    profileCacheUserId = session.user.id;
    profileCache = data || null;
    return profileCache;
  }

  async function claimNickname(nickname, session) {
    if (!client) throw new Error('O serviço de conta não está disponível agora.');
    const activeSession = session || await getAuthorizedSession();
    if (!activeSession?.user?.id) throw new Error('Entre com o Google para salvar seu perfil.');
    const avatarUrl = String(activeSession.user.user_metadata?.avatar_url || activeSession.user.user_metadata?.picture || '').slice(0, 1000);
    const { data, error } = await client.rpc('cv_claim_nickname', {
      p_nickname: String(nickname || '').trim(),
      p_avatar_url: avatarUrl || null
    });
    if (error) throw error;
    profileCacheUserId = activeSession.user.id;
    const savedProfile = await fetchProfile(activeSession.user.id);
    profileCache = savedProfile || data;
    return profileCache;
  }

  async function updateAvatar(_avatarUrl, session, avatarEmoji) {
    const activeSession = session || await getAuthorizedSession();
    if (!activeSession?.user?.id || !client) throw new Error('Entre na conta para alterar o avatar.');
    const { data, error } = await client.rpc('cv_update_profile_avatar', { p_avatar_emoji: avatarEmoji || '🎮' });
    if (error) throw error;
    profileCacheUserId = activeSession.user.id;
    profileCache = data;
    return data;
  }

  async function signInWithGoogle(options = {}) {
    if (!client) throw new Error('O login não carregou. Atualize a página e tente novamente.');
    const redirectTo = options.redirectTo || `${window.location.origin}${window.location.pathname}${window.location.search}`;
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, queryParams: { prompt: 'select_account' } }
    });
    if (error) throw error;
  }

  async function signInWithGoogleIdToken(token, nonce) {
    if (!client) throw new Error('O serviço de login não está disponível agora.');
    if (!token || !nonce) throw new Error('O Google não retornou uma credencial válida.');
    const { data, error } = await client.auth.signInWithIdToken({ provider: 'google', token, nonce });
    if (error) throw error;
    return data;
  }

  async function signIn(email, password) {
    if (!client) throw new Error('O serviço de login não está disponível agora.');
    const normalizedEmail = String(email || '').trim().toLocaleLowerCase('pt-BR');
    const { data, error } = await client.auth.signInWithPassword({ email: normalizedEmail, password: String(password || '') });
    if (error) throw error;
    const { data: userData, error: userError } = await client.auth.getUser(data.session.access_token);
    if (userError || !userData.user) throw userError || new Error('Não foi possível validar esta conta.');
    return { ...data.session, user: userData.user };
  }

  async function signOut() {
    if (!client) return;
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    profileCache = null;
    profileCacheUserId = '';
  }

  async function getOwnerSession() { return null; }
  async function getPowerSession(options = {}) {
    let session = await getAuthorizedSession();
    if (options.refreshIfClaimsChanged && session) {
      const { data, error } = await client.auth.refreshSession({ refresh_token: session.refresh_token });
      if (!error && data.session) session = { ...data.session, user: data.user };
    }
    return isScoreAdmin(session?.user) ? session : null;
  }

  client?.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' || event === 'USER_DELETED') {
      profileCache = null;
      profileCacheUserId = '';
    } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
      profileCache = null;
    }
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('cv-games-auth-change', { detail: { event } })), 0);
  });

  window.CV_GAMES_AUTH = Object.freeze({
    client, isOwner, isScoreAdmin, getAuthorizedSession, getSession: getAuthorizedSession,
    getProfile, claimNickname, updateAvatar, signInWithGoogle, signInWithGoogleIdToken, getOwnerSession,
    getPowerSession, signIn, signOut
  });
}());

