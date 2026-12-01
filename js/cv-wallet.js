(function () {
  'use strict';

  const storagePrefix = 'cv-games-cv-coin-v1:';
  const syncBaselinePrefix = 'cv-games-cv-coin-sync-v1:';
  const resetMarkerPrefix = 'cv-games-cv-coin-reset-v1:';
  const maxBalance = 10000000;
  const synchronizedProfiles = new Set([
    'educvv', 'poder', 'cypher', 'nys', 'kauan b', 'eduardo f', 'luiz g', 'yago k',
    'johnata h', 'felype j', 'joao p', 'natan r', 'ismail s', 'brendo t', 'adryan v',
    'storm', 'geovanagamer099', 'hiago a', 'educvv dev', 'educvv dev1', 'adm'
  ]);
  const settingsNickname = (nickname) => normalizeNickname(nickname) === 'geovanagamer099'
    ? 'storm'
    : normalizeNickname(nickname);
  const normalizeNickname = (value) => String(value || 'Jogador')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('pt-BR') || 'jogador';
  const isUnlimitedProfile = (nickname = currentNickname()) => normalizeNickname(nickname) === 'teste';
  const currentNickname = () => {
    try {
      const profile = window.CV_GAMES_PROFILE?.getProfile?.()
        || JSON.parse(localStorage.getItem('cv-games-profile') || 'null');
      return normalizeNickname(profile?.nickname);
    } catch {
      return 'jogador';
    }
  };
  const storageKey = (nickname = currentNickname()) => storagePrefix + encodeURIComponent(normalizeNickname(nickname));
  const getBalance = (nickname) => {
    if (isUnlimitedProfile(nickname || currentNickname())) return Infinity;
    try {
      const value = Number(localStorage.getItem(storageKey(nickname)) || 0);
      return Number.isFinite(value) ? Math.max(0, Math.min(maxBalance, Math.floor(value))) : 0;
    } catch {
      return 0;
    }
  };
  const safeBalance = (value) => Math.max(0, Math.min(maxBalance, Math.floor(Number(value) || 0)));
  const refreshBadges = () => {
    const nickname = currentNickname();
    const balance = isUnlimitedProfile(nickname) ? '∞' : getBalance(nickname).toLocaleString('pt-BR');
    document.querySelectorAll('[data-cv-coin-balance]').forEach((node) => {
      node.textContent = balance;
      node.setAttribute('aria-label', `${balance} CV Coins`);
    });
  };

  let syncGeneration = 0;
  let syncNickname = '';
  let syncReadyNickname = '';
  let pendingNickname = '';
  let syncAttemptedNickname = '';
  let syncReadyPromise = Promise.resolve();
  let syncWriteTimer = 0;
  let walletMutationRevision = 0;
  let syncWriteChain = Promise.resolve();
  let syncLastError = '';

  const baselineKey = (nickname) => syncBaselinePrefix + encodeURIComponent(normalizeNickname(nickname));
  const resetMarkerKey = (nickname) => resetMarkerPrefix + encodeURIComponent(settingsNickname(nickname));
  function saveBaseline(nickname, balance) {
    try { localStorage.setItem(baselineKey(nickname), String(safeBalance(balance))); } catch { /* A sincronização continua nesta sessão. */ }
  }
  function readBaseline(nickname) {
    try {
      const raw = localStorage.getItem(baselineKey(nickname));
      if (raw === null) return null;
      const value = Number(raw);
      return Number.isFinite(value) ? safeBalance(value) : null;
    } catch { return null; }
  }
  function writeLocalBalance(balance, nickname) {
    const safeValue = safeBalance(balance);
    try { localStorage.setItem(storageKey(nickname), String(safeValue)); } catch { /* O saldo continua disponível nesta sessão. */ }
    return safeValue;
  }
  function dispatchBalanceChange(balance, nickname) {
    try {
      window.dispatchEvent(new CustomEvent('cv-games-wallet-change', {
        detail: { currency: 'cv-coin', balance, nickname: normalizeNickname(nickname) }
      }));
    } catch { /* O saldo permanece salvo mesmo sem suporte a eventos personalizados. */ }
  }
  function scheduleCloudWrite(delay = 350) {
    if (!syncNickname || syncReadyNickname !== syncNickname) return;
    window.clearTimeout(syncWriteTimer);
    syncWriteTimer = window.setTimeout(() => { syncWriteTimer = 0; void flushCloudBalance(); }, delay);
  }
  async function flushCloudBalance() {
    const profileNickname = syncNickname;
    const nickname = settingsNickname(profileNickname);
    const auth = window.CV_GAMES_AUTH;
    if (!profileNickname || syncReadyNickname !== profileNickname || !auth?.client) return false;
    const balance = getBalance(profileNickname);
    const revision = walletMutationRevision;
    syncWriteChain = syncWriteChain.catch(() => false).then(async () => {
      if (syncNickname !== profileNickname || syncReadyNickname !== profileNickname) return false;
      const payload = { cv_coins: safeBalance(balance), updated_at: new Date().toISOString() };
      let { data, error } = await auth.client.from('starfall_settings')
        .update(payload).eq('nickname', nickname).select('nickname').maybeSingle();
      if (error) throw error;
      if (!data) {
        ({ data, error } = await auth.client.from('starfall_settings')
          .insert({ nickname, ...payload }).select('nickname').maybeSingle());
        // Se outra aba criou a linha ao mesmo tempo, atualize a mesma linha.
        if (error?.code === '23505') {
          ({ error } = await auth.client.from('starfall_settings')
            .update(payload).eq('nickname', nickname));
        }
        if (error) throw error;
      }
      if (syncNickname !== profileNickname) return false;
      syncLastError = '';
      saveBaseline(nickname, balance);
      if (walletMutationRevision !== revision && getBalance(profileNickname) !== balance) scheduleCloudWrite();
      return true;
    }).catch((error) => {
      syncLastError = String(error?.message || error || 'Falha ao sincronizar CV Coins.');
      // O saldo continua salvo localmente; uma nova tentativa pode ser feita sem perder o valor.
      return false;
    });
    return syncWriteChain;
  }

  function activateAccountSync(force = false) {
    const profileNickname = currentNickname();
    const nickname = settingsNickname(profileNickname);
    if (!force && (pendingNickname === profileNickname || syncReadyNickname === profileNickname || syncAttemptedNickname === profileNickname)) return syncReadyPromise;
    const generation = ++syncGeneration;
    pendingNickname = profileNickname;
    syncAttemptedNickname = profileNickname;
    syncNickname = '';
    syncReadyNickname = '';
    syncReadyPromise = (async () => {
      const auth = window.CV_GAMES_AUTH;
      if (!auth?.client) { syncAttemptedNickname = ''; return; }
      if (!synchronizedProfiles.has(nickname)) return;
      // Os dois perfis administrativos exigem sua sessão real. Os demais usam
      // a lista de apelidos que já está autorizada nas preferências do Starfall.
      if (nickname === 'educvv' || nickname === 'poder') {
        let session = null;
        try {
          session = nickname === 'educvv'
            ? await auth.getOwnerSession?.()
            : await auth.getPowerSession?.();
        } catch { session = null; }
        const role = normalizeNickname(session?.user?.app_metadata?.cv_profile || '');
        if (!session?.user?.id || role !== nickname) return;
      }
      if (generation !== syncGeneration || profileNickname !== currentNickname()) return;

      const localAtStart = getBalance(profileNickname);
      const revisionAtStart = walletMutationRevision;
      let { data, error } = await auth.client.from('starfall_settings')
        .select('cv_coins,cv_coins_reset_at').eq('nickname', nickname).maybeSingle();
      if (error && /cv_coins_reset_at/i.test(String(error.message || error.details || ''))) {
        ({ data, error } = await auth.client.from('starfall_settings')
          .select('cv_coins').eq('nickname', nickname).maybeSingle());
      }
      if (error) throw error;
      if (generation !== syncGeneration || profileNickname !== currentNickname()) return;

      const resetMarker = String(data?.cv_coins_reset_at || '');
      let resetApplied = false;
      if (resetMarker) {
        try {
          resetApplied = localStorage.getItem(resetMarkerKey(nickname)) !== resetMarker;
          if (resetApplied) {
            writeLocalBalance(0, profileNickname);
            saveBaseline(nickname, 0);
            localStorage.setItem(resetMarkerKey(nickname), resetMarker);
          }
        } catch { /* A versão remota ainda será aplicada na próxima sincronização. */ }
      }
      const localAtFinish = getBalance(profileNickname);
      const changedDuringLoad = walletMutationRevision !== revisionAtStart
        ? resetApplied ? localAtFinish : localAtFinish - localAtStart
        : 0;
      const baseline = readBaseline(nickname);
      const remoteBalance = data ? safeBalance(data.cv_coins) : 0;
      const localAtMerge = resetApplied ? 0 : localAtStart;
      const localUnsyncedDelta = data && baseline !== null ? localAtMerge - baseline : 0;
      const initialMergedBalance = data
        ? baseline === null ? Math.max(remoteBalance, localAtMerge) : safeBalance(remoteBalance + localUnsyncedDelta)
        : localAtStart;
      const mergedBalance = safeBalance(initialMergedBalance + changedDuringLoad);

      syncNickname = profileNickname;
      syncReadyNickname = profileNickname;
      writeLocalBalance(mergedBalance, profileNickname);
      if (data && mergedBalance === remoteBalance) saveBaseline(nickname, remoteBalance);
      refreshBadges();
      dispatchBalanceChange(mergedBalance, profileNickname);
      if (!data || mergedBalance !== remoteBalance) scheduleCloudWrite();
    })().catch((error) => {
      syncLastError = String(error?.message || error || 'Falha ao carregar CV Coins.');
      if (generation === syncGeneration) {
        syncNickname = '';
        syncReadyNickname = '';
        syncAttemptedNickname = '';
      }
      // Sem conexão ou sem a migração do banco, o perfil segue usando o saldo deste aparelho.
    }).finally(() => {
      if (generation === syncGeneration) {
        pendingNickname = '';
        refreshBadges();
      }
    });
    return syncReadyPromise;
  }

  const setBalance = (value, nickname) => {
    const targetNickname = normalizeNickname(nickname || currentNickname());
    if (isUnlimitedProfile(targetNickname)) {
      refreshBadges();
      return Infinity;
    }
    const safeValue = writeLocalBalance(value, targetNickname);
    walletMutationRevision += 1;
    refreshBadges();
    dispatchBalanceChange(safeValue, targetNickname);
    if (syncNickname === targetNickname && syncReadyNickname === targetNickname) scheduleCloudWrite();
    return safeValue;
  };
  function resetSynchronizedBalances() {
    synchronizedProfiles.forEach((nickname) => writeLocalBalance(0, nickname));
    walletMutationRevision += 1;
    const nickname = currentNickname();
    refreshBadges();
    dispatchBalanceChange(getBalance(nickname), nickname);
    if (syncNickname === nickname && syncReadyNickname === nickname) scheduleCloudWrite();
  }
  const addCoins = (amount, nickname) => isUnlimitedProfile(nickname || currentNickname())
    ? Infinity
    : setBalance(getBalance(nickname) + Math.max(0, Math.floor(Number(amount) || 0)), nickname);
  const spendCoins = (amount, nickname) => {
    if (isUnlimitedProfile(nickname || currentNickname())) return true;
    const cost = Math.max(0, Math.floor(Number(amount) || 0));
    const balance = getBalance(nickname);
    if (balance < cost) return false;
    setBalance(balance - cost, nickname);
    return true;
  };
  const waitUntilReady = (nickname = currentNickname()) => {
    const target = normalizeNickname(nickname);
    if (target !== currentNickname()) return Promise.resolve();
    if (pendingNickname !== target && syncReadyNickname !== target && syncAttemptedNickname !== target) activateAccountSync();
    return syncReadyPromise;
  };
  async function persistBalance(nickname = currentNickname()) {
    const target = normalizeNickname(nickname);
    if (target !== currentNickname()) return false;
    await waitUntilReady(target);
    if (syncReadyNickname !== target || syncNickname !== target) {
      await activateAccountSync(true);
    }
    if (syncReadyNickname !== target || syncNickname !== target) return false;
    window.clearTimeout(syncWriteTimer);
    syncWriteTimer = 0;
    return Boolean(await flushCloudBalance());
  }

  function getResetMarker(nickname = currentNickname()) {
    try { return localStorage.getItem(resetMarkerKey(nickname)) || ''; } catch { return ''; }
  }
  window.CV_GAMES_WALLET = Object.freeze({ currency: 'CV Coin', getBalance, setBalance, addCoins, spendCoins, resetSynchronizedBalances, hasUnlimitedBalance: isUnlimitedProfile, refresh: refreshBadges, waitUntilReady, persistBalance, getResetMarker, getSyncError: () => syncLastError });
  window.addEventListener('cv-games-profile-change', () => { refreshBadges(); void activateAccountSync(); });
  window.addEventListener('cv-games-wallet-change', refreshBadges);
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key.startsWith(storagePrefix) || event.key === 'cv-games-profile') {
      refreshBadges();
      if (event.key === 'cv-games-profile') void activateAccountSync();
    }
  });
  window.addEventListener('online', () => { void activateAccountSync(true); });
  window.CV_GAMES_AUTH?.client?.auth.onAuthStateChange(() => {
    window.setTimeout(() => { void activateAccountSync(true); }, 0);
  });
  refreshBadges();
  void activateAccountSync();
}());

