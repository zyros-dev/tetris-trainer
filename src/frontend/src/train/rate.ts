import type { RunLog } from './profile';
import { letter } from './tree';
import type { Id, Letter } from './tree';

const PACE: readonly (readonly [rank: string, piecesPerSecond: number])[] = [['D', 0.72], ['D+', 0.77], ['C-', 0.81], ['C', 0.9], ['C+', 1], ['B-', 1.04], ['B', 1.11], ['B+', 1.14], ['A-', 1.21], ['A', 1.36], ['A+', 1.41], ['S-', 1.53], ['S', 1.67], ['S+', 1.81], ['SS', 2.09], ['U', 2.49], ['X', 2.98], ['X+', 3.53]];
export const pace = (pieces: number, ms: number): number => pieces / Math.max(1, ms) * 1000;
export const paceRank = (perSecond: number): string => PACE.reduce((best, p) => (Math.abs(p[1] - perSecond) < Math.abs(best[1] - perSecond) ? p : best)) [0];
const cap = (l: Letter): Letter => (l === 'A' || l === 'S' ? 'B' : l);
export const capped = (g: Partial<Record<Id, Letter>>): Partial<Record<Id, Letter>> => Object.fromEntries(Object.entries(g).map(([id, l]) => [id, cap(l)]));
export function gradeLog(run: RunLog): Partial<Record<Id, Letter>> {
  const n = run.bars.length;
  if (n < 60) return {};
  return capped({ gaps: letter(run.gaps / n, [0.03, 0.07, 0.12]), plan: letter(-pace(n, run.ms), [-1.5, -1.05, -0.8]), keys: letter(run.extra / n, [0.05, 0.14, 0.28]) });
}
