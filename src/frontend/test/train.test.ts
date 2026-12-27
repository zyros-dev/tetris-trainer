import { Attack } from '../src/engine/attack';
import type { LockInfo } from '../src/engine/game';
import { assert, test } from 'vitest';
import { mulberry } from '../src/engine/game';
import { reconcile } from '../src/sync/merge';
import { newProfile, parseProfile } from '../src/train/profile';
import { Run } from '../src/train/run';
import { Session } from '../src/train/session';
import { digPlan } from '../src/train/rewind';
import type { Review } from '../src/train/rewind';
import type { Result, SessionEvents } from '../src/train/session';
import { suggest } from '../src/train/tree';
import type { Id } from '../src/train/tree';
import { ZYROS, isMine, loadSettings, sameSetup, setShown, setupOf } from '../src/ui/settings';
import { must, play } from './keys';

const nothing = (): void => undefined;
const alone = (id: Id, on: Partial<SessionEvents> = {}, seed = 2): Session => {
  const s = new Session(id, true, { placed: nothing, solved: nothing, phase: nothing, rewound: nothing, finished: nothing, missed: nothing, ...on }, mulberry(seed));
  s.phase = 'alone'; s.showing = false; s.reset(); return s;
};
const solve = (s: Session): void => {
  const p = must(s.puzzle.answer[0]);
  s.game.cur = { ...p };
  s.game.onLock({ type: p.t, piece: p, cells: [], before: s.game.board, cleared: [], lines: 2, spin: 'full', straight: false, stuck: true, presses: 1, ms: 1, newHoles: 0, allClear: false });
};
test('the coach only steps in when asked', () => {
  const s = alone('slot'), { puzzle } = s;
  s.done = 3;
  play(s.game, ['holdLeft']); assert.strictEqual(s.done, 3);
  play(s.game, ['holdLeft']); assert.strictEqual(s.done, 0);
  for (let i = 0; i < 10; i++) play(s.game, ['holdLeft']);
  assert.strictEqual(s.misses, 12); assert.ok(!s.showing); assert.strictEqual(s.puzzle, puzzle);
  s.help(); assert.ok(s.showing); assert.strictEqual(s.puzzle, puzzle);
});
test('five boards in a row pass, each within two attempts', () => {
  const s = alone('slot');
  for (let i = 0; i < 4; i++) { play(s.game, ['holdLeft']); solve(s); }
  assert.strictEqual(s.done, 4); assert.strictEqual(s.phase, 'alone');
  solve(s); assert.strictEqual(s.phase, 'timed');
  const t = alone('slot');
  solve(t); play(t.game, ['holdLeft']); play(t.game, ['holdLeft']); solve(t);
  assert.strictEqual(t.done, 0);
});
test('restarting a board after placing a piece counts as an attempt', () => {
  const s = alone('clean');
  s.retry(); assert.strictEqual(s.misses, 0);
  play(s.game, ['holdLeft']); s.retry(); assert.strictEqual(s.misses, 1);
});
function clock(times: (number | null)[], grade: 'C' | 'D' = 'D'): { s: Session; got: Result[] } {
  const got: Result[] = [], s = new Session('slot', true, { placed: nothing, solved: nothing, phase: nothing, rewound: nothing, missed: nothing, finished: r => { got.push(r); } }, mulberry(4), grade);
  s.phase = 'timed'; s.showing = false;
  for (const t of times) {
    if (s.over || s.marks.filter(m => m === 'miss').length >= 3) break;
    s.tick((t ?? 1) * 1000);
    if (t === null) { s.game.hardDrop(); continue; }
    s.game.cur = { ...must(s.puzzle.answer[0]) };
    s.game.onLock({ type: 'T', piece: must(s.puzzle.answer[0]), cells: [], before: s.game.board, cleared: [], lines: 2, spin: 'full', straight: false, stuck: true, presses: 1, ms: 1, newHoles: 0, allClear: false });
  }
  return { s, got };
}
test('a grade needs four of the last five in time and first try', () => {
  assert.strictEqual(must(clock([3, 3, 3, 3]).got[0]).grade, 'C');
  assert.strictEqual(must(clock([1.2, 1.2, 1.2, 1.2]).got[0]).grade, 'A');
  assert.strictEqual(must(clock([1, 9, 1, 1, 3]).got[0]).grade, 'C');
  assert.strictEqual(clock([1, null, 1, null, 1, 1]).got.length, 0);
  assert.strictEqual(clock([3, 3, 3, 3, 3, 3], 'C').got.length, 0);
  assert.strictEqual(must(clock(Array<number>(14).fill(9)).got[0]).grade, null);
  assert.strictEqual(clock([null, null, null]).s.phase, 'alone');
});
test.each(['clean', 'moving', 'deep'] as const)('%s rewinds on request to the placement that lost the board', id => {
  for (let seed = 1; seed <= 6; seed++) {
    const got: Review[] = [], s = alone(id, { rewound: r => { got.push(r); } }, seed), { puzzle } = s;
    for (let i = 0; i < 40 && s.misses < 2; i++) play(s.game, ['holdLeft']);
    assert.strictEqual(got.length, 0); assert.strictEqual(s.misses, 2); assert.strictEqual(s.puzzle, puzzle);
    s.help();
    const r = must(got[0]);
    assert.ok(r.frames.length >= 2 && r.frames.length <= 4); assert.notDeepEqual(r.mine, r.better); assert.ok(r.need < r.left + 1);
    s.rewind();
    assert.deepEqual(s.game.board, r.before); assert.deepEqual(s.game.queue, r.queue); assert.strictEqual(s.puzzle, puzzle);
    for (let i = 0; i < 12 && s.puzzle === puzzle; i++) {
      const p = must(must(digPlan(s.game.save(), must(puzzle.pieces) - s.game.pieces))[0]);
      if (s.game.cur?.t !== p.t) s.game.swap();
      assert.strictEqual(s.game.cur?.t, p.t);
      s.game.cur = p; s.game.lock();
    }
    assert.notStrictEqual(s.puzzle, puzzle); assert.strictEqual(s.done, 0); assert.strictEqual(got.length, 1);
  }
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
  assert.ok(!suggest({ slot: 'X' }, 'tspins').includes('slot'));
});
test('saved progress survives a round trip and junk', () => {
  const p = { ...newProfile(), goal: 'tspins' as const, grades: { slot: 'B' as const }, best: { slot: 2.5 }, first: { slot: 3 }, climb: [[1, 2]] as [number, number][], at: 5 };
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
