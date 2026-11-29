(function () {
  'use strict';

  const themeKey = 'cv-games-theme';
  const root = document.documentElement;
  const themes = ['normal', 'christmas'];
  let activeTheme = readTheme();

  function readTheme() {
    try {
      const saved = localStorage.getItem(themeKey);
      if (themes.includes(saved)) return saved;
    } catch { /* Usa o tema natalino estático como padrão. */ }
    return 'christmas';
  }

  function syncButtons() {
    const panel = document.querySelector('.cv-theme-popover');
    document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
      button.hidden = false;
      if (button.textContent.trim() !== '🎨') button.textContent = '🎨';
      button.setAttribute('aria-label', 'Abrir opções de tema');
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', String(Boolean(panel)));
      button.title = 'Opções de tema';
    });
    if (panel) syncPanel(panel);
  }

  function applyTheme(theme, persist) {
    activeTheme = themes.includes(theme) ? theme : 'christmas';
    root.dataset.theme = activeTheme;
    root.dataset.performance = activeTheme === 'christmas' ? 'light' : 'normal';
    const color = document.querySelector('meta[name="theme-color"]');
    if (color) color.content = activeTheme === 'christmas' ? '#10251e' : '#07111f';
    if (persist) {
      try {
        localStorage.setItem(themeKey, activeTheme);
      } catch { /* A preferência continua ativa na página. */ }
    }
    syncButtons();
    window.dispatchEvent(new CustomEvent('cv-games-theme-change', { detail: { theme: activeTheme } }));
  }

  function closePanel() {
    document.querySelector('.cv-theme-popover')?.remove();
    syncButtons();
  }

  function syncPanel(panel) {
    panel.querySelectorAll('[data-theme-choice]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === activeTheme));
    });
  }

  function positionPanel(panel, anchor) {
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(292, window.innerWidth - 24);
    panel.style.width = `${width}px`;
    panel.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width))}px`;
    panel.style.top = `${Math.min(window.innerHeight - 12, rect.bottom + 10)}px`;
    requestAnimationFrame(() => {
      const box = panel.getBoundingClientRect();
      if (box.bottom > window.innerHeight - 12) panel.style.top = `${Math.max(12, rect.top - box.height - 10)}px`;
    });
  }

  function createPanel() {
    const panel = document.createElement('section');
    panel.className = 'cv-theme-popover';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Opções de tema do CV GAMES');
    panel.innerHTML = `
      <p class="cv-theme-popover-title">APARÊNCIA DO SITE</p>
      <button type="button" data-theme-choice="normal"><strong>CV GAMES normal</strong><span>Aparência original do site</span></button>
      <button type="button" data-theme-choice="christmas"><strong>🎄 Natal estático</strong><span>Tema natalino sem animações</span></button>`;
    panel.addEventListener('click', (event) => {
      const button = event.target.closest('[data-theme-choice]');
      if (!button) return;
      applyTheme(button.dataset.themeChoice, true);
      closePanel();
    });
    document.body.append(panel);
    return panel;
  }

  function syncPageVisibility() {
    root.classList.toggle('cv-page-hidden', document.hidden);
  }

  root.dataset.theme = activeTheme;
  root.dataset.performance = activeTheme === 'christmas' ? 'light' : 'normal';
  syncPageVisibility();
  document.addEventListener('visibilitychange', syncPageVisibility);
  window.addEventListener('pagehide', () => root.classList.add('cv-page-hidden'));
  window.addEventListener('pageshow', syncPageVisibility);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncButtons, { once: true });
  else syncButtons();

  document.addEventListener('click', (event) => {
    const button = event.target?.closest?.('[data-theme-toggle]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (document.querySelector('.cv-theme-popover')) { closePanel(); return; }
    const panel = createPanel();
    positionPanel(panel, button);
    syncPanel(panel);
    syncButtons();
  }, true);

  document.addEventListener('pointerdown', (event) => {
    const panel = document.querySelector('.cv-theme-popover');
    if (panel && !panel.contains(event.target) && !event.target.closest?.('[data-theme-toggle]')) closePanel();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.querySelector('.cv-theme-popover')) closePanel();
  });

  window.addEventListener('resize', () => {
    const panel = document.querySelector('.cv-theme-popover');
    const button = document.querySelector('[data-theme-toggle]');
    if (panel && button) positionPanel(panel, button);
  }, { passive: true });

  window.addEventListener('storage', (event) => {
    if (event.key !== themeKey && event.key !== null) return;
    applyTheme(readTheme(), false);
  });
}());