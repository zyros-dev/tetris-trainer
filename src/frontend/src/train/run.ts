import { Attack } from '../engine/attack';
import { Game, emptyBoard } from '../engine/game';
import type { LockInfo } from '../engine/game';
import { extraPresses } from '../engine/solver';
import type { Mark, RunLog } from './profile';
import { rubble } from './puzzles';
import type { Rnd } from './puzzles';
import { letter } from './tree';
import type { Id, Letter } from './tree';

export type Test = 'forty' | 'attack' | 'dig';
export const TESTS: Record<Test, { name: string; line: string; unit: string }> = {
  forty: { name: '40 lines', line: 'Clear 40 lines as fast as you can', unit: 'lines left' },
  attack: { name: '40 lines', line: 'Maximise your attack power', unit: 'lines left' },
  dig: { name: 'Dig down', line: 'Clear as many grey rows as you can in a minute', unit: 'cleared' },
};
export const OPENING: readonly Test[] = ['attack', 'dig'];
export const MINUTE = 60000;
interface PieceNote { ms: number; extra: number; gap: boolean; lines: number }

export class Run {
  readonly test: Test; game!: Game; over = false; ms = 0;
  doubles = 0; triples = 0; quads = 0; dug = 0; lines = 0; toppedOut = 0;
  readonly notes: PieceNote[] = []; readonly attack = new Attack();
  private readonly rnd: Rnd; private readonly onLock: (i: LockInfo) => void; private readonly onEnd: () => void;
  constructor(test: Test, onLock: (i: LockInfo) => void, onEnd: () => void, rnd: Rnd = Math.random) {
    this.test = test; this.rnd = rnd; this.onLock = onLock; this.onEnd = onEnd;
    this.start();
  }
  get score(): number { return this.test === 'dig' ? this.dug : Math.max(0, 40 - this.lines); }
  tick(ms: number): void {
    if (this.over) return;
    this.ms += ms; this.game.tick(ms);
    if (this.test === 'dig' && this.ms >= MINUTE) this.end();
  }
  private end(): void { if (!this.over) { this.over = true; this.onEnd(); } }
  private start(): void {
    const seed = Math.floor(this.rnd() * 2 ** 32), onLock = (i: LockInfo): void => { this.locked(i); };
    const onTopOut = (): void => { this.toppedOut++; setTimeout(() => { if (!this.over) this.start(); }, 0); };
    this.attack.restart();
    this.game = new Game({ board: this.test === 'dig' ? rubble(9, this.rnd) : emptyBoard(), seed, gravity: 1, onLock, onTopOut });
  }
  private locked(i: LockInfo): void {
    if (this.over) return;
    this.notes.push({ ms: i.ms, extra: extraPresses(i), gap: i.newHoles > 0, lines: i.lines });
    this.lines += i.lines; this.attack.add(i);
    if (i.spin === 'full' && i.lines === 2) this.doubles++;
    if (i.spin === 'full' && i.lines === 3) this.triples++;
    if (i.lines === 4) this.quads++;
    this.dug += i.cleared.filter(y => i.before[y]?.includes('x') === true).length;
    this.onLock(i);
    if (this.test !== 'dig' && this.lines >= 40) { this.end(); return; }
    if (this.test === 'dig') this.refill();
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
      at, ms: Math.round(this.ms), doubles: this.doubles, attack: this.test === 'attack' ? this.attack.total : null,
      paused: Math.round(notes.reduce((sum, n, i) => sum + (slow[i] === true ? n.ms - usual : 0), 0)), pauses: slow.filter(Boolean).length,
      extra: notes.filter(n => n.extra > 0).length, gaps: notes.filter(n => n.gap).length,
      bars: notes.map((n, i): [number, Mark] => [Math.round(n.ms), slow[i] === true ? 1 : n.extra > 0 ? 2 : 0]),
    };
  }
  grades(): Partial<Record<Id, Letter>> {
    if (this.test === 'dig') return { moving: letter(-this.dug, [-16, -10, -5]) };
    const n = Math.max(1, this.notes.length), { doubles, triples, quads } = this, { paused, extra, gaps } = this.log(0), plain = this.lines - doubles * 2 - triples * 3;
    const out: Partial<Record<Id, Letter>> = { gaps: letter(gaps / n, [0.02, 0.05, 0.1]), plan: letter(paused / Math.max(1, this.ms), [0.08, 0.15, 0.25]), keys: letter(extra / n, [0.05, 0.12, 0.25]) };
    if (plain >= 12) out.well = letter(1 - quads * 4 / plain, [0.25, 0.55, 0.85]);
    if (this.test === 'attack') {
      out.slot = letter(-doubles, [-6, -3, -1]);
      if (doubles >= 3) out.roof = letter(-doubles, [-10, -6, -3]);
      if (triples > 0) out.tst = letter(-triples, [-3, -2, -1]);
    }
    return out;
  }
}
