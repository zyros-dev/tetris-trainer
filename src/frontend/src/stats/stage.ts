import { DATA } from './data';
import { html, mix } from './html';

export const still = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
const FACE = '"Zen Kaku Gothic New", system-ui, sans-serif', TIME = 420, DIM = 0.2, FOOT = 42, GONE = -1;
const tiles = new Map<number, HTMLCanvasElement>();
function facet(size: number): HTMLCanvasElement {
  const old = tiles.get(size);
  if (old) return old;
  const cv = document.createElement('canvas'), c = cv.getContext('2d');
  cv.width = cv.height = size; tiles.set(size, cv);
  if (c) for (const [fill, d] of [['rgb(255 255 255 / .3)', 'M0 0h10l-2.4 2.4h-5.2v5.2l-2.4 2.4z'], ['rgb(4 10 30 / .2)', 'M10 10h-10l2.4-2.4h5.2v-5.2l2.4-2.4z']] as const) { c.setTransform(size / 10, 0, 0, size / 10, 0, 0); c.fillStyle = fill; c.fill(new Path2D(d)); }
  return cv;
}
export interface Words { fill?: string; halo?: string; small?: boolean; align?: CanvasTextAlign; alpha?: number }
export class Pen {
  width = 0; height = 0; slim = false; full = true;
  private faint = 1; private readonly colours = new Map<string, string>();
  private readonly c: CanvasRenderingContext2D; private readonly home: HTMLElement;
  constructor(c: CanvasRenderingContext2D, home: HTMLElement) { this.c = c; this.home = home; }
  forget(): void { this.colours.clear(); }
  private hue(name: string): string {
    if (!name.startsWith('var')) return name;
    const known = this.colours.get(name);
    if (known !== undefined) return known;
    const probe = document.createElement('i'); probe.style.color = name; this.home.append(probe);
    const found = getComputedStyle(probe).color; probe.remove(); this.colours.set(name, found);
    return found;
  }
  within(strength: number, body: () => void): void { this.faint = mix(DIM, 1, strength); body(); this.faint = 1; }
  fill(d: string, colour: string, alpha = 1): void { this.c.globalAlpha = alpha * this.faint; this.c.fillStyle = this.hue(colour); this.c.fill(new Path2D(d)); }
  stroke(d: string, colour: string, wide: number, alpha = 1): void { this.c.globalAlpha = alpha * this.faint; this.c.strokeStyle = this.hue(colour); this.c.lineWidth = wide; this.c.stroke(new Path2D(d)); }
  rect(x: number, y: number, w: number, h: number, colour: string, alpha = 1): void { this.c.globalAlpha = alpha * this.faint; this.c.fillStyle = this.hue(colour); this.c.fillRect(x, y, w, h); }
  bar(x: number, y: number, w: number, h: number, colour: string, across: number, alpha = 1): void {
    if (h < 0.5) return;
    this.rect(x, y, w, h, colour, alpha);
    if (!this.full) return;
    const { c } = this, one = w / across, size = Math.max(4, Math.round(one * c.getTransform().a)), pattern = c.createPattern(facet(size), 'repeat');
    if (!pattern) return;
    pattern.setTransform(new DOMMatrix([one / size, 0, 0, one / size, x, y + h])); c.fillStyle = pattern; c.fillRect(x, y, w, h);
  }
  write(text: string, x: number, y: number, { fill = 'var(--ink)', halo = '', small = false, align = 'center', alpha = 1 }: Words = {}): void {
    const { c } = this;
    c.globalAlpha = alpha * this.faint; c.textAlign = align; c.font = `${small ? '500 13' : `${halo === '' ? '700' : '900'} ${this.slim ? '13' : '15'}`}px ${FACE}`;
    if (halo !== '') { c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = this.hue(halo); c.strokeText(text, x, y); }
    c.fillStyle = this.hue(fill); c.fillText(text, x, y);
  }
}
export interface Scene {
  left?: () => number; label: string; note?: string;
  step: (t: number) => void; draw: (pen: Pen, strength: (layer: number) => number) => void;
  tip?: (column: number, layer: number) => string; hit?: (x: number, y: number) => number;
  free?: { badges: () => readonly (readonly [x: number, y: number])[]; near: (x: number, y: number) => number };
}
export class Stage {
  readonly el: HTMLElement; lighting: (layer: number) => void = () => undefined; pick: ((layer: number) => void) | null = null;
  private readonly pen: Pen; private readonly cv = document.createElement('canvas'); private readonly badges = document.createElement('div'); private readonly note = document.createElement('p'); private readonly tip = document.createElement('div');
  private readonly watch: ResizeObserver; private readonly c: CanvasRenderingContext2D;
  private scene: Scene | null = null; private raf = 0; private began = 0; private last = 0; private laid = ''; private said = '';
  private lit = GONE; private column = GONE; private readonly glow: number[] = Array.from({ length: 9 }, () => 1);
  constructor(el: HTMLElement) {
    const c = this.cv.getContext('2d');
    if (!c) throw new Error('This browser cannot draw on a canvas');
    this.el = el; this.c = c; this.pen = new Pen(c, el); this.cv.setAttribute('role', 'img'); this.badges.className = 'badges'; this.note.className = 'empty'; this.tip.className = 'tip';
    this.watch = new ResizeObserver(() => { if (this.scene && this.measure()) this.paint(); });
    this.watch.observe(el);
    el.addEventListener('pointermove', e => { this.point(e); });
    el.addEventListener('click', e => { this.point(e); if (this.lit !== GONE) this.pick?.(this.lit); });
    el.addEventListener('pointerleave', () => { this.leave(); });
    void document.fonts.ready.then(() => { this.recolour(); });
  }
  get width(): number { return this.pen.width; }
  get height(): number { return this.pen.height; }
  get slim(): boolean { return this.pen.slim; }
  close(): void { cancelAnimationFrame(this.raf); this.scene = null; this.watch.disconnect(); }
  recolour(): void { this.pen.forget(); this.pen.full = document.documentElement.classList.contains('full'); if (this.scene) this.paint(); }
  page(content: string): void { cancelAnimationFrame(this.raf); this.raf = 0; this.scene = null; this.leave(); this.el.innerHTML = content; }
  play(scene: Scene): void {
    if (!this.cv.isConnected) this.el.replaceChildren(this.cv, this.badges, this.note, this.tip);
    this.scene = scene; this.leave(); this.measure(); this.pen.full = document.documentElement.classList.contains('full');
    this.cv.setAttribute('aria-label', scene.label); this.note.textContent = scene.note ?? ''; this.note.hidden = this.note.textContent === '';
    this.began = this.last = performance.now(); scene.step(still() ? 1 : 0); this.paint(); this.run();
  }
  private measure(): boolean {
    const w = this.el.clientWidth, h = this.el.clientHeight, d = Math.min(3, devicePixelRatio), free = String(this.scene?.free !== undefined), now = [w, h, d, this.scene?.left?.() ?? 0, free].join();
    if (now === this.laid) return false;
    this.pen.width = w; this.pen.height = h; this.pen.slim = w < 600;
    const left = this.scene?.left?.() ?? 0;
    this.laid = [w, h, d, left, free].join();
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.c.setTransform(d, 0, 0, d, 0, 0);
    this.badges.style.left = `${String(left)}px`; this.badges.classList.toggle('free', this.scene?.free !== undefined); this.badges.innerHTML = DATA.ranks.map(r => html`<svg viewBox="0 0 64 64"><use href="#rank${r}"/></svg>`).join('');
    return true;
  }
  private run(): void {
    if (this.raf !== 0) return;
    this.last = performance.now();
    const go = (now: number): void => {
      const { scene } = this, t = still() ? 1 : Math.min(1, Math.max(0, (now - this.began) / TIME)), move = Math.min(1, Math.max(0, now - this.last) / 130);
      this.raf = 0; this.last = now;
      if (!scene) return;
      let settled = t === 1;
      this.glow.forEach((v, i) => { const to = this.aim(i), gap = to - v; this.glow[i] = still() || Math.abs(gap) <= move ? to : v + Math.sign(gap) * move; if (this.glow[i] !== to) settled = false; });
      scene.step(t); this.paint();
      if (!settled) this.raf = requestAnimationFrame(go);
    };
    this.raf = requestAnimationFrame(go);
  }
  private aim(layer: number): number { return this.lit === GONE || this.lit === layer ? 1 : 0; }
  private paint(): void {
    const { scene, pen } = this;
    if (!scene) return;
    const left = scene.left?.() ?? 0, wide = (pen.width - left) / 8;
    this.c.clearRect(0, 0, pen.width, pen.height);
    if (scene.free) { const at = scene.free.badges(); [...this.badges.children].forEach((b, k) => { const [x, y] = at[k] ?? [-99, -99]; if (b instanceof SVGElement) b.style.transform = `translate(${String(x)}px, ${String(y)}px)`; }); }
    else for (let k = 0; k < 8; k++) if (k === this.column || k % 2 === 0) pen.rect(left + k * wide, 0, wide, pen.height, 'var(--grid)', k === this.column ? 1 : 0.55);
    scene.draw(pen, i => this.glow[i] ?? 1);
  }
  light(layer: number): void {
    if (layer === this.lit) return;
    this.lit = layer; this.el.classList.toggle('picking', this.pick !== null && layer !== GONE); this.lighting(layer);
    if (this.scene) this.run();
  }
  isLit(layer: number): boolean { return layer === this.lit; }
  private leave(): void { this.tip.hidden = true; this.said = ''; if (this.column !== GONE) { this.column = GONE; if (this.scene) this.run(); } this.light(GONE); }
  private point(e: MouseEvent): void {
    const { scene, pen, tip } = this;
    if (!scene) return;
    const all = this.el.getBoundingClientRect(), x = e.clientX - all.left, left = scene.left?.() ?? 0, wide = (pen.width - left) / 8, y = e.clientY - all.top, k = scene.free ? scene.free.near(x, y) : Math.floor((x - left) / wide), layer = scene.hit?.(x, y) ?? GONE;
    this.light(layer);
    const words = k < 0 || k > 7 ? '' : scene.tip?.(k, layer) ?? '', column = words === '' ? GONE : k;
    if (column !== this.column) { this.column = column; this.run(); }
    if (words === this.said) return;
    this.said = words; tip.hidden = words === ''; tip.innerHTML = words;
    if (words === '') return;
    if (scene.free) { const low = pen.slim ? y < pen.height / 2 : x <= pen.width / 2; tip.style.left = `${String(low ? pen.width - tip.offsetWidth : left + 8)}px`; tip.classList.toggle('low', low); return; }
    tip.classList.remove('low');
    const wideTip = tip.offsetWidth, right = left + (k + 1) * wide + 8, before = left + k * wide - wideTip - 8;
    tip.style.left = `${String(Math.max(0, before >= 0 && k > 2 ? before : right + wideTip <= pen.width ? right : (pen.width - wideTip) / 2))}px`;
  }
}
export const FOOTER = FOOT + 10;
