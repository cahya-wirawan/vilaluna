// The ledge high on the canyon wall, and the way up to it: where every stone of the way lies, what shape the ledge has, and
// what holds people there. No browser code, so tools/test-rim.ts can walk on it.
import { CONFIG } from '../config.ts';
import { noise2, noise3, random } from './noise.ts';
import type { Physics, Solid } from './physics.ts';

const R = CONFIG.rim, SEED = CONFIG.world.seed + 900;
type Place = { x: number; y: number; z: number };
type Ground = (x: number, z: number) => number;

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the ledge

/** How far the ledge reaches in a direction, as a share of half its size. */
const reach = (a: number): number => { const c = Math.cos(a), s = Math.sin(a), p = 2.6; return (1 / (Math.abs(c) ** p + Math.abs(s) ** p) ** (1 / p)) * (1 + 0.07 * noise2(c * 1.6 + 3, s * 1.6, SEED) + 0.035 * noise2(c * 5, s * 5, SEED + 1)); };
/** A place on the ledge: `k` is 0 in its middle and 1 at its edge. */
export const rimAt = (a: number, k: number): { x: number; z: number } => { const r = reach(a) * k; return { x: R.x + Math.cos(a) * R.halfX * r, z: R.z + Math.sin(a) * R.halfZ * r }; };
/** 0 in the middle of the ledge, 1 at its edge, and more beyond it. */
export const rimShare = (x: number, z: number): number => { const u = (x - R.x) / R.halfX, v = (z - R.z) / R.halfZ; return Math.hypot(u, v) / reach(Math.atan2(v, u)); };

/** The map of the land ends here. Whatever lies behind has the height of its last row, so the ledge must not change on its way back. */
const LAST = CONFIG.world.map.z + CONFIG.world.map.half - 0.5;
/** Height of the ground on the ledge. */
export const rimHeight = (x: number, z: number): number => { const d = Math.min(z, LAST); return R.level + 0.07 * noise2(x / 2.6, d / 2.6, SEED + 2) + 0.05 * noise2(x / 0.9, d / 0.9, SEED + 3); };

/** Writes the ledge into the map of the land, so that grass grows on it. `field`: four half floats for each point, see field.bin. */
export const raiseRim = (field: Uint16Array, half: (v: number) => number): void => {
  const n = CONFIG.forest.fieldSize, M = CONFIG.world.map, cell = (M.half * 2) / n, { x: sx, z: sz } = CONFIG.carved.at.farewell;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = M.x - M.half + (i + 0.5) * cell, z = M.z - M.half + (j + 0.5) * cell;
    if (Math.abs(x - R.x) > R.halfX * 1.3 || Math.abs(z - R.z) > R.halfZ * 1.3) continue;
    const k = rimShare(x, z);
    if (k > 1.02) continue;
    // Somebody has stood before the stone for a long time, and where the way ends.
    const trodden = Math.max(smooth(2.5, 1.1, Math.hypot(x - sx, Math.max(0, sz - 3.4 - z))), smooth(1.5, 0.8, Math.hypot(x - R.way.at(-1)![0], Math.max(0, z - R.way.at(-1)![1] - 1.4))) * 0.8);
    field.set([half(rimHeight(x, z)), half(0.92 * smooth(1, 0.84, k) * (1 - 0.95 * trodden)), half(0.5), half(0)], (j * n + i) * 4);
  }
};

export const RIM_AROUND = 48, RIM_TOP = 9, RIM_BELOW = 9;
/** Corners along the sheet of rock behind the ledge, and rows from its foot to where it is lost in the wall. */
const SHEET = 36, SHEET_UP = 14;
/** The rock of the ledge, ring by ring: from the middle of its ground over the edge, and below it into the wall. `sky`: how much of it gets there. */
export const rimShape = (): { position: number[]; colour: number[]; index: number[] } => {
  const position: number[] = [], colour: number[] = [], index: number[] = [], rows = RIM_TOP + RIM_BELOW;
  for (let r = 0; r <= rows; r++) for (let i = 0; i <= RIM_AROUND; i++) {
    const a = ((i % RIM_AROUND) / RIM_AROUND) * Math.PI * 2, top = r <= RIM_TOP, k = top ? r / RIM_TOP : 1, back = smooth(-0.35, 0.75, Math.sin(a));
    if (top) {
      const { x, z } = rimAt(a, k * (k > 0.98 ? 1 : 0.985)), edge = smooth(0.86, 1, k);
      position.push(x, rimHeight(x, z) - 0.16 * edge * edge, z);
      colour.push(1 - 0.35 * back, 0, 0.35, 0.1);
      continue;
    }
    // Below the edge the rock goes back to the wall, in layers. In front it is thin, at the back it is as thick as the wall.
    const t = (r - RIM_TOP) / RIM_BELOW, edge = rimAt(a, 1), deep = 8.5 * t ** 1.25, layer = noise2(deep * 1.1 + 4, a * 0.6, SEED + 5) * 0.75, inward = t ** 1.5 * (0.84 + 0.1 * Math.sin(a)) - (t < 1 ? layer * 0.09 * (1 - t) : 0);
    const hx = R.x + (R.x - R.x) * inward, hz = R.z + R.halfZ * 0.62, x = edge.x + (hx - edge.x) * inward, z = edge.z + (hz - edge.z) * inward, bump = 0.55 * noise3(x / 1.7, deep / 1.2, z / 1.7, SEED + 6) * Math.min(1, t * 5) * (1 - t);
    position.push(x + Math.cos(a) * bump, R.level - 0.16 - deep, z + Math.sin(a) * bump);
    colour.push(0.75 - 0.5 * t, 0, 0.45, 0);
  }
  for (let r = 1; r <= rows; r++) for (let i = 1; i <= RIM_AROUND; i++) {
    const e = r * (RIM_AROUND + 1) + i, f = e - RIM_AROUND - 1;
    if (r > 1) index.push(f - 1, f, e - 1);
    if (r < rows) index.push(f, e, e - 1);
  }
  // The canyon wall was made to be seen from far away. Behind the ledge a sheet of finer rock stands before it, which leans back into it at its ends and further up.
  const base = position.length / 3, W = R.wall, [first, last] = [W[0][0], W.at(-1)![0]];
  for (let r = 0; r <= SHEET_UP; r++) for (let i = 0; i <= SHEET; i++) {
    const x = first + ((last - first) * i) / SHEET, k = Math.max(1, W.findIndex((p) => p[0] >= x)), [ax, az] = W[k - 1], [bx, bz] = W[k], t = r / SHEET_UP, h = 9 * t, end = smooth(1.6, 0, Math.min(x - first, last - x));
    const layers = 0.3 * noise2(h * 1.4 + 9, x * 0.3, SEED + 8), bump = 0.62 * noise3(x / 2.3, h / 1.8, 4, SEED + 9) + 0.2 * noise3(x / 0.8, h / 0.8, 7, SEED + 10);
    position.push(x, R.level - 0.4 + h, az + ((bz - az) * (x - ax)) / (bx - ax) - 0.55 + (layers + bump) * 0.6 + 2.4 * smooth(0.72, 1, t) + 1.6 * end);
    colour.push(0.5 + 0.35 * t, 0, 0.5, 0);
    if (r && i) { const e = base + r * (SHEET + 1) + i, f = e - SHEET - 1; index.push(f - 1, e - 1, f, f, e - 1, e); }
  }
  return { position, colour, index };
};

// ---------------------------------------------------------------- the way

const LENGTH = 0.25;
/** The middle of the way as many points, evenly spaced. */
const line = ((): [number, number][] => {
  const W = R.way, at = (i: number) => W[Math.min(W.length - 1, Math.max(0, i))], fine: [number, number][] = [];
  for (let i = 0; i + 1 < W.length; i++) for (let k = 0; k < 40; k++) {
    const t = k / 40, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], q = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
    fine.push([q(0), q(1)]);
  }
  fine.push(W.at(-1)!);
  const out: [number, number][] = [fine[0]];
  let left = LENGTH;
  for (let i = 1; i < fine.length; i++) {
    let [ax, az] = fine[i - 1];
    const [bx, bz] = fine[i];
    for (let d = Math.hypot(bx - ax, bz - az); d >= left; d = Math.hypot(bx - ax, bz - az)) { ax += ((bx - ax) / d) * left; az += ((bz - az) / d) * left; out.push([ax, az]); left = LENGTH; }
    left -= Math.hypot(bx - ax, bz - az);
  }
  return out;
})();

/** Where the way ends on the ledge: from here on it is level. */
const flatFrom = (() => { const i = line.findIndex(([x, z]) => rimShare(x, z) < 0.98); return i < 0 ? line.length - 1 : i; })();

/** Points along the way like those of the bridge of roots: x, height, z, and the direction to the right. */
export const rimWay = (ground: Ground): number[][] => {
  const [x0, z0] = line[0], from = ground(x0, z0) + 0.02;
  return line.map(([x, z], i) => {
    const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, up = Math.min(1, i / flatFrom);
    return [x, i >= flatFrom ? Math.max(R.level, rimHeight(x, z)) + 0.02 : from + (R.level + 0.02 - from) * up, z, -(bz - az) / l, (bx - ax) / l];
  });
};

/** One stone of the way. `y` is the height of its top. `up`, `aside`, `out`: from there to where it hovers before anybody needs it. */
export interface RimStep extends Place { yaw: number; wide: number; long: number; thick: number; /** Which of the four signs is cut into it. */ sign: number; up: number; aside: number; out: number }

export const rimSteps = (ground: Ground): RimStep[] => {
  const way = rimWay(ground), rnd = random(SEED + 7), rise = way[flatFrom][1] - way[0][1], n = Math.round(rise / R.rise);
  const steps = Array.from({ length: n }, (_, i): RimStep => {
    const [x, , z, sx, sz] = way[Math.round(((i + 0.5) / n) * flatFrom)], off = (rnd() - 0.5) * 0.16;
    return {
      x: x + sx * off, y: way[0][1] + (rise * (i + 0.62)) / n, z: z + sz * off, yaw: Math.atan2(-sz, sx) + (rnd() - 0.5) * 0.16, wide: (R.width / 2) * (0.98 + 0.16 * rnd()), long: ((flatFrom * LENGTH) / n / 2) * (0.96 + 0.12 * rnd()), thick: 0.2 + 0.12 * rnd(), sign: Math.floor(rnd() * 4),
      up: 0, aside: 0, out: 0,
    };
  });
  scatter(steps);
  return steps;
};

/** Finds a place in the air for each stone: near its own, and as far from the others as it can be, so that none sticks in another. */
const scatter = (steps: RimStep[]): void => {
  const A = R.asleep, rnd = random(SEED + 17), either = () => (rnd() - 0.5) * 2, taken: Place[] = [];
  steps.forEach((s, i) => {
    const up = A.up[0] + (A.up[1] - A.up[0]) * (i / (steps.length - 1));
    let most = -1, at = { x: 0, y: 0, z: 0 };
    for (let tries = 0; tries < 24; tries++) {
      const t = { x: s.x + either() * A.aside, y: s.y + up + either() * A.spread, z: s.z + either() * A.out - A.away }, room = Math.min(9, ...taken.map((q) => Math.hypot(q.x - t.x, (q.y - t.y) * 1.5, q.z - t.z)));
      if (room > most) { most = room; at = t; }
    }
    taken.push(at);
    s.up = at.y - s.y;
    s.aside = at.x - s.x;
    s.out = at.z - s.z;
  });
};

/** Which stone somebody stands on, or -1. */
export const stepUnder = (steps: readonly RimStep[], at: Place): number => {
  let best = -1, least = 1.1;
  steps.forEach((s, i) => { const d = Math.hypot(at.x - s.x, at.z - s.z); if (Math.abs(at.y - s.y) < 1 && d < least) { least = d; best = i; } });
  return best;
};

// ---------------------------------------------------------------- what holds people there

/** Somebody is on the ledge. */
export const onRim = ({ x, y, z }: Place): boolean => y > R.level - 0.8 && y < R.level + 4 && rimShare(x, z) < 1.02;
/** Somebody is on the way, or would be if it were there. */
export const onRimWay = (way: readonly number[][], { x, y, z }: Place): boolean => y > CONFIG.world.terraces[0].edge - 100 && way.some(([px, py, pz]) => Math.abs(y - py) < 1.2 && Math.hypot(x - px, z - pz) < 1.5);

/** Upper end of the invisible walls around the canyon at a place. Where the way crosses them they end below it. */
export const boundaryTop = (x: number, z: number): number => (z > 58 && Math.abs(x - R.x) < R.halfX + 5 ? R.level - 7 : 90);

/** The ledge is always there, though nobody can get to it. An invisible wall keeps people from falling, with a gap where the way arrives. */
export const addRim = (physics: Physics): void => {
  const { position, index } = rimShape(), N = 40, [ex, ez] = line[flatFrom];
  physics.addTerrain({ positions: new Float32Array(position), indices: new Uint32Array(index) });
  for (let i = 0; i < N; i++) {
    const a = rimAt((i / N) * Math.PI * 2, 0.95), b = rimAt(((i + 1) / N) * Math.PI * 2, 0.95);
    if (Math.hypot((a.x + b.x) / 2 - ex, (a.z + b.z) / 2 - ez) < 1.55) continue;
    physics.addWall(a.x, a.z, b.x, b.z, R.level - 0.8, R.level + 2.6, false);
  }
  // Whoever sails past the ledge below a leaf doesn't get behind the canyon wall. The wall around the canyon leaves a gap here, see `boundaryTop`.
  const { wall, fence: [left, right] } = R;
  physics.addFence([...left, ...wall.map(([x, z]): [number, number] => [x, z + 0.1]), ...right], R.level - 8, 90);
};

/** The way, once its stones have come: a ramp that is as steep as the stones, and walls on both sides that nobody sees. */
export const addRimWay = (physics: Physics, way: readonly number[][], ground: Ground): Solid[] => {
  const wide = R.width / 2, strip = way.flatMap(([x, y, z, sx, sz]) => [-1, 1].flatMap((side) => [x + sx * side * (wide + 0.25), y, z + sz * side * (wide + 0.25)])), planks: number[] = [];
  for (let i = 0; i + 1 < way.length; i++) planks.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  const all = [physics.addTerrain({ positions: new Float32Array(strip), indices: new Uint32Array(planks) }, true)], every = 6;
  for (let i = 4; i + 1 < way.length; i += every) {
    const [ax, ay, az, asx, asz] = way[i], [bx, by, bz, bsx, bsz] = way[Math.min(way.length - 1, i + every)];
    // They end a little inside the ledge, where its own walls go on.
    if (rimShare(ax, az) < 0.9) break;
    const low = ay - ground(ax, az) < 2.4 ? Math.min(ay, by) - 2.6 : Math.min(ay, by) - 0.5;
    for (const side of [-1, 1]) all.push(physics.addWall(ax + asx * side * wide, az + asz * side * wide, bx + bsx * side * wide, bz + bsz * side * wide, low, Math.max(ay, by) + 2.6, side < 0));
  }
  physics.commit();
  return all;
};

/** Plants on the ledge in the form of the forest's plan, with the name of their kind at the end. */
export const rimPlants = (): (number | string)[][] => {
  const rnd = random(SEED + 11);
  return R.plants.map(([kind, deg, k, size]) => { const { x, z } = rimAt((deg * Math.PI) / 180, k); return [x, rimHeight(x, z) - 0.02, z, rnd() * 6.283, size, 1, rnd(), 0.9, 0.04, kind]; });
};

/** The lights on their stalks. */
export const rimLamps = (): (Place & { high: number; lean: number; bow: number; bell: number; thick: number })[] => {
  const rnd = random(SEED + 13), { at, height, bow, bell, thick } = R.lamps;
  return at.map((deg) => { const { x, z } = rimAt((deg * Math.PI) / 180, 0.86); return { x, y: rimHeight(x, z), z, high: height[0] + (height[1] - height[0]) * rnd(), lean: rnd() * 6.283, bow, bell, thick }; });
};
