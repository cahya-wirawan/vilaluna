// The hollow rocks at the edge of the Windmoor: where they stand, how wind and sand have shaped them, and what stands in the way of people.
// Pure functions, shared by the bake, the game and the tests.
import { CONFIG } from '../config.ts';

const P = CONFIG.pipes;
type V3 = [number, number, number];
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface PipeSpot { x: number; y: number; z: number; /** Which way its hollows look, in radians. */ yaw: number; high: number; /** Where it sings and glows: the middle of its largest hollow. */ mouth: { x: number; y: number; z: number } }
/** A piece of rock between two points, thicker or thinner at each end. */
export interface Limb { a: V3; b: V3; ra: number; rb: number }

/** How deep they reach into the ground, in metres. */
const SUNK = 0.55, STEPS = 15;
/** How far open it is at a share of its height, 0 to 1. Between two hollows both of its sides meet. */
const openAt = (n: number, t: number): number => Math.abs(Math.sin(Math.PI * n * clamp((t - 0.13) / 0.78))) ** 0.75;

/** The two sides of a rock grow up next to each other, part around each hollow, and close above it. In metres from its foot, before it is turned. */
export const limbsOf = (i: number): Limb[] => {
  const { high, hollows, wide, thick, twist, lean } = P.rocks[i], all: Limb[] = [];
  for (const side of [-1, 1]) {
    let last: { p: V3; r: number } | null = null;
    for (let k = 0; k <= STEPS; k++) {
      const t = k / STEPS, open = openAt(hollows, t), own = side < 0 ? 1.16 : 0.9, half = (wide * open + 0.13) * lerp(1.08, 0.72, t) * (side < 0 ? 0.92 : 1.08), turn = twist * (t - 0.4);
      const bow = lean * t * t + 0.11 * Math.sin(t * 5.2 + i * 1.7), y = lerp(-SUNK, high - thick * 0.62, t);
      const p: V3 = [Math.cos(turn) * side * half + bow, y, Math.sin(turn) * side * half + 0.07 * Math.sin(t * 7 + i * 2.3 + side)];
      const r = thick * own * lerp(1.16, 0.78, t) * (1 - 0.3 * open) + 0.3 * Math.exp(-t * 7);
      if (last) all.push({ a: last.p, b: p, ra: last.r, rb: r });
      last = { p, r };
    }
  }
  return all;
};

/** The middle of each hollow, from below, in the same way: where it is, its half width and its half height. */
export const hollowsOf = (i: number): { at: V3; wide: number; tall: number }[] => {
  const { high, hollows, wide, thick, lean } = P.rocks[i];
  return Array.from({ length: hollows }, (_, k) => {
    const t = 0.13 + (0.78 * (k + 0.5)) / hollows;
    return { at: [lean * t * t + 0.11 * Math.sin(t * 5.2 + i * 1.7), lerp(-SUNK, high - thick * 0.62, t), 0] as V3, wide: wide * lerp(1.08, 0.72, t), tall: (0.39 * (high + SUNK)) / hollows };
  });
};

export const pipeSpots = (ground: (x: number, z: number) => number): PipeSpot[] => P.rocks.map(({ x, z, yawDeg, high }, i) => {
  const yaw = (yawDeg * Math.PI) / 180, y = Math.min(...[0, 1, 2, 3, 4, 5].map((k) => ground(x + 0.7 * Math.cos(k * 1.047), z + 0.7 * Math.sin(k * 1.047)))) + 0.06;
  const [mx, my, mz] = hollowsOf(i).reduce((a, b) => (b.wide * b.tall > a.wide * a.tall ? b : a)).at, c = Math.cos(yaw), s = Math.sin(yaw);
  return { x, y, z, yaw, high, mouth: { x: x + mx * c + mz * s, y: y + my, z: z + mz * c - mx * s } };
});

/** What people bump into, as capsules: both ends and a radius. */
export const pipeBodies = (spots: readonly PipeSpot[]): [ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number][] => spots.flatMap((s, i) => {
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), put = ([x, y, z]: V3): V3 => [s.x + x * c + z * n, s.y + y, s.z + z * c - x * n], limbs = limbsOf(i);
  return limbs.flatMap((l, k): [number, number, number, number, number, number, number][] => (k % 2 === 0 && l.a[1] < 2.9 ? [[...put(l.a), ...put(limbs[k + 1] && k % STEPS !== STEPS - 1 ? limbs[k + 1].b : l.b), ((l.ra + l.rb) / 2) * 0.94]] : []));
});
/** Where animals and plants keep away. */
export const pipeRoom = (spots: readonly PipeSpot[]): { x: number; z: number; r: number }[] => spots.map(({ x, z }, i) => ({ x, z, r: P.rocks[i].wide + P.rocks[i].thick * 1.3 }));
