// Keyboard and touch, with adjustable auto-repeat (DAS / ARR) and soft-drop speed.
import type { Game } from '../engine/game';

export type Action = 'left' | 'right' | 'soft' | 'hard' | 'cw' | 'ccw' | 'flip' | 'hold';
export interface Handling { das: number; arr: number; sdf: number }
export const DEFAULT_KEYS: Record<Action, string> = { left: 'ArrowLeft', right: 'ArrowRight', soft: 'ArrowDown', hard: 'Space', cw: 'ArrowUp', ccw: 'KeyZ', flip: 'KeyA', hold: 'KeyC' };
export const ACTIONS: Record<Action, string> = { left: 'Move left', right: 'Move right', soft: 'Soft drop', hard: 'Hard drop', cw: 'Turn right', ccw: 'Turn left', flip: 'Turn around', hold: 'Hold' };
export const keyName = (c: string) => ({ ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Space: 'Space' } as Record<string, string>)[c] || c.replace(/^(Key|Digit)/, '').replace(/(Left|Right)$/, ' $1');

export class Input {
  private down: Partial<Record<Action, boolean>> = {}; private dir = 0; private held = 0; private rep = 0;
  constructor(private settings: Handling, private getGame: () => Game | null, private onAct: (a: Action, ok: boolean) => void) {}
  release() { this.down = {}; this.dir = 0; const g = this.getGame(); if (g) g.soft = 0; }
  press(a: Action) {
    const g = this.getGame();
    if (!g || this.down[a]) return;
    this.down[a] = true;
    let ok = true;
    if (a === 'left' || a === 'right') { this.dir = a === 'left' ? -1 : 1; this.held = this.rep = 0; ok = g.move(this.dir); }
    else if (a === 'cw') ok = g.turn(1); else if (a === 'ccw') ok = g.turn(-1); else if (a === 'flip') ok = g.turn(2);
    else if (a === 'hard') g.hardDrop(); else if (a === 'hold') ok = g.swap();
    this.onAct(a, ok);
  }
  up(a: Action) {
    this.down[a] = false;
    if (a === 'left' || a === 'right') {
      const other = this.down.left ? -1 : this.down.right ? 1 : 0;
      if (other !== this.dir) { this.dir = other; this.held = this.rep = 0; }
    }
  }
  tick(ms: number) {
    const g = this.getGame();
    if (!g) return;
    const { das, arr, sdf } = this.settings;
    g.soft = this.down.soft ? (sdf >= 41 ? 5000 : sdf * 2) : 0;
    if (!this.dir) return;
    this.held += ms;
    if (this.held < das) return;
    if (arr <= 0) { while (g.move(this.dir, true)); return; }
    this.rep += ms;
    while (this.rep >= arr) { this.rep -= arr; g.move(this.dir, true); }
  }
}
