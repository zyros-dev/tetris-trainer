import raw from './data.json';

export interface Box { t: string; i: number; n: number; q: number[]; w: number[]; out: number[] }
export interface Source { n: number[]; share: number[][]; hab: Partial<Record<string, number[]>>; box: Partial<Record<string, Box[]>> }
export const FROM = { both: ['Combined', 'both modes'], league: ['Tetra League', '1v1'], quick: ['Quick Play', 'battle royale'] } as const;
export type From = keyof typeof FROM;
export const isFrom = (v: unknown): v is From => typeof v === 'string' && v in FROM;
interface Data { ranks: string[]; real: number[]; sub: (string | number)[][]; open: { share: number[][]; b: number[][] }; src: Record<From, Source> }
export const DATA: Data = raw;
export const total = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
export const RANKED = total(DATA.real);
