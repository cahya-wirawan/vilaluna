import { BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, Vector4, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import { Reflection, reflectIn } from '../rendering/reflection.ts';
import { createBurstMaterial, createDropMaterial, createFallMaterial, createUndersideMaterial, createWaterMaterial, type WaterShading } from '../rendering/waterMaterials.ts';
import { createWaterTexture } from '../rendering/waterTexture.ts';
import { CAVE_POOL, caveFloor, inCave } from './caveShape.ts';
import type { Underwater } from '../rendering/underwater.ts';
import { mouthDepth } from './deepShape.ts';
import { inFen, watercourse } from './terrainShape.ts';
import type { Pool } from './watercourse.ts';
import { sharedArray } from '../rendering/shared.ts';

/** Written by tools/bake-water.ts. `end`: height where the sheet stops. `foot`: where it lands. */
export interface FallRow { x: number; y: number; z: number; dx: number; dz: number; speed: number; width: number; end: number; footX: number; footZ: number; pool: boolean; /** From a floating rock. */ aloft?: boolean }

const W = CONFIG.water, RINGS = 10, BURSTS = 12;

/** Pools, streams and waterfalls, and everything that disturbs them. */
export class Water {
  readonly group = new Group();
  readonly reflection = new Reflection();
  readonly falls: FallRow[];
  private readonly clock = uniform(0);
  private readonly rings: Vector4[] = Array.from({ length: RINGS }, () => new Vector4(0, 0, -1e3, 0.0001));
  private readonly bursts: Vector4[] = Array.from({ length: BURSTS }, () => new Vector4(0, 0, 0, -1e3));
  /** For each of them: how far its drops fall below where they came from, and how fast they fly outwards, how large they are, and how fast they rise. */
  private readonly throws: Vector4[] = this.bursts.map(() => new Vector4(0.01, 1, 1, 1));
  readonly spray: Mesh;
  private readonly surface: Mesh;
  /** The surface as it looks from below. */
  private underside: Mesh | null = null;
  private readonly poured = uniform(new Vector4(-1e3, 0, 0, 0));
  private nextBurst = 0;
  private lastBurst = -1e3;
  private readonly steady: number;
  private next = 0;
  private stride = 0;
  private readonly last = new Vector3();
  private mirrored: Pool | null = null;
  /** The part of the fen that is mirrored. It moves along with the camera. */
  private readonly fen: Pool = { name: 'fen', x: 0, z: 0, rx: W.reflection.fen.radius, rz: W.reflection.fen.radius, depth: 0, level: CONFIG.world.fen.water, open: true };
  private readonly ahead = new Vector3();
  private readonly spheres = new Map<Pool, Sphere>([this.fen, CAVE_POOL, ...CONFIG.world.pools.filter((p) => !p.open)].map((p) => [p, new Sphere(new Vector3(p.x, p.level, p.z), Math.max(p.rx, p.rz) * 1.1)]));

  /** The spring in the garden aloft. */
  private readonly aloft: { x: number; z: number; radius: number; level: number };
  /** What the shaders of all water share. */
  readonly shading: WaterShading;
  /** The fall that this spring feeds. */
  readonly spring: FallRow;

  constructor(gltf: GLTF, falls: FallRow[], aloft: { x: number; z: number; radius: number; level: number }, shading: Pick<WaterShading, 'atmosphere' | 'waves' | 'wind' | 'noise'>) {
    this.group.name = 'water';
    this.falls = falls;
    this.aloft = aloft;
    this.spring = falls.find((f) => f.aloft && Math.hypot(f.x - aloft.x, f.z - aloft.z) < 12)!;
    // Falls that land in a pool send out rings without end. They take the first places in the list.
    const landing = falls.filter((f) => f.pool).slice(0, 4);
    landing.forEach((f, i) => this.rings[i].set(f.footX, f.footZ, 0, -1));
    this.steady = this.next = landing.length;
    const all: WaterShading = this.shading = { ...shading, ripples: createWaterTexture(), reflection: this.reflection, clock: this.clock, rings: sharedArray(this.rings, 'vec4') as never, ringCount: RINGS, poured: this.poured as never };

    const source = (gltf.scene.getObjectByName('surface') as Mesh).geometry, geometry = new BufferGeometry();
    const copy = (from: string, to: string, size: number) => {
      const a = source.getAttribute(from), data = new Float32Array(a.count * size);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) data[i * size + c] = a.getComponent(i, c);
      geometry.setAttribute(to, new BufferAttribute(data, size));
    };
    copy('position', 'position', 3); copy('_water', 'aWater', 4); copy('_flow', 'aFlow', 2);
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geometry.setIndex(source.getIndex()!.clone());
    // The map of the pools knows nothing of the wells that go on below them.
    const at = geometry.getAttribute('position'), water = geometry.getAttribute('aWater');
    for (let i = 0; i < at.count; i++) if (Math.abs(at.getY(i) - CONFIG.world.fen.water) < 0.1) water.setX(i, Math.max(water.getX(i), mouthDepth(at.getX(i), at.getZ(i))));
    const add = (name: string, g: BufferGeometry, material: ReturnType<typeof createWaterMaterial>, order: number) => {
      const mesh = new Mesh(g, material);
      mesh.name = name;
      mesh.renderOrder = order;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    this.surface = add('surface', geometry, createWaterMaterial(all), 30);
    reflectIn(add('falls', sheets(falls, this.spring), createFallMaterial(all), 31));
    add('drops', drops(falls.filter((f) => f.y - f.end < 12)), createDropMaterial(all), 32);
    this.spray = add('spray', spray(), createBurstMaterial(all, sharedArray(this.bursts, 'vec4') as never, sharedArray(this.throws, 'vec4') as never), 33);
    reflectIn(this.spray);
    this.spray.visible = false;
  }

  /** Lets people look at the surface from below. */
  openBelow(underwater: Underwater): void {
    const mesh = this.underside = new Mesh(this.surface.geometry, createUndersideMaterial(this.shading, underwater));
    mesh.name = 'underside';
    mesh.renderOrder = 30;
    mesh.matrixAutoUpdate = mesh.frustumCulled = mesh.visible = false;
    this.group.add(mesh);
  }

  /** Height of the pool that a camera is in, or null in the air. A part of the picture may still be above the surface. */
  over({ x, y, z }: { x: number; y: number; z: number }, ground: number): number | null {
    if (y < ground || inCave(x, y, z)) return null;
    const s = watercourse().surface(x, z);
    return s && s.steep < 0.2 && s.y - ground > 0.5 && y < s.y + 0.17 ? s.y : null;
  }

  /** A ring that spreads from one point. From feet, fish and rain. */
  splash(x: number, z: number, strength = 1): void {
    this.rings[this.next].set(x, z, this.clock.value, strength);
    this.next = this.next + 1 < RINGS ? this.next + 1 : this.steady;
  }

  /** A small splash: a ring and a handful of drops. `strength` 0.3..1. */
  burst(x: number, y: number, z: number, strength = 1): void {
    this.splash(x, z, strength);
    this.fling(x, y, z, 0.01);
  }

  /** A handful of drops from somewhere above the ground. They fall `depth` metres below that place. The rest compares them to the drops of a splash. */
  fling(x: number, y: number, z: number, depth: number, speed = 1, size = 1, rise = 1): void {
    this.throws[this.nextBurst].set(depth, speed, size, rise);
    this.bursts[this.nextBurst].set(x, y, z, this.clock.value);
    this.nextBurst = (this.nextBurst + 1) % BURSTS;
    this.lastBurst = this.clock.value;
  }

  /** Lets light fall with the water of the spring aloft. Returns the seconds until it reaches the pool below. */
  pour(colour: { r: number; g: number; b: number }): number {
    this.poured.value.set(this.clock.value, colour.r, colour.g, colour.b);
    return Math.sqrt((2 * (this.spring.y - this.spring.end)) / W.fall.gravity);
  }

  /** Where the water of the spring aloft meets the pool below. */
  get foot(): { x: number; y: number; z: number } {
    return { x: this.spring.footX, y: this.spring.end, z: this.spring.footZ };
  }

  /** Whether a place belongs to the spring aloft. */
  inSpring({ x, y, z }: { x: number; y: number; z: number }): boolean {
    return y > this.aloft.level - 1.5 && Math.hypot(x - this.aloft.x, z - this.aloft.z) < this.aloft.radius;
  }

  /** Height of the water at a place, or -Infinity where there is none. `y` says which level is meant; without it, the land. */
  levelAt(x: number, z: number, y = -Infinity): number {
    if (inCave(x, y, z)) return caveFloor(x, z) < CAVE_POOL.level ? CAVE_POOL.level : -Infinity;
    if (y > this.aloft.level - 1.5 && Math.hypot(x - this.aloft.x, z - this.aloft.z) < this.aloft.radius) return this.aloft.level;
    return watercourse().surface(x, z)?.y ?? -Infinity;
  }

  /** How deep someone standing at `feet` is in the water, in metres. */
  depthAt(feet: { x: number; y: number; z: number }): number {
    const { aloft } = this;
    if (feet.y > aloft.level - 1.5) return Math.hypot(feet.x - aloft.x, feet.z - aloft.z) < aloft.radius ? Math.max(0, aloft.level - feet.y) : 0;
    if (inCave(feet.x, feet.y + 0.4, feet.z)) return Math.hypot(feet.x - CAVE_POOL.x, feet.z - CAVE_POOL.z) < CAVE_POOL.rx * 1.35 ? Math.max(0, CAVE_POOL.level - feet.y) : 0;
    const s = watercourse().surface(feet.x, feet.z);
    return s && s.steep < 0.5 ? Math.max(0, Math.min(1.2, s.y - feet.y)) : 0;
  }

  /** `deep`: the player is in the cave, out of sight of all other water. `level`: height of the surface above the camera, while that is in the water. */
  update(camera: PerspectiveCamera, frustum: Frustum, feet: { x: number; y: number; z: number }, dt: number, deep = false, level: number | null = null): void {
    this.clock.value += dt;
    const over = level === null ? 1 : camera.position.y - level;
    this.surface.visible = over > -0.2;
    if (this.underside) this.underside.visible = over < 0.2;
    this.spray.visible = this.clock.value - this.lastBurst < 1.3;
    this.stride += Math.hypot(feet.x - this.last.x, feet.z - this.last.z);
    if (this.stride > 3) this.stride = 0; // moved by a jump, not on foot
    this.last.set(feet.x, feet.y, feet.z);
    if (this.stride > 0.62) {
      this.stride = 0;
      const depth = this.depthAt(feet);
      if (depth > 0.03) this.splash(feet.x, feet.z, Math.min(1, 0.45 + depth));
    }
    if (over > 0.05) return this.chooseMirror(camera, frustum, dt, deep);
    this.reflection.active = false;
    this.reflection.weight.value = 0;
    this.mirrored = null;
  }

  private chooseMirror(camera: PerspectiveCamera, frustum: Frustum, dt: number, deep: boolean): void {
    const r = this.reflection;
    if (!r.enabled) return;
    let best: Pool | null = null, near = W.reflection.within;
    const F = W.reflection.fen, { x, y, z } = camera.position, eye = camera.getWorldDirection(this.ahead).setY(0).normalize();
    this.fen.x = x + eye.x * F.ahead;
    this.fen.z = z + eye.z * F.ahead;
    this.spheres.get(this.fen)!.center.set(this.fen.x, this.fen.level, this.fen.z);
    for (const [pool, sphere] of this.spheres) {
      if ((pool === CAVE_POOL) !== deep) continue;
      if (pool === this.fen && (y > pool.level + F.below || !inFen(x, z))) continue;
      if (camera.position.y < pool.level + 0.05 || !frustum.intersectsSphere(sphere)) continue;
      // Larger pools matter more, and staying with the current one avoids needless changes.
      const d = (Math.max(0, camera.position.distanceTo(sphere.center) - sphere.radius) + 1.5) / Math.sqrt(sphere.radius) * (pool === this.mirrored ? 0.75 : 1) * 2;
      if (d < near) { near = d; best = pool; }
    }
    const step = dt / W.reflection.fadeSeconds;
    if (best === this.mirrored) r.weight.value = Math.min(1, r.weight.value + step);
    else if ((r.weight.value -= step) <= 0 || !this.mirrored || !frustum.intersectsSphere(this.spheres.get(this.mirrored)!)) {
      r.weight.value = 0;
      this.mirrored = best;
    }
    r.active = this.mirrored !== null;
    if (this.mirrored) r.aim(camera, this.mirrored.level, { x: this.mirrored.x, z: this.mirrored.z, radius: this.spheres.get(this.mirrored)!.radius });
  }
}

/** Two thin curtains per fall, along the path a drop would take. */
const sheets = (falls: FallRow[], spring: FallRow): BufferGeometry => {
  const ROWS = 22, COLS = 8, position: number[] = [], fall: number[] = [], side: number[] = [], index: number[] = [];
  for (const f of falls) for (const layer of [0, 1]) {
    const total = Math.sqrt((2 * (f.y - f.end)) / W.fall.gravity), base = position.length / 3;
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
      const t = total * (r / ROWS), u = (c / COLS) * 2 - 1, half = f.width * (0.82 + (f.aloft ? 0.95 : 0.22) * (r / ROWS)) * (layer ? 0.8 : 1);
      const out = f.speed * t + (1 - u * u) * 0.14 * Math.min(1, t * 2) + layer * 0.13 * Math.min(1, t * 1.6) - 0.12;
      position.push(f.x + f.dx * out - f.dz * u * half, f.y - 0.5 * W.fall.gravity * t * t, f.z + f.dz * out + f.dx * u * half);
      fall.push(u, t, layer, total);
      side.push(f.dx, f.dz, f === spring ? 1 : 0, half);
      if (r && c) { const i = base + r * (COLS + 1) + c; index.push(i - COLS - 2, i - 1, i - COLS - 1, i - COLS - 1, i - 1, i); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(position.length).fill(0.577), 3));
  g.setAttribute('aFall', new BufferAttribute(new Float32Array(fall), 4));
  g.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 4));
  g.setIndex(index);
  return g;
};

/** Drops for a few splashes at a time. The first number says which splash a drop belongs to. */
const spray = (): InstancedBufferGeometry => {
  const g = quads(), n = BURSTS * W.burstDrops, random = new Float32Array(n * 4);
  let seed = 23;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < n; i++) random.set([i % BURSTS, rnd(), rnd(), rnd()], i * 4);
  g.setAttribute('iRandom', new InstancedBufferAttribute(random, 4));
  g.instanceCount = n;
  return g;
};

const quads = (): InstancedBufferGeometry => {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};

const drops = (falls: FallRow[]): InstancedBufferGeometry => {
  const g = quads(), n = W.fall.drops * falls.length, foot = new Float32Array(n * 4), random = new Float32Array(n * 4);
  let seed = 7;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < n; i++) {
    const f = falls[i % falls.length], u = (rnd() * 2 - 1) * f.width * 0.85;
    foot.set([f.footX - f.dz * u, f.end + 0.02, f.footZ + f.dx * u, Math.min(1.4, 0.5 + (f.y - f.end) * 0.09)], i * 4);
    random.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  }
  g.setAttribute('iFoot', new InstancedBufferAttribute(foot, 4));
  g.setAttribute('iRandom', new InstancedBufferAttribute(random, 4));
  g.instanceCount = n;
  return g;
};
