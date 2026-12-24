import { assert, test } from 'vitest';
import { Game, TYPES, ROWS, W, emptyBoard, holes, spawn, drop, mulberry, place } from '../src/engine/game';
import type { LockInfo } from '../src/engine/game';
import { finesse, footprint, extraPresses, reachable, tspinDoubles, solveAllClear, cleanSpots } from '../src/engine/solver';
import type { Key } from '../src/engine/solver';
import { Drill, SKILLS, tspinPuzzle, allClearPuzzle } from '../src/coach/drills';
import type { Skill } from '../src/coach/drills';

const DO: Record<Key, (g: Game) => void> = { left: g => g.move(-1), right: g => g.move(1), cw: g => g.turn(1), ccw: g => g.turn(-1),
  holdLeft: g => { g.move(-1); while (g.move(-1, true)); }, holdRight: g => { g.move(1); while (g.move(1, true)); },
  down: g => { g.soft = 1000; g.tick(1); g.soft = 0; }, soft: g => { g.soft = 40; g.tick(1000); g.soft = 0; } };
const play = (g: Game, path: Key[]) => { path.forEach(k => DO[k](g)); g.hardDrop(); };

test('7-bag deals every piece once per bag', () => {
  const g = new Game({ seed: 3, gravity: 0 }), seq = [g.cur!.t, ...g.queue];
  assert.deepEqual([...seq.slice(0, 7)].sort(), [...TYPES].sort());
});
test('hold works once per piece', () => {
  const g = new Game({ seed: 1, gravity: 0 }), a = g.cur!.t;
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
    let info!: LockInfo; const g = new Game({ queue: [t], gravity: 0, onLock: i => (info = i) });
    play(g, keys);
    assert.strictEqual(footprint(info.piece), footprint(p)); assert.strictEqual(extraPresses(info), 0);
  }
});
test('wasted taps are counted', () => {
  let info!: LockInfo; const g = new Game({ queue: ['O'], gravity: 0, onLock: i => (info = i) });
  play(g, ['left', 'left', 'left', 'left']); assert.strictEqual(extraPresses(info), 3);
});
test('holes and line clears', () => {
  const b = emptyBoard(); for (let x = 0; x < W - 1; x++) b[ROWS - 1][x] = 'x';
  assert.strictEqual(holes(place(b, drop(b, spawn('O'))).board), 0);
  const g = new Game({ board: b, queue: ['I'], gravity: 0 }); play(g, ['cw', 'holdRight']);
  assert.strictEqual(g.lines, 1);
});
test('piece locks by itself under gravity', () => {
  const g = new Game({ seed: 2, gravity: 20 }); for (let i = 0; i < 300; i++) g.tick(16);
  assert.ok(g.pieces >= 1);
});
test('T-spin puzzles are solvable with real inputs', () => {
  const rnd = mulberry(5);
  for (let i = 0; i < 40; i++) {
    const { board, queue } = tspinPuzzle(i % 2 === 1, rnd);
    let last!: LockInfo; const g = new Game({ board, queue, gravity: 0, onLock: x => (last = x) });
    if (queue.length === 2) play(g, reachable(g.board, queue[0]).find(s => tspinDoubles(place(g.board, s.p).board).length)!.path.map(k => k[0]));
    const path = tspinDoubles(g.board)[0].path.map(k => k[0]);
    play(g, path); assert.strictEqual(last.spin, 'full'); assert.strictEqual(last.lines, 2);
  }
});
test('all-clear puzzles are solvable with real inputs', () => {
  const rnd = mulberry(9);
  for (let i = 0; i < 16; i++) {
    const { board, queue, height } = allClearPuzzle(3 + i % 2, rnd);
    let last!: LockInfo; const g = new Game({ board, queue, gravity: 0, onLock: x => (last = x) });
    for (const s of solveAllClear(board, queue, height!)!) play(g, s.path.map(k => k[0]));
    assert.ok(last.allClear);
  }
});
test('every drill can be passed at every level by following its own answer', () => {
  for (const skill of Object.keys(SKILLS) as Skill[]) for (let level = 0; level < 3; level++) {
    let passed = false; const missed: string[] = [];
    const d = new Drill(skill, level, 1.5, { hit() {}, miss: w => missed.push(w), pass: () => (passed = true) }, mulberry(level + 11));
    for (let i = 0; i < 400 && !passed; i++) {
      const g = d.game; let path: Key[];
      if (skill === 'finesse') path = d.puzzle.keys!;
      else if (skill === 'clean' || skill === 'pace') {
        let s = cleanSpots(g.board, g.cur!.t).sort((a, b) => b.p.y - a.p.y)[0];
        if (!s && g.swap()) s = cleanSpots(g.board, g.cur!.t).sort((a, b) => b.p.y - a.p.y)[0];
        path = s ? s.keys : [];
      } else { d.hint = true; d.showHint(); path = d.solution!.path.map(k => k[0]); }
      play(g, path);
    }
    assert.ok(passed, `${skill} ${level}: ${missed.slice(0, 5)}`);
  }
});
test('drills reject bad answers', () => {
  const why: string[] = []; const d = new Drill('finesse', 0, 1, { hit() {}, miss: w => why.push(w), pass() {} }, mulberry(1));
  play(d.game, ['left', 'right', ...d.puzzle.keys!]); assert.match(why[0], /2 extra presses/); assert.strictEqual(d.streak, 0);
  const c = new Drill('pace', 0, 2, { hit() {}, miss: w => why.push(w), pass() {} }, mulberry(1));
  c.game.tick(5000); c.game.hardDrop(); assert.strictEqual(why[1], 'Too slow');
});
