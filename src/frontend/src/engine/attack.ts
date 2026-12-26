import type { LockInfo } from './game';

const PLAIN = [0, 0, 1, 2, 4], TSPIN = [0, 2, 4, 6], ALL_CLEAR = 5, SURGE_AT = 4;
const LINES = ['', 'single', 'double', 'triple', 'quad'];

export class Attack {
  total = 0; last: { name: string; sent: number } | null = null;
  private combo = -1; private streak = -1;
  restart(): void { this.combo = this.streak = -1; }
  add(i: LockInfo): void {
    if (i.lines === 0) { this.combo = -1; return; }
    this.combo++;
    const was = this.streak, hard = i.spin !== null || i.stuck || i.lines >= 4;
    this.streak = hard || i.allClear ? was + 1 : -1;
    let sent = (i.spin === 'full' ? TSPIN[i.lines] : PLAIN[i.lines]) ?? 0;
    if (this.streak > 0) sent++;
    sent *= 1 + 0.25 * this.combo;
    if (this.combo > 1) sent = Math.max(Math.log1p(1.25 * this.combo), sent);
    sent = Math.floor(sent) + (i.allClear ? ALL_CLEAR : 0) + (this.streak === -1 && was >= SURGE_AT ? was : 0);
    const kind = i.spin === 'full' ? 'T-spin ' : i.spin === 'mini' ? 'Mini T-spin ' : i.stuck ? `${i.type}-spin ` : '', size = LINES[i.lines] ?? '';
    this.total += sent;
    this.last = { name: `${kind === '' ? size.charAt(0).toUpperCase() + size.slice(1) : kind + size}${i.allClear ? ', all clear' : ''}`, sent };
  }
}
