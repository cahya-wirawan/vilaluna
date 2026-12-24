import type { Frustum, PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createRayMaterial } from '../rendering/rayMaterial.ts';
import { Crowd } from './crowd.ts';
import type { Flyer } from './rays.ts';
import { rayGeometry } from './rayShape.ts';

export class RayMesh {
  readonly crowd: Crowd;
  private readonly animals: readonly Flyer[];

  constructor(animals: readonly Flyer[], shading: AnimalShading) {
    this.animals = animals;
    const R = CONFIG.wildlife.rays, material = createRayMaterial(shading), near = R.lod * quality.lodScale, crowd = this.crowd = new Crowd('rays', animals.length, [['iPlace', 4], ['iTurn', 4], ['iPose', 4], ['iLook', 4]]);
    const great = (i: number) => animals[i].span > R.span[1];
    crowd.add(rayGeometry(0), material, { shows: (s, i) => s.seen && !great(i) && s.distance < near });
    crowd.add(rayGeometry('great'), material, { shows: (s, i) => s.seen && great(i) && s.distance < near * 3 });
    crowd.add(rayGeometry(1), material, { shows: (s, i) => s.seen && s.distance >= near * (great(i) ? 3 : 1) && s.distance < R.farthest * (great(i) ? 2 : 1) });
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    const { rows, stride } = this.crowd;
    this.animals.forEach((a, i) => {
      const k = i * stride, t = a.turn;
      rows[k] = a.x; rows[k + 1] = a.y; rows[k + 2] = a.z; rows[k + 3] = a.span;
      rows[k + 4] = t.x; rows[k + 5] = t.y; rows[k + 6] = t.z; rows[k + 7] = t.w;
      rows[k + 8] = a.phase; rows[k + 9] = a.effort; rows[k + 10] = a.curve; rows[k + 11] = a.climb / Math.max(0.8, a.speed);
      rows[k + 12] = a.chance; rows[k + 13] = a.voice; rows[k + 14] = a.span > CONFIG.wildlife.rays.span[1] ? 1 : 0; rows[k + 15] = 0;
    });
    this.crowd.update(camera, frustum, null, (i, sphere) => { const a = this.animals[i]; sphere.center.set(a.x, a.y, a.z); sphere.radius = a.span * 1.5; });
  }
}
