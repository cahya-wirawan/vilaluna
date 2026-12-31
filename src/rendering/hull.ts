import { Vector4, type Node } from 'three/webgpu';
import { smoothstep, uniform, vec2 } from 'three/tsl';
import { CONFIG } from '../config.ts';

type Vec2 = Node<'vec2'>;
type Vec4 = Node<'vec4'>;
const S = CONFIG.boat.size;

/** Where the wandering leaf lies on the water, for everything that makes way for it. */
class Hull {
  /** Its middle, and the sine and cosine of the way it points. */
  private readonly lies = uniform(new Vector4(1e6, 1e6, 0, 1));

  update({ x, z, yaw }: { x: number; z: number; yaw: number }): void {
    this.lies.value.set(x, z, Math.sin(yaw), Math.cos(yaw));
  }

  /** A place as the leaf sees it: how far to its right, and how far ahead of its middle as a share of its length on that side. */
  private seen(p: Vec2): Vec2 {
    const h = this.lies as unknown as Vec4, d = p.sub(h.xy).toVar(), ahead = d.x.mul(h.z).add(d.y.mul(h.w)).negate().toVar();
    return vec2(d.x.mul(h.w).sub(d.y.mul(h.z)), ahead.div(ahead.greaterThan(0).select(S.ahead + 0.2, S.behind + 0.2))) as unknown as Vec2;
  }

  /** How far a stalk that stands at `root` makes way for the leaf: metres along x and z. */
  beside(root: Vec2): Vec2 {
    const at = this.seen(root).toVar(), wide = at.y.mul(at.y).oneMinus().max(0).sqrt().mul(S.half + 0.22), aside = wide.sub(at.x.abs()).max(0).mul(at.x.lessThan(0).select(-1, 1)), h = this.lies as unknown as Vec4;
    return vec2(h.w, h.z.negate()).mul(aside) as unknown as Vec2;
  }

  /** 1 below the leaf, 0 a little outside of it. What floats there is pushed under. */
  below(p: Vec2): Node<'float'> {
    const at = this.seen(p).toVar();
    return smoothstep(1.35, 0.98, vec2(at.x.div(S.half), at.y).length()) as unknown as Node<'float'>;
  }
}

export const hull = new Hull();
