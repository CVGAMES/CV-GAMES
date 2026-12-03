import { MAX_PUNCHES_PER_SEQUENCE, PUNCH_CHARGE_RECHARGE_COOLDOWN } from '../game/constants';
import type { PieceType, PlayerColor } from '../game/constants';
import type { CharacterPhysicsState, PiecePhysicsState } from '../game/physics';

export type OnlineRoomRole = 'host' | 'guest';
export type OnlineRoomStatus = 'connecting' | 'waiting' | 'ready' | 'disconnected' | 'error';

export interface OnlineMove {
  from: string;
  to: string;
  color: PlayerColor;
  promotion?: Exclude<PieceType, 'p' | 'k'>;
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

interface PresenceMember {
  sessionId: string;
  nickname: string;
  role: OnlineRoomRole;
  joinedAt: number;
  locked?: boolean;
}

interface PresenceMessage {
  payload?: unknown;
}

interface RealtimeChannel {
  on(type: 'presence', filter: { event: 'sync' }, callback: () => void): this;
  on(type: 'broadcast', filter: { event: 'move' | 'frame' }, callback: (message: PresenceMessage) => void): this;
  subscribe(callback: (status: string) => void): this;
  track(state: PresenceMember): Promise<unknown>;
  send(message: { type: 'broadcast'; event: 'move'; payload: OnlineMove } | { type: 'broadcast'; event: 'frame'; payload: OnlineArenaFrame }): Promise<unknown>;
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
  };
}

const characterNumberFields = [
  'x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'coyoteTimer', 'jumpBufferTimer', 'walkCycle',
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
  const colorOrNull = (candidate: unknown) => candidate === null || candidate === 'w' || candidate === 'b';
  const comboLastHand = character.comboLastHand;
  const twoHandPieceId = character.twoHandPieceId;
  if (
    (color !== 'w' && color !== 'b') || !numbers || !leftHand || !rightHand ||
    typeof character.grounded !== 'boolean' || typeof character.isKnockedDown !== 'boolean' ||
    !colorOrNull(character.grappleTargetColor) || !colorOrNull(character.grabbedByColor) ||
    !colorOrNull(character.comboTargetColor) ||
    !(comboLastHand === null || comboLastHand === 'left' || comboLastHand === 'right') ||
    !(twoHandPieceId === null || (typeof twoHandPieceId === 'string' && twoHandPieceId.length <= 64))
  ) return null;

  return {
    ...numbers,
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
