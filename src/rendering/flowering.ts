import type { Node } from 'three/webgpu';
import { float, Fn, If, smoothstep, uniform } from 'three/tsl';
import { CONFIG } from '../config.ts';

type Vec2 = Node<'vec2'>;
type Float = Node<'float'>;
const B = CONFIG.wonders.bloom, { heroTree } = CONFIG.world, SOFT = 1 - B.late[0] - B.late[1];

/**
 * The night on which every flower opens. One number says how far it has got. Plants close to the great tree are the first,
 * and each has a mood of its own. The shaders and `at` do the same sums.
 */
class Flowering {
  /** 0 on usual nights, 1 when all of them are open. */
  readonly amount = uniform(0);

  /** 0 closed, 1 open, for a plant that stands at `root`. */
  open(root: Vec2, individual: Float): Float {
    return Fn(() => {
      const open = float(0).toVar();
      If(this.amount.greaterThan(0), () => {
        open.assign(smoothstep(0, SOFT, this.amount.sub(this.late(root, individual))));
      });
      return open;
    })() as unknown as Float;
  }

  private late(root: Vec2, individual: Float): Float {
    const x = root.x.sub(heroTree.x), z = root.y.sub(heroTree.z);
    return x.mul(x).add(z.mul(z)).sqrt().div(B.reach).min(1).mul(B.late[0]).add(individual.mul(B.late[1])) as unknown as Float;
  }

  /** The same for one plant, for sounds and seeds. */
  at(plant: { x: number; z: number; individual: number }): number {
    const late = Math.min(1, Math.hypot(plant.x - heroTree.x, plant.z - heroTree.z) / B.reach) * B.late[0] + plant.individual * B.late[1], t = Math.min(1, Math.max(0, (this.amount.value - late) / SOFT));
    return this.amount.value > 0 ? t * t * (3 - 2 * t) : 0;
  }
}

export const flowering = new Flowering();
