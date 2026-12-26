import { Game, cellsOf } from '../engine/game';
import type { LockInfo, Piece } from '../engine/game';
import { Feeder } from './puzzles';
import type { Puzzle, Rnd } from './puzzles';
import { SKILLS, letter } from './tree';
import type { Id, Letter } from './tree';

export type Phase = 'slow' | 'alone' | 'fast';
export const PHASES: Record<Phase, { name: string; line: string }> = {
  slow: { name: 'Slow', line: 'Follow the answer shown on the board' },
  alone: { name: 'On your own', line: 'Solve new boards without the answer' },
  fast: { name: 'Fast', line: 'Solve ten in a row for a grade' },
};
export interface SessionEvents { solved: (info: LockInfo) => void; missed: (why: string) => void; placed: (info: LockInfo) => void; phase: () => void; finished: (r: Result) => void }
export interface Result { id: Id; seconds: number; misses: number; grade: Letter }

export class Session {
  readonly id: Id; readonly steps: readonly { phase: Phase; count: number }[];
  step = 0; done = 0; misses = 0; showing = false; over = false;
  game!: Game; puzzle!: Puzzle;
  private turn = 0; private tries = 0; private fastMs = 0; private fastMisses = 0; private spent = 0;
  private readonly feed: Feeder; private readonly on: SessionEvents;
  constructor(id: Id, seenBefore: boolean, on: SessionEvents, rnd: Rnd = Math.random) {
    this.id = id; this.on = on; this.feed = new Feeder(SKILLS[id].make, rnd);
    this.steps = seenBefore ? [{ phase: 'slow', count: 1 }, { phase: 'alone', count: 2 }, { phase: 'fast', count: 10 }] : [{ phase: 'slow', count: 3 }, { phase: 'alone', count: 3 }, { phase: 'fast', count: 10 }];
    this.fresh();
  }
  get phase(): Phase { return this.steps[this.step]?.phase ?? 'fast'; }
  get count(): number { return this.steps[this.step]?.count ?? 0; }
  get guide(): Piece | null { return this.showing || this.puzzle.alwaysShow === true ? this.puzzle.answer[this.turn] ?? null : null; }
  idle(ms: number): void { this.feed.work(ms); }
  tick(ms: number): void { this.game.tick(ms); this.spent += ms; }

  private fresh(): void { this.puzzle = this.feed.take(); this.tries = 0; this.spent = 0; this.showing = this.phase === 'slow'; this.reset(); }
  reset(): void {
    this.turn = 0;
    this.game = new Game({ board: this.puzzle.board, queue: this.puzzle.queue, gravity: 0, canHold: false, onLock: i => { this.judge(i); }, onTopOut: () => { this.miss('The stack reached the top'); } });
  }
  private miss(why: string): void {
    if (this.over) return;
    this.tries++; this.misses++;
    if (this.phase === 'fast') this.fastMisses++;
    if (this.tries >= 2) this.showing = true;
    this.on.missed(why);
    this.reset();
  }
  private judge(info: LockInfo): void {
    if (this.over) return;
    const guide = this.guide, onGuide = guide === null || cellsOf(guide).map(String).sort().join() === info.cells.map(String).sort().join();
    const v = !onGuide && this.puzzle.alwaysShow !== true ? { miss: 'Follow the outline' } : this.puzzle.judge(info, this.game, this.turn);
    if (v === 'more') { this.turn++; this.on.placed(info); return; }
    if (v !== 'done') { this.miss(v.miss); return; }
    this.done++;
    if (this.phase === 'fast') this.fastMs += this.spent;
    this.on.solved(info);
    if (this.done < this.count) { this.fresh(); return; }
    if (this.step === this.steps.length - 1) { this.over = true; this.on.finished(this.result()); return; }
    this.step++; this.done = 0;
    this.fresh();
    this.on.phase();
  }
  private result(): Result {
    const seconds = this.fastMs / 1000 / this.count, l = letter(seconds, SKILLS[this.id].par);
    return { id: this.id, seconds, misses: this.fastMisses, grade: this.fastMisses > 5 && (l === 'A' || l === 'B') ? 'C' : l };
  }
}
