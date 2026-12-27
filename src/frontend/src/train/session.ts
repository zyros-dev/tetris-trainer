import { Game, cellsOf } from '../engine/game';
import type { LockInfo, Piece, Snapshot } from '../engine/game';
import { FOLLOW, digPlan, review } from './rewind';
import type { Review } from './rewind';
import { Feeder } from './puzzles';
import type { Puzzle, Rnd } from './puzzles';
import { LADDER, SKILLS, level, limitFor, rank } from './tree';
import type { Id, Letter } from './tree';
import type { Key } from '../engine/solver';

export type Phase = 'coached' | 'alone' | 'timed';
export type Mark = 'good' | 'slow' | 'miss';
export const NEED = 4, WINDOW = 5, STREAK = 5, ATTEMPTS = 2, PATIENCE = 8, MOST_BOARDS = 14;
export interface SessionEvents { solved: (info: LockInfo) => void; missed: (why: string) => void; rewound: (r: Review) => void; placed: (info: LockInfo) => void; phase: () => void; finished: (r: Result) => void }
export interface Result { id: Id; target: Letter; limit: number; seconds: number | null; grade: Letter | null }
interface Try { seconds: number; clean: boolean }

export class Session {
  readonly id: Id; readonly target: Letter; readonly limit: number;
  phase: Phase = 'coached'; done = 0; showing = false; over = false;
  game!: Game; puzzle!: Puzzle; lastTime: number | null = null;
  private past: Snapshot[] = []; private played: Piece[] = []; private back: { from: Snapshot; turn: number } | null = null; private attempts: { past: Snapshot[]; played: Piece[] }[] = [];
  private turn = 0; private tries = 0; private spent = 0; private boards = 0; private recent: Try[] = [];
  private readonly shown: number; private readonly feed: Feeder; private readonly on: SessionEvents;
  constructor(id: Id, seenBefore: boolean, on: SessionEvents, rnd: Rnd = Math.random, grade: Letter = 'D') {
    this.id = id; this.on = on; this.feed = new Feeder(SKILLS[id].make, rnd);
    this.target = LADDER[rank(grade)] ?? 'X'; this.limit = limitFor(id, this.target); this.shown = seenBefore ? 2 : 5;
    if (seenBefore && rank(grade) > 0) this.phase = 'alone';
    this.fresh();
    if (this.rewinds && this.phase === 'coached') { this.phase = 'alone'; this.showing = false; this.reset(); }
  }
  get misses(): number { return this.tries; }
  get rewinds(): boolean { return this.puzzle.pieces !== undefined; }
  get count(): number { return this.phase === 'coached' ? this.shown : STREAK; }
  get marks(): Mark[] { return this.recent.map(t => (!t.clean ? 'miss' : t.seconds <= this.limit ? 'good' : 'slow')); }
  get guide(): Piece | null { return this.showing || this.puzzle.alwaysShow === true ? this.puzzle.answer[this.turn] ?? null : null; }
  private get holds(): boolean { return this.puzzle.queue.length > 2 && this.puzzle.alwaysShow !== true && !this.showing; }
  get keys(): Key[] | null { return this.showing ? this.puzzle.keys?.[this.turn] ?? null : null; }
  idle(ms: number): void { this.feed.work(ms); }
  tick(ms: number): void { this.game.tick(ms); this.spent += ms; }
  help(): void {
    if (this.phase !== 'alone' || this.over) return;
    if (!this.rewinds) { this.coach(); this.reset(); return; }
    const r = this.lastMistake();
    if (r) { this.tries = Math.max(this.tries, ATTEMPTS); this.done = 0; this.on.rewound(r); }
  }
  retry(): void { if (this.phase === 'alone' && !this.showing && this.game.pieces > 0) this.fail(); this.reset(); }

  private coach(): void { this.showing = true; this.done = 0; }
  private fail(): void {
    this.tries++;
    if (this.phase !== 'alone') return;
    if (this.tries >= ATTEMPTS) this.done = 0;
    if (this.rewinds) this.attempts.push({ past: [...this.past, this.game.save()].slice(0, this.played.length + 1), played: this.played });
  }
  private fresh(): void { this.puzzle = this.feed.take(); this.tries = 0; this.attempts = []; this.spent = 0; this.showing = this.phase === 'coached'; this.reset(); }
  reset(): void {
    this.turn = 0;
    this.game = new Game({ board: this.puzzle.board, queue: this.puzzle.queue, gravity: 0, canHold: this.holds, onLock: i => { this.judge(i); }, onTopOut: () => { this.miss('The stack reached the top'); } });
    this.past = [this.game.save()]; this.played = []; this.back = null;
  }
  rewind(): void {
    const b = this.back;
    if (!b) return;
    this.game.load(b.from); this.turn = b.turn; this.back = null;
    this.past = this.past.slice(0, b.turn + 1); this.played = this.played.slice(0, b.turn);
  }
  private lastMistake(): Review | null {
    const limit = this.puzzle.pieces ?? 0;
    for (const { past, played } of this.attempts.toReversed()) {
      const lost = past.findIndex((now, i) => i > 0 && !digPlan(now, limit - i)) - 1, from = past[lost];
      if (!from) continue;
      const stop = Math.min(past.length - 1, lost + 1 + FOLLOW), end = past[stop];
      const r = end ? review(past.slice(0, stop), played, end.board, lost, limit) : null;
      if (r) { this.past = past; this.played = played; this.back = { from, turn: lost }; return r; }
    }
    return null;
  }
  private miss(why: string): void {
    if (this.over) return;
    if (this.phase === 'timed') { this.record(false); this.on.missed(why); this.after(); return; }
    this.fail();
    this.on.missed(why);
    this.reset();
  }
  private judge(info: LockInfo): void {
    if (this.over) return;
    this.played.push(info.piece);
    const guide = this.guide, onGuide = guide === null || cellsOf(guide).map(String).sort().join() === info.cells.map(String).sort().join();
    const v = !onGuide && this.puzzle.alwaysShow !== true ? { miss: 'Follow the outline' } : this.puzzle.judge(info, this.game, this.turn);
    if (v === 'more') { this.turn++; if (this.rewinds) this.past.push(this.game.save()); this.on.placed(info); return; }
    if (v !== 'done') { this.miss(v.miss); return; }
    this.lastTime = this.spent / 1000;
    if (this.phase === 'timed') { this.record(true); this.on.solved(info); this.after(); return; }
    if (this.phase === 'coached') this.done++;
    else if (!this.showing && this.tries < ATTEMPTS) this.done++;
    this.on.solved(info);
    if (this.phase === 'coached' ? this.done >= this.shown : this.done >= STREAK) this.enter(this.phase === 'coached' ? 'alone' : 'timed');
    else this.fresh();
  }
  private enter(phase: Phase): void { this.phase = phase; this.done = 0; this.recent = []; this.lastTime = null; this.fresh(); this.on.phase(); }
  private record(clean: boolean): void { this.boards++; this.recent = [...this.recent, { seconds: this.spent / 1000, clean }].slice(-WINDOW); }
  private after(): void {
    const best = this.recent.filter(t => t.clean).map(t => t.seconds).sort((a, b) => a - b).slice(0, NEED), worst = best[NEED - 1];
    if (worst !== undefined && worst <= this.limit) { this.finish(best.reduce((a, b) => a + b, 0) / NEED, level(worst, this.id)); return; }
    if (this.boards >= MOST_BOARDS) { this.finish(null, null); return; }
    if (this.recent.filter(t => !t.clean).length >= 3) { this.enter('alone'); return; }
    this.fresh();
  }
  private finish(seconds: number | null, grade: Letter | null): void { this.over = true; this.on.finished({ id: this.id, target: this.target, limit: this.limit, seconds, grade }); }
}
