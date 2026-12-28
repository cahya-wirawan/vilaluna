// The great fan tree: how it grows, and the branch that carries the way up into its crown (src/world/crownPlan.ts).
import { CONFIG } from '../src/config.ts';
import { crownBraid, crownFree, crownRests, crownRoost, crownWay } from '../src/world/crownPlan.ts';
import { add, growTree, len, norm, sub, type Pad, type Rnd, type Spray, type Strand, type TreeSpec, type V3 } from './plants.ts';

export const pad = (x: number, y: number, z: number, r: number, h = r * 0.27): Pad => ({ c: [x, y, z], r, h });
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const SPEC: TreeSpec = {
  strands: 7, fork: [1.5, 8.6, -0.8], braid: 1.35, twist: 2.3, rootLength: 6.2, rootRadius: 0.72,
  // The crown leans away from the opening view, so the planet stays clear beside it.
  pads: [
    pad(2.6, 22.4, -1.2, 5.3), pad(8, 18.6, 1.6, 4.7), pad(-2.9, 19, 2.6, 4.1), pad(1, 17.6, -6.8, 4.6), pad(10, 14.6, -4.6, 4.2),
    pad(-4.7, 14.6, -3.4, 3.7), pad(4, 15, 7.2, 4.3), pad(-3.8, 11.4, 5.2, 3.1), pad(11, 11.6, 4.2, 3.4), pad(-6.6, 10.3, 0.6, 2.5), pad(6, 10.4, -9, 3),
  ],
  leafSize: [0.3, 0.54], leavesPerTip: 7, attractorsPerSquareMetre: 8.5, hanging: 60, tipRadius: 0.014,
};

/** Thick wood of the tree as it grows by itself, as points with a radius. */
const limbsOf = (strands: Strand[], least: number): { p: V3; r: number; flow: number }[] => strands.flatMap((s) => s.points.flatMap((p, i) => (s.radii[i] > least && i % 2 === 0 ? [{ p, r: s.radii[i], flow: s.flow[i] }] : [])));

/** The braid of branches that carries the way, and arms that hold it to the trunk. */
const shoots = (limbs: { p: V3; r: number; flow: number }[], ground: (x: number, z: number) => number): Strand[] => {
  const W = crownWay, all: Strand[] = [];
  /** Where an arm meets the braid: on the side of the trunk, a little below the leaves. */
  const middle = (i: number): V3 => { const p = W[i]; return [p.x - p.sx * 0.6, p.y - 0.3, p.z - p.sz * 0.6]; };
  crownBraid().forEach((b, j) => {
    const { x, z, sx, sz } = W[0], points: V3[] = [], radii: number[] = [], spread = ((j * 0.618) % 1) * 2 - 1, long = 1.5 + ((j * 0.382) % 1) * 1.7;
    // They come out of the ground before the first leaf, like the roots of the tree, each from its own side.
    for (const [back, down] of [[1, 0.42], [0.62, 0.1], [0.28, -0.03]]) { const px = x - sz * long * back + sx * spread * (0.6 + 1.1 * back), pz = z + sx * long * back + sz * spread * (0.6 + 1.1 * back); points.push([px, ground(px, pz) - down, pz]); radii.push(b.radii[0] * (0.55 + 0.45 * (1 - back))); }
    points.push(...b.points.map((p): V3 => [...p]));
    radii.push(...b.radii);
    let flow = 0;
    const flows = points.map((p, i) => (flow += i ? len(sub(p, points[i - 1])) : 0));
    all.push({ points, radii, flow: flows, flex: points.map(() => 0), ao: points.map(() => 0.7), phase: 0.3 + ((j * 0.29) % 0.6), fine: true });
  });
  // Arms: from the nearest limb below or beside, wherever one is close and the way is free.
  let last = -99;
  for (let i = 12; i < W.length - 8; i++) {
    if (W[i].far - last < 3.4) continue;
    const to = middle(i);
    let best: (typeof limbs)[number] | null = null, least = 3.6;
    for (const l of limbs) { const d = len(sub(l.p, to)) + Math.max(0, l.p[1] - to[1] + 0.2) * 3; if (d < least) { least = d; best = l; } }
    if (!best) continue;
    const from = best.p, d = len(sub(to, from)), out = norm([to[0] - from[0], 0, to[2] - from[2]]), M = Math.max(4, Math.round(d / 0.35)), points: V3[] = [];
    for (let k = 0; k <= M; k++) { const t = k / M, p = add(from, sub(to, from), t); points.push(add([p[0], p[1] - Math.sin(t * Math.PI) * d * 0.16, p[2]], out, Math.sin(t * Math.PI) * d * 0.05)); }
    if (points.slice(2, -2).some((p) => crownFree(p[0], p[1] + 0.1, p[2]))) continue;
    last = W[i].far;
    all.push({ points, radii: points.map((_, k) => mix(Math.min(0.14, best.r * 0.8), 0.075, k / M)), flow: points.map((_, k) => best.flow + (d * k) / M), flex: points.map(() => 0), ao: points.map(() => 0.8), phase: (i * 0.137) % 1 });
  }
  // The bough of the noddlings leaves the shoots below the place to rest, runs along it, and ends in a curl.
  {
    const R = CONFIG.crown.roost, first = crownRoost[0], end = crownRoost.at(-1)!, before = W.findIndex((p) => p.far > crownRests[R.rest].far - 2.9), from = middle(before), step = (a: typeof first, b: typeof first, k: number): V3 => [a.x + (a.x - b.x) * k, a.y + (a.y - b.y) * k * 0.4, a.z + (a.z - b.z) * k];
    const start = step(first, crownRoost[1], 0.8), away = step(end, crownRoost.at(-2)!, 0.8), far = step(end, crownRoost.at(-2)!, 2), points: V3[] = [from];
    for (let k = 1; k < 5; k++) { const t = k / 5; points.push([mix(from[0], start[0], t) - first.sx * 0.24 * Math.sin(t * Math.PI), mix(from[1], start[1] - R.thick, t * t * (3 - 2 * t)), mix(from[2], start[2], t) - first.sz * 0.24 * Math.sin(t * Math.PI)]); }
    // Its bark is just below their feet.
    points.push([start[0], start[1] - R.thick, start[2]], ...crownRoost.map((s): V3 => [s.x, s.y - R.thick, s.z]), [away[0], away[1] - R.thick, away[2]], [far[0] - end.sx * 0.12, far[1] + 0.1, far[2] - end.sz * 0.12], [far[0] - end.sx * 0.3, far[1] + 0.34, far[2] - end.sz * 0.3]);
    let flow = 40;
    all.push({ points, radii: points.map((_, k) => mix(R.thick * 1.25, R.thick * 0.55, (k / (points.length - 1)) ** 2)), flow: points.map((p, k) => (flow += k ? len(sub(p, points[k - 1])) : 0)), flex: points.map(() => 0), ao: points.map(() => 0.9), phase: 0.6 });
  }
  return all;
};

/** Twigs on the braid, on both sides of it and below the leaves, so that the way is a part of the crown and no stair beside it. */
const twigs = (): Spray[] => {
  const all: Spray[] = [], T = CONFIG.crown.top, wild = (i: number, k: number) => ((i * k) % 1) - 0.5;
  let last = -9;
  for (let i = 30, n = 0; i < crownWay.length - 4; i++) {
    const p = crownWay[i], high = Math.min(1, Math.max(0, (p.y - 3) / 9));
    // Down at the trunk there are few of them. In the crown they are as dense as everywhere.
    if (p.far - last < mix(1.3, 0.45, high)) continue;
    last = p.far;
    const out = n % 2 === 1, turn = wild(n, 0.618) * 1.5, side = out ? 0.8 : -1, dx = p.sx * side + p.sz * turn, dz = p.sz * side - p.sx * turn, back = out ? -0.6 : 0.78;
    all.push({ from: [p.x - p.sx * back, p.y - 0.42, p.z - p.sz * back], towards: [dx, out ? -0.62 : -0.1 + 0.5 * wild(n, 0.381), dz], long: mix(0.5, 1.15, high) * (1 + 0.6 * wild(n, 0.275)), leaves: Math.round(mix(6, 13, high)), flow: 14 + p.far, phase: (n * 0.29) % 1, hangs: high > 0.6 && n % 3 === 0 ? 0.9 + 1.1 * (wild(n, 0.755) + 0.5) : 0 });
    n++;
  }
  // Small ones grow out of the braid's underside, close together, so that from below one sees leaves and not only bark.
  last = -9;
  for (let i = 12, n = 0; i < crownWay.length - 6; i++) {
    const p = crownWay[i], every = 0.42 + 0.25 * wild(n, 0.618);
    if (p.y < 1.2 || p.far - last < every) continue;
    last = p.far;
    const aside = [-0.55, 0.62, 0.1, -0.2, 0.45][n % 5] + 0.2 * wild(n, 0.381), along = wild(n, 0.755) * 1.6;
    all.push({ from: [p.x + p.sx * aside, p.y - 0.54, p.z + p.sz * aside], towards: [p.sx * aside * 1.4 + p.sz * along, -0.55 - 0.3 * wild(n, 0.275), p.sz * aside * 1.4 - p.sx * along], long: 0.42 + 0.3 * wild(n, 0.445), leaves: 7, flow: 14 + p.far, phase: (n * 0.37) % 1, hangs: p.y > 4 && n % 5 === 2 ? 0.7 + 0.8 * (wild(n, 0.531) + 0.5) : 0 });
    n++;
  }
  // Leaves at the end of the bough where the noddlings sit.
  const tip = crownRoost.at(-1)!, prior = crownRoost.at(-2)!, dx = (tip.x - prior.x) / CONFIG.crown.roost.every, dz = (tip.z - prior.z) / CONFIG.crown.roost.every;
  all.push({ from: [tip.x + dx * 0.72, tip.y + 0.1, tip.z + dz * 0.72], towards: [dx - tip.sx * 0.4, 0.45, dz - tip.sz * 0.4], long: 0.7, leaves: 9, flow: 46, phase: 0.45, hangs: 0 });
  // Around the landing, below its edge.
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.4) / 14) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), R = 0.95;
    all.push({ from: [T.x + x * R, T.y - 0.4, T.z + z * R], towards: [x, -0.2 + 0.3 * wild(i, 0.618), z], long: 1.5 + 0.5 * wild(i, 0.381), leaves: 13, flow: 80, phase: (i * 0.29) % 1, hangs: i % 2 ? 1 + (wild(i, 0.755) + 0.5) : 0 });
  }
  return all;
};

/** How the great tree grows. It is grown once without the way, to see where its limbs are. */
export const heroTree = (seed: () => Rnd, ground: (x: number, z: number) => number): TreeSpec => {
  const bare = growTree({ ...SPEC, attractorsPerSquareMetre: 0, hanging: 0 }, seed(), ground);
  return { ...SPEC, clear: ([x, y, z]) => crownFree(x, y, z), led: shoots(limbsOf(bare.strands, 0.085), ground), sprays: twigs() };
};
