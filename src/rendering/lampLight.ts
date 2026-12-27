// The light of lamps on everything around them: one light for the renderer, which stands for all of them at once. A point light of
// Three.js for each would have to be worked out everywhere, also a hundred metres away. This one stops where a lamp does not reach.
import { AnalyticLightNode, Color, Light, Vector4, type Node, type NodeBuilder } from 'three/webgpu';
import { dot, Fn, If, normalWorld, positionWorld, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { reflectIn } from './reflection.ts';
import { each, sharedArray, sharedCount } from './shared.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Place = { x: number; y: number; z: number };
const SLOTS = 12;

class LampLight {
  private readonly places = Array.from({ length: SLOTS }, () => new Vector4(0, -1e4, 0, 1)); // xyz, and one over the square of how far it reaches
  private readonly looks = Array.from({ length: SLOTS }, () => new Vector4()); // colour times strength
  private readonly placeNodes = sharedArray(this.places, 'vec4');
  private readonly lookNodes = sharedArray(this.looks, 'vec4');
  readonly count = sharedCount();
  private readonly found: { at: Place; colour: Color; strength: number; reach: number; far: number }[] = [];

  /** Every picture begins without any. */
  begin(): void { this.found.length = 0; }

  /** `far`: metres from the eye. */
  add(at: Place, colour: Color, strength: number, reach: number, far: number): void {
    if (strength > 0.004) this.found.push({ at, colour, strength, reach, far });
  }

  /** The closest ones count, if there are too many. */
  end(): void {
    const { found, places, looks } = this;
    if (found.length > SLOTS) found.sort((a, b) => a.far - b.far).length = SLOTS;
    found.forEach(({ at, colour: c, strength: s, reach }, i) => { places[i].set(at.x, at.y, at.z, 1 / (reach * reach)); looks[i].set(c.r * s, c.g * s, c.b * s, 0); });
    this.count.value = found.length;
  }

  /** What arrives at a place that faces `n`. Nothing is quite dark behind: leaves are thin, and light comes back from what is around. */
  at(p: Vec3, n: Vec3): Vec3 {
    return Fn(() => {
      const sum = vec3(0).toVar();
      each(this.count, (i) => {
        const place = (this.placeNodes.element(i) as unknown as Vec4).toVar(), to = place.xyz.sub(p).toVar(), far = dot(to, to).toVar(), share = far.mul(place.w).toVar();
        If(share.lessThan(1), () => {
          const fades = share.oneMinus(), faces = dot(n, to.div(far.sqrt().max(1e-3))).mul(0.66).add(0.34).max(0);
          sum.addAssign((this.lookNodes.element(i) as unknown as Vec4).xyz.mul(fades.mul(fades).div(far.div(CONFIG.lamps.light.soft).add(1))).mul(faces));
        });
      });
      return sum;
    })() as unknown as Vec3;
  }

  /** The same for materials that work out their light on their own: what a surface of this colour sends to the eye. */
  on(p: Vec3, n: Vec3, colour: Vec3): Vec3 { return colour.mul(this.at(p, n)).div(Math.PI) as unknown as Vec3; }
}

export const lampLight = new LampLight();

/** All lamps, as the renderer sees them. */
class Glow extends Light {}

class GlowNode extends AnalyticLightNode<Glow> {
  static get type(): string { return 'LampGlowNode'; }

  setup(builder: NodeBuilder): undefined {
    (builder.context as { irradiance: { addAssign(v: unknown): void } }).irradiance.addAssign(lampLight.at(positionWorld as unknown as Vec3, normalWorld as unknown as Vec3));
  }
}
Glow.registerNode(GlowNode);

/** Must be in the scene from the start: every material is made for the lights that are there. */
export const createLampGlow = (): Light => {
  const light = new Glow(0xffffff, 1);
  light.name = 'lamps';
  reflectIn(light);
  return light;
};
