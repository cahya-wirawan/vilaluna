// The wandering leaf and the ripple lilies as one sees them: a single mesh, so that all of it costs one draw call.
import { BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality, qualityName } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createBoatMaterial, createBoatState } from '../rendering/leafBoatMaterial.ts';
import { reflectIn } from '../rendering/reflection.ts';
import { castIn } from '../rendering/sun.ts';
import type { LeafBoat } from './leafBoat.ts';
import { FIRST_LILY_KIND, growBoat } from './leafBoatShape.ts';
import type { RippleLilies } from './rippleLilies.ts';

const B = CONFIG.boat, L = B.look, F = B.lilies, WATER = CONFIG.world.fen.water;

export class LeafBoatMesh {
  readonly mesh: Mesh;
  private readonly state: ReturnType<typeof createBoatState>;
  private readonly boat: LeafBoat;
  private readonly lilies: RippleLilies;
  /** Where the lilies begin in the list of triangles. */
  private readonly from: number;
  private readonly count: number;
  private readonly sphere = new Sphere(new Vector3(), 2.9);
  private readonly groups: readonly Sphere[];

  constructor(boat: LeafBoat, lilies: RippleLilies, shading: AnimalShading) {
    this.boat = boat;
    this.lilies = lilies;
    this.state = createBoatState(lilies.all.length);
    const parts = growBoat(lilies.all, qualityName === 'light' ? 0.6 : 1), g = new BufferGeometry(), n = parts.owner.length, base = new Float32Array(n * 4);
    parts.owner.forEach((o, i) => {
      const lily = parts.part[i * 4] > FIRST_LILY_KIND - 0.5 ? lilies.all[o] : null;
      base.set(lily ? [lily.x, lily.group, lily.z, o] : [0, 0, 0, o], i * 4);
    });
    for (const [name, data, size] of [['position', new Float32Array(parts.position), 3], ['aPart', new Float32Array(parts.part), 4], ['aMore', new Float32Array(parts.more), 4], ['aBase', base, 4]] as const) g.setAttribute(name, new BufferAttribute(data, size));
    g.setAttribute('normal', new BufferAttribute(Int16Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 0 : Math.round(parts.normal[Math.floor(i / 4) * 3 + (i % 4)] * 32767))), 4, true));
    g.setIndex(new BufferAttribute(new Uint16Array(parts.index), 1));
    this.count = parts.index.length;
    const first = parts.index.findIndex((v) => parts.part[v * 4] > FIRST_LILY_KIND - 0.5);
    this.from = first < 0 ? this.count : first;
    this.groups = lilies.groups.map((c) => new Sphere(new Vector3(c.x, WATER, c.z), Math.max(...c.all.map((l) => Math.hypot(l.x - c.x, l.z - c.z) + l.size)) + 1));
    this.mesh = new Mesh(g, createBoatMaterial(shading, this.state));
    this.mesh.name = 'leaf boat';
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false;
    this.mesh.receiveShadow = true;
    castIn(this.mesh, [0], true);
    reflectIn(this.mesh);
  }

  /** `voice`: seconds since somebody on it has begun to hum, or has stepped on it. `hidden`: nothing of the lake can be seen. */
  update(camera: PerspectiveCamera, frustum: Frustum, { dt, night, voice, aboard, hidden }: { dt: number; night: number; voice: number; aboard: boolean; hidden: boolean }): void {
    const { boat, lilies, mesh, state } = this, eye = camera.position, { pose, tip, mood, known, parts } = state;
    this.sphere.center.set(boat.x, WATER + 0.4, boat.z);
    const near = this.sphere.center.distanceTo(eye), leaf = !hidden && (aboard || (near < L.farthest * Math.min(1, quality.lodScale + 0.2) && frustum.intersectsSphere(this.sphere)));
    const flowers = !hidden && this.groups.some((s) => s.center.distanceTo(eye) < L.lilies * Math.min(1.2, quality.lodScale + 0.3) && frustum.intersectsSphere(s));
    mesh.visible = leaf || flowers;
    if (mesh.visible) mesh.geometry.setDrawRange(leaf ? 0 : this.from, (flowers ? this.count : this.from) - (leaf ? 0 : this.from));
    mesh.castShadow = leaf && near < L.shadow;
    (pose.value as { set(x: number, y: number, z: number, w: number): void }).set(boat.x, WATER + boat.lift, boat.z, boat.yaw);
    tip.value.x = boat.tip;
    const k = 1 - Math.exp(-dt / 1.4), glow = L.glow + (aboard || boat.state === 'comes' ? L.aboard : 0) + (boat.voice ? L.hum : 0);
    mood.value.x += (glow - mood.value.x) * k;
    mood.value.z += ((lilies.whole ? 0.95 : 0.16 + 0.08 * lilies.known.length) - mood.value.z) * k * 0.5;
    mood.value.w = voice;
    lilies.groups.forEach((g, i) => { const c = known[i >> 2], at = i & 3, v = c.getComponent(at); c.setComponent(at, v + ((g.known ? 1 : 0) - v) * k); });
    const { glow: G } = F, dark = G.byDay + (1 - G.byDay) * night;
    lilies.all.forEach((l, i) => { const o = Math.max(0, (l.open - F.asleep) / (1 - F.asleep)); parts[i].set(l.dx, l.dz, l.open, dark * (G.asleep + (G.open - G.asleep) * o * o)); });
  }
}
