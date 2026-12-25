import type { Frustum, PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createBloomtailMaterial } from '../rendering/bloomtailMaterial.ts';
import type { Bloomtail } from './bloomtail.ts';
import { bloomtailGeometry } from './bloomtailShape.ts';
import { Crowd } from './crowd.ts';

export class BloomtailMesh {
  readonly crowd: Crowd;
  private readonly animals: readonly Bloomtail[];

  constructor(animals: readonly Bloomtail[], shading: AnimalShading) {
    this.animals = animals;
    const B = CONFIG.wildlife.bloomtail, material = createBloomtailMaterial(shading), near = B.lod * quality.lodScale, far = B.farthest * quality.lodScale, here = (i: number) => this.animals[i].present, crowd = this.crowd = new Crowd('bloomtail', animals.length, [['iPlace', 4], ['iTurn', 4], ['iPose', 4], ['iLook', 4], ['iTail', 4]]);
    crowd.add(bloomtailGeometry(0), material, { shows: (s, i) => here(i) && s.seen && s.distance < near });
    crowd.add(bloomtailGeometry(1), material, { shows: (s, i) => here(i) && s.seen && s.distance >= near && s.distance < far });
    crowd.add(bloomtailGeometry(1), material, { use: 'shadow', cascades: [0], shows: (s, i) => here(i) && s.distance < 18 });
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    const { rows, stride } = this.crowd;
    this.animals.forEach((a, i) => {
      if (!a.present) return;
      const k = i * stride, t = a.turn;
      rows[k] = a.x; rows[k + 1] = a.y; rows[k + 2] = a.z; rows[k + 3] = a.size;
      rows[k + 4] = t.x; rows[k + 5] = t.y; rows[k + 6] = t.z; rows[k + 7] = t.w;
      rows[k + 8] = a.step; rows[k + 9] = a.gait; rows[k + 10] = a.rear.value; rows[k + 11] = a.curl.value;
      rows[k + 12] = a.look.yaw; rows[k + 13] = a.look.nod; rows[k + 14] = a.lids; rows[k + 15] = a.glow;
      rows[k + 16] = a.bloom.value; rows[k + 17] = a.swing.x; rows[k + 18] = a.swing.z; rows[k + 19] = a.chance;
    });
    this.crowd.update(camera, frustum, null, (i, sphere) => { const a = this.animals[i]; sphere.center.set(a.x, a.y + 0.5 * a.size, a.z); sphere.radius = a.size * 1.2; });
  }
}
