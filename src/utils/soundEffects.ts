/**
 * Zero-asset Web Audio API sound synthesizer + mobile Haptics helper.
 * Produces crisp, tactile tabletop audio (dice clatter, token hops, cha-ching,
 * card flips, deed stamp, jail clang, gavel, reaction pops) with zero external
 * audio files and full mute persistence.
 */

const MUTE_STORAGE_KEY = 'family-tycoon:sound-muted';

let audioCtx: AudioContext | null = null;
let mutedState: boolean = loadInitialMuted();

function loadInitialMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isSoundMuted(): boolean {
  return mutedState;
}

export function setSoundMuted(muted: boolean): void {
  mutedState = muted;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors in private browsing
  }
}

function getAudioContext(): AudioContext | null {
  if (mutedState || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function triggerHaptic(pattern: number | number[]): void {
  if (mutedState || typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Silently ignore unsupported platforms
  }
}

function playTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    type?: OscillatorType;
    startTime: number;
    duration: number;
    gain: number;
  }
): void {
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, opts.startTime);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.endFreq),
      opts.startTime + opts.duration
    );
  }

  gainNode.gain.setValueAtTime(0.0001, opts.startTime);
  gainNode.gain.linearRampToValueAtTime(opts.gain, opts.startTime + Math.min(0.012, opts.duration * 0.25));
  gainNode.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);
  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.02);
}

function playNoiseBurst(
  ctx: AudioContext,
  opts: {
    startTime: number;
    duration: number;
    gain: number;
    filterFreq: number;
    filterType?: BiquadFilterType;
  }
): void {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * opts.duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.45));
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.frequency.setValueAtTime(opts.filterFreq, opts.startTime);
  filter.Q.setValueAtTime(1.8, opts.startTime);

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(opts.gain, opts.startTime);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  source.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(ctx.destination);
  source.start(opts.startTime);
}

/** Wooden dice rattle in a cup/tray during roll anticipation */
export function playDiceShake(): void {
  triggerHaptic([14, 45, 14, 55, 18, 60, 12]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const knocks = [0, 0.075, 0.145, 0.23, 0.31, 0.4, 0.48];
  knocks.forEach((offset, idx) => {
    const pitch = 210 + ((idx * 53) % 130);
    playNoiseBurst(ctx, {
      startTime: now + offset,
      duration: 0.032,
      gain: 0.11,
      filterFreq: 1100 + idx * 140,
    });
    playTone(ctx, {
      freq: pitch,
      endFreq: pitch * 0.55,
      type: 'triangle',
      startTime: now + offset,
      duration: 0.045,
      gain: 0.075,
    });
  });
}

/** Crisp dice settle thump (+ bright harmonic sparkle on Doubles!) */
export function playDiceLand(isDouble: boolean): void {
  triggerHaptic(isDouble ? [22, 35, 35] : 20);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Two staggered die impacts
  playTone(ctx, { freq: 185, endFreq: 92, type: 'triangle', startTime: now, duration: 0.07, gain: 0.12 });
  playNoiseBurst(ctx, { startTime: now, duration: 0.03, gain: 0.1, filterFreq: 900 });
  playTone(ctx, {
    freq: 225,
    endFreq: 110,
    type: 'triangle',
    startTime: now + 0.06,
    duration: 0.07,
    gain: 0.11,
  });

  if (isDouble) {
    // Bright celebratory golden double chime
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, i) => {
      playTone(ctx, {
        freq,
        type: 'sine',
        startTime: now + 0.09 + i * 0.055,
        duration: 0.24,
        gain: 0.085,
      });
    });
  }
}

/** Soft escalating wooden pawn "tok" for each Tube stop hop */
export function playTokenHop(stepIndex: number): void {
  if (stepIndex % 2 === 0) triggerHaptic(6);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const baseFreq = 320 + Math.min(stepIndex, 12) * 24;
  playTone(ctx, {
    freq: baseFreq,
    endFreq: baseFreq * 0.78,
    type: 'triangle',
    startTime: now,
    duration: 0.055,
    gain: 0.065,
  });
}

/** Joyful payday chime when passing or landing on GO */
export function playPassGo(): void {
  triggerHaptic([18, 30, 28]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(ctx, {
      freq,
      type: 'sine',
      startTime: now + idx * 0.06,
      duration: 0.26,
      gain: 0.09,
    });
  });
}

/** Crisp deed stamp + celebratory fanfare if completing a colour set */
export function playBuyDeed(completedSet: boolean): void {
  triggerHaptic(completedSet ? [25, 40, 35, 40, 50] : [22, 20]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Tactile stamp thud
  playTone(ctx, { freq: 150, endFreq: 55, type: 'triangle', startTime: now, duration: 0.09, gain: 0.16 });
  playNoiseBurst(ctx, { startTime: now, duration: 0.035, gain: 0.11, filterFreq: 750 });

  if (completedSet) {
    // Rich triumphant London chord arpeggio
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((freq, i) => {
      playTone(ctx, {
        freq,
        type: 'triangle',
        startTime: now + 0.07 + i * 0.065,
        duration: 0.38,
        gain: 0.095,
      });
    });
  } else {
    playTone(ctx, { freq: 523.25, type: 'sine', startTime: now + 0.07, duration: 0.18, gain: 0.08 });
    playTone(ctx, { freq: 659.25, type: 'sine', startTime: now + 0.13, duration: 0.22, gain: 0.08 });
  }
}

/** Cash register cha-ching or heavy thud for large rent payments */
export function playRentPaid(isHeavy: boolean): void {
  triggerHaptic(isHeavy ? [45, 35, 55] : [18, 25]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  if (isHeavy) {
    // Dramatic low impact + double coin ring
    playTone(ctx, { freq: 130, endFreq: 48, type: 'sawtooth', startTime: now, duration: 0.22, gain: 0.1 });
    playTone(ctx, { freq: 987.77, type: 'sine', startTime: now + 0.08, duration: 0.22, gain: 0.075 });
    playTone(ctx, { freq: 1318.5, type: 'sine', startTime: now + 0.15, duration: 0.28, gain: 0.085 });
  } else {
    // Crisp register cha-ching
    playTone(ctx, { freq: 1046.5, type: 'sine', startTime: now, duration: 0.14, gain: 0.075 });
    playTone(ctx, { freq: 1567.98, type: 'sine', startTime: now + 0.07, duration: 0.24, gain: 0.085 });
  }
}

/** Paper flip whoosh + reveal chime for Chance / Community Chest */
export function playCardFlip(): void {
  triggerHaptic([12, 30, 16]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playNoiseBurst(ctx, {
    startTime: now,
    duration: 0.08,
    gain: 0.09,
    filterFreq: 1800,
    filterType: 'highpass',
  });
  playTone(ctx, { freq: 440, endFreq: 660, type: 'sine', startTime: now + 0.06, duration: 0.18, gain: 0.075 });
}

/** Construction snap for houses / richer chime for hotels */
export function playBuildHouse(isHotel: boolean): void {
  triggerHaptic(isHotel ? [24, 30, 42] : 18);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playTone(ctx, { freq: 240, endFreq: 120, type: 'triangle', startTime: now, duration: 0.06, gain: 0.12 });
  const notes = isHotel ? [523.25, 659.25, 783.99, 1046.5] : [493.88, 659.25];
  notes.forEach((freq, i) => {
    playTone(ctx, {
      freq,
      type: 'triangle',
      startTime: now + 0.05 + i * 0.055,
      duration: 0.22,
      gain: 0.08,
    });
  });
}

/** Metallic bars clang for Go To Jail */
export function playJailClang(): void {
  triggerHaptic([45, 45, 60]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playNoiseBurst(ctx, { startTime: now, duration: 0.12, gain: 0.12, filterFreq: 1450 });
  playTone(ctx, { freq: 310, endFreq: 165, type: 'square', startTime: now, duration: 0.22, gain: 0.065 });
  playTone(ctx, { freq: 220, endFreq: 110, type: 'triangle', startTime: now + 0.08, duration: 0.28, gain: 0.08 });
}

/** Double wooden gavel strike for sealed auctions */
export function playAuctionGavel(): void {
  triggerHaptic([20, 45, 25]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [0, 0.13].forEach((offset) => {
    playTone(ctx, { freq: 190, endFreq: 75, type: 'triangle', startTime: now + offset, duration: 0.08, gain: 0.14 });
    playNoiseBurst(ctx, { startTime: now + offset, duration: 0.03, gain: 0.1, filterFreq: 850 });
  });
}

/** Subtle bubble pop for emoji reactions & chat sends */
export function playReactionPop(): void {
  triggerHaptic(8);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playTone(ctx, { freq: 420, endFreq: 740, type: 'sine', startTime: now, duration: 0.075, gain: 0.06 });
}

/** Gentle turn handoff chime */
export function playTurnEnd(): void {
  triggerHaptic(12);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  playTone(ctx, { freq: 523.25, type: 'sine', startTime: now, duration: 0.12, gain: 0.065 });
  playTone(ctx, { freq: 659.25, type: 'sine', startTime: now + 0.08, duration: 0.16, gain: 0.07 });
}
