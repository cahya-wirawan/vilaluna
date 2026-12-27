// What waits on the floating rocks as one sees it: one mesh for each, and at night a light above it that can be seen from all over the canyon.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, Sphere, Vector3, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { Glows } from '../rendering/glows.ts';
import { createSkyMaterial, createSkyState } from '../rendering/skyMaterials.ts';
import { castIn } from '../rendering/sun.ts';
import { smooth } from '../wildlife/sculpt.ts';
import { DREAM_LINES, DREAMS, shapeSkyRocks } from './skyShapes.ts';
import type { SkyRocks, SkySecret } from './skyRocks.ts';

const R = CONFIG.skyRocks, L = R.lights;
interface Shown { secret: SkySecret; mesh: Mesh; core: number; count: number; start: number; sphere: Sphere; own: Color }

export class SkyMesh {
  readonly group = new Group();
  /** Their lights. They are not hidden together with the rest, for they can be seen from the land. */
  readonly far: Glows;
  private readonly rocks: SkyRocks;
  private readonly state = createSkyState();
  private readonly shown: Shown[];
  private readonly pale = new Color('#d6e6ff');
  private readonly spot = { x: 0, y: 0, z: 0 };
  private dream = -1;

  constructor(rocks: SkyRocks, shading: AnimalShading) {
    this.rocks = rocks;
    this.group.name = 'sky rocks';
    this.far = new Glows('sky_lights', rocks.all.length, false, shading.atmosphere);
    const parts = shapeSkyRocks(rocks.all), data = { position: new BufferAttribute(new Float32Array(parts.position), 3), normal: new BufferAttribute(new Float32Array(parts.normal), 3), aPart: new BufferAttribute(new Float32Array(parts.part), 4), aMore: new BufferAttribute(new Float32Array(parts.more), 4), aBase: new BufferAttribute(new Float32Array(parts.base), 4) }, index = new BufferAttribute(new Uint32Array(parts.index), 1), material = createSkyMaterial(shading, this.state);
    this.shown = rocks.all.map((secret) => {
      const g = new BufferGeometry(), { start, core, count } = parts.ranges[secret.name], mesh = new Mesh(g, material), high = secret.name === 'sleepers' ? 2.2 : secret.name === 'vent' ? 4 : 1.4;
      for (const [name, a] of Object.entries(data)) g.setAttribute(name, a);
      g.setIndex(index);
      g.setDrawRange(start, count);
      mesh.name = `sky ${secret.name}`;
      mesh.position.set(secret.x, secret.y, secret.z);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.receiveShadow = true;
      castIn(mesh, [0], true);
      this.group.add(mesh);
      return { secret, mesh, start, core, count, sphere: new Sphere(new Vector3(secret.x, secret.y + high, secret.z), high + secret.r + 0.8), own: new Color(R.own[secret.name]) };
    });
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    const { state, rocks } = this, eye = camera.position, k = quality.lodScale;
    rocks.all.forEach((s, i) => { state.rocks.values[i].set(s.stir, s.age, s.turn, s.name === 'vent' ? rocks.puff : s.name === 'seat' ? rocks.sea : 0); });
    const harp = rocks.of('harp').parts, cups = rocks.of('cups').parts, pool = rocks.of('pool').parts, n = R.cups.count;
    state.strings.values.forEach((v, i) => v.setX(harp[i]));
    state.cups.values.forEach((v, i) => v.set(i < n ? cups[i] : 0, i < n ? cups[n + i] : 1, 0, 0));
    state.rings.values.forEach((v, i) => v.set(pool[1 + i * 3], pool[2 + i * 3], pool[3 + i * 3], 0));
    if (this.dream !== pool[0]) {
      this.dream = pool[0];
      const lines = DREAMS[this.dream % DREAMS.length];
      for (let i = 0; i < DREAM_LINES; i++) state.dream.values[i].set(...(lines[i] ?? [0, 0, 0, 0]));
      state.lines.value = lines.length;
    }
    for (const { secret: s, mesh, start, core, count, sphere } of this.shown) {
      const d = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z), flat = Math.hypot(s.x - eye.x, s.z - eye.z);
      // From below, the rock itself is in the way.
      mesh.visible = d < R.farthest * k && s.y - eye.y < flat * 0.32 + 1.5 && frustum.intersectsSphere(sphere);
      if (!mesh.visible) continue;
      mesh.geometry.setDrawRange(start, d < R.detail * k ? count : core);
      mesh.castShadow = d < R.shadow;
    }
  }

  /** `clear`: nothing is in the way of their light, neither mist nor rain. */
  shine(camera: PerspectiveCamera, night: number, clear: number): void {
    const { far, rocks, spot } = this, eye = camera.position;
    far.begin();
    if (night > 0.02) for (const { secret: s, own } of this.shown) {
      const d = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z), known = rocks.known.has(s.name), bright = rocks.light(s, night);
      spot.x = s.x; spot.y = s.y + L.above; spot.z = s.z;
      far.add(spot, smooth(L.near[0], L.near[1], d) * Math.min(1, bright) * (0.25 + 0.75 * clear), L.size[known ? 1 : 0], 1, Math.max(0.6, bright), known ? own : this.pale);
    }
    far.end();
  }
}
