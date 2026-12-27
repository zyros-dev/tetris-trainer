import { ROWS, TYPES, W, at, cellsOf, drop, emptyBoard, fits, holes, place, put, shuffle } from '../engine/game';
import type { Board, Cell, Game, LockInfo, Piece, Spin, Type } from '../engine/game';
import { cleanSpots, digOut, finesse, footprint, noGaps, orders, reachable, solveAllClear, tidy, wedged } from '../engine/solver';
import type { Key, Spot } from '../engine/solver';

export type Rnd = () => number;
export type Verdict = 'more' | 'done' | { miss: string };
export interface Puzzle {
  board: Board; queue: Type[];
  answer: Piece[];
  alwaysShow?: boolean; keys?: Key[][]; pieces?: number;
  judge: (info: LockInfo, g: Game, turn: number) => Verdict;
}
const miss = (why: string): Verdict => ({ miss: why });
const int = (rnd: Rnd, lo: number, hi: number): number => lo + Math.floor(rnd() * (hi - lo + 1));
function pick<T>(a: readonly T[], rnd: Rnd): T {
  const v = a[Math.floor(rnd() * a.length)];
  if (v === undefined) throw new Error('Nothing to pick from');
  return v;
}
export type Maker = (rnd: Rnd) => Puzzle | null;
export class Feeder {
  private readonly ready: Puzzle[] = [];
  private readonly make: Maker; private readonly rnd: Rnd;
  constructor(make: Maker, rnd: Rnd = Math.random) { this.make = make; this.rnd = rnd; }
  work(ms: number, keep = 4): void {
    const end = performance.now() + ms;
    while (this.ready.length < keep && performance.now() < end) this.attempt();
  }
  take(): Puzzle {
    for (let i = 0; i < 5000 && this.ready.length === 0; i++) this.attempt();
    const p = this.ready.shift();
    if (!p) throw new Error('No puzzle found');
    return p;
  }
  private attempt(): void { const p = this.make(this.rnd); if (p) this.ready.push(p); }
}
const same = (a: Piece, b: Piece): boolean => cellsOf(a).map(String).sort().join(' ') === cellsOf(b).map(String).sort().join(' ');
const reach = (b: Board, p: Piece): Spot | undefined => reachable(b, p.t).find(s => same(s.p, p));

const WELLS = [6, 3] as const;
const rest = (g: Game): Type[][] => orders([...(g.cur ? [g.cur.t] : []), ...g.queue], g.hold);
interface Finish { board: Board; last: Piece; top: number }
function around(last: Piece, roof: Cell[], open: number[], rough: number, rnd: Rnd): Finish {
  const b = emptyBoard(), under = int(rnd, 0, 3), cells = cellsOf(last), low = Math.max(...cells.map(c => c[1]));
  const lift = ROWS - 1 - under - low, p = { ...last, y: last.y + lift }, gone = new Set(cellsOf(p).map(String));
  const ys = cellsOf(p).map(c => c[1]), top = Math.min(...ys);
  for (let y = ROWS - under; y < ROWS; y++) { const gap = int(rnd, 0, W - 1); for (let x = 0; x < W; x++) if (x !== gap) put(b, x, y, 'x'); }
  for (let y = top; y < ROWS - under; y++) for (let x = 0; x < W; x++) if (!gone.has(`${String(x)},${String(y)}`)) put(b, x, y, 'x');
  let h = int(rnd, 0, rough);
  for (let x = 0; x < W; x++) {
    h = Math.max(0, Math.min(rough, h + pick([-1, 0, 0, 0, 1], rnd)));
    if (!open.includes(x)) for (let k = 1; k <= h; k++) put(b, x, top - k, 'x');
  }
  for (const [x, y] of roof) put(b, x, y + lift, 'x');
  return { board: b, last: p, top };
}
const solves = (b: Board, p: Piece, spin: Spin): boolean => {
  const s = reach(b, p), rows = new Set(cellsOf(p).map(c => c[1])).size;
  return s !== undefined && (spin === null || s.spin === spin) && place(b, s.p).cleared.length === rows;
};
function double(rnd: Rnd): Finish | null {
  const c = int(rnd, 1, W - 2), side = pick([-1, 1], rnd);
  const roof: Cell[] = [[c + side, -1]]; if (rnd() < 0.5) roof.push([c + side, -2]);
  const f = around({ t: 'T', x: c - 1, y: -1, r: 2 }, roof, [c - 1, c, c + 1], 3, rnd);
  const far = Array.from({ length: W }, (_, x) => x).filter(x => Math.abs(x - c) > 3);
  if (far.length > 0 && rnd() < 0.7) {
    const x = pick(far, rnd), wall = x + (x > c ? 1 : -1), base = f.top - 1;
    if (wall >= 0 && wall < W) for (let y = base - 1; y <= base; y++) put(f.board, wall, y, 'x');
    for (let y = base - 4; y <= base; y++) put(f.board, x, y, y === base - 1 ? 'x' : 0);
  }
  return solves(f.board, f.last, 'full') ? f : null;
}
function triple(rnd: Rnd): Finish | null {
  const side = pick([-1, 1], rnd), c = side > 0 ? int(rnd, 1, W - 3) : int(rnd, 2, W - 2);
  const roof: Cell[] = [[c, -2], [c - side, -2], [c - side, -1]];
  const f = around({ t: 'T', x: c - 1, y: 0, r: side > 0 ? 1 : 3 }, roof, [c, c + side, c + 2 * side], 2, rnd);
  return solves(f.board, f.last, 'full') ? f : null;
}
function quad(rnd: Rnd): Finish | null {
  const x = pick(WELLS, rnd);
  const f = around({ t: 'I', x: x - 2, y: 0, r: 1 }, [], [x], 1, rnd);
  return solves(f.board, f.last, null) ? f : null;
}
function socket(types: readonly Type[], rnd: Rnd): Finish | null {
  const t = pick(types, rnd), p: Piece = { t, x: int(rnd, 0, W - 3), y: 5, r: int(rnd, 0, 3) };
  if (!fits(emptyBoard(), p)) return null;
  const cols = [...new Set(cellsOf(p).map(c => c[0]))], f = around(p, [], [...cols, pick([-1, 1], rnd) + pick(cols, rnd)], 2, rnd);
  if (rnd() < 0.6) { const c = pick(cols, rnd), y = f.top - 1; if (at(f.board, c - 1, y) !== 0 || at(f.board, c + 1, y) !== 0) put(f.board, c, y, 'x'); }
  return wedged(f.board, f.last) && solves(f.board, f.last, null) ? f : null;
}

interface Build { finish: (rnd: Rnd) => Finish | null; before: number; spin: Spin; wrong: string; blocked: string }
export function build({ finish, before, spin, wrong, blocked }: Build, rnd: Rnd): Puzzle | null {
  const f = finish(rnd);
  if (!f) return null;
  const { last } = f, answer: Piece[] = [last], used = new Set<Type>([last.t]), rows = new Set(cellsOf(last).map(c => c[1])).size;
  let board = f.board;
  for (let i = 0; i < before; i++) {
    const options: Piece[] = [];
    for (const t of TYPES) if (!used.has(t)) for (let r = 0; r < (t === 'O' ? 1 : 4); r++) for (let x = -2; x < W; x++) for (let y = f.top - 4; y < f.top + rows; y++) {
      const p: Piece = { t, x, y, r };
      if (cellsOf(p).every(([cx, cy]) => at(board, cx, cy) !== 0 && cy < f.top + rows && (at(board, cx, cy - 1) === 0 || cellsOf(p).some(c => c[0] === cx && c[1] === cy - 1)))) options.push(p);
    }
    const found = shuffle(options, rnd).slice(0, 12).find(p => {
      const without = board.map(row => [...row]);
      for (const [x, y] of cellsOf(p)) put(without, x, y, 0);
      if (!reach(without, p) || (i === 0 && solves(without, last, spin))) return false;
      board = without;
      return true;
    });
    if (!found) return null;
    used.add(found.t); answer.unshift(found);
  }
  const ready = (b: Board): boolean => reachable(b, last.t).some(s => (spin === null || s.spin === spin) && place(b, s.p).cleared.length === rows);
  return {
    board, queue: answer.map(p => p.t), answer,
    judge: (info, g, turn) => {
      if (turn < before && info.type === last.t) return miss(`Save the ${last.t} for last`);
      if (turn < before) return turn < before - 1 || ready(g.board) ? 'more' : miss(blocked);
      return info.lines === rows && (spin === null || info.spin === spin) ? 'done' : miss(wrong);
    },
  };
}
export const doubles = (before: number) => (rnd: Rnd): Puzzle | null => build({ finish: double, before, spin: 'full', wrong: 'Turn the T under the roof', blocked: 'That doesn\'t make a T-shaped hole' }, rnd);
export const triples = (before: number) => (rnd: Rnd): Puzzle | null => build({ finish: triple, before, spin: 'full', wrong: 'Turn the T so it drops in', blocked: 'That blocks the T' }, rnd);
export const quads = (rnd: Rnd): Puzzle | null => build({ finish: quad, before: 3, spin: null, wrong: 'Clear all four rows with the long piece', blocked: 'The four rows aren\'t full yet' }, rnd);
export const spins = (types: readonly Type[]) => (rnd: Rnd): Puzzle | null => build({ finish: r => socket(types, r), before: 0, spin: null, wrong: 'Lower it, then turn it in', blocked: '' }, rnd);
export const tucks = (rnd: Rnd): Puzzle | null => {
  const b = emptyBoard();
  const tops: number[] = [], well = pick([0, W - 1], rnd);
  let h = int(rnd, 1, 4);
  for (let x = 0; x < W; x++) { h = Math.max(1, Math.min(6, h + pick([-2, -1, 0, 0, 0, 1, 2], rnd))); tops.push(x === well ? 0 : h); for (let k = 1; k <= (tops[x] ?? 0); k++) put(b, x, ROWS - k, 'x'); }
  const c = int(rnd, 0, W - 1), side = pick([-1, 1], rnd), wall = tops[c - side], ground = tops[c];
  if (wall === undefined || ground === undefined || wall - ground < 2) return null;
  put(b, c, ROWS - wall, 'x');
  const t = pick(TYPES, rnd), found = reachable(b, t).find(s => holes(place(b, s.p).board) === 0 && !wedged(b, s.p));
  if (!found) return null;
  return { board: b, queue: [t], answer: [found.p], judge: (_, g) => (holes(g.board) === 0 ? 'done' : miss('Lower it, then slide it under')) };
};

const turns = (k: Key): boolean => k === 'cw' || k === 'ccw';
export type Kind = 'slide' | 'turn' | 'bounce' | 'any';
export function kindOf(keys: readonly Key[]): Exclude<Kind, 'any'> {
  const held = keys.findIndex(k => k === 'holdLeft' || k === 'holdRight');
  if (held >= 0 && keys[held + 1] === (keys[held] === 'holdLeft' ? 'right' : 'left')) return 'bounce';
  return keys.some(turns) ? 'turn' : 'slide';
}
function pressed(info: LockInfo, goal: Piece, keys: readonly Key[]): Verdict {
  const extra = info.presses - keys.length;
  if (footprint(info.piece) !== footprint(goal)) return miss('Aim for the outline');
  return extra > 0 ? miss(`${String(extra)} extra press${extra > 1 ? 'es' : ''}`) : 'more';
}
export const presses = (types: readonly Type[], kind: Kind, count: number) => (rnd: Rnd): Puzzle | null => {
  const routes = types.flatMap(t => [...finesse(t).values()]).filter(r => r.keys.length > 0 && (kind === 'any' || kindOf(r.keys) === kind));
  const chosen = shuffle(routes, rnd).slice(0, count), answer = chosen.map(r => drop(emptyBoard(), r.p));
  return {
    board: emptyBoard(), queue: chosen.map(r => r.p.t), answer, alwaysShow: true, keys: chosen.map(r => r.keys),
    judge: (info, g, turn) => {
      const goal = answer[turn], v = goal ? pressed(info, goal, chosen[turn]?.keys ?? []) : 'more';
      g.board = emptyBoard();
      return v === 'more' && turn === answer.length - 1 ? 'done' : v;
    },
  };
};
export const pressStack = (count: number) => (rnd: Rnd): Puzzle | null => {
  const p = stacking(count, false)(rnd);
  if (!p) return null;
  const keys = p.answer.map(a => finesse(a.t).get(footprint(a))?.keys ?? []);
  return {
    ...p, keys, alwaysShow: true,
    judge: (info, _, turn) => {
      const goal = p.answer[turn], v = goal ? pressed(info, goal, keys[turn] ?? []) : 'more';
      return v === 'more' && turn === count - 1 ? 'done' : v;
    },
  };
};
export const stacking = (count: number, tricky: boolean, strict = false) => (rnd: Rnd): Puzzle | null => {
  const b = emptyBoard(), well = pick(WELLS, rnd), open = strict ? well : -1;
  let h = int(rnd, 2, 4);
  for (let x = 0; x < W; x++) {
    h = Math.max(1, Math.min(6, h + pick([-2, -1, -1, 0, 0, 0, 1, 1, 2], rnd)));
    for (let k = 1; k <= (x === well ? 0 : h); k++) put(b, x, ROWS - k, 'x');
  }
  const queue = shuffle(TYPES, rnd).slice(0, count), [first, ...later] = queue;
  if (first === undefined) return null;
  const starts = cleanSpots(b, first), good = starts.filter(s => noGaps(place(b, s.p).board, later, open) !== null);
  const share = good.length / Math.max(1, starts.length), answer = noGaps(b, queue, open);
  if (!answer || (tricky ? starts.length < 3 || share > 0.4 : share < 0.6)) return null;
  return {
    board: b, queue, answer,
    judge: (info, g, turn) => {
      if (info.newHoles > 0) return miss('That covers a gap');
      if (info.cells.some(c => c[0] === open)) return miss('Keep the open column clear');
      if (turn === queue.length - 1) return 'done';
      return rest(g).some(o => noGaps(g.board, o, open)) ? 'more' : miss('A later piece won\'t fit now');
    },
  };
};
export const digging = (rows: number, moves: boolean, most: number) => (rnd: Rnd): Puzzle | null => {
  const b = emptyBoard();
  let gap = int(rnd, 0, W - 1);
  for (let y = ROWS - 1; y >= ROWS - rows; y--) {
    for (let x = 0; x < W; x++) if (x !== gap) put(b, x, y, 'x');
    if (moves) gap = (gap + int(rnd, 1, W - 1)) % W;
  }
  for (const t of shuffle(TYPES, rnd).slice(0, moves ? 1 : 2)) {
    const p = pick(cleanSpots(b, t).length > 0 ? cleanSpots(b, t) : [...finesse(t).values()], rnd).p, d = place(b, drop(b, p));
    if (d.cleared.length > 0) return null;
    d.board.forEach((r, y) => { b[y] = r; });
  }
  const queue = [...shuffle(TYPES, rnd), ...shuffle(TYPES, rnd)], answer = digOut(b, queue.slice(0, most));
  if (!answer || answer.length < 2) return null;
  const allowed = answer.length + 1;
  return {
    board: b, queue: queue.slice(0, allowed), answer, pieces: allowed,
    judge: (_, g, turn) => {
      const dug = !g.board.some(r => r.includes('x')), left = holes(g.board);
      if (dug && tidy(g.board)) return 'done';
      if (turn < allowed - 1) return 'more';
      return miss(!dug ? 'Out of pieces' : left > 0 ? `You left ${String(left)} covered ${left === 1 ? 'gap' : 'gaps'} behind` : 'You left more than one deep well');
    },
  };
};
export const allClears = (count: number) => (rnd: Rnd): Puzzle | null => {
  const b = emptyBoard(), left = int(rnd, 0, W - count);
  for (let y = ROWS - 4; y < ROWS; y++) for (let x = 0; x < W; x++) if (x < left || x >= left + count) put(b, x, y, 'x');
  const queue = shuffle(TYPES, rnd).slice(0, count), answer = solveAllClear(b, queue, 4);
  if (!answer) return null;
  return {
    board: b, queue, answer: answer.map(s => s.p),
    judge: (info, g, turn) => {
      if (info.allClear && turn === count - 1) return 'done';
      const rows = g.board.filter(r => r.some(Boolean)).length;
      return turn < count - 1 && rest(g).some(o => solveAllClear(g.board, o, rows)) ? 'more' : miss('That leaves a gap you can\'t fill');
    },
  };
};
const open = (b: Board, x: number, above: number): boolean => { for (let y = 0; y < above; y++) if (at(b, x, y) !== 0) return false; return true; };
const equal = (a: Board, b: Board): boolean => a.every((r, y) => r.every((c, x) => (c === 0) === (at(b, x, y) === 0)));
interface Step { board: Board; piece: Piece }
function slotUnder(b: Board, rnd: Rnd): Step | null {
  const spots: Step[] = [];
  for (let y = 4; y <= ROWS; y++) for (let c = 1; c < W - 1; c++) for (const side of [-1, 1]) {
    if (at(b, c + side, y - 1) === 0 || !open(b, c, y) || !open(b, c - side, y)) continue;
    const row = (gaps: number[]): Board[number] => Array.from({ length: W }, (_, x) => (gaps.includes(x) ? 0 : 'x'));
    spots.push({ board: [...b.slice(2, y), row([c - 1, c, c + 1]), row([c]), ...b.slice(y)].map(r => [...r]), piece: { t: 'T', x: c - 1, y: y - 3, r: 2 } });
  }
  return shuffle(spots, rnd).find(s => solves(s.board, s.piece, 'full') && equal(place(s.board, s.piece).board, b)) ?? null;
}
function shaftUnder(b: Board, keep: Piece, rnd: Rnd): Step | null {
  const spots: Step[] = [];
  for (let y = 5; y <= ROWS; y++) for (let c = 1; c < W - 1; c++) for (const side of [-1, 1]) {
    if (at(b, c, y - 1) !== 0 || !open(b, c + side, y) || !open(b, c, y - 2) || (y < ROWS && at(b, c - side, y) === 0)) continue;
    const later = b.map(r => [...r]);
    for (const [x, h] of [[c, y - 2], [c - side, y - 2], [c - side, y - 1]] as const) put(later, x, h, 'x');
    if (cellsOf(keep).some(([x, h]) => at(later, x, h) !== 0) || !solves(later, keep, 'full')) continue;
    const row = (gaps: number[]): Board[number] => Array.from({ length: W }, (_, x) => (gaps.includes(x) ? 0 : 'x'));
    spots.push({ board: [...later.slice(3, y), row([c]), row([c, c + side]), row([c]), ...later.slice(y)].map(r => [...r]), piece: { t: 'T', x: c - 1, y: y - 3, r: side > 0 ? 1 : 3 } });
  }
  return shuffle(spots, rnd).find(s => solves(s.board, s.piece, 'full')) ?? null;
}
function carve(b: Board, types: readonly Type[], next: Piece | null, rnd: Rnd): Step | null {
  const top = b.findIndex(r => r.some(c => c !== 0)), options: Piece[] = [];
  for (const t of types) for (let r = 0; r < (t === 'O' ? 1 : 4); r++) for (let x = -2; x < W; x++) for (let y = top - 1; y < Math.min(ROWS, top + 6); y++) {
    const p: Piece = { t, x, y, r }, cells = cellsOf(p);
    if (cells.every(([cx, cy]) => at(b, cx, cy) !== 0 && (at(b, cx, cy - 1) === 0 || cells.some(c => c[0] === cx && c[1] === cy - 1)))) options.push(p);
  }
  for (const p of shuffle(options, rnd).slice(0, 14)) {
    const without = b.map(r => [...r]);
    for (const [x, y] of cellsOf(p)) put(without, x, y, 0);
    if (reach(without, p) && place(without, p).cleared.length === 0 && (next === null || !solves(without, next, 'full'))) return { board: without, piece: p };
  }
  return null;
}
export const chain = (pattern: readonly ('double' | 'triple' | 'piece')[]) => (rnd: Rnd): Puzzle | null => {
  const f = double(rnd);
  if (!f) return null;
  let { board } = f, next: Piece = f.last;
  const answer: Piece[] = [f.last], lines: number[] = [2], left: Type[] = TYPES.filter(t => t !== 'T');
  for (const kind of [...pattern].reverse().slice(1)) {
    const s: Step | null = kind === 'piece' ? carve(board, left, next, rnd) : kind === 'double' ? slotUnder(board, rnd) : shaftUnder(board, next, rnd);
    if (!s) return null;
    ({ board } = s); next = s.piece; answer.unshift(s.piece); lines.unshift(kind === 'piece' ? 0 : kind === 'double' ? 2 : 3);
    if (kind === 'piece') left.splice(left.indexOf(s.piece.t), 1);
  }
  if (board.slice(0, ROWS - 14).some(r => r.some(c => c !== 0))) return null;
  const wanted = lines.filter(n => n > 0);
  let done = 0;
  return {
    board, queue: answer.map(p => p.t), answer,
    judge: (info, _, turn) => {
      if (turn === 0) done = 0;
      if (info.type !== 'T') return info.lines > 0 ? miss('Only clear rows with a T-spin') : turn === answer.length - 1 ? miss('Finish with a T-spin') : 'more';
      const want = wanted[done++];
      if (info.spin !== 'full' || info.lines !== want) return miss(want === 3 ? 'Turn the T so it drops in' : 'Turn the T under the roof');
      return done === wanted.length ? 'done' : 'more';
    },
  };
};
export const fours = (rounds: number, pieces: number) => (rnd: Rnd): Puzzle | null => {
  const well = pick(WELLS, rnd), full = emptyBoard(), left: Type[] = TYPES.filter(t => t !== 'I'), setup: Piece[] = [];
  for (let y = ROWS - rounds * 4; y < ROWS; y++) for (let x = 0; x < W; x++) if (x !== well) put(full, x, y, 'x');
  let board = full;
  for (let i = 0; i < pieces; i++) {
    const s = carve(board, left, null, rnd);
    if (!s) return null;
    ({ board } = s); setup.unshift(s.piece); left.splice(left.indexOf(s.piece.t), 1);
  }
  const answer: Piece[] = [];
  let now = board, cleared = 0;
  const long = (): boolean => {
    const p = drop(now, { t: 'I', x: well - 2, y: 2, r: 1 }), d = place(now, p);
    if (d.cleared.length !== 4) return false;
    now = d.board; cleared++; answer.push(p);
    return true;
  };
  setup.forEach((s, i) => {
    const p = { ...s, y: s.y + cleared * 4 };
    answer.push(p); now = place(now, p).board;
    if (i < pieces - 1 && cleared < rounds - 1 && rnd() < 0.7) long();
  });
  while (cleared < rounds) if (!long()) return null;
  return {
    board, queue: answer.map(p => p.t), answer,
    judge: (info, _, turn) => {
      if (info.type === 'I') return info.lines !== 4 ? miss('Four rows aren\'t ready for the long piece') : turn === answer.length - 1 ? 'done' : 'more';
      if (info.lines > 0 || info.cells.some(c => c[0] === well)) return miss('Keep the open column clear');
      return info.newHoles > 0 ? miss('That covers a gap') : turn === answer.length - 1 ? miss('Finish with the long piece') : 'more';
    },
  };
};
export function rubble(rows: number, rnd: Rnd): Board {
  const b = emptyBoard();
  let gap = int(rnd, 0, W - 1);
  for (let y = ROWS - 1; y >= ROWS - rows; y--) { for (let x = 0; x < W; x++) if (x !== gap) put(b, x, y, 'x'); gap = (gap + int(rnd, 1, W - 1)) % W; }
  return b;
}
