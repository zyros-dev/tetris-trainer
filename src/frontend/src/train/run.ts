import { Game, emptyBoard } from '../engine/game';
import type { LockInfo } from '../engine/game';
import { extraPresses } from '../engine/solver';
import type { Mark, RunLog } from './profile';
import { Feeder, rubble } from './puzzles';
import type { Puzzle, Rnd } from './puzzles';
import { SKILLS, letter } from './tree';
import type { Id, Letter } from './tree';

export type Test = 'forty' | 'attack' | 'dig' | 'clears';
export const TESTS: Record<Test, { name: string; line: string; unit: string }> = {
  forty: { name: '40 lines', line: 'Clear 40 lines as fast as you can', unit: 'lines left' },
  attack: { name: 'Attack', line: 'Land as many T-spins and four-line clears as you can in a minute', unit: 'landed' },
  dig: { name: 'Dig down', line: 'Clear as many grey rows as you can in a minute', unit: 'cleared' },
  clears: { name: 'All clears', line: 'Empty as many boards as you can in a minute', unit: 'emptied' },
};
export const TEST_LIST: readonly Test[] = ['forty', 'attack', 'dig', 'clears'];
export const MINUTE = 60000;
interface PieceNote { ms: number; extra: number; gap: boolean; lines: number }

export class Run {
  readonly test: Test; game!: Game; over = false; ms = 0;
  doubles = 0; triples = 0; quads = 0; dug = 0; emptied = 0; lines = 0; toppedOut = 0;
  readonly notes: PieceNote[] = [];
  private readonly feed: Feeder; private puzzle: Puzzle | null = null; private turn = 0;
  private readonly rnd: Rnd; private readonly onLock: (i: LockInfo) => void; private readonly onEnd: () => void;
  constructor(test: Test, onLock: (i: LockInfo) => void, onEnd: () => void, rnd: Rnd = Math.random) {
    this.test = test; this.rnd = rnd; this.onLock = onLock; this.onEnd = onEnd;
    this.feed = new Feeder(SKILLS.clear3.make, rnd);
    this.start();
  }
  get score(): number { return this.test === 'forty' ? Math.max(0, 40 - this.lines) : this.test === 'attack' ? this.doubles + this.triples + this.quads : this.test === 'dig' ? this.dug : this.emptied; }
  idle(ms: number): void { if (this.test === 'clears') this.feed.work(ms); }
  tick(ms: number): void {
    if (this.over) return;
    this.ms += ms; this.game.tick(ms);
    if (this.test !== 'forty' && this.ms >= MINUTE) this.end();
  }
  private end(): void { if (!this.over) { this.over = true; this.onEnd(); } }
  private start(): void {
    const seed = Math.floor(this.rnd() * 2 ** 32), onLock = (i: LockInfo): void => { this.locked(i); };
    const onTopOut = (): void => { this.toppedOut++; setTimeout(() => { if (!this.over) this.start(); }, 0); };
    if (this.test === 'clears') { this.puzzle = this.feed.take(); this.again(); return; }
    this.game = new Game({ board: this.test === 'dig' ? rubble(9, this.rnd) : emptyBoard(), seed, gravity: 1, onLock, onTopOut });
  }
  private again(): void {
    if (!this.puzzle) return;
    this.turn = 0;
    this.game = new Game({ board: this.puzzle.board, queue: this.puzzle.queue, gravity: 0, canHold: false, onLock: i => { this.locked(i); }, onTopOut: () => { this.again(); } });
  }
  private locked(i: LockInfo): void {
    if (this.over) return;
    this.notes.push({ ms: i.ms, extra: extraPresses(i), gap: i.newHoles > 0, lines: i.lines });
    this.lines += i.lines;
    if (i.spin === 'full' && i.lines === 2) this.doubles++;
    if (i.spin === 'full' && i.lines === 3) this.triples++;
    if (i.lines === 4) this.quads++;
    this.dug += i.cleared.filter(y => i.before[y]?.includes('x') === true).length;
    this.onLock(i);
    if (this.test === 'forty' && this.lines >= 40) { this.end(); return; }
    if (this.test === 'dig') this.refill();
    if (this.test === 'clears' && this.puzzle) {
      const v = this.puzzle.judge(i, this.game, this.turn);
      if (v === 'more') this.turn++;
      else if (v === 'done') { this.emptied++; this.start(); } else this.again();
    }
  }
  private refill(): void {
    const b = this.game.board, left = b.filter(r => r.includes('x')).length, add = 5 - left;
    if (add <= 0 || b.slice(0, add + 4).some(r => r.some(Boolean))) return;
    this.game.board = [...b.slice(add), ...rubble(add, this.rnd).slice(-add)];
  }

  log(at: number): RunLog {
    const { notes } = this, sorted = notes.map(n => n.ms).sort((a, b) => a - b), usual = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const slow = notes.map(n => n.ms > Math.max(usual * 2, usual + 250));
    return {
      at, ms: Math.round(this.ms), doubles: this.doubles,
      paused: Math.round(notes.reduce((sum, n, i) => sum + (slow[i] === true ? n.ms - usual : 0), 0)), pauses: slow.filter(Boolean).length,
      extra: notes.filter(n => n.extra > 0).length, gaps: notes.filter(n => n.gap).length,
      bars: notes.map((n, i): [number, Mark] => [Math.round(n.ms), slow[i] === true ? 1 : n.extra > 0 ? 2 : 0]),
    };
  }
  grades(): Partial<Record<Id, Letter>> {
    const n = Math.max(1, this.notes.length);
    switch (this.test) {
      case 'forty': {
        const { paused, extra, gaps } = this.log(0);
        return { gaps: letter(gaps / n, [0.02, 0.05, 0.1]), plan: letter(paused / Math.max(1, this.ms), [0.08, 0.15, 0.25]), well: letter(1 - this.quads * 4 / Math.max(1, this.lines), [0.25, 0.55, 0.85]), keys: letter(extra / n, [0.05, 0.12, 0.25]) };
      }
      case 'attack': return { slot: letter(-this.doubles, [-5, -3, -1]), ...(this.doubles >= 3 ? { roof: letter(-this.doubles, [-8, -5, -3]) } : {}), ...(this.triples > 0 ? { tst: letter(-this.triples, [-3, -2, -1]) } : {}) };
      case 'dig': return { moving: letter(-this.dug, [-16, -10, -5]) };
      case 'clears': return { clear3: letter(-this.emptied, [-12, -7, -3]) };
    }
  }
}
