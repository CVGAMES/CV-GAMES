import { useEffect, useRef, useState, type MutableRefObject, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  Expand,
  Footprints,
  Hand,
  History,
  Laugh,
  Minimize2,
  Pause,
  RotateCw,
  Smartphone,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import type { ArenaController, HudSnapshot } from '../game/ChessArena';
import { formatChessClock, MAX_PUNCHES_PER_SEQUENCE, PUNCH_CHARGE_RECHARGE_COOLDOWN } from '../game/constants';

type TouchAction = 'leftHand' | 'rightHand' | 'grapple' | 'punch' | 'jump' | 'sprint' | 'superPunch' | 'skill';

interface MobileGameHudProps {
  hud: HudSnapshot;
  isPlaying: boolean;
  onlineMode: boolean;
  onlineOpponentNickname: string;
  difficultyLabel: string;
  isFullscreen: boolean;
  fullscreenAvailable: boolean;
  onToggleFullscreen: () => void;
  historyOpen: boolean;
  onToggleHistory: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  controllerRef: MutableRefObject<ArenaController | null>;
}

interface TouchActionButtonProps {
  action: TouchAction;
  label: string;
  ariaLabel: string;
  controllerRef: MutableRefObject<ArenaController | null>;
  className?: string;
  children: ReactNode;
  testId?: string;
}

function TouchActionButton({
  action,
  label,
  ariaLabel,
  controllerRef,
  className = '',
  children,
  testId,
}: TouchActionButtonProps) {
  const pointerIdRef = useRef<number | null>(null);
  const [pressed, setPressed] = useState(false);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture may be unavailable in some embedded mobile browsers.
    }
    setPressed(true);
    controllerRef.current?.setTouchAction(action, true);
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;
    pointerIdRef.current = null;
    setPressed(false);
    controllerRef.current?.setTouchAction(action, false);
  };

  return (
    <button
      type="button"
      data-testid={testId}
      data-hud-interactive="true"
      aria-label={ariaLabel}
      aria-pressed={pressed}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      className={`touch-none select-none flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl border border-[#33d9f3]/55 bg-[linear-gradient(145deg,rgba(16,43,68,0.96),rgba(5,13,31,0.96))] text-white shadow-[0_0_16px_rgba(34,211,238,0.12)] transition-[transform,background,border-color,box-shadow] active:scale-95 active:border-[#67e8f9] active:bg-[#0b3150] active:shadow-[0_0_20px_rgba(34,211,238,0.3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] ${className}`}
      style={{ touchAction: 'none' }}
    >
      {children}
      <span className="text-[8px] font-extrabold uppercase leading-none tracking-[0.06em] sm:text-[9px]">
        {label}
      </span>
    </button>
  );
}

function TouchMovementZone({ controllerRef }: { controllerRef: MutableRefObject<ArenaController | null> }) {
  const activePointerRef = useRef<number | null>(null);
  const baseRef = useRef<{ x: number; y: number } | null>(null);
  const [base, setBase] = useState<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const joystickSize = () => Math.min(132, Math.max(96, window.innerWidth * 0.26));

  const updateDirection = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const origin = baseRef.current;
    if (!origin) return;
    const radius = joystickSize() * 0.28;
    let dx = event.clientX - (bounds.left + origin.x);
    let dy = event.clientY - (bounds.top + origin.y);
    const distance = Math.hypot(dx, dy);
    if (distance > radius) {
      dx = (dx / distance) * radius;
      dy = (dy / distance) * radius;
    }
    setKnob({ x: dx, y: dy });
    controllerRef.current?.setTouchMovement(-dy / radius, dx / radius);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (activePointerRef.current !== null) return;
    activePointerRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Continue with pointer events even if capture is unavailable.
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const radius = joystickSize() / 2 + 2;
    const nextBase = {
      x: Math.max(radius, Math.min(bounds.width - radius, event.clientX - bounds.left)),
      y: Math.max(radius, Math.min(bounds.height - radius, event.clientY - bounds.top)),
    };
    baseRef.current = nextBase;
    setBase(nextBase);
    updateDirection(event);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current === event.pointerId) {
      event.preventDefault();
      updateDirection(event);
    }
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== event.pointerId) return;
    activePointerRef.current = null;
    baseRef.current = null;
    setBase(null);
    setKnob({ x: 0, y: 0 });
    controllerRef.current?.setTouchMovement(0, 0);
  };

  return (
    <div
      data-testid="mobile-movement-zone"
      role="application"
      aria-label="Toque em qualquer ponto da metade esquerda e arraste para mover"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      className="pointer-events-auto absolute inset-y-0 left-0 z-[1] w-1/2 touch-none overflow-hidden"
      style={{ touchAction: 'none' }}
    >
      <div
        data-testid="mobile-movement-stick-guide"
        className="pointer-events-none absolute bottom-[17%] left-[8%] flex h-[clamp(82px,22vw,112px)] w-[clamp(82px,22vw,112px)] items-center justify-center rounded-full border-2 border-[#4de3f7]/30 bg-[radial-gradient(circle_at_center,rgba(29,78,110,0.15),rgba(6,16,34,0.32)_68%)] shadow-[0_0_18px_rgba(34,211,238,0.1),inset_0_0_16px_rgba(34,211,238,0.08)]"
      >
        <div className="absolute inset-[15%] rounded-full border border-dashed border-[#67e8f9]/25" />
        <div
          className="h-[38%] w-[38%] rounded-full border border-[#d8fbff]/40 bg-[radial-gradient(circle_at_35%_30%,rgba(226,248,255,0.26),rgba(67,153,185,0.23)_58%,rgba(14,47,73,0.42))] shadow-[0_2px_12px_rgba(0,0,0,0.25)]"
        />
        <span className="absolute -bottom-6 whitespace-nowrap text-[8px] font-bold uppercase tracking-[0.12em] text-[#a5f3fc]/70">TOQUE PARA MOVER</span>
      </div>
      {base && (
        <div
          data-testid="mobile-movement-stick"
          className="pointer-events-none absolute flex items-center justify-center rounded-full border-2 border-[#4de3f7]/80 bg-[radial-gradient(circle_at_center,rgba(29,78,110,0.3),rgba(6,16,34,0.52)_68%)] shadow-[0_0_22px_rgba(34,211,238,0.22),inset_0_0_18px_rgba(34,211,238,0.12)]"
          style={{
            left: base.x,
            top: base.y,
            width: joystickSize(),
            height: joystickSize(),
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div className="absolute inset-[15%] rounded-full border border-[#67e8f9]/30" />
          <div
            className="absolute left-1/2 top-1/2 h-[42%] w-[42%] rounded-full border-2 border-white/80 bg-[radial-gradient(circle_at_35%_30%,rgba(226,248,255,0.92),rgba(67,153,185,0.88)_58%,rgba(14,47,73,0.95))] shadow-[0_2px_12px_rgba(0,0,0,0.4)]"
            style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
          />
        </div>
      )}
    </div>
  );
}

export function MobileGameHud({
  hud,
  isPlaying,
  onlineMode,
  onlineOpponentNickname,
  difficultyLabel,
  isFullscreen,
  fullscreenAvailable,
  onToggleFullscreen,
  historyOpen,
  onToggleHistory,
  muted,
  onToggleMute,
  onPause,
  controllerRef,
}: MobileGameHudProps) {
  const [isLandscape, setIsLandscape] = useState(
    () => typeof window !== 'undefined' && window.innerWidth > window.innerHeight,
  );
  const [orientationPromptDismissed, setOrientationPromptDismissed] = useState(false);
  const wasPlayingRef = useRef(isPlaying);

  useEffect(() => {
    const updateOrientation = () => setIsLandscape(window.innerWidth > window.innerHeight);
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    updateOrientation();
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  useEffect(() => {
    if (isPlaying && !wasPlayingRef.current) setOrientationPromptDismissed(false);
    wasPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const combat = hud.combat.human;
  const recharging = combat.cooldownSeconds > 0;
  const punchesNeeded = Math.max(0, 3 - combat.punchesRemaining);
  const chargeWait = recharging
    ? combat.cooldownSeconds
    : punchesNeeded > 0
      ? (combat.nextPunchRechargeSeconds || PUNCH_CHARGE_RECHARGE_COOLDOWN) +
        (punchesNeeded - 1) * PUNCH_CHARGE_RECHARGE_COOLDOWN
      : 0;
  const superPunchWaitSeconds = Math.max(combat.superPunchCooldownSeconds, chargeWait);
  const superPunchReady =
    superPunchWaitSeconds <= 0 && combat.punchesRemaining >= 3 && !recharging;

  return (
    <div
      data-testid="mobile-game-hud"
      data-device-hud="touch"
      className="fixed inset-0 z-10 flex select-none flex-col justify-between p-2 text-white sm:p-3"
      style={{
        paddingTop: 'max(8px, env(safe-area-inset-top))',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
        pointerEvents: 'none',
      }}
    >
      <TouchMovementZone controllerRef={controllerRef} />

      <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-none min-w-0 max-w-[62%] rounded-2xl border border-[#22d3ee]/35 bg-[rgba(5,13,31,0.9)] px-2.5 py-2 shadow-[0_8px_26px_rgba(0,0,0,0.35)] sm:max-w-[55%] sm:px-3.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-3 w-3 shrink-0 rounded-sm border ${
                hud.status.turn === 'w'
                  ? 'border-[#67e8f9] bg-[#f5f2eb]'
                  : 'border-[#fb7185] bg-[#202638]'
              }`}
            />
            <span className={`truncate text-[11px] font-extrabold sm:text-sm ${hud.status.inCheck ? 'text-rose-300' : 'text-white'}`}>
              {hud.status.outcomeText}
            </span>
          </div>
          <div className="mt-1 truncate text-[9px] font-semibold text-[#c4b5fd] sm:text-[11px]">
            {onlineMode
              ? `ONLINE · ${onlineOpponentNickname || 'Adversário'}`
              : `CONTRA IA · ${difficultyLabel}`}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[9px] text-[#cbd5e1] sm:text-[10px]">
            <span>LANCE {hud.status.moveNumber}</span>
            <span>{hud.humanColor === 'w' ? 'PEÇAS BRANCAS' : 'PEÇAS PRETAS'}</span>
          </div>
          <div data-testid="mobile-chess-clock" className="mt-1.5 grid grid-cols-2 gap-1.5">
            {[
              { color: hud.humanColor, label: 'Você' },
              { color: hud.humanColor === 'w' ? 'b' as const : 'w' as const, label: onlineMode ? (onlineOpponentNickname || 'Adversário') : 'Computador' },
            ].map(({ color, label }) => {
              const active = hud.chessClock.activeColor === color;
              return (
                <div
                  key={color}
                  aria-label={`${label}: ${formatChessClock(hud.chessClock[`${color}Ms`])}${active ? ', relógio ativo' : ''}`}
                  className={`min-w-0 rounded-lg border px-1.5 py-1 ${active ? 'border-[#22d3ee]/70 bg-[#063047]' : 'border-white/10 bg-black/20'}`}
                >
                  <div className="truncate text-[8px] font-semibold text-[#aebbd0]">{label}</div>
                  <div className={`font-mono text-[13px] font-black leading-tight tabular-nums ${active ? 'text-[#67e8f9]' : 'text-white'}`}>
                    {formatChessClock(hud.chessClock[`${color}Ms`])}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {Array.from({ length: MAX_PUNCHES_PER_SEQUENCE }, (_, index) => (
                <span
                  key={index}
                  className={`h-2 w-1.5 rounded-[2px] border ${
                    !recharging && index < combat.punchesRemaining
                      ? 'border-[#22d3ee] bg-[#22d3ee]'
                      : 'border-white/25 bg-transparent'
                  }`}
                />
              ))}
            </div>
            <span className="truncate text-[9px] font-bold text-[#e2e8f0] sm:text-[10px]">
              {recharging
                ? `RECARGA ${combat.cooldownSeconds}s`
                : `${combat.punchesRemaining}/${MAX_PUNCHES_PER_SEQUENCE} SOCOS${combat.nextPunchRechargeSeconds > 0 ? ` · +1 EM ${combat.nextPunchRechargeSeconds}s` : ''}`}
            </span>
          </div>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-2xl border border-white/10 bg-[rgba(5,13,31,0.78)] p-1.5 shadow-lg sm:gap-2 sm:p-2">
          <button
            type="button"
            data-testid="mobile-fullscreen-btn"
            data-hud-interactive="true"
            aria-label={isFullscreen ? 'Sair da tela cheia' : 'Ativar tela cheia'}
            title={fullscreenAvailable ? (isFullscreen ? 'Sair da tela cheia' : 'Tela cheia') : 'Tela cheia indisponível'}
            disabled={!fullscreenAvailable}
            onClick={onToggleFullscreen}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#101d34] text-white disabled:opacity-40 sm:h-10 sm:w-10"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
          </button>
          <button
            type="button"
            data-testid="mobile-history-btn"
            data-hud-interactive="true"
            aria-label={historyOpen ? 'Fechar histórico' : 'Abrir histórico'}
            aria-pressed={historyOpen}
            onClick={onToggleHistory}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border bg-[#101d34] sm:h-10 sm:w-10 ${historyOpen ? 'border-[#67e8f9] text-[#67e8f9]' : 'border-white/15 text-white'}`}
          >
            <History className="h-4 w-4" />
          </button>
          <button
            type="button"
            data-testid="mobile-mute-btn"
            data-hud-interactive="true"
            aria-label={muted ? 'Ativar som' : 'Silenciar som'}
            onClick={onToggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#101d34] text-white sm:h-10 sm:w-10"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            data-testid="mobile-pause-btn"
            data-hud-interactive="true"
            aria-label="Pausar partida"
            onClick={onPause}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#22d3ee]/45 bg-[#0c2740] text-[#a5f3fc] sm:h-10 sm:w-10"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute left-1/2 top-[24%] flex w-[min(88vw,360px)] -translate-x-1/2 flex-col items-center gap-2 text-center">
        {hud.status.inCheck && (
          <span className="rounded-full border border-rose-300/40 bg-rose-950/75 px-3 py-1 text-[10px] font-black tracking-[0.16em] text-rose-200">
            XEQUE
          </span>
        )}
        {hud.combat.human.isGrabbed && (
          <div className="rounded-xl border border-amber-300/50 bg-[#111827]/95 px-3 py-2 shadow-xl">
            <div className="text-[10px] font-extrabold uppercase text-amber-200">
              Agarrado · toque em pular para escapar
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/50">
              <div
                className="h-full bg-gradient-to-r from-amber-300 to-cyan-300"
                style={{ width: `${Math.max(4, Math.min(100, hud.combat.human.strugglePercent))}%` }}
              />
            </div>
          </div>
        )}
        {!hud.combat.human.isGrabbed && hud.toastMessage && (
          <div className="rounded-xl border border-white/15 bg-[#091429]/95 px-3 py-1.5 text-[10px] font-semibold text-white shadow-lg">
            {hud.toastMessage}
          </div>
        )}
      </div>

      <div className="pointer-events-auto absolute bottom-[max(12px,env(safe-area-inset-bottom))] right-2 z-20 flex max-w-[78vw] flex-col items-end gap-1.5 sm:right-4">
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          <TouchActionButton
            action="grapple"
            label="AGARRAR"
            ariaLabel="Segure para agarrar o adversário"
            controllerRef={controllerRef}
            testId="mobile-grapple-btn"
            className="h-[clamp(52px,15vw,66px)] w-[clamp(52px,15vw,66px)]"
          >
            <Hand className="h-5 w-5 text-[#c4b5fd]" />
          </TouchActionButton>
          <button
            type="button"
            data-testid="mobile-emotes-btn"
            data-hud-interactive="true"
            aria-label="Abrir emotes"
            onClick={() => controllerRef.current?.openEmoteWheel()}
            className="touch-none flex h-[clamp(52px,15vw,66px)] w-[clamp(52px,15vw,66px)] flex-col items-center justify-center gap-0.5 rounded-2xl border border-[#33d9f3]/55 bg-[linear-gradient(145deg,rgba(16,43,68,0.96),rgba(5,13,31,0.96))] text-white shadow-[0_0_16px_rgba(34,211,238,0.12)] active:scale-95 active:border-[#67e8f9]"
          >
            <Laugh className="h-5 w-5 text-[#f0abfc]" />
            <span className="text-[8px] font-extrabold uppercase leading-none tracking-[0.06em] sm:text-[9px]">EMOTES</span>
          </button>
          <TouchActionButton
            action="sprint"
            label="CORRER"
            ariaLabel="Segure para correr"
            controllerRef={controllerRef}
            testId="mobile-sprint-btn"
            className="h-[clamp(52px,15vw,66px)] w-[clamp(52px,15vw,66px)]"
          >
            <Footprints className="h-5 w-5 text-[#67e8f9]" />
          </TouchActionButton>
          <TouchActionButton
            action="punch"
            label="SOCO"
            ariaLabel="Socar; os golpes alternam entre as mãos"
            controllerRef={controllerRef}
            testId="mobile-punch-btn"
            className="h-[clamp(58px,17vw,74px)] w-[clamp(58px,17vw,74px)] border-[#fb7185]/65 shadow-[0_0_18px_rgba(251,113,133,0.18)]"
          >
            <Hand className="h-6 w-6 -scale-x-100 text-[#fda4af]" />
          </TouchActionButton>
          <TouchActionButton
            action="superPunch"
            label="SUPER G"
            ariaLabel={superPunchReady
              ? 'Super soco G pronto'
              : `Super soco G indisponível por ${Math.ceil(superPunchWaitSeconds)} segundos`}
            controllerRef={controllerRef}
            testId="mobile-super-punch-btn"
            className={`relative h-[clamp(58px,17vw,74px)] w-[clamp(58px,17vw,74px)] overflow-hidden ${superPunchReady ? 'border-[#67e8f9] shadow-[0_0_20px_rgba(34,211,238,0.32)]' : 'border-white/15 bg-[#080e1e]'}`}
          >
            <img
              src="./assets/g-super-punch.png"
              alt=""
              draggable={false}
              className="absolute inset-1 h-[calc(100%-8px)] w-[calc(100%-8px)] rounded-xl object-cover"
              style={{ filter: superPunchReady ? 'brightness(1) saturate(1.08)' : 'grayscale(1) brightness(0.36) saturate(0.35)' }}
            />
            {!superPunchReady && (
              <span className="absolute inset-1 flex items-center justify-center rounded-xl bg-[#050916]/55 font-mono text-[11px] font-black text-white">
                {superPunchWaitSeconds > 0 ? `${Math.ceil(superPunchWaitSeconds)}s` : `${combat.punchesRemaining}/3`}
              </span>
            )}
            <span className="absolute right-0 top-0 rounded-bl-lg rounded-tr-xl border-b border-l border-[#67e8f9]/50 bg-[#081326]/95 px-1.5 py-0.5 text-[8px] font-black text-white">
              G
            </span>
          </TouchActionButton>
          <TouchActionButton
            action="jump"
            label={hud.combat.human.isGrabbed ? 'ESCAPAR' : 'PULAR'}
            ariaLabel="Pular ou escapar de um agarrão"
            controllerRef={controllerRef}
            testId="mobile-jump-btn"
            className="h-[clamp(52px,15vw,66px)] w-[clamp(52px,15vw,66px)]"
          >
            <Footprints className="h-5 w-5 text-[#a5f3fc]" />
          </TouchActionButton>
          <TouchActionButton
            action="skill"
            label="IMPULSO"
            ariaLabel={combat.tacticalDashCooldownSeconds <= 0
              ? 'Impulso tático pronto, toque para avançar rapidamente'
              : `Impulso tático em recarga por ${combat.tacticalDashCooldownSeconds} segundos`}
            controllerRef={controllerRef}
            testId="mobile-tactical-dash-btn"
            className={`relative h-[clamp(52px,15vw,66px)] w-[clamp(52px,15vw,66px)] ${combat.tacticalDashCooldownSeconds <= 0 ? 'border-[#67e8f9] shadow-[0_0_18px_rgba(34,211,238,0.24)]' : 'border-white/15'}`}
          >
            <Wind className={`h-5 w-5 ${combat.tacticalDashCooldownSeconds <= 0 ? 'text-[#67e8f9]' : 'text-[#94a3b8]'}`} />
            <span className="rounded border border-white/25 px-1 font-mono text-[8px] font-black">
              {combat.tacticalDashCooldownSeconds > 0 ? `${combat.tacticalDashCooldownSeconds}s` : 'E · OK'}
            </span>
          </TouchActionButton>
        </div>
        <span className="rounded-full border border-white/10 bg-[#081326]/85 px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.06em] text-[#9fb6c9]">
          Esquerda: mover · Direita: câmera
        </span>
      </div>

      {isPlaying && !isLandscape && !orientationPromptDismissed && (
        <div
          data-testid="mobile-orientation-prompt"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-orientation-title"
          className="pointer-events-auto fixed inset-0 z-[100] flex items-center justify-center bg-[#030916]/80 p-5 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[#22d3ee]/60 bg-[linear-gradient(145deg,#102b44,#081326_72%)] p-6 text-center shadow-[0_0_36px_rgba(34,211,238,0.22)]">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center gap-1 rounded-2xl border border-[#67e8f9]/50 bg-[#071629] text-[#67e8f9]">
              <Smartphone className="h-8 w-8" />
              <RotateCw className="h-4 w-4" />
            </div>
            <h2 id="mobile-orientation-title" className="text-lg font-black text-white">Vire a tela para jogar melhor</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#cbd5e1]">A arena fica mais confortável no modo horizontal. Gire o celular ou continue assim mesmo.</p>
            <button
              type="button"
              data-testid="mobile-orientation-continue-btn"
              data-hud-interactive="true"
              onClick={() => setOrientationPromptDismissed(true)}
              className="mt-5 w-full rounded-xl border border-[#22d3ee]/60 bg-[#0c3850] px-4 py-3 text-sm font-extrabold text-[#cffafe] active:scale-[0.98]"
            >
              Continuar assim
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
