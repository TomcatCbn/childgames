let ctx: AudioContext | null = null;
let enabled = true;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setSoundEnabled(v: boolean) {
  enabled = v;
}

interface ToneOpts {
  freq: number;
  to?: number;
  dur?: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
}

function tone({ freq, to, dur = 0.09, type = 'triangle', gain = 0.1, delay = 0 }: ToneOpts) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/**
 * 轻震动：仅用于"咔哒"吸附确认等关键节点，不滥用。
 * 桌面浏览器无振动硬件时静默失败，安全降级。
 */
export function haptic(ms = 12): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(ms);
  } catch {
    /* 忽略：部分浏览器在无用户激活时会抛错 */
  }
}

export const sfx = {
  tap() {
    if (!enabled) return;
    tone({ freq: 620, to: 760, dur: 0.06, type: 'sine', gain: 0.07 });
  },
  pick() {
    if (!enabled) return;
    tone({ freq: 440, to: 560, dur: 0.07, type: 'triangle', gain: 0.075 });
  },
  snap() {
    if (!enabled) return;
    tone({ freq: 880, to: 660, dur: 0.08, type: 'triangle', gain: 0.1 });
    tone({ freq: 1320, dur: 0.05, type: 'sine', gain: 0.04, delay: 0.02 });
  },
  rotate() {
    if (!enabled) return;
    tone({ freq: 520, to: 700, dur: 0.05, type: 'square', gain: 0.045 });
  },
  hint() {
    if (!enabled) return;
    tone({ freq: 700, to: 980, dur: 0.12, type: 'sine', gain: 0.06 });
  },
  win() {
    if (!enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => tone({ freq: f, dur: 0.28, type: 'triangle', gain: 0.09, delay: i * 0.11 }));
  },
  error() {
    if (!enabled) return;
    tone({ freq: 260, to: 180, dur: 0.14, type: 'square', gain: 0.05 });
  },
};
