// Canvas drawing. The board is always drawn in whole-pixel cells.
import { W, H, ROWS, SHAPES, at, cellsOf } from '../engine/game';
import type { Board, Cell, Piece, Square, Type } from '../engine/game';

export interface Flash { y: number; life: number }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; t: Square }
export interface BoardView {
  board: Board; cur?: Piece | null; ghost?: Piece | null; target?: Cell[] | null; mark?: { cells: Cell[]; bad?: boolean } | null;
  rows?: number; lip?: number; flash?: Flash[]; parts?: Particle[]; nudge?: number; clock?: number | null;
}
export const LIP = 2; // hidden rows shown above the board
const NAMES = ['board', 'grid', 'ink', 'accent', 'stone', 'bad', 'I', 'J', 'L', 'O', 'S', 'T', 'Z'] as const;
const css: Record<typeof NAMES[number], string> = { board: '', grid: '', ink: '', accent: '', stone: '', bad: '', I: '', J: '', L: '', O: '', S: '', T: '', Z: '' };
export function readColours(): void {
  // Resolve light-dark() through a real property, since canvas cannot.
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
const colour = (t: Square): string => (t === 0 || t === 'x' ? css.stone : css[t]);
function cell(c: CanvasRenderingContext2D, x: number, y: number, s: number, t: Square, alpha = 1): void {
  c.globalAlpha = alpha; c.fillStyle = colour(t);
  const r = Math.max(1, s * 0.14);
  c.beginPath(); c.roundRect(x + 0.5, y + 0.5, s - 1, s - 1, r); c.fill();
  c.globalAlpha = 1;
}
// Outline around a group of cells as one shape.
function outline(c: CanvasRenderingContext2D, cells: Cell[], s: number, oy: number, stroke: string, width: number, dash: number[] = []): void {
  const has = new Set(cells.map(String)); c.strokeStyle = stroke; c.lineWidth = width; c.setLineDash(dash); c.lineCap = 'round'; c.beginPath();
  for (const [x, y] of cells) {
    const X = x * s, Y = (y - oy) * s, i = width / 2;
    if (!has.has(`${String(x)},${String(y - 1)}`)) { c.moveTo(X + i, Y + i); c.lineTo(X + s - i, Y + i); }
    if (!has.has(`${String(x)},${String(y + 1)}`)) { c.moveTo(X + i, Y + s - i); c.lineTo(X + s - i, Y + s - i); }
    if (!has.has(`${String(x - 1)},${String(y)}`)) { c.moveTo(X + i, Y + i); c.lineTo(X + i, Y + s - i); }
    if (!has.has(`${String(x + 1)},${String(y)}`)) { c.moveTo(X + s - i, Y + i); c.lineTo(X + s - i, Y + s - i); }
  }
  c.stroke(); c.setLineDash([]);
}
export function drawBoard(cv: HTMLCanvasElement, s: number, { board, cur, ghost, target, rows = H, lip = LIP, flash = [], parts = [], nudge = 0, clock = null, mark = null }: BoardView): void {
  const oy = ROWS - rows - lip, c = size(cv, W * s, (rows + lip) * s);
  c.save(); c.translate(0, nudge);
  c.fillStyle = css.board; c.beginPath(); c.roundRect(0, lip * s, W * s, rows * s, Math.max(4, s * 0.25)); c.fill();
  c.strokeStyle = css.grid; c.lineWidth = 1; c.beginPath();
  for (let x = 1; x < W; x++) { c.moveTo(x * s, lip * s); c.lineTo(x * s, (rows + lip) * s); }
  for (let y = 1; y < rows; y++) { c.moveTo(0, (y + lip) * s); c.lineTo(W * s, (y + lip) * s); }
  c.stroke();
  for (let y = Math.max(0, oy); y < ROWS; y++) for (let x = 0; x < W; x++) { const v = at(board, x, y); if (v !== 0) cell(c, x * s, (y - oy) * s, s, v); }
  if (ghost) for (const [x, y] of cellsOf(ghost)) cell(c, x * s, (y - oy) * s, s, ghost.t, 0.22);
  if (cur) for (const [x, y] of cellsOf(cur)) if (y >= oy) cell(c, x * s, (y - oy) * s, s, cur.t);
  if (target) outline(c, target, s, oy, css.ink, Math.max(2, s * 0.09), [s * 0.22, s * 0.2]);
  if (mark) outline(c, mark.cells, s, oy, mark.bad === true ? css.bad : css.accent, Math.max(2, s * 0.12));
  for (const f of flash) { c.globalAlpha = f.life; c.fillStyle = css.ink; const w = W * s * f.life; c.fillRect((W * s - w) / 2, (f.y - oy) * s, w, s); }
  c.globalAlpha = 1;
  for (const p of parts) { c.globalAlpha = p.life; c.fillStyle = colour(p.t); const q = s * 0.32 * p.life; c.fillRect(p.x * s, (p.y - oy) * s, q, q); }
  c.globalAlpha = 1; c.restore();
  if (clock !== null) { c.fillStyle = clock < 0.25 ? css.bad : css.accent; c.beginPath(); c.roundRect(0, lip * s - 8, W * s * clock, 4, 2); c.fill(); }
}
// Small previews. across = lay pieces out in a row (phones).
export function drawPieces(cv: HTMLCanvasElement, types: (Type | null)[], s: number, across: boolean, slots: number, dim = false): void {
  const bw = 4.2 * s, bh = (across ? 2.4 : 3) * s, c = size(cv, across ? bw * slots : bw, across ? bh : bh * slots);
  types.slice(0, slots).forEach((t, i) => {
    if (!t) return;
    const cs = SHAPES[t][0] ?? [], xs = cs.map(q => q[0]), ys = cs.map(q => q[1]);
    const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
    const ox = (across ? i * bw : 0) + (bw - w * s) / 2, oy = (across ? 0 : i * bh) + (bh - h * s) / 2;
    for (const [x, y] of cs) cell(c, ox + (x - Math.min(...xs)) * s, oy + (y - Math.min(...ys)) * s, s, t, dim ? 0.35 : 1);
  });
}
