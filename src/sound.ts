// Synthesized Web Audio API tactile sound effects (100% offline, zero external assets)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTone(
  frequency: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainValue = 0.08,
  delayMs = 0
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const start = ctx.currentTime + delayMs / 1000;
  const duration = durationMs / 1000;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

import type { ThemeSoundStyle } from './games/types';

export function playMoveSound(enabled: boolean, style: ThemeSoundStyle = 'default'): void {
  if (!enabled) return;
  if (style === 'chalk') {
    playTone(940, 38, 'triangle', 0.065);
    playTone(1240, 32, 'sine', 0.035, 18);
    return;
  }
  if (style === 'wood') {
    playTone(230, 68, 'sine', 0.1);
    playTone(165, 82, 'triangle', 0.065, 22);
    return;
  }
  if (style === 'pop') {
    playTone(540, 62, 'sine', 0.085);
    playTone(790, 74, 'sine', 0.065, 32);
    return;
  }
  playTone(440, 75, 'triangle', 0.09);
  playTone(587.33, 90, 'sine', 0.06, 35);
}

export function playReceiveSound(enabled: boolean, style: ThemeSoundStyle = 'default'): void {
  if (!enabled) return;
  if (style === 'chalk') {
    playTone(880, 45, 'triangle', 0.055);
    playTone(1120, 65, 'sine', 0.05, 45);
    return;
  }
  if (style === 'wood') {
    playTone(260, 72, 'sine', 0.08);
    playTone(340, 90, 'triangle', 0.06, 52);
    return;
  }
  if (style === 'pop') {
    playTone(600, 65, 'sine', 0.075);
    playTone(880, 88, 'sine', 0.065, 50);
    return;
  }
  playTone(523.25, 80, 'sine', 0.07);
  playTone(659.25, 110, 'sine', 0.07, 60);
}

export function playWinSound(enabled: boolean, style: ThemeSoundStyle = 'default'): void {
  if (!enabled) return;
  if (style === 'wood') {
    playTone(392, 115, 'triangle', 0.095, 0);
    playTone(493.88, 115, 'triangle', 0.095, 90);
    playTone(587.33, 140, 'triangle', 0.095, 180);
    playTone(783.99, 250, 'sine', 0.1, 280);
    return;
  }
  if (style === 'chalk') {
    playTone(659.25, 95, 'triangle', 0.08, 0);
    playTone(783.99, 95, 'triangle', 0.08, 85);
    playTone(987.77, 120, 'triangle', 0.085, 170);
    playTone(1318.5, 220, 'sine', 0.09, 260);
    return;
  }
  playTone(523.25, 120, 'triangle', 0.09, 0);
  playTone(659.25, 120, 'triangle', 0.09, 90);
  playTone(783.99, 140, 'triangle', 0.09, 180);
  playTone(1046.5, 240, 'sine', 0.1, 280);
}

export function playErrorSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(220, 110, 'sawtooth', 0.05, 0);
  playTone(185, 130, 'sawtooth', 0.04, 80);
}

export function playDiceRattleSound(enabled: boolean): void {
  if (!enabled) return;
  const clicks = [290, 360, 250, 410, 310, 480];
  clicks.forEach((freq, idx) => {
    playTone(freq, 36, 'triangle', 0.055, idx * 45);
  });
}

export function playPawnStepSound(enabled: boolean, delayMs = 0): void {
  if (!enabled) return;
  playTone(540, 36, 'sine', 0.055, delayMs);
}

export function playCapturePopSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(340, 55, 'sine', 0.1, 0);
  playTone(720, 85, 'triangle', 0.09, 45);
  playTone(180, 95, 'sine', 0.07, 90);
}

export function playHomeSafeChimeSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 110, 'sine', 0.08, 0);
  playTone(659.25, 120, 'sine', 0.08, 85);
  playTone(783.99, 170, 'triangle', 0.09, 170);
}

export function playFanfareSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 110, 'triangle', 0.09, 0);
  playTone(659.25, 110, 'triangle', 0.09, 95);
  playTone(783.99, 130, 'triangle', 0.1, 190);
  playTone(1046.5, 290, 'sine', 0.11, 290);
}

export function triggerVibration(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore vibration restrictions in sandboxed environments
  }
}

export function playVoucherWinSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(587.33, 95, 'triangle', 0.08, 0);
  playTone(739.99, 95, 'triangle', 0.08, 80);
  playTone(880, 115, 'triangle', 0.09, 160);
  playTone(1174.66, 260, 'sine', 0.1, 250);
}

export function playScratchTickSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(920, 24, 'sine', 0.025, 0);
}

export function playReactionSound(
  enabled: boolean,
  emojiCode: string,
  style: ThemeSoundStyle = 'default'
): void {
  if (!enabled) return;
  const wave: OscillatorType = style === 'wood' ? 'sine' : 'triangle';
  switch (emojiCode) {
    case 'joy':
      playTone(620, 60, wave, 0.075, 0);
      playTone(840, 80, wave, 0.075, 55);
      break;
    case 'fire':
      playTone(460, 65, style === 'wood' ? 'triangle' : 'sawtooth', 0.055, 0);
      playTone(760, 95, wave, 0.08, 50);
      break;
    case 'sob':
      playTone(420, 80, 'sine', 0.065, 0);
      playTone(310, 120, 'sine', 0.065, 70);
      break;
    case 'clap':
      playTone(700, 45, wave, 0.075, 0);
      playTone(700, 45, wave, 0.075, 65);
      playTone(920, 60, wave, 0.08, 130);
      break;
    case 'wow':
      playTone(500, 70, 'sine', 0.07, 0);
      playTone(940, 110, 'sine', 0.08, 60);
      break;
    case 'heart':
      playTone(587.33, 85, 'sine', 0.07, 0);
      playTone(880, 130, 'sine', 0.075, 75);
      break;
    case 'cool':
      playTone(440, 65, wave, 0.07, 0);
      playTone(659.25, 100, 'sine', 0.075, 65);
      break;
    case 'thumbsup':
    default:
      playTone(523.25, 70, wave, 0.075, 0);
      playTone(783.99, 95, 'sine', 0.08, 60);
      break;
  }
}

export function playSeriesWinSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(523.25, 110, 'triangle', 0.095, 0);
  playTone(659.25, 110, 'triangle', 0.095, 90);
  playTone(783.99, 120, 'triangle', 0.1, 180);
  playTone(1046.5, 150, 'sine', 0.105, 270);
  playTone(1318.5, 260, 'sine', 0.11, 380);
}
