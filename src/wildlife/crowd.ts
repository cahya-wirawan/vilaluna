// Draws many animals of one kind in a call or two: one instanced mesh for each level of detail.
import { DynamicDrawUsage, Frustum, Group, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, Sphere, Vector3, type InstancedBufferGeometry, type Material, type PerspectiveCamera } from 'three/webgpu';
import { reflectIn } from '../rendering/reflection.ts';
import { castIn } from '../rendering/sun.ts';

export interface Sighting { distance: number; seen: boolean; mirrored: boolean }
interface Level { mesh: Mesh; rows: InstancedInterleavedBuffer; shows(s: Sighting, i: number): boolean }
export interface LevelOptions {
  shows(s: Sighting, i: number): boolean;
  /** Shadow cascades that this level is drawn into. */
  cascades?: number[];
  /** What it is for: the main view, shadows, or the mirror in the water. */
  use?: 'view' | 'shadow' | 'mirror';
}

export class Crowd {
  readonly group = new Group();
  /** The numbers of every animal, filled in by the owner before `update`. */
  readonly rows: Float32Array;
  readonly stride: number;
  private readonly fields: readonly (readonly [string, number])[];
  /** How many there are now. Never more than at the beginning. */
  count: number;
  private readonly most: number;
  private readonly levels: Level[] = [];
  private readonly sphere = new Sphere(new Vector3(), 1);

  constructor(name: string, count: number, fields: readonly (readonly [string, number])[]) {
    this.group.name = name;
    this.count = this.most = count;
    this.fields = fields;
    this.stride = fields.reduce((n, [, size]) => n + size, 0);
    this.rows = new Float32Array(count * this.stride);
  }

  add(geometry: InstancedBufferGeometry, material: Material, { shows, cascades = [], use = 'view' }: LevelOptions): Mesh {
    const rows = new InstancedInterleavedBuffer(new Float32Array(this.most * this.stride), this.stride).setUsage(DynamicDrawUsage) as InstancedInterleavedBuffer, mesh = new Mesh(geometry, material);
    let at = 0;
    for (const [name, size] of this.fields) { geometry.setAttribute(name, new InterleavedBufferAttribute(rows, size, at)); at += size; }
    geometry.instanceCount = 0;
    mesh.name = this.group.name;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = use !== 'shadow';
    if (cascades.length) castIn(mesh, cascades, use === 'view');
    if (use === 'mirror') { mesh.layers.disableAll(); reflectIn(mesh); }
    this.group.add(mesh);
    this.levels.push({ mesh, rows, shows });
    return mesh;
  }

  /** `place` puts a sphere around animal `i`. */
  update(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null, place: (i: number, sphere: Sphere) => void): void {
    const { sphere, stride, rows } = this, shown = this.levels.map(() => 0), s: Sighting = { distance: 0, seen: false, mirrored: false };
    for (let i = 0; i < this.count; i++) {
      place(i, sphere);
      s.distance = camera.position.distanceTo(sphere.center); s.seen = frustum.intersectsSphere(sphere); s.mirrored = mirror !== null && mirror.intersectsSphere(sphere);
      this.levels.forEach((l, k) => {
        if (!l.shows(s, i)) return;
        const to = shown[k]++ * stride, from = i * stride, out = l.rows.array;
        for (let c = 0; c < stride; c++) out[to + c] = rows[from + c];
      });
    }
    this.levels.forEach((l, k) => {
      l.mesh.visible = shown[k] > 0;
      (l.mesh.geometry as InstancedBufferGeometry).instanceCount = shown[k];
      if (shown[k]) l.rows.needsUpdate = true;
    });
  }
}
