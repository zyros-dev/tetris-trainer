// Short, soft synth notes. Nothing plays until the first key press or tap.
let ctx: AudioContext | undefined;
export const sound = { volume: 0.4 };
function note(freq: number, at = 0, len = 0.12, gain = 0.2, type: OscillatorType = 'sine'): void {
  if (sound.volume <= 0) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * sound.volume, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
  } catch { /* no audio here */ }
}
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047];
export const play = {
  drop: (): void => { note(150, 0, 0.09, 0.25, 'triangle'); },
  hold: (): void => { note(330, 0, 0.07, 0.08); },
  clear: (n: number): void => { for (let i = 0; i < n + 1; i++) note(SCALE[2 + i * 2] ?? 1047, i * 0.05, 0.3, 0.14); },
  hit: (n: number): void => { note(SCALE[n] ?? 1047, 0, 0.22, 0.16); },
  miss: (): void => { note(175, 0, 0.16, 0.22, 'triangle'); note(147, 0.09, 0.2, 0.2, 'triangle'); },
  pause: (): void => { note(523, 0, 0.35, 0.12); note(659, 0.12, 0.45, 0.12); },
  pass: (): void => { [523, 659, 784, 1047].forEach((f, i) => { note(f, i * 0.09, 0.4, 0.15); }); },
};
