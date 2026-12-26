// Turns recent play into measurements, then picks the one thing most worth practising.
import { MAX_LEVEL } from './drills';
import type { Skill } from './drills';
import { KEEP_RECENT, KEEP_TIMELINE } from './profile';
import type { Goal, PieceLog, Profile } from './profile';
import type { LockInfo } from '../engine/game';
export interface Measures { n: number; pps: number; finesse: number; extra: number; clean: number; gaps: number }
export const GOALS: Record<Goal, { name: string; line: string; skills: Skill[]; pps: number }> = {
  sprint: { name: 'Play faster', line: 'Clear 40 lines in less time', skills: ['finesse', 'clean', 'pace'], pps: 2.5 },
  versus: { name: 'Beat other players', line: 'Hit harder with T-spins', skills: ['clean', 'tspin', 'finesse', 'pace'], pps: 1.8 },
  allclear: { name: 'Get all clears', line: 'Empty the whole board', skills: ['clean', 'allclear', 'finesse'], pps: 1.5 },
};
export const GOAL_LIST: readonly Goal[] = ['sprint', 'versus', 'allclear'];
const WINDOW = 40;
export const FIRST_CHECK = 20, GAP = 30;

export function record(p: Profile, info: LockInfo, extra: number): PieceLog {
  const piece: PieceLog = { ms: Math.round(info.ms), extra, straight: info.straight, gap: info.newHoles > 0 };
  p.recent.push(piece);
  if (p.recent.length > KEEP_RECENT) p.recent.shift();
  p.pieces++; p.lines += info.lines; p.runMs += info.ms; p.runLines += info.lines;
  if (info.spin && info.lines > 0) p.tspins++;
  if (info.allClear) p.allClears++;
  if (p.runLines >= 40) {
    const s = Math.round(p.runMs / 100) / 10;
    if (p.best40 === null || s < p.best40) { p.best40 = s; log(p, `New best: 40 lines in ${clock(s)}`); }
    p.runLines = 0; p.runMs = 0;
  }
  return piece;
}
export const clock = (s: number): string => s >= 60 ? `${String(Math.floor(s / 60))}:${(s % 60).toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)}s`;
export function log(p: Profile, text: string): void { p.timeline.unshift({ at: Date.now(), text }); p.timeline.length = Math.min(p.timeline.length, KEEP_TIMELINE); }

export function measure(p: Profile): Measures | null {
  const r = p.recent.slice(-WINDOW), n = r.length;
  if (n < 10) return null;
  const straight = r.filter(x => x.straight), ms = r.reduce((a, x) => a + x.ms, 0) / n;
  return {
    n, pps: 1000 / Math.max(ms, 1),
    finesse: straight.length > 0 ? straight.filter(x => x.extra === 0).length / straight.length : 1,
    extra: straight.reduce((a, x) => a + x.extra, 0),
    clean: r.filter(x => !x.gap).length / n, gaps: r.filter(x => x.gap).length,
  };
}
// 0 = needs work, 1 = good enough for this goal.
export function scores(p: Profile, m = measure(p)): Record<Skill, number> {
  const lv = (s: Skill): number => p.levels[s] / MAX_LEVEL;
  return { finesse: m ? Math.min(1, m.finesse / 0.95) : 0, clean: m ? Math.min(1, m.clean / 0.97) : 0, pace: m ? Math.min(1, m.pps / GOALS[p.goal ?? 'sprint'].pps) : 0, tspin: lv('tspin'), allclear: lv('allclear') };
}
export function nextSkill(p: Profile): Skill | null {
  const m = measure(p);
  if (!m || !p.goal) return null;
  const s = scores(p, m), steady = m.clean >= 0.7;
  const list = GOALS[p.goal].skills
    .filter(k => p.levels[k] < MAX_LEVEL || s[k] < 0.75)
    .filter(k => steady || (k !== 'tspin' && k !== 'allclear' && k !== 'pace'))
    .map(k => ({ k, v: s[k] + p.levels[k] * 0.12 + (p.last === k ? 0.5 : 0) }))
    .filter(o => s[o.k] < 1 || p.levels[o.k] < 1);
  return list.sort((a, b) => a.v - b.v)[0]?.k ?? null;
}
export function reason(p: Profile, skill: Skill): string {
  const m = measure(p);
  const count = (n: number, one: string): string => `${String(n)} ${one}${n === 1 ? '' : 's'}`;
  if (m && skill === 'finesse' && m.extra > 0) return `${count(m.extra, 'extra key press').replace('presss', 'presses')} in your last ${String(m.n)} pieces.`;
  if (m && skill === 'clean' && m.gaps > 0) return `You covered a gap ${m.gaps === 1 ? 'once' : `${String(m.gaps)} times`} in your last ${String(m.n)} pieces.`;
  if (m && skill === 'pace') return `You place ${m.pps.toFixed(1)} pieces a second. Let's nudge that up.`;
  return { finesse: 'Every spot on the board has a shortest route.', clean: 'A flat, open surface keeps every piece useful.', pace: 'Steady beats rushed.', tspin: 'Two lines, but it hits like four.', allclear: 'Learn to see how the last pieces fit.' }[skill];
}
