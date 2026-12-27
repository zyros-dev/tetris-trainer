import { square } from '../ui/squares';
import { styleColour } from './charts';
import { html } from './html';
import { still as calm } from './stage';
import { STYLES } from './words';

export type Spot = readonly [x: number, y: number];
export interface Move { cells: readonly Spot[]; spin?: boolean; call: string }
export interface Demo { rows: readonly number[]; moves: readonly Move[]; still: readonly [move: number, high: number] }
export const DEMOS: readonly Demo[] = [
  { rows: [1019, 975, 835, 513], still: [0, 5], moves: [
    { cells: [[4, 1], [5, 1], [4, 2], [5, 2]], call: 'Single' },
    { cells: [[2, 1], [3, 1], [2, 2], [3, 2]], call: 'No clear' },
    { cells: [[7, 1], [7, 2], [7, 3], [6, 3]], call: 'Single' },
  ] },
  { rows: [511, 511, 511, 511, 463, 7], still: [1, 6], moves: [
    { cells: [[4, 4], [5, 4], [4, 5], [5, 5]], call: 'No clear' },
    { cells: [[9, 0], [9, 1], [9, 2], [9, 3]], call: 'Four lines' },
  ] },
  { rows: [911, 927, 903, 903, 903, 903, 903, 903, 903], still: [0, 5], moves: [
    { cells: [[3, 2], [4, 2], [5, 2], [6, 2]], call: 'Single' },
    { cells: [[5, 0], [5, 1], [6, 0], [6, 1]], call: '1 combo' },
    { cells: [[3, 1], [4, 1], [5, 1], [6, 1]], call: '2 combo' },
    { cells: [[3, 1], [4, 0], [4, 1], [5, 1]], call: '3 combo' },
    { cells: [[5, 1], [5, 2], [6, 0], [6, 1]], call: '4 combo' },
  ] },
  { rows: [1007, 967, 999, 999, 771], still: [0, 5], moves: [
    { cells: [[4, 0], [3, 1], [4, 1], [5, 1]], spin: true, call: 'T-spin double' },
    { cells: [[3, 0], [4, 0], [3, 1], [4, 1]], call: 'Double, back-to-back ends' },
  ] },
  { rows: [1007, 967, 999, 511, 511, 511, 511, 1007, 967, 487], still: [1, 7], moves: [
    { cells: [[4, 7], [3, 8], [4, 8], [5, 8]], spin: true, call: 'T-spin double' },
    { cells: [[9, 3], [9, 4], [9, 5], [9, 6]], call: 'Four lines, back-to-back 1' },
    { cells: [[4, 0], [3, 1], [4, 1], [5, 1]], spin: true, call: 'Back-to-back 2' },
  ] },
];
const FACTS: readonly { name: string; values: readonly number[] }[] = [
  { name: 'Four-line clears', values: [1.5, 3.9, 2.1, 3.5, 3.9] }, { name: 'T-spin doubles', values: [0.2, 0.3, 1.1, 3.1, 4.8] },
  { name: 'Longest combo', values: [3.6, 3.6, 6.5, 3.8, 3.8] }, { name: 'Longest back-to-back', values: [1.1, 2.1, 1.8, 3.7, 8.1] },
];
const FULL = 1023;
export function drop(rows: readonly number[], cells: readonly Spot[]): number[] {
  const out = [...rows];
  for (const [x, y] of cells) { while (out.length <= y) out.push(0); out[y] = (out[y] ?? 0) | (1 << x); }
  return out;
}
export const clear = (rows: readonly number[]): number[] => rows.filter(r => r !== FULL);
type Beat = 'fall' | 'land' | 'light' | 'gone';
const BEATS: readonly Beat[] = ['fall', 'land', 'light', 'gone'];
function scene(i: number, move: number, beat: Beat, high: number): string {
  const demo = DEMOS[i], now = demo?.moves[move];
  if (!demo || !now) return '';
  const before = demo.moves.slice(0, move).reduce<number[]>((rows, m) => clear(drop(rows, m.cells)), [...demo.rows]), after = drop(before, now.cells), colour = styleColour(i);
  const lay = (rows: readonly number[], lit: boolean): string => rows.flatMap((r, y) => Array.from({ length: 10 }, (_, x) => ((r >> x) & 1 ? square(x, high - 1 - y, lit && after[y] === FULL ? colour : 'var(--stone)', lit && after[y] === FULL ? 0.6 : 1) : ''))).join('');
  if (beat === 'gone') return lay(clear(after), false);
  const [cx, cy] = now.cells[2] ?? [0, 0], turning: readonly Spot[] = [[cx, cy + 1], [cx - 1, cy], [cx, cy], [cx, cy - 1]];
  return html`${lay(before, beat === 'light')}<g class="${beat === 'fall' ? 'fall' : ''}">${(now.spin === true && beat === 'fall' ? turning : now.cells).map(([x, y]) => square(x, high - 1 - y, colour)).join('')}</g>`;
}
export function still(i: number): string {
  const [move, high] = DEMOS[i]?.still ?? [0, 5];
  return html`<svg viewBox="0 0 100 ${high * 10}" aria-hidden="true">${scene(i, move, 'light', high)}</svg>`;
}
export const guide = (): string => html`<div class="guide">${STYLES.map(({ name, does }, i) => html`<section><div><svg viewBox="0 0 100 110" role="img" aria-label="${name} ${does}"></svg><p class="call"></p></div><div><h3><i style="background:${styleColour(i)}"></i>${name}</h3><p>They ${does}.</p></div><dl>${FACTS.map(f => html`<dt>${f.name}</dt><dd><b>${(f.values[i] ?? 0).toFixed(1)}</b><span><i style="width:${(f.values[i] ?? 0) / Math.max(...f.values) * 100}%;background:${styleColour(i)}"></i></span></dd>`).join('')}</dl></section>`).join('')}</div>`;
export function perform(el: HTMLElement): () => void {
  const views = [...el.querySelectorAll('section')].map(s => ({ svg: s.querySelector('svg'), call: s.querySelector('.call') })), at = DEMOS.map(() => ({ move: 0, step: 0 }));
  const show = (i: number): void => {
    const { move, step } = at[i] ?? { move: 0, step: 0 }, beat = BEATS[Math.min(step, 3)] ?? 'gone', view = views[i];
    if (view?.svg) view.svg.innerHTML = scene(i, move, beat, 11);
    if (view?.call) view.call.textContent = step > 1 ? DEMOS[i]?.moves[move]?.call ?? '' : '';
  };
  if (calm()) { DEMOS.forEach((d, i) => { at[i] = { move: d.moves.length - 1, step: 2 }; show(i); }); return () => undefined; }
  DEMOS.forEach((_, i) => { show(i); });
  const timer = setInterval(() => {
    DEMOS.forEach((d, i) => {
      const a = at[i];
      if (!a) return;
      const last = a.move === d.moves.length - 1;
      if (++a.step > (last ? 5 : 3)) { a.step = 0; a.move = last ? 0 : a.move + 1; }
      show(i);
    });
  }, 480);
  return () => { clearInterval(timer); };
}
