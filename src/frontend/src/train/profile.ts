import { BRANCHES, isGoal, isId, isLetter, points, raise } from './tree';
import type { AllPasses, Goal, Id, Letter, Passes } from './tree';
import { gradeLog } from './rate';

export type Mark = 0 | 1 | 2;
export interface RunLog { at: number; ms: number; doubles: number; attack: number | null; paused: number; pauses: number; extra: number; gaps: number; bars: [ms: number, mark: Mark][] }
export interface Profile {
  v: 2; goal: Goal | null; grades: Partial<Record<Id, Letter>>; best: Partial<Record<Id, number>>; first: Partial<Record<Id, number>>; climb: [sets: number, points: number][];
  ticked: Id[]; runs: RunLog[]; twists: number[]; quads: number[]; passes: AllPasses; sets: number; at: number;
}
export const KEEP_RUNS = 60, KEEP_CLIMB = 400;
export const newProfile = (): Profile => ({ v: 2, goal: null, grades: {}, best: {}, first: {}, climb: [], ticked: [], runs: [], twists: [], quads: [], passes: {}, sets: 0, at: 0 });
export type Json = Record<string, unknown>;
export const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
export const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const ALL_IDS: readonly Id[] = BRANCHES.flatMap(b => b.columns.flatMap(c => c.ids));

export function parseProfile(raw: unknown): Profile {
  const p = newProfile();
  if (!isRecord(raw) || raw['v'] !== 2) return p;
  const grades = isRecord(raw['grades']) ? raw['grades'] : {}, best = isRecord(raw['best']) ? raw['best'] : {};
  for (const id of ALL_IDS) {
    const g = grades[id], b = num(best[id]);
    if (isLetter(g)) p.grades[id] = g;
    if (b > 0) p.best[id] = b;
  }
  const first = isRecord(raw['first']) ? raw['first'] : null;
  if (!first) delete p.best.keys;
  for (const id of ALL_IDS) { const f = first ? num(first[id]) : p.best[id] ?? 0; if (f > 0) p.first[id] = f; }
  p.goal = isGoal(raw['goal']) ? raw['goal'] : null;
  p.ticked = first ? list(raw['ticked']).filter(isId) : [];
  p.twists = list(raw['twists']).map(v => num(v)).filter(v => v > 0);
  p.quads = list(raw['quads']).map(v => num(v)).filter(v => v > 0);
  const passes = isRecord(raw['passes']) ? raw['passes'] : null;
  for (const id of ALL_IDS) { const [c, b, a, s] = list(passes?.[id]).map(v => num(v)), got: Passes = [c ?? 0, b ?? 0, a ?? 0, s ?? 0]; if (got.some(n => n > 0)) p.passes[id] = got; }
  p.sets = num(raw['sets']); p.at = num(raw['at']);
  p.climb = list(raw['climb']).filter((c): c is unknown[] => Array.isArray(c)).map((c): [number, number] => [num(c[0]), num(c[1])]).slice(-KEEP_CLIMB);
  p.runs = list(raw['runs']).filter(isRecord).slice(-KEEP_RUNS).map(r => ({
    at: num(r['at']), ms: num(r['ms']), doubles: num(r['doubles']), attack: typeof r['attack'] === 'number' ? num(r['attack']) : null, paused: num(r['paused']), pauses: num(r['pauses']), extra: num(r['extra']), gaps: num(r['gaps']),
    bars: list(r['bars']).filter((b): b is unknown[] => Array.isArray(b)).map((b): [number, Mark] => [num(b[0]), b[1] === 1 ? 1 : b[1] === 2 ? 2 : 0]),
  })).filter(r => r.ms > 0);
  if (!passes) for (const run of p.runs) raise(p.grades, gradeLog(run));
  if (p.climb.length === 0 && Object.keys(p.grades).length > 0) p.climb.push([p.sets, points(p.grades, p.passes)]);
  return p;
}
export function noteClimb(p: Profile): void {
  const now = points(p.grades, p.passes), last = p.climb.at(-1);
  if (last?.[0] === p.sets) last[1] = Math.max(last[1], now); else p.climb = [...p.climb, [p.sets, now] as [number, number]].slice(-KEEP_CLIMB);
}
