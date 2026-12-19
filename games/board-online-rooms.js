(function () {
  'use strict';

  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const selectors = { container:'[data-board-room-ui]' };

  function makeCode() {
    const bytes = new Uint8Array(9);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (value) => alphabet[value % alphabet.length]).join('');
  }

  function colorsFor(gameId) {
    if (gameId === 'cv-damas' || gameId === 'cv-xadrez') return { host:'w', guest:'b' };
    if (gameId === 'cv-jogo-da-velha') return { host:'x', guest:'o' };
    return { host:'a', guest:'b' };
  }

  function flattenPresence(channel) {
    return Object.values(channel.presenceState() || {}).flat().filter((item) => item && typeof item === 'object');
  }

  function attach(gameId, callbacks = {}) {
    const container = document.querySelector(selectors.container);
    const auth = window.CV_GAMES_AUTH;
    const client = auth?.client;
    if (!container || !client || typeof callbacks.onStart !== 'function') return null;

    let currentRoom = null;
    let activeCode = '';
    let self = null;
    let isHost = false;
    let peerId = '';
    let peerName = '';
    let started = false;
    let roomRound = 0;
    let closed = false;
    let presenceTimer = 0;
    let startTimer = 0;
    let initialPresenceResolve = null;
    let queueChannel = null;
    let queueIdentity = null;
    let queueSessionId = '';
    let queueJoinedAt = 0;
    let queueLocalState = 'idle';
    let queueTracked = false;
    let queueDisposed = false;
    let queueCompleting = false;
    let queueOffer = null;
    let queuePendingOffer = null;
    let queueOfferRetryTimer = 0;
    let queueAcceptRetryTimer = 0;
    let queueOfferExpiryTimer = 0;
    let lastQueueOfferAt = 0;
    let lastQueueAcceptAt = 0;

    container.hidden = false;
    container.classList.add('board-room-panel');
    container.innerHTML = `
      <div class="board-room-heading"><span class="board-room-icon" aria-hidden="true">♟</span><div><p class="board-room-eyebrow">JOGADOR VS JOGADOR · ONLINE</p><h3>Encontre seu adversário</h3><p>Procure uma partida rápida ou crie uma sala para jogar com um amigo.</p></div></div>
      <div class="board-online-grid">
        <article class="board-online-card board-quick-card">
          <button class="board-online-action board-online-action-quick" type="button" data-quick-start>
            <span class="board-online-action-icon" aria-hidden="true">⚡</span>
            <span class="board-online-action-copy"><span class="board-online-action-tag">PAREAMENTO AUTOMÁTICO</span><strong>Partida rápida</strong><span>Encontre alguém que também esteja procurando uma partida.</span><b data-quick-label>Procurar partida</b></span>
            <span class="board-online-action-arrow" aria-hidden="true">→</span>
          </button>
          <div class="board-queue-live" data-queue-live hidden aria-live="polite"><div><span class="board-room-pulse"></span><p data-queue-status>Entrando na fila…</p></div><strong data-queue-count>1 na fila</strong></div>
        </article>
        <article class="board-online-card board-private-card">
          <button class="board-online-action board-online-action-create" type="button" data-room-create>
            <span class="board-online-action-icon" aria-hidden="true">＋</span>
            <span class="board-online-action-copy"><span class="board-online-action-tag">SALA PRIVADA · ANFITRIÃO</span><strong>Criar partida</strong><span>Gere um código e compartilhe com seu amigo.</span><b>Criar sala</b></span>
            <span class="board-online-action-arrow" aria-hidden="true">→</span>
          </button>
        </article>
        <article class="board-online-card board-join-card">
          <div class="board-online-action board-online-action-join">
            <span class="board-online-action-icon" aria-hidden="true">↗</span>
            <div class="board-online-action-copy"><span class="board-online-action-tag">SALA PRIVADA · CONVIDADO</span><strong>Entrar em uma sala</strong><span>Use o código que seu amigo enviou.</span></div>
          </div>
          <form class="board-room-join" data-room-join-form><label for="board-room-code-${gameId}">Código da sala</label><div><input id="board-room-code-${gameId}" data-room-code maxlength="11" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC1-DEFGH" aria-label="Código da sala"><button type="submit">Entrar <span aria-hidden="true">→</span></button></div></form>
        </article>
      </div>
      <div class="board-room-live" data-room-live hidden aria-live="polite"><div><span class="board-room-pulse" data-room-pulse></span><p data-room-status>Conectando à sala…</p></div><code data-room-code-display hidden></code><button type="button" data-room-copy hidden>Copiar código</button><button type="button" class="board-room-cancel" data-room-cancel>Cancelar</button></div>
      <p class="board-room-note" data-room-note>Você pode entrar como <strong>Jogador</strong>, sem vincular conta. Essas partidas ainda não contam para um ranking online.</p>
    `;

    const createButton = container.querySelector('[data-room-create]');
    const joinForm = container.querySelector('[data-room-join-form]');
    const codeInput = container.querySelector('[data-room-code]');
    const livePanel = container.querySelector('[data-room-live]');
    const statusText = container.querySelector('[data-room-status]');
    const note = container.querySelector('[data-room-note]');
    const codeDisplay = container.querySelector('[data-room-code-display]');
    const copyButton = container.querySelector('[data-room-copy]');
    const cancelButton = container.querySelector('[data-room-cancel]');
    const pulse = container.querySelector('[data-room-pulse]');
    const quickButton = container.querySelector('[data-quick-start]');
    const queueLive = container.querySelector('[data-queue-live]');
    const queueStatus = container.querySelector('[data-queue-status]');
    const queueCount = container.querySelector('[data-queue-count]');
    const quickLabel = container.querySelector('[data-quick-label]');

    function setRoomControlsDisabled(disabled) {
      const unavailable = disabled || Boolean(currentRoom && !closed);
      createButton.disabled = unavailable;
      codeInput.disabled = unavailable;
      joinForm.querySelector('button').disabled = unavailable;
    }

    function showError(message) {
      livePanel.hidden = true;
      setRoomControlsDisabled(false);
      quickButton.disabled = false;
      note.textContent = message;
      note.dataset.error = 'true';
      if (queueLive.dataset.state === 'matched') {
        queueLive.hidden = false;
        queueLive.dataset.state = 'error';
        queueStatus.textContent = message;
        queueCount.hidden = false;
        pulse.classList.remove('is-ready');
        quickLabel.textContent = 'Tentar novamente';
        callbacks.onQueue?.({ message, status:'error', count:0 });
      }
    }

    function setBusy(message) {
      note.dataset.error = 'false';
      livePanel.hidden = false;
      statusText.textContent = message;
      livePanel.dataset.state = 'connecting';
      pulse.classList.remove('is-ready');
      setRoomControlsDisabled(true);
      quickButton.disabled = true;
      codeDisplay.hidden = true;
      copyButton.hidden = true;
      container.scrollIntoView({ behavior:'smooth', block:'nearest' });
    }

    function showStatus(message, state = 'waiting') {
      livePanel.hidden = false;
      statusText.textContent = message;
      livePanel.dataset.state = state;
      pulse.classList.toggle('is-ready', state === 'ready');
    }

    async function getIdentity() {
      let session = null;
      try { session = await auth.getAuthorizedSession(); } catch { session = null; }
      if (session?.user?.id) {
        try {
          const profile = await auth.getProfile({ session });
          const nickname = String(profile?.nickname_display || profile?.nickname || '').trim();
          if (nickname) return { nickname:nickname.slice(0,24), playerId:crypto.randomUUID(), accountId:session.user.id };
        } catch { /* A conta ainda pode jogar como convidada. */ }
      }
      return { nickname:'Jogador', playerId:crypto.randomUUID(), accountId:'' };
    }

    function roomTopic(code) { return `cv-board:${gameId}:${code}`; }

    function handleBroadcast({ payload } = {}) {
      const message = payload || {};
      if (!message || typeof message !== 'object') return;
      if (message.targetId && message.targetId !== self?.playerId) return;
      if (message.type === 'room-full') {
        void leave().then(() => showError('Esta sala já está com dois jogadores. Peça ao anfitrião um código novo.'));
        return;
      }
      if (message.type === 'start' && !isHost && !started) {
        const knownHost = currentPlayers().find((item) => item.role === 'host');
        if (!message.senderId || message.senderId !== knownHost?.playerId) return;
        if (startTimer) window.clearTimeout(startTimer);
        startTimer = 0;
        peerId = String(message.senderId);
        peerName = String(message.hostName || 'Anfitrião').slice(0,24);
        started = true;
        roomRound = 1;
        showStatus(`Partida iniciada contra ${String(message.guestName || self.nickname).slice(0,24)}.`, 'ready');
        clearQueueDisplay();
        callbacks.onConnection?.(true, peerName);
        callbacks.onStart({ ...matchInfo('guest', roomRound), hostName:peerName, guestName:self.nickname });
        return;
      }
      if (message.senderId !== peerId) return;
      if (message.type === 'move') callbacks.onMove?.(message.move);
      else if (message.type === 'resign') callbacks.onResign?.(message.color);
      else if (message.type === 'next-round') receiveNextRound(message.round);
      else if (message.type === 'rematch-request') {
        if (callbacks.isMatchOver?.() === true) callbacks.onRematchRequest?.(String(message.senderName || peerName).slice(0,24));
      } else if (message.type === 'rematch-start') receiveRematch(message.round);
    }

    function send(type, details = {}) {
      if (!currentRoom || closed || !self) return Promise.resolve(false);
      return currentRoom.send({
        type:'broadcast', event:'cv-board',
        payload:{ ...details, type, senderId:self.playerId, senderName:self.nickname }
      }).then((status) => status === 'ok').catch(() => false);
    }

    function quickMembers() {
      if (!queueChannel) return [];
      const unique = new Map();
      for (const item of flattenPresence(queueChannel)) {
        if (item?.gameId === gameId && typeof item.sessionId === 'string' &&
            ['searching','offering','paired'].includes(item.quickMatchState)) {
          unique.set(item.sessionId, item);
        }
      }
      return [...unique.values()].sort((a,b) => Number(a.joinedAt) - Number(b.joinedAt) || a.sessionId.localeCompare(b.sessionId));
    }

    function waitingCount() {
      const waiting = quickMembers().filter((item) => item.quickMatchState === 'searching' || item.quickMatchState === 'offering');
      const hasSelf = waiting.some((item) => item.sessionId === queueSessionId);
      return Math.max(waiting.length, queueLocalState === 'searching' || queueLocalState === 'offering' ? (hasSelf ? waiting.length : waiting.length + 1) : 0);
    }

    function publishQueue(message, status = 'searching') {
      if (status === 'idle') {
        queueLive.hidden = true;
        queueLive.dataset.state = 'idle';
        queueCount.hidden = false;
        pulse.classList.remove('is-ready');
        quickButton.disabled = false;
        quickLabel.textContent = 'Procurar partida';
        setRoomControlsDisabled(false);
        callbacks.onQueue?.({ message:'', status, count:0 });
        return;
      }
      queueLive.hidden = false;
      queueStatus.textContent = message;
      queueCount.textContent = `${waitingCount()} ${waitingCount() === 1 ? 'pessoa' : 'pessoas'} na fila`;
      queueCount.hidden = status === 'matched';
      queueLive.dataset.state = status;
      pulse.classList.toggle('is-ready', status === 'matched');
      quickButton.disabled = status === 'matched' || status === 'connecting';
      quickLabel.textContent = status === 'matched' ? 'Partida encontrada!' : status === 'connecting' ? 'Conectando à fila…' : status === 'error' ? 'Tentar novamente' : 'Cancelar busca';
      setRoomControlsDisabled(status !== 'error');
      callbacks.onQueue?.({ message, status, count:waitingCount() });
    }

    function clearQueueDisplay() {
      queueLive.hidden = true;
      queueLive.dataset.state = 'idle';
      queueCount.hidden = false;
      pulse.classList.remove('is-ready');
      quickButton.disabled = false;
      quickLabel.textContent = 'Procurar partida';
      setRoomControlsDisabled(false);
      callbacks.onQueue?.({ message:'', status:'idle', count:0 });
    }

    async function trackQueue(state, invitationSessionId = '', code = '', role = 'host') {
      if (!queueChannel || queueDisposed) return false;
      queueLocalState = state;
      try {
        const result = await queueChannel.track({
          gameId,
          sessionId:queueSessionId,
          joinedAt:queueJoinedAt,
          quickMatchState:state,
          ...(state === 'offering' ? { invitationSessionId, roomCode:code } : {}),
          ...(state === 'paired' ? { opponentSessionId:invitationSessionId, roomCode:code, matchRole:role } : {})
        });
        if (result !== 'ok' && !queueDisposed) throw new Error('A fila perdeu a conexão. Tente procurar partida novamente.');
        return result === 'ok';
      } catch (error) {
        if (!queueDisposed) failQueue(error?.message || 'A fila perdeu a conexão. Tente procurar partida novamente.');
        return false;
      }
    }

    function sendQueue(event, payload) {
      if (!queueChannel || queueDisposed) return Promise.resolve(false);
      return queueChannel.send({ type:'broadcast', event, payload }).then((status) => status === 'ok').catch(() => false);
    }

    function clearQueueTimers() {
      window.clearInterval(queueOfferRetryTimer);
      window.clearInterval(queueAcceptRetryTimer);
      window.clearTimeout(queueOfferExpiryTimer);
      queueOfferRetryTimer = 0;
      queueAcceptRetryTimer = 0;
      queueOfferExpiryTimer = 0;
    }

    async function removeQueueChannel() {
      const channel = queueChannel;
      queueChannel = null;
      queueDisposed = true;
      clearQueueTimers();
      if (channel) {
        try { await channel.untrack(); } catch { /* A desconexão libera a presença automaticamente. */ }
        try { await client.removeChannel(channel); } catch { /* O canal já pode ter sido encerrado. */ }
      }
    }

    function failQueue(message) {
      if (queueDisposed) return;
      void removeQueueChannel();
      queueTracked = false;
      queueLocalState = 'idle';
      queueCompleting = false;
      publishQueue(message, 'error');
    }

    async function cancelQuickMatch(force = false) {
      if (queueCompleting && !force) return;
      if (force) queueCompleting = false;
      const wasActive = Boolean(queueChannel);
      await removeQueueChannel();
      queueIdentity = null;
      queueSessionId = '';
      queueTracked = false;
      queueLocalState = 'idle';
      queuePendingOffer = null;
      queueOffer = null;
      queueCompleting = false;
      if (wasActive || !queueLive.hidden) publishQueue('', 'idle');
    }

    function sendOfferIfNeeded() {
      if (!queueOffer || queueDisposed || queueLocalState !== 'offering') return;
      if (Date.now() - lastQueueOfferAt < 1400) return;
      lastQueueOfferAt = Date.now();
      void sendQueue('quick-offer', { fromSessionId:queueSessionId, toSessionId:queueOffer.guestSessionId, code:queueOffer.code });
    }

    function sendAcceptIfNeeded() {
      if (!queuePendingOffer || queueDisposed || queueLocalState !== 'searching') return;
      if (Date.now() - lastQueueAcceptAt < 1100) return;
      lastQueueAcceptAt = Date.now();
      void sendQueue('quick-accept', { fromSessionId:queueSessionId, toSessionId:queuePendingOffer.leaderSessionId, code:queuePendingOffer.code });
    }

    async function startMatchedRoom(role, code, opponentSessionId, opponentNickname) {
      if (queueCompleting || queueDisposed || !queueIdentity) return;
      queueCompleting = true;
      clearQueueTimers();
      publishQueue(`Partida encontrada com ${opponentNickname}. Conectando…`, 'matched');
      if (!await trackQueue('paired', opponentSessionId, code, role) || queueDisposed) return;
      if (role === 'host') {
        await sendQueue('quick-commit', { fromSessionId:queueSessionId, toSessionId:opponentSessionId, code, nickname:'Jogador' });
        await new Promise((resolve) => window.setTimeout(resolve, 350));
        if (queueDisposed) return;
      }
      const identity = queueIdentity;
      await removeQueueChannel();
      queueIdentity = null;
      queueSessionId = '';
      queueTracked = false;
      queueCompleting = false;
      if (role === 'host') await createRoom(code, identity);
      else await joinRoom(code, identity, 8000);
    }

    async function beginQueueOffer(guest) {
      if (queueLocalState !== 'searching' || queueDisposed || queueOffer) return;
      const code = makeCode();
      queueOffer = { guestSessionId:guest.sessionId, code };
      lastQueueOfferAt = 0;
      if (!await trackQueue('offering', guest.sessionId, code, 'host') || queueDisposed) return;
      publishQueue('Encontramos alguém. Aguardando a confirmação da outra pessoa…');
      sendOfferIfNeeded();
      queueOfferRetryTimer = window.setInterval(sendOfferIfNeeded, 1500);
      queueOfferExpiryTimer = window.setTimeout(async () => {
        if (queueLocalState !== 'offering' || queueDisposed || queueCompleting) return;
        clearQueueTimers();
        queueOffer = null;
        lastQueueOfferAt = 0;
        if (!await trackQueue('searching') || queueDisposed) return;
        publishQueue('Continuamos procurando uma partida.');
        syncQueue();
      }, 12000);
    }

    async function completeAsHost(guest) {
      if (queueCompleting || queueDisposed || !queueOffer) return;
      const code = queueOffer.code;
      const guestName = String(guest.nickname || 'Jogador').slice(0,24);
      await startMatchedRoom('host', code, guest.sessionId, guestName);
    }

    async function completeAsGuest(leaderSessionId, code, leaderNickname) {
      if (queueCompleting || queueDisposed || queueLocalState !== 'searching') return;
      const name = String(leaderNickname || 'Jogador').slice(0,24);
      await startMatchedRoom('guest', code, leaderSessionId, name);
    }

    function syncQueue() {
      if (!queueChannel || queueDisposed || !queueTracked || queueCompleting) return;
      const members = quickMembers();
      const count = waitingCount();
      queueCount.textContent = `${count} ${count === 1 ? 'pessoa' : 'pessoas'} na fila`;

      const pairedHost = members.find((item) => item.quickMatchState === 'paired' && item.matchRole === 'host' && item.opponentSessionId === queueSessionId && typeof item.roomCode === 'string');
      if (pairedHost && queueLocalState === 'searching') {
        queuePendingOffer = { leaderSessionId:pairedHost.sessionId, code:pairedHost.roomCode };
        void completeAsGuest(pairedHost.sessionId, pairedHost.roomCode, pairedHost.nickname);
        return;
      }

      const invitation = members.find((item) => item.quickMatchState === 'offering' && item.invitationSessionId === queueSessionId && typeof item.roomCode === 'string');
      if (invitation && queueLocalState === 'searching') {
        queuePendingOffer = { leaderSessionId:invitation.sessionId, code:invitation.roomCode };
        sendAcceptIfNeeded();
        if (!queueAcceptRetryTimer) queueAcceptRetryTimer = window.setInterval(sendAcceptIfNeeded, 1200);
        return;
      }

      if (queueLocalState === 'offering') { sendOfferIfNeeded(); return; }
      if (queueLocalState !== 'searching') return;
      const reserved = new Set();
      for (const member of members) {
        if (member.quickMatchState === 'offering') {
          reserved.add(member.sessionId);
          if (member.invitationSessionId) reserved.add(member.invitationSessionId);
        }
      }
      const waiting = members.filter((item) => item.quickMatchState === 'searching' && !reserved.has(item.sessionId));
      if (waiting.length >= 2 && waiting[0].sessionId === queueSessionId) void beginQueueOffer(waiting[1]);
    }

    function handleQueueOffer({ payload } = {}) {
      const message = payload || {};
      if (queueDisposed || message.toSessionId !== queueSessionId || typeof message.fromSessionId !== 'string' || typeof message.code !== 'string' || queueLocalState !== 'searching') return;
      const invitation = quickMembers().find((item) => item.sessionId === message.fromSessionId && item.quickMatchState === 'offering' && item.invitationSessionId === queueSessionId && item.roomCode === message.code);
      if (!invitation) return;
      queuePendingOffer = { leaderSessionId:message.fromSessionId, code:message.code };
      sendAcceptIfNeeded();
    }

    function handleQueueAccept({ payload } = {}) {
      const message = payload || {};
      if (queueDisposed || queueLocalState !== 'offering' || !queueOffer || message.toSessionId !== queueSessionId || message.fromSessionId !== queueOffer.guestSessionId || message.code !== queueOffer.code) return;
      const guest = quickMembers().find((item) => item.sessionId === queueOffer.guestSessionId);
      if (guest) void completeAsHost(guest);
    }

    function handleQueueCommit({ payload } = {}) {
      const message = payload || {};
      if (queueDisposed || queueLocalState !== 'searching' || message.toSessionId !== queueSessionId || typeof message.fromSessionId !== 'string' || typeof message.code !== 'string') return;
      if (!queuePendingOffer || queuePendingOffer.leaderSessionId !== message.fromSessionId || queuePendingOffer.code !== message.code) return;
      void completeAsGuest(message.fromSessionId, message.code, String(message.nickname || 'Jogador'));
    }

    async function startQuickMatch() {
      if (queueChannel && !queueCompleting) { await cancelQuickMatch(); return; }
      if (!client) { publishQueue('O serviço online não está disponível agora.', 'error'); return; }
      queueDisposed = false;
      queueCompleting = false;
      queueTracked = false;
      queueLocalState = 'connecting';
      queueOffer = null;
      queuePendingOffer = null;
      lastQueueOfferAt = 0;
      lastQueueAcceptAt = 0;
      publishQueue('Conectando à fila…', 'connecting');
      try {
        queueIdentity = await getIdentity();
        queueSessionId = queueIdentity.playerId;
        queueJoinedAt = Date.now();
        const channel = client.channel(`cv-board-queue:${gameId}`, {
          config:{ private:true, broadcast:{ ack:true, self:false }, presence:{ key:queueSessionId } }
        });
        queueChannel = channel;
        channel.on('presence', { event:'sync' }, syncQueue);
        channel.on('broadcast', { event:'quick-offer' }, handleQueueOffer);
        channel.on('broadcast', { event:'quick-accept' }, handleQueueAccept);
        channel.on('broadcast', { event:'quick-commit' }, handleQueueCommit);
        await subscribe(channel);
        queueTracked = await trackQueue('searching');
        if (!queueTracked || queueDisposed) return;
        publishQueue('Você está na fila. Aguarde outra pessoa ou cancele a busca.');
        syncQueue();
      } catch (error) {
        failQueue(error?.message || 'Não foi possível entrar na fila agora.');
      }
    }

    async function queueAgain() {
      if (queueChannel && !queueCompleting) {
        await cancelQuickMatch();
        return false;
      }
      await leave(false);
      await startQuickMatch();
      return Boolean(queueChannel);
    }

    async function nextRound() {
      if (!currentRoom || closed || !started || callbacks.isMatchOver?.() !== true) return false;
      const round = roomRound + 1;
      if (!await send('next-round', { round })) return false;
      receiveNextRound(round);
      return true;
    }

    async function requestRematch() {
      if (!currentRoom || closed || !started || callbacks.isMatchOver?.() !== true) return false;
      return send('rematch-request');
    }

    async function acceptRematch() {
      if (!currentRoom || closed || !started || callbacks.isMatchOver?.() !== true) return false;
      const round = roomRound + 1;
      if (!await send('rematch-start', { round })) return false;
      receiveRematch(round);
      return true;
    }

    function currentPlayers() {
      return flattenPresence(currentRoom).filter((item) => item.gameId === gameId && item.playerId);
    }

    function handlePresence() {
      if (!currentRoom || !self || closed) return;
      const players = currentPlayers();
      const peers = players.filter((item) => item.playerId !== self.playerId);
      const hostPeer = peers.find((item) => item.role === 'host');
      if (initialPresenceResolve && (isHost || hostPeer)) {
        initialPresenceResolve(peers);
        initialPresenceResolve = null;
      }
      if (isHost) {
        const guests = peers.filter((item) => item.role === 'guest').sort((a,b) => Number(a.joinedAt) - Number(b.joinedAt));
        if (started) {
          const activePeer = guests.find((item) => item.playerId === peerId);
          callbacks.onConnection?.(Boolean(activePeer), activePeer ? peerName : '');
          if (!activePeer && peerId) {
            callbacks.onResign?.(opponentColor());
            void leave(false);
            return;
          }
          for (const extra of guests.filter((item) => item.playerId !== peerId)) {
            void send('room-full', { targetId:extra.playerId });
          }
          return;
        }
        if (!guests.length) {
          peerId = '';
          showStatus('Sala pronta. Envie o código para seu amigo entrar.', 'waiting');
          callbacks.onConnection?.(false, '');
          return;
        }
        const selected = guests[0];
        for (const extra of guests.slice(1)) void send('room-full', { targetId:extra.playerId });
        peerId = selected.playerId;
        peerName = String(selected.nickname || 'Convidado').slice(0,24);
        callbacks.onConnection?.(true, peerName);
        if (!started && !presenceTimer) {
          presenceTimer = window.setTimeout(async () => {
            presenceTimer = 0;
            const latest = currentPlayers().filter((item) => item.playerId !== self.playerId && item.role === 'guest').sort((a,b) => Number(a.joinedAt) - Number(b.joinedAt))[0];
            if (!latest || latest.playerId !== peerId || started || closed) return;
            const delivered = await send('start', { targetId:latest.playerId, hostName:self.nickname, guestName:String(latest.nickname || 'Convidado').slice(0,24) });
            if (!delivered || closed) {
              showError('Não foi possível iniciar a sala. Confira a conexão e tente novamente.');
              await leave();
              return;
            }
            started = true;
            roomRound = 1;
            showStatus(`Partida iniciada contra ${peerName}.`, 'ready');
            clearQueueDisplay();
            callbacks.onStart({ ...matchInfo('host', roomRound), hostName:self.nickname, guestName:peerName });
          }, 240);
        }
      } else {
        const host = hostPeer;
        if (host) {
          peerId = host.playerId;
          peerName = String(host.nickname || 'Anfitrião').slice(0,24);
          callbacks.onConnection?.(true, peerName);
        } else if (started) {
          callbacks.onConnection?.(false, '');
          callbacks.onResign?.(opponentColor());
          void leave(false);
        }
      }
    }

    function opponentColor() {
      return isHost ? colorsFor(gameId).guest : colorsFor(gameId).host;
    }

    function matchInfo(role, round = roomRound) {
      const colors = colorsFor(gameId);
      return {
        color:role === 'host' ? colors.host : colors.guest,
        role,
        hostName:isHost ? self?.nickname || 'Anfitrião' : peerName || 'Anfitrião',
        guestName:isHost ? peerName || 'Convidado' : self?.nickname || 'Convidado',
        code:activeCode,
        round
      };
    }

    function receiveNextRound(round) {
      if (!Number.isSafeInteger(round) || round !== roomRound + 1 || callbacks.isMatchOver?.() !== true) return;
      roomRound = round;
      callbacks.onNextRound?.({ round });
    }

    function receiveRematch(round) {
      if (!Number.isSafeInteger(round) || round !== roomRound + 1 || callbacks.isMatchOver?.() !== true) return;
      roomRound = round;
      callbacks.onRematchStart?.(matchInfo(isHost ? 'host' : 'guest', round));
    }

    function ownColor() {
      return isHost ? colorsFor(gameId).host : colorsFor(gameId).guest;
    }

    function subscribe(channel) {
      return new Promise((resolve,reject) => {
        let settled = false;
        const timeout = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          reject(new Error('A sala demorou para conectar. Verifique a conexão e tente de novo.'));
        }, 12000);
        channel.subscribe((status) => {
          if (settled) return;
          if (status === 'SUBSCRIBED') { settled = true; window.clearTimeout(timeout); resolve(); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            settled = true;
            window.clearTimeout(timeout);
            reject(new Error('O serviço de partidas online não autorizou a conexão. Confira as políticas de partidas online no Supabase.'));
          }
        });
      });
    }

    function createChannel(code, identity, role) {
      self = { ...identity, role, gameId, nickname:identity.nickname, joinedAt:Date.now() };
      isHost = role === 'host';
      peerId = '';
      peerName = '';
      started = false;
      roomRound = 0;
      closed = false;
      activeCode = code;
      const channel = client.channel(roomTopic(code), {
        config:{ private:true, broadcast:{ ack:true, self:false }, presence:{ key:self.playerId } }
      });
      currentRoom = channel;
      channel.on('broadcast', { event:'cv-board' }, handleBroadcast);
      channel.on('presence', { event:'sync' }, handlePresence);
      return channel;
    }

    async function createRoom(code = makeCode(), identityOverride = null) {
      setBusy('Preparando sua sala online…');
      try {
        const identity = identityOverride || await getIdentity();
        const channel = createChannel(code, identity, 'host');
        await subscribe(channel);
        const tracked = await channel.track(self);
        if (tracked !== 'ok') throw new Error('A sala conectou, mas não conseguiu confirmar sua presença. Tente novamente.');
        codeDisplay.textContent = `${code.slice(0,4)}-${code.slice(4)}`;
        codeDisplay.hidden = false;
        copyButton.hidden = false;
        showStatus('Sala criada. Envie o código para seu amigo entrar.', 'waiting');
        container.dataset.roomActive = 'true';
        codeInput.value = code;
      } catch (error) {
        await leave();
        showError(error?.message || 'Não foi possível criar a sala agora.');
      }
    }

    function waitForHost(timeoutMs = 1800) {
      return new Promise((resolve) => {
        let finished = false;
        const done = (peers) => {
          if (finished) return;
          finished = true;
          window.clearTimeout(timer);
          resolve(peers);
        };
        const timer = window.setTimeout(() => done(currentPlayers().filter((item) => item.playerId !== self.playerId)), timeoutMs);
        initialPresenceResolve = done;
        handlePresence();
      });
    }

    async function joinRoom(value, identityOverride = null, hostTimeout = 1800) {
      const code = String(value || '').toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,9);
      if (code.length !== 9) { showError('O código precisa ter 9 letras ou números.'); return; }
      setBusy('Procurando a sala…');
      try {
        const identity = identityOverride || await getIdentity();
        const channel = createChannel(code, identity, 'guest');
        await subscribe(channel);
        const peers = await waitForHost(hostTimeout);
        const hosts = peers.filter((item) => item.role === 'host');
        if (hosts.length !== 1 || peers.some((item) => item.role === 'guest')) {
          await leave();
          throw new Error(hosts.length ? 'Esta sala já começou ou está cheia.' : 'Não encontramos essa sala. Confira o código com seu amigo.');
        }
        peerId = hosts[0].playerId;
        peerName = String(hosts[0].nickname || 'Anfitrião').slice(0,24);
        const tracked = await channel.track(self);
        if (tracked !== 'ok') throw new Error('A sala conectou, mas não conseguiu confirmar sua presença. Tente novamente.');
        container.dataset.roomActive = 'true';
        codeDisplay.textContent = `${code.slice(0,4)}-${code.slice(4)}`;
        codeDisplay.hidden = false;
        showStatus(`Entrou na sala de ${peerName}. A partida vai começar…`, 'waiting');
        startTimer = window.setTimeout(() => {
          startTimer = 0;
          void leave().then(() => showError('O anfitrião não iniciou a partida. Confira se ele ainda está na sala e tente novamente.'));
        },12000);
      } catch (error) {
        await leave();
        showError(error?.message || 'Não foi possível entrar na sala agora.');
      }
    }

    async function leave(notifyOpponent = true) {
      if (notifyOpponent && started && peerId && !closed && callbacks.isMatchOver?.() !== true) {
        await send('resign', { color:ownColor() });
      }
      await cancelQuickMatch(true);
      const channel = currentRoom;
      if (presenceTimer) window.clearTimeout(presenceTimer);
      if (startTimer) window.clearTimeout(startTimer);
      presenceTimer = 0;
      startTimer = 0;
      closed = true;
      currentRoom = null;
      peerId = '';
      started = false;
      container.dataset.roomActive = 'false';
      if (channel) {
        try { await channel.untrack(); } catch { /* A desconexão libera a presença automaticamente. */ }
        try { await client.removeChannel(channel); } catch { /* O canal já pode ter sido encerrado. */ }
      }
      callbacks.onConnection?.(false, '');
      if (!container.isConnected) return;
      livePanel.hidden = true;
      setRoomControlsDisabled(false);
      quickButton.disabled = false;
      note.innerHTML = 'Você pode entrar como <strong>Jogador</strong>, sem vincular conta. Essas partidas ainda não contam para um ranking online.';
      note.dataset.error = 'false';
    }

    createButton.addEventListener('click', () => { void createRoom(); });
    joinForm.addEventListener('submit', (event) => { event.preventDefault(); void joinRoom(codeInput.value); });
    quickButton.addEventListener('click', () => { void startQuickMatch(); });
    cancelButton.addEventListener('click', () => { void leave(); });
    copyButton.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(codeDisplay.textContent.replace('-', ''));
        copyButton.textContent = 'Código copiado';
        window.setTimeout(() => { copyButton.textContent = 'Copiar código'; }, 1500);
      } catch {
        codeInput.focus();
        codeInput.select();
        copyButton.textContent = 'Selecione e copie';
      }
    });
    document.addEventListener('cv-game-return-to-mode-menu', leave);
    window.addEventListener('pagehide', leave, { once:true });

    return Object.freeze({
      sendMove:(move) => send('move',{ move }),
      sendResign:(color) => send('resign',{ color }),
      queueAgain,
      nextRound,
      requestRematch,
      acceptRematch,
      leave,
      isActive:() => Boolean(currentRoom && !closed),
      code:() => activeCode
    });
  }

  window.CV_BOARD_ROOMS = Object.freeze({ attach });
}());
