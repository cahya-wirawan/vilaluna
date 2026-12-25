// A bloomtail, one unit long from its nose to where the tail begins: slender, on four short legs, with ears like leaves. Its
// tail is a stem that ends in a blossom. The petals are only numbers here; the shader opens and closes them.
import type { InstancedBufferGeometry } from 'three/webgpu';
import { ball, clamp, lerp, limb, melt, openness, plus, Sculpture, smooth, unit, type Four, type Point, type Tag, type Volume } from './sculpt.ts';

export const BLOOMTAIL = { skin: 0, leg: 1, ear: 2, eye: 3, stem: 4, petal: 5, heart: 6 };
export const EYES: Point = [0.066, 0.472, -0.418], EYES_RADIUS = 0.041;
/** Where the tail leaves the body, and where its blossom is while it stands up. */
export const RUMP: Point = [0, 0.27, 0.4], TIP: Point = [0, 0.84, 0.6];
/** The tail between the two, `t` from 0 to 1. */
export const tail = (t: number): Point => { const a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t; return [0, RUMP[1] * a + 0.36 * b + TIP[1] * c, RUMP[2] * a + 0.74 * b + TIP[2] * c]; };

const volumes: Volume[] = [
  { blend: 0.08, field: ball([0, 0.25, 0.25], [0.1, 0.122, 0.145]) },
  { blend: 0.08, field: limb([0, 0.27, 0.22], [0, 0.272, -0.12], 0.084, 0.07) },
  { blend: 0.08, field: ball([0, 0.262, -0.14], [0.084, 0.108, 0.105]) },
  { blend: 0.07, field: limb([0, 0.29, -0.2], [0, 0.42, -0.34], 0.07, 0.054) },
  { blend: 0.05, field: ball([0, 0.468, -0.375], [0.096, 0.087, 0.096]) },
  { blend: 0.05, field: limb([0, 0.44, -0.42], [0, 0.428, -0.495], 0.05, 0.027) },
  ...[-1, 1].flatMap((s): Volume[] => [
    { blend: 0.05, field: ball([s * 0.044, 0.436, -0.4], [0.05, 0.044, 0.052]) },
    { blend: 0.05, field: ball([s * 0.076, 0.215, 0.235], [0.056, 0.105, 0.105]) },
    { blend: 0.05, field: ball([s * 0.058, 0.235, -0.15], [0.042, 0.07, 0.055]) },
  ]),
  { blend: 0.09, field: limb([0, 0.27, 0.36], [0, 0.3, 0.47], 0.05, 0.03) },
], body = melt(volumes);
/** How far a point turns with the head. */
const headed = (z: number, y: number): number => smooth(-0.22, -0.36, z) * smooth(0.27, 0.38, y);

export const bloomtailGeometry = (level: 0 | 1): InstancedBufferGeometry => {
  const S = new Sculpture(), fine = level === 0;
  const line = (fine ? [0.42, 0.34, 0.24, 0.12, 0.0, -0.1, -0.18, -0.25, -0.31, -0.355, -0.405, -0.45, -0.488] : [0.36, 0.18, -0.05, -0.2, -0.33, -0.42, -0.485]).map((z): Point => [0, z > -0.15 ? lerp(0.262, 0.25, smooth(-0.1, 0.25, z)) : z > -0.4 ? lerp(0.27, 0.46, smooth(-0.15, -0.37, z)) : lerp(0.46, 0.43, clamp((-0.4 - z) / 0.09)), z]);
  S.wrap(body, line, fine ? 11 : 6, (p, along, _r, n) => ({ part: [BLOOMTAIL.skin, along, 0, openness(body, p, n, 0.05)], more: [0, 0, 0, headed(p[2], p[1])] }), { most: 0.3 });

  for (const s of [-1, 1]) {
    // Legs hang from the body like pendulums: `more` is where from, and when in the step it is their turn.
    for (const front of [true, false]) {
      const hip: Point = front ? [s * 0.062, 0.235, -0.155] : [s * 0.078, 0.215, 0.235], knee: Point = front ? [s * 0.07, 0.13, -0.135] : [s * 0.092, 0.115, 0.285], foot: Point = front ? [s * 0.072, 0.024, -0.165] : [s * 0.095, 0.024, 0.2];
      const leg = melt([{ blend: 0.03, field: limb(hip, knee, front ? 0.034 : 0.044, 0.025) }, { blend: 0.02, field: limb(knee, plus(foot, [0, 0.02, 0.02]), 0.024, 0.017) }, { blend: 0.02, field: ball(plus(foot, [0, 0, -0.018]), [0.026, 0.021, 0.042]) }]);
      S.wrap((x, y, z) => Math.max(leg(x, y, z), 0.003 - y), [plus(hip, [0, -0.01, 0]), ...(fine ? [plus(hip, plus(knee, hip, -1), 0.55)] : []), knee, plus(foot, [0, 0.04, 0.012]), plus(foot, [0, 0, -0.012])], fine ? 6 : 4, (_p, along) => ({ part: [BLOOMTAIL.leg, along, front ? 0 : 1, 0.55 + 0.4 * along], more: [...hip, (front ? 0 : 0.42) + (s > 0 ? 0.09 : 0)] }), { open: [true, false], most: 0.1, aside: [1, 0, 0] });
    }
    const ear: Point = [s * 0.058, 0.53, -0.352], out = 0.62;
    S.blade(fine ? 5 : 2, (t) => { const w = 0.048 * Math.sin(Math.PI * clamp(0.12 + t * 0.88)) ** 0.75; return { p: plus(ear, [s * Math.sin(out) * 0.21 * t, Math.cos(out) * 0.21 * t, 0.075 * t + 0.03 * t * t]), side: [w * Math.cos(out), -s * w * Math.sin(out), 0], n: unit([s * 0.35, 0.3, -0.9]) }; }, (t, across) => ({ part: [BLOOMTAIL.ear, t, across, 1], more: [...ear, 1] as Four }));
    const c: Point = [s * EYES[0], EYES[1], EYES[2]], r = EYES_RADIUS;
    S.wrap(ball(c, [r, r, r]), (fine ? [-0.6, 0, 0.6] : [-0.3, 0.3]).map((k) => plus(c, [0, k * r, 0])), fine ? 7 : 4, () => ({ part: [BLOOMTAIL.eye, 0, s, 1], more: [0, 0, 0, 1] }));
  }

  // The stem knows the middle of itself at every point, so that it can bend anywhere without getting thinner.
  const steps = fine ? 7 : 3, radius = (t: number) => lerp(0.034, 0.015, t) + 0.012 * smooth(0.86, 1, t);
  S.sheet(steps, fine ? 6 : 4, (t, round) => { const a = round * Math.PI * 2, c = tail(t), r = radius(t), n: Point = [Math.cos(a), Math.sin(a) * 0.45, Math.sin(a) * 0.9]; return { p: plus(c, n, r), n: unit(n), tag: { part: [BLOOMTAIL.stem, t, round, 0.9], more: [...c, 0] } }; });

  // Two rings of petals: angle around the blossom, length, width, and which ring.
  for (const [ring, count, long, wide] of [[0, 5, 0.3, 0.1], [1, 5, 0.21, 0.072]] as const) for (let i = 0; i < count; i++) {
    const a = ((i + ring * 0.5) / count) * Math.PI * 2, tag = (along: number, across: number): Tag => ({ part: [BLOOMTAIL.petal, along, across, 1], more: [a, long, wide, ring] });
    if (!fine && ring) continue;
    S.sheet(fine ? 5 : 3, 2, (t, across) => ({ p: [...TIP], n: [0, 1, 0], tag: tag(t, across * 2 - 1) }));
  }
  // Five threads with a bead of light on each.
  for (let i = 0; i < (fine ? 5 : 1); i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, r = fine ? 0.018 : 0.04;
    S.wrap(ball([0, 0, 0], [r, r, r]), [[0, -r * 0.4, 0], [0, r * 0.4, 0]], 4, (p) => ({ part: [BLOOMTAIL.heart, fine ? 1 : 0.6, a, 1], more: [...p, 0] as Four }));
  }
  return S.geometry();
};
