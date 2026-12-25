// What the forest remembers from one visit to the next. Kept in this browser only.
import { storageKey } from './storage.ts';

const KEY = storageKey('forest'), VERSION = 1;

export interface Kept {
  /** When this was written, in milliseconds. */
  at: number;
  /** Everything planted, checked by `recall` before it is used. */
  sown: unknown;
  /** Who has come to live beside it, checked by `Guests.restore` before it is used. */
  guests: unknown;
  /** Kind of the seed in the player's hand. */
  seed: string | null;
  young: { trust: number };
  /** Names of the places that the player has found. */
  found: string[];
  /** The melody that the crystals of the cave remember, checked by `recallTune` before it is used. */
  tune: unknown;
  /** Which pieces of the song of the forest the player has heard and sung, checked by `ForestSong.restore` before it is used. */
  song: unknown;
  /** The day of the calendar with which the next visit begins, and the rare ones that the player has seen. */
  days: { next: number; seen: string[] };
}

const nothing = (): Kept => ({ at: Date.now(), sown: [], guests: null, seed: null, young: { trust: 0 }, found: [], tune: null, song: null, days: { next: 0, seen: [] } });

/** `off`: neither reads nor writes anything, for tests and measurements. */
export class Keepsake {
  readonly first: Kept;
  /** While the guide walks, what happens is not the player's doing, and nothing of it is kept. */
  paused = false;
  private readonly off: boolean;
  private readonly now: () => Kept;
  private since = 0;

  constructor(off: boolean, now: () => Kept) {
    this.off = off;
    this.now = now;
    this.first = off ? nothing() : read();
    if (off) return;
    // Phones and laptops close a page without another word, so write as soon as it is out of sight.
    addEventListener('pagehide', () => this.write());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.write(); });
  }

  /** Seconds since the last visit. */
  get away(): number {
    return Math.max(0, (Date.now() - this.first.at) / 1000);
  }

  /** Runs every frame, and writes now and then. */
  update(dt: number): void {
    if ((this.since += dt) > 20) this.write();
  }

  write(): void {
    this.since = 0;
    if (this.off || this.paused) return;
    try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, ...this.now() })); } catch { /* private mode, or no space left: it lasts until the page closes */ }
  }
}

const read = (): Kept => {
  const empty = nothing();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Partial<Kept> & { v?: number }) | null;
    if (!s || s.v !== VERSION) return empty;
    const trust = Number(s.young?.trust), next = Number(s.days?.next), strings = (v: unknown) => (Array.isArray(v) ? v.filter((f): f is string => typeof f === 'string').slice(0, 50) : []);
    return {
      at: Number.isFinite(s.at) ? Math.min(Number(s.at), empty.at) : empty.at, sown: s.sown, guests: s.guests, seed: typeof s.seed === 'string' ? s.seed : null,
      young: { trust: Number.isFinite(trust) ? Math.min(1, Math.max(0, trust)) : 0 }, found: strings(s.found), tune: s.tune, song: s.song,
      days: { next: Number.isInteger(next) && next >= 0 && next < 1e6 ? next : 0, seen: strings(s.days?.seen) },
    };
  } catch { return empty; }
};
