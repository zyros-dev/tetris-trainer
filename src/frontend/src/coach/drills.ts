// Each drill runs its own small game. Level 0 has no clock; later levels add one.
import { Game, TYPES, W, ROWS, emptyBoard, cellsOf, drop, place, shuffle } from '../engine/game';
import type { Board, Cell, GameOptions, LockInfo, Snapshot, Type } from '../engine/game';
import { finesse, footprint, reachable, tspinDoubles, solveAllClear, cleanSpots } from '../engine/solver';
import type { Key, Spot } from '../engine/solver';

export const MAX_LEVEL = 3;
export type Skill = 'finesse' | 'clean' | 'pace' | 'tspin' | 'allclear';
interface SkillSpec { name: string; short: string; tip: string; /** Successes in a row, per level. */ need: number[]; /** Milliseconds per attempt, null for no clock. */ limit: (number | null)[] }
export const SKILLS: Record<Skill, SkillSpec> = {
  finesse: { name: 'Fewer key presses', short: 'Key presses', tip: 'Land on the outline with as few presses as you can.', need: [5, 8, 10], limit: [null, 2500, 1300] },
  clean: { name: 'Stack without gaps', short: 'Clean stacking', tip: 'Fill the surface. Never cover an empty square.', need: [8, 12, 16], limit: [null, 3000, 1500] },
  pace: { name: 'Keep a steady pace', short: 'Pace', tip: 'Drop before the bar runs out. Look at the next piece, not this one.', need: [8, 12, 16], limit: [1, 1, 1] },
  tspin: { name: 'T-spin double', short: 'T-spins', tip: 'Drop the T beside the roof, then turn it underneath.', need: [3, 4, 5], limit: [null, 15000, 6000] },
  allclear: { name: 'Finish an all clear', short: 'All clears', tip: 'Use every piece to empty the board.', need: [2, 3, 3], limit: [null, 60000, 30000] },
};
type Rnd = () => number;
export interface Puzzle { board: Board; queue: Type[]; height?: number; keys?: Key[]; target?: Cell[]; print?: string }
export interface DrillEvents { hit(info: LockInfo): void; miss(why: string): void; pass(): void }
const pick = <T>(a: readonly T[], rnd: Rnd): T => a[Math.floor(rnd() * a.length)];

export function tspinPuzzle(build: boolean, rnd: Rnd = Math.random): Puzzle {
  for (let tries = 0; tries < 200; tries++) {
    const b = emptyBoard(), c = 2 + Math.floor(rnd() * 6), side = rnd() < 0.5 ? -1 : 1, F = 'x' as const;
    for (let x = 0; x < W; x++) {
      if (x !== c) b[ROWS - 1][x] = F;
      if (Math.abs(x - c) > 1) b[ROWS - 2][x] = F;
    }
    const far = side < 0 ? (x: number) => x < c - 1 : (x: number) => x > c + 1;
    for (let x = 0; x < W; x++) if (!build && (far(x) || x === c + side)) b[ROWS - 3][x] = F;
    if (!build) { if (tspinDoubles(b).length) return { board: b, queue: ['T'] }; continue; }
    const t = pick<Type>(['J', 'L', 'S', 'Z', 'I'], rnd);
    if (!tspinDoubles(b).length && reachable(b, t).some(s => tspinDoubles(place(b, s.p).board).length)) return { board: b, queue: [t, 'T'] };
  }
  return tspinPuzzle(false, rnd);
}
export function allClearPuzzle(count: number, rnd: Rnd = Math.random): Puzzle {
  const width = count, height = 4;
  for (let tries = 0; tries < 60; tries++) {
    const b = emptyBoard(), left = Math.floor(rnd() * (W - width + 1));
    for (let y = ROWS - height; y < ROWS; y++) for (let x = 0; x < W; x++) if (x < left || x >= left + width) b[y][x] = 'x';
    const queue = shuffle(TYPES, rnd).slice(0, count);
    if (solveAllClear(b, queue, height)) return { board: b, queue, height };
  }
  const b = emptyBoard();
  for (let y = ROWS - 4; y < ROWS; y++) for (let x = count; x < W; x++) b[y][x] = 'x';
  return { board: b, queue: Array<Type>(count).fill('I'), height };
}

export class Drill {
  game!: Game; puzzle!: Puzzle; solution: Spot | null = null; target: Cell[] | null = null;
  need: number; limit: number | null; targetPps: number; streak = 0; misses = 0; totalMisses = 0; hint: boolean; done = false;
  private start = 0; private doneRows = 0; private undo!: Snapshot;
  constructor(readonly skill: Skill, readonly level: number, pps: number, private cb: DrillEvents, private rnd: Rnd = Math.random) {
    const s = SKILLS[skill];
    this.need = s.need[level]; this.limit = s.limit[level]; this.hint = level === 0;
    this.targetPps = Math.min(5, Math.max(0.6, pps * (1.1 + level * 0.1)));
    if (skill === 'pace') this.limit = 1000 / this.targetPps;
    this.fresh();
  }
  private make(opts: GameOptions) { this.game = new Game({ gravity: 0, ...opts, onLock: i => this.judge(i), onTopOut: () => this.fresh() }); this.start = 0; }
  private fresh() {
    const { skill } = this;
    if (skill === 'finesse') this.puzzle = this.finesseTarget();
    if (skill === 'tspin') this.puzzle = tspinPuzzle(this.level > 0, this.rnd);
    if (skill === 'allclear') this.puzzle = allClearPuzzle(this.level === 0 ? 3 : 4, this.rnd);
    if (skill === 'clean' || skill === 'pace') {
      // S and Z cannot start flat, so they never come first.
      const first = shuffle(TYPES, this.rnd);
      while ('SZO'.includes(first[0])) first.push(first.shift()!);
      this.make({});
      this.game.queue = [...first.slice(1), ...shuffle(TYPES, this.rnd)];
      this.game.begin(first[0]);
      this.undo = this.game.save();
    } else this.again();
  }
  private again() { const { board, queue } = this.puzzle; this.make({ board, queue, canHold: false }); this.solution = null; this.showHint(); }
  private finesseTarget(): Puzzle {
    const t = pick(TYPES, this.rnd), all = [...finesse(t).values()].filter(o => o.keys.length);
    const o = pick(all, this.rnd);
    return { board: emptyBoard(), queue: [t], keys: o.keys, target: cellsOf(drop(emptyBoard(), o.p)), print: footprint(o.p) };
  }
  showHint() {
    this.target = null;
    const g = this.game;
    if (this.skill === 'finesse') this.target = this.puzzle.target ?? null;
    else if (!this.hint || !g.cur) return;
    else if (this.skill === 'tspin') {
      const t = g.cur.t, best = t === 'T' ? tspinDoubles(g.board)[0] : reachable(g.board, t).find(s => tspinDoubles(place(g.board, s.p).board).length);
      this.solution = best || null; this.target = best ? cellsOf(best.p) : null;
    } else if (this.skill === 'allclear') {
      const sol = solveAllClear(g.board, [g.cur.t, ...g.queue], 4 - this.doneRows);
      this.solution = sol?.[0] || null; this.target = sol?.[0] ? cellsOf(sol[0].p) : null;
    } else if (this.skill === 'clean') {
      const s = cleanSpots(g.board, g.cur.t).sort((a, b) => b.p.y - a.p.y)[0];
      this.target = s ? cellsOf(s.p) : null;
    }
  }
  get elapsed() { return this.game.time - this.start; }
  // Fraction of the clock left, or null when there is no clock.
  get clock() { return this.limit ? Math.max(0, 1 - this.elapsed / this.limit) : null; }
  private hit(info: LockInfo) {
    this.streak++; this.misses = 0;
    if (this.streak >= 2 && this.skill !== 'finesse') this.hint = false;
    this.cb.hit(info);
    if (this.streak >= this.need) { this.done = true; this.cb.pass(); }
  }
  private miss(why: string) { this.streak = 0; this.misses++; this.totalMisses++; if (this.misses >= 2) this.hint = true; this.cb.miss(why); }
  private judge(info: LockInfo) {
    if (this.done) return;
    const slow = this.limit && this.elapsed > this.limit;
    if (this.skill === 'finesse') {
      const right = footprint(info.piece) === this.puzzle.print;
      const extra = info.presses - this.puzzle.keys!.length;
      if (!right) this.miss('Aim for the outline'); else if (extra > 0) this.miss(`${extra} extra press${extra > 1 ? 'es' : ''}`);
      else if (slow) this.miss('Right keys, a bit faster');
      else { this.hit(info); if (!this.done) this.fresh(); return; }
      return this.again();
    }
    if (this.skill === 'tspin') {
      if (info.type === 'T') {
        if (info.spin && info.lines === 2 && !slow) { this.hit(info); if (!this.done) this.fresh(); return; }
        this.miss(info.spin && info.lines === 2 ? 'Good spin, a bit faster' : 'Turn it under the roof'); return this.again();
      }
      if (!tspinDoubles(this.game.board).length) { this.miss('That blocks the T'); return this.again(); }
      return this.showHint();
    }
    if (this.skill === 'allclear') {
      const g = this.game;
      this.doneRows = 4 - g.board.filter(r => r.some(Boolean)).length;
      const left = g.cur ? [g.cur.t, ...g.queue] : [];
      if (info.allClear && !left.length) { this.doneRows = 0; if (slow) { this.miss('Solved, a bit faster'); return this.again(); } this.hit(info); if (!this.done) this.fresh(); return; }
      if (!left.length || !solveAllClear(g.board, left, 4 - this.doneRows)) { this.doneRows = 0; this.miss('That leaves a gap you cannot fill'); return this.again(); }
      return this.showHint();
    }
    // clean and pace: a miss takes the piece back instead of restarting
    if (this.skill === 'clean' && info.newHoles) { this.miss('That covers a gap'); return this.takeBack(); }
    if (slow) { this.miss('Too slow'); if (this.skill === 'clean') return this.takeBack(); } else this.hit(info);
    if (this.done) return;
    const g = this.game;
    this.start = g.time;
    if (g.board.slice(0, ROWS - 14).some(r => r.some(Boolean)) || (this.skill === 'clean' && !this.playable())) return this.fresh();
    this.undo = g.save(); this.showHint();
  }
  private playable() {
    const g = this.game, other = g.hold || g.queue[0];
    return [g.cur?.t, other].some(t => t && cleanSpots(g.board, t).length);
  }
  private takeBack() { this.game.load(this.undo); this.start = this.game.time; this.showHint(); }
}
