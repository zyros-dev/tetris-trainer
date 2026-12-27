import { ROWS, W, at, holes, place } from '../engine/game';
import type { Board, Cell, Piece, Snapshot, Type } from '../engine/game';
import { cleanSpots, deepWells, digOut } from '../engine/solver';

export const FOLLOW = 2;
export interface Review { frames: Board[]; before: Board; mine: Piece; better: Piece; swap: boolean; why: string; left: number; need: number; queue: Type[]; hold: Type | null }

export function digPlan(s: Snapshot, limit: number, first: Type | null = null): Piece[] | null {
  const queue = s.type === null ? s.queue : [s.type, ...s.queue];
  const plain = first === null || first === queue[0] ? digOut(s.board, queue.slice(0, limit)) : null;
  return plain ?? digOut(s.board, queue, 30, { hold: s.hold, limit, first });
}
export function nextHole(b: Board): Cell[] {
  const y = b.findIndex(r => r.includes('x'));
  return y < 0 ? [] : Array.from({ length: W }, (_, x): Cell => [x, y]).filter(([x]) => at(b, x, y) === 0);
}
const covering = (b: Board): number => new Set(nextHole(b).flatMap(([x, y]) => Array.from({ length: y }, (_, k) => k).filter(k => at(b, x, k) !== 0))).size;
const garbage = (b: Board): number => b.filter(r => r.includes('x')).length;
const some = (n: number, one: string, many: string): string => `${String(n)} ${n === 1 ? one : many}`;

export function explain(before: Board, mine: Piece, better: Piece, next: Type | null): string {
  const a = place(before, mine), b = place(before, better), rowsA = garbage(a.board), rowsB = garbage(b.board), coverA = covering(a.board), coverB = covering(b.board);
  if (rowsB < rowsA) return `B clears ${some(rowsA - rowsB, 'garbage row', 'garbage rows')} right away. A leaves ${rowsA - rowsB === 1 ? 'it' : 'them'} for later.`;
  if (coverA > coverB && rowsA === rowsB) return coverB === 0 ? `A covers the next hole, so you have to clear ${some(coverA, 'row', 'rows')} before you can dig again. B keeps it open.` : `A puts more on top of the next hole: ${some(coverA, 'row', 'rows')} to clear first, against ${String(coverB)} with B.`;
  const gapsA = holes(a.board), gapsB = holes(b.board);
  if (gapsA > gapsB) return `A leaves ${some(gapsA - gapsB, 'more covered gap', 'more covered gaps')} than B, and each one has to be dug out too.`;
  const wellsA = deepWells(a.board), wellsB = deepWells(b.board);
  if (wellsA > wellsB) return 'A leaves another deep well, which only an I piece fills well. B keeps the top flatter.';
  if (next !== null) {
    const fitA = cleanSpots(a.board, next).length, fitB = cleanSpots(b.board, next).length;
    if (fitB > fitA) return `The ${next} comes next. After A it has ${fitA === 0 ? 'nowhere to go' : some(fitA, 'spot', 'spots')} without covering a gap. After B it has ${String(fitB)}.`;
  }
  if (b.cleared.length > a.cleared.length) return `B clears ${some(b.cleared.length, 'row', 'rows')} now, so the hole is closer.`;
  return 'Both look fine right now. B leaves a shape that the pieces after it fit into.';
}
export function review(past: Snapshot[], played: Piece[], now: Board, lost: number, limit: number): Review | null {
  const from = past[lost], mine = played[lost];
  if (!from || !mine) return null;
  const same = digPlan(from, limit - lost, mine.t), plan = same ?? digPlan(from, limit - lost), better = plan?.[0];
  if (!plan || !better) return null;
  return {
    frames: [now, ...past.slice(lost).reverse().map(s => s.board)], before: from.board, mine, better, swap: better.t !== mine.t,
    why: explain(from.board, mine, better, from.queue[0] ?? null), left: limit - lost - 1, need: plan.length - 1, queue: from.queue, hold: from.hold,
  };
}
export const bottom = (b: Board): number => Math.min(ROWS, Math.max(6, ROWS - Math.max(0, b.findIndex(r => r.some(Boolean))) + 1));
