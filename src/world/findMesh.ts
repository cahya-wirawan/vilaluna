// The hidden places as one sees them: a single mesh, which always shows the nearest one.
import { BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { createFindMaterial, createFindState } from '../rendering/findMaterial.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { castIn } from '../rendering/sun.ts';
import { touchField } from '../rendering/touchField.ts';
import type { Find, Finds } from './finds.ts';
import { shapeFinds, type FindParts } from './findShapes.ts';

const F = CONFIG.finds;

export class FindMesh {
  readonly mesh: Mesh;
  private readonly finds: Finds;
  private readonly state = createFindState();
  private readonly ranges: FindParts['ranges'];
  private readonly sphere = new Sphere(new Vector3(), 1);
  private shown: Find | null = null;

  constructor(finds: Finds, height: (x: number, z: number) => number, shading: AnimalShading) {
    this.finds = finds;
    const parts = shapeFinds(finds.all, height), geometry = new BufferGeometry(), set = (name: string, data: number[], size: number) => geometry.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
    set('position', parts.position, 3); set('normal', parts.normal, 3); set('aPart', parts.part, 4); set('aMore', parts.more, 4); set('aBase', parts.base, 4);
    geometry.setIndex(new BufferAttribute(new Uint32Array(parts.index), 1));
    this.ranges = parts.ranges;
    this.mesh = new Mesh(geometry, createFindMaterial(shading, this.state));
    this.mesh.name = 'finds';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    castIn(this.mesh, [0], true);
    this.show(finds.all[0]);
  }

  private show(f: Find): void {
    if (this.shown === f) return;
    this.shown = f;
    const { start, count } = this.ranges[f.name];
    this.mesh.geometry.setDrawRange(start, count);
    this.mesh.position.set(f.x, f.y, f.z);
    this.sphere.center.set(f.x, f.y + 0.6, f.z);
    this.sphere.radius = f.r + 1.4;
  }

  update(camera: PerspectiveCamera, frustum: Frustum, dt: number): void {
    let near: Find | null = null, least = F.farthest;
    for (const f of this.finds.all) { const d = Math.hypot(f.x - camera.position.x, f.y - camera.position.y, f.z - camera.position.z); if (f.open > 0 && d < least) { near = f; least = d; } }
    const { mesh, state } = this;
    mesh.visible = near !== null;
    if (!near) return void touchField.clearing.value.setZ(0);
    this.show(near);
    mesh.visible = frustum.intersectsSphere(this.sphere);
    mesh.castShadow = least < F.shadow;
    state.open.value = near.open; state.stir.value = near.stir; state.age.value = near.age; state.turn.value = near.turn;
    // No grass grows there any more, and around it the blades lean outward.
    touchField.clearing.value.set(near.x, near.z, near.r * near.open);
    if (dt > 0 && least < CONFIG.floor.wide / 2 + 1) touchField.press(near.x, near.z, 0, 0, dt, near.r * 1.9 * near.open);
  }
}
