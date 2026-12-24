import { Group, Vector3, type Frustum, type Material, type Mesh, type PerspectiveCamera } from 'three/webgpu';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { addRock, rockMatrix } from './colliders.ts';
import { plainGeometry } from './geometry.ts';
import { InstancedLod, type Instance } from './instancedLod.ts';
import type { Physics } from './physics.ts';

/** Row layout written by tools/bake-terrain.ts. */
type RockRow = [x: number, y: number, z: number, size: number, squash: number, yaw: number, pitch: number, roll: number, kind: number, sky: number];

export class Rocks {
  readonly group = new Group();
  private readonly fields: InstancedLod[] = [];

  constructor(gltf: GLTF, rows: RockRow[], material: Material, physics: Physics) {
    this.group.name = 'rocks';
    gltf.scene.updateMatrixWorld(true);
    for (let kind = 0; kind < 4; kind++) {
      const lods = [0, 1, 2].map((l) => plainGeometry(gltf.scene.getObjectByName(`rock_${kind}_lod${l}`) as Mesh));
      const hull = lods[2].getAttribute('position').array as Float32Array;
      const instances = rows.filter((r) => r[8] === kind).map((r): Instance => {
        addRock(physics, r, hull);
        return { matrix: rockMatrix(r), centre: new Vector3(r[0], r[1], r[2]), radius: r[3], sky: r[9] };
      });
      const field = new InstancedLod(lods, material, instances, CONFIG.lod.rocks.map((d) => d * quality.lodScale), CONFIG.lod.rockCull * quality.lodScale, 2);
      this.fields.push(field);
      this.group.add(field.group);
    }
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    for (const f of this.fields) f.update(camera, frustum);
  }
}

export type { RockRow };
