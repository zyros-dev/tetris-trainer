export const W = 10, H = 20, HID = 4, ROWS = H + HID;
export type Type = 'I' | 'J' | 'L' | 'O' | 'S' | 'T' | 'Z';
export type Square = Type | 'x' | 0;
export type Board = Square[][];
export type Cell = [x: number, y: number];
export interface Piece { t: Type; x: number; y: number; r: number; kick?: number }
export type Spin = 'full' | 'mini' | null;
export interface LockInfo {
  type: Type; piece: Piece; cells: Cell[]; before: Board; cleared: number[]; lines: number; spin: Spin;
  straight: boolean; stuck: boolean;
  presses: number; ms: number; newHoles: number; allClear: boolean;
}
export const TYPES: Type[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

const BASE: Record<Type, [number, Cell[]]> = {
  I: [4, [[0, 1], [1, 1], [2, 1], [3, 1]]],
  J: [3, [[0, 0], [0, 1], [1, 1], [2, 1]]],
  L: [3, [[2, 0], [0, 1], [1, 1], [2, 1]]],
  O: [2, [[0, 0], [1, 0], [0, 1], [1, 1]]],
  S: [3, [[1, 0], [2, 0], [0, 1], [1, 1]]],
  T: [3, [[1, 0], [0, 1], [1, 1], [2, 1]]],
  Z: [3, [[0, 0], [1, 0], [1, 1], [2, 1]]],
};
export const SHAPES: Record<Type, Cell[][]> = Object.fromEntries(TYPES.map(t => {
  const [n, cells] = BASE[t], out: Cell[][] = [cells];
  for (let i = 1; i < 4; i++) out.push((out[i - 1] ?? []).map(([x, y]): Cell => [n - 1 - y, x]));
  return [t, out];
})) as Record<Type, Cell[][]>;

const A: Kicks = [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], B: Kicks = [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]];
const C: Kicks = [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], D: Kicks = [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]];
type Kicks = [right: number, up: number][];
const KICK: Record<string, Kicks> = { '01': A, 10: B, 12: B, 21: A, 23: C, 32: D, 30: D, '03': C };
const KICK_I: Record<string, Kicks> = {
  '01': [[0, 0], [1, 0], [-2, 0], [-2, -1], [1, 2]], 10: [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  12: [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]], 21: [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  23: [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], 32: [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  30: [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]], '03': [[0, 0], [-1, 0], [2, 0], [2, -1], [-1, 2]],
  '02': [[0, 0], [0, 1]], 13: [[0, 0], [1, 0]], 20: [[0, 0], [0, -1]], 31: [[0, 0], [-1, 0]],
};
const KICK_180: Record<string, Kicks> = {
  '02': [[0, 0], [0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]], 13: [[0, 0], [1, 0], [1, 2], [1, 1], [0, 2], [0, 1]],
  20: [[0, 0], [0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]], 31: [[0, 0], [-1, 0], [-1, 2], [-1, 1], [0, 2], [0, 1]],
};

export const emptyBoard = (): Board => Array.from({ length: ROWS }, () => Array<Square>(W).fill(0));
export const at = (b: Board, x: number, y: number): Square => b[y]?.[x] ?? 0;
export function put(b: Board, x: number, y: number, v: Square): void { const row = b[y]; if (row) row[x] = v; }
export const spawn = (t: Type): Piece => ({ t, x: t === 'O' ? 4 : 3, y: HID - 2, r: 0 });
export const cellsOf = (p: Piece): Cell[] => (SHAPES[p.t][p.r] ?? []).map(([x, y]): Cell => [p.x + x, p.y + y]);
export const fits = (b: Board, p: Piece): boolean => cellsOf(p).every(([x, y]) => x >= 0 && x < W && y >= 0 && y < ROWS && at(b, x, y) === 0);

export function shift(b: Board, p: Piece, dx: number, dy = 0): Piece | null {
  const n = { ...p, x: p.x + dx, y: p.y + dy };
  return fits(b, n) ? n : null;
}
export function rotate(b: Board, p: Piece, d: number): Piece | null {
  const r = (p.r + d + 4) % 4;
  if (p.t === 'O') return { ...p, kick: 0 };
  const half = d === 2 || d === -2, list = (p.t === 'I' ? KICK_I : half ? KICK_180 : KICK)[`${String(p.r)}${String(r)}`] ?? [];
  for (const [kick, [right, up]] of list.entries()) {
    const n: Piece = { t: p.t, r, x: p.x + right, y: p.y - up, kick: half ? 0 : kick };
    if (fits(b, n)) return n;
  }
  return null;
}
export function drop(b: Board, p: Piece): Piece {
  let n = p, m: Piece | null;
  while ((m = shift(b, n, 0, 1))) n = m;
  return n;
}
export function tspin(b: Board, p: Piece, rotatedLast: boolean): Spin {
  if (p.t !== 'T' || !rotatedLast) return null;
  const full = (x: number, y: number): boolean => x < 0 || x >= W || y >= ROWS || at(b, x, y) !== 0;
  const corners: Cell[] = [[0, 0], [2, 0], [2, 2], [0, 2]], c = corners.map(([x, y]) => full(p.x + x, p.y + y));
  if (c.filter(Boolean).length < 3) return null;
  return (c[p.r] === true && c[(p.r + 1) % 4] === true) || p.kick === 4 ? 'full' : 'mini';
}
export function place(b: Board, p: Piece): { board: Board; cleared: number[] } {
  const n = b.map(r => [...r]);
  for (const [x, y] of cellsOf(p)) put(n, x, y, p.t);
  const cleared: number[] = [];
  n.forEach((r, y) => { if (r.every(Boolean)) cleared.push(y); });
  const kept = n.filter((_, y) => !cleared.includes(y));
  while (kept.length < ROWS) kept.unshift(Array<Square>(W).fill(0));
  return { board: kept, cleared };
}
export function holes(b: Board): number {
  let n = 0;
  for (let x = 0; x < W; x++) {
    let roof = false;
    for (let y = 0; y < ROWS; y++) if (at(b, x, y) !== 0) roof = true; else if (roof) n++;
  }
  return n;
}
export const isEmpty = (b: Board): boolean => b.every(r => r.every(c => c === 0));

export function mulberry(seed: number): () => number {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(a: readonly T[], rnd: () => number): T[] {
  const rest = [...a], out: T[] = [];
  while (rest.length > 0) out.push(...rest.splice(Math.floor(rnd() * rest.length), 1));
  return out;
}

const LOCK_MS = 500, LOCK_RESETS = 15;

export interface GameOptions {
  board?: Board; queue?: Type[] | null; seed?: number;
  gravity?: number;
  canHold?: boolean; onLock?: (info: LockInfo) => void; onTopOut?: () => void;
}
export interface Snapshot { board: Board; queue: Type[]; hold: Type | null; held: boolean; type: Type | null; lines: number; pieces: number }

const noop = (): void => undefined;

export class Game {
  board: Board; queue: Type[]; gravity: number; canHold: boolean;
  onLock: (info: LockInfo) => void; onTopOut: () => void;
  cur: Piece | null = null; hold: Type | null = null; held = false;
  time = 0; lines = 0; pieces = 0; over = false;
  soft = 0;
  presses = 0; born = 0;
  private readonly fixed: boolean; private readonly rnd: () => number;
  private usedSoft = false; private rotated = false; private autoCounted = false;
  private fall = 0; private lockT = 0; private resets = 0; private low = 0;

  constructor({ board = emptyBoard(), queue = null, seed = (Math.random() * 2 ** 32) | 0, gravity = 1, canHold = true, onLock = noop, onTopOut = noop }: GameOptions = {}) {
    this.board = board.map(r => [...r]); this.fixed = queue !== null; this.queue = queue ? [...queue] : [];
    this.gravity = gravity; this.canHold = canHold; this.onLock = onLock; this.onTopOut = onTopOut;
    this.rnd = mulberry(seed);
    this.next();
  }
  private fill(): void { while (!this.fixed && this.queue.length < 7) this.queue.push(...shuffle(TYPES, this.rnd)); }
  begin(t: Type): void {
    this.cur = spawn(t);
    this.presses = this.fall = this.lockT = this.resets = 0; this.usedSoft = this.rotated = this.autoCounted = false;
    this.low = this.cur.y; this.born = this.time;
    if (!fits(this.board, this.cur)) { this.over = true; this.cur = null; this.onTopOut(); }
  }
  next(): void {
    this.fill(); this.held = false;
    let t = this.queue.shift();
    if (t === undefined && this.fixed && this.hold) { t = this.hold; this.hold = null; }
    this.fill();
    if (t) this.begin(t); else this.cur = null;
  }
  save(): Snapshot { return structuredClone({ board: this.board, queue: this.queue, hold: this.hold, held: this.held, type: this.cur?.t ?? null, lines: this.lines, pieces: this.pieces }); }
  load(s: Snapshot): void {
    const c = structuredClone(s);
    this.board = c.board; this.queue = c.queue; this.hold = c.hold; this.held = c.held; this.lines = c.lines; this.pieces = c.pieces; this.over = false;
    if (c.type) this.begin(c.type);
  }

  private moved(n: Piece, rot = false): true {
    this.cur = n; this.rotated = rot;
    if (this.lockT > 0 && this.resets < LOCK_RESETS) { this.lockT = 0; this.resets++; }
    return true;
  }
  move(dx: number, auto = false): boolean {
    if (!this.cur) return false;
    const n = shift(this.board, this.cur, dx);
    if (!auto) { this.presses++; this.autoCounted = true; }
    else if (n && !this.autoCounted) { this.presses++; this.autoCounted = true; }
    return n ? this.moved(n) : false;
  }
  turn(d: number): boolean {
    if (!this.cur) return false;
    this.presses++;
    const n = rotate(this.board, this.cur, d);
    return n ? this.moved(n, true) : false;
  }
  swap(): boolean {
    if (!this.cur || this.held || !this.canHold) return false;
    const t = this.cur.t, h = this.hold, born = this.born;
    if (!h && this.fixed && this.queue.length === 0) return false;
    this.hold = t;
    if (h) this.begin(h); else this.next();
    this.born = born; this.held = true;
    return true;
  }
  hardDrop(): void { if (this.cur) { const n = drop(this.board, this.cur); if (n.y !== this.cur.y) this.rotated = false; this.cur = n; this.lock(); } }
  ghost(): Piece | null { return this.cur && drop(this.board, this.cur); }
  lock(): void {
    const p = this.cur;
    if (!p) return;
    const before = this.board, spin = tspin(before, p, this.rotated), h0 = holes(before);
    const { board, cleared } = place(before, p);
    const stuck = this.rotated && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx = 0, dy = 0]) => !shift(before, p, dx, dy));
    const straight = !this.usedSoft && drop(before, { ...p, y: spawn(p.t).y }).y === p.y;
    this.board = board; this.lines += cleared.length; this.pieces++;
    const info: LockInfo = { type: p.t, piece: p, cells: cellsOf(p), before, cleared, lines: cleared.length, spin, straight, stuck, presses: this.presses, ms: this.time - this.born, newHoles: Math.max(0, holes(board) - h0), allClear: cleared.length > 0 && isEmpty(board) };
    this.next();
    this.onLock(info);
  }
  tick(ms: number): void {
    if (!this.cur || this.over) return;
    this.time += ms;
    const g = Math.max(this.gravity, this.soft);
    this.fall += g * ms / 1000;
    while (this.fall >= 1) {
      const n = shift(this.board, this.cur, 0, 1);
      if (!n) { this.fall = 0; break; }
      this.cur = n; this.rotated = false; this.fall--;
      if (this.soft) this.usedSoft = true;
      if (n.y > this.low) { this.low = n.y; this.lockT = 0; this.resets = 0; }
    }
    if (this.gravity > 0 && !shift(this.board, this.cur, 0, 1)) { this.lockT += ms; if (this.lockT >= LOCK_MS) this.lock(); }
    else this.lockT = 0;
  }
}
