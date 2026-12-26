import type { Key } from '../engine/solver';
import { ALL_IDS } from '../train/profile';
import type { Profile } from '../train/profile';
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
const NAMES: Record<Key, [act: string, bind: Bind]> = { left: ['Tap', 'left'], right: ['Tap', 'right'], holdLeft: ['Hold', 'left'], holdRight: ['Hold', 'right'], cw: ['Tap', 'cw'], ccw: ['Tap', 'ccw'], soft: ['Hold', 'soft'], down: ['Tap', 'soft'] };
const SIGNS: Partial<Record<Bind, string>> = { left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', cw: 'M19 5v5h-5M19 10a8 8 0 1 0 1 5', ccw: 'M5 5v5h5M5 10a8 8 0 1 1-1 5', flip: 'M5 9a8 8 0 0 1 14 0M19 4v5h-5M19 15a8 8 0 0 1-14 0M5 20v-5h5', hard: 'M5 5l7 7 7-7M5 12l7 7 7-7' };
export function keySteps(keys: readonly Key[], binds: Record<Bind, string>): string {
  const steps: [string, Bind][] = [];
  keys.forEach((k, i) => { if (k === 'cw' && keys[i - 1] === 'cw') steps[steps.length - 1] = ['Tap', 'flip']; else steps.push(NAMES[k]); });
  steps.push(['Tap', 'hard']);
  return `<ol class="steps">${steps.map(([act, bind]) => `<li><kbd>${esc(keyName(binds[bind]))}</kbd><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SIGNS[bind] ?? ''}"/></svg><span>${act === 'Hold' ? `Hold to the ${bind} wall` : ACTIONS[bind]}</span></li>`).join('')}</ol>`;
}
function aim(p: Profile, id: Id): string {
  const { par, why } = SKILLS[id], g = p.grades[id];
  if (g === undefined) return why;
  if (g === 'A') return 'Keep it sharp';
  const [next, limit] = g === 'B' ? ['an A', par[0]] : g === 'C' ? ['a B', par[1]] : ['a C', par[2]];
  return `Solve four of five under ${String(limit)} s for ${next}`;
}
function gains(p: Profile): string {
  const won = ALL_IDS.flatMap(id => { const a = p.first[id], b = p.best[id]; return a !== undefined && b !== undefined && a - b >= 0.1 ? [{ id, a, b }] : []; }).sort((x, y) => x.b / x.a - y.b / y.a).slice(0, 2);
  return won.map(({ id, a, b }) => `<li>${SKILLS[id].name}: ${a.toFixed(1)} s, now <b>${b.toFixed(1)} s</b></li>`).join('');
}
function climb(p: Profile): string {
  const first = p.climb[0], last = p.climb.at(-1), faster = gains(p);
  if (!first || !last) return '';
  const up = last[1] - first[1], wide = Math.max(1, last[0] - first[0]), high = Math.max(4, up + 1);
  const x = (n: number): string => ((n - first[0]) / wide * 292 + 4).toFixed(1), y = (n: number): string => (78 - (n - first[1]) / high * 70).toFixed(1);
  let line = `M${x(first[0])} ${y(first[1])}`;
  for (const [sets, n] of p.climb.slice(1)) line += `H${x(sets)}V${y(n)}`;
  const chart = last[0] > first[0] ? `<svg class="line" viewBox="0 0 304 84" role="img" aria-label="Grades gained over ${plural(last[0] - first[0], 'set')}"><path d="M4 80H300"/><path class="up" d="${line}"/><circle cx="${x(last[0])}" cy="${y(last[1])}" r="5"/></svg>` : '';
  return `<div class="climb"><h2>${up > 0 ? `Up ${plural(up, 'grade')} since you started` : 'Your progress starts here'}</h2>${chart}${faster === '' ? '' : `<ul>${faster}</ul>`}</div>`;
}
export function tree(p: Profile, up: Id, mixing: boolean): string {
  const node = (id: Id): string => {
    const g = p.grades[id], on = mixing && p.ticked.includes(id);
    return `<button class="node${on ? ' on' : ''}${!mixing && id === up ? ' up' : ''}" data-tick="${id}"${mixing ? ` aria-pressed="${String(on)}"` : ''}><b class="g${g ?? ''}">${g ?? ''}</b><span>${SKILLS[id].name}</span></button>`;
  };
  const twists = `<div class="col"><h3>In 40 lines</h3>${TWISTS.map(n => `<button class="node" data-twist="${String(n)}"${mixing ? ' disabled' : ''}><b class="${p.twists.includes(n) ? 'gA' : ''}">${p.twists.includes(n) ? tick : ''}</b><span>${plural(n, 'double')}</span></button>`).join('')}</div>`;
  const branches = BRANCHES.map(b => `<section class="branch" style="--span:${String(b.columns.length + (b.goal === 'tspins' ? 1 : 0))}">${picture(b.picture)}<h2>${b.name}</h2>
    <div class="cols${b.columns.length > 1 ? ' many' : ''}">${b.columns.map(c => `<div class="col">${c.name === null ? '' : `<h3>${c.name}</h3>`}${c.ids.map(node).join('')}</div>`).join('')}${b.goal === 'tspins' ? twists : ''}</div></section>`).join('');
  const n = p.ticked.length, any = Object.keys(p.grades).length > 0;
  const lead = mixing ? `<h1>Choose your mix</h1><p class="sub">Click the exercises you want to shuffle between.</p><div class="row"><button class="go" id="playMix"${n === 0 ? ' disabled' : ''}>${n === 0 ? 'Nothing chosen yet' : `Practise ${n === 1 ? 'this one' : `these ${String(n)}`}`}</button><button class="link" id="mix">Cancel</button></div>`
    : `<h1>${any ? 'Next' : 'Start with'}: ${SKILLS[up].name}</h1><p class="sub">${aim(p, up)}</p><div class="row"><button class="go" id="trainMe">Train me</button><button class="link" id="mix">Choose a mix</button><button class="link" id="changeGoal">${p.goal === null ? 'Set a goal' : `Goal: ${GOALS[p.goal].name}`}</button><button class="link" id="run40">Run 40 lines</button></div>`;
  return `<div id="tree"><div class="top"><div class="lead">${lead}</div>${climb(p)}</div><div class="branches">${branches}</div></div>`;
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
