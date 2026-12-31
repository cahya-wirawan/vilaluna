// The great bud as one sees it, and the light that it throws on the grass and on those who sleep around it.
import { BufferAttribute, BufferGeometry, Color, Mesh, Sphere, Vector3, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createBudMaterial, createBudState } from '../rendering/budMaterial.ts';
import { castIn } from '../rendering/sun.ts';
import type { Cradle } from '../wildlife/cradle.ts';
import { shapeBud } from './budShape.ts';

const B = CONFIG.bud, L = B.light;

export class BudMesh {
  readonly mesh: Mesh;
  /** What it gives to its surroundings at the moment. */
  readonly shine = { at: new Vector3(), colour: new Color(), strength: 0, reach: L.reach };
  private readonly cradle: Cradle;
  private readonly state = createBudState();
  private readonly sphere = new Sphere(new Vector3(), 2.6);
  private faded = 0;

  constructor(cradle: Cradle, shading: AnimalShading) {
    const { position, part, index } = shapeBud(), g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(position.length).fill(1), 3));
    g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 4));
    g.setIndex(index);
    this.cradle = cradle;
    this.mesh = new Mesh(g, createBudMaterial(shading, this.state));
    this.mesh.name = 'great bud';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    castIn(this.mesh, [0], true);
  }

  /** `night`: 0 by day, 1 at night. */
  update(camera: PerspectiveCamera, frustum: Frustum, night: number, dt: number): void {
    const { cradle, state, mesh, shine } = this, { at, size, open, ripe, stir, beat } = cradle, away = camera.position.distanceTo(this.sphere.center.set(at.x, at.y + 1, at.z));
    this.faded = cradle.state === 'flower' ? Math.min(1, this.faded + dt / B.fades) : 0;
    if (!cradle.fresh) this.faded = cradle.state === 'flower' ? 1 : 0;
    state.open.value = open;
    state.beat.value = beat;
    state.stir.value = stir;
    state.faded.value = this.faded;
    state.glow.value = 0.35 + 0.65 * ripe;
    state.tone.value.set(cradle.colour);
    const bright = size > 0 ? (L.least + (1 - L.least) * beat + stir * 0.6) * (0.25 + 0.75 * ripe) * (1 - open * 0.8) * (1 - this.faded) * night : 0;
    shine.at.set(at.x, at.y + 0.75 * size, at.z);
    shine.colour.copy(state.tone.value);
    shine.strength = away < B.farthest * 0.6 ? L.strength * bright : 0;
    mesh.visible = size > 0 && away < B.farthest && frustum.intersectsSphere(this.sphere);
    if (!mesh.visible) return;
    mesh.position.set(at.x, at.y - 0.03, at.z);
    mesh.scale.setScalar(size);
    mesh.castShadow = away < B.shadow;
  }
}
