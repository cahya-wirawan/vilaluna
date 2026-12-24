import {
  DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Sphere, Vector3,
  type BufferGeometry, type Material, type PerspectiveCamera,
} from 'three/webgpu';

import { reflectIn } from '../rendering/reflection.ts';
import { castIn } from '../rendering/sun.ts';

export interface Instance { matrix: Matrix4; centre: Vector3; radius: number; sky: number }

/**
 * Many copies of one shape, with per-copy culling and level of detail. Built for boulders now and
 * for foliage in step 2. Each level is a single draw call, holding only the copies that need it.
 */
export class InstancedLod {
  readonly group = new Group();
  private readonly instances: Instance[];
  private readonly levels: { mesh: InstancedMesh; sky: InstancedBufferAttribute; count: number }[];
  private readonly distances: number[];
  private readonly cull: number;
  private readonly sphere = new Sphere();

  /** `distances`: where each level hands over to the next. `cull`: hide beyond this, scaled by size. */
  constructor(lods: BufferGeometry[], material: Material, instances: Instance[], distances: number[], cull: number, shadowLevels: number) {
    this.instances = instances;
    this.distances = distances;
    this.cull = cull;
    this.levels = lods.map((geometry, i) => {
      const sky = new InstancedBufferAttribute(new Float32Array(instances.length), 1).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
      geometry.setAttribute('aSky', sky);
      const mesh = new InstancedMesh(geometry, material, instances.length);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      if (i < shadowLevels) castIn(mesh, i === 0 ? [0] : [0, 1], true);
      mesh.receiveShadow = true;
      reflectIn(mesh);
      this.group.add(mesh);
      return { mesh, sky, count: 0 };
    });
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    for (const l of this.levels) l.count = 0;
    for (const it of this.instances) {
      const d = camera.position.distanceTo(it.centre);
      if (d > this.cull * Math.min(1, it.radius * 0.9 + 0.25)) continue;
      this.sphere.center.copy(it.centre);
      // Copies just outside the view may still cast a shadow into it.
      this.sphere.radius = it.radius * 2.5 + 1;
      if (!frustum.intersectsSphere(this.sphere)) continue;
      const seen = d / Math.max(0.35, it.radius);
      let level = this.distances.findIndex((v) => seen < v);
      if (level < 0) level = this.levels.length - 1;
      const l = this.levels[level];
      it.matrix.toArray(l.mesh.instanceMatrix.array, l.count * 16);
      l.sky.array[l.count] = it.sky;
      l.count++;
    }
    for (const { mesh, sky, count } of this.levels) {
      mesh.visible = count > 0;
      mesh.count = count;
      if (count === 0) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, count * 16);
      mesh.instanceMatrix.needsUpdate = true;
      sky.clearUpdateRanges();
      sky.addUpdateRange(0, count);
      sky.needsUpdate = true;
    }
  }
}
