import type { Letter } from '../train/tree';

const SHAPES: Record<Exclude<Letter, 'SS'>, string[]> = {
  D: ['####.', '##.##', '##.##', '##.##', '####.'],
  C: ['.####', '##...', '##...', '##...', '.####'],
  B: ['####.', '##.##', '####.', '##.##', '####.'],
  A: ['.###.', '##.##', '#####', '##.##', '##.##'],
  S: ['#####', '##...', '#####', '...##', '#####'],
  U: ['##.##', '##.##', '##.##', '##.##', '#####'],
  X: ['#...#', '##.##', '.###.', '##.##', '#...#'],
};
const SLIM = ['####', '#...', '####', '...#', '####'];
interface Finish { rows: [string, string, string, string, string]; side: string; shine: number; stars: [x: number, y: number, size: number][]; vary: number }
const FINISH: Record<Letter, Finish> = {
  D: { rows: ['#b3a0b5', '#a894ab', '#9d89a1', '#927e97', '#87738c'], side: '#4d3f52', shine: 0, stars: [], vary: 0 },
  C: { rows: ['#c08be0', '#b179d6', '#a268cb', '#9459bf', '#874cb2'], side: '#46215f', shine: 0, stars: [], vary: 0 },
  B: { rows: ['#93acff', '#7f9afc', '#6c88f4', '#5a77e9', '#4b67db'], side: '#22347f', shine: 0, stars: [], vary: 0 },
  A: { rows: ['#4fd06a', '#5ed765', '#72de62', '#89e561', '#a2ec63'], side: '#17642f', shine: 0.3, stars: [], vary: 0 },
  S: { rows: ['#ffe884', '#ffda55', '#fbc932', '#f1b51e', '#e5a011'], side: '#805004', shine: 0.5, stars: [[55, 8, 8]], vary: 0 },
  SS: { rows: ['#fff0a0', '#ffd75c', '#ffbb3d', '#ff9f2e', '#ff8424'], side: '#8a3a02', shine: 0.5, stars: [[34, 6, 7], [58, 56, 6]], vary: 0 },
  U: { rows: ['#ff3d3d', '#ff4f34', '#ff6a2b', '#ff8a24', '#ffb02a'], side: '#7d0d16', shine: 0.4, stars: [[12, 9, 8], [53, 9, 5], [32, 57, 6]], vary: 0.1 },
  X: { rows: ['#ff58f5', '#ff86f4', '#ffd2fb', '#c795ff', '#8f7bff'], side: '#4d1390', shine: 0.5, stars: [[32, 31, 11], [10, 9, 6], [55, 54, 6]], vary: 0.34 },
};
const n = (v: number): string => String(Math.round(v * 100) / 100);
function blocks(shape: string[], finish: Finish, left: number, top: number, size: number, flat: boolean): string {
  const cells = shape.flatMap((row, y) => row.split('').flatMap((c, x) => (c === '#' ? [{ x, y }] : []))), deep = size * 0.42;
  const side = cells.map(({ x, y }) => { const a = left + x * size, b = top + y * size; return `<path d="M${n(a)} ${n(b + size)}l${n(deep)} ${n(deep)}h${n(size)}v${n(-size)}l${n(-deep)} ${n(-deep)}z"/>`; }).join('');
  const faces = cells.map(({ x, y }) => {
    const a = left + x * size, b = top + y * size, edge = size * 0.17, light = finish.vary * ((x * 7 + y * 5) % 4) / 3;
    return `<path fill="${finish.rows[y] ?? ''}" d="M${n(a)} ${n(b)}h${n(size)}v${n(size)}h${n(-size)}z"/>${light > 0 && !flat ? `<path fill="#fff" opacity="${n(light)}" d="M${n(a)} ${n(b)}h${n(size)}l${n(-size)} ${n(size)}z"/>` : ''}${flat ? '' : `<path fill="#fff" opacity=".42" d="M${n(a)} ${n(b)}h${n(size)}l${n(-edge)} ${n(edge)}h${n(edge * 2 - size)}v${n(size - edge * 2)}l${n(-edge)} ${n(edge)}z"/><path fill="#000" opacity=".2" d="M${n(a + size)} ${n(b)}v${n(size)}h${n(-size)}l${n(edge)} ${n(-edge)}h${n(size - edge * 2)}v${n(edge * 2 - size)}z"/>`}`;
  }).join('');
  return `<g fill="${finish.side}">${side}</g>${faces}`;
}
function gleam(id: string, shape: string[], left: number, top: number, size: number, shine: number): string {
  if (shine === 0) return '';
  const clip = shape.map((row, y) => row.split('').map((c, x) => (c === '#' ? `M${n(left + x * size)} ${n(top + y * size)}h${n(size)}v${n(size)}h${n(-size)}z` : '')).join('')).join('');
  return `<clipPath id="clip${id}"><path d="${clip}"/></clipPath><path clip-path="url(#clip${id})" fill="#fff" opacity="${n(shine)}" d="M${n(left + size * 2.1)} ${n(top)}h${n(size * 1.1)}l${n(-size * 2.6)} ${n(size * 5)}h${n(-size * 1.1)}zM${n(left + size * 3.7)} ${n(top)}h${n(size * 0.4)}l${n(-size * 2.6)} ${n(size * 5)}h${n(-size * 0.4)}z"/>`;
}
const star = ([x, y, s]: [number, number, number]): string => `<path fill="#fff" d="M${n(x)} ${n(y - s)}q${n(s * 0.12)} ${n(s * 0.88)} ${n(s)} ${n(s)}q${n(-s * 0.88)} ${n(s * 0.12)} ${n(-s)} ${n(s)}q${n(-s * 0.12)} ${n(-s * 0.88)} ${n(-s)} ${n(-s)}q${n(s * 0.88)} ${n(-s * 0.12)} ${n(s)} ${n(-s)}z"/>`;
function draw(l: Letter, flat: boolean): string {
  const finish = FINISH[l], stars = flat ? '' : finish.stars.map(star).join('');
  if (l !== 'SS') return blocks(SHAPES[l], finish, 5, 5, 10, flat) + (flat ? '' : gleam(l, SHAPES[l], 5, 5, 10, finish.shine)) + stars;
  const back: Finish = { ...finish, rows: ['#ffa53a', '#ff9430', '#fb8226', '#f0701d', '#e35f15'] };
  return blocks(SLIM, back, 29, 19, 7.6, flat) + blocks(SLIM, finish, 0, 3, 8.4, flat) + (flat ? '' : gleam('SS', SLIM, 0, 3, 8.4, finish.shine)) + stars;
}
const GHOST = '<path fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" d="M6 14h52v18h-17v18h-18v-18h-17z"/>';
export function defineRanks(): void {
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.innerHTML = `<svg aria-hidden="true">${(Object.keys(FINISH) as Letter[]).map(l => `<symbol id="rank${l}" viewBox="0 0 64 64">${draw(l, false)}</symbol><symbol id="small${l}" viewBox="0 0 64 64">${draw(l, true)}</symbol>`).join('')}<symbol id="rankGhost" viewBox="0 0 64 64">${GHOST}</symbol></svg>`;
  document.body.append(sheet);
}
export const badge = (l: Letter | null, label = '', small = false): string => `<svg class="rank${l === null ? ' ghost' : ` g${l}`}" role="img" aria-label="${label}${l ?? 'Not tried yet'}"><use href="#${small ? 'small' : 'rank'}${l ?? 'Ghost'}"/></svg>`;
