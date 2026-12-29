import './stats.css';
import { badge } from '../ui/ranks';
import { square } from '../ui/squares';
import type { Letter } from '../train/tree';
import { Bars, Boxes, Flow, Pairs, Trade, styleColour } from './charts';
import { DATA, FROM, RANKED, isFrom, total } from './data';
import type { From, Source } from './data';
import { guide, perform, still } from './demos';
import { html, percent } from './html';
import { Stage } from './stage';
import { GROUPS, LIMITS, MEASURES, OPENERS, STYLES, TOPICS, isMeasure } from './words';
import type { Measure, MeasureId, Topic } from './words';

type TopicId = Topic['id'];
const COLOURS = ['var(--style-0)', 'var(--style-1)', 'var(--style-2)', 'var(--style-3)', 'var(--style-4)', 'var(--style-5)', 'var(--soft)', 'var(--line)'];
const DARK = '#101c28', INKS = COLOURS.map((_, i) => (i === 6 ? 'var(--board)' : i === 7 ? 'var(--ink)' : DARK));
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.4 3.4L13 4.6"/></svg>';
const LEAGUE_ONLY = 'Tetra League only. Quick Play runs can’t be rebuilt piece by piece.', APART = 'Shown for Tetra League, because a round and a whole Quick Play run can’t be averaged together.';
const pressed = (on: boolean): string => `aria-pressed="${String(on)}"`;
const nothing = (): void => undefined;

function openerBoard(i: number): string {
  const rows = DATA.open.b[i] ?? [];
  const cells = rows.flatMap((r, y) => Array.from({ length: 10 }, (_, x) => ((r >> x) & 1 ? square(x, 4 - y, COLOURS[i] ?? '') : '')));
  return `<svg viewBox="0 0 100 50" aria-hidden="true">${cells.join('')}</svg>`;
}
const strip = (from: number, to: number, highs: readonly number[]): string => `<svg viewBox="0 0 100 50" aria-hidden="true">${COLOURS.slice(from, to).map((c, i) => Array.from({ length: highs[i] ?? 1 }, (_, y) => square(i + (to - from === 1 ? 4 : 1), 4 - y, c)).join('')).join('')}</svg>`;
function openerButton(i: number, on: number): string {
  const picture = i < 0 ? strip(0, 7, [3, 4, 3, 2, 2, 1, 1]) : i > 5 ? strip(i, i + 1, [1]) : openerBoard(i);
  return `<button data-opener="${String(i)}" ${pressed(i === on)}>${picture}<span>${i < 0 ? 'All openers' : OPENERS[i]?.name ?? ''}</span></button>`;
}
function chance(who: string, won: number, by: number): string {
  const x = (v: number): number => 50 + (v - 50) * 2;
  return html`<div class="chance"><span>${who}</span><div><s style="left:${x(won - by)}%;width:${by * 4}%"></s><u style="left:${x(won)}%"></u></div><b>${won}% <span>±${by}</span></b></div>`;
}
function openerSide(i: number): string {
  const { sent, won } = OPENERS[i] ?? {};
  if (sent === undefined || !won) return '<p>Judged from the first seven or eight pieces of each round. Mirror images count as the same opener.</p>';
  return `<strong>${sent}</strong><p>lines of attack sent by piece 14, S and above</p><h3>Rounds won when the opponent has no known opener</h3>${chance('A and S', won[0], won[1])}${chance('SS to X', won[2], won[3])}<p>The upright line is 50%. The bar is the margin of error.</p>`;
}
function table(source: Source, league: boolean): string {
  const line = (name: string, values: (number | undefined)[], write: (v: number) => string): string => `<tr><th>${name}</th>${values.map(v => `<td>${v === undefined ? '' : write(v)}</td>`).join('')}</tr>`;
  const group = (name: string, rows: string[]): string => (rows.length === 0 ? '' : `<tr class="group"><th colspan="9">${name}</th></tr>${rows.join('')}`);
  const medians = (['pps', 'app', 'aps', 'kps', 'digs', 'harv'] as const).map(id => {
    const boxes = source.box[id], name: string = MEASURES[id].name;
    return boxes ? group(`Median ${name.toLowerCase()}`, STYLES.map((s, i) => line(s.name, DATA.ranks.map(r => boxes.find(b => b.t === r && b.i === i)?.q[1]), v => v.toFixed(2)))) : '';
  });
  const averages = GROUPS.map(g => group(`${g.name}, average`, g.measures.flatMap(id => { const values = source.hab[id]; return values ? [line(MEASURES[id].name, values, v => v.toFixed(MEASURES[id].digits))] : []; })));
  const heads = DATA.ranks.map(r => `<th>${badge(r as Letter)}</th>`).join('');
  const main = `<table class="numbers"><thead><tr><th></th>${heads}</tr></thead><tbody>${group('Share of players in each style', STYLES.map((s, i) => line(s.name, source.share.map(r => r[i]), percent)))}${medians.join('')}${averages.join('')}${league ? group('Share of rounds starting with each opener', OPENERS.map((o, i) => line(o.name, DATA.open.share.map(r => r[i]), percent))) : ''}</tbody></table>`;
  return league ? `${main}<table class="numbers"><thead><tr><th>Sub-rank</th><th>Records</th>${STYLES.map(s => `<th>${s.name}</th>`).join('')}</tr></thead><tbody>${DATA.sub.map(([name = '', count = 0, ...rest]) => `<tr><th>${String(name)}</th><td>${String(count)}</td>${rest.map(v => `<td>${percent(Number(v))}</td>`).join('')}</tr>`).join('')}</tbody></table>` : main;
}

const SHELL = `<div class="stats"><nav aria-label="Topics"><h1>Statistics research</h1><div class="topics">${[TOPICS.slice(0, 2), TOPICS.slice(2, 5), TOPICS.slice(5)].map(group => `<div>${group.map(t => `<button data-topic="${t.id}">${t.name}</button>`).join('')}</div>`).join('')}</div></nav>
<section class="panel"><div class="subs"></div><div class="heading"><h2></h2><div class="from" role="group" aria-label="Data from">${Object.entries(FROM).map(([id, [name, what]]) => `<button data-from="${id}">${name}<small>${what}</small></button>`).join('')}</div></div><p class="say"></p><p class="only"></p><div class="key"></div><div class="plot"><div class="stage"></div><div class="side" hidden></div></div></section></div>`;

export class Stats {
  private topic: TopicId = 'styles'; private want: From = 'both'; private style = -1; private opener = -1; private on = STYLES.map((_, i) => i);
  private readonly picked: Partial<Record<TopicId, MeasureId>> = {};
  private flow = new Flow(); private boxes = new Boxes(); private bars = new Bars(); private pairs = new Pairs(); private trade = new Trade();
  private readonly root: HTMLElement; private readonly stage: Stage; private stop = nothing; private keySeen = '';
  constructor(el: HTMLElement) {
    el.innerHTML = SHELL; this.root = this.find('.stats', el); this.stage = new Stage(this.find('.stage'));
    this.root.addEventListener('click', e => { const b = e.target instanceof Element ? e.target.closest('button') : null; if (b) this.click(b); });
    this.root.addEventListener('pointerdown', e => { const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-topic], [data-measure], [data-from]') : null; if (b && !b.disabled && e.pointerType === 'mouse' && e.button === 0) this.click(b); });
    this.root.addEventListener('pointerover', e => { if (e.target instanceof Element && !e.target.closest('.stage')) this.stage.light(this.layerOf(e.target.closest('button'))); });
    this.stage.lighting = (layer): void => { this.root.querySelectorAll<HTMLButtonElement>('[data-style], [data-opener]').forEach(b => { b.classList.toggle('near', layer >= 0 && this.layerOf(b) === layer); }); };
    this.draw();
  }
  private layerOf(b: HTMLButtonElement | null): number { const i = Number(b?.dataset['style'] ?? b?.dataset['opener'] ?? -1); return (this.measure !== null || this.topic === 'trade') && !this.on.includes(i) ? -1 : i; }
  close(): void { this.stop(); this.stage.close(); }
  recolour(): void { this.stage.recolour(); }
  private find(selector: string, from: HTMLElement = this.root): HTMLElement { const el = from.querySelector<HTMLElement>(selector); if (!el) throw new Error(`${selector} is missing`); return el; }
  private get measure(): MeasureId | null { const t = TOPICS.find(x => x.id === this.topic); return this.picked[this.topic] ?? t?.measures[0] ?? null; }
  private click(b: HTMLButtonElement): void {
    const held = document.activeElement === b, { topic, from, measure, opener, style } = b.dataset, next = TOPICS.find(t => t.id === topic);
    if (next?.id === this.topic || from === this.want || (measure !== undefined && measure === this.measure)) return;
    if (next) { this.topic = next.id; this.flow = new Flow(); this.boxes = new Boxes(); this.bars = new Bars(); this.pairs = new Pairs(); this.trade = new Trade(); }
    else if (isFrom(from)) this.want = from;
    else if (isMeasure(measure)) this.picked[this.topic] = measure;
    else if (opener !== undefined) this.opener = this.opener === Number(opener) ? -1 : Number(opener);
    else if (style !== undefined && this.topic === 'styles') this.style = this.style === Number(style) ? -1 : Number(style);
    else if (style !== undefined) { const i = Number(style); this.on = this.on.includes(i) ? this.on.filter(x => x !== i) : [...this.on, i].sort((x, y) => x - y); }
    else return;
    this.draw();
    const name = Object.keys(b.dataset)[0] ?? '', same = this.root.querySelector<HTMLElement>(`[data-${name}="${b.dataset[name] ?? ''}"]`), row = same?.closest<HTMLElement>('.topics, .subs');
    if (held) same?.focus({ preventScroll: true });
    if (same && row && row.scrollWidth > row.clientWidth) row.scrollTo({ left: same.offsetLeft - row.offsetLeft - (row.clientWidth - same.offsetWidth) / 2, behavior: 'smooth' });
  }
  private title(name: string, say: string, key = ''): void {
    this.find('h2').textContent = name; this.find('.say').textContent = say;
    const el = this.find('.key'), shape = key.replace(/aria-pressed="\w+"/g, '');
    if (shape !== this.keySeen) { el.innerHTML = key; this.keySeen = shape; return; }
    const now = [...key.matchAll(/aria-pressed="(\w+)"/g)];
    el.querySelectorAll('button').forEach((b, i) => { b.setAttribute('aria-pressed', now[i]?.[1] ?? 'false'); });
  }
  private frame(id: MeasureId | null): From {
    const { topic, want } = this, fits = (from: From): boolean => from === 'league' || (topic !== 'open' && topic !== 'stack' && topic !== 'trade' && (id === null || DATA.src[from].hab[id] !== undefined));
    const from = fits(want) ? want : 'league', plain = topic === 'guide' || topic === 'about';
    this.find('.only').textContent = fits('both') || plain ? '' : topic === 'trade' ? 'Tetra League only.' : fits('quick') ? APART : LEAGUE_ONLY;
    this.find('.from').hidden = plain;
    this.root.querySelectorAll<HTMLButtonElement>('[data-from]').forEach(b => { const f = b.dataset['from']; b.setAttribute('aria-pressed', String(f === from)); b.disabled = isFrom(f) && !fits(f); });
    this.root.querySelectorAll<HTMLElement>('[data-topic]').forEach(b => { b.setAttribute('aria-current', String(b.dataset['topic'] === topic)); });
    const subs = this.find('.subs'), measures = TOPICS.find(t => t.id === topic)?.measures ?? [];
    subs.classList.toggle('boards', topic === 'open'); subs.hidden = topic !== 'open' && measures.length === 0;
    subs.innerHTML = topic === 'open' ? [-1, ...OPENERS.keys()].map(i => openerButton(i, this.opener)).join('') : measures.map(m => `<button data-measure="${m}" ${pressed(m === id)}>${MEASURES[m].short}</button>`).join('');
    this.find('.side').hidden = topic !== 'open' || this.opener < 0;
    this.stage.el.classList.toggle('page', plain || topic === 'all');
    this.find('.key').className = `key ${topic === 'styles' ? 'cards' : 'picks'}`;
    this.find('.say').classList.toggle('wide', topic === 'guide');
    return from;
  }
  private draw(): void {
    this.stop(); this.stop = nothing;
    const { topic, stage, measure } = this;
    stage.pick = topic === 'styles' || topic === 'open' ? (i): void => { this.root.querySelector<HTMLButtonElement>(`[data-${topic === 'open' ? 'opener' : 'style'}="${String(i)}"]`)?.click(); } : null;
    const from = this.frame(measure), source = DATA.src[from];
    if (measure !== null) this.drawMeasure(measure, from);
    else if (topic === 'styles') {
      const one = STYLES[this.style];
      this.title('Playstyles by rank', one ? `${one.name} ${one.does}.` : 'By U and X, nearly everyone is a T-spinner or a T-spin chainer. Choose a style to see it alone.', STYLES.map((s, i) => `<button data-style="${String(i)}" ${pressed(!one || i === this.style)}>${still(i)}<span>${s.name}</span></button>`).join(''));
      this.flow.show(stage, { rows: source.share, only: this.style, colours: STYLES.map((_, i) => styleColour(i)), inks: STYLES.map(() => DARK), names: STYLES.map(s => s.name) });
    } else if (topic === 'open') {
      const one = OPENERS[this.opener];
      this.title(one?.name ?? 'Openers by rank', one?.does ?? 'Share of rounds that start with each opener. Choose one to see how it does.');
      this.find('.side').innerHTML = openerSide(this.opener);
      this.flow.show(stage, { rows: DATA.open.share, only: this.opener, colours: COLOURS, inks: INKS, names: OPENERS.map(o => o.name) });
    } else if (topic === 'trade') {
      this.title('Attack or digging?', 'From B up, T-spin chainers attack the most and dig the least at every rank. At S they send 38% more a second than four-liners and clear 33% fewer garbage rows. Each square is the median player of one style.', this.toggles());
      this.trade.show(stage, source, this.on);
    } else if (topic === 'sample') {
      const ours = total(source.n), what = { league: 'league records', quick: 'Quick Play runs', both: 'records from both modes' }[from];
      this.title('Our sample is not the real spread of ranks', `TETR.IO has ${RANKED.toLocaleString('en')} ranked players and we have ${ours.toLocaleString('en')} ${what}. X is ${String(Math.round((DATA.real[7] ?? 0) / RANKED * 100))}% of players and ${String(Math.round((source.n[7] ?? 0) / ours * 100))}% of ours, so read each rank on its own.`, '<span><i style="background:var(--accent)"></i>All ranked players</span><span><i style="background:var(--stone)"></i>Our sample</span>');
      this.pairs.show(stage, source);
    } else if (topic === 'guide') {
      this.title('What are the playstyles?', 'A computer sorted league players into five groups by how they clear lines. These are typical moves for each one, and what the average player in it does. Clears are counted per 100 pieces, and the longest combo and back-to-back are the best in a round.');
      stage.page(guide()); this.stop = perform(stage.el);
    } else if (topic === 'all') { this.title('All numbers', 'Groups smaller than 25 players are left blank in the medians.'); stage.page(table(source, from === 'league')); }
    else { this.title('About the data', ''); stage.page(`<ul>${LIMITS.map(l => `<li>${l}</li>`).join('')}</ul>`); }
  }
  private toggles(): string { return STYLES.map((s, i) => `<button data-style="${String(i)}" ${pressed(this.on.includes(i))}><i style="--colour:${styleColour(i)}">${TICK}</i><span>${s.name.split(' ').map(w => `<b>${w}</b>`).join(' ')}</span></button>`).join(''); }
  private drawMeasure(id: MeasureId, from: From): void {
    const m: Measure = MEASURES[id], values = DATA.src[from].hab[id] ?? [], boxes = DATA.src[from].box[id], write = (v: number): string => v.toFixed(m.digits);
    const say = from === 'league' ? m.say : `The average goes from ${write(values[0] ?? 0)} at D to ${write(values[7] ?? 0)} at X.`, name = from === 'quick' ? m.name.replace('in a round', 'in a run').replace('Round length', 'Run length') : m.name;
    if (boxes) {
      this.bars = new Bars();
      this.title(name, `${say} Each box is the middle half of players, with a dark line at the median. Tap a style to hide or show it.`, this.toggles());
      this.boxes.show(this.stage, id, boxes, this.on);
    } else {
      this.boxes = new Boxes();
      this.title(name, from === 'league' ? `${say} Average for each rank.` : say);
      this.bars.show(this.stage, values, write);
    }
  }
}
