(function () {
  'use strict';

  const gameId = 'cv-starfall';
  const TOP_RANK_COUNT = 20;
  const bestKey = 'cv-games-cv-starfall-best';
  const bestWaveKey = 'cv-games-cv-starfall-best-wave';
  const setupCompleteKey = 'cv-games-cv-starfall-setup-complete';
  const prismAbilityChoiceKey = 'cv-games-cv-starfall-prism-choice';
  const controlModeKey = 'cv-games-cv-starfall-control';
  const performanceModeKey = 'cv-games-cv-starfall-performance';
  const eclipseSkipVideoKey = 'cv-games-cv-starfall-eclipse-skip-video';
  const auroraDamageCounterKey = 'cv-games-cv-starfall-aurora-damage-counter';
  const legacySecretShipUnlockKey = 'cv-games-cv-starfall-secret-ships-v1';
  const secretShipUnlockPrefix = 'cv-games-cv-starfall-secret-ships-v2:';
  const secretShipUnlockMigrationKey = 'cv-games-cv-starfall-secret-ships-v1-migrated';
  const dailyBestPrefix = 'cv-games-cv-starfall-daily:';
  const championshipProgressPrefix = 'cv-games-cv-starfall-championship-v1:';
  const playerResetSeenPrefix = 'cv-games-cv-starfall-admin-reset-seen-v1:';
  const championshipStartAt = Date.parse('2026-12-01T03:00:00.000Z');
  const championshipEndAt = Date.parse('2027-01-01T03:00:00.000Z');
  const championshipRewardShipIds = Object.freeze([
    'aurora', 'training', 'aegis', 'chronos', 'tempest', 'flashblade',
    'redshift', 'eclipse', 'saurion', 'megumi', 'flamestorm'
  ]);
  const storeRouletteShipIds = Object.freeze([
    'aegis', 'chronos', 'tempest', 'flashblade',
    'redshift', 'eclipse', 'saurion', 'saurion-primal', 'megumi', 'flamestorm', 'vulture'
  ]);
  const legacySpecialStoreShipIds = Object.freeze(['redshift', 'eclipse', 'saurion', 'saurion-primal', 'megumi', 'flamestorm', 'vulture']);
  const persistedStoreUnlockShipIds = Object.freeze([...storeRouletteShipIds, ...legacySpecialStoreShipIds]);
  const campaignShipUnlockIds = Object.freeze([...new Set([...championshipRewardShipIds, ...legacySpecialStoreShipIds])]);
  const storeShipMeta = Object.freeze({
    aegis:{model:'CV–07',rarity:'LENDÁRIA',className:'legendary',accent:'#ffc735'},
    chronos:{model:'CV–12',rarity:'ÉPICA',className:'epic',accent:'#d456ff'},
    tempest:{model:'CV–15',rarity:'ÉPICA',className:'epic',accent:'#9b62ff'},
    flashblade:{model:'CV–18',rarity:'RARA',className:'rare',accent:'#53f2ff'},
    redshift:{model:'CV–19',rarity:'LENDÁRIA',className:'legendary',accent:'#d83a2e'},
    eclipse:{model:'CV–20',rarity:'LENDÁRIA',className:'legendary',accent:'#a879ff'},
    saurion:{model:'CV–21',rarity:'ÉPICA',className:'epic',accent:'#f28a28'},
    'saurion-primal':{model:'CV–22',rarity:'ÉPICA',className:'epic',accent:'#55df35'},
    megumi:{model:'CV–23',rarity:'LENDÁRIA',className:'legendary',accent:'#a99acb'},
    flamestorm:{model:'CV–24',rarity:'LENDÁRIA',className:'legendary',accent:'#ff302e'},
    vulture:{model:'CV–25',rarity:'ÉPICA',className:'epic',accent:'#ff7133'}
  });
  const inGameShipVisualScales = Object.freeze({ aegis:1.25, chronos:1.25, tempest:1.25, flashblade:1.25, redshift:1.25, saurion:1.15, flamestorm:.98 });
  const achievementStoragePrefix = 'cv-games-cv-starfall-achievements:';
  const nicknameSettingsPrefix = 'cv-games-cv-starfall-settings-v1:';
  const missionCheckpointPrefix = 'cv-games-cv-starfall-checkpoint-v1:';
  const nicknameRankBestWavePrefix = 'cv-games-cv-starfall-rank-best-wave:';
  const nicknameCompletedWavePrefix = 'cv-games-cv-starfall-completed-wave:';
  const nicknameSettingsMigrationKey = 'cv-games-cv-starfall-settings-migrated-v2';
  const defaultDamageCounterPosition = Object.freeze({ x: .89, y: .53 });
  const defaultNicknameSettings = Object.freeze({ damageCounterEnabled: true, eclipseSkipVideo: false, selectedShip: '', unlockedSecretShips: [], unlockedStoreShips: [] });
  const mahoragaFormWaveLimit = 10;
  const mahoragaFormCooldownDuration = 45;
  const favoritesKey = 'cv-games-favorites';
  const eclipseSprite = new Image();
  eclipseSprite.src = new URL('eclipse-ship.png', document.baseURI).href;
  const auroraShipSprite = new Image();
  auroraShipSprite.src = new URL('aurora-ship.png', document.baseURI).href;
  const showcaseShipSpriteFiles = Object.freeze({
    saurion:'tigrum-ship.png', chronos:'chronos-ship.png', aegis:'aegis-ship.png',
    tempest:'tempest-ship.png', flashblade:'flashblade-ship.png', redshift:'bastiao-rubro-ship.png',
    eclipse:'eclipse-ship.png', 'saurion-primal':'saurion-frame-1.png', megumi:'umbra-ship.png',
    flamestorm:'flamestorm-icon.png', vulture:'vulture-hangar-selection.png'
  });
  const rankShipSpriteFiles = Object.freeze({
    aurora:'aurora-ship.png', training:'ferrum-ship.png', ...showcaseShipSpriteFiles, vulture:'vulture-ship.png'
  });
  const showcaseShipSprites = Object.fromEntries(Object.entries(showcaseShipSpriteFiles).map(([id, file]) => {
    const image = new Image();
    image.addEventListener('load', () => { if (state.mode !== 'playing') draw(performance.now()); });
    image.src = new URL(file, document.baseURI).href;
    return [id, image];
  }));
  const ferrumShipSprite = new Image();
  ferrumShipSprite.src = new URL('ferrum-ship.png?v=2', document.baseURI).href;
  const ferrumArmoredSprite = new Image();
  ferrumArmoredSprite.src = new URL('ferrum-armored.png', document.baseURI).href;
  const FERRUM_PLATE_DAMAGE = 16;
  const FERRUM_MAX_PRESSURE = 4 * FERRUM_PLATE_DAMAGE;
  const FERRUM_RAM_USES = 5;
  const FERRUM_E_USES = 3;
  const FERRUM_HIT_PRESSURE = 2;
  const vultureShipSprite = new Image();
  vultureShipSprite.src = new URL('vulture-ship.png', document.baseURI).href;
  const vultureEvolutionSprite = new Image();
  vultureEvolutionSprite.src = new URL('vulture-evolution.png', document.baseURI).href;
  const vultureScrapSprites = Array.from({ length:5 }, (_, index) => {
    const image = new Image();
    image.src = new URL('vulture-scrap-' + (index + 1) + '.png', document.baseURI).href;
    return image;
  });
  const umbraShipSprite = new Image();
  umbraShipSprite.src = new URL('umbra-ship.png', document.baseURI).href;
  const mahoragaShipSprite = new Image();
  mahoragaShipSprite.src = new URL('mahoraga-ship.png', document.baseURI).href;
  const mahoragaAdaptationAudio = new Audio(new URL('mahoraga-adapting.mp3', document.baseURI).href);
  mahoragaAdaptationAudio.preload = 'auto';
  mahoragaAdaptationAudio.volume = .72;
  const mahoragaAdaptationIcon = new Image();
  mahoragaAdaptationIcon.src = new URL('mahoraga-adaptation-icon.png', document.baseURI).href;
  mahoragaAdaptationIcon.className = 'starfall-adaptation-skill-icon';
  mahoragaAdaptationIcon.alt = '';
  const mahoragaMaxRevealFiles = Array.from({ length:5 }, (_, index) => 'mahoraga-max-' + (index + 1) + '.png');
  const flameStormMenuSprite = new Image();
  flameStormMenuSprite.src = new URL('flamestorm-icon.png', document.baseURI).href;
  const flameStormNormalSprite = new Image();
  flameStormNormalSprite.src = new URL('flamestorm-ship-normal.jpeg', document.baseURI).href;
  const flameStormBlazedSprite = new Image();
  flameStormBlazedSprite.src = new URL('flamestorm-ship-blazed.jpeg', document.baseURI).href;
  const flameStormVortexSprite = new Image();
  flameStormVortexSprite.src = new URL('flamestorm-vortex-active.png', document.baseURI).href;
  const flameStormVortexIcon = '⟳';
  const flameStormBoostIcon = '➤';
  const flameStormDashFrames = [new Image(), new Image()];
  flameStormDashFrames[0].src = new URL('flamestorm-e-frame-1.png', document.baseURI).href;
  flameStormDashFrames[1].src = new URL('flamestorm-e-frame-2.png', document.baseURI).href;
  const tigrumRaptorSprite = new Image();
  tigrumRaptorSprite.src = new URL('tigrum-q-roar.png', document.baseURI).href;
  const saurionShipFrames = Array.from({ length: 6 }, (_, index) => {
    const frame = new Image();
    frame.src = new URL('saurion-frame-' + (index + 1) + '.png', document.baseURI).href;
    return frame;
  });
  const saurionBiteSprite = new Image();
  saurionBiteSprite.src = new URL('saurion-bite-frames.png', document.baseURI).href;
  const saurionDinoSprites = Object.fromEntries([
    ['spinosaurus', 'dino-spinosaurus.png'], ['triceratops', 'dino-triceratops.png'],
    ['titanosaur', 'dino-sauropod.png'], ['tyrannosaurus', 'dino-tyrannosaurus.png'],
    ['carnotaurus', 'dino-carnotaurus.png'], ['ankylosaurus', 'dino-ankylosaurus.png'],
    ['therizinosaurus', 'dino-therizinosaurus.png'], ['parasaurolophus', 'dino-parasaurolophus.png']
  ].map(([id, path]) => { const image = new Image(); image.src = new URL(path, document.baseURI).href; return [id, image]; }));
  const eclipseShrineSprite = new Image();
  eclipseShrineSprite.src = new URL('eclipse-shrine.png', document.baseURI).href;
  const eclipseDomainVideoUrl = new URL('media/video começo esnpnação de dominio.mp4', document.baseURI).href;
  const eclipseDomainMusicUrl = new URL('audio/audio music apara fundo depois que video acabar.m4a', document.baseURI).href;
  const canvas = document.querySelector('[data-game-canvas]');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  const $ = (selector) => document.querySelector(selector);
  const ui = {
    ferrumMeter: $('[data-ferrum-meter]'), ferrumPlates: document.querySelectorAll('[data-ferrum-plate]'),
    ferrumReadout: $('[data-ferrum-readout]'), ferrumUlt: $('[data-ferrum-ult]'),
    stage: $('[data-stage]'), overlay: $('[data-main-overlay]'), title: $('[data-overlay-title]'), copy: $('[data-overlay-copy]'), hubHome: $('[data-hub-home]'), hubPaused: $('[data-hub-paused]'), hubShipVisual: $('[data-hub-ship-visual]'), hubAudioSlot: $('[data-hub-audio-slot]'), controls: $('.starfall-controls'), start: $('[data-start]'), missionSetupModal: $('[data-mission-setup]'), exitModal: $('[data-exit-confirmation]'), stop: $('[data-stop-mission]'), audio: $('[data-game-audio]'), eclipseCutscene: $('[data-eclipse-cutscene]'), eclipseVideo: $('[data-eclipse-video]'), megumiCutscene: $('[data-megumi-cutscene]'),
    wave: $('[data-wave]'), score: $('[data-score]'), lives: $('[data-lives]'), shields: $('[data-shields]'), healthFill: $('[data-health-fill]'), best: $('[data-best]'), overlayBest: $('[data-overlay-best]'),
    zone: $('[data-zone]'), timer: $('[data-timer]'), upgrade: $('[data-upgrade]'), upgradeOptions: $('[data-upgrade-options]'), pause: $('[data-pause]'), pauseIcon: $('[data-pause-icon]'), pauseLabel: $('[data-pause-label]'), abilityWrap: $('.starfall-primary-ability-wrap'), ability: $('[data-ability]'), abilityCooldown: $('[data-ability-cooldown]'), eclipseQWrap: $('[data-eclipse-q-wrap]'), eclipseQ: $('[data-eclipse-q]'), eclipseQCooldown: $('[data-eclipse-q-cooldown]'), vultureUlt: $('[data-vulture-ult]'), auroraUlt: $('[data-aurora-ult]'), auroraUltMeter: $('[data-aurora-ult-meter]'), auroraUltCount: $('[data-aurora-ult-count]'), auroraUltSegments: Array.from(document.querySelectorAll('[data-aurora-ult-segment]')), panel: $('[data-fullscreen-root]'), hud: $('.starfall-hud'), status: $('[data-status]'), toast: $('[data-toast]'), favorite: $('[data-game-favorite]'),
    skinPicker: $('[data-skin-picker]'), equippedShip: $('[data-equipped-ship]'), secretUnlockDialog: $('[data-secret-unlock-dialog]'), secretUnlockForm: $('[data-secret-unlock-form]'), secretUnlockInput: $('[data-secret-unlock-input]'), secretUnlockError: $('[data-secret-unlock-error]'), eclipseSkipOptions: Array.from(document.querySelectorAll('[data-eclipse-skip-option]')), eclipseSkipCheckboxes: Array.from(document.querySelectorAll('[data-eclipse-skip-video]')),
    shipModal: $('[data-ship-modal]'), shipDetailsDialog: $('[data-ship-details-dialog]'), shipDetailsKicker: $('[data-ship-details-kicker]'), shipDetailsTitle: $('[data-ship-details-title]'), shipDetailsSummary: $('[data-ship-details-summary]'), shipDetailsList: $('[data-ship-details-list]'), shipDetailsCooldowns: $('[data-ship-details-cooldowns]'), shipDetailsArt: $('[data-ship-details-art]'), saurionDinosOpen: $('[data-saurion-dinos-open]'), saurionDinoCatalog: $('[data-saurion-dino-catalog]'), saurionDinoList: $('[data-saurion-dino-list]'), saurionDinoInfo: $('[data-saurion-dino-info]'), saurionDinoName: $('[data-saurion-dino-name]'), saurionDinoRole: $('[data-saurion-dino-role]'), saurionDinoDescription: $('[data-saurion-dino-description]'), settingsModal: $('[data-settings-modal]'),
    damageCounterOptions: $('[data-damage-counter-option]'), damageCounterCheckbox: $('[data-damage-counter]'), editDamageCounter: $('[data-edit-damage-counter]'), damageCounterEditor: $('[data-damage-counter-editor]'), saveDamageCounter: $('[data-save-damage-counter]'), cancelDamageCounter: $('[data-cancel-damage-counter]'), fireToggle: $('[data-fire-toggle]'), saurionCommand: $('[data-saurion-command]'), saurionSummonPicker: $('[data-saurion-summon-picker]'), saurionSummonPickerSkill: $('[data-saurion-picker-skill]'), settingsSyncStatus: $('[data-settings-sync-status]'), performanceModeButtons: Array.from(document.querySelectorAll('[data-performance-mode]')), mahoragaAwakening: $('[data-mahoraga-awakening]'), mahoragaAwakeningType: $('[data-mahoraga-awakening-type]'), mahoragaAwakeningBuff: $('[data-mahoraga-awakening-buff]'), mahoragaReadout: $('[data-mahoraga-readout]'), mahoragaMaxReveal: $('[data-mahoraga-max-reveal]'), mahoragaMaxRevealImage: $('[data-mahoraga-max-reveal-image]'), mahoragaMaxRevealLabel: $('[data-mahoraga-max-reveal-label]'), megumiFormTimer: $('[data-megumi-form-timer]'), mahoragaReturn: $('[data-mahoraga-return]'),
    deviceTypeIndicators: [], adminTools: null, adminClearWave: null, adminToggleBuffs: null, adminToggleCooldown: null, achievementsModal: $('[data-achievements-modal]'), achievementsList: $('[data-achievements-list]'), achievementsCount: $('[data-achievement-count]'), dailyStart: $('[data-start-daily]'), dailyRecord: $('[data-daily-record]'),
    dailySummaryModal: $('[data-daily-summary-modal]'), dailySummaryStart: $('[data-start-daily-again]'), dailySummaryDate: $('[data-daily-summary-date]'), dailySummaryResult: $('[data-daily-summary-result]'), dailySummaryRecord: $('[data-daily-summary-record]'), dailySummaryDetails: $('[data-daily-summary-details]'), runSummary: $('[data-run-summary]'), joystick: $('[data-joystick]'), joystickNub: $('[data-joystick-nub]'), controlHint: $('[data-control-hint]'),
    rankList: $('[data-rank-list]'), rankStatus: $('[data-rank-status]'), rankAdminPanel: $('[data-rank-admin]'), rankAdminReset: $('[data-rank-reset]'), rankAdminStatus: $('[data-rank-admin-status]'), rankDialog: $('[data-rank-dialog]'), rankDialogTitle: $('[data-rank-dialog-title]'), rankDialogKicker: $('[data-rank-dialog-kicker]'), rankDialogSummary: $('[data-rank-dialog-summary]'), rankDetailOverview: $('[data-rank-detail-overview]'), rankDetailSections: $('[data-rank-detail-sections]'), authorizedPilots: $('[data-authorized-pilots]'), authorizedPilotList: $('[data-authorized-pilot-list]'), copyAuthorizedPilots: $('[data-copy-authorized-pilots]'), authorizedPilotsStatus: $('[data-authorized-pilots-status]'), vultureScrapHud: $('[data-vulture-scrap-hud]'), vultureScrapCount: $('[data-vulture-scrap-count]'), vultureScrapFill: $('[data-vulture-scrap-fill]'), vultureScrapLabel: $('[data-vulture-scrap-label]'), vultureChargeMeter: $('[data-vulture-charge-meter]'), vultureChargeLabel: $('[data-vulture-charge-label]')
  };
  ui.pauseMenu = $('[data-pause-menu]');
  let rankAdminSessionActive = false;
  let rankAdminBusy = false;
  let latestLeaderboardRows = [];
  let rankAtMissionStart = null;
  let lastRunCanShowRank = false;
  let pendingSaurionSummonKey = '';
  ui.prismWheel = $('[data-prism-wheel]');
  ui.prismRankNotice = $('[data-prism-rank-notice]');
  ui.checkpointModal = $('[data-checkpoint-modal]');
  ui.checkpointSummary = $('[data-checkpoint-summary]');
  ui.runResultModal = $('[data-run-result-modal]');
  ui.runResultTitle = $('[data-run-result-title]');
  ui.runResultStatus = $('[data-run-result-status]');
  ui.runResultCopy = $('[data-run-result-copy]');
  ui.runResultStats = $('[data-run-result-stats]');
  ui.rankRiseModal = $('[data-rank-rise-modal]');
  ui.rankRiseShip = $('[data-rank-rise-ship]');
  ui.rankRiseTitle = $('[data-rank-rise-title]');
  ui.rankRiseCopy = $('[data-rank-rise-copy]');
  ui.rankRiseChange = $('[data-rank-rise-change]');
  ui.rankRiseContinue = $('[data-close-rank-rise]');
  ui.playerIdentityModal = $('[data-player-identity-modal]');
  ui.playerIdentityContinue = $('[data-player-continue]');
  ui.playerIdentityLogin = $('[data-player-login]');
  ui.prismAbilityList = $('[data-prism-ability-list]');
  ui.prismWheelStatus = $('[data-prism-wheel-status]');
  ui.prismSelectWrap = $('[data-prism-select-wrap]');
  ui.prismSelect = $('[data-prism-select]');
  const championshipUi = {
    modal: $('[data-championship-modal]'), open: $('[data-start-daily]'), close: $('[data-close-championship]'),
    status: $('[data-championship-status]'), countdown: $('[data-championship-countdown]'), missions: $('[data-championship-missions]'),
    coins: $('[data-championship-coins]'), resetCountdown: $('[data-daily-reset-countdown]'), progressCount: $('[data-championship-progress-count]'), progressBar: $('[data-championship-progress-bar]'),
    bonus: $('[data-championship-bonus]'), start: $('[data-start-championship-run]'), spin: $('[data-spin-championship]'), spinBundle: $('[data-spin-championship-bundle]'),
    wheel: $('[data-championship-wheel]'), prizeArt: $('[data-championship-prize-art]'), prizeName: $('[data-championship-prize-name]'), prizeDetail: $('[data-championship-prize-detail]'), prizeRarity: $('[data-championship-prize-rarity]'), result: $('[data-championship-result]'),
    rank: $('[data-championship-rank]'), sync: $('[data-championship-sync]'), classicDaily: $('[data-start-classic-daily]'),
    completeBanner: $('[data-daily-complete]'), dailyProgress: $('[data-daily-progress]'), dailyProgressTitle: $('[data-daily-progress-title]'), dailyProgressCopy: $('[data-daily-progress-copy]'),
    dailyProgressFill: $('[data-daily-progress-fill]'), dailyRewardTotal: $('[data-daily-reward-total]'), dailyMissionTotal: $('[data-daily-mission-total]'), dailyRewardCopy: $('[data-daily-reward-copy]'), dailyLoginButton: $('[data-claim-daily-login]'), dailyLoginStatus: $('[data-daily-login-status]')
  };
  const skins = [
    { id: 'aurora', name: 'Aurora', color: '#7df7e8', accent: '#bffff5', ability: 'Explosão Nova', abilityShort: 'NOVA', cooldown: 22, cooldownQ: 24, shape: 'classic', description: 'E libera uma Explosão Nova mais ampla e poderosa. Q conecta até dez alvos por até nove segundos. Acertos efetivos de Q e E carregam seis segmentos; com a barra cheia, G ativa a Coroa da Hipernova por 8 segundos, ligando todos os inimigos à constelação.' },
    { id: 'training', name: 'Ferrum', color: '#aeb5c0', accent: '#282d36', ability: '', abilityShort: '', cooldown: 0, cooldownQ: 0, shape: 'training', noAbilities: true, description: 'Quatro placas ativam a forma do Aríete: cinco investidas Q e três Contrachoques E, sem recarga por tempo. Move-se 10% mais devagar e recebe metade do dano.' },
    { id: 'aegis', name: 'Aegis', color: '#72bdff', accent: '#c9eaff', ability: 'Barreira Aegis', abilityShort: 'BARREIRA', cooldown: 30, cooldownQ: 36, shape: 'shield', unlockWave: 10, description: 'E concede uma carga temporária de escudo por 9 segundos. Q invoca até quatro Órbitas Sentinelas: cada fragmento intercepta um tiro e o converte em projétil teleguiado; os fragmentos intactos são lançados contra inimigos ao final.' },
    { id: 'chronos', name: 'Chronos', color: '#c897ff', accent: '#efd5ff', ability: 'Dobra Temporal', abilityShort: 'TEMPO', cooldown: 22, cooldownQ: 24, shape: 'ring', unlockWave: 20, description: 'E desacelera fortemente inimigos e projéteis por mais tempo. Q cria Ecos do Futuro que repetem os disparos após curto atraso, com dano aumentado.' },
    { id: 'tempest', name: 'Tempestade', color: '#87aaff', accent: '#d5dcff', ability: 'Poço Negro', abilityShort: 'POÇO NEGRO', cooldown: 30, cooldownQ: 24, shape: 'wing', unlockWave: 30, description: 'E dispara um Poço Negro maior e duradouro que puxa inimigos e causa dano repetido. Q libera a Maré Reversa, que causa dano, empurra inimigos e desvia tiros próximos; começa com quatro cargas, ampliáveis até seis. As cargas só recarregam juntas depois que todas forem usadas.' },
    { id: 'flashblade', name: 'Flashblade', color: '#ffc86e', accent: '#fff0b4', ability: 'Corte Flash', abilityShort: 'CORTE', cooldown: 22, cooldownQ: 24, shape: 'blade', unlockWave: 40, description: 'E lança uma lâmina veloz que persegue alvos, ricocheteia e causa dano aumentado. Q acelera a nave em 2,6× e deixa rastros cortantes por até nove segundos.' },
    { id: 'redshift', name: 'Bastião Rubro', color: '#d83a2e', accent: '#ffd06a', ability: 'Escudo de Retorno', abilityShort: 'RETORNO', cooldown: 30, cooldownQ: 28, shape: 'reflector', secret: true, allowedProfiles: ['poder'], description: 'E reflete projéteis. Q cria um Perímetro de Cerco móvel por 6 segundos; inimigos que cruzam os feixes recebem dano.' },
    { id: 'eclipse', name: 'Eclipse', color: '#a879ff', accent: '#e8dcff', ability: 'Expansão de Domínio', abilityShort: 'DOMÍNIO', cooldown: 30, shape: 'eclipse', secret: true, allowedProfiles: ['poder'], description: 'E: abre o Santuário Malevolente com cortes por 10 segundos. Q: Paradoxo Absoluto distorce o espaço, desacelera e interrompe inimigos próximos; ao colapsar, sentencia os alvos conforme o tempo que ficaram presos.' },
    { id: 'saurion', name: 'Tigrum', color: '#f28a28', accent: '#ffd18a', ability: 'Rugido de Garras', abilityShort: 'RUGIDO', cooldown: 28, cooldownQ: 32, shape: 'dino', secret: true, allowedProfiles: ['poder'], description: 'E: duas cargas de Rugido atordoam uma grande área e soltam garras fortalecidas com mais frequência. Q dispara três investidas de energia com forma de tigre; melhorias acrescentam investidas e reduzem a recarga de 32s até 24s.' },
    { id: 'saurion-primal', name: 'Saurion', color: '#55df35', accent: '#c6ff6b', ability: 'Chamado Primal', abilityShort: 'CHAMADO', cooldown: 9, cooldownQ: 9, shape: 'saurion-primal', secret: true, profileRestricted: true, allowedProfiles: ['poder'], description: 'Nave especial verde. Q e E invocam ou trocam dinossauros; há 9 segundos de intervalo compartilhado entre invocações. É possível manter até dois aliados diferentes em campo, um por habilidade; espécies repetidas não podem ocupar os dois espaços. Cada dinossauro permanece por 18 segundos e depois entra em recarga própria.' },
    { id: 'prisma', name: 'Prisma Real', color: '#59e9f2', accent: '#ffe29a', ability: 'Núcleo Prisma', abilityShort: 'PRISMA', cooldown: 28, cooldownQ: 28, shape: 'prism', secret: true, description: 'Nave secreta do CV STARFALL. Configure uma habilidade para E e outra para Q no Arquivo de Ecos, aberto pela tecla G. Esta nave não envia resultados ao placar.' },
    { id: 'mahoraga', name: 'Mahoraga', color: '#c9d0cf', accent: '#e4c477', ability: 'Adaptação Divina', abilityShort: 'ADAPTAÇÃO', cooldown: 3, cooldownQ: 12, shape: 'mahoraga', hiddenFromHangar: true, description: 'Forma interna da Umbra. E reduz 89% do dano por 3 segundos e recarrega por 3 segundos após o escudo terminar. Adapta-se a cada tipo de ataque após 3 impactos e mantém as resistências por até 10 ondas: até 70% normalmente e 80% na adaptação especial da roda.' },
    { id: 'megumi', name: 'Umbra', color: '#373448', accent: '#a99acb', ability: 'Ritual Umbral', abilityShort: 'UMBRAL', cooldown: 20, cooldownQ: 45, shape: 'megumi', secret: true, allowedProfiles: ['poder'], description: 'Nave secreta. E sorteia uma técnica sombria: Fuga dos Coelhos, Ocultação nas Sombras ou explosão elétrica de Nue. O ícone mostra a variação; a recarga do E cai de 20 para 15 segundos com cinco melhorias. Q invoca o Guardião com a cutscene; a forma Mahoraga dura dez ondas completas e, ao terminar, entra em recarga de 45 segundos.' },
    { id: 'flamestorm', name: 'Flame Storm', color: '#ff302e', accent: '#ffd0cb', ability: 'Propulsão Infernal', abilityShort: 'PROPULSÃO', cooldown: 18, cooldownQ: 24, shape: 'flamestorm', secret: true, profileRestricted: true, allowedProfiles: ['poder'], description: 'Nave especial. E: avança por 5 segundos com impulso flamejante e fica intangível, rebate nas paredes e aceita correções de direção; os dois quadros de fogo ocupam o lugar da nave e o rastro fere inimigos. A recarga do E cai de 18 para 15 segundos com três Condensadores. Q: cria um vórtice carmesim por 5 segundos, puxa inimigos e absorve tiros próximos após atraí-los; a nave fica invulnerável durante o vórtice e por 0,7s após ele terminar.' },
    { id: 'vulture', name: 'Vulture', color: '#ff7133', accent: '#ffbd67', ability: 'Dobra Espacial', abilityShort: 'DOBRA', cooldown: 24, cooldownQ: 24, shape: 'vulture', secret: true, allowedProfiles: ['poder'], description: 'Os tiros automáticos mantêm o ritmo normal enquanto a energia carrega. Ao usar Q, o míssil soma a carga acumulada e recebe dano adicional proporcional às sucatas; com 8 sucatas, Q consome as 8 e lança um míssil mais forte. Segure Q para absorver 3 sucatas e recuperar 1 escudo. E mantém três dobras. G gasta 8 sucatas: a forma ascendente dura 10s com Q carregado e E ampliado; depois, o campo final segura os inimigos por 6s antes da explosão.' }
  ];
  const secondaryAbilityNames = Object.freeze({ training:'Investida Ferrum', aurora:'Elo Estelar', aegis:'Órbitas Sentinelas', chronos:'Ecos do Futuro', tempest:'Maré Reversa', flashblade:'Rastro de Ruptura', redshift:'Perímetro de Cerco', eclipse:'Paradoxo Absoluto', saurion:'Investida do Tigre', 'saurion-primal':'Arsenal Jurássico', prisma:'Dobra de Horizonte', mahoraga:'Espada da Exterminação', megumi:'Ritual do Guardião', flamestorm:'Vórtice Carmesim', vulture:'Míssil gravitacional / Absorção' });
  const megumiTechniques = Object.freeze({
    rabbits:{ id:'rabbits', name:'Fuga dos Coelhos', short:'COELHOS', icon:'🐇', description:'Cinco shikigami-armadilha se espalham, atiram e atraem inimigos.' },
    shadow:{ id:'shadow', name:'Ocultação nas Sombras', short:'SOMBRA', icon:'◑', description:'Fica invisível, dispara projéteis sombrios, atravessa as bordas e recolhe recursos.' },
    nue:{ id:'nue', name:'Nue · Explosão Elétrica', short:'NUE', icon:'⚡', description:'Invoca uma descarga elétrica que explode em área e atinge inimigos próximos.' }
  });
  let megumiCutsceneTimer = 0;
  const shipAbilityDetails = Object.freeze({
    aurora: { e:'Explosão Nova · causa dano em uma área ao redor da nave. Um acerto efetivo carrega um segmento do G; durante a Coroa da Hipernova, E converge as estrelas restantes na área atingida para a finalização. Com carga parcial do G, toque E duas vezes rapidamente: a segunda ativação consome as cargas, empurra os inimigos e redireciona tiros próximos em direções aleatórias; essa variação não causa dano direto. Recarga: 22s.', q:'Elo Estelar · conecta até dez alvos por 7s e pulsa a cada 0,78s. Contra um chefe sozinho, concentra os pulsos nele. Cada vida perdida pela Aurora durante o Elo causa 2 de dano a cada alvo conectado. Melhorias prolongam a duração até 9s, elevam o dano dos pulsos até 3 e reduzem a recarga de 24s para 18s. Acertos efetivos carregam o G; durante a ult, o Elo guia os disparos das estrelas pelos alvos conectados.' },
    aegis: { e:'A Barreira Aegis concede uma carga temporária de escudo por 9 segundos. A recarga vai de 30s a 27s com melhorias.', q:'Três sentinelas orbitam por 5 segundos. Cada uma intercepta um tiro comum e o converte em um disparo teleguiado; as restantes atacam ao final. O Q não concede invulnerabilidade contínua. Melhorias chegam a 6s, quatro sentinelas e dano 5; a recarga cai de 36s para 33s.' },
    chronos: { e:'A Dobra Temporal desacelera fortemente inimigos e projéteis em toda a arena por 7,2 segundos, criando espaço para atacar e esquivar.', q:'Ecos repetem os disparos da nave após 0,30s. Melhorias aumentam a duração de 6s para 8s e o dano dos ecos de 70% para 85%; a recarga cai de 24s para 18s.' },
    tempest: { e:'O Poço Negro é disparado na direção da nave e curva suavemente conforme ela se move. A singularidade puxa inimigos por 7 segundos e causa dano periódico reduzido; melhorias prolongam a duração até 10s.', q:'A Maré Reversa afasta inimigos, causa mais dano, desvia tiros comuns em 40% das vezes e redireciona alguns contra os adversários. Também protege a nave por um instante. Começa com quatro cargas, pode chegar a seis; ao gastar todas, recupera o conjunto após 24s, ou 18s com melhorias.' },
    flashblade: { e:'O Corte Flash persegue alvos e ricocheteia. Dano e tempo ativo foram ajustados para limitar acertos repetidos; recarga de 22 segundos.', q:'A nave acelera em 2,6× por 6 segundos e deixa barreiras de luz no trajeto. Cada rastro dura até 9s, fere e desvia inimigos e destrói tiros que o atingem; melhorias reforçam o dano.' },
    redshift: { e:'O Escudo de Retorno reflete projéteis que atingem a nave durante a proteção. Melhorias aumentam duração e dano e reduzem a recarga.', q:'O Perímetro de Cerco acompanha a nave com feixes cortantes. Inimigos que cruzam as linhas recebem dano. Melhorias ampliam a duração de 6s para 8s e podem reduzir a recarga de 28s para 22s.' },
    eclipse: { e:'A Expansão de Domínio inicia com uma abertura cinematográfica e transforma a arena em um santuário. Os cortes cobrem a área por 10 segundos; a nave fica invulnerável durante o efeito e por alguns segundos ao final. Se for ativado durante o Paradoxo, os cortes são reforçados por 3 segundos nos inimigos atingidos pelo Q: +15% contra inimigos comuns e +8% contra chefes. O Q continua ativo normalmente.', q:'Paradoxo Absoluto abre uma distorção espacial que cobre a arena inteira. Inimigos em toda a tela ficam cada vez mais lentos e sofrem pulsos que interrompem movimento e ataques por breves instantes. Quando o campo colapsa, todos os alvos marcados recebem uma Sentença: o dano aumenta conforme o tempo que cada um permaneceu na distorção. Se usar E antes do fim, o Santuário fortalece os cortes por 3 segundos nos alvos atingidos pelo Q sem encerrar o campo; ele continua e aplica a Sentença no fim normal. Melhorias ampliam ainda mais o alcance e a duração, reforçam a supressão e o golpe final, ou reduzem a recarga.' },
    saurion: { e:'O Rugido de Garras tem duas cargas. Atinge uma área maior, atordoa por mais tempo e marca os inimigos; garras mais fortes atingem com maior frequência.', q:'Dispara três investidas de energia com forma de tigre. Elas perseguem inimigos, priorizam alvos marcados e causam dano extra. Melhorias acrescentam duas investidas e reduzem o intervalo de cada carga de 32s até 24s.' },
    prisma: { e:'O Núcleo Prisma concentra luz diante da nave e libera uma onda de impacto. Inimigos próximos recebem dano e são afastados; chefes resistem parcialmente ao empurrão. Melhorias ampliam o raio, o dano e reduzem a recarga. Você também pode escolher outra habilidade no Arquivo de Ecos.', q:'A Dobra de Horizonte grava a posição da nave por 4 segundos. Ative novamente para retornar ao ponto marcado, ganhar proteção breve e liberar uma onda de chegada que causa dano e desorganiza inimigos próximos. Melhorias ampliam a janela até 6 segundos e fortalecem a onda. O espaço Q também pode receber outra habilidade escolhida.' },
    mahoraga: { e:'Adaptação Divina · reduz 89% do dano por 3s e recarrega por 3s após o escudo terminar. Cada impacto preenche a roda; 3 ataques iguais ativam resistência de até 70% por até 10 ondas. A roda completa concede adaptação especial de até 80%. Repetir uma adaptação máxima mantém o efeito, mas não zera a recarga do E.', q:'Espada da Exterminação · envia um talho curvo que atravessa a arena em uma faixa, destrói os tiros que cruza e atinge até oito inimigos. Causa 20 de dano no primeiro alvo e 10 nos seguintes, com dano reduzido contra chefes; as marcas ampliam em 10% o próximo golpe. Recarga de 12s.' },
    megumi: { e:'A cada uso, a nave sorteia uma técnica: Fuga dos Coelhos cria cinco iscas armadas que atraem inimigos; Ocultação nas Sombras deixa você invisível, permite atravessar as bordas, mantém seus tiros sombrios e deixa você recolher recursos; Nue libera uma explosão elétrica em área. O ícone mostra a próxima técnica. Recarga de 20 segundos, reduzida até 15 segundos com cinco melhorias.', q:'Invoca o Guardião com uma cutscene sombria. Depois do ritual, a forma Mahoraga dura dez ondas completas e concede uma vida extra. Ao retornar à Umbra, inicia uma recarga de 45 segundos antes de poder invocar novamente.' },
    flamestorm: { e:'Propulsão Infernal · avanço flamejante e intangível por 5 segundos, com ricochetes e controle de direção. O tempo de intangibilidade permanece inalterado. Recarga de 18s, reduzida até 15s.', q:'Vórtice Carmesim · dura 5 segundos, puxa inimigos e absorve tiros próximos após 0,52s. A nave mantém os 5,7 segundos de invulnerabilidade já existentes. O Núcleo Carmesim amplia levemente raio e dano. Recarga de 24s, reduzida até 18s.' },
    'saurion-primal': { e:'Chamado Primal · escolha uma espécie ou peça um sorteio. Q e E compartilham um intervalo de 9s, cada espécie recarrega por 18–28s depois que sai de campo, e o Anquilossauro só pode recuperar escudo a cada 28s.', q:'Arsenal Jurássico · escolha uma espécie ou peça um sorteio. Só pode haver dois dinossauros diferentes em campo; a espécie ativa no outro espaço fica bloqueada.' },
    vulture: { e:'Dobra Espacial · tem 3 cargas; cada uso teleporta na direção do movimento, deixa a nave camuflada por 2s e faz inimigos perderem o alvo e pararem de atirar. As cargas voltam juntas em 22–24s. Na forma ascendente, o alcance aumenta 1,8× e atravessar inimigos causa 24 de dano (15 em chefes), com atordoamento breve.', q:'Míssil Gravitacional · os tiros automáticos continuam normais. A energia do canhão se carrega até 100% em 3s e se soma ao dano do Q. Toque Q uma vez para disparar com a energia guardada; toque duas vezes em até 0,75s para somar a energia do primeiro disparo e consumir toda a sucata disponível, ganhando 2,5 de dano por peça (até +20). Com 8 sucatas e a contagem ativa, um toque lança o míssil carregado e consome as 8. Segure Q por meio segundo para absorver 3 sucatas e recuperar 1 escudo, se houver espaço; recarga da absorção: 3,2s.' }
  });
  const SAURION_SUMMON_SWAP_COOLDOWN = 9;
  const SAURION_ANKYL_SHIELD_COOLDOWN = 28;
  const SAURION_PLAYER_BUFF_COOLDOWN = 18;
  const SAURION_REX_RAGE_COOLDOWN = 24;
  const saurionCreatures = Object.freeze([
    { id:'spinosaurus', name:'Espinossauro', role:'controle e caça', radius:30, visualScale:5, duration:18, summonCooldown:20, attack:2, kind:'spino' },
    { id:'triceratops', name:'Tricerátops', role:'aríete blindado e provocação', radius:39, visualScale:5.8, duration:18, summonCooldown:24, attack:2, kind:'trike', damageReduction:.25 },
    { id:'titanosaur', name:'Titanossauro', role:'suporte e ondas sísmicas', radius:39, visualScale:8.5, duration:18, summonCooldown:28, attack:6, kind:'titan' },
    { id:'tyrannosaurus', name:'Tiranossauro Rex', role:'dano focado e fúria', radius:34, visualScale:5.25, duration:18, summonCooldown:24, attack:1.5, kind:'rex' },
    { id:'carnotaurus', name:'Carnotauro', role:'perseguição e investida', radius:29, visualScale:4.55, duration:18, summonCooldown:20, attack:.5, kind:'carno' },
    { id:'ankylosaurus', name:'Anquilossauro', role:'defesa e impacto', radius:33, visualScale:4.95, duration:18, summonCooldown:28, attack:2.8, kind:'ankyl' },
    { id:'therizinosaurus', name:'Terizinossauro', role:'garras em área', radius:30, visualScale:4.8, duration:18, summonCooldown:20, attack:2.2, kind:'theri' },
    { id:'parasaurolophus', name:'Parassaurolofo', role:'apoio e pressão sonora', radius:29, visualScale:4.65, duration:18, summonCooldown:18, attack:1.1, kind:'parasaur' }
  ]);
  const saurionDinoGuides = Object.freeze({
    spino: { role:'Controle frontal · acompanha a nave', description:'Ao ser invocado, solta uma onda que empurra e atordoa os inimigos próximos; perseguidores também recuam por alguns instantes. Depois, usa garras em um arco à sua frente para atingir vários alvos e uma mordida mais forte em um inimigo dentro do triângulo frontal.' },
    trike: { role:'Aríete blindado · provoca e abre caminho', description:'Tem corpo maior, mais vida e reduz em 25% o dano dos tiros recebidos. A chegada provoca os inimigos por 8 segundos. Ele mira no inimigo mais próximo do jogador, avança em linha reta com uma área de atropelamento maior e usa os chifres a maior distância quando para para se defender.' },
    titan: { role:'Suporte pesado · segue lentamente', description:'A invocação cria uma onda sísmica que empurra, atordoa e fere os inimigos. O Titanossauro caminha bem devagar atrás da nave, causa dano ao passar por cima, bate a cauda em uma área à sua frente e pisa no chão para criar outra onda de choque ao redor.' },
    rex: { role:'Predador · persegue o alvo mais resistente', description:'O rugido inicial assusta e desacelera os inimigos por 8 segundos. O Rex persegue o inimigo com mais vida e o morde individualmente. Enquanto ele estiver em campo, pressione Z para um bônus curto de dano e cadência; o comando tem recarga compartilhada.' },
    carno: { role:'Perseguidor veloz · caça o mais rápido', description:'Na chegada, desacelera os inimigos próximos por 7 segundos e aumenta um pouco a cadência da nave por 8 segundos. Depois, persegue o inimigo mais veloz, morde um alvo por vez e pode usar X para fazer uma investida curta que atropela os inimigos no caminho.' },
    ankyl: { role:'Protetor · acompanha logo atrás', description:'O Anquilossauro fica voltado para a nave e pode conceder um escudo ao ser invocado, se houver espaço; essa proteção tem recarga compartilhada de 28 segundos. Seu corpo causa dano por contato e ele pode interceptar projéteis próximos sacrificando a própria vida. A cauda bate no chão e cria uma onda de choque em área.' },
    theri: { role:'Caçador livre · garras em área', description:'O Terizinossauro se solta e persegue os inimigos próximos. Quando alcança o alcance de ataque, golpeia com as garras e causa dano a todos os inimigos ao redor, em vez de focar apenas um alvo.' },
    parasaur: { role:'Apoio · combate próximo', description:'O Parassaurolofo acompanha a nave e ataca individualmente os inimigos que chegam perto. Nesta versão ele não tem uma habilidade sonora especial separada; sua função atual é apoiar com ataques próximos.' }
  });
  const shipCodeById = Object.freeze({ aurora:1, aegis:2, chronos:3, tempest:4, flashblade:5, redshift:6, eclipse:7, saurion:8, prisma:9, training:10, mahoraga:11, megumi:12, flamestorm:13, 'saurion-primal':14, vulture:15 });
  const shipIdByCode = Object.freeze(Object.fromEntries(Object.entries(shipCodeById).map(([id, code]) => [code, id])));
  let secretShipUnlocks = readSecretShipUnlocks();
  let pendingSecretShipId = null;
  let prismaAccountAuthorized = false;
  let accountUnlockedShipIds = new Set();
  let accountShipProgressLoaded = false;
  let accountShipLoadRevision = 0;
  let accountShipWriteChain = Promise.resolve();
  let shipSelectionRevision = 0;
  let settingsSyncChain = Promise.resolve();
  let nicknameSettingsLoadPromise = Promise.resolve();
  let settingsMutationRevision = 0;
  const starfallAchievements = [
    { id: 'first-flight', icon: '🚀', title: 'Primeiro voo', description: 'Comece sua primeira missão.', metric: 'missionsStarted', target: 1, unit: 'missão' },
    { id: 'guardian-hunter', icon: '👾', title: 'Caçador de guardiões', description: 'Derrote um chefe principal.', metric: 'bossesDefeated', target: 1, unit: 'chefe' },
    { id: 'clean-orbit', icon: '🛡️', title: 'Órbita perfeita', description: 'Conclua uma onda sem perder vidas.', metric: 'cleanWaves', target: 1, unit: 'onda limpa' },
    { id: 'daily-pilot', icon: '📅', title: 'Piloto diário', description: 'Termine um Desafio Diário.', metric: 'dailyRunsFinished', target: 1, unit: 'desafio' },
    { id: 'planet-hopper', icon: '🪐', title: 'Viajante galáctico', description: 'Alcance a onda 15.', metric: 'bestWaveReached', target: 15, unit: 'ondas' },
    { id: 'star-legend', icon: '🌌', title: 'Lenda das estrelas', description: 'Alcance a onda 50.', metric: 'bestWaveReached', target: 50, unit: 'ondas' },
    { id: 'ability-collector', icon: '✨', title: 'Mestre das naves', description: 'Use a habilidade de cada nave disponível para este perfil.', metric: 'abilityShips', target: abilityShipsTarget(), unit: 'naves' }
  ];
  const zones = [
    { name: 'Órbita Azul', colors: ['#07132b', '#111d36'], stars: '190,220,255' },
    { name: 'Marte Rubro', colors: ['#29101d', '#361a2b'], stars: '255,196,177' },
    { name: 'Nebulosa Violeta', colors: ['#1d1034', '#20133e'], stars: '222,190,255' },
    { name: 'Cinturão Dourado', colors: ['#261b0c', '#30230f'], stars: '255,225,164' },
    { name: 'Abismo Ciano', colors: ['#061f29', '#0a2633'], stars: '170,241,255' }
  ];
  const bossTypes = {
    aurora: { name: 'Aurora', color: '#7df7e8', attackCooldown: .88 },
    meteor: { name: 'Colosso de Cinzas', color: '#ff925f', attackCooldown:.94 },
    drone: { name: 'Mãe de Enxame', color: '#ff5fa4', attackCooldown:.76 },
    brute: { name: 'Titã Âmbar', color: '#ffcf69', attackCooldown:.94 },
    hunter: { name: 'Espectro Roxo', color: '#b68aff', attackCooldown:.78 },
    prism: { name: 'Prisma Rebote', color: '#71eaff', attackCooldown:.73 },
    storm: { name: 'Arconte de Íons', color: '#67e8ff', attackCooldown:.88 },
    mine: { name: 'Semeador de Minas', color: '#ffad68', attackCooldown:1.42 },
    lancer: { name: 'Lança Solar', color: '#ffe27a', attackCooldown:.8 },
    mirror: { name: 'Espelho Fraturado', color: '#d0a0ff', attackCooldown:.95 },
    rift: { name: 'Rasgo Dimensional', color: '#ff79cf', attackCooldown:.84 },
    vulture: { name: 'Vulture · Devoradora de Estrelas', color: '#ff7133', attackCooldown:2.05 }
  };
  const buffedBossTypes = new Set(['meteor', 'brute', 'hunter', 'prism', 'storm', 'lancer', 'mirror']);
  const isBuffedBossType = (type) => buffedBossTypes.has(type);
  const mineBossPhaseProfiles = [
    { shotCount:2, fragmentCount:4, shellRadius:11, blastRadius:78, fuse:1.48, fragmentSpeed:154, fragmentDamage:1 },
    { shotCount:3, fragmentCount:6, shellRadius:12.5, blastRadius:90, fuse:1.42, fragmentSpeed:170, fragmentDamage:1 },
    { shotCount:4, fragmentCount:8, shellRadius:14, blastRadius:104, fuse:1.36, fragmentSpeed:188, fragmentDamage:1 },
    { shotCount:4, fragmentCount:10, shellRadius:15.5, blastRadius:118, fuse:1.3, fragmentSpeed:206, fragmentDamage:2 }
  ];
  const auroraBossDefaults = Object.freeze({ eCooldown:18, eRadius:360, qCooldown:24, qDuration:7, qTargets:8, qPulseInterval:.78, qPulseDamage:1.8, eOpeningDelay:2.8, qOpeningDelay:4.8 });
  function detectMobileDevice() {
    const handheldAgent = navigator.userAgentData?.mobile === true || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches || false;
    const finePointer = window.matchMedia?.('(any-pointer: fine)').matches || false;
    const hasTouch = navigator.maxTouchPoints > 0;
    const touchOnly = navigator.maxTouchPoints > 1 && coarsePointer && !finePointer;
    return Boolean(coarsePointer && !finePointer && hasTouch && (handheldAgent || touchOnly));
  }
  const detectedMobileDevice = detectMobileDevice();
  const mobileEntityScale = .66;
  const particleLimit = () => state.performanceMode === 'light' ? 110 : state.mobileSizing ? 240 : Infinity;
  const initialNicknameSettings = readNicknameSettings();
  const MAX_TOTAL_SHIELDS = 7;
  const MAX_REGULAR_SHIELDS = 4;
  const VULTURE_CANNON_CHARGE_SECONDS = 3;
  const VULTURE_Q_DOUBLE_TAP_MS = 750;
  const VULTURE_ULT_POWER_SECONDS = 10;
  const VULTURE_ULT_COLLAPSE_SECONDS = 6;
  const AURORA_E_DOUBLE_TAP_MS = 560;
  const state = {
    ferrumPressure: 0, ferrumRam: null, ferrumRamCharges: 0, ferrumECharges: 0, ferrumCountershock: null,
    auroraLink: null, auroraLinkCooldown: 0, auroraLinkDurationBonus: 0, auroraLinkTargetBonus: 0, auroraLinkDamageBonus: 0, auroraUltCharge: 0, auroraUlt: null, auroraEFirstTapAt: 0, auroraEFirstTapCharge: 0,
    damageCounterEnabled: initialNicknameSettings.damageCounterEnabled, damageCounterPosition: initialNicknameSettings.damageCounterPosition, damageCounterTotal: 0, damageCounterLastHit: 0, damageCounterIdle: 0, damageCounterPopups: [], damageCounterEditing: false, damageCounterDragging: false, damageCounterEditStart: null, damageCounterEditorHadMenu: false, trainingDamageRemainder: 0,
    eclipseSkipVideoEnabled: initialNicknameSettings.eclipseSkipVideo,
    shipEWasCooling: false, shipQWasCooling: false, shipQChargeCount: null,
    mahoragaParryWindow: 0, mahoragaParryCooldown: 0, mahoragaShieldHitCooldown: 0, mahoragaResistanceType: '', mahoragaResistanceUntilWave: 0, mahoragaResistancePower: 0, mahoragaCycleStartWave: 1, mahoragaWheelSegments: 0, mahoragaWheelReady: false, mahoragaAdaptationVisualTime: 0, mahoragaSlashCooldown: 0, mahoragaSlashCooldownBonus: 0, mahoragaProgress: {}, mahoragaAdaptationLevels: {}, mahoragaAdaptationWaves: {}, mahoragaSpecialAdaptations: {}, mahoragaMaxRevealShown: {}, mahoragaDamageRemainders: {}, mahoragaLastType: '', mahoragaDuplicateBuffTime: 0, mahoragaDuplicateBuffBonus: 0, mahoragaReviveUsed: false,
    megumiTechnique:'rabbits', megumiSummonCooldown:0, megumiTransformed:false, megumiFormWavesRemaining:0, megumiSummonPhase:'idle', megumiTransformSource:'', megumiCloakTime:0, megumiCloakLastX:0, megumiCloakLastY:0, megumiRabbits:[],
    prismAbilityChoices: { e:'aurora:e', q:'aurora:q' }, prismAbilitySlot:'e', prismDispatchSkinId:'', prismDispatchSlot:'', prismQCooldown:0, prismHorizonAnchor:null, prismHorizonWindowBonus:0, prismHorizonDamageBonus:0, prismCoreRangeBonus:0, prismCoreDamageBonus:0, prismCooldownBonus:0, prismWheelWasPlaying:false,
    aegisOrbit: null, aegisOrbitCooldown: 0, aegisOrbitDurationBonus: 0, aegisOrbitCountBonus: 0, aegisOrbitDamageBonus: 0, aegisBarrierCharges: 0, aegisBarrierTime: 0,
    tempestTideCharges: 4, tempestTideChargeBonus: 0, tempestTideDamageBonus: 0, tempestTideSweepBonus: 0,
    saurionSummonCooldownE: 0, saurionSummonCooldownQ: 0, saurionSummonSharedCooldown:0, saurionSpeciesCooldowns: {}, saurionSummons: [], saurionAnkylShieldCooldown:0, saurionPlayerBuffCooldown:0, saurionRexRageCooldown:0, saurionPlayerBuffTime: 0, saurionPlayerDamageBuff: 0, saurionPlayerFireRateBuff: 0,
    flameStormQCooldown: 0, flameStormQIntangible: 0, flameStormDash: null,
    vultureQCooldown: 0, vultureCannonCharge: 0, vultureQLastTapAt:0, vultureQStoredEnergyCharge:0, vultureCloakTime: 0, vultureEvolutionTime: 0, vultureUltPowerTime:0, vultureUltPhase:'idle', vultureUltPulseCooldown:0, vultureAbsorbCooldown:0, vultureFoldCharges:3, vultureFoldRecharge:0, vultureQPressStartedAt:0, vultureQPressSource:'', vultureQPressPointerId:null, vultureQPressHoldTriggered:false, vultureFoldRangeBonus: 0, vulturePulseRadiusBonus: 0, vulturePulseDamageBonus: 0, vultureScrap:0, vultureOverloadCountdown:0, vultureOverloadTime:0, vultureVulnerableTime:0, vultureVulnerableHitCooldown:0,
    chronosEcho: null, chronosEchoQueue: [], chronosEchoCooldown: 0, chronosEchoDurationBonus: 0, chronosEchoDamageBonus: 0,
    mode: 'intro', lastTime: 0, raf: 0, width: 800, height: 560, dpr: 1,
    score: 0, best: readBest(), bestCompletedWave: readBestWave(), wave: 1, lives: 3, maxLives: 6, shields: 0, tempShields: 0, invulnerable: 0, elapsed: 0, missionStartedAt: 0, missionEndedAt: 0, waveStartedAt: 0, waveEndedAt: 0,
    shotCooldown: 0, waveGrace: 0, enemySpawn: 0, powerSpawn: 0, waveKills: 0,
    enemiesRequired: 6, bossWave: false, bossSpawned: false, miniBossTimer: 0, miniBossSpawned: false,
    keys: new Set(), bullets: [], enemyBullets: [], enemies: [], particles: [], pickups: [], stars: [], effects: [], vultureBurstResolving: false, vultureBurstParticleBudget: 0, deferHudUpdates: false,
    selectedSkin: readSkin(initialNicknameSettings.selectedShip), controlMode: adaptControlMode(initialNicknameSettings.controlMode), savedControlMode: initialNicknameSettings.controlMode, performanceMode: initialNicknameSettings.performanceMode, preferencesConfigured: initialNicknameSettings.setupComplete, mobileSizing: detectedMobileDevice, upgrades: {}, abilityCooldown: 0, abilityBaseCooldown: 0, abilityPower: 1, adminNoCooldown: false, adminBuffsActive: false, automaticFireEnabled: true,
    slowTime: 0, lastBossType: '', magnet: 105, pierce: 0, critChance: 0, armorChance: 0, regenLevel: 0, regenTimer: 24, drones: 0, droneCooldown: 0,
    blastRadius: 0, bossDamageBonus: 0, bonusShots: 0, lowHullBoost: 0, salvageHeal: 0, singularityRadius: 300, singularityDuration: 7, tempestTideCooldown: 0, tempestTideRadiusBonus: 0, tempestTideForceBonus: 0, reflectTime: 0, reflectContacts: new Set(), reflectDamageBonus: 0, reflectDurationBonus: 0, redshiftPerimeter: null, redshiftPerimeterCooldown: 0, redshiftPerimeterDurationBonus: 0, redshiftPerimeterDamageBonus: 0, redshiftPerimeterRangeBonus: