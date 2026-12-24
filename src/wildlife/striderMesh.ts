import { Vector4, type Frustum, type PerspectiveCamera } from 'three/webgpu';

import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createStriderMaterial } from '../rendering/striderMaterial.ts';
import { Crowd } from './crowd.ts';
import type { Strider } from './strider.ts';
import { ROWS } from './striderBody.ts';
import { striderGeometry } from './striderShape.ts';
import { sharedArray } from '../rendering/shared.ts';

/** Draws all reedstriders in one call, or in two when they stand at different distances. */
export class StriderMesh {
  readonly crowd: Crowd;
  private readonly rows: Vector4[];
  private readonly animals: readonly Strider[];
  /** Level of detail for those that are not close by: 1, or 2 when all of them are far away. */
  private rest = 1;

  constructor(animals: readonly Strider[], shading: AnimalShading) {
    this.animals = animals;
    this.rows = Array.from({ length: ROWS * animals.length }, () => new Vector4());
    const material = createStriderMaterial(shading, sharedArray(this.rows, 'vec4') as never), near = CONFIG.wildlife.striders.lod[0] * quality.lodScale, crowd = this.crowd = new Crowd('striders', animals.length, [['iWho', 1]]);
    crowd.add(striderGeometry(0), material, { shows: (s) => s.seen && s.distance < near });
    crowd.add(striderGeometry(1), material, { shows: (s) => s.seen && s.distance >= near && this.rest === 1 });
    crowd.add(striderGeometry(2), material, { shows: (s) => s.seen && s.distance >= near && this.rest === 2 });
    crowd.add(striderGeometry(1), material, { use: 'shadow', cascades: [0], shows: (s) => s.distance < 30 });
    crowd.add(striderGeometry(2), material, { use: 'shadow', cascades: [1, 2], shows: (s) => s.distance < quality.shadowDistance });
    if (quality.reflection > 0) crowd.add(striderGeometry(1), material, { use: 'mirror', shows: (s) => s.mirrored });
    animals.forEach((_, i) => { crowd.rows[i] = i; });
  }

  update(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null): void {
    const [near, far] = CONFIG.wildlife.striders.lod.map((d) => d * quality.lodScale);
    let next = Infinity;
    this.animals.forEach((a, i) => {
      a.pose.write(this.rows, i * ROWS, a.stance, i);
      const d = Math.hypot(a.x - camera.position.x, a.y + 1.8 - camera.position.y, a.z - camera.position.z);
      if (d >= near) next = Math.min(next, d);
    });
    this.rest = next < far ? 1 : 2;
    this.crowd.update(camera, frustum, mirror, (i, sphere) => { const a = this.animals[i]; sphere.center.set(a.x, a.y + 1.8 * a.size, a.z); sphere.radius = 2.3 * a.size; });
  }
}
