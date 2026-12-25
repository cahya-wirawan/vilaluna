import type { Frustum, PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createTumblerMaterial } from '../rendering/tumblerMaterial.ts';
import { Crowd } from './crowd.ts';
import type { Tumbler } from './tumblers.ts';
import { tumblerGeometry } from './tumblerShape.ts';

export class TumblerMesh {
  readonly crowd: Crowd;
  private readonly animals: readonly Tumbler[];

  /** There is room for one more, which may come later. */
  constructor(animals: readonly Tumbler[], shading: AnimalShading) {
    this.animals = animals;
    const T = CONFIG.wildlife.tumblers, material = createTumblerMaterial(shading), near = T.lod * quality.lodScale, far = T.farthest * quality.lodScale, crowd = this.crowd = new Crowd('tumblers', animals.length + 1, [['iPlace', 4], ['iTurn', 4], ['iPose', 4], ['iLook', 4]]);
    crowd.add(tumblerGeometry(0), material, { shows: (s) => s.seen && s.distance < near });
    crowd.add(tumblerGeometry(1), material, { shows: (s) => s.seen && s.distance >= near && s.distance < far });
    crowd.add(tumblerGeometry(1), material, { use: 'shadow', cascades: [0], shows: (s) => s.distance < 24 });
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    const { rows, stride } = this.crowd;
    this.crowd.count = this.animals.length;
    this.animals.forEach((a, i) => {
      const k = i * stride, t = a.turn;
      rows[k] = a.x; rows[k + 1] = a.y; rows[k + 2] = a.z; rows[k + 3] = a.size;
      rows[k + 4] = t.x; rows[k + 5] = t.y; rows[k + 6] = t.z; rows[k + 7] = t.w;
      rows[k + 8] = a.curl; rows[k + 9] = a.stretch; rows[k + 10] = a.look.yaw; rows[k + 11] = a.look.nod;
      rows[k + 12] = a.lids; rows[k + 13] = a.fluff; rows[k + 14] = a.glow; rows[k + 15] = a.chance;
    });
    this.crowd.update(camera, frustum, null, (i, sphere) => { const a = this.animals[i]; sphere.center.set(a.x, a.y + 0.6 * a.size, a.z); sphere.radius = a.size * 1.1; });
  }
}
