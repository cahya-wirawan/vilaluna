// What the player has planted: it sprouts, grows, joins the light and the animals of the forest, and can be taken back.
import { CONFIG } from '../config.ts';
import type { WaveTree } from '../rendering/lightWaves.ts';
import { fullAge, fullScale, grown, refusal, type Refusal, type Soil, type Sown, type Trait } from './growth.ts';
import type { Flower, ForestPlan, Plant } from './forestPlan.ts';
import type { Member } from './gardenScore.ts';
import type { Melody } from './melody.ts';
import type { Standing } from './guests.ts';
import type { PlantRow } from './plantField.ts';
import type { Post } from './physics.ts';

const P = CONFIG.planting;
type Kind = ForestPlan['kinds'][number];
type Place = { x: number; y: number; z: number };
export interface Trunk { x: number; z: number; r: number }

/** What a new plant has to join. Everything here is there already, planted or not. */
export interface Grounds {
  readonly kinds: readonly Kind[];
  /** Draws a plant. One for each kind. */
  readonly fields: readonly { add(row: PlantRow, own: number): void; grow(row: PlantRow): void; ring(row: PlantRow, at: number): void; remove(row: PlantRow): void }[];
  readonly trees: Plant[];
  readonly plants: Plant[];
  readonly flowers: Flower[];
  /** Height of the ground below a place, and how much grows there. */
  below(at: Place): number;
  green(at: Place): number;
  /** Whether a place is up on the floating rock. */
  aloft(at: Place): boolean;
  /** Where no tree may stand. */
  readonly keep: Soil['keep'];
  readonly waves: { welcome(tree: WaveTree, strength: number): void; leave(tree: WaveTree): void };
  post(x: number, y: number, z: number, radius: number, aloft: boolean): Post;
  /** Animals walk around a tree, or no longer have to. `aloft`: those on the floating rock. */
  block(trunk: Trunk, gone: boolean, aloft: boolean): void;
  /** Moths like grown plants. Returns how to take the place from them. */
  haunt(at: Place, tree: boolean): () => void;
}

interface Growing {
  readonly sown: Sown; readonly tree: boolean; readonly kind: Kind; readonly field: Grounds['fields'][number];
  readonly row: PlantRow; readonly plant: Plant; readonly full: number; readonly flower: Flower | null;
  readonly wave: WaveTree | null; readonly trunk: Trunk | null; readonly aloft: boolean;
  post: Post | null; unhaunt: (() => void) | null;
  /** Share of its height at which the light on the ground and the trunk were last brought up to date. */
  told: number;
  /** 1 as it should be, 0 folded back into a seed. */
  here: number;
}

/** Height at which a trunk begins to stand in the way, in metres. */
const SOLID = 1.3;
const PLAYER = CONFIG.player.radius;

export class Planting {
  private readonly all: Growing[] = [];
  private readonly at: Grounds;
  private wait = 0;
  /** The plant that is on its way back into a seed. */
  private back: Growing | null = null;

  constructor(grounds: Grounds) {
    this.at = grounds;
  }

  get count(): number { return this.all.length; }
  get full(): boolean { return this.all.length >= P.most; }
  /** What to remember until the next visit. */
  get sown(): Sown[] { return this.all.map((g) => ({ ...g.sown, age: Math.round(g.sown.age) })); }

  get kinds(): readonly Kind[] { return this.at.kinds; }

  /** What stands there now, for those who might like to live beside it. */
  get standing(): Standing[] { return this.all.map((g) => ({ species: g.plant.species, x: g.sown.x, y: g.sown.y, z: g.sown.z, share: grown(g.sown.age, g.tree), height: g.plant.height, aloft: g.aloft })); }

  /** The same as voices of a garden that plays, the oldest first. */
  get players(): Member[] { return this.all.map(({ plant, sown, tree, aloft }) => ({ plant, species: plant.species, own: sown.own, x: sown.x, y: sown.y, z: sown.z, height: plant.height, share: grown(sown.age, tree), aloft, melody: sown.melody })); }

  /** Its own note goes through a plant, and lights it up. `at`: when, by the clock of the shaders. */
  ring(plant: Plant, at: number): void { const g = this.find(plant); g?.field.ring(g.row, at); }

  private kind(name: string): number { return this.at.kinds.findIndex((k) => k.name === name); }

  /** Whether a seed would grow at a place, and if not, why. */
  refuse(name: string, at: Place): Refusal | null {
    const kind = this.at.kinds[this.kind(name)], { below, green, keep, plants, trees } = this.at, e = kind.trunk > 0 ? 0.5 : 0.3;
    const high = (dx: number, dz: number) => below({ x: at.x + dx, y: at.y + 0.3, z: at.z + dz }), slope = Math.hypot(high(e, 0) - high(-e, 0), high(0, e) - high(0, -e)) / (2 * e);
    const near = [...plants, ...trees].filter((p) => Math.abs(p.x - at.x) < 6 && Math.abs(p.z - at.z) < 6);
    return refusal(kind, at, { fertility: green(at), slope, keep }, near, this.all);
  }

  /** A whole garden that has grown already, for the guide. Each of its plants stands a little aside if something else grows there. */
  lay(list: readonly (readonly [kind: string, x: number, z: number])[], y: (x: number, z: number) => number): void {
    for (const [kind, x, z] of list) for (let i = 0; i < 60; i++) {
      const r = 0.35 * Math.sqrt(i), a = i * 2.4, at = { x: x + Math.sin(a) * r, y: 0, z: z + Math.cos(a) * r };
      at.y = y(at.x, at.z);
      if (this.refuse(kind, at)) continue;
      this.plant({ kind, ...at, y: at.y - 0.01, yaw: i + x, hue: 0.3, own: (((x * 0.37 + z * 0.61) % 1) + 1) % 1, age: 1e5 });
      break;
    }
  }

  /** Takes in what was planted on earlier visits. */
  restore(list: readonly Sown[]): void { for (const s of list) this.plant(this.settle(s)); }

  /** The land may have changed since. Up to version 1.11, the valley of the Lowfen was a wetland with many small ponds; now there is a lake. What stood where
   * the lake is, or a new tower, moves to the nearest place where somebody could plant it today. The same on the Windmoor, which got its lake, its hill and
   * its trees in version 1.18. */
  private settle(s: Sown): Sown {
    if (s.x > P.moves.moor && s.z > P.moves.valley) return this.settleMoor(s);
    const { valley, water } = P.moves, height = (x: number, z: number) => this.at.below({ x, y: s.y, z }), y = height(s.x, s.z), dry = y > water + 0.06;
    if (s.z > valley || s.y > y + 3 || (dry && Math.abs(y - s.y) < 0.06)) return s;
    if (dry && y < s.y + 2) return { ...s, y };
    for (let r = 0.8; r < P.moves.most; r += 0.8) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + s.own * 7, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, at = { x, y: height(x, z), z };
      if (z < valley && at.y > water + 0.06 && at.y < s.y + 3 && this.refuse(s.kind, at) === null) return { ...s, ...at };
    }
    return { ...s, y };
  }

  private settleMoor(s: Sown): Sown {
    const fits = (x: number, z: number): Sown | null => { const at = { x, y: this.at.below({ x, y: 99, z }), z }; return at.y < s.y + 9 && this.refuse(s.kind, at) === null ? { ...s, ...at } : null; }, here = fits(s.x, s.z);
    if (here) return Math.abs(here.y - s.y) < 0.06 ? s : here;
    for (let r = 0.8; r < P.moves.most; r += 0.8) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + s.own * 7, to = fits(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r);
      if (to && to.x > P.moves.moor) return to;
    }
    return s;
  }

  /** Puts a seed into the ground. `sown` may come from an earlier visit, and be grown already. */
  plant(sown: Sown): void {
    const index = this.kind(sown.kind), { kinds, fields } = this.at;
    if (index < 0) return;
    const kind = kinds[index], tree = kind.trunk > 0, full = fullScale(kind, sown.own), own = (n: number) => (sown.own * 7.13 + n * 0.377) % 1;
    const row: PlantRow = { x: sown.x, y: sown.y, z: sown.z, yaw: sown.yaw, scale: 0.001, stretch: 0.94 + 0.14 * own(1), hue: sown.hue, sky: 0.86, lean: (own(2) - 0.5) * 0.08 };
    const species = kind.name.replace(/\d+$/, ''), bloom = species === 'bell' || species === 'globe';
    const g: Growing = {
      sown, tree, kind, field: fields[index], row, full, post: null, unhaunt: null, told: 0, here: 1, aloft: this.at.aloft(sown),
      plant: { x: sown.x, y: sown.y, z: sown.z, kind: tree ? 'tree' : bloom ? 'bell' : 'fern', species, individual: sown.own, height: 0.01, radius: 0.01, trunk: 0 },
      flower: bloom ? { x: sown.x, y: sown.y, z: sown.z, individual: sown.own } : null,
      wave: tree ? { x: sown.x, y: sown.y, z: sown.z, height: kind.height * full, radius: kind.radius * full, random: sown.own } : null,
      trunk: tree ? { x: sown.x, z: sown.z, r: kind.trunk * full + 0.15 } : null,
    };
    this.all.push(g);
    g.field.add(row, sown.own);
    // A young tree is within reach of a hand like any small plant. It joins the others once its trunk is there.
    this.at.plants.push(g.plant);
    if (g.flower) this.at.flowers.push(g.flower);
    if (g.trunk) this.at.block(g.trunk, false, g.aloft);
    this.shape(g, null);
  }

  /** The planted one behind something that was touched, or null if the forest has grown it by itself. */
  private find(plant: Plant): Growing | null {
    return this.all.find((g) => g.plant === plant) ?? null;
  }

  owns(plant: Plant): boolean { return this.find(plant) !== null; }

  /** The one that somebody means who looks along `ahead`: close, and not far from the middle of the view. */
  nearest(eye: Place, ahead: Place, within: number): Plant | null {
    let best: Plant | null = null, least = Infinity;
    for (const { plant: p } of this.all) {
      const dx = p.x - eye.x, dy = p.y + Math.min(p.height * 0.6, 1.6) - eye.y, dz = p.z - eye.z, d = Math.hypot(dx, dy, dz) || 1, off = 1 - (dx * ahead.x + dy * ahead.y + dz * ahead.z) / d;
      if (Math.hypot(dx, dz) < within && off < 0.5 && off + d * 0.08 < least) { least = off + d * 0.08; best = p; }
    }
    return best;
  }

  /** What makes a planted one this very plant, and the name of its kind. */
  seedOf(plant: Plant): { kind: string; trait: Trait } | null {
    const g = this.find(plant);
    if (!g) return null;
    const { kind, own, hue, melody, gift } = g.sown;
    return { kind, trait: { own, hue, ...(melody && { melody }), ...(gift && { gift }) } };
  }

  /** Somebody has hummed a tune to it. */
  teach(plant: Plant, melody: Melody): void {
    const g = this.find(plant);
    if (g) g.sown.melody = melody.length ? melody : undefined;
  }

  /** Those who know a tune, and are more than a sprout. */
  get singers(): { plant: Plant; melody: Melody }[] {
    return this.all.flatMap(({ plant, sown, tree, here }) => (sown.melody?.length && here === 1 && grown(sown.age, tree) > (tree ? 0.2 : 0.5) ? [{ plant, melody: sown.melody }] : []));
  }

  /** While the hand stays on a plant of the player's own, it folds back into its seed. Returns the kind of that seed once it is done. */
  takeBack(plant: Plant, dt: number): string | null {
    const g = this.find(plant);
    if (!g) return null;
    this.back = g;
    g.here = Math.max(0, g.here - dt / P.back);
    if (g.here > 0) return null;
    this.remove(g);
    return g.sown.kind;
  }

  private remove(g: Growing): void {
    const { plants, trees, flowers, waves, block } = this.at, drop = <T>(list: T[], one: T) => { const i = list.indexOf(one); if (i >= 0) list.splice(i, 1); };
    drop(this.all, g);
    drop(plants, g.plant);
    drop(trees, g.plant);
    if (g.flower) drop(flowers, g.flower);
    g.field.remove(g.row);
    g.post?.remove();
    g.unhaunt?.();
    if (g.wave) waves.leave(g.wave);
    if (g.trunk) block(g.trunk, true, g.aloft);
    if (this.back === g) this.back = null;
  }

  /** The forest forgets everything that was planted. */
  clear(): void {
    for (const g of [...this.all]) this.remove(g);
  }

  /** `seconds`: how much older the plants get. More than `dt` while the player turns the time ahead. */
  update(dt: number, feet: Place, seconds = dt): void {
    // Seedlings shoot up before one's eyes. What is older changes too slowly to be looked at in every frame.
    const all = (this.wait -= dt) <= 0 || seconds > dt * 2;
    if (all) this.wait = 0.5;
    for (const g of this.all) {
      const { sown } = g, young = sown.age < P.sproutSeconds + 4, folding = g.here < 1;
      if (folding && g !== this.back) g.here = Math.min(1, g.here + dt / 0.7);
      if (g.told >= 1 && !folding) { sown.age += seconds; continue; }
      sown.age += seconds;
      if (young || folding || all) this.shape(g, feet);
    }
    // It opens again as soon as the hand is gone.
    this.back = null;
  }

  /** Brings everything about a plant up to its age. */
  private shape(g: Growing, feet: Place | null): void {
    const { kind, plant, row, sown, tree, wave } = g, share = grown(sown.age, tree), here = g.here * g.here * (3 - 2 * g.here), scale = Math.max(0.002, g.full * share * here);
    row.scale = scale;
    g.field.grow(row);
    plant.height = kind.height * scale;
    plant.radius = kind.radius * scale;
    if (g.flower) g.flower.y = sown.y + plant.height;
    if (g.here < 1) return;

    if (tree) this.stand(g, feet);
    // Light on the ground, room for moths: in steps, for they take a little work.
    const done = sown.age >= fullAge(tree);
    if (share - g.told < 0.08 && !(done && g.told < 1)) return;
    g.told = done ? 1 : share;
    if (g.post) { plant.trunk = kind.trunk * scale; g.post.grow(plant.trunk + 0.04); }
    if (wave) this.at.waves.welcome(Object.assign(wave, { height: plant.height, radius: Math.max(0.6, plant.radius) }), share);
    if (!g.unhaunt && share > 0.8 && (tree || plant.kind === 'bell')) g.unhaunt = this.at.haunt({ x: sown.x, y: sown.y + (tree ? plant.height * 0.8 : 1.5), z: sown.z }, tree);
  }

  /** The trunk of a sapling becomes solid once it is tall enough and nobody stands in it. */
  private stand(g: Growing, feet: Place | null): void {
    const { plant, sown, kind } = g, { trees, plants } = this.at, radius = kind.trunk * g.row.scale + 0.04;
    if (g.post) return;
    if (plant.height < SOLID || (feet && Math.hypot(feet.x - sown.x, feet.z - sown.z) < radius + PLAYER + 0.25 && Math.abs(feet.y - sown.y) < 3)) return;
    g.post = this.at.post(sown.x, sown.y, sown.z, radius, g.aloft);
    plant.trunk = kind.trunk * g.row.scale;
    plants.splice(plants.indexOf(plant), 1);
    trees.push(plant);
  }
}
