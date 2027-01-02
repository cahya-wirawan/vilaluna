import { Group, type DataTexture, type Frustum, type PerspectiveCamera, type WebGPURenderer } from 'three/webgpu';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { bridgeFoot, obstaclesOf } from '../world/colliders.ts';
import type { ForestPlan } from '../world/forestPlan.ts';
import type { GardenPlan } from '../world/garden.ts';
import type { GardenMap } from '../rendering/gardenMap.ts';
import type { Land } from '../world/land.ts';
import { random } from '../world/noise.ts';
import type { Standing } from '../world/guests.ts';
import type { RockRow } from '../world/rocks.ts';
import type { SkySpot } from '../world/skyPlan.ts';
import { roaming } from '../world/terrainShape.ts';
import { Calm, type Visitor } from './calm.ts';
import { Company, type Storey } from './company.ts';
import { Shoal } from './fish.ts';
import { FishMesh } from './fishMesh.ts';
import { FLANK, TRUNK, type Grazer } from './grazer.ts';
import type { GreatRay } from './greatRay.ts';
import { GrazerMesh } from './grazerMesh.ts';
import { Herd } from './grazers.ts';
import { Moths, type Haunt } from './moths.ts';
import { Newcomers, type Touchable } from './newcomers.ts';
import { EVERYWHERE, ON_FOOT, Paths, type Obstacle } from './paths.ts';
import type { WaterLevel } from './range.ts';
import { Treetop } from './treetop.ts';
import { Migrants } from './migrants.ts';
import type { YoungGrazer } from './youngGrazer.ts';
import { crownsOf, rootsOf, trunksOf } from './bark.ts';
import { bushesOf, canopiesOf, type Canopy } from './beds.ts';
import { Cloudwings } from './cloudwings.ts';
import { CloudwingMesh } from './cloudwingMesh.ts';
import { Cradle } from './cradle.ts';
import { NoseMoth, type Sky } from './daily.ts';

/** What the animals need to know about the player each frame. */
export type Presence = Omit<Visitor, 'calm' | 'alarm'>;

/** Every animal in the canyon. */
export class Wildlife {
  readonly group = new Group();
  readonly herd: Herd;
  /** The great bud in which somebody small grows, once the young grazer is grown. */
  readonly cradle: Cradle;
  readonly moths: Moths;
  readonly shoal: Shoal;
  readonly newcomers: Newcomers;
  /** Those in the crown of the great fan tree. */
  readonly treetop: Treetop;
  /** Those who come for one season only. */
  readonly migrants: Migrants;
  /** Those who live in the wind over the sea of clouds. */
  readonly cloudwings: Cloudwings;
  private readonly cloudwingMesh: CloudwingMesh;
  /** Those who live where the player has planted something. */
  readonly company: Company;
  readonly calm = new Calm();
  readonly visitor: Visitor = { x: 0, y: 0, z: 0, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' };
  /** The same for animals that live on the land. While the player is up in the garden, there is nobody near them. */
  private readonly passer: Visitor = { ...this.visitor };
  /** And the same for those who live up there. */
  private readonly above: Visitor = { ...this.visitor };
  private readonly grazers: GrazerMesh;
  private readonly fish: FishMesh;
  private readonly paths: Paths[];
  private readonly land: Land;
  private readonly obstacles: Obstacle[];
  private footpaths: Paths | null = null;
  /** Trees that the player has planted, for those who like to sleep under them. */
  private readonly planted = new Map<object, Canopy>();
  private readonly canopies: Canopy[];
  private thunder = 0;
  readonly noseMoth = new NoseMoth(random(CONFIG.world.seed + 37));
  /** A light beside somebody who sits still. One of the moths comes to it, and `visited` says that it is there. */
  lure: { x: number; y: number; z: number } | null = null;
  visited = false;
  private lured = -1;

  constructor(gltf: GLTF, land: Land, plan: ForestPlan, rocks: RockRow[], field: DataTexture, shading: AnimalShading & { garden: GardenMap }, level: WaterLevel, forest: GLTF, garden: GardenPlan, stones: { x: number; z: number; r: number }[], lodging: { aloft: Storey; plants: () => readonly Standing[] }, tree: { foot: { x: number; y: number; z: number }; floor: (at: { x: number; y: number; z: number }) => number; nest: SkySpot }) {
    this.group.name = 'wildlife';
    const obstacles = [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, (x, z) => land.height(x, z)), ...stones];
    this.land = land;
    this.obstacles = obstacles;
    this.paths = [new Paths(land, obstacles), new Paths(land, obstacles, EVERYWHERE)];
    this.canopies = canopiesOf(plan);
    const { heroTree } = CONFIG.world, great = this.canopies.find((t) => Math.hypot(t.x - heroTree.x, t.z - heroTree.z) < 0.5);
    if (great) great.roots = rootsOf(plan, forest, land);
    this.herd = new Herd(land, this.paths[0], this.paths[1], { trees: this.canopies, bushes: bushesOf(plan), level });
    this.cradle = new Cradle(this.herd, [this.paths[0], this.paths[1]], (x, z) => land.height(x, z));
    this.shoal = new Shoal(land, obstacles);
    this.fish = new FishMesh(this.shoal, shading);
    this.grazers = new GrazerMesh(gltf, shading, this.herd.cast);
    this.moths = new Moths(land, garden, haunts(land, plan, garden), field, shading);
    this.newcomers = new Newcomers({ land, level, obstacles, trunks: (home, most) => trunksOf(plan, forest, home, most), crowns: crownsOf(plan), breeze: shading.wind }, shading);
    this.company = new Company({ newcomers: this.newcomers, moths: this.moths, breeze: shading.wind, land: { ground: land, level, obstacles }, ...lodging }, shading);
    this.treetop = new Treetop(tree.foot, tree.floor, tree.nest, shading);
    this.migrants = new Migrants({ land, level, plan, obstacles, crowns: crownsOf(plan), breeze: shading.wind }, shading);
    this.cloudwings = new Cloudwings({ height: (x, z) => land.height(x, z), bodies: obstacles.filter((o) => o.x > 150) });
    this.cloudwings.gust = (x, z) => shading.wind.gustAt(x, z);
    this.cloudwingMesh = new CloudwingMesh(this.cloudwings.all, shading);
    this.group.add(this.cloudwingMesh.crowd.group, this.treetop.group, this.migrants.group, this.grazers.group, this.moths.mesh, this.fish.mesh, this.newcomers.group, this.company.group);
  }

  update(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null, presence: Presence, night: number, dt: number, wet = 0, sky: Sky | null = null, storm = 0): void {
    const v = Object.assign(this.visitor, presence);
    this.calm.update(dt, v.speed, v.sitting);
    v.calm = this.calm.value;
    v.alarm = this.calm.alarm;
    const passer = Object.assign(this.passer, v);
    const far = { z: v.z + 500, calm: 0, alarm: 0, speed: 0, sitting: false }, above = Object.assign(this.above, v);
    Object.assign(v.level === 'land' ? above : passer, far);
    if (v.level === 'below') Object.assign(above, far);
    if (dt > 0) {
      const { great } = this;
      this.thunder -= dt;
      this.herd.update(dt, passer, v, sky, great.ridden || night < 0.4 ? great : null);
      this.shoal.update(dt, passer);
    }
    this.fish.update(camera, frustum);
    if (dt > 0) this.seat(dt, passer);
    this.moths.update(dt, night, v.level === 'below' ? passer : v);
    this.moths.cull(camera, frustum, mirror);
    this.grazers.update(camera, frustum, mirror);
    this.newcomers.update(camera, frustum, mirror, passer, above, night, dt, wet, sky?.hour);
    this.company.update(camera, frustum, passer, above, night, dt);
    this.treetop.update(camera, frustum, above, night, dt, wet);
    this.migrants.update(camera, frustum, passer, night, dt, sky?.rain ?? 0);
    if (dt > 0) this.cloudwings.update(dt, passer, { rain: sky?.rain, storm });
    this.cloudwingMesh.update(camera, frustum);
  }

  /** One moth at a time sits down somewhere: on a light, or on the nose of somebody who sleeps. */
  private seat(dt: number, passer: Visitor): void {
    const { moths, lure } = this;
    if (lure && this.lured < 0) { moths.sit(null); this.lured = 0; }
    if (!lure && this.lured >= 0) { moths.sit(null); this.lured = -1; }
    if (!lure) { this.visited = false; this.noseMoth.update(dt, this.herd.everyone, passer, (at, yaw) => moths.sit(at, yaw)); return; }
    const flight = moths.sit(lure, passer.yaw + 2.4);
    this.lured += dt;
    this.visited = flight >= 0 && this.lured > flight;
  }

  /** The player hums: animals notice, and come a little closer to trusting them. `hushed`: they sing something that everybody listens to, so nobody answers. */
  listen(hushed = false): void {
    if (this.visitor.alarm < 0.2) this.calm.value = Math.min(1, this.calm.value + 0.08);
    this.herd.hear(this.passer, this.visitor, hushed);
    this.cradle.hear(this.visitor);
    this.shoal.stir();
    if (hushed) return;
    this.newcomers.hear(this.passer, this.above);
    this.treetop.hear(this.above);
    this.migrants.hear(this.passer);
    this.cloudwings.hear(this.passer);
    this.company.lodgers.hear(this.passer, this.above);
    this.great.hear(this.visitor);
  }

  /** Thunder far away, from a direction. */
  rumble(from: { x: number; y: number; z: number }): void {
    if (this.thunder > 0) return;
    const { thunder, seconds } = CONFIG.wildlife.daily.heed, { x, y, z } = this.visitor, at = { x: x + from.x * 400, y: y + from.y * 400, z: z + from.z * 400 };
    this.thunder = thunder;
    this.herd.rhythm?.heed(at);
    this.newcomers.striders.heed(at, seconds);
  }

  /** The ray that carries people. */
  get great(): GreatRay { return this.newcomers.great; }

  /** The young grazer. */
  get young(): YoungGrazer { return this.herd.young!; }

  /** Ways over the land for people. Made when someone asks for them the first time. */
  get onFoot(): Paths {
    if (!this.footpaths) this.paths.push((this.footpaths = new Paths(this.land, this.obstacles, ON_FOOT)));
    return this.footpaths;
  }

  /** Metres to the nearest trunk or boulder on the land. */
  room(at: { x: number; z: number }): number {
    return this.obstacles.reduce((least, o) => Math.min(least, Math.hypot(o.x - at.x, o.z - at.z) - o.r), Infinity);
  }

  /** A tree has been planted in the way, or is `gone` again. */
  block(trunk: { x: number; z: number; r: number }, gone: boolean, aloft: boolean): void {
    this.company.lodgers.block(trunk, gone, aloft);
    if (aloft) return;
    for (const p of this.paths) if (gone) p.unblock(trunk); else p.block(trunk);
    this.newcomers.block(trunk, gone);
    const canopy = this.planted.get(trunk) ?? { x: trunk.x, z: trunk.z, r: Math.min(6, trunk.r * 13), trunk: trunk.r, own: true };
    if (gone) { this.planted.delete(trunk); const i = this.canopies.indexOf(canopy); if (i >= 0) this.canopies.splice(i, 1); }
    else if (canopy.r > 2.4) { this.planted.set(trunk, canopy); this.canopies.push(canopy); }
    this.herd.rhythm?.changed(canopy, gone);
    if (!gone) for (const g of this.herd.everyone) g.reconsider();
  }

  /** Work done on the GPU, before anything is drawn. */
  simulate(renderer: WebGPURenderer): void {
    this.moths.simulate(renderer);
  }

  /** Bodies the player can't walk through: circles on the ground. */
  *bodies(): Generator<{ x: number; z: number; r: number }> {
    for (const g of this.herd.everyone) for (const along of TRUNK) yield { x: g.x + Math.sin(g.walker.yaw) * along * g.size, z: g.z + Math.cos(g.walker.yaw) * along * g.size, r: FLANK * g.size };
    const { body } = this.cradle;
    if (body) yield body;
    yield* this.newcomers.bodies();
    for (const c of this.cloudwings.all) if (c.landed) yield { x: c.x, z: c.z, r: 0.3 * c.size };
  }

  /** A hand on an animal. False if it turns away. */
  touch(who: Touchable): boolean {
    const welcome = who.touched(who.aloft ? this.above : this.passer);
    if (welcome) this.calm.value = Math.min(1, this.calm.value + 0.1);
    return welcome;
  }

  /** Distance to the first animal along a view ray, for the focus of the lens. */
  distance(from: { x: number; y: number; z: number }, towards: { x: number; y: number; z: number }): number {
    return this.hit(from, towards)?.distance ?? Infinity;
  }

  /** The first animal along a view ray. */
  hit(from: { x: number; y: number; z: number }, towards: { x: number; y: number; z: number }): { who: Touchable; distance: number } | null {
    let nearest = Infinity, who: Grazer | null = null;
    const ball = (x: number, y: number, z: number, r: number) => {
      const dx = x - from.x, dy = y - from.y, dz = z - from.z, along = dx * towards.x + dy * towards.y + dz * towards.z, off2 = dx * dx + dy * dy + dz * dz - along * along;
      if (along > 0 && off2 < r * r) nearest = Math.min(nearest, Math.max(0.3, along - Math.sqrt(r * r - off2)));
    };
    for (const g of this.herd.everyone) {
      const at = g.pose.at, k = g.size, before = nearest;
      ball(at[0].x, at[0].y - 0.05, at[0].z, 0.75 * k); ball(at[1].x, at[1].y, at[1].z, 0.72 * k);
      for (const j of [2, 4, 6]) ball(at[j].x, at[j].y, at[j].z, 0.3 * k);
      ball(at[7].x, at[7].y, at[7].z, 0.34 * k);
      ball(at[8].x, at[8].y, at[8].z, 0.3 * k);
      if (nearest < before) who = g;
    }
    const grazer = who as Grazer | null, other = [this.newcomers.hit(from, towards), this.treetop.hit(from, towards), this.migrants.hit(from, towards)].reduce((a, b) => (b && b.distance < (a?.distance ?? Infinity) ? b : a)), { bloomtail } = this.company.lodgers, before = nearest;
    bloomtail.balls(ball);
    if (nearest < before && nearest < (other?.distance ?? Infinity)) return { who: bloomtail, distance: nearest };
    nearest = before;
    for (const c of this.cloudwings.all) { const was = nearest; c.balls(ball); if (nearest < was && nearest < (other?.distance ?? Infinity)) return { who: c, distance: nearest }; }
    if (other && other.distance < nearest) return other;
    return grazer && { who: { touched: (visitor) => this.herd.touch(grazer, visitor), young: grazer === this.herd.young }, distance: nearest };
  }
}

/** Places moths like: over the pools, among flowers and drift-globes, and around the crowns of trees. */
const haunts = (land: Land, plan: ForestPlan, garden: GardenPlan): Haunt[] => {
  const hero = CONFIG.world.heroTree, list: Haunt[] = [
    { x: hero.x - 2, z: hero.z + 9, y: land.height(hero.x - 2, hero.z + 9) + 2.4, r: 4, tree: false },
    { x: hero.x, z: hero.z, y: land.height(hero.x, hero.z) + 11, r: 8, tree: true },
  ];
  const { pool } = garden, crown = garden.plants.find((p) => p[9].startsWith('tree'))!;
  list.push({ x: pool.x, y: garden.level + 1.7, z: pool.z, r: 3, tree: false }, { x: crown[0], y: crown[1] + 6, z: crown[2], r: 3.6, tree: true });
  for (const p of CONFIG.world.pools) if (p.rx > 4) list.push({ x: p.x, y: p.level + 1.7, z: p.z, r: Math.min(6, p.rx * 0.6), tree: false });
  plan.kinds.forEach(({ name, height, trunk }, kind) => {
    const tree = trunk > 0 && name !== 'hero', every = name.startsWith('bell') ? 9 : name.startsWith('globe') ? 6 : tree ? 3 : 0;
    if (!every) return;
    plan.plants.filter((p) => p[9] === kind).forEach((p, i) => {
      if (i % every || roaming(p[0], p[2]) < 2) return;
      list.push({ x: p[0], y: p[1] + (tree ? height * p[4] * 0.8 : 1.5), z: p[2], r: tree ? 3.6 : 3, tree });
    });
  });
  return list;
};
