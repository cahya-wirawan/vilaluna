// The animals of the fen and the heath: reedstriders, lantern snails, sky rays and tumblers.
import { Group, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import type { Land } from '../world/land.ts';
import { CONFIG } from '../config.ts';
import type { Trunk } from './bark.ts';
import type { Visitor } from './calm.ts';
import type { Home, WaterLevel } from './range.ts';
import { GreatRay } from './greatRay.ts';
import { RayMesh } from './rayMesh.ts';
import { Rays, type Breeze, type Crown } from './rays.ts';
import { RainSnails } from './rainSnails.ts';
import { SnailMesh } from './snailMesh.ts';
import { Snail, Snails } from './snails.ts';
import { StriderMesh } from './striderMesh.ts';
import { Striders } from './striders.ts';
import { TumblerMesh } from './tumblerMesh.ts';
import { Tumbler, Tumblers } from './tumblers.ts';

/** An animal within reach of a hand. False if it would rather not. `aloft`: it lives on the floating rock. `young`: it is the young grazer. */
export interface Touchable { readonly aloft?: boolean; readonly young?: boolean; touched(visitor: Visitor): boolean }
export interface Surroundings { land: Land; level: WaterLevel; obstacles: readonly { x: number; z: number; r: number; roots?: number }[]; /** Trunks that can be climbed around a home. */ trunks(home: Home, most: number): Trunk[]; /** Everything tall, for those who fly. */ crowns: readonly Crown[]; breeze: Breeze }
export type Homes = Partial<Record<'striders' | 'snails' | 'rays' | 'tumblers', Home>>;
type Place = { x: number; y: number; z: number };

export class Newcomers {
  readonly group = new Group();
  readonly striders: Striders;
  readonly snails: Snails;
  readonly rainSnails: RainSnails;
  readonly rays: Rays;
  /** Moved by whoever moves the player, before the camera follows. */
  readonly great = new GreatRay({ ...CONFIG.world.islands.rocks.find((r) => r.name === 'garden')! });
  readonly tumblers: Tumblers;
  private readonly striderMesh: StriderMesh;
  private readonly snailMesh: SnailMesh;
  private readonly rayMesh: RayMesh;
  private readonly tumblerMesh: TumblerMesh;
  /** One more has come, and needs a voice. */
  onWelcome: (who: Snail | Tumbler) => void = () => {};

  constructor({ land, level, obstacles, trunks, crowns, breeze }: Surroundings, shading: AnimalShading, homes: Homes = {}) {
    this.group.name = 'newcomers';
    this.striders = new Striders(land, level, obstacles, homes.striders);
    this.snails = new Snails(land, level, obstacles, trunks, homes.snails);
    this.rainSnails = new RainSnails({ land, level, obstacles }, this);
    this.rays = new Rays(land, crowns, breeze, homes.rays);
    this.tumblers = new Tumblers(land, level, obstacles, breeze, homes.tumblers);
    this.striderMesh = new StriderMesh(this.striders.all, shading);
    this.snailMesh = new SnailMesh(this.snails.all, shading);
    this.rayMesh = new RayMesh([...this.rays.all, this.great], shading);
    this.tumblerMesh = new TumblerMesh(this.tumblers.all, shading);
    for (const m of [this.striderMesh, this.snailMesh, this.rayMesh, this.tumblerMesh]) this.group.add(m.crowd.group);
  }

  update(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null, visitor: Visitor, above: Visitor, night: number, dt: number, wet = 0, hour?: number): void {
    if (dt > 0) {
      this.striders.update(dt, visitor, hour);
      this.rainSnails.update(dt, visitor, wet);
      this.snails.update(dt, visitor, night, above, wet);
      this.rays.update(dt, visitor, this.great);
      this.tumblers.update(dt, visitor, above);
    }
    this.striderMesh.update(camera, frustum, mirror);
    this.snailMesh.update(camera, frustum);
    this.rayMesh.update(camera, frustum);
    this.tumblerMesh.update(camera, frustum);
  }

  /** A tree has been planted in the way, or is `gone` again. */
  block(trunk: { x: number; z: number; r: number }, gone: boolean): void {
    for (const { range } of [this.striders, this.snails, this.tumblers]) range.block(trunk, gone);
    this.rainSnails.block(trunk, gone);
  }

  hear(visitor: Visitor, above: Visitor): void { this.striders.hear(visitor); this.rays.hear(visitor); this.tumblers.hear(visitor, above); }

  /** Another one joins its kind, in a home of its own. */
  welcome(who: Snail | Tumbler): void {
    if (who instanceof Snail) this.snails.all.push(who); else this.tumblers.all.push(who);
    this.onWelcome(who);
  }

  leave(who: Snail | Tumbler): void {
    const all: (Snail | Tumbler)[] = who instanceof Snail ? this.snails.all : this.tumblers.all, i = all.indexOf(who);
    if (i >= 0) all.splice(i, 1);
  }

  bodies(): Iterable<{ x: number; z: number; r: number }> { return this.striders.bodies(); }

  /** The first animal along a view ray. */
  hit(from: Place, towards: Place): { who: Touchable; distance: number } | null {
    let nearest = Infinity, who: Touchable | null = null, now: Touchable;
    const ball = (x: number, y: number, z: number, r: number) => {
      const dx = x - from.x, dy = y - from.y, dz = z - from.z, along = dx * towards.x + dy * towards.y + dz * towards.z, off2 = dx * dx + dy * dy + dz * dz - along * along;
      if (along <= 0 || off2 >= r * r) return;
      const d = Math.max(0.3, along - Math.sqrt(r * r - off2));
      if (d < nearest) { nearest = d; who = now; }
    };
    for (const s of this.striders.all) { now = s; s.balls(ball); }
    for (const s of this.snails.all) { now = s; s.balls(ball); }
    for (const r of this.rays.all) { now = r; r.balls(ball); }
    for (const t of this.tumblers.all) { now = t; t.balls(ball); }
    return who && { who, distance: nearest };
  }
}
