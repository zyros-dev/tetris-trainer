import { allClears, chain, digging, doubles, fours, pressStack, presses, quads, spins, stacking, triples, tucks } from './puzzles';
import type { Maker } from './puzzles';
import { TYPES } from '../engine/game';

export type Goal = 'speed' | 'tspins' | 'digging' | 'clears';
export const RANKS = ['D', 'C', 'B', 'A', 'S', 'SS', 'U', 'X'] as const;
export type Letter = (typeof RANKS)[number];
export type Id = 'gaps' | 'plan' | 'six3' | 'well' | 'quad2' | 'quad3' | 'slide' | 'turn' | 'bounce' | 'pressO' | 'pressI' | 'pressSZ' | 'pressT' | 'pressJ' | 'pressL' | 'keys' | 'pressStack' | 'tuck' | 'sz' | 'jl' | 'slot' | 'roof' | 'ahead' | 'ahead3' | 'ahead5' | 'twice' | 'again' | 'thrice' | 'tst' | 'tstRoof' | 'tst2' | 'tstTsd' | 'clean' | 'moving' | 'deep' | 'clear3' | 'clear4';
export interface Skill {
  name: string; tip: string; why: string; make: Maker;
  par: [number, number, number];
}
export const SKILLS: Record<Id, Skill> = {
  gaps: { name: 'No gaps', tip: 'Place all four pieces without covering an empty square.', why: 'Practise filling the surface without covering squares', make: stacking(4, false), par: [3, 5, 8] },
  plan: { name: 'Plan ahead', tip: 'Check the queue first. Many spots that fit this piece leave a later one with nowhere to go.', why: 'Practise choosing with the queue in mind', make: stacking(4, true), par: [5, 8, 13] },
  six3: { name: '6-3 stacking', tip: 'Six columns on one side, three on the other. Keep the column between them open.', why: 'Stack around an open column without gaps', make: stacking(5, false, true), par: [4.5, 7, 11] },
  well: { name: 'Four lines', tip: 'Fill the four rows, then drop the long piece down the open column.', why: 'Finish four rows and clear them together', make: quads, par: [4, 6.5, 10] },
  quad2: { name: 'Two in a row', tip: 'Every row waits for the long piece. Fill the lowest rows first.', why: 'Clear four lines, then four more', make: fours(2, 4), par: [6, 9.5, 15] },
  quad3: { name: 'Three in a row', tip: 'Keep both sides level so the next long piece always has four rows ready.', why: 'Keep the open column going for twelve lines', make: fours(3, 6), par: [9, 14, 22] },
  slide: { name: 'Tap or hold', tip: 'Tap for one or two columns. Hold the key to reach the wall.', why: 'Reach any column with two presses or fewer', make: presses(TYPES, 'slide', 4), par: [2.8, 4.4, 7] },
  turn: { name: 'Turn and move', tip: 'Turning can shift a piece sideways, which saves you a tap.', why: 'Use turns to save presses', make: presses(TYPES, 'turn', 4), par: [3.4, 5.4, 8.5] },
  bounce: { name: 'Off the wall', tip: 'Hold to the wall, then tap back one column.', why: 'Reach the column beside the wall in two presses', make: presses(TYPES, 'bounce', 4), par: [3.4, 5.4, 8.5] },
  pressO: { name: 'O piece', tip: 'The O never needs a turn. Every column is two presses or fewer.', why: 'Learn the shortest keys for the O', make: presses(['O'], 'any', 4), par: [2.8, 4.4, 7] },
  pressI: { name: 'I piece', tip: 'An upright I leans left or right depending on which way you turn it.', why: 'Learn the shortest keys for the I', make: presses(['I'], 'any', 4), par: [3.2, 5, 8] },
  pressSZ: { name: 'S and Z', tip: 'S and Z use the same keys. The way you turn an upright one picks its column.', why: 'Learn the shortest keys for S and Z', make: presses(['S', 'Z'], 'any', 4), par: [3.2, 5, 8] },
  pressT: { name: 'T piece', tip: 'Pick the way up first, then the column.', why: 'Learn the shortest keys for the T', make: presses(['T'], 'any', 4), par: [3.6, 5.6, 9] },
  pressJ: { name: 'J piece', tip: 'Pick the way up first, then the column.', why: 'Learn the shortest keys for the J', make: presses(['J'], 'any', 4), par: [3.6, 5.6, 9] },
  pressL: { name: 'L piece', tip: 'Pick the way up first, then the column.', why: 'Learn the shortest keys for the L', make: presses(['L'], 'any', 4), par: [3.6, 5.6, 9] },
  keys: { name: 'Every piece', tip: 'Read the outline, then use the shortest keys to reach it.', why: 'Mix all seven pieces with the fewest presses', make: presses(TYPES, 'any', 5), par: [4.5, 7, 11] },
  pressStack: { name: 'On a real stack', tip: 'Follow the outlines up the stack. Look at the next one while you place this one.', why: 'Keep presses low while you stack', make: pressStack(5), par: [4.5, 7, 11] },
  tuck: { name: 'Tuck under', tip: 'Lower the piece beside the roof and slide it underneath.', why: 'Fill a gap that has a roof over it', make: tucks, par: [1.6, 2.6, 4.2] },
  sz: { name: 'S and Z spins', tip: 'Lower the piece into the gap and turn it into place.', why: 'Fill gaps that a straight drop can\'t reach', make: spins(['S', 'Z']), par: [1.8, 3, 5] },
  jl: { name: 'J and L spins', tip: 'Lower the piece into the gap and turn it into place.', why: 'Fill gaps that a straight drop can\'t reach', make: spins(['J', 'L']), par: [1.8, 3, 5] },
  slot: { name: 'T-shaped hole', tip: 'Find the T-shaped hole, lower the T beside the roof and turn it underneath.', why: 'Clear two lines and send four', make: doubles(0), par: [1.4, 2.4, 4] },
  roof: { name: 'Make the hole', tip: 'Use the first piece to finish the T-shaped hole, then spin the T into it.', why: 'Set up a T-spin with one piece', make: doubles(1), par: [2.8, 4.8, 8] },
  ahead: { name: 'Two pieces ahead', tip: 'The first two pieces make the hole. Work out both before you place one.', why: 'Set up a T-spin with two pieces', make: doubles(2), par: [4.5, 7.5, 12] },
  ahead3: { name: 'Three pieces ahead', tip: 'Find where the T will go, then see which pieces fill the space around it.', why: 'Set up a T-spin with three pieces', make: doubles(3), par: [6, 10, 16] },
  ahead5: { name: 'Five pieces ahead', tip: 'Pick the T-shaped hole you want to end with and build towards it.', why: 'Build the whole T-spin yourself', make: doubles(5), par: [10, 16, 25] },
  twice: { name: 'Two at once', tip: 'The second hole is already there. Clearing the first one uncovers it.', why: 'Land two T-spins one after the other', make: chain(['double', 'double']), par: [3, 5, 8] },
  again: { name: 'Spin, build, spin', tip: 'Look past the first T. The piece after it makes the next hole.', why: 'Set up the next T-spin straight after the first', make: chain(['double', 'piece', 'double']), par: [4.5, 7.5, 12] },
  thrice: { name: 'Three in a row', tip: 'Each T-spin leaves most of the next hole. Find what is missing.', why: 'Keep a chain of three T-spins going', make: chain(['double', 'piece', 'double', 'piece', 'double']), par: [8, 13, 20] },
  tst: { name: 'Finish a triple', tip: 'Rest the T beside the top of the shaft and turn it. It drops three rows.', why: 'Clear three lines and send six', make: triples(0), par: [1.6, 2.8, 5] },
  tstRoof: { name: 'Build a triple', tip: 'Use the first piece to finish the shaft, then turn the T into it.', why: 'Set up a triple with one piece', make: triples(1), par: [3, 5.5, 9] },
  tst2: { name: 'Two for a triple', tip: 'The first two pieces make the shaft and its roof. Work out both before you place one.', why: 'Set up a triple with two pieces', make: triples(2), par: [4.8, 8, 13] },
  tstTsd: { name: 'Triple, then double', tip: 'The triple clears three rows and leaves a T-shaped hole for the next T.', why: 'Follow a triple with a double', make: chain(['triple', 'double']), par: [3.4, 5.6, 9] },
  clean: { name: 'One clean hole', tip: 'Clear whatever covers the hole, then fill it from above. Leave a clean stack behind.', why: 'Dig three rows that share one hole', make: digging(3, false, 7), par: [5, 8, 13] },
  moving: { name: 'Holes that move', tip: 'Look for the next hole down and keep it reachable. Leave a clean stack behind.', why: 'Dig three rows with different holes', make: digging(3, true, 8), par: [6, 10, 16] },
  deep: { name: 'Four rows deep', tip: 'Keep the top flat while you dig so the next piece always fits.', why: 'Dig four rows with different holes', make: digging(4, true, 10), par: [8, 13, 20] },
  clear3: { name: 'Last three pieces', tip: 'Use all three pieces to empty the board.', why: 'Learn how the last three pieces fit together', make: allClears(3), par: [3, 6, 11] },
  clear4: { name: 'Last four pieces', tip: 'Use all four pieces to empty the board. Find a spot for the hardest one first.', why: 'Learn how the last four pieces fit together', make: allClears(4), par: [6, 11, 18] },
};
export const isId = (v: unknown): v is Id => typeof v === 'string' && Object.hasOwn(SKILLS, v);

export interface Branch { name: string; goal: Goal | null; picture: string[]; columns: { name: string | null; ids: Id[] }[] }
export const BRANCHES: Branch[] = [
  { name: 'Stacking', goal: 'speed', picture: ['.LLJJ.....', '##LJ##.###', '##LJ##.###'], columns: [{ name: 'Clean stacking', ids: ['gaps', 'plan', 'six3'] }, { name: 'Four at a time', ids: ['well', 'quad2', 'quad3'] }] },
  { name: 'Fewest presses', goal: 'speed', picture: ['.......L..', '.....LLL..', '..........', '########..', '########..'], columns: [{ name: 'Moves', ids: ['slide', 'turn', 'bounce'] }, { name: 'Each piece', ids: ['pressO', 'pressI', 'pressSZ', 'pressT', 'pressJ', 'pressL'] }, { name: 'Together', ids: ['keys', 'pressStack'] }] },
  { name: 'Tucks and spins', goal: 'speed', picture: ['...TTT....', '....T.....', '###...####', '####.#####'], columns: [{ name: null, ids: ['tuck', 'sz', 'jl'] }] },
  { name: 'T-spins', goal: 'tspins', picture: ['####......', '###TTT####', '####T#####', '#######.##'], columns: [{ name: 'Doubles', ids: ['slot', 'roof', 'ahead', 'ahead3', 'ahead5'] }, { name: 'Chains', ids: ['twice', 'again', 'thrice'] }, { name: 'Triples', ids: ['tst', 'tstRoof', 'tst2', 'tstTsd'] }] },
  { name: 'Digging', goal: 'digging', picture: ['....TTT...', '#####T####', '##.#######', '#######.##'], columns: [{ name: null, ids: ['clean', 'moving', 'deep'] }] },
  { name: 'All clears', goal: 'clears', picture: ['##LJJJ####', '##LZZJ####', '##LLZZ####'], columns: [{ name: null, ids: ['clear3', 'clear4'] }] },
];
export type Dare = 'doubles' | 'quads';
export const DARES: Record<Dare, { goals: readonly number[]; branch: string }> = { doubles: { goals: [1, 3, 5, 10, 20], branch: 'T-spins' }, quads: { goals: [2, 4, 6, 10], branch: 'Stacking' } };
export const isDare = (v: unknown): v is Dare => v === 'doubles' || v === 'quads';
export const GOALS: Record<Goal, { name: string; line: string; first: Id[] }> = {
  speed: { name: 'Speed', line: 'Finish 40 lines sooner', first: ['slide', 'turn', 'gaps', 'bounce', 'plan', 'six3', 'well', 'pressSZ', 'quad2', 'keys'] },
  tspins: { name: 'T-spins', line: 'Send more lines in matches', first: ['slot', 'roof', 'ahead', 'twice', 'again', 'tst', 'ahead3'] },
  digging: { name: 'Digging', line: 'Clear the rows other players send you', first: ['clean', 'moving', 'tuck', 'deep'] },
  clears: { name: 'All clears', line: 'Empty the board, which sends extra lines', first: ['clear3', 'clear4', 'gaps', 'tuck'] },
};
export const GOAL_LIST: readonly Goal[] = ['speed', 'tspins', 'digging', 'clears'];
export const isGoal = (v: unknown): v is Goal => GOAL_LIST.some(g => g === v);
export const isLetter = (v: unknown): v is Letter => RANKS.some(r => r === v);
export const letter = (v: number, [a, b, c]: readonly [number, number, number]): Letter => (v <= a ? 'A' : v <= b ? 'B' : v <= c ? 'C' : 'D');
export const rank = (l: Letter | undefined): number => (l === undefined ? 0 : RANKS.indexOf(l));
export type Step = Exclude<Letter, 'D'>;
export const LADDER = ['C', 'B', 'A', 'S', 'SS', 'U', 'X'] as const satisfies readonly Step[];
export const SETS: Record<Step, number> = { C: 1, B: 4, A: 8, S: 12, SS: 16, U: 20, X: 24 };
const QUICKER: Record<'S' | 'SS' | 'U' | 'X', number> = { S: 0.81, SS: 0.65, U: 0.55, X: 0.46 };
export type Passes = number[];
export function limitFor(id: Id, l: Letter): number {
  const [a, b, c] = SKILLS[id].par;
  if (l === 'A') return a;
  if (l === 'B') return b;
  return l === 'C' || l === 'D' ? c : Math.round(a * QUICKER[l] * 10) / 10;
}
export const level = (seconds: number, id: Id): Letter => [...LADDER].reverse().find(l => seconds <= limitFor(id, l)) ?? 'D';
export const passedAt = (p: Passes | undefined, l: Step): number => (p ?? []).slice(LADDER.indexOf(l)).reduce((a, b) => a + b, 0);
export const pass = (p: Passes | undefined, l: Letter): Passes => LADDER.map((s, i) => (p?.[i] ?? 0) + (s === l ? 1 : 0));
export const earned = (p: Passes | undefined): Letter | null => [...LADDER].reverse().find(l => passedAt(p, l) >= SETS[l]) ?? null;
const OPENS: Partial<Record<Id, Id>> = { pressO: 'turn', keys: 'pressSZ', tst: 'slot', twice: 'roof', tuck: 'gaps', well: 'gaps' };
type Grades = Partial<Record<Id, Letter>>;
export type AllPasses = Partial<Record<Id, Passes>>;
export function towards(id: Id, grades: Grades, passes: AllPasses): { next: Step; have: number; need: number } | null {
  const next = LADDER[rank(grades[id])];
  return next === undefined ? null : { next, have: Math.min(SETS[next], passedAt(passes[id], next)), need: SETS[next] };
}
export const height = (id: Id, grades: Grades, passes: AllPasses): number => { const t = towards(id, grades, passes); return rank(grades[id]) + (t ? t.have / t.need : 0); };
export const points = (grades: Grades, passes: AllPasses): number => Math.round((Object.keys(SKILLS) as Id[]).reduce((sum, id) => sum + height(id, grades, passes), 0) * 100) / 100;
export function raise(grades: Partial<Record<Id, Letter>>, won: Partial<Record<Id, Letter>>): void {
  for (const [id, g] of Object.entries(won)) if (isId(id) && (grades[id] === undefined || rank(g) > rank(grades[id]))) grades[id] = g;
}
export function suggest(grades: Partial<Record<Id, Letter>>, goal: Goal | null, most = 3): Id[] {
  const scored: { id: Id; v: number }[] = [];
  for (const b of BRANCHES) for (const { ids } of b.columns) ids.forEach((id, i) => {
    const before = ids[i - 1] ?? OPENS[id], locked = before !== undefined && grades[id] === undefined && rank(grades[before]) < 1;
    const wanted = goal === null ? -1 : GOALS[goal].first.indexOf(id);
    const lean = wanted >= 0 ? wanted * 0.4 - 3 : 0;
    scored.push({ id, v: rank(grades[id]) * 1.2 + (grades[id] === undefined ? 1 : 0) + lean + (locked ? 4 : 0) + i * 0.1 });
  });
  return scored.filter(s => grades[s.id] !== 'X').sort((x, y) => x.v - y.v).slice(0, most).map(s => s.id);
}
