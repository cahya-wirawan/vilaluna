// The world below the Lowfen: its rock, everything that grows and shines there, and what can be seen of it. The forest is not
// drawn while nobody could see it from down there, and most of the deep is not drawn while nobody is in the water.
import { Color, Group, Mesh, Sphere, Vector3, type Frustum, type UniformNode } from 'three/webgpu';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import { createGroundMaterial, type GroundShading } from '../rendering/groundMaterial.ts';
import type { Underwater } from '../rendering/underwater.ts';
import { worldTime } from '../rendering/worldTime.ts';
import { DeepMeshes } from '../wildlife/deepMeshes.ts';
import { Glints, type Swimmer } from '../wildlife/glints.ts';
import { Lanterns } from '../wildlife/lanterns.ts';
import { Moonwhale } from '../wildlife/moonwhale.ts';
import { SeaDream, type Dreamer } from '../wildlife/seaDream.ts';
import { deepColour, DeepAnswers } from './deepAnswers.ts';
import { bellHeart, type DeepPlan } from './deepPlan.ts';
import { DeepPlants } from './deepPlants.ts';
import { DEEP_LEVEL, inDeep } from './deepShape.ts';
import { collisionMesh } from './geometry.ts';
import type { CollisionMesh, Physics } from './physics.ts';

const D = CONFIG.deep, W = CONFIG.world.deep, SURFACE = (DEEP_LEVEL + W.seam) / 2;
type Place = { x: number; y: number; z: number };
/** Something that lights its surroundings. */
export interface Glow extends Place { colour: Color; level: number; reach: number; /** It lights the ground, but not the water around it. */ dull?: boolean }


export class Deep {
  readonly group = new Group();
  readonly plan: DeepPlan;
  readonly plants: DeepPlants;
  readonly glints = new Glints();
  readonly lanterns = new Lanterns();
  readonly whale = new Moonwhale();
  readonly answers: DeepAnswers;
  /** In one dream its animals swim through the canyon. */
  readonly sea = new SeaDream(this.glints, this.lanterns, this.whale);
  /** Everything that gives light, also what moves. */
  readonly glows: Glow[] = [];
  private readonly bells: Glow[];
  private readonly patch: Glow;
  private readonly soft: Glow[];
  private readonly whaleLight: Glow;
  private readonly animals: DeepMeshes;
  /** The camera is somewhere below the ponds. */
  inside = false;
  /** So far in that nothing of the world above can be seen. */
  hidden = false;
  /** How much the eyes have got used to the dark, 0..1. */
  adapted = 0;
  readonly water: Underwater;
  private readonly physics: Physics;
  /** The two mouths can be seen from the shore. Everything else only from the water. */
  private readonly mouths = new Group();
  private readonly rest = new Group();
  private readonly shells: Mesh[] = [];
  /** The ground of the wells, for someone above who looks down into them. */
  private readonly grounds = W.mouths.map((m) => new Sphere(new Vector3(m.x, m.to - 2, m.z), m.r));
  private readonly spheres = W.mouths.map((m) => new Sphere(new Vector3(m.x, SURFACE, m.z), m.r + m.lip + 1.6));
  private started = false;
  private look = 0;
  private sunny = 1;

  constructor(gltf: GLTF, plan: DeepPlan, ground: GroundShading, water: Underwater, clock: UniformNode<'float', number>, physics: Physics) {
    this.plan = plan;
    this.water = water;
    this.physics = physics;
    this.group.name = 'deep';
    const rock = createGroundMaterial(ground, 'deep', { water, naturalRock: true });
    gltf.scene.updateMatrixWorld(true);
    const parts: Mesh[] = [];
    gltf.scene.traverse((o) => { if ((o as Mesh).isMesh) parts.push(o as Mesh); });
    for (const mesh of parts) {
      const name = mesh.name.replace('_lod0', '');
      mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.name = `deep_${name}`;
      mesh.material = rock;
      mesh.receiveShadow = true;
      (W.mouths.some((m) => m.name === name) ? this.mouths : this.rest).add(mesh);
      mesh.updateMatrixWorld(true);
      mesh.matrixAutoUpdate = false;
      this.shells.push(mesh);
    }
    this.plants = new DeepPlants(plan, water, ground.noise, clock);
    this.rest.add(this.plants.group);
    this.answers = new DeepAnswers(plan, this.plants, this.glints, this.lanterns, this.whale);
    this.answers.onStir = (at) => this.plants.bubble(at, at.y + 2.2, 7, 0.25, 0.006);
    this.animals = new DeepMeshes(this.glints, this.lanterns, this.whale, water, ground.noise);
    this.group.add(this.mouths, this.rest, this.animals.group, this.plants.drifting);
    this.bells = plan.bells.slice(0, plan.voices).map((b) => ({ ...bellHeart(b), colour: deepColour(b[6] * 2.7), level: 0, reach: D.reach }));
    // Where a sunbeam meets the ground, the ground lights the walls.
    this.patch = { x: 0, y: 0, z: 0, colour: new Color(), level: 0, reach: 12, dull: true };
    const [first] = plan.roots, half = first[Math.floor(first.length / 2)];
    // In the passage some of the small ones light the way.
    for (const b of plan.bells.slice(plan.voices)) {
      const at = bellHeart(b);
      if (at.x > 1.4 && at.z > -106.5 && !this.glows.some((g) => Math.hypot(g.x - at.x, g.y - at.y, g.z - at.z) < 3.1)) this.glows.push({ ...at, colour: deepColour(b[6] * 2.7), level: 0.13, reach: 7 });
    }
    this.soft = this.lanterns.all.map((l) => ({ x: l.x, y: l.y, z: l.z, colour: deepColour(l.own * 3.9 + 0.1), level: 0, reach: D.reach * 0.8 }));
    this.whaleLight = { x: 0, y: 0, z: 0, colour: new Color(D.whale.light[0]), level: 0, reach: D.reach, dull: true };
    this.glows.push(...this.bells, ...this.soft, this.whaleLight, this.patch, { x: half[0], y: half[1], z: half[2], colour: new Color('#ffb870'), level: 0.3, reach: 9, dull: true });
  }

  /** Something else that stands down there. */
  add(mesh: Mesh): void {
    this.rest.add(mesh);
  }

  /** The rock, for walls that hold. */
  get rock(): CollisionMesh[] {
    return this.shells.map(collisionMesh);
  }

  /** The same animals in a dream. Nothing else of the deep is there. */
  dreamt(dt: number, who: Dreamer): void {
    this.inside = this.hidden = this.mouths.visible = this.rest.visible = false;
    this.group.visible = this.animals.group.visible = this.plants.drifting.visible = true;
    this.water.update();
    this.water.open.value = 1;
    this.sea.update(dt, who);
    this.animals.update();
    this.shine(who, [...this.soft, this.whaleLight]);
  }

  /** `eye`: the camera, also in photo mode. `under`: it is below the surface of a pool. `who`: the player, while they are in the deep. Must run before anything outside is updated. */
  update(eye: Place, frustum: Frustum, under: boolean, dt: number, who: Swimmer | null): void {
    const inside = under && inDeep(eye.x, eye.y, eye.z), off = W.mouths.map((m) => Math.hypot(eye.x - m.x, eye.z - m.z));
    this.inside = inside;
    this.mouths.visible = inside || Math.min(...off) < 48;
    this.rest.visible = inside || (under && Math.min(...off) < 14) || (!under && eye.y < DEEP_LEVEL + D.above.height && this.grounds.some((s, i) => off[i] < D.above.within && frustum.intersectsSphere(s)));
    this.animals.group.visible = this.rest.visible;
    this.plants.drifting.visible = under;
    this.group.visible = this.mouths.visible || under;
    this.hidden = inside && !this.spheres.some((s, i) => off[i] < 17 && frustum.intersectsSphere(s));

    const goal = inside ? Math.min(1, Math.max(0, (-15 - eye.y) / 6)) : 0;
    this.adapted += (goal - this.adapted) * (this.started ? 1 - Math.exp(-dt / D.adaptSeconds) : 1);
    this.water.update();
    if ((this.look -= dt) <= 0) { this.look = 0.5; if (this.group.visible) this.findSun(); }
    this.water.open.value += (this.sunny - this.water.open.value) * (this.started ? 1 - Math.exp(-dt / 1.5) : 1);
    this.started = true;
    if (this.rest.visible && dt > 0) {
      this.glints.update(dt, who);
      this.lanterns.update(dt, who);
      this.whale.update(dt, who);
      this.answers.update(dt, who);
      this.animals.update();
    }
    if (this.rest.visible) this.shine(eye, this.glows);
    else this.water.lamps.count.value = 0;
  }

  /** The lamps nearest to the eyes, for the shaders. */
  private shine(eye: Place, glows: readonly Glow[]): void {
    const { lamps, sun, slant, open } = this.water, [well] = W.mouths, floor = W.rooms[0].floor, depth = DEEP_LEVEL - floor, s = sun.value, now = worldTime.value;
    this.bells.forEach((b, i) => {
      const [, , , , , , own] = this.plan.bells[i], last = this.plants.states[i], since = now - last.x, sung = since < 0 ? 0 : Math.min(1, since / 0.1) * Math.exp(-since / D.bell.fade) * last.y;
      b.level = D.bell.rest * (0.7 + 0.3 * Math.sin(now * (((own * 7.7) % 1) * 0.17 + 0.2) + own * 40)) + sung * D.bell.sung;
    });
    const left = D.absorption.map((a) => Math.exp(-a * depth)), most = Math.max(s.r * left[0], s.g * left[1], s.b * left[2], 1e-4);
    Object.assign(this.patch, { x: well.x - slant.value.x * depth, y: floor + 0.7, z: well.z - slant.value.y * depth, level: most * 0.3 * open.value });
    this.patch.colour.setRGB((s.r * left[0]) / most, (s.g * left[1]) / most, (s.b * left[2]) / most);
    this.lanterns.all.forEach((l, i) => Object.assign(this.soft[i], { x: l.x, y: l.y - l.r * 0.3, z: l.z, level: D.lanterns.level * (0.75 + 0.45 * l.closed + 1.5 * l.flash) }));
    const { whale } = this;
    Object.assign(this.whaleLight, { x: whale.x, y: whale.y + 3, z: whale.z, level: 0.08 + 0.4 * whale.song.light });
    // There are more lights than lamps. The first one that gets none sets the distance where the others fade out, so none of them ever jumps.
    const near = glows.map((g) => ({ g, far: Math.hypot(g.x - eye.x, g.y - eye.y, g.z - eye.z) })).filter(({ g, far }) => far < D.fades[0] && g.level > 0.002).sort((a, b) => a.far - b.far), slots = lamps.places.length, none = near[slots]?.far ?? D.fades[0], all = none * (D.fades[1] / D.fades[0]);
    near.length = Math.min(near.length, slots);
    near.forEach(({ g, far }, i) => lamps.put(i, g, g.colour, g.level * Math.min(1, Math.max(0, (none - far) / (none - all))), g.reach, !g.dull));
    lamps.count.value = near.length;
  }

  /** Metres to the first animal along a look, or to the surface of a well, which is what the lens has to keep sharp there. */
  distance(from: Place, ahead: Place): number {
    let best = Infinity;
    const ball = (b: Place, r: number) => { const dx = b.x - from.x, dy = b.y - from.y, dz = b.z - from.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z, off = dx * dx + dy * dy + dz * dz - along * along; if (along > 0 && off < r * r) best = Math.min(best, Math.max(0.3, along - Math.sqrt(r * r - off))); };
    const drop = DEEP_LEVEL - from.y, l = drop * ahead.y > 1e-4 ? drop / ahead.y : Infinity, x = from.x + ahead.x * l, z = from.z + ahead.z * l;
    if (W.mouths.some((m) => Math.hypot(x - m.x, z - m.z) < m.r + m.lip + 1.2)) best = l;
    if (!this.inside) return best;
    for (const b of this.whale.balls()) ball(b, b.r);
    for (const l of this.lanterns.all) ball(l, l.r);
    return best;
  }

  /** Whether a cliff stands between the sun and the big well. */
  private findSun(): void {
    const [m] = W.mouths, to = this.water.lamp;
    let clear = 0;
    for (const [x, z] of [[0, 0], [2.2, 1], [-2.2, -1], [1, -2.2], [-1, 2.2]]) if (this.physics.distance({ x: m.x + x, y: DEEP_LEVEL + 0.4, z: m.z + z }, to, 260) === null) clear++;
    this.sunny = clear / 5;
  }
}
