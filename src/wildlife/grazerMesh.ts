import { BufferAttribute, Color, DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, Vector4, type Material, type PerspectiveCamera, type Points } from 'three/webgpu';

import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { createCoatMaterial, createHideMaterial, type AnimalShading } from '../rendering/animalMaterials.ts';
import { reflectIn } from '../rendering/reflection.ts';
import { castIn } from '../rendering/sun.ts';
import { random } from '../world/noise.ts';
import { opened, WORN } from './childhood.ts';
import { JOINTS, joint } from './grazerBody.ts';
import type { Grazer } from './grazer.ts';
import { ROWS } from './grazerPose.ts';
import { sharedArray } from '../rendering/shared.ts';

interface Level { meshes: Mesh[]; who: InstancedBufferAttribute; shows(d: number, seen: boolean, mirrored: boolean): boolean; /** Seen by the main camera. */ visible: boolean }

const tint = new Color();

/** Draws all of them: a few calls for each level of detail, no matter how many of them use it. */
export class GrazerMesh {
  readonly group = new Group();
  private readonly rows: Vector4[];
  /** For each animal, the colours of the flowers on its back, and how far they are open. */
  private readonly flowers: Vector4[];
  private readonly levels: Level[] = [];
  private readonly sphere = new Sphere(new Vector3(), 3.4);
  private readonly animals: readonly Grazer[];

  constructor(gltf: GLTF, shading: AnimalShading, animals: readonly Grazer[]) {
    this.animals = animals;
    this.group.name = 'grazers';
    this.rows = Array.from({ length: ROWS * animals.length }, () => new Vector4());
    this.flowers = Array.from({ length: WORN * animals.length }, () => new Vector4());
    const nodes = sharedArray(this.rows, 'vec4') as never, hide = createHideMaterial(shading, nodes), coat = createCoatMaterial(shading, nodes, sharedArray(this.flowers, 'vec4') as never), k = quality.lodScale, [near, far] = CONFIG.wildlife.grazers.lod.map((d) => d * k);
    const body = (lod: number) => ({ geometry: skin(gltf.scene.getObjectByName(`body_lod${lod}`) as Mesh), material: hide as Material });
    const moss = (share: number, grow: number) => ({ geometry: growCoat(gltf.scene.getObjectByName('moss') as Points, share, grow), material: coat as Material });
    this.add([body(0), moss(1, 1)], [], true, (d, v) => v && d < near);
    this.add([body(1), moss(0.42, 1.55)], [], true, (d, v) => v && d >= near && d < far);
    this.add([body(2)], [], true, (d, v) => v && d >= far);
    this.add([body(1), moss(0.2, 1.9)], [0], false, (d) => d < 30);
    this.add([body(2)], [1, 2], false, (d) => d < quality.shadowDistance);
    if (quality.reflection > 0) {
      const level = this.add([body(2)], [], false, (_d, _v, m) => m);
      for (const m of level.meshes) { m.layers.disableAll(); reflectIn(m); m.receiveShadow = true; }
    }
  }

  private add(parts: { geometry: InstancedBufferGeometry; material: Material }[], cascades: number[], visible: boolean, shows: Level['shows']): Level {
    const who = new InstancedBufferAttribute(new Float32Array(this.animals.length), 1).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    const meshes = parts.map(({ geometry, material }) => {
      geometry.setAttribute('iWho', who);
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = visible;
      if (cascades.length) castIn(mesh, cascades, visible);
      this.group.add(mesh);
      return mesh;
    });
    const level = { meshes, who, shows, visible };
    this.levels.push(level);
    return level;
  }

  update(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null): void {
    const state = this.animals.map((g, i) => {
      g.pose.write(this.rows, i * ROWS, g.stance, i);
      for (let k = 0; k < WORN; k++) {
        const w = g.worn[k], f = this.flowers[i * WORN + k];
        if (w) { tint.set(w.colour); f.set(tint.r, tint.g, tint.b, opened(w.age) * (/^(bell|globe)/.test(w.kind) ? 1 : -1)); } else f.set(0, 0, 0, 0);
      }
      this.sphere.center.set(g.x, g.y + 1.5, g.z);
      return { d: camera.position.distanceTo(this.sphere.center) / Math.min(1, g.size * 1.2), seen: frustum.intersectsSphere(this.sphere), mirrored: mirror !== null && mirror.intersectsSphere(this.sphere) };
    });
    for (const l of this.levels) {
      let n = 0;
      state.forEach((s, i) => { if (l.shows(s.d, s.seen, s.mirrored)) l.who.array[n++] = i; });
      if (n) l.who.needsUpdate = true;
      for (const m of l.meshes) { m.visible = n > 0; (m.geometry as InstancedBufferGeometry).instanceCount = n; }
    }
  }
}

const copy = (from: { count: number; getComponent(i: number, c: number): number }, size: number): Float32Array => {
  const out = new Float32Array(from.count * size);
  for (let i = 0; i < from.count; i++) for (let c = 0; c < size; c++) out[i * size + c] = from.getComponent(i, c);
  return out;
};

const skin = (mesh: Mesh): InstancedBufferGeometry => {
  const g = mesh.geometry, out = new InstancedBufferGeometry(), facing = copy(g.getAttribute('_facing'), 4);
  out.setAttribute('position', new BufferAttribute(copy(g.getAttribute('position'), 3), 3));
  out.setAttribute('normal', new BufferAttribute(copy(g.getAttribute('_facing'), 3), 3));
  out.setAttribute('aFacing', new BufferAttribute(facing, 4));
  out.setAttribute('aMasks', new BufferAttribute(copy(g.getAttribute('_masks'), 4), 4));
  out.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(copy(g.getAttribute('skinIndex'), 4)), 4));
  out.setAttribute('skinWeight', new BufferAttribute(copy(g.getAttribute('skinWeight'), 4), 4));
  out.setIndex(g.getIndex()!.clone());
  return out;
};

/** Unfolds the baked points into tufts, adds a few small leaves and the places for flowers, and builds the two ear fans. */
const growCoat = (points: Points, share: number, grow: number): InstancedBufferGeometry => {
  const g = points.geometry, at = g.getAttribute('position'), facing = g.getAttribute('_facing'), bones = g.getAttribute('skinIndex'), weights = g.getAttribute('skinWeight'), masks = g.getAttribute('_masks'), chance = g.getAttribute('_random');
  const position: number[] = [], normal: number[] = [], coat: number[] = [], shade: number[] = [], index: number[] = [], joints: number[] = [], pull: number[] = [], rnd = random(911);
  const p = new Vector3(), n = new Vector3(), dir = new Vector3(), side = new Vector3(), up = new Vector3(), v = new Vector3();
  const count = Math.floor(at.count * share);
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(at as BufferAttribute, i);
    n.set(facing.getX(i), facing.getY(i), facing.getZ(i)).normalize();
    const r = chance.getX(i), leaf = i % 47 === 0 && n.y > 0.55, add = (q: Vector3, m: Vector3, kind: number, high: number, across: number) => {
      position.push(q.x, q.y, q.z); normal.push(m.x, m.y, m.z); coat.push(kind, high, across, r); shade.push(masks.getX(i));
      for (let c = 0; c < 4; c++) { joints.push(bones.getComponent(i, c)); pull.push(weights.getComponent(i, c)); }
    };
    // On the flanks moss hangs down in strands. On top it stands up.
    const hang = 1 - Math.max(0, n.y), length = (0.05 + 0.055 * r + 0.075 * hang * (0.4 + rnd())) * (grow > 1 ? 1.12 : 1);
    if (leaf) {
      dir.copy(n).add(v.set(rnd() - 0.5, 0.4, rnd() - 0.5)).normalize();
      side.crossVectors(dir, v.set(rnd() - 0.5, 0.2, rnd() - 0.5)).normalize();
      up.crossVectors(side, dir);
      const base = position.length / 3, size = 0.075 + 0.05 * rnd(), stalk = 0.05 + 0.05 * rnd();
      add(v.copy(p).addScaledVector(dir, stalk), up, 2, 0.15, 0);
      for (let k = 0; k <= 5; k++) { const a = ((k / 5) * 2 - 1) * 1.2; add(v.copy(p).addScaledVector(dir, stalk + Math.cos(a) * size).addScaledVector(side, Math.sin(a) * size), up, 2, 1, a); if (k) index.push(base, base + k, base + k + 1); }
      continue;
    }
    for (let b = 0; b < 2; b++) {
      dir.copy(n).multiplyScalar(1 - hang * 0.75).add(v.set((rnd() - 0.5) * 0.9, -hang * 0.95, (rnd() - 0.5) * 0.9 + 0.12)).normalize();
      side.crossVectors(dir, n);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize().multiplyScalar((0.0085 + 0.006 * rnd()) * grow);
      up.copy(n).addScaledVector(dir, 0.35).normalize();
      const base = position.length / 3, mid = 0.55 + 0.15 * rnd();
      add(v.copy(p).addScaledVector(n, -0.012), up, 0, 0, 0);
      const bow = 0.12 * length;
      add(v.copy(p).addScaledVector(dir, length * mid).add(side).addScaledVector(n, bow), up, 0, mid, -1);
      add(v.copy(p).addScaledVector(dir, length * mid).sub(side).addScaledVector(n, bow), up, 0, mid, 1);
      add(v.copy(p).addScaledVector(dir, length), up, 0, 1, 0);
      index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  // Flowers stand along the back, now left and now right of the spine. All their points begin at the root, see createCoatMaterial.
  const top = Array.from({ length: at.count }, (_, i) => i).filter((i) => facing.getY(i) > 0.8 && masks.getX(i) > 0.5).sort((a, b) => at.getZ(a) - at.getZ(b));
  // The first one stands in the middle, the next ones before and behind it.
  const order = Array.from({ length: WORN }, (_, f) => f).sort((a, b) => Math.abs(a - (WORN - 1) / 2) - Math.abs(b - (WORN - 1) / 2));
  for (let f = 0; f < WORN && top.length; f++) {
    const middle = Math.round(top.length * (0.16 + (0.7 * f) / Math.max(1, WORN - 1))), x = (f % 2 ? 1 : -1) * 0.13, i = top.slice(Math.max(0, middle - 40), middle + 40).reduce((a, b) => (Math.abs(at.getX(b) - x) < Math.abs(at.getX(a) - x) ? b : a));
    const add = (part: number, up: number, a: number) => {
      position.push(at.getX(i), at.getY(i), at.getZ(i)); normal.push(facing.getX(i), facing.getY(i), facing.getZ(i)); coat.push(3, up, a + f * 1.3, order.indexOf(f)); shade.push(part);
      for (let c = 0; c < 4; c++) { joints.push(bones.getComponent(i, c)); pull.push(weights.getComponent(i, c)); }
    };
    for (const [part, petals, wide] of [[0, 4, 0.34], [1, 6, 0.42], [2, 5, 0.46], [3, 5, 0.63]] as const) for (let k = 0; k < petals; k++) {
      const a = ((k + part * 0.5) / petals) * Math.PI * 2, base = position.length / 3;
      add(part, 0, a);
      if (part === 3) { add(3, 1, a - wide); add(3, 1, a + wide); index.push(base, base + 1, base + 2); continue; }
      add(part, 0.42, a - wide); add(part, 0.42, a + wide); add(part, 0.8, a - wide * 0.72); add(part, 0.8, a + wide * 0.72); add(part, 1, a);
      index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4, base + 3, base + 5, base + 4);
    }
  }
  const RIBS = 16, ROWS_OF_FAN = grow > 1 ? 2 : 4;
  for (const [name, s] of [['fanL', -1], ['fanR', 1]] as const) {
    const j = joint(name), o = JOINTS[j], base = position.length / 3;
    for (let r = 0; r <= ROWS_OF_FAN; r++) for (let k = 0; k <= RIBS; k++) {
      const t = r / ROWS_OF_FAN, a = ((k / RIBS) * 2 - 1) * 1.02, reach = 0.52 * t * (0.86 + 0.14 * Math.cos(a * 1.2)) * (r === ROWS_OF_FAN ? (k % 2 ? 0.93 : 1.02) : 1) + 0.012;
      position.push(o[0] + s * (0.1 * t * t - 0.03 * Math.cos(a) * t), o[1] + Math.sin(a) * reach, o[2] + Math.cos(a) * reach);
      normal.push(s, 0, 0); coat.push(1, t, a, 0.5); shade.push(0.9); joints.push(j, 0, 0, 0); pull.push(1, 0, 0, 0);
      if (r && k) { const i = base + r * (RIBS + 1) + k; index.push(i - RIBS - 2, i - 1, i - RIBS - 1, i - RIBS - 1, i - 1, i); }
    }
  }
  const out = new InstancedBufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  out.setAttribute('aCoat', new BufferAttribute(new Float32Array(coat), 4));
  out.setAttribute('aShade', new BufferAttribute(new Float32Array(shade), 1));
  out.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(joints), 4));
  out.setAttribute('skinWeight', new BufferAttribute(new Float32Array(pull), 4));
  out.setIndex(index);
  return out;
};
