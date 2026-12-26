import type { Game } from '../src/engine/game';
import type { Key } from '../src/engine/solver';

export function must<T>(v: T | null | undefined): T { if (v === null || v === undefined) throw new Error('Expected a value'); return v; }
const DO: Record<Key, (g: Game) => void> = { left: g => { g.move(-1); }, right: g => { g.move(1); }, cw: g => { g.turn(1); }, ccw: g => { g.turn(-1); },
  holdLeft: g => { g.move(-1); let on = true; while (on) on = g.move(-1, true); }, holdRight: g => { g.move(1); let on = true; while (on) on = g.move(1, true); },
  down: g => { g.soft = 1000; g.tick(1); g.soft = 0; }, soft: g => { g.soft = 40; g.tick(1000); g.soft = 0; } };
export const play = (g: Game, path: Key[]): void => { for (const k of path) DO[k](g); g.hardDrop(); };
