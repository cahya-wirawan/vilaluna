// The hidden cave behind the fall: its rock, everything that glows in it, and what the crystals do. The forest outside is
// not drawn while the player is deep inside, and the cave is not drawn while nobody could see it.
import { BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Material } from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { CaveLight } from '../rendering/caveLight.ts';
import { createCaveMoteMaterial, createCavePoolMaterial, createCaveRootMaterial, createCrystalMaterial } from '../rendering/caveMaterials.ts';
import { createGroundMaterial, type GroundShading } from '../rendering/groundMaterial.ts';
import { lightRings } from '../rendering/lightRings.ts';
import { reflectIn } from '../rendering/reflection.ts';
import type { WaterShading } from '../rendering/waterMaterials.ts';
import { worldTime } from '../rendering/worldTime.ts';
import { crystalAt, type CavePlan } from './cavePlan.ts';
import { CAVE_BOX, CAVE_POOL, caveDistance, caveFloor, inCave } from './caveShape.ts';
import { CaveSong, type Why } from './caveSong.ts';
import { random } from './noise.ts';

const C = CONFIG.cave, SHAPE = CONFIG.world.cave;
type Place = { x: number; y: number; z: number };

/** Middle of a singing crystal, a little above its half height. */
const heart = (v: CavePlan['voices'][number], share = 0.55): Place => ({ x: v.x + v.ax * v.length * share, y: v.y + v.ay * v.length * share, z: v.z + v.az * v.length * share });

export class Cave {
  readonly group = new Group();
  readonly song = new CaveSong();
  readonly plan: CavePlan;
  /** A crystal sings: where, which one, how strongly, and why. */
  onSing: (at: Place, voice: number, strength: number, why: Why) => void = () => {};
  /** The whole song has been sung, and everything in the cave wakes up. */
  onAwake: () => void = () => {};
  /** The camera is somewhere in the cave. */
  inside = false;
  /** So far in that nothing of the outside can be seen. */
  deep = false;
  /** How much the eyes have got used to the dark, 0..1, and how awake the cave is. */
  adapted = 0;
  private readonly awake = uniform(0);
  private readonly flow = uniform(0);
  private readonly light: CaveLight;
  private readonly entry: Mesh[];
  private readonly rest = new Group();
  private readonly lamps: { voices: number[]; pool: number; root: number; bend: number };
  private awakeFor = 0;
  private started = false;

  constructor(gltf: GLTF, plan: CavePlan, ground: GroundShading, water: WaterShading) {
    this.plan = plan;
    this.group.name = 'cave';
    const light = (this.light = new CaveLight(plan.voices.length)), rock = createGroundMaterial(ground, 'cave', { lamps: light });
    const put = (mesh: Mesh, name: string, into: Group, mirrored = false) => {
      mesh.name = name;
      mesh.updateMatrixWorld(true);
      mesh.matrixAutoUpdate = false;
      if (mirrored) reflectIn(mesh);
      into.add(mesh);
      return mesh;
    };
    const shell = (name: string) => {
      const mesh = gltf.scene.getObjectByName(name) as Mesh;
      gltf.scene.updateMatrixWorld(true);
      mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.material = rock;
      mesh.receiveShadow = true;
      return mesh;
    };
    // The way in up to its bend, near and far. It closes the hole behind the fall, so one of the two is always there.
    this.entry = [0, 1].map((lod) => put(shell(`entry_lod${lod}`), `cave_entry_${lod}`, this.group));
    put(shell('hall_lod0'), 'cave_hall', this.rest);
    const image = shell('hall_lod1');
    image.layers.disableAll();
    put(image, 'cave_mirror', this.rest, quality.reflection > 0);
    const add = (geometry: BufferGeometry, material: Material, name: string, mirrored: boolean, order = 0) => {
      const mesh = put(new Mesh(geometry, material), name, this.rest, mirrored && quality.reflection > 0);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      return mesh;
    };
    add(dripstones(plan.drips), rock, 'cave_drips', true).receiveShadow = true;
    add(crystals(plan.crystals), createCrystalMaterial(light, water), 'cave_crystals', true);
    add(roots(plan.roots), createCaveRootMaterial(light, water, this.awake, this.flow), 'cave_roots', true);
    add(poolSurface(), createCavePoolMaterial(light, water, this.awake), 'cave_pool', false, 30);
    add(motes(plan), createCaveMoteMaterial(this.awake), 'cave_motes', false, 55);
    this.group.add(this.rest);
    this.rest.visible = false;

    const first = plan.roots[0][Math.floor(plan.roots[0].length / 2)], [bx, bf, bz] = SHAPE.path[2];
    this.lamps = {
      voices: plan.voices.map((v, i) => { const h = heart(v); return light.add(h.x, h.y, h.z, C.colours[i]); }),
      pool: light.add(CAVE_POOL.x, CAVE_POOL.level - 0.5, CAVE_POOL.z, C.pool, 9),
      root: light.add(first[0], first[1], first[2], C.root, 9),
      bend: light.add(bx, bf + 1.9, bz, C.bend, 7),
    };
    this.song.onSing = (voice, strength, why) => {
      const s = light.states[voice], at = heart(plan.voices[voice]);
      s.y = worldTime.value;
      s.z = strength;
      if (why === 'touch') lightRings.begin(at, new Color(C.colours[voice]), 7, 0.5);
      this.onSing(at, voice, strength, why);
    };
    this.song.onWhole = () => {
      this.awakeFor = C.song.awake;
      lightRings.begin({ x: SHAPE.halls[0].x, y: 6, z: SHAPE.halls[0].z }, new Color(C.root), 24, 1.2);
      this.onAwake();
    };
  }

  /** How awake the whole cave is, 0..1. */
  get lively(): number {
    return this.awake.value;
  }

  /** The singing crystal at a place on its surface, or -1. */
  at(p: Place): number {
    return crystalAt(this.plan, p);
  }

  touch(voice: number): void {
    this.song.touch(voice);
  }

  /** Someone hums in the cave. The crystals answer as the sound reaches them. `hushed`: they listen to another song, and don't. */
  hum(from: Place, hushed = false): void {
    lightRings.begin(from, new Color(C.bend), 26, hushed ? 0.4 : 0.75);
    if (hushed) return;
    this.song.hum(this.plan.voices.map((v) => 0.25 + Math.hypot(v.x - from.x, v.z - from.z) / CONFIG.rings.speed));
  }

  /** `eye`: the camera, also in photo mode. Must run before anything outside is updated. */
  update(eye: Place, dt: number): void {
    const inside = inCave(eye.x, eye.y, eye.z, 0.6), deep = inside && eye.x > SHAPE.deep, { light, lamps } = this;
    this.inside = inside;
    this.deep = deep;
    this.rest.visible = inside;
    const near = Math.hypot(eye.x - SHAPE.path[0][0], eye.y - 8, eye.z) < 16 || inside;
    this.entry[0].visible = near;
    this.entry[1].visible = !near;

    const goal = inside ? Math.min(1, Math.max(0, (eye.z - 3) / 5)) : 0;
    this.adapted += (goal - this.adapted) * (this.started ? 1 - Math.exp(-dt / C.adaptSeconds) : 1);
    this.started = true;
    if (dt > 0) this.song.update(dt);
    this.awakeFor = Math.max(0, this.awakeFor - dt);
    this.awake.value += (Math.min(1, this.awakeFor / 14) - this.awake.value) * (1 - Math.exp(-dt / 1.6));
    // Sap runs down. While the cave is awake, it streams back up to the tree.
    this.flow.value += dt * (2.6 * this.awake.value - 0.8 * (1 - this.awake.value));
    const seen = Math.hypot(eye.x, eye.z - 12) < 45;
    if (!seen) return light.update(false);
    const now = worldTime.value, a = this.awake.value;
    light.states.forEach((s, i) => {
      const since = now - s.y, sung = since < 0 ? 0 : Math.min(1, since / 0.12) * Math.exp(-since / C.fade) * s.z;
      s.x = C.rest * (1 + 0.35 * Math.sin(now * 0.55 + i * 2.4)) + a * C.awake * (1 + 0.25 * Math.sin(now * 0.9 + i * 1.7));
      light.set(lamps.voices[i], s.x + sung * C.sung);
    });
    light.set(lamps.pool, 0.05 + 0.3 * a);
    light.set(lamps.root, 0.045 + 0.5 * a);
    light.set(lamps.bend, 0.13 + 0.25 * a);
    light.update(true);
  }
}

// ---------------------------------------------------------------- shapes

const static_ = (attributes: Record<string, [number[], number]>, index: number[]): BufferGeometry => {
  const g = new BufferGeometry();
  for (const [name, [data, size]] of Object.entries(attributes)) g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
  g.setIndex(index);
  return g;
};

/** One six-sided crystal with a slanted tip, drawn many times. */
const crystals = (rows: number[][]): BufferGeometry => {
  const position: number[] = [], normal: number[] = [], edge: number[] = [], index: number[] = [], shoulder = [0.8, 0.86, 0.83, 0.77, 0.74, 0.76], wide = [1, 0.82, 0.95, 1, 0.8, 0.92];
  const ring = (k: number, y: number, r: number) => { const a = (k / 6) * Math.PI * 2; return [Math.cos(a) * r * wide[k % 6], y, Math.sin(a) * r * wide[k % 6]]; };
  const face = (...points: number[][]) => {
    const [a, b, c] = points, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n), base = position.length / 3;
    for (const p of points) { position.push(...p); normal.push(...n.map((v) => v / l)); }
    edge.push(...(points.length === 4 ? [0, 1, 0, 1, 1, 0, 1, 0] : [0, 1, 0, 0, 1, 0])); // how far it is to the side's left and right edge
    for (let i = 2; i < points.length; i++) index.push(base, base + i - 1, base + i);
  };
  const tip = [0.16, 1, -0.1];
  for (let k = 0; k < 6; k++) {
    const e = (k + 1) % 6, a = ring(k, 0, 0.84), b = ring(e, 0, 0.84), c = ring(e, shoulder[e], 1), d = ring(k, shoulder[k], 1);
    face(a, d, c, b);
    face(d, tip, c);
  }
  const g = new InstancedBufferGeometry(), n = rows.length, foot = new Float32Array(n * 4), axis = new Float32Array(n * 4), more = new Float32Array(n * 3);
  rows.forEach(([x, y, z, ax, ay, az, length, radius, turn, voice, own], i) => { foot.set([x, y, z, length], i * 4); axis.set([ax, ay, az, radius], i * 4); more.set([turn, voice, own], i * 3); });
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 2));
  g.setIndex(index);
  g.setAttribute('iFoot', new InstancedBufferAttribute(foot, 4));
  g.setAttribute('iAxis', new InstancedBufferAttribute(axis, 4));
  g.setAttribute('iMore', new InstancedBufferAttribute(more, 3));
  g.instanceCount = n;
  return g;
};

/** Stones that hang from the ceiling or grow up from the ground, all in one mesh with the masks of the cave's rock. */
const dripstones = (rows: number[][]): BufferGeometry => {
  const SIDES = 10, position: number[] = [], colour: number[] = [], index: number[] = [];
  for (const [x, y, z, length, radius, leanX, leanZ, own] of rows) {
    const base = position.length / 3, up = length > 0, ROWS = Math.abs(length) > 0.5 ? 9 : 5;
    for (let r = 0; r <= ROWS; r++) for (let k = 0; k <= SIDES; k++) {
      // Rows lie closer together at the tip. What grows up is a stack of rounded stumps, what hangs down is slender and wavy.
      const t = up ? 1 - (1 - r / ROWS) ** 1.6 : r / ROWS, a = (k / SIDES) * Math.PI * 2, foot = Math.max(0, 1 - t / 0.18) ** 2;
      const body = up ? Math.sqrt(Math.max(0, 1 - t ** 4)) * (0.92 - 0.42 * t) * (1 + 0.13 * Math.sin(t * 13 + own * 30)) : (1 - t) ** 0.75 * (1 + 0.16 * Math.sin(t * 17 + own * 40)) * (1 - 0.35 * t) + 0.035;
      const wide = radius * (body + foot * (up ? 0.9 : 0.55)) * (1 + 0.13 * Math.sin(a * 2 + own * 9 + t * 3) + 0.07 * Math.sin(a * 5 - own * 20 + t * 6)), bend = Math.sin(t * 5 + own * 12) * radius * 0.28 * t;
      position.push(x + Math.cos(a) * wide + leanX * t + bend, y + length * t, z + Math.sin(a) * wide + leanZ * t - bend * 0.7);
      colour.push(0, 0.82 + 0.18 * t, 0.7, 0);
      if (r && k) { const e = base + r * (SIDES + 1) + k, f = e - SIDES - 1; index.push(...(up ? [f - 1, e - 1, f, f, e - 1, e] : [f - 1, f, e - 1, f, e, e - 1])); }
    }
  }
  const g = static_({ position: [position, 3], color: [colour, 4] }, index);
  g.computeVertexNormals();
  return g;
};

const roots = (list: number[][][]): BufferGeometry => {
  const position: number[] = [], normal: number[] = [], at: number[] = [], index: number[] = [];
  list.forEach((points, which) => {
    const sides = points[0][3] > 0.09 ? 10 : 6, base = position.length / 3;
    let along = 0;
    points.forEach(([x, y, z, r], i) => {
      const [ax, ay, az] = points[Math.max(0, i - 1)], [bx, by, bz] = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay, bz - az) || 1, d = [(bx - ax) / l, (by - ay) / l, (bz - az) / l];
      if (i) along += Math.hypot(x - points[i - 1][0], y - points[i - 1][1], z - points[i - 1][2]);
      // Two directions across the root. It mostly points down, so the x axis is a safe start.
      const k = d[0], u = [1 - k * d[0], -k * d[1], -k * d[2]], ul = Math.hypot(...u), U = u.map((v) => v / ul), W = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]];
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), N = [U[0] * c + W[0] * n, U[1] * c + W[1] * n, U[2] * c + W[2] * n], bump = r * (1 + 0.12 * Math.sin(a * 3 + along * 3 + which) + 0.07 * Math.sin(a * 5 - along * 7));
        position.push(x + N[0] * bump, y + N[1] * bump, z + N[2] * bump);
        normal.push(...N);
        at.push(a, along, r, which);
        if (i && s) { const e = base + i * (sides + 1) + s, f = e - sides - 1; index.push(f - 1, f, e - 1, f, e, e - 1); }
      }
    });
  });
  return static_({ position: [position, 3], normal: [normal, 3], aRoot: [at, 4] }, index);
};

/** The surface of the pool. Each corner knows how deep the water is below it. */
const poolSurface = (): BufferGeometry => {
  const N = 44, { x, z, r, level } = SHAPE.pool, half = r * 1.35, position: number[] = [], normal: number[] = [], depth: number[] = [], index: number[] = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const px = x - half + (2 * half * i) / N, pz = z - half + (2 * half * j) / N;
    position.push(px, level, pz); normal.push(0, 1, 0); depth.push(level - caveFloor(px, pz));
    if (i && j) { const e = j * (N + 1) + i, f = e - N - 1; if (Math.max(depth[e], depth[e - 1], depth[f], depth[f - 1]) > -0.02) index.push(f - 1, e - 1, f, f, e - 1, e); }
  }
  return static_({ position: [position, 3], normal: [normal, 3], aDepth: [depth, 1] }, index);
};

const motes = (plan: CavePlan): BufferGeometry => {
  const g = new InstancedBufferGeometry(), n = C.motes.count, at = new Float32Array(n * 4), hue = new Float32Array(n * 3), rnd = random(CONFIG.world.seed + 4401), [x0, y0, z0, x1, y1, z1] = CAVE_BOX, pearl = new Color('#fff0d8');
  for (let i = 0; i < n;) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), z = z0 + rnd() * (z1 - z0);
    if (z < 6 || caveDistance(x, y, z) > -0.75) continue;
    let near = 0;
    plan.voices.forEach((v, k) => { if (Math.hypot(v.x - x, v.z - z) < Math.hypot(plan.voices[near].x - x, plan.voices[near].z - z)) near = k; });
    const c = new Color(C.colours[near]).lerp(pearl, 0.35);
    at.set([x, y, z, rnd()], i * 4); hue.set([c.r, c.g, c.b], i * 3);
    i++;
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iAt', new InstancedBufferAttribute(at, 4));
  g.setAttribute('iHue', new InstancedBufferAttribute(hue, 3));
  g.instanceCount = n;
  return g;
};
