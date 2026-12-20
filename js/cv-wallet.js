(function () {
  'use strict';

  const localPrefix = 'cv-games-cv-coin-v1:';
  const accountPrefix = 'cv-games-account-wallet-v2:';
  const achievementClaimsKey = 'cv-games-achievement-rewards-v1';
  const achievementRewards = Object.freeze({
    'primeiro-jogo':20, explorador:30, gamer:35, colecionador:25, fiel:35,
    aventureiro:40, veterano:50, 'fa-cv-games':60, 'quebra-gelo':35,
    'combo-neon':50, 'mestre-neon':75,
    'starfall:first-flight':10, 'starfall:guardian-hunter':25,
    'starfall:clean-orbit':15, 'starfall:daily-pilot':20,
    'starfall:planet-hopper':30, 'starfall:star-legend':40,
    'starfall:ability-collector':25
  });
  const maxBalance = 10000000;
  const normalizeNickname = (value) => String(value || 'Jogador').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR') || 'jogador';
  const safeBalance = (value) => Math.max(0, Math.min(maxBalance, Math.floor(Number(value) || 0)));
  const profile = () => {
    try { return window.CV_GAMES_PROFILE?.getProfile?.() || JSON.parse(localStorage.getItem('cv-games-profile') || 'null') || { nickname:'Jogador' }; }
    catch { return { nickname:'Jogador' }; }
  };
  const currentNickname = () => normalizeNickname(profile().nickname);
  const localKey = (nickname = currentNickname()) => localPrefix + encodeURIComponent(normalizeNickname(nickname));
  const accountKey = (userId) => accountPrefix + encodeURIComponent(String(userId || ''));
  const readLocalBalance = (nickname) => {
    try { return safeBalance(localStorage.getItem(localKey(nickname))); } catch { return 0; }
  };
  const writeLocalBalance = (value, nickname) => {
    const balance = safeBalance(value);
    try { localStorage.setItem(localKey(nickname), String(balance)); } catch { /* O saldo continua disponível nesta sessão. */ }
    return balance;
  };
  const refreshBadges = () => {
    const loading = isBalanceLoading();
    const unavailable = isBalanceUnavailable();
    const balance = loading || unavailable ? '' : getBalance(currentNickname()).toLocaleString('pt-BR');
    document.querySelectorAll('[data-cv-coin-balance]').forEach((node) => {
      node.classList.toggle('cv-coin-balance-loading', loading);
      node.classList.toggle('cv-coin-balance-unavailable', unavailable);
      node.textContent = balance;
      node.setAttribute('aria-label', loading ? 'Carregando saldo de CV Coins' : unavailable ? 'Saldo de CV Coins indisponível' : `${balance} CV Coins`);
      node.setAttribute('aria-busy', String(loading));
    });
  };
  const dispatchChange = () => {
    refreshBadges();
    window.dispatchEvent(new CustomEvent('cv-games-wallet-change', {
      detail:{ currency:'cv-coin', balance:getBalance(), accountId:walletUserId || '', nickname:walletNickname, loading:isBalanceLoading(), unavailable:isBalanceUnavailable() }
    }));
  };

  let walletUserId = '';
  let walletNickname = '';
  let walletState = null;
  let walletLoading = null;
  let walletError = '';
  let accountLoadPending = false;
  let generation = 0;
  let lastSessionUserId = '';

  function isAccountWallet(nickname = currentNickname()) {
    return Boolean(walletUserId && walletState && walletNickname === normalizeNickname(nickname));
  }

  function getBalance(nickname = currentNickname()) {
    const normalized = normalizeNickname(nickname);
    if (isAccountWallet(normalized)) return safeBalance(walletState.balance);
    if (walletUserId && walletNickname === normalized) {
      try {
        const cached = JSON.parse(localStorage.getItem(accountKey(walletUserId)) || 'null');
        if (cached && cached.nickname === normalized) return safeBalance(cached.balance);
      } catch { /* O saldo local da conta será recarregado do banco. */ }
    }
    return readLocalBalance(normalized);
  }

  function accountIdentityExpected() { return Boolean(profile().accountId); }
  function isBalanceLoading() { return accountLoadPending && accountIdentityExpected(); }
  function isBalanceUnavailable() { return Boolean(walletError && accountIdentityExpected() && !isBalanceLoading()); }

  function setBalance(value, nickname = currentNickname()) {
    const normalized = normalizeNickname(nickname);
    const balance = safeBalance(value);
    if (isAccountWallet(normalized)) {
      walletState = { ...walletState, balance };
      try { localStorage.setItem(accountKey(walletUserId), JSON.stringify({ nickname:normalized, balance })); } catch { /* Cache opcional. */ }
    } else {
      writeLocalBalance(balance, normalized);
    }
    dispatchChange();
    return balance;
  }

  // O modo offline mantém sua carteira local. Uma conta Google nunca pode
  // acrescentar ou descontar saldo remoto chamando funções do navegador.
  function addCoins(amount, nickname = currentNickname()) {
    if (isAccountWallet(nickname)) return getBalance(nickname);
    return setBalance(getBalance(nickname) + Math.max(0, Math.floor(Number(amount) || 0)), nickname);
  }
  function spendCoins(amount, nickname = currentNickname()) {
    if (isAccountWallet(nickname)) return false;
    const cost = Math.max(0, Math.floor(Number(amount) || 0));
    const balance = getBalance(nickname);
    if (balance < cost) return false;
    setBalance(balance - cost, nickname);
    return true;
  }

  async function loadAccountState(force = false) {
    if (!force && isAccountWallet()) return getEconomyStateSnapshot();
    if (walletLoading && !force) return walletLoading;
    const myGeneration = ++generation;
    walletError = '';
    accountLoadPending = accountIdentityExpected();
    dispatchChange();
    walletLoading = (async () => {
      const auth = window.CV_GAMES_AUTH;
      if (!auth?.client) {
        if (accountIdentityExpected()) walletError = 'Carteira da conta indisponível.';
        return null;
      }
      let session = null;
      let cloudProfile = null;
      try {
        session = await auth.getAuthorizedSession?.();
        cloudProfile = session ? await auth.getProfile?.({ session }) : null;
      } catch (error) {
        walletError = String(error?.message || 'Não foi possível verificar a conta.');
        return null;
      }
      if (myGeneration !== generation) return null;
      if (!session?.user?.id || !cloudProfile?.setup_complete) {
        walletUserId = '';
        walletNickname = '';
        walletState = null;
        lastSessionUserId = session?.user?.id || '';
        dispatchChange();
        return null;
      }
      const id = session.user.id;
      const nickname = normalizeNickname(cloudProfile.nickname_display || cloudProfile.nickname);
      lastSessionUserId = id;
      const { data, error } = await auth.client.rpc('cv_economy_get_state');
      if (error) throw error;
      if (myGeneration !== generation || currentNickname() !== nickname) return null;
      walletUserId = id;
      walletNickname = nickname;
      walletState = {
        balance:safeBalance(data?.balance),
        catalog:Array.isArray(data?.catalog) ? data.catalog : [],
        owned:Array.isArray(data?.owned) ? data.owned : [],
        equipped:data?.equipped && typeof data.equipped === 'object' ? data.equipped : {},
        dailyCalendar:data?.daily_calendar && typeof data.daily_calendar === 'object' ? data.daily_calendar : null,
        achievementClaims:Array.isArray(data?.achievement_claims) ? data.achievement_claims : [],
        ledger:Array.isArray(data?.ledger) ? data.ledger : []
      };
      walletError = '';
      window.CV_GAMES_PROFILE?.saveCosmetics?.(walletState.equipped);
      try { localStorage.setItem(accountKey(id), JSON.stringify({ nickname, balance:walletState.balance })); } catch { /* Cache opcional. */ }
      dispatchChange();
      window.dispatchEvent(new CustomEvent('cv-games-cosmetics-change', { detail:{ ...walletState, userId:id } }));
      return getEconomyStateSnapshot();
    })().catch((error) => {
      walletError = String(error?.message || error || 'Não foi possível carregar a carteira.');
      return null;
    }).finally(() => {
      if (myGeneration === generation) {
        walletLoading = null;
        accountLoadPending = false;
        dispatchChange();
      }
    });
    return walletLoading;
  }

  function getEconomyStateSnapshot() {
    if (!walletState) return null;
    return {
      ...walletState,
      catalog:walletState.catalog.map((item) => ({ ...item })),
      owned:[...walletState.owned],
      equipped:{ ...walletState.equipped },
      dailyCalendar:walletState.dailyCalendar ? {
        ...walletState.dailyCalendar,
        claims:Array.isArray(walletState.dailyCalendar.claims) ? walletState.dailyCalendar.claims.map((claim) => ({ ...claim })) : []
      } : null,
      achievementClaims:walletState.achievementClaims.map((claim) => ({ ...claim })),
      ledger:walletState.ledger.map((item) => ({ ...item }))
    };
  }

  async function getEconomyState(force = false) {
    if (!force && isAccountWallet()) return getEconomyStateSnapshot();
    const snapshot = await loadAccountState(force);
    return snapshot || getEconomyStateSnapshot();
  }

  async function refresh(force = true) {
    await loadAccountState(force);
    return getBalance();
  }

  async function callAccountRpc(name, args = {}) {
    await loadAccountState();
    if (!walletUserId || !walletState) throw new Error('Entre com uma conta Google configurada para usar este recurso.');
    const auth = window.CV_GAMES_AUTH;
    const { data, error } = await auth.client.rpc(name, args);
    if (error) throw error;
    if (typeof data?.balance === 'number') setBalance(data.balance, walletNickname);
    await loadAccountState(true);
    return data;
  }

  async function purchaseCosmetic(cosmeticId) {
    const result = await callAccountRpc('cv_buy_cosmetic', { p_cosmetic_id:String(cosmeticId || '') });
    return result;
  }
  async function equipCosmetic(cosmeticId) {
    const result = await callAccountRpc('cv_equip_cosmetic', { p_cosmetic_id:String(cosmeticId || '') });
    return result;
  }
  async function claimStarfallMission(missionId) {
    return callAccountRpc('cv_wallet_claim_starfall_mission', { p_mission_id:String(missionId || '') });
  }

  function getAchievementClaims() {
    if (isAccountWallet()) {
      return Object.fromEntries((walletState.achievementClaims || []).map((claim) => [String(claim.achievement_id), {
        reward:safeBalance(claim.reward), claimedAt:claim.claimed_at || ''
      }]));
    }
    try {
      const saved = JSON.parse(localStorage.getItem(achievementClaimsKey) || '{}');
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch { return {}; }
  }

  async function claimAchievement(achievementId) {
    const id = String(achievementId || '');
    const reward = achievementRewards[id];
    if (!reward) throw new Error('Esta conquista não tem uma recompensa disponível.');
    const unlocked = id.startsWith('starfall:')
      ? window.CV_STARFALL_PROFILE?.getAchievementState?.(id.slice('starfall:'.length))
      : window.CV_GAMES_ACHIEVEMENTS?.getState?.()?.achievements?.some((item) => item.id === id && item.unlocked);
    if (!unlocked) throw new Error('Conclua a conquista antes de resgatar a recompensa.');
    await loadAccountState();
    if (walletUserId && walletState) {
      await window.CV_GAMES_ACCOUNT_PROGRESS?.flush?.();
      const auth = window.CV_GAMES_AUTH;
      const { data, error } = await auth.client.rpc('cv_claim_game_achievement', { p_achievement_id:id });
      if (error) throw error;
      await loadAccountState(true);
      return data || { ok:true, amount:reward, balance:getBalance() };
    }
    if (accountIdentityExpected()) throw new Error('Não foi possível carregar a carteira Google. Tente novamente em instantes.');
    const claims = getAchievementClaims();
    if (claims[id]) return { ok:true, already_claimed:true, amount:safeBalance(claims[id].reward) };
    const balance = addCoins(reward);
    claims[id] = { reward, claimedAt:new Date().toISOString() };
    try { localStorage.setItem(achievementClaimsKey, JSON.stringify(claims)); } catch { /* O saldo local permanece nesta sessão. */ }
    window.dispatchEvent(new CustomEvent('cv-games-achievements-change', { detail:{ achievementClaimed:id } }));
    return { ok:true, amount:reward, balance };
  }

  function waitUntilReady(nickname = currentNickname()) {
    if (normalizeNickname(nickname) !== currentNickname()) return Promise.resolve();
    return loadAccountState();
  }
  async function persistBalance(nickname = currentNickname()) {
    if (normalizeNickname(nickname) !== currentNickname()) return false;
    await loadAccountState();
    // Contas são somente leitura no cliente; alterações vêm de RPCs transacionais.
    return isAccountWallet(nickname);
  }
  function resetSynchronizedBalances() {
    try {
      const keys = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key?.startsWith(localPrefix)) keys.push(key);
      }
      keys.forEach((key) => localStorage.setItem(key, '0'));
    } catch { /* O cache local ainda é opcional. */ }
    dispatchChange();
  }

  const api = Object.freeze({
    currency:'CV Coin', getBalance, setBalance, addCoins, spendCoins,
    refresh, waitUntilReady, persistBalance, resetSynchronizedBalances,
    isAccountWallet, getEconomyState, purchaseCosmetic, equipCosmetic,
    claimStarfallMission, claimAchievement, getAchievementClaims,
    isBalanceLoading, isBalanceUnavailable,
    getResetMarker:() => '', getSyncError:() => walletError
  });
  window.CV_GAMES_WALLET = api;
  window.CV_GAMES_ECONOMY = api;

  window.addEventListener('cv-games-profile-change', () => {
    walletUserId = ''; walletNickname = ''; walletState = null; walletLoading = null;
    dispatchChange(); void loadAccountState(true);
  });
  window.addEventListener('cv-games-auth-change', () => { void loadAccountState(true); });
  window.addEventListener('storage', (event) => {
    if (event.key === 'cv-games-profile') { walletUserId = ''; walletNickname = ''; walletState = null; void loadAccountState(true); }
    if (!event.key || event.key.startsWith(localPrefix)) dispatchChange();
  });
  window.addEventListener('online', () => { void loadAccountState(true); });
  window.addEventListener('pageshow', () => { if (accountIdentityExpected()) void loadAccountState(true); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && accountIdentityExpected()) void loadAccountState(true);
  });
  window.CV_GAMES_AUTH?.client?.auth.onAuthStateChange((event, session) => {
    const nextId = session?.user?.id || '';
    if (nextId !== lastSessionUserId || ['SIGNED_OUT','SIGNED_IN','USER_UPDATED'].includes(event)) {
      walletUserId = ''; walletNickname = ''; walletState = null;
      window.setTimeout(() => { void loadAccountState(true); }, 0);
    }
  });
  refreshBadges();
  void loadAccountState();
}());
