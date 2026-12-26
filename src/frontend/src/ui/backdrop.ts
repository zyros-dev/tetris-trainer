const CELL = 46, TILT = -0.13, TINTS = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
function groups(w: number, h: number): number[][] {
  const map = Array.from({ length: h }, () => Array.from({ length: w }, () => -1));
  let id = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (map[y]?.[x] !== -1) continue;
    const mine: [number, number][] = [[x, y]]; (map[y] ?? [])[x] = id;
    while (mine.length < 4) {
      const open = mine.flatMap(([a, b]): [number, number][] => [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]).filter(([a, b]) => map[b]?.[a] === -1), pick = open[Math.floor(Math.random() * open.length)];
      if (!pick) break;
      mine.push(pick); (map[pick[1]] ?? [])[pick[0]] = id;
    }
    id++;
  }
  return map;
}
let walls: { map: number[][]; looks: { light: number; tint: string; strength: number }[] } | undefined;
export function paintBackdrop(cv: HTMLCanvasElement, dark: boolean): void {
  const W = innerWidth + 160, H = innerHeight + 160, reach = Math.ceil(Math.hypot(W, H) / CELL) + 2, c = cv.getContext('2d');
  if (!c) return;
  const root = getComputedStyle(document.documentElement);
  if (!walls || walls.map.length < reach) {
    const map = groups(reach, reach), many = Math.max(...map.flat()) + 1;
    walls = { map, looks: Array.from({ length: many }, () => ({ light: Math.random(), tint: TINTS[Math.floor(Math.random() * 7)] ?? 'I', strength: Math.random() < 0.3 ? 1 : 0.35 })) };
  }
  const { map, looks } = walls, probe = document.createElement('i'), tints: Record<string, string> = {};
  document.body.append(probe); for (const t of TINTS) { probe.style.color = `var(--${t})`; tints[t] = getComputedStyle(probe).color; } probe.style.color = root.getPropertyValue('--bg'); const bg = getComputedStyle(probe).color; probe.remove();
  cv.width = W; cv.height = H; cv.style.width = `${String(W)}px`; cv.style.height = `${String(H)}px`;
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.save(); c.translate(W / 2, H / 2); c.rotate(TILT); c.translate(-reach * CELL / 2, -reach * CELL / 2);
  for (let y = 0; y < reach; y++) for (let x = 0; x < reach; x++) {
    const id = map[y]?.[x] ?? 0, look = looks[id];
    if (!look) continue;
    const same = (a: number, b: number): boolean => map[y + b]?.[x + a] === id, X = x * CELL, Y = y * CELL;
    const l = same(-1, 0) ? 0 : 2, r = same(1, 0) ? 0 : 2, t = same(0, -1) ? 0 : 2, b = same(0, 1) ? 0 : 2;
    c.globalAlpha = (dark ? 0.1 : 0.13) * look.strength; c.fillStyle = tints[look.tint] ?? bg; c.fillRect(X + l, Y + t, CELL - l - r, CELL - t - b);
    c.globalAlpha = (dark ? 0.045 : 0.4) * look.light; c.fillStyle = '#fff'; c.fillRect(X + l, Y + t, CELL - l - r, CELL - t - b);
    c.fillStyle = '#fff'; c.globalAlpha = dark ? 0.07 : 0.6; if (t) c.fillRect(X + l, Y + t, CELL - l - r, 3);
    c.fillStyle = '#000'; c.globalAlpha = dark ? 0.28 : 0.07; if (b) c.fillRect(X + l, Y + CELL - b - 4, CELL - l - r, 4);
    c.globalAlpha = dark ? 0.22 : 0.05; if (l) c.fillRect(X, Y, l, CELL); if (r) c.fillRect(X + CELL - r, Y, r, CELL); if (t) c.fillRect(X, Y, CELL, t); if (b) c.fillRect(X, Y + CELL - b, CELL, b);
  }
  c.restore(); c.globalAlpha = 1;
  const glow = c.createRadialGradient(W * 0.32, 0, 0, W * 0.32, 0, H * 1.25);
  glow.addColorStop(0, dark ? 'rgb(120 175 230 / .16)' : 'rgb(255 255 255 / .5)'); glow.addColorStop(0.55, 'rgb(120 175 230 / 0)'); glow.addColorStop(1, dark ? 'rgb(0 0 0 / .45)' : 'rgb(40 80 120 / .16)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
}
