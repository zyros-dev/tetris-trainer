// Short looping animations for the lesson panel: { board, cur, mark, key, ms } frames.
import { emptyBoard, put, spawn, shift, rotate, drop, cellsOf, place, ROWS, W } from '../engine/game';
import type { Board, Cell, Piece, Type } from '../engine/game';
import { finesse, tspinDoubles, solveAllClear } from '../engine/solver';
import type { Key, Spot } from '../engine/solver';
import type { Drill, Skill } from './drills';

export interface Frame { board: Board; cur?: Piece; target?: Cell[]; mark?: { cells: Cell[]; bad?: boolean }; key?: string | undefined; ms: number }

const KEY: Partial<Record<Key, string>> = { left: 'left', right: 'right', holdLeft: 'hold left', holdRight: 'hold right', cw: 'turn right', ccw: 'turn left', soft: 'soft drop' };
const step = (b: Board, p: Piece, k: Key): Piece => {
  if (k === 'cw') return rotate(b, p, 1) ?? p;
  if (k === 'ccw') return rotate(b, p, -1) ?? p;
  const d = k === 'left' || k === 'holdLeft' ? -1 : 1; let n = shift(b, p, d) ?? p;
  if (k.startsWith('hold')) for (let m: Piece | null; (m = shift(b, n, d));) n = m;
  return n;
};
const up = (t: Type): Piece => ({ ...spawn(t), y: ROWS - 10 });
export function keyFrames(t: Type, keys: Key[], print: Piece): Frame[] {
  const b = emptyBoard(); let p = up(t); const at = cellsOf(drop(b, print)), out: Frame[] = [{ board: b, cur: p, target: at, ms: 650 }];
  for (const k of keys) { p = step(b, p, k); out.push({ board: b, cur: p, target: at, key: KEY[k], ms: 750 }); }
  p = drop(b, p);
  return [...out, { board: b, cur: p, key: 'drop', mark: { cells: cellsOf(p) }, ms: 1300 }];
}
// Follows a solver path, skipping dull single steps down.
export function pathFrames(b: Board, t: Type, s: Spot): Frame[] {
  const out: Frame[] = [{ board: b, cur: up(t), ms: 500 }];
  for (const [k, p] of s.path) if (k !== 'down') out.push({ board: b, cur: p.y < ROWS - 11 ? { ...p, y: ROWS - 10 } : p, key: KEY[k], ms: k === 'cw' || k === 'ccw' ? 800 : 300 });
  const end = drop(b, s.p);
  return [...out, { board: b, cur: end, mark: { cells: cellsOf(end) }, ms: 900 }];
}
const from = (rows: string[]): Board => { const b = emptyBoard(); rows.forEach((r, i) => { for (let x = 0; x < W; x++) if (r[x] === 'x') put(b, x, ROWS - rows.length + i, 'x'); }); return b; };

export function lessonFrames(skill: Skill, drill?: Drill): Frame[] {
  if (skill === 'finesse') {
    const puzzle = drill?.puzzle, t = puzzle?.queue[0], answer = t && finesse(t).get(puzzle.print ?? '');
    if (t && answer) return keyFrames(t, answer.keys, answer.p);
    const o = [...finesse('L').values()].find(v => v.keys.length === 3 && v.keys.includes('holdRight')) ;
    return o ? keyFrames('L', o.keys, o.p) : [];
  }
  if (skill === 'clean') {
    const b = from(['xxx.......', 'xxxx..xx..', 'xxxxxxxxx.']);
    const bad = drop(b, { t: 'J', r: 0, x: 3, y: ROWS - 10 }), good = drop(b, { t: 'O', r: 0, x: 4, y: ROWS - 10 });
    return [{ board: b, cur: { ...bad, y: ROWS - 10 }, ms: 700 }, { board: b, cur: bad, mark: { cells: cellsOf(bad), bad: true }, key: 'covers a gap', ms: 1500 }, { board: b, cur: { ...good, y: ROWS - 10 }, ms: 700 }, { board: b, cur: good, mark: { cells: cellsOf(good) }, key: 'fills it', ms: 1500 }];
  }
  if (skill === 'pace') {
    let b = emptyBoard(); const out: Frame[] = [];
    for (const [t, r, x] of [['L', 0, 0], ['J', 0, 3], ['O', 0, 6], ['I', 1, 7]] as [Type, number, number][]) {
      const p = { t, r, x, y: ROWS - 10 }, e = drop(b, p);
      out.push({ board: b, cur: p, key: 'look ahead', ms: 380 }, { board: b, cur: e, key: 'drop', ms: 380 }); b = place(b, e).board;
    }
    return [...out, { board: b, ms: 500 }];
  }
  if (skill === 'tspin') {
    const b = from(['xxxx......', 'xxx...xxxx', 'xxxx.xxxxx']), s = tspinDoubles(b)[0];
    return s ? [...pathFrames(b, 'T', s), { board: place(b, s.p).board, key: 'two lines', ms: 1000 }] : [];
  }
  const w = 3, b0 = emptyBoard(); for (let y = ROWS - 4; y < ROWS; y++) for (let x = 0; x < W; x++) if (x < 4 || x >= 4 + w) put(b0, x, y, 'x');
  for (const q of [['L', 'J', 'I'], ['J', 'I', 'L'], ['I', 'L', 'J'], ['O', 'I', 'J'], ['I', 'I', 'I']] as Type[][]) {
    const sol = solveAllClear(b0, q, 4); if (!sol) continue;
    let b = b0; const out: Frame[] = [];
    for (const s of sol) { out.push({ board: b, cur: { ...s.p, y: ROWS - 10 }, ms: 600 }, { board: b, cur: s.p, mark: { cells: cellsOf(s.p) }, ms: 800 }); b = place(b, s.p).board; }
    return [...out, { board: b, key: 'all clear', ms: 1200 }];
  }
  return [];
}
// When someone is stuck, show the answer to the exact board in front of them.
export function answerFrames(drill: Drill): Frame[] {
  if (drill.skill === 'finesse') return lessonFrames('finesse', drill);
  if ((drill.skill === 'tspin' || drill.skill === 'allclear') && drill.solution && drill.game.cur) return pathFrames(drill.game.board, drill.game.cur.t, drill.solution);
  return lessonFrames(drill.skill);
}
