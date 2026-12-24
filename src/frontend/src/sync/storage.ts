// localStorage that never throws: private windows and full disks just mean nothing is remembered.
export function readStore(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as unknown; } catch { return null; }
}
export function writeStore(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* carry on without saving */ }
}
