import type { Frustum, PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createSnailMaterial } from '../rendering/snailMaterial.ts';
import { Crowd } from './crowd.ts';
import type { Snail } from './snails.ts';
import { snailGeometry } from './snailShape.ts';

export class SnailMesh {
  readonly crowd: Crowd;
  private readonly animals: readonly Snail[];

  /** There is room for one more, which may come later, and for those that the rain brings. */
  constructor(animals: readonly Snail[], shading: AnimalShading) {
    this.animals = animals;
    const S = CONFIG.wildlife.snails, material = createSnailMaterial(shading), near = S.lod * quality.lodScale, far = S.farthest * quality.lodScale, crowd = this.crowd = new Crowd('snails', animals.length + 1 + S.rain.count, [['iPlace', 4], ['iTurn', 4], ['iPose', 4], ['iLook', 4]]);
    crowd.add(snailGeometry(0), material, { shows: (s) => s.seen && s.distance < near });
    crowd.add(snailGeometry(1), material, { shows: (s) => s.seen && s.distance >= near && s.distance < far });
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    const { rows, stride } = this.crowd;
    this.crowd.count = this.animals.length;
    this.animals.forEach((a, i) => {
      const k = i * stride, t = a.turn;
      rows[k] = a.x; rows[k + 1] = a.y; rows[k + 2] = a.z; rows[k + 3] = a.size;
      rows[k + 4] = t.x; rows[k + 5] = t.y; rows[k + 6] = t.z; rows[k + 7] = t.w;
      rows[k + 8] = a.tuck.value; rows[k + 9] = a.way; rows[k + 10] = a.look.x; rows[k + 11] = a.look.z;
      rows[k + 12] = a.chance; rows[k + 13] = a.glow; rows[k + 14] = a.hue; rows[k + 15] = 0;
    });
    this.crowd.update(camera, frustum, null, (i, sphere) => { const a = this.animals[i]; sphere.center.set(a.x, a.y + 0.1, a.z); sphere.radius = a.size; });
  }
}
