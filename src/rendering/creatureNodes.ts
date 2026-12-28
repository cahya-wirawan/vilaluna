// Pieces that the materials of the animals share.
import { Color, type Node, type UniformArrayNode } from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, cos, cross, dot, float, int, mix, normalView, positionViewDirection, positionWorld, sin, smoothstep, step, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import type { Transmission } from './translucent.ts';

export type Vec2 = Node<'vec2'>;
export type Vec3 = Node<'vec3'>;
export type Vec4 = Node<'vec4'>;
export type Float = Node<'float'>;
type Kind = 'float' | 'vec2' | 'vec3' | 'vec4';

export const colour = (hex: string): Vec3 => uniform(new Color(hex)) as unknown as Vec3;
export const attr = <T extends Kind>(name: string, type: T): Node<T> => attribute(name, type) as unknown as Node<T>;
export const passed = <T extends Kind>(type: T, name: string) => varyingProperty(type, name) as unknown as Node<T> & { assign(v: unknown): void };

/** 1 where a part number is `n`, else 0. */
export const only = (part: Float, n: number): Float => step(float(n - 0.5), part).mul(step(part, float(n + 0.5)));

/** Turns a vector with a quaternion. */
export const rotate = (v: Vec3, q: Vec4): Vec3 => { const t = cross(q.xyz, v).mul(2); return v.add(t.mul(q.w)).add(cross(q.xyz, t)); };

/** Bends a resting point with the two joints that hold it. `aMore` has both numbers and the share of the second. */
export const skinned = (rows: UniformArrayNode<'vec4'>, perAnimal: number) => {
  const base = int(attr('iWho', 'float')).mul(int(perAnimal)).toVar(), hold = attr('aMore', 'vec4').toVar(), a = base.add(int(hold.x).mul(int(3))).toVar(), b = base.add(int(hold.y).mul(int(3))).toVar();
  const row = (at: typeof a, i: number) => rows.element(at.add(int(i))) as unknown as Vec4, lines = [0, 1, 2].map((i) => row(a, i).mul(hold.z.oneMinus()).add(row(b, i).mul(hold.z)).toVar());
  return {
    lines,
    point: (p: Vec3) => vec3(dot(lines[0], vec4(p, 1)), dot(lines[1], vec4(p, 1)), dot(lines[2], vec4(p, 1))),
    vector: (v: Vec3) => vec3(dot(lines[0].xyz, v), dot(lines[1].xyz, v), dot(lines[2].xyz, v)),
    face: rows.element(base.add(int(perAnimal - 1))) as unknown as Vec4,
  };
};

/** The view-space normal. Thin parts show the camera whichever side it looks at. */
export const towardsEye = (normal: Vec3, thin: Float): Vec3 => {
  const n = normal.normalize(), flip = step(0, dot(n, cameraPosition.sub(positionWorld))).mul(2).sub(1);
  return cameraViewMatrix.mul(vec4(n.mul(flip.mul(thin).add(thin.oneMinus())), 0)).xyz.normalize();
};

/** Light that shines through a thin part: from behind, and as a glare around the lamp. */
export const lightThrough = (film: Vec3, behind = 1, glare = 1, all = 0.1): Transmission => ({ lightDirection, lightColor }) =>
  lightColor.mul(film).mul(dot(normalView, lightDirection).negate().max(0).mul(behind).add(dot(positionViewDirection, lightDirection).negate().max(0).pow(5).mul(glare)).add(all)).mul(1 / Math.PI);

/** Turns `v` by a nod and then sideways. */
export const spin = (v: Vec3, yaw: Float, nod: Float): Vec3 => {
  const c = cos(nod), s = sin(nod), y = v.y.mul(c).sub(v.z.mul(s)), z = v.y.mul(s).add(v.z.mul(c)), c2 = cos(yaw), s2 = sin(yaw);
  return vec3(v.x.mul(c2).add(z.mul(s2)), y, z.mul(c2).sub(v.x.mul(s2))) as unknown as Vec3;
};

/** Almost black, with a warm rim and a spark of sky. `close`: how far the lids are shut. */
export const eyeball = (p: Vec3, at: readonly number[], radius: number, close: Float, rim: Vec3, skin: Vec3): { colour: Vec3; spark: Float; lid: Float } => {
  const side = p.x.sign(), o = vec3(p.x.sub(side.mul(at[0])), p.y.sub(at[1]), p.z.sub(at[2])).div(radius).toVar(), ring = o.sub(vec3(side.mul(0.42), 0.02, -0.9)).length().toVar();
  const spark = smoothstep(0.26, 0.14, o.sub(vec3(side.mul(0.42).sub(0.3), 0.4, -0.84)).length()).add(smoothstep(0.13, 0.06, o.sub(vec3(side.mul(0.42).add(0.28), -0.3, -0.88)).length()).mul(0.45)).toVar();
  const lid = smoothstep(-0.06, 0.06, o.y.sub(close.mul(-1.4).add(0.98))).max(smoothstep(-0.06, 0.06, close.mul(0.6).sub(1).sub(o.y))).toVar(), seam = smoothstep(0.12, 0.04, o.y.add(0.42).sub(o.x.mul(o.x).mul(0.3)).abs()).mul(smoothstep(0.8, 1, close));
  return { colour: mix(mix(vec3(0.007, 0.006, 0.01), rim, smoothstep(0.62, 0.95, ring)), skin.mul(seam.mul(-0.75).add(1)), lid) as unknown as Vec3, spark: spark.mul(lid.oneMinus()) as unknown as Float, lid };
};
