import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, type Node } from 'three/webgpu';
import { Fn, If, smoothstep, step, texture, uniform, vec2, vec4 } from 'three/tsl';
import type { GardenPlan } from '../world/garden.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;

/** The ground of the garden aloft for shaders, in the same form as the map of the land: height, growth, moisture, shade. */
export class GardenMap {
  /** 1 while the camera is up there. */
  readonly aloft = uniform(0);
  private readonly map: DataTexture;
  private readonly plan: GardenPlan;
  readonly level: number;

  constructor(plan: GardenPlan) {
    this.plan = plan;
    this.level = plan.level;
    const n = Math.sqrt(plan.heights.length), data = new Uint16Array(n * n * 4), half = DataUtils.toHalfFloat, trees = plan.plants.filter((p) => p[9].startsWith('tree'));
    for (let k = 0; k < n * n; k++) {
      const x = plan.x - plan.half + (k % n) * plan.cell, z = plan.z - plan.half + Math.floor(k / n) * plan.cell, shade = Math.max(0, ...trees.map((t) => 1 - Math.hypot(t[0] - x, t[2] - z) / 4.2));
      data.set([half(plan.heights[k] - plan.level), half(plan.green[k]), half(0.8), half(Math.min(1, shade * 1.4))], k * 4);
    }
    this.map = new DataTexture(data, n, n, RGBAFormat, HalfFloatType);
    this.map.magFilter = this.map.minFilter = LinearFilter;
    this.map.needsUpdate = true;
  }

  private at(xz: Vec2): Vec4 {
    const { plan } = this, n = Math.sqrt(plan.heights.length), uv = xz.sub(vec2(plan.x, plan.z)).add(plan.half).div(plan.cell).add(0.5).div(n);
    const v = (texture(this.map, uv as unknown as Vec2) as unknown as { level(n: number): Vec4 }).level(0).toVar();
    return vec4(v.x.add(plan.level), v.yzw) as unknown as Vec4;
  }

  private inside(xz: Vec2): Float {
    return step(xz.sub(vec2(this.plan.x, this.plan.z)).length(), this.plan.radius - 0.4) as unknown as Float;
  }

  /** What grass grows on: the land, or the garden while someone is up there. For vertex shaders. */
  lawn(land: Vec4, xz: Vec2): Vec4 {
    return Fn(() => {
      const out = land.toVar();
      If(this.aloft.mul(this.inside(xz)).greaterThan(0.5), () => { out.assign(this.at(xz)); });
      return out;
    })() as unknown as Vec4;
  }

  /** 1 on the floor of the garden, 0 elsewhere, with a soft border at the rim. */
  floor(p: Vec3): Float {
    const { x, z, radius, level } = this.plan;
    return smoothstep(radius - 0.4, radius - 2, p.xz.sub(vec2(x, z)).length()).mul(smoothstep(level - 1.3, level - 0.7, p.y)) as unknown as Float;
  }

  /** Height of the ground below something in the air. */
  below(land: Float, p: Vec3): Float {
    return Fn(() => {
      const out = land.toVar();
      If(this.inside(p.xz).mul(step(this.plan.level - 1.2, p.y)).greaterThan(0.5), () => { out.assign(this.at(p.xz).x); });
      return out;
    })() as unknown as Float;
  }
}
