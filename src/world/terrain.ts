import { Box3, Group, Mesh, type Frustum, type Material, type Vector3 } from 'three/webgpu';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { reflectIn } from '../rendering/reflection.ts';
import { castIn } from '../rendering/sun.ts';
import { collisionMesh } from './geometry.ts';
import type { Physics } from './physics.ts';

interface Chunk { lods: Mesh[]; box: Box3; block: number; current: number }

/** The land: near chunks with three levels of detail, blocks of chunks for the distance, then the walls and distant mesas. */
export class Terrain {
  readonly group = new Group();
  private readonly chunks = new Map<number, Chunk>();
  private readonly blocks = new Map<number, Mesh>();
  private readonly images: { mesh: Mesh; box: Box3 }[] = [];

  constructor(gltf: GLTF, material: Material, physics: Physics) {
    this.group.name = 'terrain';
    const meshes: Mesh[] = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); });
    for (const mesh of meshes) {
      const [, part, id, block, lod] = /^(terrain|block|shade|middle|wall|far)_(\d+)(?:_of(\d+))?_lod(\d)$/.exec(mesh.name) ?? [];
      if (!part) continue;
      mesh.material = material;
      mesh.receiveShadow = part !== 'far';
      mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
      this.group.add(mesh);
      mesh.updateMatrixWorld(true);
      mesh.matrixAutoUpdate = false;
      // Shadow-only meshes. The near cascade uses whichever terrain level is on screen.
      if (part === 'shade') castIn(mesh, quality.plainLand ? (lod === '2' ? [1] : []) : [Number(lod)], false);
      if (part === 'wall') castIn(mesh, [0, 1, 2], false);
      // Pools mirror the walls too, in a simpler version. With the lightest preset, that is the one to be seen.
      if (part === 'middle' && (lod === '1') !== quality.plainLand) mesh.layers.disableAll();
      if (quality.reflection > 0 && (part === 'far' || (part === 'middle' && lod === '1'))) this.images.push({ mesh, box: new Box3().setFromObject(mesh) });
      if (part === 'terrain' || part === 'block') castIn(mesh, [0], true);
      if (part === 'block') {
        this.blocks.set(Number(id), mesh);
        if (quality.reflection > 0) {
          // Pools mirror the simplest version, whichever one is on screen.
          const image = new Mesh(mesh.geometry, material);
          image.name = `mirror_${id}`;
          image.receiveShadow = true;
          image.matrix.copy(mesh.matrix);
          image.matrixAutoUpdate = false;
          image.layers.disableAll();
          this.group.add(image);
          this.images.push({ mesh: image, box: new Box3().setFromObject(mesh) });
        }
      }
      if (part !== 'terrain') continue;
      const chunk = this.chunks.get(Number(id)) ?? { lods: [], box: new Box3(), block: Number(block), current: -1 };
      chunk.lods[Number(lod)] = mesh;
      this.chunks.set(Number(id), chunk);
      if (lod === '0') {
        chunk.box.setFromObject(mesh);
        physics.addTerrain(collisionMesh(mesh));
      }
    }
  }

  update(camera: Vector3, mirror: Frustum | null): void {
    for (const { mesh, box } of this.images) reflectIn(mesh, mirror !== null && mirror.intersectsBox(box));
    const [near, far] = CONFIG.lod.terrain, k = quality.lodScale, close = new Set<number>();
    for (const c of this.chunks.values()) {
      const d = c.box.distanceToPoint(camera);
      // A little slack stops chunks flickering between levels at a boundary.
      const slack = c.current < 0 ? 0 : 1;
      let lod = d < near * k ? 0 : d < far * k ? 1 : 2;
      if (c.current >= 0 && lod !== c.current) {
        const limit = [near, far][Math.min(lod, c.current)] * k;
        if (Math.abs(d - limit) < slack) lod = c.current;
      }
      c.current = lod;
      if (lod < 2) close.add(c.block);
    }
    // A block stands in for its chunks once all of them are far away.
    for (const c of this.chunks.values()) c.lods.forEach((m, i) => { m.visible = i === c.current && close.has(c.block); });
    for (const [id, mesh] of this.blocks) mesh.visible = !close.has(id);
  }
}
