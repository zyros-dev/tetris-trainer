import type { Square } from '../engine/game';

export const BLOCKS = { gem: 'Gem', carved: 'Carved', stud: 'Stud' } as const;
export type BlockLook = keyof typeof BLOCKS;
export const isBlockLook = (v: unknown): v is BlockLook => typeof v === 'string' && v in BLOCKS;
type Ctx = CanvasRenderingContext2D;
const light = (a: number): string => `rgb(255 255 255 / ${String(a)})`, dark = (a: number): string => `rgb(4 10 30 / ${String(a)})`;

function poly(c: Ctx, points: readonly (readonly [number, number])[], fill: string): void {
  c.beginPath(); points.forEach(([x, y], i) => { if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }); c.closePath(); c.fillStyle = fill; c.fill();
}
function bevel(c: Ctx, at: number, size: number, edge: number, [top, left, right, bottom]: readonly [string, string, string, string]): void {
  const a = at, b = at + size, i = at + edge, j = b - edge;
  poly(c, [[a, a], [b, a], [j, i], [i, i]], top); poly(c, [[a, a], [i, i], [i, j], [a, b]], left);
  poly(c, [[b, a], [b, b], [j, j], [j, i]], right); poly(c, [[a, b], [i, j], [j, j], [b, b]], bottom);
}
const OUT = [light(0.5), light(0.2), dark(0.2), dark(0.38)] as const;

function shade(c: Ctx, at: number, size: number, up: number, down: number): void {
  const g = c.createLinearGradient(0, at, 0, at + size);
  g.addColorStop(0, light(up)); g.addColorStop(0.5, light(0)); g.addColorStop(0.5, dark(0)); g.addColorStop(1, dark(down));
  c.fillStyle = g; c.fillRect(at, at, size, size);
}
function grain(c: Ctx, at: number, size: number, strength: number): void {
  let seed = 7;
  const next = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 34; i++) { const s = size * (0.02 + next() * 0.04); c.fillStyle = next() < 0.5 ? light(strength * next()) : dark(strength * next()); c.fillRect(at + next() * (size - s), at + next() * (size - s), s, s); }
}
const MARKS: Record<string, readonly (readonly [number, number, number, number])[]> = {
  I: [[0, 0.36, 1, 0.28]], O: [[0.12, 0.12, 0.3, 0.3], [0.58, 0.12, 0.3, 0.3], [0.12, 0.58, 0.3, 0.3], [0.58, 0.58, 0.3, 0.3]],
  T: [[0.05, 0.14, 0.9, 0.3], [0.35, 0.44, 0.3, 0.42]], S: [[0.36, 0.16, 0.6, 0.3], [0.04, 0.54, 0.6, 0.3]], Z: [[0.04, 0.16, 0.6, 0.3], [0.36, 0.54, 0.6, 0.3]],
  J: [[0.06, 0.1, 0.3, 0.8], [0.36, 0.6, 0.58, 0.3]], L: [[0.64, 0.1, 0.3, 0.8], [0.06, 0.6, 0.58, 0.3]],
};
const DRAW: Record<BlockLook, (c: Ctx, n: number, t: Square) => void> = {
  gem: (c, n) => {
    const e = n * 0.27, i = e, j = n - e;
    bevel(c, 0, n, e, [light(0.42), light(0.16), dark(0.16), dark(0.34)]);
    poly(c, [[0, 0], [n / 2, 0], [i, i]], light(0.18)); poly(c, [[n, n], [n / 2, n], [j, j]], dark(0.16)); poly(c, [[0, n], [0, n / 2], [i, j]], dark(0.1)); poly(c, [[n, 0], [n, n / 2], [j, i]], light(0.12));
    poly(c, [[i, i], [j, i], [i, j]], light(0.26)); poly(c, [[j, i], [j, j], [i, j]], dark(0.08)); poly(c, [[i, i], [i + n * 0.2, i], [i, i + n * 0.2]], light(0.4));
  },
  carved: (c, n, t) => {
    shade(c, 0, n, 0.16, 0.16); bevel(c, 0, n, n * 0.11, OUT);
    const a = n * 0.19, w = n - a * 2, d = Math.max(1, n * 0.04);
    const cut = (fill: string, down: number): void => { c.fillStyle = fill; for (const [x, y, wide, high] of MARKS[String(t)] ?? []) c.fillRect(a + x * w, a + y * w + down, wide * w, high * w); };
    cut(light(0.4), d); c.globalCompositeOperation = 'destination-out'; cut('#000', 0); c.globalCompositeOperation = 'source-over'; cut(dark(0.34), 0);
    grain(c, 0, n, 0.1);
  },
  stud: (c, n) => {
    shade(c, 0, n, 0.12, 0.14); bevel(c, 0, n, n * 0.1, OUT);
    const m = n / 2, r = n * 0.27, disc = (x: number, y: number, size: number, fill: string | CanvasGradient): void => { c.beginPath(); c.arc(x, y, size, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); };
    const spots: [number, number, number, string][] = [[m + n * 0.03, m + n * 0.07, r * 1.05, dark(0.34)], [m, m - n * 0.02, r, light(0.75)]];
    for (const [x, y, size, fill] of spots) disc(x, y, size, fill);
    c.globalCompositeOperation = 'destination-out'; disc(m, m, r * 0.94, '#000'); c.globalCompositeOperation = 'source-over';
    const g = c.createLinearGradient(m - r, m - r, m + r, m + r); g.addColorStop(0, light(0.42)); g.addColorStop(0.5, light(0.1)); g.addColorStop(1, dark(0.16)); disc(m, m, r * 0.94, g);
  },
};
const made = new Map<string, HTMLCanvasElement>();
export function tile(t: Square, colour: string, size: number, look: BlockLook): HTMLCanvasElement {
  const key = `${look} ${String(t)} ${colour} ${String(size)}`, old = made.get(key);
  if (old) return old;
  const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = cv.height = size;
  if (c) {
    if (t === 'x') { shade(c, 0, size, 0.08, 0.14); bevel(c, 0, size, size * 0.1, [light(0.28), light(0.12), dark(0.2), dark(0.36)]); grain(c, 0, size, 0.2); }
    else DRAW[look](c, size, t);
    c.globalCompositeOperation = 'destination-over'; c.fillStyle = colour; c.fillRect(0, 0, size, size);
  }
  if (made.size > 200) made.clear();
  made.set(key, cv); return cv;
}
