// The way up into the crown of the great fan tree: the braid of branches that carries it, its leaves, where people can rest, and what holds them
// there. No browser code, so the tools that grow the tree and tools/test-crown.ts use it as well.
import { CONFIG } from '../config.ts';
import type { ForestPlan } from './forestPlan.ts';
import type { Physics } from './physics.ts';

const C = CONFIG.crown, T = C.top;
type Place = { x: number; y: number; z: number };

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A point of the way, measured from the foot of the tree. `sx`, `sz`: the direction away from the trunk. `out`: how far one can walk to that side. */
export interface CrownPoint extends Place { sx: number; sz: number; out: number; /** Metres along the way. */ far: number; /** How steep it is: metres up for each metre ahead. */ steep: number }

const STEP = 0.2;
/** The middle of the way, evenly spaced. */
export const crownWay: readonly CrownPoint[] = (() => {
  const W = C.way, at = (i: number) => W[Math.min(W.length - 1, Math.max(0, i))], fine: number[][] = [];
  for (let i = 0; i + 1 < W.length; i++) for (let k = 0; k < 30; k++) {
    const t = k / 30, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // Heights run straight from point to point, so that no step is steeper than the others.
    fine.push([0, 1, 2].map((q) => (q === 1 ? b[1] + (c[1] - b[1]) * t : 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))));
  }
  fine.push([...W.at(-1)!]);
  const even: number[][] = [fine[0]];
  let left = STEP;
  for (let i = 1; i < fine.length; i++) {
    let from = fine[i - 1];
    const to = fine[i];
    for (let d = Math.hypot(to[0] - from[0], to[2] - from[2]); d >= left; d = Math.hypot(to[0] - from[0], to[2] - from[2])) { from = from.map((v, q) => v + ((to[q] - v) * left) / d); even.push(from); left = STEP; }
    left -= Math.hypot(to[0] - from[0], to[2] - from[2]);
  }
  // A little rounder where it begins to climb, and where it stops.
  const y = even.map((_, i) => { let sum = 0, n = 0; for (let k = -3; k <= 3; k++) { const p = even[Math.min(even.length - 1, Math.max(0, i + k))]; sum += p[1]; n++; } return sum / n; });
  const middle = C.rests.map((r) => { const flat = even.flatMap((p, i) => (Math.abs(p[1] - r.y) < 0.02 ? [i] : [])); return flat[Math.floor(flat.length / 2)]; });
  return even.map((p, i) => {
    const a = even[Math.max(0, i - 2)], b = even[Math.min(even.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const out = C.rests.reduce((most, r, k) => most + (r.out - C.half) * smooth(r.long / 2 + 0.75, r.long / 2 - 0.25, Math.abs(i - middle[k]) * STEP), C.half);
    return { x: p[0], y: y[i], z: p[2], sx: -(b[2] - a[2]) / l, sz: (b[0] - a[0]) / l, out, far: i * STEP, steep: (y[Math.min(y.length - 1, i + 2)] - y[Math.max(0, i - 2)]) / l };
  });
})();
export const CROWN_LENGTH = crownWay.at(-1)!.far;

/** The foot of the great fan tree. */
export const crownRoot = ({ kinds, plants }: ForestPlan): Place => { const [x, y, z] = plants.find((p) => kinds[p[9]].name === 'hero')!; return { x, y, z }; };

/** The point of the way at a height, for things that stand beside it. */
export const crownAt = (height: number): CrownPoint => crownWay.reduce((best, p) => (Math.abs(p.y - height) < Math.abs(best.y - height) ? p : best));
/** The middle of each place to rest. */
export const crownRests: readonly CrownPoint[] = C.rests.map((r) => crownWay.filter((p) => Math.abs(p.y - r.y) < 0.4).reduce((best, p) => (p.out > best.out + 1e-6 ? p : best)));

/** Where the noddlings sit, from the foot of the tree. `yaw`: they look at whoever rests there. */
export const crownRoost: readonly (Place & { yaw: number; sx: number; sz: number })[] = (() => {
  const R = C.roost, rest = crownRests[R.rest], middle = crownWay.indexOf(rest);
  return Array.from({ length: R.seats }, (_, i) => {
    const along = (i - (R.seats - 1) / 2) * R.every, k = middle + along / STEP, a = crownWay[Math.floor(k)], b = crownWay[Math.floor(k) + 1], t = k - Math.floor(k), m = (u: number, v: number) => u + (v - u) * t, sx = m(a.sx, b.sx), sz = m(a.sz, b.sz);
    // A bough hangs a little lower in the middle.
    return { x: m(a.x, b.x) - sx * R.inward, y: rest.y + R.high + 0.05 * (along / (R.every * R.seats * 0.5)) ** 2, z: m(a.z, b.z) - sz * R.inward, yaw: Math.atan2(-sx, -sz), sx, sz };
  });
})();

/** A branch of the braid below the feet: its middle and how thick it is there. */
export interface CrownBough { points: [number, number, number][]; radii: number[] }
/** From where a branch runs along the way to where it ends below the landing. How they come out of the ground is up to the tree, see tools/heroTree.ts. */
export const crownBraid = (): CrownBough[] => {
  const B = C.braid, W = crownWay, all: CrownBough[] = [], every = 3, count = B.boughs + B.runners;
  for (let j = 0; j < count; j++) {
    const runs = j >= B.boughs, k = runs ? j - B.boughs : j, phase = (k / (runs ? B.runners : B.boughs)) * Math.PI * 2, own = (j * 0.618) % 1, [low, high] = runs ? B.thin : B.thick, swing = runs ? B.swing * (0.52 + 0.1 * k) : B.swing, points: CrownBough['points'] = [], radii: number[] = [];
    for (let i = 4; i < W.length; i += every) {
      const p = W[i], t = i / (W.length - 1), angle = (p.far / swing) * Math.PI * 2 + phase + 0.35 * Math.sin(p.far * 0.55 + own * 20), thick = (low + (high - low) * t) * (0.84 + 0.32 * own + 0.07 * Math.sin(p.far * 1.7 + own * 30));
      // From one edge of the way to the other. Where people rest some of the branches part from the others, and carry the leaves further out.
      const more = (p.out - C.half) * (j % 3 === 1 ? 0.92 : j % 3 === 2 ? 0.5 : 0.12), middle = more / 2, wide = C.half + more / 2 - thick * 0.6 + (runs ? 0.12 : 0.05 * Math.sin(p.far * 0.9 + own * 12)), aside = middle + wide * Math.sin(angle);
      const under = runs ? 0.13 + 0.17 * Math.cos(angle * 2) + 0.1 * own : B.under * (0.5 + 0.5 * Math.sin(angle * 2 + 0.6));
      points.push([p.x + p.sx * aside, p.y - 0.025 - thick - under, p.z + p.sz * aside]);
      radii.push(thick);
    }
    // Below the landing they spread out and carry its leaves.
    const [ex, ey, ez] = points.at(-1)!, a = ((j + 0.5) / count) * Math.PI * 2, far = T.radius * (0.5 + 0.32 * own);
    for (let q = 1; q <= 5; q++) { const t = q / 5, bow = Math.sin(t * Math.PI) * 0.3; points.push([ex + (T.x + Math.sin(a + bow) * far - ex) * t, ey + (T.y - 0.2 - ey) * t - 0.12 * Math.sin(t * Math.PI), ez + (T.z + Math.cos(a + bow) * far - ez) * t]); radii.push(high * (1 - 0.72 * t)); }
    all.push({ points, radii });
  }
  return all;
};

/** A leaf of the way. `share`: how far up it lies, 0..1. `side`: 1 it points away from the trunk, -1 toward it, 0 it belongs to the landing. */
export interface CrownStep extends Place { yaw: number; size: number; flat: boolean; side: number; share: number; /** Part of a place to rest or of the landing. It does not ring by itself. */ still?: boolean }
/** Leaves turn this far up the way, in radians. */
export const STEP_TURN = 0.5;
/** They lie almost as steep as the way: metres up for each metre ahead. */
export const STEP_SLOPE = 0.33;
export const crownSteps: readonly CrownStep[] = (() => {
  const out: CrownStep[] = [], n = Math.round((CROWN_LENGTH - 0.6) / C.every), wild = (i: number) => ((i * 0.618) % 1) - 0.5;
  for (let i = 0; i <= n; i++) {
    const p = crownWay[Math.min(crownWay.length - 1, Math.round((i * C.every + 0.1 + 0.3 * wild(i + 2)) / STEP))], flat = p.steep < 0.2, side = i % 2 ? -1 : 1, aside = side * (0.16 + 0.12 * wild(i + 5)), turn = STEP_TURN + 0.5 * wild(i);
    // Its stalk comes out of the braid. The leaf points to one side and a little up the way.
    out.push({ x: p.x + p.sx * aside, y: p.y - 0.008 * (i % 3), z: p.z + p.sz * aside, yaw: Math.atan2(p.sx * side, p.sz * side) + turn * side, size: 0.98 + 0.34 * wild(i + 7), flat, side, share: p.far / CROWN_LENGTH });
  }
  // More of them grow at the outside where people rest.
  for (const [k, p] of crownRests.entries()) for (const [i, [along, away]] of [[-1.15, 1.02], [-0.55, 1.5], [0.1, 1.16], [0.7, 1.52], [1.2, 0.98]].entries()) {
    const aside = away + 0.2 * wild(i + k * 3 + 1);
    out.push({ x: p.x + p.sx * aside + p.sz * along, y: p.y - 0.03 - 0.012 * i, z: p.z + p.sz * aside - p.sx * along, yaw: Math.atan2(p.sx, p.sz) + (i - 2) * 0.35 + 0.5 * wild(i + 3 + k), size: 1.22 + 0.3 * wild(i + k + 4), flat: true, side: 1, share: p.far / CROWN_LENGTH, still: true });
  }
  for (let i = 0; i < T.leaves; i++) {
    const a = ((i + 0.3 + 0.35 * wild(i + 1)) / T.leaves) * Math.PI * 2, size = 1.3 + 0.24 * wild(i), off = 0.86 * size + 0.12;
    out.push({ x: T.x + Math.sin(a) * off, y: T.y - 0.01 - 0.018 * (i % 3), z: T.z + Math.cos(a) * off, yaw: a, size, flat: true, side: 0, share: 1, still: true });
  }
  return out;
})();

/** The outer rim of the leaf that points away from the trunk nearest to a height, for somebody small who sits there. */
export const crownRim = (height: number): Place & { ox: number; oz: number } => {
  const s = crownSteps.filter((q) => q.side > 0 && !q.still).reduce((best, q) => (Math.abs(q.y - height) < Math.abs(best.y - height) ? q : best)), ox = Math.sin(s.yaw), oz = Math.cos(s.yaw), far = 0.42 * s.size;
  return { x: s.x + ox * far, y: s.y + (s.flat ? 0 : 0.42 * s.size * STEP_SLOPE * Math.sin(STEP_TURN)), z: s.z + oz * far, ox, oz };
};

export interface Parasol extends Place { yaw: number; size: number }
export const crownParasols: readonly Parasol[] = C.parasols.at.map((deg, i) => { const a = (deg * Math.PI) / 180; return { x: T.x + Math.cos(a) * C.parasols.out, y: T.y - 0.05, z: T.z + Math.sin(a) * C.parasols.out, yaw: Math.PI / 2 - a, size: C.parasols.size[i] }; });

/** The top of its stalk, where all ribs meet. */
export const parasolTip = (p: Parasol): Place => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), [x, y, z] = [0.1, 2.72, 0.16]; return { x: p.x + (x * c + z * s) * p.size, y: p.y + y * p.size, z: p.z + (z * c - x * s) * p.size }; };

/** All that grows there in the form of the forest's plan, with the name of its kind at the end. The parasols are not among them, since they come and go. */
export const crownPlants = (foot: Place): (number | string)[][] => [
  ...crownSteps.map((s, i) => [foot.x + s.x, foot.y + s.y, foot.z + s.z, s.yaw, s.size, 1, (i * 0.381) % 1, 0.95, 0, s.side === 0 ? 'step1' : s.flat ? 'step3' : s.side > 0 ? 'step0' : 'step2']),
  ...C.plants.map(([kind, height, out, size], i) => { const p = crownAt(height); return [foot.x + p.x + p.sx * out, foot.y + p.y - 0.03, foot.z + p.z + p.sz * out, i * 2.1, size, 1, (i * 0.618) % 1, 0.9, 0.03, kind]; }),
];

/** Metres from a place to the middle of the way, seen from above, where the way is about as high. `at`: measured from the foot of the tree. */
const beside = (at: Place, low: number, high: number): { p: CrownPoint; aside: number; along: number } | null => {
  let best: { p: CrownPoint; aside: number; along: number } | null = null, least = Infinity;
  for (const p of crownWay) {
    const up = at.y - p.y;
    if (up < low || up > high) continue;
    const dx = at.x - p.x, dz = at.z - p.z, d = dx * dx + dz * dz;
    if (d < least) { least = d; best = { p, aside: dx * p.sx + dz * p.sz, along: Math.abs(dx * p.sz - dz * p.sx) }; }
  }
  return best;
};

/** Whether twigs and leaves have to make way here, so that nobody walks through them, and so that those who rest can see the canyon. */
export const crownFree = (x: number, y: number, z: number): boolean => {
  const F = C.free, at = { x, y, z }, near = beside(at, -0.35, F.above);
  if (near && near.along < 0.5 && near.aside > -C.half - F.beside && near.aside < near.p.out + F.beside) return true;
  if (y > T.y - 0.35 && Math.hypot(x - T.x, z - T.z) < T.radius + 1.2) return true;
  if (crownRoost.some((s) => Math.hypot(x - s.x - s.sx * 0.1, y - s.y - 0.22, z - s.z - s.sz * 0.1) < C.roost.free)) return true;
  return crownRests.some((p) => {
    const dx = x - p.x, dz = z - p.z, ahead = dx * p.sx + dz * p.sz, aside = Math.abs(dx * p.sz - dz * p.sx);
    return ahead > 0 && ahead < F.view && aside < 1.2 + ahead * 0.75 && Math.abs(y - p.y - 1.25) < 0.75 + ahead * 0.28;
  });
};

/** Somebody is on the way, or on the landing. `at`: in the world. */
export const onCrown = (foot: Place, { x, y, z }: Place): boolean => {
  const at = { x: x - foot.x, y: y - foot.y, z: z - foot.z };
  if (at.y < 0.9 || at.y > T.y + 4 || Math.hypot(at.x, at.z) > 13) return false;
  if (at.y > T.y - 0.8 && Math.hypot(at.x - T.x, at.z - T.z) < T.radius + 0.4) return true;
  const near = beside(at, -0.8, 1.2);
  return near !== null && near.along < 0.6 && near.aside > -C.half - 0.4 && near.aside < near.p.out + 0.4;
};

/** Which leaf somebody stands on, or -1. */
export const stepBelow = (foot: Place, { x, y, z }: Place): number => {
  let best = -1, least = 0.75;
  crownSteps.forEach((s, i) => { const d = Math.hypot(x - foot.x - s.x, z - foot.z - s.z); if (!s.still && Math.abs(y - foot.y - s.y) < 0.5 && d < least) { least = d; best = i; } });
  return best;
};

/**
 * Where the way is still low, large animals walk around it. They wade through its first leaves as they do through ferns, and their
 * heads reach over the next ones. `top`: how high it is there. The nook
 * between the way and the trunk (`trunk`: how far that one reaches) is closed as well: whoever is large could walk in, but hardly turn.
 */
export const crownFoot = (foot: Place, trunk: number): { x: number; z: number; r: number; top: number }[] => crownWay.filter((p, i) => i % 5 === 0 && p.y > 0.55 && p.y < 3.2).flatMap((p) => {
  const R = C.half + 0.25, away = Math.hypot(p.x, p.z), gap = away - R - trunk, m = (trunk + gap / 2) / away;
  return [{ x: foot.x + p.x, z: foot.z + p.z, r: R, top: foot.y + p.y + 0.1 }, ...(gap > 0.5 && gap < 3 ? [{ x: foot.x + p.x * m, z: foot.z + p.z * m, r: gap / 2 + 0.3, top: foot.y - 2 }] : [])];
});

/** The way as a smooth ramp, the landing, and walls along both, which nobody sees. */
export const addCrown = (physics: Physics, foot: Place, ground: (x: number, z: number) => number): void => {
  const W = crownWay, strip: number[] = [], planks: number[] = [], at = (p: CrownPoint, aside: number): [number, number] => [foot.x + p.x + p.sx * aside, foot.z + p.z + p.sz * aside];
  W.forEach((p, i) => {
    for (const aside of [-C.half - 0.2, p.out + 0.2]) { const [x, z] = at(p, aside); strip.push(x, foot.y + p.y, z); }
    // Seen from above they run against the clock. Otherwise nobody can stand on them.
    if (i) planks.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  physics.addTerrain({ positions: new Float32Array(strip), indices: new Uint32Array(planks) }, true);
  // The landing is a disc.
  const N = 24, top = foot.y + T.y, disc = [foot.x + T.x, top, foot.z + T.z], fan: number[] = [], rim = (i: number): [number, number] => { const a = (i / N) * Math.PI * 2; return [foot.x + T.x + Math.sin(a) * T.radius, foot.z + T.z + Math.cos(a) * T.radius]; };
  for (let i = 0; i < N; i++) { const [x, z] = rim(i); disc.push(x, top, z); fan.push(0, 1 + i, 1 + ((i + 1) % N)); }
  physics.addTerrain({ positions: new Float32Array(disc), indices: new Uint32Array(fan) }, true);
  const end = W.findIndex((p) => p.y > T.y - 0.05 && Math.hypot(p.x - T.x, p.z - T.z) < T.radius - 0.1), last = end < 0 ? W.length - 1 : end;
  for (let i = 0; i < last; i += 3) {
    const a = W[i], b = W[Math.min(last, i + 3)], high = foot.y + Math.max(a.y, b.y) + 2.5;
    for (const side of [-1, 1]) {
      const [ax, az] = at(a, side < 0 ? -C.half : a.out), [bx, bz] = at(b, side < 0 ? -C.half : b.out), free = foot.y + a.y - ground(ax, az);
      // Close to the ground one steps on from anywhere. Then the walls reach down to it, so that nobody walks in below the leaves.
      if (free < 0.3) continue;
      physics.addWall(ax, az, bx, bz, foot.y + Math.min(a.y, b.y) - (free < 2.7 ? free + 0.2 : 0.5), high, side > 0);
    }
  }
  const [ex, ez] = at(W[last], 0);
  for (let i = 0; i < N; i++) {
    const [ax, az] = rim(i), [bx, bz] = rim(i + 1);
    if (Math.hypot((ax + bx) / 2 - ex, (az + bz) / 2 - ez) < C.half + 0.15) continue;
    physics.addWall(ax, az, bx, bz, top - 0.6, top + 2.5, false);
  }
};
