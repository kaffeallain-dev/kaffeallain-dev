// Lightweight Web Audio API sound synthesizer + subtle haptics for Mboa Arena
// Zero external asset dependencies; silently no-ops in non-browser/test environments.

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.08,
  delaySec = 0
) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio errors
  }
}

export function triggerHaptic(pattern: number | number[], reducedMotion: boolean) {
  if (reducedMotion || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported devices
  }
}

export const ArenaSound = {
  playCard(enabled: boolean) {
    if (!enabled) return;
    playTone(320, 520, 0.09, 'sine', 0.06);
  },
  playStrike(enabled: boolean, isCrit = false) {
    if (!enabled) return;
    if (isCrit) {
      playTone(260, 780, 0.14, 'sawtooth', 0.09);
      playTone(520, 1040, 0.18, 'triangle', 0.08, 0.06);
    } else {
      playTone(210, 95, 0.12, 'triangle', 0.09);
    }
  },
  playShield(enabled: boolean) {
    if (!enabled) return;
    playTone(440, 660, 0.12, 'sine', 0.07);
  },
  playHeal(enabled: boolean) {
    if (!enabled) return;
    playTone(480, 640, 0.11, 'sine', 0.07);
    playTone(640, 880, 0.14, 'sine', 0.06, 0.07);
  },
  playBossHit(enabled: boolean) {
    if (!enabled) return;
    playTone(145, 58, 0.18, 'sawtooth', 0.09);
  },
  playSniper(enabled: boolean, tier: 'bullseye' | 'hit' | 'miss') {
    if (!enabled) return;
    if (tier === 'bullseye') {
      playTone(523, 659, 0.1, 'triangle', 0.08);
      playTone(659, 1046, 0.2, 'triangle', 0.09, 0.09);
    } else if (tier === 'hit') {
      playTone(440, 587, 0.14, 'sine', 0.07);
    } else {
      playTone(240, 150, 0.18, 'sawtooth', 0.07);
    }
  },
  playVictory(enabled: boolean) {
    if (!enabled) return;
    playTone(523, 523, 0.11, 'triangle', 0.08, 0);
    playTone(659, 659, 0.11, 'triangle', 0.08, 0.1);
    playTone(784, 1046, 0.24, 'triangle', 0.09, 0.2);
  },
  playDefeat(enabled: boolean) {
    if (!enabled) return;
    playTone(300, 190, 0.18, 'sawtooth', 0.07, 0);
    playTone(190, 110, 0.28, 'sawtooth', 0.07, 0.16);
  }
};
