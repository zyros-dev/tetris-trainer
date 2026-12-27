export function square(x: number, y: number, fill: string, opacity = 1): string {
  const a = String(x * 10), b = String(y * 10), c = String(x * 10 + 9.4), d = String(y * 10 + 9.4);
  return `<g opacity="${String(opacity)}"><rect x="${a}" y="${b}" width="9.4" height="9.4" style="fill:${fill}"/><path class="facet" fill="#fff" opacity=".34" d="M${a} ${b}h9.4l-2.4 2.4h-4.6v4.6l-2.4 2.4z"/><path class="facet" fill="#040a1e" opacity=".3" d="M${c} ${d}h-9.4l2.4-2.4h4.6v-4.6l2.4-2.4z"/></g>`;
}
