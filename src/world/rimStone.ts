// One stone of the way up to the ledge: a broken slab, level above, with a rough keel below like that of the floating rocks, and moss
// that hangs from its edges. No browser code, so tools/test-rim.ts can measure it.
import { CONFIG } from '../config.ts';
import type { Skin } from './lampShape.ts';
import { random } from './noise.ts';
import type { RimStep } from './rimPlan.ts';

const R = CONFIG.rim, SEED = CONFIG.world.seed + 940;
type V3 = [number, number, number];

/** Corners around a stone. */
const CORNERS = 14;
/** Rings of its broken side: share of the outline, and how far down as a share of its thickness. Below the last one it ends in a tip. */
const SIDE = [[0.985, 0.03], [1, 0.2], [0.84, 1.05], [0.46, 2], [0.1, 2.9]];

/** The outline as shares of half its width and half its length. Every corner of the slab has broken off differently, and no side is straight. */
const outline = (rnd: () => number): [number, number][] => {
  const out: [number, number][] = [], either = () => (rnd() - 0.5) * 2;
  for (const [sx, sz, first] of [[1, 1, 1], [-1, 1, 0], [-1, -1, 1], [1, -1, 0]] as const) {
    const broken = 0.05 + 0.42 * rnd() ** 1.5, deep = 0.1 + 0.46 * rnd() ** 1.4;
    const end: [number, number] = [sx * (1 + 0.03 * either()), sz * (1 - deep)], side: [number, number] = [sx * (1 - broken), sz * (1.03 + 0.05 * either())];
    // Round and round: from the short end over the corner to the long side, or back.
    out.push(...(first ? [end, side] : [side, end]));
    if (first) out.push([sx * (0.32 + 0.2 * either()), sz * (1.02 + 0.13 * either())], [-sx * (0.3 + 0.2 * either()), sz * (1.02 + 0.13 * either())]);
    else out.push([sx * (1.08 + 0.13 * either()), 0.36 * either()]);
  }
  return out;
};

/**
 * Adds a stone to a mesh. `sign`: on its top the place in the picture of the signs, everywhere else how far down a point is; the number of
 * the stone; and 1 where the sign may be, 0 on the rest of the rock, -1 on moss. `hangs`: whether there is room for moss below it.
 */
export const addRimStone = (skin: Skin, s: RimStep, i: number, hangs: boolean): void => {
  const { position, normal, sign, sky, index } = skin, rnd = random(SEED + i * 131), c = Math.cos(s.yaw), n = Math.sin(s.yaw), either = () => (rnd() - 0.5) * 2;
  const placed = ([x, y, z]: V3): V3 => [s.x + x * c + z * n, s.y + y, s.z - x * n + z * c], turned = ([x, y, z]: V3): V3 => [x * c + z * n, y, z * c - x * n];
  const add = (p: V3, up: V3, mark: number[], light: number): number => { position.push(...placed(p)); normal.push(...turned(up)); sign.push(...mark); sky.push(light); return position.length / 3 - 1; };
  const ring = outline(rnd);

  // The top. The sign lies in its middle, as somebody sees it who comes up.
  const cell = (v: number, k: number) => (k + Math.min(0.98, Math.max(0.02, 0.5 + v * 0.55))) * 0.5;
  const top = (x: number, z: number, y: number, carved: number) => add([x, y, z], [0, 1, 0], [cell(x / s.long, s.sign % 2), cell(-z / s.long, Math.floor(s.sign / 2)), i, carved], 1);
  const middle = top(0, 0, 0, 1), rows = [0.6, SIDE[0][0]].map((share, r) => ring.map(([x, z]) => top(x * share * s.wide, z * share * s.long, r ? -SIDE[0][1] * s.thick : 0.012 * either(), r ? 0 : 1)));
  for (let k = 0; k < CORNERS; k++) {
    const q = (k + 1) % CORNERS, [a, b] = rows;
    index.push(middle, a[q], a[k], a[k], a[q], b[k], a[q], b[q], b[k]);
  }

  // Below, every facet keeps its own direction, so that the edges stay sharp.
  const keel = [0.3 * either() * s.wide, 0.25 * either() * s.long], edges = ring.map(() => [1 + 0.17 * either(), either()]), corners = SIDE.map(([share, down], r) => ring.map(([x, z], k): V3 => {
    // An edge runs all the way down, further out or further in than the one beside it.
    const rough = r > 1 ? edges[k][0] : 1, lean = r > 1 ? (r - 1) / (SIDE.length - 2) : 0, deep = r > 1 ? 1 + [0.22, 0.1, 0.02][r - 2] * edges[k][1] : 1;
    return [x * share * rough * s.wide + keel[0] * lean, -down * s.thick * deep, z * share * rough * s.long + keel[1] * lean];
  }));
  const facet = (points: V3[], depths: number[]): void => {
    const up: V3 = [0, 0, 0];
    points.forEach(([ax, ay, az], k) => { const [bx, by, bz] = points[(k + 1) % points.length]; up[0] += (ay - by) * (az + bz); up[1] += (az - bz) * (ax + bx); up[2] += (ax - bx) * (ay + by); });
    const l = Math.hypot(...up) || 1;
    const at = points.map((v, k) => add(v, [up[0] / l, up[1] / l, up[2] / l], [depths[k], 0, i, 0], 0.86 - 0.12 * depths[k]));
    for (let k = 2; k < at.length; k++) index.push(at[0], at[k - 1], at[k]);
  };
  const last = SIDE.length - 1, depth = (r: number) => r / last;
  for (let r = 1; r <= last; r++) for (let k = 0; k < CORNERS; k++) {
    const q = (k + 1) % CORNERS, [a, b] = [corners[r - 1], corners[r]];
    facet([a[k], a[q], b[q], b[k]], [depth(r - 1), depth(r - 1), depth(r), depth(r)]);
  }
  const tip: V3 = [keel[0], -SIDE[last][1] * 1.12 * s.thick, keel[1]];
  for (let k = 0; k < CORNERS; k += 1) facet([corners[last][k], corners[last][(k + 1) % CORNERS], tip], [1, 1, 1]);

  if (!hangs) return;
  // Moss lets itself down where the slab ends to the left and right, for the next stone lies before and behind.
  const M = R.strands, between = ([a, b]: number[]) => a + (b - a) * rnd(), tufts = Array.from({ length: Math.round(between(M.tufts)) }, () => { const side = rnd() < 0.5 ? -1 : 1, near = ring.filter(([x]) => x * side > 0.6); return { at: near[Math.floor(rnd() * near.length)], count: Math.round(between(M.count)) }; });
  // The first strand of a tuft is the longest.
  for (const { at: [x, z], count } of tufts) for (let m = 0, longest = between(M.length); m < count; m++) {
    const long = longest * (m ? 0.4 + 0.4 * rnd() : 1), wide = between(M.width) * (m ? 0.8 : 1.3), a = rnd() * 6.283, off = m ? 0.1 : 0;
    const root: V3 = [x * (0.9 + 0.06 * rnd()) * s.wide + either() * off, -0.1 * s.thick, z * 0.84 * s.long + either() * off], bend = [either() * 0.05, either() * 0.05];
    // A strand with three edges, which ends in a point.
    const girth = [1, 0.8], down = [0, 0.5], strand = down.map((t, r) => [0, 1, 2].map((e) => {
      const g = a + (e / 3) * Math.PI * 2, out: V3 = [Math.cos(g), 0, Math.sin(g)], w = girth[r] * wide * 0.5;
      return add([root[0] + bend[0] * t + out[0] * w, root[1] - long * t, root[2] + bend[1] * t + out[2] * w], [out[0], 0.15, out[2]], [t, 0, i, -1], 0.9);
    })), tip = add([root[0] + bend[0], root[1] - long, root[2] + bend[1]], [0, -1, 0], [1, 0, i, -1], 0.9);
    for (let r = 0; r < down.length; r++) for (let e = 0; e < 3; e++) {
      const f = (e + 1) % 3, up = strand[r], low = strand[r + 1];
      if (low) index.push(up[e], up[f], low[e], up[f], low[f], low[e]);
      else index.push(up[e], up[f], tip);
    }
  }
};
