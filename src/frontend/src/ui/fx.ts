import { ROWS, H } from '../engine/game';
import type { LockInfo, Square } from '../engine/game';
import type { Letter } from '../train/tree';
import { LIP, colourOf } from './view';
import type { Pop } from './view';

type Look = 'block' | 'spark' | 'piece';
interface Bit { x: number; y: number; vx: number; vy: number; turn: number; spin: number; size: number; age: number; life: number; pull: number; colour: string; look: Look; shape: number }
interface Ring { x: number; y: number; age: number; life: number; size: number; colour: string }
interface Beam { x: number; top: number; bottom: number; wide: number; age: number; colour: string }
interface Spring { at: number; speed: number }
const MOST = 700;
const PIECES = [[[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [3, 0]]] as const;
export const CONFETTI = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'] as const;
const between = (a: number, b: number): number => a + Math.random() * (b - a);

export class Fx {
  on = true;
  pops: Pop[] = []; fall: number[] = []; fallLeft = 0; enter = 0;
  private bits: Bit[] = []; private rings: Ring[] = []; private beams: Beam[] = []; private drawn = false; private still = true;
  private readonly x: Spring = { at: 0, speed: 0 }; private readonly y: Spring = { at: 0, speed: 0 }; private readonly tilt: Spring = { at: 0, speed: 0 }; private readonly grow: Spring = { at: 0, speed: 0 };
  private readonly sheet: HTMLCanvasElement; private readonly box: HTMLElement; private readonly board: HTMLElement; private readonly shouts: HTMLElement;
  constructor(sheet: HTMLCanvasElement, box: HTMLElement, board: HTMLElement, shouts: HTMLElement) { this.sheet = sheet; this.box = box; this.board = board; this.shouts = shouts; }

  clear(): void { this.pops = []; this.fall = []; this.fallLeft = 0; this.enter = 0; }
  reset(): void { this.clear(); this.bits = []; this.rings = []; this.beams = []; this.shouts.replaceChildren(); for (const s of [this.x, this.y, this.tilt, this.grow]) s.at = s.speed = 0; this.still = false; }
  shove(x: number, y: number, tilt = 0, grow = 0): void { if (!this.on) return; this.x.speed += x; this.y.speed += y; this.tilt.speed += tilt; this.grow.speed += grow; this.still = false; }
  shake(): void { this.shove(Math.random() < 0.5 ? -420 : 420, 0, between(-14, 14)); }
  newBoard(): void { this.clear(); if (this.on) this.enter = 1; }
  private point(x: number, y: number): { x: number; y: number; s: number } {
    const r = this.board.getBoundingClientRect(), s = r.width / 10;
    return { x: r.left + x * s, y: r.top + (y - ROWS + H + LIP) * s, s };
  }
  private add(b: Omit<Bit, 'age' | 'shape'>): void { if (this.bits.length < MOST) this.bits.push({ ...b, age: 0, shape: Math.floor(Math.random() * PIECES.length) }); }
  burst(x: number, y: number, count: number, colours: readonly string[], speed: number, look: Look = 'spark'): void {
    if (!this.on) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * between(0.3, 1);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, turn: a, spin: between(-9, 9), size: between(3, 7), life: between(0.35, 0.75), pull: 500, colour: colours[i % colours.length] ?? '#fff', look });
    }
  }
  ring(x: number, y: number, size: number, colour: string): void { if (this.on) this.rings.push({ x, y, size, colour, age: 0, life: 0.42 }); }
  middle(): { x: number; y: number } { const r = this.board.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.55 }; }

  landed(info: LockInfo): void {
    if (!this.on) return;
    const colour = colourOf(info.type), columns = [...new Set(info.cells.map(c => c[0]))], low = Math.max(...info.cells.map(c => c[1]));
    if (info.straight) for (const x of columns) {
      const top = Math.min(...info.cells.filter(c => c[0] === x).map(c => c[1])), from = this.point(x, Math.max(ROWS - H, top - 9)), to = this.point(x, top);
      this.beams.push({ x: from.x, top: from.y, bottom: to.y, wide: from.s, age: 0, colour });
    }
    for (const x of columns) { const p = this.point(x + 0.5, low + 1); for (let i = 0; i < 2; i++) this.add({ x: p.x, y: p.y, vx: between(-130, 130), vy: between(-120, -20), turn: 0, spin: 0, size: between(2, 4), life: between(0.18, 0.34), pull: 380, colour, look: 'spark' }); }
    this.shove(0, 150);
    if (info.lines === 0) { this.pops = info.cells.map(([x, y]) => ({ x, y, life: 1 })); return; }
    this.cleared(info);
  }
  private cleared(info: LockInfo): void {
    const strong = info.lines === 4 || info.spin === 'full', cells = new Map(info.cells.map(([x, y]) => [`${String(x)},${String(y)}`, info.type as Square]));
    for (const y of info.cleared) for (let x = 0; x < 10; x++) {
      const t = cells.get(`${String(x)},${String(y)}`) ?? info.before[y]?.[x] ?? 'x', p = this.point(x + 0.5, y + 0.5);
      for (let i = 0; i < (strong ? 4 : 2); i++) this.add({ x: p.x + between(-p.s / 3, p.s / 3), y: p.y, vx: (x - 4.5) * between(20, 70) + between(-90, 90), vy: between(strong ? -520 : -300, 40), turn: between(0, 6), spin: between(-10, 10), size: p.s * between(0.18, 0.42), life: between(0.45, 0.95), pull: 1300, colour: colourOf(t), look: 'block' });
    }
    this.fall = Array.from({ length: ROWS }, () => 0);
    let gone = 0;
    for (let y = ROWS - 1, to = ROWS - 1; y >= 0; y--) { if (info.cleared.includes(y)) gone++; else { this.fall[to] = gone; to--; } }
    this.fallLeft = 1; this.pops = [];
    const mid = info.cells.reduce<[number, number]>((a, c) => [a[0] + c[0] / 4, a[1] + c[1] / 4], [0, 0]), at = this.point(mid[0] + 0.5, mid[1] + 0.5);
    this.shove(0, 110 * info.lines, 0, strong ? 1 : 0.25);
    if (strong) { this.ring(at.x, at.y, at.s * 8, colourOf(info.type)); this.shove(between(-160, 160), 0, between(-12, 12)); this.burst(at.x, at.y, 26, ['#fff', colourOf(info.type)], 620); }
    if (info.allClear) { this.party(90, CONFETTI.map(colourOf)); this.shove(0, -500, 0, 2.4); }
  }
  party(count: number, colours: readonly string[]): void {
    if (!this.on) return;
    for (let i = 0; i < count; i++) {
      const left = i % 2 === 0, x = left ? -10 : innerWidth + 10;
      this.add({ x, y: innerHeight * between(0.55, 0.95), vx: (left ? 1 : -1) * between(250, 1050), vy: between(-1250, -500), turn: between(0, 6), spin: between(-7, 7), size: between(6, 12), life: between(1.5, 2.6), pull: 1150, colour: colours[Math.floor(Math.random() * colours.length)] ?? '#fff', look: 'piece' });
    }
  }
  ranked(l: Letter, colours: readonly string[]): void {
    const m = this.middle(), big = ['D', 'C', 'B', 'A', 'S', 'SS', 'U', 'X'].indexOf(l);
    this.party(60 + big * 22, colours); this.ring(m.x, m.y, 420, colours[0] ?? '#fff'); this.ring(m.x, m.y, 260, '#fff'); this.burst(m.x, m.y, 50 + big * 8, ['#fff', ...colours], 900); this.shove(0, 420, 0, 2.6);
  }
  shout(text: string, detail = '', colour = '', big = false): void {
    if (!this.on) return;
    const el = document.createElement('div'), strong = document.createElement('strong');
    el.className = big ? 'shout big' : 'shout'; strong.textContent = text; strong.style.color = colour; el.append(strong);
    if (detail !== '') { const small = document.createElement('span'); small.textContent = detail; el.append(small); }
    el.addEventListener('animationend', () => { el.remove(); });
    this.shouts.replaceChildren(el);
  }

  step(ms: number): void {
    const dt = Math.min(0.034, ms / 1000);
    if (this.enter > 0) this.enter = Math.max(0, this.enter - ms / 190);
    if (this.fallLeft > 0) this.fallLeft = Math.max(0, this.fallLeft - ms / 170);
    this.pops = this.pops.map(p => ({ ...p, life: p.life - ms / 170 })).filter(p => p.life > 0);
    this.move(dt); this.paint(dt);
  }
  private move(dt: number): void {
    if (this.still) return;
    for (const [s, stiff, drag] of [[this.x, 700, 26], [this.y, 620, 27], [this.tilt, 520, 22], [this.grow, 480, 24]] as const) { s.speed += (-stiff * s.at - drag * s.speed) * dt; s.at += s.speed * dt; }
    const rest = [this.x, this.y, this.tilt, this.grow].every(s => Math.abs(s.at) < 0.02 && Math.abs(s.speed) < 0.6);
    if (rest) { for (const s of [this.x, this.y, this.tilt, this.grow]) s.at = s.speed = 0; this.still = true; this.box.style.transform = ''; return; }
    this.box.style.transform = `translate(${this.x.at.toFixed(2)}px, ${this.y.at.toFixed(2)}px) rotate(${this.tilt.at.toFixed(3)}deg) scale(${(1 + this.grow.at).toFixed(4)})`;
  }
  private paint(dt: number): void {
    const busy = this.bits.length + this.rings.length + this.beams.length > 0;
    if (!busy && !this.drawn) return;
    const d = Math.min(2, devicePixelRatio), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d), c = this.sheet.getContext('2d');
    if (!c) return;
    if (this.sheet.width !== w || this.sheet.height !== h) { this.sheet.width = w; this.sheet.height = h; }
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight);
    this.drawn = busy;
    this.beams = this.beams.filter(b => (b.age += dt) < 0.2);
    for (const b of this.beams) {
      const left = 1 - b.age / 0.2, g = c.createLinearGradient(0, b.top, 0, b.bottom);
      g.addColorStop(0, 'transparent'); g.addColorStop(1, b.colour);
      c.globalAlpha = left * 0.55; c.fillStyle = g; c.fillRect(b.x + b.wide * (1 - left) / 2, b.top, b.wide * left, b.bottom - b.top);
    }
    this.rings = this.rings.filter(r => (r.age += dt) < r.life);
    for (const r of this.rings) { const t = r.age / r.life, out = 1 - (1 - t) ** 3; c.globalAlpha = 1 - t; c.strokeStyle = r.colour; c.lineWidth = 14 * (1 - t) + 1; c.beginPath(); c.arc(r.x, r.y, r.size * out, 0, 7); c.stroke(); }
    this.bits = this.bits.filter(b => (b.age += dt) < b.life && b.y < innerHeight + 40);
    for (const b of this.bits) {
      b.vy += b.pull * dt; if (b.look === 'piece') { b.vx *= 1 - 1.4 * dt; b.vy = Math.min(b.vy, 420); }
      b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt;
      const left = 1 - b.age / b.life, s = b.size * (b.look === 'piece' ? 1 : left);
      c.globalAlpha = Math.min(1, left * 2.5); c.fillStyle = b.colour;
      c.save(); c.translate(b.x, b.y); c.rotate(b.turn);
      if (b.look === 'piece') for (const [x, y] of PIECES[b.shape] ?? PIECES[0]) c.fillRect((x - 1.5) * s, (y - 1) * s, s - 1, s - 1);
      else c.fillRect(-s / 2, -s / 2, s, s);
      c.restore();
    }
    c.globalAlpha = 1;
  }
}
