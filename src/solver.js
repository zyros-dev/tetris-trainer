// Searches used for coaching: fewest key presses, reachable spots, all-clear puzzles.
import { emptyBoard, spawn, shift, rotate, drop, cellsOf, tspin, place, isEmpty, ROWS } from './engine.js';

const slam = (b, p, dx) => { let n = p, m; while ((m = shift(b, n, dx))) n = m; return n; };
// Two placements count as the same if they fill the same shape in the same columns.
export const footprint = p => {
  const c = cellsOf(p), top = Math.min(...c.map(q => q[1]));
  return c.map(([x, y]) => `${x},${y - top}`).sort().join(' ');
};
const cache = {};
export function finesse(t) {
  if (cache[t]) return cache[t];
  const b = emptyBoard(), out = new Map(), seen = new Set();
  let layer = [{ p: spawn(t), keys: [] }];
  while (layer.length) {
    const nextLayer = [];
    for (const { p, keys } of layer) {
      const id = `${p.x},${p.r}`;
      if (seen.has(id)) continue;
      seen.add(id);
      if (!out.has(footprint(p))) out.set(footprint(p), { keys, p });
      const y = spawn(t).y, go = (n, k) => n && nextLayer.push({ p: { ...n, y }, keys: [...keys, k] });
      go(shift(b, p, -1), 'left'); go(shift(b, p, 1), 'right');
      go(slam(b, p, -1), 'holdLeft'); go(slam(b, p, 1), 'holdRight');
      if (t !== 'O') { go(rotate(b, p, 1), 'cw'); go(rotate(b, p, -1), 'ccw'); }
    }
    layer = nextLayer;
  }
  return (cache[t] = out);
}
export function extraPresses(info) {
  if (!info.straight) return 0;
  const best = finesse(info.type).get(footprint(info.piece));
  return best ? Math.max(0, info.presses - best.keys.length) : 0;
}

// Every resting spot the piece can actually get to, with the key path.
export function reachable(b, t) {
  const first = spawn(t), seen = new Set(), out = new Map();
  if (!shift(b, first, 0)) return [];
  // Skip the empty rows above the stack: nothing there changes the answer.
  const top = b.findIndex(r => r.some(Boolean)), lift = Math.max(0, (top < 0 ? ROWS : top) - 4 - first.y);
  const start = { ...first, y: first.y + lift }, lead = [];
  for (let i = 1; i <= lift; i++) lead.push(['down', { ...first, y: first.y + i }]);
  let q = [{ p: start, path: lead, rot: false }];
  while (q.length) {
    const nq = [];
    for (const s of q) {
      const id = ((s.p.x + 3) * 32 + s.p.y) * 16 + s.p.r * 4 + (t === 'T' && s.rot ? 1 + (s.p.kick === 4) : 0);
      if (seen.has(id)) continue;
      seen.add(id);
      const down = shift(b, s.p, 0, 1);
      if (!down) {
        const spin = tspin(b, s.p, s.rot), key = cellsOf(s.p).map(String).sort().join(' ') + (spin || '');
        if (!out.has(key)) out.set(key, { ...s, spin });
      }
      const go = (p, k, rot) => p && nq.push({ p, path: [...s.path, [k, p]], rot });
      go(shift(b, s.p, -1), 'left', false); go(shift(b, s.p, 1), 'right', false);
      go(rotate(b, s.p, 1), 'cw', true); go(rotate(b, s.p, -1), 'ccw', true);
      if (down) { const d = drop(b, s.p); go(d, 'soft', false); go(down, 'down', false); }
    }
    q = nq;
  }
  return [...out.values()];
}
export const tspinDoubles = b => reachable(b, 'T').filter(s => s.spin === 'full' && place(b, s.p).cleared.length === 2);

// Finds placements for the whole queue, in order, that empty the board.
export function solveAllClear(b, queue, height) {
  if (!queue.length) return isEmpty(b) ? [] : null;
  for (const s of reachable(b, queue[0])) {
    if (cellsOf(s.p).some(([, y]) => y < ROWS - height)) continue;
    const { board, cleared } = place(b, s.p);
    const rest = solveAllClear(board, queue.slice(1), height - cleared.length);
    if (rest) return [s, ...rest];
  }
  return null;
}
// Can this piece be hard-dropped somewhere without covering a gap?
export function cleanSpots(b, t, holes) {
  const h = holes(b), out = [];
  for (const { p, keys } of finesse(t).values()) {
    const d = drop(b, p);
    if (holes(place(b, d).board) <= h) out.push({ p: d, keys });
  }
  return out;
}
