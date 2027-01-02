import { BufferAttribute, DoubleSide, Group, InstancedBufferGeometry, Mesh, Vector2, Vector3, type Material, type Node, type PerspectiveCamera } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { createGrassMaterial, createMeadowMaterial, type Ring } from '../rendering/grassMaterials.ts';
import type { PlantShading } from '../rendering/plantMaterials.ts';
import { season } from '../rendering/season.ts';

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
      const u = corners.length > 4 ? i / (corners.length - 1) : (petal ? [0, 0.5, 1, 0.5] : [0.5, 0, 0.5, 1])[i];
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

  /** A thicker stalk of three sides, pale like what it carries. The simple one runs out in a point. */
  stem(x: number, z: number, top: number, radius: number, fine: boolean): void {
    for (let k = 0; k < 3; k++) {
      const base = this.position.length / 3, a = (k / 3) * Math.PI * 2, b = ((k + 1) / 3) * Math.PI * 2, m = (a + b) / 2;
      for (const [t, up, r] of [[a, 0, 1], [b, 0, 1], [b, top, 0.7], [a, top, 0.7]]) { this.position.push(x + Math.cos(t) * radius * r, 0, z + Math.sin(t) * radius * r); this.normal.push(Math.cos(m), 0.3, Math.sin(m)); this.bit.push(up, 0.42, 1, k / 3); this.surface.push(0.5, up); }
      this.index.push(base, base + 1, base + 2);
      if (fine) this.index.push(base, base + 2, base + 3);
    }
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

type Corner = [number, number, number, number];
/** A leaf of a tall flower, from the stalk outward: `a` is its direction, `long` and `wide` its size, `rise` how steeply it stands. */
const blade = (a: number, long: number, wide: number, rise: number): Corner[] => {
  const at = (r: number, side: number, y: number, out: number): Corner => [Math.cos(a) * r - Math.sin(a) * side, y, Math.sin(a) * r + Math.cos(a) * side, out];
  return [at(0, 0, 0, 0), at(long * 0.5, -wide, long * rise * 0.7, 0.6), at(long, 0, long * rise * 0.55, 1), at(long * 0.5, wide, long * rise * 0.7, 0.6)];
};

/** A spire: small blossoms all around a tall stalk, large ones below and buds at its tip. */
const spire = (fine: boolean): InstancedBufferGeometry => {
  const bits = new Bits(), N = fine ? 24 : 7, full = fine ? 1 : 1.5;
  bits.stalk(0.09);
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1), a = k * 2.39996, s = full * (1.1 - 0.72 * t), w = 0.72, at = (b: number, r: number, y: number, out: number): Corner => [Math.cos(b) * r * s, y * s, Math.sin(b) * r * s, out];
    bits.leaf(fine ? [at(a - w, 0.78, 0.3, 0.72), at(a, 1.1, 0.72, 1), at(a + w, 0.78, 0.3, 0.72), at(a, 0.05, -0.42, 0)] : [at(a - w, 1, 0.75, 1), at(a + w, 1, 0.75, 1), at(a, 0.1, -0.6, 0)], [Math.cos(a) * 0.75, 0.6, Math.sin(a) * 0.75], 0.34 + 0.66 * t, 1, (k * 0.618) % 1);
  }
  for (let k = 0; k < (fine ? 5 : 1); k++) { const a = k * 2.5 + 0.6; bits.leaf(blade(a, 2.5, 0.42, 0.45), [Math.cos(a) * -0.3, 0.95, Math.sin(a) * -0.3], 0.05 + 0.045 * k, 0, k / 5); }
  return bits.build();
};

/** A lily with broad petals that bend outward, a smaller one beside it, and long leaves. They look to one side. */
const lily = (fine: boolean): InstancedBufferGeometry => {
  const bits = new Bits(), PETALS = 6;
  bits.stalk(0.07);
  for (const [x, z, up, size, tilt] of fine ? [[0, 0, 1, 1, 0.75], [1.15, -0.5, 0.74, 0.72, -0.5]] : [[0, 0, 1, 1.05, 0.7]]) {
    const c = Math.cos(tilt), s = Math.sin(tilt), put = (r: number, a: number, y: number, out: number): Corner => { const px = Math.cos(a) * r, pz = Math.sin(a) * r; return [x + px * size, (y * c - pz * s) * size, z + (y * s + pz * c) * size, out]; };
    for (let k = 0; k < PETALS; k++) {
      const a = (k / PETALS) * Math.PI * 2, w = (Math.PI / PETALS) * 0.98, high = k % 2 ? 0.06 : 0;
      bits.leaf(fine ? [put(0.02, a, 0, 0), put(0.5, a - w * 0.8, 0.34 + high, 0.5), put(0.88, a - w * 0.72, 0.36 + high, 0.85), put(1.1, a, 0.22 + high, 1), put(0.88, a + w * 0.72, 0.36 + high, 0.85), put(0.5, a + w * 0.8, 0.34 + high, 0.5)]
        : [put(0.86, a - w, 0.34, 0.86), put(1.08, a, 0.26, 1), put(0.86, a + w, 0.34, 0.86), put(0.02, a, 0, 0)], [-Math.cos(a) * 0.25, c, s - Math.sin(a) * 0.25], up, 1, k / PETALS);
    }
  }
  for (let k = 0; k < (fine ? 4 : 2); k++) { const a = k * 1.9 + 0.4; bits.leaf(blade(a, 2.1, 0.2, 0.75), [Math.cos(a) * -0.5, 0.85, Math.sin(a) * -0.5], 0.03 + 0.05 * k, 0, k / 4); }
  return bits.build();
};

/** Two mushrooms of different heights. Their stalks are petals to the shader as well, so they are as pale as the hats. From further away a few sides are enough. */
const caps = (fine: boolean): InstancedBufferGeometry => {
  const bits = new Bits(), SIDES = fine ? 8 : 6;
  for (const [x, z, up, size] of [[0, 0, 1, 1], [1.5, 0.7, 0.56, 0.62]]) {
    bits.stem(x, z, up, 0.2 * size, fine);
    for (let k = 0; k < SIDES; k++) {
      const corner = (i: number, r: number, y: number, out: number): [number, number, number, number] => { const a = (i / SIDES) * Math.PI * 2; return [x + Math.cos(a) * r * size, y * size, z + Math.sin(a) * r * size, out]; }, m = ((k + 0.5) / SIDES) * Math.PI * 2;
      if (!fine) { bits.leaf([[x, 0.62 * size, z, 0.5], corner(k, 1, 0.04, 0.95), corner(k + 1, 1, 0.04, 0.95)], [Math.cos(m) * 0.6, 0.8, Math.sin(m) * 0.6], up, 1, k / SIDES); continue; }
      // The dome, and its gills from below.
      bits.leaf([corner(k, 0.62, 0.42, 0.62), corner(k + 1, 0.62, 0.42, 0.62), corner(k + 1, 1, -0.02, 1), corner(k, 1, -0.02, 1)], [Math.cos(m) * 0.8, 0.6, Math.sin(m) * 0.8], up, 1, k / SIDES);
      bits.leaf([[x, 0.66 * size, z, 0.5], corner(k, 0.62, 0.42, 0.62), corner(k + 1, 0.62, 0.42, 0.62)], [Math.cos(m) * 0.3, 0.95, Math.sin(m) * 0.3], up, 1, k / SIDES);
      bits.leaf([[x, 0.12 * size, z, 0.9], corner(k, 1, -0.02, 1), corner(k + 1, 1, -0.02, 1)], [Math.cos(m) * 0.2, -1, Math.sin(m) * 0.2], up, 1, k / SIDES);
    }
  }
  return bits.build();
};

/** Rings of small plants that follow the camera: curved blades close by, simpler and wider ones further out, clover, flowers and mushrooms. */
export class Grass {
  readonly group = new Group();
  private readonly rings: { centre: Vector2; spacing: number; reach: number }[] = [];
  private readonly ahead = new Vector3();
  private readonly caps: readonly Mesh[];
  /** The flowers of the Windmoor. They grow nowhere else. */
  private readonly moor: readonly Mesh[];

  constructor(shading: PlantShading) {
    this.group.name = 'grass';
    const { rings, blade } = CONFIG.forest.grass, { clover: C, flowers: S, caps: M } = CONFIG.forest.meadow, k = Math.min(1.25, quality.lodScale), shapes = [tuft(4, 3, blade), tuft(3, 2, blade), tuft(3, 1, blade)];
    rings.forEach((r, i) => this.addRing(shapes[i], i ? rings[i - 1].to * k * 0.92 : 0, r.to * k, r.spacing, i, (o) => createGrassMaterial(shading, { ...o, broad: r.broad })));
    this.addRing(clover(), 0, C.to * k, C.spacing, 5, (o) => createMeadowMaterial(shading, o, 'clover'));
    this.addRing(blossom(5), 0, S.to * k, S.spacing, 6, (o) => createMeadowMaterial(shading, o, 'flower'));
    // The same mushrooms twice: those close by in full, and simpler ones beyond them.
    const twice = (shape: (fine: boolean) => InstancedBufferGeometry, { to, near, spacing }: { to: number; near: number; spacing: number }, seed: number, kind: 'cap' | 'spire' | 'lily') =>
      [[true, 0, near * k], [false, near * k, 1e4]].map(([fine, least, most]) => this.addRing(shape(fine as boolean), 0, fine ? near * k : to * k, spacing, seed, (o) => createMeadowMaterial(shading, { ...o, to: to * k, share: [least as number, most as number] }, kind)));
    this.caps = twice(caps, M, 8, 'cap');
    this.moor = [...twice(spire, CONFIG.forest.meadow.spires, 9, 'spire'), ...twice(lily, CONFIG.forest.meadow.lilies, 10, 'lily')];
  }

  private addRing(geometry: InstancedBufferGeometry, from: number, to: number, spacing: number, seed: number, material: (o: Ring) => Material): Mesh {
    // Centred ahead of the camera, so fewer plants are spent behind it. The square just holds what a wide picture can show.
    const reach = to * 0.5, side = Math.ceil((to * 1.5) / spacing), centre = new Vector2();
    geometry.instanceCount = side * side;
    const mesh = new Mesh(geometry, material({ side, spacing, from, to, seed, centre: uniform(centre) as unknown as Node<'vec2'> }));
    mesh.material.side = DoubleSide;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.rings.push({ centre, spacing, reach });
    this.group.add(mesh);
    return mesh;
  }

  update(camera: PerspectiveCamera): void {
    for (const c of this.caps) c.visible = season.caps.value > 0.02;
    const { x, y } = camera.position, high = x > 62 && y > 24;
    for (const m of this.moor) m.visible = high;
    camera.getWorldDirection(this.ahead).setY(0).normalize();
    for (const r of this.rings) r.centre.set(Math.round((camera.position.x + this.ahead.x * r.reach) / r.spacing), Math.round((camera.position.z + this.ahead.z * r.reach) / r.spacing));
  }
}
