import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CombatInputProcessor } from './combatInput';
import {
  BOARD_PLAYABLE_HALF,
  BOARD_SURFACE_Y,
  CHESS_CLOCK_START_MS,
  EMOTE_DURATION_SECONDS,
  FILES,
  MAX_PUNCHES_PER_SEQUENCE,
  PIECE_LABELS,
  RANKS,
  SNAP_RADIUS,
  SQUARE_SIZE,
  findNearestSquare,
  squareToWorld,
  type AiDifficulty,
  type CameraMode,
  type GamePhase,
  type PieceType,
  type PlayerColor,
} from './constants';
import { CV_OFFICIAL_LOGO_URL } from '../components/CvBrandMark';
import { getEmoteDurationSeconds, type EmoteVariant } from './emoteMotion';
import { ChessMatchEngine, type ChessStatus, type MoveHistoryEntry } from './chessRules';
import { AiOpponentController, type AiExecutionPhase } from './aiController';
import {
  completePendingPromotion,
  createWorldPhysics,
  evaluateGrabVsGrapplePriority,
  setCameraMode,
  applyAcceptedMoveToPhysics,
  stepWorldPhysics,
  verifyWorldIntegrity,
  type CharacterInput,
  type CharacterPhysicsState,
  type PendingPromotion,
  type PiecePhysicsState,
  type PhysicsEvent,
  type WorldPhysicsState,
} from './physics';
import {
  buildCharacterRig,
  buildChessPieceGroup,
  buildChessboardArena,
  createSharedAssets,
  updateCharacterRigAnimation,
  type CharacterRig,
  type SharedAssets,
} from './models';
import { remoteEmoteSoundFX, soundFX } from './sound';
import {
  CHAR_CAM_MAX_DIST,
  CHAR_CAM_MIN_DIST,
  applyMouseLookDelta,
  clampValue,
  computeThirdPersonCameraPosition,
} from './cameraMath';
import { resolveGraphicsProfile, type GraphicsQuality } from './settings';
import {
  advanceLoadingStage,
  createInitialLoadingState,
  failLoadingState,
  type LoadingProgressState,
} from './loadingProgress';
import type { OnlineArenaFrame, OnlineMove } from '../online/onlineRoom';

export interface PlayerCombatHud {
  punchesRemaining: number;
  cooldownSeconds: number;
  nextPunchRechargeSeconds: number;
  superPunchCooldownSeconds: number;
  tacticalDashCooldownSeconds: number;
  energyPercent: number;
  isGrappling: boolean;
  isGrabbed: boolean;
  strugglePercent: number;
  glovesActive: boolean;
}

export interface HudSnapshot {
  status: ChessStatus;
  chessClock: { wMs: number; bMs: number; activeColor: PlayerColor | null };
  humanColor: PlayerColor;
  cameraMode: CameraMode;
  carryingInfo: {
    color: PlayerColor;
    pieceLabel: string;
    fromSquare: string;
    targetSquare: string;
    isValidTarget: boolean;
    twoHandGrip: boolean;
  } | null;
  toastMessage: string | null;
  pendingPromotion: PendingPromotion | null;
  capturedByWhite: number; // Black pieces captured
  capturedByBlack: number; // White pieces captured
  capturedByHuman: number;
  capturedByAi: number;
  focusTarget: 'auto' | 'w' | 'b';
  mouseLocked: boolean;
  nativePointerLocked: boolean;
  aiPhase: AiExecutionPhase;
  moveHistory: MoveHistoryEntry[];
  combat: {
    w: PlayerCombatHud;
    b: PlayerCombatHud;
    human: PlayerCombatHud;
    ai: PlayerCombatHud;
  };
}

export interface ArenaController {
  resetMatch: (nextHumanColor?: PlayerColor, options?: { lockMouse?: boolean; onlineMode?: boolean }) => void;
  enableMouseLock: (requestNativePointerLock?: boolean) => void;
  unlockMouseLock: () => void;
  toggleMouseLock: () => void;
  toggleObserverMode: () => void;
  setObserverMode: (mode: CameraMode) => void;
  cycleFocusTarget: () => void;
  choosePromotion: (pieceType: Exclude<PieceType, 'p' | 'k'>) => void;
  openEmoteWheel: () => void;
  setTouchMovement: (forward: number, right: number) => void;
  setTouchAction: (
    action: 'leftHand' | 'rightHand' | 'grapple' | 'punch' | 'jump' | 'sprint' | 'superPunch' | 'skill',
    pressed: boolean,
  ) => void;
  reinitialize: () => void;
  applyOnlineMove: (move: OnlineMove) => boolean;
  applyOnlineTimeout: (color: PlayerColor, clock?: { wMs: number; bMs: number }) => boolean;
  applyOnlineFrame: (frame: OnlineArenaFrame) => boolean;
}

interface ChessArenaProps {
  phase: GamePhase;
  difficulty: AiDifficulty;
  humanColor: PlayerColor;
  onlineMode: boolean;
  cameraSensitivity: number;
  mouseLockSensitivity: number;
  graphicsQuality: GraphicsQuality;
  onLoadingProgress?: (state: LoadingProgressState) => void;
  onSceneReady?: () => void;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameOver: (snapshot: HudSnapshot) => void;
  onPauseRequest: () => void;
  onOnlineMove: (move: OnlineMove) => void;
  onOnlineTimeout: (color: PlayerColor, clock: { wMs: number; bMs: number }) => void;
  onOnlineFrame: (frame: OnlineArenaFrame) => void;
  controllerRef: React.MutableRefObject<ArenaController | null>;
}

const EMOTE_OPTIONS: Array<{
  variant: EmoteVariant;
  icon: string;
  label: string;
}> = [
  { variant: 1, icon: '💃', label: 'Macarena' },
  { variant: 2, icon: '🤖', label: 'Robô' },
  { variant: 3, icon: '🪩', label: 'Salsa espacial' },
  { variant: 4, icon: '🕴️', label: 'Moonwalk' },
  { variant: 5, icon: '🏆', label: 'Dança da vitória' },
  { variant: 6, icon: '6️⃣7️⃣', label: 'Six Seven' },
  { variant: 7, icon: '💀', label: 'Caveira e Escudo' },
  { variant: 8, icon: '🐔', label: 'Galinha' },
  { variant: 9, icon: '😂', label: 'Zoando' },
  { variant: 10, icon: '😭', label: 'Chora Mais' },
  { variant: 11, icon: '🥾', label: 'Cossaco' },
  { variant: 12, icon: '🌀', label: 'Pião Maluco' },
];

function getEmoteWheelSectorPath(index: number, count: number): string {
  const center = 220;
  const outerRadius = 214;
  const innerRadius = 76;
  const step = (Math.PI * 2) / count;
  const start = -Math.PI / 2 - step / 2 + index * step;
  const end = start + step;
  const point = (radius: number, angle: number) => ({
    x: center + Math.cos(angle) * radius,
    y: center + Math.sin(angle) * radius,
  });
  const outerStart = point(outerRadius, start);
  const outerEnd = point(outerRadius, end);
  const innerEnd = point(innerRadius, end);
  const innerStart = point(innerRadius, start);
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerRadius} ${outerRadius} 0 0 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${innerRadius} ${innerRadius} 0 0 0 ${innerStart.x} ${innerStart.y}`,
    'Z',
  ].join(' ');
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();

const MENU_BG_COLOR = new THREE.Color(0x060b18);
const GAME_BG_COLOR = new THREE.Color(0x0f172a);
const MENU_RIM_COLOR = new THREE.Color(0x22d3ee);
const GAME_RIM_COLOR = new THREE.Color(0x60a5fa);
const ONLINE_IDLE_INPUT: CharacterInput = {
  moveForward: 0,
  moveRight: 0,
  jumpPressed: false,
  jumpHeld: false,
  sprintHeld: false,
  leftHandHeld: false,
  rightHandHeld: false,
  leftPunchPressed: false,
  rightPunchPressed: false,
  grappleHeld: false,
};

function copyOnlineCharacter(character: CharacterPhysicsState): CharacterPhysicsState {
  return {
    ...character,
    leftHand: { ...character.leftHand },
    rightHand: { ...character.rightHand },
  };
}

interface TimedOnlineFrame {
  frame: OnlineArenaFrame;
  receivedAt: number;
}

interface OnlineFramePair {
  before: TimedOnlineFrame;
  after: TimedOnlineFrame;
  alpha: number;
}

const ONLINE_RENDER_DELAY_MS = 100;

function sampleOnlineFrames(frames: TimedOnlineFrame[], renderAt: number): OnlineFramePair | null {
  if (frames.length === 0) return null;
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (renderAt <= first.receivedAt) return { before: first, after: first, alpha: 0 };

  for (let index = 1; index < frames.length; index++) {
    const after = frames[index];
    if (renderAt > after.receivedAt) continue;
    const before = frames[index - 1];
    const span = after.receivedAt - before.receivedAt;
    return {
      before,
      after,
      alpha: span > 0 ? THREE.MathUtils.clamp((renderAt - before.receivedAt) / span, 0, 1) : 1,
    };
  }

  return { before: last, after: last, alpha: 0 };
}

function interpolateOnlineCharacter(
  before: CharacterPhysicsState,
  after: CharacterPhysicsState,
  alpha: number,
): CharacterPhysicsState {
  const result = copyOnlineCharacter(alpha < 0.5 ? before : after);
  const mix = (from: number, to: number) => from + (to - from) * alpha;
  result.x = mix(before.x, after.x);
  result.y = mix(before.y, after.y);
  result.z = mix(before.z, after.z);
  result.vx = mix(before.vx, after.vx);
  result.vy = mix(before.vy, after.vy);
  result.vz = mix(before.vz, after.vz);
  result.yaw = before.yaw + Math.atan2(
    Math.sin(after.yaw - before.yaw),
    Math.cos(after.yaw - before.yaw),
  ) * alpha;
  result.walkCycle = mix(before.walkCycle, after.walkCycle);
  result.emoteTimer = mix(before.emoteTimer, after.emoteTimer);
  result.speedRatio = mix(before.speedRatio, after.speedRatio);
  result.leanPitch = mix(before.leanPitch, after.leanPitch);
  result.leanRoll = mix(before.leanRoll, after.leanRoll);
  result.squashY = mix(before.squashY, after.squashY);
  result.stunTimer = mix(before.stunTimer, after.stunTimer);
  result.stumbleTimer = mix(before.stumbleTimer, after.stumbleTimer);
  result.stumbleTwist = mix(before.stumbleTwist, after.stumbleTwist);
  result.tacticalDashTimer = mix(before.tacticalDashTimer, after.tacticalDashTimer);
  result.tacticalDashCooldown = mix(before.tacticalDashCooldown, after.tacticalDashCooldown);
  result.tacticalDashDirX = mix(before.tacticalDashDirX, after.tacticalDashDirX);
  result.tacticalDashDirZ = mix(before.tacticalDashDirZ, after.tacticalDashDirZ);
  result.knockdownBlend = mix(before.knockdownBlend, after.knockdownBlend);
  result.hitFlashTimer = mix(before.hitFlashTimer, after.hitFlashTimer);
  result.punchesRemaining = mix(before.punchesRemaining, after.punchesRemaining);
  result.punchSequenceCooldown = mix(before.punchSequenceCooldown, after.punchSequenceCooldown);
  result.punchChargeRechargeCooldown = mix(
    before.punchChargeRechargeCooldown,
    after.punchChargeRechargeCooldown,
  );
  result.superPunchCooldown = mix(before.superPunchCooldown, after.superPunchCooldown);
  result.grappleAttemptTimer = mix(before.grappleAttemptTimer, after.grappleAttemptTimer);
  result.grappleStruggleMeter = mix(before.grappleStruggleMeter, after.grappleStruggleMeter);
  for (const hand of ['leftHand', 'rightHand'] as const) {
    result[hand].reachBlend = mix(before[hand].reachBlend, after[hand].reachBlend);
    result[hand].worldX = mix(before[hand].worldX, after[hand].worldX);
    result[hand].worldY = mix(before[hand].worldY, after[hand].worldY);
    result[hand].worldZ = mix(before[hand].worldZ, after[hand].worldZ);
    result[hand].punchTimer = mix(before[hand].punchTimer, after[hand].punchTimer);
    result[hand].punchCooldown = mix(before[hand].punchCooldown, after[hand].punchCooldown);

    const beforeGrab = before[hand].grabbedPieceId;
    const afterGrab = after[hand].grabbedPieceId;
    if (beforeGrab !== afterGrab) {
      // Ease the discrete grip state across snapshots so the remote hand visibly
      // closes onto a piece and stays closed through the release animation.
      result[hand].grabbedPieceId = !beforeGrab && afterGrab
        ? (alpha >= 0.18 ? afterGrab : null)
        : beforeGrab && !afterGrab
          ? (alpha >= 0.82 ? null : beforeGrab)
          : alpha < 0.5 ? beforeGrab : afterGrab;
    }
    result[hand].reaching = Boolean(
      result[hand].grabbedPieceId ||
      (alpha < 0.5 ? before[hand].reaching : after[hand].reaching),
    );
    if (result[hand].grabbedPieceId) {
      result[hand].reaching = true;
      result[hand].reachBlend = Math.max(result[hand].reachBlend, 0.9);
    }
  }
  return result;
}

function createOnlineArenaFrame(world: WorldPhysicsState, actorColor: PlayerColor): OnlineArenaFrame {
  const actor = world.characters[actorColor];
  const affectedColor: PlayerColor = actorColor === 'w' ? 'b' : 'w';
  const affected = world.characters[affectedColor];
  const isAffected =
    actor.grappleTargetColor === affectedColor ||
    affected.grabbedByColor === actorColor ||
    affected.hitFlashTimer > 0 ||
    affected.stunTimer > 0 ||
    affected.stumbleTimer > 0 ||
    affected.isKnockedDown ||
    affected.hitsTowardKnockdown > 0;
  const pieces = Array.from(world.pieces.values())
    .filter((piece) => {
      if (piece.captured || piece.heldBy === affectedColor) return false;
      if (piece.heldBy === actorColor) return true;
      return piece.heldBy === null && (
        piece.fallingFromDrop ||
        piece.combatDropTimer > 0 ||
        piece.settlingTarget !== null ||
        Math.hypot(piece.vx, piece.vy, piece.vz) > 0.06 ||
        Math.abs(piece.tiltX) > 0.025 ||
        Math.abs(piece.tiltZ) > 0.025
      );
    })
    .map((piece): PiecePhysicsState => ({
      ...piece,
      settlingTarget: piece.settlingTarget ? { ...piece.settlingTarget } : null,
    }));
  return {
    actor: copyOnlineCharacter(actor),
    affected: isAffected ? copyOnlineCharacter(affected) : null,
    pieces,
  };
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

function isMenuShowcasePhase(phase: GamePhase): boolean {
  return (
    phase === 'loading' ||
    phase === 'menu' ||
    phase === 'mode' ||
    phase === 'onlineOptions' ||
    phase === 'onlineLobby' ||
    phase === 'difficulty' ||
    phase === 'howto' ||
    phase === 'settings'
  );
}

function yieldInitFrame(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    // Never depend on window focus or requestAnimationFrame throttling to complete loading
    const timer = window.setTimeout(finish, 20);
    if (typeof requestAnimationFrame === 'function' && document.visibilityState === 'visible') {
      requestAnimationFrame(() => {
        window.clearTimeout(timer);
        finish();
      });
    }
  });
}

function preloadBrandLogo(url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(resolve, 1500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.src = url;
  });
}

export function ChessArena({
  phase,
  difficulty,
  humanColor,
  onlineMode,
  cameraSensitivity,
  mouseLockSensitivity,
  graphicsQuality,
  onLoadingProgress,
  onSceneReady,
  onHudUpdate,
  onGameOver,
  onPauseRequest,
  onOnlineMove,
  onOnlineTimeout,
  onOnlineFrame,
  controllerRef,
}: ChessArenaProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  const difficultyRef = useRef<AiDifficulty>(difficulty);
  const humanColorRef = useRef<PlayerColor>(humanColor);
  const onlineModeRef = useRef(onlineMode);
  const sensitivityRef = useRef<number>(cameraSensitivity);
  const mouseLockSensRef = useRef<number>(mouseLockSensitivity);
  const graphicsQualityRef = useRef<GraphicsQuality>(graphicsQuality);
  const applyGraphicsRef = useRef<((quality: GraphicsQuality) => void) | null>(null);
  const callbacksRef = useRef({
    onLoadingProgress,
    onSceneReady,
    onHudUpdate,
    onGameOver,
    onPauseRequest,
    onOnlineMove,
    onOnlineTimeout,
    onOnlineFrame,
  });
  const [initAttempt, setInitAttempt] = useState(0);
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const [emoteWheelSelected, setEmoteWheelSelected] = useState<EmoteVariant | null>(null);
  const emoteWheelElementRef = useRef<HTMLElement | null>(null);
  const emoteWheelOpenRef = useRef(false);
  const emoteWheelSelectedRef = useRef<EmoteVariant | null>(null);
  const emoteWheelWasAimLockedRef = useRef(false);
  const openEmoteWheelRef = useRef<() => void>(() => {});
  const performEmoteRef = useRef<(variant: EmoteVariant) => void>(() => {});
  const finishEmoteWheelRef = useRef<(variant: EmoteVariant | null) => void>(() => {});

  useEffect(() => {
    phaseRef.current = phase;
    if (phase !== 'playing') {
      emoteWheelOpenRef.current = false;
      emoteWheelSelectedRef.current = null;
      emoteWheelWasAimLockedRef.current = false;
      setEmoteWheelOpen(false);
      setEmoteWheelSelected(null);
      if (!(onlineModeRef.current && (phase === 'paused' || phase === 'settings'))) {
        soundFX.stopEmoteMusic();
        remoteEmoteSoundFX.stopEmoteMusic();
      }
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock?.();
        } catch {
          // Ignore exit errors
        }
      }
      document.body.style.cursor = '';
    }
  }, [phase]);

  useEffect(() => {
    difficultyRef.current = difficulty;
  }, [difficulty]);

  useEffect(() => {
    humanColorRef.current = humanColor;
  }, [humanColor]);

  useEffect(() => {
    onlineModeRef.current = onlineMode;
  }, [onlineMode]);

  useEffect(() => {
    sensitivityRef.current = cameraSensitivity;
  }, [cameraSensitivity]);

  useEffect(() => {
    mouseLockSensRef.current = mouseLockSensitivity;
  }, [mouseLockSensitivity]);

  useEffect(() => {
    graphicsQualityRef.current = graphicsQuality;
    applyGraphicsRef.current?.(graphicsQuality);
  }, [graphicsQuality]);

  useEffect(() => {
    callbacksRef.current = {
      onLoadingProgress,
      onSceneReady,
      onHudUpdate,
      onGameOver,
      onPauseRequest,
      onOnlineMove,
      onOnlineTimeout,
      onOnlineFrame,
    };
  }, [onLoadingProgress, onSceneReady, onHudUpdate, onGameOver, onPauseRequest, onOnlineMove, onOnlineTimeout, onOnlineFrame]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let contextLost = false;
    let pendingLoopKind: 'none' | 'raf' | 'timeout' = 'none';
    let frameId = 0;
    const clearScheduledTick = () => {
      if (pendingLoopKind === 'raf') {
        cancelAnimationFrame(frameId);
      } else if (pendingLoopKind === 'timeout') {
        window.clearTimeout(frameId);
      }
      pendingLoopKind = 'none';
      frameId = 0;
    };
    let renderer: THREE.WebGLRenderer | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let assets: SharedAssets | null = null;
    let cleanupListeners: (() => void) | null = null;
    let aiController: AiOpponentController | null = null;

    let loadState = createInitialLoadingState();
    const emitLoadState = (next: LoadingProgressState) => {
      loadState = next;
      callbacksRef.current.onLoadingProgress?.(next);
    };
    emitLoadState(loadState);

    const runInitPipeline = async () => {
      try {
        // STAGE 1: Inicializando o jogo...
        const logoReadyPromise = preloadBrandLogo(CV_OFFICIAL_LOGO_URL);

        const isSoftwareGl = (() => {
          const probe = document.createElement('canvas');
          const gl = probe.getContext('webgl2') || probe.getContext('webgl');
          if (!gl) return true;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param));
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        })();

        const initialProfile = resolveGraphicsProfile(
          graphicsQualityRef.current,
          window.devicePixelRatio || 1,
          isSoftwareGl,
        );

        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
        const glCtx = renderer.getContext();
        if (!glCtx) {
          throw new Error('Contexto gráfico WebGL indisponível neste navegador.');
        }

        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.setPixelRatio(isSoftwareGl ? 0.65 : initialProfile.pixelRatio);
        renderer.setSize(
          container.clientWidth || window.innerWidth,
          container.clientHeight || window.innerHeight,
        );
        renderer.shadowMap.enabled = initialProfile.shadowsEnabled;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.touchAction = 'none';
        renderer.domElement.setAttribute('data-testid', 'chess-canvas');
        container.appendChild(renderer.domElement);
        const canvas = renderer.domElement;

        await logoReadyPromise;
        if (disposed) return;

        emitLoadState(advanceLoadingStage(loadState, 'load_models'));
        await yieldInitFrame();
        if (disposed || !renderer) return;

    const scene = new THREE.Scene();
    const bgColor = MENU_BG_COLOR.clone();
    scene.background = bgColor;
    scene.fog = new THREE.FogExp2(bgColor.getHex(), 0.0115);

    const camera = new THREE.PerspectiveCamera(
      48,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.2,
      220,
    );

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // 3. Balanced 3-Point Warm/Cool + CV GAMES Cyan/Navy Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.25);
    keyLight.position.set(18, 30, 16);
    keyLight.castShadow = initialProfile.shadowsEnabled;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 75;
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 22;
    keyLight.shadow.camera.bottom = -22;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    applyGraphicsRef.current = (nextQuality: GraphicsQuality) => {
      if (!renderer) return;
      const next = resolveGraphicsProfile(nextQuality, window.devicePixelRatio || 1, isSoftwareGl);
      renderer.setPixelRatio(isSoftwareGl ? 0.65 : next.pixelRatio);
      renderer.setSize(
        container.clientWidth || window.innerWidth,
        container.clientHeight || window.innerHeight,
      );
      renderer.shadowMap.enabled = next.shadowsEnabled;
      renderer.shadowMap.needsUpdate = true;
      keyLight.castShadow = next.shadowsEnabled;
    };

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.95);
    rimLight.position.set(-22, 16, -20);
    scene.add(rimLight);

    // STAGE 2: Shared Assets
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    assets = createSharedAssets(maxAnisotropy);
    const localAssets = assets;

    emitLoadState(advanceLoadingStage(loadState, 'prepare_board'));
    await yieldInitFrame();
    if (disposed || !renderer) return;

    // STAGE 3: Board & Pieces
    const boardGroup = buildChessboardArena(localAssets, maxAnisotropy, !isSoftwareGl);
    scene.add(boardGroup);

    const engine = new ChessMatchEngine();
    let world: WorldPhysicsState = createWorldPhysics(engine);
    let pendingOnlineFrame: OnlineArenaFrame | null = null;
    const remoteRenderFrames: TimedOnlineFrame[] = [];
    let remoteOnlineInput: CharacterInput = ONLINE_IDLE_INPUT;
    let localEmoteWasActive = false;
    let remoteEmoteWasActive = false;
    let remoteEmoteVariant: EmoteVariant | null = null;
    let remoteDashWasActive = false;
    let lastOnlineFrameSentAt = 0;

    const pieceMeshes = new Map<string, THREE.Group>();
    const rebuildAllPieceMeshes = () => {
      for (const mesh of pieceMeshes.values()) {
        scene.remove(mesh);
      }
      pieceMeshes.clear();
      for (const piece of world.pieces.values()) {
        const mesh = buildChessPieceGroup(piece.type, piece.color, localAssets, !isSoftwareGl);
        mesh.position.set(piece.x, piece.y, piece.z);
        scene.add(mesh);
        pieceMeshes.set(piece.id, mesh);
      }
    };
    rebuildAllPieceMeshes();

    emitLoadState(advanceLoadingStage(loadState, 'load_characters'));
    await yieldInitFrame();
    if (disposed || !renderer) return;

    // STAGE 4: Team-matched White and Black character rigs with compact red boxing gloves
    const whiteRig: CharacterRig = buildCharacterRig('w', localAssets, !isSoftwareGl);
    const blackRig: CharacterRig = buildCharacterRig('b', localAssets, !isSoftwareGl);
    scene.add(whiteRig.root, blackRig.root);

    emitLoadState(advanceLoadingStage(loadState, 'init_physics'));
    await yieldInitFrame();
    if (disposed || !renderer) return;

    if (!verifyWorldIntegrity(world, engine)) {
      throw new Error('Falha na verificação inicial da física e do tabuleiro.');
    }

    emitLoadState(advanceLoadingStage(loadState, 'prepare_ai'));
    await yieldInitFrame();
    if (disposed || !renderer) return;

    const currentAiController = new AiOpponentController(humanColorRef.current === 'w' ? 'b' : 'w');
    aiController = currentAiController;
    if (engine.getStatus(humanColorRef.current).isGameOver) {
      throw new Error('Estado inicial inválido da inteligência artificial.');
    }

    // 5. Legal Move Pad Highlights & Drop Target Ring
    const squarePadGeo = new THREE.RingGeometry(1.1, 1.55, 24);
    squarePadGeo.rotateX(-Math.PI / 2);
    const legalPadMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const activeValidMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const activeInvalidMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    localAssets.disposables.push(squarePadGeo, legalPadMat, activeValidMat, activeInvalidMat);

    const legalSquarePads = new Map<string, THREE.Mesh>();
    for (const r of RANKS) {
      for (const f of FILES) {
        const sq = `${f}${r}`;
        const pos = squareToWorld(sq);
        const pad = new THREE.Mesh(squarePadGeo, legalPadMat);
        pad.position.set(pos.x, 0.025, pos.z);
        pad.visible = false;
        scene.add(pad);
        legalSquarePads.set(sq, pad);
      }
    }

    const dropPreviewGeo = new THREE.RingGeometry(1.42, 1.78, 32);
    dropPreviewGeo.rotateX(-Math.PI / 2);
    const dropPreviewMesh = new THREE.Mesh(dropPreviewGeo, activeValidMat);
    dropPreviewMesh.position.y = 0.035;
    dropPreviewMesh.visible = false;
    scene.add(dropPreviewMesh);
    localAssets.disposables.push(dropPreviewGeo);

    // Red check / checkmate highlight on chessboard floor + king base ring
    const checkSquareFillGeo = new THREE.PlaneGeometry(SQUARE_SIZE - 0.1, SQUARE_SIZE - 0.1);
    checkSquareFillGeo.rotateX(-Math.PI / 2);
    const checkSquareFillMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    const checkBaseRingGeo = new THREE.RingGeometry(0.84, 1.32, 32);
    checkBaseRingGeo.rotateX(-Math.PI / 2);
    const checkBaseRingMat = new THREE.MeshBasicMaterial({
      color: 0xff2b2b,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const checkHighlightGroup = new THREE.Group();
    const checkSquareFillMesh = new THREE.Mesh(checkSquareFillGeo, checkSquareFillMat);
    checkSquareFillMesh.position.y = 0.02;
    const checkBaseRingMesh = new THREE.Mesh(checkBaseRingGeo, checkBaseRingMat);
    checkBaseRingMesh.position.y = 0.03;
    checkHighlightGroup.add(checkSquareFillMesh, checkBaseRingMesh);
    checkHighlightGroup.visible = false;
    scene.add(checkHighlightGroup);
    localAssets.disposables.push(
      checkSquareFillGeo,
      checkSquareFillMat,
      checkBaseRingGeo,
      checkBaseRingMat,
    );

    // 6. Pooled Particle Ring Buffer (Zero-GC InstancedMesh)
    const PARTICLE_COUNT = 48;
    const particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0xf3e8d2,
      roughness: 0.7,
    });
    const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
    particleMesh.frustumCulled = false;
    scene.add(particleMesh);
    localAssets.disposables.push(particleGeo, particleMat);

    const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, () => ({
      active: false,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.4,
      scale: 1,
    }));
    let particleCursor = 0;

    const spawnBurst = (x: number, y: number, z: number, count: number, speed = 4.2) => {
      for (let i = 0; i < count; i++) {
        const p = particles[particleCursor];
        particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const s = speed * (0.5 + Math.random() * 0.7);
        p.active = true;
        p.x = x;
        p.y = y + 0.12;
        p.z = z;
        p.vx = Math.cos(angle) * s;
        p.vy = 2.2 + Math.random() * 3.5;
        p.vz = Math.sin(angle) * s;
        p.life = 0;
        p.maxLife = 0.32 + Math.random() * 0.25;
        p.scale = 0.7 + Math.random() * 0.65;
      }
    };

    const superShockwaveGeo = new THREE.TorusGeometry(0.78, 0.075, 8, 36);
    const superShockwaveMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const superShockwave = new THREE.Mesh(superShockwaveGeo, superShockwaveMat);
    superShockwave.rotation.x = Math.PI / 2;
    superShockwave.visible = false;
    scene.add(superShockwave);
    localAssets.disposables.push(superShockwaveGeo, superShockwaveMat);
    let superShockwaveTimer = 0;
    let superShockwaveDuration = 0.48;
    const triggerSuperShockwave = (x: number, z: number, duration = 0.48) => {
      superShockwave.position.set(x, 0.12, z);
      superShockwave.scale.setScalar(0.42);
      superShockwaveTimer = duration;
      superShockwaveDuration = duration;
      superShockwaveMat.opacity = 0.92;
      superShockwave.visible = true;
    };

    // 7. Camera & Input State
    const focusTarget: 'auto' | 'w' | 'b' = 'w';
    const initialYaw = humanColorRef.current === 'b' ? Math.PI : 0;
    let targetCharCamYaw = initialYaw;
    let targetCharCamPitch = 0.58;
    let charCamYaw = initialYaw;
    let charCamPitch = 0.58;
    let charCamDist = 16.5;
    const charCamFocus = new THREE.Vector3(0, 1.5, humanColorRef.current === 'b' ? -6.0 : 6.0);

    const obsPos = new THREE.Vector3(0, 16, 24);
    let obsYaw = 0;
    let obsPitch = -0.58;
    let titleOrbitAngle = 0.38;

    const keysDown = new Set<string>();
    const justPressed = new Set<string>();
    const combatInput = new CombatInputProcessor();
    const touchActions = new Set<'leftHand' | 'rightHand' | 'grapple' | 'punch' | 'jump' | 'sprint' | 'superPunch' | 'skill'>();
    let touchMoveForward = 0;
    let touchMoveRight = 0;
    let nextTouchPunchSide: 'left' | 'right' = 'left';
    let touchSprintHeld = false;
    let touchJumpHeld = false;
    let lmbHeld = false;
    let rmbHeld = false;
    let suppressGrappleUntilRelease = false;
    let lmbJustPressed = false;
    let rmbJustPressed = false;
    let lmbJustReleased = false;
    let rmbJustReleased = false;
    let bothHeldSinceLastTick = false;
    let lmbPressedAtMs: number | null = null;
    let rmbPressedAtMs: number | null = null;
    let lastPointerX: number | null = null;
    let lastPointerY: number | null = null;
    let touchCameraPointerId: number | null = null;
    // Start active matches with Mouse Lock activated by default
    let mouseLocked = phaseRef.current === 'playing';
    let nativePointerLocked = false;
    let pointerLockWarmupEvents = 0;
    let pointerLockIgnoreUntilMs = 0;

    let toastMessage: string | null = null;
    let applyingRemoteOnlineMove = false;
    let toastTimer = 0;
    const setToast = (msg: string, duration = 2.1) => {
      toastMessage = msg;
      toastTimer = duration;
      hudDirty = true;
    };

    let lastCarriedPieceId: string | null = null;
    let lastTargetSquareKey = '';
    let cachedLegalTargets = new Set<string>();
    let hudDirty = true;
    let lastCombatHudKey = '';
    const clockRemainingMs: Record<PlayerColor, number> = {
      w: CHESS_CLOCK_START_MS,
      b: CHESS_CLOCK_START_MS,
    };
    let timeoutLoser: PlayerColor | null = null;
    let aiTauntCount = 0;
    let aiLastTauntAt = -Infinity;
    let aiEmoteLockUntil = 0;

    const toPlayerCombatHud = (c: PlayerColor): PlayerCombatHud => {
      const ch = world.characters[c];
      return {
        punchesRemaining: ch.punchesRemaining,
        cooldownSeconds: Math.ceil(ch.punchSequenceCooldown),
        nextPunchRechargeSeconds: Math.ceil(ch.punchChargeRechargeCooldown),
        superPunchCooldownSeconds: Math.ceil(ch.superPunchCooldown),
        tacticalDashCooldownSeconds: Math.ceil(ch.tacticalDashCooldown),
        energyPercent: Math.round(ch.combatEnergy),
        isGrappling: ch.grappleTargetColor !== null,
        isGrabbed: ch.grabbedByColor !== null,
        strugglePercent: Math.round(ch.grappleStruggleMeter * 100),
        glovesActive: ch.punchesRemaining > 0 && ch.punchSequenceCooldown <= 0,
      };
    };

    const buildHudSnapshot = (): HudSnapshot => {
      const hColor = humanColorRef.current;
      const aColor: PlayerColor = hColor === 'w' ? 'b' : 'w';
      const status = engine.getStatus(hColor);
      if (onlineModeRef.current) {
        status.outcomeText = status.isGameOver
          ? status.winner === hColor
            ? 'Xeque-mate — Você venceu!'
            : status.winner
              ? 'Xeque-mate — Seu adversário venceu'
              : 'Partida encerrada'
          : `${status.inCheck ? 'Xeque — ' : ''}${status.turn === hColor ? 'Sua vez' : 'Vez do adversário'}`;
      }
      if (timeoutLoser) {
        status.isGameOver = true;
        status.winner = timeoutLoser === 'w' ? 'b' : 'w';
        status.outcomeText = timeoutLoser === hColor
          ? 'Tempo esgotado — Você perdeu'
          : onlineModeRef.current
            ? 'Tempo esgotado — Seu adversário perdeu'
            : 'Tempo esgotado — Computador perdeu';
      }

      const wHud = toPlayerCombatHud('w');
      const bHud = toPlayerCombatHud('b');

      const capturedByWhite = world.capturedCount.b;
      const capturedByBlack = world.capturedCount.w;

      return {
        status,
        chessClock: {
          wMs: clockRemainingMs.w,
          bMs: clockRemainingMs.b,
          activeColor: status.isGameOver ? null : status.turn,
        },
        humanColor: hColor,
        cameraMode: world.cameraMode,
        carryingInfo: null,
        toastMessage,
        pendingPromotion: world.pendingPromotion?.color === hColor ? world.pendingPromotion : null,
        capturedByWhite,
        capturedByBlack,
        capturedByHuman: hColor === 'w' ? capturedByWhite : capturedByBlack,
        capturedByAi: aColor === 'w' ? capturedByWhite : capturedByBlack,
        focusTarget,
        mouseLocked,
        nativePointerLocked,
        aiPhase: currentAiController.phase,
        moveHistory: engine.getDetailedHistory(),
        combat: {
          w: wHud,
          b: bHud,
          human: hColor === 'w' ? wHud : bHud,
          ai: aColor === 'w' ? wHud : bHud,
        },
      };
    };

    const emitHud = (force = false) => {
      const hColor = humanColorRef.current;
      const wCh = world.characters.w;
      const bCh = world.characters.b;
      const combatKey = `${hColor}|${wCh.punchesRemaining}:${Math.ceil(
        wCh.punchSequenceCooldown,
      )}:R${Math.ceil(wCh.punchChargeRechargeCooldown)}:G${Math.ceil(wCh.superPunchCooldown)}:${Math.round(wCh.combatEnergy)}:${wCh.grappleTargetColor ?? ''}:${wCh.grabbedByColor ?? ''}:${Math.round(
        wCh.grappleStruggleMeter * 20,
      )}|${bCh.punchesRemaining}:${Math.ceil(
        bCh.punchSequenceCooldown,
      )}:R${Math.ceil(bCh.punchChargeRechargeCooldown)}:G${Math.ceil(bCh.superPunchCooldown)}:${Math.round(bCh.combatEnergy)}:${bCh.grappleTargetColor ?? ''}:${bCh.grabbedByColor ?? ''}:${Math.round(
        bCh.grappleStruggleMeter * 20,
      )}|${currentAiController.phase}|${mouseLocked ? 1 : 0}:${nativePointerLocked ? 1 : 0}`;
      if (combatKey !== lastCombatHudKey) {
        lastCombatHudKey = combatKey;
        hudDirty = true;
      }

      if (!force && !hudDirty) return;
      hudDirty = false;
      callbacksRef.current.onHudUpdate(buildHudSnapshot());
    };

    const endByTimeout = (loser: PlayerColor, notifyOnlineOpponent = true) => {
      if (timeoutLoser || engine.getStatus(humanColorRef.current).isGameOver) return false;
      timeoutLoser = loser;
      hudDirty = true;
      const snapshot = buildHudSnapshot();
      callbacksRef.current.onGameOver(snapshot);
      if (onlineModeRef.current && notifyOnlineOpponent && loser === humanColorRef.current) {
        callbacksRef.current.onOnlineTimeout(loser, { wMs: clockRemainingMs.w, bMs: clockRemainingMs.b });
      }
      return true;
    };

    const advanceChessClock = (deltaSeconds: number) => {
      if (timeoutLoser || engine.getStatus(humanColorRef.current).isGameOver) return;
      const activeColor = engine.getTurn();
      const previousSecond = Math.ceil(clockRemainingMs[activeColor] / 1000);
      clockRemainingMs[activeColor] = Math.max(0, clockRemainingMs[activeColor] - deltaSeconds * 1000);
      if (Math.ceil(clockRemainingMs[activeColor] / 1000) !== previousSecond) hudDirty = true;
      if (clockRemainingMs[activeColor] === 0 && (!onlineModeRef.current || activeColor === humanColorRef.current)) {
        endByTimeout(activeColor);
      }
    };

    const maybeAiTaunt = (aiColor: PlayerColor, capturedPiece = false) => {
      if (onlineModeRef.current) return;
      const status = engine.getStatus(humanColorRef.current);
      if (status.isGameOver || status.moveNumber < 3) return;
      const level = difficultyRef.current;
      const maxTauntsByLevel: Record<AiDifficulty, number> = { 1: 2, 2: 3, 3: 4, 4: 5 };
      const cooldownByLevel: Record<AiDifficulty, number> = { 1: 48, 2: 36, 3: 27, 4: 21 };
      if (aiTauntCount >= maxTauntsByLevel[level] || elapsed - aiLastTauntAt < cooldownByLevel[level]) return;

      const chanceBySituation: Record<AiDifficulty, { check: number; capture: number; regular: number }> = {
        1: { check: 0.3, capture: 0.38, regular: 0.08 },
        2: { check: 0.48, capture: 0.55, regular: 0.14 },
        3: { check: 0.66, capture: 0.72, regular: 0.2 },
        4: { check: 0.82, capture: 0.86, regular: 0.25 },
      };
      const situationChance = status.inCheck
        ? chanceBySituation[level].check
        : capturedPiece
          ? chanceBySituation[level].capture
          : chanceBySituation[level].regular;
      if (Math.random() > situationChance) return;

      const emotesByLevel: Record<AiDifficulty, EmoteVariant[]> = {
        1: [8, 9],
        2: [1, 5, 8, 9, 10, 11],
        3: [1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
        4: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      };
      const emotes = emotesByLevel[level];
      const variant = emotes[Math.floor(Math.random() * emotes.length)];
      const character = world.characters[aiColor];
      if (
        character.isKnockedDown || character.stunTimer > 0 || character.grappleTargetColor ||
        character.grabbedByColor || character.leftHand.grabbedPieceId || character.rightHand.grabbedPieceId
      ) return;
      const duration = getEmoteDurationSeconds(variant);
      character.emoteTimer = duration;
      character.emoteVariant = variant;
      aiEmoteLockUntil = elapsed + duration;
      aiLastTauntAt = elapsed;
      aiTauntCount += 1;
      soundFX.playEmoteByVariant(variant, duration);
      hudDirty = true;
    };

    const handlePhysicsEvents = (events: PhysicsEvent[]) => {
      const hColor = humanColorRef.current;
      for (const ev of events) {
        if (ev.type === 'jump') {
          soundFX.playJump();
          spawnBurst(ev.x ?? 0, 0, ev.z ?? 0, 5, 2.5);
        } else if (ev.type === 'land') {
          soundFX.playLand();
          spawnBurst(ev.x ?? 0, 0, ev.z ?? 0, 6, 3.0);
        } else if (ev.type === 'grab') {
          soundFX.playGrab();
          hudDirty = true;
        } else if (ev.type === 'release_valid') {
          soundFX.playPlaceValid();
          spawnBurst(ev.x ?? 0, 0, ev.z ?? 0, 12, 4.4);
          if (
            onlineModeRef.current &&
            !applyingRemoteOnlineMove &&
            ev.color === humanColorRef.current &&
            ev.outcome?.accepted &&
            ev.from && ev.to
          ) {
            callbacksRef.current.onOnlineMove({
              from: ev.from,
              to: ev.to,
              color: ev.color,
              promotion: ev.outcome.promotedTo as OnlineMove['promotion'],
              clock: { wMs: clockRemainingMs.w, bMs: clockRemainingMs.b },
            });
          }
          hudDirty = true;
          const st = engine.getStatus(hColor);
          if (!st.isGameOver && ev.color && ev.color !== hColor) {
            maybeAiTaunt(ev.color, Boolean(ev.outcome?.capturedPieceId));
          }
          if (st.isGameOver) {
            if (st.winner === hColor) {
              soundFX.playVictory();
            } else {
              soundFX.playDefeat();
            }
            callbacksRef.current.onGameOver(buildHudSnapshot());
          }
        } else if (ev.type === 'release_invalid') {
          soundFX.playPlaceInvalid();
          hudDirty = true;
        } else if (ev.type === 'capture') {
          soundFX.playCapture();
          spawnBurst(ev.x ?? 0, 0.6, ev.z ?? 0, 16, 6.0);
          hudDirty = true;
        } else if (ev.type === 'wrong_color' || ev.type === 'wrong_turn') {
          // Visual feedback is handled directly on the 3D board without technical text overlays
        } else if (ev.type === 'promotion_needed') {
          if (ev.color === hColor) {
            releaseMouseLock(false);
          }
          hudDirty = true;
        } else if (ev.type === 'punch_swing') {
          soundFX.playPunchSwing();
          hudDirty = true;
        } else if (ev.type === 'super_punch_swing') {
          soundFX.playPunchSwing();
          spawnBurst(ev.x ?? 0, 1.25, ev.z ?? 0, 18, 6.8);
          triggerSuperShockwave(ev.x ?? 0, ev.z ?? 0, 0.32);
          hudDirty = true;
        } else if (ev.type === 'punch_hit') {
          soundFX.playPunchHit(Boolean(ev.knockdown || ev.combo));
          const burstCount = ev.superPunch ? 42 : ev.combo ? 18 : ev.knockdown ? 12 : 6;
          const burstSpeed = ev.superPunch ? 10.5 : ev.combo ? 6.2 : ev.knockdown ? 4.8 : 3.2;
          spawnBurst(ev.x ?? 0, 1.4, ev.z ?? 0, burstCount, burstSpeed);
          if (ev.superPunch) triggerSuperShockwave(ev.x ?? 0, ev.z ?? 0, 0.56);
          hudDirty = true;
        } else if (ev.type === 'piece_punch_hit') {
          soundFX.playPunchHit(Boolean(ev.superPunch));
          spawnBurst(ev.x ?? 0, 0.62, ev.z ?? 0, ev.superPunch ? 20 : 10, ev.superPunch ? 6.3 : 3.8);
          hudDirty = true;
        } else if (ev.type === 'skill_dash') {
          soundFX.playTacticalDash();
          spawnBurst(ev.x ?? 0, 0.55, ev.z ?? 0, 12, 4.5);
          hudDirty = true;
        } else if (ev.type === 'combat_drop') {
          if (ev.color === hColor) suppressGrappleUntilRelease = true;
          hudDirty = true;
        } else if (ev.type === 'grapple_attempt') {
          soundFX.playPunchSwing();
        } else if (ev.type === 'grapple_start') {
          soundFX.playGrappleGrab();
          spawnBurst(ev.x ?? 0, 1.35, ev.z ?? 0, 8, 3.2);
          hudDirty = true;
        } else if (ev.type === 'grapple_break') {
          soundFX.playGrappleBreak();
          spawnBurst(ev.x ?? 0, 1.35, ev.z ?? 0, 12, 4.2);
          hudDirty = true;
        } else if (ev.type === 'grapple_release') {
          hudDirty = true;
        }
      }
    };

    const applyCursorVisibility = (locked: boolean) => {
      canvas.style.cursor = locked ? 'none' : '';
      document.body.style.cursor = nativePointerLocked ? 'none' : '';
    };

    const requestBrowserPointerLock = () => {
      try {
        const res = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            nativePointerLocked = false;
            hudDirty = true;
            emitHud(true);
          });
        }
      } catch {
        nativePointerLocked = false;
      }
    };

    const canAcceptGameplayInput = () => {
      const currentPhase = phaseRef.current;
      return currentPhase === 'playing' || (
        onlineModeRef.current && (currentPhase === 'paused' || currentPhase === 'settings')
      );
    };

    const acquireMouseLock = (options?: { silentToast?: boolean; requestNative?: boolean; bypassPhaseCheck?: boolean }) => {
      const silentToast = options?.silentToast ?? false;
      const requestNative = options?.requestNative ?? true;
      const bypassPhaseCheck = options?.bypassPhaseCheck ?? false;
      if (
        (!bypassPhaseCheck && !canAcceptGameplayInput()) ||
        world.cameraMode !== 'character' ||
        world.pendingPromotion?.color === humanColorRef.current
      ) {
        return;
      }
      mouseLocked = true;
      nativePointerLocked = document.pointerLockElement === canvas;
      pointerLockWarmupEvents = nativePointerLocked ? 2 : 0;
      pointerLockIgnoreUntilMs = performance.now() + 90;
      lastPointerX = null;
      lastPointerY = null;
      applyCursorVisibility(true);
      if (!silentToast) {
        setToast('Mira travada — Mova o mouse para girar a câmera (ESC ou CTRL para destravar)', 2.0);
      }
      hudDirty = true;
      emitHud(true);

      if (requestNative && document.pointerLockElement !== canvas) {
        requestBrowserPointerLock();
      }
    };

    const releaseMouseLock = (showToast = true) => {
      const wasLocked = mouseLocked || nativePointerLocked || document.pointerLockElement === canvas;
      mouseLocked = false;
      nativePointerLocked = false;
      pointerLockWarmupEvents = 0;
      pointerLockIgnoreUntilMs = performance.now() + 80;
      lastPointerX = null;
      lastPointerY = null;
      applyCursorVisibility(false);
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock?.();
        } catch {
          // Ignore exitPointerLock errors
        }
      }
      if (wasLocked) {
        if (showToast) {
          setToast('Mira destravada — Controles da tela liberados', 1.5);
        }
        hudDirty = true;
        emitHud(true);
      }
    };

    const toggleObserver = () => {
      if (world.cameraMode !== 'character') {
        const evs: PhysicsEvent[] = [];
        setCameraMode(world, 'character', evs);
        handlePhysicsEvents(evs);
        hudDirty = true;
        emitHud(true);
      }
    };

    const swapPromotedPieceMesh = (
      pieceId: string,
      pieceType: Exclude<PieceType, 'p' | 'k'>,
      color: PlayerColor,
    ) => {
      const oldMesh = pieceMeshes.get(pieceId);
      if (oldMesh) {
        scene.remove(oldMesh);
      }
      const newMesh = buildChessPieceGroup(pieceType, color, localAssets, !isSoftwareGl);
      const pState = world.pieces.get(pieceId);
      if (pState) {
        newMesh.position.set(pState.x, pState.y, pState.z);
      }
      scene.add(newMesh);
      pieceMeshes.set(pieceId, newMesh);
    };

    controllerRef.current = {
      resetMatch: (nextHumanColor?: PlayerColor, options?: { lockMouse?: boolean; onlineMode?: boolean }) => {
        const hColor = nextHumanColor ?? humanColorRef.current;
        humanColorRef.current = hColor;
        onlineModeRef.current = options?.onlineMode ?? false;
        pendingOnlineFrame = null;
        remoteRenderFrames.length = 0;
        remoteOnlineInput = ONLINE_IDLE_INPUT;
        lastOnlineFrameSentAt = 0;
        localEmoteWasActive = false;
        remoteEmoteWasActive = false;
        remoteEmoteVariant = null;
        remoteDashWasActive = false;
        soundFX.stopEmoteMusic();
        remoteEmoteSoundFX.stopEmoteMusic();
        const aColor: PlayerColor = hColor === 'w' ? 'b' : 'w';
        const lockMouse = options?.lockMouse ?? true;

        engine.reset();
        clockRemainingMs.w = CHESS_CLOCK_START_MS;
        clockRemainingMs.b = CHESS_CLOCK_START_MS;
        timeoutLoser = null;
        aiTauntCount = 0;
        aiLastTauntAt = -Infinity;
        aiEmoteLockUntil = 0;
        world = createWorldPhysics(engine);
        currentAiController.reset(aColor);
        combatInput.reset();
        touchActions.clear();
        nextTouchPunchSide = 'left';
        touchMoveForward = 0;
        touchMoveRight = 0;
        touchSprintHeld = false;
        touchJumpHeld = false;
        touchCameraPointerId = null;
        keysDown.clear();
        justPressed.clear();
        lmbHeld = false;
        rmbHeld = false;
        lmbJustPressed = false;
        rmbJustPressed = false;
        lmbJustReleased = false;
        rmbJustReleased = false;
        bothHeldSinceLastTick = false;
        lmbPressedAtMs = null;
        rmbPressedAtMs = null;
        rebuildAllPieceMeshes();
        lastCarriedPieceId = null;
        lastTargetSquareKey = '';
        cachedLegalTargets.clear();
        for (const pad of legalSquarePads.values()) pad.visible = false;
        dropPreviewMesh.visible = false;
        checkHighlightGroup.visible = false;

        const startYaw = hColor === 'b' ? Math.PI : 0;
        const startZ = hColor === 'b' ? -6.0 : 6.0;
        targetCharCamYaw = startYaw;
        targetCharCamPitch = 0.58;
        charCamYaw = startYaw;
        charCamPitch = 0.58;
        charCamDist = 16.5;
        charCamFocus.set(0, 1.5, startZ);

        // Position gameplay camera immediately behind player so first frame is properly framed
        const desired = computeThirdPersonCameraPosition(
          charCamFocus,
          charCamYaw,
          charCamPitch,
          charCamDist,
        );
        camera.position.set(desired.x, desired.y, desired.z);
        camera.lookAt(charCamFocus);

        toastMessage = null;
        if (lockMouse) {
          acquireMouseLock({ silentToast: true, requestNative: true, bypassPhaseCheck: true });
        } else {
          releaseMouseLock(false);
        }
        hudDirty = true;
        emitHud(true);
      },
      enableMouseLock: (requestNativePointerLock = true) => {
        acquireMouseLock({
          silentToast: true,
          requestNative: requestNativePointerLock,
          bypassPhaseCheck: true,
        });
      },
      unlockMouseLock: () => {
        releaseMouseLock(true);
      },
      toggleMouseLock: () => {
        if (nativePointerLocked || document.pointerLockElement === canvas) {
          releaseMouseLock(true);
        } else {
          acquireMouseLock({ silentToast: false, requestNative: true });
        }
      },
      toggleObserverMode: () => toggleObserver(),
      setObserverMode: () => toggleObserver(),
      cycleFocusTarget: () => {},
      choosePromotion: (pieceType: Exclude<PieceType, 'p' | 'k'>) => {
        const pending = world.pendingPromotion;
        if (!pending) return;
        const evs: PhysicsEvent[] = [];
        const ok = completePendingPromotion(world, engine, pieceType, evs);
        if (ok) {
          swapPromotedPieceMesh(pending.pieceId, pieceType, pending.color);
          handlePhysicsEvents(evs);
          emitHud(true);
        }
      },
      openEmoteWheel: () => openEmoteWheelRef.current(),
      setTouchMovement: (forward: number, right: number) => {
        touchMoveForward = clampValue(forward, -1, 1);
        touchMoveRight = clampValue(right, -1, 1);
      },
      setTouchAction: (action, pressed) => setTouchAction(action, pressed),
      applyOnlineMove: (move: OnlineMove) => {
        if (
          !onlineModeRef.current ||
          timeoutLoser !== null ||
          move.color === humanColorRef.current ||
          engine.getTurn() !== move.color ||
          world.pendingPromotion
        ) {
          return false;
        }
        const record = engine.getPieceAt(move.from);
        if (!record || record.color !== move.color) return false;
        const physicsPiece = world.pieces.get(record.id);
        if (!physicsPiece) return false;
        const outcome = engine.tryMove(move.from, move.to, move.promotion);
        if (!outcome.accepted || !outcome.movedPieceId) return false;

        if (move.clock) {
          clockRemainingMs.w = move.clock.wMs;
          clockRemainingMs.b = move.clock.bMs;
        }

        if (outcome.promotedTo && move.promotion) physicsPiece.type = move.promotion;
        const events: PhysicsEvent[] = [];
        applyingRemoteOnlineMove = true;
        try {
          applyAcceptedMoveToPhysics(physicsPiece, outcome, world, events);
          if (outcome.promotedTo && move.promotion) {
            swapPromotedPieceMesh(outcome.movedPieceId, move.promotion, move.color);
          }
          handlePhysicsEvents(events);
        } finally {
          applyingRemoteOnlineMove = false;
        }
        hudDirty = true;
        emitHud(true);
        return true;
      },
      applyOnlineTimeout: (color: PlayerColor, clock?: { wMs: number; bMs: number }) => {
        if (!onlineModeRef.current || color === humanColorRef.current || engine.getTurn() !== color) return false;
        if (clock) {
          clockRemainingMs.w = clock.wMs;
          clockRemainingMs.b = clock.bMs;
        }
        return endByTimeout(color, false);
      },
      applyOnlineFrame: (frame: OnlineArenaFrame) => {
        if (!onlineModeRef.current || frame.actor.color === humanColorRef.current) return false;
        const receivedAt = performance.now();
        const localColor = humanColorRef.current;
        const localCharacter = world.characters[localColor];
        const localHeldIds = new Set(
          [localCharacter.leftHand.grabbedPieceId, localCharacter.rightHand.grabbedPieceId]
            .filter((id): id is string => Boolean(id)),
        );
        const consistentPieceFrames = frame.pieces.filter((pieceFrame) => {
          const logicalPiece = engine.getPieceById(pieceFrame.id);
          return Boolean(
            logicalPiece &&
            logicalPiece.captured === pieceFrame.captured &&
            (logicalPiece.captured || logicalPiece.square === pieceFrame.originSquare),
          );
        });
        const remoteActor = copyOnlineCharacter(frame.actor);
        const remoteHeldIds = new Set(
          consistentPieceFrames
            .filter((pieceFrame) => pieceFrame.heldBy === frame.actor.color && !pieceFrame.captured)
            .map((pieceFrame) => pieceFrame.id),
        );
        for (const hand of [remoteActor.leftHand, remoteActor.rightHand]) {
          const heldId = hand.grabbedPieceId;
          if (!heldId) continue;
          const physicalPiece = world.pieces.get(heldId);
          const logicalPiece = engine.getPieceById(heldId);
          if (
            !remoteHeldIds.has(heldId) || !physicalPiece || !logicalPiece || physicalPiece.captured || logicalPiece.captured ||
            physicalPiece.heldBy === localColor || localHeldIds.has(heldId)
          ) {
            hand.grabbedPieceId = null;
            hand.reaching = false;
            hand.reachBlend = 0;
          } else {
            hand.reaching = true;
            hand.reachBlend = Math.max(hand.reachBlend, 0.9);
          }
        }
        const actorHeldIds = new Set(
          [remoteActor.leftHand.grabbedPieceId, remoteActor.rightHand.grabbedPieceId]
            .filter((id): id is string => Boolean(id)),
        );
        const safeFrame: OnlineArenaFrame = {
          ...frame,
          actor: remoteActor,
          pieces: consistentPieceFrames.filter((pieceFrame) =>
            pieceFrame.heldBy !== frame.actor.color || actorHeldIds.has(pieceFrame.id),
          ),
        };
        remoteRenderFrames.push({ frame: safeFrame, receivedAt });
        while (remoteRenderFrames.length > 24 || (
          remoteRenderFrames.length > 2 && receivedAt - remoteRenderFrames[0].receivedAt > 1800
        )) {
          remoteRenderFrames.shift();
        }
        pendingOnlineFrame = safeFrame;
        return true;
      },
      reinitialize: () => {
        setInitAttempt((n) => n + 1);
      },
    };

    // 8. Input Listeners
    const onPointerLockChange = () => {
      const lockedToCanvas = document.pointerLockElement === canvas;
      if (lockedToCanvas) {
        nativePointerLocked = true;
        mouseLocked = true;
        pointerLockWarmupEvents = 2;
        pointerLockIgnoreUntilMs = performance.now() + 140;
        lastPointerX = null;
        lastPointerY = null;
        applyCursorVisibility(true);
        hudDirty = true;
        emitHud(true);
      } else if (nativePointerLocked) {
        nativePointerLocked = false;
        mouseLocked = false;
        pointerLockWarmupEvents = 0;
        pointerLockIgnoreUntilMs = performance.now() + 80;
        lastPointerX = null;
        lastPointerY = null;
        applyCursorVisibility(false);
        hudDirty = true;
        emitHud(true);
      }
    };

    const onPointerLockError = () => {
      nativePointerLocked = false;
      pointerLockWarmupEvents = 0;
      hudDirty = true;
      emitHud(true);
    };

    soundFX.preloadSkeletonShield();
    soundFX.preloadMacarena();
    soundFX.preloadMoonwalk();
    soundFX.preloadLaughTaunt();
    soundFX.preloadCrybabyTaunt();
    soundFX.preloadCossackDance();
    soundFX.preloadDizzySpin();
    remoteEmoteSoundFX.preloadSkeletonShield();
    remoteEmoteSoundFX.preloadMacarena();
    remoteEmoteSoundFX.preloadMoonwalk();
    remoteEmoteSoundFX.preloadLaughTaunt();
    remoteEmoteSoundFX.preloadCrybabyTaunt();
    remoteEmoteSoundFX.preloadCossackDance();
    remoteEmoteSoundFX.preloadDizzySpin();

    const triggerDanceEmote = (variant: EmoteVariant) => {
      const character = world.characters[humanColorRef.current];
      if (
        character.isKnockedDown ||
        character.stunTimer > 0 ||
        character.grappleTargetColor ||
        character.grabbedByColor ||
        character.leftHand.grabbedPieceId ||
        character.rightHand.grabbedPieceId
      ) {
        return;
      }
      const duration = getEmoteDurationSeconds(variant);
      character.emoteTimer = duration;
      character.emoteVariant = variant;
      soundFX.playEmoteByVariant(variant, duration);
    };
    performEmoteRef.current = triggerDanceEmote;

    const finishEmoteWheel = (selectedVariant: EmoteVariant | null) => {
      const shouldRestoreAim = emoteWheelWasAimLockedRef.current || selectedVariant !== null;
      emoteWheelWasAimLockedRef.current = false;
      emoteWheelOpenRef.current = false;
      emoteWheelSelectedRef.current = null;
      setEmoteWheelOpen(false);
      setEmoteWheelSelected(null);
      if (selectedVariant !== null) performEmoteRef.current(selectedVariant);
      if (shouldRestoreAim) {
        acquireMouseLock({ silentToast: true, requestNative: true });
      }
    };
    finishEmoteWheelRef.current = finishEmoteWheel;

    const openEmoteWheel = () => {
      if (!canAcceptGameplayInput() || emoteWheelOpenRef.current) return;
      emoteWheelWasAimLockedRef.current =
        mouseLocked || nativePointerLocked || document.pointerLockElement === canvas;
      emoteWheelOpenRef.current = true;
      emoteWheelSelectedRef.current = null;
      setEmoteWheelOpen(true);
      setEmoteWheelSelected(null);
      if (mouseLocked || nativePointerLocked || document.pointerLockElement === canvas) {
        releaseMouseLock(false);
      }
    };
    openEmoteWheelRef.current = openEmoteWheel;

    const onKeyDown = (e: KeyboardEvent) => {
      if (!canAcceptGameplayInput()) return;

      if (e.code === 'KeyR') {
        e.preventDefault();
        if (!e.repeat) openEmoteWheelRef.current();
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (phaseRef.current !== 'playing') return;
        if (mouseLocked || document.pointerLockElement === canvas) {
          releaseMouseLock(true);
          return;
        }
        keysDown.clear();
        combatInput.reset();
        lmbHeld = false;
        rmbHeld = false;
        lmbJustPressed = false;
        rmbJustPressed = false;
        callbacksRef.current.onPauseRequest();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
      }

      if (!e.repeat) {
        if (e.code === 'KeyG') {
          const localCharacter = world.characters[humanColorRef.current];
          if (localCharacter.punchSequenceCooldown > 0) {
            setToast('Os socos ainda estão recarregando.', 1.4);
          } else if (localCharacter.punchesRemaining < 3) {
            setToast('O super soco precisa de 3 cargas.', 1.6);
          } else if (localCharacter.superPunchCooldown > 0) {
            setToast(`Super soco em recarga: ${Math.ceil(localCharacter.superPunchCooldown)}s.`, 1.6);
          } else {
            justPressed.add(e.code);
          }
        } else {
          justPressed.add(e.code);
        }
        if (
          (e.code === 'ControlLeft' || e.code === 'ControlRight') &&
          world.cameraMode === 'character' &&
          !world.pendingPromotion
        ) {
          e.preventDefault();
          if (mouseLocked || document.pointerLockElement === canvas) {
            releaseMouseLock(true);
          } else {
            acquireMouseLock({ silentToast: false, requestNative: true });
          }
        }
      }
      keysDown.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
      if (e.code !== 'KeyR' || !emoteWheelOpenRef.current) return;
      const selectedVariant = emoteWheelSelectedRef.current;
      finishEmoteWheelRef.current(selectedVariant);
    };

    const onBlurOrHide = () => {
      emoteWheelOpenRef.current = false;
      emoteWheelSelectedRef.current = null;
      emoteWheelWasAimLockedRef.current = false;
      setEmoteWheelOpen(false);
      setEmoteWheelSelected(null);
      keysDown.clear();
      justPressed.clear();
      combatInput.reset();
      touchActions.clear();
      touchMoveForward = 0;
      touchMoveRight = 0;
      touchSprintHeld = false;
      touchJumpHeld = false;
      touchCameraPointerId = null;
      lmbHeld = false;
      rmbHeld = false;
      lmbJustPressed = false;
      rmbJustPressed = false;
      lmbJustReleased = false;
      rmbJustReleased = false;
      bothHeldSinceLastTick = false;
      lmbPressedAtMs = null;
      rmbPressedAtMs = null;
      lastPointerX = null;
      lastPointerY = null;
      if (mouseLocked || nativePointerLocked) {
        releaseMouseLock(false);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!canAcceptGameplayInput()) return;
      const nowMs = performance.now();
      if (e.button === 0) {
        lmbHeld = true;
        lmbJustPressed = true;
        lmbPressedAtMs = nowMs;
        if (rmbHeld) bothHeldSinceLastTick = true;
        combatInput.recordMouseDown('left', nowMs);
      }
      if (e.button === 2) {
        rmbHeld = true;
        rmbJustPressed = true;
        rmbPressedAtMs = nowMs;
        if (lmbHeld) bothHeldSinceLastTick = true;
        combatInput.recordMouseDown('right', nowMs);
      }
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      if (
        mouseLocked &&
        world.cameraMode === 'character' &&
        !world.pendingPromotion &&
        document.pointerLockElement !== canvas
      ) {
        requestBrowserPointerLock();
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      const nowMs = performance.now();
      if (e.button === 0) {
        lmbHeld = false;
        lmbJustReleased = true;
        combatInput.recordMouseUp('left', nowMs);
      }
      if (e.button === 2) {
        rmbHeld = false;
        rmbJustReleased = true;
        combatInput.recordMouseUp('right', nowMs);
      }
    };

    const setTouchHand = (side: 'left' | 'right', pressed: boolean) => {
      const nowMs = performance.now();
      if (side === 'left') {
        if (lmbHeld === pressed) return;
        lmbHeld = pressed;
        if (pressed) {
          lmbJustPressed = true;
          lmbPressedAtMs = nowMs;
          if (rmbHeld) bothHeldSinceLastTick = true;
          combatInput.recordMouseDown('left', nowMs);
        } else {
          lmbJustReleased = true;
          combatInput.recordMouseUp('left', nowMs);
        }
      } else {
        if (rmbHeld === pressed) return;
        rmbHeld = pressed;
        if (pressed) {
          rmbJustPressed = true;
          rmbPressedAtMs = nowMs;
          if (lmbHeld) bothHeldSinceLastTick = true;
          combatInput.recordMouseDown('right', nowMs);
        } else {
          rmbJustReleased = true;
          combatInput.recordMouseUp('right', nowMs);
        }
      }
    };

    const setTouchAction = (
      action: 'leftHand' | 'rightHand' | 'grapple' | 'punch' | 'jump' | 'sprint' | 'superPunch' | 'skill',
      pressed: boolean,
    ) => {
      if (touchActions.has(action) === pressed) return;
      if (pressed) touchActions.add(action);
      else touchActions.delete(action);

      if (action === 'leftHand') {
        setTouchHand('left', pressed);
      } else if (action === 'rightHand') {
        setTouchHand('right', pressed);
      } else if (action === 'grapple') {
        setTouchHand('left', pressed);
        setTouchHand('right', pressed);
      } else if (action === 'punch' && pressed) {
        const side = nextTouchPunchSide;
        nextTouchPunchSide = side === 'left' ? 'right' : 'left';
        const nowMs = performance.now();
        combatInput.recordMouseDown(side, nowMs);
        combatInput.recordMouseUp(side, nowMs);
      } else if (action === 'jump') {
        touchJumpHeld = pressed;
        if (pressed) {
          justPressed.add('Space');
          keysDown.add('Space');
        } else {
          keysDown.delete('Space');
        }
      } else if (action === 'sprint') {
        touchSprintHeld = pressed;
      } else if (action === 'superPunch' && pressed) {
        const localCharacter = world.characters[humanColorRef.current];
        if (localCharacter.punchSequenceCooldown > 0) {
          setToast('Os socos ainda estão recarregando.', 1.4);
        } else if (localCharacter.punchesRemaining < 3) {
          setToast('O super soco precisa de 3 cargas.', 1.6);
        } else if (localCharacter.superPunchCooldown > 0) {
          setToast(`Super soco em recarga: ${Math.ceil(localCharacter.superPunchCooldown)}s.`, 1.6);
        } else {
          justPressed.add('KeyG');
        }
      } else if (action === 'skill' && pressed) {
        justPressed.add('KeyE');
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!canAcceptGameplayInput()) return;

      const isNativeLocked = document.pointerLockElement === canvas;
      if (!isNativeLocked && e.target instanceof Element && e.target.closest('button, [data-hud-interactive]')) {
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        return;
      }

      const nowMs = performance.now();
      let dx = 0;
      let dy = 0;

      if (isNativeLocked) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
        if (pointerLockWarmupEvents > 0) {
          pointerLockWarmupEvents -= 1;
          if (Math.hypot(dx, dy) > 20 || nowMs < pointerLockIgnoreUntilMs) {
            return;
          }
        }
        if (nowMs < pointerLockIgnoreUntilMs && Math.hypot(dx, dy) > 30) {
          return;
        }
        // Discard anomalous browser focus/warp jumps during native pointer lock
        if (Math.hypot(dx, dy) > 220) {
          return;
        }
      } else {
        if (lastPointerX === null || lastPointerY === null) {
          lastPointerX = e.clientX;
          lastPointerY = e.clientY;
          return;
        }
        dx = e.clientX - lastPointerX;
        dy = e.clientY - lastPointerY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;

        if (dx === 0 && dy === 0 && (e.movementX || e.movementY)) {
          dx = e.movementX || 0;
          dy = e.movementY || 0;
        }
        if (nowMs < pointerLockIgnoreUntilMs && Math.hypot(dx, dy) > 40) {
          return;
        }
        dx = clampValue(dx, -85, 85);
        dy = clampValue(dy, -85, 85);
      }

      if (world.cameraMode === 'character') {
        if (!mouseLocked && !isNativeLocked) {
          return;
        }
        const baseSens = sensitivityRef.current || 1.0;
        const lockSens = mouseLockSensRef.current || 1.0;
        const sens = mouseLocked || isNativeLocked ? baseSens * lockSens : baseSens;
        const nextOrbit = applyMouseLookDelta(
          { yaw: targetCharCamYaw, pitch: targetCharCamPitch },
          dx,
          dy,
          0.0042 * sens,
          0.0036 * sens,
        );
        targetCharCamYaw = nextOrbit.yaw;
        targetCharCamPitch = nextOrbit.pitch;
      } else {
        dx = clampValue(dx, -60, 60);
        dy = clampValue(dy, -60, 60);
        if (rmbHeld || isNativeLocked) {
          obsYaw -= dx * 0.0048;
          obsPitch = THREE.MathUtils.clamp(obsPitch - dy * 0.0042, -1.48, 1.48);
        }
      }
    };

    const onTouchCameraPointerDown = (e: PointerEvent) => {
      if (!canAcceptGameplayInput() || e.pointerType !== 'touch') return;
      e.preventDefault();
      touchCameraPointerId = e.pointerId;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Some embedded browsers do not support pointer capture on WebGL canvases.
      }
    };

    const onTouchCameraPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || e.pointerId !== touchCameraPointerId) return;
      e.preventDefault();
      if (lastPointerX === null || lastPointerY === null) {
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        return;
      }
      const dx = clampValue(e.clientX - lastPointerX, -85, 85);
      const dy = clampValue(e.clientY - lastPointerY, -85, 85);
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      if (world.cameraMode === 'character') {
        const sens = sensitivityRef.current || 1.0;
        const nextOrbit = applyMouseLookDelta(
          { yaw: targetCharCamYaw, pitch: targetCharCamPitch },
          dx,
          dy,
          0.0042 * sens,
          0.0036 * sens,
        );
        targetCharCamYaw = nextOrbit.yaw;
        targetCharCamPitch = nextOrbit.pitch;
      } else {
        obsYaw -= dx * 0.0048;
        obsPitch = THREE.MathUtils.clamp(obsPitch - dy * 0.0042, -1.48, 1.48);
      }
    };

    const onTouchCameraPointerEnd = (e: PointerEvent) => {
      if (e.pointerId !== touchCameraPointerId) return;
      touchCameraPointerId = null;
      lastPointerX = null;
      lastPointerY = null;
    };

    const onWheel = (e: WheelEvent) => {
      if (!canAcceptGameplayInput()) return;
      e.preventDefault();
      if (world.cameraMode === 'character') {
        charCamDist = clampValue(charCamDist + e.deltaY * 0.012, CHAR_CAM_MIN_DIST, CHAR_CAM_MAX_DIST);
      } else {
        const cosP = Math.cos(obsPitch);
        const lookX = -Math.sin(obsYaw) * cosP;
        const lookY = Math.sin(obsPitch);
        const lookZ = -Math.cos(obsYaw) * cosP;
        const zoomStep = -e.deltaY * 0.02;
        obsPos.x = THREE.MathUtils.clamp(obsPos.x + lookX * zoomStep, -48, 48);
        obsPos.y = THREE.MathUtils.clamp(obsPos.y + lookY * zoomStep, 1.4, 42);
        obsPos.z = THREE.MathUtils.clamp(obsPos.z + lookZ * zoomStep, -48, 48);
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer?.setSize(w, h);
      renderer?.render(scene, camera);
    };

    emitLoadState(advanceLoadingStage(loadState, 'finalize_settings'));
    await yieldInitFrame();
    if (disposed || !renderer) return;

    let lastTime = performance.now();
    let elapsed = 0;

    const scheduleNextTick = () => {
      if (disposed || contextLost) return;
      if (pendingLoopKind !== 'none') return;
      if (!isSoftwareGl && document.visibilityState === 'hidden') return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        pendingLoopKind = 'raf';
        frameId = requestAnimationFrame(tick);
      }
    };

    const ensureLoopActive = () => {
      if (disposed || contextLost) return;
      lastTime = performance.now();
      scheduleNextTick();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        onBlurOrHide();
        if (!isSoftwareGl) {
          clearScheduledTick();
        }
      } else {
        ensureLoopActive();
      }
    };

    const onWindowFocus = () => {
      ensureLoopActive();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      clearScheduledTick();
    };

    const onContextRestored = () => {
      contextLost = false;
      ensureLoopActive();
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlurOrHide);
    window.addEventListener('focus', onWindowFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('resize', onResize);

    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('pointerdown', onTouchCameraPointerDown);
    canvas.addEventListener('pointermove', onTouchCameraPointerMove);
    canvas.addEventListener('pointerup', onTouchCameraPointerEnd);
    canvas.addEventListener('pointercancel', onTouchCameraPointerEnd);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    cleanupListeners = () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlurOrHide);
      window.removeEventListener('focus', onWindowFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('resize', onResize);

      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('pointerdown', onTouchCameraPointerDown);
      canvas.removeEventListener('pointermove', onTouchCameraPointerMove);
      canvas.removeEventListener('pointerup', onTouchCameraPointerEnd);
      canvas.removeEventListener('pointercancel', onTouchCameraPointerEnd);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      applyCursorVisibility(false);
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock?.();
        } catch {
          // Ignore exit errors
        }
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    if (phaseRef.current === 'playing') {
      const desired = computeThirdPersonCameraPosition(
        charCamFocus,
        charCamYaw,
        charCamPitch,
        charCamDist,
      );
      camera.position.set(desired.x, desired.y, desired.z);
      camera.lookAt(charCamFocus);
      applyCursorVisibility(mouseLocked);
    } else {
      camera.position.set(Math.sin(titleOrbitAngle) * 28.5, 15.0, Math.cos(titleOrbitAngle) * 28.5);
      camera.lookAt(0, 1.2, 0);
    }

    emitHud(true);

    // 9. Simulation & Render Loop (paced via afterDraw on software WebGL)
    function afterDraw(cb: () => void) {
      if (!renderer || disposed || contextLost) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed || contextLost) {
          pendingLoopKind = 'none';
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          pendingLoopKind = 'timeout';
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          pendingLoopKind = 'timeout';
          frameId = window.setTimeout(cb, 16);
        }
      };
      pendingLoopKind = 'timeout';
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      pendingLoopKind = 'none';
      if (disposed || contextLost) return;
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - lastTime) / 1000);
      lastTime = now;
      const dt = Math.min(rawDt, 0.75);
      elapsed += dt;

      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) {
          toastMessage = null;
          hudDirty = true;
        }
      }

      const curPhase = phaseRef.current;
      const keepOnlineMatchRunning =
        onlineModeRef.current && (curPhase === 'paused' || curPhase === 'settings');
      const gameIsSimulating = curPhase === 'playing' || keepOnlineMatchRunning;
      const inMenuShowcase = isMenuShowcasePhase(curPhase) && !gameIsSimulating;

      // Smoothly transition atmosphere between dark-navy cyan menu showcase and active match
      const targetBg = inMenuShowcase ? MENU_BG_COLOR : GAME_BG_COLOR;
      bgColor.lerp(targetBg, 1 - Math.exp(-4.0 * dt));
      (scene.background as THREE.Color).copy(bgColor);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(bgColor);
      }
      rimLight.color.lerp(inMenuShowcase ? MENU_RIM_COLOR : GAME_RIM_COLOR, 1 - Math.exp(-4.0 * dt));

      const hColor = humanColorRef.current;
      const aColor: PlayerColor = hColor === 'w' ? 'b' : 'w';
      currentAiController.setAiColor(aColor);

      if (inMenuShowcase) {
        // Slowly rotate camera smoothly around vertical axis of the 3D chessboard
        titleOrbitAngle += dt * 0.14;
        camera.position.set(
          Math.sin(titleOrbitAngle) * 28.5,
          15.0 + Math.sin(elapsed * 0.35) * 0.6,
          Math.cos(titleOrbitAngle) * 28.5,
        );
        camera.lookAt(0, 1.2, 0);
      } else if (gameIsSimulating) {
        if (onlineModeRef.current && pendingOnlineFrame) {
          const frame = pendingOnlineFrame;
          pendingOnlineFrame = null;
          const localColor = humanColorRef.current;
          const remoteColor: PlayerColor = localColor === 'w' ? 'b' : 'w';
          if (frame.actor.color === remoteColor) {
            const remoteCharacter = world.characters[remoteColor];
            Object.assign(remoteCharacter, copyOnlineCharacter(frame.actor));
            remoteOnlineInput = {
              ...ONLINE_IDLE_INPUT,
              leftHandHeld: Boolean(frame.actor.leftHand.prevHeld || frame.actor.leftHand.grabbedPieceId),
              rightHandHeld: Boolean(frame.actor.rightHand.prevHeld || frame.actor.rightHand.grabbedPieceId),
              grappleHeld: Boolean(frame.actor.grappleTargetColor),
            };
            if (frame.affected?.color === localColor) {
              Object.assign(world.characters[localColor], copyOnlineCharacter(frame.affected));
            }
            for (const pieceFrame of frame.pieces) {
              const piece = world.pieces.get(pieceFrame.id);
              if (!piece) continue;
              const localStillHoldsPiece = piece.heldBy === localColor && Boolean(
                world.characters[localColor].leftHand.grabbedPieceId === piece.id ||
                world.characters[localColor].rightHand.grabbedPieceId === piece.id,
              );
              if (localStillHoldsPiece) continue;
              const logicalPiece = engine.getPieceById(pieceFrame.id);
              // Delayed position frames may arrive after a capture or a move.
              // Never let one roll a piece back over an occupied square.
              if (
                !logicalPiece ||
                logicalPiece.captured !== pieceFrame.captured ||
                (!logicalPiece.captured && logicalPiece.square !== pieceFrame.originSquare)
              ) continue;
              Object.assign(piece, {
                ...pieceFrame,
                settlingTarget: pieceFrame.settlingTarget ? { ...pieceFrame.settlingTarget } : null,
              });
            }
          }
        }

        const activeRefYaw = world.cameraMode === 'character' ? charCamYaw : obsYaw;
        const subSteps = Math.max(1, Math.min(22, Math.ceil(dt / 0.035)));
        const subDt = dt / subSteps;

        const moveForward = clampValue(
          (keysDown.has('KeyW') ? 1 : 0) - (keysDown.has('KeyS') ? 1 : 0) + touchMoveForward,
          -1,
          1,
        );
        const moveRight = clampValue(
          (keysDown.has('KeyD') ? 1 : 0) - (keysDown.has('KeyA') ? 1 : 0) + touchMoveRight,
          -1,
          1,
        );
        const jumpPressedOnce = justPressed.has('Space');
        const superPunchPressedOnce = justPressed.has('KeyG');
        const skillPressedOnce = justPressed.has('KeyE');
        const jumpHeld = keysDown.has('Space') || touchJumpHeld;
        const sprintHeld =
          touchSprintHeld || keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');

        const firstLmbJustPressed = lmbJustPressed;
        const firstRmbJustPressed = rmbJustPressed;
        const firstLmbJustReleased = lmbJustReleased;
        const firstRmbJustReleased = rmbJustReleased;
        const firstBothHeld = bothHeldSinceLastTick;

        justPressed.clear();
        lmbJustPressed = false;
        rmbJustPressed = false;
        lmbJustReleased = false;
        rmbJustReleased = false;
        bothHeldSinceLastTick = false;

        for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
          advanceChessClock(subDt);
          if (timeoutLoser) break;
          const isFirstSubstep = stepIdx === 0;
          const hChar = world.characters[hColor];
          const grabVsGrapple = evaluateGrabVsGrapplePriority(hChar, world, engine);
          const canPunchNow =
            !world.pendingPromotion &&
            !hChar.isKnockedDown &&
            hChar.stunTimer <= 0 &&
            hChar.punchSequenceCooldown <= 0 &&
            hChar.punchesRemaining > 0;
          const resolvedCombat = combatInput.step(
            {
              leftHeld: lmbHeld,
              rightHeld: rmbHeld,
              leftJustPressed: isFirstSubstep ? firstLmbJustPressed : false,
              rightJustPressed: isFirstSubstep ? firstRmbJustPressed : false,
              leftJustReleased: isFirstSubstep ? firstLmbJustReleased : false,
              rightJustReleased: isFirstSubstep ? firstRmbJustReleased : false,
              bothHeldSinceLastTick: isFirstSubstep ? firstBothHeld : false,
              leftPressedAtMs: lmbPressedAtMs,
              rightPressedAtMs: rmbPressedAtMs,
              nowMs: now,
              alreadyCarryingPiece: Boolean(
                hChar.leftHand.grabbedPieceId || hChar.rightHand.grabbedPieceId,
              ),
              alreadyGrappling: hChar.grappleTargetColor !== null,
              prioritizeChessPiece: grabVsGrapple.prioritizeChessPiece,
              canPunchLeft:
                canPunchNow &&
                !hChar.leftHand.grabbedPieceId &&
                hChar.leftHand.punchCooldown <= 0 &&
                hChar.leftHand.punchTimer <= 0,
              canPunchRight:
                canPunchNow &&
                !hChar.rightHand.grabbedPieceId &&
                hChar.rightHand.punchCooldown <= 0 &&
                hChar.rightHand.punchTimer <= 0,
              inSequenceCooldown: hChar.punchSequenceCooldown > 0,
            },
            subDt,
          );
          if (suppressGrappleUntilRelease && !lmbHeld && !rmbHeld) {
            suppressGrappleUntilRelease = false;
          }

          const p1Input: CharacterInput = {
            moveForward,
            moveRight,
            jumpPressed: isFirstSubstep ? jumpPressedOnce : false,
            jumpHeld,
            sprintHeld,
            leftHandHeld: resolvedCombat.leftHandHeld,
            rightHandHeld: resolvedCombat.rightHandHeld,
            leftPunchPressed: resolvedCombat.leftPunchPressed,
            rightPunchPressed: resolvedCombat.rightPunchPressed,
            superPunchPressed: isFirstSubstep ? superPunchPressedOnce : false,
            skillPressed: isFirstSubstep ? skillPressedOnce : false,
            grappleHeld: suppressGrappleUntilRelease ? false : resolvedCombat.grappleHeld,
          };

          const aiCharacter = world.characters[aColor];
          const aiIsTaunting = aiCharacter.emoteTimer > 0 && elapsed < aiEmoteLockUntil;
          const aiInput: CharacterInput = onlineModeRef.current
            ? remoteOnlineInput
            : aiIsTaunting
              ? ONLINE_IDLE_INPUT
              : currentAiController.step(
                  world,
                  engine,
                  difficultyRef.current,
                  activeRefYaw,
                  subDt,
                );

          const events = stepWorldPhysics(
            world,
            engine,
            {
              w: hColor === 'w' ? p1Input : aiInput,
              b: hColor === 'b' ? p1Input : aiInput,
            },
            activeRefYaw,
            subDt,
          );
          handlePhysicsEvents(events);
        }

        // If AI's pawn reached the final rank, resolve promotion automatically
        if (!timeoutLoser && world.pendingPromotion && world.pendingPromotion.color === aColor) {
          const pending = world.pendingPromotion;
          const promoType = currentAiController.getPendingPromotionChoice();
          const promoEvs: PhysicsEvent[] = [];
          const ok = completePendingPromotion(world, engine, promoType, promoEvs);
          if (ok) {
            swapPromotedPieceMesh(pending.pieceId, promoType, pending.color);
            handlePhysicsEvents(promoEvs);
          }
        }

        // Footstep sound when either character walks on the board
        if (
          world.cameraMode === 'character' &&
          ((world.characters.w.grounded && world.characters.w.speedRatio > 0.35) ||
            (world.characters.b.grounded && world.characters.b.speedRatio > 0.35))
        ) {
          soundFX.playStep();
        }

        // Camera update follows human player's character
        if (world.cameraMode === 'character') {
          const rotDamp = 1 - Math.exp(-22.0 * dt);
          charCamYaw += (targetCharCamYaw - charCamYaw) * rotDamp;
          charCamPitch += (targetCharCamPitch - charCamPitch) * rotDamp;

          const targetChar = world.characters[hColor];

          const damp = 1 - Math.exp(-7.5 * dt);
          _vec3A.set(targetChar.x, targetChar.y + 1.85, targetChar.z);
          charCamFocus.lerp(_vec3A, damp);

          const desired = computeThirdPersonCameraPosition(
            charCamFocus,
            charCamYaw,
            charCamPitch,
            charCamDist,
          );
          _vec3B.set(desired.x, desired.y, desired.z);
          camera.position.lerp(_vec3B, 1 - Math.exp(-12.0 * dt));
          camera.lookAt(charCamFocus);
        } else {
          const cosP = Math.cos(obsPitch);
          const fwdX = -Math.sin(obsYaw);
          const fwdZ = -Math.cos(obsYaw);
          const rightX = Math.cos(obsYaw);
          const rightZ = -Math.sin(obsYaw);

          const moveF = (keysDown.has('KeyW') ? 1 : 0) - (keysDown.has('KeyS') ? 1 : 0);
          const moveR = (keysDown.has('KeyD') ? 1 : 0) - (keysDown.has('KeyA') ? 1 : 0);
          const moveY = (keysDown.has('KeyE') ? 1 : 0) - (keysDown.has('KeyQ') ? 1 : 0);
          const flySpeed = keysDown.has('ShiftLeft') ? 32 : 19;

          obsPos.x += (fwdX * moveF + rightX * moveR) * flySpeed * dt;
          obsPos.z += (fwdZ * moveF + rightZ * moveR) * flySpeed * dt;
          obsPos.y += moveY * flySpeed * dt;

          obsPos.x = THREE.MathUtils.clamp(obsPos.x, -48, 48);
          obsPos.y = THREE.MathUtils.clamp(obsPos.y, 1.4, 42);
          obsPos.z = THREE.MathUtils.clamp(obsPos.z, -48, 48);

          camera.position.lerp(obsPos, 1 - Math.exp(-14.0 * dt));
          _vec3A.set(
            camera.position.x - Math.sin(obsYaw) * cosP * 10,
            camera.position.y + Math.sin(obsPitch) * 10,
            camera.position.z - Math.cos(obsYaw) * cosP * 10,
          );
          camera.lookAt(_vec3A);
        }
      }

      if (onlineModeRef.current && gameIsSimulating && now - lastOnlineFrameSentAt >= 50) {
        lastOnlineFrameSentAt = now;
        callbacksRef.current.onOnlineFrame(createOnlineArenaFrame(world, humanColorRef.current));
      }

      // Sync 3D character rigs (team appearance strictly follows White and Black chess colors)
      const animationStateFor = (
        character: CharacterPhysicsState,
        emoteSound = soundFX,
      ) => ({
        ...character,
        emoteSyncTime:
          character.emoteTimer > 0
            ? character.emoteVariant === 1
              ? emoteSound.getMacarenaTime()
              : character.emoteVariant === 7
                ? emoteSound.getSkeletonShieldTime()
                : character.emoteVariant === 12
                  ? emoteSound.getDizzySpinTime()
                  : null
            : null,
        grappleTargetKnockedDown: character.grappleTargetColor
          ? world.characters[character.grappleTargetColor].isKnockedDown
          : false,
      });
      const localEmoteIsActive = world.characters[humanColorRef.current].emoteTimer > 0;
      if (onlineModeRef.current) {
        const remoteColor: PlayerColor = humanColorRef.current === 'w' ? 'b' : 'w';
        const remoteCharacter = world.characters[remoteColor];
        const renderPair = sampleOnlineFrames(remoteRenderFrames, now - ONLINE_RENDER_DELAY_MS);
        const displayedRemote = renderPair
          ? interpolateOnlineCharacter(
              renderPair.before.frame.actor,
              renderPair.after.frame.actor,
              renderPair.alpha,
            )
          : remoteCharacter;
        const remoteEmoteIsActive = displayedRemote.emoteTimer > 0;
        const remoteDashIsActive = displayedRemote.tacticalDashTimer > 0;
        if (remoteDashIsActive && !remoteDashWasActive) {
          soundFX.playTacticalDash();
          spawnBurst(displayedRemote.x, 0.55, displayedRemote.z, 12, 4.5);
        }
        remoteDashWasActive = remoteDashIsActive;
        const displayedRemoteVariant = remoteEmoteIsActive ? displayedRemote.emoteVariant : null;
        if (
          remoteEmoteIsActive &&
          (!remoteEmoteWasActive || displayedRemoteVariant !== remoteEmoteVariant)
        ) {
          remoteEmoteSoundFX.playEmoteByVariant(
            displayedRemote.emoteVariant,
            getEmoteDurationSeconds(displayedRemote.emoteVariant),
          );
        }
        if (localEmoteWasActive && !localEmoteIsActive) {
          soundFX.stopEmoteMusic();
        }
        if (remoteEmoteWasActive && !remoteEmoteIsActive) {
          remoteEmoteSoundFX.stopEmoteMusic();
        }
        remoteEmoteWasActive = remoteEmoteIsActive;
        remoteEmoteVariant = displayedRemoteVariant;
        if (remoteColor === 'w') {
          updateCharacterRigAnimation(whiteRig, animationStateFor(displayedRemote, remoteEmoteSoundFX), elapsed);
          updateCharacterRigAnimation(blackRig, animationStateFor(world.characters.b), elapsed);
        } else {
          updateCharacterRigAnimation(whiteRig, animationStateFor(world.characters.w), elapsed);
          updateCharacterRigAnimation(blackRig, animationStateFor(displayedRemote, remoteEmoteSoundFX), elapsed);
        }
      } else {
        if (localEmoteWasActive && !localEmoteIsActive) {
          soundFX.stopEmoteMusic();
        }
        if (remoteEmoteWasActive) remoteEmoteSoundFX.stopEmoteMusic();
        remoteEmoteWasActive = false;
        remoteEmoteVariant = null;
        remoteDashWasActive = false;
        updateCharacterRigAnimation(whiteRig, animationStateFor(world.characters.w), elapsed);
        updateCharacterRigAnimation(blackRig, animationStateFor(world.characters.b), elapsed);
      }
      localEmoteWasActive = localEmoteIsActive;

      let activeCarriedPieceId: string | null = null;
      const onlinePieceRenderPair = onlineModeRef.current
        ? sampleOnlineFrames(remoteRenderFrames, now - ONLINE_RENDER_DELAY_MS)
        : null;
      for (const piece of world.pieces.values()) {
        const mesh = pieceMeshes.get(piece.id);
        if (!mesh) continue;
        let renderX = piece.x;
        let renderY = piece.y;
        let renderZ = piece.z;
        let renderTiltX = piece.tiltX;
        let renderTiltZ = piece.tiltZ;
        if (onlinePieceRenderPair) {
          const beforePiece = onlinePieceRenderPair.before.frame.pieces.find((snapshot) => snapshot.id === piece.id);
          const afterPiece = onlinePieceRenderPair.after.frame.pieces.find((snapshot) => snapshot.id === piece.id);
          if (beforePiece && afterPiece) {
            const alpha = onlinePieceRenderPair.alpha;
            const mix = (from: number, to: number) => from + (to - from) * alpha;
            renderX = mix(beforePiece.x, afterPiece.x);
            renderY = mix(beforePiece.y, afterPiece.y);
            renderZ = mix(beforePiece.z, afterPiece.z);
            renderTiltX = mix(beforePiece.tiltX, afterPiece.tiltX);
            renderTiltZ = mix(beforePiece.tiltZ, afterPiece.tiltZ);
          } else if (beforePiece || afterPiece) {
            const snapshot = beforePiece ?? afterPiece!;
            renderX = snapshot.x;
            renderY = snapshot.y;
            renderZ = snapshot.z;
            renderTiltX = snapshot.tiltX;
            renderTiltZ = snapshot.tiltZ;
          }
        }
        mesh.position.set(renderX, renderY, renderZ);
        mesh.rotation.set(renderTiltX, 0, renderTiltZ);

        const shadowDisc = mesh.userData.shadowDisc as THREE.Mesh | undefined;
        if (shadowDisc) {
          shadowDisc.position.y = Math.max(0.015, BOARD_SURFACE_Y - renderY + 0.015);
          const s = Math.max(0.4, 1 - Math.max(0, renderY) * 0.16);
          shadowDisc.scale.setScalar(s * (piece.type === 'k' ? 1.1 : 0.85));
        }

        if (piece.heldBy) {
          activeCarriedPieceId = piece.id;
        }
      }

      // Update legal destination pads & drop target preview ring
      if (activeCarriedPieceId !== lastCarriedPieceId) {
        lastCarriedPieceId = activeCarriedPieceId;
        cachedLegalTargets.clear();
        for (const pad of legalSquarePads.values()) pad.visible = false;
        if (activeCarriedPieceId) {
          const carried = world.pieces.get(activeCarriedPieceId);
          if (carried) {
            const targets = engine.getLegalTargets(carried.originSquare);
            for (const sq of targets) {
              cachedLegalTargets.add(sq);
              const pad = legalSquarePads.get(sq);
              if (pad) pad.visible = true;
            }
          }
        }
        hudDirty = true;
      }

      if (activeCarriedPieceId) {
        const carried = world.pieces.get(activeCarriedPieceId);
        if (carried) {
          const nearest = findNearestSquare(carried.x, carried.z);
          const inRange =
            nearest.distance <= SNAP_RADIUS &&
            Math.abs(carried.x) <= BOARD_PLAYABLE_HALF + 0.8 &&
            Math.abs(carried.z) <= BOARD_PLAYABLE_HALF + 0.8;
          if (inRange) {
            dropPreviewMesh.visible = true;
            dropPreviewMesh.position.set(nearest.centerX, 0.035, nearest.centerZ);
            const legal =
              nearest.square !== carried.originSquare &&
              cachedLegalTargets.has(nearest.square);
            dropPreviewMesh.material = legal ? activeValidMat : activeInvalidMat;
            const sqKey = `${carried.id}:${nearest.square}:${legal ? 1 : 0}`;
            if (sqKey !== lastTargetSquareKey) {
              lastTargetSquareKey = sqKey;
              hudDirty = true;
            }
          } else {
            dropPreviewMesh.visible = false;
            if (lastTargetSquareKey !== '') {
              lastTargetSquareKey = '';
              hudDirty = true;
            }
          }
        }
      } else {
        dropPreviewMesh.visible = false;
        if (lastTargetSquareKey !== '') {
          lastTargetSquareKey = '';
        }
      }

      // Highlight king square + base in red whenever a king is in check or checkmate
      const checkedKing = engine.getCheckedKingSquare();
      if (checkedKing) {
        const kPos = squareToWorld(checkedKing.square);
        checkHighlightGroup.position.set(kPos.x, 0, kPos.z);
        checkHighlightGroup.visible = true;
        const pulse = checkedKing.isCheckmate ? 1 : 0.78 + 0.22 * Math.sin(elapsed * 5.2);
        checkSquareFillMat.opacity = checkedKing.isCheckmate ? 0.52 : 0.36 * pulse;
        checkBaseRingMat.opacity = checkedKing.isCheckmate ? 0.96 : 0.74 + 0.2 * pulse;
      } else {
        checkHighlightGroup.visible = false;
      }

      // Update pooled particles in-place
      if (superShockwaveTimer > 0) {
        superShockwaveTimer = Math.max(0, superShockwaveTimer - dt);
        const progress = 1 - superShockwaveTimer / superShockwaveDuration;
        superShockwave.scale.setScalar(0.42 + progress * 6.8);
        superShockwaveMat.opacity = (1 - progress) * 0.92;
        superShockwave.visible = superShockwaveTimer > 0;
      }
      let anyParticle = false;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) {
          _dummy.position.set(0, -50, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          particleMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        anyParticle = true;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        p.vy -= 14 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.05, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const fade = 1 - p.life / p.maxLife;
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.life * 4, p.life * 3, 0);
        _dummy.scale.setScalar(p.scale * fade);
        _dummy.updateMatrix();
        particleMesh.setMatrixAt(i, _dummy.matrix);
      }
      if (anyParticle) {
        particleMesh.instanceMatrix.needsUpdate = true;
      }

      emitHud(false);
      renderer?.render(scene, camera);

      scheduleNextTick();
    }

    // Verify all essential systems are active before declaring 100% ready
    const systemsReady =
      Boolean(renderer) &&
      Boolean(scene) &&
      Boolean(camera) &&
      Boolean(boardGroup) &&
      pieceMeshes.size >= 32 &&
      Boolean(whiteRig) &&
      Boolean(blackRig) &&
      verifyWorldIntegrity(world, engine) &&
      Boolean(aiController) &&
      world.characters.w.punchesRemaining === MAX_PUNCHES_PER_SEQUENCE &&
      Boolean(cleanupListeners);
    if (!systemsReady) {
      throw new Error('Nem todos os sistemas da arena 3D foram inicializados corretamente.');
    }

    // Initial render guarantees GPU/WebGL resources are drawn before announcing 100% ready
    updateCharacterRigAnimation(whiteRig, world.characters.w, elapsed);
    updateCharacterRigAnimation(blackRig, world.characters.b, elapsed);
    renderer.render(scene, camera);

    emitLoadState(advanceLoadingStage(loadState, 'ready'));
    callbacksRef.current.onSceneReady?.();

    scheduleNextTick();
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Falha ao carregar os recursos 3D da arena.';
        emitLoadState(failLoadingState(loadState, message));
        controllerRef.current = {
          resetMatch: () => {},
          enableMouseLock: () => {},
          unlockMouseLock: () => {},
          toggleMouseLock: () => {},
          toggleObserverMode: () => {},
          setObserverMode: () => {},
          cycleFocusTarget: () => {},
          choosePromotion: () => {},
          openEmoteWheel: () => {},
          setTouchMovement: () => {},
          setTouchAction: () => {},
          applyOnlineMove: () => false,
          applyOnlineTimeout: () => false,
          applyOnlineFrame: () => false,
          reinitialize: () => setInitAttempt((n) => n + 1),
        };
      }
    };

    void runInitPipeline();

    return () => {
      disposed = true;
      soundFX.stopEmoteMusic();
      remoteEmoteSoundFX.stopEmoteMusic();
      emoteWheelOpenRef.current = false;
      emoteWheelSelectedRef.current = null;
      emoteWheelWasAimLockedRef.current = false;
      performEmoteRef.current = () => {};
      finishEmoteWheelRef.current = () => {};
      openEmoteWheelRef.current = () => {};
      clearScheduledTick();
      cleanupListeners?.();
      aiController?.dispose();

      envRT?.dispose();
      if (assets) {
        for (const d of assets.disposables) {
          d.dispose();
        }
      }
      if (renderer) {
        const domEl = renderer.domElement;
        renderer.dispose();
        if (domEl.parentElement === container) {
          container.removeChild(domEl);
        }
      }
      applyGraphicsRef.current = null;
      controllerRef.current = null;
    };
  }, [controllerRef, initAttempt]);

  return (
    <div className={`fixed inset-0 h-full w-full ${phase === 'playing' && emoteWheelOpen ? 'z-30' : ''}`}>
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />
      {phase === 'playing' && emoteWheelOpen && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/65 px-4"
          role="presentation"
          onContextMenu={(event) => event.preventDefault()}
          onPointerMove={(event) => {
            const bounds = emoteWheelElementRef.current?.getBoundingClientRect();
            if (!bounds) return;
            const dx = event.clientX - (bounds.left + bounds.width / 2);
            const dy = event.clientY - (bounds.top + bounds.height / 2);
            if (Math.hypot(dx, dy) < bounds.width * 0.18) return;
            const step = (Math.PI * 2) / EMOTE_OPTIONS.length;
            const angle = Math.atan2(dy, dx);
            const rawIndex = Math.round((angle + Math.PI / 2) / step);
            const index = (rawIndex % EMOTE_OPTIONS.length + EMOTE_OPTIONS.length) % EMOTE_OPTIONS.length;
            const variant = EMOTE_OPTIONS[index].variant;
            if (emoteWheelSelectedRef.current === variant) return;
            emoteWheelSelectedRef.current = variant;
            setEmoteWheelSelected(variant);
          }}
        >
          <section
            ref={emoteWheelElementRef}
            className="relative flex h-[min(94vw,470px)] w-[min(94vw,470px)] items-center justify-center overflow-hidden rounded-full border border-cyan-300/70 bg-slate-950 shadow-[0_0_35px_rgba(34,211,238,0.24),inset_0_0_28px_rgba(34,211,238,0.12)]"
            role="dialog"
            aria-modal="true"
            aria-label="Seleção de emotes"
          >
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 440 440"
              aria-label="Setores dos emotes"
            >
              <circle cx="220" cy="220" r="219" fill="#0b1220" stroke="#22d3ee" strokeOpacity="0.42" strokeWidth="2" />
              {EMOTE_OPTIONS.map((option, index) => (
                <path
                  key={option.variant}
                  d={getEmoteWheelSectorPath(index, EMOTE_OPTIONS.length)}
                  fill={emoteWheelSelected === option.variant ? '#0e7490' : index % 2 === 0 ? '#1b2433' : '#151e2c'}
                  fillOpacity={emoteWheelSelected === option.variant ? 0.88 : 0.94}
                  stroke="#a5b4c7"
                  strokeOpacity={emoteWheelSelected === option.variant ? 0.8 : 0.34}
                  strokeWidth="1.4"
                  className="cursor-pointer transition-all duration-150"
                  role="button"
                  tabIndex={0}
                  aria-label={`Usar ${option.label}`}
                  onPointerEnter={() => {
                    emoteWheelSelectedRef.current = option.variant;
                    setEmoteWheelSelected(option.variant);
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    finishEmoteWheelRef.current(option.variant);
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    finishEmoteWheelRef.current(option.variant);
                  }}
                />
              ))}
              <circle cx="220" cy="220" r="76" fill="#080d18" stroke="#94a3b8" strokeOpacity="0.48" strokeWidth="1.5" />
              <circle cx="220" cy="220" r="69" fill="none" stroke="#22d3ee" strokeOpacity="0.16" strokeWidth="1" />
            </svg>
            <div className="pointer-events-none relative z-10 flex h-[31%] w-[31%] flex-col items-center justify-center rounded-full border border-slate-500/50 bg-[#080d18]/95 px-2 text-center shadow-[0_0_20px_rgba(2,6,23,0.75)]">
              <div className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.26em] text-cyan-200/80">
                Emote rápido
              </div>
              <div className="mt-1 text-xs sm:text-sm font-bold leading-tight text-white">
                {emoteWheelSelected === null
                  ? 'Escolha um emote'
                  : EMOTE_OPTIONS.find((option) => option.variant === emoteWheelSelected)?.label}
              </div>
              <div className="mt-1 text-[9px] sm:text-[10px] text-slate-300">
                {emoteWheelSelected === null
                  ? 'Mova o mouse · Solte R'
                  : 'Solte R ou clique para usar'}
              </div>
            </div>
            {EMOTE_OPTIONS.map((option, index) => {
              const angle = -Math.PI / 2 + (index / EMOTE_OPTIONS.length) * Math.PI * 2;
              const leftPct = 50 + 35 * Math.cos(angle);
              const topPct = 50 + 35 * Math.sin(angle);
              return (
                <button
                  key={option.variant}
                  type="button"
                  aria-label={`Usar ${option.label}`}
                  style={{ left: `${leftPct.toFixed(2)}%`, top: `${topPct.toFixed(2)}%` }}
                  className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 flex h-[50px] w-[54px] sm:h-[58px] sm:w-[68px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-center transition duration-150 cursor-pointer ${
                    emoteWheelSelected === option.variant
                      ? 'scale-110 text-white drop-shadow-[0_0_8px_rgba(34,211,238,0.85)]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                  onPointerEnter={() => {
                    emoteWheelSelectedRef.current = option.variant;
                    setEmoteWheelSelected(option.variant);
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    finishEmoteWheelRef.current(option.variant);
                  }}
                >
                  <span className="text-[16px] sm:text-[19px] leading-none" aria-hidden="true">{option.icon}</span>
                  <span className="text-[8px] sm:text-[9px] font-black leading-none text-cyan-100/75">{index + 1}</span>
                  <span className="max-w-full text-[6px] sm:text-[7px] font-bold leading-[8px]">{option.label}</span>
                </button>
              );
            })}
          </section>
        </div>
      )}
    </div>
  );
}

export default ChessArena;
