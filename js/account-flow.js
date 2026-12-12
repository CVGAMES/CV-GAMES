(function () {
  'use strict';

  const auth = window.CV_GAMES_AUTH;
  const store = window.CV_GAMES_PROFILE;
  if (!auth || !store) return;

  const dialog = document.createElement('dialog');
  dialog.className = 'cv-account-dialog';
  dialog.setAttribute('aria-labelledby', 'cv-account-title');
  dialog.innerHTML = `
    <div class="cv-account-card">
      <button class="cv-account-close" type="button" data-account-close aria-label="Fechar">×</button>
      <p class="cv-account-eyebrow">CV GAMES · PERFIL</p>
      <section data-account-view="choice">
        <h2 id="cv-account-title">Salve seu progresso</h2>
        <p>Entre com o Google para usar seu nick em qualquer dispositivo, aparecer nos rankings e sincronizar conquistas e CV Coins. Você também pode continuar como Jogador offline.</p>
        <button class="cv-account-primary" type="button" data-account-google>Continuar com Google</button>
        <button class="cv-account-secondary" type="button" data-account-offline>Continuar offline como Jogador</button>
        <p class="cv-account-status" data-account-status role="status" aria-live="polite"></p>
      </section>
      <section data-account-view="setup" hidden>
        <h2>Escolha seu nick</h2>
        <p>O nick será único e vai identificar seu perfil e seus recordes no CV GAMES.</p>
        <form data-account-nickname-form>
          <label for="cv-account-nickname">Nick do perfil</label>
          <input id="cv-account-nickname" name="nickname" maxlength="24" autocomplete="nickname" required>
          <button class="cv-account-primary" type="submit">Continuar</button>
        </form>
        <p class="cv-account-status" data-account-status role="status" aria-live="polite"></p>
      </section>
      <section data-account-view="confirm" hidden>
        <h2>Confirmar seu nick</h2>
        <p>Quer mesmo usar este nick?</p>
        <strong class="cv-account-confirm-nick" data-account-confirm-nick></strong>
        <div class="cv-account-actions">
          <button class="cv-account-primary" type="button" data-account-confirm>Salvar nick e concluir</button>
          <button class="cv-account-secondary" type="button" data-account-edit-nick>Escolher outro</button>
        </div>
        <p class="cv-account-status" data-account-status role="status" aria-live="polite"></p>
      </section>
      <section data-account-view="connected" hidden>
        <h2>Perfil conectado</h2>
        <p data-account-connected-copy></p>
        <button class="cv-account-primary" type="button" data-account-done>Continuar</button>
      </section>
    </div>`;

  const style = document.createElement('style');
  style.textContent = `
    .cv-account-dialog{width:min(92vw,470px);max-width:470px;padding:0;border:1px solid #25c8da;border-radius:22px;background:#0b1426;color:#f6f8ff;box-shadow:0 28px 100px #000a}
    .cv-account-dialog::backdrop{background:#030711bd;backdrop-filter:blur(7px)}
    .cv-account-card{position:relative;padding:30px;display:grid;gap:14px;font-family:inherit}
    .cv-account-card h2{margin:0;font-size:1.6rem}.cv-account-card p{margin:0;line-height:1.55;color:#c3cede}
    .cv-account-eyebrow{color:#39d7e8!important;font-size:.7rem;font-weight:800;letter-spacing:.16em}
    .cv-account-close{position:absolute;right:15px;top:12px;border:0;background:transparent;color:#b9c5d6;font-size:1.7rem;cursor:pointer}
    .cv-account-primary,.cv-account-secondary{width:100%;min-height:46px;border-radius:12px;padding:10px 14px;font:inherit;font-weight:750;cursor:pointer}
    .cv-account-primary{border:0;background:linear-gradient(100deg,#14bfd2,#3274f1);color:white}
    .cv-account-secondary{border:1px solid #34435c;background:#121e32;color:#dbe6f6}
    .cv-account-primary:disabled,.cv-account-secondary:disabled{opacity:.55;cursor:wait}
    .cv-account-dialog section{display:grid;gap:14px}.cv-account-dialog section[hidden]{display:none}
    .cv-account-dialog form{display:grid;gap:9px}.cv-account-dialog label{font-weight:700;font-size:.9rem}
    .cv-account-dialog input{min-height:44px;border:1px solid #3a4d68;border-radius:10px;padding:8px 12px;background:#081020;color:white;font:inherit}
    .cv-account-confirm-nick{display:block;text-align:center;color:#43d9e9;font-size:1.4rem;overflow-wrap:anywhere}
    .cv-account-actions{display:grid;gap:9px}.cv-account-status{min-height:1.2em;font-size:.88rem;color:#ffcc80!important}
    [data-account-trigger]{cursor:pointer}
    @media(max-width:520px){.cv-account-card{padding:26px 21px}.cv-account-card h2{font-size:1.35rem}}
  `;
  document.head.append(style);
  (document.body || document.documentElement).append(dialog);

  const views = [...dialog.querySelectorAll('[data-account-view]')];
  const statuses = [...dialog.querySelectorAll('[data-account-status]')];
  const nicknameForm = dialog.querySelector('[data-account-nickname-form]');
  const nicknameInput = dialog.querySelector('[name="nickname"]');
  let proposedNickname = '';
  let profileToSave = null;
  let busy = false;

  function setView(name) {
    views.forEach((view) => { view.hidden = view.dataset.accountView !== name; });
    statuses.forEach((node) => { node.textContent = ''; });
  }

  function status(message) {
    statuses.forEach((node) => { if (!node.closest('[hidden]')) node.textContent = message; });
  }

  function saveLocalProfile(profile, user) {
    const existing = store.getProfile();
    store.saveProfile({
      ...existing,
      nickname: profile.nickname_display || profile.nickname,
      avatarUrl: profile.avatar_url || user?.user_metadata?.avatar_url || user?.user_metadata?.picture || '',
      accountId: profile.user_id || user?.id || ''
    });
    localStorage.setItem('cv-games-account-mode', 'google');
    window.dispatchEvent(new CustomEvent('cv-games-account-profile-ready', { detail: profile }));
  }

  async function showSessionProfile(force = false) {
    const session = await auth.getAuthorizedSession();
    if (!session) return false;
    let profile;
    try { profile = await auth.getProfile({ session, force }); }
    catch (error) {
      setView('choice');
      status(error?.message || 'Não foi possível carregar o perfil. A estrutura de contas precisa ser configurada no Supabase.');
      return true;
    }
    if (!profile?.setup_complete || !profile?.nickname) {
      profileToSave = null;
      setView('setup');
      nicknameInput?.focus();
      return true;
    }
    saveLocalProfile(profile, session.user);
    const email = String(session.user.email || '').trim();
    const emailCopy = email ? ` · ${email}` : '';
    dialog.querySelector('[data-account-connected-copy]').textContent = `Você está conectado como ${profile.nickname_display || profile.nickname}${emailCopy}. O progresso da conta será sincronizado neste dispositivo.`;
    setView('connected');
    return true;
  }

  async function open(options = {}) {
    if (!dialog.open) dialog.showModal();
    const hasSession = await showSessionProfile(Boolean(options.force));
    if (!hasSession) setView('choice');
    return dialog;
  }

  async function beginGoogleLogin() {
    const button = dialog.querySelector('[data-account-google]');
    if (button) button.disabled = true;
    status('Abrindo o Google…');
    try { await auth.signInWithGoogle(); }
    catch (error) {
      status(error?.message || 'Não foi possível iniciar o login com Google.');
      if (button) button.disabled = false;
    }
  }

  nicknameForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const nickname = store.sanitizeNickname(nicknameInput.value);
    const normalized = nickname.toLocaleLowerCase('pt-BR');
    if (Array.from(nickname).length < 3) { status('O nick precisa ter pelo menos 3 caracteres.'); return; }
    if (normalized === 'jogador') { status('Escolha um nick diferente de Jogador.'); return; }
    proposedNickname = nickname;
    dialog.querySelector('[data-account-confirm-nick]').textContent = nickname;
    setView('confirm');
  });

  dialog.querySelector('[data-account-confirm]')?.addEventListener('click', async (event) => {
    if (busy) return;
    busy = true;
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = 'Salvando…';
    try {
      const session = await auth.getAuthorizedSession();
      if (!session) throw new Error('Sua sessão Google expirou. Entre novamente.');
      const profile = await auth.claimNickname(proposedNickname, session);
      saveLocalProfile(profile, session.user);
      const email = String(session.user.email || '').trim();
      const emailCopy = email ? ` · ${email}` : '';
      dialog.querySelector('[data-account-connected-copy]').textContent = `Nick ${profile.nickname_display || profile.nickname} confirmado${emailCopy}. Seu perfil está pronto.`;
      setView('connected');
    } catch (error) {
      const code = String(error?.code || '');
      const message = String(error?.message || 'Não foi possível salvar este nick.');
      status(code === '23505' || /already|duplicate|unique|taken/i.test(message)
        ? 'Esse nick já está em uso. Escolha outro.'
        : message.includes('reserved') ? 'Esse nick é reservado para a conta protegida Poder.' : message);
    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = 'Salvar nick e concluir';
    }
  });

  dialog.querySelector('[data-account-edit-nick]')?.addEventListener('click', () => {
    setView('setup');
    if (nicknameInput) nicknameInput.value = proposedNickname;
    nicknameInput?.focus();
  });
  dialog.querySelector('[data-account-offline]')?.addEventListener('click', () => {
    try {
      localStorage.setItem('cv-games-account-mode', 'offline');
      const current = store.getProfile();
      store.saveProfile({ nickname:'Jogador', avatar:current.avatar, accountId:'' });
      window.dispatchEvent(new CustomEvent('cv-games-account-profile-ready', { detail:null }));
    } catch { /* O modo local continua disponível nesta sessão. */ }
    dialog.close();
  });
  dialog.querySelectorAll('[data-account-close], [data-account-done]').forEach((button) => button.addEventListener('click', () => dialog.close()));
  dialog.querySelector('[data-account-google]')?.addEventListener('click', beginGoogleLogin);
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-account-trigger]')) return;
    event.preventDefault();
    void open({ force:true });
  });

  document.querySelectorAll('[data-account-logout]').forEach((button) => button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await auth.signOut();
      const current = store.getProfile();
      store.saveProfile({ nickname:'Jogador', avatar:current.avatar, accountId:'' });
      localStorage.setItem('cv-games-account-mode', 'offline');
      window.dispatchEvent(new CustomEvent('cv-games-account-profile-ready', { detail:null }));
      if (dialog.open) dialog.close();
    } catch (error) { status(error?.message || 'Não foi possível sair da conta.'); }
    finally { button.disabled = false; }
  }));

  function syncAccountButtons() {
    void auth.getAuthorizedSession().then((session) => {
      document.querySelectorAll('[data-account-logout]').forEach((button) => { button.hidden = !session; });
      document.querySelectorAll('[data-account-trigger]').forEach((button) => {
        if (button.tagName === 'BUTTON') button.textContent = session ? 'Conta conectada' : 'Entrar com Google';
      });
    });
  }

  auth.client?.auth.onAuthStateChange((event) => {
    syncAccountButtons();
    if (event === 'SIGNED_IN') window.setTimeout(async () => {
      if (dialog.open) return;
      const session = await auth.getAuthorizedSession();
      if (!session) return;
      let profile = null;
      try { profile = await auth.getProfile({ session, force:true }); } catch { return; }
      if (profile?.setup_complete && profile?.nickname) {
        saveLocalProfile(profile, session.user);
        return;
      }
      await open({ force:true });
    }, 0);
    if (event === 'SIGNED_OUT') {
      const current = store.getProfile();
      store.saveProfile({ nickname:'Jogador', avatar:current.avatar, accountId:'' });
      window.dispatchEvent(new CustomEvent('cv-games-account-profile-ready', { detail:null }));
    }
  });
  window.addEventListener('cv-games-auth-change', syncAccountButtons);
  window.CV_GAMES_ACCOUNT_UI = Object.freeze({ open, signInWithGoogle:beginGoogleLogin, close:() => dialog.close() });
  syncAccountButtons();

  const onHome = location.pathname === '/' || /(^|\/)index\.html$/i.test(location.pathname);
  if (onHome) {
    const introPending = document.documentElement.classList.contains('cv-intro-pending');
    const showHomePrompt = () => {
      try {
        if (sessionStorage.getItem('cv-games-google-prompt-seen') === '1') return;
        sessionStorage.setItem('cv-games-google-prompt-seen', '1');
      } catch { /* O aviso continua disponível durante esta abertura. */ }
      window.setTimeout(async () => {
        const session = await auth.getAuthorizedSession();
        const profile = session ? await auth.getProfile({ session }).catch(() => null) : null;
        if (session && profile?.setup_complete) { saveLocalProfile(profile, session.user); return; }
        const newsDialog = document.querySelector('[data-news-invitation]');
        const openAfterNews = () => { void open(); };
        if (newsDialog?.open) newsDialog.addEventListener('close', openAfterNews, { once:true });
        else openAfterNews();
      }, 700);
    };
    if (introPending) document.addEventListener('cv-games-intro-finished', showHomePrompt, { once:true });
    else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showHomePrompt, { once:true });
    else showHomePrompt();
  } else {
    void auth.getAuthorizedSession().then(async (session) => {
      if (!session) return;
      const profile = await auth.getProfile({ session }).catch(() => null);
      if (profile?.setup_complete) saveLocalProfile(profile, session.user);
      else if (location.pathname.toLowerCase().includes('perfil')) void open();
    });
  }
}());
