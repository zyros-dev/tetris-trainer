// The player's saved progress. Anything read from storage or the server goes through parseProfile.
import type { Skill } from './drills';

export type Goal = 'sprint' | 'versus' | 'allclear';
export interface PieceLog { ms: number; extra: number; straight: boolean; gap: boolean }
export interface TimelineEntry { at: number; text: string }
export interface Profile {
  v: 1; goal: Goal | null; levels: Record<Skill, number>; recent: PieceLog[];
  pieces: number; lines: number; tspins: number; allClears: number;
  runMs: number; runLines: number; best40: number | null; timeline: TimelineEntry[]; last: Skill | null;
}
export const KEEP_RECENT = 200, KEEP_TIMELINE = 50;

export const newProfile = (): Profile => ({
  v: 1, goal: null, levels: { finesse: 0, clean: 0, pace: 0, tspin: 0, allclear: 0 }, recent: [],
  pieces: 0, lines: 0, tspins: 0, allClears: 0, runMs: 0, runLines: 0, best40: null, timeline: [], last: null,
});

export type Json = Record<string, unknown>;
export const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
export const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isRecord) : []);
export const isGoal = (v: unknown): v is Goal => v === 'sprint' || v === 'versus' || v === 'allclear';
const isSkill = (v: unknown): v is Skill => v === 'finesse' || v === 'clean' || v === 'pace' || v === 'tspin' || v === 'allclear';

export function parseProfile(raw: unknown): Profile {
  const p = newProfile();
  if (!isRecord(raw)) return p;
  const levels = isRecord(raw['levels']) ? raw['levels'] : {};
  const level = (k: Skill): number => Math.min(3, Math.floor(num(levels[k])));
  return {
    v: 1,
    goal: isGoal(raw['goal']) ? raw['goal'] : null,
    levels: { finesse: level('finesse'), clean: level('clean'), pace: level('pace'), tspin: level('tspin'), allclear: level('allclear') },
    recent: list(raw['recent']).slice(-KEEP_RECENT).map(r => ({ ms: num(r['ms']), extra: num(r['extra']), straight: r['straight'] === true, gap: r['gap'] === true })),
    pieces: num(raw['pieces']), lines: num(raw['lines']), tspins: num(raw['tspins']), allClears: num(raw['allClears']),
    runMs: num(raw['runMs']), runLines: num(raw['runLines']),
    best40: num(raw['best40']) > 0 ? num(raw['best40']) : null,
    timeline: list(raw['timeline']).slice(0, KEEP_TIMELINE).map(e => ({ at: num(e['at']), text: typeof e['text'] === 'string' ? e['text'] : '' })),
    last: isSkill(raw['last']) ? raw['last'] : null,
  };
}
