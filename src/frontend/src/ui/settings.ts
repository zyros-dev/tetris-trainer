import { isBlockLook } from './blocks';
import type { BlockLook } from './blocks';
import { isRecord, num } from '../train/profile';
import type { Json } from '../train/profile';
import { readStore, writeStore } from '../sync/storage';
import { BIND_LIST, DEFAULT_KEYS } from './input';
import type { Bind, Handling } from './input';

export type Theme = 'auto' | 'light' | 'dark';
export interface Setup extends Handling { keys: Record<Bind, string> }
export interface Settings extends Setup { volume: number; theme: Theme; effects: 'full' | 'light'; blocks: BlockLook; mine: Setup | null }
export type Slider = 'das' | 'arr' | 'sdf' | 'volume';
export const isSlider = (v: string): v is Slider => v === 'das' || v === 'arr' || v === 'sdf' || v === 'volume';
export const isTheme = (v: unknown): v is Theme => v === 'auto' || v === 'light' || v === 'dark';
const KEY = 'stack.settings';

function parseSetup(s: Json): Setup {
  const saved = isRecord(s['keys']) ? s['keys'] : {};
  const keys = { ...DEFAULT_KEYS };
  for (const a of BIND_LIST) { const k = saved[a]; if (typeof k === 'string') keys[a] = k; }
  return { das: num(s['das'], 130), arr: num(s['arr'], 20), sdf: num(s['sdf'], 20), keys };
}
export function loadSettings(): Settings {
  const raw = readStore(KEY), s = isRecord(raw) ? raw : {};
  return { ...parseSetup(s), volume: num(s['volume'], 0.4), theme: isTheme(s['theme']) ? s['theme'] : 'auto', effects: s['effects'] === 'light' || s['effects'] === 'full' ? s['effects'] : 'matchMedia' in globalThis && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'light' : 'full', blocks: isBlockLook(s['blocks']) ? s['blocks'] : 'gem', mine: isRecord(s['mine']) ? parseSetup(s['mine']) : null };
}
export const setupOf = ({ das, arr, sdf, keys }: Setup): Setup => ({ das, arr, sdf, keys: { ...DEFAULT_KEYS, ...keys } });
export const isMine = (s: Settings): boolean => s.mine !== null && sameSetup(s, s.mine);
export const saveSettings = (s: Settings): void => { writeStore(KEY, s); };
export const sameSetup = (a: Setup, b: Setup): boolean => JSON.stringify(setupOf(a)) === JSON.stringify(setupOf(b));
export const ZYROS: Setup = {
  das: 100, arr: 0, sdf: 41,
  keys: { ...DEFAULT_KEYS, left: 'KeyJ', right: 'KeyL', soft: 'KeyK', hard: 'KeyV', cw: 'KeyI', ccw: 'KeyX', flip: 'KeyC', hold: 'KeyZ' },
};
export const SLIDERS: Record<Slider, { name: string; min: number; max: number; unit: string; scale: number }> = {
  das: { name: 'DAS, wait before sliding', min: 0, max: 333, unit: 'ms', scale: 1 },
  arr: { name: 'ARR, time per step', min: 0, max: 83, unit: 'ms', scale: 1 },
  sdf: { name: 'SDF, soft drop speed', min: 5, max: 41, unit: 'x', scale: 1 },
  volume: { name: 'Sound', min: 0, max: 100, unit: '%', scale: 100 },
};
export const shownValue = (s: Settings, id: Slider): number => Math.round(s[id] * SLIDERS[id].scale * 10) / 10;
export const unitText = (s: Settings, id: Slider): string => ((id === 'arr' && s.arr === 0) || (id === 'sdf' && s.sdf >= 41) ? 'instant' : SLIDERS[id].unit);
export function setShown(s: Settings, id: Slider, value: number): void {
  const { min, max, scale } = SLIDERS[id];
  if (Number.isFinite(value)) s[id] = Math.min(max, Math.max(min, value)) / scale;
}
