import '../style.css';
import { FIRST_CHECK, GAP, GOALS, log, measure, nextSkill, record } from '../coach/coach';
import { answerFrames, lessonFrames } from '../coach/demo';
import type { Frame } from '../coach/demo';
import { Drill, MAX_LEVEL, SKILLS } from '../coach/drills';
import type { Skill } from '../coach/drills';
import { isGoal, parseProfile } from '../coach/profile';
import type { Goal, PieceLog, Profile } from '../coach/profile';
import { Game, at, drop } from '../engine/game';
import type { LockInfo } from '../engine/game';
import { cleanSpots, extraPresses } from '../engine/solver';
import { readStore, writeStore } from '../sync/storage';
import { Sync } from '../sync/sync';
import { byId, esc } from './dom';
import { ACTIONS, ACTION_LIST, Input, isAction } from './input';
import type { Action } from './input';
import { VIEWS } from './panel';
import type { View } from './panel';
import { isLook, isSlider, isTheme, loadSettings, saveSettings, sliderText } from './settings';
import { play, sound } from './sound';
import { LIP, drawBoard, drawPieces, readColours } from './view';
import type { Flash, Particle } from './view';

const main = byId('main', HTMLElement), table = byId('table', HTMLElement), sheet = byId('sheet', HTMLElement), statusLine = byId('status', HTMLElement), veil = byId('veil', HTMLElement);
const board = byId('board', HTMLCanvasElement), hold = byId('hold', HTMLCanvasElement), next = byId('next', HTMLCanvasElement);
const holdBox = byId('holdBox', HTMLElement), nextBox = byId('nextBox', HTMLElement), pad = byId('pad', HTMLElement);
const goalBtn = byId('goalBtn', HTMLButtonElement), pauseBtn = byId('pauseBtn', HTMLButtonElement), progressBtn = byId('progressBtn', HTMLButtonElement), settingsBtn = byId('settingsBtn', HTMLButtonElement), fold = byId('fold', HTMLButtonElement), restartBtn = byId('restartBtn', HTMLButtonElement), themeBtn = byId('themeBtn', HTMLButtonElement);
const root = document.documentElement;
const narrow = matchMedia('(max-width: 820px)'), touch = matchMedia('(pointer: coarse)'), still = matchMedia('(prefers-reduced-motion: reduce)'), darkSystem = matchMedia('(prefers-color-scheme: dark)');

// ---- state
/** choosing a goal, playing, paused for a lesson, practising, or just passed */
type Mode = 'goal' | 'play' | 'lesson' | 'drill' | 'passed';
let mode: Mode = 'goal', view: View = 'goal', open = true, paused = false;
let sinceLesson = 0, foldedByHand = false, missNote: string | null = null, waitMs = 0, veilText = '';
let game: Game | null = null, drill: Drill | null = null, skill: Skill = 'finesse', bot: Game | null = null, botMs = 0;
let demo: { frames: Frame[]; i: number; ms: number } = { frames: [], i: 0, ms: 0 };
let rebinding: Action | null = null, rendered: View | null = null, pieces: PieceLog[] = [];
let flash: Flash[] = [], parts: Particle[] = [], nudge = 0;

const settings = loadSettings();
let profile = parseProfile(readStore('stack.profile'));
const saveProfile = (): void => { writeStore('stack.profile', profile); };
const sync = new Sync({
  get: (): Profile => profile,
  set: (p: Profile): void => { profile = p; saveProfile(); refresh(); },
});

function live(): Game | null {
  if (paused || waitMs > 0) return null;
  if (mode === 'play') return game;
  return mode === 'drill' ? drill?.game ?? null : null;
}
function shown(): Game | null {
  if (mode === 'goal') return bot;
  return mode === 'drill' || mode === 'passed' ? drill?.game ?? null : game;
}
const input = new Input(settings, live, (a, ok) => { if (a === 'hold' && ok) play.hold(); });

// ---- playing
function effects(info: LockInfo): void {
  if (info.lines === 0) play.drop();
  else {
    flash.push(...info.cleared.map(y => ({ y, life: 1 })));
    play.clear(info.spin === null ? info.lines : info.lines + 2);
  }
  if (settings.look !== 'flashy' || still.matches) return;
  nudge = 5;
  for (const y of info.cleared) for (let i = 0; i < 20; i++) {
    const x = Math.floor(i / 2), under = at(info.before, x, y);
    parts.push({ x: x + 0.5, y: y + 0.5, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 12, life: 1, t: under === 0 ? info.type : under });
  }
}
function sendPieces(): void {
  if (pieces.length === 0) return;
  sync.note('play', { goal: profile.goal, pieces: pieces.map(p => [p.ms, p.extra, Number(p.straight), Number(p.gap)]) });
  pieces = [];
  void sync.push();
}
function onLock(info: LockInfo): void {
  pieces.push(record(profile, info, extraPresses(info)));
  effects(info);
  sinceLesson++;
  if (profile.pieces % 10 === 0) saveProfile();
  if (pieces.length >= 50) sendPieces();
  // Wait for a line clear so the break lands on a natural pause.
  const due = profile.last === null ? FIRST_CHECK : GAP;
  if (sinceLesson >= due && (info.lines > 0 || sinceLesson >= due + 12)) {
    const k = nextSkill(profile);
    if (k === null) sinceLesson = 0; else teach(k);
  }
  showStatus();
}
function startGame(): void {
  const g = new Game({
    gravity: 1, onLock,
    // No game over: the board clears and you carry on.
    onTopOut: () => { say('Fresh board. Carry on.', 1100); play.hold(); setTimeout(() => { if (game === g) startGame(); }, 0); },
  });
  game = g;
}
function begin(goal: Goal): void {
  profile.goal = goal;
  saveProfile();
  if (game === null) startGame();
  mode = 'play'; paused = false; drill = null; sinceLesson = Math.min(sinceLesson, 5);
  show(null);
  say('Just play', 900);
}
function say(text: string, ms: number): void { veilText = text; waitMs = ms; input.release(); showVeil(); }

// ---- teaching
const animate = (frames: Frame[]): void => { demo = { frames, i: 0, ms: 0 }; };
function teach(k: Skill): void {
  skill = k; mode = 'lesson'; foldedByHand = false;
  input.release(); play.pause(); sendPieces();
  animate(lessonFrames(k));
  show('lesson');
}
function showAnswer(d: Drill): void { animate(answerFrames(d)); show('stuck'); }
function practise(): void {
  const k = skill, level = Math.min(profile.levels[k], MAX_LEVEL - 1);
  const d = new Drill(k, level, measure(profile)?.pps ?? 1, {
    hit: info => { effects(info); play.hit(d.streak); missNote = null; if (open && !foldedByHand) show(null); showStatus(); },
    miss: why => {
      play.miss(); missNote = why; input.release();
      // Stuck: bring the panel back with the answer to this exact board.
      if (d.misses >= 2 && !foldedByHand && !narrow.matches) setTimeout(() => { if (drill === d && mode === 'drill') showAnswer(d); }, 0);
      showStatus();
    },
    pass: () => {
      profile.levels[k] = Math.max(profile.levels[k], level + 1); profile.last = k;
      log(profile, `${SKILLS[k].name}, level ${String(level + 1)} of ${String(MAX_LEVEL)}`);
      saveProfile(); noteDrill(d, true); play.pass(); input.release();
      mode = 'passed'; veilText = `${level + 1 < MAX_LEVEL ? 'Passed' : 'Mastered'}. Back to your game`;
      show(null);
      setTimeout(resume, 1600);
    },
  });
  drill = d; mode = 'drill'; paused = false; missNote = null;
  show(null);
}
/** Starts the current board or exercise again from the top. */
function restart(): void {
  if (mode === 'drill') { practise(); say('From the top', 600); return; }
  if (mode !== 'play') return;
  paused = false; sinceLesson = 0; flash = []; parts = [];
  sendPieces(); startGame(); show(null); say('Fresh board', 600);
}
function noteDrill(d: Drill, passed: boolean): void {
  sync.note('drill', { skill: d.skill, level: d.level, passed, misses: d.totalMisses });
  void sync.push();
}
function resume(): void {
  if (mode === 'goal') return;
  mode = 'play'; sinceLesson = 0; drill = null; missNote = null;
  show(null);
  say('Carry on', 900);
}
function skip(): void {
  if (drill !== null) noteDrill(drill, false);
  profile.last = skill;
  resume();
}

// ---- panel
function show(v: View | null): void {
  open = v !== null;
  if (v !== null) { view = v; render(); }
  document.body.classList.toggle('open', open);
  fold.setAttribute('aria-expanded', String(open));
  fold.setAttribute('aria-label', open ? 'Fold panel away' : 'Open panel');
  progressBtn.setAttribute('aria-pressed', String(open && view === 'progress'));
  settingsBtn.setAttribute('aria-pressed', String(open && view === 'settings'));
  showStatus(); showVeil();
}
function render(): void {
  const top = view === rendered ? sheet.scrollTop : 0;
  sheet.innerHTML = VIEWS[view]({ profile, settings, skill, account: sync.account, rebinding });
  sheet.scrollTop = top; rendered = view;
}
function refresh(): void { if (open && view === 'progress') render(); showStatus(); }
function toggle(): void {
  foldedByHand = true;
  if (open) { close(); return; }
  if (mode === 'drill' && drill !== null) { showAnswer(drill); return; }
  if (mode === 'lesson' || mode === 'goal') { show(mode); return; }
  openView('progress');
}
function openView(v: 'goal' | 'progress' | 'settings'): void {
  if (open && view === v) { close(); return; }
  input.release();
  if (mode !== 'goal') paused = true;
  show(v);
}
function close(): void {
  if (mode === 'goal') { show('goal'); return; }
  const wasPaused = paused;
  paused = false;
  if (mode === 'lesson') { show(view === 'lesson' ? null : 'lesson'); return; }
  show(null);
  if (wasPaused && mode === 'play') say('Carry on', 700);
}
function togglePause(): void {
  if (paused) { close(); return; }
  paused = true; input.release(); showStatus(); showVeil();
}
function statusHtml(): string {
  if ((mode === 'drill' || mode === 'passed') && drill !== null) {
    const { streak, need } = drill, dots = Array.from({ length: need }, (_, i) => `<i class="${i < streak ? 'on' : ''}"></i>`).join('');
    const line = missNote === null ? `<span>${SKILLS[skill].tip}</span>` : `<span class="bad">${esc(missNote)}</span>`;
    return `<span class="dots" role="img" aria-label="${String(streak)} of ${String(need)}">${dots}</span>${line}${mode === 'drill' ? '<button class="quiet" id="skipDrill">Skip</button>' : ''}`;
  }
  if (mode === 'lesson' && !open) return '<button class="go" id="reopen">Show the lesson</button>';
  if (mode !== 'play' || game === null) return '';
  const m = measure(profile);
  return `<span><b>${String(game.lines)}</b> lines</span>${m === null ? '' : `<span><b>${m.pps.toFixed(1)}</b> pieces a second</span>`}`;
}
function showStatus(): void {
  goalBtn.textContent = mode === 'goal' || profile.goal === null ? 'Stack trainer' : GOALS[profile.goal].name;
  pauseBtn.hidden = mode === 'goal' || mode === 'lesson';
  restartBtn.hidden = mode !== 'play' && mode !== 'drill';
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  statusLine.innerHTML = statusHtml();
}
function showVeil(): void {
  const text = paused && mode !== 'goal' && mode !== 'lesson' ? 'Paused' : waitMs > 0 || mode === 'passed' ? veilText : '';
  veil.hidden = text === ''; veil.textContent = text;
}

// ---- drawing
let cell = 24, small = 14, across = false;
function layout(): void {
  across = narrow.matches;
  const m = main.getBoundingClientRect(), padHeight = touch.matches ? 124 : 0;
  // Size for the open panel, so the board glides instead of rescaling.
  const w = across ? m.width - 24 : m.width - 448, h = m.height - (across ? 146 : 72) - padHeight;
  cell = Math.max(10, Math.floor(Math.min(h / (20 + LIP), across ? w / 10 : (w - 36) / 16.05)));
  small = across ? 11 : Math.round(cell * 0.72);
  table.style.setProperty('--veil', `${String(LIP * cell)}px`);
  table.style.setProperty('--lip', across ? '0px' : `${String(LIP * cell - 8)}px`);
}
function drawDemo(): void {
  const canvas = document.getElementById('demo'), label = document.getElementById('demoKey'), f = demo.frames[demo.i];
  if (!(canvas instanceof HTMLCanvasElement) || label === null || f === undefined) return;
  const { key } = f;
  drawBoard(canvas, 22, { rows: 8, lip: 2, board: f.board, cur: f.cur ?? null, target: f.target ?? null, mark: f.mark ?? null });
  if (label.textContent !== (key ?? '')) {
    label.replaceChildren();
    if (key !== undefined) { const chip = document.createElement('span'); chip.textContent = key; label.append(chip); }
  }
}
function draw(): void {
  const g = shown();
  if (g === null) return;
  const inDrill = mode === 'drill' || mode === 'passed';
  drawBoard(board, cell, { board: g.board, cur: g.cur, ghost: mode === 'goal' ? null : g.ghost(), target: inDrill ? drill?.target ?? null : null, clock: mode === 'drill' ? drill?.clock ?? null : null, flash, parts, nudge });
  drawPieces(hold, [g.hold], small, across, 1, g.held);
  drawPieces(next, g.queue, small, across, across ? 4 : 5);
  holdBox.style.visibility = g.canHold ? '' : 'hidden';
  nextBox.style.visibility = g.queue.length > 0 ? '' : 'hidden';
  if (open) drawDemo();
}
/** Plays quietly in the background while someone picks a goal. */
function botStep(): void {
  if (!bot?.cur || bot.pieces > 60) bot = new Game({ gravity: 0, onTopOut: () => { bot = null; } });
  if (bot.cur === null) return;
  const spot = cleanSpots(bot.board, bot.cur.t).sort((a, b) => b.p.y - a.p.y)[0];
  bot.cur = spot?.p ?? drop(bot.board, bot.cur);
  bot.lock();
}
let lastFrame = performance.now();
function frame(now: number): void {
  const ms = Math.min(50, now - lastFrame);
  lastFrame = now;
  if (waitMs > 0 && !paused) { waitMs -= ms; if (waitMs <= 0) showVeil(); }
  if (live() !== null) { input.tick(ms); live()?.tick(ms); }
  if (mode === 'goal' && !still.matches) { botMs += ms; if (botMs > 650) { botMs = 0; botStep(); } }
  demo.ms += ms;
  if (demo.ms > (demo.frames[demo.i]?.ms ?? Infinity)) { demo.ms = 0; demo.i = (demo.i + 1) % demo.frames.length; }
  nudge = nudge < 0.2 ? 0 : nudge * 0.8;
  flash = flash.map(f => ({ ...f, life: f.life - ms / 220 })).filter(f => f.life > 0);
  parts = parts.map(p => ({ ...p, x: p.x + p.vx * ms / 1000, y: p.y + p.vy * ms / 1000, vy: p.vy + 40 * ms / 1000, life: p.life - ms / 700 })).filter(p => p.life > 0);
  draw();
  requestAnimationFrame(frame);
}

// ---- events
const CLICKS: Record<string, () => void> = {
  practise, skip, skipDrill: skip, gotit: () => { show(null); }, reopen: () => { show('lesson'); }, fold: toggle, pauseBtn: togglePause, restartBtn: restart,
  themeBtn: () => { settings.theme = isDark() ? 'light' : 'dark'; apply(); if (open && view === 'settings') render(); },
  progressBtn: () => { openView('progress'); }, settingsBtn: () => { openView('settings'); }, goalBtn: () => { if (mode !== 'goal') openView('goal'); },
};
document.addEventListener('click', e => {
  const b = e.target instanceof Element ? e.target.closest('button') : null;
  if (b === null) return;
  const { goal, set, v, key } = b.dataset;
  if (isGoal(goal)) begin(goal);
  else if (set === 'look' && isLook(v)) { settings.look = v; apply(); render(); }
  else if (set === 'theme' && isTheme(v)) { settings.theme = v; apply(); render(); }
  else if (isAction(key)) { rebinding = key; render(); }
  else CLICKS[b.id]?.();
  // Otherwise Space would press the last button instead of dropping the piece.
  if (live() !== null) b.blur();
});
sheet.addEventListener('input', e => {
  if (!(e.target instanceof HTMLInputElement) || !isSlider(e.target.id)) return;
  const id = e.target.id;
  settings[id] = e.target.valueAsNumber;
  byId(`${id}Out`, HTMLOutputElement).textContent = sliderText(settings, id);
  apply();
  if (id === 'volume') play.hit(3);
});
function rebind(action: Action, code: string): void {
  if (code !== 'Escape') {
    const other = ACTION_LIST.find(a => settings.keys[a] === code);
    if (other !== undefined) settings.keys[other] = settings.keys[action];
    settings.keys[action] = code;
    apply();
  }
  rebinding = null; render();
}
addEventListener('keydown', e => {
  if (rebinding !== null) { e.preventDefault(); rebind(rebinding, e.code); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const action = ACTION_LIST.find(a => settings.keys[a] === e.code);
  if (action !== undefined && live() !== null) { e.preventDefault(); if (!e.repeat) input.press(action); return; }
  if (e.repeat) return;
  const onControl = e.target instanceof Element && e.target.closest('button, a, input') !== null;
  if (e.code === 'Escape') { if (open) close(); else if (mode !== 'lesson') togglePause(); }
  else if (e.code === 'KeyF') toggle();
  else if (e.code === 'KeyR') restart();
  else if (e.code === 'Enter' && mode === 'lesson' && view === 'lesson' && open && !onControl) practise();
  else if (action !== undefined && (waitMs > 0 || mode === 'passed')) e.preventDefault();
});
addEventListener('keyup', e => { for (const a of ACTION_LIST) if (settings.keys[a] === e.code) input.up(a); });
addEventListener('blur', () => { input.release(); if (mode === 'play' && !paused) togglePause(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { saveProfile(); sendPieces(); } });

const PAD: [Action, string][] = [
  ['hold', ''], ['ccw', 'M5 5v5h5M5 10a8 8 0 1 1-1 5'], ['cw', 'M19 5v5h-5M19 10a8 8 0 1 0 1 5'], ['hard', 'M5 5l7 7 7-7M5 12l7 7 7-7'],
  ['left', 'M15 5l-7 7 7 7'], ['right', 'M9 5l7 7-7 7'], ['soft', 'M5 9l7 7 7-7'], ['flip', ''],
];
for (const [action, path] of PAD) {
  const b = document.createElement('button');
  b.dataset['pad'] = action; b.setAttribute('aria-label', ACTIONS[action]);
  b.innerHTML = path === '' ? (action === 'hold' ? 'Hold' : 'Flip') : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('down'); input.press(action); });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(end, () => { b.classList.remove('down'); input.up(action); });
  b.addEventListener('contextmenu', e => { e.preventDefault(); });
  pad.append(b);
}
const isDark = (): boolean => { const t = root.dataset['theme']; return t === 'dark' || (t !== 'light' && darkSystem.matches); };
function recolour(): void {
  root.classList.toggle('dark', isDark());
  themeBtn.setAttribute('aria-label', isDark() ? 'Use light colours' : 'Use dark colours');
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
new ResizeObserver(layout).observe(main);

apply(); layout();
for (let i = 0; i < 12; i++) botStep();
show('goal');
requestAnimationFrame(frame);
// Accounts need the server. The GitHub Pages site has none, so it never asks.
if (import.meta.env['VITE_ACCOUNTS'] === '1') void sync.connect().then(refresh);

/** A handle for automated checks: what is on screen, and a way to jump to a lesson. */
export interface TrainerHandle { mode: Mode; waiting: boolean; game: Game | null; drill: Drill | null; profile: Profile; teach: (k: Skill) => void }
declare global { interface Window { trainer: () => TrainerHandle } }
window.trainer = (): TrainerHandle => ({ mode, waiting: waitMs > 0, game, drill, profile, teach });
