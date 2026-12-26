import { Game, cellsOf } from '../engine/game';
import type { LockInfo, Piece } from '../engine/game';
import { Feeder } from './puzzles';
import type { Puzzle, Rnd } from './puzzles';
import { SKILLS, level, limitFor, rank } from './tree';
import type { Id, Letter } from './tree';
import type { Key } from '../engine/solver';

export type Phase = 'coached' | 'alone' | 'timed';
export type Mark = 'good' | 'slow' | 'miss';
export const NEED = 4, WINDOW = 5, STREAK = 5, QUICK = 3, MOST_BOARDS = 14;
export const NEXT: Record<Letter, Letter> = { D: 'C', C: 'B', B: 'A', A: 'S', S: 'S' };
export interface SessionEvents { solved: (info: LockInfo) => void; missed: (why: string) => void; placed: (info: LockInfo) => void; phase: () => void; finished: (r: Result) => void }
export interface Result { id: Id; target: Letter; limit: number; seconds: number | null; grade: Letter | null }
interface Try { seconds: number; clean: boolean }

export class Session {
  readonly id: Id; readonly target: Letter; readonly limit: number;
  phase: Phase = 'coached'; done = 0; showing = false; over = false;
  game!: Game; puzzle!: Puzzle; lastTime: number | null = null;
  private turn = 0; private tries = 0; private spent = 0; private quick = 0; private boards = 0; private recent: Try[] = [];
  private readonly shown: number; private readonly feed: Feeder; private readonly on: SessionEvents;
  constructor(id: Id, seenBefore: boolean, on: SessionEvents, rnd: Rnd = Math.random, grade: Letter = 'D') {
    this.id = id; this.on = on; this.feed = new Feeder(SKILLS[id].make, rnd);
    this.target = NEXT[grade]; this.limit = limitFor(id, this.target); this.shown = seenBefore ? 2 : 5;
    if (seenBefore && rank(grade) > 0) this.phase = 'alone';
    this.fresh();
  }
  get count(): number { return this.phase === 'coached' ? this.shown : STREAK; }
  get marks(): Mark[] { return this.recent.map(t => (!t.clean ? 'miss' : t.seconds <= this.limit ? 'good' : 'slow')); }
  get guide(): Piece | null { return this.showing || this.puzzle.alwaysShow === true ? this.puzzle.answer[this.turn] ?? null : null; }
  private get holds(): boolean { return this.puzzle.queue.length > 2 && this.puzzle.alwaysShow !== true && !this.showing; }
  get keys(): Key[] | null { return this.showing ? this.puzzle.keys?.[this.turn] ?? null : null; }
  idle(ms: number): void { this.feed.work(ms); }
  tick(ms: number): void { this.game.tick(ms); this.spent += ms; }
  help(): void { if (this.phase === 'alone' && !this.over) { this.coach(); this.reset(); } }

  private coach(): void { this.showing = true; this.done = this.quick = 0; }
  private fresh(): void { this.puzzle = this.feed.take(); this.tries = 0; this.spent = 0; this.showing = this.phase === 'coached'; this.reset(); }
  reset(): void {
    this.turn = 0;
    this.game = new Game({ board: this.puzzle.board, queue: this.puzzle.queue, gravity: 0, canHold: this.holds, onLock: i => { this.judge(i); }, onTopOut: () => { this.miss('The stack reached the top'); } });
  }
  private miss(why: string): void {
    if (this.over) return;
    if (this.phase === 'timed') { this.record(false); this.on.missed(why); this.after(); return; }
    this.tries++;
    if (this.phase === 'alone' && this.tries >= 2) this.coach();
    this.on.missed(why);
    this.reset();
  }
  private judge(info: LockInfo): void {
    if (this.over) return;
    const guide = this.guide, onGuide = guide === null || cellsOf(guide).map(String).sort().join() === info.cells.map(String).sort().join();
    const v = !onGuide && this.puzzle.alwaysShow !== true ? { miss: 'Follow the outline' } : this.puzzle.judge(info, this.game, this.turn);
    if (v === 'more') { this.turn++; this.on.placed(info); return; }
    if (v !== 'done') { this.miss(v.miss); return; }
    this.lastTime = this.spent / 1000;
    if (this.phase === 'timed') { this.record(true); this.on.solved(info); this.after(); return; }
    if (this.phase === 'coached') this.done++;
    else if (!this.showing) { this.done++; this.quick = this.tries === 0 && this.lastTime <= SKILLS[this.id].par[1] ? this.quick + 1 : 0; }
    this.on.solved(info);
    if (this.phase === 'coached' ? this.done >= this.shown : this.done >= STREAK || this.quick >= QUICK) this.enter(this.phase === 'coached' ? 'alone' : 'timed');
    else this.fresh();
  }
  private enter(phase: Phase): void { this.phase = phase; this.done = this.quick = 0; this.recent = []; this.lastTime = null; this.fresh(); this.on.phase(); }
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
