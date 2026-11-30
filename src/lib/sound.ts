// Tiny synthesized sound effects via Web Audio: no asset files, no dependency.

export type SoundName =
  | 'pickup'
  | 'snap'
  | 'place'
  | 'return'
  | 'flip'
  | 'yourTurn'
  | 'otherTurn'
  | 'gameOver';

const MUTE_KEY = 'tactica:muted';

let ctx: AudioContext | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Storage blocked (private mode): mute still applies for this visit.
  }
}

/** One note: `freq` Hz for `dur` s, starting `at` s from now, with a quick attack and decay. */
function tone(
  ac: AudioContext,
  freq: number,
  dur: number,
  { at = 0, type = 'triangle' as OscillatorType, gain = 0.18, slideTo }: {
    at?: number;
    type?: OscillatorType;
    gain?: number;
    slideTo?: number;
  } = {},
) {
  const t0 = ac.currentTime + at;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const SOUNDS: Record<SoundName, (ac: AudioContext) => void> = {
  pickup: (ac) => tone(ac, 520, 0.08, { slideTo: 700, gain: 0.12 }),
  snap: (ac) => tone(ac, 880, 0.06, { type: 'square', gain: 0.06 }),
  place: (ac) => {
    tone(ac, 180, 0.12, { type: 'sine', gain: 0.35, slideTo: 90 });
    tone(ac, 1400, 0.03, { type: 'square', gain: 0.04 });
  },
  return: (ac) => tone(ac, 600, 0.14, { slideTo: 320, gain: 0.1 }),
  flip: (ac) => tone(ac, 400, 0.07, { type: 'sawtooth', gain: 0.05, slideTo: 800 }),
  yourTurn: (ac) => {
    tone(ac, 659, 0.16, { gain: 0.16 });
    tone(ac, 988, 0.28, { at: 0.12, gain: 0.16 });
  },
  otherTurn: (ac) => tone(ac, 494, 0.18, { type: 'sine', gain: 0.1 }),
  gameOver: (ac) => {
    [523, 659, 784, 1047].forEach((f, i) => tone(ac, f, 0.3, { at: i * 0.13, gain: 0.15 }));
  },
};

export function playSound(name: SoundName): void {
  if (muted || typeof window === 'undefined' || !window.AudioContext) return;
  try {
    ctx ??= new AudioContext();
    // Browsers start audio suspended until the page gets a click/tap; resume is a no-op before then.
    if (ctx.state === 'suspended') void ctx.resume();
    SOUNDS[name](ctx);
  } catch {
    // Audio is decoration; never let it break the game.
  }
}
