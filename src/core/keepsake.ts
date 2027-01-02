// What the forest remembers from one visit to the next. Kept in this browser only.
import { newDay } from '../world/firstDay.ts';
import { storageKey } from './storage.ts';

const KEY = storageKey('forest'), OPEN = storageKey('open'), VERSION = 1;
/** Milliseconds in which a tab can still hand over what has happened in it, after another one has been opened. */
const HANDOVER = 2000;

export interface Kept {
  /** When this was written, in milliseconds. */
  at: number;
  /** Everything planted, checked by `recall` before it is used. */
  sown: unknown;
  /** Who has come to live beside it, checked by `Guests.restore` before it is used. */
  guests: unknown;
  /** Kind of the seed in the player's hand, and what makes it the seed of a certain plant, checked by `recallTrait` before it is used. */
  seed: string | null;
  trait: unknown;
  /** Seeds that friends have sent, checked by `Gifts.restore` before they are used. */
  gifts: unknown;
  /** The young grazer: how much it trusts the player, how often they have come back to it (null: nobody has counted yet), and the flowers in its moss, checked by `recallWorn` before they are used. And how far it has grown up, with everything that comes of it, checked by `recallChildhood`. */
  young: { trust: number; visits: number | null; worn: unknown; grown: unknown };
  /** Names of the places that the player has found. */
  found: string[];
  /** Names of the hidden places that it has shown to the player. */
  shown: string[];
  /** The melody that the crystals of the cave remember, checked by `recallTune` before it is used. */
  tune: unknown;
  /** Which pieces of the song of the forest the player has heard and sung, checked by `ForestSong.restore` before it is used. */
  song: unknown;
  /** The day of the calendar with which the next visit begins, the rare ones, the weather and the seasons that the player has seen, and by how many seasons they have turned the year ahead. */
  days: { next: number; seen: string[]; turned: number };
  /** Names of the carved stones whose picture the player has seen, checked by `CarvedStones.restore`, and whether the stones of the way up to the rim have come down. */
  carved: { seen: string[]; way: boolean };
  /** The player's own lamp: whether they have it, whether they hold it, and its colour, checked by `HandLamp.restore`. And the old lamps that burn, each with its colour, checked by `Lamps.restore`. */
  lamps: { own: boolean; out: boolean; colour: unknown; lit: unknown };
  /** They have a parasol leaf of their own. */
  leaf: boolean;
  /** The leaf that they grow from a seed until then, checked by `recallSprout` before it is used. */
  sprout: unknown;
  /** Names of the floating rocks whose secret they know, checked by `SkyRocks.restore`. */
  rocks: string[];
  /** Names of the groups of ripple lilies that they have woken, checked by `RippleLilies.restore`. */
  lilies: string[];
  /** The seasons in which they have woken the tree of the year, checked by `YearTree.restore`. */
  year: string[];
  /** The dreams from which they have kept something, and what of the day will find its way into the next one, checked by `Dreams.restore`. */
  dreams: unknown;
  /** How often they have heard their garden play, checked by `GardenSong.restore`. */
  music: unknown;
  /** The notes of the singing rocks at the edge of the Windmoor, and how often all of them have played, checked by `recallPipes` before they are used. */
  pipes: unknown;
  /** What the light of the first day has shown them, checked by `recallDay` before it is used. Forests from before there was one have null, and do without it. */
  first: unknown;
}

const nothing = (): Kept => ({ at: Date.now(), sown: [], guests: null, seed: null, trait: null, gifts: null, young: { trust: 0, visits: null, worn: null, grown: null }, found: [], shown: [], tune: null, song: null, days: { next: 0, seen: [], turned: 0 }, carved: { seen: [], way: false }, lamps: { own: false, out: false, colour: null, lit: null }, leaf: false, sprout: null, rocks: [], lilies: [], year: [], dreams: null, music: 0, pipes: null, first: newDay() });

/** `off`: neither reads nor writes anything, for tests and measurements. */
export class Keepsake {
  readonly first: Kept;
  /** While the guide walks, what happens is not the player's doing, and nothing of it is kept. */
  paused = false;
  /** The same forest has been opened in another tab, which keeps it from now on. */
  onAway: () => void = () => {};
  private readonly off: boolean;
  private readonly now: () => Kept;
  private since = 0;
  private lost = false;

  constructor(off: boolean, now: () => Kept) {
    this.off = off;
    this.now = now;
    this.first = off ? nothing() : read();
    if (off) return;
    addEventListener('storage', (e) => { if (e.key === OPEN) this.yield(); });
    // Phones and laptops close a page without another word, so write as soon as it is out of sight.
    addEventListener('pagehide', () => this.write());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.write(); });
  }

  /** The forest belongs to the tab that has opened it last. Two of them would undo what the other one has kept. */
  private get mine(): boolean {
    try { const open = localStorage.getItem(OPEN); return open === null || open === TOKEN; } catch { return true; }
  }

  private yield(): void {
    if (this.lost || this.mine) return;
    // The other tab is still loading, and reads what is written now. Someone who has slept through that has nothing to add.
    const since = Date.now() - Number(localStorage.getItem(OPEN)?.split(' ')[0]);
    if (since >= 0 && since < HANDOVER) this.save();
    this.lost = true;
    this.onAway();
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
    if (this.off) return;
    if (!this.lost && !this.mine) this.yield();
    if (!this.lost) this.save();
  }

  private save(): void {
    if (this.paused) return;
    try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, ...this.now() })); } catch { /* private mode, or no space left: it lasts until the page closes */ }
  }
}

const TOKEN = `${Date.now()} ${Math.random().toString(36).slice(2)}`;
/** Says to other tabs that the forest is open here now. Comes long before it is read, so that they can put away what they have. */
export const claimForest = (): void => { try { localStorage.setItem(OPEN, TOKEN); } catch { /* nothing is kept, so there is nothing to share */ } };

const read = (): Kept => {
  const empty = nothing();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Partial<Kept> & { v?: number }) | null;
    if (!s || s.v !== VERSION) return empty;
    const trust = Number(s.young?.trust), visits = s.young?.visits, next = Number(s.days?.next), strings = (v: unknown) => (Array.isArray(v) ? v.filter((f): f is string => typeof f === 'string').slice(0, 50) : []);
    return {
      at: Number.isFinite(s.at) ? Math.min(Number(s.at), empty.at) : empty.at, sown: s.sown, guests: s.guests, seed: typeof s.seed === 'string' ? s.seed : null, trait: s.trait, gifts: s.gifts,
      young: { trust: Number.isFinite(trust) ? Math.min(1, Math.max(0, trust)) : 0, visits: Number.isInteger(visits) && visits! >= 0 ? Math.min(visits!, 1e4) : null, worn: s.young?.worn, grown: s.young?.grown }, found: strings(s.found), shown: strings(s.shown), tune: s.tune, song: s.song,
      days: { next: Number.isInteger(next) && next >= 0 && next < 1e6 ? next : 0, seen: strings(s.days?.seen), turned: [1, 2, 3].includes(Number(s.days?.turned)) ? Number(s.days?.turned) : 0 },
      carved: { seen: strings(s.carved?.seen), way: s.carved?.way === true },
      lamps: { own: s.lamps?.own === true, out: s.lamps?.out === true, colour: s.lamps?.colour, lit: s.lamps?.lit },
      leaf: s.leaf === true, sprout: s.sprout, rocks: strings(s.rocks), lilies: strings(s.lilies), year: strings(s.year), dreams: s.dreams, music: s.music, pipes: s.pipes ?? null, first: s.first ?? null,
    };
  } catch { return empty; }
};
