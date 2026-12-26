import '../style.css';
import { drop, emptyBoard } from '../engine/game';
import type { Game, LockInfo } from '../engine/game';
import { Sync } from '../sync/sync';
import { readStore, writeStore } from '../sync/storage';
import { KEEP_RUNS, parseProfile } from '../train/profile';
import type { Profile } from '../train/profile';
import { MINUTE, OPENING, Run, TESTS } from '../train/run';
import type { Test } from '../train/run';
import { NEED, STREAK, Session, WINDOW } from '../train/session';
import type { Mark, Result } from '../train/session';
import { GOALS, SKILLS, TWISTS, isGoal, isId, rank, suggest } from '../train/tree';
import type { Goal, Id } from '../train/tree';
import { byId, esc } from './dom';
import { ACTIONS, ACTION_LIST, BIND_LIST, Input, isBind, keyName } from './input';
import type { Action, Bind } from './input';
import { goals, profileButtons, seconds, settings as settingsPage, tree } from './screens';
import { ZYROS, isSlider, loadSettings, saveSettings, setShown, setupOf, shownValue, unitText } from './settings';
import { play as sounds, sound } from './sound';
import { LIP, drawBoard, drawPieces, readColours } from './view';
import type { Flash } from './view';
import type { Setup } from './settings';

const page = byId('page', HTMLElement), playArea = byId('play', HTMLElement), stage = byId('stage', HTMLElement), notes = byId('notes', HTMLElement), veil = byId('veil', HTMLElement), pad = byId('pad', HTMLElement);
const board = byId('board', HTMLCanvasElement), hold = byId('hold', HTMLCanvasElement), next = byId('next', HTMLCanvasElement), holdBox = byId('holdBox', HTMLElement);
const back = byId('back', HTMLButtonElement), themeBtn = byId('themeBtn', HTMLButtonElement), fold = byId('fold', HTMLButtonElement), dialog = byId('settings', HTMLDialogElement), intro = byId('intro', HTMLDialogElement);
const root = document.documentElement, narrow = matchMedia('(max-width: 900px)'), touch = matchMedia('(pointer: coarse)'), darkSystem = matchMedia('(prefers-color-scheme: dark)');

type Screen = 'tree' | 'goals' | 'practice' | 'run';
type Beat = 'ready' | 'go' | 'wait' | 'result';
let screen: Screen = 'tree', beat: Beat = 'ready', beatMs = 0, paused = false, folded = false;
let session: Session | null = null, run: Run | null = null, twist = 0, onboarding = false;
let queue: Id[] = [], turn = 0, sinceRun = 0, note: string | null = null, result: Result | null = null, before: number | undefined;
let flash: Flash[] = [], nudge = 0, rebinding: Bind | null = null;
const SETS_PER_RUN = 4;

const settings = loadSettings();
let profile = parseProfile(readStore('stack.profile'));
const save = (): void => { profile.at = Date.now(); writeStore('stack.profile', profile); };
const sync = new Sync({ get: () => profile, set: p => { profile = p; save(); if (screen === 'tree') render(); } });

const inGame = (): boolean => screen === 'practice' || screen === 'run';
const live = (): Game | null => (paused || beat !== 'go' || dialog.open ? null : screen === 'practice' ? session?.game ?? null : screen === 'run' ? run?.game ?? null : null);
const shown = (): Game | null => (screen === 'practice' ? session?.game : run?.game) ?? null;
const input = new Input(settings, live, (a, ok) => { if (a === 'hold' && ok) sounds.hold(); });

function go(to: Screen): void {
  screen = to; paused = false; note = null; result = null; input.release();
  const playing = to === 'practice' || to === 'run';
  page.hidden = playing; playArea.hidden = !playing;
  back.textContent = to === 'tree' || onboarding ? 'Zyros Tetris Trainer' : 'Back to the tree';
  render(); layout();
}
function render(): void {
  if (screen === 'tree') page.innerHTML = tree(profile, suggest(profile.grades, profile.goal));
  else if (screen === 'goals') page.innerHTML = goals(profile);
  else { showNotes(); showVeil(); }
}
function home(): void { session = null; run = null; onboarding = false; refreshTicks(); go('tree'); }
function refreshTicks(): void {
  profile.ticked = profile.ticked.filter(id => profile.grades[id] !== 'A');
  for (const id of suggest(profile.grades, profile.goal)) if (profile.ticked.length < 2 && !profile.ticked.includes(id)) profile.ticked.push(id);
  save();
}
function setBeat(b: Beat, ms = 0): void { beat = b; beatMs = ms; input.release(); showVeil(); }

function practise(): void { queue = [...profile.ticked]; turn = 0; sinceRun = 0; nextSet(); }
function nextSet(): void {
  const id = queue[turn % Math.max(1, queue.length)];
  if (id === undefined) { home(); return; }
  if (sinceRun >= SETS_PER_RUN) { sinceRun = 0; startRun('forty'); return; }
  turn++;
  before = profile.best[id];
  session = new Session(id, before !== undefined, {
    placed: effects,
    solved: info => { effects(info); flash = []; sounds.hit(session?.done ?? 0); note = null; showNotes(); },
    missed: why => { sounds.miss(); note = why; input.release(); showNotes(); if (session?.phase === 'timed') setBeat('wait', 900); },
    phase: () => { sounds.pause(); showNotes(); note = null; setBeat('wait', 1300); },
    finished: r => { finishSet(r); },
  }, Math.random, profile.grades[id]);
  run = null; go('practice'); setBeat('wait', 1200);
}
function finishSet(r: Result): void {
  result = r; sinceRun++; profile.sets++;
  if (r.seconds !== null) profile.best[r.id] = Math.min(r.seconds, before ?? Infinity);
  if (r.grade !== null && (profile.grades[r.id] === undefined || rank(r.grade) >= rank(profile.grades[r.id]))) profile.grades[r.id] = r.grade;
  save(); sync.note('set', { ...r }); void sync.push();
  if (r.grade === null) sounds.pause(); else sounds.pass();
  showNotes(); setBeat('result', 3200);
}

function startRun(test: Test, target = 0): void {
  twist = target; session = null;
  run = new Run(test, info => { effects(info); showNotes(); }, () => { finishRun(); });
  setBeat('ready'); go('run');
}
function finishRun(): void {
  const r = run;
  if (!r) return;
  Object.assign(profile.grades, r.grades());
  if (r.test !== 'dig') {
    profile.runs = [...profile.runs, r.log(Date.now())].slice(-KEEP_RUNS);
    for (const n of TWISTS) if (r.doubles >= n && !profile.twists.includes(n)) profile.twists.push(n);
  }
  save(); sync.note('run', { test: r.test, ms: Math.round(r.ms), score: r.test === 'attack' ? r.attack.total : r.score, doubles: r.doubles }); void sync.push();
  sounds.pass(); showNotes(); setBeat('result', 0);
}
function afterRun(): void {
  const r = run;
  if (!r) return;
  if (onboarding) {
    const following = OPENING[OPENING.indexOf(r.test) + 1];
    if (following === undefined) go('goals'); else startRun(following);
  } else home();
}
function onwards(): void {
  if (beat === 'ready') { setBeat('wait', 900); showNotes(); }
  else if (beat === 'result') { if (screen === 'practice') nextSet(); else afterRun(); }
}
function effects(info: LockInfo): void {
  if (info.lines === 0) { sounds.drop(); return; }
  flash.push(...info.cleared.map(y => ({ y, life: 1 }))); nudge = info.lines === 4 || info.spin === 'full' ? 5 : 2;
  sounds.clear(info.spin === null ? info.lines : info.lines + 2);
}

const dots = (n: number, of: number): string => `<div class="dots" role="img" aria-label="${String(n)} of ${String(of)}">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : i === n ? 'now' : ''}"></i>`).join('')}</div>`;
function runNotes(r: Run): string {
  const t = TESTS[r.test], timed = profile.runs.filter(x => x.attack === null), first = timed[0], best = Math.min(...timed.map(x => x.ms));
  const doubles = twist > 0 ? `<p>${String(r.doubles)} of ${String(twist)} T-spin doubles</p>${dots(Math.min(r.doubles, twist), twist)}` : '';
  if (r.over) {
    const compare = r.test === 'forty' && twist === 0 && timed.length > 1 && first !== undefined ? `<p>${r.ms <= best ? 'This is your best run.' : `Your best is ${seconds(best)}.`} Your first was ${seconds(first.ms)}.</p>` : '';
    const title = r.test === 'attack' ? `${String(r.attack.total)} attack` : r.test === 'dig' ? `${String(r.dug)} rows cleared` : `${seconds(r.ms)} seconds`;
    const more = onboarding && r.test === 'attack';
    return `<h1>${title}</h1>${r.test === 'attack' ? `<p>40 lines in ${seconds(r.ms)}</p>` : ''}${doubles}${compare}<button class="go" id="onwards">${more ? 'Next: dig for a minute' : onboarding ? 'Pick a goal' : 'See the tree'}</button>${more ? '<button class="link" id="skipTests">Skip digging</button>' : ''}`;
  }
  const { last: hit, total } = r.attack;
  const attack = r.test === 'attack' ? `<p class="attack"><strong>${String(total)}</strong> attack</p><p class="hit">${hit === null ? '' : `${hit.name} <b>+${String(hit.sent)}</b>`}</p>` : '';
  return `<h1>${twist > 0 ? `${String(twist)} T-spin double${twist > 1 ? 's' : ''} in 40 lines` : t.name}</h1>${attack}<p class="clock" id="clock"></p><p>${String(r.score)} ${t.unit}</p>${r.test === 'dig' ? '' : dots(Math.min(40, r.lines), 40)}${doubles}<p class="faint">Press ${esc(keyName(settings.keys.restart))} to start again</p>`;
}
function showNotes(): void {
  if (screen === 'run' && run && beat === 'ready') { notes.innerHTML = ''; return; }
  if (screen === 'run' && run) { notes.innerHTML = runNotes(run); return; }
  if (screen !== 'practice' || !session) return;
  const s = SKILLS[session.id], { phase, limit } = session;
  if (result) {
    const change = before === undefined || result.seconds === null ? '' : `<p>${result.seconds < before ? `${(before - result.seconds).toFixed(1)} s faster than your best` : `Your best is ${before.toFixed(1)} s`}</p>`;
    notes.innerHTML = `<h1>${s.name}</h1><p>${result.seconds === null ? `A ${result.target} needs ${String(NEED)} of your last ${String(WINDOW)} under ${String(limit)} s. It comes round again later.` : `${result.seconds.toFixed(1)} seconds a puzzle`}</p>${change}`;
    return;
  }
  const line = phase === 'timed' ? `Solve ${String(NEED)} of your last ${String(WINDOW)} first try, each under ${String(limit)} s`
    : session.showing ? (phase === 'coached' ? 'Follow the outline and take your time' : 'Follow the outline, then try the next one yourself') : `Solve ${String(STREAK)} in a row without the coach`;
  const squares = phase === 'timed' ? markSquares(session.marks) : dots(session.done, session.count);
  const time = phase === 'timed' && session.lastTime !== null ? `<p class="last">Last one: <b>${session.lastTime.toFixed(1)} s</b></p>` : '';
  const ask = phase === 'alone' && !session.showing ? '<button class="link" id="coachMe">Show me this one</button>' : '';
  notes.innerHTML = `<h1>${s.name}</h1><p>${s.tip}</p><div class="phase"><h2>${phaseName(session)}</h2><p>${line}</p>${squares}${time}<p class="bad">${note === null ? '' : esc(note)}</p>${ask}</div>`;
}
const phaseName = (s: Session): string => (s.phase === 'timed' ? 'Against the clock' : s.showing ? 'Coached' : 'On your own');
const MARKS: Record<Mark, string> = { good: 'in time', slow: 'too slow', miss: 'missed' };
const markSquares = (marks: Mark[]): string => `<div class="dots marks" role="img" aria-label="${marks.map(m => MARKS[m]).join(', ')}">${Array.from({ length: WINDOW }, (_, i) => `<i class="${marks[i] ?? (i === marks.length ? 'now' : '')}"></i>`).join('')}</div>`;
function veilHtml(): string {
  if (paused) return '<strong>Paused</strong><span>Press any key to go on</span>';
  if (beat === 'ready' && run) return `<strong>${twist > 0 ? `${String(twist)} T-spin double${twist > 1 ? 's' : ''}` : TESTS[run.test].name}</strong><span>${twist > 0 ? 'Land them while you clear 40 lines' : TESTS[run.test].line}</span><span class="press">Press any key</span>`;
  if (beat === 'wait') return note !== null && session?.phase === 'timed' ? `<strong>Missed</strong><span>${esc(note)}</span>` : `<strong>${screen === 'practice' && session ? phaseName(session) : 'Ready'}</strong>`;
  if (beat === 'result' && screen === 'practice' && result) { const up = sinceRun >= SETS_PER_RUN ? '40 lines' : SKILLS[queue[turn % queue.length] ?? result.id].name; return `${result.grade === null ? '<strong>Not yet</strong>' : `<strong class="grade g${result.grade}">${result.grade}</strong>`}<span>Next: ${up}</span>`; }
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
  const secret = screen === 'practice' && session?.phase === 'timed' && (paused || beat === 'wait'), hidden = beat === 'ready' || secret;
  drawBoard(board, cell, { board: secret ? emptyBoard() : g.board, cur: hidden ? null : g.cur, ghost: hidden || !g.cur ? null : drop(g.board, g.cur), guide: hidden ? null : session?.guide ?? null, flash, nudge });
  drawPieces(hold, [secret ? null : g.hold], small, false, 1, g.held);
  drawPieces(next, hidden ? [] : g.queue, small, false, 5);
  holdBox.style.visibility = g.canHold ? '' : 'hidden';
}
let last = performance.now();
function frame(now: number): void {
  const ms = Math.min(50, now - last);
  last = now;
  if (!paused && !dialog.open && beatMs > 0) { beatMs -= ms; if (beatMs <= 0) { if (beat === 'wait') setBeat('go'); else if (beat === 'result') onwards(); } }
  if (live()) { input.tick(ms); if (screen === 'practice') session?.tick(ms); else run?.tick(ms); }
  if (screen === 'practice') session?.idle(3);
  const clock = document.getElementById('clock');
  if (clock && run) clock.textContent = run.test !== 'dig' ? seconds(run.ms) : `${String(Math.ceil((MINUTE - run.ms) / 1000))} s left`;
  nudge = nudge < 0.2 ? 0 : nudge * 0.8;
  flash = flash.map(f => ({ ...f, life: f.life - ms / 220 })).filter(f => f.life > 0);
  draw();
  requestAnimationFrame(frame);
}

function chooseGoal(g: Goal): void { profile.goal = g; profile.ticked = GOALS[g].first.filter(id => profile.grades[id] !== 'A').slice(0, 2); home(); }
function drawSettings(): void { dialog.innerHTML = settingsPage(settings, rebinding, sync.account); }
function openSettings(): void {
  input.release(); rebinding = null;
  if (inGame() && beat === 'go') { paused = true; showVeil(); }
  drawSettings(); dialog.showModal();
}
function saveMine(): void { settings.mine = setupOf(settings); apply(); drawSettings(); }
function useSetup(from: Setup | null): void { if (from) { Object.assign(settings, setupOf(from)); apply(); drawSettings(); } }
function toggleFold(): void { folded = !folded; playArea.classList.toggle('folded', folded); fold.setAttribute('aria-label', folded ? 'Show notes' : 'Fold notes away'); layout(); }
const CLICKS: Record<string, () => void> = {
  back: () => { if (!onboarding && screen !== 'tree') home(); }, run40: () => { startRun('forty'); }, practise, changeGoal: () => { go('goals'); }, onwards, skipTests: () => { intro.close(); go('goals'); }, startTests: () => { intro.close(); onwards(); }, introSettings: openSettings,
  fold: toggleFold, settingsBtn: openSettings, closeSettings: () => { dialog.close(); }, saveMine, coachMe: () => { session?.help(); note = null; input.release(); showNotes(); }, useMine: () => { useSetup(settings.mine); }, useZyros: () => { useSetup(ZYROS); },
  themeBtn: () => { settings.theme = isDark() ? 'light' : 'dark'; apply(); },
};
document.addEventListener('click', e => {
  const b = e.target instanceof Element ? e.target.closest('button') : null;
  if (!b) { if (e.target instanceof Element && veil.contains(e.target)) wake(); return; }
  const { goal, tick, twist: doubles, key } = b.dataset;
  if (isGoal(goal)) chooseGoal(goal);
  else if (isId(tick)) { profile.ticked = profile.ticked.includes(tick) ? profile.ticked.filter(t => t !== tick) : [...profile.ticked, tick]; save(); render(); document.querySelector<HTMLElement>(`.${b.className.split(' ')[0] ?? ''}[data-tick="${tick}"]`)?.focus(); }
  else if (doubles !== undefined) startRun('forty', Number(doubles));
  else if (isBind(key)) { rebinding = key; drawSettings(); }
  else CLICKS[b.id]?.();
  if (inGame()) b.blur();
});
function wake(): boolean {
  if (paused) { paused = false; showVeil(); return true; }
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
dialog.addEventListener('cancel', e => { if (rebinding !== null) e.preventDefault(); });
function restart(): void {
  if (screen === 'practice') { session?.reset(); paused = false; showVeil(); }
  else if (run && !run.over && beat !== 'ready') { startRun(run.test, twist); setBeat('wait', 900); showNotes(); }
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
  b.addEventListener('pointerdown', e => { e.preventDefault(); input.press(action); });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(end, () => { input.up(action); });
  b.addEventListener('contextmenu', e => { e.preventDefault(); });
  pad.append(b);
}
pad.hidden = !touch.matches;

const isDark = (): boolean => { const t = root.dataset['theme']; return t === 'dark' || (t !== 'light' && darkSystem.matches); };
function recolour(): void {
  root.classList.toggle('dark', isDark());
  const label = themeBtn.querySelector('span');
  if (label) label.textContent = isDark() ? 'Light' : 'Dark';
  readColours();
}
const hostTheme = root.dataset['theme'];
function apply(): void {
  sound.volume = settings.volume;
  const theme = settings.theme === 'auto' ? hostTheme : settings.theme;
  if (theme === undefined) delete root.dataset['theme']; else root.dataset['theme'] = theme;
  recolour(); saveSettings(settings);
}
darkSystem.addEventListener('change', recolour);
new MutationObserver(recolour).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
new ResizeObserver(layout).observe(stage);

apply();
if (profile.runs.length === 0 && profile.goal === null) { onboarding = true; startRun('attack'); intro.showModal(); } else home();
requestAnimationFrame(frame);
if (import.meta.env['VITE_ACCOUNTS'] === '1') void sync.connect();

export interface TrainerHandle { screen: Screen; beat: Beat; session: Session | null; run: Run | null; profile: Profile }
declare global { interface Window { trainer: () => TrainerHandle } }
window.trainer = (): TrainerHandle => ({ screen, beat, session, run, profile });
