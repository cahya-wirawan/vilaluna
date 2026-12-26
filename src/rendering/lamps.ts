import { Color, Vector4, type Node } from 'three/webgpu';
import { dot, float, Fn, smoothstep, vec3 } from 'three/tsl';
import { each, sharedArray, sharedCount } from './shared.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;

/** Small lights where the sun does not reach. The CPU says how bright each of them is, and every shader there asks here what arrives. */
export class Lamps {
  readonly places: Vector4[]; // xyz, and one over the square of its reach
  readonly looks: Vector4[]; // colour times strength, and how much of a halo it has
  readonly count = sharedCount();
  private readonly placeNodes;
  private readonly lookNodes;

  constructor(slots: number) {
    this.places = Array.from({ length: slots }, () => new Vector4(0, -1e4, 0, 1));
    this.looks = Array.from({ length: slots }, () => new Vector4());
    this.placeNodes = sharedArray(this.places, 'vec4');
    this.lookNodes = sharedArray(this.looks, 'vec4');
  }

  /** `halo`: whether the water around it glows. */
  put(slot: number, at: { x: number; y: number; z: number }, colour: Color, level: number, reach: number, halo = true): void {
    this.places[slot].set(at.x, at.y, at.z, 1 / (reach * reach));
    this.looks[slot].set(colour.r * level, colour.g * level, colour.b * level, halo ? 1 : 0);
  }

  /** What a point sends to the eye: `n` its normal, `v` the way to the eye. */
  at(p: Vec3, n: Vec3, v: Vec3, colour: Vec3, gloss: Float): Vec3 {
    return Fn(() => {
      const sum = vec3(0).toVar();
      each(this.count, (i) => {
        const place = this.placeNodes.element(i) as unknown as Vec4, look = this.lookNodes.element(i) as unknown as Vec4;
        const to = place.xyz.sub(p).toVar(), far = dot(to, to).toVar(), l = to.div(far.sqrt().max(1e-3)).toVar(), share = far.mul(place.w).toVar();
        // Fades to nothing at the end of its reach, so that no edge shows.
        const fall = float(1).div(far.add(0.4)).mul(share.oneMinus().max(0).pow(2)).toVar();
        const shine = dot(n, l.add(v).normalize()).max(0).pow(52).mul(gloss);
        sum.addAssign(look.xyz.mul(fall).mul(colour.mul(dot(n, l).mul(0.72).add(0.28).max(0)).add(shine)));
      });
      return sum;
    })() as unknown as Vec3;
  }

  /** The glow around the lamps themselves, seen through water along a ray from `eye` in direction `dir`, up to `end` metres. */
  halo(eye: Vec3, dir: Vec3, end: Float): Vec3 {
    return Fn(() => {
      const sum = vec3(0).toVar();
      each(this.count, (i) => {
        const place = this.placeNodes.element(i) as unknown as Vec4, look = this.lookNodes.element(i) as unknown as Vec4;
        // The light that a point lamp scatters toward the eye along a straight way has a closed form.
        const to = place.xyz.sub(eye).toVar(), along = dot(to, dir).toVar(), off = dot(to, to).sub(along.mul(along)).max(0).add(0.07).sqrt().toVar();
        const whole = end.sub(along).div(off).atan().add(along.div(off).atan()).div(off);
        sum.addAssign(look.xyz.mul(look.w).mul(whole.sub(0.12).max(0)).mul(smoothstep(1, 0.3, off.mul(off).mul(place.w))));
      });
      return sum;
    })() as unknown as Vec3;
  }
}
