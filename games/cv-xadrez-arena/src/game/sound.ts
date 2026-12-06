import { EMOTE_DURATION_SECONDS, SKELETON_SHIELD_EMOTE_DURATION_SECONDS } from './constants';
import type { EmoteVariant } from './emoteMotion';

const SKELETON_SHIELD_AUDIO_URL = `${import.meta.env.BASE_URL}assets/aistudio/skeleton-with-shield_5533991a.mp3`;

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
  }

  stopEmoteMusic(): void {
    const cleanup = this.activeEmoteCleanup;
    this.activeEmoteCleanup = null;
    if (cleanup) cleanup();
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

  playMacarena(durationSeconds = 6.4): void {
    this.stopEmoteMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const stepDur = Math.max(0.28, durationSeconds / 16); // 16 beats synced 1:1 with dance steps
    const halfStep = stepDur * 0.5;
    const masterBus = ctx.createGain();
    masterBus.gain.setValueAtTime(1.0, now);
    masterBus.connect(ctx.destination);

    const stoppableNodes: Array<{ stop: (when?: number) => void }> = [];
    let noiseBuffer: AudioBuffer | null = null;
    try {
      const len = Math.floor(ctx.sampleRate * 0.12);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    } catch {
      noiseBuffer = null;
    }

    // 1. Punchy 4-on-the-floor Latin-pop kick + crisp offbeat claps & hi-hats
    for (let beat = 0; beat < 16; beat++) {
      const bt = now + beat * stepDur;

      // Kick drum on every beat
      const kickOsc = ctx.createOscillator();
      const kickGain = ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(132, bt);
      kickOsc.frequency.exponentialRampToValueAtTime(46, bt + 0.12);
      kickGain.gain.setValueAtTime(this.scaleGain(0.14), bt);
      kickGain.gain.exponentialRampToValueAtTime(0.0005, bt + 0.14);
      kickOsc.connect(kickGain);
      kickGain.connect(masterBus);
      kickOsc.start(bt);
      kickOsc.stop(bt + 0.15);
      stoppableNodes.push(kickOsc);

      // Clap / snare on odd beats (2 & 4 feel) + extra pop on finale beat 15
      if (beat % 2 === 1 || beat === 15) {
        if (noiseBuffer) {
          const clapSrc = ctx.createBufferSource();
          clapSrc.buffer = noiseBuffer;
          const clapFilter = ctx.createBiquadFilter();
          clapFilter.type = 'bandpass';
          clapFilter.frequency.setValueAtTime(1350, bt);
          clapFilter.Q.setValueAtTime(1.2, bt);
          const clapGain = ctx.createGain();
          clapGain.gain.setValueAtTime(this.scaleGain(0.085), bt);
          clapGain.gain.exponentialRampToValueAtTime(0.0005, bt + 0.1);
          clapSrc.connect(clapFilter);
          clapFilter.connect(clapGain);
          clapGain.connect(masterBus);
          clapSrc.start(bt);
          clapSrc.stop(bt + 0.11);
          stoppableNodes.push(clapSrc);
        }
      }

      // Crisp offbeat hi-hat on "&"
      if (noiseBuffer) {
        const hatAt = bt + halfStep;
        const hatSrc = ctx.createBufferSource();
        hatSrc.buffer = noiseBuffer;
        const hatFilter = ctx.createBiquadFilter();
        hatFilter.type = 'highpass';
        hatFilter.frequency.setValueAtTime(6200, hatAt);
        const hatGain = ctx.createGain();
        hatGain.gain.setValueAtTime(this.scaleGain(0.032), hatAt);
        hatGain.gain.exponentialRampToValueAtTime(0.0005, hatAt + 0.04);
        hatSrc.connect(hatFilter);
        hatFilter.connect(hatGain);
        hatGain.connect(masterBus);
        hatSrc.start(hatAt);
        hatSrc.stop(hatAt + 0.045);
        stoppableNodes.push(hatSrc);
      }
    }

    // 2. Syncopated Latin bassline (A2 - G2 - F2 - E2 cadence)
    const bassFreqs = [
      110.0, 164.81, 110.0, 164.81,
      98.0, 146.83, 98.0, 146.83,
      87.31, 130.81, 87.31, 130.81,
      82.41, 123.47, 110.0, 164.81,
    ];
    for (let beat = 0; beat < 16; beat++) {
      const bt = now + beat * stepDur;
      const bassOsc = ctx.createOscillator();
      const bassFilter = ctx.createBiquadFilter();
      const bassGain = ctx.createGain();
      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(bassFreqs[beat], bt);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(480, bt);
      bassGain.gain.setValueAtTime(this.scaleGain(0.11), bt);
      bassGain.gain.exponentialRampToValueAtTime(0.0005, bt + stepDur * 0.85);
      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(masterBus);
      bassOsc.start(bt);
      bassOsc.stop(bt + stepDur * 0.88);
      stoppableNodes.push(bassOsc);
    }

    // 3. Upbeat brassy/marimba Macarena-style lead riff across all 16 beats
    // Rhythmic subdivisions [offsetInSteps, durationInSteps, freqHz]
    const melodyPattern: Array<[number, number, number]> = [
      // Phrase 1 (Arms out & flip palms): energetic repeating bounce
      [0.0, 0.45, 440.0],
      [0.5, 0.45, 440.0],
      [1.0, 0.45, 440.0],
      [1.5, 0.45, 440.0],
      [2.0, 0.45, 440.0],
      [2.5, 0.45, 493.88],
      [3.0, 0.75, 523.25],
      // Phrase 2 (Cross shoulders & behind head): cheerful call-and-response
      [4.0, 0.45, 523.25],
      [4.5, 0.45, 493.88],
      [5.0, 0.45, 440.0],
      [5.5, 0.45, 392.0],
      [6.0, 0.45, 440.0],
      [6.5, 0.45, 493.88],
      [7.0, 0.75, 587.33],
      // Phrase 3 (Cross hips & hands on hips)
      [8.0, 0.45, 659.25],
      [8.5, 0.45, 587.33],
      [9.0, 0.45, 523.25],
      [9.5, 0.45, 493.88],
      [10.0, 0.45, 440.0],
      [10.5, 0.45, 392.0],
      [11.0, 0.75, 440.0],
      // Phrase 4 ("Hey, Macarena!" shimmy + festive hop-turn chord)
      [12.0, 0.45, 659.25],
      [12.5, 0.45, 587.33],
      [13.0, 0.45, 523.25],
      [13.5, 0.45, 493.88],
      [14.0, 0.85, 440.0],
      [15.0, 0.9, 554.37],
      [15.0, 0.9, 659.25],
      [15.0, 0.9, 880.0],
    ];

    for (const [offsetSteps, durSteps, freq] of melodyPattern) {
      const start = now + offsetSteps * stepDur;
      const dur = durSteps * stepDur;
      const leadOsc = ctx.createOscillator();
      const leadFilter = ctx.createBiquadFilter();
      const leadGain = ctx.createGain();
      leadOsc.type = 'sawtooth';
      leadOsc.frequency.setValueAtTime(freq, start);
      leadFilter.type = 'lowpass';
      leadFilter.frequency.setValueAtTime(2400, start);
      leadFilter.frequency.exponentialRampToValueAtTime(1100, start + dur);
      leadGain.gain.setValueAtTime(0.0005, start);
      leadGain.gain.linearRampToValueAtTime(this.scaleGain(0.068), start + 0.018);
      leadGain.gain.exponentialRampToValueAtTime(0.0005, start + dur);
      leadOsc.connect(leadFilter);
      leadFilter.connect(leadGain);
      leadGain.connect(masterBus);
      leadOsc.start(start);
      leadOsc.stop(start + dur + 0.02);
      stoppableNodes.push(leadOsc);
    }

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
      this.playLaughTaunt(durationSeconds);
      return;
    }
    if (variant === 10) {
      this.playCrybabyTaunt(durationSeconds);
      return;
    }
    if (variant === 11) {
      this.playCossackDance(durationSeconds);
      return;
    }
    if (variant === 12) {
      this.playDizzySpin(durationSeconds);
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

  playLaughTaunt(durationSeconds = EMOTE_DURATION_SECONDS): void {
    this.stopEmoteMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterBus = ctx.createGain();
    masterBus.gain.setValueAtTime(1.0, now);
    masterBus.connect(ctx.destination);
    const stoppableNodes: Array<{ stop: (when?: number) => void }> = [];

    // Descending "HA-HA-HA-HA-HA!" belly-laugh bursts across 6.4s
    const burstStarts = [0.05, 1.55, 3.15, 4.75];
    for (const burstStart of burstStarts) {
      const laughs = [520, 465, 415, 370, 325];
      laughs.forEach((freq, i) => {
        const start = now + burstStart + i * 0.19;
        if (start - now >= durationSeconds - 0.1) return;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.84, start + 0.13);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(980, start);
        filter.Q.setValueAtTime(2.2, start);
        gain.gain.setValueAtTime(0.0005, start);
        gain.gain.linearRampToValueAtTime(this.scaleGain(0.095), start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.14);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(masterBus);
        osc.start(start);
        osc.stop(start + 0.15);
        stoppableNodes.push(osc);
      });
    }

    this.registerScheduledEmoteBus(ctx, masterBus, stoppableNodes, durationSeconds);
  }

  playCrybabyTaunt(durationSeconds = EMOTE_DURATION_SECONDS): void {
    this.stopEmoteMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterBus = ctx.createGain();
    masterBus.gain.setValueAtTime(1.0, now);
    masterBus.connect(ctx.destination);
    const stoppableNodes: Array<{ stop: (when?: number) => void }> = [];

    // Mock crying "wah-wah-waaah" glides + cheeky finale chord on shrug
    const wails: Array<[number, number, number]> = [
      [0.05, 540, 390],
      [0.65, 520, 370],
      [1.25, 560, 340],
      [2.1, 540, 390],
      [2.7, 520, 370],
      [3.3, 580, 320],
      [4.2, 510, 340],
    ];
    for (const [offset, startFreq, endFreq] of wails) {
      const start = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(startFreq, start);
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + 0.42);
      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.linearRampToValueAtTime(this.scaleGain(0.095), start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.45);
      osc.connect(gain);
      gain.connect(masterBus);
      osc.start(start);
      osc.stop(start + 0.47);
      stoppableNodes.push(osc);
    }

    // Cheeky "boing!" shrug finish at 5.3s
    const shrugAt = now + Math.max(0.5, durationSeconds - 1.1);
    const shrugOsc = ctx.createOscillator();
    const shrugGain = ctx.createGain();
    shrugOsc.type = 'sine';
    shrugOsc.frequency.setValueAtTime(340, shrugAt);
    shrugOsc.frequency.exponentialRampToValueAtTime(740, shrugAt + 0.24);
    shrugGain.gain.setValueAtTime(this.scaleGain(0.1), shrugAt);
    shrugGain.gain.exponentialRampToValueAtTime(0.0005, shrugAt + 0.28);
    shrugOsc.connect(shrugGain);
    shrugGain.connect(masterBus);
    shrugOsc.start(shrugAt);
    shrugOsc.stop(shrugAt + 0.3);
    stoppableNodes.push(shrugOsc);

    this.registerScheduledEmoteBus(ctx, masterBus, stoppableNodes, durationSeconds);
  }

  playCossackDance(durationSeconds = EMOTE_DURATION_SECONDS): void {
    this.stopEmoteMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterBus = ctx.createGain();
    masterBus.gain.setValueAtTime(1.0, now);
    masterBus.connect(ctx.destination);
    const stoppableNodes: Array<{ stop: (when?: number) => void }> = [];

    // Energetic minor-key Kazachok dance riff (16 steps)
    const stepDur = Math.max(0.2, durationSeconds / 24);
    const riff = [
      329.63, 440.0, 523.25, 493.88, 440.0, 392.0, 440.0, 329.63,
      329.63, 440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 493.88,
      440.0, 523.25, 659.25, 587.33, 523.25, 493.88, 440.0, 659.25,
    ];
    riff.forEach((freq, idx) => {
      const start = now + idx * stepDur;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.linearRampToValueAtTime(this.scaleGain(0.055), start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + stepDur * 0.82);
      osc.connect(gain);
      gain.connect(masterBus);
      osc.start(start);
      osc.stop(start + stepDur * 0.85);
      stoppableNodes.push(osc);

      if (idx % 2 === 0) {
        const bass = ctx.createOscillator();
        const bassGain = ctx.createGain();
        bass.type = 'triangle';
        bass.frequency.setValueAtTime(idx % 4 === 0 ? 110 : 164.81, start);
        bassGain.gain.setValueAtTime(this.scaleGain(0.1), start);
        bassGain.gain.exponentialRampToValueAtTime(0.0005, start + stepDur * 0.9);
        bass.connect(bassGain);
        bassGain.connect(masterBus);
        bass.start(start);
        bass.stop(start + stepDur * 0.95);
        stoppableNodes.push(bass);
      }
    });

    this.registerScheduledEmoteBus(ctx, masterBus, stoppableNodes, durationSeconds);
  }

  playDizzySpin(durationSeconds = EMOTE_DURATION_SECONDS): void {
    this.stopEmoteMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterBus = ctx.createGain();
    masterBus.gain.setValueAtTime(1.0, now);
    masterBus.connect(ctx.destination);
    const stoppableNodes: Array<{ stop: (when?: number) => void }> = [];

    // Helicopter spin rising whooshes during 0..4.35s, then cartoon dizzy wobble whistle 4.35..6.3s
    const whooshCount = 12;
    for (let i = 0; i < whooshCount; i++) {
      const tNorm = i / whooshCount;
      const start = now + tNorm * 4.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const pitch = 210 + Math.sin(tNorm * Math.PI) * 320;
      osc.frequency.setValueAtTime(pitch * 0.8, start);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.25, start + 0.16);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.78, start + 0.3);
      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.linearRampToValueAtTime(this.scaleGain(0.075), start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.31);
      osc.connect(gain);
      gain.connect(masterBus);
      osc.start(start);
      osc.stop(start + 0.32);
      stoppableNodes.push(osc);
    }

    // Dizzy cartoon wobble whistle after spin ends
    const dizzyStart = now + 4.35;
    const wobbleOsc = ctx.createOscillator();
    const wobbleLfo = ctx.createOscillator();
    const wobbleLfoGain = ctx.createGain();
    const wobbleGain = ctx.createGain();
    wobbleOsc.type = 'triangle';
    wobbleOsc.frequency.setValueAtTime(480, dizzyStart);
    wobbleOsc.frequency.exponentialRampToValueAtTime(270, now + Math.max(4.6, durationSeconds - 0.15));
    wobbleLfo.type = 'sine';
    wobbleLfo.frequency.setValueAtTime(6.5, dizzyStart);
    wobbleLfoGain.gain.setValueAtTime(65, dizzyStart);
    wobbleLfo.connect(wobbleLfoGain);
    wobbleLfoGain.connect(wobbleOsc.frequency);
    wobbleGain.gain.setValueAtTime(0.0005, dizzyStart);
    wobbleGain.gain.linearRampToValueAtTime(this.scaleGain(0.08), dizzyStart + 0.08);
    wobbleGain.gain.exponentialRampToValueAtTime(0.0005, now + Math.max(4.7, durationSeconds - 0.1));
    wobbleOsc.connect(wobbleGain);
    wobbleGain.connect(masterBus);
    wobbleLfo.start(dizzyStart);
    wobbleOsc.start(dizzyStart);
    wobbleLfo.stop(now + durationSeconds);
    wobbleOsc.stop(now + durationSeconds);
    stoppableNodes.push(wobbleLfo, wobbleOsc);

    this.registerScheduledEmoteBus(ctx, masterBus, stoppableNodes, durationSeconds);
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

