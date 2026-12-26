let ctx: AudioContext | undefined, hiss: AudioBuffer | undefined;
export const sound = { volume: 0.4, full: true };
function start(): AudioContext | null {
  if (sound.volume <= 0) return null;
  try { ctx ??= new AudioContext(); } catch { sound.volume = 0; return null; }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
function note(freq: number, at = 0, len = 0.12, gain = 0.2, type: OscillatorType = 'sine', slide = 1): void {
  const c = start();
  if (!c) return;
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * sound.volume, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + len + 0.02);
}
function rush(at: number, len: number, gain: number, from: number, to: number): void {
  const c = start();
  if (!c) return;
  if (!hiss) { hiss = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
  s.buffer = hiss; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(gain * sound.volume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(c.destination); s.start(t, Math.random() * 0.5, len + 0.02);
}
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093];
const step = (n: number): number => SCALE[Math.max(0, Math.min(SCALE.length - 1, n))] ?? 2093;
const pluck = (freq: number, at = 0, gain = 0.12): void => { note(freq, at, 0.34, gain, 'triangle'); note(freq * 2, at, 0.16, gain * 0.35); };
export interface Clear { lines: number; spin: boolean; combo: number; chain: number; allClear: boolean }
export const play = {
  move: (): void => { if (sound.full) note(620, 0, 0.03, 0.05, 'triangle'); },
  turn: (): void => { if (sound.full) note(480, 0, 0.05, 0.07, 'triangle', 1.35); },
  bump: (): void => { if (sound.full) note(120, 0, 0.06, 0.12, 'triangle'); },
  press: (): void => { if (sound.full) note(520, 0, 0.05, 0.09, 'triangle', 0.8); },
  drop: (): void => { note(sound.full ? 170 : 150, 0, 0.1, 0.28, 'triangle', sound.full ? 0.45 : 1); if (sound.full) rush(0, 0.05, 0.22, 1400, 500); },
  hold: (): void => { note(330, 0, 0.08, 0.1, 'triangle', sound.full ? 1.5 : 1); },
  clear: ({ lines, spin, combo, chain, allClear }: Clear): void => {
    if (!sound.full) { for (let i = 0; i < lines + (spin ? 3 : 1); i++) note(step(2 + i * 2), i * 0.05, 0.3, 0.14); return; }
    const up = Math.min(6, Math.max(combo, chain));
    for (let i = 0; i < lines + 1; i++) pluck(step(up + i * 2), i * 0.045);
    rush(0, 0.22, 0.2 + lines * 0.05, 900, 5200);
    if (lines === 4 || spin) { note(92, 0, 0.42, 0.42, 'sine', 0.4); for (const f of [0, 2, 4]) note(step(up + 3 + f), 0.12, 0.55, 0.06, 'sawtooth'); }
    if (spin) note(700, 0, 0.18, 0.07, 'square', 2.4);
    if (allClear) [5, 7, 8, 10, 12, 15].forEach((n, i) => { pluck(step(n), 0.18 + i * 0.07, 0.15); });
  },
  hit: (n: number): void => { if (sound.full) { pluck(step(n + 3), 0, 0.14); pluck(step(n + 5), 0.06, 0.12); } else note(step(n), 0, 0.22, 0.16); },
  miss: (): void => { note(175, 0, 0.16, 0.22, 'triangle', sound.full ? 0.7 : 1); note(147, 0.09, 0.2, 0.2, 'triangle', sound.full ? 0.7 : 1); },
  pause: (): void => { note(523, 0, 0.35, 0.12); note(659, 0.12, 0.45, 0.12); },
  pass: (): void => { [523, 659, 784, 1047].forEach((f, i) => { if (sound.full) pluck(f, i * 0.08, 0.16); else note(f, i * 0.09, 0.4, 0.15); }); },
  rank: (l: number): void => {
    if (!sound.full) { play.pass(); return; }
    rush(0, 0.5, 0.35, 300, 6000); note(80, 0.02, 0.7, 0.5, 'sine', 0.5);
    for (let i = 0; i < 5 + l; i++) pluck(step(3 + i), 0.1 + i * 0.065, 0.15);
    for (const f of [523, 659, 784, 1047]) note(f, 0.2 + (5 + l) * 0.065, 1.1, 0.07, 'sawtooth');
  },
};
