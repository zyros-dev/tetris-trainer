export interface Measure { name: string; short: string; digits: number; say: string; axis?: { top: number; ticks: readonly number[]; log?: boolean } }
export const MEASURES = {
  pps: { name: 'Pieces a second', short: 'Pieces a second', digits: 2, say: 'At S, the styles are almost equally fast.', axis: { top: 5, ticks: [0, 1, 2, 3, 4, 5] } },
  kps: { name: 'Keys a second', short: 'Keys a second', digits: 1, say: 'X players press nearly three times as many keys a second as D players.', axis: { top: 18, ticks: [0, 3, 6, 9, 12, 15, 18] } },
  keys: { name: 'Keys per piece', short: 'Keys per piece', digits: 2, say: 'X players press 3.6 keys for each piece. D players press 5.' },
  faults: { name: 'Finesse faults per 100 pieces', short: 'Finesse faults', digits: 0, say: 'D players make 160 finesse faults per 100 pieces. X players make 12.' },
  holds: { name: 'Holds per 100 pieces', short: 'Holds', digits: 0, say: 'Holding becomes more common up to U, then levels off at 41 per 100 pieces.' },
  pause: { name: 'Pieces placed after a pause, %', short: 'Pauses', digits: 1, say: 'This barely changes with rank. It peaks at 11% at S.' },
  app: { name: 'Attack per piece', short: 'Attack per piece', digits: 2, say: 'T-spin chainers get the most from each piece at every rank where they appear.', axis: { top: 1.25, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2] } },
  aps: { name: 'Attack a second', short: 'Attack a second', digits: 2, say: 'Attack a second more than doubles every two ranks. Each gridline up is about twice the one below.', axis: { top: 5, ticks: [0.05, 0.1, 0.2, 0.5, 1, 2, 5], log: true } },
  ts1: { name: 'T-spin singles per 100 pieces', short: 'T-spin singles', digits: 2, say: 'T-spin singles more than double from A to S.' },
  ts2: { name: 'T-spin doubles per 100 pieces', short: 'T-spin doubles', digits: 2, say: 'The largest steps are from A to S and from S to SS.' },
  ts3: { name: 'T-spin triples per 100 pieces', short: 'T-spin triples', digits: 2, say: 'T-spin triples stay rare, at about one in 300 pieces from S up.' },
  c_allspin: { name: 'Mini and other spins per 100 pieces', short: 'Other spins', digits: 2, say: 'These keep growing at the top, from 3.1 at U to 4.4 at X.' },
  c_quad: { name: 'Four-line clears per 100 pieces', short: 'Four-line clears', digits: 2, say: 'Four-line clears keep rising with rank too.' },
  early: { name: 'Rounds with a T-spin double in 14 pieces, %', short: 'Early T-spins', digits: 0, say: '74% of X rounds have a T-spin double within 14 pieces, against 24% at A.' },
  b2b: { name: 'Longest back-to-back run in a round', short: 'Longest run', digits: 1, say: 'X players chain 10 spins or four-line clears in their best run of a round. S players chain fewer than 4.' },
  a_surge: { name: 'Attack from releasing a run, %', short: 'Released attack', digits: 1, say: 'A long run stores attack that is released when it ends. This is 12% of attack at X and almost none below A.' },
  spike: { name: 'Biggest spike in a round', short: 'Biggest spike', digits: 1, say: 'The most lines sent in one burst grows from 4 at D to 17 at X.' },
  combotop: { name: 'Longest combo in a round', short: 'Longest combo', digits: 1, say: 'The longest combo hardly changes with rank.' },
  holes: { name: 'Own holes on the board', short: 'Holes', digits: 2, say: 'D players leave more holes than anyone. From B up, the average stays below 1.' },
  clean: { name: 'Time with no holes, %', short: 'Clean boards', digits: 0, say: 'A players keep the cleanest boards.' },
  height: { name: 'Stack height', short: 'Height', digits: 1, say: 'Every rank stacks to about 10 rows.' },
  danger: { name: 'Time at 15 rows or higher, %', short: 'Near the top', digits: 0, say: 'Up to SS, players spend about a fifth of the time this high.' },
  wellside: { name: 'Deep wells at the edge, %', short: 'Edge wells', digits: 0, say: 'Players move their wells away from the edge as they climb.' },
  wellmid: { name: 'Deep wells in the middle four columns, %', short: 'Middle wells', digits: 0, say: 'At X, more than half of deep wells are in the middle.' },
  digs: { name: 'Garbage rows cleared a second', short: 'Rows a second', digits: 2, say: 'How quickly players get through garbage. X players clear about 15 times as many rows a second as D players.', axis: { top: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] } },
  harv: { name: 'Attack per garbage row', short: 'Attack per row', digits: 2, say: 'How much attack players get for each garbage row they clear. X players get 1.9 from a row and D players 1.0.', axis: { top: 3.75, ticks: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] } },
  recv: { name: 'Garbage received per 100 pieces', short: 'Received', digits: 0, say: 'Better opponents send more.' },
  dug: { name: 'Garbage cleared per 100 pieces', short: 'Cleared', digits: 1, say: 'Digging more than triples from D to X.' },
  dugshare: { name: 'Received garbage that gets cleared, %', short: 'Share cleared', digits: 0, say: 'From B up, players clear around 40% of what they receive.' },
  length: { name: 'Round length in seconds', short: 'Round length', digits: 0, say: 'Rounds shorten from just under two minutes at D to 40 seconds at X.' },
} as const satisfies Record<string, Measure>;
export type MeasureId = keyof typeof MEASURES;
export const isMeasure = (v: unknown): v is MeasureId => typeof v === 'string' && v in MEASURES;
export const TOPICS = [
  { id: 'styles', name: 'Playstyles', measures: [] },
  { id: 'guide', name: 'What are the playstyles?', measures: [] },
  { id: 'sample', name: 'Our sample', measures: [] },
  { id: 'all', name: 'All numbers', measures: [] },
  { id: 'about', name: 'About the data', measures: [] },
  { id: 'speed', name: 'Speed', measures: ['pps', 'kps', 'keys', 'faults', 'holds', 'pause'] },
  { id: 'attack', name: 'Attack', measures: ['app', 'aps', 'ts1', 'ts2', 'ts3', 'c_allspin', 'c_quad', 'early', 'b2b', 'a_surge', 'spike', 'combotop'] },
  { id: 'stack', name: 'Stacking', measures: ['holes', 'clean', 'height', 'danger', 'wellside', 'wellmid'] },
  { id: 'garbage', name: 'Garbage', measures: ['digs', 'harv', 'recv', 'dug', 'dugshare', 'length'] },
  { id: 'trade', name: 'Attack or digging?', measures: [] },
  { id: 'open', name: 'Openers', measures: [] },
] as const satisfies readonly { id: string; name: string; measures: readonly MeasureId[] }[];
export type Topic = (typeof TOPICS)[number];
export const STYLES: readonly { name: string; does: string }[] = [
  { name: 'Ad-hoc stackers', does: 'have no fixed plan and clear one to three lines wherever a piece fits' },
  { name: 'Four-liners', does: 'keep a tidy stack with a well at the side and wait for the I piece' },
  { name: 'Chain comboers', does: 'leave a wide gap, then clear a line with every piece' },
  { name: 'T-spinners', does: 'set up T-spin doubles, with plain clears and four-line clears in between' },
  { name: 'T-spin chainers', does: 'keep spins and four-line clears back to back, then release the stored attack' },
];
export interface Opener { name: string; does: string; sent?: string; won?: readonly [low: number, lowBy: number, high: number, highBy: number] }
export const OPENERS: readonly Opener[] = [
  { name: 'SDPC / Stickspin', does: 'A T-spin single, then a T-spin double. 74% have the double within 14 pieces at S and above.', sent: '6.2', won: [57, 3, 52, 3] },
  { name: 'Perfect clear opener', does: 'Fill both sides, then close the gap. 15% reach the all clear within 14 pieces at S and above.', sent: '3.1', won: [51, 3, 53, 3] },
  { name: 'TKI', does: 'A T-spin double with the first seven pieces or just after. 99% have it within 14 pieces at S and above.', sent: '7.8', won: [49, 4, 50, 3] },
  { name: 'Triple-double', does: 'Builds a T-spin triple (MS2 and similar). 51% have the triple within 14 pieces at S and above.', sent: '3.1', won: [55, 4, 50, 4] },
  { name: 'DT cannon', does: 'Stacks a double above a triple. 39% have the first T-spin double within 14 pieces at S and above.', sent: '1.7', won: [55, 3, 57, 7] },
  { name: 'MKO', does: 'A T-spin double with an open middle. 89% have it within 14 pieces at S and above.', sent: '5.5', won: [49, 14, 42, 8] },
  { name: 'Other published', does: 'Openers from the two sites that are too rare to list alone.' },
  { name: 'Not recognised', does: 'No match to a published opener. It includes freestyle starts and mistakes.' },
];
export const GROUPS: readonly { name: string; measures: readonly MeasureId[] }[] = [
  { name: 'Speed and hands', measures: ['pps', 'keys', 'faults', 'holds', 'pause'] },
  { name: 'Attack', measures: ['app', 'ts1', 'ts2', 'ts3', 'c_allspin', 'c_quad', 'early', 'b2b', 'a_surge', 'spike', 'combotop'] },
  { name: 'Stacking', measures: ['holes', 'clean', 'height', 'danger', 'wellside', 'wellmid'] },
  { name: 'Garbage', measures: ['recv', 'dug', 'dugshare', 'length'] },
];
export const LIMITS: readonly string[] = [
  'Tetra League: 14,658 player records from 7,962 ranked matches, collected on 26 and 27 December 2026. A player sampled in two matches counts twice. Quick Play: 7,362 runs without mods, each player’s best of the week, collected on 26 and 27 December.',
  'Records need at least 200 pieces, because one lucky T-spin can decide the style of a shorter one. That removes more D and C players than higher ones, so the low ranks here lean towards stronger players.',
  'League matches were rebuilt piece by piece. Quick Play runs can’t be, so they only have the totals TETR.IO saves. Stacking, openers and a few other measures are league only.',
  'Styles come from grouping similar league players automatically. Quick Play styles are estimated from the mix of line clears, a method that gives the same answer for 87% of league players.',
  'Many players sit between two styles. Splitting a league player’s rounds into two halves gives the same style 60% to 73% of the time from C to SS, against 30% to 45% by chance.',
  'From D to SS, pieces a second separates the ranks best, then attack per piece. Adding garbage cleared per piece to those two barely improves the prediction.',
  'Plain singles, doubles and triples send about 0.3 to 0.7 more attack in Quick Play, so attack isn’t directly comparable between the modes.',
  'Combined puts every record in one pool. League is most of it at D, C and X, and 58% to 69% from B to U.',
  'The ranks contain different people. None of this proves that changing style raises a player’s rank. Quick Play players are grouped by their league rank.',
  'Rank counts for all ranked players come from TETR.IO’s public Tetra League data.',
  'Opener names come from matching boards to diagrams on <a target="_blank" rel="noreferrer" href="https://four.lol">four.lol</a> and the <a target="_blank" rel="noreferrer" href="https://harddrop.com/wiki/Category:T-Spin_openers">Hard Drop wiki</a>. An opener missing from those pages counts as not recognised.',
];
