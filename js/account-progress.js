(function () {
  'use strict';

  const auth = window.CV_GAMES_AUTH;
  const bucketPrefix = 'cv-games-progress-bucket-v1:';
  const activeBucketKey = 'cv-games-progress-active-owner-v1';
  const favoritesKey = 'cv-games-favorites';
  const favoritesStateKey = 'cv-games-favorites-state-v1';
  const exactKeys = new Set(['cv-games-stats', 'cv-games-achievements', favoritesKey, favoritesStateKey, 'cv-games-achievement-rewards-v1']);
  const prefixes = [
    'cv-games-cv-starfall', 'cv-starfall', 'starfall-'
  ];
  let activeOwner = '';
  let cloudReady = false;
  let syncing = false;
  let internalStorageMutation = false;
  let pendingTimer = 0;
  let lastSerialized = '';
  let activationRevision = 0;

  const isTracked = (key) => exactKeys.has(key) || prefixes.some((prefix) => key.startsWith(prefix));
  const readTracked = () => {
    const snapshot = {};
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key && isTracked(key)) snapshot[key] = localStorage.getItem(key);
    }
    return snapshot;
  };
  const saveBucket = (owner, snapshot = readTracked()) => {
    try { localStorage.setItem(bucketPrefix + owner, JSON.stringify(snapshot)); } catch { /* O jogo permanece utilizável sem cópia de segurança local. */ }
  };
  const readBucket = (owner) => {
    try {
      const value = JSON.parse(localStorage.getItem(bucketPrefix + owner) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  };
  const replaceTracked = (snapshot) => {
    const current = readTracked();
    internalStorageMutation = true;
    try {
      Object.keys(current).forEach((key) => localStorage.removeItem(key));
      Object.entries(snapshot || {}).forEach(([key, value]) => {
        if (isTracked(key) && typeof value === 'string') localStorage.setItem(key, value);
      });
    } finally { internalStorageMutation = false; }
  };
  const deepMerge = (remoteValue, localValue) => {
    if (Array.isArray(remoteValue) && Array.isArray(localValue)) {
      const values = [...remoteValue];
      localValue.forEach((item) => { if (!values.some((value) => JSON.stringify(value) === JSON.stringify(item))) values.push(item); });
      return values;
    }
    if (Number.isFinite(remoteValue) && Number.isFinite(localValue)) return Math.max(remoteValue, localValue);
    if (remoteValue && localValue && typeof remoteValue === 'object' && typeof localValue === 'object'
      && !Array.isArray(remoteValue) && !Array.isArray(localValue)) {
      const merged = { ...remoteValue };
      Object.entries(localValue).forEach(([key, value]) => {
        merged[key] = Object.prototype.hasOwnProperty.call(merged, key) ? deepMerge(merged[key], value) : value;
      });
      return merged;
    }
    return localValue === undefined ? remoteValue : remoteValue === undefined ? localValue : remoteValue;
  };
  const parseJson = (raw, fallback) => {
    try { return JSON.parse(raw); } catch { return fallback; }
  };
  const favoriteEntries = (snapshot) => {
    const savedState = parseJson(snapshot?.[favoritesStateKey], null);
    const entries = savedState && typeof savedState === 'object' && !Array.isArray(savedState)
      && savedState.entries && typeof savedState.entries === 'object' && !Array.isArray(savedState.entries)
      ? savedState.entries : null;
    if (entries) return Object.fromEntries(Object.entries(entries).filter(([id, item]) => (
      typeof id === 'string' && item && typeof item === 'object' && typeof item.active === 'boolean'
    )).map(([id, item]) => [id, { active:item.active, updatedAt:Math.max(0, Number(item.updatedAt) || 0) }]));
    const legacy = parseJson(snapshot?.[favoritesKey], []);
    return Object.fromEntries((Array.isArray(legacy) ? legacy : [])
      .filter((id) => typeof id === 'string').map((id) => [id, { active:true, updatedAt:0 }]));
  };
  const mergeFavoriteEntries = (left, right) => {
    const merged = { ...left };
    Object.entries(right).forEach(([id, item]) => {
      const existing = merged[id];
      if (!existing || item.updatedAt > existing.updatedAt
        || (item.updatedAt === existing.updatedAt && item.active === false)) merged[id] = item;
    });
    return merged;
  };
  const mergeSnapshots = (remote, local) => {
    const merged = { ...remote };
    Object.entries(local).forEach(([key, localRaw]) => {
      if (key === favoritesKey || key === favoritesStateKey) return;
      const remoteRaw = merged[key];
      if (remoteRaw == null) { merged[key] = localRaw; return; }
      if (key.includes('-sync-v1:') || key.includes('-reset-v1:')) return;
      try {
        const remoteValue = JSON.parse(remoteRaw);
        const localValue = JSON.parse(localRaw);
        merged[key] = JSON.stringify(deepMerge(remoteValue, localValue));
      } catch {
        if (/best|wave|score|visit|access|achievement|progress|record/i.test(key)) {
          merged[key] = String(Math.max(Number(remoteRaw) || 0, Number(localRaw) || 0));
        }
      }
    });
    const entries = mergeFavoriteEntries(favoriteEntries(remote), favoriteEntries(local));
    merged[favoritesStateKey] = JSON.stringify({ version:1, entries });
    merged[favoritesKey] = JSON.stringify(Object.entries(entries).filter(([, item]) => item.active).map(([id]) => id));
    return merged;
  };

  async function activate(options = {}) {
    const revision = ++activationRevision;
    if (!auth?.client) { cloudReady = false; return; }
    let session = null;
    try { session = await auth.getAuthorizedSession(); } catch { session = null; }
    let profile = null;
    if (session?.user?.id) {
      try { profile = await auth.getProfile({ session, force:options.force === true }); } catch { profile = null; }
    }
    if (revision !== activationRevision) return;
    const nextOwner = profile?.setup_complete && profile?.user_id ? `google:${profile.user_id}` : 'offline';
    const currentSnapshot = readTracked();
    let previousOwner = 'offline';
    try { previousOwner = localStorage.getItem(activeBucketKey) || 'offline'; } catch { /* Usa o espaço local. */ }
    if (nextOwner !== previousOwner) {
      saveBucket(previousOwner, currentSnapshot);
      replaceTracked(readBucket(nextOwner));
      activeOwner = nextOwner;
      try { localStorage.setItem(activeBucketKey, nextOwner); } catch { /* A sessão continua ativa. */ }
    } else activeOwner = nextOwner;

    cloudReady = false;
    if (nextOwner === 'offline') {
      const normalized = mergeSnapshots({}, readTracked());
      replaceTracked(normalized);
      saveBucket('offline', normalized);
      window.dispatchEvent(new CustomEvent('cv-games-account-progress-ready', { detail:{ userId:'' } }));
      return;
    }
    try {
      const profileStore = window.CV_GAMES_PROFILE;
      const currentProfile = profileStore?.getProfile?.() || {};
      profileStore?.saveProfile?.({
        ...currentProfile,
        nickname:profile.nickname_display || profile.nickname,
        avatarUrl:profile.avatar_url || session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture || '',
        accountId:profile.user_id
      });
      localStorage.setItem('cv-games-account-mode', 'google');
    } catch { /* O progresso da conta ainda pode sincronizar sem atualizar o perfil visual. */ }
    const { data, error } = await auth.client.from('cv_player_progress')
      .select('state').eq('user_id', profile.user_id).maybeSingle();
    if (revision !== activationRevision) return;
    if (error) return;
    const remote = data?.state && typeof data.state === 'object' && !Array.isArray(data.state) ? data.state : {};
    // O progresso do modo Jogador pertence ao aparelho/perfil offline e não é
    // somado à conta Google quando a pessoa entra ou troca de conta.
    const localState = readTracked();
    const merged = mergeSnapshots(remote, localState);
    replaceTracked(merged);
    saveBucket(nextOwner, merged);
    cloudReady = true;
    lastSerialized = JSON.stringify(merged);
    if (JSON.stringify(remote) !== lastSerialized) scheduleWrite(0);
    window.dispatchEvent(new CustomEvent('cv-games-account-progress-ready', { detail:{ userId:profile.user_id } }));
  }

  function scheduleWrite(delay = 900) {
    if (!cloudReady || activeOwner === 'offline') return;
    window.clearTimeout(pendingTimer);
    pendingTimer = window.setTimeout(() => { void flush(); }, delay);
  }

  async function flush() {
    if (!cloudReady || activeOwner === 'offline' || syncing) return;
    const ownerAtStart = activeOwner;
    const session = await auth.getAuthorizedSession().catch(() => null);
    const profile = session ? await auth.getProfile({ session }).catch(() => null) : null;
    if (!profile?.user_id || `google:${profile.user_id}` !== activeOwner) { cloudReady = false; return; }
    const localState = readTracked();
    const localSerialized = JSON.stringify(localState);
    if (localSerialized === lastSerialized) return;
    syncing = true;
    try {
      const { data:latest, error:readError } = await auth.client.from('cv_player_progress')
        .select('state').eq('user_id', profile.user_id).maybeSingle();
      if (readError) throw readError;
      if (!cloudReady || `google:${profile.user_id}` !== activeOwner) return;
      const remote = latest?.state && typeof latest.state === 'object' && !Array.isArray(latest.state) ? latest.state : {};
      const state = mergeSnapshots(remote, localState);
      const serialized = JSON.stringify(state);
      if (serialized === JSON.stringify(remote)) {
        replaceTracked(state);
        lastSerialized = serialized;
        saveBucket(activeOwner, state);
        return;
      }
      const { data:persisted, error } = await auth.client.rpc('cv_merge_player_progress', { p_state:state });
      if (error) throw error;
      if (!cloudReady || `google:${profile.user_id}` !== activeOwner) return;
      const saved = persisted && typeof persisted === 'object' && !Array.isArray(persisted) ? persisted : state;
      replaceTracked(saved);
      lastSerialized = JSON.stringify(saved);
      saveBucket(activeOwner, saved);
    } catch (error) {
      window.dispatchEvent(new CustomEvent('cv-games-account-sync-error', { detail:{ message:error?.message || 'Falha ao sincronizar o progresso.' } }));
    } finally {
      syncing = false;
      if (cloudReady && activeOwner !== ownerAtStart) scheduleWrite(0);
    }
  }

  function changed() {
    if (internalStorageMutation) return;
    saveBucket(activeOwner || 'offline');
    scheduleWrite();
  }

  function watchLocalProgressWrites() {
    try {
      const storagePrototype = Storage.prototype;
      if (storagePrototype.__cvGamesProgressWatch) return;
      const originalSetItem = storagePrototype.setItem;
      const originalRemoveItem = storagePrototype.removeItem;
      const originalClear = storagePrototype.clear;
      Object.defineProperty(storagePrototype, '__cvGamesProgressWatch', { value:true });
      storagePrototype.setItem = function (key, value) {
        const result = originalSetItem.call(this, key, value);
        if (this === localStorage && isTracked(String(key))) changed();
        return result;
      };
      storagePrototype.removeItem = function (key) {
        const tracked = this === localStorage && isTracked(String(key));
        const result = originalRemoveItem.call(this, key);
        if (tracked) changed();
        return result;
      };
      storagePrototype.clear = function () {
        const tracked = this === localStorage && Object.keys(readTracked()).length > 0;
        const result = originalClear.call(this);
        if (tracked) changed();
        return result;
      };
    } catch { /* Os módulos ainda sincronizam pelos eventos próprios. */ }
  }

  watchLocalProgressWrites();
  window.addEventListener('storage', (event) => { if (!event.key || isTracked(event.key)) changed(); });
  ['cv-games-stats-change', 'cv-games-achievements-change', 'cv-games-favorites-change', 'cv-games-wallet-change', 'cv-games-starfall-progress-change']
    .forEach((eventName) => window.addEventListener(eventName, changed));
  window.addEventListener('cv-games-account-profile-ready', () => { void activate({ force:true }); });
  window.addEventListener('cv-games-auth-change', () => { void activate({ force:true }); });
  window.addEventListener('online', () => { if (cloudReady) scheduleWrite(0); });
  window.addEventListener('pagehide', () => { if (cloudReady) void flush(); });
  void activate();
  window.CV_GAMES_ACCOUNT_PROGRESS = Object.freeze({ flush, activate, isCloudReady:() => cloudReady });
}());
