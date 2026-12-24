import { BufferAttribute, DoubleSide, Group, InstancedBufferGeometry, Mesh, Vector2, Vector3, type PerspectiveCamera } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { createGrassMaterial, type PlantShading } from '../rendering/plantMaterials.ts';

/** Small sprouts shaped like the tree leaves: a thin stalk that opens into a fan. `segments` 1 gives plain triangles. */
const tuft = (blades: number, segments: number, width: number): InstancedBufferGeometry => {
  const g = new InstancedBufferGeometry(), blade: number[] = [], index: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a = b * 2.39996, w = width * (0.8 + 0.4 * ((b * 0.37) % 1)), tall = 1 - 0.38 * ((b * 0.61) % 1), base = blade.length / 4, foot = 0.06 + 0.2 * ((b * 0.73) % 1);
    for (let s = 0; s < segments; s++) {
      const t = segments === 1 ? 0 : [0, 0.6, 0.9][s], half = w * (segments === 1 ? 0.7 : [0.14, 0.62, 0.86][s]);
      blade.push(-half, t * tall, foot, a, half, t * tall, foot, a);
      if (s) index.push(base + s * 2 - 2, base + s * 2 - 1, base + s * 2, base + s * 2, base + s * 2 - 1, base + s * 2 + 1);
    }
    blade.push(0, tall, foot, a);
    const top = blade.length / 4 - 1;
    index.push(top - 2, top - 1, top);
  }
  g.setAttribute('aBlade', new BufferAttribute(new Float32Array(blade), 4));
  g.setAttribute('position', new BufferAttribute(new Float32Array((blade.length / 4) * 3), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array((blade.length / 4) * 3).fill(1), 3));
  g.setIndex(index);
  return g;
};

/** Two rings of tufts that follow the camera: curved blades close by, single triangles further out. */
export class Grass {
  readonly group = new Group();
  private readonly rings: { centre: Vector2; spacing: number; reach: number }[] = [];
  private readonly ahead = new Vector3();

  constructor(shading: PlantShading) {
    this.group.name = 'grass';
    const G = CONFIG.forest.grass, k = Math.min(1.25, quality.lodScale);
    const near = G.near * k, far = G.far * k;
    this.addRing(shading, tuft(3, 3, 0.029), 0, near, G.spacing[0]);
    this.addRing(shading, tuft(4, 1, 0.028), near * 0.86, far, G.spacing[1]);
  }

  private addRing(shading: PlantShading, geometry: InstancedBufferGeometry, from: number, to: number, spacing: number): void {
    // Centred ahead of the camera, so fewer tufts are spent behind it.
    const reach = to * 0.62, side = Math.ceil((reach * 2.6) / spacing), centre = new Vector2();
    geometry.instanceCount = side * side;
    const mesh = new Mesh(geometry, createGrassMaterial(shading, { side, spacing, from, to, centre: uniform(centre) as never }));
    mesh.material.side = DoubleSide;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.rings.push({ centre, spacing, reach });
    this.group.add(mesh);
  }

  update(camera: PerspectiveCamera): void {
    camera.getWorldDirection(this.ahead).setY(0).normalize();
    for (const r of this.rings) r.centre.set(Math.round((camera.position.x + this.ahead.x * r.reach) / r.spacing), Math.round((camera.position.z + this.ahead.z * r.reach) / r.spacing));
  }
}
