// The touch key: finds what is under the hand, and lets it answer.
import { Color } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { lightRings } from '../rendering/lightRings.ts';
import { touchField } from '../rendering/touchField.ts';
import type { Seed } from '../rendering/seeds.ts';
import { touchLight } from '../rendering/touchLight.ts';
import type { Touchable } from '../wildlife/newcomers.ts';
import { railAt, relay, singingRoots, stirred } from '../world/answers.ts';
import type { DeepReach } from '../world/deepAnswers.ts';
import type { Find } from '../world/finds.ts';
import type { Plant } from '../world/forestPlan.ts';
import { dear, heir, type Heirloom, type Refusal, type Sown, type Trait } from '../world/growth.ts';
import { asLight } from '../world/handLamp.ts';
import type { OldLamp } from '../world/lamps.ts';
import type { SkyReach, SkySecret } from '../world/skyRocks.ts';
import type { World } from '../world/world.ts';
import type { Lily } from '../world/rippleLilies.ts';
import type { Shore } from '../world/lake.ts';
import type { Boating } from './boating.ts';
import { Flight, type Below } from './flight.ts';

type Place = { x: number; y: number; z: number };
type Physical = Parameters<World['physics']['hit']>[3];
export type Reach =
  | { kind: 'animal'; at: Place; who: Touchable }
  | { kind: 'tree' | 'lantern' | 'sail' | 'flower' | 'globe' | 'fern' | 'raft' | 'step' | 'sapling'; at: Place; plant: Plant }
  /** One of the parasol leaves on top of the great fan tree. */
  | { kind: 'parasol'; at: Place; index: number }
  /** One that is still rolled up. The seed that is missing there, the bare stalk, the same with the seed above it, and the young leaf on it. */
  | { kind: 'rolled' | 'leafseed' | 'bare' | 'graft' | 'shoot'; at: Place }
  /** The small light of the first day. */
  | { kind: 'spark'; at: Place }
  | { kind: 'seed'; at: Place; seed: Seed }
  /** Ground for the seed in the hand. With `why`, it would not grow there. */
  | { kind: 'soil'; at: Place; why: Refusal | null }
  | { kind: 'stone' | 'crystal'; at: Place; index: number }
  /** Something that the young grazer has shown. */
  | { kind: 'find'; at: Place; find: Find }
  /** What waits on one of the floating rocks. */
  | { kind: 'sky'; at: Place; sky: SkyReach }
  /** One of the hollow rocks at the edge of the Windmoor. */
  | { kind: 'pipe'; at: Place; index: number }
  /** The tree of the year. `ready`: a hand on it turns the year on. */
  | { kind: 'year'; at: Place; ready: boolean }
  /** The great bud. */
  | { kind: 'bud'; at: Place }
  /** One of the old lamps, a small one up on the ledge, or the one that somebody may carry. */
  | { kind: 'lamp'; at: Place; lamp: OldLamp }
  | { kind: 'ember' | 'handlamp'; at: Place }
  /** The great sky ray waits at the edge. */
  | { kind: 'ride'; at: Place }
  /** The wandering leaf lies there. Whoever sits on it can step ashore, or slip into deep water. */
  | { kind: 'boat' | 'overboard'; at: Place }
  | { kind: 'ashore'; at: Place; shore: Shore }
  | { kind: 'lily'; at: Place; lily: Lily }
  /** What a dream has left there. */
  | { kind: 'keepsake'; at: Place }
  /** Something in the world below the fen. */
  | DeepReach
  /** The surface of the water, from below. */
  | { kind: 'water' | 'surface' | 'spring' | 'root' | 'ground'; at: Place };
/** `size`: the height of a tree in metres, or how far along its row a pad or a leaf lies (0..1). */
export type TouchSound = (kind: Reach['kind'] | 'sprout' | 'back', at: Place, size: number) => void;
/** What a hand does with a lamp. cold: it is dark, and stays so. dips: the one in the hand takes the colour of something that glows. early: nobody may take it yet. */
export type LampNews = 'cold' | 'answers' | 'lights' | 'trades' | 'dips' | 'taken' | 'early';
/** Something further away answers. `share`: 0..1, how high its note is. */
export type AnswerSound = (kind: 'lantern' | 'globe' | 'root' | 'spring', at: Place, share: number) => void;

const T = CONFIG.touch, A = CONFIG.answers, P = CONFIG.planting;
const { drop, core, ice, rim } = CONFIG.seasons.tree.colours, YEAR = { green: drop, seeds: core, frost: ice, buds: rim };
const TREES: Record<string, 'lantern' | 'sail'> = { lantern: 'lantern', elder: 'lantern', sail: 'sail' }, SMALL: Record<string, 'flower' | 'globe' | 'raft' | 'step'> = { bell: 'flower', lily: 'flower', globe: 'globe', raft: 'raft', step: 'step' };

export class Touching {
  /** What the hand would touch now. */
  reach: Reach | null = null;
  onSound: TouchSound = () => {};
  onAnswer: AnswerSound = () => {};
  /** An animal turned away: the player has been too quick. */
  onShy: () => void = () => {};
  /** A seed has come into the hand, or has left it: into the ground, or through the air. One that was thrown may stay where it can't grow. */
  onSeed: (kind: string, what: 'caught' | 'planted' | 'back' | 'thrown' | 'lies' | 'kept' | 'worn' | 'full', why?: Refusal | 'water') => void = () => {};
  /** Whether something to ride on waits within reach, and what happens when they take the offer. */
  offers: (eye: Place, ahead: Place) => boolean = () => false;
  onRide: () => void = () => {};
  /** Whether they sit on the wandering leaf, and what is within reach from there. */
  boating: Boating | null = null;
  /** They step onto it, or off it. */
  onBoat: (what: 'boat' | 'overboard' | 'ashore', at: Place, shore?: Shore) => void = () => {};
  /** They take a parasol leaf. */
  onParasol: (index: number) => void = () => {};
  /** A hand on one that is rolled up, on the seed of such a leaf, or on the stalk where it belongs. */
  onLeafSeed: (what: 'rolled' | 'leafseed' | 'bare' | 'graft' | 'shoot', at: Place) => void = () => {};
  /** A hand on the small light. */
  onSpark: (at: Place) => void = () => {};
  /** The kind of plant in the seed that the player carries. */
  carried: string | null = null;
  /** What makes it the seed of one certain plant, if it is one. */
  trait: Trait | null = null;
  /** The seed of a certain plant has fallen where nobody can reach it. */
  onAstray: (what: Heirloom) => void = () => {};
  /** A hand lies on what waits on one of the floating rocks. */
  onSky: (secret: SkySecret) => void = () => {};
  /** Something about a lamp. */
  onLamp: (what: LampNews, at: Place) => void = () => {};
  /** A hand lies on a plant of the player's own. */
  onOwn: (plant: Plant) => void = () => {};
  /** Seeds that the ground has closed over a moment ago. They are not among the planted ones yet. */
  readonly rooting: Sown[] = [];
  private readonly world: World;
  private readonly self: Physical;
  private readonly later: { after: number; run: () => void }[] = [];
  /** Seeds that are in the air because they were thrown. */
  private readonly thrown: { kind: string; trait: Trait | null; seed: Seed; flight: Flight }[] = [];
  /** Where the player looks, for a throw. */
  private view: { eye: Place; ahead: Place; solid: number } | null = null;
  /** The hand rests on something that the player has planted. */
  private holding: { plant: Plant; since: number } | null = null;
  private rest = 0;
  private wait = 0;

  /** `self`: the body of the player, which is never in the way. */
  constructor(world: World, self: Physical) {
    this.world = world;
    this.self = self;
  }

  /** `solid`: distance to the first solid thing straight ahead. `held`: the key is still down. */
  update(dt: number, eye: Place, ahead: Place, solid: number, held: boolean): void {
    this.rest -= dt;
    this.view = { eye, ahead, solid };
    this.hold(dt, eye, held);
    if (this.carried) touchField.light(eye.x, eye.z, P.lantern.radius, P.lantern.strength);
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].after -= dt) <= 0) this.later.splice(i, 1)[0].run();
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.08;
    this.reach = this.find(eye, ahead, solid);
  }

  /**
   * A finger points somewhere, away from the middle of the view. `ways`: directions to try, the best one first. Only the ground
   * is there, or nothing? Then it means what the ring is on, if there is one. A seed goes where the finger points.
   */
  point(eye: Place, ways: readonly Place[], reach: (ahead: Place) => number): void {
    const ring = this.reach, poor = (r: Reach | null) => !r || r.kind === 'ground' || (r.kind === 'soil' && r.why !== null);
    let best: Reach | null = null, view = { eye, ahead: ways[0], solid: reach(ways[0]) };
    for (const ahead of ways) {
      const solid = ahead === ways[0] ? view.solid : reach(ahead), found = this.find(eye, ahead, solid);
      if (!best) best = found;
      if (poor(found)) continue;
      best = found;
      view = { eye, ahead, solid };
      break;
    }
    this.view = view;
    this.reach = poor(best) && !this.carried && ring && !poor(ring) ? ring : best;
    this.wait = 0.08;
  }

  /** What a hand would reach on a look along `ahead`. `solid`: distance to the first solid thing there. */
  find(eye: Place, ahead: Place, solid: number): Reach | null {
    const { world } = this, on = (d: number): Place => ({ x: eye.x + ahead.x * d, y: eye.y + ahead.y * d, z: eye.z + ahead.z * d }), R = T.reach;
    if (this.offers(eye, ahead)) return { kind: 'ride', at: on(3) };
    const sprout = world.leafSeed.find(eye, ahead, solid);
    if (sprout) return { kind: sprout.part === 'seed' ? 'leafseed' : sprout.part, at: on(sprout.far) };
    const parasol = world.crown.find(eye, ahead, solid);
    if (parasol) return parasol.rolled ? { kind: 'rolled', at: on(parasol.far) } : { kind: 'parasol', at: on(parasol.far), index: parasol.index };
    if (world.submerged !== null) return this.below(eye, ahead, solid, world.submerged);
    const animal = world.wildlife.hit(eye, ahead);
    if (animal && animal.distance < R.grazer && animal.distance < solid + 0.4) return { kind: 'animal', at: on(animal.distance), who: animal.who };

    const kept = world.dreams.find(eye, ahead, solid);
    if (kept !== null) return { kind: 'keepsake', at: on(kept) };

    // The surface of the water, if it comes before the ground.
    let water = Infinity;
    if (ahead.y < -0.05) for (let d = 0.4; d < Math.min(R.water, solid); d += 0.12) { const p = on(d); if (p.y <= world.water.levelAt(p.x, p.z, p.y)) { water = d; break; } }

    // An empty hand catches seeds that drift by. One that holds a seed looks for a place to put it.
    const seed = world.seeds.near(eye, ahead, Math.min(P.reach, solid + 0.1, water)), drifting: Reach | null = seed && seed.kind !== this.carried ? { kind: 'seed', at: seed, seed } : null;
    let poor: Reach | null = null;
    if (!this.carried && drifting) return drifting;
    const spark = world.firstDay.find(eye, ahead, solid);
    if (spark !== null) return { kind: 'spark', at: on(spark) };
    const lamp = this.lampAt(eye, ahead, solid);
    if (lamp) return lamp;
    const sails = this.sailing(eye, ahead, solid, water);
    if (sails !== undefined) return sails;
    const found = world.finds.find(eye, ahead, solid);
    if (found && found.far < water + 0.3) return { kind: 'find', at: on(found.far), find: found.find };
    const year = world.yearTree.find(eye, ahead, solid);
    if (year !== null && year < water + 0.3) return { kind: 'year', at: on(year), ready: world.yearTree.ready };
    const bud = world.wildlife.cradle.find(eye, ahead, solid);
    if (bud !== null && bud < water + 0.3) return { kind: 'bud', at: on(bud) };
    const sky = world.skyRocks.find(eye, ahead, solid);
    if (sky) return { kind: 'sky', at: sky.at, sky };
    const pipe = world.pipes.find(eye, ahead, solid);
    if (pipe) return { kind: 'pipe', at: pipe.at, index: pipe.index };
    if (this.carried && solid < Math.min(R.ground, water)) {
      const at = on(solid);
      if (Math.abs(at.y - world.garden.ground(at)) < 0.16) {
        const why = world.planting.refuse(this.carried, at), soil: Reach = { kind: 'soil', at, why };
        if (!why) return soil;
        poor = soil;
      }
    }

    // Small plants are forgiving: looking a little past them is enough.
    let best: Plant | null = null, least = 1, far = 0;
    for (const p of world.plantsNear(eye, R.plant + 0.6)) {
      const flower = p.kind === 'bell', y = p.y + p.height * (flower ? 0.85 : 0.5), dx = p.x - eye.x, dy = y - eye.y, dz = p.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
      if (along < 0.2 || along > R.plant || along > solid + 0.5) continue;
      const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along)) / (flower ? 0.34 : Math.min(0.55, Math.max(0.16, p.radius * 0.75)));
      if (off < least) { least = off; best = p; far = along; }
    }
    if (best && far < water + 0.3) return { kind: best.kind === 'tree' ? 'sapling' : SMALL[best.species] ?? 'fern', at: { x: best.x, y: best.y + best.height * (best.kind === 'bell' ? 1 : 0.6), z: best.z }, plant: best };
    if (water < Infinity) {
      const p = on(water), at = { ...p, y: world.water.levelAt(p.x, p.z, p.y) };
      return { kind: world.water.inSpring(at) ? 'spring' : 'water', at };
    }
    if (poor ?? drifting) return poor ?? drifting;
    // A handrail comes before whatever can be seen past it.
    const rail = world.garden.aloft({ ...eye, y: eye.y - 1.6 }) ? railAt(world.garden.plan, eye, ahead, R.tree) : null;
    if (rail) return { kind: 'root', at: rail };

    if (solid > Math.max(R.tree, R.ground)) return null;
    const at = on(solid), land = world.garden.ground(at), index = solid < R.tree ? world.stones.at(at) : -1;
    if (index >= 0) return { kind: 'stone', at, index };
    const crystal = solid < R.tree && world.cave.inside ? world.cave.at(at) : -1;
    if (crystal >= 0) return { kind: 'crystal', at, index: crystal };
    if (solid < R.tree && at.y > land + 0.12) {
      const tree = world.trees.find((t) => at.y > t.y - 1 && at.y < t.y + t.height && Math.hypot(t.x - at.x, t.z - at.z) < t.trunk * 1.5 + (t.trunk > 1 ? 1.6 : 0.3));
      if (tree) return { kind: TREES[tree.species] ?? 'tree', at, plant: tree };
    }
    return solid < R.ground && Math.abs(at.y - land) < 0.16 ? { kind: 'ground', at } : null;
  }

  /** Lilies, the wandering leaf, and what can be reached from it. Without an answer, the hand goes on looking. */
  private sailing(eye: Place, ahead: Place, solid: number, water: number): Reach | null | undefined {
    const { boating, world } = this, on = (d: number): Place => ({ x: eye.x + ahead.x * d, y: eye.y + ahead.y * d, z: eye.z + ahead.z * d }), lily = world.lilies.find(eye, ahead, CONFIG.boat.lilies.reach);
    if (lily && lily.far < solid + 0.3) return { kind: 'lily', at: on(lily.far), lily: lily.lily };
    if (!boating) return undefined;
    if (boating.offers(eye, ahead)) return { kind: 'boat', at: on(Math.min(solid, water, 3)) };
    if (boating.state !== 'aboard') return boating.active ? null : undefined;
    if (water < solid) {
      const at = on(water);
      // Whoever looks down in front of them sees the leaf, not the water below it.
      if (boating.covers(at)) return null;
      return boating.deep(at) ? { kind: 'overboard', at } : boating.shallow(at) ? this.landing(eye, ahead, solid) : undefined;
    }
    return this.landing(eye, ahead, solid);
  }

  private landing(eye: Place, ahead: Place, solid: number): Reach | undefined {
    const shore = this.boating!.ashore(eye, ahead, solid);
    return shore ? { kind: 'ashore', at: { x: shore.x, y: shore.y, z: shore.z }, shore } : undefined;
  }

  private lampAt(eye: Place, ahead: Place, solid: number): Reach | null {
    const { lamps, rim } = this.world, on = (d: number): Place => ({ x: eye.x + ahead.x * d, y: eye.y + ahead.y * d, z: eye.z + ahead.z * d }), waits = lamps.hand.find(eye, ahead);
    if (waits !== null && waits < solid + 0.4) return { kind: 'handlamp', at: on(waits) };
    const old = lamps.find(eye, ahead, solid);
    if (old) return { kind: 'lamp', at: { ...old.lamp.heart }, lamp: old.lamp };
    const small = rim.reachLamp(eye, ahead, solid);
    return small && { kind: 'ember', at: small };
  }

  /** The light of whatever lies under the hand, or null if it has none of its own. */
  private glowOf(reach: Reach): Color | null {
    const { world } = this, { at } = reach;
    if ('plant' in reach) return world.hueAt(reach.plant, reach.plant.individual);
    switch (reach.kind) {
      case 'crystal': return new Color(CONFIG.cave.colours[reach.index % CONFIG.cave.colours.length]);
      case 'stone': return world.stones.colours[reach.index];
      case 'water': case 'spring': return world.colourAt(at, 0.9);
      case 'surface': case 'root': return world.colourAt(at, 0.1);
      case 'find': return world.colourAt(at, 0.4);
      case 'lily': return new Color(CONFIG.boat.lilies.hues[reach.lily.group]);
      case 'sky': return new Color(CONFIG.skyRocks.own[reach.sky.secret.name]);
      case 'pipe': return new Color(CONFIG.pipes.colours[Math.max(0, world.pipes.notes[reach.index])]);
      case 'bud': return new Color(world.wildlife.cradle.colour);
      case 'year': return new Color(YEAR[world.yearTree.season]);
      case 'ember': return new Color(CONFIG.lamps.colour);
      case 'spark': case 'leafseed': case 'graft': case 'shoot': return new Color(CONFIG.ownLeaf.light.colour);
      case 'whale': case 'drifter': case 'waterbell': case 'anemone': case 'shelf': case 'weed': case 'sap': return world.deep.answers.colourOf(reach);
      default: return null;
    }
  }

  /** The same below the surface of a pool, which lies at `level`. */
  private below(eye: Place, ahead: Place, solid: number, level: number): Reach | null {
    const up = ahead.y > 0.05 ? (level - eye.y) / ahead.y : Infinity, near = this.world.deep.inside ? this.world.deep.answers.find(eye, ahead, solid) : null;
    if (near) return near;
    return up < Math.min(T.reach.water, solid) ? { kind: 'surface', at: { x: eye.x + ahead.x * up, y: level, z: eye.z + ahead.z * up } } : null;
  }

  /** The key goes down. */
  press(): void {
    const { reach, world } = this;
    if (this.rest > 0) return;
    if (!reach) return this.toss();
    this.rest = T.rest;
    const { at } = reach;
    let size = 0;
    if ('plant' in reach && !this.carried && world.planting.owns(reach.plant)) { this.holding = { plant: reach.plant, since: 0 }; this.onOwn(reach.plant); }
    // A lamp in the other hand takes on the colour of what glows here.
    const { hand } = world.lamps, glow = hand.out && (world.dark > CONFIG.lamps.dips || reach.kind === 'ember') ? this.glowOf(reach) : null;
    if (glow && hand.dip(reach.kind === 'ember' ? glow : asLight(glow))) this.onLamp('dips', at);
    switch (reach.kind) {
      case 'lamp':
        this.onLamp(world.lamps.touch(reach.lamp), at);
        break;
      case 'handlamp':
        if (!hand.ready) { this.onLamp('early', at); break; }
        hand.take();
        this.reach = null;
        this.onLamp('taken', at);
        break;
      case 'ember':
        world.rim.hear({ ...at, y: CONFIG.rim.level });
        break;
      case 'ride':
        this.reach = null;
        this.onRide();
        break;
      case 'animal':
        if (!world.wildlife.touch(reach.who)) this.onShy();
        else if (this.adorns) this.adorn(at);
        break;
      case 'tree': case 'lantern': case 'sail': {
        const { plant, kind } = reach, hue = kind === 'tree' ? undefined : world.hueAt(plant, plant.individual);
        size = plant.height;
        touchLight.begin(plant, at);
        if (kind === 'lantern') this.wake(plant);
        if (kind === 'sail') this.blow(plant);
        if (!this.carried) this.later.push({ after: 1.1, run: () => this.offer(plant, at) });
        // Once the light is in the crown, the other trees may answer.
        this.later.push({ after: 0.4 + (plant.height * 0.8) / T.climb, run: () => { if (world.night > 0.5) world.waves.begin(plant, hue, 0.9); } });
        break;
      }
      case 'globe':
        touchLight.begin(reach.plant, at);
        this.later.push({ after: 0.35, run: () => this.rise(reach.plant, T.seeds.perFlower) });
        break;
      case 'sapling':
        touchLight.begin(reach.plant, at, 0.8);
        break;
      case 'seed':
        this.toss();
        world.seeds.take(reach.seed);
        this.carry(reach.seed.kind!, reach.seed, reach.seed.dear?.trait);
        this.onSeed(reach.seed.kind!, 'caught');
        break;
      case 'soil':
        if (reach.why) return;
        this.plant(at);
        break;
      case 'raft':
        size = world.shareOf(reach.plant);
        touchLight.begin(reach.plant, at);
        world.water.splash(at.x, at.z, 1.2);
        break;
      case 'step':
        size = world.crown.shareAt(at);
        world.ringLeaf(reach.plant, at, size);
        break;
      case 'parasol':
        this.reach = null;
        this.onParasol(reach.index);
        break;
      case 'spark':
        world.firstDay.greet();
        this.onSpark(at);
        break;
      case 'rolled': case 'leafseed': case 'bare': case 'graft': case 'shoot':
        this.reach = null;
        this.onLeafSeed(reach.kind, at);
        break;
      case 'find':
        world.finds.touch(reach.find);
        break;
      case 'boat': case 'overboard':
        this.reach = null;
        this.onBoat(reach.kind, at);
        break;
      case 'ashore':
        this.reach = null;
        this.onBoat('ashore', at, reach.shore);
        break;
      case 'lily':
        world.lilies.wave(reach.lily, CONFIG.boat.lilies.hand * 0.6);
        world.water.splash(reach.lily.x, reach.lily.z, 1.3);
        break;
      case 'sky':
        world.skyRocks.touch(reach.sky);
        this.onSky(reach.sky.secret);
        break;
      case 'pipe':
        world.pipes.touch(reach.index);
        break;
      case 'bud':
        world.wildlife.cradle.touch();
        break;
      case 'year':
        this.reach = null;
        world.yearTree.touch();
        break;
      case 'keepsake':
        this.reach = null;
        world.dreams.take();
        break;
      case 'stone':
        world.stones.round.touch(reach.index);
        break;
      case 'crystal':
        world.cave.touch(reach.index);
        break;
      case 'root': {
        lightRings.begin(at, world.colourAt(at, 0.1), A.roots.reach, A.roots.strength);
        for (const n of singingRoots(world.garden.plan, at)) this.later.push({ after: n.after, run: () => this.onAnswer('root', n.at, n.share) });
        break;
      }
      case 'spring': {
        const hue = world.colourAt(at, 0.9), seconds = world.water.pour(hue), foot = world.water.foot;
        [2.4, 1.8].forEach((strength, i) => this.later.push({ after: i * 0.4, run: () => world.water.splash(at.x, at.z, strength) }));
        lightRings.begin(at, hue, 5, 0.8);
        this.later.push({ after: seconds, run: () => {
          world.water.burst(foot.x, foot.y, foot.z, 1);
          lightRings.begin(foot, hue, A.spring.ring.reach, A.spring.ring.strength);
          this.onAnswer('spring', foot, 1);
        } });
        break;
      }
      case 'flower':
        touchLight.begin(reach.plant, at);
        this.later.push({ after: 0.45, run: () => world.seeds.release(at, T.seeds.perFlower, { kind: heir(reach.plant.species, reach.plant.individual) }) });
        break;
      case 'fern': {
        const { x, z, species, individual } = reach.plant;
        for (let i = 0; i < 24; i++) this.later.push({ after: i / 60, run: () => touchField.fold(x, z, 1 / 60, 0.7) });
        this.later.push({ after: 0.3, run: () => world.seeds.release(at, 4, { kind: heir(species, individual) }) });
        break;
      }
      case 'water':
        [2.4, 1.9, 1.5].forEach((strength, i) => this.later.push({ after: i * 0.45, run: () => world.water.splash(at.x, at.z, strength) }));
        world.wildlife.shoal.lure(at.x, at.z);
        world.lilies.wave(at, CONFIG.boat.lilies.hand);
        break;
      case 'surface':
        [1.8, 1.4].forEach((strength, i) => this.later.push({ after: i * 0.4, run: () => world.water.splash(at.x, at.z, strength) }));
        lightRings.begin(at, world.colourAt(at, 0.1), 2.6, 0.45);
        break;
      case 'whale': case 'drifter': case 'waterbell': case 'anemone': case 'shelf': case 'weed': case 'sap': case 'sand':
        world.deep.answers.touch(reach, this.view?.eye ?? at);
        break;
      case 'ground':
        world.floor.touch(at, world.dark);
        if (!world.cave.inside) this.later.push({ after: 0.15, run: () => world.seeds.release({ ...at, y: at.y + 0.05 }, 3, { kind: world.seedAt(at) }) });
    }
    this.onSound(reach.kind, at, size);
  }

  // ------------------------------------------------------------ seeds

  private isTree(kind: string): boolean { return /^(tree|blossom|lantern|sail)/.test(kind); }

  /** Puts a seed into the hand. `from`: where it was. */
  carry(kind: string, from?: Place | Seed, trait: Trait | null = null): void {
    this.carried = kind;
    this.trait = trait;
    this.world.seeds.carry(kind, this.isTree(kind), from);
    this.wait = 0;
  }

  /** Somebody holds out a seed. False if there is no room in the hand. */
  receive(kind: string, from: Place): boolean {
    if (this.carried) return false;
    this.carry(kind, from);
    this.onSeed(kind, 'caught');
    return true;
  }

  /** The seed in the hand is forgotten, and so is what has only just been put into the ground. */
  empty(): void {
    this.carried = this.trait = null;
    this.rooting.length = 0;
    this.world.seeds.carry(null);
    for (const { seed } of this.thrown.splice(0)) this.world.seeds.take(seed);
  }

  /** The hand holds a seed for the moss on the back of the young grazer, and is right there. A dear seed is for the ground only: it would be lost up there. */
  get adorns(): boolean {
    const { young } = this.world.wildlife;
    return this.reach?.kind === 'animal' && Boolean(this.reach.who.young) && young.friend && this.carried !== null && !dear(this.trait);
  }

  private adorn(at: Place): void {
    const { world, carried: kind } = this;
    if (!kind) return;
    if (!world.wildlife.young.wear(kind, `#${world.hueAt(at, Math.random()).getHexString()}`)) return this.onSeed(kind, 'full');
    this.carried = this.trait = null;
    world.seeds.carry(null);
    lightRings.begin(at, world.hueAt(at, 0.3), 1.6, 0.5);
    this.later.push({ after: 0.7, run: () => this.onSound('sprout', at, 0) });
    this.onSeed(kind, 'worn');
  }

  /** Throws the seed to where the player looks. */
  private toss(): void {
    const { carried, trait, view, world } = this;
    if (!carried || !view) return;
    // It would only drift about down there.
    if (world.submerged !== null) return this.onSeed(carried, 'kept');
    this.rest = T.rest;
    this.carried = this.trait = null;
    const seed = world.seeds.toss();
    if (dear(trait)) seed.dear = { kind: carried, trait };
    this.thrown.push({ kind: carried, trait, seed, flight: new Flight(seed, view.eye, view.ahead, view.solid, this.air) });
    this.onSeed(carried, 'thrown');
  }

  private readonly air: Below = {
    hit: (from, towards, reach) => this.world.physics.hit(from, towards, reach, this.self),
    water: (at) => this.world.water.levelAt(at.x, at.z, at.y),
  };

  /** Moves what has been thrown. Where one comes down on good ground, it takes root. Anywhere else it stays for a while, and can be picked up. */
  fly(dt: number): void {
    const { thrown, world } = this;
    for (let i = thrown.length - 1; i >= 0 && dt > 0; i--) {
      const { kind, trait, seed, flight } = thrown[i], landing = flight.step(dt, this.air);
      Object.assign(seed, flight.at);
      seed.size += (P.flight.size - seed.size) * (1 - Math.exp(-dt / 0.4));
      if (!landing) continue;
      thrown.splice(i, 1);
      if (landing === 'lost') { world.seeds.take(seed); if (seed.dear) this.onAstray(seed.dear); continue; }
      const why = landing === 'water' ? 'water' : this.settle(kind, seed, trait);
      if (!why) { seed.life = seed.age + 0.8; seed.dear = undefined; continue; }
      Object.assign(seed, { kind, life: seed.age + P.flight.lies });
      if (why === 'water') world.water.splash(seed.x, seed.z, 0.9);
      else lightRings.begin(seed, seed.colour, 1.1, 0.35);
      this.onSeed(kind, 'lies', why);
    }
  }

  /** Puts a thrown seed into the ground where it has come down, or just beside. If nothing works there, says why. */
  private settle(kind: string, { x, y, z }: Place, trait: Trait | null): Refusal | null {
    const { world } = this, grows = (at: Place): Refusal | null => (Math.abs(at.y - world.garden.ground(at)) < 0.2 ? world.planting.refuse(kind, at) : 'bare'), first = grows({ x, y, z });
    if (first !== 'taken' && first !== null) return first;
    if (!first) { this.root(kind, { x, y, z }, trait); return null; }
    for (const r of P.flight.around) for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + r, at = { x: x + Math.sin(a) * r, y, z: z + Math.cos(a) * r }, ground = world.garden.ground(at);
      if (Math.abs(ground - y) > 0.4 || grows({ ...at, y: ground })) continue;
      this.root(kind, { ...at, y: ground }, trait);
      return null;
    }
    return first;
  }

  /** A tree lets go of one large seed, close to the hand that lay on it. */
  private offer(from: Plant, at: Place): void {
    const { world } = this, kind = heir(from.species, from.individual), out = Math.atan2(at.x - from.x, at.z - from.z);
    if (!kind || this.carried) return;
    const place = { x: at.x + Math.sin(out) * 0.45, y: at.y + 0.3, z: at.z + Math.cos(out) * 0.45 };
    world.seeds.release(place, 1, { kind, large: true, colour: world.hueAt(from, from.individual) });
  }

  private plant(at: Place): void {
    const { carried, trait } = this;
    if (!carried) return;
    this.carried = this.trait = null;
    this.world.seeds.carry(null);
    this.root(carried, at, trait);
  }

  /** The ground closes over a seed, and a moment later it sprouts. */
  private root(kind: string, at: Place, trait: Trait | null): void {
    const { world } = this, own = Math.random(), sown: Sown = { kind, x: at.x, y: world.garden.ground(at) - 0.01, z: at.z, yaw: Math.random() * 6.283, hue: Math.random() * 0.55, own, age: 0, ...trait };
    this.rooting.push(sown);
    world.floor.touch(at, world.night);
    lightRings.begin(at, world.hueAt(at, own), 2.6, 0.7);
    this.later.push({ after: 0.7, run: () => { const i = this.rooting.indexOf(sown); if (i < 0) return; this.rooting.splice(i, 1); world.planting.plant(sown); this.onSound('sprout', at, 0); } });
    this.onSeed(kind, 'planted');
  }

  /** A hand that stays on a planted one takes it back. */
  private hold(dt: number, eye: Place, held: boolean): void {
    const h = this.holding;
    if (!h) return;
    const { plant } = h, { world } = this;
    if (!held || this.carried || Math.hypot(plant.x - eye.x, plant.z - eye.z) > T.reach.tree + 0.6 || !world.planting.owns(plant)) { this.holding = null; return; }
    if ((h.since += dt) < P.hold) return;
    const at = { x: plant.x, y: plant.y + 0.25, z: plant.z }, { trait = null } = world.planting.seedOf(plant) ?? {}, kind = world.planting.takeBack(plant, dt);
    if (!kind) return;
    this.holding = null;
    this.rest = T.rest;
    this.carry(kind, at, trait);
    this.onSound('back', at, 0);
    this.onSeed(kind, 'back');
  }

  // ------------------------------------------------------------ answers from further away

  /** Lantern-caps pass a touch on to those around them. */
  private wake(from: Plant): void {
    relay(from, this.world.trees).forEach(({ plant, after }, i, all) => this.later.push({ after, run: () => {
      touchLight.begin(plant, plant, A.lanterns.strength);
      this.onAnswer('lantern', { x: plant.x, y: plant.y + plant.height * 0.7, z: plant.z }, i / Math.max(1, all.length - 1));
    } }));
  }

  /** A gust sets out, and globes let go of their seeds as it passes. */
  private blow(from: Plant): void {
    const { world } = this;
    world.wind.call(from.x, from.z);
    stirred(from, world.plants).forEach(({ plant, after }, i, all) => this.later.push({ after, run: () => {
      touchLight.begin(plant, plant, 0.8);
      this.rise(plant, A.wind.seeds);
      this.onAnswer('globe', { x: plant.x, y: plant.y + plant.height, z: plant.z }, i / Math.max(1, all.length - 1));
    } }));
  }

  /** Seeds of a drift-globe climb into the sky, in the colours of the place. */
  private rise(plant: Plant, count: number): void {
    const at = { x: plant.x, y: plant.y + plant.height * 0.9, z: plant.z };
    for (let i = 0; i < count; i++) this.world.seeds.release(at, 1, { kind: heir(plant.species), colour: this.world.hueAt(plant, (plant.individual + i * 0.37) % 1), rising: true });
  }
}
