import { DATA } from './data';
import { html } from './html';

export const still = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
const FACETS = '<defs><pattern id="facets" width="10" height="10" patternUnits="userSpaceOnUse"><path fill="#fff" opacity=".3" d="M0 0h10l-2.4 2.4h-5.2v5.2l-2.4 2.4z"/><path fill="#040a1e" opacity=".2" d="M10 10h-10l2.4-2.4h5.2v-5.2l2.4-2.4z"/></pattern></defs>';
export function bar(x: number, y: number, w: number, h: number, fill: string, across: number, opacity = 1): string {
  if (h < 0.5) return '';
  const s = w / across / 10;
  return html`<g opacity="${opacity}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/><g class="facet" transform="translate(${x} ${y + h}) scale(${s})"><rect y="${-h / s}" width="${w / s}" height="${h / s}" fill="url(#facets)"/></g></g>`;
}
type Tip = (column: number) => string;
export class Stage {
  readonly el: HTMLElement;
  private raf = 0; private seen = ''; private repaint: () => void = () => undefined; private tip: Tip = () => '';
  private readonly watch: ResizeObserver;
  constructor(el: HTMLElement) {
    this.el = el;
    this.watch = new ResizeObserver(() => { const now = this.size.join(); if (now !== this.seen) { this.seen = now; this.repaint(); } });
    this.watch.observe(el);
    for (const kind of ['pointermove', 'click'] as const) el.addEventListener(kind, e => { this.point(e); });
    el.addEventListener('pointerleave', () => { this.unpoint(); });
  }
  get size(): [number, number] { const r = this.el.getBoundingClientRect(); return [r.width, r.height]; }
  get slim(): boolean { return this.size[0] < 600; }
  close(): void { cancelAnimationFrame(this.raf); this.watch.disconnect(); }
  page(content: string): void { cancelAnimationFrame(this.raf); this.repaint = (): void => undefined; this.tip = (): string => ''; this.el.innerHTML = content; }
  play(paint: () => void, step: (t: number) => void, tip: Tip): void {
    cancelAnimationFrame(this.raf); this.repaint = paint; this.tip = tip;
    const start = performance.now(), at = (t: number): void => { step(t); paint(); };
    const go = (now: number): void => { const t = Math.min(1, Math.max(0, (now - start) / 640)); at(t); if (t < 1) this.raf = requestAnimationFrame(go); };
    if (still()) at(1); else { at(0); this.raf = requestAnimationFrame(go); }
  }
  lanes(left: number, body: string, label: string, note = ''): void {
    const [w, h] = this.size, wide = (w - left) / 8;
    const lanes = DATA.ranks.map((r, k) => html`<g data-lane="${k}"><rect class="lane${k % 2 === 0 ? '' : ' odd'}" x="${left + k * wide}" width="${wide}" height="${h}"/><svg x="${left + (k + 0.5) * wide - 17}" y="${h - 42}" width="34" height="34" viewBox="0 0 64 64"><use href="#rank${r}"/></svg></g>`).join('');
    this.el.innerHTML = html`<svg width="${w}" height="${h}" role="img" aria-label="${label}">${FACETS}${lanes}<g pointer-events="none">${body}</g></svg>${note === '' ? '' : `<p class="empty">${note}</p>`}<div class="tip" hidden></div>`;
  }
  private unpoint(): void { this.el.querySelector('.hot')?.classList.remove('hot'); const tip = this.el.querySelector<HTMLElement>('.tip'); if (tip) tip.hidden = true; }
  private point(e: MouseEvent): void {
    this.unpoint();
    const lane = e.target instanceof Element ? e.target.closest<SVGGElement>('[data-lane]') : null, tip = this.el.querySelector<HTMLElement>('.tip'), rect = lane?.querySelector('.lane');
    if (!lane || !tip || !rect) return;
    const words = this.tip(Number(lane.dataset['lane']));
    if (words === '') return;
    lane.classList.add('hot'); tip.innerHTML = words; tip.hidden = false;
    const all = this.el.getBoundingClientRect(), one = rect.getBoundingClientRect(), right = one.right - all.left + 8, left = one.left - all.left - tip.offsetWidth - 8;
    tip.style.left = `${String(Math.max(0, right + tip.offsetWidth <= all.width ? right : left >= 0 ? left : (all.width - tip.offsetWidth) / 2))}px`;
    tip.style.top = `${String(this.slim ? 0 : Math.min(all.height - tip.offsetHeight - 60, Math.max(0, e.clientY - all.top - tip.offsetHeight / 2)))}px`;
  }
}
