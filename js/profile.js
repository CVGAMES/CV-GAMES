(function () {
  'use strict';

  const catalog = typeof window.CV_GAMES_GET_VISIBLE_CATALOG === 'function'
    ? window.CV_GAMES_GET_VISIBLE_CATALOG()
    : (Array.isArray(window.CV_GAMES_CATALOG) ? window.CV_GAMES_CATALOG : []);
  const stats = window.CV_GAMES_STATS;
  const achievements = window.CV_GAMES_ACHIEVEMENTS;
  const profileStore = window.CV_GAMES_PROFILE;
  const accountAuth = window.CV_GAMES_AUTH;
  const favoriteStorageKey = 'cv-games-favorites';
  const themeStorageKey = 'cv-games-theme';
  let selectedAvatar = profileStore?.getProfile?.().avatar || '🎮';
  let ownerSession = null;
  let powerRankAdminSessionActive = false;
  let powerRankAdminBusy = false;
  let achievementClaimBusy = false;

  const normalizedNickname = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
  const authenticatedProfile = () => normalizedNickname(ownerSession?.user?.app_metadata?.cv_profile || '');
  const isPowerSession = () => authenticatedProfile() === 'poder';
  const displayRankNickname = (nickname) => String(nickname || '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR');

  const createElement = (tagName, className, text) => {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  const setText = (selector, value) => {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  };

  const refreshOwnerAccount = async () => {
    try { ownerSession = await accountAuth?.getAuthorizedSession?.() || null; } catch { ownerSession = null; }
    const cloudProfile = ownerSession ? await accountAuth?.getProfile?.({ session:ownerSession }).catch(() => null) : null;
    let currentProfile = profileStore?.getProfile?.() || { nickname: 'Jogador', avatar: '🎮' };
    const isProtectedAccount = Boolean(ownerSession?.user?.id);
    const loginButton = document.querySelector('[data-open-owner-login]');
    const logoutButton = document.querySelector('[data-account-logout]');
    const editButton = document.querySelector('[data-edit-profile]');
    const emailLabel = document.querySelector('[data-profile-email]');
    if (loginButton) loginButton.hidden = true;
    if (logoutButton) { logoutButton.hidden = !isProtectedAccount; logoutButton.textContent = 'Sair da conta'; }
    if (editButton) { editButton.hidden = !isProtectedAccount || !cloudProfile?.setup_complete; editButton.textContent = 'Editar avatar'; }
    if (emailLabel) {
      emailLabel.textContent = ownerSession?.user?.email || '';
      emailLabel.hidden = !isProtectedAccount || !ownerSession?.user?.email;
    }
    if (cloudProfile?.setup_complete && ownerSession) {
      const nickname = cloudProfile.nickname_display || cloudProfile.nickname;
      const avatarUrl = cloudProfile.avatar_customized
        ? ''
        : cloudProfile.avatar_url || ownerSession.user.user_metadata?.avatar_url || ownerSession.user.user_metadata?.picture || '';
      const avatarEmoji = cloudProfile.avatar_emoji || currentProfile.avatar || '🎮';
      if (currentProfile.nickname !== nickname || currentProfile.avatarUrl !== avatarUrl
        || currentProfile.avatar !== avatarEmoji || currentProfile.accountId !== ownerSession.user.id) {
        currentProfile = profileStore?.saveProfile?.({ ...currentProfile, nickname, avatar:avatarEmoji, avatarUrl, accountId:ownerSession.user.id }) || currentProfile;
      }
    } else if (!ownerSession && (currentProfile.nickname !== 'Jogador' || currentProfile.accountId)) {
      currentProfile = profileStore?.saveProfile?.({ nickname:'Jogador', avatar:currentProfile.avatar, accountId:'' }) || currentProfile;
    }
    renderProfileIdentity();
    if (isProtectedAccount) document.querySelector('[data-owner-login-dialog]')?.close();
    void refreshPowerRankAdmin();
    return isProtectedAccount;
  };

  const clearPowerRankRows = (message = '') => {
    const list = document.querySelector('[data-power-rank-list]');
    if (!list) return;
    if (!message) { list.replaceChildren(); return; }
    const empty = createElement('li', 'profile-power-rank-empty', message);
    list.replaceChildren(empty);
  };

  const renderPowerRankRows = (rows) => {
    const list = document.querySelector('[data-power-rank-list]');
    if (!list) return;
    if (!rows.length) { clearPowerRankRows('Nenhum recorde encontrado no placar do Starfall.'); return; }
    const fragment = document.createDocumentFragment();
    rows.forEach((record) => {
      const row = createElement('li', 'profile-power-rank-row');
      const pilot = createElement('div', 'profile-power-rank-pilot');
      pilot.append(
        createElement('strong', '', displayRankNickname(record.nickname)),
        createElement('span', '', `Onda ${Number(record.wave) || 0} · ${Number(record.score) || 0} pontos${record.ship_name ? ` · ${record.ship_name}` : ''}`)
      );
      const reset = createElement('button', 'profile-power-rank-reset', 'Zerar rank');
      reset.type = 'button';
      reset.disabled = powerRankAdminBusy;
      reset.setAttribute('aria-label', `Zerar o rank de ${displayRankNickname(record.nickname)}`);
      reset.addEventListener('click', () => resetPilotRank(record.nickname));
      row.append(pilot, reset);
      fragment.appendChild(row);
    });
    list.replaceChildren(fragment);
  };

  const loadPowerRankRows = async () => {
    if (!powerRankAdminSessionActive || !accountAuth?.client) return;
    const status = document.querySelector('[data-power-rank-status]');
    if (status) status.textContent = 'Carregando recordes…';
    try {
      const { data, error } = await accountAuth.client.from('starfall_scores')
        .select('nickname,wave,score,ship_name,rank_order')
        .order('rank_order', { ascending:true, nullsFirst:false })
        .order('wave', { ascending:false })
        .order('score', { ascending:false })
        .limit(100);
      if (error) throw error;
      const { data:profiles, error:profilesError } = await accountAuth.client.from('cv_profiles')
        .select('nickname,nickname_display').order('nickname_display', { ascending:true }).limit(1000);
      if (profilesError) throw profilesError;
      const select = document.querySelector('[data-power-reset-player]');
      if (select) {
        const priorSelection = select.value;
        const placeholder = createElement('option', '', 'Selecione um jogador');
        placeholder.value = '';
        select.replaceChildren(placeholder, ...(Array.isArray(profiles) ? profiles : []).map((profile) => {
          const option = createElement('option', '', displayRankNickname(profile.nickname_display || profile.nickname));
          option.value = normalizedNickname(profile.nickname);
          return option;
        }));
        if (priorSelection && [...select.options].some((option) => option.value === priorSelection)) select.value = priorSelection;
      }
      renderPowerRankRows(Array.isArray(data) ? data : []);
      if (status) status.textContent = `${Array.isArray(data) ? data.length : 0} piloto(s) com recorde · ${Array.isArray(profiles) ? profiles.length : 0} perfis Google.`;
    } catch (error) {
      clearPowerRankRows('Não foi possível carregar a lista agora.');
      if (status) status.textContent = error?.message || 'Confira se a migração administrativa do placar foi aplicada.';
    }
  };

  async function refreshPowerRankAdmin() {
    const panel = document.querySelector('[data-power-rank-admin]');
    if (!panel) return;
    const resetControls = document.querySelector('[data-power-player-reset]');
    const profile = profileStore?.getProfile?.() || { nickname:'Jogador' };
    const shouldShow = normalizedNickname(profile.nickname) === 'poder';
    panel.hidden = !shouldShow;
    powerRankAdminSessionActive = false;
    if (resetControls) resetControls.hidden = true;
    if (!shouldShow) { clearPowerRankRows(); return; }
    const status = document.querySelector('[data-power-rank-status]');
    try {
      const session = await accountAuth?.getPowerSession?.();
      powerRankAdminSessionActive = Boolean(session?.access_token && accountAuth?.isScoreAdmin?.(session.user));
    } catch { powerRankAdminSessionActive = false; }
    if (!powerRankAdminSessionActive) {
      clearPowerRankRows('Entre na conta Poder para carregar os pilotos.');
      if (status) status.textContent = 'Esta ferramenta só fica disponível com a conta Poder autenticada.';
      return;
    }
    if (resetControls) resetControls.hidden = false;
    await loadPowerRankRows();
  }

  async function resetPlayerProgress(category) {
    if (!powerRankAdminSessionActive || powerRankAdminBusy || !accountAuth?.client) return;
    const isBulkReset = category === 'all';
    const select = document.querySelector('[data-power-reset-player]');
    const nickname = isBulkReset ? '' : normalizedNickname(select?.value);
    const labels = { coins:'CV Coins', achievements:'conquistas do Starfall', ships:'naves desbloqueadas', all:'CV Coins, conquistas Starfall e naves de todos os jogadores' };
    const label = labels[category];
    if (!label || (!isBulkReset && !nickname)) return;
    const pilotName = isBulkReset ? 'TODOS OS JOGADORES' : displayRankNickname(nickname);
    const confirmed = typeof window.CV_GAMES_DIALOG?.confirm === 'function'
      ? await window.CV_GAMES_DIALOG.confirm({
        title:isBulkReset ? 'Zerar o progresso de todos os jogadores?' : `Zerar ${label} de ${pilotName}?`,
        message:isBulkReset
          ? 'Esta ação zera CV Coins, conquistas Starfall e naves desbloqueadas de todos os perfis autorizados. O rank do placar permanece. A redefinição será aplicada nos dispositivos quando cada jogador abrir o Starfall.'
          : category === 'ships'
          ? `As naves desbloqueadas e o progresso de ondas usado para liberar naves de ${pilotName} serão redefinidos. O rank do placar não muda. A alteração será sincronizada com os dispositivos do jogador.`
          : `Somente ${label} de ${pilotName} serão redefinidos. Essa mudança será sincronizada com os dispositivos do jogador e não pode ser desfeita.`,
        confirmText:isBulkReset ? 'Zerar todos' : 'Zerar progresso', cancelText:'Cancelar', tone:'danger'
      })
      : window.confirm?.(isBulkReset
        ? 'Zerar moedas, conquistas Starfall e naves de todos os jogadores? O rank do placar permanece.'
        : `Zerar ${label} de ${pilotName}? Esta ação não pode ser desfeita.`) === true;
    if (!confirmed) return;

    powerRankAdminBusy = true;
    const status = document.querySelector('[data-player-reset-status]');
    if (status) status.textContent = `Redefinindo ${label} de ${pilotName}…`;
    const buttons = document.querySelectorAll('[data-reset-player-category], [data-reset-all-player-progress], [data-reset-all-daily-missions]');
    buttons.forEach((button) => { button.disabled = true; });
    if (select) select.disabled = true;
    let resultMessage = `Não foi possível redefinir ${label} de ${pilotName}.`;
    try {
      const session = await accountAuth.getPowerSession?.({ refreshIfClaimsChanged:true });
      if (!session?.access_token || !accountAuth.isScoreAdmin?.(session.user)) throw new Error('Entre novamente na conta Poder para continuar.');
      const { data, error } = isBulkReset
        ? await accountAuth.client.rpc('starfall_admin_reset_all_players_progress', { p_category:'all' })
        : await accountAuth.client.rpc('starfall_admin_reset_player_progress', { p_nickname:nickname, p_category:category });
      if (error) throw error;
      if (isBulkReset || category === 'coins') {
        const { error:walletResetError } = await accountAuth.client.rpc('cv_admin_reset_wallet', {
          p_nickname:isBulkReset ? null : nickname
        });
        if (walletResetError) throw walletResetError;
      }
      const currentNickname = normalizedNickname(profileStore?.getProfile?.()?.nickname);
      if (isBulkReset) {
        window.CV_GAMES_WALLET?.resetSynchronizedBalances?.();
        await window.CV_GAMES_WALLET?.refresh?.(true);
      } else if (category === 'coins') {
        if (currentNickname === nickname) await window.CV_GAMES_WALLET?.refresh?.(true);
      }
      resultMessage = isBulkReset
        ? `${Number(data?.players_reset) || 0} perfil(is) redefinido(s). As moedas locais deste navegador foram limpas; nos outros dispositivos, a redefinição será aplicada ao abrir o Starfall. O placar foi mantido.`
        : data?.reset_at
          ? `${label} de ${pilotName} zerados. A redefinição será aplicada quando ele abrir o Starfall.`
          : `${label} de ${pilotName} redefinidos.`;
    } catch (error) {
      resultMessage = error?.message || resultMessage;
    } finally {
      powerRankAdminBusy = false;
      if (select) select.disabled = false;
      buttons.forEach((button) => { button.disabled = false; });
      await refreshPowerRankAdmin();
      if (status) status.textContent = resultMessage;
    }
  }

  async function resetAllDailyMissions() {
    if (!powerRankAdminSessionActive || powerRankAdminBusy || !accountAuth?.client) return;
    const confirmed = typeof window.CV_GAMES_DIALOG?.confirm === 'function'
      ? await window.CV_GAMES_DIALOG.confirm({
        title:'Resetar as missões diárias de todos?',
        message:'O progresso e os resgates das missões diárias serão liberados novamente para todos os perfis autorizados. O login diário também poderá ser resgatado outra vez. As CV Coins já recebidas, naves, conquistas e recordes permanecem. O reset será aplicado quando cada perfil abrir o Starfall.',
        confirmText:'Resetar missões', cancelText:'Cancelar', tone:'danger'
      })
      : window.confirm?.('Resetar missões e login diário para todos os perfis autorizados? As moedas já recebidas e os demais dados permanecem.') === true;
    if (!confirmed) return;

    powerRankAdminBusy = true;
    const status = document.querySelector('[data-player-reset-status]');
    if (status) status.textContent = 'Resetando missões diárias de todos os perfis…';
    const buttons = document.querySelectorAll('[data-reset-player-category], [data-reset-all-player-progress], [data-reset-all-daily-missions]');
    buttons.forEach((button) => { button.disabled = true; });
    const select = document.querySelector('[data-power-reset-player]');
    if (select) select.disabled = true;
    let resultMessage = 'Não foi possível resetar as missões diárias.';
    try {
      const session = await accountAuth.getPowerSession?.({ refreshIfClaimsChanged:true });
      if (!session?.access_token || !accountAuth.isScoreAdmin?.(session.user)) throw new Error('Entre novamente na conta Poder para continuar.');
      const { data, error } = await accountAuth.client.rpc('starfall_admin_reset_all_daily_missions');
      if (error) throw error;
      resultMessage = `Missões e login diário resetados para ${Number(data?.profiles_reset) || 0} perfis. As moedas já recebidas foram mantidas; o reset será aplicado quando cada um abrir o Starfall.`;
    } catch (error) {
      resultMessage = error?.message || resultMessage;
    } finally {
      powerRankAdminBusy = false;
      if (select) select.disabled = false;
      buttons.forEach((button) => { button.disabled = false; });
      await refreshPowerRankAdmin();
      if (status) status.textContent = resultMessage;
    }
  }

  async function resetPilotRank(nickname) {
    if (!powerRankAdminSessionActive || powerRankAdminBusy || !accountAuth?.client) return;
    const pilotName = displayRankNickname(nickname);
    const confirmed = typeof window.CV_GAMES_DIALOG?.confirm === 'function'
      ? await window.CV_GAMES_DIALOG.confirm({
        title:`Zerar o rank de ${pilotName}?`,
        message:`O recorde de ${pilotName} será removido do placar do CV STARFALL. Moedas, naves e o perfil permanecem intactos. Se jogar novamente, poderá registrar um novo recorde.`,
        confirmText:'Zerar rank', cancelText:'Cancelar', tone:'danger'
      })
      : window.confirm?.(`Remover o recorde de ${pilotName} do placar do CV STARFALL?`) === true;
    if (!confirmed) return;
    powerRankAdminBusy = true;
    const status = document.querySelector('[data-power-rank-status]');
    let finalStatusText = `Removendo o rank de ${pilotName}…`;
    if (status) status.textContent = finalStatusText;
    document.querySelectorAll('.profile-power-rank-list .profile-power-rank-reset').forEach((button) => { button.disabled = true; });
    try {
      const session = await accountAuth.getPowerSession?.({ refreshIfClaimsChanged:true });
      if (!session?.access_token || !accountAuth.isScoreAdmin?.(session.user)) throw new Error('Entre novamente na conta Poder para continuar.');
      const { data, error } = await accountAuth.client.rpc('starfall_admin_reset_pilot_score', { p_nickname:nickname });
      if (error) throw error;
      finalStatusText = data ? `Rank de ${pilotName} zerado. O recorde foi removido.` : `Não havia recorde ativo para ${pilotName}.`;
    } catch (error) {
      finalStatusText = error?.message || 'Não foi possível zerar este rank.';
    } finally {
      powerRankAdminBusy = false;
      await refreshPowerRankAdmin();
      if (status) status.textContent = finalStatusText;
    }
  }

  const getFavoriteIds = () => {
    if (typeof window.CV_GAMES_GET_VISIBLE_FAVORITE_IDS === 'function') {
      return window.CV_GAMES_GET_VISIBLE_FAVORITE_IDS();
    }
    try {
      const saved = JSON.parse(localStorage.getItem(favoriteStorageKey) || '[]');
      return Array.isArray(saved) ? [...new Set(saved.filter((id) => typeof id === 'string'))] : [];
    } catch {
      return [];
    }
  };

  const getFavoriteGames = () => {
    const byId = catalog.reduce((index, game) => {
      index[game.id] = game;
      return index;
    }, {});
    return getFavoriteIds().map((id) => byId[id]).filter(Boolean).slice(0, 6);
  };

  const getAchievementState = () => {
    if (typeof achievements?.getState === 'function') return achievements.getState(catalog);
    return {
      metrics: { totalAccesses: 0, uniqueGames: 0, favoriteCount: 0, isAfterReset: false },
      achievements: [],
      unlockedCount: 0
    };
  };

  const getMostPlayedGame = () => (typeof stats?.getMostPlayed === 'function'
    ? stats.getMostPlayed(catalog, 1)[0] || null
    : null);

  const getRecentGames = () => (typeof stats?.getRecentlyPlayed === 'function'
    ? stats.getRecentlyPlayed(catalog, 6)
    : []);

  const getVisits = (gameId) => (typeof stats?.getGameStats === 'function'
    ? Number(stats.getGameStats(gameId).visits) || 0
    : 0);

  const accessLabel = (visits) => `${visits} ${visits === 1 ? 'acesso' : 'acessos'}`;

  const createEmptyState = (icon, title, description) => {
    const state = createElement('div', 'profile-empty');
    const emoji = createElement('span', '', icon);
    emoji.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('div');
    copy.append(createElement('strong', '', title), createElement('p', '', description));
    state.append(emoji, copy);
    return state;
  };

  const createGameCard = (game) => {
    const card = createElement('article', 'profile-game-card');
    const cover = createElement('div', 'profile-game-cover');
    const image = document.createElement('img');
    image.src = game.image;
    image.alt = `Capa de ${game.title}`;
    image.loading = 'lazy';
    image.addEventListener('error', () => {
      const fallback = createElement('div', 'profile-game-fallback', game.fallback);
      fallback.setAttribute('role', 'img');
      fallback.setAttribute('aria-label', `Capa indisponível de ${game.title}`);
      image.replaceWith(fallback);
    }, { once: true });
    cover.appendChild(image);
    if (game.exclusivo === true) {
      const exclusive = createElement('span', 'profile-exclusive-badge', '⭐ Exclusivo CV GAMES');
      cover.appendChild(exclusive);
    }

    const body = createElement('div', 'profile-game-body');
    const title = createElement('h3', '', game.title);
    const category = createElement('p', '', game.category);
    if (game.development === true) {
      const statusText = game.publicPlayable === true
        ? 'EM DESENVOLVIMENTO · JOGÁVEL'
        : 'EM DESENVOLVIMENTO · ACESSO PRIVADO';
      const status = createElement('p', 'profile-game-development', statusText);
      body.append(title, status, category);
    } else {
      body.append(title, category);
    }
    const visits = getVisits(game.id);
    const meta = createElement('p', 'profile-game-meta', visits ? `🎮 ${accessLabel(visits)} no perfil` : '🎮 Ainda não registrado neste perfil');
    const link = createElement('a', 'button button-primary', 'Jogar');
    link.href = game.href;
    link.dataset.profileGameId = game.id;
    body.append(meta, link);
    card.append(cover, body);
    return card;
  };

  const renderGameList = (selector, games, emptyCopy) => {
    const target = document.querySelector(selector);
    if (!target) return;
    if (!games.length) {
      target.replaceChildren(createEmptyState(emptyCopy.icon, emptyCopy.title, emptyCopy.description));
      return;
    }
    const fragment = document.createDocumentFragment();
    games.forEach((game) => fragment.appendChild(createGameCard(game)));
    target.replaceChildren(fragment);
  };

  const renderProfileIdentity = () => {
    const profile = typeof profileStore?.getProfile === 'function'
      ? profileStore.getProfile()
      : { nickname: 'Jogador', avatar: '🎮' };
    const currentNickname = normalizedNickname(profile.nickname);
    setText('[data-profile-name]', profile.nickname);
    setText('[data-profile-type]', isPowerSession() ? 'Conta protegida Poder' : ownerSession?.user?.id ? 'Conta Google' : 'Jogador offline');
    const authorizedNicksPanel = document.querySelector('[data-authorized-nicks]');
    const hasRestrictedGameAccess = false;
    if (authorizedNicksPanel) {
      authorizedNicksPanel.hidden = !hasRestrictedGameAccess;
      authorizedNicksPanel.querySelectorAll('[data-authorized-nick]').forEach((nick) => {
        const isCurrent = normalizedNickname(nick.dataset.authorizedNick) === currentNickname;
        nick.classList.toggle('is-current', isCurrent);
        if (isCurrent) nick.setAttribute('aria-current', 'true');
        else nick.removeAttribute('aria-current');
      });
    }
    const avatarEmoji = document.querySelector('[data-profile-avatar-emoji]');
    const ownerAvatar = document.querySelector('[data-profile-owner-avatar]');
    const hasPhoto = Boolean(profile.avatarUrl && ownerSession?.user?.id);
    if (avatarEmoji) { avatarEmoji.textContent = profile.avatar; avatarEmoji.hidden = hasPhoto; }
    if (ownerAvatar) {
      ownerAvatar.hidden = !hasPhoto;
      ownerAvatar.alt = `Foto de perfil de ${profile.nickname}`;
      if (hasPhoto && ownerAvatar.src !== profile.avatarUrl) ownerAvatar.src = profile.avatarUrl;
      ownerAvatar.onerror = () => { ownerAvatar.hidden = true; if (avatarEmoji) avatarEmoji.hidden = false; };
    }
    document.querySelector('[data-profile-avatar]')?.classList.toggle('is-account-avatar', hasPhoto);
    selectedAvatar = profile.avatar;
    return profile;
  };

  const renderEditor = (profile) => {
    const currentProfile = profile || (typeof profileStore?.getProfile === 'function'
      ? profileStore.getProfile()
      : { nickname: 'Jogador', avatar: '🎮' });
    const input = document.querySelector('[data-profile-nickname]');
    if (input) { input.value = currentProfile.nickname; input.readOnly = true; input.maxLength = 24; }
    const help = document.querySelector('#apelido-ajuda');
    if (help) help.textContent = 'O nick é único e fica vinculado à sua conta Google. Você pode escolher outro avatar.';
    renderAvatarSelection();
  };

  const renderAvatarSelection = () => {
    document.querySelectorAll('[data-avatar-option]').forEach((button) => {
      const selected = button.dataset.avatarOption === selectedAvatar;
      button.setAttribute('aria-pressed', String(selected));
    });
  };

  const renderAchievementNotice = (achievementState) => {
    const claims = window.CV_GAMES_WALLET?.getAchievementClaims?.() || {};
    const pending = achievementState.achievements.filter((achievement) => achievement.unlocked && !claims[achievement.id]).length;
    document.querySelectorAll('[data-achievement-alert]').forEach((node) => { node.hidden = pending < 1; });
    document.querySelectorAll('[data-achievements-open]').forEach((button) => {
      const label = pending ? `Ver conquistas · ${pending} recompensa${pending === 1 ? '' : 's'} disponível${pending === 1 ? '' : 'is'}` : 'Ver conquistas';
      button.setAttribute('aria-label', label);
      button.classList.toggle('has-unclaimed-reward', pending > 0);
    });
  };

  const renderAchievements = (achievementState) => {
    const target = document.querySelector('[data-achievement-grid]');
    if (!target) { renderAchievementNotice(achievementState); return; }
    const claims = window.CV_GAMES_WALLET?.getAchievementClaims?.() || {};
    const fragment = document.createDocumentFragment();

    achievementState.achievements.forEach((achievement) => {
      const card = createElement('article', 'achievement-card');
      if (achievement.unlocked) card.classList.add('is-unlocked');
      const icon = createElement('span', 'achievement-card-icon', achievement.icon);
      icon.setAttribute('aria-hidden', 'true');
      const title = createElement('h3', '', achievement.title);
      const description = createElement('p', '', achievement.description);
      const footer = createElement('div', 'achievement-card-footer');
      const claimed = Boolean(claims[achievement.id]);
      const status = createElement('span', 'achievement-status', claimed ? 'Recompensa resgatada' : achievement.unlocked ? 'Desbloqueada' : 'Bloqueada');
      const progress = createElement('span', 'achievement-progress', `${achievement.progress.current} / ${achievement.progress.target} ${achievement.progress.label}`);
      footer.append(status, progress);
      const reward = createElement('p', 'achievement-reward', `Recompensa: ${achievement.reward} CV Coin`);
      card.append(icon, title, description, reward, footer);
      if (achievement.unlocked && !claimed) {
        const claim = createElement('button', 'button button-primary achievement-claim-button', `Resgatar +${achievement.reward} CV Coin`);
        claim.type = 'button';
        claim.dataset.claimAchievement = achievement.id;
        claim.disabled = achievementClaimBusy;
        card.append(claim);
      }
      fragment.appendChild(card);
    });

    target.replaceChildren(fragment);
    setText('[data-achievements-note]', achievementState.metrics.isAfterReset
      ? 'O progresso das conquistas considera as ações desde a última redefinição de perfil.'
      : 'Cada conquista pode ser resgatada uma vez. As recompensas seguem o perfil ativo: locais no modo Jogador e sincronizadas na conta Google.');
    renderAchievementNotice(achievementState);
  };

  async function claimGameAchievement(achievementId) {
    if (achievementClaimBusy) return;
    achievementClaimBusy = true;
    renderAchievements(getAchievementState());
    const status = document.querySelector('[data-achievement-claim-status]');
    if (status) status.textContent = 'Confirmando recompensa…';
    try {
      const result = await window.CV_GAMES_WALLET?.claimAchievement?.(achievementId);
      if (!result?.ok) throw new Error('Não foi possível confirmar a recompensa.');
      const amount = Number(result.amount) || 0;
      if (status) status.textContent = result.already_claimed
        ? 'Esta recompensa já foi resgatada neste perfil.'
        : `Você resgatou ${amount.toLocaleString('pt-BR')} CV Coin.`;
      await refreshEconomy(true);
    } catch (error) {
      if (status) status.textContent = error?.message || 'Não foi possível resgatar agora. Tente novamente.';
    } finally {
      achievementClaimBusy = false;
      renderDashboard();
    }
  }

  const renderDashboard = () => {
    const achievementState = getAchievementState();
    const metrics = achievementState.metrics;
    const mostPlayed = getMostPlayedGame();
    const recent = getRecentGames();
    const favorites = getFavoriteGames();
    const definitionCount = Array.isArray(achievements?.definitions) ? achievements.definitions.length : 0;

    setText('[data-stat-unique]', String(metrics.uniqueGames));
    setText('[data-stat-accesses]', String(metrics.totalAccesses));
    setText('[data-stat-favorites]', String(metrics.favoriteCount));
    setText('[data-stat-achievements]', `${achievementState.unlockedCount}/${definitionCount}`);
    setText('[data-stat-most-played]', mostPlayed ? mostPlayed.title : '—');
    setText('[data-stat-last-played]', recent[0] ? recent[0].title : '—');
    setText('[data-favorite-count]', String(metrics.favoriteCount));

    renderAchievements(achievementState);
    renderGameList('[data-most-played]', mostPlayed ? [mostPlayed] : [], {
      icon: '🏆',
      title: 'Ainda não há jogo mais jogado',
      description: 'Jogue alguns títulos para descobrir seu favorito.'
    });
    renderGameList('[data-recent-games]', recent, {
      icon: '🕹️',
      title: 'Nenhum jogo recente',
      description: 'Abra um jogo pelo portal para formar seu histórico local.'
    });
    renderGameList('[data-favorite-games]', favorites, {
      icon: '❤️',
      title: 'Nenhum favorito ainda',
      description: 'Marque jogos com o coração no catálogo para vê-los aqui.'
    });
  };

  const setEditorOpen = (isOpen) => {
    const editor = document.querySelector('[data-profile-editor]');
    const button = document.querySelector('[data-edit-profile]');
    if (!editor || !button) return;
    button.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      if (!editor.open) editor.showModal();
      setText('[data-profile-status]', '');
      const pageStatus = document.querySelector('[data-profile-page-status]');
      if (pageStatus) pageStatus.hidden = true;
      renderEditor(renderProfileIdentity());
      window.setTimeout(() => document.querySelector('[data-profile-nickname]')?.focus(), 0);
    } else if (editor.open) editor.close();
  };

  const openOwnerLogin = (email = '') => {
    const loginDialog = document.querySelector('[data-owner-login-dialog]');
    const loginGate = document.querySelector('[data-owner-login-gate]');
    const loginForm = document.querySelector('[data-owner-login-form]');
    const emailInput = document.querySelector('#owner-account-email');
    const passwordInput = loginForm?.querySelector('[name="password"]');
    const status = document.querySelector('[data-owner-login-status]');
    if (loginGate) loginGate.hidden = false;
    if (loginForm) loginForm.hidden = true;
    if (emailInput && email) emailInput.value = email;
    if (passwordInput) passwordInput.value = '';
    if (status) status.textContent = '';
    setEditorOpen(false);
    if (loginDialog && !loginDialog.open) loginDialog.showModal();
  };

  const setTheme = (theme) => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(themeStorageKey, theme);
    } catch {
      // A alternância continua válida durante a visita atual.
    }
    const toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) {
      const isLight = theme === 'light';
      toggle.textContent = isLight ? '☀️' : '🌙';
      toggle.setAttribute('aria-label', isLight ? 'Ativar modo escuro' : 'Ativar modo claro');
      toggle.setAttribute('title', isLight ? 'Ativar modo escuro' : 'Ativar modo claro');
    }
  };

  const prepareMenu = () => {
    const menuButton = document.querySelector('[data-menu-toggle]');
    const menu = document.querySelector('[data-primary-nav]');
    if (!menuButton || !menu) return;
    menuButton.addEventListener('click', () => {
      const isOpen = menu.classList.toggle('is-open');
      menuButton.setAttribute('aria-expanded', String(isOpen));
    });
    menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
      menu.classList.remove('is-open');
      menuButton.setAttribute('aria-expanded', 'false');
    }));
  };

  const economySlotNames = { frame:'Moldura', banner:'Banner', badge:'Insígnia' };
  const economySlotIcons = { frame:'◉', banner:'▰', badge:'✦' };
  const economyHistoryNames = {
    opening:'Saldo inicial', daily:'Calendário diário', starfall_mission:'Missão do Starfall',
    ship_spin:'Giro de nave', cosmetic_purchase:'Compra de cosmético', achievement_reward:'Conquista resgatada', admin_adjustment:'Ajuste administrativo'
  };
  let economyRefreshPending = false;

  const applyEquippedCosmetics = (state) => {
    const equipped = state?.equipped || {};
    const items = new Map((state?.catalog || []).map((item) => [item.id, item]));
    const hero = document.querySelector('.profile-hero');
    const avatar = document.querySelector('[data-profile-avatar]');
    const banner = items.get(equipped.banner);
    const frame = items.get(equipped.frame);
    if (hero) hero.dataset.cosmeticBanner = banner?.value || '';
    if (avatar) avatar.dataset.cosmeticFrame = frame?.value || '';
    const title = document.querySelector('[data-profile-name]');
    if (title) title.dataset.cosmeticBadge = items.get(equipped.badge)?.value || '';
  };

  const renderWalletLedger = (ledger = []) => {
    const target = document.querySelector('[data-wallet-ledger]');
    if (!target) return;
    if (!ledger.length) {
      target.replaceChildren(createElement('li', 'profile-wallet-empty', 'As movimentações aparecem aqui após receber ou resgatar CV Coin.'));
      return;
    }
    const fragment = document.createDocumentFragment();
    ledger.slice(0, 8).forEach((entry) => {
      const row = createElement('li', 'profile-wallet-entry');
      const details = entry.details || {};
      const label = entry.kind === 'cosmetic_purchase' && details.title
        ? `Compra: ${details.title}`
        : entry.kind === 'achievement_reward' && details.title
          ? `Conquista: ${details.title}`
        : entry.kind === 'starfall_mission' && details.mission_id
          ? `Missão do Starfall · ${details.mission_id}`
          : (economyHistoryNames[entry.kind] || 'Movimentação');
      let date = '';
      if (entry.created_at) {
        const timestamp = new Date(entry.created_at);
        if (!Number.isNaN(timestamp.valueOf())) date = new Intl.DateTimeFormat('pt-BR', { dateStyle:'short', timeStyle:'short' }).format(timestamp);
      }
      row.append(createElement('span', '', `${label}${date ? ` · ${date}` : ''}`));
      const amount = Number(entry.amount) || 0;
      row.append(createElement('strong', amount < 0 ? 'is-debit' : 'is-credit', `${amount > 0 ? '+' : ''}${amount.toLocaleString('pt-BR')} CV`));
      fragment.append(row);
    });
    target.replaceChildren(fragment);
  };

  const renderCosmeticGrid = (state) => {
    const target = document.querySelector('[data-cosmetic-grid]');
    if (!target) return;
    const items = Array.isArray(state?.catalog) ? state.catalog : [];
    if (!items.length) {
      target.replaceChildren(createEmptyState('🎨', ownerSession?.user?.id ? 'Coleção compartilhada indisponível' : 'Sua coleção começa com a conta Google', ownerSession?.user?.id
        ? 'A atualização segura do banco precisa ser aplicada para liberar compras e cosméticos.'
        : 'Entre com o Google para salvar saldo, comprar itens e equipar cosméticos em qualquer dispositivo.'));
      return;
    }
    const owned = new Set(state.owned || []);
    const equipped = state.equipped || {};
    const fragment = document.createDocumentFragment();
    items.forEach((item) => {
      const card = createElement('article', `profile-cosmetic-card is-${item.slot}`);
      const art = createElement('div', `profile-cosmetic-art cosmetic-${item.slot} cosmetic-value-${item.value || ''}`, economySlotIcons[item.slot] || '✦');
      art.setAttribute('aria-hidden', 'true');
      const content = createElement('div', 'profile-cosmetic-copy');
      content.append(createElement('small', 'profile-cosmetic-slot', economySlotNames[item.slot] || 'Cosmético'));
      content.append(createElement('h3', '', item.title));
      content.append(createElement('p', '', item.description));
      const isOwned = owned.has(item.id);
      const isEquipped = equipped[item.slot] === item.id;
      const action = createElement('button', `button ${isOwned ? 'button-secondary' : 'button-primary'}`, isEquipped
        ? 'Equipado'
        : isOwned ? 'Equipar' : `Comprar · ${Number(item.price || 0).toLocaleString('pt-BR')} CV`);
      action.type = 'button';
      action.disabled = economyRefreshPending || isEquipped || !ownerSession?.user?.id;
      action.setAttribute('aria-label', isOwned ? `${isEquipped ? 'Equipado: ' : 'Equipar '}${item.title}` : `Comprar ${item.title} por ${item.price} CV Coins`);
      action.addEventListener('click', () => { void handleCosmeticAction(item, isOwned); });
      card.append(art, content, action);
      fragment.append(card);
    });
    target.replaceChildren(fragment);
  };

  async function handleCosmeticAction(item, isOwned) {
    if (economyRefreshPending || !ownerSession?.user?.id || !window.CV_GAMES_WALLET) return;
    economyRefreshPending = true;
    const status = document.querySelector('[data-economy-status]');
    let resultMessage = '';
    if (status) status.textContent = isOwned ? 'Equipando item…' : 'Confirmando compra no servidor…';
    try {
      if (!isOwned) {
        const result = await window.CV_GAMES_WALLET.purchaseCosmetic(item.id);
        if (!result?.ok) {
          if (result?.reason === 'insufficient_funds') throw new Error(`Faltam ${(Number(result.price) - Number(result.balance)).toLocaleString('pt-BR')} CV Coins para este item.`);
          throw new Error('Não foi possível confirmar a compra. Atualize o perfil e tente novamente.');
        }
      }
      await window.CV_GAMES_WALLET.equipCosmetic(item.id);
      resultMessage = isOwned ? `${item.title} equipado no seu perfil.` : `${item.title} comprado e equipado.`;
    } catch (error) {
      resultMessage = error?.message || 'Não foi possível concluir a ação.';
    }
    economyRefreshPending = false;
    const state = await window.CV_GAMES_WALLET.getEconomyState(true);
    renderEconomyState(state);
    if (status) status.textContent = resultMessage || 'Não foi possível concluir a ação.';
  }

  function renderEconomyState(state) {
    renderEconomyBalance(state);
    const status = document.querySelector('[data-economy-status]');
    const isConnected = Boolean(ownerSession?.user?.id && window.CV_GAMES_WALLET?.isAccountWallet?.());
    if (!isConnected) {
      if (status) status.textContent = ownerSession?.user?.id
        ? 'A carteira compartilhada será ativada após aplicar a atualização do Supabase.'
        : 'Modo Jogador: saldo e resgates ficam salvos neste aparelho. Entre com Google para levar o saldo entre dispositivos.';
      const localClaims = Object.entries(window.CV_GAMES_WALLET?.getAchievementClaims?.() || {}).map(([id, claim]) => ({
        kind:'achievement_reward', amount:Number(claim.reward) || 0, created_at:claim.claimedAt || '',
        details:{ title:achievements?.definitions?.find((item) => item.id === id)?.title || id }
      }));
      renderWalletLedger(localClaims);
      renderDashboard();
      return;
    }
    if (status && !economyRefreshPending) status.textContent = 'Carteira vinculada ao perfil Google. A coleção visual está pausada para uma reformulação futura.';
    renderWalletLedger(state?.ledger || []);
    renderDashboard();
  }

  function renderEconomyBalance(state = null) {
    const node = document.querySelector('[data-economy-balance]');
    if (!node) return;
    const wallet = window.CV_GAMES_WALLET;
    const loading = Boolean(wallet?.isBalanceLoading?.());
    const unavailable = Boolean(wallet?.isBalanceUnavailable?.());
    const balance = Number(state?.balance ?? wallet?.getBalance?.() ?? 0);
    node.classList.toggle('cv-coin-balance-loading', loading);
    node.classList.toggle('cv-coin-balance-unavailable', unavailable);
    node.textContent = loading || unavailable ? '' : balance.toLocaleString('pt-BR');
    node.setAttribute('aria-label', loading ? 'Carregando saldo de CV Coins' : unavailable ? 'Saldo de CV Coins indisponível' : `${balance.toLocaleString('pt-BR')} CV Coins`);
    node.setAttribute('aria-busy', String(loading));
  }

  async function refreshEconomy(force = false) {
    const state = await window.CV_GAMES_WALLET?.getEconomyState?.(force);
    renderEconomyState(state);
  }

  const init = async () => {
    renderProfileIdentity();
    renderEconomyBalance();
    renderDashboard();
    prepareMenu();
    await refreshOwnerAccount();
    await refreshEconomy();
    document.querySelector('[data-power-rank-refresh]')?.addEventListener('click', () => { void refreshPowerRankAdmin(); });
    document.querySelectorAll('[data-reset-player-category]').forEach((button) => {
      button.addEventListener('click', () => { void resetPlayerProgress(button.dataset.resetPlayerCategory); });
    });
    document.querySelector('[data-reset-all-player-progress]')?.addEventListener('click', () => { void resetPlayerProgress('all'); });
    document.querySelector('[data-reset-all-daily-missions]')?.addEventListener('click', () => { void resetAllDailyMissions(); });
    document.querySelectorAll('[data-achievements-open]').forEach((button) => button.addEventListener('click', () => {
      const dialog = document.querySelector('[data-achievements-dialog]');
      if (!dialog) return;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }));
    document.querySelectorAll('[data-achievements-close]').forEach((button) => button.addEventListener('click', () => {
      document.querySelector('[data-achievements-dialog]')?.close?.();
    }));
    document.querySelector('[data-achievement-grid]')?.addEventListener('click', (event) => {
      const claim = event.target.closest('[data-claim-achievement]');
      if (claim) void claimGameAchievement(claim.dataset.claimAchievement);
    });

    document.querySelector('[data-edit-profile]')?.addEventListener('click', () => setEditorOpen(true));
    document.querySelectorAll('[data-cancel-profile]').forEach((button) => button.addEventListener('click', () => setEditorOpen(false)));

    document.querySelectorAll('[data-avatar-option]').forEach((button) => {
      button.addEventListener('click', () => {
        selectedAvatar = button.dataset.avatarOption;
        renderAvatarSelection();
      });
    });

    document.querySelector('[data-profile-form]')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const input = document.querySelector('[data-profile-nickname]');
      const requestedNickname = String(input?.value || '').trim();
      const current = profileStore?.getProfile?.() || { nickname:'Jogador', avatar:'🎮' };
      if (!ownerSession?.user?.id) {
        setText('[data-profile-status]', 'Entre com o Google para personalizar o avatar. No modo offline, o perfil permanece como Jogador.');
        return;
      }
      if (normalizedNickname(requestedNickname) !== normalizedNickname(current.nickname)) {
        setText('[data-profile-status]', 'O nick fica vinculado à conta Google e não pode ser alterado por aqui.');
        return;
      }
      try { await accountAuth?.updateAvatar?.('', ownerSession, selectedAvatar); }
      catch (error) { setText('[data-profile-status]', error?.message || 'Não foi possível salvar o avatar.'); return; }
      const profile = typeof profileStore?.saveProfile === 'function'
        ? profileStore.saveProfile({ ...current, nickname:current.nickname, avatar:selectedAvatar, avatarUrl:'', accountId:ownerSession.user.id })
        : { nickname: 'Jogador', avatar: '🎮' };
      renderProfileIdentity();
      setEditorOpen(false);
      const pageStatus = document.querySelector('[data-profile-page-status]');
      if (pageStatus) { pageStatus.textContent = `Perfil salvo como ${profile.nickname}.`; pageStatus.hidden = false; }
      await refreshOwnerAccount();
      await refreshEconomy(true);
    });

    document.querySelector('[data-owner-login-form]')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const password = form.querySelector('[name="password"]');
      const submit = form.querySelector('button[type="submit"]');
      const status = document.querySelector('[data-owner-login-status]');
      if (!accountAuth?.signIn) { if (status) status.textContent = 'O login não carregou. Atualize a página e tente novamente.'; return; }
      if (submit) submit.disabled = true;
      if (status) status.textContent = 'Verificando acesso…';
      try {
        ownerSession = await accountAuth.signIn(document.querySelector('#owner-account-email')?.value, password?.value);
        if (password) password.value = '';
        const current = profileStore?.getProfile?.() || { avatar:'🎮' };
        profileStore?.saveProfile?.({ nickname:authenticatedProfile(), avatar:current.avatar });
        renderProfileIdentity(); renderDashboard();
        await refreshOwnerAccount();
        await refreshEconomy(true);
      } catch (error) {
        if (password) password.value = '';
        if (status) status.textContent = error?.message === 'Invalid login credentials'
          ? 'E-mail ou senha incorretos.'
          : (error?.message || 'Não foi possível entrar. Tente novamente.');
      } finally { if (submit) submit.disabled = false; }
    });

    document.querySelector('[data-account-logout]')?.addEventListener('click', async () => {
      try {
        await accountAuth?.signOut?.();
        ownerSession = null;
        const current = profileStore?.getProfile?.() || { avatar:'🎮' };
        profileStore?.saveProfile?.({ nickname:'Jogador', avatar:current.avatar, accountId:'' });
        await refreshOwnerAccount();
        await refreshEconomy(true);
      } catch {
        const logout = document.querySelector('[data-account-logout]');
        if (logout) logout.textContent = 'Tente sair novamente';
      }
    });

    const loginDialog = document.querySelector('[data-owner-login-dialog]');
    const loginGate = document.querySelector('[data-owner-login-gate]');
    const loginForm = document.querySelector('[data-owner-login-form]');
    document.querySelector('[data-open-owner-login]')?.addEventListener('click', () => openOwnerLogin());
    document.querySelector('[data-continue-owner-login]')?.addEventListener('click', () => {
      if (loginGate) loginGate.hidden = true;
      if (loginForm) loginForm.hidden = false;
      loginForm?.querySelector('input[type="email"]')?.focus();
    });
    document.querySelectorAll('[data-close-owner-login]').forEach((button) => button.addEventListener('click', () => loginDialog?.close()));
    loginDialog?.addEventListener('click', (event) => { if (event.target === loginDialog) loginDialog.close(); });
    document.querySelector('[data-profile-editor]')?.addEventListener('click', (event) => {
      if (event.target === event.currentTarget) setEditorOpen(false);
    });
    document.querySelector('[data-profile-editor]')?.addEventListener('close', () => {
      document.querySelector('[data-edit-profile]')?.setAttribute('aria-expanded', 'false');
    });

    document.addEventListener('click', (event) => {
      const gameLink = event.target.closest('[data-profile-game-id]');
      if (!gameLink) return;
      if (typeof stats?.registerAccess === 'function') {
        stats.registerAccess(gameLink.dataset.profileGameId);
      }
    });

    window.addEventListener('cv-games-stats-change', renderDashboard);
    window.addEventListener('cv-games-favorites-change', renderDashboard);
    window.addEventListener('cv-games-achievements-change', renderDashboard);
    window.addEventListener('cv-games-account-progress-ready', renderDashboard);
    window.addEventListener('cv-games-profile-change', () => {
      renderProfileIdentity();
      void refreshOwnerAccount().then(() => refreshEconomy(true));
    });
    accountAuth?.client?.auth.onAuthStateChange((event) => {
      if (['SIGNED_IN', 'SIGNED_OUT', 'TOKEN_REFRESHED'].includes(event)) window.setTimeout(async () => {
        await refreshOwnerAccount();
        await refreshEconomy(true);
      }, 0);
    });
    window.addEventListener('cv-games-cosmetics-change', (event) => renderEconomyState(event.detail));
    window.addEventListener('cv-games-wallet-change', () => {
      renderEconomyBalance();
    });
    window.addEventListener('storage', (event) => {
      if ([favoriteStorageKey, 'cv-games-stats', 'cv-games-achievements'].includes(event.key)) renderDashboard();
      if (event.key === 'cv-games-profile') { renderProfileIdentity(); refreshOwnerAccount(); }
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}());
