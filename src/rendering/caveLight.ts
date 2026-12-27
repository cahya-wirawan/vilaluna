import { Color, Vector3, Vector4, type Node } from 'three/webgpu';
import { Fn, int, smoothstep, step, uniform, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { lampLight } from './lampLight.ts';
import { Lamps } from './lamps.ts';
import { sharedArray } from './shared.ts';
import { worldTime } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const C = CONFIG.cave, SLOTS = 12;

/**
 * The light in the hidden cave. Its rock gets no sun and no sky, only what the crystals, the pool and the roots give off.
 * The CPU decides how bright each of them is; every shader in the cave asks here what reaches it.
 */
export class CaveLight {
  private readonly lamps = new Lamps(SLOTS);
  /** For each singing crystal: how bright it glows now, when it last sang and how strongly, and its number. */
  readonly states: Vector4[];
  readonly hues: Vector4[];
  private readonly stateNodes;
  private readonly hueNodes;
  /** Light that has bounced around so often that it comes from everywhere. */
  private readonly fill = uniform(new Vector3());
  private readonly colours: Color[] = [];

  constructor(voices: number) {
    this.states = Array.from({ length: voices }, (_, i) => new Vector4(0, -1e3, 0, i));
    this.hues = Array.from({ length: voices }, (_, i) => { const c = new Color(C.colours[i % C.colours.length]); return new Vector4(c.r, c.g, c.b, 1); });
    this.stateNodes = sharedArray(this.states, 'vec4');
    this.hueNodes = sharedArray(this.hues, 'vec4');
  }

  /** Adds a lamp and returns its number. */
  add(x: number, y: number, z: number, colour: string, reach: number = C.reach): number {
    const i = this.colours.push(new Color(colour)) - 1;
    this.lamps.places[i].set(x, y, z, 1 / (reach * reach));
    return i;
  }

  /** Brightness of a lamp. */
  set(lamp: number, level: number): void {
    const c = this.colours[lamp];
    this.lamps.looks[lamp].set(c.r * level, c.g * level, c.b * level, level);
  }

  /** Off while nobody can see the cave. */
  update(on: boolean): void {
    this.lamps.count.value = on ? this.colours.length : 0;
    const sum = this.fill.value.set(0, 0, 0);
    if (on) for (const l of this.lamps.looks) { sum.x += l.x; sum.y += l.y; sum.z += l.z; }
    // Eyes adapt, so twice the light looks less than twice as bright.
    const all = (sum.x + sum.y + sum.z) / 3;
    if (all > 0) sum.addScalar(all * 0.4).multiplyScalar((C.bounce * all ** 0.55) / (all * 1.4) / 10);
  }

  /** The colour of the light in a crystal, and how bright it is at `up` metres above its foot. */
  within(voice: Float, up: Float): { hue: Vec3; level: Float } {
    const i = int(voice.add(0.5)), s = this.stateNodes.element(i) as unknown as Vec4, since = worldTime.sub(s.y);
    const climbing = smoothstep(0, 0.35, since.mul(C.climb).sub(up)).mul(since.max(0).div(-C.fade).exp()).mul(step(0, since)).mul(s.z);
    return { hue: (this.hueNodes.element(i) as unknown as Vec4).xyz as unknown as Vec3, level: s.x.add(climbing.mul(C.sung)) as unknown as Float };
  }

  /** What a point on wet rock sends to the eye: `n` its normal, `v` the way to the eye. */
  at(p: Vec3, n: Vec3, v: Vec3, colour: Vec3, gloss: Float): Vec3 {
    // What people carry shines here as well. The renderer's own lights don't get this far, see groundMaterial.ts.
    return Fn(() => this.lamps.at(p, n, v, colour, gloss).mul(C.light).add(lampLight.on(p, n, colour)).add(colour.mul((this.fill as unknown as Vec3).mul(n.y.mul(0.2).add(0.8)))))() as unknown as Vec3;
  }
}

/** For materials that end up in the picture as they are. */
export const plain = (c: Vec3): Vec4 => vec4(c, 1) as unknown as Vec4;
