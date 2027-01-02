// A cloudwing: white and slender, with a long neck, two pairs of long wings and ribbons for a tail. Everything is given as it
// flies, in metres for a bird of size one. Neck, wings, legs and ribbons are mostly numbers here; the shader bends them, so that the
// same shape can soar, land, stand and fold its wings. The nose points to -Z, and the origin is the middle of the body.
import type { InstancedBufferGeometry } from 'three/webgpu';
import { ball, clamp, lerp, limb, melt, openness, Sculpture, smooth, unit, type Four, type Point, type Volume } from './sculpt.ts';

export const CLOUDWING = { body: 0, neck: 1, head: 2, eye: 3, wing: 4, leg: 5, ribbon: 6, crest: 7 };
/** The neck from its root to the head, as a curve of four points: in flight, and while it stands. The body leans back then, and the root with it. */
export const NECK = { flies: [[0, 0.035, -0.26], [0, 0.06, -0.52], [0, 0.02, -0.78], [0, 0.07, -1.0]] as Point[], stands: [[0, 0.16, -0.22], [0, 0.2, -0.64], [0, 0.55, 0.06], [0, 0.8, -0.3]] as Point[] };
/** Where it leans back while it stands, how far (radians), and how high the middle of the body is then. */
export const STANCE = { hip: [0, -0.03, 0.1] as Point, lean: 0.62, high: 0.66 };
/** Half the span of the two pairs, where they begin, and how long they are once folded. */
export const WINGS = [{ half: 1.62, root: [0.055, 0.055, -0.15] as Point, folded: 0.98 }, { half: 0.92, root: [0.05, 0.03, 0.09] as Point, folded: 0.66 }] as const;
export const LEG = { hip: [0.05, -0.07, 0.1] as Point, long: 0.59 };
/** Middle of the eyes, from where the neck ends, and their radius. */
export const CLOUDWING_EYE: Point = [0.036, 0.022, -0.045], EYE_RADIUS = 0.0165;

const body = melt([
  { blend: 0.06, field: ball([0, 0, -0.06], [0.1, 0.105, 0.22]) },
  { blend: 0.06, field: limb([0, 0.0, 0.0], [0, 0.03, 0.34], 0.085, 0.025) },
  { blend: 0.05, field: limb([0, 0.01, -0.18], [0, 0.035, -0.31], 0.07, 0.036) },
] satisfies Volume[]);
const head = melt([
  { blend: 0.03, field: ball([0, 0.012, -0.03], [0.041, 0.041, 0.058]) },
  { blend: 0.025, field: limb([0, 0.008, -0.07], [0, -0.012, -0.2], 0.022, 0.006) },
  { blend: 0.02, field: limb([0, 0.005, 0.0], [0, -0.006, 0.045], 0.032, 0.027) },
] satisfies Volume[]);

/** Front and back edge of a wing at a share of its half span, in metres behind its root. */
const front = (pair: number, s: number): number => (pair ? 0.02 * Math.sin(Math.PI * s) * -1 + 0.34 * s ** 1.7 : -0.15 * Math.sin(Math.PI * clamp(s * 1.25)) + 0.52 * s ** 2.1);
const depth = (pair: number, s: number): number => (pair ? 0.24 : 0.33) * (1 - s ** 2.6) ** 0.8 * lerp(0.8, 1, smooth(0, 0.25, s)) + 0.012;
/** The back edge runs out in soft lobes, one for each feather. */
const lobes = (pair: number, s: number): number => (0.5 - 0.5 * Math.cos(s * (pair ? 7 : 11) * Math.PI * 2)) * 0.05 * (1 - 0.5 * s);

/** `level`: 0 close by, 1 far away. */
export const cloudwingGeometry = (level: 0 | 1): InstancedBufferGeometry => {
  const S = new Sculpture(), fine = level === 0, none: Four = [0, 0, 0, 0];
  const line = (fine ? [0.33, 0.24, 0.12, 0, -0.1, -0.19, -0.27] : [0.3, 0.08, -0.14, -0.26]).map((z): Point => [0, lerp(0, 0.03, smooth(0, 0.3, Math.abs(z))), z]);
  S.wrap(body, line, fine ? 10 : 5, (p, along, _r, n) => ({ part: [CLOUDWING.body, along, 0, openness(body, p, n, 0.05)], more: none }), { most: 0.3 });

  // Rings around a middle line that only the shader knows: how far along they are, the angle, and the radius.
  const rings = fine ? 13 : 5, sides = fine ? 7 : 4;
  S.sheet(rings, sides, (t, round) => {
    const a = round * Math.PI * 2, r = lerp(0.062, 0.024, smooth(0, 0.5, t)) + 0.004 * smooth(0.8, 1, t);
    return { p: [0, 0, 0], n: [Math.cos(a), Math.sin(a), 0], tag: { part: [CLOUDWING.neck, t, a, 1], more: [r, 0, 0, 0] } };
  });
  S.wrap(head, (fine ? [0.03, 0, -0.03, -0.058, -0.085, -0.13, -0.18] : [0.01, -0.05, -0.14]).map((z): Point => [0, z < -0.07 ? lerp(0.006, -0.01, (z + 0.07) / -0.12) : 0.006, z]), fine ? 8 : 4, (p, along) => ({ part: [CLOUDWING.head, along, 0, 1], more: [...p, 0] as Four }), { most: 0.1 });
  if (fine) for (const s of [-1, 1]) { const c: Point = [s * CLOUDWING_EYE[0], CLOUDWING_EYE[1], CLOUDWING_EYE[2]]; S.wrap(ball(c, [EYE_RADIUS, EYE_RADIUS, EYE_RADIUS]), [-0.5, 0.5].map((k): Point => [c[0], c[1] + k * EYE_RADIUS, c[2]]), 6, () => ({ part: [CLOUDWING.eye, 0, s, 1], more: none })); }
  // Three plumes behind the head, each with a light at its end.
  for (let i = -1; i <= 1; i++) if (fine || !i) S.blade(fine ? 6 : 2, (t) => ({ p: [i * (0.012 + 0.05 * t), 0.032 + 0.07 * t - 0.09 * t * t, 0.01 + (0.24 - Math.abs(i) * 0.05) * t], side: [0.007 + 0.012 * Math.sin(Math.PI * t), 0, 0], n: [0, 1, 0.2] }), (t, across) => ({ part: [CLOUDWING.crest, t, across, 1], more: [i, 0, 0, 0] }));

  // Wings lie flat, x outward and z to the back, both counted from the root. `more`: which side, which pair, and across the wing from front to back.
  for (const pair of [0, 1] as const) for (const side of [-1, 1]) {
    const { half } = WINGS[pair];
    S.sheet(fine ? (pair ? 14 : 22) : pair ? 4 : 7, fine ? 4 : 1, (s0, c) => {
      const s = s0 ** 0.9, z = front(pair, s) + c * (depth(pair, s) - lobes(pair, s) * c ** 3);
      return { p: [side * s * half, 0.014 * Math.sin(Math.PI * c) * (1 - s), z], n: [0, 1, 0], tag: { part: [CLOUDWING.wing, s, c, 1], more: [side, pair, 0, 0] } };
    });
  }

  for (const s of [-1, 1]) {
    // Legs hang straight down from the hip. Counted from there, and turned by the shader.
    const l = LEG.long, bone = melt([{ blend: 0.03, field: limb([0, 0, 0], [0, -0.2, 0.045], 0.026, 0.0125) }, { blend: 0.012, field: limb([0, -0.2, 0.045], [0, 0.012 - l, 0], 0.0115, 0.0095) }] satisfies Volume[]);
    S.wrap(bone, (fine ? [0.0, -0.07, -0.14, -0.2, -0.27, -0.42, 0.03 - l] : [-0.02, -0.2, 0.03 - l]).map((y): Point => [0, y, y > -0.2 ? (-y / 0.2) * 0.045 : lerp(0.045, 0, (-y - 0.2) / (l - 0.2))]), fine ? 5 : 3, (p, along) => ({ part: [CLOUDWING.leg, along, 0, 1], more: [s, ...p] as Four }), { most: 0.08 });
    if (fine) for (const [a, long] of [[0, 0.085], [0.6, 0.075], [-0.6, 0.075], [Math.PI, 0.05]]) S.blade(2, (t) => ({ p: [-Math.sin(a) * long * t, 0.014 - l - 0.006 * t, -Math.cos(a) * long * t], side: [Math.cos(a) * 0.009, 0, -Math.sin(a) * 0.009], n: unit([0, 1, 0]) }), (t) => ({ part: [CLOUDWING.leg, 1, 0, 1], more: [s, -Math.sin(a) * long * t, 0.014 - l - 0.006 * t, -Math.cos(a) * long * t] }));
  }

  // Ribbons: along and across, and then length, width, and how far to the side they begin.
  for (const [i, long, wide] of [[0, 1.45, 0.026], [-1, 1.05, 0.02], [1, 1.05, 0.02]]) if (fine || !i) S.sheet(fine ? 16 : 5, 1, (t, u) => ({ p: [0, 0, 0], n: [0, 1, 0], tag: { part: [CLOUDWING.ribbon, t, u * 2 - 1, 1], more: [long, wide * (1 - t ** 3) * lerp(0.55, 1, smooth(0, 0.3, t)), i, 0] } }));
  return S.geometry();
};
