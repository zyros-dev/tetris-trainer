export const html = (parts: TemplateStringsArray, ...values: (string | number)[]): string => String.raw({ raw: parts }, ...values);
export const percent = (v: number): string => (v > 0 && v < 1 ? '&lt;1%' : `${String(Math.round(v))}%`);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const local = (t: number, column: number): number => Math.min(1, Math.max(0, t * 1.45 - column * 0.064));
export const glide = (t: number, column: number): number => 1 - (1 - local(t, column)) ** 3;
export const bounce = (t: number, column: number): number => { const p = local(t, column) - 1; return 1 + 2.1 * p ** 3 + 1.1 * p * p; };
