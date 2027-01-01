// The guests of a garden, in flesh and blood: brings in the animals that world/guests.ts has decided on, gives them the ground
// around their home to live on, and lays out their traces and nests.
import { Group, Mesh, Sphere, Vector3, type BufferGeometry, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createSignMaterial } from '../rendering/signMaterial.ts';
import { castIn } from '../rendering/sun.ts';
import { touchField } from '../rendering/touchField.ts';
import { GUESTS, type Guest, type Home, type Standing, type Stay } from '../world/guests.ts';
import { random } from '../world/noise.ts';
import { Bloomtail } from './bloomtail.ts';
import { BloomtailMesh } from './bloomtailMesh.ts';
import type { Visitor } from './calm.ts';
import { apart } from './easing.ts';
import type { Moths } from './moths.ts';
import type { Newcomers } from './newcomers.ts';
import type { Spot } from './paths.ts';
import { Range, type Ground, type WaterLevel } from './range.ts';
import type { Breeze } from './rays.ts';
import type { Garden } from '../world/garden.ts';
import type { ForestPlan } from '../world/forestPlan.ts';
import { doorOf, layOut, reachOf, type Sign } from './signs.ts';
import { Snail } from './snails.ts';
import { Tumbler } from './tumblers.ts';

const G = CONFIG.guests, W = CONFIG.wildlife;
type Trunk = { x: number; z: number; r: number };
/** What a level is like: its ground, its water, and what stands in the way there. */
export interface Storey { ground: Ground; level: WaterLevel; obstacles: readonly Trunk[] }

/** The garden on the floating rock as a level of its own. Beyond its edge there is nothing to stand on. */
export const storeyAloft = (garden: Pick<Garden, 'plan' | 'height' | 'green'>, kinds: ForestPlan['kinds'], level: WaterLevel): Storey => {
  const { plan } = garden, on = (x: number, z: number) => Math.hypot(x - plan.x, z - plan.z) < plan.radius - 0.8;
  return {
    ground: { height: (x, z) => (on(x, z) ? garden.height(x, z) : -1000), fertility: (x, z) => (on(x, z) ? garden.green(x, z) : 0) }, level,
    obstacles: plan.plants.flatMap((p) => { const k = kinds.find((k) => k.name === p[9]); return k && k.trunk > 0 ? [{ x: p[0], z: p[2], r: k.trunk * p[4] + 0.15 }] : []; }),
  };
};

export interface Lodging {
  newcomers: Newcomers; moths: Pick<Moths, 'settle' | 'hosted'>; breeze: Breeze; land: Storey; aloft: Storey;
  /** What the player has planted. */
  plants: () => readonly Standing[];
}

/** Everything of the company that needs no graphics, so that it can be tested without. */
export class Lodgers {
  readonly bloomtail = new Bloomtail(random(CONFIG.world.seed + 401));
  snail: Snail | null = null;
  tumbler: Tumbler | null = null;
  readonly signs: Sign[] = [];
  /** Traces or nests have changed. */
  onSigns: () => void = () => {};
  private readonly at: Lodging;
  private readonly rnd = random(CONFIG.world.seed + 883);
  private readonly ranges: Partial<Record<Guest, { range: Range; aloft: boolean }>> = {};
  /** Trees that have been planted, on both levels. */
  private readonly trunks = new Map<Trunk, boolean>();
  /** Nests that nobody walks through. */
  private readonly nests: Partial<Record<Guest, { at: Trunk; aloft: boolean }>> = {};
  private wait = 0;

  constructor(at: Lodging) { this.at = at; }

  /** Where someone who has come to visit is right now. */
  find(guest: Guest): { x: number; y: number; z: number } | null {
    return guest === 'moths' ? this.at.moths.hosted : guest === 'snail' ? this.snail : guest === 'tumbler' ? this.tumbler : this.bloomtail.present ? this.bloomtail : null;
  }

  /** The garden plays for so many seconds, and whoever lives in it listens. */
  enjoy(guest: Guest, seconds: number): void {
    if (guest === 'bloomtail') this.bloomtail.enjoy(seconds);
    else if (guest === 'tumbler') this.tumbler?.enjoy(seconds);
  }

  /** One of them joins in. Returns where it is. */
  join(guest: Guest): { x: number; y: number; z: number } | null {
    if (guest === 'tumbler') this.tumbler?.drum();
    else if (guest === 'snail') this.snail?.shine();
    return this.find(guest);
  }

  /** A tree has been planted in the way, or is `gone` again. */
  block(trunk: Trunk, gone: boolean, aloft: boolean): void {
    if (gone) this.trunks.delete(trunk); else this.trunks.set(trunk, aloft);
    for (const r of Object.values(this.ranges)) if (r.aloft === aloft && near(trunk, r.range.home)) r.range.block(trunk, gone);
  }

  /** Somebody has come, has stayed, has moved, or is gone. */
  settle(guest: Guest, { stage, home }: Stay): void {
    const { signs } = this, was = signs.findIndex((s) => s.guest === guest), lives = stage > 1 ? home : null;
    if (was >= 0) signs.splice(was, 1);
    this.build(guest, stage === 3 ? home : null);
    if (home && (stage === 1 || stage === 3)) signs.push({ guest, nest: stage === 3, at: home });
    if (guest === 'moths') this.at.moths.settle(lives && { x: lives.x, y: lives.y + 1.15, z: lives.z, r: 1.7, tree: false });
    else if (guest === 'snail') this.snail = this.lodge('snail', this.snail, lives, (range, at) => new Snail(range, at, W.snails.size[1], this.rnd, null));
    else if (guest === 'tumbler') {
      const t = this.tumbler = this.lodge('tumbler', this.tumbler, lives, (range, at) => { const t = new Tumbler(range, at, 5, this.rnd, this.at.breeze); t.alone = true; return t; });
      if (t) t.den = stage === 3 ? home : null;
    } else {
      const range = lives && this.ground('bloomtail', lives);
      this.bloomtail.settle(range, lives, stage === 3 && home ? { x: home.x, z: home.z, door: doorOf(home) } : null, lives?.aloft ?? false);
      if (!range) delete this.ranges.bloomtail;
      this.wait = 0;
    }
    if (was >= 0 || stage === 1 || stage === 3) this.onSigns();
  }

  /** A nest stands in the way of the others, or is gone again. */
  private build(guest: Guest, home: Home | null): void {
    const ranges = () => (Object.entries(this.ranges) as [Guest, { range: Range; aloft: boolean }][]).filter(([g]) => walled(guest, g)).map(([, r]) => r), had = this.nests[guest];
    if (had) { delete this.nests[guest]; for (const r of ranges()) r.range.block(had.at, true); }
    if (!home || guest === 'moths') return;
    const now = this.nests[guest] = { at: { x: home.x, z: home.z, r: reachOf({ guest, nest: true }) - 0.04 }, aloft: home.aloft };
    for (const r of ranges()) if (r.aloft === home.aloft && near(now.at, r.range.home)) r.range.block(now.at);
  }

  /** Brings an animal to its new home. One that lives there already just stays. */
  private lodge<A extends Snail | Tumbler>(guest: 'snail' | 'tumbler', now: A | null, home: Home | null, make: (range: Range, at: Spot) => A): A | null {
    const { newcomers } = this.at, had = this.ranges[guest];
    if (now && home && had && had.aloft === home.aloft && apart(had.range.home, home) < 0.05) return now;
    if (now) newcomers.leave(now);
    delete this.ranges[guest];
    if (!home) return null;
    const range = this.ground(guest, home), from = range.pick(this.rnd, range.nearest(home) ?? home, 0.6, guest === 'snail' ? 1.2 : 2.5, () => this.rnd()) ?? range.nearest(home) ?? home, animal = make(range, from);
    animal.aloft = home.aloft;
    newcomers.welcome(animal);
    return animal;
  }

  /** The ground around a home. */
  private ground(guest: 'snail' | 'tumbler' | 'bloomtail', home: Home): Range {
    const had = this.ranges[guest];
    if (had && had.aloft === home.aloft && apart(had.range.home, home) < 0.05) return had.range;
    const { ground, level, obstacles } = home.aloft ? this.at.aloft : this.at.land, area = { x: home.x, z: home.z, radius: G.roam[guest] }, needs = { snail: W.snails, tumbler: W.tumblers, bloomtail: W.bloomtail }[guest].needs;
    const range = new Range(ground, level, area, obstacles.filter((o) => near(o, area)), needs);
    for (const [trunk, aloft] of this.trunks) if (aloft === home.aloft && near(trunk, area)) range.block(trunk);
    for (const [g, n] of Object.entries(this.nests) as [Guest, { at: Trunk; aloft: boolean }][]) if (walled(g, guest) && n.aloft === home.aloft && near(n.at, area)) range.block(n.at);
    this.ranges[guest] = { range, aloft: home.aloft };
    return range;
  }

  update(dt: number, passer: Visitor, above: Visitor, night: number): void {
    const { bloomtail: b, tumbler } = this;
    if (tumbler) tumbler.sleepy = night > 0.5;
    if (!b.present) return;
    if ((this.wait -= dt) < 0) { this.wait = 3; b.plants = this.at.plants().filter((p) => p.aloft === b.aloft && p.share > 0.5 && apart(p, b) < 20); }
    b.update(dt, b.aloft ? above : passer);
  }

  hear(passer: Visitor, above: Visitor): void {
    const { bloomtail: b } = this;
    if (b.present && apart(b, b.aloft ? above : passer) < W.bloomtail.hears) b.hear();
  }
}

/** Tumblers roll into their own bowl, and everybody else walks around it. A bloomtail uses its door. */
const walled = (nest: Guest, who: Guest): boolean => !(nest === 'tumbler' && who === 'tumbler');
const near = (o: Trunk, home: { x: number; z: number; radius: number }) => Math.hypot(o.x - home.x, o.z - home.z) < home.radius + o.r + 1.5;

/** The company as one sees it. */
export class Company {
  readonly group = new Group();
  readonly lodgers: Lodgers;
  private readonly mesh: BloomtailMesh;
  private readonly signs: Mesh;
  private readonly sphere = new Sphere();
  private readonly at: Lodging;

  constructor(at: Lodging, shading: AnimalShading) {
    this.group.name = 'company';
    this.at = at;
    this.lodgers = new Lodgers(at);
    this.mesh = new BloomtailMesh([this.lodgers.bloomtail], shading);
    // One of each, so that the graphics chip has seen all this before it is needed.
    this.signs = new Mesh(this.build(GUESTS.map((guest) => ({ guest, nest: true, at: { x: 0, y: 0, z: 0 } }))), createSignMaterial(shading));
    this.signs.name = 'signs';
    this.signs.visible = false;
    this.signs.frustumCulled = false;
    this.signs.receiveShadow = true;
    castIn(this.signs, [0], true);
    this.group.add(this.mesh.crowd.group, this.signs);
    this.lodgers.onSigns = () => this.lay();
  }

  private build(signs: readonly Sign[]): BufferGeometry {
    const [first] = signs, { land, aloft } = this.at, home = (s: Sign) => s.at as Home;
    const g = layOut(signs, first ? [first.at.x, first.at.y, first.at.z] : [0, 0, 0], (s) => (x, z) => (s.at.x === 0 && s.at.z === 0 ? 0 : (home(s).aloft ? aloft : land).ground.height(x, z))).geometry();
    g.instanceCount = 1;
    return g;
  }

  private lay(): void {
    const { signs } = this.lodgers, [first] = signs;
    if (!first) return;
    this.signs.geometry.dispose();
    this.signs.geometry = this.build(signs);
    this.signs.position.set(first.at.x, first.at.y, first.at.z);
    this.signs.geometry.computeBoundingSphere();
    this.sphere.copy(this.signs.geometry.boundingSphere!).center.add(this.signs.position);
  }

  update(camera: PerspectiveCamera, frustum: Frustum, passer: Visitor, above: Visitor, night: number, dt: number): void {
    const { lodgers, signs, sphere } = this;
    if (dt > 0) lodgers.update(dt, passer, above, night);
    this.mesh.update(camera, frustum);
    const d = lodgers.signs.length ? Math.max(0, sphere.center.distanceTo(camera.position) - sphere.radius) : Infinity;
    signs.visible = d < G.farthest && frustum.intersectsSphere(sphere);
    signs.castShadow = d < G.shadow;
    // Grass lies flat where somebody has walked or built.
    if (dt > 0 && d < 8) for (const s of lodgers.signs) touchField.press(s.at.x, s.at.z, 0, 0, dt, reachOf(s) * 1.5);
  }

  /** Middle of a sign, for pictures. */
  static middle(s: Sign): Vector3 { return new Vector3(s.at.x, s.at.y + (s.nest ? { moths: 0.33, snail: 0.03, tumbler: 0.09, bloomtail: 0.16 }[s.guest] : 0.02), s.at.z); }
}
