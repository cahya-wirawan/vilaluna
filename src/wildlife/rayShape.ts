// A sky ray with a span of one: wide leaf-like wings that swell into a slim body, and ribbons that trail behind.
import type { InstancedBufferGeometry } from 'three/webgpu';
import { clamp, lerp, limb, melt, Sculpture, smooth, unit, type Point } from './sculpt.ts';

/** wing: the skin seen from above. under: the belly below it. feeler: beside the mouth. */
export const RAY = { wing: 0, feeler: 1, ribbon: 2, under: 3 };
const bump = (x: number, w: number) => Math.exp(-((x / w) ** 2));
/** Front and back edge. `a` runs from 0 in the middle to 1 at the tip. Head and tail grow out of the edges. */
const front = (a: number) => -0.225 + 0.33 * a ** 2.3 - 0.052 * bump(a, 0.12), wingRear = (a: number) => 0.2 - 0.095 * a ** 1.2 - 0.014 * Math.cos(a * Math.PI * 7) * (1 - a) * smooth(0.05, 0.25, a), rear = (a: number) => wingRear(a) + 0.12 * bump(a, 0.055);
/** How much of the body is at a place: 1 on the spine, nothing out on the wings. */
const trunk = (x: number, z: number): number => {
  const wide = lerp(lerp(0.043, 0.056, smooth(-0.24, -0.08, z)), 0.013, smooth(-0.04, 0.24, z)), a = clamp(Math.abs(x) * 2), v = clamp((z - front(a)) / Math.max(1e-5, rear(a) - front(a)));
  return bump(x, wide) * lerp(1, 0.2, smooth(-0.02, 0.27, z)) * Math.sqrt(clamp(v / 0.16)) * Math.sqrt(clamp((1 - v) / 0.1)) * smooth(0.16, 0.1, Math.abs(x));
};
const wing = (x: number, z: number) => 0.012 * (1 - clamp(Math.abs(x) * 2) ** 2) * Math.sin(Math.PI * clamp((z + 0.225) / 0.43));
const above = (x: number, z: number) => wing(x, z) + 0.034 * trunk(x, z), below = (x: number, z: number) => wing(x, z) - 0.03 * trunk(x, z) - 0.0004;
const eyeAt = { x: 0.036, z: -0.205 };
export const RAY_EYE: Point = [eyeAt.x, above(eyeAt.x, eyeAt.z), eyeAt.z];

/** `level`: 0 close by, 1 far away, 'great' for the one that people sit on. */
export const rayGeometry = (level: 0 | 1 | 'great'): InstancedBufferGeometry => {
  const S = new Sculpture(), fine = level !== 1, great = level === 'great';
  const skin = (rows: number, columns: number, reach: number, high: (x: number, z: number) => number, up: 1 | -1) => S.sheet(rows, columns, (t, u) => {
    // Rows and columns are closer together around the head.
    const s = u * 2 - 1, v = t ** 1.25, a = Math.abs(s) ** (fine ? 1.5 : 1.15) * reach, x = Math.sign(s) * a * 0.5, z = lerp(front(a), rear(a), v), e = 0.004;
    return { p: [x, high(x, z), z], n: unit([(high(x - e, z) - high(x + e, z)) * up, 2 * e * up, (high(x, z - e) - high(x, z + e)) * up]), tag: { part: [up > 0 ? RAY.wing : RAY.under, v, a, trunk(x, z)], more: [0, 0, 0, 0] } };
  });
  skin(great ? 22 : fine ? 8 : 2, great ? 84 : fine ? 30 : 12, 1, above, 1);
  if (fine) {
    skin(great ? 14 : 8, great ? 24 : 12, 0.32, below, -1);
    // Two soft feelers beside the mouth.
    for (const s of [-1, 1]) {
      const line: Point[] = [[s * 0.03, 0.002, -0.225], [s * 0.042, -0.001, -0.262], [s * 0.046, -0.008, -0.292], [s * 0.038, -0.016, -0.314]];
      S.wrap(melt([{ blend: 0.012, field: limb(line[0], line[1], 0.0125, 0.0115) }, { blend: 0.012, field: limb(line[1], line[2], 0.0115, 0.008) }, { blend: 0.012, field: limb(line[2], line[3], 0.008, 0.0035) }]), line, great ? 12 : 5, (_p, _t, _r, n) => ({ part: [RAY.feeler, n[1] * 0.5 + 0.5, 0, 1], more: [0, 0, 0, 0] }), { open: [true, false], most: 0.03 });
    }
  }
  // Ribbons: root, length and width. The shader lays them out along the way the ray has come.
  const ribbon = (x: number, z: number, length: number, width: number, steps: number) => S.sheet(steps, 1, (t, u) => ({ p: [x, 0, z], n: [0, 1, 0], tag: { part: [RAY.ribbon, t, u * 2 - 1, 1], more: [length, width, x * 7 + length, 0] } }));
  for (const s of [-1, 1]) {
    ribbon(s * 0.007, rear(0.014) - 0.03, 1.35, 0.016, great ? 72 : fine ? 18 : 6);
    if (fine) { ribbon(s * 0.21, rear(0.42) - 0.012, 0.75, 0.01, great ? 44 : 10); ribbon(s * 0.487, rear(0.974) - 0.004, 0.5, 0.009, great ? 30 : 7); }
  }
  return S.geometry();
};
