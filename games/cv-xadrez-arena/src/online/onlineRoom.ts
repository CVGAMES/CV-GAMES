import {
  COMBAT_DROP_RETURN_DELAY,
  MAX_PUNCHES_PER_SEQUENCE,
  PUNCH_CHARGE_RECHARGE_COOLDOWN,
} from '../game/constants';
import type { PieceType, PlayerColor } from '../game/constants';
import type { EmoteVariant } from '../game/emoteMotion';
import type { CharacterPhysicsState, PiecePhysicsState } from '../game/physics';

export type OnlineRoomRole = 'host' | 'guest';
export type OnlineRoomStatus = 'connecting' | 'waiting' | 'ready' | 'disconnected' | 'error';

export interface OnlineMove {
  from: string;
  to: string;
  color: PlayerColor;
  promotion?: Exclude<PieceType, 'p' | 'k'>;
  clock?: { wMs: number; bMs: number };
}

export interface OnlineArenaFrame {
  actor: CharacterPhysicsState;
  affected: CharacterPhysicsState | null;
  pieces: PiecePhysicsState[];
}

export interface OnlineRoomState {
  code: string;
  role: OnlineRoomRole;
  localColor: PlayerColor;
  localNickname: string;
  opponentNickname: string | null;
  status: OnlineRoomStatus;
  message: string;
}

export type QuickMatchStatus = 'connecting' | 'searching' | 'matched' | 'error';

export interface QuickMatchState {
  status: QuickMatchStatus;
  message: string;
  waitingCount: number;
}

export interface QuickMatchPair {
  code: string;
  role: OnlineRoomRole;
  opponentNickname: string;
}

interface PresenceMember {
  sessionId: string;
  nickname: string;
  role: OnlineRoomRole;
  joinedAt: number;
  locked?: boolean;
  [key: string]: unknown;
}

interface PresenceMessage {
  payload?: unknown;
}

interface RealtimeChannel {
  on(type: 'presence', filter: { event: 'sync' }, callback: () => void): this;
  on(type: 'broadcast', filter: { event: 'move' | 'frame' | 'timeout' | 'quick-match-offer' | 'quick-match-accept' | 'quick-match-commit' }, callback: (message: PresenceMessage) => void): this;
  subscribe(callback: (status: string) => void): this;
  track(state: PresenceMember): Promise<unknown>;
  send(
    message:
      | { type: 'broadcast'; event: 'move'; payload: OnlineMove }
      | { type: 'broadcast'; event: 'frame'; payload: OnlineArenaFrame }
      | { type: 'broadcast'; event: 'timeout'; payload: { color: PlayerColor } }
      | { type: 'broadcast'; event: 'quick-match-offer' | 'quick-match-accept' | 'quick-match-commit'; payload: Record<string, unknown> },
  ): Promise<unknown>;
  presenceState(): Record<string, PresenceMember[]>;
  unsubscribe(): Promise<unknown>;
}

interface RealtimeClient {
  channel(topic: string, options?: Record<string, unknown>): RealtimeChannel;
  removeChannel(channel: RealtimeChannel): Promise<unknown>;
}

interface SupabaseBrowserConfig {
  url?: string;
  publicKey?: string;
}

interface SupabaseBrowserSdk {
  createClient(
    url: string,
    publicKey: string,
    options?: Record<string, unknown>,
  ): RealtimeClient;
}

declare global {
  interface Window {
    CV_GAMES_SUPABASE?: SupabaseBrowserConfig;
    supabase?: SupabaseBrowserSdk;
  }
}

export function readCurrentProfileNickname(): string {
  try {
    const profile = JSON.parse(window.localStorage.getItem('cv-games-profile') || 'null') as {
      nickname?: unknown;
    } | null;
    const nickname = String(profile?.nickname ?? '').trim().replace(/\s+/g, ' ');
    return Array.from(nickname).slice(0, 24).join('') || 'Jogador';
  } catch {
    return 'Jogador';
  }
}

export function createRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const values = new Uint8Array(8);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(values);
  } else {
    for (let i = 0; i < values.length; i += 1) values[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join('');
}

function readPresence(channel: RealtimeChannel): PresenceMember[] {
  return Object.values(channel.presenceState()).flat().filter((entry) =>
    entry && (entry.role === 'host' || entry.role === 'guest') && typeof entry.nickname === 'string',
  );
}

type QuickQueueState = 'searching' | 'offering' | 'paired';

interface QuickQueueMember extends PresenceMember {
  quickMatchState: QuickQueueState;
  invitationSessionId?: string;
  opponentSessionId?: string;
  roomCode?: string;
  matchRole?: OnlineRoomRole;
}

function readQuickQueue(channel: RealtimeChannel): QuickQueueMember[] {
  return Object.values(channel.presenceState()).flat().filter((entry): entry is QuickQueueMember =>
    entry &&
    (entry.role === 'host' || entry.role === 'guest') &&
    typeof entry.sessionId === 'string' &&
    typeof entry.nickname === 'string' &&
    typeof entry.joinedAt === 'number' &&
    (entry.quickMatchState === 'searching' || entry.quickMatchState === 'offering' || entry.quickMatchState === 'paired'),
  );
}

function pairRoomCode(firstSessionId: string, secondSessionId: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const source = [firstSessionId, secondSessionId].sort().join(':');
  let value = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    value = Math.imul(value ^ source.charCodeAt(index), 0x01000193);
  }
  let code = '';
  for (let index = 0; index < 8; index += 1) {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    code += alphabet[(value >>> 0) % alphabet.length];
  }
  return code;
}

function parseOnlineMove(value: unknown): OnlineMove | null {
  if (!value || typeof value !== 'object') return null;
  const move = value as Partial<OnlineMove>;
  if (
    typeof move.from !== 'string' || !/^[a-h][1-8]$/.test(move.from) ||
    typeof move.to !== 'string' || !/^[a-h][1-8]$/.test(move.to) ||
    (move.color !== 'w' && move.color !== 'b') ||
    (move.promotion !== undefined && !['q', 'r', 'b', 'n'].includes(move.promotion))
  ) {
    return null;
  }
  return {
    from: move.from,
    to: move.to,
    color: move.color,
    promotion: move.promotion,
    ...(move.clock && typeof move.clock === 'object' &&
      Number.isFinite(move.clock.wMs) && Number.isFinite(move.clock.bMs) &&
      move.clock.wMs >= 0 && move.clock.bMs >= 0 &&
      move.clock.wMs <= 60 * 60 * 1000 && move.clock.bMs <= 60 * 60 * 1000
      ? { clock: { wMs: move.clock.wMs, bMs: move.clock.bMs } }
      : {}),
  };
}

const characterNumberFields = [
  'x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'coyoteTimer', 'jumpBufferTimer', 'walkCycle', 'emoteTimer',
  'speedRatio', 'leanPitch', 'leanRoll', 'squashY', 'balance', 'stumbleTimer', 'stumbleTwist',
  'stunTimer', 'pushCooldown', 'knockdownProtectionTimer', 'knockdownBlend', 'hitFlashTimer',
  'comboTimer', 'comboHits', 'strongComboCooldown', 'combatEnergy', 'energyRegenDelay',
  'punchesRemaining', 'punchSequenceCooldown', 'grappleDuration', 'grappleAttemptTimer',
  'grappleStruggleMeter', 'grappleEscapeCooldown', 'grappleTapCooldown', 'grappleBreakAnimTimer',
  'twoHandHitsTaken',
] as const;

const handNumberFields = [
  'reachBlend', 'worldX', 'worldY', 'worldZ', 'punchTimer', 'punchCooldown',
] as const;

function readOnlineNumbers(
  value: Record<string, unknown>,
  fields: readonly string[],
): Record<string, number> | null {
  const result: Record<string, number> = {};
  for (const field of fields) {
    const number = value[field];
    if (typeof number !== 'number' || !Number.isFinite(number) || Math.abs(number) > 100_000) {
      return null;
    }
    result[field] = number;
  }
  return result;
}

function readOptionalOnlineNumber(
  value: Record<string, unknown>,
  field: string,
  fallback: number,
  min: number,
  max: number,
): number | null {
  const raw = value[field];
  if (raw === undefined) return fallback;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  return Math.max(min, Math.min(max, raw));
}

function parseOnlineHand(value: unknown): CharacterPhysicsState['leftHand'] | null {
  if (!value || typeof value !== 'object') return null;
  const hand = value as Record<string, unknown>;
  const numbers = readOnlineNumbers(hand, handNumberFields);
  const grabbedPieceId = hand.grabbedPieceId;
  if (
    !numbers ||
    typeof hand.reaching !== 'boolean' ||
    typeof hand.punchHitRegistered !== 'boolean' ||
    typeof hand.punchChargeConsumed !== 'boolean' ||
    (hand.superPunch !== undefined && typeof hand.superPunch !== 'boolean') ||
    typeof hand.prevHeld !== 'boolean' ||
    !(grabbedPieceId === null || (typeof grabbedPieceId === 'string' && grabbedPieceId.length <= 64))
  ) return null;
  return {
    ...numbers,
    reaching: hand.reaching,
    grabbedPieceId,
    punchHitRegistered: hand.punchHitRegistered,
    punchChargeConsumed: hand.punchChargeConsumed,
    superPunch: hand.superPunch === true,
    prevHeld: hand.prevHeld,
  } as CharacterPhysicsState['leftHand'];
}

function parseOnlineCharacter(value: unknown): CharacterPhysicsState | null {
  if (!value || typeof value !== 'object') return null;
  const character = value as Record<string, unknown>;
  const color = character.color;
  const numbers = readOnlineNumbers(character, characterNumberFields);
  const leftHand = parseOnlineHand(character.leftHand);
  const rightHand = parseOnlineHand(character.rightHand);
  const tacticalDashTimer = readOptionalOnlineNumber(character, 'tacticalDashTimer', 0, 0, 1);
  const tacticalDashCooldown = readOptionalOnlineNumber(character, 'tacticalDashCooldown', 0, 0, 30);
  const tacticalDashDirX = readOptionalOnlineNumber(character, 'tacticalDashDirX', 0, -1, 1);
  const tacticalDashDirZ = readOptionalOnlineNumber(character, 'tacticalDashDirZ', 0, -1, 1);
  const colorOrNull = (candidate: unknown) => candidate === null || candidate === 'w' || candidate === 'b';
  const comboLastHand = character.comboLastHand;
  const twoHandPieceId = character.twoHandPieceId;
  if (
    (color !== 'w' && color !== 'b') || !numbers || !leftHand || !rightHand ||
    tacticalDashTimer === null || tacticalDashCooldown === null ||
    tacticalDashDirX === null || tacticalDashDirZ === null ||
    typeof character.grounded !== 'boolean' || typeof character.isKnockedDown !== 'boolean' ||
    !colorOrNull(character.grappleTargetColor) || !colorOrNull(character.grabbedByColor) ||
    !colorOrNull(character.comboTargetColor) ||
    !(comboLastHand === null || comboLastHand === 'left' || comboLastHand === 'right') ||
    !(twoHandPieceId === null || (typeof twoHandPieceId === 'string' && twoHandPieceId.length <= 64))
  ) return null;

  return {
    ...numbers,
    tacticalDashTimer,
    tacticalDashCooldown,
    tacticalDashDirX,
    tacticalDashDirZ,
    hitsTowardKnockdown: typeof character.hitsTowardKnockdown === 'number' &&
      Number.isFinite(character.hitsTowardKnockdown)
      ? Math.max(0, Math.min(3, character.hitsTowardKnockdown))
      : 0,
    punchChargeRechargeCooldown: typeof character.punchChargeRechargeCooldown === 'number' &&
      Number.isFinite(character.punchChargeRechargeCooldown) && character.punchChargeRechargeCooldown >= 0
      ? Math.min(character.punchChargeRechargeCooldown, 60)
      : numbers.punchesRemaining < MAX_PUNCHES_PER_SEQUENCE
        ? PUNCH_CHARGE_RECHARGE_COOLDOWN
        : 0,
    superPunchCooldown: typeof character.superPunchCooldown === 'number' &&
      Number.isFinite(character.superPunchCooldown) && character.superPunchCooldown >= 0
      ? Math.min(character.superPunchCooldown, 60)
      : 0,
    color,
    grounded: character.grounded,
    isKnockedDown: character.isKnockedDown,
    // Keep older clients compatible while syncing which dance is playing.
    emoteVariant: (
      typeof character.emoteVariant === 'number' &&
      Number.isInteger(character.emoteVariant) &&
      character.emoteVariant >= 1 &&
      character.emoteVariant <= 12
        ? character.emoteVariant
        : 1
    ) as EmoteVariant,
    comboLastHand,
    comboTargetColor: character.comboTargetColor,
    grappleTargetColor: character.grappleTargetColor,
    grabbedByColor: character.grabbedByColor,
    twoHandPieceId,
    leftHand,
    rightHand,
  } as CharacterPhysicsState;
}

function parseOnlinePiece(value: unknown): PiecePhysicsState | null {
  if (!value || typeof value !== 'object') return null;
  const piece = value as Record<string, unknown>;
  const combatDropTimer = typeof piece.combatDropTimer === 'number' && Number.isFinite(piece.combatDropTimer)
    ? Math.max(0, Math.min(COMBAT_DROP_RETURN_DELAY, piece.combatDropTimer))
    : 0;
  const numbers = readOnlineNumbers(piece, [
    'x', 'y', 'z', 'vx', 'vy', 'vz', 'tiltX', 'tiltZ', 'heldHands', 'capturedSlotIndex',
  ]);
  const settlingTarget = piece.settlingTarget;
  let parsedTarget: PiecePhysicsState['settlingTarget'] = null;
  if (settlingTarget !== null) {
    if (!settlingTarget || typeof settlingTarget !== 'object') return null;
    const target = settlingTarget as Record<string, unknown>;
    if (['x', 'y', 'z'].some((field) => typeof target[field] !== 'number' || !Number.isFinite(target[field]))) return null;
    parsedTarget = { x: target.x as number, y: target.y as number, z: target.z as number };
  }
  if (
    !numbers || typeof piece.id !== 'string' || piece.id.length < 1 || piece.id.length > 64 ||
    typeof piece.originSquare !== 'string' || !/^[a-h][1-8]$/.test(piece.originSquare) ||
    (piece.color !== 'w' && piece.color !== 'b') ||
    !['p', 'r', 'n', 'b', 'q', 'k'].includes(String(piece.type)) ||
    !(piece.heldBy === null || piece.heldBy === 'w' || piece.heldBy === 'b') ||
    typeof piece.fallingFromDrop !== 'boolean' || typeof piece.captured !== 'boolean'
  ) return null;
  return {
    ...numbers,
    id: piece.id,
    color: piece.color,
    type: piece.type as PieceType,
    originSquare: piece.originSquare,
    heldBy: piece.heldBy,
    fallingFromDrop: piece.fallingFromDrop,
    combatDropTimer,
    settlingTarget: parsedTarget,
    captured: piece.captured,
  } as PiecePhysicsState;
}

function parseOnlineArenaFrame(value: unknown, remoteColor: PlayerColor, localColor: PlayerColor): OnlineArenaFrame | null {
  if (!value || typeof value !== 'object') return null;
  const frame = value as Record<string, unknown>;
  const actor = parseOnlineCharacter(frame.actor);
  const affected = frame.affected === null ? null : parseOnlineCharacter(frame.affected);
  if (
    !actor || actor.color !== remoteColor ||
    (frame.affected !== null && (!affected || affected.color !== localColor)) ||
    !Array.isArray(frame.pieces) || frame.pieces.length > 32
  ) return null;
  const pieces = frame.pieces.map(parseOnlinePiece);
  if (pieces.some((piece) => piece === null)) return null;
  return { actor, affected, pieces: pieces as PiecePhysicsState[] };
}

export class OnlineRoomSession {
  readonly code: string;
  readonly role: OnlineRoomRole;
  readonly localColor: PlayerColor;
  readonly localNickname: string;
  private readonly sessionId = window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  private readonly client: RealtimeClient;
  private readonly channel: RealtimeChannel;
  private readonly onState: (state: OnlineRoomState) => void;
  private readonly onMove: (move: OnlineMove) => void;
  private readonly onFrame: (frame: OnlineArenaFrame) => void;
  private readonly onTimeout: (color: PlayerColor, clock?: { wMs: number; bMs: number }) => void;
  private state: OnlineRoomState;
  private lastPublishedState = '';
  private tracked = false;
  private disposed = false;
  private opponentWasConnected = false;
  private roomLocked = false;
  private guestTimeout = 0;
  private lastFrameSentAt = 0;

  constructor(
    code: string,
    role: OnlineRoomRole,
    nickname: string,
    onState: (state: OnlineRoomState) => void,
    onMove: (move: OnlineMove) => void,
    onFrame: (frame: OnlineArenaFrame) => void,
    onTimeout: (color: PlayerColor, clock?: { wMs: number; bMs: number }) => void,
  ) {
    const config = window.parent.CV_GAMES_SUPABASE;
    const sdk = window.parent.supabase;
    if (!config?.url || !config.publicKey || !sdk?.createClient) {
      throw new Error('O serviço online do CV GAMES não está disponível nesta página. Abra o jogo pelo portal do site e tente novamente.');
    }

    this.code = code.toUpperCase();
    this.role = role;
    this.localColor = role === 'host' ? 'w' : 'b';
    this.localNickname = nickname;
    this.onState = onState;
    this.onMove = onMove;
    this.onFrame = onFrame;
    this.onTimeout = onTimeout;
    this.state = {
      code: this.code,
      role,
      localColor: this.localColor,
      localNickname: nickname,
      opponentNickname: null,
      status: 'connecting',
      message: 'Conectando à sala…',
    };
    this.client = sdk.createClient(config.url, config.publicKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 30 } },
    });
    this.channel = this.client.channel(`cv-xadrez-arena:${this.code}`, {
      config: { presence: { key: this.sessionId }, broadcast: { self: false } },
    });

    this.channel.on('presence', { event: 'sync' }, () => this.syncPresence());
    this.channel.on('broadcast', { event: 'move' }, ({ payload }) => {
      const move = parseOnlineMove(payload);
      if (move && move.color !== this.localColor && !this.disposed) this.onMove(move);
    });
    this.channel.on('broadcast', { event: 'frame' }, ({ payload }) => {
      const frame = parseOnlineArenaFrame(payload, this.localColor === 'w' ? 'b' : 'w', this.localColor);
      if (frame && !this.disposed) this.onFrame(frame);
    });
    this.channel.on('broadcast', { event: 'timeout' }, ({ payload }) => {
      if (!payload || typeof payload !== 'object' || this.disposed) return;
      const message = payload as { color?: unknown; wMs?: unknown; bMs?: unknown };
      const color = message.color;
      const clock = typeof message.wMs === 'number' && typeof message.bMs === 'number' &&
        Number.isFinite(message.wMs) && Number.isFinite(message.bMs) &&
        message.wMs >= 0 && message.bMs >= 0 && message.wMs <= 60 * 60 * 1000 && message.bMs <= 60 * 60 * 1000
        ? { wMs: message.wMs, bMs: message.bMs }
        : undefined;
      if ((color === 'w' || color === 'b') && color !== this.localColor) this.onTimeout(color, clock);
    });
    this.channel.subscribe((status) => {
      if (this.disposed) return;
      if (status === 'SUBSCRIBED') {
        if (this.role === 'host') void this.trackSelf();
        else {
          this.guestTimeout = window.setTimeout(() => {
            if (!this.tracked && !this.disposed) {
              this.fail('Não encontrei uma sala aberta com esse código. Confira o código e tente novamente.');
            }
          }, 4500);
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.fail('Não foi possível conectar à sala. Verifique sua conexão e tente de novo.');
      }
    });
    this.publish();
  }

  getState(): OnlineRoomState {
    return this.state;
  }

  private publish(): void {
    if (this.disposed) return;
    const snapshot = JSON.stringify(this.state);
    if (snapshot === this.lastPublishedState) return;
    this.lastPublishedState = snapshot;
    this.onState(this.state);
  }

  private fail(message: string): void {
    this.state = { ...this.state, status: 'error', message };
    this.publish();
    void this.leave();
  }

  private async trackSelf(): Promise<void> {
    if (this.tracked || this.disposed) return;
    this.tracked = true;
    const status = await this.channel.track({
      sessionId: this.sessionId,
      nickname: this.localNickname,
      role: this.role,
      joinedAt: Date.now(),
    });
    if (status !== 'ok') {
      this.tracked = false;
      this.fail('Não consegui entrar na sala. Verifique a conexão e tente novamente.');
      return;
    }
    this.syncPresence();
  }

  private syncPresence(): void {
    if (this.disposed) return;
    const members = readPresence(this.channel);
    const others = members.filter((member) => member.sessionId !== this.sessionId);

    if (this.tracked && members.length > 2) {
      this.fail('Cada sala aceita somente dois jogadores.');
      return;
    }

    if (this.role === 'guest' && !this.tracked) {
      const host = others.find((member) => member.role === 'host');
      if (host) {
        if (host.locked) {
          this.fail('Esta sala já iniciou outra partida. Peça um novo código ao anfitrião.');
          return;
        }
        if (members.length >= 2) {
          this.fail('Esta sala já tem dois jogadores. Peça outro código para a partida.');
          return;
        }
        window.clearTimeout(this.guestTimeout);
        void this.trackSelf();
      }
      return;
    }

    const opponent = others.find((member) => member.role !== this.role);
    if (opponent) {
      this.opponentWasConnected = true;
      if (!this.roomLocked) {
        this.roomLocked = true;
        void this.channel.track({
          sessionId: this.sessionId,
          nickname: this.localNickname,
          role: this.role,
          joinedAt: Date.now(),
          locked: true,
        }).then((status) => {
          if (status !== 'ok' && !this.disposed) {
            this.fail('A sala perdeu a sincronização. A partida foi encerrada.');
          }
        }).catch(() => this.fail('A sala perdeu a sincronização. A partida foi encerrada.'));
      }
    }
    const nextStatus: OnlineRoomStatus = opponent
      ? 'ready'
      : this.opponentWasConnected
        ? 'disconnected'
        : 'waiting';
    const message = nextStatus === 'ready'
      ? 'O adversário entrou. Partida iniciada.'
      : nextStatus === 'disconnected'
        ? 'O adversário desconectou. A partida foi pausada; somente a mesma conexão pode voltar.'
        : this.role === 'host'
          ? 'Sala criada. Compartilhe o código com o outro jogador.'
          : 'Entrando na sala…';
    this.state = { ...this.state, opponentNickname: opponent?.nickname ?? null, status: nextStatus, message };
    this.publish();
  }

  async sendMove(move: OnlineMove): Promise<void> {
    if (this.disposed || this.state.status !== 'ready' || move.color !== this.localColor) return;
    try {
      const status = await this.channel.send({ type: 'broadcast', event: 'move', payload: move });
      if (status !== 'ok') this.fail('O lance não foi sincronizado. A partida foi pausada para evitar divergência.');
    } catch {
      this.fail('A conexão caiu antes de sincronizar o lance. A partida foi pausada.');
    }
  }

  async sendTimeout(color: PlayerColor, clock: { wMs: number; bMs: number }): Promise<void> {
    if (this.disposed || this.state.status !== 'ready' || color !== this.localColor) return;
    try {
      await this.channel.send({ type: 'broadcast', event: 'timeout', payload: { color, ...clock } });
    } catch {
      // The local clock still ends the match if the peer has already disconnected.
    }
  }

  async sendFrame(frame: OnlineArenaFrame): Promise<void> {
    const now = performance.now();
    if (this.disposed || this.state.status !== 'ready' || frame.actor.color !== this.localColor || now - this.lastFrameSentAt < 50) return;
    this.lastFrameSentAt = now;
    try {
      const status = await this.channel.send({ type: 'broadcast', event: 'frame', payload: frame });
      if (status !== 'ok') this.fail('A sincronização das ações caiu. A partida foi pausada.');
    } catch {
      this.fail('A conexão caiu durante a partida. A partida foi pausada.');
    }
  }

  async leave(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    window.clearTimeout(this.guestTimeout);
    await this.client.removeChannel(this.channel);
  }
}

export class QuickMatchSession {
  private readonly sessionId = window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  private readonly joinedAt = Date.now();
  private readonly client: RealtimeClient;
  private readonly channel: RealtimeChannel;
  private readonly nickname: string;
  private readonly onState: (state: QuickMatchState) => void;
  private readonly onMatch: (pair: QuickMatchPair) => void;
  private state: QuickMatchState = { status: 'connecting', message: 'Conectando à fila de partidas…', waitingCount: 1 };
  private localQueueState: QuickQueueState | 'connecting' = 'connecting';
  private activeOffer: { guestSessionId: string; code: string } | null = null;
  private pendingOffer: { leaderSessionId: string; code: string } | null = null;
  private tracked = false;
  private disposed = false;
  private completionStarted = false;
  private lastOfferSentAt = 0;
  private lastAcceptSentAt = 0;
  private offerRetryTimer = 0;
  private offerExpiryTimer = 0;

  constructor(
    nickname: string,
    onState: (state: QuickMatchState) => void,
    onMatch: (pair: QuickMatchPair) => void,
  ) {
    const config = window.parent.CV_GAMES_SUPABASE;
    const sdk = window.parent.supabase;
    if (!config?.url || !config.publicKey || !sdk?.createClient) {
      throw new Error('O serviço online do CV GAMES não está disponível nesta página. Abra o jogo pelo portal do site e tente novamente.');
    }

    this.nickname = nickname;
    this.onState = onState;
    this.onMatch = onMatch;
    this.client = sdk.createClient(config.url, config.publicKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 12 } },
    });
    this.channel = this.client.channel('cv-xadrez-arena:quick-matchmaking', {
      config: { presence: { key: this.sessionId }, broadcast: { self: false } },
    });

    this.channel.on('presence', { event: 'sync' }, () => this.syncQueue());
    this.channel.on('broadcast', { event: 'quick-match-offer' }, ({ payload }) => this.receiveOffer(payload));
    this.channel.on('broadcast', { event: 'quick-match-accept' }, ({ payload }) => this.receiveAccept(payload));
    this.channel.on('broadcast', { event: 'quick-match-commit' }, ({ payload }) => this.receiveCommit(payload));
    this.channel.subscribe((status) => {
      if (this.disposed) return;
      if (status === 'SUBSCRIBED') {
        void this.enterQueue();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.fail('Não foi possível entrar na fila online. Verifique sua conexão e tente novamente.');
      }
    });
  }

  getState(): QuickMatchState {
    return this.state;
  }

  private publish(state: Omit<QuickMatchState, 'waitingCount'> & { waitingCount?: number }): void {
    if (this.disposed) return;
    const waitingCount = state.status === 'matched' || state.status === 'error'
      ? 0
      : state.waitingCount ?? this.countWaitingPlayers();
    this.state = { ...state, waitingCount };
    this.onState(this.state);
  }

  private countWaitingPlayers(): number {
    const count = this.currentMembers().filter((member) =>
      member.quickMatchState === 'searching' || member.quickMatchState === 'offering',
    ).length;
    return Math.max(count, this.localQueueState === 'searching' || this.localQueueState === 'offering' ? 1 : 0);
  }

  private fail(message: string): void {
    if (this.disposed) return;
    this.publish({ status: 'error', message });
    void this.leave();
  }

  private memberState(
    quickMatchState: QuickQueueState,
    opponentSessionId?: string,
    roomCode?: string,
    matchRole?: OnlineRoomRole,
  ): QuickQueueMember {
    return {
      sessionId: this.sessionId,
      nickname: this.nickname,
      role: matchRole ?? 'host',
      joinedAt: this.joinedAt,
      quickMatchState,
      ...(quickMatchState === 'offering' && opponentSessionId ? { invitationSessionId: opponentSessionId } : {}),
      ...(opponentSessionId ? { opponentSessionId } : {}),
      ...(roomCode ? { roomCode } : {}),
      ...(matchRole ? { matchRole } : {}),
    };
  }

  private async updatePresence(
    quickMatchState: QuickQueueState,
    opponentSessionId?: string,
    roomCode?: string,
    matchRole?: OnlineRoomRole,
  ): Promise<boolean> {
    if (this.disposed) return false;
    try {
      const result = await this.channel.track(this.memberState(quickMatchState, opponentSessionId, roomCode, matchRole));
      if (result !== 'ok' && !this.disposed) {
        this.fail('A fila perdeu a conexão. Tente procurar partida novamente.');
        return false;
      }
      return result === 'ok';
    } catch {
      this.fail('A fila perdeu a conexão. Tente procurar partida novamente.');
      return false;
    }
  }

  private async enterQueue(): Promise<void> {
    if (this.tracked || this.disposed) return;
    this.tracked = true;
    this.localQueueState = 'searching';
    const tracked = await this.updatePresence('searching');
    if (!tracked || this.disposed) return;
    this.publish({ status: 'searching', message: 'Você está na fila. Assim que outra pessoa procurar partida rápida, vocês serão conectados.' });
    this.syncQueue();
  }

  private currentMembers(): QuickQueueMember[] {
    return readQuickQueue(this.channel).sort((a, b) =>
      a.joinedAt - b.joinedAt || a.sessionId.localeCompare(b.sessionId),
    );
  }

  private syncQueue(): void {
    if (!this.tracked || this.disposed || this.completionStarted) return;
    const members = this.currentMembers();
    const waitingCount = Math.max(
      members.filter((member) => member.quickMatchState === 'searching' || member.quickMatchState === 'offering').length,
      this.localQueueState === 'searching' || this.localQueueState === 'offering' ? 1 : 0,
    );
    if (this.state.status !== 'matched' && this.state.status !== 'error' && this.state.waitingCount !== waitingCount) {
      this.publish({ ...this.state, waitingCount });
    }

    const pairedHost = members.find((member) =>
      member.quickMatchState === 'paired' &&
      member.matchRole === 'host' &&
      member.opponentSessionId === this.sessionId &&
      typeof member.roomCode === 'string',
    );
    if (pairedHost && this.localQueueState === 'searching') {
      this.pendingOffer = { leaderSessionId: pairedHost.sessionId, code: pairedHost.roomCode! };
      void this.completeAsGuest(pairedHost.sessionId, pairedHost.roomCode!, pairedHost.nickname);
      return;
    }

    const invitation = members.find((member) =>
      member.quickMatchState === 'offering' &&
      member.invitationSessionId === this.sessionId &&
      typeof member.roomCode === 'string',
    );
    if (invitation && this.localQueueState === 'searching') {
      this.pendingOffer = { leaderSessionId: invitation.sessionId, code: invitation.roomCode! };
      this.sendAcceptIfNeeded();
      return;
    }

    if (this.localQueueState === 'offering') {
      this.sendOfferIfNeeded();
      return;
    }
    if (this.localQueueState !== 'searching') return;

    const reservedIds = new Set<string>();
    for (const member of members) {
      if (member.quickMatchState === 'offering') {
        reservedIds.add(member.sessionId);
        if (member.invitationSessionId) reservedIds.add(member.invitationSessionId);
      }
    }
    const waiting = members.filter((member) =>
      member.quickMatchState === 'searching' && !reservedIds.has(member.sessionId),
    );
    if (waiting.length >= 2 && waiting[0].sessionId === this.sessionId) {
      this.beginOffer(waiting[1]);
    }
  }

  private beginOffer(guest: QuickQueueMember): void {
    if (this.localQueueState !== 'searching' || this.disposed) return;
    const code = pairRoomCode(this.sessionId, guest.sessionId);
    this.localQueueState = 'offering';
    this.activeOffer = { guestSessionId: guest.sessionId, code };
    this.lastOfferSentAt = 0;
    void (async () => {
      if (!await this.updatePresence('offering', guest.sessionId, code, 'host') || this.disposed) return;
      this.publish({ status: 'searching', message: 'Convite enviado. Aguardando a confirmação do adversário…' });
      this.sendOfferIfNeeded();
      this.offerRetryTimer = window.setInterval(() => this.sendOfferIfNeeded(), 1800);
      this.offerExpiryTimer = window.setTimeout(() => {
        if (this.localQueueState !== 'offering' || this.disposed) return;
        this.clearOfferTimers();
        this.activeOffer = null;
        this.localQueueState = 'searching';
        void (async () => {
          if (!await this.updatePresence('searching') || this.disposed) return;
          this.publish({ status: 'searching', message: 'Ainda procurando. Você continua na fila para encontrar outra pessoa.' });
          this.syncQueue();
        })();
      }, 12000);
    })();
  }

  private clearOfferTimers(): void {
    window.clearInterval(this.offerRetryTimer);
    window.clearTimeout(this.offerExpiryTimer);
    this.offerRetryTimer = 0;
    this.offerExpiryTimer = 0;
  }

  private sendOfferIfNeeded(): void {
    if (this.localQueueState !== 'offering' || !this.activeOffer || this.disposed) return;
    if (Date.now() - this.lastOfferSentAt < 1400) return;
    this.lastOfferSentAt = Date.now();
    void this.channel.send({
      type: 'broadcast',
      event: 'quick-match-offer',
      payload: { fromSessionId: this.sessionId, toSessionId: this.activeOffer.guestSessionId, code: this.activeOffer.code },
    }).catch(() => undefined);
  }

  private receiveOffer(value: unknown): void {
    if (!value || typeof value !== 'object' || this.disposed) return;
    const message = value as Record<string, unknown>;
    if (
      message.toSessionId !== this.sessionId ||
      typeof message.fromSessionId !== 'string' ||
      typeof message.code !== 'string' ||
      message.code !== pairRoomCode(message.fromSessionId, this.sessionId) ||
      this.localQueueState !== 'searching'
    ) return;
    this.pendingOffer = { leaderSessionId: message.fromSessionId, code: message.code };
    this.syncQueue();
  }

  private sendAcceptIfNeeded(): void {
    if (!this.pendingOffer || this.localQueueState !== 'searching' || this.disposed) return;
    if (Date.now() - this.lastAcceptSentAt < 1300) return;
    this.lastAcceptSentAt = Date.now();
    void this.channel.send({
      type: 'broadcast',
      event: 'quick-match-accept',
      payload: { fromSessionId: this.sessionId, toSessionId: this.pendingOffer.leaderSessionId, code: this.pendingOffer.code },
    }).catch(() => undefined);
  }

  private receiveAccept(value: unknown): void {
    if (!value || typeof value !== 'object' || this.disposed || this.localQueueState !== 'offering' || !this.activeOffer) return;
    const message = value as Record<string, unknown>;
    if (
      message.toSessionId !== this.sessionId ||
      message.fromSessionId !== this.activeOffer.guestSessionId ||
      message.code !== this.activeOffer.code
    ) return;
    const guest = this.currentMembers().find((member) => member.sessionId === this.activeOffer?.guestSessionId);
    if (!guest) return;
    void this.completeAsHost(guest);
  }

  private receiveCommit(value: unknown): void {
    if (!value || typeof value !== 'object' || this.disposed || this.localQueueState !== 'searching') return;
    const message = value as Record<string, unknown>;
    if (
      message.toSessionId !== this.sessionId ||
      typeof message.fromSessionId !== 'string' ||
      typeof message.code !== 'string' ||
      message.code !== pairRoomCode(message.fromSessionId, this.sessionId) ||
      (this.pendingOffer && (
        this.pendingOffer.leaderSessionId !== message.fromSessionId ||
        this.pendingOffer.code !== message.code
      ))
    ) return;
    this.pendingOffer = { leaderSessionId: message.fromSessionId, code: message.code };
    const leader = this.currentMembers().find((member) => member.sessionId === message.fromSessionId);
    const leaderNickname = typeof message.nickname === 'string'
      ? message.nickname
      : leader?.nickname ?? 'Adversário';
    void this.completeAsGuest(message.fromSessionId, message.code, leaderNickname);
  }

  private async completeAsHost(guest: QuickQueueMember): Promise<void> {
    if (this.completionStarted || !this.activeOffer || this.disposed) return;
    this.completionStarted = true;
    this.clearOfferTimers();
    const { code } = this.activeOffer;
    this.localQueueState = 'paired';
    if (!await this.updatePresence('paired', guest.sessionId, code, 'host') || this.disposed) return;
    try {
      await this.channel.send({
        type: 'broadcast',
        event: 'quick-match-commit',
        payload: { fromSessionId: this.sessionId, toSessionId: guest.sessionId, code, nickname: this.nickname },
      });
    } catch {
      // The paired presence state provides a second path if this one-time message is missed.
    }
    this.publish({ status: 'matched', message: `Adversário encontrado: ${guest.nickname}. Conectando à partida…` });
    this.onMatch({ code, role: 'host', opponentNickname: guest.nickname });
    this.offerExpiryTimer = window.setTimeout(() => { void this.leave(); }, 5000);
  }

  private async completeAsGuest(leaderSessionId: string, code: string, leaderNickname: string): Promise<void> {
    if (this.completionStarted || this.disposed || this.localQueueState !== 'searching') return;
    this.completionStarted = true;
    this.localQueueState = 'paired';
    if (!await this.updatePresence('paired', leaderSessionId, code, 'guest') || this.disposed) return;
    this.publish({ status: 'matched', message: `Adversário encontrado: ${leaderNickname}. Conectando à partida…` });
    this.onMatch({ code, role: 'guest', opponentNickname: leaderNickname });
    void this.leave();
  }

  async leave(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.clearOfferTimers();
    await this.client.removeChannel(this.channel);
  }
}
