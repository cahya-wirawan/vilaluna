// The shape of the wandering leaf and of the ripple lilies, as one mesh. The leaf is long and heart-shaped, its rim is turned up in
// waves, and its middle rib runs on past the tip as a tendril that carries a blossom. The petals are bent by the shader, so that they
// can open. No browser code.
import { CONFIG } from '../config.ts';
import { smooth, type Point } from '../wildlife/sculpt.ts';
import { random } from './noise.ts';
import type { Lily } from './rippleLilies.ts';

const S = CONFIG.boat.size;
/** What a piece is. The shader asks for these numbers. */
export const BOAT = { leaf: 0, skin: 1, stem: 2, bead: 3, bloom: 4, heart: 5, petal: 6, core: 7, pad: 8 } as const;
/** Everything from here on belongs to a lily, and all before that to the leaf. */
export const FIRST_LILY_KIND = BOAT.petal;

export interface BoatParts {
  position: number[]; normal: number[]; index: number[];
  /** What it is, how far along it, how far across it (-1..1), and a random number. */
  part: number[];
  /** Of a petal: which way it points, its length, half its width, and how far out it begins. */
  more: number[];
  /** Which petal of the blossom or which lily it belongs to. */
  owner: number[];
}

/** Where the blossom hangs: to the right, up and ahead of the middle of the leaf, and the way it opens. */
export const BLOOM = { at: [0.62, 0.63, -2.06] as Point, axis: [-0.2, -0.72, 0.66] as Point, size: 0.17, petals: CONFIG.boat.lilies.groups.length };

/** The outline of its right half, from the notch at its base around to its tip: metres to the right and ahead. */
const OUTLINE: readonly (readonly [number, number])[] = [[0, -1.13], [0.1, -1.37], [0.3, -1.53], [0.58, -1.47], [0.82, -1.16], [0.96, -0.72], [0.985, -0.22], [0.9, 0.3], [0.71, 0.79], [0.45, 1.2], [0.2, 1.51], [0, 1.74]];

/** `t`: 0 at the notch, 1 at the tip. */
const outline = (t: number, side: number): [number, number] => {
  const f = Math.min(1, Math.max(0, t)) * (OUTLINE.length - 1), i = Math.min(OUTLINE.length - 2, Math.floor(f)), k = f - i;
  // Beyond both ends the line goes on on the other side.
  const q = (j: number): readonly [number, number] => (j < 0 ? [-OUTLINE[-j][0], OUTLINE[-j][1]] : j >= OUTLINE.length ? [-OUTLINE[2 * OUTLINE.length - 2 - j][0], OUTLINE[2 * OUTLINE.length - 2 - j][1]] : OUTLINE[j]);
  const [x, ahead] = [0, 1].map((c) => 0.5 * (2 * q(i)[c] + (q(i + 1)[c] - q(i - 1)[c]) * k + (2 * q(i - 1)[c] - 5 * q(i)[c] + 4 * q(i + 1)[c] - q(i + 2)[c]) * k * k + (3 * q(i)[c] - q(i - 1)[c] - 3 * q(i + 1)[c] + q(i + 2)[c]) * k ** 3));
  // No leaf is the same on both sides, and somebody has once taken a bite.
  const wide = 1 + side * 0.03 + (0.03 * Math.sin(5.3 * t + side * 1.9) + 0.017 * Math.sin(13 * t + side * 3.1)) * Math.min(1, x * 3), bite = side < 0 ? 0.055 * Math.exp(-(((t - 0.7) / 0.028) ** 2)) : 0.03 * Math.exp(-(((t - 0.43) / 0.024) ** 2));
  return [x * wide - bite, ahead + (side > 0 ? 0.03 : -0.02) * Math.min(1, x * 3)];
};

/** A point on the leaf. `t`: from the notch at its base, 0, to its tip, 1. `s`: from the left rim, -1, over the middle rib to the right one. */
export const onLeaf = (t: number, s: number): Point => {
  const side = s < 0 ? -1 : 1, a = Math.abs(s), [x, far] = outline(t, side), root = -1.1 + 2.76 * Math.min(1, t) ** 1.18, wide = Math.hypot(x, far - root);
  // Lines across it leave the middle rib in a bow, as its ribs do.
  const across = x * a, ahead = root + (far - root) * (a * 0.62 + a * a * 0.38), rim = smooth(0.58, 1, a) * smooth(0.02, 0.5, wide);
  const high = 0.15 + 0.036 * Math.sin(7.1 * t + side * 1.6) + 0.02 * Math.sin(16.3 * t + side * 4.2) + 0.05 * smooth(0.55, 0.85, t);
  const tip = 0.33 * smooth(0.92, 1.76, ahead) ** 1.25, back = 0.3 * smooth(-0.86, -1.56, ahead) ** 1.1, veins = 0.007 * Math.cos((t * 11 + (s < 0 ? 0.195 : 0.655)) * Math.PI * 2) * (1 - rim) * smooth(0.05, 0.25, a) * smooth(0.1, 0.4, wide);
  return [side * (across + 0.06 * rim ** 3) + 0.05 * Math.sin(Math.PI * t) - 0.045 * t, S.floor + high * rim ** 1.45 + tip + back + veins - 0.014 * (1 - smooth(0, 0.07, a)), -ahead];
};

/** `fine`: 1 for all triangles, less for phones. */
export const growBoat = (lilies: readonly Lily[], fine = 1): BoatParts => {
  const out: BoatParts = { position: [], normal: [], index: [], part: [], more: [], owner: [] }, rnd = random(CONFIG.world.seed + 137);
  const put = (p: Point, n: Point, part: [number, number, number, number], more: [number, number, number, number] = [0, 0, 0, 0], owner = 0): number => {
    out.position.push(...p); out.normal.push(...n); out.part.push(...part); out.more.push(...more); out.owner.push(owner);
    return out.position.length / 3 - 1;
  };
  /** Rows of points become a surface. */
  const weave = (rows: number[][]) => { for (let i = 1; i < rows.length; i++) for (let k = 1; k < rows[i].length; k++) { const a = rows[i - 1][k - 1], b = rows[i - 1][k], c = rows[i][k - 1], d = rows[i][k]; out.index.push(a, b, c, c, b, d); } };
  const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: Point): Point => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const steps = (n: number) => Math.max(3, Math.round(n * fine));

  // The leaf, and the outer side of its rim, down to below the water.
  const N = steps(40), M = steps(11) * 2, e = 0.004;
  weave(Array.from({ length: N + 1 }, (_, i) => Array.from({ length: M + 1 }, (_, k) => {
    // More rows where it bends most: at both ends, and close to the rim.
    const t = i / N, v = (k / M) * 2 - 1, s = Math.sign(v) * Math.abs(v) ** 0.8, t0 = Math.min(1 - e, Math.max(0, t - e / 2)), s0 = Math.min(1 - e, Math.max(-1, s - e / 2));
    // At the very tip all lines meet, so the way across is measured a little before it.
    const tq = Math.min(0.94, Math.max(0.05, t0)), d = minus(onLeaf(Math.min(0.99, Math.max(0.03, t0)) + e, s0), onLeaf(Math.min(0.99, Math.max(0.03, t0)), s0));
    return put(onLeaf(t, s), unit(cross(minus(onLeaf(tq, s0 + e), onLeaf(tq, s0)), d)), [BOAT.leaf, t, s, t]);
  })));
  const edge: [number, number][] = [];
  for (let i = 0; i <= N; i++) edge.push([i / N, 1]);
  for (let i = N - 1; i >= 0; i--) edge.push([i / N, -1]);
  const loop = edge.map(([t, s]) => onLeaf(t, s));
  weave(loop.map((p, i) => {
    const a = loop[(i || loop.length - 1) - 1], b = loop[i === loop.length - 1 ? 1 : i + 1], o = unit([b[2] - a[2], 0, a[0] - b[0]]), [t, s] = edge[i];
    return [[0.004, 1, 0.55], [-0.02, 0.62, 0.1], [-0.075, 0.18, -0.2], [-0.2, -0.45, -0.75]].map(([way, up, tilt], k) => put([p[0] + o[0] * way, k === 3 ? -0.09 : p[1] * up, p[2] + o[2] * way], unit([o[0], tilt, o[2]]), [BOAT.skin, k / 3, s, t]));
  }));

  /** A round stem along some points. */
  const tube = (line: readonly (readonly [number, number, number, number])[], sides: number, chance: number, from = 0, to = 1) => {
    const every = steps((line.length - 1) * 6), at = (u: number): number[] => { const f = u * (line.length - 1), i = Math.min(line.length - 2, Math.floor(f)), k = f - i, q = (j: number) => line[Math.min(line.length - 1, Math.max(0, j))]; return [0, 1, 2, 3].map((c) => 0.5 * (2 * q(i)[c] + (q(i + 1)[c] - q(i - 1)[c]) * k + (2 * q(i - 1)[c] - 5 * q(i)[c] + 4 * q(i + 1)[c] - q(i + 2)[c]) * k * k + (3 * q(i)[c] - q(i - 1)[c] - 3 * q(i + 1)[c] + q(i + 2)[c]) * k ** 3)); };
    let side: Point = [1, 0, 0];
    weave(Array.from({ length: every + 1 }, (_, i) => {
      const u = i / every, [x, y, z, r] = at(u), a = at(Math.max(0, u - 0.01)), b = at(Math.min(1, u + 0.01)), d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), up = unit(cross(side, d));
      side = unit(cross(d, up));
      return Array.from({ length: sides + 1 }, (_, k) => { const w = (k / sides) * Math.PI * 2, n: Point = [side[0] * Math.cos(w) + up[0] * Math.sin(w), side[1] * Math.cos(w) + up[1] * Math.sin(w), side[2] * Math.cos(w) + up[2] * Math.sin(w)]; return put([x + n[0] * r, y + n[1] * r, z + n[2] * r], n, [BOAT.stem, from + (to - from) * u, (k / sides) * 2 - 1, chance]); });
    }));
  };
  const tip = onLeaf(1, 0), [bx, by, bz] = BLOOM.at, sides = fine < 0.7 ? 5 : 7;
  tube([[tip[0] + 0.01, tip[1] - 0.05, tip[2] + 0.14, 0.012], [tip[0], tip[1] + 0.01, tip[2] - 0.02, 0.016], [tip[0] + 0.07, tip[1] + 0.17, tip[2] - 0.17, 0.0145], [bx - 0.27, by + 0.24, bz - 0.12, 0.013], [bx - 0.07, by + 0.25, bz - 0.08, 0.0115], [bx + 0.015, by + 0.13, bz - 0.035, 0.0115], [bx, by, bz, 0.019]], sides, 0.2);
  // A thin side shoot that winds up, and the old stalk, which it has torn loose from.
  tube([[tip[0] + 0.05, tip[1] + 0.14, tip[2] - 0.15, 0.006], [tip[0] - 0.05, tip[1] + 0.25, tip[2] - 0.2, 0.0055], [tip[0] - 0.15, tip[1] + 0.26, tip[2] - 0.14, 0.005], [tip[0] - 0.16, tip[1] + 0.18, tip[2] - 0.1, 0.0045], [tip[0] - 0.1, tip[1] + 0.17, tip[2] - 0.12, 0.004], [tip[0] - 0.11, tip[1] + 0.215, tip[2] - 0.13, 0.002]], 4, 0.6);
  const base = onLeaf(0.03, 0);
  tube([[base[0], base[1] - 0.12, base[2] - 0.12, 0.03], [base[0] + 0.02, base[1] - 0.13, base[2] + 0.05, 0.034], [base[0] + 0.1, -0.02, base[2] + 0.26, 0.032], [base[0] + 0.24, -0.1, base[2] + 0.52, 0.026], [base[0] + 0.42, -0.24, base[2] + 0.7, 0.02]], sides, 0.9);

  // Drops of water that lie on it.
  for (const [t, s, r] of [[0.74, -0.42, 0.021], [0.69, 0.49, 0.027], [0.765, -0.36, 0.012], [0.56, 0.6, 0.016], [0.83, 0.2, 0.017], [0.38, -0.58, 0.022], [0.65, 0.55, 0.011], [0.47, -0.62, 0.013]]) {
    const [x, y, z] = onLeaf(t, s), rows = 3, round = fine < 0.7 ? 6 : 9;
    weave(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: round + 1 }, (_, k) => {
      const a = (i / rows) * Math.PI * 0.56, w = (k / round) * Math.PI * 2, n: Point = [Math.sin(a) * Math.cos(w), Math.cos(a), Math.sin(a) * Math.sin(w)];
      return put([x + n[0] * r, y + n[1] * r * 0.7, z + n[2] * r], n, [BOAT.bead, i / rows, 0, rnd()]);
    })));
  }

  /** A petal lies flat here. The shader bends it. `width`: half of it, `out`: where it begins. */
  const petal = (kind: number, turn: number, length: number, width: number, start: number, owner: number, chance: number) => {
    const rows = steps(5);
    weave(Array.from({ length: rows + 1 }, (_, i) => [-1, 0, 1].map((s) => put([0, 0, 0], [0, 1, 0], [kind, i / rows, s, chance], [turn, length, width, start], owner))));
  };
  const n = BLOOM.petals;
  for (let i = 0; i < n; i++) petal(BOAT.bloom, (i / n) * Math.PI * 2 + 0.2, BLOOM.size * (0.92 + 0.16 * rnd()), BLOOM.size * 0.29, 0.016, i, rnd());
  /** The heart of a flower: a few filaments with a bright end. */
  const heart = (kind: number, high: number, wide: number, owner: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rnd(), lean = wide * (0.5 + 0.5 * rnd()), h = high * (0.7 + 0.3 * rnd()), x = Math.cos(a), z = Math.sin(a), w = high * 0.055;
      const low = [-1, 1].map((s) => put([x * wide * 0.3 - z * w * s, 0, z * wide * 0.3 + x * w * s], [x, 0.4, z], [kind, 0, s, a / 6.3], [0, 0, 0, 0], owner)), up = [-1, 1].map((s) => put([x * lean - z * w * 2 * s, h, z * lean + x * w * 2 * s], [x, 0.4, z], [kind, 1, s, a / 6.3], [0, 0, 0, 0], owner));
      weave([low, up]);
    }
  };
  heart(BOAT.heart, BLOOM.size * 0.62, BLOOM.size * 0.24, 0, 6);

  lilies.forEach((l, i) => {
    const outer = 6, inner = 5, z = l.size;
    for (let k = 0; k < outer; k++) petal(BOAT.petal, l.yaw + (k / outer) * Math.PI * 2 + (rnd() - 0.5) * 0.16, z * (0.62 + 0.09 * rnd()), z * 0.2, z * 0.06, i, rnd() * 0.5);
    for (let k = 0; k < inner; k++) petal(BOAT.petal, l.yaw + ((k + 0.5) / inner) * Math.PI * 2 + (rnd() - 0.5) * 0.16, z * (0.45 + 0.07 * rnd()), z * 0.16, z * 0.035, i, 0.5 + rnd() * 0.5);
    heart(BOAT.core, z * 0.24, z * 0.1, i, 4);
    // Two or three small leaves around it, each with a notch.
    for (let k = 0, most = 2 + (i % 2); k < most; k++) {
      const a = l.yaw + (k / most) * Math.PI * 2 + rnd(), r = z * (0.42 + 0.2 * rnd()), d = z * 0.55 + r * 0.55, cx = Math.cos(a) * d, cz = Math.sin(a) * d, round = steps(9), open = 0.22, middle = put([cx - Math.cos(a) * r * 0.25, 0.013, cz - Math.sin(a) * r * 0.25], [0, 1, 0], [BOAT.pad, 0, 0, rnd()], [0, 0, 0, 0], i);
      let before = -1;
      for (let q = 0; q <= round; q++) {
        const w = a + Math.PI + open + (q / round) * (Math.PI * 2 - open * 2), far = r * (1 + 0.05 * Math.sin(w * 3 + i)), here = put([cx + Math.cos(w) * far, 0.012 + 0.012 * (0.5 + 0.5 * Math.sin(w * 2 + i * 1.3)), cz + Math.sin(w) * far], unit([Math.cos(w) * -0.25, 1, Math.sin(w) * -0.25]), [BOAT.pad, 1, (q / round) * 2 - 1, out.part[middle * 4 + 3]], [0, 0, 0, 0], i);
        if (q) out.index.push(middle, here, before);
        before = here;
      }
    }
  });
  return out;
};
