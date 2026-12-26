// The shapes of what grows below the ponds of the fen, and where each of them stands. Every kind is one draw call.
import { DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector4, type BufferGeometry, type DataTexture, type Material, type UniformNode } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { createAnemoneMaterial, createBellMaterial, createBubbleMaterial, createDeepRootMaterial, createPlanktonMaterial, createSeaGrassMaterial, createShelfMaterial, createWeedMaterial } from '../rendering/deepMaterials.ts';
import type { Underwater } from '../rendering/underwater.ts';
import type { DeepPlan } from './deepPlan.ts';
import { rootTubes, staticGeometry } from './geometry.ts';

const D = CONFIG.deep, TURN = Math.PI * 2;
type Place = { x: number; y: number; z: number };

/** Draws a shape once for each row. `parts`: name, size, and which numbers of the row it takes. */
const many = (shape: BufferGeometry, rows: readonly (readonly number[])[], parts: [name: string, size: number, from: (row: readonly number[], i: number) => number[]][]): InstancedBufferGeometry => {
  const g = new InstancedBufferGeometry();
  for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
  g.setIndex(shape.getIndex());
  for (const [name, size, from] of parts) { const data = new Float32Array(rows.length * size); rows.forEach((r, i) => data.set(from(r, i), i * size)); g.setAttribute(name, new InstancedBufferAttribute(data, size)); }
  g.instanceCount = rows.length;
  return g;
};

export class DeepPlants {
  readonly group = new Group();
  /** Tiny lights and bubbles, which are in every pool that someone dives in. */
  readonly drifting = new Group();
  /** For each singing bell: when it last sang, and how strongly. */
  readonly states: Vector4[];
  /** How far each anemone has opened, 0..1. */
  readonly open: Float32Array;
  private readonly openness: InstancedBufferAttribute;
  private readonly from: InstancedBufferAttribute;
  private readonly more: InstancedBufferAttribute;
  private readonly first: number;
  private readonly clock: UniformNode<'float', number>;
  private next = 0;

  constructor(plan: DeepPlan, water: Underwater, noise: DataTexture, clock: UniformNode<'float', number>) {
    this.group.name = 'deep_plants';
    this.clock = clock;
    const put = (into: Group, geometry: BufferGeometry, material: Material, name: string, order = 0) => {
      const mesh = new Mesh(geometry, material);
      mesh.name = `deep_${name}`;
      mesh.renderOrder = order;
      mesh.frustumCulled = mesh.matrixAutoUpdate = false;
      into.add(mesh);
      return mesh;
    };
    put(this.group, many(ribbon(22), plan.weeds, [['iFoot', 4, (r) => r.slice(0, 4)], ['iMore', 4, (r) => r.slice(4, 8)]]), createWeedMaterial(water, noise), 'weeds');
    put(this.group, many(tuft(), plan.grass, [['iFoot', 4, (r) => r.slice(0, 4)], ['iMore', 3, (r) => r.slice(4, 7)]]), createSeaGrassMaterial(water), 'grass');
    put(this.group, many(shelf(), plan.fans, [['iFoot', 4, (r) => [r[0], r[1], r[2], r[5]]], ['iMore', 4, (r) => [r[3], r[4], r[6], r[7]]]]), createShelfMaterial(water, noise), 'shelves');
    this.states = Array.from({ length: plan.voices }, () => new Vector4(-1e3, 0, 0, 0));
    put(this.group, many(bell(), plan.bells, [['iFoot', 4, (r) => r.slice(0, 4)], ['iMore', 4, (r) => r.slice(4, 8)], ['iLast', 2, (_, i) => (i < plan.voices ? [i, D.bell.rest] : [-1, D.bell.rest * 0.8])]]), createBellMaterial(water, this.states), 'bells');
    const anemones = many(anemone(), plan.anemones, [['iFoot', 4, (r) => [r[0], r[1], r[2], r[6]]], ['iMore', 4, (r) => [r[3], r[4], r[5], r[7]]], ['iSky', 1, (r) => [r[8]]], ['iOpen', 1, () => [0.75]]]);
    this.openness = anemones.getAttribute('iOpen') as InstancedBufferAttribute;
    this.openness.setUsage(DynamicDrawUsage);
    this.open = this.openness.array as Float32Array;
    put(this.group, anemones, createAnemoneMaterial(water), 'anemones');
    put(this.group, rootTubes(plan.roots), createDeepRootMaterial(water, noise), 'roots');

    put(this.drifting, many(quad(), Array.from({ length: D.motes.count }, () => []), []), createPlanktonMaterial(water), 'plankton', 40);
    // Columns first, then those that someone lets go.
    const { column, free } = D.bubbles, steady = plan.vents.flatMap((v, k) => Array.from({ length: column }, (_, i) => [...v, -1, (i + 0.37 * k) / column, 0.006 + 0.016 * ((i * 0.618 + k * 0.31) % 1) ** 2]));
    const bubbles = many(quad(), [...steady, ...Array.from({ length: free }, () => [0, 0, 0, -1, 1e6, 0, 0.01])], [['iFrom', 4, (r) => r.slice(0, 4)], ['iMore', 3, (r) => r.slice(4, 7)]]);
    this.from = bubbles.getAttribute('iFrom') as InstancedBufferAttribute;
    this.more = bubbles.getAttribute('iMore') as InstancedBufferAttribute;
    this.from.setUsage(DynamicDrawUsage); this.more.setUsage(DynamicDrawUsage);
    this.first = steady.length;
    put(this.drifting, bubbles, createBubbleMaterial(water, clock), 'bubbles', 41);
  }

  /** Lets a few bubbles go. `top`: where the surface or the ceiling is. */
  bubble(at: Place, top: number, count: number, spread = 0.12, size = 0.009): void {
    for (let i = 0; i < count; i++) {
      const k = this.first + this.next;
      this.next = (this.next + 1) % D.bubbles.free;
      this.from.setXYZW(k, at.x + (Math.random() - 0.5) * spread * 2, at.y + (Math.random() - 0.5) * spread, at.z + (Math.random() - 0.5) * spread * 2, top);
      this.more.setXYZ(k, this.clock.value + Math.random() * 0.5, Math.random(), size * (0.5 + Math.random() ** 2 * 1.4));
    }
    this.from.needsUpdate = this.more.needsUpdate = true;
  }

  /** After `open` has changed. */
  move(): void {
    this.openness.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- shapes

const quad = (): BufferGeometry => staticGeometry({ position: [[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3] }, [0, 1, 2, 0, 2, 3]);

/** x across, -1..1, and y up, 0..1. The shader does the rest. */
const ribbon = (rows: number): BufferGeometry => {
  const position: number[] = [], index: number[] = [];
  for (let r = 0; r <= rows; r++) { position.push(-1, r / rows, 0, 1, r / rows, 0); if (r) { const i = r * 2; index.push(i - 2, i - 1, i, i - 1, i + 1, i); } }
  return staticGeometry({ position: [position, 3] }, index);
};

const tuft = (): BufferGeometry => {
  const position: number[] = [], blade: number[] = [], index: number[] = [], BLADES = 7, ROWS = 3;
  for (let b = 0; b < BLADES; b++) {
    const own = (b * 0.618) % 1, a = (b / BLADES) * TURN + own, base = position.length / 3;
    for (let r = 0; r <= ROWS; r++) { position.push(-1, r / ROWS, 0, 1, r / ROWS, 0); for (let k = 0; k < 2; k++) blade.push(a, 0.25 + own * 0.7, 0.62 + 0.38 * ((b * 0.377) % 1), b); if (r) { const i = base + r * 2; index.push(i - 2, i - 1, i, i - 1, i + 1, i); } }
  }
  return staticGeometry({ position: [position, 3], aBlade: [blade, 4] }, index);
};

/** Half a dish that grows out of the wall toward +z, a little cupped. */
const shelf = (): BufferGeometry => {
  const position: number[] = [], at: number[] = [], index: number[] = [], RINGS = 4, STEPS = 18;
  for (let r = 0; r <= RINGS; r++) for (let k = 0; k <= STEPS; k++) {
    const out = [0.04, 0.4, 0.74, 0.94, 1][r], a = ((k / STEPS) * 2 - 1) * 1.72, drop = [0.12, 0.1, 0, -0.13, -0.22][r];
    position.push(Math.sin(a) * out, drop - 0.02, Math.cos(a) * out * 0.92 - 0.05); at.push(out, a);
    if (r && k) { const e = r * (STEPS + 1) + k, f = e - STEPS - 1; index.push(f - 1, e - 1, f, f, e - 1, e); }
  }
  const g = staticGeometry({ position: [position, 3], uv: [at, 2] }, index);
  g.computeVertexNormals();
  return g;
};

/** A thin stalk, and on it a bulb that narrows toward its open top. */
const bell = (): BufferGeometry => {
  const position: number[] = [], normal: number[] = [], part: number[] = [], index: number[] = [];
  const turned = (on: number, rows: number, sides: number, at: (s: number) => [r: number, y: number]) => {
    const base = position.length / 3;
    for (let r = 0; r <= rows; r++) for (let k = 0; k <= sides; k++) {
      const s = r / rows, a = (k / sides) * TURN, [R, y] = at(s), [R0, y0] = at(Math.max(0, s - 0.02)), [R1, y1] = at(Math.min(1, s + 0.02)), l = Math.hypot(R1 - R0, y1 - y0) || 1;
      position.push(Math.cos(a) * R, y, Math.sin(a) * R); normal.push((Math.cos(a) * (y1 - y0)) / l, (R0 - R1) / l, (Math.sin(a) * (y1 - y0)) / l); part.push(on, s, a);
      if (r && k) { const e = base + r * (sides + 1) + k, f = e - sides - 1; index.push(f - 1, e - 1, f, f, e - 1, e); }
    }
  };
  turned(0, 5, 5, (s) => [0.13 - 0.07 * s, 0]);
  // The shader draws the bulb 1.7 times as high.
  turned(1, 10, 14, (s) => { const u = s * 0.93; return [Math.max(0.02, Math.sin(Math.PI * u ** 0.82) ** 0.62) * (1 - 0.16 * u), s * 1.24 - 0.02]; });
  return staticGeometry({ position: [position, 3], normal: [normal, 3], aPart: [part, 3] }, index);
};

const anemone = (): BufferGeometry => {
  const position: number[] = [], normal: number[] = [], arm: number[] = [], index: number[] = [], SIDES = 9, ROWS = 4;
  for (let r = 0; r <= ROWS; r++) for (let k = 0; k <= SIDES; k++) {
    const s = r / ROWS, a = (k / SIDES) * TURN, R = r === ROWS ? 0.02 : 0.21 + 0.09 * (2 * s - 1) ** 2, y = r === ROWS ? 0.58 : s * 0.83;
    position.push(Math.cos(a) * R, y, Math.sin(a) * R); normal.push(r === ROWS ? 0 : Math.cos(a), r === ROWS ? 1 : 0.1, r === ROWS ? 0 : Math.sin(a)); arm.push(a, 0, 0, 0);
    if (r && k) { const e = r * (SIDES + 1) + k, f = e - SIDES - 1; index.push(f - 1, e - 1, f, f, e - 1, e); }
  }
  const ARMS = 24, STEPS = 5;
  for (let i = 0; i < ARMS; i++) {
    const a = (i / ARMS) * TURN + (i % 3) * 0.09, ring = (i % 3) / 2, base = position.length / 3;
    for (let r = 0; r <= STEPS; r++) { for (const x of [-1, 1]) { position.push(x, 0, 0); normal.push(0, 1, 0); arm.push(a, ring, r / STEPS, 1); } if (r) { const e = base + r * 2; index.push(e - 2, e - 1, e, e - 1, e + 1, e); } }
  }
  return staticGeometry({ position: [position, 3], normal: [normal, 3], aArm: [arm, 4] }, index);
};
