import {
  EMOTE_DURATION_SECONDS,
  DIZZY_SPIN_EMOTE_DURATION_SECONDS,
  MACARENA_EMOTE_DURATION_SECONDS,
  MACARENA_PLAYBACK_RATE,
  SKELETON_SHIELD_EMOTE_DURATION_SECONDS,
} from './constants';
import type { EmoteVariant } from './emoteMotion';

const SKELETON_SHIELD_AUDIO_URL = `${import.meta.env.BASE_URL}assets/aistudio/skeleton-with-shield_5533991a.mp3`;
const MACARENA_AUDIO_URL = `${import.meta.env.BASE_URL}assets/aistudio/macarena-emote.mp3`;
const MOONWALK_AUDIO_URL = `${import.meta.env.BASE_URL}assets/aistudio/moonwalk.mp3`;
const LAUGH_TAUNT_AUDIO_URL = `${import.meta.env.BASE_URL}assets/aistudio/laugh-taunt.mp3`;
const CRYBABY_TAUNT_AUDIO_URL = `${import.meta.env.BASE_URL}assets/aistudio/crybaby-taunt.mp3`;
const COSSACK_DANCE_AUDIO_URL = `${import.meta.env.BASE_URL}assets/aistudio/kazotsky-kick.mp3`;
const DIZZY_SPIN_AUDIO_URL = `${import.meta.env.BASE_URL}assets/aistudio/ventilador-concertado.mp3`;

export function computeEffectiveGain(
  baseGain: number,
  muted: boolean,
  masterVolume: number,
  sfxVolume: number,
): number {
  if (muted) return 0;
  const master = Math.max(0, Math.min(1, Number.isFinite(masterVolume) ? masterVolume : 1));
  const sfx = Math.max(0, Math.min(1, Number.isFinite(sfxVolume) ? sfxVolume : 1));
  return Math.max(0, baseGain * master * sfx);
}

class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;
  private masterVolume = 1.0;
  private sfxVolume = 1.0;
  private lastStepTime = 0;
  private activeEmoteCleanup: (() => void) | null = null;
  private macarenaAudioElement: HTMLAudioElement | null = null;
  private moonwalkAudioElement: HTMLAudioElement | null = null;
  private laughTauntAudioElement: HTMLAudioElement | null = null;
  private crybabyTauntAudioElement: HTMLAudioElement | null = null;
  private cossackDanceAudioElement: HTMLAudioElement | null = null;
  private dizzySpinAudioElement: HTMLAudioElement | null = null;
  private macarenaDurationSeconds = MACARENA_EMOTE_DURATION_SECONDS;
  private macarenaPlaybackActive = false;
  private dizzySpinPlaybackActive = false;
  private skeletonAudioBytes: ArrayBuffer | null = null;
  private skeletonAudioBuffer: AudioBuffer | null = null;
  private skeletonFetchPromise: Promise<ArrayBuffer | null> | null = null;
  private skeletonDecodePromise: Promise<AudioBuffer | null> | null = null;
  private skeletonPlaybackCtxStart: number | null = null;
  private skeletonActiveGain: GainNode | null = null;
  private skeletonActiveElement: HTMLAudioElement | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || this.masterVolume <= 0.001 || this.sfxVolume <= 0.001) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.skeletonAudioBytes && !this.skeletonAudioBuffer && !this.skeletonDecodePromise) {
      void this.decodeSkeletonAudio(this.ctx);
    }
    return this.ctx;
  }

  private scaleGain(baseGain: number): number {
    return Math.max(0.001, computeEffectiveGain(baseGain, this.muted, this.masterVolume, this.sfxVolume));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopEmoteMusic();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setVolumes(masterVolume: number, sfxVolume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, Number.isFinite(masterVolume) ? masterVolume : 1));
    this.sfxVolume = Math.max(0, Math.min(1, Number.isFinite(sfxVolume) ? sfxVolume : 1));
    if (this.skeletonActiveGain && this.ctx) {
      try {
        this.skeletonActiveGain.gain.setValueAtTime(this.scaleGain(0.95), this.ctx.currentTime);
      } catch {
        // Ignore gain updates on closed contexts
      }
    }
    if (this.skeletonActiveElement) {
      this.skeletonActiveElement.volume = computeEffectiveGain(
        0.95,
        this.muted,
        this.masterVolume,
        this.sfxVolume,
      );
    }
    if (this.macarenaAudioElement) {
      this.macarenaAudioElement.volume = computeEffectiveGain(
        0.95,
        this.muted,
        this.masterVolume,
        this.sfxVolume,
      );
    }
    if (this.moonwalkAudioElement) {
      this.moonwalkAudioElement.volume = computeEffectiveGain(
        0.95,
        this.muted,
        this.masterVolume,
        this.sfxVolume,
      );
    }
    if (this.laughTauntAudioElement) {
      this.laughTauntAudioElement.volume = computeEffectiveGain(
        0.95,
        this.muted,
        this.masterVolume,
        this.sfxVolume,
      );
    }
    if (this.crybabyTauntAudioElement) {
      this.crybabyTauntAudioElement.volume = computeEffectiveGain(
        0.95,
        this.muted,
        this.masterVolume,
        this.sfxVolume,
      );
    }
    if (this.cossackDanceAudioElement) {
      this.cossackDanceAudioElement.volume = computeEffectiveGain(
        0.95,
        this.muted,
        this.masterVolume,
        this.sfxVolume,
      );
    }
    if (this.dizzySpinAudioElement) {
      this.dizzySpinAudioElement.volume = computeEffectiveGain(
        0.95,
        this.muted,
        this.masterVolume,
        this.sfxVolume,
      );
    }
  }

  stopEmoteMusic(): void {
    const cleanup = this.activeEmoteCleanup;
    this.activeEmoteCleanup = null;
    this.macarenaPlaybackActive = false;
    this.dizzySpinPlaybackActive = false;
    if (cleanup) cleanup();
  }

  preloadMacarena(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.macarenaAudioElement) return;
    const audio = new Audio(MACARENA_AUDIO_URL);
    audio.preload = 'auto';
    audio.playbackRate = MACARENA_PLAYBACK_RATE;
    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    this.macarenaAudioElement = audio;
    audio.load();
  }

  preloadMoonwalk(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.moonwalkAudioElement) return;
    const audio = new Audio(MOONWALK_AUDIO_URL);
    audio.preload = 'auto';
    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    this.moonwalkAudioElement = audio;
    audio.load();
  }

  preloadLaughTaunt(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.laughTauntAudioElement) return;
    const audio = new Audio(LAUGH_TAUNT_AUDIO_URL);
    audio.preload = 'auto';
    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    this.laughTauntAudioElement = audio;
    audio.load();
  }

  preloadCrybabyTaunt(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.crybabyTauntAudioElement) return;
    const audio = new Audio(CRYBABY_TAUNT_AUDIO_URL);
    audio.preload = 'auto';
    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    this.crybabyTauntAudioElement = audio;
    audio.load();
  }

  preloadCossackDance(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.cossackDanceAudioElement) return;
    const audio = new Audio(COSSACK_DANCE_AUDIO_URL);
    audio.preload = 'auto';
    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    this.cossackDanceAudioElement = audio;
    audio.load();
  }

  preloadDizzySpin(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.dizzySpinAudioElement) return;
    const audio = new Audio(DIZZY_SPIN_AUDIO_URL);
    audio.preload = 'auto';
    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    this.dizzySpinAudioElement = audio;
    audio.load();
  }

  preloadSkeletonShield(): void {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    if (this.skeletonAudioBuffer) return;
    if (!this.skeletonFetchPromise) {
      this.skeletonFetchPromise = fetch(SKELETON_SHIELD_AUDIO_URL)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((bytes) => {
          this.skeletonAudioBytes = bytes;
          if (bytes && this.ctx && !this.skeletonAudioBuffer && !this.skeletonDecodePromise) {
            void this.decodeSkeletonAudio(this.ctx);
          }
          return bytes;
        })
        .catch(() => null);
    }
  }

  private decodeSkeletonAudio(ctx: AudioContext): Promise<AudioBuffer | null> {
    if (this.skeletonAudioBuffer) return Promise.resolve(this.skeletonAudioBuffer);
    if (this.skeletonDecodePromise) return this.skeletonDecodePromise;
    this.preloadSkeletonShield();
    const fetchProm = this.skeletonFetchPromise ?? Promise.resolve(this.skeletonAudioBytes);
    this.skeletonDecodePromise = fetchProm
      .then((bytes) => {
        if (!bytes) return null;
        return ctx.decodeAudioData(bytes.slice(0));
      })
      .then((buffer) => {
        if (buffer) this.skeletonAudioBuffer = buffer;
        return buffer;
      })
      .catch(() => null)
      .finally(() => {
        this.skeletonDecodePromise = null;
      });
    return this.skeletonDecodePromise;
  }

  getSkeletonShieldTime(): number | null {
    if (this.ctx && this.ctx.state === 'running' && this.skeletonPlaybackCtxStart !== null) {
      return Math.max(
        0,
        Math.min(SKELETON_SHIELD_EMOTE_DURATION_SECONDS, this.ctx.currentTime - this.skeletonPlaybackCtxStart),
      );
    }
    if (this.skeletonActiveElement && !this.skeletonActiveElement.paused) {
      return Math.max(
        0,
        Math.min(SKELETON_SHIELD_EMOTE_DURATION_SECONDS, this.skeletonActiveElement.currentTime),
      );
    }
    return null;
  }

  getMacarenaTime(): number | null {
    const audio = this.macarenaAudioElement;
    if (!this.macarenaPlaybackActive || !audio) return null;
    if (audio.ended) return this.macarenaDurationSeconds;
    if (audio.paused) return null;
    return Math.max(0, Math.min(this.macarenaDurationSeconds, audio.currentTime));
  }

  getDizzySpinTime(): number | null {
    const audio = this.dizzySpinAudioElement;
    if (!this.dizzySpinPlaybackActive || !audio) return null;
    if (audio.ended) return DIZZY_SPIN_EMOTE_DURATION_SECONDS;
    if (audio.paused) return null;
    return Math.max(0, Math.min(DIZZY_SPIN_EMOTE_DURATION_SECONDS, audio.currentTime));
  }

  playStep(): void {
    const now = performance.now();
    if (now - this.lastStepTime < 220) return;
    this.lastStepTime = now;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const pitch = 115 + (Math.random() - 0.5) * 20;
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.055);
    gain.gain.setValueAtTime(this.scaleGain(0.06), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(380, t + 0.14);
    gain.gain.setValueAtTime(this.scaleGain(0.1), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playTacticalDash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(310, t);
    osc.frequency.exponentialRampToValueAtTime(105, t + 0.19);
    gain.gain.setValueAtTime(this.scaleGain(0.085), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  playEmote(): void {
    this.stopEmoteMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [587.33, 783.99, 659.25, 880];
    notes.forEach((frequency, index) => {
      const start = t + index * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = index === 2 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(frequency, start);
      osc.frequency.exponentialRampToValueAtTime(frequency * (index === 2 ? 0.72 : 1.04), start + 0.12);
      gain.gain.setValueAtTime(this.scaleGain(0.075), start);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.16);
    });
    const boing = ctx.createOscillator();
    const boingGain = ctx.createGain();
    boing.type = 'sine';
    boing.frequency.setValueAtTime(360, t + 0.45);
    boing.frequency.exponentialRampToValueAtTime(170, t + 0.72);
    boingGain.gain.setValueAtTime(this.scaleGain(0.09), t + 0.45);
    boingGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.74);
    boing.connect(boingGain);
    boingGain.connect(ctx.destination);
    boing.start(t + 0.45);
    boing.stop(t + 0.75);
  }

  playMacarena(durationSeconds = MACARENA_EMOTE_DURATION_SECONDS): void {
    this.stopEmoteMusic();
    this.preloadMacarena();
    const audio = this.macarenaAudioElement;
    if (!audio || this.muted || this.masterVolume <= 0.001 || this.sfxVolume <= 0.001) return;

    this.macarenaDurationSeconds = durationSeconds;
    audio.playbackRate = MACARENA_PLAYBACK_RATE;
    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    try {
      audio.currentTime = 0;
    } catch {
      // The browser may not expose currentTime until MP3 metadata is ready.
    }

    const cleanup = () => {
      this.macarenaPlaybackActive = false;
      audio.onended = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore media teardown errors.
      }
    };
    this.activeEmoteCleanup = cleanup;
    this.macarenaPlaybackActive = true;
    audio.onended = () => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    };
    void audio.play().catch(() => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
      this.macarenaPlaybackActive = false;
    });
  }
  playSixSeven(): void {
    this.stopEmoteMusic();
    // Espaço vago reservado para o usuário adicionar o áudio do emote Six Seven.
  }

  playSkeletonShield(): void {
    this.stopEmoteMusic();
    this.preloadSkeletonShield();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const triggeredAtPerfMs = performance.now();
    let cancelled = false;
    let activeSource: AudioBufferSourceNode | null = null;
    let activeGain: GainNode | null = null;
    let activeElement: HTMLAudioElement | null = null;

    const cleanup = () => {
      cancelled = true;
      this.skeletonPlaybackCtxStart = null;
      this.skeletonActiveGain = null;
      this.skeletonActiveElement = null;
      if (activeSource) {
        try {
          activeSource.onended = null;
          activeSource.stop();
        } catch {
          // Ignore already stopped source
        }
        activeSource = null;
      }
      if (activeGain) {
        try {
          activeGain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        activeGain = null;
      }
      if (activeElement) {
        try {
          activeElement.pause();
          activeElement.currentTime = 0;
        } catch {
          // Ignore audio element teardown errors
        }
        activeElement = null;
      }
    };
    this.activeEmoteCleanup = cleanup;

    const startDecodedBuffer = (buffer: AudioBuffer) => {
      if (cancelled || this.muted || this.masterVolume <= 0.001 || this.sfxVolume <= 0.001) return;
      const elapsedSec = Math.max(0, (performance.now() - triggeredAtPerfMs) / 1000);
      if (elapsedSec >= buffer.duration - 0.08) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(this.scaleGain(0.95), ctx.currentTime);
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(0, elapsedSec);

      activeSource = source;
      activeGain = gain;
      this.skeletonActiveGain = gain;
      this.skeletonPlaybackCtxStart = ctx.currentTime - elapsedSec;

      source.onended = () => {
        if (this.activeEmoteCleanup === cleanup) {
          this.activeEmoteCleanup = null;
        }
        this.skeletonPlaybackCtxStart = null;
        this.skeletonActiveGain = null;
        try {
          gain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };
    };

    if (this.skeletonAudioBuffer) {
      startDecodedBuffer(this.skeletonAudioBuffer);
      return;
    }

    void this.decodeSkeletonAudio(ctx).then((buffer) => {
      if (cancelled) return;
      if (buffer) {
        startDecodedBuffer(buffer);
        return;
      }
      if (typeof Audio === 'undefined') return;
      const el = new Audio(SKELETON_SHIELD_AUDIO_URL);
      el.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
      const offsetSec = Math.max(0, (performance.now() - triggeredAtPerfMs) / 1000);
      el.currentTime = offsetSec;
      activeElement = el;
      this.skeletonActiveElement = el;
      el.onended = () => {
        if (this.activeEmoteCleanup === cleanup) {
          this.activeEmoteCleanup = null;
        }
        this.skeletonActiveElement = null;
      };
      el.play().catch(() => {});
    });
  }

  playEmoteByVariant(variant: EmoteVariant, durationSeconds = EMOTE_DURATION_SECONDS): void {
    if (variant === 1) {
      this.playMacarena(durationSeconds);
      return;
    }
    if (variant === 4) {
      this.playMoonwalk();
      return;
    }
    if (variant === 6) {
      this.playSixSeven();
      return;
    }
    if (variant === 7) {
      this.playSkeletonShield();
      return;
    }
    if (variant === 8) {
      this.playChickenTaunt(durationSeconds);
      return;
    }
    if (variant === 9) {
      this.playLaughTaunt();
      return;
    }
    if (variant === 10) {
      this.playCrybabyTaunt();
      return;
    }
    if (variant === 11) {
      this.playCossackDance();
      return;
    }
    if (variant === 12) {
      this.playDizzySpin();
      return;
    }
    this.playEmote();
  }

  private registerScheduledEmoteBus(
    ctx: AudioContext,
    masterBus: GainNode,
    stoppableNodes: Array<{ stop: (when?: number) => void }>,
    durationSeconds: number,
  ): void {
    const endTimeout = window.setTimeout(() => {
      if (this.activeEmoteCleanup === cleanup) {
        this.activeEmoteCleanup = null;
      }
      try {
        masterBus.disconnect();
      } catch {
        // Ignore cleanup errors if context closed
      }
    }, Math.ceil(durationSeconds * 1000) + 120);

    const cleanup = () => {
      window.clearTimeout(endTimeout);
      const stopAt = ctx.currentTime + 0.025;
      try {
        masterBus.gain.cancelScheduledValues(ctx.currentTime);
        masterBus.gain.setValueAtTime(masterBus.gain.value, ctx.currentTime);
        masterBus.gain.linearRampToValueAtTime(0.0001, stopAt);
      } catch {
        // Ignore gain automation errors
      }
      for (const node of stoppableNodes) {
        try {
          node.stop(stopAt + 0.01);
        } catch {
          // Ignore nodes already stopped
        }
      }
    };
    this.activeEmoteCleanup = cleanup;
  }

  playChickenTaunt(durationSeconds = EMOTE_DURATION_SECONDS): void {
    this.stopEmoteMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterBus = ctx.createGain();
    masterBus.gain.setValueAtTime(1.0, now);
    masterBus.connect(ctx.destination);
    const stoppableNodes: Array<{ stop: (when?: number) => void }> = [];

    // Comical "bawk-bawk-bawk-BAWK!" clucks + cheerful polka oompah bounce
    const cluckPattern = [0.0, 0.22, 0.44, 0.68, 1.15, 1.37, 1.59, 1.85, 2.35, 2.57, 2.79, 3.05, 3.55, 3.77, 3.99, 4.25, 4.75, 4.97, 5.19, 5.45];
    cluckPattern.forEach((offset, idx) => {
      if (offset >= durationSeconds - 0.1) return;
      const start = now + offset;
      const isAccent = idx % 4 === 3;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const baseFreq = isAccent ? 490 : 390 + (idx % 3) * 35;
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (isAccent ? 1.48 : 1.24), start + 0.05);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, start + (isAccent ? 0.18 : 0.11));
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, start);
      filter.Q.setValueAtTime(2.6, start);
      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.linearRampToValueAtTime(this.scaleGain(isAccent ? 0.11 : 0.08), start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + (isAccent ? 0.19 : 0.12));
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterBus);
      osc.start(start);
      osc.stop(start + 0.21);
      stoppableNodes.push(osc);
    });

    this.registerScheduledEmoteBus(ctx, masterBus, stoppableNodes, durationSeconds);
  }

  playLaughTaunt(): void {
    this.stopEmoteMusic();
    this.preloadLaughTaunt();
    const audio = this.laughTauntAudioElement;
    if (!audio || this.muted || this.masterVolume <= 0.001 || this.sfxVolume <= 0.001) return;

    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    try {
      audio.currentTime = 0;
    } catch {
      // The browser may not expose currentTime until MP3 metadata is ready.
    }

    const cleanup = () => {
      audio.onended = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore media teardown errors.
      }
    };
    this.activeEmoteCleanup = cleanup;
    audio.onended = () => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    };
    void audio.play().catch(() => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    });
  }

  playMoonwalk(): void {
    this.stopEmoteMusic();
    this.preloadMoonwalk();
    const audio = this.moonwalkAudioElement;
    if (!audio || this.muted || this.masterVolume <= 0.001 || this.sfxVolume <= 0.001) return;

    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    try {
      audio.currentTime = 0;
    } catch {
      // The browser may not expose currentTime until MP3 metadata is ready.
    }

    const cleanup = () => {
      audio.onended = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore media teardown errors.
      }
    };
    this.activeEmoteCleanup = cleanup;
    audio.onended = () => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    };
    void audio.play().catch(() => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    });
  }

  playCrybabyTaunt(): void {
    this.stopEmoteMusic();
    this.preloadCrybabyTaunt();
    const audio = this.crybabyTauntAudioElement;
    if (!audio || this.muted || this.masterVolume <= 0.001 || this.sfxVolume <= 0.001) return;

    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    try {
      audio.currentTime = 0;
    } catch {
      // The browser may not expose currentTime until MP3 metadata is ready.
    }

    const cleanup = () => {
      audio.onended = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore media teardown errors.
      }
    };
    this.activeEmoteCleanup = cleanup;
    audio.onended = () => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    };
    void audio.play().catch(() => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    });
  }

  playCossackDance(): void {
    this.stopEmoteMusic();
    this.preloadCossackDance();
    const audio = this.cossackDanceAudioElement;
    if (!audio || this.muted || this.masterVolume <= 0.001 || this.sfxVolume <= 0.001) return;

    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    try {
      audio.currentTime = 0;
    } catch {
      // The browser may not expose currentTime until MP3 metadata is ready.
    }

    const cleanup = () => {
      audio.onended = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore media teardown errors.
      }
    };
    this.activeEmoteCleanup = cleanup;
    audio.onended = () => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    };
    void audio.play().catch(() => {
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    });
  }

  playDizzySpin(): void {
    this.stopEmoteMusic();
    this.preloadDizzySpin();
    const audio = this.dizzySpinAudioElement;
    if (!audio || this.muted || this.masterVolume <= 0.001 || this.sfxVolume <= 0.001) return;

    audio.volume = computeEffectiveGain(0.95, this.muted, this.masterVolume, this.sfxVolume);
    try {
      audio.currentTime = 0;
    } catch {
      // The browser may not expose currentTime until MP3 metadata is ready.
    }

    const cleanup = () => {
      this.dizzySpinPlaybackActive = false;
      audio.onended = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore media teardown errors.
      }
    };
    this.activeEmoteCleanup = cleanup;
    this.dizzySpinPlaybackActive = true;
    audio.onended = () => {
      this.dizzySpinPlaybackActive = false;
      if (this.activeEmoteCleanup === cleanup) this.activeEmoteCleanup = null;
    };
    void audio.play().catch(() => {
      if (this.activeEmoteCleanup === cleanup) {
        this.activeEmoteCleanup = null;
        this.dizzySpinPlaybackActive = false;
      }
    });
  }

  playLand(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    gain.gain.setValueAtTime(this.scaleGain(0.11), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  playGrab(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(440, t + 0.07);
    gain.gain.setValueAtTime(this.scaleGain(0.1), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  playPlaceValid(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Crisp wooden clack: two short resonant transients
    [220, 480].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.08);
      gain.gain.setValueAtTime(this.scaleGain(idx === 0 ? 0.18 : 0.09), t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  playPlaceInvalid(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(195, t);
    osc.frequency.exponentialRampToValueAtTime(115, t + 0.15);
    gain.gain.setValueAtTime(this.scaleGain(0.06), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  playCapture(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(310, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.18);
    gain.gain.setValueAtTime(this.scaleGain(0.09), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.19);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  playPunchSwing(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.08);
    gain.gain.setValueAtTime(this.scaleGain(0.06), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  playPunchHit(knockdown: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(knockdown ? 175 : 210, t);
    osc.frequency.exponentialRampToValueAtTime(knockdown ? 42 : 62, t + (knockdown ? 0.16 : 0.11));
    gain.gain.setValueAtTime(this.scaleGain(knockdown ? 0.22 : 0.16), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + (knockdown ? 0.17 : 0.12));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + (knockdown ? 0.18 : 0.13));
  }

  playGrappleGrab(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.09);
    gain.gain.setValueAtTime(this.scaleGain(0.14), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  playGrappleBreak(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.14);
    gain.gain.setValueAtTime(this.scaleGain(0.11), t);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.09;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(this.scaleGain(0.11), start);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  playDefeat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.11;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(this.scaleGain(0.09), start);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.35);
    });
  }
}

export const soundFX = new SoundFX();
// Online opponents need their own emote channel so their music can play over
// the local player's emote without either track stopping the other.
export const remoteEmoteSoundFX = new SoundFX();

