import { W, H, ROWS, SHAPES, at, cellsOf } from '../engine/game';
import { tile } from './blocks';
import type { BlockLook } from './blocks';
import type { Board, Cell, Piece, Square, Type } from '../engine/game';

export interface Flash { y: number; life: number }
export interface Pop { x: number; y: number; life: number }
export const look: { full: boolean; blocks: BlockLook } = { full: true, blocks: 'gem' };
export interface BoardView {
  board: Board; cur?: Piece | null; ghost?: Piece | null; guide?: Piece | null;
  rows?: number; lip?: number; flash?: Flash[]; nudge?: number; pops?: Pop[]; fall?: number[]; fallLeft?: number; enter?: number;
  spots?: { p: Piece; name: string; good: boolean }[]; marks?: Cell[];
}
export const LIP = 2;
const NAMES = ['board', 'grid', 'ink', 'accent', 'stone', 'bad', 'gold', 'I', 'J', 'L', 'O', 'S', 'T', 'Z'] as const;
const css: Record<typeof NAMES[number], string> = { board: '', grid: '', ink: '', accent: '', stone: '', bad: '', gold: '', I: '', J: '', L: '', O: '', S: '', T: '', Z: '' };
const seen = new WeakMap<HTMLCanvasElement, string>();
let paint = 0;
function same(cv: HTMLCanvasElement, ...now: unknown[]): boolean {
  const key = JSON.stringify([now, paint, look, window.devicePixelRatio]);
  if (seen.get(cv) === key) return true;
  seen.set(cv, key); return false;
}
export function readColours(): void {
  paint++;
  const probe = document.createElement('i'); document.body.append(probe);
  for (const k of NAMES) { probe.style.color = `var(--${k})`; css[k] = getComputedStyle(probe).color; }
  probe.remove();
}
export function size(cv: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const d = Math.min(3, window.devicePixelRatio);
  cv.style.width = `${String(w)}px`; cv.style.height = `${String(h)}px`;
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const c = cv.getContext('2d');
  if (!c) throw new Error('This browser cannot draw on a canvas');
  c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
  return c;
}
export const colourOf = (t: Square): string => (t === 0 || t === 'x' ? css.stone : css[t]);
function cell(c: CanvasRenderingContext2D, x: number, y: number, s: number, t: Square, alpha = 1): void {
  c.globalAlpha = alpha;
  if (look.full && alpha > 0.3) c.drawImage(tile(t === 0 ? 'x' : t, colourOf(t), Math.max(8, Math.round((s - 1) * c.getTransform().a)), look.blocks), x + 0.5, y + 0.5, s - 1, s - 1);
  else { c.fillStyle = colourOf(t); c.fillRect(x + 0.5, y + 0.5, s - 1, s - 1); }
  c.globalAlpha = 1;
}
function drawGuide(c: CanvasRenderingContext2D, p: Piece, s: number, oy: number): void {
  const w = Math.max(2, s * 0.11);
  for (const [x, y] of cellsOf(p)) {
    const X = x * s, Y = (y - oy) * s;
    c.fillStyle = css[p.t]; c.globalAlpha = 0.28; c.fillRect(X + 0.5, Y + 0.5, s - 1, s - 1);
    c.globalAlpha = 1; c.strokeStyle = css[p.t]; c.lineWidth = w; c.strokeRect(X + 0.5 + w / 2, Y + 0.5 + w / 2, s - 1 - w, s - 1 - w);
  }
}
function drawSpots(c: CanvasRenderingContext2D, spots: { p: Piece; name: string; good: boolean }[], s: number, oy: number): void {
  const all = spots.map(q => cellsOf(q.p).map(String));
  spots.forEach(({ p, name, good }, i) => {
    const w = Math.max(2, s * 0.1), cells = cellsOf(p), others = all.filter((_, k) => k !== i).flat(), alone = cells.filter(q => !others.includes(String(q))), hue = good ? css.accent : css.bad;
    for (const [x, y] of cells) {
      const X = x * s, Y = (y - oy) * s, half = others.includes(`${String(x)},${String(y)}`), wide = half ? s / 2 : s, left = half && good ? X + s / 2 : X;
      c.fillStyle = hue; c.globalAlpha = 0.32; c.fillRect(left + 0.5, Y + 0.5, wide - 1, s - 1);
      c.globalAlpha = 1; c.strokeStyle = hue; c.lineWidth = w; c.strokeRect(left + 0.5 + w / 2, Y + 0.5 + w / 2, wide - 1 - w, s - 1 - w);
    }
    c.fillStyle = css.ink; c.font = `900 ${String(Math.round(s * 0.56))}px "Zen Kaku Gothic New", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [x, y] of alone) c.fillText(name, (x + 0.5) * s, (y - oy + 0.54) * s);
  });
}
export function drawBoard(cv: HTMLCanvasElement, s: number, { board, cur, ghost, guide, rows = H, lip = LIP, flash = [], nudge = 0, pops = [], fall = [], fallLeft = 0, enter = 0, spots = [], marks = [] }: BoardView): void {
  if (same(cv, s, board, cur, ghost, guide, rows, lip, flash, nudge, pops, fallLeft > 0 ? [fall, fallLeft] : 0, enter, spots, marks)) return;
  const oy = ROWS - rows - lip, c = size(cv, W * s, (rows + lip) * s);
  const late = (y: number): number => Math.max(0, Math.min(1, enter * 1.6 - (y - ROWS + 12) * 0.05)), rise = (y: number): number => late(y) ** 2 * s * 0.8;
  c.save(); c.translate(0, nudge);
  c.fillStyle = css.board; c.fillRect(0, lip * s, W * s, rows * s);
  c.strokeStyle = css.grid; c.lineWidth = 1; c.beginPath();
  for (let x = 1; x < W; x++) { c.moveTo(x * s, lip * s); c.lineTo(x * s, (rows + lip) * s); }
  for (let y = 1; y < rows; y++) { c.moveTo(0, (y + lip) * s); c.lineTo(W * s, (y + lip) * s); }
  c.stroke();
  for (let y = Math.max(0, oy); y < ROWS; y++) for (let x = 0; x < W; x++) { const v = at(board, x, y); if (v !== 0) cell(c, x * s, (y - oy - (fall[y] ?? 0) * fallLeft ** 2) * s + rise(y), s, v, enter > 0 ? 1 - late(y) : 1); }
  for (const p of pops) { const g = s * 0.12 * p.life; c.globalAlpha = p.life * 0.75; c.fillStyle = '#fff'; c.fillRect(p.x * s - g / 2, (p.y - oy) * s - g / 2, s + g, s + g); }
  c.globalAlpha = 1;
  if (ghost) for (const [x, y] of cellsOf(ghost)) cell(c, x * s, (y - oy) * s, s, ghost.t, 0.22);
  if (guide) drawGuide(c, guide, s, oy);
  if (spots.length > 0) drawSpots(c, spots, s, oy);
  for (const [x, y] of marks) { const w = Math.max(2, s * 0.14); c.strokeStyle = css.gold; c.lineWidth = w; c.strokeRect(x * s + w / 2, (y - oy) * s + w / 2, s - w, s - w); }
  if (cur) for (const [x, y] of cellsOf(cur)) if (y >= oy) cell(c, x * s, (y - oy) * s, s, cur.t);
  for (const f of flash) { c.globalAlpha = f.life; c.fillStyle = css.ink; const w = W * s * f.life; c.fillRect((W * s - w) / 2, (f.y - oy) * s, w, s); }
  c.globalAlpha = 1;
  c.globalAlpha = 1; c.restore();
}
export function drawPieces(cv: HTMLCanvasElement, types: (Type | null)[], s: number, across: boolean, slots: number, dim = false): void {
  if (same(cv, types.slice(0, slots), s, across, slots, dim)) return;
  const bw = 4.2 * s, bh = (across ? 2.4 : 3) * s, c = size(cv, across ? bw * slots : bw, across ? bh : bh * slots);
  types.slice(0, slots).forEach((t, i) => {
    if (!t) return;
    const cs = SHAPES[t][0] ?? [], xs = cs.map(q => q[0]), ys = cs.map(q => q[1]);
    const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
    const ox = (across ? i * bw : 0) + (bw - w * s) / 2, oy = (across ? 0 : i * bh) + (bh - h * s) / 2;
    for (const [x, y] of cs) cell(c, ox + (x - Math.min(...xs)) * s, oy + (y - Math.min(...ys)) * s, s, t, dim ? 0.35 : 1);
  });
}
