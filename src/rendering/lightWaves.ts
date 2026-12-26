import { Color, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, Vector4, type Node } from 'three/webgpu';
import { exp, float, Fn, If, int, texture, uniform, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { mapUv } from './mapUv.ts';
import { worldTime } from './worldTime.ts';
import { nightColour, shadeAt } from './night.ts';
import { each, sharedArray } from './shared.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Float = Node<'float'>;

const L = CONFIG.waves, M = CONFIG.world.map, FIELD = M.half * 2;
/** Waves on their way at the same time. */
const COUNT = 4;
/** The light map stores square roots, up to this brightness. That keeps faint light free of steps. */
const PEAK = 2.5;

export interface WaveTree { x: number; y: number; z: number; height: number; radius: number; random: number }
interface Splat { tree: WaveTree; texels: Uint32Array; weights: Float32Array; /** The light it makes by itself. */ own: Color }

/** How brightly a tree is lit, `t` seconds after the wave has reached it. Rises like a breath in, falls like a longer breath out. */
const breath = (t: number) => { const x = t / (t < 0 ? L.inhale : L.exhale); return Math.exp(-x * x); };

/**
 * Light that passes from tree to tree at night. Each wave starts at one tree and spreads at walking
 * pace; every tree it reaches fills with light from the roots up, then lets it go. The shaders work
 * this out per vertex from a few uniforms. The same sum, done here, paints a small map of the light
 * that falls on the ground, on water and into the mist.
 */
export class LightWaves {
  /** A wave sets out. */
  onBegin: () => void = () => {};
  /** 0 by day, 1 at night. */
  readonly amount = uniform(0);
  readonly map: DataTexture;
  private readonly fronts = Array.from({ length: COUNT }, () => new Vector4(0, 0, -1e4, 0)); // x, z, metres travelled, strength
  private readonly tints = Array.from({ length: COUNT }, () => new Color(0, 0, 0));
  private readonly frontNodes = sharedArray(this.fronts, 'vec4');
  private readonly tintNodes = sharedArray(this.tints, 'color');
  private readonly palette = L.colours.map((c) => new Color(c));
  private readonly trees: WaveTree[];
  private readonly splats: Splat[];
  private readonly light: Float32Array;
  private touched: Uint32Array;
  private readonly ground: (x: number, z: number) => number;
  private readonly longest: number;
  private since = Infinity;
  private started = 0;
  private dark = false;

  /** The first tree is the hero tree. `ground` gives the height of the land. */
  constructor(trees: WaveTree[], ground: (x: number, z: number) => number) {
    const n = L.mapSize;
    this.trees = trees;
    this.light = new Float32Array(n * n * 3);
    this.map = new DataTexture(new Uint8Array(n * n * 4), n, n, RGBAFormat, UnsignedByteType);
    this.map.magFilter = this.map.minFilter = LinearFilter;
    this.map.needsUpdate = true;
    this.longest = Math.max(...trees.map((a) => Math.max(...trees.map((b) => Math.hypot(a.x - b.x, a.z - b.z)))));

    this.ground = ground;
    this.splats = trees.map((tree) => this.splat(tree));
    this.touched = this.reached();
  }

  /** Where the light of a tree falls on the ground, and how much of it. */
  private splat(tree: WaveTree): Splat {
    const n = L.mapSize, cell = FIELD / n, texels: number[] = [], weights: number[] = [], reach = Math.max(4, tree.radius * L.reach);
    const col = ((tree.x - M.x) / FIELD + 0.5) * n - 0.5, row = ((tree.z - M.z) / FIELD + 0.5) * n - 0.5, r = reach / cell;
    for (let j = Math.max(0, Math.floor(row - r)); j <= Math.min(n - 1, row + r); j++) for (let i = Math.max(0, Math.floor(col - r)); i <= Math.min(n - 1, col + r); i++) {
      const d = Math.hypot(i - col, j - row) / r;
      if (d >= 1) continue;
      // Trees on another terrace don't light this one.
      const step = Math.abs(this.ground((i + 0.5) * cell + M.x - M.half, (j + 0.5) * cell + M.z - M.half) - tree.y), level = Math.max(0, 1 - Math.max(0, step - 3) / 4);
      const w = (1 - d * d) ** 2 * level;
      if (w < 0.004) continue;
      texels.push(j * n + i);
      weights.push(w);
    }
    const own = tree === this.trees[0] ? new Color(CONFIG.forest.bark.sap) : nightColour(tree.x, tree.y, shadeAt(tree.x, tree.z, tree.random));
    return { tree, texels: Uint32Array.from(texels), weights: Float32Array.from(weights), own: own.multiplyScalar(CONFIG.night.lamp) };
  }

  private reached(): Uint32Array {
    const all = new Set<number>();
    for (const { texels } of this.splats) for (const t of texels) all.add(t);
    return Uint32Array.from(all);
  }

  /** A planted tree joins the others. `strength`: how much light it has to give by now, 0..1. Call it again as the tree grows. */
  welcome(tree: WaveTree, strength: number): void {
    this.leave(tree);
    const s = this.splat(tree);
    s.weights.forEach((w, i) => { s.weights[i] = w * strength; });
    this.splats.push(s);
    this.touched = this.reached();
  }

  leave(tree: WaveTree): void {
    const i = this.splats.findIndex((s) => s.tree === tree);
    if (i < 0) return;
    // Its light would stay on the map, which only looks at places that a tree still reaches.
    const data = this.map.image.data as Uint8Array;
    for (const t of this.splats[i].texels) data[t * 4] = data[t * 4 + 1] = data[t * 4 + 2] = 0;
    this.splats.splice(i, 1);
    this.touched = this.reached();
    this.map.needsUpdate = true;
  }

  update(dt: number, amount: number): void {
    this.amount.value = amount;
    if (amount <= 0) {
      if (!this.dark) this.clear();
      return;
    }
    this.dark = false;
    this.since += dt;
    if (this.since >= L.every) this.begin();
    for (const f of this.fronts) f.z += dt * L.speed;
    this.paint(amount);
  }

  /** Lets a wave start now. Used by the scheduler; humming will use it too. */
  begin(origin?: { x: number; z: number }, colour?: Color, strength = 1): void {
    const i = this.started % COUNT, n = this.started++;
    // Every other wave is an answer from somewhere else in the forest.
    const from = origin ?? (n % 2 === 0 ? this.trees[0] : this.trees[1 + ((n * 17) % (this.trees.length - 1))]);
    this.fronts[i].set(from.x, from.z, -2.2 * L.inhale * L.speed, strength);
    this.tints[i].copy(colour ?? this.palette[n % this.palette.length]);
    this.since = 0;
    this.onBegin();
  }

  /** Waves that have begun so far. */
  get count(): number { return this.started; }

  /** Seconds until a wave has left the whole forest. */
  get lifetime(): number {
    return this.longest / L.speed + L.lag + 3 * L.exhale;
  }

  private clear(): void {
    this.dark = true;
    this.since = Infinity;
    for (const f of this.fronts) f.set(0, 0, -1e4, 0);
    (this.map.image.data as Uint8Array).fill(0);
    this.map.needsUpdate = true;
  }

  private paint(amount: number): void {
    const { light, touched } = this, data = this.map.image.data as Uint8Array;
    for (const t of touched) light[t * 3] = light[t * 3 + 1] = light[t * 3 + 2] = 0;
    for (const { tree, texels, weights, own } of this.splats) {
      const wake = 0.75 + 0.25 * Math.sin(worldTime.value * 0.5 + tree.random * 40);
      let r = own.r * wake, g = own.g * wake, b = own.b * wake;
      this.fronts.forEach((f, i) => {
        if (f.w === 0) return;
        const e = f.w * breath((f.z - Math.hypot(tree.x - f.x, tree.z - f.y)) / L.speed - tree.random * L.lag - (tree.height * 0.6) / L.climb), c = this.tints[i];
        r += c.r * e; g += c.g * e; b += c.b * e;
      });
      for (let k = 0; k < texels.length; k++) {
        const t = texels[k] * 3, w = weights[k] * amount;
        light[t] += r * w; light[t + 1] += g * w; light[t + 2] += b * w;
      }
    }
    for (const t of touched) for (let c = 0; c < 3; c++) data[t * 4 + c] = Math.min(255, Math.sqrt(light[t * 3 + c] / PEAK) * 255 + 0.5);
    this.map.needsUpdate = true;
  }

  /** Light inside a plant, for vertex shaders. `along` is the way from its root in metres, `random` its own 0..1. */
  within(root: Vec2, along: Float, random: Float): Vec3 {
    return Fn(() => {
      const sum = vec3(0).toVar();
      If(this.amount.greaterThan(0.001), () => {
        const late = random.mul(L.lag).add(along.div(L.climb)).toVar();
        each(int(COUNT), (i) => {
          const f = this.frontNodes.element(i) as unknown as Node<'vec4'>, t = f.z.sub(root.sub(f.xy).length()).div(L.speed).sub(late).toVar();
          const x = t.div(t.lessThan(0).select(float(L.inhale), float(L.exhale)));
          sum.addAssign((this.tintNodes.element(i) as unknown as Vec3).mul(exp(x.mul(x).negate()).mul(f.w)));
        });
        sum.addAssign(vec3(1, 0.62, 0.3).mul(L.ember));
        sum.mulAssign(this.amount);
      });
      return sum;
    })();
  }

  /** Light that falls from the crowns at a place on the ground. In vertex shaders, pass `level` 0. */
  around(xz: Vec2, level: number | null = null): Vec3 {
    const at = texture(this.map, mapUv(xz)), v = (level === null ? at : at.level(float(level))) as unknown as Node<'vec4'>;
    return v.rgb.mul(v.rgb).mul(PEAK);
  }
}
