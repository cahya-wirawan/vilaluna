// The body of a reedstrider: a slim trunk, a long neck, stilts for legs, and a mantle of plumes that look like reeds in the wind.
import type { InstancedBufferGeometry } from 'three/webgpu';
import { random } from '../world/noise.ts';
import { ball, between, cast, clamp, cross, lerp, limb, melt, openness, plus, Sculpture, slope, smooth, unit, type Four, type Point, type Tag, type Volume } from './sculpt.ts';
import { BILL, EYE, EYE_RADIUS, joint, JOINTS, LEGS, NECK, NECK_LENGTH, onNeck } from './striderBody.ts';

/** What a point belongs to. The material reads the same numbers. */
export const PART = { body: 0, leg: 1, throat: 2, eye: 3, plume: 4, crest: 5 };
interface Detail { every: number; sides: number; leg: number; legSides: number; toes: boolean; plumes: number; steps: number; wide: number; crest: [number, number]; eye: number }
const LEVELS: Detail[] = [
  { every: 1, sides: 12, leg: 5, legSides: 7, toes: true, plumes: 230, steps: 4, wide: 1, crest: [4, 12], eye: 8 },
  { every: 2, sides: 8, leg: 3, legSides: 5, toes: true, plumes: 80, steps: 2, wide: 1.7, crest: [1, 8], eye: 0 },
  { every: 4, sides: 5, leg: 1, legSides: 3, toes: false, plumes: 26, steps: 1, wide: 3, crest: [1, 3], eye: 0 },
];

const HEAD = JOINTS[joint('head')], on = (p: Point): Point => plus(HEAD, p), NECK0 = joint('neck0'), neckRadius = (t: number) => lerp(0.082, 0.042, smooth(0, 0.62, t));
const trunk: Volume[] = [
  { blend: 0.2, field: ball([0, 1.9, 0.3], [0.17, 0.185, 0.42]) },
  { blend: 0.2, field: ball([0, 1.9, -0.17], [0.175, 0.22, 0.4]) },
  { blend: 0.2, field: limb([0, 1.93, -0.34], onNeck(0.12), 0.165, 0.076) },
  { blend: 0.16, field: limb([0, 1.92, 0.58], [0, 1.8, 0.95], 0.115, 0.03) },
  ...[-1, 1].flatMap((s): Volume[] => [
    { blend: 0.14, field: ball([s * 0.115, 1.76, 0.29], [0.085, 0.2, 0.15]) },
    { blend: 0.14, field: ball([s * 0.105, 1.78, -0.27], [0.075, 0.19, 0.11]) },
  ]),
];
const neck: Volume[] = Array.from({ length: NECK }, (_, i) => ({ blend: 0.05, field: limb(onNeck(i / NECK), onNeck((i + 1) / NECK), neckRadius(i / NECK), neckRadius((i + 1) / NECK)) }));
const head: Volume[] = [
  { blend: 0.06, field: ball(on([0, 0.018, -0.045]), [0.058, 0.058, 0.098]) },
  { blend: 0.05, field: limb(on([0, -0.002, -0.09]), on([0, -0.038, -0.26]), 0.044, 0.02) },
  { blend: 0.04, field: limb(on([0, -0.038, -0.26]), on([0, -0.066, -0.36]), 0.02, 0.0155) },
  { blend: 0.03, field: limb(on([0, -0.066, -0.36]), on(BILL), 0.0155, 0.008) },
  ...[-1, 1].map((s): Volume => ({ blend: 0.03, field: ball(on([s * EYE[0] * 0.86, EYE[1] + 0.006, EYE[2]]), [0.022, 0.032, 0.038]) })),
];
const body = melt([...trunk, ...neck, ...head]);

/** Tail, trunk, neck, head, bill. Each point says how far along the animal it lies: the neck runs from 0.3 to 0.8. */
const spine: { p: Point; along: number }[] = [
  ...([[1.812, 0.9], [1.845, 0.8], [1.88, 0.69], [1.9, 0.57], [1.905, 0.45], [1.905, 0.33], [1.905, 0.21], [1.905, 0.09], [1.905, -0.03], [1.905, -0.14], [1.915, -0.25], [1.94, -0.35], [1.98, -0.43]] as const).map(([y, z], i) => ({ p: [0, y, z] as Point, along: (i / 13) * 0.3 })),
  ...Array.from({ length: 21 }, (_, i) => ({ p: onNeck(0.02 + (i / 20) * 0.94), along: 0.3 + (i / 20) * 0.5 })),
  ...([[0.012, -0.03], [0.014, -0.06], [0.008, -0.095], [-0.004, -0.125], [-0.018, -0.165], [-0.034, -0.24], [-0.052, -0.31], [-0.072, -0.375], [-0.101, -0.432]] as const).map(([y, z], i) => ({ p: on([0, y, z]), along: 0.83 + (i / 8) * 0.17 })),
];

const pair = (a: number, b: number, share: number): [number, number, number] => (share > 0.999 ? [b, b, 0] : share < 0.001 ? [a, a, 0] : [a, b, share]);
/** Which two joints carry a point of trunk or neck. */
const held = (p: Point, along: number): [number, number, number] => {
  if (along > 0.82) return [joint('head'), joint('head'), 0];
  const o = JOINTS[NECK0], t = ((p[1] - o[1]) * (HEAD[1] - o[1]) + (p[2] - o[2]) * (HEAD[2] - o[2])) / NECK_LENGTH / (NECK_LENGTH / NECK) - 0.5;
  if (t > -1 && along > 0.2) { const j = Math.floor(t); return pair(j < 0 ? joint('chest') : NECK0 + Math.min(j, NECK), NECK0 + Math.min(j + 1, NECK), t - j); }
  if (p[2] > 0.74) return pair(joint('tail0'), joint('tail1'), smooth(0.78, 1.02, p[2]));
  if (p[2] > 0.45) return pair(joint('hips'), joint('tail0'), smooth(0.46, 0.72, p[2]));
  return pair(joint('hips'), joint('chest'), smooth(0.34, -0.2, p[2]));
};

export const striderGeometry = (level: number): InstancedBufferGeometry => {
  const L = LEVELS[level], S = new Sculpture(), rnd = random(4021), tag = (kind: number, along: number, across: number, shade: number, hold: readonly [number, number, number], chance = 0.5): Tag => ({ part: [kind, along, across, shade] as Four, more: [...hold, chance] as Four });
  const line = spine.filter((_, i) => i % L.every === 0 || i === spine.length - 1);
  S.wrap(body, line.map((s) => s.p), L.sides, (p, _a, round, n) => {
    let along = 0, least = 9;
    for (const s of spine) { const d = (s.p[1] - p[1]) ** 2 + (s.p[2] - p[2]) ** 2; if (d < least) { least = d; along = s.along; } }
    return tag(PART.body, along, round, openness(body, p, n, 0.05), held(p, along));
  }, { most: 0.34 });

  const lantern = ball(on([0, -0.05, 0.012]), [0.034, 0.05, 0.07]), T = joint('throat');
  if (level < 2) S.wrap(lantern, (level ? [0.05, 0.012, -0.03] : [0.066, 0.045, 0.012, -0.021, -0.042]).map((z) => on([0, -0.05, z])), L.sides, (_p, along) => tag(PART.throat, along, 0, 1, [T, T, 0]));
  if (L.eye) for (const s of [-1, 1]) {
    const c = on([s * EYE[0], EYE[1], EYE[2]]), H = joint('head');
    S.wrap(ball(c, [EYE_RADIUS, EYE_RADIUS, EYE_RADIUS]), [-0.7, 0, 0.7].map((k) => plus(c, [0, 0, k * EYE_RADIUS])), L.eye, (p) => {
      const o = unit(plus(p, c, -1)); // looking outward and a little ahead
      return tag(PART.eye, o[1], Math.hypot(o[0] - s * 0.86, o[1] - 0.05, o[2] + 0.5), 1, [H, H, 0]);
    });
  }

  LEGS.forEach((_, n) => {
    const first = joint('foreL0') + n * 4, [hip, knee, ankle, foot] = [0, 1, 2, 3].map((i) => JOINTS[first + i]), sole = plus(foot, [0, 0.022, 0]);
    const volumes: Volume[] = [
      { blend: 0.05, field: limb(hip, between(hip, knee, 0.75), n < 2 ? 0.07 : 0.082, 0.032) },
      { blend: 0.03, field: limb(between(hip, knee, 0.7), knee, 0.034, 0.029) },
      { blend: 0.03, field: limb(knee, ankle, 0.0265, 0.0185) }, { blend: 0.025, field: ball(knee, [0.031, 0.038, 0.036]) },
      { blend: 0.03, field: limb(ankle, sole, 0.0185, 0.0145) }, { blend: 0.025, field: ball(ankle, [0.0265, 0.034, 0.031]) }, { blend: 0.02, field: ball(sole, [0.02, 0.018, 0.022]) },
    ], thin = melt(volumes), whole = melt([...trunk, ...volumes]);
    const stops: { p: Point; along: number; hold: [number, number, number] }[] = [];
    [[hip, knee], [knee, ankle], [ankle, sole]].forEach(([from, to], i) => {
      const steps = level === 0 ? [0, 0.07, 0.3, 0.6, 0.88] : level === 1 ? [0, 0.12, 0.8] : i ? [0] : [0, 0.6];
      for (const t of steps) stops.push({ p: between(from, to, t), along: (i + t) / 3, hold: t < 0.1 && i ? pair(first + i - 1, first + i, t ? 0.86 : 0.5) : t > 0.85 ? pair(first + i, first + i + 1, 0.14) : [first + i, first + i, 0] });
    });
    stops.push({ p: sole, along: 1, hold: pair(first + 2, first + 3, 0.5) });
    S.wrap(thin, stops.map((s) => s.p), L.legSides, (p, along, _r, nor) => {
      const s = stops[Math.round(along * (stops.length - 1))];
      return tag(PART.leg, s.along, n < 2 ? 0 : 1, openness(whole, p, nor, 0.05), s.hold);
    }, { whole, most: 0.11, open: [true, false], aside: [1, 0, 0.001] });
    if (!L.toes) return;
    for (const [angle, long] of [[-0.5, 0.25], [0.02, 0.3], [0.52, 0.25], [Math.PI, 0.12]] as const) {
      const way: Point = [Math.sin(angle), 0, -Math.cos(angle)], bone = (t: number, y: number) => plus(plus(foot, way, long * t), [0, y, 0]), toe = melt([{ blend: 0.01, field: limb(bone(0, 0.02), bone(0.45, 0.021), 0.0145, 0.0115) }, { blend: 0.01, field: limb(bone(0.45, 0.021), bone(1, 0.005), 0.0115, 0.004) }]);
      S.wrap(toe, (level ? [0, 0.5, 0.97] : [0, 0.25, 0.45, 0.72, 0.97]).map((t) => bone(t, t < 0.45 ? 0.02 : lerp(0.021, 0.006, (t - 0.45) / 0.55))), level ? 3 : 4, (_p, along) => tag(PART.leg, 1 + along, 0, 0.9, [first + 3, first + 3, 0]), { open: [true, false], most: 0.03, aside: [Math.cos(angle), 0, Math.sin(angle)] });
    }
  });

  // Plumes: short on the shoulders, longer toward the tail, and a long train behind.
  const grow = (root: Point, n: Point, way: Point, length: number, width: number, droop: number, hold: readonly [number, number, number], shade: number, pale = 0) => {
    const chance = rnd() * 0.99 + pale, side = unit(cross(way, n)), bow = 0.1 + 0.12 * rnd(), soft = unit(plus(n, way, 0.25));
    S.blade(L.steps, (s) => ({
      p: plus(plus(plus(root, way, length * s), n, length * bow * Math.sin(s * 2.4) - 0.012 * (1 - s)), [0, -1, 0], length * droop * s * s),
      side: [side[0] * width * (0.55 + 0.9 * s) * (1 - s * s * 0.75), side[1] * width * (0.55 + 0.9 * s) * (1 - s * s * 0.75), side[2] * width * (0.55 + 0.9 * s) * (1 - s * s * 0.75)], n: soft,
    }), (s, across) => tag(PART.plume, s, across, shade * lerp(0.62, 1, s), hold, chance));
  };
  for (let i = 0; i < L.plumes; i++) {
    const t = (i + rnd() * 0.9) / L.plumes, z = lerp(-0.42, 0.72, t ** 0.9), centre: Point = [0, z < -0.3 ? 1.95 : 1.905, z], a = Math.PI / 2 + (rnd() * 2 - 1) * lerp(1.15, 1.75, smooth(0, 0.4, t)), out: Point = [Math.cos(a), Math.sin(a), 0];
    const root = cast(body, centre, out, 0.4), n = slope(body, root), down = clamp(1 - n[1]);
    grow(root, n, unit([n[0] * 0.3, -0.12 - down * 0.5 + n[1] * 0.16, 1]), lerp(0.24, 0.58, t) * (0.75 + 0.5 * rnd()), 0.0105 * L.wide * (0.8 + 0.5 * rnd()), 0.12 + 0.3 * down, held(root, 0.1), clamp(0.55 + 0.45 * n[1] + 0.2));
  }
  const train = Math.round(L.plumes * 0.2);
  for (let i = 0; i < train; i++) {
    const a = (i / train) * Math.PI * 2, root: Point = [Math.cos(a) * 0.045, 1.835 + Math.sin(a) * 0.045, 0.8 + 0.1 * rnd()], n = unit([Math.cos(a), Math.sin(a) + 0.5, 0.1]);
    grow(root, n, unit([Math.cos(a) * 0.3, Math.sin(a) * 0.16 - 0.1, 1]), 0.62 + 0.6 * rnd(), 0.012 * L.wide, 0.42, [joint('tail1'), joint('tail1'), 0], 0.85);
  }

  // Breast plumes: long, soft and pale, hanging from the root of the neck.
  const breast = Math.round(L.plumes * 0.24);
  for (let i = 0; i < breast; i++) {
    const t = rnd(), a = -Math.PI / 2 + (rnd() * 2 - 1) * 1.5, out: Point = [Math.cos(a), Math.sin(a) * 0.76, Math.sin(a) * 0.65], root = cast(body, t < 0.45 ? onNeck(0.03 + t * 0.4) : [0, 1.93, -0.42 + (t - 0.45) * 0.28], out, 0.4), n = slope(body, root);
    grow(root, n, unit([n[0] * 0.12, -1, 0.18 + 0.3 * t]), 0.2 + 0.2 * rnd(), 0.0085 * L.wide * (0.8 + 0.5 * rnd()), -0.05, held(root, 0.29), 0.9, 1);
  }

  // Two thin fans along the crown, swept back over the neck. Ribs end in points, with skin hung between them.
  const C = joint('crest'), [rows, ribs] = L.crest;
  for (const s of [-1, 1]) S.sheet(rows, ribs, (t, u) => {
    const tip = ribs % 2 === 0 && Math.round(u * ribs) % 2 ? 0.86 : 1, long = lerp(0.17, 0.4, smooth(-0.1, 0.8, u)) * lerp(1, tip, t * t), a = lerp(1.2, 0.2, u) - 0.55 * t * t, reach = long * t;
    const foot: Point = [s * 0.012, lerp(0.066, 0.034, u * u), lerp(-0.07, 0.055, u)], p = on(plus(foot, [s * (0.1 * t + 0.05 * t * t) * (0.6 + 0.4 * u), Math.sin(a) * reach, Math.cos(a) * reach]));
    return { p, n: unit([s, 0.42 * Math.cos(a), -0.42 * Math.sin(a)]), tag: tag(PART.crest, t, u, 1, [C, C, 0]) };
  });
  return S.geometry();
};
