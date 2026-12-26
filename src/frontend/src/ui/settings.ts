import { isRecord, num } from '../train/profile';
import type { Json } from '../train/profile';
import { readStore, writeStore } from '../sync/storage';
import { ACTION_LIST, DEFAULT_KEYS } from './input';
import type { Action, Handling } from './input';

export type Theme = 'auto' | 'light' | 'dark';
export interface Setup extends Handling { keys: Record<Action, string> }
export interface Settings extends Setup { volume: number; theme: Theme; mine: Setup | null }
export type Slider = 'das' | 'arr' | 'sdf' | 'volume';
export const isSlider = (v: string): v is Slider => v === 'das' || v === 'arr' || v === 'sdf' || v === 'volume';
export const isTheme = (v: unknown): v is Theme => v === 'auto' || v === 'light' || v === 'dark';
const KEY = 'stack.settings';

function parseSetup(s: Json): Setup {
  const saved = isRecord(s['keys']) ? s['keys'] : {};
  const keys = { ...DEFAULT_KEYS };
  for (const a of ACTION_LIST) { const k = saved[a]; if (typeof k === 'string') keys[a] = k; }
  return { das: num(s['das'], 130), arr: num(s['arr'], 20), sdf: num(s['sdf'], 20), keys };
}
export function loadSettings(): Settings {
  const raw = readStore(KEY), s = isRecord(raw) ? raw : {};
  return { ...parseSetup(s), volume: num(s['volume'], 0.4), theme: isTheme(s['theme']) ? s['theme'] : 'auto', mine: isRecord(s['mine']) ? parseSetup(s['mine']) : null };
}
export const setupOf = ({ das, arr, sdf, keys }: Setup): Setup => ({ das, arr, sdf, keys: { ...keys } });
export const isMine = (s: Settings): boolean => s.mine !== null && JSON.stringify(setupOf(s)) === JSON.stringify(setupOf(s.mine));
export const saveSettings = (s: Settings): void => { writeStore(KEY, s); };
export const sliderText = (s: Settings, id: Slider): string => {
  switch (id) {
    case 'das': return `${String(s.das)} ms`;
    case 'arr': return s.arr > 0 ? `${String(s.arr)} ms a step` : 'Instant';
    case 'sdf': return s.sdf >= 41 ? 'Instant' : `${String(s.sdf)}x`;
    case 'volume': return s.volume > 0 ? `${String(Math.round(s.volume * 100))}%` : 'Off';
  }
};
