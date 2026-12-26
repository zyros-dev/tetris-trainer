import { assert, test } from 'vitest';
import { TYPES, mulberry } from '../src/engine/game';
import { finesse } from '../src/engine/solver';
import { newProfile, parseProfile } from '../src/train/profile';
import { kindOf } from '../src/train/puzzles';
import { points, raise } from '../src/train/tree';
import { canBePassed } from './exercises';
import { must } from './keys';
import { SKILLS } from '../src/train/tree';

canBePassed(['slide', 'turn', 'bounce', 'pressO', 'pressI', 'pressSZ', 'pressT', 'pressJ', 'pressL', 'keys', 'pressStack']);
test('every route belongs to one kind of move', () => {
  assert.strictEqual(kindOf(['holdRight', 'left', 'cw']), 'bounce'); assert.strictEqual(kindOf(['holdLeft', 'cw']), 'turn'); assert.strictEqual(kindOf(['left', 'left']), 'slide');
  for (const t of TYPES) for (const r of finesse(t).values()) assert.ok(r.keys.length <= 4);
});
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
  assert.deepEqual(p.climb, [[6, points(p.grades)]]); assert.deepEqual(p.first, { slot: 2.1 }); assert.strictEqual(p.best.keys, undefined);
  assert.deepEqual(parseProfile(null), newProfile());
});
