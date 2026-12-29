import { DATA, RANKED, total } from './data';
import type { Box, Source } from './data';
import { bounce, glide, html, mix, percent } from './html';
import { FOOTER as FOOT } from './stage';
import type { Pen, Stage } from './stage';
import { MEASURES, STYLES } from './words';
import type { Measure, MeasureId } from './words';

const N = DATA.ranks, DARK = '#101c28';
export const styleColour = (i: number): string => `var(--style-${String(i)})`;
const swatch = (fill: string): string => `<i style="background:${fill}"></i>`;
const rankName = (k: number): string => N[k] ?? '';
const columns = (stage: { width: number; slim: boolean }): { w: number; b: number } => { const w = stage.width / 8; return { w, b: w * (stage.slim ? 0.8 : 0.62) }; };

export interface Layers { rows: number[][]; only: number; colours: string[]; inks: string[]; names: string[] }
export class Flow {
  private values: number[][] | null = null; private weights: number[] = []; private zoom = 1;
  show(stage: Stage, { rows, only, colours, inks, names }: Layers): void {
    const zoomTo = only < 0 ? 1 : Math.min(14, 90 / Math.max(1, ...rows.map(r => r[only] ?? 0))), weightsTo = colours.map((_, i) => (only < 0 || only === i ? 1 : 0));
    const from = this.values ?? rows.map(r => r.map(() => 0)), weights = this.values ? this.weights : weightsTo, zoom = this.values ? this.zoom : zoomTo;
    const place = (): { y: number; h: number }[][] => { const base = stage.height - FOOT, tall = base - 24; return (this.values ?? []).map(r => { let y = 0; return r.map((v, i) => { const h = v * (this.weights[i] ?? 0) * this.zoom / 100 * tall; y += h; return { y: base - y, h }; }); }); };
    const draw = (pen: Pen, strength: (i: number) => number): void => {
      const base = pen.height - FOOT, { w, b } = columns(pen), at = place(), each = (body: (colour: string, i: number, weight: number) => void): void => { colours.forEach((colour, i) => { const weight = this.weights[i] ?? 0; if (weight >= 0.01) pen.within(strength(i), () => { body(colour, i, weight); }); }); };
      each((colour, i, weight) => {
        for (let k = 0; k < 7; k++) {
          const p = at[k]?.[i], q = at[k + 1]?.[i], x = k * w + (w + b) / 2, z = (k + 1) * w + (w - b) / 2, m = (x + z) / 2;
          if (p && q && p.h + q.h > 0.6) pen.fill(html`M${x} ${p.y}C${m} ${p.y} ${m} ${q.y} ${z} ${q.y}V${q.y + q.h}C${m} ${q.y + q.h} ${m} ${p.y + p.h} ${x} ${p.y + p.h}Z`, colour, 0.36 * weight);
        }
        at.forEach((r, k) => { const p = r[i]; if (p) pen.bar(k * w + (w - b) / 2, p.y, b, p.h, colour, 4, weight); });
      });
      each((colour, i, weight) => {
        at.forEach((r, k) => {
          const p = r[i], text = percent(rows[k]?.[i] ?? 0).replace('&lt;', '<'), x = (k + 0.5) * w;
          if (!p) return;
          if (p.h > 21 || only !== i) { if (p.h > 21 || stage.isLit(i)) pen.write(text, x, Math.min(base - 5, p.y + p.h / 2 + 5), { fill: inks[i] ?? DARK, halo: colour, alpha: weight }); }
          else pen.write(text, x, p.y - 8, { alpha: weight });
        });
      });
    };
    const label = rows.map((r, k) => `${rankName(k)}: ${names.map((name, i) => `${name} ${percent(r[i] ?? 0).replace('&lt;', 'under ')}`).join(', ')}`).join('. ');
    stage.play({ label, draw, step: t => {
      this.values = rows.map((r, k) => r.map((v, i) => mix(from[k]?.[i] ?? 0, v, glide(t, k))));
      this.weights = weightsTo.map((v, i) => mix(weights[i] ?? 0, v, glide(t, 3))); this.zoom = mix(zoom, zoomTo, glide(t, 3));
    }, hit: (x, y) => {
      const at = place(), { w } = columns(stage), along = Math.min(7, Math.max(0, x / w - 0.5)), k = Math.floor(along), t = Math.min(1, Math.max(0, (along - k - 0.31) / 0.38));
      return colours.findIndex((_, i) => { const p = at[k]?.[i], q = at[Math.min(7, k + 1)]?.[i]; if (!p || !q) return false; const top = mix(p.y, q.y, t), high = mix(p.h, q.h, t), reach = Math.max(0, 5 - high / 2); return high > 0.5 && y >= top - reach && y <= top + high + reach; });
    } });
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
    const left = (): number => (stage.slim ? 30 : 42);
    const draw = (pen: Pen, strength: (i: number) => number): void => {
      const { width, height, slim } = pen, base = height - 54, top = 12, w = (width - left()) / 8, y = (v: number): number => base - v * (base - top);
      for (const v of axis.ticks) { pen.rect(left(), y(up(v)) - 0.5, width - left(), 1, 'var(--line)', 0.6); pen.write(String(v), left() - 8, y(up(v)) + 5, { small: true, align: 'right', fill: 'var(--soft)' }); }
      const marks = [...(this.now ?? new Map<string, Mark>()).values()].filter(m => m.opacity > 0.01), x = (m: Mark): number => left() + (m.k + 0.5) * w + m.x * span(m, w);
      STYLES.forEach((_, i) => {
        const line = marks.filter(m => m.i === i).sort((a, b) => a.k - b.k);
        if (line.length > 1) pen.within(strength(i), () => { pen.stroke(`M${line.map(m => `${String(x(m))} ${String(y(m.ys[2] ?? 0))}`).join('L')}`, styleColour(i), 2.5, 0.45 * Math.min(...line.map(m => m.opacity))); });
      });
      for (const m of marks) pen.within(strength(m.i), () => {
        const at = x(m), half = Math.max(1.8, Math.min(13, m.share * span(m, w) / 2 - (slim ? 0.8 : 2))), colour = styleColour(m.i), cap = half * 0.5, d = slim ? 3 : 4, [low = 0, q1 = 0, mid = 0, q3 = 0, most = 0] = m.ys.map(y);
        if (m.dots > 0.01) for (const v of m.out) pen.rect(at - d / 2, y(v) - d / 2, d, d, colour, 0.6 * m.dots * m.opacity);
        pen.stroke(html`M${at} ${low}V${most}M${at - cap} ${low}h${2 * cap}M${at - cap} ${most}h${2 * cap}`, colour, slim ? 1.5 : 2, m.opacity);
        pen.bar(at - half, q3, 2 * half, Math.max(0, q1 - q3), colour, slim ? 1 : 2, m.opacity); pen.rect(at - half, mid - 1.5, 2 * half, 3, DARK, m.opacity);
      });
    };
    const label = `${name}. ${shown.map(b => `${b.t} ${STYLES[b.i]?.name ?? ''} median ${(b.q[1] ?? 0).toFixed(2)}`).join(', ')}`, note = shown.length === 0 ? 'Turn on a style above to see its players.' : '';
    stage.play({ left, label, note, draw, step: t => {
      this.now = new Map([...to].map(([key, end]): [string, Mark] => {
        const start = from.get(key) ?? end, e = glide(t, end.k), b = bounce(t, end.k);
        return [key, { ...end, x: mix(start.x, end.x, e), share: mix(start.share, end.share, e), ys: end.ys.map((v, j) => mix(start.ys[j] ?? 0, v, b)), opacity: mix(start.opacity, end.opacity, e), dots: mix(start.dots, end.dots, Math.max(0, e * 2 - 1)) }];
      }));
    }, tip: (k, layer) => {
      const rows = shown.filter(b => b.t === rankName(k));
      return rows.length === 0 ? '' : html`<b>${rankName(k)}</b><table><tr><th></th><th>Median</th><th>Middle half</th><th>Players</th></tr>${rows.map(b => { const [q1 = 0, mid = 0, q3 = 0] = b.q; return html`<tr class="${b.i === layer ? 'this' : ''}"><td>${swatch(styleColour(b.i))}${STYLES[b.i]?.name ?? ''}</td><td>${mid.toFixed(2)}</td><td>${q1.toFixed(2)} to ${q3.toFixed(2)}</td><td>${b.n}</td></tr>`; }).join('')}</table>`;
    }, hit: x => {
      const w = (stage.width - left()) / 8, k = Math.floor((x - left()) / w), here = [...to.values()].filter(m => m.k === k && m.opacity > 0), far = (m: Mark): number => Math.abs(left() + (k + 0.5) * w + m.x * span(m, w) - x);
      return here.sort((a, b) => far(a) - far(b))[0]?.i ?? -1;
    } });
  }
}

export class Bars {
  private now: number[] | null = null;
  show(stage: Stage, values: number[], write: (v: number) => string): void {
    const most = Math.max(...values), from = this.now ?? values.map(() => 0);
    stage.play({
      label: values.map((v, k) => `${rankName(k)} ${write(v)}`).join(', '),
      step: t => { this.now = values.map((v, k) => mix(from[k] ?? 0, v / most, bounce(t, k))); },
      draw: pen => {
        const base = pen.height - FOOT, { w, b } = columns(pen);
        this.now?.forEach((v, k) => { const h = Math.max(3, v * (base - 42)); pen.bar(k * w + (w - b) / 2, base - h, b, h, `var(--rank-${rankName(k)})`, 4); pen.write(write(values[k] ?? 0), (k + 0.5) * w, base - h - 9); });
      },
    });
  }
}

export class Pairs {
  private now: number[][] | null = null;
  show(stage: Stage, source: Source): void {
    const ours = total(source.n), to = N.map((_, k) => [(DATA.real[k] ?? 0) / RANKED * 100, (source.n[k] ?? 0) / ours * 100]), from = this.now ?? to.map(() => [0, 0]);
    const people = (k: number): string[] => [`${(DATA.real[k] ?? 0).toLocaleString('en')} players`, `${(source.n[k] ?? 0).toLocaleString('en')} in ours`];
    stage.play({
      label: to.map(([real = 0, mine = 0], k) => `${rankName(k)}: ${percent(real)} of ranked players, ${percent(mine)} of our sample`).join('. '),
      step: t => { this.now = to.map((pair, k) => pair.map((v, j) => mix(from[k]?.[j] ?? 0, v, bounce(t, k)))); },
      draw: pen => {
        const base = pen.height - (pen.slim ? FOOT : 88), w = pen.width / 8, b = w * 0.36;
        to.forEach((pair, k) => {
          const mid = (k + 0.5) * w;
          pair.forEach((v, j) => { const h = Math.max(3, (this.now?.[k]?.[j] ?? 0) / 26 * (base - 30)), x = j === 0 ? mid - b - 2 : mid + 2; pen.bar(x, base - h, b, h, j === 0 ? 'var(--accent)' : 'var(--stone)', 2); pen.write(percent(v), x + b / 2, base - h - 8); });
          if (!pen.slim) people(k).forEach((words, j) => { pen.write(words, mid, base + 20 + j * 17, { small: true, fill: 'var(--soft)' }); });
        });
      },
      tip: k => (stage.slim ? `<b>${rankName(k)}</b><br>${people(k).join('<br>')}` : ''),
    });
  }
}

interface Dot { k: number; i: number; attack: number; dig: number }
export class Trade {
  private weights: number[] | null = null;
  show(stage: Stage, source: Source, on: readonly number[]): void {
    const dots: Dot[] = (source.box['aps'] ?? []).flatMap(b => { const dig = source.box['digs']?.find(d => d.t === b.t && d.i === b.i)?.q[1], attack = b.q[1]; return dig === undefined || attack === undefined ? [] : [{ k: N.indexOf(b.t), i: b.i, attack, dig }]; }).sort((a, b) => a.dig - b.dig);
    const from = this.weights ?? STYLES.map(() => 0), to = STYLES.map((_, i) => (on.includes(i) ? 1 : 0)), first = this.weights === null, centre = N.map((_, k) => { const own = dots.filter(d => d.k === k); return [own.reduce((a, d) => a + Math.log(d.dig), 0) / own.length, own.reduce((a, d) => a + Math.log(d.attack), 0) / own.length] as const; });
    let spread = first ? 0 : 1;
    const left = (): number => (stage.slim ? 34 : 46), scale = (v: number, low: number, high: number): number => (v - Math.log(low)) / Math.log(high / low);
    const across = (v: number): number => left() + scale(v, 0.02, 0.7) * (stage.width - left() - 14), up = (v: number): number => stage.height - 48 - scale(v, 0.1, 3.2) * (stage.height - 78);
    const spot = ({ k, dig, attack }: Dot): [number, number] => { const [x = 0, y = 0] = centre[k] ?? []; return [across(mix(x, Math.log(dig), spread)), up(mix(y, Math.log(attack), spread))]; };
    const shown = (): Dot[] => dots.filter(d => (this.weights?.[d.i] ?? 0) > 0.5);
    const nearest = (x: number, y: number): Dot | undefined => shown().map(d => { const [a, b] = spot(d); return { d, far: Math.hypot(a - x, b - y) }; }).filter(v => v.far < 26).sort((a, b) => a.far - b.far)[0]?.d;
    const draw = (pen: Pen, strength: (i: number) => number): void => {
      const { width, height, slim } = pen, base = height - 48, size = slim ? 12 : 16, soft = { small: true, fill: 'var(--soft)' };
      for (const v of [0.1, 0.2, 0.5, 1, 2]) { pen.rect(left(), up(Math.log(v)) - 0.5, width - left(), 1, 'var(--line)', 0.6); pen.write(String(v), left() - 8, up(Math.log(v)) + 5, { ...soft, align: 'right' }); }
      for (const v of [0.02, 0.05, 0.1, 0.2, 0.5]) { pen.rect(across(Math.log(v)) - 0.5, 18, 1, base - 18, 'var(--line)', 0.6); pen.write(String(v), across(Math.log(v)), base + 18, soft); }
      pen.write('Attack a second', 0, 12, { ...soft, align: 'left' }); pen.write('Garbage rows cleared a second', width - 2, height - 8, { ...soft, align: 'right' });
      N.forEach((_, k) => { const own = shown().filter(d => d.k === k).map(spot); if (own.length > 1) pen.stroke(`M${own.map(p => p.join(' ')).join('L')}`, 'var(--soft)', 2, 0.5); });
      for (const d of dots) { const weight = this.weights?.[d.i] ?? 0, [x, y] = spot(d); if (weight > 0.01) pen.within(strength(d.i), () => { pen.bar(x - size / 2, y - size / 2, size, size, styleColour(d.i), 1, weight); }); }
    };
    stage.play({
      left, draw, label: N.map((r, k) => `${r}: ${dots.filter(d => d.k === k && on.includes(d.i)).map(d => `${STYLES[d.i]?.name ?? ''} attack ${d.attack.toFixed(2)}, rows ${d.dig.toFixed(2)}`).join('; ')}`).join('. '), note: on.length === 0 ? 'Turn on a style above to see its players.' : '',
      step: t => { this.weights = to.map((v, i) => mix(from[i] ?? 0, v, t)); if (first) { this.weights = to; spread = bounce(t, 0); } },
      free: { badges: () => { const side = stage.slim ? 22 : 30; return N.map((_, k) => { const d = shown().find(v => v.k === k), [x, y] = d ? spot(d) : [-99, -99]; return [x - left() - side - (stage.slim ? 9 : 13), y - side / 2] as const; }); }, near: (x, y) => nearest(x, y)?.k ?? -1 },
      hit: (x, y) => nearest(x, y)?.i ?? -1,
      tip: (k, layer) => `<b>${rankName(k)}</b><table><tr><th></th><th>Attack</th><th>Rows</th></tr>${shown().filter(d => d.k === k).sort((a, b) => a.i - b.i).map(d => `<tr${d.i === layer ? ' class="this"' : ''}><td><i style="background:${styleColour(d.i)}"></i>${STYLES[d.i]?.name ?? ''}</td><td>${d.attack.toFixed(2)}</td><td>${d.dig.toFixed(2)}</td></tr>`).join('')}</table>`,
    });
  }
}
