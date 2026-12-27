import { BufferAttribute, DoubleSide, Group, InstancedBufferGeometry, Mesh, Vector2, Vector3, type Material, type Node, type PerspectiveCamera } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { createGrassMaterial, createMeadowMaterial, type Ring } from '../rendering/grassMaterials.ts';
import type { PlantShading } from '../rendering/plantMaterials.ts';

/** How wide a blade is at which height, from the ground up. It ends in a point. */
const BLADE = { 3: [[0, 0.5], [0.42, 1], [0.78, 0.68]], 2: [[0, 0.7], [0.55, 1]], 1: [[0, 1]] } as const;

const geometryOf = (attributes: Record<string, [data: number[], size: number]>, index: number[]): InstancedBufferGeometry => {
  const g = new InstancedBufferGeometry();
  for (const [name, [data, size]] of Object.entries(attributes)) g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
  g.setIndex(index);
  return g;
};

/** A tuft of blades that lean outward. `segments` 1 gives plain triangles. */
const tuft = (blades: number, segments: 1 | 2 | 3, width: number): InstancedBufferGeometry => {
  const blade: number[] = [], own: number[] = [], index: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a = b * 2.39996, w = width * (0.8 + 0.4 * ((b * 0.37) % 1)), tall = 1 - 0.38 * ((b * 0.61) % 1), base = blade.length / 4, foot = 0.06 + 0.2 * ((b * 0.73) % 1), number = (b * 0.618 + 0.2) % 1;
    BLADE[segments].forEach(([t, half], s) => {
      for (const side of [-1, 1]) { blade.push(side * w * half, t * tall, foot, a); own.push(side, number, 0); }
      if (s) index.push(base + s * 2 - 2, base + s * 2 - 1, base + s * 2, base + s * 2, base + s * 2 - 1, base + s * 2 + 1);
    });
    blade.push(0, tall, foot, a);
    own.push(0, number, 0);
    const top = blade.length / 4 - 1;
    index.push(top - 2, top - 1, top);
  }
  return geometryOf({ aBlade: [blade, 4], position: [own, 3], normal: [own.map(() => 1), 3] }, index);
};

/** Leaves around the ends of stalks, in units of their own size. */
class Bits {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly bit: number[] = [];
  private readonly surface: number[] = [];
  private readonly index: number[] = [];

  /** Corners as x, y, z and how far out they are in the leaf. Neighbours in the list form a fan of triangles. */
  leaf(corners: [number, number, number, number][], normal: [number, number, number], up: number, petal: number, own: number): void {
    const base = this.position.length / 3;
    for (const [i, [x, y, z, out]] of corners.entries()) {
      this.position.push(x, y, z); this.normal.push(...normal); this.bit.push(up, out, petal, own);
      // Clover corners: root, left, tip, right. Flowers: left, tip, right, root.
      const u = (petal ? [0, 0.5, 1, 0.5] : [0.5, 0, 0.5, 1])[i];
      this.surface.push(u, out);
    }
    for (let i = 2; i < corners.length; i++) this.index.push(base, base + i - 1, base + i);
  }

  /** From the ground to the end of the stalk. */
  stalk(width: number): void {
    const base = this.position.length / 3;
    for (const [x, up] of [[-width, 0], [width, 0], [0, 1]]) { this.position.push(x, 0, 0); this.normal.push(0, 1, 0); this.bit.push(up, 0.4, 0, 0); this.surface.push(x < 0 ? 0 : x > 0 ? 1 : 0.5, up); }
    this.index.push(base, base + 1, base + 2);
  }

  build(): InstancedBufferGeometry {
    return geometryOf({ position: [this.position, 3], normal: [this.normal, 3], aBit: [this.bit, 4], aSurface: [this.surface, 2] }, this.index);
  }
}

/** Two clover leaves of three rounded parts each, side by side at different heights. */
const clover = (): InstancedBufferGeometry => {
  const bits = new Bits();
  [[-0.75, 0.2, 1], [0.8, -0.35, 0.62]].forEach(([x, z, up], n) => {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + n * 0.9, at = (along: number, aside: number, high: number, out: number): [number, number, number, number] => [x + Math.cos(a) * along - Math.sin(a) * aside, high, z + Math.sin(a) * along + Math.cos(a) * aside, out];
      bits.leaf([at(0.04, 0, 0, 0), at(0.62, -0.5, 0.1, 0.7), at(1.05, 0, -0.06, 1), at(0.62, 0.5, 0.1, 0.7)], [Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2], up, 0, k / 3);
    }
  });
  return bits.build();
};

/** A small flower of blunt petals on a stalk. It looks a little to one side, so that it can be seen from far away. */
const blossom = (petals: number): InstancedBufferGeometry => {
  const bits = new Bits(), tilt = 0.62, c = Math.cos(tilt), s = Math.sin(tilt), lean = (x: number, y: number, z: number): [number, number, number] => [x, y * c - z * s, y * s + z * c];
  bits.stalk(0.09);
  for (let k = 0; k < petals; k++) {
    const a = (k / petals) * Math.PI * 2, wide = (Math.PI / petals) * 0.84, r = 0.86;
    bits.leaf([[...lean(Math.cos(a - wide) * r, 0.13, Math.sin(a - wide) * r), 0.86], [...lean(Math.cos(a), 0.2, Math.sin(a)), 1], [...lean(Math.cos(a + wide) * r, 0.13, Math.sin(a + wide) * r), 0.86], [...lean(0, 0, 0), 0]], lean(0, 1, 0), 1, 1, k / petals);
  }
  return bits.build();
};

/** Rings of small plants that follow the camera: curved blades close by, simpler and wider ones further out, clover, and flowers. */
export class Grass {
  readonly group = new Group();
  private readonly rings: { centre: Vector2; spacing: number; reach: number }[] = [];
  private readonly ahead = new Vector3();

  constructor(shading: PlantShading) {
    this.group.name = 'grass';
    const { rings, blade } = CONFIG.forest.grass, { clover: C, flowers: S } = CONFIG.forest.meadow, k = Math.min(1.25, quality.lodScale), shapes = [tuft(4, 3, blade), tuft(3, 2, blade), tuft(3, 1, blade)];
    rings.forEach((r, i) => this.addRing(shapes[i], i ? rings[i - 1].to * k * 0.92 : 0, r.to * k, r.spacing, i, (o) => createGrassMaterial(shading, { ...o, broad: r.broad })));
    this.addRing(clover(), 0, C.to * k, C.spacing, 5, (o) => createMeadowMaterial(shading, o, 'clover'));
    this.addRing(blossom(5), 0, S.to * k, S.spacing, 6, (o) => createMeadowMaterial(shading, o, 'flower'));
  }

  private addRing(geometry: InstancedBufferGeometry, from: number, to: number, spacing: number, seed: number, material: (o: Ring) => Material): void {
    // Centred ahead of the camera, so fewer plants are spent behind it. The square just holds what a wide picture can show.
    const reach = to * 0.5, side = Math.ceil((to * 1.5) / spacing), centre = new Vector2();
    geometry.instanceCount = side * side;
    const mesh = new Mesh(geometry, material({ side, spacing, from, to, seed, centre: uniform(centre) as unknown as Node<'vec2'> }));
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
