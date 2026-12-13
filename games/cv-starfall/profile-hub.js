(function () {
  'use strict';

  const HISTORY_KEY = 'cv-starfall:saved-profiles';
  const store = window.CV_GAMES_PROFILE;
  const bridge = window.CV_STARFALL_PROFILE;
  const root = document.querySelector('[data-profile-menu]');
  if (!store || !bridge || !root) return;

  const button = root.querySelector('[data-profile-hub-button]');
  const label = root.querySelector('[data-profile-hub-label]');
  const activeDot = root.querySelector('[data-profile-active-dot]');
  const panel = root.querySelector('[data-profile-panel]');
  const activeName = root.querySelector('[data-profile-active-name]');
  const activeStatus = root.querySelector('[data-profile-active-status]');
  const disconnectButton = root.querySelector('[data-profile-disconnect]');
  const panelMessage = root.querySelector('[data-profile-panel-message]');
  const emptyList = root.querySelector('[data-profile-empty]');
  const savedList = root.querySelector('[data-profile-saved-list]');
  const modalLayer = document.querySelector('[data-profile-modal-layer]');
  const switchModal = modalLayer?.querySelector('[data-profile-switch-modal]');
  const switchForm = modalLayer?.querySelector('[data-profile-switch-form]');
  const switchInput = modalLayer?.querySelector('[data-profile-switch-input]');
  const switchSubmit = modalLayer?.querySelector('[data-profile-switch-submit]');
  const switchMessage = modalLayer?.querySelector('[data-profile-switch-message]');
  const savedModal = modalLayer?.querySelector('[data-profile-saved-modal]');
  const savedName = modalLayer?.querySelector('[data-profile-saved-name]');
  const savedStatus = modalLayer?.querySelector('[data-profile-saved-status]');
  const savedMessage = modalLayer?.querySelector('[data-profile-saved-message]');
  const enterSavedButton = modalLayer?.querySelector('[data-profile-enter-saved]');
  const switchGoogleButton = modalLayer?.querySelector('[data-profile-switch-google]');
  const removeSavedButton = modalLayer?.querySelector('[data-profile-remove-saved]');
  const confirmModal = modalLayer?.querySelector('[data-profile-confirm-modal]');
  const confirmName = modalLayer?.querySelector('[data-profile-confirm-name]');
  if (modalLayer && modalLayer.parentElement !== document.body) document.body.append(modalLayer);

  let selectedNick = '';
  let busy = false;
  let pendingSwitchOfflineNick = '';
  let pendingSavedOfflineNick = '';
  let previousNick = bridge.getCurrentNick();
  const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
  const sameNick = (a, b) => normalize(a) === normalize(b);
  const currentNick = () => bridge.getCurrentNick() || '';

  function readHistory() {
    try {
      const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      if (!Array.isArray(value)) return [];
      const unique = [];
      for (const item of value) {
        if (typeof item !== 'string') continue;
        const nick = store.sanitizeNickname(item);
        if (!nick || normalize(nick) === 'jogador' || unique.some((saved) => sameNick(saved, nick))) continue;
        unique.push(nick);
        if (unique.length >= 40) break;
      }
      return unique;
    } catch { return []; }
  }

  function writeHistory(history) {
    const unique = [];
    for (const item of history) {
      const nick = store.sanitizeNickname(item);
      if (!nick || normalize(nick) === 'jogador' || unique.some((saved) => sameNick(saved, nick))) continue;
      unique.push(nick);
      if (unique.length >= 40) break;
    }
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(unique)); } catch { /* O painel segue funcional sem histórico persistente. */ }
    return unique;
  }

  function remember(nick) {
    if (!nick) return;
    const history = readHistory();
    if (!history.some((saved) => sameNick(saved, nick))) writeHistory([nick, ...history]);
  }

  function iconMarkup() {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor'); icon.setAttribute('stroke-width', '1.8');
    icon.setAttribute('stroke-linecap', 'round'); icon.setAttribute('stroke-linejoin', 'round');
    icon.setAttribute('aria-hidden', 'true');
    const head = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    head.setAttribute('cx', '12'); head.setAttribute('cy', '8'); head.setAttribute('r', '3.6');
    const body = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    body.setAttribute('d', 'M4.5 20c.6-3.8 3.6-6 7.5-6s6.9 2.2 7.5 6M2.5 9V6.5h2M21.5 9V6.5h-2');
    icon.append(head, body);
    return icon;
  }

  function renderSaved() {
    if (!savedList) return;
    const active = currentNick();
    const others = readHistory().filter((nick) => !active || !sameNick(nick, active));
    emptyList.hidden = others.length > 0;
    savedList.replaceChildren(...others.map((nick) => {
      const item = document.createElement('li');
      const entry = document.createElement('button');
      entry.type = 'button'; entry.dataset.savedProfileNick = nick;
      const icon = iconMarkup(); icon.classList.add('starfall-profile-list-icon');
      const name = document.createElement('span'); name.textContent = nick;
      entry.append(icon, name); item.append(entry);
      return item;
    }));
  }

  function render() {
    const active = currentNick();
    const rankEligible = Boolean(active && bridge.isRankEligible?.());
    label.textContent = active ? `PERFIL · ${active}` : 'PERFIL · JOGADOR';
    button.setAttribute('aria-label', active ? `Perfil ativo: ${active}${rankEligible ? '' : ', sem acesso ao placar'}` : 'Perfil desconectado: Jogador');
    button.setAttribute('aria-expanded', String(!panel.hidden));
    activeDot.hidden = !active;
    activeDot.classList.toggle('is-offline', Boolean(active && !rankEligible));
    activeName.textContent = active || 'Jogador';
    activeStatus.innerHTML = '';
    if (active) {
      const dot = document.createElement('span'); dot.className = `starfall-profile-active-dot${rankEligible ? '' : ' is-offline'}`; dot.setAttribute('aria-hidden', 'true');
      activeStatus.append(dot, document.createTextNode(rankEligible ? 'Nick autorizado para o placar' : 'Joga offline · Sem ranking'));
    } else activeStatus.textContent = 'Desconectado';
    disconnectButton.hidden = !active;
    renderSaved();
  }

  function setPanel(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) positionPanel();
  }

  function positionPanel() {
    if (panel.hidden) return;
    const rect = button.getBoundingClientRect();
    const width = panel.getBoundingClientRect().width || Math.min(310, window.innerWidth - 24);
    const height = panel.getBoundingClientRect().height;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const below = window.innerHeight - rect.bottom - 10;
    const top = below >= Math.min(height, window.innerHeight * .52) || rect.top < height + 24
      ? Math.min(window.innerHeight - 12, rect.bottom + 8)
      : Math.max(12, rect.top - height - 8);
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  function closeModal() {
    modalLayer.hidden = true;
    switchModal.hidden = true; savedModal.hidden = true; confirmModal.hidden = true;
    busy = false;
    pendingSwitchOfflineNick = '';
    pendingSavedOfflineNick = '';
    switchSubmit.disabled = false;
    switchSubmit.textContent = 'CONECTAR';
    enterSavedButton.textContent = 'ENTRAR COM ESTE PERFIL';
    if (switchGoogleButton) {
      switchGoogleButton.hidden = true;
      switchGoogleButton.disabled = false;
      switchGoogleButton.textContent = 'TROCAR CONTA GOOGLE';
    }
  }

  function openModal(view) {
    setPanel(false);
    modalLayer.hidden = false;
    switchModal.hidden = view !== 'switch';
    savedModal.hidden = view !== 'saved';
    confirmModal.hidden = view !== 'confirm';
    if (view === 'switch') {
      pendingSwitchOfflineNick = '';
      switchInput.value = '';
      switchSubmit.textContent = 'CONECTAR';
      setMessage(switchMessage, '', '');
      window.setTimeout(() => switchInput.focus(), 0);
    }
  }

  function setMessage(node, message, kind) {
    node.textContent = message;
    node.className = `starfall-profile-message${kind ? ` is-${kind}` : ''}`;
  }

  function handleActiveChange() {
    const next = currentNick();
    if (previousNick && !sameNick(previousNick, next)) remember(previousNick);
    if (next) remember(next);
    previousNick = next;
    panelMessage.hidden = true;
    render();
  }

  function openSavedProfile(nick) {
    selectedNick = nick;
    const active = currentNick();
    savedName.textContent = nick;
    savedStatus.innerHTML = '';
    const isActive = Boolean(active && sameNick(active, nick));
    if (isActive) {
      const rankEligible = Boolean(bridge.isRankEligible?.());
      const dot = document.createElement('span'); dot.className = `starfall-profile-active-dot${rankEligible ? '' : ' is-offline'}`; dot.setAttribute('aria-hidden', 'true');
      savedStatus.append(dot, document.createTextNode(rankEligible ? 'Nick autorizado para o placar' : 'Offline · Sem ranking'));
    } else savedStatus.textContent = 'Salvo neste dispositivo';
    enterSavedButton.hidden = isActive;
    pendingSavedOfflineNick = '';
    enterSavedButton.textContent = 'ENTRAR COM ESTE PERFIL';
    if (switchGoogleButton) {
      switchGoogleButton.hidden = true;
      switchGoogleButton.disabled = false;
      switchGoogleButton.textContent = 'TROCAR CONTA GOOGLE';
    }
    setMessage(savedMessage, '', '');
    openModal('saved');
  }

  function setBusy(value, buttonNode) {
    busy = value;
    if (buttonNode) buttonNode.disabled = value;
  }

  button.addEventListener('click', () => setPanel(panel.hidden));
  root.querySelector('[data-profile-close]')?.addEventListener('click', () => setPanel(false));
  root.querySelector('[data-profile-open-switch]')?.addEventListener('click', () => {
    setPanel(false);
    window.CV_GAMES_ACCOUNT_UI?.open?.({ force:true });
  });
  savedList.addEventListener('click', (event) => {
    const entry = event.target.closest('[data-saved-profile-nick]');
    if (entry) openSavedProfile(entry.dataset.savedProfileNick);
  });
  switchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const nick = switchInput.value.trim();
    const allowOffline = Boolean(pendingSwitchOfflineNick && sameNick(pendingSwitchOfflineNick, nick));
    setBusy(true, switchSubmit);
    switchSubmit.textContent = 'VERIFICANDO...';
    setMessage(switchMessage, 'Verificando perfil...', '');
    const result = await bridge.connect(nick, { allowOffline });
    setBusy(false, switchSubmit);
    if (result?.ok) {
      pendingSwitchOfflineNick = '';
      switchSubmit.textContent = 'CONECTAR';
      setMessage(switchMessage, result.offline
        ? `Perfil ${result.nick} ativo para jogar offline. A pontuação não entra no placar e o progresso fica neste aparelho.`
        : `Perfil ${result.nick} verificado. Conectando...`, 'success');
      window.setTimeout(() => { closeModal(); render(); }, 450);
    } else if (result?.reason === 'offline_confirmation') {
      pendingSwitchOfflineNick = nick;
      switchSubmit.textContent = 'CONTINUAR OFFLINE';
      setMessage(switchMessage, result.message, 'warning');
    } else {
      pendingSwitchOfflineNick = '';
      switchSubmit.textContent = 'CONECTAR';
      setMessage(switchMessage, result?.message || 'Não foi possível verificar o perfil. Tente novamente.', 'error');
    }
  });
  switchInput.addEventListener('input', () => {
    if (!pendingSwitchOfflineNick) return;
    pendingSwitchOfflineNick = '';
    switchSubmit.textContent = 'CONECTAR';
    setMessage(switchMessage, '', '');
  });
  enterSavedButton.addEventListener('click', async () => {
    if (busy) return;
    const session = await window.CV_GAMES_AUTH?.getAuthorizedSession?.();
    if (!session) {
      closeModal();
      window.CV_GAMES_ACCOUNT_UI?.open?.({ force:true });
      return;
    }
    const allowOffline = Boolean(pendingSavedOfflineNick && sameNick(pendingSavedOfflineNick, selectedNick));
    setBusy(true, enterSavedButton);
    enterSavedButton.textContent = 'VERIFICANDO...';
    setMessage(savedMessage, 'Verificando perfil...', '');
    const result = await bridge.connect(selectedNick, { allowOffline });
    setBusy(false, enterSavedButton);
    if (result?.ok) {
      pendingSavedOfflineNick = '';
      enterSavedButton.textContent = 'ENTRAR COM ESTE PERFIL';
      setMessage(savedMessage, result.offline
        ? 'Perfil conectado para jogar offline. A pontuação não entra no placar; o progresso fica neste aparelho.'
        : 'Perfil conectado.', 'success');
      window.setTimeout(() => { closeModal(); render(); }, 350);
    } else if (result?.reason === 'offline_confirmation') {
      pendingSavedOfflineNick = selectedNick;
      enterSavedButton.textContent = 'CONTINUAR OFFLINE';
      setMessage(savedMessage, result.message, 'warning');
    } else if (result?.reason === 'account_nickname_locked') {
      pendingSavedOfflineNick = '';
      if (switchGoogleButton) switchGoogleButton.hidden = false;
      setMessage(savedMessage, `${result.message} Para usar ${selectedNick}, entre na conta Google vinculada a esse nick.`, 'error');
    } else {
      pendingSavedOfflineNick = '';
      enterSavedButton.textContent = 'ENTRAR COM ESTE PERFIL';
      setMessage(savedMessage, result?.message || 'Este perfil não está autorizado a acessar o CV STARFALL.', 'error');
    }
  });
  switchGoogleButton?.addEventListener('click', async () => {
    if (busy) return;
    const auth = window.CV_GAMES_AUTH;
    if (!auth?.signInWithGoogle) {
      setMessage(savedMessage, 'O login Google não está disponível agora. Atualize a página e tente novamente.', 'error');
      return;
    }
    setBusy(true, switchGoogleButton);
    switchGoogleButton.textContent = 'ABRINDO GOOGLE...';
    setMessage(savedMessage, `Escolha a conta Google vinculada ao nick ${selectedNick}. Ao voltar, entre novamente com este perfil.`, 'warning');
    try {
      await auth.signInWithGoogle();
    } catch (error) {
      setBusy(false, switchGoogleButton);
      switchGoogleButton.textContent = 'TROCAR CONTA GOOGLE';
      setMessage(savedMessage, error?.message || 'Não foi possível abrir a troca de conta Google.', 'error');
    }
  });
  removeSavedButton.addEventListener('click', () => {
    confirmName.textContent = selectedNick;
    openModal('confirm');
  });
  modalLayer.querySelectorAll('[data-profile-close-modal]').forEach((node) => node.addEventListener('click', closeModal));
  modalLayer.querySelector('[data-profile-cancel-remove]')?.addEventListener('click', () => openModal('saved'));
  modalLayer.querySelector('[data-profile-confirm-remove]')?.addEventListener('click', () => {
    writeHistory(readHistory().filter((nick) => !sameNick(nick, selectedNick)));
    closeModal(); render();
  });
  disconnectButton.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true, disconnectButton);
    panelMessage.hidden = true;
    try {
      await bridge.disconnect();
      setPanel(false);
    } catch (error) {
      panelMessage.textContent = error?.message || 'Não foi possível desconectar agora.';
      panelMessage.hidden = false;
    } finally {
      setBusy(false, disconnectButton);
      render();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!panel.hidden && !root.contains(event.target)) setPanel(false);
  });
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!modalLayer.hidden) closeModal();
    else if (!panel.hidden) setPanel(false);
  });
  window.addEventListener('resize', positionPanel);
  window.addEventListener('scroll', positionPanel, true);
  window.addEventListener('cv-games-profile-change', handleActiveChange);
  window.addEventListener('storage', (event) => {
    if (event.key === HISTORY_KEY) renderSaved();
    if (event.key === store.storageKey || event.key === 'cv-games-profile') handleActiveChange();
  });

  window.CV_STARFALL_PROFILE_HUB = Object.freeze({
    openForIdentityChoice() {
      setPanel(false);
      window.CV_GAMES_ACCOUNT_UI?.open?.({ force:true });
    }
  });
  if (previousNick) remember(previousNick);
  render();
}());
