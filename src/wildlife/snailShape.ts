// A lantern snail, one unit long: a coil of glass on a soft foot, with two eyes on stalks.
import type { InstancedBufferGeometry } from 'three/webgpu';
import { ball, clamp, cross, lerp, limb, melt, openness, plus, Sculpture, smooth, unit, type Four, type Point, type Tag, type Volume } from './sculpt.ts';

export const SNAIL = { shell: 0, body: 1, stalk: 2, eye: 3 };
/** Where everything soft goes when the snail draws in. */
export const MOUTH: Point = [0.01, 0.13, -0.05];

const TURNS = 3.1, GROWTH = 2.15, COIL = 0.2, TUBE = 0.15, END = -1.05, CENTRE: Point = [0, 0.335, 0.13], ROLL = 0.3;
/** A point on the shell. `u` runs from the tip to the mouth, `round` once around the tube. */
const onShell = (u: number, round: number): Point => {
  const back = TURNS * (1 - u), shrink = GROWTH ** -back, angle = END - Math.PI * 2 * back, flare = 1 + 0.16 * smooth(0.965, 1, u), a = round * Math.PI * 2;
  const out = COIL * shrink + Math.cos(a) * TUBE * shrink * flare, x = 0.17 * (1 - shrink) + Math.sin(a) * TUBE * 1.12 * shrink * flare, y = Math.sin(angle) * out, z = -Math.cos(angle) * out;
  return [CENTRE[0] + x * Math.cos(ROLL) - y * Math.sin(ROLL) - 0.03, CENTRE[1] + y * Math.cos(ROLL) + x * Math.sin(ROLL), CENTRE[2] + z];
};

const soft: Volume[] = [
  { blend: 0.06, field: limb([0, 0.012, 0.64], [0, 0.045, 0.3], 0.014, 0.062) },
  { blend: 0.08, field: limb([0, 0.045, 0.3], [0, 0.07, -0.2], 0.062, 0.085) },
  { blend: 0.08, field: limb([0, 0.08, -0.16], [0, 0.17, -0.43], 0.08, 0.064) },
  { blend: 0.09, field: limb([0, 0.1, 0.02], [0.005, 0.19, -0.01], 0.085, 0.075) },
  { blend: 0.05, field: ball([0, 0.175, -0.47], [0.062, 0.06, 0.08]) },
  { blend: 0.05, field: ball([0, 0.105, -0.5], [0.055, 0.045, 0.05]) },
], blob = melt(soft);
/** Flat below, with a skirt that spreads on the ground. */
const body = (x: number, y: number, z: number): number => { const wide = 1.15 + 0.75 * smooth(0.07, 0.0, y) * smooth(-0.62, -0.3, z); return Math.max(blob(x / wide, y, z), -y); };

export const snailGeometry = (level: 0 | 1): InstancedBufferGeometry => {
  const S = new Sculpture(), fine = level === 0;
  // More rings where the coil is large.
  const rings = fine ? 38 : 11, sides = fine ? 7 : 4, uAt = (t: number) => 1 - (1 - t) ** 1.5 * 0.985;
  S.sheet(rings, sides, (t, round) => {
    const u = uAt(t), e = 0.004, p = onShell(u, round), n = unit(cross(plus(onShell(u, round + e), onShell(u, round - e), -1), plus(onShell(Math.min(1, u + e), round), onShell(u - e, round), -1)));
    return { p, n, tag: { part: [SNAIL.shell, u, round, lerp(1, 0.25, smooth(-0.2, -0.95, Math.cos(round * Math.PI * 2)))], more: [(1 - u) * TURNS, 0, 0, 0] } };
  });
  const line = (fine ? [0.6, 0.45, 0.25, 0.1, 0.0, -0.1, -0.25, -0.36, -0.46, -0.52] : [0.56, 0.3, -0.1, -0.4, -0.5]).map((z): Point => [0, z > 0.3 ? lerp(0.02, 0.045, clamp((0.64 - z) / 0.34)) : z > -0.2 ? 0.055 : lerp(0.075, 0.16, clamp((-0.2 - z) / 0.27)), z]);
  S.wrap(body, line, fine ? 8 : 5, (p, along, _r, n) => ({ part: [SNAIL.body, along, smooth(0.075, 0.0, p[1]) * clamp(Math.abs(p[0]) / 0.11), openness(blob, p, n, 0.05)], more: [...MOUTH, 0] }));
  for (const s of [-1, 1]) {
    const root: Point = [s * 0.034, 0.205, -0.48], knee: Point = [s * 0.062, 0.33, -0.55], tip: Point = [s * 0.098, 0.445, -0.585], more: Four = [...root, s], tag = (kind: number) => (_p: Point, along: number): Tag => ({ part: [kind, along, 0, 1], more });
    S.wrap(melt([{ blend: 0.01, field: limb(root, knee, 0.0185, 0.0125) }, { blend: 0.01, field: limb(knee, tip, 0.0125, 0.0105) }]), fine ? [root, plus(root, plus(knee, root, -1), 0.5), knee, tip] : [root, tip], fine ? 4 : 3, tag(SNAIL.stalk), { open: [true, true], most: 0.03 });
    if (!fine) continue;
    S.wrap(ball(tip, [0.024, 0.027, 0.024]), [0.014, 0, -0.014].map((k) => plus(tip, [0, k, 0])), 6, (p) => ({ part: [SNAIL.eye, unit(plus(p, tip, -1))[1], 0, 1], more }));
    const low: Point = [s * 0.03, 0.12, -0.53], end: Point = [s * 0.058, 0.085, -0.64];
    S.wrap(limb(low, end, 0.0125, 0.007), [low, end], 4, (_p, along) => ({ part: [SNAIL.stalk, along * 0.6, 0, 0.9], more: [...low, s] }), { open: [true, false], most: 0.02, aside: [0, 1, 0] });
  }
  return S.geometry();
};
