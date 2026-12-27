import { assert, test } from 'vitest';
import { cellsOf, mulberry } from '../src/engine/game';
import { reachable } from '../src/engine/solver';
import { Session } from '../src/train/session';
import type { Result } from '../src/train/session';
import type { Id } from '../src/train/tree';
import { must, play } from './keys';

const nothing = (): void => undefined;
export function canBePassed(ids: Id[]): void {
  for (const id of ids) test(`${id} can be passed with its own answers`, () => {
    const results: Result[] = [], missed: string[] = [];
    const s = new Session(id, false, { placed: nothing, solved: nothing, phase: nothing, rewound: nothing, missed: w => { missed.push(w); }, finished: r => { results.push(r); } }, mulberry(7));
    let turn = 0, puzzle = s.puzzle;
    for (let i = 0; i < 250 && !s.over && missed.length === 0; i++) {
      if (s.puzzle !== puzzle) { puzzle = s.puzzle; turn = 0; }
      const goal = cellsOf(must(puzzle.answer[turn++])).map(String).sort().join(), g = s.game;
      const ways = reachable(g.board, must(g.cur).t).filter(w => cellsOf(w.p).map(String).sort().join() === goal);
      play(g, puzzle.keys?.[turn - 1] ?? must(ways.find(w => w.spin === 'full') ?? ways[0]).path.map(k => k[0]));
    }
    assert.deepEqual(missed, []);
    assert.strictEqual(must(results[0]).grade, 'X');
  });
}
