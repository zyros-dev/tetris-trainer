// Combining two copies of someone's progress.
import { KEEP_TIMELINE } from '../coach/profile';
import type { Profile, TimelineEntry } from '../coach/profile';

function timelines(a: TimelineEntry[], b: TimelineEntry[]): TimelineEntry[] {
  const seen = new Map([...a, ...b].map(e => [`${String(e.at)} ${e.text}`, e]));
  return [...seen.values()].sort((x, y) => y.at - x.at).slice(0, KEEP_TIMELINE);
}
const best = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));

function combine(saved: Profile, local: Profile, counts: (a: number, b: number) => number): Profile {
  const newest = local.pieces > 0 ? local : saved;
  return {
    ...newest,
    goal: local.goal ?? saved.goal,
    last: local.last ?? saved.last,
    levels: {
      finesse: Math.max(saved.levels.finesse, local.levels.finesse), clean: Math.max(saved.levels.clean, local.levels.clean),
      pace: Math.max(saved.levels.pace, local.levels.pace), tspin: Math.max(saved.levels.tspin, local.levels.tspin),
      allclear: Math.max(saved.levels.allclear, local.levels.allclear),
    },
    pieces: counts(saved.pieces, local.pieces), lines: counts(saved.lines, local.lines),
    tspins: counts(saved.tspins, local.tspins), allClears: counts(saved.allClears, local.allClears),
    best40: best(saved.best40, local.best40), timeline: timelines(saved.timeline, local.timeline),
  };
}
/** A guest signs in: what they did as a guest is new, so totals add up. */
export const adoptGuest = (saved: Profile, guest: Profile): Profile => combine(saved, guest, (a, b) => a + b);
/** Two devices, one account: both copies share history, so totals must not be added. */
export const reconcile = (saved: Profile, local: Profile): Profile => combine(saved, local, Math.max);
