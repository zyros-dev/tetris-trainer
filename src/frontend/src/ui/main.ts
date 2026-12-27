import '../style.css';
import { drop, emptyBoard, place } from '../engine/game';
import type { Game, LockInfo } from '../engine/game';
import { Sync } from '../sync/sync';
import { readStore, writeStore } from '../sync/storage';
import { ALL_IDS, KEEP_RUNS, noteClimb, parseProfile } from '../train/profile';
import type { Profile } from '../train/profile';
import { bottom, nextHole } from '../train/rewind';
import type { Review } from '../train/rewind';
import { MINUTE, OPENING, Run, TESTS } from '../train/run';
import type { Test } from '../train/run';
import { ATTEMPTS, NEED, PATIENCE, STREAK, Session, WINDOW } from '../train/session';
import type { Mark, Result } from '../train/session';
import { DARES, SKILLS, earned, isDare, isGoal, isId, pass, raise, rank, suggest, towards } from '../train/tree';
import type { Dare, Goal, Id, Letter } from '../train/tree';
import { pace, paceRank } from '../train/rate';
import { byId, esc } from './dom';
import { ACTIONS, ACTION_LIST, BIND_LIST, Input, isBind, keyName } from './input';
import type { Action, Bind } from './input';
import { branchOf, goals, keySteps, setBar, profileButtons, seconds, settings as settingsPage, tree } from './screens';
import { ZYROS, isSlider, loadSettings, saveSettings, setShown, setupOf, shownValue, unitText } from './settings';
import { badge, defineRanks } from './ranks';
import { isBlockLook } from './blocks';
import { paintBackdrop } from './backdrop';
import { CONFETTI, Fx } from './fx';
import { play as sounds, sound } from './sound';
import { LIP, colourOf, drawBoard, drawPieces, look, readColours } from './view';
import { Attack } from '../engine/attack';
import type { Flash } from './view';
import type { Setup } from './settings';
import type { Stats } from '../stats/stats';

const page = byId('page', HTMLElement), playArea = byId('play', HTMLElement), stage = byId('stage', HTMLElement), notes = byId('notes', HTMLElement), veil = byId('veil', HTMLElement), pad = byId('pad', HTMLElement);
const board = byId('board', HTMLCanvasElement), hold = byId('hold', HTMLCanvasElement), next = byId('next', HTMLCanvasElement), holdBox = byId('holdBox', HTMLElement);
const back = byId('back', HTMLButtonElement), themeBtn = byId('themeBtn', HTMLButtonElement), fold = byId('fold', HTMLButtonElement), dialog = byId('settings', HTMLDialogElement), intro = byId('intro', HTMLDialogElement);
const root = document.documentElement, narrow = matchMedia('(max-width: 900px)'), touch = matchMedia('(pointer: coarse)'), darkSystem = matchMedia('(prefers-color-scheme: dark)');

type Screen = 'tree' | 'goals' | 'practice' | 'run' | 'stats';
type Beat = 'ready' | 'go' | 'wait' | 'result' | 'review';
const STEP = 320, READ = 500;
let screen: Screen = 'tree', beat: Beat = 'ready', beatMs = 0, paused = false, folded = false;
let session: Session | null = null, run: Run | null = null, dare: { kind: Dare; n: number } | null = null, branch: string | null = null, rose = false, onboarding = false;
type Plan = { kind: 'auto' } | { kind: 'set'; ids: Id[] };
let plan: Plan = { kind: 'auto' }, turn = 0, upNext: Id = 'gaps', played: Id[] = [], mixing = false, had: Letter | undefined, note: string | null = null, result: Result | null = null, before: number | undefined;
let looking: Review | null = null, lookMs = 0;
let solvedNow = 0;
let flash: Flash[] = [], nudge = 0, rebinding: Bind | null = null;

const settings = loadSettings();
let profile = parseProfile(readStore('stack.profile'));
const save = (): void => { profile.at = Date.now(); writeStore('stack.profile', profile); };
const sync = new Sync({ get: () => profile, set: p => { profile = p; save(); if (screen === 'tree') render(); } });

const inGame = (): boolean => screen === 'practice' || screen === 'run';
const live = (): Game | null => (paused || beat !== 'go' || dialog.open ? null : screen === 'practice' ? session?.game ?? null : screen === 'run' ? run?.game ?? null : null);
const shown = (): Game | null => (screen === 'practice' ? session?.game : run?.game) ?? null;
const input = new Input(settings, live, (a, ok) => { reacted(a, ok); });
const fx = new Fx(byId('fx', HTMLCanvasElement), byId('boardBox', HTMLElement), board, byId('shouts', HTMLElement));
let streaks = new Attack(), fresh = false;
function reacted(a: Action, ok: boolean): void {
  if (a === 'hold') { if (ok) sounds.hold(); }
  else if (a === 'left' || a === 'right') { if (ok) sounds.move(); else { sounds.bump(); fx.shove(a === 'left' ? -150 : 150, 0); } }
  else if (ok && (a === 'cw' || a === 'ccw' || a === 'flip')) sounds.turn();
}

let stats: Stats | null = null;
const HASH = '#statistics', statsBtn = byId('statsBtn', HTMLButtonElement);
function go(to: Screen): void {
  stats?.close(); stats = null;
  if (to === 'stats' ? location.hash !== HASH : location.hash === HASH) history.pushState(null, '', to === 'stats' ? HASH : location.pathname + location.search);
  screen = to; looking = null; paused = false; note = null; result = null; input.release();
  const playing = to === 'practice' || to === 'run';
  page.hidden = playing; playArea.hidden = !playing; root.classList.toggle('menu', !playing);
  back.textContent = to === 'tree' || onboarding ? 'Zyros Tetris Trainer' : 'Back to the tree';
  statsBtn.hidden = playing || to === 'stats' || onboarding;
  page.classList.add('arrive'); fx.reset();
  render(); layout();
}
function render(): void {
  if (screen === 'tree') page.innerHTML = treePage();
  else if (screen === 'goals') page.innerHTML = goals(profile);
  else if (screen === 'stats') void openStats();
  else { showNotes(); showVeil(); }
}
async function openStats(): Promise<void> {
  page.innerHTML = '';
  try {
    const { Stats: Research } = await import('../stats/stats');
    if (screen === 'stats' && stats === null) stats = new Research(page);
  } catch { page.innerHTML = '<p>The statistics didn\'t load. Check your connection, then reload the page.</p>'; }
}
function begin(): void { if (profile.runs.length === 0 && profile.goal === null) { onboarding = true; startRun('attack'); intro.showModal(); } else home(); }
function follow(): void { if (location.hash === HASH) { if (screen !== 'stats') go('stats'); } else if (screen === 'stats') begin(); }
addEventListener('popstate', follow);
function treePage(): string { const up = coachPick(); return tree(profile, up, mixing, branch ?? branchOf(up)); }
function home(): void { session = null; run = null; onboarding = false; mixing = false; go('tree'); }
function coachPick(): Id {
  const open = suggest(profile.grades, profile.goal, 5), rested = open.find(id => !played.slice(-2).includes(id));
  return rested ?? open[0] ?? ALL_IDS[Math.floor(Math.random() * ALL_IDS.length)] ?? 'gaps';
}
const following = (): Id => (plan.kind === 'auto' ? coachPick() : plan.ids[turn++ % plan.ids.length] ?? coachPick());
function setBeat(b: Beat, ms = 0): void { beat = b; beatMs = ms; input.release(); showVeil(); }

function start(p: Plan): void { plan = p; turn = 0; upNext = following(); nextSet(); }
function nextSet(): void {
  const id = upNext;
  branch = null;
  before = profile.best[id]; had = profile.grades[id];
  session = new Session(id, before !== undefined, {
    placed: info => { effects(info); if (note !== null) { note = null; showNotes(); } if (session?.puzzle.keys) { flash = []; fx.clear(); showNotes(); } },
    solved: info => { effects(info); solvedOne(); flash = []; note = null; fresh = true; showNotes(); fresh = false; },
    rewound: r => { looking = r; lookMs = 0; sounds.miss(); fx.shake(); streaks = new Attack(); flash = []; note = null; setBeat('review'); showNotes(); },
    missed: why => { sounds.miss(); fx.shake(); fx.newBoard(); streaks = new Attack(); note = why; input.release(); fresh = true; showNotes(); fresh = false; if (session?.phase === 'timed') setBeat('wait', 900); },
    phase: () => { sounds.pass(); fx.party(26, CONFETTI.map(colourOf)); showNotes(); note = null; setBeat('wait', 1300); },
    finished: r => { finishSet(r); },
  }, Math.random, profile.grades[id]);
  run = null; go('practice'); setBeat('wait', 1200);
}
function finishSet(r: Result): void {
  result = r; profile.sets++; played = [...played, r.id].slice(-4);
  if (r.seconds !== null) { profile.best[r.id] = Math.min(r.seconds, before ?? Infinity); profile.first[r.id] ??= r.seconds; }
  if (r.grade !== null) {
    profile.passes[r.id] = pass(profile.passes[r.id], r.grade);
    raise(profile.grades, { [r.id]: earned(profile.passes[r.id]) ?? 'D' });
  }
  rose = profile.grades[r.id] !== had && r.grade !== null;
  noteClimb(profile); upNext = following();
  save(); sync.note('set', { ...r }); void sync.push();
  const got = profile.grades[r.id];
  if (rose && got) { sounds.rank(rank(got)); fx.ranked(got, [getComputedStyle(root).getPropertyValue(`--rank-${got}`), '#fff']); } else if (r.grade === null) sounds.pause(); else sounds.hit(4);
  if (!rose && r.grade !== null) fx.party(34, CONFETTI.map(colourOf));
  showNotes(); setBeat('result', 3200);
}

function startRun(test: Test, target: typeof dare = null): void {
  dare = target; session = null;
  run = new Run(test, info => { effects(info); showNotes(); }, () => { finishRun(); }); streaks = new Attack();
  setBeat('ready'); go('run');
}
function finishRun(): void {
  const r = run;
  if (!r) return;
  raise(profile.grades, r.grades()); noteClimb(profile);
  if (r.test !== 'dig') {
    profile.runs = [...profile.runs, r.log(Date.now())].slice(-KEEP_RUNS);
    for (const n of DARES.doubles.goals) if (r.doubles >= n && !profile.twists.includes(n)) profile.twists.push(n);
    for (const n of DARES.quads.goals) if (r.quadRow >= n && !profile.quads.includes(n)) profile.quads.push(n);
  }
  save(); sync.note('run', { test: r.test, ms: Math.round(r.ms), score: r.test === 'attack' ? r.attack.total : r.score, doubles: r.doubles }); void sync.push();
  sounds.pass(); fx.party(80, CONFETTI.map(colourOf)); showNotes(); setBeat('result', 0);
}
function afterRun(): void {
  const r = run;
  if (!r) return;
  if (onboarding) {
    const following = OPENING[OPENING.indexOf(r.test) + 1];
    if (following === undefined) go('goals'); else startRun(following);
  } else home();
}
function askCoach(): void { note = null; input.release(); session?.help(); showNotes(); }
function stay(): void { if (!result) return; plan = { kind: 'set', ids: [result.id] }; turn = 0; upNext = following(); nextSet(); }
function onwards(): void {
  if (beat === 'ready') { setBeat('wait', 900); showNotes(); }
  else if (beat === 'result') { if (screen === 'practice') nextSet(); else afterRun(); }
}
function effects(info: LockInfo): void {
  streaks.add(info); fx.landed(info);
  if (info.lines === 0) { sounds.drop(); return; }
  if (!fx.on) { flash.push(...info.cleared.map(y => ({ y, life: 1 }))); nudge = info.lines === 4 || info.spin === 'full' ? 5 : 2; }
  const { combo, streak, last: hit } = streaks, chain = Math.max(0, streak), name = hit?.name ?? '';
  sounds.clear({ lines: info.lines, spin: info.spin !== null, combo, chain, allClear: info.allClear });
  const more = [...(chain > 0 ? [`Back-to-back ×${String(chain)}`] : []), ...(combo > 0 ? [`Combo ×${String(combo)}`] : [])].join('\n');
  if (info.lines > 1 || info.spin !== null || combo > 0 || info.allClear) fx.shout(info.allClear ? 'All clear' : name, more, colourOf(info.type), info.allClear || info.lines === 4 || info.spin === 'full');
}
function solvedOne(): void {
  const s = session;
  if (!s) return;
  solvedNow++;
  const run = s.phase === 'timed' ? s.marks.filter(m => m === 'good').length : s.done, m = fx.middle(), quick = s.phase === 'timed' && s.marks.at(-1) === 'good';
  if (solvedNow % 25 === 0) { sounds.pass(); fx.party(30, CONFETTI.map(colourOf)); fx.shout(`${String(solvedNow)} boards`, 'this sitting', colourOf('O'), true); }
  sounds.hit(Math.min(8, run)); streaks = new Attack(); fx.newBoard();
  fx.shove(0, -140, 0, 0.5);
  if (s.phase === 'timed' && s.lastTime !== null) { fx.shout(`${s.lastTime.toFixed(1)} s`, quick ? 'In time' : 'Too slow', quick ? colourOf('S') : '', quick); if (quick) fx.burst(m.x, m.y, 24, CONFETTI.map(colourOf), 700, 'block'); }
}

const dots = (n: number, of: number): string => `<div class="dots" role="img" aria-label="${String(n)} of ${String(of)}">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : i === n ? 'now' : ''}${fresh && i === n - 1 ? ' fresh' : ''}"></i>`).join('')}</div>`;
const dareName = ({ kind, n }: { kind: Dare; n: number }): string => (kind === 'quads' ? `${String(n)} four-liners in a row` : `${String(n)} T-spin double${n > 1 ? 's' : ''}`);
function runNotes(r: Run): string {
  const t = TESTS[r.test], timed = profile.runs.filter(x => x.attack === null), recent = timed.slice(-5).map(x => x.ms).sort((a, b) => a - b);
  const got = dare?.kind === 'quads' ? r.quadRow : r.doubles;
  const doubles = dare ? `<p>${String(got)} of ${dareName(dare)}</p>${dots(Math.min(got, dare.n), dare.n)}` : '';
  if (r.over) {
    const compare = r.test === 'forty' && dare === null && recent.length > 2 ? `<p>You usually take ${seconds(recent[Math.floor(recent.length / 2)] ?? r.ms)} over your last ${String(recent.length)} runs.</p>` : '';
    const title = r.test === 'attack' ? `${String(r.attack.total)} attack` : r.test === 'dig' ? `${String(r.dug)} rows cleared` : `${seconds(r.ms)} seconds`;
    const more = onboarding && r.test === 'attack', speed = pace(r.notes.length, r.ms);
    const like = r.test === 'dig' ? '' : `<p>${speed.toFixed(2)} pieces a second. In Tetra League that's about what ${paceRank(speed)} players average.</p>`;
    return `<h1>${title}</h1>${r.test === 'attack' ? `<p>40 lines in ${seconds(r.ms)}</p>` : ''}${like}${doubles}${compare}<button class="go" id="onwards">${more ? 'Next: dig for a minute' : onboarding ? 'Pick a goal' : 'Back to the tree'}</button>${more ? '<button class="link" id="skipTests">Skip digging</button>' : ''}`;
  }
  const { last: hit, total } = r.attack;
  const attack = r.test === 'attack' ? `<p class="attack"><strong>${String(total)}</strong> attack</p><p class="hit">${hit === null ? '' : `${hit.name} <b>+${String(hit.sent)}</b>`}</p>` : '';
  return `<h1>${dare ? `${dareName(dare)} in 40 lines` : t.name}</h1>${attack}<p class="clock" id="clock"></p><p>${String(r.score)} ${t.unit}</p>${r.test === 'dig' ? '' : dots(Math.min(40, r.lines), 40)}${doubles}<p class="faint">Press ${esc(keyName(settings.keys.restart))} to start again</p>`;
}
function showNotes(): void {
  if (screen === 'run' && run && beat === 'ready') { notes.innerHTML = ''; return; }
  if (screen === 'run' && run) { notes.innerHTML = runNotes(run); return; }
  if (screen !== 'practice' || !session) return;
  if (looking) { showReview(looking); return; }
  const s = SKILLS[session.id], { phase, limit } = session;
  if (result) {
    const t = towards(session.id, profile.grades, profile.passes), left = t ? `${setBar(t.have, t.need)}<p>${String(t.have)} of ${String(t.need)} sets passed towards ${badge(t.next, '', true)}</p>` : '';
    const change = before === undefined || result.seconds === null ? '' : `<p>${result.seconds < before ? `${(before - result.seconds).toFixed(1)} s faster than your best` : `Your best is ${before.toFixed(1)} s`}</p>`;
    notes.innerHTML = `<h1>${s.name}</h1><p>${result.seconds === null ? `A ${result.target} needs ${String(NEED)} of your last ${String(WINDOW)} under ${String(limit)} s. It comes round again later.${had === undefined ? '' : ` You keep your ${had}.`}` : `${result.seconds.toFixed(1)} seconds a puzzle`}</p>${left}${change}${plan.kind === 'auto' && upNext !== result.id ? '<button class="go" id="stay">Stay on this one</button>' : ''}`;
    return;
  }
  const line = phase === 'timed' ? `Solve ${String(NEED)} of your last ${String(WINDOW)} first try, each under ${String(limit)} s`
    : session.showing ? (phase === 'coached' ? session.keys ? 'Press these, in this order' : 'Follow the outline and take your time' : session.keys ? 'Press these, then try the next one yourself' : 'Follow the outline, then try the next one yourself') : `${session.rewinds ? 'Dig out' : 'Solve'} ${String(STREAK)} in a row, each within ${String(ATTEMPTS)} attempts`;
  const steps = session.keys ? keySteps(session.keys, settings.keys) : '';
  const squares = phase === 'timed' ? markSquares(session.marks) : dots(session.done, session.count);
  const time = phase === 'timed' && session.lastTime !== null ? `<p class="last">Last one: <b>${session.lastTime.toFixed(1)} s</b></p>` : '';
  const tally = solvedNow === 0 ? '' : `<p class="tally"><b>${String(solvedNow)}</b> ${solvedNow === 1 ? 'board' : 'boards'} solved this sitting</p>`;
  const tried = phase !== 'alone' || session.showing || session.misses === 0 ? '' : `<p class="tried">Attempt ${String(session.misses + 1)}</p>`;
  const ask = phase === 'alone' && !session.showing && !(session.rewinds && session.misses === 0) ? `<p class="ask${session.misses >= PATIENCE ? ' stuck' : ''}">${session.misses >= PATIENCE ? '<span>Stuck?</span> ' : ''}<button class="link" id="showMe">${session.rewinds ? 'Rewind my last mistake' : 'Show me this one'}</button></p>` : '';
  notes.innerHTML = `<h1>${s.name}</h1><p>${s.tip}</p><div class="phase"><h2>${phaseName(session)}</h2><p>${line}</p>${steps}${squares}${time}<p class="bad">${note === null ? '' : esc(note)}</p>${tried}<div class="foot">${ask}${tally}</div></div>`;
}
const rewound = (r: Review): boolean => lookMs >= STEP * r.frames.length;
function showReview(r: Review): void {
  const steps = r.frames.length - 1, back = `Back ${String(steps)} ${steps === 1 ? 'piece' : 'pieces'}`;
  if (!rewound(r)) { notes.innerHTML = `<h1>${back}</h1>`; return; }
  const pieces = (n: number): string => `${String(n)} ${n === 1 ? 'piece' : 'pieces'}`;
  const count = r.left === 0 ? 'A leaves you with no pieces.' : `After A, the ${pieces(r.left)} left ${r.left === 1 ? 'isn\'t' : 'aren\'t'} enough.`, rest = r.need === 0 ? 'B finishes the board.' : `After B, ${pieces(r.need)} can finish it.`;
  notes.innerHTML = `<h1>${back}</h1><div class="phase review"><p class="why">${r.why}</p><div class="ab"><figure><canvas id="afterA"></canvas><figcaption><b class="a">A</b> Yours</figcaption></figure><figure><canvas id="afterB"></canvas><figcaption><b class="b">B</b> ${r.swap ? `Hold, then the ${r.better.t}` : 'Better'}</figcaption></figure></div><p>${count} ${rest}</p><button class="go" id="again">Try again from here</button></div>`;
  const a = place(r.before, r.mine).board, b = place(r.before, r.better).board, rows = Math.max(bottom(a), bottom(b)), s = narrow.matches ? 9 : 15;
  drawBoard(byId('afterA', HTMLCanvasElement), s, { board: a, rows, lip: 0, marks: nextHole(a) });
  drawBoard(byId('afterB', HTMLCanvasElement), s, { board: b, rows, lip: 0, marks: nextHole(b) });
}
function again(): void {
  if (!looking || lookMs < STEP * looking.frames.length + READ) return;
  looking = null; session?.rewind(); setBeat('go'); showNotes();
}
const phaseName = (s: Session): string => (s.phase === 'timed' ? 'Against the clock' : s.showing ? 'Coached' : 'On your own');
const MARKS: Record<Mark, string> = { good: 'in time', slow: 'too slow', miss: 'missed' };
const markSquares = (marks: Mark[]): string => `<div class="dots marks" role="img" aria-label="${marks.map(m => MARKS[m]).join(', ')}">${Array.from({ length: WINDOW }, (_, i) => `<i class="${marks[i] ?? (i === marks.length ? 'now' : '')}${fresh && i === marks.length - 1 ? ' fresh' : ''}"></i>`).join('')}</div>`;
function markSteps(): void { const done = beat === 'go' ? session?.game.presses ?? 0 : 0; notes.querySelectorAll('.steps li').forEach((li, i) => { li.classList.toggle('done', i < done); }); }
function veilHtml(): string {
  if (paused) return '<strong>Paused</strong><span>Press any key to go on</span>';
  if (beat === 'ready' && run) return `<strong>${dare ? dareName(dare) : TESTS[run.test].name}</strong><span>${dare ? 'Land them while you clear 40 lines' : TESTS[run.test].line}</span><span class="press">Press any key</span>`;
  if (beat === 'wait') return note !== null && session?.phase === 'timed' ? `<strong>Missed</strong><span>${esc(note)}</span>` : `<strong>${screen === 'practice' && session ? phaseName(session) : 'Ready'}</strong>`;
  if (beat === 'result' && screen === 'practice' && result) { const up = SKILLS[upNext].name; const now = profile.grades[result.id] ?? null; return `${result.grade === null ? '<strong>Not yet</strong>' : rose ? badge(now) : '<strong>Passed</strong>'}<span>Next: ${up}</span>`; }
  return '';
}
function showVeil(): void { const h = veilHtml(); veil.hidden = h === ''; veil.innerHTML = h; }

let cell = 24, small = 16;
function layout(): void {
  if (!inGame()) return;
  const r = stage.getBoundingClientRect(), tall = (r.height - 24) / (20 + LIP);
  const wide = narrow.matches ? (r.width - 24) / 14.6 : (r.width / 2 - 280) / 8.4;
  cell = Math.max(10, Math.floor(Math.min(tall, wide)));
  small = narrow.matches ? Math.floor(cell * 0.5) : Math.round(cell * 0.8);
  playArea.style.setProperty('--notes', `${String(Math.round(r.width / 2 + cell * 5 + small * 4.2 + 58))}px`);
  playArea.style.setProperty('--lip', `${String(LIP * cell)}px`);
}
function draw(): void {
  const g = shown();
  if (!inGame() || !g) return;
  if (looking) {
    const done = rewound(looking), i = Math.min(looking.frames.length - 1, Math.floor(lookMs / STEP));
    drawBoard(board, cell, { board: looking.frames[i] ?? looking.before, spots: done ? [{ p: looking.mine, name: 'A', good: false }, { p: looking.better, name: 'B', good: true }] : [] });
    if (done) { drawPieces(hold, [looking.hold], small, false, 1); drawPieces(next, looking.queue, small, false, 5); }
    return;
  }
  const secret = screen === 'practice' && session?.phase === 'timed' && (paused || beat === 'wait'), hidden = beat === 'ready' || secret;
  drawBoard(board, cell, { board: secret ? emptyBoard() : g.board, cur: hidden ? null : g.cur, ghost: hidden || !g.cur ? null : drop(g.board, g.cur), guide: hidden ? null : session?.guide ?? null, flash, nudge, pops: fx.pops, fall: fx.fall, fallLeft: fx.fallLeft, enter: secret ? 0 : fx.enter });
  drawPieces(hold, [secret ? null : g.hold], small, false, 1, g.held);
  drawPieces(next, hidden ? [] : g.queue, small, false, 5);
  holdBox.style.visibility = g.canHold ? '' : 'hidden';
}
let last = performance.now();
function frame(now: number): void {
  const ms = Math.min(50, now - last);
  last = now;
  if (!paused && !dialog.open && beatMs > 0) { beatMs -= ms; if (beatMs <= 0) { if (beat === 'wait') setBeat('go'); else if (beat === 'result') onwards(); } }
  if (looking && !paused && !dialog.open) { const was = rewound(looking); lookMs += ms; if (!was && rewound(looking)) showNotes(); }
  if (live()) { input.tick(ms); if (screen === 'practice') session?.tick(ms); else run?.tick(ms); }
  if (screen === 'practice') { session?.idle(3); markSteps(); }
  const clock = document.getElementById('clock');
  if (clock && run) clock.textContent = run.test !== 'dig' ? seconds(run.ms) : `${String(Math.ceil((MINUTE - run.ms) / 1000))} s left`;
  nudge = nudge < 0.2 ? 0 : nudge * 0.8;
  flash = flash.map(f => ({ ...f, life: f.life - ms / 220 })).filter(f => f.life > 0);
  fx.lean = inGame() && beat === 'go' && !paused ? input.push : 0; fx.step(ms); draw();
  requestAnimationFrame(frame);
}

function chooseGoal(g: Goal): void { profile.goal = g; save(); home(); }
function drawSettings(): void {
  dialog.innerHTML = settingsPage(settings, rebinding, sync.account);
  for (const b of dialog.querySelectorAll<HTMLButtonElement>('[data-blocks]')) { const cv = b.querySelector('canvas'), k = b.dataset['blocks']; if (cv && isBlockLook(k)) { look.blocks = k; drawPieces(cv, ['T'], 24, true, 1); } }
  look.blocks = settings.blocks;
}
function openSettings(): void {
  input.release(); rebinding = null;
  if (inGame() && beat === 'go') { paused = true; showVeil(); }
  drawSettings(); dialog.showModal();
}
function saveMine(): void { settings.mine = setupOf(settings); apply(); drawSettings(); }
function useSetup(from: Setup | null): void { if (from) { Object.assign(settings, setupOf(from)); apply(); drawSettings(); } }
function toggleFold(): void { folded = !folded; playArea.classList.toggle('folded', folded); fold.setAttribute('aria-label', folded ? 'Show notes' : 'Fold notes away'); layout(); }
const CLICKS: Record<string, () => void> = {
  back: () => { if (screen === 'stats') begin(); else if (!onboarding && screen !== 'tree') home(); }, statsBtn: () => { go('stats'); }, again, run40: () => { startRun('forty'); }, trainMe: () => { start({ kind: 'auto' }); }, mix: () => { branch ??= branchOf(coachPick()); mixing = !mixing; page.classList.remove('arrive'); render(); }, playMix: () => { if (profile.ticked.length > 0) start({ kind: 'set', ids: [...profile.ticked] }); }, changeGoal: () => { go('goals'); }, onwards, skipTests: () => { intro.close(); go('goals'); }, startTests: () => { intro.close(); onwards(); }, introSettings: openSettings,
  fold: toggleFold, settingsBtn: openSettings, closeSettings: () => { dialog.close(); }, saveMine, showMe: askCoach, stay, useMine: () => { useSetup(settings.mine); }, useZyros: () => { useSetup(ZYROS); },
  fxBtn: () => { settings.effects = fx.on ? 'light' : 'full'; apply(); if (fx.on) { const b = byId('fxBtn', HTMLElement).getBoundingClientRect(); fx.burst(b.left + 12, b.bottom, 26, CONFETTI.map(colourOf), 420, 'block'); sounds.hit(4); } },
  themeBtn: () => { settings.theme = isDark() ? 'light' : 'dark'; apply(); },
};
document.addEventListener('pointerdown', e => { if (e.target instanceof Element && e.target.closest('button') && !e.target.closest('#pad')) sounds.press(); });
document.addEventListener('click', e => {
  const b = e.target instanceof Element ? e.target.closest('button') : null;
  if (!b) { if (e.target instanceof Element && veil.contains(e.target)) wake(); return; }
  const { goal, tick, dare: kind, count, branch: tab, key } = b.dataset;
  if (isGoal(goal)) chooseGoal(goal);
  else if (isId(tick) && !mixing) start({ kind: 'set', ids: [tick] });
  else if (isId(tick)) { profile.ticked = profile.ticked.includes(tick) ? profile.ticked.filter(t => t !== tick) : [...profile.ticked, tick]; save(); page.classList.remove('arrive'); render(); document.querySelector<HTMLElement>(`[data-tick="${tick}"]`)?.focus(); }
  else if (isDare(kind)) startRun('forty', { kind, n: Number(count) });
  else if (tab !== undefined) { branch = tab; page.classList.remove('arrive'); render(); document.querySelector<HTMLElement>(`[data-branch="${tab}"]`)?.focus(); }
  else if (isBind(key)) { rebinding = key; drawSettings(); }
  else CLICKS[b.id]?.();
  if (inGame()) b.blur();
});
function wake(): boolean {
  if (paused) { paused = false; showVeil(); return true; }
  if (beat === 'review') { again(); return true; }
  if (beat === 'ready' || (beat === 'result' && screen === 'practice')) { onwards(); return true; }
  return false;
}
dialog.addEventListener('close', () => { rebinding = null; });
dialog.addEventListener('click', e => { if (e.target === dialog && e.clientX > dialog.getBoundingClientRect().right) dialog.close(); });
function showSlider(from: HTMLInputElement, normalise: boolean): void {
  const id = from.dataset['slider'] ?? '';
  if (!isSlider(id) || (from.value === '' && !normalise)) return;
  if (from.value !== '') setShown(settings, id, from.valueAsNumber);
  const value = String(shownValue(settings, id));
  for (const el of [byId(id, HTMLInputElement), byId(`${id}Box`, HTMLInputElement)]) if (el !== from || normalise) el.value = value;
  byId(`${id}Unit`, HTMLOutputElement).textContent = unitText(settings, id);
  apply();
  byId('mine', HTMLElement).innerHTML = profileButtons(settings);
}
dialog.addEventListener('input', e => { if (e.target instanceof HTMLInputElement) showSlider(e.target, false); });
dialog.addEventListener('change', e => { if (e.target instanceof HTMLInputElement) { showSlider(e.target, true); if (e.target.dataset['slider'] === 'volume') sounds.hit(3); } });
dialog.addEventListener('click', e => { const k = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-blocks]')?.dataset['blocks'] : undefined; if (isBlockLook(k)) { settings.blocks = k; apply(); drawSettings(); dialog.querySelector<HTMLElement>(`[data-blocks=${k}]`)?.focus(); } });
dialog.addEventListener('cancel', e => { if (rebinding !== null) e.preventDefault(); });
function restart(): void {
  if (screen === 'practice') { looking = null; note = null; session?.retry(); fx.newBoard(); paused = false; if (beat === 'review') setBeat('go'); showVeil(); showNotes(); }
  else if (run && !run.over && beat !== 'ready') { startRun(run.test, dare); setBeat('wait', 900); showNotes(); }
}
const BROWSER_KEY = /^(F\d+|Tab|Shift\w+|Control\w+|Alt\w+|Meta\w+|OS\w+|ContextMenu|PrintScreen|Audio\w+|Media\w+|Browser\w+)$/;
addEventListener('keydown', e => {
  if (/^F(5|11|12)$/.test(e.code)) return;
  if (rebinding !== null) {
    e.preventDefault();
    if (e.code !== 'Escape' || rebinding === 'pause') {
      const mine = rebinding, other = BIND_LIST.find(a => settings.keys[a] === e.code);
      if (other !== undefined) settings.keys[other] = settings.keys[mine];
      settings.keys[mine] = e.code; apply();
    }
    rebinding = null; drawSettings();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey || dialog.open || intro.open || !inGame()) return;
  if (e.target instanceof Element && e.target.closest('button') && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Tab')) return;
  if (e.code === settings.keys.pause && beat === 'go') { e.preventDefault(); if (!e.repeat) { paused = !paused; input.release(); showVeil(); } return; }
  const action = ACTION_LIST.find(a => settings.keys[a] === e.code);
  if (action !== undefined && live()) { e.preventDefault(); if (!e.repeat) input.press(action); return; }
  if (e.code !== settings.keys.restart && BROWSER_KEY.test(e.code)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (e.code === settings.keys.restart && beat !== 'ready' && beat !== 'result') restart();
  else if (e.code === 'KeyF') toggleFold();
  else if (!wake() && beat === 'result' && e.code === 'Enter') onwards();
});
addEventListener('keyup', e => { for (const a of ACTION_LIST) if (settings.keys[a] === e.code) input.up(a); });
addEventListener('blur', () => { input.release(); if (inGame() && beat === 'go') { paused = true; showVeil(); } });

const PAD: [Action, string][] = [
  ['hold', ''], ['ccw', 'M5 5v5h5M5 10a8 8 0 1 1-1 5'], ['cw', 'M19 5v5h-5M19 10a8 8 0 1 0 1 5'], ['hard', 'M5 5l7 7 7-7M5 12l7 7 7-7'],
  ['left', 'M15 5l-7 7 7 7'], ['right', 'M9 5l7 7-7 7'], ['soft', 'M5 9l7 7 7-7'], ['flip', ''],
];
for (const [action, path] of PAD) {
  const b = document.createElement('button');
  b.setAttribute('aria-label', ACTIONS[action]);
  b.innerHTML = path === '' ? (action === 'hold' ? 'Hold' : 'Flip') : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  b.addEventListener('pointerdown', e => { e.preventDefault(); if (looking) again(); else input.press(action); });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(end, () => { input.up(action); });
  b.addEventListener('contextmenu', e => { e.preventDefault(); });
  pad.append(b);
}
pad.hidden = !touch.matches;

const backdrop = (): void => { if (fx.on) paintBackdrop(byId('backdrop', HTMLCanvasElement), isDark()); };
addEventListener('resize', backdrop);
const isDark = (): boolean => { const t = root.dataset['theme']; return t === 'dark' || (t !== 'light' && darkSystem.matches); };
function recolour(): void {
  backdrop();
  root.classList.toggle('dark', isDark());
  themeBtn.setAttribute('aria-checked', String(isDark()));
  readColours(); stats?.recolour();
}
const hostTheme = root.dataset['theme'];
function apply(): void {
  sound.volume = settings.volume;
  look.blocks = settings.blocks; fx.on = look.full = sound.full = settings.effects === 'full';
  root.classList.toggle('full', fx.on); if (!fx.on) fx.reset();
  const effectsLabel = byId('fxBtn', HTMLElement).querySelector('span');
  if (effectsLabel) effectsLabel.textContent = fx.on ? 'Effects: full' : 'Effects: light';
  const theme = settings.theme === 'auto' ? hostTheme : settings.theme;
  if (theme === undefined) delete root.dataset['theme']; else root.dataset['theme'] = theme;
  recolour(); saveSettings(settings);
}
darkSystem.addEventListener('change', recolour);
new MutationObserver(recolour).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
new ResizeObserver(layout).observe(stage);

defineRanks();
apply();
if (location.hash === HASH) go('stats'); else begin();
requestAnimationFrame(frame);
if (import.meta.env['VITE_ACCOUNTS'] === '1') void sync.connect();

export interface TrainerHandle { screen: Screen; beat: Beat; session: Session | null; run: Run | null; profile: Profile }
declare global { interface Window { trainer: () => TrainerHandle } }
window.trainer = (): TrainerHandle => ({ screen, beat, session, run, profile });
