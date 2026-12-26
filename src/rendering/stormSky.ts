import { Color, Vector4, type DataTexture, type Node } from 'three/webgpu';
import { dot, exp, float, Fn, If, mix, smoothstep, texture, uniform, vec2 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { GLOWS, glowOf, type Glow } from '../world/farStorm.ts';
import { each, hill, sharedArray, sharedCount } from './shared.ts';
import { worldTime } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const S = CONFIG.weather.storm, PI2 = Math.PI * 2;

/** Tall clouds that stand around the horizon at night, with light swelling in them. The sky draws them in front of planet and stars. */
export class StormSky {
  readonly amount = uniform(0);
  private readonly lights = Array.from({ length: GLOWS }, () => new Vector4(0, 0, -1, 0)); // direction, brightness
  private readonly sizes = Array.from({ length: GLOWS }, () => new Vector4(1, 0, 0, 0)); // 1 / width²
  private readonly lightNodes = sharedArray(this.lights, 'vec4');
  private readonly sizeNodes = sharedArray(this.sizes, 'vec4');
  private readonly count = sharedCount();
  private readonly noise: DataTexture;

  constructor(noise: DataTexture) {
    this.noise = noise;
  }

  update(amount: number, glows: readonly Glow[]): void {
    this.amount.value = amount;
    this.count.value = glows.length;
    glows.forEach((g, i) => { this.lights[i].set(g.x, g.y, g.z, glowOf(g)); this.sizes[i].x = 1 / (g.wide * g.wide); });
  }

  /** Puts the clouds over the colour of the sky. */
  over(sky: Vec3, dir: Vec3, planet: Vec3): Vec3 {
    const { noise } = this, tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3, tex = (u: Float, v: Float) => texture(noise, vec2(u, v)).level(float(0)) as unknown as Vec4;
    return Fn(() => {
      const colour = sky.toVar();
      If(this.amount.greaterThan(0.001).and(dir.y.lessThan(S.top[1] + 0.12)).and(dir.y.greaterThan(-0.12)), () => {
        // Around the horizon the noise repeats a whole number of times, so there is no seam.
        const round = dir.x.atan(dir.z.negate()).div(PI2).toVar(), up = dir.y.toVar(), t = worldTime;
        const tower = tex(round.mul(2).add(t.mul(0.0002)), float(0.37)).r.mul(0.8).add(tex(round.mul(4).add(t.mul(0.0004)), float(0.71)).g.mul(0.2)).toVar();
        const billow = tex(round.mul(6).add(t.mul(0.0004)), up.mul(1.1).sub(t.mul(0.0006))).g.toVar(), fine = tex(round.mul(17).add(t.mul(0.0007)), up.mul(3).sub(t.mul(0.0012))).r.toVar();
        const low = smoothstep(0.86, 0.99, dot(dir, planet)).mul(S.shy).oneMinus(), top = mix(float(S.top[0]), float(S.top[1]).mul(low), smoothstep(0.33, 0.66, tower)).toVar();
        // Round heads: the edge follows the folds inside.
        const lump = billow.sub(0.5).mul(0.2).add(fine.sub(0.5).mul(0.1)).toVar(), inside = top.add(lump).sub(up).toVar(), thick = smoothstep(-0.01, 0.028, inside).mul(this.amount).toVar();
        // They catch what light the night has. Further down they are one dark mass.
        const head = smoothstep(0.16, 0.0, inside).mul(smoothstep(0.3, 0.7, billow.mul(0.55).add(fine.mul(0.45)))), lit = float(0).toVar(), wide = float(0).toVar();
        const cloud = tint(S.cloud).mul(billow.mul(0.7).add(0.5)).add(tint(S.rim).mul(head.mul(S.edge))).toVar();
        each(this.count, (i) => {
          const g = this.lightNodes.element(i) as unknown as Vec4, size = this.sizeNodes.element(i) as unknown as Vec4, off = dot(dir, g.xyz).oneMinus().mul(2).mul(size.x).toVar(); // angle² for small angles
          lit.addAssign(exp(off.negate()).mul(g.w));
          wide.addAssign(exp(off.mul(-0.3)).mul(g.w));
        });
        // The light is deep inside: folds of the cloud stand dark before it, and its edges glow.
        const folds = hill(billow.sub(0.56).div(0.2) as unknown as Float).mul(0.8).add(fine.mul(0.55)).add(0.06);
        const glow = tint(S.light).mul(lit.mul(folds).add(wide.mul(0.08)).mul(S.glow)).toVar(), fade = smoothstep(S.top[1] + 0.12, S.top[1] * 0.4, up);
        colour.assign(mix(colour.add(glow.mul(0.12).mul(fade)), cloud.add(glow), thick));
      });
      return colour;
    })() as unknown as Vec3;
  }
}
