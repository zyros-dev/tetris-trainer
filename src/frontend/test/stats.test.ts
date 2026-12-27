import { assert, test } from 'vitest';
import { DATA } from '../src/stats/data';
import { DEMOS, clear, drop } from '../src/stats/demos';
import type { Spot } from '../src/stats/demos';
import { MEASURES, OPENERS, STYLES } from '../src/stats/words';

const filled = (rows: readonly number[], [x, y]: Spot): boolean => y < 0 || (((rows[y] ?? 0) >> x) & 1) === 1;
test('every example move is a legal placement', () => {
  assert.strictEqual(DEMOS.length, STYLES.length);
  for (const { rows, moves } of DEMOS) {
    let board: readonly number[] = rows;
    for (const { cells, spin } of moves) {
      assert.strictEqual(cells.length, 4); assert.ok(cells.every(c => !filled(board, c)));
      assert.ok(cells.some(([x, y]) => filled(board, [x, y - 1])));
      const open = cells.every(([x, y]) => board.every((_, k) => k <= y || !filled(board, [x, k])));
      assert.strictEqual(open, spin !== true);
      board = clear(drop(board, cells));
    }
  }
});
test('the shares add up and every measure has its numbers', () => {
  for (const { share, n } of Object.values(DATA.src)) { assert.strictEqual(n.length, 8); for (const r of share) assert.closeTo(r.reduce((a, b) => a + b, 0), 100, 0.5); }
  for (const r of DATA.open.share) { assert.strictEqual(r.length, OPENERS.length); assert.closeTo(r.reduce((a, b) => a + b, 0), 100, 0.5); }
  for (const id of Object.keys(MEASURES)) assert.strictEqual(DATA.src.league.hab[id]?.length, 8, id);
});
