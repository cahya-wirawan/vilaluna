// The floating rocks as solids: a faceted body that tapers to a point, slabs and ledges, bushes that spill over
// the sides, and thick roots that sag from rock to rock. Below 0 is solid, distances are roughly in metres.
import { CONFIG } from '../src/config.ts';
import { alongArch, archAt } from '../src/world/archPlan.ts';
import { hash1, noise2, noise3, random } from '../src/world/noise.ts';
import { along as alongBridge, between, downstream, entrance, gardenFloor, LENGTH, step, walkway } from './gardenShape.ts';
import type { Field } from './meshing.ts';

export type P3 = [x: number, y: number, z: number];
type Rock = (typeof CONFIG.world.islands.rocks)[number];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The smaller of two distances, with a soft seam `k` metres wide. */
const melt = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** Radius at a share of the height, tip first. */
const PROFILES: Record<Rock['shape'], [share: number, radius: number][]> = {
  bulb: [[0, 0.02], [0.07, 0.13], [0.2, 0.26], [0.36, 0.47], [0.52, 0.72], [0.66, 0.92], [0.78, 1], [0.9, 0.86], [1, 0.4]],
  carrot: [[0, 0.03], [0.12, 0.24], [0.3, 0.5], [0.52, 0.76], [0.74, 0.98], [0.88, 0.92], [1, 0.42]],
  hammer: [[0, 0.03], [0.08, 0.2], [0.22, 0.4], [0.42, 0.62], [0.62, 0.8], [0.8, 0.94], [0.92, 0.78], [1, 0.36]],
  table: [[0, 0.02], [0.08, 0.14], [0.22, 0.27], [0.38, 0.47], [0.54, 0.73], [0.68, 0.94], [0.8, 1], [0.92, 0.98], [1, 0.93]],
  stack: [[0, 0.03], [0.1, 0.17], [0.24, 0.3], [0.42, 0.45], [0.6, 0.62], [0.76, 0.86], [0.88, 0.8], [1, 0.38]],
  needles: [[0, 1], [1, 1]], // see needleSolid
};

const curve = (points: [number, number][], t: number): number => {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) if (t < points[i][0]) {
    const [a, ra] = points[i - 1], [b, rb] = points[i], s = (t - a) / (b - a);
    return mix(ra, rb, s * s * (3 - 2 * s) * 0.5 + s * 0.5);
  }
  return points[points.length - 1][1];
};

interface Lump { c: P3; r: number; hue: number }
/** A thread or root, from its upper end down. */
export interface Tube { points: P3[]; radii: number[]; /** Leaves grow along it. */ leafy: boolean; phase: number }
export interface Solid {
  field: Field;
  /** The same lattice before bushes were added: how far a place is from bare stone. */
  stone: Float32Array;
  lumps: Lump[];
  tubes: Tube[];
  /** Roots that run in any direction: handrails and what holds them. */
  ropes?: Tube[];
  /** 1 for things made of root instead of stone. */
  wood: number;
}

const makeField = (box: [P3, P3], c: number): Field => {
  const [a, b] = box, n = [0, 1, 2].map((i) => Math.ceil((b[i] - a[i]) / c) + 1);
  return { x0: a[0], y0: a[1], z0: a[2], c, nx: n[0], ny: n[1], nz: n[2], d: new Float32Array(n[0] * n[1] * n[2]).fill(1e3) };
};
/** Reads a lattice between its points. */
export const probe = (f: Field, d: Float32Array, x: number, y: number, z: number): number => {
  const u = clamp((x - f.x0) / f.c, 0, f.nx - 1.001), v = clamp((y - f.y0) / f.c, 0, f.ny - 1.001), w = clamp((z - f.z0) / f.c, 0, f.nz - 1.001);
  const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), s = u - i, t = v - j, q = w - k, at = (a: number, b: number, e: number) => d[((k + e) * f.ny + j + b) * f.nx + i + a];
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), s), mix(at(0, 1, 0), at(1, 1, 0), s), t), mix(mix(at(0, 0, 1), at(1, 0, 1), s), mix(at(0, 1, 1), at(1, 1, 1), s), t), q);
};
const each = (f: Field, from: P3, to: P3, visit: (x: number, y: number, z: number, at: number) => void): void => {
  const lo = [from[0] - f.x0, from[1] - f.y0, from[2] - f.z0].map((v) => Math.max(0, Math.floor(v / f.c))), hi = [to[0] - f.x0, to[1] - f.y0, to[2] - f.z0].map((v, i) => Math.min([f.nx, f.ny, f.nz][i] - 1, Math.ceil(v / f.c)));
  for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) visit(f.x0 + i * f.c, f.y0 + j * f.c, f.z0 + k * f.c, (k * f.ny + j) * f.nx + i);
};
const everywhere = (f: Field, visit: (x: number, y: number, z: number, at: number) => void) => each(f, [f.x0, f.y0, f.z0], [f.x0 + f.nx * f.c, f.y0 + f.ny * f.c, f.z0 + f.nz * f.c], visit);

/** Melts round bushes into a solid. */
const addLumps = (f: Field, lumps: Lump[], seed: number): void => {
  for (const { c, r } of lumps) {
    const m = r * 1.5;
    each(f, [c[0] - m, c[1] - m, c[2] - m], [c[0] + m, c[1] + m, c[2] + m], (x, y, z, at) => {
      const off = Math.hypot(x - c[0], (y - c[1]) * 1.12, z - c[2]) - r;
      if (off > r * 0.5) return;
      const rough = 0.2 * r * noise3(x / (r * 0.62), y / (r * 0.62), z / (r * 0.62), seed + 60) + 0.16 * noise3(x / 0.8, y / 0.8, z / 0.8, seed + 61);
      f.d[at] = melt(f.d[at], off + rough, 0.3);
    });
  }
};

/** A thread that hangs down from a place, drifting a little. It starts well inside, so that it never comes loose. */
const hang = (from: P3, length: number, radius: number, leafy: boolean, rnd: () => number): Tube => {
  const n = Math.max(4, Math.round(length / 0.9)), a = rnd() * 6.283, b = rnd() * 6.283, w = (leafy ? 0.05 : 0.09) * length, points: P3[] = [], radii: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, bend = 0.12 * Math.sin(b + t * length * 1.1) * Math.min(1, t * 4);
    points.push([from[0] + w * t * Math.sin(a + t * 3.1) + bend, from[1] + 0.7 - (length + 0.7) * t, from[2] + w * t * Math.cos(a * 1.7 + t * 2.6) + bend * Math.cos(b)]);
    radii.push(radius * (1 - 0.75 * t));
  }
  return { points, radii, leafy, phase: rnd() };
};

/** The middle of a rock at a share of its height. It wanders a little, so that no rock stands perfectly straight. */
const middleLine = (rock: Rock, seed: number): ((t: number) => [x: number, z: number]) => {
  const rnd = random(seed + 77), a = rnd() * 6, b = rnd() * 6, sway = 0.13 * rock.radius;
  return (t) => [rock.x + sway * Math.sin(a + t * 3.2) * (1.2 - t), rock.z + sway * Math.sin(b + t * 2.7) * (1.2 - t)];
};

export const rockSolid = (rock: Rock, index: number): Solid => {
  const seed = CONFIG.world.islands.seed + index * 211, rnd = random(seed), { height: H, radius: R, x: X, z: Z, bottom: B } = rock, profile = PROFILES[rock.shape];
  const range = (a: number, b: number) => a + (b - a) * rnd(), big = Math.sqrt(R / 9), turn = ((rock.turnDeg ?? 0) * Math.PI) / 180;
  const garden = rock.name === 'garden', clear = rock.clear ?? 0;
  const cell = garden ? 0.25 : clamp(R / 34, 0.2, 0.62), slabs = rock.shape === 'hammer' ? 1 : 0;
  const reach = R * (slabs ? 2.9 : 1.75) + 3;
  const field = makeField([[X - reach, B - H * 0.12 - 2, Z - reach], [X + reach, B + H + R * 0.45 + 3, Z + reach]], cell);

  const axis = middleLine(rock, seed);
  // Flat faces, as if large pieces had split off. Two sets, for the upper and the lower part.
  const faces = [0, 1].map(() => Array.from({ length: 7 }, (_, i) => ({ a: (i / 7) * 6.283 + range(-0.36, 0.36), w: garden ? range(0.9, 1.02) : range(0.74, 1.02) })));
  const cut = (set: { a: number; w: number }[], angle: number) => { let r = 1.12; for (const f of set) { const c = Math.cos(angle - f.a); if (c > 0.2) r = melt(r, f.w / c, 0.05); } return r; };
  // Points that hang below the main one.
  const spikes = Array.from({ length: rock.shape === 'carrot' ? 3 : 7 }, () => { const t = range(0.16, 0.5), a = rnd() * 6.283, [ax, az] = axis(t), r = R * curve(profile, t) * range(0.5, 0.85); return { x: ax + Math.cos(a) * r, z: az + Math.sin(a) * r, y: B + H * t, r: R * range(0.09, 0.17), l: H * range(0.09, 0.2) }; });
  // Slabs and ledges of harder stone that the weather has left standing out.
  const discs: { x: number; y: number; z: number; rx: number; rz: number; h: number; a: number }[] = [];
  if (slabs) {
    const [ax, az] = axis(0.86), l = R * 1.62;
    discs.push({ x: ax + Math.cos(turn) * l * 0.62, y: B + H * 0.86, z: az + Math.sin(turn) * l * 0.62, rx: l, rz: R * 0.74, h: H * 0.052, a: turn });
    discs.push({ x: ax + Math.cos(turn) * l * 0.34, y: B + H * 0.8, z: az + Math.sin(turn) * l * 0.34, rx: l * 0.74, rz: R * 0.62, h: H * 0.036, a: turn });
    discs.push({ x: ax + Math.cos(turn + 2.6) * R * 0.5, y: B + H * 0.5, z: az + Math.sin(turn + 2.6) * R * 0.5, rx: R * 0.55, rz: R * 0.42, h: H * 0.022, a: turn + 2.6 });
  }
  if (rock.shape === 'stack') for (let i = 0; i < 6; i++) {
    const t = 0.4 + i * 0.09 + range(-0.02, 0.02), a = turn + i * 2.3 + range(-0.5, 0.5), [ax, az] = axis(t), r = R * curve(profile, t);
    discs.push({ x: ax + Math.cos(a) * r * 0.62, y: B + H * t, z: az + Math.sin(a) * r * 0.62, rx: r * range(0.8, 1.05), rz: r * range(0.6, 0.85), h: H * range(0.018, 0.032), a });
  }

  const step = 1.15 * big; // thickness of a layer of stone
  everywhere(field, (x, y, z, at) => {
    const t = (y - B) / H;
    if (t < -0.2 || t > 1.35) return;
    const [ax, az] = axis(clamp(t, 0, 1)), dx = x - ax, dz = z - az, off = Math.hypot(dx, dz), angle = Math.atan2(dz, dx);
    if (off > reach) return;
    const tilt = y + 0.8 * big * noise2(x / (9 * big), z / (9 * big), seed + 2), l = tilt / step, k = Math.floor(l), layer = mix(hash1(k, seed), hash1(k + 1, seed), smooth(0.78, 1, l - k)) - 0.45;
    const r = R * curve(profile, clamp(t, 0, 1)), which = smooth(0.42, 0.6, t + 0.12 * noise2(Math.cos(angle) * 1.5, Math.sin(angle) * 1.5, seed + 3));
    const shape = mix(cut(faces[0], angle), cut(faces[1], angle), which) * (1 + 0.1 * noise3(Math.cos(angle) * 1.4, Math.sin(angle) * 1.4, t * 2.2, seed + 4));
    // Along the lower part, water has drawn deep furrows toward the tip.
    const furrow = smooth(0.62, 0.2, t) * Math.abs(noise2(angle * 2.6 + 0.5 * noise2(t * 4, 1.3, seed), t * 1.3, seed + 5)) * 0.2;
    const lean = 1 / Math.sqrt(1 + (R / H) ** 2 * 1.6);
    let d = (off - r * (shape - furrow)) * lean;
    const floor = garden ? gardenFloor(x, z) : clear ? B + H - 0.35 + 0.5 * noise2(x / 5, z / 5, seed + 30) : B + H, bare = garden || clear ? smooth(-0.25, -1.6, y - floor) : 1; // a floor for people has no steps
    d = Math.max(d, y - floor);
    if (t < 0) d = Math.hypot(Math.max(0, d), (B - y));
    if (d < 5) for (const s of spikes) {
      const below = (s.y - y) / s.l;
      if (below < -0.9 || below > 1.05) continue;
      d = melt(d, (Math.hypot(x - s.x, z - s.z) - s.r * (below > 0 ? 1 - below : 1 + 0.5 * below)) * 0.92, 0.5 * big);
    }
    for (const q of discs) {
      const c = Math.cos(q.a), s = Math.sin(q.a), u = ((x - q.x) * c + (z - q.z) * s) / q.rx, v = ((z - q.z) * c - (x - q.x) * s) / q.rz, rim = Math.hypot(u, v);
      if (rim > 1.4 || Math.abs(y - q.y) > q.h * 5) continue;
      // Broken into thin sheets toward the rim.
      const side = (rim - 1 + 0.14 * layer + 0.09 * noise3(x / (2.6 * big), y / (0.9 * big), z / (2.6 * big), seed + 7)) * Math.min(q.rx, q.rz), thick = Math.abs(y - q.y - 0.25 * q.h * noise2(x / 5, z / 5, seed + 8)) - q.h * (1.25 - 0.75 * Math.min(1, rim) ** 2);
      d = melt(d, Math.max(side, thick), 0.35 * big);
    }
    if (d < 3 && d > -3) {
      const block = Math.round(noise3(x / (3.2 * big), y / (2.2 * big), z / (3.2 * big), seed + 9) * 3) / 3;
      d -= ((0.5 * layer + 0.55 * block) * big * smooth(-0.02, 0.2, t) + 0.12 * noise3(x / 1.1, y / 0.9, z / 1.1, seed + 10)) * bare;
    }
    field.d[at] = d;
  });
  const stone = field.d.slice();

  // Bushes: dense on top, spilling down the sides in long tongues.
  const lumps: Lump[] = [], solid = (x: number, y: number, z: number) => probe(field, stone, x, y, z) < 0;
  const size = (): number => (garden ? range(0.55, 1.05) : clamp(R * range(0.1, 0.2), 0.8, 3.1));
  /** Where the garden stays open: the way in, the way of the water, and the view. Elsewhere a hedge grows along its edge. */
  const open = (x: number, y: number, z: number, r: number): boolean => {
    if (clear) return y + r > B + H - 0.9 && Math.hypot(x - X, z - Z) - r < R * clear;
    if (!garden) return false;
    const off = Math.hypot(x - X, z - Z), angle = Math.atan2(z - Z, x - X), { along, aside } = downstream(x, z), top = y + r - (B + H), { view } = CONFIG.world.islands.garden;
    if (top < -0.1) return false;
    if (off * Math.sin(Math.min(1.5, between(angle, entrance))) < 1.5 + r && between(angle, entrance) < 1.5) return true;
    if (along > 0 && Math.abs(aside) < 0.6 + r) return true;
    if (between(angle, (view.deg * Math.PI) / 180) < (view.half * Math.PI) / 180 && top > 0.3) return true;
    return off - r < R * 0.74;
  };
  // Around the garden the bushes stand close together: a hedge, and low cushions along the view.
  if (garden) for (let i = 0; i < 74; i++) {
    const a = (i / 74) * 6.283 + range(-0.03, 0.03), low = between(a, (CONFIG.world.islands.garden.view.deg * Math.PI) / 180) < (CONFIG.world.islands.garden.view.half * Math.PI) / 180, r = low ? range(0.32, 0.46) : range(0.62, 1.05);
    let off = reach;
    while (off > 0 && !solid(X + Math.cos(a) * off, B + H - 0.35, Z + Math.sin(a) * off)) off -= 0.1;
    const x = X + Math.cos(a) * (off - r * (low ? 0.2 : 0.55)), z = Z + Math.sin(a) * (off - r * (low ? 0.2 : 0.55)), y = B + H + (low ? -0.22 : r * range(0.1, 0.45));
    if (!open(x, y, z, r)) lumps.push({ c: [x, y, z], r, hue: clamp(0.36 + 0.5 * noise2(x / 5, z / 5, seed + 20) + range(-0.12, 0.12), 0.06, 0.7) });
  }
  const topArea = R * R * (slabs ? 4.4 : 2.6), topCount = Math.round(clamp(topArea / clamp(R * 0.15, 0.8, 2.6) ** 2, 18, 130));
  for (let n = 0, tries = 0; n < topCount && tries < topCount * 8; tries++) {
    const x = X + range(-1, 1) * reach, z = Z + range(-1, 1) * reach;
    let y = B + H + 3;
    while (y > B + H * 0.6 && !solid(x, y, z)) y -= cell;
    if (y <= B + H * 0.6) continue;
    const r = size();
    if (open(x, y, z, r) || lumps.some((l) => Math.hypot(l.c[0] - x, l.c[1] - y, l.c[2] - z) < (l.r + r) * 0.42)) continue;
    // Near the middle the crown rises higher.
    lumps.push({ c: [x, y + r * range(-0.05, 0.4), z], r, hue: clamp(0.36 + 0.55 * noise2(x / 9, z / 9, seed + 20) + range(-0.12, 0.12), 0.04, 0.74) });
    n++;
  }
  const sideCount = Math.round(topCount * 1.25);
  for (let n = 0, tries = 0; n < sideCount && tries < sideCount * 14; tries++) {
    const a = rnd() * 6.283, t = 1 - rnd() ** 1.25 * 0.72, tongue = noise2(Math.cos(a) * 2.1, Math.sin(a) * 2.1, seed + 21);
    if (t < 0.7 - 0.5 * tongue + range(-0.1, 0.1)) continue;
    const y = B + H * t, [ax, az] = axis(t);
    let off = reach;
    while (off > 0 && !solid(ax + Math.cos(a) * off, y, az + Math.sin(a) * off)) off -= cell;
    if (off <= 0) continue;
    const r = size() * mix(0.55, 0.95, smooth(0.35, 0.9, t)), x = ax + Math.cos(a) * (off - r * 0.25), z = az + Math.sin(a) * (off - r * 0.25);
    if (open(x, y, z, r) || lumps.some((l) => Math.hypot(l.c[0] - x, l.c[1] - y, l.c[2] - z) < (l.r + r) * 0.4)) continue;
    lumps.push({ c: [x, y, z], r, hue: clamp(0.26 + 0.5 * noise2(x / 9 + y / 14, z / 9, seed + 20) + range(-0.12, 0.12), 0.02, 0.66) });
    n++;
  }
  addLumps(field, lumps, seed);

  // Vines from the edge of the bushes and the slabs, bare roots from the stone below.
  const tubes: Tube[] = [], under = (x: number, z: number, from: number): number | null => {
    let y = from;
    while (y > B - 1 && probe(field, field.d, x, y, z) >= 0) y -= cell;
    if (y <= B - 1) return null;
    while (y > B - 2 && probe(field, field.d, x, y, z) < 0) y -= cell * 0.5;
    return y;
  };
  const curtains = Math.round(26 * big), roots = Math.round(24 * big);
  for (let n = 0, tries = 0; n < curtains && tries < 900; tries++) {
    const l = lumps[Math.floor(rnd() * lumps.length)], x = l.c[0] + range(-0.8, 0.8) * l.r, z = l.c[2] + range(-0.8, 0.8) * l.r, y = under(x, z, l.c[1]);
    if (y === null || y < B + H * 0.3) continue;
    let free = 0;
    while (free < H * 0.3 && probe(field, field.d, x, y - free - 0.6, z) > 0.15) free += 0.5;
    if (free < 1.6) continue;
    tubes.push(hang([x, y, z], free * range(0.45, 1), 0.05 * Math.sqrt(big), true, rnd));
    n++;
  }
  for (let n = 0, tries = 0; n < roots && tries < 900; tries++) {
    const a = rnd() * 6.283, t = range(0.03, 0.45), [ax, az] = axis(t), r = R * curve(profile, t) * range(0, 0.95), x = ax + Math.cos(a) * r, z = az + Math.sin(a) * r, y = under(x, z, B + H * t);
    if (y === null || y > B + H * 0.45) continue;
    tubes.push(hang([x, y, z], H * 0.05 + H * 0.2 * rnd() ** 1.6, range(0.03, 0.075) * big, false, rnd));
    n++;
  }
  return { field, stone, lumps, tubes, wood: 0 };
};

const middleOf = (index: number, t: number): P3 => {
  const { rocks, seed } = CONFIG.world.islands, rock = rocks[index], [x, z] = middleLine(rock, seed + index * 211)(t);
  return [x, rock.bottom + rock.height * t, z];
};

/** Braided roots under a coat of moss, sagging under their own weight. */
export const bridgeSolid = (index: number): Solid => {
  const { rocks, bridges, seed: base } = CONFIG.world.islands, b = bridges[index], seed = base + 5000 + index * 97, rnd = random(seed), range = (p: number, q: number) => p + (q - p) * rnd();
  const find = (name: string) => rocks.findIndex((r) => r.name === name);
  const p = middleOf(find(b.from), b.at), q: P3 = typeof b.to === 'string' ? middleOf(find(b.to), b.toAt ?? 0.2) : [b.to.x, b.to.y, b.to.z];
  const N = 40, along: P3[] = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N, side = 0.9 * Math.sin(t * 5 + index), nx = -(q[2] - p[2]), nz = q[0] - p[0], l = Math.hypot(nx, nz);
    return [mix(p[0], q[0], t) + (nx / l) * side, mix(p[1], q[1], t) - b.sag * 4 * t * (1 - t), mix(p[2], q[2], t) + (nz / l) * side];
  });
  const m = b.radius * 3.2 + 2, lo = [0, 1, 2].map((i) => Math.min(...along.map((v) => v[i])) - m) as P3, hi = [0, 1, 2].map((i) => Math.max(...along.map((v) => v[i])) + m) as P3;
  const field = makeField([lo, hi], 0.3);
  // Three strands wind around the line, and thicken where they grow into the stone.
  const strands = [0, 1, 2].map((s) => along.map((c, i): P3 & { r?: number } => {
    const t = i / N, d = along[Math.min(N, i + 1)], e = along[Math.max(0, i - 1)], dir = [d[0] - e[0], d[1] - e[1], d[2] - e[2]], l = Math.hypot(...dir), flat = Math.hypot(dir[0], dir[2]);
    const u = [-dir[2] / flat, 0, dir[0] / flat], v = [(-dir[1] * dir[0]) / (l * flat), flat / l, (-dir[1] * dir[2]) / (l * flat)], a = (s / 3) * 6.283 + t * 9 + 0.5 * Math.sin(t * 11 + s), w = b.radius * (0.52 + 0.5 * (2 * t - 1) ** 4);
    return [0, 1, 2].map((k) => c[k] + (u[k] * Math.cos(a) + v[k] * Math.sin(a)) * w) as P3;
  }));
  for (const line of strands) for (let i = 0; i < N; i++) {
    const a = line[i], c = line[i + 1], t = (i + 0.5) / N, r = b.radius * (0.5 + 0.55 * (2 * t - 1) ** 4), g = r * 1.4 + 0.8, dir = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], ll = dir[0] ** 2 + dir[1] ** 2 + dir[2] ** 2;
    each(field, [0, 1, 2].map((k) => Math.min(a[k], c[k]) - g) as P3, [0, 1, 2].map((k) => Math.max(a[k], c[k]) + g) as P3, (x, y, z, at) => {
      const h = clamp(((x - a[0]) * dir[0] + (y - a[1]) * dir[1] + (z - a[2]) * dir[2]) / ll, 0, 1);
      field.d[at] = melt(field.d[at], Math.hypot(x - a[0] - dir[0] * h, y - a[1] - dir[1] * h, z - a[2] - dir[2] * h) - r * (1 + 0.22 * noise3(x / 1.4, y / 1.4, z / 1.4, seed + 1)), 0.25);
    });
  }
  const stone = field.d.slice(), lumps: Lump[] = [];
  for (let i = 1; i < N; i++) for (let n = 0; n < 2; n++) {
    const c = along[i], r = b.radius * range(0.45, 0.85), side = range(-0.55, 0.55) * b.radius;
    lumps.push({ c: [c[0] + side, c[1] + b.radius * range(0.5, 0.95), c[2] + range(-0.55, 0.55) * b.radius], r, hue: clamp(0.3 + 0.5 * noise2(c[0] / 7, c[2] / 7, seed + 20) + range(-0.1, 0.1), 0.04, 0.66) });
  }
  addLumps(field, lumps, seed);
  const tubes = Array.from({ length: Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) * 1.05) }, () => {
    const t = range(0.06, 0.94), c = along[Math.round(t * N)], leafy = rnd() < 0.55;
    return hang([c[0] + range(-0.7, 0.7) * b.radius, c[1] - b.radius * 0.7, c[2] + range(-0.7, 0.7) * b.radius], range(1.2, 5.5), leafy ? 0.04 : range(0.025, 0.06), leafy, rnd);
  });
  return { field, stone, lumps, tubes, wood: 1 };
};

/** A group of slim towers that stand on the ground, each with a round, overgrown head. Seen from far away only. */
export const needleSolid = (rock: Rock, index: number): Solid => {
  const seed = CONFIG.world.islands.seed + index * 211, rnd = random(seed), range = (a: number, b: number) => a + (b - a) * rnd(), { x: X, z: Z, bottom: B, height: H, radius: R } = rock;
  const field = makeField([[X - R * 1.5, B - 3, Z - R * 1.5], [X + R * 1.5, B + H * 1.08 + 6, Z + R * 1.5]], R / 30);
  // The tallest stands near the middle, and lower ones around it.
  const towers = Array.from({ length: 8 }, (_, i) => { const a = i * 2.39996 + range(-0.4, 0.4), off = i ? R * (0.3 + 0.085 * i) : 0; return { x: X + Math.cos(a) * off, z: Z + Math.sin(a) * off, r: R * (i ? range(0.13, 0.21) : 0.22), h: H * (i ? range(0.36, 0.86) : 1), lean: [range(-0.05, 0.05), range(-0.05, 0.05)] }; });
  everywhere(field, (x, y, z, at) => {
    let d = 1e3;
    for (const t of towers) {
      const s = (y - B) / t.h, dx = x - t.x - t.lean[0] * (y - B), dz = z - t.z - t.lean[1] * (y - B), off = Math.hypot(dx, dz);
      if (off > t.r * 3) continue;
      const a = Math.atan2(dz, dx), c = clamp(s, 0, 1), wide = (1 + 0.7 * (1 - c) ** 4 - 0.14 * Math.sin(Math.PI * clamp(c * 1.3, 0, 1)) + 0.16 * noise2(c * 5, t.x, seed + 1)) * (1 - c ** 6) ** 0.55;
      const furrow = 0.12 * Math.abs(noise2(Math.cos(a) * 2.6 + t.x, Math.sin(a) * 2.6, seed + 2)) * 2;
      d = melt(d, Math.max((off - t.r * wide * (1.06 - furrow)) * 0.9, (y - B - t.h) * 0.8), R * 0.06);
    }
    const layer = hash1(Math.floor((y + 1.5 * noise2(x / 14, z / 14, seed + 3)) / 2.6), seed) - 0.45;
    field.d[at] = d < 6 ? d - 0.6 * layer - 0.9 * noise3(x / 4, y / 7, z / 4, seed + 4) : d;
  });
  const stone = field.d.slice(), lumps: Lump[] = [];
  for (const t of towers) for (let n = 0; n < 15; n++) {
    const s = n < 7 ? range(0.93, 1.01) : 1 - rnd() ** 1.4 * 0.75, a = rnd() * 6.283, r = t.r * range(0.3, 0.58) * (n < 7 ? 1 : 0.7), y = B + t.h * s, cx = t.x + t.lean[0] * (y - B), cz = t.z + t.lean[1] * (y - B);
    let off = n < 7 ? t.r * range(0, 0.6) : t.r * 2;
    if (n >= 7) while (off > 0 && probe(field, stone, cx + Math.cos(a) * off, y, cz + Math.sin(a) * off) > 0) off -= 0.4;
    lumps.push({ c: [cx + Math.cos(a) * off, y, cz + Math.sin(a) * off], r, hue: clamp(0.3 + 0.3 * noise2(cx / 9, y / 12, seed + 20), 0.05, 0.6) });
  }
  addLumps(field, lumps, seed);
  return { field, stone, lumps, tubes: [], wood: 0 };
};

/**
 * The great arch over the lake. Its layers of stone follow the curve, as if a whole hill had once been around it, and pieces have
 * broken off along its sides. People can walk on top. A single old root winds around it from foot to foot.
 */
export const archSolid = (): Solid => {
  const seed = CONFIG.world.islands.seed + 12000, rnd = random(seed), range = (a: number, b: number) => a + (b - a) * rnd(), N = 96, line = Array.from({ length: N + 1 }, (_, i) => archAt(i / N));
  const m = 8.5, field = makeField([[Math.min(...line.map((p) => p.x)) - m, -15, Math.min(...line.map((p) => p.z)) - m], [Math.max(...line.map((p) => p.x)) + m, Math.max(...line.map((p) => p.y)) + m, Math.max(...line.map((p) => p.z)) + m]], 0.42);
  /** Along the arch, to its side, and out from its middle: `v` above 0 is its back, below 0 its underside. */
  const local = (x: number, y: number, z: number): { i: number; k: number; u: number; v: number; r: number } => {
    let best = 1e9, i = 0;
    const from = Math.max(0, Math.floor((alongArch(x, z) - 0.17) * N)), to = Math.min(N, Math.ceil((alongArch(x, z) + 0.17) * N));
    for (let j = from; j <= to; j++) { const p = line[j], d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; i = j; } }
    const p = line[i], a = line[Math.max(0, i - 1)], b = line[Math.min(N, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), tx = (b.x - a.x) / l, ty = (b.y - a.y) / l, tz = (b.z - a.z) / l, flat = Math.hypot(tx, tz);
    const sx = -tz / flat, sz = tx / flat, nx = (-ty * tx) / flat, ny = flat, nz = (-ty * tz) / flat, dx = x - p.x, dy = y - p.y, dz = z - p.z;
    return { i, k: dx * tx + dy * ty + dz * tz, u: dx * sx + dz * sz, v: dx * nx + dy * ny + dz * nz, r: p.r };
  };
  everywhere(field, (x, y, z, at) => {
    const near = archAt(alongArch(x, z));
    if (Math.hypot(x - near.x, z - near.z) > 14) return;
    const { i, k, u, v, r } = local(x, y, z), t = i / N, end = i === 0 ? -k : i === N ? k : -1e3, high = r * 0.74;
    // Layers that follow the curve, and blocks that have come loose from its sides and below.
    const l = (v + 0.5 * noise2(t * 9, u / 5, seed + 1)) / 0.95, n = Math.floor(l), layer = mix(hash1(n, seed), hash1(n + 1, seed), smooth(0.76, 1, l - n)) - 0.45;
    const w = t * 96, block = Math.round(noise3(w / 3.4, v / 2, u / 3.6, seed + 2) * 3) / 3, bite = smooth(0.32, 0.62, noise2(w / 7.5, u > 0 ? 3 : 9, seed + 3)) * 1.5;
    const side = Math.abs(u) - r * (0.92 - 0.2 * (v / high)) + bite, top = v - high * (0.78 + 0.1 * noise2(w / 9, u / 4, seed + 4)), low = -v - high * (0.95 - 0.35 * (u / r) ** 2 + 0.25 * noise2(w / 6, u / 5, seed + 5));
    let d = Math.max(-melt(-side, -top, 1.4), low);
    d = -melt(-d, -low, 1.8);
    // Feet find a level way along its back.
    const back = smooth(0.35, 0.8, v / high);
    d -= (0.55 * layer + 0.6 * block) * (1 - 0.85 * back) + 0.12 * noise3(x / 1.1, y / 1.1, z / 1.1, seed + 6);
    field.d[at] = Math.max(d, end);
  });
  const stone = field.d.slice(), lumps: Lump[] = [], tubes: Tube[] = [];
  const on = (t: number, u: number, v: number): P3 => {
    const i = clamp(t, 0, 1), p = archAt(i), a = archAt(Math.max(0, i - 0.01)), b = archAt(Math.min(1, i + 0.01)), l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), tx = (b.x - a.x) / l, ty = (b.y - a.y) / l, tz = (b.z - a.z) / l, flat = Math.hypot(tx, tz);
    return [p.x + (-tz / flat) * u + ((-ty * tx) / flat) * v, p.y + flat * v, p.z + (tx / flat) * u + ((-ty * tz) / flat) * v];
  };
  // Bushes in groups along both edges and down the sides, with a way left open in the middle.
  for (let n = 0; n < 330; n++) {
    const t = range(0.05, 0.95), p = archAt(t), s = n % 2 ? 1 : -1, thick = noise2(t * 13, s * 4, seed + 7) + 0.25 * noise2(t * 31, s * 7, seed + 8);
    if (thick < -0.12 + 0.3 * rnd()) continue;
    const down = rnd() ** 2.2 * 1.5, steep = Math.abs(2 * t - 1) ** 3, u = s * p.r * range(0.62, 0.98) * (1 - 0.1 * down), v = p.r * 0.74 * (0.72 - down);
    lumps.push({ c: on(t, u, v), r: range(0.6, 1.5) * (1 - 0.25 * down) * (1 + 0.4 * steep), hue: clamp(0.34 + 0.5 * noise2(t * 8, s, seed + 20) + range(-0.1, 0.1), 0.05, 0.68) });
  }
  addLumps(field, lumps, seed);
  // Curtains of vines below, long ones in the middle and none where people would run into them.
  for (let n = 0; n < 130; n++) {
    const t = range(0.12, 0.88), p = archAt(t), curtain = noise2(t * 17, 2.2, seed + 9);
    if (curtain < -0.05 + 0.25 * rnd()) continue;
    const u = range(-0.85, 0.85) * p.r, from = on(t, u, -p.r * 0.3);
    let y = from[1];
    while (y > from[1] - 9 && probe(field, field.d, from[0], y, from[2]) < 0) y -= 0.25;
    const long = Math.min(y + 12 - 5.5, range(2, 10.5) * (0.55 + 0.9 * clamp(curtain + 0.3, 0, 1)));
    if (long > 1.2) tubes.push(hang([from[0], y, from[2]], long, 0.055, rnd() < 0.72, rnd));
  }
  // The root lies close to the stone all the way.
  const ropes: Tube[] = [0, 1].map((which) => {
    const points: P3[] = [], radii: number[] = [], K = 120;
    for (let i = 0; i <= K; i++) {
      const t = 0.03 + (0.94 * i) / K, p = archAt(t), a = 1.2 + which * 0.5 + t * 11 + 0.5 * Math.sin(t * 23 + which * 2), out: P3 = on(t, Math.cos(a) * p.r * 1.35, Math.sin(a) * p.r * 1.2), mid = on(t, 0, 0);
      let q = 1;
      while (q > 0.3 && probe(field, stone, ...([0, 1, 2].map((c) => mid[c] + (out[c] - mid[c]) * q) as P3)) > 0.02) q -= 0.02;
      q += (which ? 0.14 : 0.24) / Math.hypot(out[0] - mid[0], out[1] - mid[1], out[2] - mid[2]);
      points.push([0, 1, 2].map((c) => mid[c] + (out[c] - mid[c]) * q) as P3);
      radii.push((which ? 0.24 : 0.46) * (1 + 0.25 * Math.sin(t * 31 + which)) * (0.7 + 0.6 * Math.abs(2 * t - 1)));
    }
    // Evened out, so that it bridges small gaps instead of following every step of the stone.
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < K; i++) for (let c = 0; c < 3; c++) points[i][c] = (points[i - 1][c] + points[i][c] * 2 + points[i + 1][c]) / 4;
    return { points, radii, leafy: which === 1, phase: rnd() };
  });
  return { field, stone, lumps, tubes, ropes, wood: 0 };
};

/** Small hovering stones: pointed below, with a cap of moss. Unit size. */
export const pebbleSolid = (index: number): Solid => {
  const seed = CONFIG.world.islands.seed + 8000 + index * 53, rnd = random(seed), field = makeField([[-1.5, -2.2, -1.5], [1.5, 1.4, 1.5]], 0.085);
  const planes = Array.from({ length: 8 }, () => { const a = rnd() * 6.283, y = rnd() * 0.7 - 0.45, r = Math.sqrt(1 - y * y); return [r * Math.cos(a), y, r * Math.sin(a), 0.6 + rnd() * 0.25]; });
  everywhere(field, (x, y, z, at) => {
    const t = clamp((y + 1.9) / 2.5, 0, 1), r = curve(PROFILES[index % 2 ? 'carrot' : 'bulb'], t) * 0.95;
    let d = Math.max((Math.hypot(x, z) - r) * 0.85, y - 0.6, -1.9 - y);
    for (const [px, py, pz, w] of planes) d = -melt(-d, -(x * px + y * py + z * pz - w), 0.06);
    field.d[at] = d + 0.07 * noise3(x * 2.4, y * 2, z * 2.4, seed + 1) + 0.03 * noise3(x * 6, y * 5, z * 6, seed + 2);
  });
  const stone = field.d.slice(), lumps: Lump[] = Array.from({ length: 7 }, () => { const a = rnd() * 6.283, r = rnd() ** 0.5 * 0.75; return { c: [Math.cos(a) * r, 0.42 + rnd() * 0.16, Math.sin(a) * r] as P3, r: 0.24 + rnd() * 0.16, hue: 0.3 }; });
  for (const { c, r } of lumps) everywhere(field, (x, y, z, at) => { field.d[at] = melt(field.d[at], Math.hypot(x - c[0], y - c[1], z - c[2]) - r, 0.12); });
  return { field, stone, lumps, tubes: [], wood: 0 };
};

/**
 * The bridge people walk on. Five roots lie side by side, worn level by feet; thicker ones carry them from below,
 * and others grow along both sides as handrails, held by loops that pass under the path.
 */
export const walkwaySolid = (): Solid => {
  const { width, rail } = CONFIG.world.islands.garden.bridge, half = width / 2, seed = CONFIG.world.islands.seed + 9000, rnd = random(seed), range = (a: number, b: number) => a + (b - a) * rnd();
  const N = 240, line = walkway(N), xs = line.map((s) => s.x), ys = line.map((s) => s.y), zs = line.map((s) => s.z), m = 3;
  const field = makeField([[Math.min(...xs) - m, Math.min(...ys) - 3.6, Math.min(...zs) - 0.6], [Math.max(...xs) + m, Math.max(...ys) + 1.2, Math.max(...zs) + 0.8]], 0.15);
  /** Along, aside and above the path. */
  const local = (x: number, y: number, z: number): { t: number; u: number; v: number } => {
    const t = clamp(alongBridge(x, z), 0, 1), i = Math.min(N - 1, Math.floor(t * N)), k = t * N - i, p = line[i], q = line[i + 1];
    return { t, u: (x - mix(p.x, q.x, k)) * mix(p.sx, q.sx, k) + (z - mix(p.z, q.z, k)) * mix(p.sz, q.sz, k), v: y - mix(p.y, q.y, k) };
  };
  const spread = (t: number) => 1 + 0.55 * smooth(0.06, 0, t) + 0.25 * smooth(0.94, 1, t); // the roots fan out where they grow into the ground
  everywhere(field, (x, y, z, at) => {
    const { t, u, v } = local(x, y, z);
    if (Math.abs(u) > 2.6 || v > 1 || v < -3.4) return;
    const w = t * LENGTH, past = Math.max(0, -alongBridge(x, z), alongBridge(x, z) - 1) * LENGTH;
    let top = 1e3, under = 1e3;
    for (let i = 0; i < 5; i++) {
      const r = 0.29 + 0.045 * Math.sin(w * 0.8 + i * 1.9), a = ((i - 2) * 0.4 + 0.11 * Math.sin(w * 0.55 + i * 2.1)) * spread(t);
      top = melt(top, Math.hypot(u - a, v + 0.2 + 0.05 * Math.sin(w * 0.43 + i * 1.7)) - r, 0.12);
    }
    // Moss and soil have filled the gaps between them. Feet, and centuries, have worn the path smooth.
    top = melt(top, Math.max(Math.abs(u) - half * 0.72, Math.abs(v + 0.34) - 0.27), 0.1);
    top = Math.max(top, v - 0.03 * noise2(x / 0.9, z / 0.9, seed + 2));
    for (let i = 0; i < 3; i++) {
      const a = 0.5 * Math.sin(w * 0.31 + i * 2.09), dive = 1.5 * smooth(0.84, 1, t) + 0.9 * smooth(0.2, 0.02, t);
      under = melt(under, Math.hypot(u - a * spread(t), v + 0.62 + 0.17 * Math.cos(w * 0.31 + i * 2.09) + dive * (0.6 + 0.4 * i)) - (0.33 + 0.14 * smooth(0.8, 1, t) + 0.12 * smooth(0.2, 0, t)) * (1 + 0.16 * noise3(x / 1.3, y / 1.3, z / 1.3, seed + 1)), 0.2);
    }
    field.d[at] = Math.max(melt(top, Math.max(under, v + 0.05), 0.22), past - 0.4);
  });
  const stone = field.d.slice(), lumps: Lump[] = [], on = (t: number, u: number, v: number): P3 => { const s = step(clamp(t, 0, 1)); return [s.x + s.sx * u, s.y + v, s.z + s.sz * u]; };
  for (let i = 0; i < 74; i++) {
    const t = range(0.06, 0.95), side = i % 2 ? 1 : -1, r = range(0.2, 0.44);
    if (noise2(t * 9, side * 3, seed + 5) < -0.25) continue;
    lumps.push({ c: on(t, side * range(half * 0.98, half * 1.16), range(-0.55, -0.12)), r, hue: clamp(0.34 + 0.5 * noise2(t * 6, side, seed + 20) + range(-0.1, 0.1), 0.06, 0.66) });
  }
  addLumps(field, lumps, seed);
  // Nothing grows into the path.
  everywhere(field, (x, y, z, at) => { const { u, v } = local(x, y, z); if (v > 0.03) field.d[at] = Math.max(field.d[at], Math.min(half + 0.04 - Math.abs(u), v - 0.03)); });

  const ropes: Tube[] = [], rope = (points: P3[], radius: (i: number) => number, leafy: boolean) => ropes.push({ points, radii: points.map((_, i) => radius(i)), leafy, phase: rnd() });
  const n = Math.round(LENGTH / 0.55);
  for (const side of [-1, 1]) {
    // The rail grows out of the ground beside the path, and into the hedge at the other end.
    const lift = (t: number) => smooth(0, 0.075, t) * smooth(1.004, 0.945, t), flare = (t: number) => 0.75 * smooth(0.075, 0, t) + 1.05 * smooth(0.945, 1, t);
    const wave = (t: number, k: number) => Math.sin(t * LENGTH * 0.9 + side * 1.3 + k * 2) * 0.05 + 0.05 * Math.sin(t * LENGTH * 0.37 + k);
    const run = (height: number, k: number, r: number, leafy: boolean) => rope(Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return on(t, side * (half + 0.12 + flare(t) + wave(t, k)), (height + wave(t, k + 3) * 1.4 - 0.05 * Math.sin((t * LENGTH * Math.PI) / 1.6) ** 2) * lift(t) - 0.25 * (1 - lift(t))); }), (i) => r * (1 + 0.18 * Math.sin(i * 1.3 + k)), leafy);
    run(rail, 0, 0.085, true);
    run(rail - 0.05, 2.6, 0.045, true);
    run(rail * 0.5, 1.1, 0.045, false);
  }
  const loops = Math.round(LENGTH / 1.6);
  for (let i = 1; i < loops; i++) {
    const t = i / loops, skew = range(-0.6, 0.6) / LENGTH, w = half + 0.12, low = t < 0.12 || t > 0.93;
    if (t < 0.05 || t > 0.95) continue;
    const at = (u: number, v: number, k: number) => on(t + skew * k, u, v), radius = range(0.035, 0.058);
    const shape: [number, number][] = low ? [[-w, rail], [-w * 1.03, 0.45], [-w * 0.98, -0.1], [-w * 0.9, -0.4]] : [[-w, rail], [-w * 1.05, 0.5], [-w * 1.02, 0], [-w * 0.86, -0.5], [-w * 0.4, -0.92], [w * 0.4, -0.92], [w * 0.86, -0.5], [w * 1.02, 0], [w * 1.05, 0.5], [w, rail]];
    rope(shape.map(([u, v], j) => at(u, v, (j / (shape.length - 1)) * 2 - 1)), () => radius, false);
    if (low) rope(shape.map(([u, v], j) => at(-u, v, (j / (shape.length - 1)) * 2 - 1)), () => radius, false);
    // Some have another beside them that crosses over.
    if (rnd() < 0.55) for (const side of [-1, 1]) if (rnd() < 0.6) rope([0, 1, 2, 3].map((j) => on(t + ((j / 3) * 1.25 * (i % 2 ? 1 : -1)) / LENGTH, side * (w + 0.03 * Math.sin(j * 2)), rail - (rail + 0.15) * (j / 3))), () => radius * 0.75, false);
  }
  const tubes = Array.from({ length: 52 }, () => { const t = range(0.36, 0.93), leafy = rnd() < 0.6; return hang(on(t, range(-0.85, 0.85) * half, -0.75), range(0.8, 4.2) * (leafy ? 1.15 : 1), leafy ? 0.035 : range(0.022, 0.05), leafy, rnd); });
  return { field, stone, lumps, tubes, ropes, wood: 1 };
};
