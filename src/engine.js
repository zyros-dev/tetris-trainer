// Pure game rules: SRS rotation, 7-bag, hold, lock delay, T-spins. No DOM.
export const W = 10, H = 20, HID = 4, ROWS = H + HID;
export const TYPES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

const BASE = {
  I: [4, [[0, 1], [1, 1], [2, 1], [3, 1]]],
  J: [3, [[0, 0], [0, 1], [1, 1], [2, 1]]],
  L: [3, [[2, 0], [0, 1], [1, 1], [2, 1]]],
  O: [2, [[0, 0], [1, 0], [0, 1], [1, 1]]],
  S: [3, [[1, 0], [2, 0], [0, 1], [1, 1]]],
  T: [3, [[1, 0], [0, 1], [1, 1], [2, 1]]],
  Z: [3, [[0, 0], [1, 0], [1, 1], [2, 1]]],
};
export const SHAPES = Object.fromEntries(TYPES.map(t => {
  const [n, cells] = BASE[t], out = [cells];
  for (let i = 1; i < 4; i++) out.push(out[i - 1].map(([x, y]) => [n - 1 - y, x]));
  return [t, out];
}));

// Kick offsets are (x right, y up), keyed by from-state then to-state.
const A = [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], B = [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]];
const C = [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], D = [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]];
const KICK = { '01': A, 10: B, 12: B, 21: A, 23: C, 32: D, 30: D, '03': C };
const E = [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], F = [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]];
const G = [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]], I = [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]];
const KICK_I = { '01': E, 10: F, 12: G, 21: I, 23: F, 32: E, 30: I, '03': G };
const KICK_180 = [[0, 0], [0, 1], [1, 0], [-1, 0]];

export const emptyBoard = () => Array.from({ length: ROWS }, () => Array(W).fill(0));
export const spawn = t => ({ t, x: t === 'O' ? 4 : 3, y: HID - 2, r: 0 });
export const cellsOf = p => SHAPES[p.t][p.r].map(([x, y]) => [p.x + x, p.y + y]);
export const fits = (b, p) => cellsOf(p).every(([x, y]) => x >= 0 && x < W && y >= 0 && y < ROWS && !b[y][x]);

export function shift(b, p, dx, dy = 0) {
  const n = { ...p, x: p.x + dx, y: p.y + dy };
  return fits(b, n) ? n : null;
}
export function rotate(b, p, d) {
  const r = (p.r + d + 4) % 4;
  if (p.t === 'O') return { ...p, kick: 0 };
  const list = d === 2 ? KICK_180 : (p.t === 'I' ? KICK_I : KICK)[`${p.r}${r}`];
  for (let i = 0; i < list.length; i++) {
    const n = { t: p.t, r, x: p.x + list[i][0], y: p.y - list[i][1] };
    if (fits(b, n)) return { ...n, kick: i };
  }
  return null;
}
export function drop(b, p) {
  let n = p, m;
  while ((m = shift(b, n, 0, 1))) n = m;
  return n;
}
export function tspin(b, p, rotatedLast) {
  if (p.t !== 'T' || !rotatedLast) return null;
  const full = (x, y) => x < 0 || x >= W || y >= ROWS || (y >= 0 && !!b[y][x]);
  const c = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([x, y]) => full(p.x + x, p.y + y));
  if (c.filter(Boolean).length < 3) return null;
  return (c[p.r] && c[(p.r + 1) % 4]) || p.kick === 4 ? 'full' : 'mini';
}
export function place(b, p) {
  const n = b.map(r => [...r]);
  for (const [x, y] of cellsOf(p)) n[y][x] = p.t;
  const cleared = [];
  n.forEach((r, y) => r.every(Boolean) && cleared.push(y));
  const kept = n.filter((_, y) => !cleared.includes(y));
  while (kept.length < ROWS) kept.unshift(Array(W).fill(0));
  return { board: kept, cleared };
}
export function holes(b) {
  let n = 0;
  for (let x = 0; x < W; x++) {
    let roof = false;
    for (let y = 0; y < ROWS; y++) if (b[y][x]) roof = true; else if (roof) n++;
  }
  return n;
}
export const isEmpty = b => b.every(r => r.every(c => !c));

export function mulberry(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(a, rnd) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const LOCK_MS = 500, LOCK_RESETS = 15;

export class Game {
  constructor({ board = emptyBoard(), queue = null, seed = (Math.random() * 2 ** 32) | 0, gravity = 1, canHold = true, onLock = () => {}, onTopOut = () => {} } = {}) {
    Object.assign(this, { board: board.map(r => [...r]), fixed: !!queue, queue: queue ? [...queue] : [], gravity, canHold, onLock, onTopOut });
    this.rnd = mulberry(seed);
    this.hold = null; this.time = 0; this.lines = 0; this.pieces = 0; this.soft = 0; this.over = false; this.cur = null;
    this.next();
  }
  fill() { while (!this.fixed && this.queue.length < 7) this.queue.push(...shuffle(TYPES, this.rnd)); }
  begin(t) {
    this.cur = spawn(t);
    Object.assign(this, { presses: 0, usedSoft: false, rotated: false, fall: 0, lockT: 0, resets: 0, low: this.cur.y, born: this.time, autoCounted: false });
    if (!fits(this.board, this.cur)) { this.over = true; this.cur = null; this.onTopOut(); }
  }
  next() {
    this.fill(); this.held = false;
    const t = this.queue.shift();
    this.fill();
    if (t) this.begin(t); else this.cur = null;
  }
  save() { return structuredClone({ board: this.board, queue: this.queue, hold: this.hold, held: this.held, type: this.cur?.t, lines: this.lines, pieces: this.pieces }); }
  load(s) { const { type, ...rest } = structuredClone(s); Object.assign(this, rest); this.over = false; if (type) this.begin(type); }

  moved(n, rot = false) {
    this.cur = n; this.rotated = rot;
    if (this.lockT > 0 && this.resets < LOCK_RESETS) { this.lockT = 0; this.resets++; }
    return true;
  }
  // auto = produced by holding a key. A held key counts as one press per piece.
  move(dx, auto = false) {
    if (!this.cur) return false;
    const n = shift(this.board, this.cur, dx);
    if (!auto) { this.presses++; this.autoCounted = true; }
    else if (n && !this.autoCounted) { this.presses++; this.autoCounted = true; }
    return n ? this.moved(n) : false;
  }
  turn(d) {
    if (!this.cur) return false;
    this.presses++;
    const n = rotate(this.board, this.cur, d);
    return n ? this.moved(n, true) : false;
  }
  swap() {
    if (!this.cur || this.held || !this.canHold) return false;
    const t = this.cur.t, h = this.hold, born = this.born;
    if (!h && this.fixed && !this.queue.length) return false;
    this.hold = t;
    if (h) this.begin(h); else this.next();
    this.born = born; this.held = true;
    return true;
  }
  hardDrop() { if (this.cur) { const n = drop(this.board, this.cur); if (n.y !== this.cur.y) this.rotated = false; this.cur = n; this.lock(); } }
  ghost() { return this.cur && drop(this.board, this.cur); }
  lock() {
    const p = this.cur, before = this.board, spin = tspin(before, p, this.rotated), h0 = holes(before);
    const { board, cleared } = place(before, p);
    const straight = !this.usedSoft && drop(before, { ...p, y: spawn(p.t).y }).y === p.y;
    this.board = board; this.lines += cleared.length; this.pieces++;
    const info = { type: p.t, piece: p, cells: cellsOf(p), before, cleared, lines: cleared.length, spin, straight, presses: this.presses, ms: this.time - this.born, newHoles: Math.max(0, holes(board) - h0), allClear: cleared.length > 0 && isEmpty(board) };
    this.next();
    this.onLock(info);
  }
  tick(ms) {
    if (!this.cur || this.over) return;
    this.time += ms;
    const g = Math.max(this.gravity, this.soft); // rows per second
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
