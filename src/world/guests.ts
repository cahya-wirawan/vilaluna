// Who comes to live where the player has planted something. First there is only a trace, later a visitor, and one day a nest.
// Nothing changes before anyone's eyes, and nothing goes on before the player has found what was there last. No graphics in
// here: the animals themselves are in wildlife/company.ts.
import { CONFIG } from '../config.ts';

const G = CONFIG.guests;
export type Guest = keyof typeof G.needs;
export const GUESTS = Object.keys(G.needs) as readonly Guest[];
/** 0: nobody has noticed yet. 1: somebody has left a trace. 2: they come to visit. 3: they live here, and have a nest. */
export type Stage = 0 | 1 | 2 | 3;
type Place = { x: number; y: number; z: number };

/** Something that the player has planted. `share`: how much of its full size it has. */
export interface Standing extends Place { species: string; share: number; height: number; aloft: boolean }
/** Where a guest is at home. `aloft`: on the floating rock. */
export interface Home extends Place { aloft: boolean }
export interface Stay {
  stage: Stage;
  /** Seconds since the player has found what there is, or before the first trace: since a guest would like it here. */
  since: number;
  /** The player has seen what there is now. */
  met: boolean;
  home: Home | null;
}

/** What the places around the plants are like. */
export interface Terrain {
  /** Height of the ground at a place, on its level. */
  ground(at: Place): number;
  /** Whether water stands there. */
  wet(at: Place): boolean;
  /** Metres to the nearest plant, trunk or stone. */
  room(at: Place): number;
}
/** Where the player stands and looks. */
export interface Viewer extends Place { ahead: Place }

const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const around = (at: Place, r: number, n: number, turn = 0): Place[] => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return { x: at.x + Math.sin(a) * r, y: at.y, z: at.z + Math.cos(a) * r }; });

/** How well a guest would like it around one of the plants: 0 not at all, else the more the better. */
const charm = (guest: Guest, at: Standing, plants: readonly Standing[], land: Terrain): number => {
  const { of, count, within, water } = G.needs[guest] as { of: readonly string[] | null; count: number; within: number; water: number };
  const likes = (p: Standing) => p.share >= G.grown && (!of || of.includes(p.species));
  if (!likes(at)) return 0;
  const near = plants.filter((p) => likes(p) && p.aloft === at.aloft && Math.abs(p.y - at.y) < 3 && apart(p, at) <= within), n = of ? near.length : new Set(near.map((p) => p.species)).size;
  if (n < count || (water && ![0.35, 0.7, 1].some((k) => around(at, water * k, 12).some((p) => land.wet(p))))) return 0;
  // Close together is better than far apart.
  return n + 1 - near.reduce((sum, p) => sum + apart(p, at), 0) / (near.length * within);
};

/** A place for a nest beside a plant: level, dry, and not in the middle of something else. Null if there is none. */
const beside = (at: Standing, land: Terrain): Home | null => {
  let best: Home | null = null, most = -Infinity;
  for (const r of [0.55, 0.75, 1, 1.3]) for (const p of around(at, r, 12, r * 5)) {
    const y = land.ground(p), rim = around({ ...p, y }, 0.25, 4), tilt = Math.max(...rim.map((q) => Math.abs(land.ground(q) - y)));
    if (Math.abs(y - at.y) > 0.6 || tilt > 0.25 || [p, ...rim].some((q) => land.wet({ ...q, y }))) continue;
    const worth = Math.min(land.room({ ...p, y }), 0.6) * 3 - tilt * 6 - r * 0.6;
    if (worth > most) { most = worth; best = { x: p.x, y, z: p.z, aloft: at.aloft }; }
  }
  return best;
};

/** Where a guest would settle among these plants, or null if it would not. */
export const homeFor = (guest: Guest, plants: readonly Standing[], land: Terrain): Home | null => {
  // Moths live around the flower itself. Everyone else lives on the ground beside it, if there is room.
  for (const { p } of plants.map((p) => ({ p, c: charm(guest, p, plants, land) })).filter(({ c }) => c > 0).sort((a, b) => b.c - a.c)) {
    const home = guest === 'moths' ? { x: p.x, y: p.y, z: p.z, aloft: p.aloft } : beside(p, land);
    if (home) return home;
  }
  return null;
};

/** Whether a guest still likes it where it is. */
const content = (guest: Guest, home: Home, plants: readonly Standing[], land: Terrain): boolean =>
  plants.some((p) => p.aloft === home.aloft && apart(p, home) < (guest === 'moths' ? 0.1 : 2.2) && charm(guest, p, plants, land) > 0);

const nobody = (): Stay => ({ stage: 0, since: 0, met: true, home: null });
const MINUTES: readonly number[] = [G.minutes.trace, G.minutes.visit, G.minutes.nest];

export class Guests {
  readonly all: Readonly<Record<Guest, Stay>>;
  /** Somebody comes, stays, moves or leaves. Never while the player looks. */
  onChange: (guest: Guest, stay: Stay) => void = () => {};
  /** The player finds a trace, sees a visitor, or discovers a nest. */
  onMeet: (guest: Guest, stage: Stage) => void = () => {};
  /** Where a visitor is right now. Without an answer: at home. */
  find: (guest: Guest) => Place | null = () => null;
  private readonly land: Terrain;
  private readonly plants: () => readonly Standing[];
  private wait = 0;
  private waited = 0;
  /** Seconds since each of them has stopped liking it, and seconds that the player has been looking at it. */
  private readonly uneasy: Record<Guest, number>;
  private readonly looked: Record<Guest, number>;

  constructor(land: Terrain, plants: () => readonly Standing[]) {
    const each = <T>(make: () => T) => Object.fromEntries(GUESTS.map((g) => [g, make()])) as Record<Guest, T>;
    this.land = land;
    this.plants = plants;
    this.all = each(nobody);
    this.uneasy = each(() => 0);
    this.looked = each(() => 0);
  }

  /** What to remember until the next visit. */
  get kept(): Record<string, Stay> {
    const cm = (v: number) => Math.round(v * 100) / 100;
    return Object.fromEntries(GUESTS.map((g) => { const { stage, since, met, home } = this.all[g]; return [g, { stage, since: Math.round(since), met, home: home && { x: cm(home.x), y: cm(home.y), z: cm(home.z), aloft: home.aloft } }]; }));
  }

  /** Those who come to visit or live here. */
  get here(): Guest[] { return GUESTS.filter((g) => this.all[g].stage > 1); }

  /** Takes over what an earlier visit has left, and lets `away` seconds pass. Returns who has something new to show. */
  restore(kept: unknown, away = 0): Guest[] {
    const list = (kept && typeof kept === 'object' ? kept : {}) as Record<string, Partial<Stay> | undefined>, number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), since = number(away) ? Math.max(0, away) : 0;
    for (const g of GUESTS) {
      const s = list[g], h = s?.home, home = h && number(h.x) && number(h.y) && number(h.z) ? { x: h.x, y: h.y, z: h.z, aloft: h.aloft === true } : null, stage = s && [1, 2, 3].includes(s.stage as number) && home ? s.stage as Stage : 0, met = stage === 0 || s?.met === true;
      Object.assign(this.all[g], { stage, met, home: stage ? home : null, since: (s && number(s.since) ? Math.max(0, s.since) : 0) + (met ? since : 0) });
      this.uneasy[g] = G.patience; // whoever has lost their plants does not wait any longer
      this.looked[g] = 0;
    }
    const before = GUESTS.map((g) => this.all[g].stage);
    this.settle(0, null);
    for (const g of GUESTS) this.onChange(g, this.all[g]);
    return GUESTS.filter((g, i) => this.all[g].stage > before[i]);
  }

  /** `seconds`: how much time passes for the guests. More than `dt` while the player turns the time ahead. */
  update(dt: number, seconds: number, viewer: Viewer): void {
    this.waited += seconds;
    if ((this.wait -= dt) > 0) return;
    this.wait = G.every;
    this.settle(this.waited, viewer);
    this.waited = 0;
    for (const g of GUESTS) this.meet(g, viewer);
  }

  private settle(seconds: number, viewer: Viewer | null): void {
    const plants = this.plants(), { land } = this;
    for (const g of GUESTS) {
      const s = this.all[g];
      if (s.met) s.since += seconds;
      if (s.home && s.stage && (content(g, s.home, plants, land) ? !(this.uneasy[g] = 0) : (this.uneasy[g] += seconds) < G.patience)) {
        if (s.stage < 3 && s.met && s.since >= MINUTES[s.stage] * 60 && !this.sees(viewer, s.home, g)) this.go(g, (s.stage + 1) as Stage, s.home);
        continue;
      }
      // Nobody lives here yet, or what they liked is gone.
      if (s.stage && this.sees(viewer, s.home!, g)) continue;
      const home = homeFor(g, plants, land);
      if (s.stage && home && this.sees(viewer, home, g)) continue;
      if (s.stage && home) this.go(g, Math.min(2, s.stage) as Stage, home, s.met);
      else if (s.stage) this.go(g, 0, null, true);
      else if (!home) s.since = viewer ? Math.max(0, s.since - seconds * 2) : 0;
      else if (s.since >= MINUTES[0] * 60 && !this.sees(viewer, home, g)) this.go(g, 1, home);
    }
  }

  private go(guest: Guest, stage: Stage, home: Home | null, met = false): void {
    Object.assign(this.all[guest], { stage, home, met, since: 0 });
    this.uneasy[guest] = this.looked[guest] = 0;
    this.onChange(guest, this.all[guest]);
  }

  /** Whether the player would notice if something changed there. */
  private sees(viewer: Viewer | null, home: Home, guest: Guest): boolean {
    if (!viewer) return false;
    const look = (at: Place | null) => { const d = at ? Math.hypot(at.x - viewer.x, at.y - viewer.y, at.z - viewer.z) : Infinity; return d < G.close || (d < G.sight && facing(viewer, at!, d) > G.aside); };
    return look(home) || (this.all[guest].stage > 1 && look(this.find(guest)));
  }

  /** The player finds what there is once they have it in view for a moment. */
  private meet(guest: Guest, viewer: Viewer): void {
    const s = this.all[guest];
    if (s.met || !s.stage || !s.home) return;
    const at = (s.stage === 2 && this.find(guest)) || s.home, d = Math.hypot(at.x - viewer.x, at.y - viewer.y, at.z - viewer.z), seen = d < G.meet[s.stage - 1] && facing(viewer, at, d) > (d < 2.5 ? 0.8 : 0.92);
    if ((this.looked[guest] = seen ? this.looked[guest] + G.every : 0) < G.look) return;
    s.met = true;
    s.since = 0;
    this.onMeet(guest, s.stage);
  }
}

const facing = (v: Viewer, at: Place, d: number): number => ((at.x - v.x) * v.ahead.x + (at.y - v.y) * v.ahead.y + (at.z - v.z) * v.ahead.z) / (d || 1);
