import type { Profile, RunLog } from '../train/profile';
import { BRANCHES, GOALS, GOAL_LIST, SKILLS, TWISTS } from '../train/tree';
import type { Id } from '../train/tree';
import type { Account } from '../sync/sync';
import { esc } from './dom';
import { ACTIONS, BIND_LIST, keyName } from './input';
import type { Bind } from './input';
import { SLIDERS, ZYROS, isMine, sameSetup, shownValue, unitText } from './settings';
import type { Settings, Slider } from './settings';

export const seconds = (ms: number): string => { const s = Math.round(ms / 100) / 10; return s >= 60 ? `${String(Math.floor(s / 60))}:${(s % 60).toFixed(1).padStart(4, '0')}` : s.toFixed(1); };
const plural = (n: number, one: string, many = `${one}s`): string => `${String(n)} ${n === 1 ? one : many}`;
const tick = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.5 3.5L13 4.5"/></svg>';

function picture(rows: string[]): string {
  const cells = rows.flatMap((r, y) => r.split('').map((c, x) => (c === '.' ? '' : `<rect x="${String(x * 10)}" y="${String(y * 10)}" width="9.4" height="9.4" style="fill:var(--${c === '#' ? 'stone' : c})"/>`)));
  return `<svg class="pic" viewBox="0 0 100 ${String(rows.length * 10)}" style="aspect-ratio:${String(10 / rows.length)}" aria-hidden="true">${cells.join('')}</svg>`;
}
function reason(p: Profile, id: Id, run: RunLog | undefined): string {
  if (run) {
    if (id === 'plan' && run.pauses > 0) return `You paused on ${plural(run.pauses, 'piece')}`;
    if (id === 'keys' && run.extra > 0) return `${plural(run.extra, 'piece')} took extra presses`;
    if (id === 'gaps' && run.gaps > 0) return `You covered a gap ${run.gaps === 1 ? 'once' : `${String(run.gaps)} times`}`;
  }
  const best = p.best[id];
  return best === undefined ? SKILLS[id].why : `Your best is ${best.toFixed(1)} s a puzzle`;
}
function bars(run: RunLog): string {
  const usual = [...run.bars].map(b => b[0]).sort((a, b) => a - b)[Math.floor(run.bars.length / 2)] ?? 1, top = usual * 4;
  return `<div class="bars" role="img" aria-label="Time taken by each piece">${run.bars.map(([ms, m]) => `<i class="m${String(m)}" style="height:${String(Math.max(6, Math.min(100, ms / top * 100)))}%" title="${(ms / 1000).toFixed(2)} s"></i>`).join('')}</div>
    <p class="key">Time you took on each of your ${String(run.bars.length)} pieces<span><i class="m1"></i>Paused</span><span><i class="m2"></i>Extra presses</span></p>`;
}
function headline(p: Profile): string {
  const run = p.runs.at(-1), timed = p.runs.filter(x => x.attack === null), first = timed[0];
  if (!run) return '<h1>Pick an exercise</h1><p class="sub">A 40-line run grades the first two branches for you.</p>';
  const lost = Math.round(run.paused / 1000), best = Math.min(...timed.map(r => r.ms)), won = first === undefined ? 0 : first.ms - best;
  const history = timed.length < 2 ? '' : `<p class="sub">Best ${seconds(best)}${won >= 100 ? `, ${seconds(won)} s faster than your first` : ''}. ${plural(timed.length, 'run')} so far.</p>`;
  if (run.attack !== null) return `<h1>${String(run.attack)} attack in 40 lines</h1><p class="sub">It took ${seconds(run.ms)} seconds. Run 40 lines to go for time.</p>`;
  return `<h1>${seconds(run.ms)} seconds${lost > 0 ? `, and ${String(lost)} of them ${lost === 1 ? 'was a pause' : 'were pauses'}` : ''}</h1>${history}`;
}
export function tree(p: Profile, offered: Id[]): string {
  const run = p.runs.at(-1);
  const node = (id: Id): string => {
    const g = p.grades[id], on = p.ticked.includes(id);
    return `<button class="node${on ? ' on' : ''}" data-tick="${id}" aria-pressed="${String(on)}"><b class="g${g ?? ''}">${g ?? ''}</b><span>${SKILLS[id].name}</span></button>`;
  };
  const twists = `<div class="col"><h3>In 40 lines</h3>${TWISTS.map(n => `<button class="node" data-twist="${String(n)}"><b class="${p.twists.includes(n) ? 'gA' : ''}">${p.twists.includes(n) ? tick : ''}</b><span>${plural(n, 'double')}</span></button>`).join('')}</div>`;
  const branches = BRANCHES.map(b => `<section class="branch" style="--span:${String(b.columns.length + (b.goal === 'tspins' ? 1 : 0))}">${picture(b.picture)}<h2>${b.name}</h2>
    <div class="cols${b.columns.length > 1 ? ' many' : ''}">${b.columns.map(c => `<div class="col">${c.name === null ? '' : `<h3>${c.name}</h3>`}${c.ids.map(node).join('')}</div>`).join('')}${b.goal === 'tspins' ? twists : ''}</div></section>`).join('');
  const shown = [...new Set([...p.ticked, ...offered])].slice(0, 5), n = p.ticked.length;
  const next = shown.map(id => { const on = p.ticked.includes(id); return `<button class="pick" data-tick="${id}" aria-pressed="${String(on)}"><b>${on ? tick : ''}</b><span><strong>${SKILLS[id].name}</strong>${reason(p, id, run)}</span></button>`; }).join('');
  return `<div id="tree"><div class="top"><div>${headline(p)}</div><button class="link" id="run40">Run 40 lines</button></div>${run ? bars(run) : ''}
    <div class="below"><div class="branches">${branches}</div>
    <aside><h2>Work on next</h2>${next}<button class="go" id="practise"${n === 0 ? ' disabled' : ''}>${n === 0 ? 'Tick an exercise' : n === 1 ? 'Practise this' : n === 2 ? 'Practise these two' : `Practise these ${String(n)}`}</button><button class="link" id="changeGoal">${p.goal === null ? 'Set a goal' : `Goal: ${GOALS[p.goal].name}`}</button></aside></div></div>`;
}
export const goals = (p: Profile): string => `<div id="goals"><h1>Pick a goal</h1>${GOAL_LIST.map(g => {
  const b = BRANCHES.find(x => x.goal === g && (g !== 'speed' || x.name === 'Stacking'));
  return `<button class="goal" data-goal="${g}" aria-pressed="${String(p.goal === g)}">${b ? picture(b.picture) : ''}<span><strong>${GOALS[g].name}</strong>${GOALS[g].line}</span></button>`;
}).join('')}</div>`;

function accountLine(a: Account): string {
  switch (a.state) {
    case 'offline': return '';
    case 'guest': return '<p>Saved in this browser. <a href="api/signin">Sign in</a> to keep it everywhere.</p>';
    case 'signedIn': return `<p>Saved to ${esc(a.user)}.</p>`;
  }
}
export function profileButtons(s: Settings): string {
  const zyros = sameSetup(s, ZYROS) ? '' : '<button class="link" id="useZyros">Use the Zyros setup</button>';
  if (isMine(s)) return `<p>This is your saved profile.</p>${zyros}`;
  return `${s.mine === null ? '' : '<button class="go" id="useMine">Use my profile</button>'}<button class="${s.mine === null ? 'go' : 'link'}" id="saveMine">${s.mine === null ? 'Save as my profile' : 'Replace my profile with this'}</button>${zyros}`;
}
export function settings(s: Settings, rebinding: Bind | null, account: Account): string {
  const range = (id: Slider): string => {
    const { name, min, max } = SLIDERS[id], value = String(shownValue(s, id)), limits = `min="${String(min)}" max="${String(max)}"`;
    return `<div class="range"><label for="${id}Box">${name}</label><span><input type="number" id="${id}Box" data-slider="${id}" ${limits} step="any" value="${value}"><output id="${id}Unit">${unitText(s, id)}</output></span><input type="range" id="${id}" data-slider="${id}" ${limits} step="1" value="${value}" aria-label="${name}"></div>`;
  };
  const keys = BIND_LIST.map(a => `<button data-key="${a}"><span>${ACTIONS[a]}</span><b>${rebinding === a ? 'Press a key' : esc(keyName(s.keys[a]))}</b></button>`).join('');
  return `<div class="top"><h2 tabindex="-1" autofocus>Settings</h2><button class="link" id="closeSettings">Done</button></div><div id="mine">${profileButtons(s)}</div><p>Copy your handling numbers from TETR.IO.</p>${range('das')}${range('arr')}${range('sdf')}${range('volume')}
    <h3>Keys</h3><div class="keys">${keys}</div>${accountLine(account)}`;
}
