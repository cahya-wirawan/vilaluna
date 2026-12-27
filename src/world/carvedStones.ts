// The carved stones: where they stand, what shape they have, and when they show their picture. No browser code, so
// tools/test-carvings.ts can run it.
import { CONFIG } from '../config.ts';
import type { Visitor } from '../wildlife/calm.ts';
import { CARVED, isCarving, type CarvingName } from './carvings.ts';
import { caveFloor } from './caveShape.ts';
import { deepAlong } from './deepShape.ts';
import { noise3, random } from './noise.ts';
import { stoneBodies, stoneSpots } from './stoneCircle.ts';
import type { Physics } from './physics.ts';

const C = CONFIG.carved;
type Place = { x: number; y: number; z: number };

export interface CarvedSpot extends Place { name: CarvingName; yaw: number; wide: number; thick: number; high: number; lean: number; roll: number; skew: number; side: number; mid: number }
export interface CarvedStone extends CarvedSpot {
  /** How much of the picture shows, 0..1. */
  shown: number;
  /** For the one that waits for a voice: how far the light has drawn the picture, 0..1. */
  drawn: number;
  /** Seconds since somebody has hummed to it. */
  hummed: number;
  /** What it has gathered of the thing that it waits for, 0..1. */
  gathered: number;
  /** Seconds in which somebody has looked at it. */
  looked: number;
}

/** Where most of them stand under the sky, one is in the cave, one below the ponds of the fen, and the last one high on the rim. */
export type Setting = 'land' | 'cave' | 'deep' | 'rim';
export const SETTINGS: Readonly<Record<CarvingName, Setting>> = { mist: 'land', rain: 'land', song: 'land', arrival: 'land', tree: 'cave', deep: 'deep', farewell: 'rim' };

/** `ground`: the height of the land. */
export const carvedSpots = (ground: (x: number, z: number) => number): CarvedSpot[] =>
  CARVED.map((name) => {
    const { x, z, yawDeg, ...size } = C.at[name], where = SETTINGS[name], y = where === 'cave' ? caveFloor(x, z) : where === 'deep' ? deepAlong(x, C.water, z, -1) : where === 'rim' ? CONFIG.rim.level : ground(x, z);
    return { name, x, y, z, yaw: (yawDeg * Math.PI) / 180, ...size };
  });

/** Metres from a stone to somebody, seen from above. */
const off = (s: { x: number; z: number }, at: { x: number; z: number }): number => Math.hypot(s.x - at.x, s.z - at.z);
const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Corners around a stone, and rings from the middle of its picture over the edge to the middle of its back. */
export const AROUND = 46, RINGS = 20;
/** The ring where the picture ends, and the one at the edge. */
const FACE = 9, EDGE = 13;

export interface StonePoint { at: [number, number, number]; /** Place in the picture: 0..1 from the left, and from the top. */ u: number; v: number; /** 1 where the picture is, 0 at the edge and on the back. */ face: number }

/** The surface of one stone, ring by ring. */
export const stonePoints = (s: CarvedSpot, index: number): StonePoint[] => {
  const rnd = random(CONFIG.world.seed + 31 * index + 5), seed = index * 9.7, up = (s.high - C.sunk) / 2, half = (s.high + C.sunk) / 2, p = 2.7, c = Math.cos(s.yaw), n = Math.sin(s.yaw), cl = Math.cos(s.lean), sl = Math.sin(s.lean), cr = Math.cos(s.roll), sr = Math.sin(s.roll);
  // Flat breaks around the edge, as in rock that has split. The one across a shoulder takes the most, and none is at the foot.
  const breaks = Array.from({ length: 11 }, (_, i) => { const a = i ? ((i + rnd() * 0.9) / 10) * Math.PI * 2 : Math.PI / 2 + Math.sign(s.skew) * 0.75, tilt = (rnd() - 0.5) * 1.5, l = Math.hypot(1, tilt); return { x: Math.cos(a) / l, y: Math.sin(a) / l, z: tilt / l, k: (i ? 0.9 + rnd() * 0.13 : 0.84) + (Math.sin(a) < -0.25 ? 0.3 : 0) }; });
  const out: StonePoint[] = [];
  for (let r = 0; r <= RINGS; r++) for (let k = 0; k <= AROUND; k++) {
    const a = ((k % AROUND) / AROUND) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), reach = 1 / (Math.abs(ca) ** p + Math.abs(sa) ** p) ** (1 / p) * (1.02 + 0.16 * noise3(ca * 1.3 + seed, sa * 1.3, 3.1) + 0.05 * noise3(ca * 4 + seed, sa * 4, 7.7));
    const front = r <= FACE, over = r <= EDGE ? clamp((r - FACE) / (EDGE - FACE)) : 1, back = clamp((r - EDGE) / (RINGS - EDGE));
    const wide = front ? (r / FACE) * 0.87 : r <= EDGE ? 0.87 + 0.13 * Math.sin((over * Math.PI) / 2) : Math.cos((back * Math.PI) / 2) ** 0.7;
    const deep = front ? 1 : r <= EDGE ? 0.25 + 0.75 * Math.cos((over * Math.PI) / 2) : 0.25 - 1.25 * Math.sin((back * Math.PI) / 2);
    let x = ca * reach * wide * s.wide, y = sa * reach * wide * half, z = deep * s.thick;
    // The top leans over to one side, and the foot is broader.
    x = x * (1 - 0.13 * (y / half)) + s.skew * 0.5 * Math.max(0, y / half) ** 2 * s.wide * 0.6;
    const rough = front ? 0.12 + 0.88 * smooth(0.62, 0.87, wide) : 1;
    const bump = (0.13 * noise3(x * 1.1 + seed, y * 1.1, z * 1.4) + 0.045 * noise3(x * 3.1, y * 3.1 + seed, z * 3.1) + 0.014 * noise3(x * 8, y * 8, z * 8 + seed)) * rough, l = Math.hypot(ca * wide, sa * wide, deep) || 1;
    x += (ca * wide * bump) / l; y += (sa * wide * bump) / l; z += (deep * bump) / l;
    for (const b of breaks) { const d = (x / s.wide) * b.x + (y / half) * b.y + (z / s.thick) * b.z * 0.3 - b.k; if (d > 0) { x -= b.x * d * s.wide * 0.9; y -= b.y * d * half * 0.9; z -= b.z * d * s.thick * 0.3; } }
    // It leans back, away from whoever looks at the picture, and a little to the side.
    const h = y + up, lx = x * cr - (h - s.mid) * sr, hr = x * sr + (h - s.mid) * cr + s.mid, ly = hr * cl + z * sl, lz = z * cl - hr * sl;
    out.push({ at: [s.x + lx * c + lz * n, s.y + ly, s.z + lz * c - lx * n], u: 0.5 + x / s.side, v: 0.5 - (h - s.mid) / s.side, face: front ? 1 - smooth(0.76, 0.87, wide) : 0 });
  }
  return out;
};

/** Smaller pieces that lie around its foot: where, how large, and how flat. Sideways and forward from the middle of the stone. */
export const chips = (s: CarvedSpot, index: number): { x: number; z: number; r: number; flat: number }[] => {
  const rnd = random(CONFIG.world.seed + 17 * index + 3), side = Math.sign(s.skew) || 1;
  return ([[-1.02, 0.25, 0.44], [1.08, -0.1, 0.36], [-0.72, 0.95, 0.2], [0.86, 0.8, 0.24], [0.3, 1.25, 0.12]] as const).map(([x, z, r]) => ({ x: (x + (rnd() - 0.5) * 0.14) * s.wide * side, z: z * s.thick + 0.12, r: r * (0.85 + 0.4 * rnd()), flat: 0.62 + 0.25 * rnd() }));
};

export const addCarved = (physics: Physics, spots: readonly CarvedSpot[]): void => spots.forEach((s, i) => physics.addConvex(new Float32Array(stonePoints(s, i).filter((_, k) => k % 3 === 0).flatMap((p) => p.at))));

/** Circles that animals walk around, and where nothing should be planted. */
export const carvedBodies = (spots: readonly CarvedSpot[]): { x: number; z: number; r: number }[] => spots.flatMap((s) => [-0.62, 0, 0.62].map((k) => ({ x: s.x + Math.cos(s.yaw) * s.wide * k, z: s.z - Math.sin(s.yaw) * s.wide * k, r: s.thick + 0.16 })));

/** Everything that stands upright on the land and is made of stone, besides boulders: the circle on the Windmoor and the carved ones. */
export const standing = (ground: (x: number, z: number) => number): { x: number; z: number; r: number }[] => [...stoneBodies(stoneSpots(ground)), ...carvedBodies(carvedSpots(ground).filter((s) => SETTINGS[s.name] === 'land'))];

/** What the stones wait for. All but the hour are 0..1. */
export interface Moment { wet: number; mist: number; rain: number; hour: number; night: number }

/** Where somebody has to be to see it. */
const LEVEL = { land: 'land', cave: 'below', deep: 'below', rim: 'aloft' } as const;

export class CarvedStones {
  readonly all: readonly CarvedStone[];
  /** Those that somebody has seen, by name. */
  readonly known = new Set<CarvingName>();
  /** A picture begins to show. */
  onShow: (stone: CarvedStone) => void = () => {};
  /** Somebody sees one for the first time. */
  onSeen: (stone: CarvedStone) => void = () => {};
  /** Somebody has waited for a falling star for long enough. */
  onWish: () => void = () => {};
  /** Somebody else shows the canyon around. What is seen meanwhile doesn't count. */
  lent = false;
  private waited = 0;
  private rest = 0;

  constructor(spots: readonly CarvedSpot[]) {
    this.all = spots.map((s) => ({ ...s, shown: 0, drawn: 0, hummed: Infinity, gathered: 0, looked: 0 }));
  }

  /** Those that are not the last one, and that somebody has yet to see. */
  get left(): number { return this.all.filter((s) => s.name !== 'farewell' && !this.known.has(s.name)).length; }
  get whole(): boolean { return this.known.size === this.all.length; }

  /** Names that were kept. */
  restore(names: readonly unknown[]): void {
    this.known.clear();
    for (const n of names) if (isCarving(n)) this.known.add(n);
    for (const s of this.all) s.looked = 0;
  }

  of(name: CarvingName): CarvedStone { return this.all.find((s) => s.name === name)!; }

  /** Somebody hums. */
  hear(at: Visitor): void {
    const s = this.of('song'), { draws, stays, within } = C.hum;
    if (at.level !== 'land' || Math.hypot(s.x - at.x, s.z - at.z) > within) return;
    // What is drawn already stays for longer.
    if (s.hummed < draws + stays) { s.hummed = Math.min(s.hummed, draws); return; }
    if (s.shown > 0.02) return;
    s.hummed = 0;
    this.onShow(s);
  }

  /** A star falls. */
  struck(): void { this.of('arrival').gathered = 1; }

  /** A crystal in the cave sings, 0..1. */
  sung(strength: number): void {
    const s = this.of('tree');
    s.gathered = Math.min(1, s.gathered + C.crystals.each * strength);
  }

  /** How much of a picture there should be. */
  private goal(s: CarvedStone, now: Moment): number {
    const { evening, crystals } = C;
    switch (s.name) {
      case 'rain': return smooth(C.wet[0], C.wet[1], now.wet);
      case 'mist': return smooth(C.mist[0], C.mist[1], now.mist);
      case 'song': return s.hummed < C.hum.draws + C.hum.stays ? 1 : 0;
      case 'arrival': return s.gathered > 0 ? 1 : 0;
      case 'tree': return smooth(crystals.shows[0], crystals.shows[1], s.gathered);
      case 'deep': return smooth(0.06, 0.95, s.gathered);
      case 'farewell': return smooth(evening.comes[0], evening.comes[1], now.hour) * (1 - smooth(evening.goes[0], evening.goes[1], now.hour)) * (1 - smooth(0.2, 0.6, now.rain));
    }
  }

  /** What some of them gather, and lose again. */
  private gather(dt: number, visitor: Visitor, now: Moment): void {
    const { star, crystals, still } = C, sky = this.of('arrival'), tree = this.of('tree'), deep = this.of('deep');
    sky.gathered = Math.max(0, sky.gathered - dt / star.stays);
    tree.gathered = Math.max(0, tree.gathered - dt / crystals.leaks);
    const calm = visitor.sitting && visitor.level === 'below' && off(deep, visitor) < still.within;
    deep.gathered = calm ? Math.min(1, deep.gathered + dt / still.gathers) : Math.max(0, deep.gathered - dt / still.scatters);
    // Nobody has to wait for a night on which stars fall by themselves.
    this.rest = Math.max(0, this.rest - dt);
    if (sky.gathered > 0 || this.rest > 0 || now.night < 0.7 || now.rain > 0.2 || visitor.level !== 'land' || off(sky, visitor) > star.wish.within) { this.waited = 0; return; }
    if ((this.waited += dt) < star.wish.after) return;
    this.waited = 0;
    this.rest = star.wish.rest;
    this.onWish();
  }

  /** `yaw`: where the visitor looks. */
  update(dt: number, visitor: Visitor, now: Moment): void {
    const { within, ahead, seconds } = C.seen;
    this.gather(dt, visitor, now);
    for (const s of this.all) {
      const goal = this.goal(s, now), was = s.shown;
      s.hummed += dt;
      s.shown = goal > s.shown ? Math.min(goal, s.shown + dt / (s.name === 'song' ? 0.8 : s.name === 'arrival' ? C.star.flashes : C.comes)) : Math.max(goal, s.shown - dt / C.goes);
      if (s.name === 'song') s.drawn = s.shown > 0 ? clamp(s.hummed / C.hum.draws) : 0;
      else if (was <= 0.05 && s.shown > 0.05) this.onShow(s);
      if (this.lent || this.known.has(s.name)) continue;
      const dx = s.x - visitor.x, dz = s.z - visitor.z, d = Math.hypot(dx, dz), before = -(dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) > 0.4;
      const looks = visitor.level === LEVEL[SETTINGS[s.name]] && Math.abs(s.y - visitor.y) < 4 && d < within && before && (dx * -Math.sin(visitor.yaw) + dz * -Math.cos(visitor.yaw)) / (d || 1) > ahead;
      s.looked = looks && s.shown > 0.75 && (s.name !== 'song' || s.drawn > 0.8) ? s.looked + dt : 0;
      if (s.looked < seconds) continue;
      this.known.add(s.name);
      this.onSeen(s);
    }
  }
}
