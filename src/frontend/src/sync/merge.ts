import { ALL_IDS, KEEP_RUNS } from '../train/profile';
import type { Profile } from '../train/profile';
import { LADDER, raise } from '../train/tree';
import type { AllPasses } from '../train/tree';

export function reconcile(saved: Profile, local: Profile): Profile {
  const newest = local.at >= saved.at ? local : saved, older = newest === local ? saved : local;
  const best = { ...older.best, ...newest.best };
  for (const id of ALL_IDS) { const a = saved.best[id], b = local.best[id]; if (a !== undefined && b !== undefined) best[id] = Math.min(a, b); }
  const grades = { ...older.grades };
  raise(grades, newest.grades);
  const passes: AllPasses = {};
  for (const id of ALL_IDS) { const a = saved.passes[id], b = local.passes[id]; if (a ?? b) passes[id] = LADDER.map((_, i) => Math.max(a?.[i] ?? 0, b?.[i] ?? 0)); }
  const climb = local.climb.length >= saved.climb.length ? local.climb : saved.climb;
  const runs = new Map([...saved.runs, ...local.runs].map(r => [r.at, r]));
  return {
    ...newest, best, grades, passes, climb, quads: [...new Set([...saved.quads, ...local.quads])], first: { ...newest.first, ...older.first }, goal: newest.goal ?? older.goal,
    runs: [...runs.values()].sort((a, b) => a.at - b.at).slice(-KEEP_RUNS),
    twists: [...new Set([...saved.twists, ...local.twists])], sets: Math.max(saved.sets, local.sets),
  };
}
export const adoptGuest = reconcile;
