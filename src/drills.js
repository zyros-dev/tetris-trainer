// Each drill runs its own small game. Level 0 has no clock; later levels add one.
import { Game, TYPES, W, ROWS, emptyBoard, holes, cellsOf, drop, place, shuffle } from './engine.js';
import { finesse, footprint, reachable, tspinDoubles, solveAllClear, cleanSpots } from './solver.js';

export const MAX_LEVEL = 3;
export const SKILLS = {
  finesse: { name: 'Fewer key presses', short: 'Key presses', tip: 'Land on the outline with as few presses as you can.', need: [5, 8, 10], limit: [null, 2500, 1300] },
  clean: { name: 'Stack without gaps', short: 'Clean stacking', tip: 'Fill the surface. Never cover an empty square.', need: [8, 12, 16], limit: [null, 3000, 1500] },
  pace: { name: 'Keep a steady pace', short: 'Pace', tip: 'Drop before the bar runs out. Look at the next piece, not this one.', need: [8, 12, 16], limit: [1, 1, 1] },
  tspin: { name: 'T-spin double', short: 'T-spins', tip: 'Drop the T beside the roof, then turn it underneath.', need: [3, 4, 5], limit: [null, 15000, 6000] },
  allclear: { name: 'Finish an all clear', short: 'All clears', tip: 'Use every piece to empty the board.', need: [2, 3, 3], limit: [null, 60000, 30000] },
};
const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

export function tspinPuzzle(build, rnd = Math.random) {
  for (let tries = 0; tries < 200; tries++) {
    const b = emptyBoard(), c = 2 + Math.floor(rnd() * 6), side = rnd() < 0.5 ? -1 : 1, F = 'x';
    for (let x = 0; x < W; x++) {
      if (x !== c) b[ROWS - 1][x] = F;
      if (Math.abs(x - c) > 1) b[ROWS - 2][x] = F;
    }
    const far = side < 0 ? x => x < c - 1 : x => x > c + 1;
    for (let x = 0; x < W; x++) if (!build && (far(x) || x === c + side)) b[ROWS - 3][x] = F;
    if (!build) { if (tspinDoubles(b).length) return { board: b, queue: ['T'] }; continue; }
    const t = pick(['J', 'L', 'S', 'Z', 'I'], rnd);
    if (!tspinDoubles(b).length && reachable(b, t).some(s => tspinDoubles(place(b, s.p).board).length)) return { board: b, queue: [t, 'T'] };
  }
  return tspinPuzzle(false, rnd);
}
export function allClearPuzzle(count, rnd = Math.random) {
  const width = count, height = 4;
  for (let tries = 0; tries < 60; tries++) {
    const b = emptyBoard(), left = Math.floor(rnd() * (W - width + 1));
    for (let y = ROWS - height; y < ROWS; y++) for (let x = 0; x < W; x++) if (x < left || x >= left + width) b[y][x] = 'x';
    const queue = shuffle(TYPES, rnd).slice(0, count);
    if (solveAllClear(b, queue, height)) return { board: b, queue, height };
  }
  const b = emptyBoard();
  for (let y = ROWS - 4; y < ROWS; y++) for (let x = count; x < W; x++) b[y][x] = 'x';
  return { board: b, queue: Array(count).fill('I'), height };
}

export class Drill {
  // cb: hit(info), miss(reason), pass()
  constructor(skill, level, pps, cb, rnd = Math.random) {
    const s = SKILLS[skill];
    Object.assign(this, { skill, level, cb, rnd, need: s.need[level], limit: s.limit[level], streak: 0, misses: 0, hint: level === 0, target: null });
    this.targetPps = Math.min(5, Math.max(0.6, pps * (1.1 + level * 0.1)));
    if (skill === 'pace') this.limit = 1000 / this.targetPps;
    this.fresh();
  }
  make(opts) { this.game = new Game({ gravity: 0, ...opts, onLock: i => this.judge(i), onTopOut: () => this.fresh() }); this.start = 0; }
  fresh() {
    const { skill } = this;
    if (skill === 'finesse') this.puzzle = this.finesseTarget();
    if (skill === 'tspin') this.puzzle = tspinPuzzle(this.level > 0, this.rnd);
    if (skill === 'allclear') this.puzzle = allClearPuzzle(this.level === 0 ? 3 : 4, this.rnd);
    if (skill === 'clean' || skill === 'pace') {
      // S and Z cannot start flat, so they never come first.
      const first = shuffle(TYPES, this.rnd);
      while ('SZO'.includes(first[0])) first.push(first.shift());
      this.make({});
      this.game.queue = [...first.slice(1), ...shuffle(TYPES, this.rnd)];
      this.game.begin(first[0]);
      this.undo = this.game.save();
    } else this.again();
  }
  again() { const { board, queue } = this.puzzle; this.make({ board, queue, canHold: false }); this.solution = null; this.showHint(); }
  finesseTarget() {
    const t = pick(TYPES, this.rnd), all = [...finesse(t).values()].filter(o => o.keys.length);
    const o = pick(all, this.rnd);
    return { board: emptyBoard(), queue: [t], keys: o.keys, target: cellsOf(drop(emptyBoard(), o.p)), print: footprint(o.p) };
  }
  showHint() {
    this.target = null;
    const g = this.game;
    if (this.skill === 'finesse') this.target = this.puzzle.target;
    else if (!this.hint || !g.cur) return;
    else if (this.skill === 'tspin') {
      const t = g.cur.t, best = t === 'T' ? tspinDoubles(g.board)[0] : reachable(g.board, t).find(s => tspinDoubles(place(g.board, s.p).board).length);
      this.solution = best || null; this.target = best && cellsOf(best.p);
    } else if (this.skill === 'allclear') {
      const sol = solveAllClear(g.board, [g.cur.t, ...g.queue], this.puzzle.height - (this.doneRows || 0));
      this.solution = sol?.[0] || null; this.target = sol && cellsOf(sol[0].p);
    } else if (this.skill === 'clean') {
      const s = cleanSpots(g.board, g.cur.t, holes).sort((a, b) => b.p.y - a.p.y)[0];
      this.target = s && cellsOf(s.p);
    }
  }
  get elapsed() { return this.game.time - this.start; }
  // Fraction of the clock left, or null when there is no clock.
  get clock() { return this.limit ? Math.max(0, 1 - this.elapsed / this.limit) : null; }
  hit(info) {
    this.streak++; this.misses = 0;
    if (this.streak >= 2 && this.skill !== 'finesse') this.hint = false;
    this.cb.hit(info);
    if (this.streak >= this.need) { this.done = true; this.cb.pass(); }
  }
  miss(why) { this.streak = 0; this.misses++; if (this.misses >= 2) this.hint = true; this.cb.miss(why); }
  judge(info) {
    if (this.done) return;
    const slow = this.limit && this.elapsed > this.limit;
    if (this.skill === 'finesse') {
      const right = footprint(info.piece) === this.puzzle.print;
      const extra = info.presses - this.puzzle.keys.length;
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
  playable() {
    const g = this.game, other = g.hold || g.queue[0];
    return [g.cur?.t, other].some(t => t && cleanSpots(g.board, t, holes).length);
  }
  takeBack() { this.game.load(this.undo); this.start = this.game.time; this.showHint(); }
}
