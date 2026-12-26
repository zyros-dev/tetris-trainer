import type { RunLog } from './profile';
import type { Id, Letter } from './tree';
import { RANKS, letter, rank } from './tree';

const PACE: readonly (readonly [rank: string, piecesPerSecond: number])[] = [['D', 0.72], ['D+', 0.77], ['C-', 0.81], ['C', 0.9], ['C+', 1], ['B-', 1.04], ['B', 1.11], ['B+', 1.14], ['A-', 1.21], ['A', 1.36], ['A+', 1.41], ['S-', 1.53], ['S', 1.67], ['S+', 1.81], ['SS', 2.09], ['U', 2.49], ['X', 2.98], ['X+', 3.53]];
export const pace = (pieces: number, ms: number): number => pieces / Math.max(1, ms) * 1000;
export const paceRank = (perSecond: number): string => PACE.reduce((best, p) => (Math.abs(p[1] - perSecond) < Math.abs(best[1] - perSecond) ? p : best))[0];
const plain = (name: string): Letter => RANKS.find(r => r === name.replace(/[+-]/, '')) ?? 'D';
export const SPEEDS: Record<Letter, number> = { D: 0.7, C: 0.9, B: 1.1, A: 1.4, S: 1.7, SS: 2.1, U: 2.5, X: 3 };
export function usualSpeed(runs: readonly RunLog[]): { perSecond: number; rank: Letter } | null {
  const all = runs.filter(r => r.bars.length >= 60).map(r => pace(r.bars.length, r.ms));
  if (all.length === 0) return null;
  const middle = (some: number[]): number => [...some].sort((a, b) => a - b)[Math.floor((some.length - 1) / 2)] ?? 0;
  const perSecond = all.length < 3 ? middle(all) : Math.max(...all.slice(2).map((_, i) => middle(all.slice(i, i + 3))));
  return { perSecond, rank: plain(paceRank(perSecond)) };
}
const cap = (l: Letter): Letter => (rank(l) > rank('B') ? 'B' : l);
export const capped = (g: Partial<Record<Id, Letter>>): Partial<Record<Id, Letter>> => Object.fromEntries(Object.entries(g).map(([id, l]) => [id, cap(l)]));
export function gradeLog(run: RunLog): Partial<Record<Id, Letter>> {
  const n = run.bars.length;
  if (n < 60) return {};
  return capped({ gaps: letter(run.gaps / n, [0.03, 0.07, 0.12]), plan: letter(-pace(n, run.ms), [-1.5, -1.05, -0.8]), keys: letter(run.extra / n, [0.05, 0.14, 0.28]) });
}
