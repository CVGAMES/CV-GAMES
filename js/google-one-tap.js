(function () {
  'use strict';

  const auth = window.CV_GAMES_AUTH;
  const clientId = window.CV_GAMES_SUPABASE?.googleClientId;
  if (!auth?.signInWithGoogleIdToken || !clientId) return;

  let promptStarted = false;
  let rawNonce = '';

  function makeNonce() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    return btoa(String.fromCharCode(...bytes));
  }

  async function hashNonce(value) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function loadGoogleIdentity() {
    if (window.google?.accounts?.id) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Não foi possível carregar o login do Google.'));
      document.head.append(script);
    });
  }

  async function startGooglePrompt() {
    if (promptStarted) return;
    promptStarted = true;

    try {
      const session = await auth.getAuthorizedSession();
      if (session) return;
      if (!window.isSecureContext || !crypto?.subtle) return;
      await loadGoogleIdentity();

      rawNonce = makeNonce();
      const hashedNonce = await hashNonce(rawNonce);
      window.google.accounts.id.initialize({
        client_id: clientId,
        context: 'signin',
        auto_select: false,
        itp_support: true,
        nonce: hashedNonce,
        callback: async (response) => {
          try {
            await auth.signInWithGoogleIdToken(response.credential, rawNonce);
          } catch (error) {
            console.warn('Login Google One Tap não foi concluído:', error?.message || error);
          }
        }
      });
      window.google.accounts.id.prompt();
    } catch (error) {
      console.warn('Não foi possível mostrar o seletor do Google:', error?.message || error);
    }
  }

  function waitForNewsInvitation() {
    const invitation = document.querySelector('[data-news-invitation]');
    if (invitation?.open) {
      invitation.addEventListener('close', () => { void startGooglePrompt(); }, { once:true });
      return;
    }
    void startGooglePrompt();
  }

  function schedulePrompt() {
    try {
      if (sessionStorage.getItem('cv-games-google-onetap-seen') === '1') return;
      sessionStorage.setItem('cv-games-google-onetap-seen', '1');
    } catch { /* O prompt ainda pode ser tentado nesta visita. */ }
    window.setTimeout(waitForNewsInvitation, 0);
  }

  if (document.documentElement.classList.contains('cv-intro-pending')) {
    document.addEventListener('cv-games-intro-finished', schedulePrompt, { once:true });
  } else {
    window.setTimeout(schedulePrompt, 700);
  }
}());

