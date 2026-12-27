import { W, emptyBoard, spawn, shift, rotate, drop, cellsOf, tspin, place, holes, isEmpty, ROWS } from './game';
import type { Board, LockInfo, Piece, Spin, Type } from './game';

export type Key = 'left' | 'right' | 'holdLeft' | 'holdRight' | 'cw' | 'ccw' | 'soft' | 'down';
export interface Route { keys: Key[]; p: Piece }
export interface Spot { p: Piece; path: [Key, Piece][]; rot: boolean; spin?: Spin }

const slam = (b: Board, p: Piece, dx: number): Piece => { let n = p, m: Piece | null; while ((m = shift(b, n, dx))) n = m; return n; };
export const footprint = (p: Piece): string => {
  const c = cellsOf(p), top = Math.min(...c.map(q => q[1]));
  return c.map(([x, y]) => `${String(x)},${String(y - top)}`).sort().join(' ');
};
const cache: Partial<Record<Type, Map<string, Route>>> = {};
export function finesse(t: Type): Map<string, Route> {
  const known = cache[t];
  if (known) return known;
  const b = emptyBoard(), out = new Map<string, Route>(), seen = new Set<string>();
  let layer: Route[] = [{ p: spawn(t), keys: [] }];
  while (layer.length) {
    const nextLayer: Route[] = [];
    for (const { p, keys } of layer) {
      const id = `${String(p.x)},${String(p.r)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      if (!out.has(footprint(p))) out.set(footprint(p), { keys, p });
      const y = spawn(t).y, go = (n: Piece | null, k: Key): void => { if (n) nextLayer.push({ p: { ...n, y }, keys: [...keys, k] }); };
      go(shift(b, p, -1), 'left'); go(shift(b, p, 1), 'right');
      go(slam(b, p, -1), 'holdLeft'); go(slam(b, p, 1), 'holdRight');
      if (t !== 'O') { go(rotate(b, p, 1), 'cw'); go(rotate(b, p, -1), 'ccw'); }
    }
    layer = nextLayer;
  }
  cache[t] = out;
  return out;
}
export function extraPresses(info: LockInfo): number {
  if (!info.straight) return 0;
  const best = finesse(info.type).get(footprint(info.piece));
  return best ? Math.max(0, info.presses - best.keys.length) : 0;
}

export function reachable(b: Board, t: Type): Spot[] {
  const first = spawn(t), seen = new Set<number>(), out = new Map<string, Spot>();
  if (!shift(b, first, 0)) return [];
  const top = b.findIndex(r => r.some(Boolean)), lift = Math.max(0, (top < 0 ? ROWS : top) - 4 - first.y);
  const start = { ...first, y: first.y + lift }, lead: [Key, Piece][] = [];
  for (let i = 1; i <= lift; i++) lead.push(['down', { ...first, y: first.y + i }]);
  let q: Spot[] = [{ p: start, path: lead, rot: false }];
  while (q.length) {
    const nq: Spot[] = [];
    for (const s of q) {
      const id = ((s.p.x + 3) * 32 + s.p.y) * 16 + s.p.r * 4 + (t === 'T' && s.rot ? 1 + Number(s.p.kick === 4) : 0);
      if (seen.has(id)) continue;
      seen.add(id);
      const down = shift(b, s.p, 0, 1);
      if (!down) {
        const spin = tspin(b, s.p, s.rot), key = cellsOf(s.p).map(String).sort().join(' ') + (spin ?? '');
        if (!out.has(key)) out.set(key, { ...s, spin });
      }
      const go = (p: Piece | null, k: Key, rot: boolean): void => { if (p) nq.push({ p, path: [...s.path, [k, p]], rot }); };
      go(shift(b, s.p, -1), 'left', false); go(shift(b, s.p, 1), 'right', false);
      go(rotate(b, s.p, 1), 'cw', true); go(rotate(b, s.p, -1), 'ccw', true);
      if (down) { const d = drop(b, s.p); go(d, 'soft', false); go(down, 'down', false); }
    }
    q = nq;
  }
  return [...out.values()];
}
export const tspinDoubles = (b: Board): Spot[] => reachable(b, 'T').filter(s => s.spin === 'full' && place(b, s.p).cleared.length === 2);

export function solveAllClear(b: Board, queue: Type[], height: number): Spot[] | null {
  const [first, ...later] = queue;
  if (first === undefined) return isEmpty(b) ? [] : null;
  for (const s of reachable(b, first)) {
    if (cellsOf(s.p).some(([, y]) => y < ROWS - height)) continue;
    const { board, cleared } = place(b, s.p);
    const rest = solveAllClear(board, later, height - cleared.length);
    if (rest) return [s, ...rest];
  }
  return null;
}
export const wedged = (b: Board, p: Piece): boolean => !shift(b, p, -1) && !shift(b, p, 1) && !shift(b, p, 0, -1);
interface Flat { p: Piece; cols: { x: number; low: number; high: number }[]; rows: { y: number; mask: number }[] }
const flats: Partial<Record<Type, Flat[]>> = {};
function drops(t: Type): Flat[] {
  const known = flats[t];
  if (known) return known;
  const out = [...finesse(t).values()].map(({ p }): Flat => {
    const cells = cellsOf(p), of = (k: 0 | 1): number[] => [...new Set(cells.map(c => c[k]))].sort((a, b) => a - b);
    return {
      p,
      cols: of(0).map(x => { const ys = cells.filter(c => c[0] === x).map(c => c[1]); return { x, low: Math.max(...ys), high: Math.min(...ys) }; }),
      rows: of(1).map(y => ({ y, mask: cells.filter(c => c[1] === y).reduce((m, c) => m | 1 << c[0], 0) })),
    };
  });
  flats[t] = out;
  return out;
}
function fitFlat(tops: number[], queue: Type[], from: number): Piece[] | null {
  const t = queue[from];
  if (t === undefined) return [];
  const options: { p: Piece; next: number[]; y: number }[] = [];
  for (const { p, cols } of drops(t)) {
    const y = Math.min(...cols.map(c => (tops[c.x] ?? 0) - 1 - c.low));
    if (y + Math.min(...cols.map(c => c.high)) < 0 || cols.some(c => (tops[c.x] ?? 0) - 1 - c.low !== y)) continue;
    const next = [...tops];
    for (const c of cols) next[c.x] = c.high + y;
    options.push({ p, next, y: p.y + y });
  }
  for (const o of options.sort((a, b) => b.y - a.y)) {
    const rest = fitFlat(o.next, queue, from + 1);
    if (rest) return [o.p, ...rest];
  }
  return null;
}
export function orders(queue: readonly Type[], hold: Type | null = null): Type[][] {
  const [first, ...rest] = queue;
  if (first === undefined) return hold ? [[hold]] : [[]];
  const out = orders(rest, hold).map(o => [first, ...o]);
  if (hold) return [...out, ...orders(rest, first).map(o => [hold, ...o])];
  const [second, ...later] = rest;
  return second === undefined ? out : [...out, ...orders(later, first).map(o => [second, ...o])];
}
export function noGaps(b: Board, queue: Type[], keepOpen = -1): Piece[] | null {
  const tops = Array.from({ length: W }, (_, x) => { const y = b.findIndex(r => (r[x] ?? 0) !== 0); return x === keepOpen ? -99 : y < 0 ? ROWS : y; });
  const plan = fitFlat(tops, queue, 0);
  let now = b;
  return plan?.map(p => { const d = drop(now, p); now = place(now, d).board; return d; }) ?? null;
}
const FULL = (1 << W) - 1;
export function tidy(b: Board): boolean {
  return holes(b) === 0 && deepWells(b) <= 1;
}
export function deepWells(b: Board): number {
  const h = Array.from({ length: W }, (_, x) => { const y = b.findIndex(r => r[x] !== 0); return y < 0 ? 0 : ROWS - y; });
  return h.filter((v, x) => Math.min(h[x - 1] ?? 99, h[x + 1] ?? 99) - v >= 3).length;
}
export interface Bag { hold: Type | null; limit: number; first: Type | null }
export function digOut(b: Board, queue: Type[], width = 24, bag: Bag | null = null): Piece[] | null {
  interface State { rows: number[]; junk: number; moves: Piece[]; score: number; at: number; hold: Type | null }
  const choices = (s: State, first: Type | null): { t: Type; at: number; hold: Type | null }[] => {
    const t = queue[s.at], after = queue[s.at + 1], out: { t: Type; at: number; hold: Type | null }[] = [];
    if (t === undefined) return s.hold ? [{ t: s.hold, at: s.at, hold: null }] : [];
    out.push({ t, at: s.at + 1, hold: s.hold });
    if (bag && s.hold && s.hold !== t) out.push({ t: s.hold, at: s.at + 1, hold: t });
    else if (bag && !s.hold && after !== undefined && after !== t) out.push({ t: after, at: s.at + 2, hold: t });
    return first === null ? out : out.filter(o => o.t === first);
  };
  const rows = b.map(r => r.reduce<number>((m, c, x) => (c === 0 ? m : m | 1 << x), 0));
  let layer: State[] = [{ rows, junk: b.reduce((m, r, y) => (r.includes('x') ? m | 1 << y : m), 0), moves: [], score: 0, at: 0, hold: bag?.hold ?? null }];
  for (let turn = 0; turn < (bag?.limit ?? queue.length); turn++) {
    const next: State[] = [], seen = new Set<string>();
    for (const s of layer) for (const pick of choices(s, turn === 0 ? bag?.first ?? null : null)) for (const { p, rows: shape } of drops(pick.t)) {
      const hits = (d: number): boolean => shape.some(r => r.y + d >= ROWS || ((s.rows[r.y + d] ?? 0) & r.mask) !== 0);
      if (hits(0)) continue;
      let d = 0;
      while (!hits(d + 1)) d++;
      const filled = [...s.rows];
      for (const r of shape) filled[r.y + d] = (filled[r.y + d] ?? 0) | r.mask;
      const kept: number[] = [], junkRows: boolean[] = [];
      filled.forEach((r, y) => { if (r !== FULL) { kept.push(r); junkRows.push((s.junk & 1 << y) !== 0); } });
      while (kept.length < ROWS) { kept.unshift(0); junkRows.unshift(false); }
      const left = junkRows.filter(Boolean).length, moves = [...s.moves, { ...p, y: p.y + d }];
      if (left === 0 && tidy(moves.reduce((m, p) => place(m, p).board, b))) return moves;
      const id = `${kept.join()}|${pick.hold ?? ''}${String(pick.at)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const y = junkRows.indexOf(true), gap = y < 0 ? 0 : FULL & ~(kept[y] ?? 0);
      let cover = 0, gaps = 0, roof = 0, height = 0;
      kept.forEach((r, k) => {
        if (k < y && (r & gap) !== 0) cover++;
        for (let m = roof & ~r; m !== 0; m &= m - 1) gaps++;
        roof |= r;
        if (roof !== 0) height++;
      });
      next.push({ rows: kept, junk: junkRows.reduce((m, j, k) => (j ? m | 1 << k : m), 0), moves, score: left * 9 + cover * 4 + gaps * 4 + height, at: pick.at, hold: pick.hold });
    }
    layer = next.sort((x, y) => x.score - y.score).slice(0, width);
  }
  return null;
}
export function cleanSpots(b: Board, t: Type): Route[] {
  const h = holes(b), out: Route[] = [];
  for (const { p, keys } of finesse(t).values()) {
    const d = drop(b, p);
    if (holes(place(b, d).board) <= h) out.push({ p: d, keys });
  }
  return out;
}
