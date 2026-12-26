import { Attack } from '../src/engine/attack';
import type { LockInfo } from '../src/engine/game';
import { assert, test } from 'vitest';
import { mulberry } from '../src/engine/game';
import { reconcile } from '../src/sync/merge';
import { newProfile, parseProfile } from '../src/train/profile';
import { Run } from '../src/train/run';
import { Session } from '../src/train/session';
import { suggest } from '../src/train/tree';
import { ZYROS, isMine, loadSettings, sameSetup, setShown, setupOf } from '../src/ui/settings';
import { must, play } from './keys';

const nothing = (): void => undefined;
test('a miss gives the same board back, then shows the answer', () => {
  const why: string[] = [], s = new Session('slot', true, { placed: nothing, solved: nothing, phase: nothing, finished: nothing, missed: w => { why.push(w); } }, mulberry(2));
  s.game.move(-1); s.game.hardDrop();
  assert.deepEqual(why, ['Follow the outline']);
  s.step = 1; s.showing = false;
  const { puzzle } = s;
  play(s.game, ['holdLeft']); play(s.game, ['holdLeft']);
  assert.strictEqual(s.puzzle, puzzle); assert.ok(s.showing); assert.strictEqual(why.length, 3);
});
test('a run finds the pauses', () => {
  const r = new Run('forty', nothing, nothing, mulberry(1));
  for (let i = 0; i < 12; i++) { r.ms += i === 5 ? 2000 : 400; r.game.time += i === 5 ? 2000 : 400; play(r.game, i % 2 ? ['holdLeft'] : ['holdRight']); }
  const log = r.log(1);
  assert.strictEqual(log.pauses, 1); assert.strictEqual(log.paused, 1600); assert.strictEqual(must(log.bars[5])[1], 1);
});
test('digging keeps rows coming and counts them', () => {
  const r = new Run('dig', nothing, nothing, mulberry(3));
  assert.strictEqual(r.game.board.filter(x => x.includes('x')).length, 9); assert.strictEqual(r.score, 0);
});
test('suggestions follow the goal and never skip a step', () => {
  assert.deepEqual(suggest({}, 'tspins')[0], 'slot');
  assert.ok(!suggest({}, 'tspins').includes('ahead'));
  assert.ok(!suggest({ slot: 'A' }, 'tspins').includes('slot'));
});
test('saved progress survives a round trip and junk', () => {
  const p = { ...newProfile(), goal: 'tspins' as const, grades: { slot: 'B' as const }, best: { slot: 2.5 }, at: 5 };
  assert.deepEqual(parseProfile(JSON.parse(JSON.stringify(p))), p);
  assert.deepEqual(parseProfile({ v: 2, grades: { nope: 'A', slot: 'Z' }, runs: 'x', ticked: [3] }), newProfile());
  assert.deepEqual(reconcile(p, p), p);
  assert.strictEqual(reconcile(p, { ...newProfile(), best: { slot: 2 }, at: 9 }).best.slot, 2);
});
test('a saved profile keeps its own copy of the setup', () => {
  const s = loadSettings();
  assert.ok(!isMine(s));
  s.das = 90; s.mine = setupOf(s);
  assert.ok(isMine(s));
  s.keys.hold = 'KeyQ';
  assert.ok(!isMine(s)); assert.strictEqual(s.mine.keys.hold, 'KeyC');
  Object.assign(s, setupOf(s.mine));
  assert.ok(isMine(s)); assert.strictEqual(s.das, 90);
});
test('typed numbers stay in range and the preset can be picked', () => {
  const s = loadSettings();
  setShown(s, 'das', 9999); assert.strictEqual(s.das, 333);
  setShown(s, 'arr', NaN); assert.strictEqual(s.arr, 20);
  setShown(s, 'volume', 35); assert.strictEqual(s.volume, 0.35);
  assert.ok(!sameSetup(s, ZYROS));
  Object.assign(s, setupOf(ZYROS));
  assert.ok(sameSetup(s, ZYROS)); assert.strictEqual(s.keys.pause, 'Escape');
});
test('attack follows Tetra League', () => {
  const clear = (lines: number, more: Partial<LockInfo> = {}): LockInfo => ({ type: 'T', piece: { t: 'T', r: 0, x: 0, y: 0, kick: 0 }, cells: [], before: [], cleared: [], lines, spin: null, straight: true, stuck: false, presses: 0, ms: 0, newHoles: 0, allClear: false, ...more });
  const sent = (...moves: LockInfo[]): number[] => { const a = new Attack(); return moves.map(m => { const was = a.total; a.add(m); return a.total - was; }); };
  const none = clear(0), tsd = clear(2, { spin: 'full' });
  assert.deepEqual(sent(clear(1), none, clear(2), none, clear(3), none, clear(4)), [0, 0, 1, 0, 2, 0, 4]);
  assert.deepEqual(sent(clear(1, { spin: 'full' }), none, tsd, none, clear(3, { spin: 'full' })), [2, 0, 5, 0, 7]);
  assert.deepEqual(sent(tsd, tsd, tsd), [4, 6, 7]);
  assert.deepEqual(sent(clear(1), clear(1), clear(1)), [0, 0, 1]);
  assert.deepEqual(sent(tsd, none, tsd, none, tsd, none, tsd, none, tsd, none, clear(1)), [4, 0, 5, 0, 5, 0, 5, 0, 5, 0, 4]);
  assert.deepEqual(sent(clear(2, { allClear: true })), [6]);
});
