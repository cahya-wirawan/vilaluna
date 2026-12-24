import { BufferAttribute, DataTexture, FloatType, InstancedBufferGeometry, Mesh, NearestFilter, RGBAFormat, Sphere, Vector3, type Frustum, type PerspectiveCamera, type TextureNode } from 'three/webgpu';
import { textureLoad } from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createFishMaterial } from '../rendering/fishMaterial.ts';
import { reflectIn } from '../rendering/reflection.ts';
import type { Shoal } from './fish.ts';

const POINTS = 13, WIDTH = POINTS + 1;

/** Draws every fish in one call. The CPU writes the bent spines, the shader wraps the body around them. */
export class FishMesh {
  readonly mesh: Mesh;
  private readonly shoal: Shoal;
  private readonly data: Float32Array<ArrayBuffer>;
  private readonly texture: DataTexture;
  private readonly sphere = new Sphere(new Vector3(), 1.6);

  constructor(shoal: Shoal, shading: AnimalShading) {
    this.shoal = shoal;
    const n = shoal.all.length;
    this.data = new Float32Array(WIDTH * n * 4);
    this.texture = new DataTexture(this.data, WIDTH, n, RGBAFormat, FloatType);
    this.texture.name = 'fish';
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    this.mesh = new Mesh(fishGeometry(n), createFishMaterial(shading, textureLoad(this.texture) as unknown as TextureNode, POINTS));
    this.mesh.name = 'fish';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.receiveShadow = true;
    this.update(null, null);
  }

  update(camera: PerspectiveCamera | null, frustum: Frustum | null): void {
    let seen = !camera, airborne = false;
    this.shoal.all.forEach((f, i) => {
      const at = i * WIDTH * 4;
      f.spine(this.data, at, POINTS);
      this.data.set([f.level, f.hue, 0.75 + 0.25 * (f.length / CONFIG.wildlife.fish.length[1]), 0], at + POINTS * 4);
      this.sphere.center.set(f.x, f.y, f.z);
      if (camera && frustum && this.sphere.center.distanceTo(camera.position) < CONFIG.wildlife.fish.farthest && frustum.intersectsSphere(this.sphere)) seen = true;
      airborne ||= f.state !== 'swim';
    });
    this.mesh.visible = seen;
    reflectIn(this.mesh, airborne);
    this.texture.needsUpdate = true;
  }
}

/** Body, two crests like silk ribbons, and two small side fins. Unit: metres, for a fish of size 1. */
const fishGeometry = (count: number): InstancedBufferGeometry => {
  const SEGMENTS = 24, SIDES = 6, position: number[] = [], normal: number[] = [], fish: number[] = [], index: number[] = [];
  const add = (p: [number, number, number], n: [number, number, number], f: [number, number, number, number]) => { position.push(...p); normal.push(...n); fish.push(...f); return position.length / 3 - 1; };
  const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const S = Array.from({ length: SEGMENTS + 1 }, (_, i) => (i / SEGMENTS) ** 1.25);
  const thick = (s: number) => Math.sqrt(clamp(s / 0.075)) * (1 - 0.94 * smooth(0.12, 0.97, s));
  const base = position.length / 3;
  S.forEach((s, i) => { for (let k = 0; k <= SIDES; k++) {
    const a = (k / SIDES) * Math.PI * 2, t = thick(s), c = Math.cos(a), v = Math.sin(a);
    add([c * 0.021 * t + 0, v * 0.036 * t, 0], [c * 1.5, v, s < 0.06 ? -1.2 * (1 - s / 0.06) : 0.05], [s, 0, 0, Math.sign(c)]);
    if (i && k) { const q = base + i * (SIDES + 1) + k; index.push(q - SIDES - 2, q - 1, q - SIDES - 1, q - SIDES - 1, q - 1, q); }
  } });
  // Crests run from behind the head to past the tail, tallest near the end.
  for (const [way, from, tall] of [[1, 0.07, 1], [-1, 0.2, 0.8]] as const) {
    const first = position.length / 3, ROWS = 1;
    S.filter((s) => s >= from).forEach((s, i) => { for (let r = 0; r <= ROWS; r++) {
      const root = thick(s) * 0.033, t = (s - from) / (1 - from), h = tall * (0.014 + 0.05 * smooth(0, 0.16, t) + 0.045 * smooth(0.45, 0.95, t)) * (1 - 0.35 * smooth(0.94, 1, t)), o = r / ROWS;
      add([0, way * (root * 0.8 + h * o), 0.05 * o * o], [1, 0, 0], [s, o, 1, way]);
      if (i && r) { const q = first + i * (ROWS + 1) + r; index.push(q - ROWS - 2, q - ROWS - 1, q - 1, q - 1, q - ROWS - 1, q); }
    } });
  }
  for (const side of [-1, 1]) {
    const first = position.length / 3, FAN = 5;
    add([side * 0.016, -0.008, 0], [0.3 * side, 1, 0], [0.12, 0, 2, side]);
    for (let i = 0; i <= FAN; i++) { const a = 0.25 + (i / FAN) * 1.15, r = 0.085 + 0.03 * Math.sin((i / FAN) * Math.PI) + (i === FAN ? 0.05 : 0); add([side * (0.016 + Math.cos(a) * r), -0.012, Math.sin(a) * r], [0.3 * side, 1, 0], [0.12, 1, 2, side]); if (i) index.push(first, first + i, first + i + 1); }
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('aFish', new BufferAttribute(new Float32Array(fish), 4));
  g.setIndex(index);
  g.instanceCount = count;
  return g;
};
