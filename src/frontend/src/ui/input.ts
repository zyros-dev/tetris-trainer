import type { Game } from '../engine/game';

export type Action = 'left' | 'right' | 'soft' | 'hard' | 'cw' | 'ccw' | 'flip' | 'hold';
export interface Handling { das: number; arr: number; sdf: number }
export type Bind = Action | 'pause' | 'restart';
export const DEFAULT_KEYS: Record<Bind, string> = { pause: 'Escape', restart: 'KeyR', left: 'ArrowLeft', right: 'ArrowRight', soft: 'ArrowDown', hard: 'Space', cw: 'ArrowUp', ccw: 'KeyZ', flip: 'KeyA', hold: 'KeyC' };
export const ACTIONS: Record<Bind, string> = { pause: 'Pause', restart: 'Restart', left: 'Move left', right: 'Move right', soft: 'Soft drop', hard: 'Hard drop', cw: 'Turn right', ccw: 'Turn left', flip: 'Turn around', hold: 'Hold' };
export const ACTION_LIST: readonly Action[] = ['left', 'right', 'soft', 'hard', 'cw', 'ccw', 'flip', 'hold'];
export const BIND_LIST: readonly Bind[] = [...ACTION_LIST, 'pause', 'restart'];
export const isBind = (v: unknown): v is Bind => BIND_LIST.some(a => a === v);
const ARROWS: Record<string, string> = { ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Escape: 'Esc' };
export const keyName = (c: string): string => ARROWS[c] ?? c.replace(/^(Key|Digit)/, '').replace(/(Left|Right)$/, ' $1');

export class Input {
  push = 0;
  private down: Partial<Record<Action, boolean>> = {}; private dir = 0; private held = 0; private rep = 0;
  private readonly settings: Handling; private readonly getGame: () => Game | null; private readonly onAct: (a: Action, ok: boolean) => void;
  constructor(settings: Handling, getGame: () => Game | null, onAct: (a: Action, ok: boolean) => void) { this.settings = settings; this.getGame = getGame; this.onAct = onAct; }
  release(): void { this.down = {}; this.dir = this.push = 0; const g = this.getGame(); if (g) g.soft = 0; }
  press(a: Action): void {
    const g = this.getGame();
    if (!g || this.down[a] === true) return;
    this.down[a] = true;
    let ok = true;
    if (a === 'left' || a === 'right') { this.dir = a === 'left' ? -1 : 1; this.held = this.rep = 0; ok = g.move(this.dir); this.push = ok ? 0 : this.dir; }
    else if (a === 'cw') ok = g.turn(1); else if (a === 'ccw') ok = g.turn(-1); else if (a === 'flip') ok = g.turn(2);
    else if (a === 'hard') g.hardDrop(); else if (a === 'hold') ok = g.swap();
    this.onAct(a, ok);
  }
  up(a: Action): void {
    this.down[a] = false;
    if (a === 'left' || a === 'right') {
      const other = this.down.left === true ? -1 : this.down.right === true ? 1 : 0;
      if (other !== this.dir) { this.dir = other; this.held = this.rep = this.push = 0; }
    }
  }
  tick(ms: number): void {
    const g = this.getGame();
    if (!g) return;
    const { das, arr, sdf } = this.settings;
    g.soft = this.down.soft === true ? (sdf >= 41 ? 5000 : sdf * 2) : 0;
    if (!this.dir) return;
    this.held += ms;
    if (this.held < das) return;
    if (arr <= 0) { let moved = true; while (moved) moved = g.move(this.dir, true); this.push = this.dir; return; }
    this.rep += ms;
    while (this.rep >= arr) { this.rep -= arr; this.push = g.move(this.dir, true) ? 0 : this.dir; }
  }
}
