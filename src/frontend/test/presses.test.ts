import type { RunLog } from '../src/train/profile';
import { assert, test } from 'vitest';
import { TYPES, mulberry } from '../src/engine/game';
import { finesse } from '../src/engine/solver';
import { newProfile, parseProfile } from '../src/train/profile';
import { kindOf } from '../src/train/puzzles';
import { earned, level, pass, points, raise } from '../src/train/tree';
import { orders } from '../src/engine/solver';
import { paceRank, usualSpeed } from '../src/train/rate';
import { Game } from '../src/engine/game';
import type { Passes } from '../src/train/tree';
import { canBePassed } from './exercises';
import { must } from './keys';
import { SKILLS } from '../src/train/tree';

canBePassed(['slide', 'turn', 'bounce', 'pressO', 'pressI', 'pressSZ', 'pressT', 'pressJ', 'pressL', 'keys', 'pressStack']);
test('every route belongs to one kind of move', () => {
  assert.strictEqual(kindOf(['holdRight', 'left', 'cw']), 'bounce'); assert.strictEqual(kindOf(['holdLeft', 'cw']), 'turn'); assert.strictEqual(kindOf(['left', 'left']), 'slide');
  for (const t of TYPES) for (const r of finesse(t).values()) assert.ok(r.keys.length <= 4);
});
test('a grade takes several passed sets and faster sets count for every grade below', () => {
  let p: Passes | undefined;
  assert.strictEqual(earned(p), null);
  p = pass(p, 'C'); assert.strictEqual(earned(p), 'C');
  for (let i = 0; i < 3; i++) p = pass(p, 'A');
  assert.strictEqual(earned(p), 'C'); p = pass(p, 'B'); assert.strictEqual(earned(p), 'B');
  for (let i = 0; i < 4; i++) p = pass(p, 'SS');
  assert.strictEqual(earned(p), 'B'); assert.strictEqual(earned(pass(p, 'A')), 'A');
  assert.strictEqual(level(1.1, 'slot'), 'S'); assert.strictEqual(level(1.3, 'slot'), 'A');
});
test('hold allows every order the game allows, and the held piece still comes out', () => {
  assert.deepEqual(orders(['T', 'I']).map(o => o.join('')).sort(), ['IT', 'TI']);
  assert.deepEqual(orders(['I'], 'O').map(o => o.join('')).sort(), ['IO', 'OI']);
  const g = new Game({ queue: ['T', 'I'], gravity: 0 }), order: string[] = [];
  g.onLock = i => { order.push(i.type); };
  g.swap(); g.hardDrop(); g.hardDrop();
  assert.deepEqual(order, ['I', 'T']); assert.strictEqual(g.cur, null);
});
test('speed is compared with real matches', () => { assert.strictEqual(paceRank(1.35), 'A'); assert.strictEqual(paceRank(5), 'X+'); });
test('press sets never repeat a spot', () => {
  const rnd = mulberry(5);
  for (let i = 0; i < 50; i++) { const p = must(SKILLS.keys.make(rnd)); assert.strictEqual(new Set(p.answer.map(a => JSON.stringify(a))).size, 5); }
});
test('grades only go up', () => {
  const g = { slot: 'B' as const, gaps: 'C' as const };
  raise(g, { slot: 'D', gaps: 'A', plan: 'D' });
  assert.deepEqual(g as unknown, { slot: 'B', gaps: 'A', plan: 'D' });
});
test('an older save starts its progress line where it stands', () => {
  const p = parseProfile({ v: 2, grades: { slot: 'B', keys: 'C' }, best: { slot: 2.1, keys: 0.9 }, sets: 6, at: 1 });
  assert.deepEqual(p.climb, [[6, points(p.grades, p.passes)]]); assert.deepEqual(p.first, { slot: 2.1 }); assert.strictEqual(p.best.keys, undefined);
  assert.deepEqual(parseProfile(null), newProfile());
});
test('one lucky run doesn\'t move the usual speed, and it never drops', () => {
  const run = (s: number): RunLog => ({ at: 1, ms: s * 1000, doubles: 0, attack: null, paused: 0, pauses: 0, extra: 0, gaps: 0, bars: Array.from({ length: 100 }, () => [600, 0] as [number, 0]) });
  assert.strictEqual(must(usualSpeed([run(100), run(100), run(50)])).rank, 'C');
  assert.strictEqual(must(usualSpeed([run(75), run(75), run(75), run(140), run(140), run(140)])).rank, 'A');
  assert.strictEqual(usualSpeed([]), null);
});
