import {
  BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3,
  type Frustum, type Material, type PerspectiveCamera, type Points,
} from 'three/webgpu';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { Drift } from '../rendering/drift.ts';
import { createGroundMaterial } from '../rendering/groundMaterial.ts';
import { createLeafMaterial, type PlantShading } from '../rendering/plantMaterials.ts';
import { NEVER } from '../rendering/plantNote.ts';
import { inBytes, inShorts, LEAF_FAN, LEAF_SIZE } from '../rendering/leafPacking.ts';
import { reflectIn } from '../rendering/reflection.ts';
import { castIn } from '../rendering/sun.ts';
import { plainGeometry, worldPositions } from './geometry.ts';
import type { SkySpot } from './skyPlan.ts';

type StoneRow = [x: number, y: number, z: number, size: number, yaw: number, shape: number, phase: number, bob: number, riseSeconds: number, turnSeconds: number];
/** A tree on a crown, out of reach. `kind` is the name of a kind in the forest's plan. */
export type TreeRow = [x: number, y: number, z: number, yaw: number, scale: number, stretch: number, hue: number, sky: number, lean: number, kind: string];
/** Written by tools/bake-islands.ts. */
export interface IslandPlan { items: { name: string; x: number; y: number; z: number; radius: number; size: number }[]; trees: TreeRow[]; /** Small ones on the meadows up there. */ plants: TreeRow[]; pebbles: number; stones: StoneRow[] }

const NEAR_RIBS = 3;

/** A part of a long list of triangles. */
interface Range { start: number; count: number }

/** Collects many shapes into the attributes of one mesh, and remembers which triangles belong to which. */
class Pile {
  private readonly lists = new Map<string, { size: number; values: number[] }>();
  private readonly triangles: number[] = [];
  private vertices = 0;

  add(attributes: Record<string, { size: number; values: ArrayLike<number> }>, index: ArrayLike<number>): Range {
    const start = this.triangles.length;
    let added = 0;
    for (const [name, { size, values }] of Object.entries(attributes)) {
      const list = this.lists.get(name) ?? { size, values: [] };
      for (let i = 0; i < values.length; i++) list.values.push(values[i]);
      this.lists.set(name, list);
      added = values.length / size;
    }
    for (let i = 0; i < index.length; i++) this.triangles.push(index[i] + this.vertices);
    this.vertices += added;
    return { start, count: index.length };
  }

  /** `bytes`: attributes between 0 and 1 (or -1 and 1) that need no more than a byte. `shorts`: two bytes. */
  attributes(bytes: string[] = [], shorts: string[] = []): Record<string, BufferAttribute> {
    return Object.fromEntries([...this.lists].map(([name, { size, values }]) => {
      if (shorts.includes(name)) return [name, inShorts(values, size)];
      if (!bytes.includes(name)) return [name, new BufferAttribute(new Float32Array(values), size)];
      return [name, values.some((v) => v < 0) ? inBytes(values, size) : new BufferAttribute(Uint8Array.from(values, (v) => Math.round(v * 255)), size, true)];
    }));
  }

  get index(): Uint32Array { return new Uint32Array(this.triangles); }
}

/**
 * Many shapes drawn as one mesh. The list of triangles is put together again whenever another choice of shapes
 * is needed, so that all of them share a single draw call.
 */
class Bundle {
  readonly mesh: Mesh;
  private readonly all: Uint32Array;
  private readonly index: BufferAttribute;
  private shown: Range[] = [];

  constructor(name: string, geometry: BufferGeometry, all: Uint32Array, most: number, material: Material) {
    this.all = all;
    this.index = new BufferAttribute(new Uint32Array(Math.max(3, most)), 1);
    geometry.setIndex(this.index);
    geometry.setDrawRange(0, 0);
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  show(ranges: Range[]): void {
    if (ranges.length === this.shown.length && ranges.every((r, i) => r === this.shown[i])) return;
    this.shown = ranges;
    const list = this.index.array as Uint32Array;
    let n = 0;
    for (const { start, count } of ranges) { list.set(this.all.subarray(start, start + count), n); n += count; }
    this.mesh.geometry.setDrawRange(0, n);
    this.mesh.visible = n > 0;
    if (!n) return;
    this.index.clearUpdateRanges();
    this.index.addUpdateRange(0, n);
    this.index.needsUpdate = true;
  }
}

const most = (items: { count: number }[][]): number => items.reduce((sum, levels) => sum + Math.max(0, ...levels.map((l) => l.count)), 0);

interface Island { centre: Vector3; radius: number; size: number; lods: Range[]; shade: Range | null; leaves: Range[]; level: number; stone: boolean }

/** Floating rocks, the roots that tie them together, their bushes, and the small stones that hover around them. */
export class Islands {
  readonly group = new Group();
  private readonly items: Island[] = [];
  private readonly rock: Bundle;
  private readonly shadow: Bundle;
  private readonly image: Bundle | null = null;
  private readonly leaves: Bundle;
  private readonly sphere = new Sphere();

  /** `clear`: places where no bushes grow. */
  constructor(shapes: GLTF, foliage: GLTF, plan: IslandPlan, shading: PlantShading, clear: readonly SkySpot[] = []) {
    this.group.name = 'islands';
    const body = new Pile(), shade = new Pile(), bush = new Pile();
    shapes.scene.updateMatrixWorld(true);
    foliage.scene.updateMatrixWorld(true);
    const find = <T>(gltf: GLTF, name: string) => gltf.scene.getObjectByName(name) as T | undefined;
    const solid = (mesh: Mesh, item: number, place?: StoneRow): Range => {
      const g = plainGeometry(mesh), position = Float32Array.from(g.getAttribute('position').array), normal = Float32Array.from(g.getAttribute('normal').array), n = position.length / 3;
      if (place) {
        const [x, y, z, size, yaw] = place, c = Math.cos(yaw), s = Math.sin(yaw);
        for (let i = 0; i < position.length; i += 3) {
          const [a, b, d] = position.subarray(i, i + 3), [u, , w] = normal.subarray(i, i + 3);
          position.set([x + (a * c + d * s) * size, y + b * size, z + (d * c - a * s) * size], i);
          normal[i] = u * c + w * s;
          normal[i + 2] = w * c - u * s;
        }
      }
      const colour = g.getAttribute('color'), masks = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) masks.set([colour.getX(i), colour.getY(i), colour.getZ(i), colour.getW(i)], i * 4);
      return body.add({ position: { size: 3, values: position }, normal: { size: 3, values: normal }, color: { size: 4, values: masks }, aItem: { size: 1, values: new Float32Array(n).fill(item) } }, g.getIndex()!.array);
    };

    plan.items.forEach(({ x, y, z, radius, size }, i) => {
      const levels = [0, 1, 2].map((l) => find<Mesh>(shapes, `island_${i}_lod${l}`)), lods: Range[] = [];
      for (const l of [2, 1, 0]) lods[l] = levels[l] ? solid(levels[l]!, 0) : lods[l + 1]; // rocks out of reach have no finest level
      const dark = find<Mesh>(shapes, `island_${i}_shade`), position = dark ? worldPositions(dark) : [], n = position.length / 3; // none if its shadow never reaches anyone
      const cast = dark ? shade.add({ position: { size: 3, values: position }, normal: { size: 3, values: new Float32Array(n * 3).map((_, k) => (k % 3 === 1 ? 1 : 0)) }, aItem: { size: 1, values: new Float32Array(n) } }, dark.geometry.getIndex()!.array) : null;
      const [near, far] = ['near', 'far'].map((set) => { const points = find<Points>(foliage, `leaves_${i}_${set}`); return points ? addLeaves(bush, points, set === 'near' ? NEAR_RIBS : 2, clear.filter((s) => s.rock === i), set === 'near' ? quality.leaves : 1) : null; });
      // Leaves are shuffled, so the first part of the near ones is a thinner crown of the same leaves.
      const thinner = near ? { start: near.start, count: Math.floor((near.count * Math.min(1, CONFIG.lod.islandLeaves / quality.leaves)) / (NEAR_RIBS * 3)) * NEAR_RIBS * 3 } : far!;
      this.items.push({ centre: new Vector3(x, y, z), radius, size, lods, shade: cast, leaves: far ? [near ?? far, thinner, far] : [], level: -1, stone: false });
    });
    plan.stones.forEach((row, i) => {
      const lods = [0, 1].map((l) => solid(find<Mesh>(shapes, `pebble_${row[5]}_lod${l}`)!, i + 1, row));
      this.items.push({ centre: new Vector3(row[0], row[1], row[2]), radius: row[3] * 2 + row[7], size: row[3], lods, shade: null, leaves: [], level: -1, stone: true });
    });

    const drift = new Drift(plan.stones.map(([x, y, z, , , , phase, bob, riseSeconds, turnSeconds]) => ({ x, y, z, phase, bob, riseSeconds, turnSeconds })));
    const material = createGroundMaterial(shading, 'island', { drift, naturalRock: true }), all = body.index, shared = body.attributes(['color'], ['normal']);
    const geometry = (attributes: Record<string, BufferAttribute>) => { const g = new BufferGeometry(); for (const [name, a] of Object.entries(attributes)) g.setAttribute(name, a); return g; };
    this.rock = new Bundle('islands', geometry(shared), all, most(this.items.map((i) => i.lods)), material);
    this.rock.mesh.receiveShadow = true;
    this.shadow = new Bundle('islands-shade', geometry(shade.attributes(['color'], ['normal'])), shade.index, shade.index.length, material);
    castIn(this.shadow.mesh, [0, 1, 2], false);
    if (quality.reflection > 0) {
      this.image = new Bundle('islands-image', geometry(shared), all, most(this.items.map((i) => (i.stone ? [] : [i.lods[2]]))), material);
      this.image.mesh.layers.disableAll();
      this.image.mesh.receiveShadow = true;
      reflectIn(this.image.mesh);
    }

    // The leaf shader expects plants. Here every bush is one, and what all of them share is given once.
    const crown = new InstancedBufferGeometry();
    for (const [name, a] of Object.entries(bush.attributes(['aStem', 'iForm', 'normal'], ['aLeaf', 'aFan']))) crown.setAttribute(name, a);
    crown.setAttribute('iMore', new InstancedBufferAttribute(new Float32Array([8, 0.5, 0, NEVER]), 4));
    crown.instanceCount = 1;
    this.leaves = new Bundle('islands-leaves', crown, bush.index, most(this.items.map((i) => i.leaves)), createLeafMaterial(shading));
    this.leaves.mesh.receiveShadow = true;
    this.group.add(this.rock.mesh, this.shadow.mesh, this.leaves.mesh);
    if (this.image) this.group.add(this.image.mesh);
  }

  /** `lamp`: the direction toward the sun, or toward the planet at night. */
  update(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null, lamp: Vector3): void {
    const rock: Range[] = [], shade: Range[] = [], image: Range[] = [], leaves: Range[] = [], [near, far] = CONFIG.lod.islands, k = quality.lodScale, lowest = CONFIG.world.fen.water;
    for (const i of this.items) {
      this.sphere.center.copy(i.centre);
      this.sphere.radius = i.radius;
      const d = Math.max(0, camera.position.distanceTo(i.centre) - i.radius * 0.6), limits = i.stone ? [CONFIG.lod.stones * i.size * k] : [near * i.size * k, far * i.size * k];
      // A little slack stops rocks from flickering between levels at a boundary.
      let level = limits.filter((l) => d > l).length;
      if (i.level >= 0 && level !== i.level && Math.abs(d - limits[Math.min(level, i.level)]) < 1.5) level = i.level;
      i.level = level;
      if (frustum.intersectsSphere(this.sphere)) {
        rock.push(i.lods[level]);
        const l = i.leaves[level];
        if (l) leaves.push(l);
      }
      if (i.stone) continue;
      if (mirror?.intersectsSphere(this.sphere)) image.push(i.lods[2]);
      if (!i.shade) continue;
      // One sphere around the rock and all of its shadow.
      const half = Math.min(80, ((i.centre.y - lowest) * 0.5) / Math.max(0.05, lamp.y));
      this.sphere.center.addScaledVector(lamp, -half);
      this.sphere.radius += half;
      if (camera.position.distanceTo(this.sphere.center) - this.sphere.radius < quality.shadowDistance && frustum.intersectsSphere(this.sphere)) shade.push(i.shade);
    }
    this.rock.show(rock);
    this.leaves.show(leaves);
    this.shadow.show(shade);
    this.image?.show(image);
  }
}

/** Outline of a leaf: a fan of as many triangles as given. */
const fan = (ribs: number): [number, number][] => {
  const wide = ribs > 2 ? 1.28 : 1.12, size = ribs > 2 ? 0.82 : 0.87;
  return [[0, 0.1], ...Array.from({ length: ribs + 1 }, (_, i): [number, number] => { const a = ((i / ribs) * 2 - 1) * wide; return [Math.sin(a) * size, 0.14 + Math.cos(a) * size]; })];
};

/** `share`: with fewer leaves, each of them is a little larger. */
const addLeaves = (pile: Pile, points: Points, ribs: number, clear: readonly SkySpot[], share: number): Range => {
  const g = points.geometry, foot = g.getAttribute('_root'), kept = Array.from({ length: g.getAttribute('position').count }, (_, i) => i).filter((i) => clear.every((s) => Math.hypot(foot.getX(i) - s.x, foot.getZ(i) - s.z) > s.r + CONFIG.skyRocks.keep || foot.getY(i) < s.y - 3)), count = Math.ceil(kept.length * share), grow = share ** -0.25, outline = fan(ribs).map(([x, y]): [number, number] => [x * grow, y * grow]), n = outline.length, at = worldPositions(points as unknown as Mesh);
  const facing = g.getAttribute('normal'), stem = g.getAttribute('_stem'), leaf = g.getAttribute('_leaf'), root = g.getAttribute('_root');
  const list = (size: number) => ({ size, values: new Float32Array(count * n * size) });
  const out = { position: list(3), normal: list(3), aStem: list(4), aLeaf: list(4), aFan: list(2), iPlace: list(4), iForm: list(4) }, index = new Uint32Array(count * ribs * 3);
  for (let o = 0, v = 0; o < count; o++) {
    const i = kept[o];
    for (let r = 0; r < ribs; r++) index.set([o * n, o * n + r + 2, o * n + r + 1], (o * ribs + r) * 3);
    for (let k = 0; k < n; k++, v++) {
      out.position.values.set([at[i * 3] - root.getX(i), at[i * 3 + 1] - root.getY(i), at[i * 3 + 2] - root.getZ(i)], v * 3); // from the foot of the bush
      out.normal.values.set([facing.getX(i), facing.getY(i), facing.getZ(i)], v * 3);
      out.aStem.values.set([stem.getX(i), stem.getY(i), stem.getZ(i), stem.getW(i)], v * 4);
      out.aLeaf.values.set([leaf.getX(i) / LEAF_SIZE, leaf.getY(i), leaf.getZ(i), leaf.getW(i)], v * 4);
      out.aFan.values.set([outline[k][0] / LEAF_FAN, outline[k][1] / LEAF_FAN], v * 2);
      out.iPlace.values.set([root.getX(i), root.getY(i), root.getZ(i), 0], v * 4);
      out.iForm.values.set([1, 1, root.getW(i), 1], v * 4);
    }
  }
  return pile.add(out, index);
};
