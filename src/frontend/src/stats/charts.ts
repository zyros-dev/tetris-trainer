import { DATA, RANKED, total } from './data';
import type { Box, Source } from './data';
import { bounce, glide, html, mix, percent } from './html';
import { bar } from './stage';
import type { Stage } from './stage';
import { MEASURES, STYLES } from './words';
import type { Measure, MeasureId } from './words';

const N = DATA.ranks, FOOT = 52;
export const styleColour = (i: number): string => `var(--style-${String(i)})`;
const swatch = (fill: string): string => `<i style="background:${fill}"></i>`;
const rankName = (k: number): string => N[k] ?? '';
const columns = (stage: Stage): { w: number; b: number } => { const w = stage.size[0] / 8; return { w, b: w * (stage.slim ? 0.8 : 0.62) }; };

export interface Layers { rows: number[][]; only: number; colours: string[]; inks: string[]; names: string[] }
export class Flow {
  private values: number[][] | null = null; private weights: number[] = []; private zoom = 1;
  show(stage: Stage, { rows, only, colours, inks, names }: Layers): void {
    const zoomTo = only < 0 ? 1 : Math.min(14, 90 / Math.max(1, ...rows.map(r => r[only] ?? 0))), weightsTo = colours.map((_, i) => (only < 0 || only === i ? 1 : 0));
    const from = this.values ?? rows.map(r => r.map(() => 0)), weights = this.values ? this.weights : weightsTo, zoom = this.values ? this.zoom : zoomTo;
    const place = (): { y: number; h: number }[][] => { const base = stage.size[1] - FOOT, tall = base - 24; return (this.values ?? []).map(r => { let y = 0; return r.map((v, i) => { const h = v * (this.weights[i] ?? 0) * this.zoom / 100 * tall; y += h; return { y: base - y, h }; }); }); };
    const paint = (): void => {
      const base = stage.size[1] - FOOT, { w, b } = columns(stage), at = place();
      let body = '', words = '';
      colours.forEach((colour, i) => {
        const weight = this.weights[i] ?? 0;
        if (weight < 0.01) return;
        body += html`<g data-layer="${i}">`; words += html`<g data-layer="${i}">`;
        for (let k = 0; k < 7; k++) {
          const p = at[k]?.[i], q = at[k + 1]?.[i], x = k * w + (w + b) / 2, z = (k + 1) * w + (w - b) / 2, m = (x + z) / 2;
          if (p && q && p.h + q.h > 0.6) body += html`<path d="M${x} ${p.y}C${m} ${p.y} ${m} ${q.y} ${z} ${q.y}V${q.y + q.h}C${m} ${q.y + q.h} ${m} ${p.y + p.h} ${x} ${p.y + p.h}Z" fill="${colour}" opacity="${0.36 * weight}"/>`;
        }
        at.forEach((r, k) => {
          const p = r[i];
          if (!p) return;
          const x = k * w + (w - b) / 2, inside = p.h > 21;
          body += bar(x, p.y, b, p.h, colour, 4, weight);
          words += html`<text class="${inside || only !== i ? `${inks[i] ?? ''} on` : ''}${inside || only === i ? '' : ' tiny'}" style="stroke:${colour}" x="${x + b / 2}" y="${only === i && !inside ? p.y - 8 : Math.min(base - 5, p.y + p.h / 2 + 5)}" text-anchor="middle" opacity="${weight}">${percent(rows[k]?.[i] ?? 0)}</text>`;
        });
        body += '</g>'; words += '</g>';
      });
      stage.lanes(0, body + words, rows.map((r, k) => `${rankName(k)}: ${names.map((name, i) => `${name} ${percent(r[i] ?? 0)}`).join(', ')}`).join('. '));
    };
    stage.play(paint, t => {
      this.values = rows.map((r, k) => r.map((v, i) => mix(from[k]?.[i] ?? 0, v, glide(t, k))));
      this.weights = weightsTo.map((v, i) => mix(weights[i] ?? 0, v, glide(t, 3))); this.zoom = mix(zoom, zoomTo, glide(t, 3));
    }, () => '', (x, y) => {
      const at = place(), { w } = columns(stage), along = Math.min(7, Math.max(0, x / w - 0.5)), k = Math.floor(along), t = Math.min(1, Math.max(0, (along - k - 0.31) / 0.38));
      return colours.findIndex((_, i) => { const p = at[k]?.[i], q = at[Math.min(7, k + 1)]?.[i]; if (!p || !q) return false; const top = mix(p.y, q.y, t), high = mix(p.h, q.h, t), reach = Math.max(0, 5 - high / 2); return high > 0.5 && y >= top - reach && y <= top + high + reach; });
    });
  }
}

interface Mark { k: number; i: number; x: number; share: number; ys: number[]; opacity: number; dots: number; out: number[] }
export class Boxes {
  private now: Map<string, Mark> | null = null;
  show(stage: Stage, id: MeasureId, boxes: Box[], on: readonly number[]): void {
    const { axis, name }: Measure = MEASURES[id];
    if (!axis) return;
    const up = (v: number): number => (axis.log === true ? Math.log(v / 0.03) / Math.log(axis.top / 0.03) : v / axis.top), shown = boxes.filter(b => on.includes(b.i));
    const old = this.now, to = new Map<string, Mark>(), from = new Map<string, Mark>();
    for (const b of boxes) {
      const same = shown.filter(z => z.t === b.t), at = same.indexOf(b), count = Math.max(1, same.length), key = b.t + String(b.i), was = old?.get(key), [low = 0, high = 0] = b.w, hidden = at < 0;
      to.set(key, { k: N.indexOf(b.t), i: b.i, x: hidden ? was?.x ?? 0 : (at - (count - 1) / 2) / count, share: hidden ? was?.share ?? 0 : 1 / count, ys: [low, ...b.q, high].map(up), opacity: hidden ? 0 : 1, dots: 1, out: b.out.map(up) });
    }
    for (const [key, was] of old ?? []) if (!to.has(key)) to.set(key, { ...was, opacity: 0, dots: 0 });
    for (const [key, t] of to) {
      const was = old?.get(key);
      from.set(key, !old ? { ...t, ys: t.ys.map(() => 0), share: t.share * 0.3, dots: 0 } : !was ? { ...t, opacity: 0, share: 0, dots: 0 } : { ...was, dots: was.out.join() === t.out.join() ? was.dots : 0 });
    }
    const span = (m: Mark, w: number): number => Math.min(w * 0.94, 34 / Math.max(0.05, m.share));
    const paint = (): void => {
      const [all, high] = stage.size, { slim } = stage, left = slim ? 30 : 42, base = high - 54, top = 12, w = (all - left) / 8, y = (v: number): number => base - v * (base - top);
      let body = axis.ticks.map(v => html`<path d="M${left} ${y(up(v))}H${all}" stroke="var(--line)" opacity=".6"/><text class="axis" x="${left - 8}" y="${y(up(v)) + 5}" text-anchor="end">${v}</text>`).join('');
      const marks = [...(this.now ?? new Map<string, Mark>()).values()].filter(m => m.opacity > 0.01), x = (m: Mark): number => left + (m.k + 0.5) * w + m.x * span(m, w);
      STYLES.forEach((_, i) => {
        const line = marks.filter(m => m.i === i).sort((a, b) => a.k - b.k);
        if (line.length > 1) body += html`<polyline data-layer="${i}" points="${line.map(m => `${String(x(m))},${String(y(m.ys[2] ?? 0))}`).join(' ')}" fill="none" stroke="${styleColour(i)}" stroke-width="2.5" opacity="${0.45 * Math.min(...line.map(m => m.opacity))}"/>`;
      });
      for (const m of marks) {
        const at = x(m), half = Math.max(1.8, Math.min(13, m.share * span(m, w) / 2 - (slim ? 0.8 : 2))), colour = styleColour(m.i), cap = half * 0.5, d = slim ? 3 : 4, [low = 0, q1 = 0, mid = 0, q3 = 0, most = 0] = m.ys.map(y);
        body += html`<g data-layer="${m.i}">`;
        if (m.out.length > 0 && m.dots > 0.01) body += html`<path d="${m.out.map(v => html`M${at - d / 2} ${y(v) - d / 2}h${d}v${d}h${-d}z`).join('')}" fill="${colour}" opacity="${0.6 * m.dots * m.opacity}"/>`;
        body += html`<g opacity="${m.opacity}"><path d="M${at} ${low}V${most}M${at - cap} ${low}h${2 * cap}M${at - cap} ${most}h${2 * cap}" stroke="${colour}" stroke-width="${slim ? 1.5 : 2}"/>${bar(at - half, q3, 2 * half, Math.max(0, q1 - q3), colour, slim ? 1 : 2)}<rect class="median" x="${at - half}" y="${mid - 1.5}" width="${2 * half}" height="3"/></g></g>`;
      }
      stage.lanes(left, body, `${name}. ${shown.map(b => `${b.t} ${STYLES[b.i]?.name ?? ''} median ${(b.q[1] ?? 0).toFixed(2)}`).join(', ')}`, shown.length === 0 ? 'Turn on a style above to see its players.' : '');
    };
    stage.play(paint, t => {
      this.now = new Map([...to].map(([key, end]): [string, Mark] => {
        const start = from.get(key) ?? end, e = glide(t, end.k), b = bounce(t, end.k);
        return [key, { ...end, x: mix(start.x, end.x, e), share: mix(start.share, end.share, e), ys: end.ys.map((v, j) => mix(start.ys[j] ?? 0, v, b)), opacity: mix(start.opacity, end.opacity, e), dots: mix(start.dots, end.dots, Math.max(0, e * 2 - 1)) }];
      }));
    }, (k, layer) => {
      const rows = shown.filter(b => b.t === rankName(k));
      return rows.length === 0 ? '' : html`<b>${rankName(k)}</b><table><tr><th></th><th>Median</th><th>Middle half</th><th>Players</th></tr>${rows.map(b => { const [q1 = 0, mid = 0, q3 = 0] = b.q; return html`<tr class="${b.i === layer ? 'this' : ''}"><td>${swatch(styleColour(b.i))}${STYLES[b.i]?.name ?? ''}</td><td>${mid.toFixed(2)}</td><td>${q1.toFixed(2)} to ${q3.toFixed(2)}</td><td>${b.n}</td></tr>`; }).join('')}</table>`;
    }, x => {
      const left = stage.slim ? 30 : 42, w = (stage.size[0] - left) / 8, k = Math.floor((x - left) / w), here = [...to.values()].filter(m => m.k === k && m.opacity > 0), far = (m: Mark): number => Math.abs(left + (k + 0.5) * w + m.x * span(m, w) - x);
      return here.sort((a, b) => far(a) - far(b))[0]?.i ?? -1;
    });
  }
}

export class Bars {
  private now: number[] | null = null;
  show(stage: Stage, values: number[], write: (v: number) => string): void {
    const most = Math.max(...values), from = this.now ?? values.map(() => 0);
    const paint = (): void => {
      const base = stage.size[1] - FOOT, { w, b } = columns(stage);
      stage.lanes(0, (this.now ?? []).map((v, k) => { const h = Math.max(3, v * (base - 42)), x = k * w + (w - b) / 2; return html`${bar(x, base - h, b, h, `var(--rank-${rankName(k)})`, 4)}<text x="${x + b / 2}" y="${base - h - 9}" text-anchor="middle">${write(values[k] ?? 0)}</text>`; }).join(''), values.map((v, k) => `${rankName(k)} ${write(v)}`).join(', '));
    };
    stage.play(paint, t => { this.now = values.map((v, k) => mix(from[k] ?? 0, v / most, bounce(t, k))); }, () => '');
  }
}

export class Pairs {
  private now: number[][] | null = null;
  show(stage: Stage, source: Source): void {
    const ours = total(source.n), to = N.map((_, k) => [(DATA.real[k] ?? 0) / RANKED * 100, (source.n[k] ?? 0) / ours * 100]), from = this.now ?? to.map(() => [0, 0]);
    const people = (k: number): string[] => [`${(DATA.real[k] ?? 0).toLocaleString('en')} players`, `${(source.n[k] ?? 0).toLocaleString('en')} in ours`];
    const paint = (): void => {
      const [all, high] = stage.size, { slim } = stage, base = high - (slim ? FOOT : 88), w = all / 8, b = w * 0.36;
      stage.lanes(0, to.map((pair, k) => {
        const mid = (k + 0.5) * w;
        const bars = pair.map((v, j) => { const h = Math.max(3, (this.now?.[k]?.[j] ?? 0) / 26 * (base - 30)), x = j === 0 ? mid - b - 2 : mid + 2; return html`${bar(x, base - h, b, h, j === 0 ? 'var(--accent)' : 'var(--stone)', 2)}<text x="${x + b / 2}" y="${base - h - 8}" text-anchor="middle">${percent(v)}</text>`; }).join('');
        return bars + (slim ? '' : people(k).map((words, j) => html`<text class="axis" x="${mid}" y="${base + 20 + j * 17}" text-anchor="middle">${words}</text>`).join(''));
      }).join(''), to.map(([real = 0, mine = 0], k) => `${rankName(k)}: ${percent(real)} of ranked players, ${percent(mine)} of our sample`).join('. '));
    };
    stage.play(paint, t => { this.now = to.map((pair, k) => pair.map((v, j) => mix(from[k]?.[j] ?? 0, v, bounce(t, k)))); }, k => (stage.slim ? `<b>${rankName(k)}</b><br>${people(k).join('<br>')}` : ''));
  }
}
