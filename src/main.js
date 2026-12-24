import { Game, ROWS, holes, drop } from './engine.js';
import { extraPresses, cleanSpots } from './solver.js';
import { Drill, SKILLS, MAX_LEVEL } from './drills.js';
import { GOALS, FIRST_CHECK, GAP, newProfile, record, measure, scores, nextSkill, reason, clock, log } from './coach.js';
import { Input, DEFAULT_KEYS, ACTIONS, keyName } from './input.js';
import { drawBoard, drawPieces, readColours, LIP } from './view.js';
import { lessonFrames, answerFrames } from './demo.js';
import { sound, play } from './sound.js';

const $ = id => document.getElementById(id), root = document.documentElement;
const narrow = matchMedia('(max-width: 820px)'), touch = matchMedia('(pointer: coarse)'), calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---- saved data
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } };
const settings = load('stack.settings', { das: 130, arr: 20, sdf: 20, volume: 0.4, theme: 'auto', look: 'minimal', keys: DEFAULT_KEYS });
settings.keys = { ...DEFAULT_KEYS, ...settings.keys };
let profile = load('stack.profile', newProfile());

// ---- state
// mode: goal (choosing) | play | lesson (paused, explaining) | drill | passed
const S = { mode: 'goal', view: 'goal', open: true, paused: false, since: 0, manual: false, note: null, wait: 0, veil: '' };
let game = null, drill = null, skill = null, demo = null, bot = null, botT = 0, rebinding = null;
const fx = { flash: [], parts: [], nudge: 0 };

const live = () => !S.paused && S.wait <= 0 && (S.mode === 'play' ? game : S.mode === 'drill' ? drill?.game : null);
const shown = () => (S.mode === 'goal' ? bot : S.mode === 'drill' || S.mode === 'passed' ? drill?.game : game) || bot;
const input = new Input(settings, live, (a, ok) => { if (a === 'hold' && ok) play.hold(); });

// ---- playing
function effects(info) {
  if (info.lines) {
    info.cleared.forEach(y => fx.flash.push({ y, life: 1 }));
    play.clear(info.spin ? info.lines + 2 : info.lines);
  } else play.drop();
  if (settings.look === 'flashy' && !calm.matches) {
    fx.nudge = 5;
    for (const y of info.cleared) for (let x = 0; x < 10; x++) for (let i = 0; i < 2; i++) fx.parts.push({ x: x + 0.5, y: y + 0.5, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 12, life: 1, t: info.before[y][x] || info.type });
  }
}
function startPlay() {
  game = new Game({
    gravity: 1,
    onLock(info) {
      record(profile, info, extraPresses(info)); effects(info); S.since++;
      if (profile.pieces % 10 === 0) store('stack.profile', profile);
      const due = profile.last ? GAP : FIRST_CHECK;
      // Wait for a line clear so the break lands on a natural pause.
      if (S.since >= due && (info.lines || S.since >= due + 12)) teach(nextSkill(profile));
      status();
    },
    // No game over: the board just clears and you carry on.
    onTopOut() { say('Fresh board. Carry on.', 1100); play.hold(); const g = game; setTimeout(() => { if (g === game) startPlay(); }, 0); },
  });
}
function begin(goal) {
  profile.goal = goal; store('stack.profile', profile);
  if (!game) startPlay();
  S.mode = 'play'; S.paused = false; drill = null; S.since = Math.min(S.since, 5);
  show(null); say('Just play', 900);
}
function say(text, ms) { S.veil = text; S.wait = ms; input.release(); veil(); }

// ---- teaching
function teach(k) {
  if (!k) { S.since = 0; return; }
  skill = k; S.mode = 'lesson'; S.manual = false; input.release(); play.pause();
  demo = { frames: lessonFrames(k), i: 0, t: 0 };
  show('lesson');
}
function practise() {
  const m = measure(profile), level = Math.min(profile.levels[skill] || 0, MAX_LEVEL - 1);
  S.mode = 'drill'; S.paused = false; S.note = null;
  drill = new Drill(skill, level, m?.pps || 1, {
    hit(info) { effects(info); play.hit(drill.streak); S.note = null; if (S.open && !S.manual) show(null); status(); },
    miss(why) {
      play.miss(); S.note = why; input.release();
      // Stuck: bring the panel back with the answer to this exact board.
      if (drill.misses >= 2 && !S.manual && !narrow.matches) setTimeout(() => { if (S.mode === 'drill' && drill.misses >= 2) { demo = { frames: answerFrames(drill), i: 0, t: 0 }; show('stuck'); } });
      status();
    },
    pass() {
      profile.levels[skill] = Math.max(profile.levels[skill] || 0, level + 1); profile.last = skill;
      log(profile, `${SKILLS[skill].name}, level ${level + 1} of ${MAX_LEVEL}`); store('stack.profile', profile);
      play.pass(); S.mode = 'passed'; input.release(); show(null);
      S.veil = level + 1 < MAX_LEVEL ? 'Passed. Back to your game' : 'Mastered. Back to your game'; veil();
      setTimeout(resume, 1600);
    },
  });
  show(null); layout();
}
function resume() { if (S.mode === 'goal') return; S.mode = 'play'; S.since = 0; drill = null; S.note = null; show(null); say('Carry on', 900); layout(); }
function skip() { profile.last = skill; resume(); }

// ---- panel
function show(view) {
  if (view) S.view = view;
  S.open = !!view;
  document.body.classList.toggle('open', S.open);
  $('fold').setAttribute('aria-expanded', S.open); $('fold').setAttribute('aria-label', S.open ? 'Fold panel away' : 'Open panel');
  if (view) render();
  $('progressBtn').setAttribute('aria-pressed', S.open && S.view === 'progress'); $('settingsBtn').setAttribute('aria-pressed', S.open && S.view === 'settings');
  status(); veil();
}
function toggle() {
  S.manual = true;
  if (S.open) return close();
  if (S.mode === 'drill') { demo = { frames: answerFrames(drill), i: 0, t: 0 }; return show('stuck'); }
  show(S.mode === 'lesson' ? 'lesson' : S.mode === 'goal' ? 'goal' : 'progress'); if (S.view === 'progress') S.paused = true; veil();
}
function openView(v) {
  if (S.open && S.view === v) return close();
  input.release(); if (S.mode !== 'goal') S.paused = true; show(v);
}
function close() {
  if (S.mode === 'goal') return show('goal');
  if (S.mode === 'lesson') return S.view === 'lesson' ? show(null) : (S.paused = false, show('lesson'));
  const was = S.paused; S.paused = false; show(null); if (was && S.mode === 'play') say('Carry on', 700);
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const demoBox = '<div id="demoBox"><canvas id="demo" aria-hidden="true"></canvas><div id="demoKey"></div></div>';
const VIEWS = {
  goal: () => `<h1>What do you want to get better at?</h1><p>Pick one and play. When something is worth fixing, we'll pause and practise it together.</p>
    <div>${Object.entries(GOALS).map(([k, g]) => `<button class="goal" data-goal="${k}" aria-pressed="${profile.goal === k}"><b>${g.name}</b><span>${g.line}</span></button>`).join('')}</div>`,
  lesson: () => {
    const l = Math.min(profile.levels[skill] || 0, MAX_LEVEL - 1), s = SKILLS[skill];
    return `<h1>${s.name}</h1><p>${esc(reason(profile, skill))}</p>${demoBox}<p>${s.tip}</p>
      <div class="row"><button class="go" id="practise">Practise</button><button class="quiet" id="skip">Not now</button></div>
      <p>${s.need[l]} in a row to pass${s.limit[l] ? ', against the clock' : '. No clock, take your time'}.</p>`;
  },
  stuck: () => `<h1>Try it like this</h1>${demoBox}<p>${SKILLS[skill].tip}</p><div class="row"><button class="go" id="gotit">Got it</button><button class="quiet" id="skip">Skip for now</button></div>`,
  progress: () => {
    const m = measure(profile), s = scores(profile, m), need = 'Play a little more';
    const text = { finesse: m ? `${Math.round(m.finesse * 100)}% shortest route` : need, clean: m ? `${Math.round(m.clean * 100)}% leave no gap` : need, pace: m ? `${m.pps.toFixed(1)} pieces a second` : need, tspin: `${profile.tspins} in play`, allclear: `${profile.allClears} in play` };
    return `<h1>Your progress</h1><p>${profile.pieces ? `${profile.pieces.toLocaleString()} pieces and ${profile.lines.toLocaleString()} lines${profile.best40 ? `. Best 40 lines: ${clock(profile.best40)}` : ''}.` : 'Your numbers fill in as you play.'}</p>
      ${Object.keys(SKILLS).map(k => `<div class="bar"><span>${SKILLS[k].short}</span><span>${text[k]}</span><div><i style="width:${Math.round(s[k] * 100)}%"></i></div></div>`).join('')}
      <p>A full bar means ready for "${GOALS[profile.goal || 'sprint'].name.toLowerCase()}".</p>
      <h2>Timeline</h2>${profile.timeline.length ? `<ul class="log">${profile.timeline.slice(0, 20).map(e => `<li>${esc(e.text)}<small>${new Date(e.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small></li>`).join('')}</ul>` : '<p>Pass your first practice and it shows up here.</p>'}`;
  },
  settings: () => {
    const range = (id, name, min, max, step, out) => `<label for="${id}"><span>${name}</span><output id="${id}Out">${out}</output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${settings[id]}"></label>`;
    const seg = (id, opts) => `<div class="seg" role="group">${opts.map(([v, n]) => `<button data-set="${id}" data-v="${v}" aria-pressed="${settings[id] === v}">${n}</button>`).join('')}</div>`;
    return `<h1>Settings</h1>
      ${range('das', 'Wait before sliding', 50, 250, 5, outText.das())}${range('arr', 'Slide speed', 0, 60, 5, outText.arr())}${range('sdf', 'Soft drop speed', 5, 41, 1, outText.sdf())}
      <p>Lower the first two until pieces start going too far, then step back once.</p>
      ${range('volume', 'Sound', 0, 1, 0.05, outText.volume())}
      <h2>Look</h2>${seg('look', [['minimal', 'Minimal'], ['flashy', 'Flashy']])}${seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])}
      <h2>Keys</h2><div class="keys">${Object.entries(ACTIONS).map(([a, n]) => `<button data-key="${a}"><span>${n}</span><b>${rebinding === a ? 'Press a key' : esc(keyName(settings.keys[a]))}</b></button>`).join('')}</div>`;
  },
};
const outText = { das: () => `${settings.das} ms`, arr: () => settings.arr ? `${settings.arr} ms a step` : 'Instant', sdf: () => settings.sdf >= 41 ? 'Instant' : `${settings.sdf}x`, volume: () => settings.volume ? `${Math.round(settings.volume * 100)}%` : 'Off' };
function render() { const y = $('sheet').scrollTop; $('sheet').innerHTML = VIEWS[S.view](); $('sheet').scrollTop = S.view === render.last ? y : 0; render.last = S.view; }

function status() {
  $('goalBtn').textContent = S.mode === 'goal' ? 'Stack trainer' : GOALS[profile.goal]?.name || 'Stack trainer';
  $('pauseBtn').hidden = S.mode === 'goal' || S.mode === 'lesson'; $('pauseBtn').textContent = S.paused ? 'Resume' : 'Pause';
  const m = measure(profile);
  $('status').innerHTML = S.mode === 'drill' || S.mode === 'passed'
    ? `<span class="dots" role="img" aria-label="${drill.streak} of ${drill.need}">${Array.from({ length: drill.need }, (_, i) => `<i class="${i < drill.streak ? 'on' : ''}"></i>`).join('')}</span><span class="${S.note ? 'bad' : ''}">${S.note ? esc(S.note) : SKILLS[skill].tip}</span>${S.mode === 'drill' ? '<button class="quiet" id="skip2">Skip</button>' : ''}`
    : S.mode === 'lesson' && !S.open ? '<button class="go" id="reopen">Show the lesson</button>'
    : S.mode === 'play' && game ? `<span><b>${game.lines}</b> lines</span>${m ? `<span><b>${m.pps.toFixed(1)}</b> pieces a second</span>` : ''}` : '';
}
function veil() {
  const t = S.paused && S.mode !== 'goal' && S.mode !== 'lesson' ? 'Paused' : S.wait > 0 || S.mode === 'passed' ? S.veil : '';
  $('veil').hidden = !t; $('veil').textContent = t;
}

// ---- drawing
let cell = 24, small = 14, across = false;
function layout() {
  across = narrow.matches;
  const m = $('main').getBoundingClientRect(), pad = touch.matches ? 124 : 0;
  // Size for the open panel, so the board glides instead of rescaling.
  const w = across ? m.width - 24 : m.width - 400 - 48, h = m.height - (across ? 64 + 46 + 12 + 24 : 48 + 24) - pad;
  cell = Math.max(10, Math.floor(Math.min(h / (20 + LIP), across ? w / 10 : (w - 36) / (10 + 2 * 4.2 * 0.72))));
  small = across ? 11 : Math.round(cell * 0.72);
  $('table').style.setProperty('--veil', `${LIP * cell}px`);
  $('table').style.setProperty('--lip', across ? 0 : `${LIP * cell - 8}px`);
}
function draw() {
  const g = shown(); if (!g) return;
  const inDrill = S.mode === 'drill' || S.mode === 'passed';
  drawBoard($('board'), cell, { board: g.board, cur: g.cur, ghost: S.mode === 'goal' ? null : g.ghost(), target: inDrill ? drill.target : null, clock: S.mode === 'drill' ? drill.clock : null, ...fx });
  drawPieces($('hold'), [g.hold], small, across, 1, g.held); drawPieces($('next'), g.queue, small, across, across ? 4 : 5);
  $('holdBox').style.visibility = g.canHold ? '' : 'hidden'; $('nextBox').style.visibility = g.queue.length ? '' : 'hidden';
  const d = $('demo');
  if (d && demo?.frames.length && S.open) {
    const f = demo.frames[demo.i];
    drawBoard(d, 22, { rows: 8, lip: 2, ...f });
    const k = $('demoKey'); if (k.dataset.k !== (f.key || '')) { k.dataset.k = f.key || ''; k.innerHTML = f.key ? `<span>${f.key}</span>` : ''; }
  }
}
function botStep() {
  if (!bot || !bot.cur || bot.pieces > 60) bot = new Game({ gravity: 0, onTopOut() { bot = null; } });
  const s = cleanSpots(bot.board, bot.cur.t, holes).sort((a, b) => b.p.y - a.p.y)[0] || { p: drop(bot.board, bot.cur) };
  bot.cur = s.p; bot.lock();
}
let last = performance.now();
function frame(now) {
  const ms = Math.min(50, now - last); last = now;
  if (S.wait > 0 && !S.paused) { S.wait -= ms; if (S.wait <= 0) veil(); }
  const g = live();
  if (g) { input.tick(ms); live()?.tick(ms); }
  if (S.mode === 'goal' && !calm.matches && (botT += ms) > 650) { botT = 0; botStep(); }
  if (demo?.frames.length && (demo.t += ms) > demo.frames[demo.i % demo.frames.length].ms) { demo.t = 0; demo.i = (demo.i + 1) % demo.frames.length; }
  fx.nudge *= 0.8; if (fx.nudge < 0.2) fx.nudge = 0;
  fx.flash = fx.flash.filter(f => (f.life -= ms / 220) > 0);
  fx.parts = fx.parts.filter(p => { p.x += p.vx * ms / 1000; p.y += p.vy * ms / 1000; p.vy += 40 * ms / 1000; return (p.life -= ms / 700) > 0; });
  draw(); requestAnimationFrame(frame);
}

// ---- events
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.goal) begin(b.dataset.goal);
  else if (b.dataset.set) { settings[b.dataset.set] = b.dataset.v; apply(); render(); }
  else if (b.dataset.key) { rebinding = b.dataset.key; render(); }
  else ({ practise, skip, skip2: skip, gotit: () => show(null), reopen: () => show('lesson'), fold: toggle, progressBtn: () => openView('progress'), settingsBtn: () => openView('settings'),
    goalBtn: () => S.mode === 'goal' ? show('goal') : openView('goal'), pauseBtn: () => S.paused ? close() : (S.paused = true, input.release(), status(), veil()) })[b.id]?.();
  if (live()) document.activeElement?.blur();
});
$('sheet').addEventListener('input', e => { const id = e.target.id; if (!outText[id]) return; settings[id] = +e.target.value; $(id + 'Out').textContent = outText[id](); apply(); if (id === 'volume') play.hit(3); });
addEventListener('keydown', e => {
  if (rebinding) {
    e.preventDefault();
    if (e.code !== 'Escape') { const other = Object.keys(settings.keys).find(a => settings.keys[a] === e.code); if (other) settings.keys[other] = settings.keys[rebinding]; settings.keys[rebinding] = e.code; apply(); }
    rebinding = null; return render();
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const a = Object.keys(settings.keys).find(k => settings.keys[k] === e.code);
  if (live() && a) { e.preventDefault(); if (!e.repeat) input.press(a); return; }
  if (e.repeat) return;
  if (e.code === 'Escape') { if (S.open) close(); else $('pauseBtn').click(); }
  else if (e.code === 'KeyF') toggle();
  else if (e.code === 'Enter' && S.mode === 'lesson' && S.view === 'lesson' && S.open && !e.target.closest('button')) practise();
  else if (a && (S.wait > 0 || S.mode === 'passed')) e.preventDefault();
});
addEventListener('keyup', e => { for (const k in settings.keys) if (settings.keys[k] === e.code) input.up(k); });
addEventListener('blur', () => { input.release(); if (S.mode === 'play' && !S.paused) { S.paused = true; status(); veil(); } });
document.addEventListener('visibilitychange', () => store('stack.profile', profile));

const ICON = { left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', soft: 'M5 9l7 7 7-7', hard: 'M5 5l7 7 7-7M5 12l7 7 7-7', cw: 'M19 5v5h-5M19 10a8 8 0 1 0 1 5', ccw: 'M5 5v5h5M5 10a8 8 0 1 1-1 5' };
$('pad').innerHTML = ['hold', 'ccw', 'cw', 'hard', 'left', 'right', 'soft', 'flip'].map(a => `<button data-pad="${a}" aria-label="${ACTIONS[a]}">${ICON[a] ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[a]}"/></svg>` : a === 'hold' ? 'Hold' : 'Flip'}</button>`).join('');
for (const b of $('pad').children) {
  const a = b.dataset.pad, off = () => { b.classList.remove('down'); input.up(a); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('down'); input.press(a); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, off);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
const hostTheme = root.dataset.theme;
function apply() {
  sound.volume = settings.volume;
  if (settings.theme !== 'auto') root.dataset.theme = settings.theme; else if (hostTheme) root.dataset.theme = hostTheme; else delete root.dataset.theme;
  readColours(); store('stack.settings', settings);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColours);
new MutationObserver(readColours).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
new ResizeObserver(layout).observe($('main'));
apply(); layout(); botStep(); for (let i = 0; i < 11; i++) botStep(); show('goal'); requestAnimationFrame(frame);
// Handle for automated checks.
window.trainer = { S, input, get game() { return game; }, get drill() { return drill; }, get profile() { return profile; }, teach };
