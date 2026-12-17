(function () {
  'use strict';

  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const selectors = { container:'[data-board-room-ui]' };

  function makeCode() {
    const bytes = new Uint8Array(9);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (value) => alphabet[value % alphabet.length]).join('');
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
    let closed = false;
    let presenceTimer = 0;
    let startTimer = 0;
    let initialPresenceResolve = null;

    container.hidden = false;
    container.classList.add('board-room-panel');
    container.innerHTML = `
      <div class="board-room-heading"><span class="board-room-icon" aria-hidden="true">⌁</span><div><p class="board-room-eyebrow">JOGUE PELA INTERNET</p><h3>Sala privada com amigos</h3><p>Crie uma sala e envie o código para a outra pessoa.</p></div></div>
      <div class="board-room-actions">
        <button class="board-room-create" type="button" data-room-create>＋ Criar sala</button>
        <form class="board-room-join" data-room-join-form><label for="board-room-code">Entrar com código</label><div><input id="board-room-code" data-room-code maxlength="11" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC1-DEFGH" aria-label="Código da sala"><button type="submit">Entrar</button></div></form>
      </div>
      <div class="board-room-live" data-room-live hidden aria-live="polite"><div><span class="board-room-pulse" data-room-pulse></span><p data-room-status>Conectando à sala…</p></div><code data-room-code-display hidden></code><button type="button" data-room-copy hidden>Copiar código</button><button type="button" class="board-room-cancel" data-room-cancel>Cancelar</button></div>
      <p class="board-room-note" data-room-note>Para jogar online, entre com sua conta Google e conclua seu nick no <a href="../../perfil.html">Perfil CV Games</a>.</p>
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

    function showError(message) {
      livePanel.hidden = true;
      createButton.disabled = false;
      codeInput.disabled = false;
      joinForm.querySelector('button').disabled = false;
      note.textContent = message;
      note.dataset.error = 'true';
    }

    function setBusy(message) {
      note.dataset.error = 'false';
      livePanel.hidden = false;
      statusText.textContent = message;
      livePanel.dataset.state = 'connecting';
      pulse.classList.remove('is-ready');
      createButton.disabled = true;
      codeInput.disabled = true;
      joinForm.querySelector('button').disabled = true;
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
      const session = await auth.getAuthorizedSession();
      if (!session?.user?.id) throw new Error('Entre com o Google no Perfil CV Games para criar ou entrar em uma sala online.');
      const profile = await auth.getProfile({ session });
      const nickname = String(profile?.nickname_display || profile?.nickname || '').trim();
      if (!nickname) throw new Error('Finalize seu nick na página Perfil antes de jogar online.');
      return { nickname:nickname.slice(0,24), playerId:crypto.randomUUID() };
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
        showStatus(`Partida iniciada contra ${String(message.guestName || self.nickname).slice(0,24)}.`, 'ready');
        callbacks.onConnection?.(true, peerName);
        callbacks.onStart({ color:'b', role:'guest', hostName:peerName, guestName:self.nickname, code:activeCode });
        return;
      }
      if (message.senderId !== peerId) return;
      if (message.type === 'move') callbacks.onMove?.(message.move);
      else if (message.type === 'resign') callbacks.onResign?.(message.color);
    }

    function send(type, details = {}) {
      if (!currentRoom || closed || !self) return Promise.resolve(false);
      return currentRoom.send({
        type:'broadcast', event:'cv-board',
        payload:{ ...details, type, senderId:self.playerId, senderName:self.nickname }
      }).then((status) => status === 'ok').catch(() => false);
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
            showStatus(`Partida iniciada contra ${peerName}.`, 'ready');
            callbacks.onStart({ color:gameId === 'cv-damas' ? 'w' : 'a', role:'host', hostName:self.nickname, guestName:peerName, code:activeCode });
          }, 240);
        }
      } else {
        const host = hostPeer;
        if (host) {
          peerId = host.playerId;
          peerName = String(host.nickname || 'Anfitrião').slice(0,24);
          callbacks.onConnection?.(true, peerName);
        } else if (started) callbacks.onConnection?.(false, '');
      }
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
            reject(new Error('O canal online não foi autorizado. Aplique a migração de salas privadas do CV Games no Supabase e tente novamente.'));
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

    async function createRoom() {
      setBusy('Validando seu perfil e criando uma sala…');
      try {
        const identity = await getIdentity();
        const code = makeCode();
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

    async function joinRoom(value) {
      const code = String(value || '').toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,9);
      if (code.length !== 9) { showError('O código precisa ter 9 letras ou números.'); return; }
      setBusy('Procurando a sala…');
      try {
        const identity = await getIdentity();
        const channel = createChannel(code, identity, 'guest');
        await subscribe(channel);
        const peers = await waitForHost();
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

    async function leave() {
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
      createButton.disabled = false;
      codeInput.disabled = false;
      joinForm.querySelector('button').disabled = false;
      note.innerHTML = 'Para jogar online, entre com sua conta Google e conclua seu nick no <a href="../../perfil.html">Perfil CV Games</a>.';
      note.dataset.error = 'false';
    }

    createButton.addEventListener('click', createRoom);
    joinForm.addEventListener('submit', (event) => { event.preventDefault(); void joinRoom(codeInput.value); });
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
      leave,
      isActive:() => Boolean(currentRoom && !closed),
      code:() => activeCode
    });
  }

  window.CV_BOARD_ROOMS = Object.freeze({ attach });
}());
