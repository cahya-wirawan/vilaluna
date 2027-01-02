import type { Frustum, PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createCloudwingMaterial } from '../rendering/cloudwingMaterial.ts';
import type { Cloudwing } from './cloudwings.ts';
import { cloudwingGeometry } from './cloudwingShape.ts';
import { Crowd } from './crowd.ts';

export class CloudwingMesh {
  readonly crowd: Crowd;
  private readonly animals: readonly Cloudwing[];

  constructor(animals: readonly Cloudwing[], shading: AnimalShading) {
    this.animals = animals;
    const C = CONFIG.wildlife.cloudwings, material = createCloudwingMaterial(shading), near = C.lod * quality.lodScale, crowd = this.crowd = new Crowd('cloudwings', animals.length, [['iPlace', 4], ['iTurn', 4], ['iPose', 4], ['iLook', 4], ['iMore', 4]]);
    crowd.add(cloudwingGeometry(0), material, { shows: (s) => s.seen && s.distance < near });
    crowd.add(cloudwingGeometry(1), material, { shows: (s) => s.seen && s.distance >= near && s.distance < C.farthest });
    crowd.add(cloudwingGeometry(1), material, { use: 'shadow', cascades: [0, 1], shows: (s, i) => animals[i].landed && s.distance < 24 });
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    const { rows, stride } = this.crowd;
    this.animals.forEach((a, i) => {
      const t = a.turn;
      rows.set([a.x, a.y, a.z, a.size, t.x, t.y, t.z, t.w, a.phase, a.effort, a.spread.value, a.upright.value, a.look.yaw, a.look.nod, a.lids, a.glow, a.bend, a.bow.value, a.chance, a.brake.value], i * stride);
    });
    this.crowd.update(camera, frustum, null, (i, sphere) => { const a = this.animals[i]; sphere.center.set(a.x, a.y + 0.5 * a.size, a.z); sphere.radius = a.size * 2.1; });
  }
}
