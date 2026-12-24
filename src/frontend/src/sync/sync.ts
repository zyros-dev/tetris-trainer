// Optional saving to an account. Guests never need this: the browser copy is always the one in play.
import { isRecord, num, parseProfile } from '../coach/profile';
import type { Profile } from '../coach/profile';
import { adoptGuest, reconcile } from './merge';
import { readStore, writeStore } from './storage';

export interface PlayEvent { id: string; kind: 'play' | 'drill'; at: number; data: Record<string, unknown> }
interface Link { owner: string | null; rev: number; events: PlayEvent[] }
export type Account = { state: 'offline' } | { state: 'guest' } | { state: 'signedIn'; user: string };
const KEY = 'stack.sync', KEEP_EVENTS = 300, SEND_EVENTS = 100;

function parseLink(raw: unknown): Link {
  if (!isRecord(raw)) return { owner: null, rev: 0, events: [] };
  const events = Array.isArray(raw['events']) ? raw['events'].filter(isRecord) : [];
  return {
    owner: typeof raw['owner'] === 'string' ? raw['owner'] : null, rev: num(raw['rev']),
    events: events.flatMap((e): PlayEvent[] => {
      const { id, kind, data } = e;
      return typeof id === 'string' && (kind === 'play' || kind === 'drill') && isRecord(data) ? [{ id, kind, at: num(e['at']), data }] : [];
    }),
  };
}
interface Reply { status: number; body: unknown }
export type Send = (method: 'GET' | 'PUT', path: string, body?: unknown) => Promise<Reply>;
const overHttp: Send = async (method, path, body) => {
  const init: RequestInit = { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await fetch(path, init);
  return { status: res.status, body: await res.json() as unknown };
};
const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

export class Sync {
  account: Account = { state: 'offline' };
  private link = parseLink(readStore(KEY));
  private busy = false;
  private readonly profile: { get: () => Profile; set: (p: Profile) => void };
  private readonly send: Send;

  constructor(profile: { get: () => Profile; set: (p: Profile) => void }, send: Send = overHttp) {
    this.profile = profile;
    this.send = send;
  }
  note(kind: PlayEvent['kind'], data: Record<string, unknown>): void {
    this.link.events.push({ id: newId(), kind, at: Date.now(), data });
    this.link.events = this.link.events.slice(-KEEP_EVENTS);
    this.keep();
  }
  /** Looks up who is signed in. Any failure just means playing without an account. */
  async connect(): Promise<void> {
    try {
      const { status, body } = await this.send('GET', 'api/me');
      if (status !== 200 || !isRecord(body)) return;
      this.account = typeof body['user'] === 'string' ? { state: 'signedIn', user: body['user'] } : { state: 'guest' };
      await this.push();
    } catch { this.account = { state: 'offline' }; }
  }
  async push(): Promise<void> {
    if (this.account.state !== 'signedIn' || this.busy) return;
    this.busy = true;
    try {
      if (this.link.owner !== this.account.user && !await this.adopt(this.account.user)) return;
      for (let tries = 0; tries < 3; tries++) {
        const events = this.link.events.slice(0, SEND_EVENTS);
        const { status, body } = await this.send('PUT', 'api/profile', { baseRev: this.link.rev, profile: this.profile.get(), events });
        if (!isRecord(body)) return;
        if (status === 200) {
          const sent = new Set(events.map(e => e.id));
          this.link.rev = num(body['rev']);
          this.link.events = this.link.events.filter(e => !sent.has(e.id));
          this.keep();
          return;
        }
        if (status !== 409) return;
        // Another device saved first: fold its copy in and try again.
        this.link.rev = num(body['rev']);
        this.profile.set(reconcile(parseProfile(body['profile']), this.profile.get()));
        this.keep();
      }
    } catch { /* still saved in this browser; the next push catches up */ } finally { this.busy = false; }
  }
  private async adopt(user: string): Promise<boolean> {
    const { status, body } = await this.send('GET', 'api/profile');
    if (status !== 200 || !isRecord(body)) return false;
    const saved = parseProfile(body['profile']), guest = this.link.owner === null;
    // A different account's leftovers in this browser must not leak into this one.
    this.profile.set(guest ? adoptGuest(saved, this.profile.get()) : saved);
    this.link = { owner: user, rev: num(body['rev']), events: guest ? this.link.events : [] };
    this.keep();
    return true;
  }
  private keep(): void { writeStore(KEY, this.link); }
}
