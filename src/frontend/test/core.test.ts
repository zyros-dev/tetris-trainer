import { assert, test } from 'vitest';
import { Game, TYPES, ROWS, W, put, emptyBoard, holes, spawn, drop, place, rotate } from '../src/engine/game';
import type { LockInfo } from '../src/engine/game';
import { finesse, footprint, extraPresses, reachable } from '../src/engine/solver';

import { must, play } from './keys';

test('7-bag deals every piece once per bag', () => {
  const g = new Game({ seed: 3, gravity: 0 }), seq = [must(g.cur).t, ...g.queue];
  assert.deepEqual([...seq.slice(0, 7)].sort(), [...TYPES].sort());
});
test('hold works once per piece', () => {
  const g = new Game({ seed: 1, gravity: 0 }), a = must(g.cur).t;
  assert.ok(g.swap()); assert.strictEqual(g.hold, a); assert.strictEqual(g.swap(), false);
});
test('every column and rotation is reachable in at most 4 presses', () => {
  const counts: Record<string, number> = { I: 17, O: 9, S: 17, Z: 17, T: 34, J: 34, L: 34 };
  for (const t of TYPES) {
    assert.strictEqual(finesse(t).size, counts[t], t);
    for (const { keys } of finesse(t).values()) assert.ok(keys.length <= 4);
  }
});
test('playing the shortest keys lands on target and counts no extra presses', () => {
  for (const t of TYPES) for (const { keys, p } of finesse(t).values()) {
    let info!: LockInfo; const g = new Game({ queue: [t], gravity: 0, onLock: i => { info = i; } });
    play(g, keys);
    assert.strictEqual(footprint(info.piece), footprint(p)); assert.strictEqual(extraPresses(info), 0);
  }
});
test('wasted taps are counted', () => {
  let info!: LockInfo; const g = new Game({ queue: ['O'], gravity: 0, onLock: i => { info = i; } });
  play(g, ['left', 'left', 'left', 'left']); assert.strictEqual(extraPresses(info), 3);
});
test('holes and line clears', () => {
  const b = emptyBoard(); for (let x = 0; x < W - 1; x++) put(b, x, ROWS - 1, 'x');
  assert.strictEqual(holes(place(b, drop(b, spawn('O'))).board), 0);
  const g = new Game({ board: b, queue: ['I'], gravity: 0 }); play(g, ['cw', 'holdRight']);
  assert.strictEqual(g.lines, 1);
});
test('piece locks by itself under gravity', () => {
  const g = new Game({ seed: 2, gravity: 20 }); for (let i = 0; i < 300; i++) g.tick(16);
  assert.ok(g.pieces >= 1);
});
test('the I piece kicks the way TETR.IO does', () => {
  const b = emptyBoard(), flat = drop(b, spawn('I'));
  const up = must(rotate(b, flat, 1));
  assert.strictEqual(up.x, flat.x + 1); assert.strictEqual(up.y, flat.y - 2); assert.strictEqual(up.kick, 4);
  assert.ok(reachable(emptyBoard(), 'I').length >= 17);
});
