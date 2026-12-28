// The animals that come for one season only: whirlets with the buds, thrums with the deep green, seedkeepers with the seeds, and the
// frostwing with the frost. Where they live, how they are drawn, and what they do together.
import { Group, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createMigrantMaterial } from '../rendering/migrantMaterial.ts';
import type { ForestPlan } from '../world/forestPlan.ts';
import type { Shares } from '../world/seasons.ts';
import type { Visitor } from './calm.ts';
import { Crowd } from './crowd.ts';
import { Frostwing } from './frostwing.ts';
import { migrantGeometry, type Migrant } from './migrantShapes.ts';
import type { Touchable } from './newcomers.ts';
import type { Ground, WaterLevel } from './range.ts';
import { Air, type Breeze, type Crown } from './rays.ts';
import { Seedkeepers } from './seedkeepers.ts';
import { Thrums } from './thrums.ts';
import { Whirlets, type Post } from './whirlets.ts';

const M = CONFIG.wildlife.migrants, FIELDS = [['iPlace', 4], ['iTurn', 4], ['iPose', 4], ['iLook', 4], ['iMore', 4]] as const;
type Place = { x: number; y: number; z: number };
type Turn = { x: number; y: number; z: number; w: number };
export interface Lodging { land: Ground; level: WaterLevel; plan: ForestPlan; obstacles: readonly Post[]; crowns: readonly Crown[]; breeze: Breeze }

/** All four kinds, without anything that draws them. tools/test-seasons.ts runs this part. */
export class MigrantLife {
  readonly whirlets: Whirlets;
  readonly thrums: Thrums;
  readonly keepers: Seedkeepers;
  readonly frostwing: Frostwing;
  /** How much of each season it is. The world puts its own in here. */
  shares: Readonly<Shares> = { green: 1, seeds: 0, frost: 0, buds: 0 };
  /** Somebody gets close to one of a kind for the first time. */
  onMeet: (who: Migrant) => void = () => {};
  private readonly breeze: Breeze;
  private readonly known = new Set<Migrant>();
  private met = false;

  constructor({ land, level, plan, obstacles, crowns, breeze }: Lodging) {
    const height = (x: number, z: number) => land.height(x, z), floor = (x: number, z: number) => Math.max(height(x, z), level(x, z)), least = (list: readonly Post[], x: number, z: number) => list.reduce((m, o) => Math.min(m, Math.hypot(o.x - x, o.z - z) - o.r), Infinity);
    const of = (...names: string[]) => plan.plants.filter((p) => names.some((n) => plan.kinds[p[9]].name.startsWith(n))).map((p) => ({ x: p[0], foot: p[1], y: p[1] + plan.kinds[p[9]].height * p[4], z: p[2], r: plan.kinds[p[9]].radius * p[4] }));
    const floating = of('pads', 'raft'), pool = CONFIG.world.pools.find((p) => p.name === M.whirlets.pool)!, giant = (c: Crown) => c.top - height(c.x, c.z) > 13, air = new Air(land as ConstructorParameters<typeof Air>[0], crowns.filter((c) => !giant(c)), { x: 8, z: 8, radius: 82 });
    this.breeze = breeze;
    this.whirlets = new Whirlets(pool.level, floor, obstacles, (x, z) => least(floating, x, z) > 0.5);
    this.thrums = new Thrums(of('bell').map((b) => ({ ...b, y: b.y + 0.32 })), floor, obstacles);
    this.keepers = new Seedkeepers(height, (x, z) => Math.min(least(obstacles, x, z), level(x, z) > height(x, z) - 0.1 ? 0 : 9));
    this.frostwing = new Frostwing({ floor, roof: (x, z) => air.top(x, z), room: (x, z) => least(obstacles, x, z), open: (x, z) => least(crowns, x, z), wet: (x, z) => level(x, z) > height(x, z), rocks: [...CONFIG.world.islands.rocks.map((r) => ({ x: r.x, z: r.z, r: r.radius, from: r.bottom, to: r.bottom + r.height })), ...crowns.filter(giant).map((c) => ({ x: c.x, z: c.z, r: c.r - 1, from: -99, to: c.top }))] });
  }

  /** Those who are here now. */
  get all(): readonly (Touchable & { balls(ball: (x: number, y: number, z: number, r: number) => void): void })[] {
    const { shares: s, whirlets, thrums, keepers, frostwing } = this;
    return [...(s.buds > 0.5 ? whirlets.all : []), ...(s.green > 0.5 ? thrums.all : []), ...(s.seeds > 0.5 ? keepers.all : []), ...(s.frost > 0.5 ? [frostwing] : [])];
  }

  /** Time has been turned: whoever belongs to this season is here at once, and nobody else. */
  settle(): void {
    const { shares: s } = this;
    this.met = true;
    for (const w of this.whirlets.all) w.here = s.buds > 0.5 ? 1 : 0;
    for (const t of this.thrums.all) t.here = s.green > 0.5 ? 1 : 0;
    for (const k of this.keepers.all) k.here = s.seeds > 0.5 ? 1 : 0;
  }

  live(dt: number, visitor: Visitor, night: number, rain: number): void {
    if (!this.met) this.settle();
    const { shares: s, breeze } = this, way = breeze.direction.value, K = this.keepers.all[0];
    this.whirlets.update(dt, visitor, night, s.buds);
    this.thrums.update(dt, visitor, night, rain, s.green);
    this.keepers.update(dt, visitor, night, s.seeds, { x: way.x, z: way.y, gust: s.seeds > 0.5 ? breeze.gustAt(K.x, K.z) : 0 });
    this.frostwing.update(dt, visitor, night, s.frost);
    const near = (who: Migrant, share: number, all: readonly Place[], within: number) => {
      if (share < 0.5 || visitor.level !== 'land' || this.known.has(who) || !all.some((a) => Math.hypot(a.x - visitor.x, a.y - visitor.y, a.z - visitor.z) < within)) return;
      this.known.add(who);
      this.onMeet(who);
    };
    near('whirlet', s.buds, this.whirlets.all, 9);
    near('thrum', s.green, this.thrums.all, 7);
    near('keeper', s.seeds, this.keepers.all.filter((k) => k.rise > 0.7), 7);
    near('frostwing', s.frost, this.frostwing.here > 0.9 ? [this.frostwing] : [], 15);
  }

  hear(visitor: Visitor): void {
    const { shares: s } = this;
    if (s.buds > 0.5) this.whirlets.hear(visitor);
    if (s.green > 0.5) this.thrums.hear(visitor);
    if (s.seeds > 0.5) this.keepers.hear(visitor);
    if (s.frost > 0.5) this.frostwing.hear(visitor);
  }

  /** The first of them along a view ray. */
  hit(from: Place, towards: Place): { who: Touchable; distance: number } | null {
    let nearest = Infinity, who: Touchable | null = null;
    for (const a of this.all) a.balls((x, y, z, r) => {
      const dx = x - from.x, dy = y - from.y, dz = z - from.z, along = dx * towards.x + dy * towards.y + dz * towards.z, off2 = dx * dx + dy * dy + dz * dz - along * along;
      if (along <= 0 || off2 >= r * r) return;
      const d = Math.max(0.3, along - Math.sqrt(r * r - off2));
      if (d < nearest) { nearest = d; who = a; }
    });
    return who && { who, distance: nearest };
  }
}

export class Migrants extends MigrantLife {
  readonly group = new Group();
  private readonly crowds: Record<Migrant, Crowd>;

  constructor(lodging: Lodging, shading: AnimalShading) {
    super(lodging);
    this.group.name = 'migrants';
    const k = quality.lodScale, crowd = (who: Migrant, count: number, near: number, far: number, shadow: number): Crowd => {
      const c = new Crowd(who, count, FIELDS), material = createMigrantMaterial(who, shading), shapes = [migrantGeometry(who, 0), migrantGeometry(who, 1), migrantGeometry(who, 1)];
      c.add(shapes[0], material, { shows: (s) => s.seen && s.distance < near * k });
      c.add(shapes[1], material, { shows: (s) => s.seen && s.distance >= near * k && s.distance < far * k });
      c.add(shapes[2], material, { use: 'shadow', cascades: [0], shows: (s) => s.distance < shadow });
      this.group.add(c.group);
      return c;
    };
    const { whirlets: W, thrums: T, keepers: K, frostwing: F } = M;
    this.crowds = { whirlet: crowd('whirlet', this.whirlets.all.length, W.lod, W.farthest, 14), thrum: crowd('thrum', this.thrums.all.length, T.lod, T.farthest, 18), keeper: crowd('keeper', this.keepers.all.length, K.lod, K.farthest, 14), frostwing: crowd('frostwing', 1, F.near, F.farthest, 26) };
  }

  update(camera: PerspectiveCamera, frustum: Frustum, visitor: Visitor, night: number, dt: number, rain: number): void {
    if (dt > 0) this.live(dt, visitor, night, rain);
    const { whirlets, thrums, keepers, frostwing: f, crowds } = this;
    const write = (c: Crowd, i: number, a: Place & { size: number; turn: Turn }, shown: number, pose: number[], look: number[], more: number[]) => c.rows.set([a.x, a.y, a.z, a.size * Math.min(1, shown * 4), a.turn.x, a.turn.y, a.turn.z, a.turn.w, ...pose, ...look, ...more], i * c.stride);
    // Who isn't here takes no work.
    const draw = <A extends Place & { size: number }>(c: Crowd, all: readonly A[], here: (a: A) => boolean, row: (a: A, i: number) => void, lift: number, wide: number) => {
      const some = all.some(here);
      c.group.visible = some;
      if (!some) return;
      all.forEach(row);
      c.update(camera, frustum, null, (i, sphere) => { const a = all[i]; sphere.center.set(a.x, a.y + lift * a.size, a.z); sphere.radius = here(a) ? a.size * wide : -1e6; });
    };
    draw(crowds.whirlet, whirlets.all, (w) => w.here > 0, (w, i) => write(crowds.whirlet, i, w, w.here, [w.flap, w.swing, w.rest, 0], [w.lids, w.glow, w.chance, 0], [0, 0, 0, 0]), 0, 2.4);
    draw(crowds.thrum, thrums.all, (t) => t.here > 0, (t, i) => write(crowds.thrum, i, t, t.here, [t.beats, t.look.yaw, t.look.nod, t.sits], [t.lids, t.glow, t.chance, 0], [0, 0, 0, 0]), 0, 0.9);
    draw(crowds.keeper, keepers.all, (k) => k.here > 0, (k, i) => write(crowds.keeper, i, k, 1, [k.rise, k.look.yaw, k.look.nod, k.crest], [k.lids, k.glow, k.chance, 0], [k.lean.x, k.lean.z, k.here, 0]), 0.6, 0.9);
    draw(crowds.frostwing, [f], (a) => a.here > 0, () => write(crowds.frostwing, 0, f, f.here, [f.flap, f.look.yaw, f.look.nod, 0], [0, f.glow, f.chance, f.since], [f.lag, 0, 0, 0]), 0, 1.3);
  }
}
