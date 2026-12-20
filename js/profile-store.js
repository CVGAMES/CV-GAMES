(function () {
  'use strict';

  const storageKey = 'cv-games-profile';
  const schemaVersion = 2;
  const avatarOptions = Object.freeze(['🎮', '👾', '🕹️', '🔥', '⚡', '🏆', '🐉', '🚀']);
  const defaultProfile = Object.freeze({ nickname: 'Jogador', avatar: '🎮' });
  const cosmeticSlots = Object.freeze({
    frame:new Set(['frame-aurora','frame-orbit','frame-gold']),
    banner:new Set(['banner-nebula','banner-grid']),
    badge:new Set(['badge-comet','badge-champion'])
  });

  const sanitizeNickname = (value) => {
    const normalized = String(value || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return Array.from(normalized).slice(0, 24).join('') || defaultProfile.nickname;
  };

  const normalizeProfile = (value) => {
    const avatar = avatarOptions.includes(value?.avatar) ? value.avatar : defaultProfile.avatar;
    const cosmetics = Object.fromEntries(Object.entries(cosmeticSlots).map(([slot, allowed]) => [
      slot, allowed.has(String(value?.cosmetics?.[slot] || '')) ? String(value.cosmetics[slot]) : ''
    ]));
    return {
      nickname: sanitizeNickname(value?.nickname),
      avatar,
      avatarUrl: /^https:\/\//i.test(String(value?.avatarUrl || '')) ? String(value.avatarUrl).slice(0, 1000) : '',
      accountId: /^[0-9a-f-]{36}$/i.test(String(value?.accountId || '')) ? String(value.accountId) : '',
      cosmetics
    };
  };

  const dispatchChange = (profile) => {
    try {
      window.dispatchEvent(new CustomEvent('cv-games-profile-change', { detail: profile }));
    } catch {
      // A página permanece utilizável se CustomEvent não estiver disponível.
    }
  };

  const getProfile = () => {
    try {
      return normalizeProfile(JSON.parse(localStorage.getItem(storageKey) || 'null'));
    } catch {
      return { ...defaultProfile };
    }
  };

  const saveProfile = (value) => {
    const profile = normalizeProfile(value);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ version: schemaVersion, ...profile }));
    } catch {
      // A edição atual continua visível enquanto a página estiver aberta.
    }
    dispatchChange(profile);
    return profile;
  };

  const saveCosmetics = (value) => {
    const current = getProfile();
    const profile = normalizeProfile({ ...current, cosmetics:value });
    try { localStorage.setItem(storageKey, JSON.stringify({ version:schemaVersion, ...profile })); } catch { /* Os itens voltam a ser carregados da conta. */ }
    try { window.dispatchEvent(new CustomEvent('cv-games-profile-cosmetics-change', { detail:profile.cosmetics })); } catch { /* A renderização atual segue válida. */ }
    return profile.cosmetics;
  };

  const resetProfile = () => {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Sem armazenamento local, não há perfil persistido para remover.
    }
    const profile = { ...defaultProfile };
    dispatchChange(profile);
    return profile;
  };

  window.CV_GAMES_PROFILE = Object.freeze({
    storageKey,
    avatarOptions,
    defaultProfile,
    sanitizeNickname,
    getProfile,
    saveProfile,
    saveCosmetics,
    resetProfile
  });
}());
