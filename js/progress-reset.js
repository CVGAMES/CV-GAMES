(function () {
  'use strict';
  const marker = 'cv-games-clean-slate-v1';
  try {
    if (localStorage.getItem(marker) === 'done') return;
    const prefixes = [
      'cv-games-achievements', 'cv-games-stats', 'cv-games-cv-coin-v1:',
      'cv-games-cv-coin-sync-v1:', 'cv-games-cv-coin-reset-v1:',
      'cv-games-cv-starfall', 'cv-starfall', 'starfall-', 'cv-games-progress-bucket-v1:'
    ];
    const exact = new Set(['cv-games-profile', 'cv-games-progress-active-owner-v1']);
    const keepPreferences = new Set([
      'cv-games-cv-starfall-control', 'cv-games-cv-starfall-performance',
      'cv-games-cv-starfall-eclipse-skip-video', 'cv-games-cv-starfall-aurora-damage-counter',
      'cv-games-cv-starfall-prism-choice', 'cv-games-cv-starfall-setup-complete'
    ]);
    const preferencePrefixes = ['cv-games-cv-starfall-setup-complete:', 'cv-games-cv-starfall-settings-v1:'];
    const remove = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key) continue;
      if (preferencePrefixes.some((prefix) => key.startsWith(prefix))) {
        if (key.startsWith('cv-games-cv-starfall-settings-v1:')) {
          try {
            const saved = JSON.parse(localStorage.getItem(key) || 'null');
            if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
              localStorage.setItem(key, JSON.stringify({ ...saved, selectedShip:'aurora', unlockedSecretShips:[], unlockedStoreShips:[] }));
            }
          } catch { localStorage.removeItem(key); }
        }
        continue;
      }
      if (keepPreferences.has(key)) continue;
      if (exact.has(key) || prefixes.some((prefix) => key.startsWith(prefix))) remove.push(key);
    }
    remove.forEach((key) => localStorage.removeItem(key));
    localStorage.setItem(marker, 'done');
  } catch {
    // Sem armazenamento disponível, os módulos continuam operando localmente.
  }
}());
