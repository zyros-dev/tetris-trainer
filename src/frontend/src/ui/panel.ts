// The words and pictures in the side panel. Each view is a plain function from state to HTML.
import { GOALS, GOAL_LIST, clock, measure, reason, scores } from '../coach/coach';
import { MAX_LEVEL, SKILLS, SKILL_LIST, levelRule } from '../coach/drills';
import type { Skill } from '../coach/drills';
import type { Profile } from '../coach/profile';
import type { Account } from '../sync/sync';
import { esc } from './dom';
import { ACTIONS, ACTION_LIST, keyName } from './input';
import type { Action } from './input';
import { sliderText } from './settings';
import type { Settings, Slider } from './settings';

export type View = 'goal' | 'lesson' | 'stuck' | 'progress' | 'settings';
export interface PanelState { profile: Profile; settings: Settings; skill: Skill; account: Account; rebinding: Action | null }
const DEMO = '<div id="demoBox"><canvas id="demo" aria-hidden="true"></canvas><div id="demoKey"></div></div>';

const goal = ({ profile }: PanelState): string => `<h1>What do you want to get better at?</h1><p>Pick one and play. When something is worth fixing, we'll pause and practise it together.</p>
  <div>${GOAL_LIST.map(k => `<button class="goal" data-goal="${k}" aria-pressed="${String(profile.goal === k)}"><b>${GOALS[k].name}</b><span>${GOALS[k].line}</span></button>`).join('')}</div>`;

function lesson({ profile, skill }: PanelState): string {
  const s = SKILLS[skill], { need, limit } = levelRule(skill, Math.min(profile.levels[skill], MAX_LEVEL - 1));
  return `<h1>${s.name}</h1><p>${esc(reason(profile, skill))}</p>${DEMO}<p>${s.tip}</p>
    <div class="row"><button class="go" id="practise">Practise</button><button class="quiet" id="skip">Not now</button></div>
    <p>${String(need)} in a row to pass${limit === null ? '. No clock, take your time' : ', against the clock'}.</p>`;
}
const stuck = ({ skill }: PanelState): string => `<h1>Try it like this</h1>${DEMO}<p>${SKILLS[skill].tip}</p><div class="row"><button class="go" id="gotit">Got it</button><button class="quiet" id="skip">Skip for now</button></div>`;

function accountLine(a: Account): string {
  switch (a.state) {
    case 'offline': return '';
    case 'guest': return `<p>Saved in this browser. <a href="api/signin">Sign in</a> to keep it everywhere.</p>`;
    case 'signedIn': return `<p>Saved to ${esc(a.user)}.</p>`;
  }
}
function progress({ profile: p, account }: PanelState): string {
  const m = measure(p), s = scores(p, m), wait = 'Play a little more';
  const text: Record<Skill, string> = {
    finesse: m === null ? wait : `${String(Math.round(m.finesse * 100))}% shortest route`,
    clean: m === null ? wait : `${String(Math.round(m.clean * 100))}% leave no gap`,
    pace: m === null ? wait : `${m.pps.toFixed(1)} pieces a second`,
    tspin: `${String(p.tspins)} in play`, allclear: `${String(p.allClears)} in play`,
  };
  const totals = p.pieces === 0 ? 'Your numbers fill in as you play.' : `${p.pieces.toLocaleString()} pieces and ${p.lines.toLocaleString()} lines.${p.best40 === null ? '' : ` Best 40 lines: ${clock(p.best40)}.`}`;
  const bars = SKILL_LIST.map(k => `<div class="bar"><span>${SKILLS[k].short}</span><span>${text[k]}</span><div><i style="width:${String(Math.round(s[k] * 100))}%"></i></div></div>`).join('');
  const day = (at: number): string => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const log = p.timeline.slice(0, 20).map(e => `<li>${esc(e.text)}<small>${day(e.at)}</small></li>`).join('');
  return `<h1>Your progress</h1><p>${totals}</p>${bars}<p>A full bar means ready for "${GOALS[p.goal ?? 'sprint'].name.toLowerCase()}".</p>
    <h2>Timeline</h2>${log === '' ? '<p>Pass your first practice and it shows up here.</p>' : `<ul class="log">${log}</ul>`}${accountLine(account)}`;
}
function settings({ settings: s, rebinding }: PanelState): string {
  const range = (id: Slider, name: string, min: number, max: number, step: number): string => `<label for="${id}"><span>${name}</span><output id="${id}Out">${sliderText(s, id)}</output><input type="range" id="${id}" min="${String(min)}" max="${String(max)}" step="${String(step)}" value="${String(s[id])}"></label>`;
  const choice = (set: 'look' | 'theme', options: [value: string, name: string][]): string => `<div class="seg" role="group">${options.map(([v, n]) => `<button data-set="${set}" data-v="${v}" aria-pressed="${String(s[set] === v)}">${n}</button>`).join('')}</div>`;
  const keys = ACTION_LIST.map(a => `<button data-key="${a}"><span>${ACTIONS[a]}</span><b>${rebinding === a ? 'Press a key' : esc(keyName(s.keys[a]))}</b></button>`).join('');
  return `<h1>Settings</h1>${range('das', 'Wait before sliding', 50, 250, 5)}${range('arr', 'Slide speed', 0, 60, 5)}${range('sdf', 'Soft drop speed', 5, 41, 1)}
    <p>Lower the first two until pieces start going too far, then step back once.</p>${range('volume', 'Sound', 0, 1, 0.05)}
    <h2>Look</h2>${choice('look', [['minimal', 'Minimal'], ['flashy', 'Flashy']])}${choice('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])}
    <h2>Keys</h2><div class="keys">${keys}</div>`;
}
export const VIEWS: Record<View, (s: PanelState) => string> = { goal, lesson, stuck, progress, settings };
