// Plants of the Lowfen and the Windmoor: thin, veined skins on slender stems. Used by bake-forest.ts.
//
// Unlike the trees of the terraces, each of these is a single mesh per level of detail. Every vertex
// carries its colour, its place on the veins and how the wind moves it (see createSkinMaterial).
import { STEP_SLOPE, STEP_TURN } from '../src/world/crownPlan.ts';
import { add, cross, len, norm, sub, type Rnd, type V3 } from './plants.ts';

const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = (h: string): V3 => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as V3;
const blend = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** `glow`: its own light at night. `thin`: 0 solid, 1 a skin that light passes through; 1 more than that, and it is matt, like the leaves that people walk on. `rib`: place on the veins, a whole number on each one. */
interface Look { tint: V3; glow?: number; thin?: number; rib?: number; edge?: number; ao?: number }
/** `flex`: how freely it moves. `billow`: how far wind fills it like a sail. `dip`: sinks when something passes over the water. */
interface Move { flex?: number; phase?: number; billow?: number; dip?: number }
export interface SkinMesh { position: number[]; normal: number[]; tint: number[]; vein: number[]; sway: number[]; index: number[] }
export interface SkinPlant { height: number; radius: number; trunk: number; levels: SkinMesh[] }

class Builder implements SkinMesh {
  position: number[] = []; normal: number[] = []; tint: number[] = []; vein: number[] = []; sway: number[] = []; index: number[] = [];

  vertex(p: V3, n: V3, k: Look, m: Move): number {
    this.position.push(...p);
    this.normal.push(...n);
    this.tint.push(...k.tint, k.glow ?? 0);
    this.vein.push(k.edge ?? 0, k.rib ?? 0.5, k.thin ?? 0, k.ao ?? 1);
    this.sway.push(m.flex ?? 0, m.phase ?? 0, m.billow ?? 0, m.dip ?? 0);
    return this.position.length / 3 - 1;
  }

  /** A sheet over u and v, both 0..1. */
  sheet(nu: number, nv: number, at: (u: number, v: number) => V3, look: (u: number, v: number) => Look, move: (u: number, v: number) => Move): void {
    const e = 1e-3, base = this.position.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, u0 = Math.max(0, u - e), v0 = Math.max(0, v - e);
      let n = cross(sub(at(Math.min(1, u + e), v), at(u0, v)), sub(at(u, Math.min(1, v + e)), at(u, v0)));
      if (len(n) < 1e-12) n = cross(sub(at(Math.min(1, u + 0.04), v), at(Math.max(0, u - 0.04), v)), sub(at(u, Math.min(1, v + 0.04)), at(u, Math.max(0, v - 0.04))));
      this.vertex(at(u, v), len(n) < 1e-12 ? [0, 1, 0] : norm(n), look(u, v), move(u, v));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      this.index.push(a, b, c, b, d, c);
    }
  }

  tube(points: V3[], radii: number[], sides: number, look: (t: number) => Look, move: (t: number) => Move): void {
    const n = points.length, base = this.position.length / 3;
    const first = norm(sub(points[1], points[0]));
    let u = norm(cross(Math.abs(first[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], first));
    for (let i = 0; i < n; i++) {
      const dir = norm(sub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)])), along = u[0] * dir[0] + u[1] * dir[1] + u[2] * dir[2];
      u = norm(add(u, dir, -along));
      const w = cross(dir, u), t = i / (n - 1);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * TAU, side = add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], w, Math.sin(a));
        this.vertex(add(points[i], side, radii[i]), side, { rib: (k / sides) * Math.max(2, Math.round(radii[0] * 24)), ...look(t) }, move(t));
        if (i && k) { const c = base + i * (sides + 1) + k, f = c - sides - 1; this.index.push(f - 1, f, c - 1, c - 1, f, c); }
      }
    }
  }

  /** A closed, egg-shaped bulb. */
  bulb(c: V3, r: number, h: number, sides: number, rings: number, look: (t: number) => Look, move: Move): void {
    this.sheet(sides, rings, (u, v) => { const a = u * TAU, b = v * Math.PI, q = Math.sin(b) * (0.82 + 0.18 * Math.cos(b)); return [c[0] + Math.sin(a) * r * q, c[1] - Math.cos(b) * h, c[2] + Math.cos(a) * r * q]; }, (u, v) => ({ rib: u * 5, edge: v, ...look(v) }), () => move);
  }

  /** A single leaf: two triangles that meet along its middle. */
  blade(root: V3, tip: V3, width: number, up: V3, look: (t: number) => Look, move: (t: number) => Move, fold = 0.3): void {
    const along = norm(sub(tip, root)), side = norm(cross(along, up)), mid = add(add(root, sub(tip, root), 0.55), up, -fold * width * 0.5), n = norm(cross(side, along));
    const a = this.vertex(root, n, { edge: 0, rib: 0, ...look(0) }, move(0)), t = this.vertex(tip, n, { edge: 1, rib: 0, ...look(1) }, move(1));
    const l = this.vertex(add(mid, side, -width / 2), norm(add(n, side, 0.4)), { edge: 0.7, rib: 0.5, ...look(0.55) }, move(0.55)), r = this.vertex(add(mid, side, width / 2), norm(add(n, side, -0.4)), { edge: 0.7, rib: 0.5, ...look(0.55) }, move(0.55));
    this.index.push(a, r, t, a, t, l);
  }

  /** A hanging or standing thread that always has some width: two crossed ribbons. */
  thread(points: V3[], width: number, look: (t: number) => Look, move: (t: number) => Move, cross = true): void {
    for (const side of (cross ? [[1, 0, 0], [0, 0, 1]] : [[0.7, 0, 0.7]]) as V3[]) {
      const base = this.position.length / 3, n: V3 = [side[2], 0.2, side[0]];
      points.forEach((p, i) => {
        const t = i / (points.length - 1);
        for (const s of [-0.5, 0.5]) this.vertex(add(p, side, s * width), n, { edge: t, rib: 0.5, ...look(t) }, move(t));
        if (i) { const c = base + i * 2; this.index.push(c - 2, c - 1, c, c, c - 1, c + 1); }
      });
    }
  }
}

const curve = (n: number, at: (t: number) => V3): V3[] => Array.from({ length: n + 1 }, (_, i) => at(i / n));
const LEVELS = [0, 1, 2] as const;
type Level = (typeof LEVELS)[number];
/** Every level is grown from the same numbers, so that it keeps its shape. */
const levels = (seed: () => Rnd, grow: (b: Builder, level: Level, rnd: Rnd) => void): SkinMesh[] => LEVELS.map((l) => { const b = new Builder(); grow(b, l, seed()); return b; });

// ---------------------------------------------------------------- the Lowfen

const FEN = { stem: hex('#2c5a4e'), stemLow: hex('#16332e'), cap: hex('#2f8f6a'), capRim: hex('#8fd6a0'), capDeep: hex('#175a56'), heart: hex('#e8ffc8'), thread: hex('#6fc99a'), drop: hex('#d9ffdc'), pad: hex('#236a40'), padRim: hex('#9c4f72'), petal: hex('#f2d9e2'), rush: hex('#3b7a45'), lamp: hex('#d6f2a0') };

interface Cap { c: V3; r: number; h: number; ribs: number; threads: number; hang: number }

const growCap = (b: Builder, cap: Cap, level: Level, rnd: Rnd, flex: number, phase: number): void => {
  const { c, r, h, ribs } = cap, per = [2, 1, 1][level], segments = level === 2 ? Math.max(7, Math.round(ribs / 2)) : ribs * per, rings = [6, 3, 2][level], tilt: [number, number] = [(rnd() - 0.5) * 0.26, (rnd() - 0.5) * 0.26], skew = rnd() * 6;
  const at = (u: number, v: number): V3 => {
    const a = u * TAU, q = v, rib = Math.cos(a * ribs), rim = r * (1 + 0.045 * rib * q ** 3 + 0.07 * Math.sin(a * 2 + skew) * q), x = Math.sin(a) * rim * q, z = Math.cos(a) * rim * q;
    const y = h * (1 - q ** 1.7) - 0.17 * r * smooth(0.72, 1, q) + 0.03 * r * rib * q * q + 0.1 * h * Math.exp(-((q / 0.16) ** 2));
    return [c[0] + x, c[1] + y + x * tilt[0] + z * tilt[1], c[2] + z];
  };
  const shade = 0.75 + 0.5 * rnd();
  b.sheet(segments, rings, at, (u, v) => ({ tint: blend(blend(FEN.capDeep, FEN.cap, smooth(0.05, 0.6, v) * shade), FEN.capRim, smooth(0.8, 1, v) * 0.85), glow: 0.16 + 0.5 * smooth(0.82, 1, v), thin: 1, rib: u * ribs, edge: v, ao: 0.75 + 0.25 * v }), (_u, v) => ({ flex: flex + 0.1 * v, phase, billow: 0.08 * v }));
  // The heart: a lamp where the stem meets the cap.
  if (level < 2) b.bulb(add(c, [0, h * 0.42, 0]), r * 0.085, r * 0.13, level ? 5 : 9, level ? 3 : 6, () => ({ tint: FEN.heart, glow: 1, thin: 0.9 }), { flex, phase });
  const n = [cap.threads, Math.round(cap.threads * 0.7), Math.round(cap.threads * 0.3)][level];
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5 * ((k * 0.618) % 1)) / n, q = k % 3 === 1 ? 0.62 : 0.97, from = at(a, q), long = cap.hang * (0.35 + 0.65 * ((k * 0.7548 + 0.3) % 1)), drift = k * 1.7;
    const line = curve([5, 2, 1][level], (t) => add(from, [0.05 * long * Math.sin(drift + t * 4) * t, -long * t, 0.05 * long * Math.cos(drift + t * 3) * t]));
    const free = (t: number): Move => ({ flex: Math.min(1, flex + 0.1 + 0.75 * t), phase: (phase + k * 0.13) % 1 });
    b.thread(line, [0.016, 0.026, 0.05][level] * Math.sqrt(r / 2.4), (t) => ({ tint: blend(FEN.cap, FEN.thread, t), glow: 0.2 + 0.5 * t, thin: 0.7 }), free, level === 0);
    if (level < 2) b.bulb(line[line.length - 1], 0.028 * Math.sqrt(r / 2), 0.055 * Math.sqrt(r / 2), level ? 3 : 5, level ? 2 : 4, () => ({ tint: FEN.drop, glow: 1, thin: 0.8 }), free(1));
  }
};

/** Roots that lift the stem out of the water like stilts. */
const growStilts = (b: Builder, level: Level, rnd: Rnd, n: number, spread: number, top: number, radius: number, tint: (t: number) => V3): void => {
  const a0 = rnd() * 6;
  for (let k = 0; k < n; k++) {
    const a = a0 + ((k + 0.3 * rnd()) / n) * TAU, reach = spread * (0.75 + 0.5 * rnd()), rise = top * (0.7 + 0.5 * rnd()), bend = (rnd() - 0.5) * 0.9;
    const line = curve([8, 4, 2][level], (t) => { const q = a + bend * t * t; return [Math.cos(q) * reach * t ** 0.8, rise * (1 - t) ** 0.75 + 0.55 * rise * Math.sin(t * Math.PI) * (1 - t) - 1.5 * smooth(0.8, 1, t), Math.sin(q) * reach * t ** 0.8]; });
    b.tube(line, line.map((_, i) => radius * mix(1, 0.42, i / (line.length - 1))), [7, 4, 3][level], (t) => ({ tint: tint(t), thin: 0.18, glow: 0.05, ao: mix(0.9, 0.55, t) }), () => ({}));
  }
};

const stemTint = (t: number) => blend(FEN.stemLow, FEN.stem, smooth(0, 0.6, t));

/** A lantern-cap: a slender stem on stilts below one wide, translucent cap, with smaller caps along its sides. */
export const growLantern = (seed: () => Rnd, o: { height: number; cap: number; sides: number }): SkinPlant => ({
  height: o.height * 1.12, radius: o.cap * 1.15, trunk: 0.17,
  levels: levels(seed, (b, level, rnd) => {
    const H = o.height, lean: V3 = [(rnd() - 0.5) * 1.3, 0, (rnd() - 0.5) * 1.3], bow = 0.35 + 0.3 * rnd(), turn = rnd() * 6;
    const stem = (t: number): V3 => [lean[0] * t * t + bow * Math.sin(t * 3.4) * Math.cos(turn) * 0.6, 0.55 + (H - 0.55) * t, lean[2] * t * t + bow * Math.sin(t * 3.4) * Math.sin(turn) * 0.6];
    const flex = (t: number) => 0.12 * t * t, line = curve([14, 6, 3][level], stem);
    b.tube(line, line.map((_, i) => { const t = i / (line.length - 1); return 0.16 * mix(1, 0.42, t) * (1 + 0.5 * Math.exp(-t * 16)) + 0.05 * smooth(0.93, 1, t); }), [10, 5, 3][level], (t) => ({ tint: stemTint(t), thin: 0.3, glow: 0.1 + 0.2 * t, ao: 0.6 + 0.4 * t }), (t) => ({ flex: flex(t) }));
    growStilts(b, level, rnd, 6, 1.15, 1, 0.075, (t) => stemTint(0.4 - 0.4 * t));
    growCap(b, { c: add(stem(1), [0, -0.14 * o.cap, 0]), r: o.cap, h: o.cap * 0.42, ribs: 13, threads: 22, hang: H * 0.24 }, level, rnd, 0.12, 0.1);
    for (let k = 0; k < o.sides; k++) {
      const t = 0.42 + 0.4 * ((k + 0.5) / o.sides), a = turn + 2 + k * 2.4, from = stem(t), out = o.cap * (0.48 + 0.2 * rnd()), up = 0.5 + 0.5 * rnd(), phase = 0.3 + k * 0.23, r = o.cap * (0.34 + 0.16 * rnd());
      const end = add(from, [Math.cos(a) * out, up, Math.sin(a) * out]), arm = curve([7, 3, 2][level], (q) => add(from, [Math.cos(a) * out * q ** 0.8, up * q * q - 0.12 * Math.sin(q * Math.PI), Math.sin(a) * out * q ** 0.8]));
      b.tube(arm, arm.map((_, i) => mix(0.055, 0.032, i / (arm.length - 1))), [6, 3, 3][level], () => ({ tint: FEN.stem, thin: 0.3, glow: 0.15 }), (q) => ({ flex: mix(flex(t), 0.22, q), phase }));
      growCap(b, { c: add(end, [0, -0.14 * r, 0]), r, h: r * 0.5, ribs: 9, threads: 10, hang: H * 0.13 }, level, rnd, 0.22, phase);
    }
  }),
});

/** The elder: one great lantern-cap whose five caps roof the middle of the fen. */
export const growElder = (seed: () => Rnd): SkinPlant => ({
  height: 17.5, radius: 9.5, trunk: 0.95,
  levels: levels(seed, (b, level, rnd) => {
    const H = 15.2, strands = 4;
    const middle = (t: number): V3 => [1.3 * Math.sin(t * 2.3) * t, 1.7 + (H - 1.7) * t, -0.9 * Math.sin(t * 2.9) * t];
    for (let k = 0; k < strands; k++) {
      const line = curve([24, 10, 5][level], (t) => { const a = (k / strands) * TAU + t * 5.2, R = mix(0.52, 0.16, t ** 0.7); return add(middle(t), [Math.cos(a) * R, 0, Math.sin(a) * R]); });
      b.tube(line, line.map((_, i) => { const t = i / (line.length - 1); return mix(0.42, 0.15, t ** 0.8) * (1 + 0.3 * Math.exp(-t * 14)); }), [11, 6, 3][level], (t) => ({ tint: stemTint(t), thin: 0.3, glow: 0.14 + 0.2 * t, ao: 0.6 + 0.4 * t }), (t) => ({ flex: 0.06 * t * t }));
    }
    growStilts(b, level, rnd, 13, 4.2, 2.9, 0.23, (t) => stemTint(0.45 - 0.45 * t));
    growCap(b, { c: add(middle(1), [0, -0.9, 0]), r: 7.6, h: 2.9, ribs: 21, threads: 58, hang: 4.2 }, level, rnd, 0.06, 0.1);
    ([[4.6, 10.6, 1.8, 4.2, 0.5], [-4.4, 9.2, 2.2, 3.7, 0.42], [-1.6, 7.6, -4.6, 3.3, 0.34], [3.2, 6.6, -3.6, 2.4, 0.3]] as const).forEach(([x, y, z, r, t], k) => {
      const from = middle(t), end: V3 = [x, y, z], phase = 0.25 + k * 0.19;
      const arm = curve([12, 5, 2][level], (q) => [mix(from[0], x, q ** 0.85), mix(from[1], y, q * q) - 0.35 * Math.sin(q * Math.PI), mix(from[2], z, q ** 0.85)]);
      b.tube(arm, arm.map((_, i) => mix(0.2, 0.085, i / (arm.length - 1))), [8, 4, 3][level], () => ({ tint: FEN.stem, thin: 0.3, glow: 0.2 }), (q) => ({ flex: 0.1 * q * q, phase }));
      growCap(b, { c: add(end, [0, -0.12 * r, 0]), r, h: r * 0.44, ribs: 15, threads: 28, hang: 2.6 }, level, rnd, 0.1, phase);
    });
  }),
});

/** Moon pads: kidney-shaped leaves that lie on the water, with a pale lamp of petals among them. */
export const growPads = (seed: () => Rnd, flower: boolean): SkinPlant => ({
  height: 0.45, radius: 1.5, trunk: 0,
  levels: levels(seed, (b, level, rnd) => {
    const n = 4;
    for (let k = 0; k < n; k++) {
      const a0 = k * 2.4 + rnd(), d = k ? 0.75 + 0.35 * rnd() : 0.1, R = mix(0.62, 0.3, k / n) * (0.85 + 0.3 * rnd()), c: V3 = [Math.cos(a0) * d, 0.012 + 0.006 * k, Math.sin(a0) * d], turn = rnd() * 6, phase = rnd(), red = rnd();
      b.sheet([18, 10, 6][level], [3, 1, 1][level], (u, v) => {
        const a = u * TAU, off = Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)), rim = R * (1 - 0.5 * Math.exp(-((off / 0.5) ** 2))) * (1 + 0.03 * Math.sin(a * 5));
        return [c[0] + Math.sin(a + turn) * rim * v, c[1] + 0.13 * R * smooth(0.78, 1, v) + 0.012 * v, c[2] + Math.cos(a + turn) * rim * v];
      }, (u, v) => ({ tint: blend(FEN.pad, FEN.padRim, smooth(0.8, 1, v) * (0.35 + 0.6 * red)), glow: 0.1 + 0.22 * smooth(0.8, 1, v), thin: 0.65, rib: u * 11, edge: v }), () => ({ phase, dip: 1 }));
    }
    if (!flower) return;
    const at: V3 = [0.42, 0.05, -0.5];
    if (level < 2) b.bulb(add(at, [0, 0.07, 0]), 0.035, 0.05, level ? 4 : 7, level ? 2 : 5, () => ({ tint: FEN.lamp, glow: 1, thin: 0.7 }), { phase: 0.4, dip: 0.8 });
    const petals = [12, 7, 4][level];
    for (let k = 0; k < petals; k++) {
      const a = k * 2.39996, inner = k / petals, out = mix(0.24, 0.1, inner), up = mix(0.06, 0.24, inner);
      b.blade(at, add(at, [Math.cos(a) * out, up, Math.sin(a) * out]), [0.1, 0.13, 0.2][level], norm([-Math.cos(a) * 0.4, 1, -Math.sin(a) * 0.4]), (t) => ({ tint: blend(FEN.lamp, FEN.petal, t), glow: 0.5 + 0.3 * t, thin: 1 }), () => ({ phase: 0.4, dip: 0.8 }));
    }
  }),
});

/** A great pad, wide enough to stand on: stout ribs, a raised rim, and a ring of small lamps along it. One metre in radius. */
export const growRaft = (seed: () => Rnd): SkinPlant => ({
  height: 0.4, radius: 1.05, trunk: 0,
  levels: levels(seed, (b, level, rnd) => {
    const sides = [36, 18, 11][level], turn = rnd() * 6, wave = (a: number) => 1 + 0.018 * Math.sin(a * 5 + turn) + 0.012 * Math.sin(a * 9 - turn);
    const at = (u: number, v: number): V3 => {
      const a = u * TAU, q = v < 0.8 ? v / 0.8 : 1, up = v < 0.8 ? 0 : (v - 0.8) / 0.2, r = wave(a) * (0.93 * q + 0.07 * up);
      return [Math.sin(a) * r, 0.014 * Math.cos(a * 16) * q * (1 - up) + 0.03 * (1 - q * q) + 0.12 * up ** 0.8 * (0.85 + 0.15 * Math.sin(a * 7 + turn)), Math.cos(a) * r];
    };
    b.sheet(sides, [6, 4, 2][level], at, (u, v) => ({ tint: blend(blend(FEN.capDeep, FEN.pad, smooth(0, 0.7, v)), blend(FEN.padRim, FEN.capRim, 0.35), smooth(0.8, 1, v)), glow: 0.12 + 0.5 * smooth(0.82, 1, v), thin: 0.8, rib: u * 16, edge: v ** 1.3 }), () => ({ phase: 0.3, dip: 0.55 }));
    // The heart that glows when someone steps on it, and the lamps.
    if (level < 2) b.sheet(level ? 6 : 10, 1, (u, v) => [Math.sin(u * TAU) * 0.13 * v, 0.045 - 0.012 * v, Math.cos(u * TAU) * 0.13 * v], () => ({ tint: FEN.heart, glow: 0.85, thin: 0.8, rib: 0.5 }), () => ({ phase: 0.3, dip: 0.55 }));
    if (level === 0) for (let k = 0; k < 12; k++) { const p = at((k + 0.5) / 12, 0.97); b.bulb([p[0], p[1] + 0.02, p[2]], 0.017, 0.026, 4, 3, () => ({ tint: FEN.drop, glow: 0.95, thin: 0.8 }), { phase: 0.3, dip: 0.55 }); }
  }),
});

/** Lamp rushes: slim stalks with a long bulb of light below the tip. */
export const growRush = (seed: () => Rnd): SkinPlant => ({
  height: 1.75, radius: 0.6, trunk: 0,
  levels: levels(seed, (b, level, rnd) => {
    const n = 9;
    for (let k = 0; k < n; k++) {
      const a = k * 2.39996 + rnd() * 0.6, d = 0.05 + 0.27 * Math.sqrt(rnd()), L = 0.85 + 0.85 * rnd(), lean = 0.12 + 0.24 * rnd(), phase = rnd(), lamp = rnd() < 0.62;
      if (level === 2 && k % 2) continue;
      const at = (t: number): V3 => [Math.cos(a) * (d + lean * L * t * t), -0.35 + (L + 0.35) * t, Math.sin(a) * (d + lean * L * t * t)], free = (t: number): Move => ({ flex: t ** 1.7, phase });
      const look = (t: number): Look => ({ tint: blend(blend(FEN.stemLow, FEN.rush, smooth(0.1, 0.5, t)), FEN.lamp, smooth(0.7, 1, t) * 0.3), glow: 0.12 * t, thin: 0.5, ao: 0.5 + 0.5 * t });
      if (level === 0) b.tube(curve(6, at), curve(6, at).map((_, i) => mix(0.013, 0.005, i / 6)), 4, look, free);
      else b.thread(curve(level === 1 ? 3 : 1, at), level === 1 ? 0.026 : 0.05, look, free, false);
      if (lamp) b.bulb(at(0.86), [0.034, 0.036, 0.05][level], [0.12, 0.12, 0.13][level], [7, 4, 3][level], [6, 3, 2][level], (t) => ({ tint: blend(FEN.lamp, FEN.rush, 0.45 * smooth(0.6, 0, t)), glow: 0.95, thin: 0.9 }), free(0.86));
      else if (level < 2) b.blade(at(0.35), add(at(0.35), [Math.cos(a + 1.4) * 0.3, 0.42, Math.sin(a + 1.4) * 0.3]), 0.05, [0, 1, 0], look, (t) => free(0.35 + 0.5 * t));
    }
  }),
});

// ---------------------------------------------------------------- the Windmoor

const MOOR = { wood: hex('#6d6a50'), woodLow: hex('#3d4232'), sail: hex('#4d9440'), sailPale: hex('#c4dc8a'), sailDeep: hex('#23623a'), puff: hex('#cfe0a4'), puffTip: hex('#ecf0c6'), stalk: hex('#6f9a4a'), leaf: hex('#3f8a45'), cushion: hex('#3a7d3d'), cushionPale: hex('#8fb858'), star: hex('#ffc9a8'), starDeep: hex('#e8788c') };

/** A sail tree. It grows along +x, the way the wind blows, and holds up skins that fill with every gust. */
export const growSail = (seed: () => Rnd, o: { height: number; sails: number }): SkinPlant => ({
  height: o.height * 1.15, radius: o.height * 0.62, trunk: 0.2,
  levels: levels(seed, (b, level, rnd) => {
    const H = o.height, bend = 0.34 + 0.12 * rnd(), turn = rnd() * 6;
    const trunk = (t: number): V3 => [H * bend * t ** 1.8 + 0.12 * Math.sin(t * 6 + turn), H * 0.92 * t ** 0.92, 0.22 * Math.sin(t * 4.6 + turn)], line = curve([13, 6, 3][level], trunk);
    b.tube(line, line.map((_, i) => { const t = i / (line.length - 1); return 0.19 * mix(1, 0.22, t ** 0.8) * (1 + 0.6 * Math.exp(-t * 18)); }), [9, 5, 3][level], (t) => ({ tint: blend(MOOR.woodLow, MOOR.wood, smooth(0, 0.3, t)), glow: 0.04, thin: 0.1, ao: 0.6 + 0.4 * t }), (t) => ({ flex: 0.1 * t * t }));
    if (level < 2) growStilts(b, level === 0 ? 1 : 2, rnd, 5, 0.9, 0.3, 0.075, () => MOOR.woodLow);
    for (let k = 0; k < o.sails; k++) {
      const t0 = 0.3 + 0.68 * (k / (o.sails - 1)), from = trunk(t0), side = k % 2 ? 1 : -1, phase = (0.13 + k * 0.37) % 1, S = H * mix(0.5, 0.3, t0) * (0.85 + 0.3 * rnd()), yaw = side * mix(0.95, 0.35, t0) + (rnd() - 0.5) * 0.3, pitch = mix(0.55, 1.15, t0);
      const f0 = 0.1 * t0 * t0, dir: V3 = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)], down = norm([0.85, -0.42, side * 0.3]), out = norm(cross(dir, down));
      const spar = (t: number): V3 => add(add(from, dir, S * t), [0.24 * S * t * t, -0.13 * S * t * t, 0]);
      const boom = curve([7, 3, 1][level], spar);
      b.tube(boom, boom.map((_, i) => mix(0.045, 0.012, i / (boom.length - 1))), [5, 3, 3][level], () => ({ tint: MOOR.wood, thin: 0.15, glow: 0.05 }), (t) => ({ flex: mix(f0, 0.3, t), phase }));
      // The skin: widest near the foot of the spar, drawn out to a point.
      const wide = S * 0.66;
      b.sheet([9, 5, 3][level], [6, 3, 1][level], (u, v) => {
        const w = wide * Math.sin(Math.PI * clamp(0.06 + 0.92 * u, 0, 1) ** 0.62) * (1 + 0.05 * Math.sin(u * 40) * v), q = v * w, belly = 0.26 * wide * Math.sin(Math.PI * Math.min(1, u * 1.02)) * Math.sin(Math.PI * 0.62 * v);
        return add(add(add(spar(0.04 + 0.96 * u), down, q), dir, 0.24 * q), out, belly * side);
      }, (u, v) => ({ tint: blend(blend(MOOR.sailDeep, MOOR.sail, smooth(0, 0.5, v)), MOOR.sailPale, 0.75 * smooth(0.62, 1, v) + 0.2 * u), glow: 0.08 + 0.18 * smooth(0.85, 1, v), thin: 1, rib: u * 9, edge: v, ao: 0.8 + 0.2 * v }), (u, v) => ({ flex: mix(f0, 0.3, u) + 0.22 * v, phase, billow: Math.sin(Math.PI * u) ** 0.6 * v }));
    }
  }),
});

/** Drift-globes: balls of feathered seeds on long threads that sail above a flat rosette. */
export const growGlobe = (seed: () => Rnd): SkinPlant => ({
  height: 3.1, radius: 1.1, trunk: 0,
  levels: levels(seed, (b, level, rnd) => {
    const leaves = [9, 6, 3][level];
    for (let k = 0; k < leaves; k++) {
      const a = k * 2.39996, L = mix(0.5, 0.26, k / leaves) * (0.85 + 0.3 * rnd());
      b.blade([Math.cos(a) * 0.03, 0.01, Math.sin(a) * 0.03], [Math.cos(a) * L, 0.05 + 0.2 * (k / leaves), Math.sin(a) * L], [0.17, 0.2, 0.3][level], [0, 1, 0], (t) => ({ tint: blend(MOOR.leaf, MOOR.cushionPale, t * 0.5), thin: 0.6, glow: 0.06 }), (t) => ({ flex: 0.12 * t }));
    }
    for (let g = 0; g < 3; g++) {
      const a = g * 2.1 + rnd(), L = [2.6, 1.95, 1.35][g] * (0.9 + 0.2 * rnd()), drift = 0.24 + 0.2 * rnd(), R = [0.33, 0.27, 0.22][g], phase = (g * 0.37 + 0.1) % 1;
      const at = (t: number): V3 => [Math.cos(a) * drift * t * t, L * t, Math.sin(a) * drift * t * t], free = (t: number): Move => ({ flex: 0.95 * t ** 1.4, phase }), top = at(1);
      b.thread(curve([6, 3, 1][level], at), [0.011, 0.018, 0.03][level], (t) => ({ tint: blend(MOOR.stalk, MOOR.puff, t * 0.6), thin: 0.6, glow: 0.1 + 0.2 * t }), free, level === 0);
      const seeds = [84, 40, 14][level], fan = [0.058, 0.082, 0.15][level] * (R / 0.33);
      if (level < 2) b.bulb(top, R * 0.2, R * 0.2, level ? 4 : 7, level ? 3 : 5, () => ({ tint: MOOR.starDeep, glow: 0.7, thin: 0.6 }), free(1));
      for (let k = 0; k < seeds; k++) {
        const y = 1 - (2 * (k + 0.5)) / seeds, q = Math.sqrt(1 - y * y), w = k * 2.39996, n: V3 = [q * Math.cos(w), y, q * Math.sin(w)], u = norm(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), v = cross(n, u), tip = add(top, n, R * (0.88 + 0.2 * ((k * 0.37) % 1)));
        const look: Look = { tint: blend(MOOR.puffTip, MOOR.stalk, 0.5 * ((k * 0.41) % 1)), glow: 0.32, thin: 1, edge: 0.9, rib: 0.5 }, hub: Look = { tint: MOOR.stalk, glow: 0.22, thin: 1, edge: 0.2, rib: 0 };
        const c = b.vertex(add(tip, n, -0.035), n, hub, free(1)), rim = [0, 1, 2].map((j) => { const e = w * 1.7 + (j / 3) * TAU; return b.vertex(add(add(add(tip, u, Math.cos(e) * fan), v, Math.sin(e) * fan), n, 0.02), n, look, free(1)); });
        b.index.push(c, rim[0], rim[1], c, rim[1], rim[2], c, rim[2], rim[0]);
        if (level < 2) { const s = b.vertex(add(top, n, R * 0.18), v, hub, free(1)), t = b.vertex(add(tip, u, 0.006), v, hub, free(1)), p = b.vertex(add(tip, u, -0.006), v, hub, free(1)); b.index.push(s, t, p); }
      }
    }
  }),
});

/** Star cushions: low, tight domes sprinkled with small flowers. */
export const growCushion = (seed: () => Rnd): SkinPlant => ({
  height: 0.42, radius: 0.62, trunk: 0,
  levels: levels(seed, (b, level, rnd) => {
    const R = 0.55, turn = rnd() * 6, lump = (a: number, q: number) => 1 + 0.13 * Math.sin(a * 3 + turn) + 0.07 * Math.sin(a * 7 - turn) * q;
    const dome = (u: number, v: number): V3 => { const a = u * TAU, r = R * v ** 0.85 * lump(a, v); return [Math.sin(a) * r, 0.34 * (1 - v ** 2.3) * (1 + 0.1 * Math.sin(a * 5 + v * 9)) - 0.06 * smooth(0.85, 1, v), Math.cos(a) * r]; };
    b.sheet([16, 9, 6][level], [5, 3, 2][level], dome, (u, v) => ({ tint: blend(MOOR.cushion, MOOR.cushionPale, 0.55 * (1 - v) + 0.25 * Math.sin(u * 44) * Math.sin(v * 21)), thin: 0.25, rib: u * 26 + v * 7, edge: 0.4, ao: mix(1, 0.45, v ** 3) }), () => ({}));
    const flowers = [26, 14, 6][level], petals = [5, 3, 3][level];
    for (let k = 0; k < flowers; k++) {
      const u = (k * 0.618) % 1, v = 0.18 + 0.68 * Math.sqrt((k + 0.5) / 26 % 1), c = dome(u, v), a = u * TAU, n = norm([Math.sin(a) * v * 0.8, 1, Math.cos(a) * v * 0.8]), x = norm(cross([0.3, 0.2, 1], n)), z = cross(n, x), size = [0.042, 0.056, 0.085][level] * (0.8 + 0.4 * ((k * 0.37) % 1)), top = add(c, n, 0.035), warm = (k * 0.73) % 1;
      const hub = b.vertex(top, n, { tint: MOOR.puffTip, glow: 0.7, thin: 0.6, edge: 0.1, rib: 0.5 }, { flex: 0.05 });
      const look: Look = { tint: blend(MOOR.star, MOOR.starDeep, warm), glow: 0.3, thin: 1, edge: 0.6, rib: 0.5 };
      for (let j = 0; j < petals; j++) {
        const at = (e: number, r: number) => b.vertex(add(add(add(top, x, Math.cos(e) * r), z, Math.sin(e) * r), n, 0.012), n, look, { flex: 0.06 }), e = (j / petals) * TAU + k;
        b.index.push(hub, at(e - 0.5, size), at(e + 0.5, size));
      }
    }
  }),
});

// ---------------------------------------------------------------- the crown of the great fan tree

const CROWN = { deep: hex('#14502f'), leaf: hex('#2c7a38'), fresh: hex('#6fae45'), stalk: hex('#6b8a52'), young: hex('#4f9a3c'), pale: hex('#d8e79a'), heart: hex('#ffdf9a') };

/**
 * A leaf of the way: a fan like all leaves of this tree, only much larger. It lies on the braid and points along +z, away from its stalk,
 * with the middle of the way below its own. `side`: 1 the way climbs along +x, -1 along -x, 0 it is level there.
 */
export const growStep = (seed: () => Rnd, side: number): SkinPlant => ({
  height: 0.6, radius: 1.05, trunk: 0,
  levels: levels(seed, (b, level, rnd) => {
    const turn = rnd() * 6, cleft = (rnd() - 0.5) * 0.5, open = 1.22, long = 1.02, ribs = 13, still: Move = { phase: 0.3, dip: 0.55 }, slope: [number, number] = side ? [side * STEP_SLOPE * Math.cos(STEP_TURN), STEP_SLOPE * Math.sin(STEP_TURN)] : [0, 0];
    const at = (u: number, v: number): V3 => {
      // Two lobes with a cleft between them, not quite in the middle, and a rim that is nowhere straight.
      const k = u * 2 - 1, a = k * open, lobes = 1 - 0.2 * Math.exp(-(((k - cleft) / 0.1) ** 2)) - 0.17 * k ** 6 + 0.045 * Math.sin(a * 4.3 + turn) + 0.02 * Math.sin(a * 11 + turn * 2), r = v * long * lobes, x = Math.sin(a) * r * 0.94, z = -0.5 + Math.cos(a) * r;
      // It hangs over the branches a little, and its rim curls.
      const curl = 0.075 * smooth(0.66, 1, v) * Math.sin(a * 3.1 + turn * 1.7) - 0.05 * Math.abs(k) ** 2.4 * v;
      return [x, x * slope[0] + z * slope[1] + curl + 0.045 * (1 - v) + 0.009 * Math.cos(a * ribs * 2.4) * v * (1 - v) * 2, z];
    };
    b.sheet([22, 10, 5][level], [7, 3, 2][level], at, (u, v) => ({ tint: blend(blend(CROWN.deep, CROWN.leaf, smooth(0, 0.7, v + 0.12 * Math.sin(u * 17 + turn))), CROWN.fresh, smooth(0.7, 1, v) * 0.55), glow: 0.08 + 0.3 * smooth(0.86, 1, v), thin: 1.6, rib: (u - 0.5) * ribs, edge: v ** 1.4, ao: 0.66 + 0.34 * v }), () => still);
    // Its stalk comes up between the branches.
    const foot = -0.5 * slope[1], stalk = curve([5, 2, 1][level], (t) => [0.05 * Math.sin(t * 3) * (1 - t), foot - 0.3 + 0.33 * Math.sin(t * 1.57), -0.72 + 0.26 * t * t]);
    b.tube(stalk, stalk.map((_, i) => mix(0.034, 0.016, i / (stalk.length - 1))), [6, 4, 3][level], (t) => ({ tint: blend(CROWN.stalk, CROWN.leaf, t), glow: 0.1, ao: 0.6 + 0.3 * t }), () => still);
  }),
});

/** A leaf of the landing above the crown. It grows out along +z and is level. */
export const growLandingLeaf = (seed: () => Rnd): SkinPlant => ({
  height: 0.6, radius: 1.25, trunk: 0,
  levels: levels(seed, (b, level, rnd) => {
    const turn = rnd() * 6, open = 1.12, long = 1.82, ribs = 11, still: Move = { phase: 0.3, dip: 0.55 };
    const at = (u: number, v: number): V3 => {
      const k = u * 2 - 1, a = k * open, rim = 1 - 0.1 * k ** 4 + 0.022 * Math.cos(a * ribs * 2.8) * v + 0.045 * Math.sin(a * 5 + turn) - 0.12 * Math.exp(-(((k - 0.12) / 0.09) ** 2)), r = v * long * rim, x = Math.sin(a) * r * 0.74, z = -0.86 + Math.cos(a) * r;
      // A shallow bowl: its edge turns up, and the ribs stand out a little.
      return [x, 0.1 * smooth(0.8, 1, v) * (0.6 + 0.4 * Math.sin(a * 6 + turn)) + 0.035 * (1 - v) + 0.011 * Math.cos(a * ribs * 2.8) * v * (1 - v) * 2 - 0.02, z];
    };
    b.sheet([24, 10, 5][level], [8, 4, 2][level], at, (u, v) => ({ tint: blend(blend(CROWN.deep, CROWN.leaf, smooth(0.05, 0.65, v)), CROWN.fresh, smooth(0.8, 1, v) * 0.6), glow: 0.1 + 0.4 * smooth(0.86, 1, v), thin: 1.8, rib: (u - 0.5) * ribs, edge: v ** 1.4, ao: 0.7 + 0.3 * v }), () => still);
    // Ribs below the leaf. One sees them from the way underneath.
    if (level < 2) for (const u of level ? [0.5] : [0.14, 0.32, 0.5, 0.68, 0.86]) {
      const line = curve(level ? 2 : 4, (t) => { const p = at(u, 0.08 + 0.84 * t); return [p[0], p[1] - 0.018, p[2]]; });
      b.tube(line, line.map((_, i) => mix(0.024, 0.006, i / (line.length - 1))), 4, () => ({ tint: CROWN.stalk, glow: 0.2, ao: 0.6 }), () => still);
    }
  }),
});

/** A parasol leaf: a tall, bent stalk with one wide leaf on top, light enough to carry people through the air. The stalk reaches the ground at the origin. */
export const growParasol = (seed: () => Rnd): SkinPlant => ({
  // Taller than it is: plants below 4.2 m bend away from feet and swell with a hum, and this one should do neither.
  height: 4.4, radius: 1.55, trunk: 0,
  levels: levels(seed, (b, level, rnd) => {
    const turn = rnd() * 6, ribs = 17, top: V3 = [0.1, 2.5, 0.16], free = (t: number): Move => ({ flex: 0.16 * t * t, phase: 0.6, billow: 0.05 * t }), R = 1.5;
    const at = (u: number, v: number): V3 => {
      const a = u * TAU, rib = Math.cos(a * ribs), notch = Math.exp(-((Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)) / 0.16) ** 2)), rim = R * (1 + 0.035 * rib * v ** 3 + 0.05 * Math.sin(a * 2 + turn) * v - 0.3 * notch * v), r = rim * v;
      return [top[0] + Math.sin(a) * r, top[1] + 0.27 * (1 - v ** 1.8) - 0.16 * smooth(0.7, 1, v) + 0.03 * rib * v * v + Math.cos(a) * r * 0.08, top[2] + Math.cos(a) * r];
    };
    b.sheet([ribs * 3, ribs, 9][level], [8, 4, 2][level], at, (u, v) => ({ tint: blend(blend(CROWN.leaf, CROWN.young, smooth(0.05, 0.6, v)), CROWN.pale, smooth(0.84, 1, v) * 0.85), glow: 0.16 + 0.5 * smooth(0.84, 1, v), thin: 1, rib: u * ribs, edge: v ** 1.2, ao: 0.8 + 0.2 * v }), (_u, v) => ({ ...free(1), billow: 0.05 + 0.1 * v }));
    const stalk = curve([12, 5, 3][level], (t) => [0.34 * Math.sin(t * Math.PI) * (1 - t) - 0.06 * t + 0.16 * t * t, -0.1 + (top[1] + 0.33) * t, 0.3 * Math.sin(t * Math.PI * 0.9) * t * (1 - t) + 0.16 * t * t]);
    b.tube(stalk, stalk.map((_, i) => mix(0.05, 0.02, i / (stalk.length - 1))), [8, 5, 3][level], (t) => ({ tint: blend(CROWN.deep, CROWN.stalk, smooth(0, 0.4, t)), glow: 0.08 + 0.2 * t, ao: 0.55 + 0.45 * t }), free);
    // A drop of light where all ribs meet.
    if (level < 2) b.bulb([top[0], top[1] + 0.22, top[2]], 0.06, 0.075, level ? 5 : 9, level ? 3 : 6, () => ({ tint: CROWN.heart, glow: 0.95, thin: 0.8 }), free(1));
  }),
});

// ---------------------------------------------------------------- the floating rocks

const SKY = { deep: hex('#1d5a3a'), leaf: hex('#3f9448'), pale: hex('#a9dd88'), thread: hex('#bfe6b4'), petal: hex('#ffeaf5'), blush: hex('#ff9fd2'), throat: hex('#ffe08f') };

/**
 * A cloud lily: round leaves on the ground, and blossoms so light that they float above it, each tied to its plant by a thread. They
 * rise when somebody hums. How far a point rises is told by a `dip` below one half: 0.4 for the blossoms, less along their threads.
 */
export const growLily = (seed: () => Rnd): SkinPlant => ({
  height: 1.75, radius: 0.62, trunk: 0,
  levels: levels(seed, (b, level, rnd) => {
    const turn = rnd() * 6, leaves = [8, 6, 4][level];
    for (let k = 0; k < leaves; k++) {
      const a = turn + k * 2.39996, far = 0.16 + 0.036 * k, R = mix(0.2, 0.13, k / 8), up = 0.05 + 0.02 * ((k * 5) % 4), lean = 0.32, x = Math.cos(a), z = Math.sin(a), c: V3 = [x * far, up, z * far];
      // A round leaf with a slit towards the middle, a little hollow.
      const at = (u: number, v: number): V3 => { const w = (u - 0.5) * TAU * 0.93, r = R * v * (1 + 0.04 * Math.cos(w * 9) * v), p = Math.cos(w) * r, q = Math.sin(w) * r; return [c[0] + x * p - z * q, c[1] + lean * p + 0.05 * v * v * (1 + 0.3 * Math.sin(w * 3)), c[2] + z * p + x * q]; };
      b.sheet([12, 7, 4][level], [3, 2, 1][level], at, (u, v) => ({ tint: blend(blend(SKY.deep, SKY.leaf, smooth(0, 0.7, v)), SKY.pale, smooth(0.82, 1, v) * 0.7), glow: 0.08 + 0.2 * smooth(0.85, 1, v), thin: 0.8, rib: u * 9, edge: v ** 1.3, ao: 0.6 + 0.4 * v }), (_u, v) => ({ flex: 0.05 * v }));
    }
    const count = [3, 3, 2][level];
    for (let g = 0; g < count; g++) {
      const a = turn + g * 2.2 + rnd() * 0.5, L = [1.5, 1.14, 0.8][g] * (0.95 + 0.1 * rnd()), drift = 0.1 + 0.12 * g, size = [1, 0.82, 0.64][g], phase = (g * 0.37 + 0.12) % 1, ox = Math.cos(a) * drift, oz = Math.sin(a) * drift;
      const at = (t: number): V3 => [ox * t * t + 0.03 * Math.sin(t * 7 + g), 0.05 + L * t, oz * t * t + 0.03 * Math.cos(t * 6 + g)], free = (t: number): Move => ({ flex: 0.5 * t ** 1.3, phase, dip: 0.4 * t }), top = at(1);
      b.thread(curve([8, 4, 2][level], at), [0.008, 0.013, 0.026][level], (t) => ({ tint: blend(SKY.leaf, SKY.thread, t), thin: 0.6, glow: 0.12 + 0.3 * t }), free, level === 0);
      const up = free(1), lean: V3 = norm([Math.cos(a) * 0.22, 1, Math.sin(a) * 0.22]), x = norm(cross([0.2, 0.1, 1], lean)), z = cross(lean, x), point = (r: number, h: number, w: number): V3 => add(add(add(top, x, Math.cos(w) * r * size), z, Math.sin(w) * r * size), lean, h * size);
      if (level === 2) { b.sheet(7, 1, (u, v) => point(0.03 + 0.24 * v, 0.02 + 0.13 * v, u * TAU), (_u, v) => ({ tint: blend(SKY.throat, blend(SKY.petal, SKY.blush, 0.4), smooth(0, 0.6, v)), glow: 0.75 - 0.4 * v, thin: 1, rib: 0.5, edge: v }), () => up); continue; }
      // Two rings of petals, the outer ones nearly flat, the inner ones a cup.
      for (const [petals, long, rise, wide, twist] of level ? [[6, 0.27, 0.1, 0.62, 0], [4, 0.17, 0.17, 0.7, 0.5]] : [[8, 0.28, 0.09, 0.5, 0], [6, 0.21, 0.16, 0.56, 0.4], [4, 0.13, 0.17, 0.7, 0.9]]) for (let k = 0; k < petals; k++) {
        const w0 = twist + (k / petals) * TAU;
        b.sheet(level ? 2 : 4, level ? 2 : 5, (u, v) => { const s = u * 2 - 1, round = Math.sin(Math.PI * mix(0.12, 0.93, v)) ** 0.75, r = 0.018 + long * v; return point(r * (1 - 0.06 * s * s), 0.012 + rise * v ** 1.6 + 0.045 * s * s * round, w0 + (s * wide * round * 0.62) / Math.max(0.35, v + 0.12)); },
          (u, v) => ({ tint: blend(SKY.throat, blend(SKY.petal, SKY.blush, 0.25 + 0.6 * smooth(0.45, 1, v)), smooth(0.02, 0.32, v)), glow: 0.62 - 0.3 * v, thin: 1, rib: (u - 0.5) * 3, edge: v, ao: 0.75 + 0.25 * v }), () => up);
      }
      b.bulb(add(top, lean, 0.045 * size), 0.026 * size, 0.034 * size, level ? 5 : 8, level ? 3 : 5, () => ({ tint: SKY.throat, glow: 1, thin: 0.8 }), up);
      // What hangs below it, fine as hair.
      for (let k = 0; k < (level ? 3 : 6); k++) { const w = k * 1.9 + g, l = (0.18 + 0.16 * ((k * 0.618) % 1)) * size; b.thread(curve(level ? 1 : 3, (t) => add(point(0.03 + 0.05 * t, -0.01, w), [0, 1, 0], -l * t)), level ? 0.008 : 0.005, (t) => ({ tint: blend(SKY.petal, SKY.blush, t), thin: 0.9, glow: 0.3 + 0.5 * t }), (t) => ({ flex: 0.5 + 0.2 * t, phase: (phase + k * 0.1) % 1, dip: 0.4 * (1 - 0.12 * t) }), false); }
    }
  }),
});
