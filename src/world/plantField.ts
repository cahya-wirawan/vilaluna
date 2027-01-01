import {
  BufferAttribute, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, Sphere, Vector3,
  type BufferGeometry, type Frustum, type Material, type PerspectiveCamera, type Points,
} from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { thrift } from '../core/thrift.ts';
import { asIndex, inBytes, inShorts, LEAF_FAN, LEAF_SIZE } from '../rendering/leafPacking.ts';
import { NEVER } from '../rendering/plantNote.ts';
import { reflectIn } from '../rendering/reflection.ts';
import { castIn } from '../rendering/sun.ts';
import { individual } from './forestPlan.ts';

/** One plant, as written by tools/bake-forest.ts. */
export interface PlantRow { x: number; y: number; z: number; yaw: number; scale: number; stretch: number; hue: number; sky: number; lean: number }

/** Outline of a fan leaf in its own plane: x across, y along the stalk. Finer levels have more ribs. */
const fanOutline = (level: number): { points: [number, number][]; index: number[] } => {
  if (level === 0) {
    const rim = [0.9, 0.99, 0.95, 1.0, 0.84, 1.0, 0.95, 0.99, 0.9], points: [number, number][] = [[-0.017, 0], [0.017, 0], [0, 0.22]], index = [0, 1, 2];
    rim.forEach((r, i) => { const a = ((i / 8) * 2 - 1) * 1.36; points.push([Math.sin(a) * r * 0.8, 0.16 + Math.cos(a) * r * 0.8]); });
    for (let i = 0; i < 8; i++) index.push(2, 4 + i, 3 + i);
    return { points, index };
  }
  const n = level === 1 ? 4 : 2, points: [number, number][] = [[0, 0.1]], index: number[] = [];
  for (let i = 0; i <= n; i++) { const a = ((i / n) * 2 - 1) * (level === 1 ? 1.32 : 1.12), r = level === 1 ? 0.8 : 0.87; points.push([Math.sin(a) * r, 0.14 + Math.cos(a) * r]); }
  for (let i = 0; i < n; i++) index.push(0, 2 + i, 1 + i);
  return { points, index };
};

/** Unfolds a list of leaf points into one mesh. `share` keeps only part of them, `grow` makes up for the missing area. */
export const unfoldLeaves = (points: Points, level: number, share = 1, grow = 1): InstancedBufferGeometry => {
  const g = points.geometry, at = g.getAttribute('position'), facing = g.getAttribute('normal'), stem = g.getAttribute('_stem'), leaf = g.getAttribute('_leaf');
  const fan = fanOutline(level), count = Math.floor(at.count * share), n = fan.points.length, out = new InstancedBufferGeometry();
  const position = new Float32Array(count * n * 3), normal = new Float32Array(count * n * 3), aStem = new Float32Array(count * n * 4), aLeaf = new Float32Array(count * n * 4), aFan = new Float32Array(count * n * 2);
  const index = new Uint32Array(count * fan.index.length);
  for (let i = 0, v = 0; i < count; i++) {
    fan.index.forEach((k, j) => { index[i * fan.index.length + j] = i * n + k; });
    for (let k = 0; k < n; k++, v++) {
      position.set([at.getX(i), at.getY(i), at.getZ(i)], v * 3);
      normal.set([facing.getX(i), facing.getY(i), facing.getZ(i)], v * 3);
      aStem.set([stem.getX(i), stem.getY(i), stem.getZ(i), stem.getW(i)], v * 4);
      aLeaf.set([(leaf.getX(i) * grow) / LEAF_SIZE, leaf.getY(i), leaf.getZ(i), leaf.getW(i)], v * 4);
      aFan.set([fan.points[k][0] / LEAF_FAN, fan.points[k][1] / LEAF_FAN], v * 2);
    }
  }
  out.setIndex(asIndex(index, count * n));
  out.setAttribute('position', new BufferAttribute(position, 3));
  out.setAttribute('normal', inBytes(normal, 3));
  out.setAttribute('aStem', inBytes(aStem, 4));
  out.setAttribute('aLeaf', inShorts(aLeaf, 4));
  out.setAttribute('aFan', inShorts(aFan, 2));
  return out;
};

export const woodGeometry = (mesh: Mesh): InstancedBufferGeometry => {
  const g = mesh.geometry as BufferGeometry, out = new InstancedBufferGeometry();
  // Plain floats: the file stores filtered values, and one layout for all levels means one pipeline.
  const copy = (from: string, to: string, size: number) => {
    const a = g.getAttribute(from), data = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) data[i * size + c] = a.getComponent(i, c);
    out.setAttribute(to, new BufferAttribute(data, size));
  };
  copy('position', 'position', 3); copy('normal', 'normal', 3); copy('uv', 'uv', 2);
  copy('_along', 'aAlong', 4); copy('_wood', 'aWood', 3); copy('_sway', 'aSway', 2);
  out.setIndex(asIndex(g.getIndex()!.array, g.getAttribute('position').count));
  return out;
};

/** The single mesh of a thin-skinned plant (tools/membranes.ts). */
export const skinGeometry = (mesh: Mesh): InstancedBufferGeometry => {
  const g = mesh.geometry as BufferGeometry, out = new InstancedBufferGeometry();
  for (const [from, to, size] of [['position', 'position', 3], ['normal', 'normal', 3], ['_vein', 'aVein', 4]] as const) {
    const a = g.getAttribute(from), data = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) data[i * size + c] = a.getComponent(i, c);
    out.setAttribute(to, new BufferAttribute(data, size));
  }
  for (const [from, to] of [['_tint', 'aTint'], ['_sway', 'aSway']] as const) {
    const a = g.getAttribute(from), data = new Uint8Array(a.count * 4);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = Math.round(a.getComponent(i, c) * 255);
    out.setAttribute(to, new BufferAttribute(data, 4, true));
  }
  out.setIndex(asIndex(g.getIndex()!.array, g.getAttribute('position').count));
  return out;
};

/** The same shape once more, for another list of plants. Both use the same memory. */
export const sameShape = (g: InstancedBufferGeometry): InstancedBufferGeometry => {
  const out = new InstancedBufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'aAlong', 'aWood', 'aSway', 'aVein', 'aTint']) if (g.hasAttribute(name)) out.setAttribute(name, g.getAttribute(name));
  out.setIndex(g.getIndex());
  return out;
};

/** Metres between planted ones that still share a shape. */
const TOGETHER = 16;

export interface Level {
  parts: { geometry: InstancedBufferGeometry; material: Material }[];
  /** Shadow cascades this level is drawn into, and whether the main camera sees it too. */
  cascades: number[];
  visible: boolean;
  /** Seen in the mirror image of a pool. */
  mirrored?: boolean;
  /** Decides per plant and frame. `d` is the distance to the plant's nearest leaves, `casts` whether its shadow can fall into the picture. */
  shows(d: number, inView: boolean, inMirror: boolean, casts: boolean): boolean;
}

/** All plants of one kind: a few draw calls, with culling and level of detail per plant. */
export class PlantField {
  readonly group = new Group();
  private readonly rows: PlantRow[];
  /** How many of them were there from the start. The rest has been planted. */
  private readonly native: number;
  private readonly centres: Vector3[];
  private readonly radii: number[];
  private readonly random: number[];
  /** When each of them has sounded last, in a garden that plays. */
  private readonly rung: number[];
  /** Small ones hand over to simpler shapes sooner. */
  private readonly haste: number[];
  private readonly size: { height: number; radius: number; hangs: boolean };
  private readonly height: number;
  /** A planted one has grown, come or gone. */
  private changed = false;
  private readonly levels: { level: Level; buffer: InstancedInterleavedBuffer; meshes: Mesh[]; now: number[]; next: number[] }[];
  private readonly sphere = new Sphere();

  constructor(name: string, rows: PlantRow[], size: { height: number; radius: number; hangs: boolean }, levels: Level[]) {
    this.group.name = name;
    this.rows = rows;
    this.native = rows.length;
    this.size = size;
    this.height = size.height;
    this.centres = rows.map((r) => this.middle(r, new Vector3()));
    this.radii = rows.map((r) => Math.hypot(size.radius, size.height * 0.5) * r.scale);
    this.random = rows.map((_, i) => individual(i));
    this.haste = rows.map(() => 1);
    this.rung = rows.map(() => NEVER);
    this.levels = levels.map((level) => {
      const buffer = new InstancedInterleavedBuffer(new Float32Array((rows.length + CONFIG.planting.most) * 12), 12);
      const meshes = level.parts.map(({ geometry, material }) => {
        geometry.setAttribute('iPlace', new InterleavedBufferAttribute(buffer, 4, 0));
        geometry.setAttribute('iForm', new InterleavedBufferAttribute(buffer, 4, 4));
        geometry.setAttribute('iMore', new InterleavedBufferAttribute(buffer, 4, 8));
        geometry.instanceCount = 0;
        const mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        // Glass bends the picture behind it, so everything else, sky included, has to be drawn first.
        if (material.name === 'bark') mesh.renderOrder = 20;
        mesh.receiveShadow = level.visible;
        if (level.cascades.length) castIn(mesh, level.cascades, level.visible);
        if (level.mirrored) { if (!level.visible) mesh.layers.disableAll(); reflectIn(mesh); mesh.receiveShadow = true; }
        this.group.add(mesh);
        return mesh;
      });
      return { level, buffer, meshes, now: [-1], next: [] };
    });
  }

  private middle(r: PlantRow, out: Vector3): Vector3 {
    return out.set(r.x, r.y + (this.size.hangs ? -0.5 : 0.5) * this.height * r.scale, r.z);
  }

  /** One more plant. `own`: its number, 0 to 1. Change `scale` in the row and call `grow` as it grows. */
  add(row: PlantRow, own: number): void {
    this.rows.push(row);
    this.random.push(own);
    this.centres.push(new Vector3());
    this.radii.push(0);
    this.haste.push(1);
    this.rung.push(NEVER);
    this.grow(row);
  }

  grow(row: PlantRow): void {
    const i = this.rows.lastIndexOf(row);
    if (i < 0) return;
    this.middle(row, this.centres[i]);
    this.radii[i] = Math.hypot(this.size.radius, this.height * 0.5) * row.scale;
    this.haste[i] = this.height > 4 ? 1 / Math.min(1, Math.max(0.3, (this.height * row.scale) / 8)) : 1;
    this.changed = true;
  }

  /** It sounds, and its light begins then. */
  ring(row: PlantRow, at: number): void {
    const i = this.rows.lastIndexOf(row);
    if (i < 0) return;
    this.rung[i] = at;
    this.changed = true;
  }

  remove(row: PlantRow): void {
    const i = this.rows.lastIndexOf(row);
    if (i < 0) return;
    for (const list of [this.rows, this.random, this.centres, this.radii, this.haste, this.rung]) list.splice(i, 1);
    this.changed = true;
  }

  private distance(i: number, camera: PerspectiveCamera): number {
    return Math.max(0, camera.position.distanceTo(this.centres[i]) - this.radii[i]);
  }

  /** `lamp`: the direction toward the sun, or toward the planet at night. */
  update(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null, lamp: Vector3): void {
    for (const l of this.levels) l.next.length = 0;
    // Planted ones that stand close together share one shape, that of the nearest: every other shape in the picture is a draw call more.
    let nearest = Infinity;
    for (let i = this.native; i < this.rows.length; i++) nearest = Math.min(nearest, this.distance(i, camera));
    for (let i = 0; i < this.rows.length; i++) {
      this.sphere.center.copy(this.centres[i]);
      this.sphere.radius = this.radii[i];
      const own = i >= this.native, away = this.distance(i, camera), d = own && away < nearest + TOGETHER ? nearest : away, inView = frustum.intersectsSphere(this.sphere);
      const inMirror = mirror !== null && mirror.intersectsSphere(this.sphere);
      let casts = inView;
      if (!casts) {
        // One sphere around the plant and all of its shadow.
        const half = Math.min(45, (this.height * this.rows[i].scale * 0.5) / Math.max(0.05, lamp.y));
        this.sphere.center.addScaledVector(lamp, -half);
        this.sphere.radius += half;
        casts = frustum.intersectsSphere(this.sphere);
      }
      const far = d * thrift.value * this.haste[i];
      for (const l of this.levels) {
        // While draw calls run short, they join shadows and mirror images only where others of their kind are drawn already.
        if (own && thrift.lean && !l.level.visible && !l.next.length) continue;
        if (l.level.shows(far, inView, inMirror, casts)) l.next.push(i);
      }
    }
    for (const l of this.levels) {
      if (!this.changed && l.next.length === l.now.length && l.next.every((v, i) => v === l.now[i])) continue;
      [l.now, l.next] = [l.next, l.now];
      const a = l.buffer.array as Float32Array;
      l.now.forEach((i, n) => {
        const r = this.rows[i];
        a.set([r.x, r.y, r.z, r.yaw, r.scale, r.stretch, r.hue, r.sky, this.height * r.scale, this.random[i], r.lean, this.rung[i]], n * 12);
      });
      for (const m of l.meshes) {
        (m.geometry as InstancedBufferGeometry).instanceCount = l.now.length;
        m.visible = l.now.length > 0;
      }
      if (!l.now.length) continue;
      l.buffer.clearUpdateRanges();
      l.buffer.addUpdateRange(0, l.now.length * 12);
      l.buffer.needsUpdate = true;
    }
    this.changed = false;
  }
}
