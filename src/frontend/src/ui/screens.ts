import type { Key } from '../engine/solver';
import type { Profile } from '../train/profile';
import { BRANCHES, DARES, GOALS, GOAL_LIST, RANKS, SKILLS, height, limitFor, towards } from '../train/tree';
import type { Branch, Dare, Id, Letter } from '../train/tree';
import { SPEEDS, usualSpeed } from '../train/rate';
import type { Account } from '../sync/sync';
import { esc } from './dom';
import { badge } from './ranks';
import { ACTIONS, BIND_LIST, keyName } from './input';
import type { Bind } from './input';
import { BLOCKS } from './blocks';
import { SLIDERS, ZYROS, isMine, sameSetup, shownValue, unitText } from './settings';
import type { Settings, Slider } from './settings';

export const seconds = (ms: number): string => { const s = Math.round(ms / 100) / 10; return s >= 60 ? `${String(Math.floor(s / 60))}:${(s % 60).toFixed(1).padStart(4, '0')}` : s.toFixed(1); };
const plural = (n: number, one: string, many = `${one}s`): string => `${String(n)} ${n === 1 ? one : many}`;
const tick = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.5 3.5L13 4.5"/></svg>';

function picture(rows: string[]): string {
  const cells = rows.flatMap((r, y) => r.split('').map((c, x) => (c === '.' ? '' : `<rect x="${String(x * 10)}" y="${String(y * 10)}" width="9.4" height="9.4" style="fill:var(--${c === '#' ? 'stone' : c})"/><path class="facet" fill="#fff" opacity=".34" d="M${String(x * 10)} ${String(y * 10)}h9.4l-2.4 2.4h-4.6v4.6l-2.4 2.4z"/><path class="facet" fill="#040a1e" opacity=".3" d="M${String(x * 10 + 9.4)} ${String(y * 10 + 9.4)}h-9.4l2.4-2.4h4.6v-4.6l2.4-2.4z"/>`)));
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
  const t = towards(id, p.grades, p.passes);
  if (t === null) return 'You\'ve reached the top grade here. Keep it sharp.';
  if (p.grades[id] === undefined) return SKILLS[id].why;
  return `${plural(t.need - t.have, 'more set')} at ${String(limitFor(id, t.next))} s a puzzle for ${badge(t.next, '', true)}`;
}
export const setBar = (have: number, need: number): string => `<span class="sets" role="img" aria-label="${String(have)} of ${String(need)}">${Array.from({ length: need }, (_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('')}</span>`;
function standing(p: Profile, b: Branch): { grade: Letter | null; next: Letter | null; part: number } {
  const ids = b.columns.flatMap(c => c.ids), mean = ids.reduce((sum, id) => sum + height(id, p.grades, p.passes), 0) / ids.length;
  const at = Math.floor(mean + 1e-9);
  return { grade: ids.every(id => p.grades[id] === undefined) ? null : RANKS[at] ?? 'X', next: RANKS[at + 1] ?? null, part: Math.round((mean - at) * 100) };
}
const CHANGES: Record<Exclude<Letter, 'D'>, string> = { C: 'Play faster', B: 'Leave fewer gaps', A: 'Start T‑spins', S: 'Land more T‑spins', SS: 'Chain attacks', U: 'Play faster', X: 'Never drop the chain' };
function ranks(p: Profile): string {
  const you = usualSpeed(p.runs), steps = RANKS.map((l, i) => `<li class="g${l}${you?.rank === l ? ' you' : ''}" style="--up:${String(i)}">${you?.rank === l ? '<em>Your speed</em>' : ''}${badge(l)}<div class="step"></div><span>${SPEEDS[l].toFixed(1)}</span>${l === 'D' ? '' : `<small>${CHANGES[l]}</small>`}</li>`).join('');
  return `<figure class="ranks"><ol>${steps}</ol><figcaption>Pieces a second and the biggest change at each TETR.IO rank</figcaption></figure>`;
}
function climbed(p: Profile): string {
  const first = p.climb[0], last = p.climb.at(-1), up = first && last ? Math.floor(last[1] - first[1] + 1e-6) : 0;
  return up > 0 ? `<p class="sub gain">Up ${plural(up, 'grade')} since you started</p>` : '';
}
export const branchOf = (id: Id): string => BRANCHES.find(b => b.columns.some(c => c.ids.includes(id)))?.name ?? '';
function dares(p: Profile, kind: Dare, mixing: boolean): string {
  const done = kind === 'doubles' ? p.twists : p.quads;
  return `<div class="col"><h3>In 40 lines</h3>${DARES[kind].goals.map(n => `<button class="node" data-dare="${kind}" data-count="${String(n)}"${mixing ? ' disabled' : ''}>${done.includes(n) ? `<b class="done">${tick}</b>` : badge(null)}<span><strong>${kind === 'doubles' ? plural(n, 'double') : `${String(n)} four-liners in a row`}</strong></span></button>`).join('')}</div>`;
}
export function tree(p: Profile, up: Id, mixing: boolean, opened: string): string {
  const node = (id: Id): string => {
    const g = p.grades[id], on = mixing && p.ticked.includes(id), t = towards(id, p.grades, p.passes);
    return `<button class="node${on ? ' on' : ''}${!mixing && id === up ? ' up' : ''}" data-tick="${id}"${mixing ? ` aria-pressed="${String(on)}"` : ''}>${badge(g ?? null)}<span><strong>${SKILLS[id].name}</strong>${t && g !== undefined ? `<small>${setBar(t.have, t.need)}${badge(t.next, 'Next: ', true)}</small>` : ''}</span></button>`;
  };
  const tabs = BRANCHES.map(b => {
    const { grade, next, part } = standing(p, b), chosen = b.columns.reduce((n, c) => n + c.ids.filter(id => p.ticked.includes(id)).length, 0);
    return `<button class="tab" data-branch="${b.name}" aria-pressed="${String(b.name === opened)}">${picture(b.picture)}${badge(grade)}<strong>${b.name}</strong><span class="ladder"><i style="--full:${String(part)}%"></i>${next ? badge(next, 'Next: ', true) : ''}</span>${mixing && chosen > 0 ? `<span class="chosen">${String(chosen)} chosen</span>` : ''}</button>`;
  }).join('');
  const branch = BRANCHES.find(b => b.name === opened) ?? BRANCHES[0], kind: Dare | null = opened === DARES.doubles.branch ? 'doubles' : opened === DARES.quads.branch ? 'quads' : null;
  const cols = branch ? `${branch.columns.map(c => `<div class="col">${c.name === null ? '' : `<h3>${c.name}</h3>`}${c.ids.map(node).join('')}</div>`).join('')}${kind ? dares(p, kind, mixing) : ''}` : '';
  const n = p.ticked.length, any = Object.keys(p.grades).length > 0;
  const lead = mixing ? `<h1>Choose your mix</h1><p class="sub">Click the exercises you want to shuffle between.</p><div class="row"><button class="go" id="playMix"${n === 0 ? ' disabled' : ''}>${n === 0 ? 'Nothing chosen yet' : `Practise ${n === 1 ? 'this one' : `these ${String(n)}`}`}</button><button class="link" id="mix">Cancel</button></div>`
    : `<h1 class="hero"><button class="go auto" id="trainMe"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5v17l14-8.5z"/></svg>Auto mode</button></h1><p class="sub">${any ? 'Up first' : 'Starts with'}: ${SKILLS[up].name}. ${aim(p, up)}</p><div class="row"><button class="link" id="mix">Choose a mix</button><button class="link" id="changeGoal">${p.goal === null ? 'Set a goal' : `Goal: ${GOALS[p.goal].name}`}</button><button class="link" id="run40">Run 40 lines</button></div>`;
  return `<div id="tree"><div class="top"><div class="lead">${lead}${mixing ? '' : climbed(p)}</div>${ranks(p)}</div><div class="tabs">${tabs}</div><section class="open" aria-label="${opened}"><div class="cols">${cols}</div></section></div>`;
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
    ${s.effects === 'full' ? `<h3>Blocks</h3><div class="looks">${Object.entries(BLOCKS).map(([k, name]) => `<button data-blocks="${k}" aria-pressed="${String(s.blocks === k)}"><canvas></canvas>${name}</button>`).join('')}</div>` : ''}<h3>Keys</h3><div class="keys">${keys}</div>${accountLine(account)}`;
}
