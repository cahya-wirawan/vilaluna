import { DataUtils, Frustum, Group, MathUtils, Matrix4, Scene, Sphere, Vector3, type BufferGeometry, type Color, type Mesh, type Object3D, type DataTexture, type PerspectiveCamera, type WebGPURenderer } from 'three/webgpu';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CONFIG } from '../config.ts';
import { trianglesIn } from '../core/thrift.ts';
import { Atmosphere, direction } from '../rendering/atmosphere.ts';
import { createGroundMaterial } from '../rendering/groundMaterial.ts';
import { loadGroundTextures, TEXTURE_FILES, type GroundTextures } from '../rendering/groundTextures.ts';
import { LightWaves } from '../rendering/lightWaves.ts';
import { createNoiseTexture } from '../rendering/noiseTexture.ts';
import { Sky } from '../rendering/sky.ts';
import { Sun } from '../rendering/sun.ts';
import { wetness } from '../rendering/groundMaterial.ts';
import { humField } from '../rendering/humField.ts';
import { Motes } from '../rendering/motes.ts';
import { Rain } from '../rendering/rain.ts';
import { Seeds, type Air } from '../rendering/seeds.ts';
import { FallingStars } from '../rendering/fallingStars.ts';
import { createLampGlow } from '../rendering/lampLight.ts';
import { lightRings } from '../rendering/lightRings.ts';
import { GardenLights } from '../rendering/gardenLights.ts';
import { SeedLight } from '../rendering/seedLight.ts';
import { SongLights } from '../rendering/songLights.ts';
import { nightColour, shadeAt } from '../rendering/night.ts';
import { touchField } from '../rendering/touchField.ts';
import { touchLight } from '../rendering/touchLight.ts';
import { wake } from '../rendering/wake.ts';
import { worldTime } from '../rendering/worldTime.ts';
import { Weather } from './weather.ts';
import { SEASONS, Seasons } from './seasons.ts';
import { YearMesh } from './yearMesh.ts';
import { BudMesh } from './budMesh.ts';
import { growYearTree } from './yearShape.ts';
import { YearTree } from './yearTree.ts';
import { season } from '../rendering/season.ts';
import { Flurry } from '../rendering/flurry.ts';
import { Down } from '../rendering/down.ts';
import { FarStorm } from './farStorm.ts';
import { SeedWind, type Foreign } from './seedWind.ts';
import { leafLight } from '../rendering/plantMaterials.ts';
import { Wind } from '../rendering/wind.ts';
import { between, DayClock, eclipsed, emptyLight, keyHours, lightAt, lightOf, starFrame, sunAt, sunIsLamp } from './day.ts';
import { DreamMesh } from './dreamMesh.ts';
import { Dreams } from './dreams.ts';
import { dream } from '../rendering/dream.ts';
import { planetFrame, placePlanet } from './planet.ts';
import { createMapTexture, Forest } from './forest.ts';
import { heir, SCARCE } from './growth.ts';
import { OpenNight } from './openNight.ts';
import { Places, placesOf } from './places.ts';
import { CarvedMesh } from './carvedMesh.ts';
import { addCarved, carvedBodies, carvedSpots, CarvedStones } from './carvedStones.ts';
import { waitsAt } from './handLamp.ts';
import { LampMesh } from './lampMesh.ts';
import { Lamps, lampBodies, lampSpots, upright } from './lamps.ts';
import { Finds } from './finds.ts';
import { FindMesh } from './findMesh.ts';
import { Planting } from './planting.ts';
import { Guests, type Guest } from './guests.ts';
import type { Bed } from './gardenScore.ts';
import { GardenSong } from './gardenSong.ts';
import { flowersOf, touchable, waveTrees, type Flower, type ForestPlan, type Plant } from './forestPlan.ts';
import { LivingFloor } from './floor.ts';
import { Cave } from './cave.ts';
import { Deep } from './deep.ts';
import type { DeepPlan } from './deepPlan.ts';
import { DEEP_LEVEL, deepAlong, inDeep, inWell } from './deepShape.ts';
import { Underwater } from '../rendering/underwater.ts';
import type { CavePlan } from './cavePlan.ts';
import { caveFloor } from './caveShape.ts';
import { collisionMesh } from './geometry.ts';
import { Garden, type GardenPlan } from './garden.ts';
import { GardenMap } from '../rendering/gardenMap.ts';
import { Crown } from './crown.ts';
import { FirstDay } from './firstDay.ts';
import { LeafSeed } from './leafSeed.ts';
import { addCrown, crownPlants, crownRoot, crownSteps, crownWay } from './crownPlan.ts';
import { FlyingLeaf } from './flyingLeaf.ts';
import { SkyMesh } from './skyMesh.ts';
import { addSkyRocks, skyPlants, skySpots } from './skyPlan.ts';
import { SkyRocks } from './skyRocks.ts';
import { WindPipes } from './windPipes.ts';
import { flankAt, flanksOf, warmAt, type Flank } from './warmAir.ts';
import { Islands, type IslandPlan } from './islands.ts';
import { Lake } from './lake.ts';
import { Land } from './land.ts';
import { LeafBoat, type Helm } from './leafBoat.ts';
import { LeafBoatMesh } from './leafBoatMesh.ts';
import { RippleLilies } from './rippleLilies.ts';
import { unpackMap } from './packed.ts';
import { Physics } from './physics.ts';
import { addRafts, raftSpots, raftUnder } from './rafts.ts';
import { Rocks, type RockRow } from './rocks.ts';
import { SingingStones } from './singingStones.ts';
import { addStones, stoneSpots } from './stoneCircle.ts';
import { Terrain } from './terrain.ts';
import { Rim } from './rim.ts';
import { RimMesh } from './rimMesh.ts';
import { cloudGate, edgeLift } from './cloudAir.ts';
import { addRim, boundaryTop, raiseRim, rimHeight, rimPlants } from './rimPlan.ts';
import { addCave, addDeep, addGarden, addIslands, addPipes, addPoolFloors, addTrunks, gardenPlants, onIsland } from './colliders.ts';
import { pipeSpots, type PipeSpot } from './pipePlan.ts';
import { ValeMesh } from './valeMesh.ts';
import { Water, type FallRow } from './water.ts';
import { Wonders } from './wonders.ts';
import { storeyAloft } from '../wildlife/company.ts';
import { Wildlife, type Presence } from '../wildlife/wildlife.ts';

interface Assets {
  terrain: GLTF;
  rockShapes: GLTF;
  rockRows: { rocks: RockRow[] };
  textures: GroundTextures;
  islands: GLTF;
  islandLeaves: GLTF;
  islandPlan: IslandPlan & { garden: GardenPlan };
  forest: GLTF;
  plan: ForestPlan;
  field: ArrayBuffer;
  water: GLTF;
  falls: { falls: FallRow[] };
  mist: ArrayBuffer;
  grazer: GLTF;
  cave: GLTF;
  cavePlan: CavePlan;
  deep: GLTF;
  deepPlan: DeepPlan;
  vale: GLTF;
}

/** The weather of dreams. */
const FAIR = { rain: 0, mist: 0, storm: 0, lift: 0, parted: 0, bow: 0 };

/** Lifts a light in the sky by up to so many degrees. Close to the horizon it stays where it is, as sunrise and sunset should. */
const raise = (light: Vector3, degrees: number): void => {
  const up = Math.asin(light.y), k = Math.min(1, Math.max(0, up / 0.16)), to = up + degrees * (Math.PI / 180) * k * k * (3 - 2 * k), flat = Math.cos(to) / Math.cos(up);
  light.set(light.x * flat, Math.sin(to), light.z * flat);
};

/** Everything in the scene, assembled once and updated every frame. */
export class World {
  readonly scene = new Scene();
  readonly physics: Physics;
  readonly sun: Sun;
  readonly sky: Sky;
  readonly atmosphere: Atmosphere;
  readonly waves: LightWaves;
  readonly clock: DayClock;
  readonly weather = new Weather();
  /** The time of the year. */
  readonly seasons = new Seasons();
  /** What somebody dreams who has fallen asleep here. */
  readonly dreams = new Dreams();
  private readonly dreamMesh: DreamMesh;
  /** The small tree on the high meadow, which shows it. */
  readonly yearTree: YearTree;
  private readonly yearMesh: YearMesh;
  private readonly budMesh: BudMesh;
  /** Rare days and nights: what the calendar says, the stars that fall, and the flowers that open. */
  readonly wonders: Wonders;
  readonly falling: FallingStars;
  readonly openNight: OpenNight;
  /** All flowers open because somebody has sung the song of the forest, 0..1. */
  serenade = 0;
  /** The notes of that song. */
  readonly songLights: SongLights;
  readonly rain: Rain;
  private readonly motes: Motes;
  /** The storm far away, and what the warm wind brings. */
  readonly farStorm = new FarStorm();
  readonly seedWind: SeedWind;
  private readonly down: Down;
  /** Kinds of plants that have seeds, except for the rare ones. */
  readonly anywhere: readonly string[];
  private readonly flurry: Flurry;
  /** Height of the land below the visitor, slowly. The mist lies on it. */
  private lowland: number | null = null;
  /** A fish has broken the surface. */
  onSplash: (at: { x: number; y: number; z: number }, strength: number) => void = () => {};
  /** Someone steps on one of the great pads. `share`: 0 for the first one of the row, 1 for the last. */
  onPad: (at: { x: number; y: number; z: number }, share: number) => void = () => {};
  /** The same for a leaf on the way up into the crown of the great fan tree. */
  onLeaf: (at: { x: number; y: number; z: number }, share: number) => void = () => {};
  /** Set by photo mode: more or less light on the film. */
  exposure = 1;
  private readonly light = emptyLight();
  private readonly lastFeet = { x: 1e6, z: 1e6 };
  private readonly terrain: Terrain;
  private readonly rocks: Rocks;
  /** The hollow rocks at the edge of the Windmoor, and what the wind plays in them. */
  readonly pipeSpots: readonly PipeSpot[];
  readonly pipes: WindPipes;
  /** The island out over the clouds. */
  readonly isle: IslandPlan['items'][number];
  private readonly valeMesh: ValeMesh;
  private readonly islands: Islands;
  private readonly forest: Forest;
  readonly wind: Wind;
  readonly water: Water;
  readonly land: Land;
  /** The garden aloft, and the bridge to it. */
  readonly garden: Garden;
  /** The hidden cave behind the fall. */
  readonly cave: Cave;
  /** The world below the ponds of the fen, and what all water looks like from within. */
  readonly deep: Deep;
  readonly underwater: Underwater;
  /** Height of the surface above the camera, or null while it is in the air. */
  submerged: number | null = null;
  readonly wildlife: Wildlife;
  readonly floor: LivingFloor;
  readonly noise: DataTexture;
  readonly mist: DataTexture;
  private readonly frustum = new Frustum();
  private readonly looks = new Vector3();
  private readonly projection = new Matrix4();
  private readonly renderer: WebGPURenderer;
  private readonly flowers: Flower[];
  readonly seeds: Seeds;
  /** What the player has planted. */
  readonly planting: Planting;
  /** Who has come to live there. */
  readonly guests: Guests;
  /** The music of the player's garden, and the light that goes around meanwhile. */
  readonly gardenSong: GardenSong;
  readonly gardenLights: GardenLights;
  /** The seed of a parasol leaf, and the leaf that the player grows from it. */
  readonly leafSeed: LeafSeed;
  readonly seedLight: SeedLight;
  /** The light that meets those who have never been here. */
  readonly firstDay: FirstDay;
  /** What there is to find, and what has been found. */
  readonly places: Places;
  /** What only the young grazer knows, until it shows it to a friend. */
  readonly finds: Finds;
  private readonly findMesh: FindMesh;
  /** What somebody who lived here before has left. */
  readonly carved: CarvedStones;
  private readonly carvedMesh: CarvedMesh;
  /** The way up to the ledge on the canyon wall, which they lead to. */
  readonly rim: Rim;
  private readonly rimMesh: RimMesh;
  /** The old lamps in the canyon, and the one that somebody may carry. */
  readonly lamps: Lamps;
  private readonly lampMesh: LampMesh;
  /** Moths come to those that burn. */
  private readonly haunted = new Map<string, () => void>();
  private fishing = 0;
  private close = false;
  private fallen = 0;
  private sung = 0;
  readonly trees: Plant[];
  readonly plants: Plant[];
  /** The singing stones of the Windmoor. */
  readonly stones: SingingStones;
  private readonly rafts = raftSpots();
  private readonly pads: Plant[];
  private pad = -1;
  private readonly air: Air;
  /** Where water comes down. The air rises there. */
  private readonly landings: { x: number; y: number; z: number }[];
  /** Somebody stands on one of the floating rocks that no way leads to. */
  readonly onRock: (at: { x: number; y: number; z: number }) => boolean;
  /** The crown of the great fan tree, and the leaf that carries somebody through the air. */
  readonly crown: Crown;
  readonly leaf: FlyingLeaf;
  /** What waits on the eight floating rocks that no way leads to, and the air that climbs along them. */
  readonly skyRocks: SkyRocks;
  private readonly skyMesh: SkyMesh;
  private readonly flanks: Flank[];
  /** The great leaf that has come loose, and the lilies that its waves wake. */
  readonly boat: LeafBoat;
  readonly lilies: RippleLilies;
  private readonly boatMesh: LeafBoatMesh;
  /** Seconds since a hum or a step has sent light through the leaf. */
  private stirred = 1e3;
  private readonly gaze = new Sphere(new Vector3(), 2.6);
  private readonly eyes = new Vector3();
  private shoals = 0;
  /** All that can only be seen from outside the cave. */
  private readonly outdoors = new Group();

  private constructor(renderer: WebGPURenderer, physics: Physics, assets: Assets, hour: number | undefined) {
    const noise = createNoiseTexture(), field = createMapTexture(assets.field, CONFIG.forest.fieldSize);
    this.noise = noise;
    this.mist = createMapTexture(assets.mist, CONFIG.water.mist.mapSize);
    this.physics = physics;
    this.renderer = renderer;
    this.atmosphere = new Atmosphere(noise);
    season.update(this.seasons);
    this.falling = new FallingStars(this.atmosphere);
    this.sky = new Sky(this.atmosphere, noise, this.falling);
    this.sun = new Sun(this.scene, this.atmosphere);
    this.clock = new DayClock(hour);
    this.wonders = new Wonders(this.clock);
    this.land = new Land(assets.field);
    const isle = (level: number) => (i: number) => collisionMesh(assets.islands.scene.getObjectByName(`island_${i}_lod${level}`) as Mesh), spots = skySpots(assets.islandPlan, isle(0));
    const { garden } = assets.islandPlan, low = this.bare(assets.plan, garden), root = crownRoot(low), high = [garden.plants, rimPlants() as GardenPlan['plants'], crownPlants(root) as GardenPlan['plants'], skyPlants(spots) as GardenPlan['plants'], assets.islandPlan.plants as GardenPlan['plants']].flatMap((plants) => gardenPlants(low, { ...garden, plants })), plan: ForestPlan = { ...low, plants: [...low.plants, ...high] }, map = new GardenMap(garden);
    this.garden = new Garden(garden, this.land, physics, map);
    // Where the garden is, light falls on its floor. The land far below gets none.
    this.waves = new LightWaves(waveTrees(plan), (x, z) => (Math.hypot(x - garden.x, z - garden.z) < garden.radius ? garden.level : this.land.height(x, z)));
    const { atmosphere, waves } = this, ground = { atmosphere, waves, maps: assets.textures, noise, field, garden: map };
    const land0 = createGroundMaterial(ground, 'terrain');
    this.flanks = flanksOf(assets.islandPlan, isle(1));
    this.skyRocks = new SkyRocks(spots);
    this.terrain = new Terrain(assets.terrain, land0, physics);
    this.pipeSpots = pipeSpots((x, z) => this.land.height(x, z));
    this.pipes = new WindPipes(this.pipeSpots);
    this.isle = assets.islandPlan.items.find((i) => i.name === 'dawn')!;
    this.rocks = new Rocks(assets.rockShapes, assets.rockRows.rocks, createGroundMaterial(ground, 'rock', { naturalRock: true }), physics);
    this.dreamMesh = new DreamMesh(atmosphere, noise);
    this.wind = new Wind(noise);
    this.valeMesh = new ValeMesh(assets.vale, this.pipeSpots, { ...ground, wind: this.wind });
    this.forest = new Forest(assets.forest, plan, { ...ground, wind: this.wind }, assets.islandPlan.trees);
    this.islands = new Islands(assets.islands, assets.islandLeaves, assets.islandPlan, { ...ground, wind: this.wind }, spots);
    this.water = new Water(assets.water, assets.falls.falls, garden.pool, { atmosphere, waves, wind: this.wind, noise });
    this.landings = assets.falls.falls.map((f) => ({ x: f.footX, y: f.end, z: f.footZ }));
    this.cave = new Cave(assets.cave, assets.cavePlan, ground, this.water.shading);
    this.underwater = new Underwater(atmosphere, this.water.shading);
    this.water.openBelow(this.underwater);
    this.deep = new Deep(assets.deep, assets.deepPlan, ground, this.underwater, this.water.shading.clock, physics);
    this.rain = new Rain(atmosphere, this.wind, field);
    this.motes = new Motes(atmosphere, this.wind, field, map);
    this.down = new Down(atmosphere, this.wind, field, map);
    this.flurry = new Flurry(atmosphere, this.wind, field, map);
    this.stones = new SingingStones(stoneSpots((x, z) => this.land.height(x, z)), ground);
    this.carved = new CarvedStones(carvedSpots((x, z) => this.land.height(x, z)));
    this.carvedMesh = new CarvedMesh(this.carved, ground, this);
    this.rim = new Rim(physics, (x, z) => this.land.height(x, z));
    this.rimMesh = new RimMesh(this.rim, ground, land0);
    const [yx, yz] = CONFIG.seasons.tree.at, parts = growYearTree((x, z) => this.land.height(yx + x, yz + z));
    this.yearTree = new YearTree(this.land.height(yx, yz), parts.items as unknown as ConstructorParameters<typeof YearTree>[1]);
    this.yearMesh = new YearMesh(this.yearTree, parts, { ...ground, wind: this.wind });
    this.onRock = (at) => at.y > this.land.height(at.x, at.z) + 2 && onIsland(assets.islandPlan, at);
    this.garden.rim = (at) => this.rim.holds(at) || this.crown.holds(at) || this.onRock(at);
    this.lamps = new Lamps(lampSpots((x, z) => this.land.height(x, z)), waitsAt(this.carved.of('farewell'), rimHeight));
    this.lampMesh = new LampMesh(this.lamps, this.rim, noise, atmosphere);
    this.scene.add(createLampGlow());
    this.carved.onWish = () => this.falling.begin(this.wildlife.visitor.yaw);
    this.wildlife = new Wildlife(assets.grazer, this.land, assets.plan, assets.rockRows.rocks, field, { ...ground, wind: this.wind }, (x, z) => this.water.levelAt(x, z), assets.forest, garden, upright((x, z) => this.land.height(x, z)), { aloft: storeyAloft(this.garden, plan.kinds, (x, z) => this.water.levelAt(x, z, garden.level)), plants: () => this.planting.standing }, { foot: root, floor: (at) => Math.max(this.land.height(at.x, at.z), physics.groundHeight(at.x, at.z, at.y + 2.5, true) ?? -99), nest: this.skyRocks.of('nest') });
    this.budMesh = new BudMesh(this.wildlife.cradle, { ...ground, wind: this.wind });
    // Nothing sprouts where the player has planted a tree.
    this.wildlife.cradle.isFree = (at) => this.planting.standing.every((p) => p.aloft || Math.hypot(p.x - at.x, p.z - at.z) > CONFIG.bud.room);
    this.skyMesh = new SkyMesh(this.skyRocks, { ...ground, wind: this.wind });
    this.pipes.gust = (x, z) => this.wind.gustAt(x, z);
    this.skyRocks.gust = (x, z) => this.wind.gustAt(x, z) * Math.min(1, this.wind.strength.value);
    this.wildlife.migrants.shares = this.seasons.share;
    this.wildlife.shoal.onSplash = (x, y, z, strength) => { this.water.burst(x, y, z, strength); this.onSplash({ x, y, z }, strength); };
    const { striders } = this.wildlife.newcomers;
    striders.onRipple = (x, z, strength) => this.water.splash(x, z, strength);
    this.wildlife.herd.onRipple = (x, z, strength) => this.water.splash(x, z, strength);
    this.wildlife.herd.onSpray = (at, high) => this.water.fling(at.x, at.y, at.z, high, 1.9, 1.2, 1.15);
    this.floor = new LivingFloor(this.garden, noise, [...this.wildlife.herd.cast, ...striders.all.map((s) => s.tracks)]);
    this.flowers = flowersOf(plan);
    const all = touchable(plan), { land, wind } = this;
    // The trees on the floating rocks answer a hand like all others. The forest draws them last, so they come last here too.
    const up = touchable({ ...plan, plants: [...plan.plants, ...gardenPlants(low, { ...garden, plants: assets.islandPlan.trees as GardenPlan['plants'] })] }).slice(all.length);
    this.trees = [...all, ...up].filter((p) => p.kind === 'tree');
    this.plants = all.filter((p) => p.kind !== 'tree');
    this.pads = this.rafts.map((r) => this.plants.find((p) => p.species === 'raft' && Math.hypot(p.x - r.x, p.z - r.z) < 0.05)!);
    this.seeds = new Seeds(atmosphere);
    const parasols = this.forest.fields[plan.kinds.findIndex((k) => k.name === 'parasol0')], leaves = crownSteps.map((s) => this.plants.find((p) => p.species === 'step' && Math.hypot(p.x - root.x - s.x, p.y - root.y - s.y, p.z - root.z - s.z) < 0.02)!);
    this.crown = new Crown(root, parasols);
    this.leaf = new FlyingLeaf(parasols);
    this.leafSeed = new LeafSeed(this.crown, parasols, (x, z) => this.land.height(x, z));
    this.crown.onStep = (s, at, i) => this.ringLeaf(leaves[i], at, s.share);
    this.openNight = new OpenNight(this);
    // One seed of every kind there is, wherever it grows.
    const foreign = new Map<string, Foreign>();
    for (const p of all) { const kind = heir(p.species, p.individual); if (kind && !SCARCE.includes(kind)) foreign.set(kind, { kind, from: { x: p.x, y: p.y, z: p.z } }); }
    this.anywhere = [...foreign.keys()];
    this.seedWind = new SeedWind({ seeds: this.seeds, seedAt: (at) => this.seedAt(at), colourAt: (at, shade) => this.colourAt(at, shade), ground: (at) => this.garden.ground({ ...at, y: at.y + 2 }) }, [...foreign.values()]);
    this.gardenLights = new GardenLights(atmosphere);
    this.seedLight = new SeedLight(atmosphere);
    this.firstDay = this.meetNewcomers();
    this.songLights = new SongLights(atmosphere, this.land.height(CONFIG.world.heroTree.x, CONFIG.world.heroTree.z));
    const { stones, spawn } = CONFIG.world, foot = garden.path.filter(([x, y, z]) => y < this.land.height(x, z) + 3.5).map(([x, , z]) => ({ x, z, r: 2.6 }));
    this.places = new Places(placesOf(garden, this.rafts, this.water.foot, { tree: root, onRock: (at) => this.onRock(at) }));
    this.finds = new Finds((x, z) => this.land.height(x, z));
    this.findMesh = new FindMesh(this.finds, (x, z) => this.land.height(x, z), { ...ground, wind: this.wind });
    const { cradle } = this.wildlife;
    this.wildlife.young.sights = () => [...(cradle.state === 'grows' && !cradle.seen ? [{ x: cradle.at.x, z: cradle.at.z, name: 'bud', urgent: true }] : []), ...this.places.left, ...this.finds.left.map((f) => ({ x: f.x, z: f.z, name: f.name, hidden: true }))];
    this.wildlife.young.onScrape = (name, share) => this.finds.scrape(name, share);
    this.planting = new Planting({
      kinds: plan.kinds, fields: this.forest.fields, trees: this.trees, plants: this.plants, flowers: this.flowers, waves,
      keep: [{ x: spawn.x, z: spawn.z, r: 3 }, { x: stones.x, z: stones.z, r: stones.radius + 1.2 }, ...foot, ...this.finds.all.map((f) => ({ x: f.x, z: f.z, r: f.r + CONFIG.finds.keep, all: true })), ...carvedBodies(this.carved.all).map((b) => ({ ...b, r: b.r + 0.9 })), ...lampBodies(this.lamps.old).map((b) => ({ ...b, r: b.r + 0.5 })), { x: yx, z: yz, r: CONFIG.seasons.tree.keep, all: true }, ...CONFIG.bud.places.map(([x, z]) => ({ x, z, r: CONFIG.bud.keep }))],
      below: (at) => this.garden.ground(at),
      green: (at) => (this.garden.below(at) ? 0 : this.garden.within(at) ? this.garden.green(at.x, at.z) : this.garden.aloft(at) ? 0 : land.fertility(at.x, at.z)),
      aloft: (at) => this.garden.aloft({ ...at, y: at.y + 0.1 }),
      post: (x, y, z, radius, aloft) => physics.addPost(x, y, z, radius, aloft),
      block: (trunk, gone, aloft) => this.wildlife.block(trunk, gone, aloft),
      haunt: (at, tree) => this.wildlife.moths.welcome({ ...at, r: tree ? 3 : 2.4, tree }),
    });
    const { lodgers } = this.wildlife.company;
    this.guests = new Guests({ ground: (at) => this.garden.ground({ ...at, y: at.y + 0.3 }), wet: (at) => this.water.levelAt(at.x, at.z, at.y) > this.garden.ground({ ...at, y: at.y + 0.3 }), room: (at) => this.roomAt(at) }, () => this.planting.standing);
    this.guests.onChange = (guest, stay) => lodgers.settle(guest, stay);
    this.guests.find = (guest) => lodgers.find(guest);
    this.gardenSong = new GardenSong(() => this.planting.players, (bed) => this.guestsOf(bed));
    const { cave } = this;
    this.air = { height: (x, z) => (cave.deep ? caveFloor(x, z) : land.height(x, z)), gust: (x, z) => (cave.inside ? 0 : wind.gustAt(x, z)), direction: wind.direction.value, get strength() { return cave.inside ? 0 : Math.min(1.1, wind.strength.value); } };
    addTrunks(physics, low);
    addPipes(physics, this.pipeSpots);
    addTrunks(physics, { ...low, plants: high }, true);
    addGarden(physics, garden);
    addIslands(physics, low, assets.islandPlan, isle(1));
    addSkyRocks(physics, spots);
    addPoolFloors(physics);
    addRafts(physics);
    addCave(physics, ['entry_lod0', 'hall_lod0'].map((name) => collisionMesh(this.cave.group.getObjectByName(name === 'entry_lod0' ? 'cave_entry_0' : 'cave_hall') as Mesh)), assets.cavePlan);
    addDeep(physics, this.deep.rock);
    addStones(physics, this.stones.spots);
    addCarved(physics, this.carved.all);
    addRim(physics);
    addCrown(physics, root, (x, z) => this.land.height(x, z));
    for (const l of this.lamps.old) physics.addPost(l.x, l.y, l.z, 0.07, false);
    physics.addPost(yx, this.yearTree.y, yz, 0.15, false);
    physics.addBoundary(boundaryTop, cloudGate);
    physics.addFence(CONFIG.glide.clouds.fence, -30, 90);
    physics.commit();
    this.boat = new LeafBoat(new Lake(this.land, physics));
    this.lilies = new RippleLilies((x, z) => this.boat.lake.clearance(x, z));
    this.boatMesh = new LeafBoatMesh(this.boat, this.lilies, { ...ground, wind: this.wind });
    this.boat.seen = (x, z) => { this.gaze.center.set(x, CONFIG.world.fen.water, z); return this.gaze.center.distanceTo(this.eyes) < 95 && this.frustum.intersectsSphere(this.gaze); };
    this.boat.wanted = () => this.lilies.asleep;
    this.boat.others = () => this.wildlife.bodies();
    this.scene.fogNode = this.atmosphere.fogNode();
    this.outdoors.name = 'outdoors';
    this.outdoors.add(this.sky.mesh, this.terrain.group, this.valeMesh.group, this.rocks.group, this.islands.group, this.forest.group, this.water.group, this.wildlife.group, this.motes.mesh, this.down.mesh, this.flurry.mesh, this.dreamMesh.group, this.stones.mesh, this.carvedMesh.group, this.rimMesh.group, this.lampMesh.group, this.findMesh.mesh, this.yearMesh.mesh, this.budMesh.mesh, this.boatMesh.mesh, this.skyMesh.group, this.skyMesh.far.mesh, this.rain.mesh, this.songLights.far, this.gardenLights.mesh, this.seedLight.mesh);
    this.scene.add(this.outdoors, this.lampMesh.hand, this.cave.group, this.deep.group, this.floor.prints.mesh, this.seeds.mesh, this.songLights.near);
  }

  /** The light of every hour. The last one is the darkness of an eclipse. */
  private async bakeLight(): Promise<void> {
    await this.sky.bakeDay(this.renderer, this.scene, keyHours.length + 1, (i) => (i < keyHours.length ? this.lightFor(keyHours[i]) : this.lightFor(12.5, { low: 1, sunlight: 0, dark: 1 })));
    this.lightFor(this.clock.hour);
    leafLight.update(this.atmosphere.sunDirection.value, 1e3);
  }

  static async load(renderer: WebGPURenderer, base: string, hour: number | undefined, onProgress: (share: number) => void): Promise<World> {
    const total = TEXTURE_FILES + 19;
    let done = 0;
    const tick = () => onProgress(++done / total);
    const counted = async <T>(p: Promise<T>): Promise<T> => { const v = await p; tick(); return v; };
    const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const get = async (file: string) => {
      const r = await fetch(`${base}assets/${file}`);
      if (!r.ok) throw new Error(`${r.status} while loading ${file}`);
      return r;
    };
    const [physics, terrain, rockShapes, rockRows, islands, islandLeaves, islandPlan, forest, plan, field, water, falls, mist, grazer, cave, cavePlan, deep, deepPlan, vale, textures] = await Promise.all([
      counted(Physics.create()),
      counted(gltf.loadAsync(`${base}assets/terrain.glb`)),
      counted(gltf.loadAsync(`${base}assets/rocks.glb`)),
      counted(get('rocks.json').then((r) => r.json() as Promise<{ rocks: RockRow[] }>)),
      counted(gltf.loadAsync(`${base}assets/islands.glb`)),
      counted(gltf.loadAsync(`${base}assets/islandLeaves.glb`)),
      counted(get('islands.json').then((r) => r.json() as Promise<Assets['islandPlan']>)),
      counted(gltf.loadAsync(`${base}assets/forest.glb`)),
      counted(get('forest.json').then((r) => r.json() as Promise<ForestPlan>)),
      counted(get('field.bin').then((r) => r.arrayBuffer()).then((b) => unpackMap(b, CONFIG.forest.fieldSize)).then((b) => { raiseRim(new Uint16Array(b), (v) => DataUtils.toHalfFloat(v)); return b; })),
      counted(gltf.loadAsync(`${base}assets/water.glb`)),
      counted(get('water.json').then((r) => r.json() as Promise<{ falls: FallRow[] }>)),
      counted(get('mist.bin').then((r) => r.arrayBuffer()).then((b) => unpackMap(b, CONFIG.water.mist.mapSize))),
      counted(gltf.loadAsync(`${base}assets/grazer.glb`)),
      counted(gltf.loadAsync(`${base}assets/cave.glb`)),
      counted(get('cave.json').then((r) => r.json() as Promise<CavePlan>)),
      counted(gltf.loadAsync(`${base}assets/deep.glb`)),
      counted(get('deep.json').then((r) => r.json() as Promise<DeepPlan>)),
      counted(gltf.loadAsync(`${base}assets/vale.glb`)),
      loadGroundTextures(renderer, base, tick),
    ]);
    const world = new World(renderer, physics, { terrain, rockShapes, rockRows, islands, islandLeaves, islandPlan, textures, forest, plan, field, water, falls, mist, grazer, cave, cavePlan, deep, deepPlan, vale }, hour);
    await world.bakeLight();
    return world;
  }

  /** Leaves out small plants where the bridge grows out of the ground. */
  private bare(plan: ForestPlan, { path, width }: GardenPlan): ForestPlan {
    return { ...plan, plants: plan.plants.filter((p) => plan.kinds[p[9]].trunk > 0 || !path.some(([x, y, z]) => Math.hypot(p[0] - x, p[2] - z) < width / 2 + 0.3 && y < p[1] + plan.kinds[p[9]].height * p[4])) };
  }

  /** Sets sky, sun, planet light, stars and exposure for an hour of the day. `rare`: what the planet does to the light of the sun. */
  private lightFor(hour: number, rare: Pick<Wonders, 'low' | 'sunlight' | 'dark'> = { low: 0, sunlight: 1, dark: 0 }): void {
    const A = this.atmosphere, { look } = this.dreams, light = look ? lightOf(look, this.light) : eclipsed(lightAt(hour, this.light), rare.sunlight, rare.dark);
    A.sunlight.value = rare.sunlight;
    A.eclipse.value = rare.dark;
    // Rain clouds take most of the sun and a little of the sky, and mist rises.
    const R = CONFIG.rain, { rain, mist, storm } = look ? FAIR : this.weather, S = CONFIG.weather.storm, W = CONFIG.weather.mist;
    light.power *= 1 - R.sun * rain;
    light.brightness *= 1 - R.sky * rain;
    const E = CONFIG.wonders.eclipse, front = rare.low * (1 - rare.dark);
    const { share } = this.seasons, Y = CONFIG.seasons.look, [r, g, b] = [0, 1, 2].map((i) => SEASONS.reduce((sum, s) => sum + Y.light[s][i] * share[s], 0));
    if (!look) {
      light.lamp.r *= r; light.lamp.g *= g; light.lamp.b *= b;
      light.mist *= SEASONS.reduce((sum, s) => sum + Y.mist[s] * share[s], 0);
    }
    light.mist *= (1 + R.mist * rain) * (1 - (1 - E.day.mist) * front);
    if (sunIsLamp(hour)) {
      light.power *= 1 - (1 - E.day.sun) * front;
      light.ambient *= 1 + (E.day.sky - 1) * front * Math.min(1, light.brightness * 1.3);
    }
    // Morning mist takes a part of the sun as well, and more of it lies on the ground.
    light.power *= 1 - W.sun * mist;
    light.mist *= 1 + W.ground * mist;
    // The clouds of the storm are far away, but the first of them reach over the canyon.
    A.overcast.value = Math.max(rain, storm * S.over);
    A.set(light);
    A.flare.value.set(S.light).multiplyScalar(this.farStorm.light * S.air);
    A.flareDirection.value.copy(this.farStorm.towards as Vector3);
    A.bounce.value.multiplyScalar(1 + (E.day.bounce - 1) * front);
    sunAt(hour, A.sunDirection.value, rare.low);
    starFrame(hour, A.starFrame.value);
    A.planetDirection.value.copy(planetFrame.centre);
    A.lampDirection.value.copy(sunIsLamp(hour) ? A.sunDirection.value : A.planetDirection.value);
    if (look) A.lampDirection.value.copy(A.sunDirection.value.copy(direction(...(CONFIG.dreams[look].sun as [number, number]))));
    if (rare.low > 0 && sunIsLamp(hour)) raise(A.lampDirection.value, E.day.liftDeg * rare.low);
    A.lampDirection.value.y = Math.max(0.03, A.lampDirection.value.y); // never from below, while it fades out
    A.lampDirection.value.normalize();
    A.weather(look ? FAIR : this.weather, this.lowland ?? 0);
    A.clouds(this.skyRocks.sea, this.skyRocks.of('seat').y - CONFIG.skyRocks.sea.below);
    this.scene.environmentIntensity = CONFIG.light.environment * light.ambient * (1 - R.sky * 0.6 * rain) * (1 + S.sky * this.farStorm.light);
    // Eyes get used to the dark of the cave.
    const used = light.exposure + (CONFIG.cave.exposure - light.exposure) * this.cave.adapted;
    this.renderer.toneMappingExposure = (used + (CONFIG.deep.exposure - used) * this.deep.adapted) * this.exposure;
  }

  /**
   * Shows everything, also what is seen only now and then, so that all of it is ready before it is needed. Returns how to undo that.
   * Each copy is a single triangle meanwhile: shaders and buffers get ready all the same, but the graphics chip would need room for
   * all the triangles at once, which took 290 MB in Safari and keeps them for a while. That is too much for an iPad.
   */
  showAll(): () => void {
    const hidden: Object3D[] = [], ranges = new Map<BufferGeometry, number>();
    this.scene.traverse((o) => {
      if (!o.visible) hidden.push(o);
      const { geometry } = o as Partial<Mesh>;
      if (geometry && !ranges.has(geometry)) ranges.set(geometry, geometry.drawRange.count);
    });
    for (const o of hidden) o.visible = true;
    for (const [g, count] of ranges) g.drawRange.count = Math.min(count, 3);
    return () => {
      for (const o of hidden) o.visible = false;
      for (const [g, count] of ranges) g.drawRange.count = count;
    };
  }

  /** Bell flowers near a place, nearest first. */
  flowersNear(at: { x: number; y: number; z: number }, within: number): Flower[] {
    const off = (f: Flower) => Math.hypot(f.x - at.x, f.z - at.z) + (Math.abs(f.y - at.y) > 14 ? 1e3 : 0); // not those on the other level
    return this.flowers.filter((f) => off(f) < within).sort((a, b) => off(a) - off(b));
  }

  /** The light of the first day, and what it has to know about the canyon. The ways on foot are only made for those who meet it. */
  private meetNewcomers(): FirstDay {
    const { wildlife, land, crown, leafSeed } = this, { foot } = crown, { tip } = leafSeed, bells = this.plants.filter((p) => p.species === 'bell' && Math.abs(p.y - land.height(p.x, p.z)) < 1).map((p) => ({ x: p.x, y: p.y + p.height * 0.86, z: p.z })), off = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z);
    return new FirstDay({
      height: (x, z) => land.height(x, z), free: (x, z) => wildlife.onFoot.free(x, z), nearest: (p, home, reach) => wildlife.onFoot.nearest(p, home, reach), clear: (a, b) => wildlife.onFoot.clear(a, b), search: (a, b, limit) => wildlife.onFoot.search(a, b, limit, 300),
      bells: (at, within) => bells.filter((b) => off(b, at) < within).sort((a, b) => off(a, at) - off(b, at)), soil: (at, kind) => this.planting.refuse(kind, at) === null,
      up: crownWay.filter((_, i) => i % 3 === 0 || i === crownWay.length - 1).map((p) => ({ x: foot.x + p.x, y: foot.y + p.y, z: foot.z + p.z })), tip: { x: tip.x, y: tip.y + 0.3, z: tip.z },
      seed: () => (leafSeed.stage === 'lost' ? { x: leafSeed.at.x, y: leafSeed.at.y + 0.15, z: leafSeed.at.z } : null),
    });
  }

  /** Ferns, reeds and flowers around a place. */
  plantsNear(at: { x: number; z: number }, within: number): Plant[] {
    return this.plants.filter((p) => Math.abs(p.x - at.x) < within && Math.abs(p.z - at.z) < within);
  }

  /** Metres to the nearest plant, trunk or boulder, if one is close. */
  private roomAt(at: { x: number; y: number; z: number }): number {
    let room = this.garden.aloft({ ...at, y: at.y + 0.1 }) ? 2 : Math.min(2, this.wildlife.room(at));
    for (const list of [this.plants, this.trees]) for (const p of list) if (Math.abs(p.x - at.x) < 4 && Math.abs(p.z - at.z) < 4 && Math.abs(p.y - at.y) < 3) room = Math.min(room, Math.hypot(p.x - at.x, p.z - at.z) - p.trunk);
    return room;
  }

  /** Height of the ground at a place where grass grows, or null. `at.y`: on which level. */
  meadow(at: { x: number; y: number; z: number }): number | null {
    const { garden, land } = this, { x, z } = at, high = garden.within(at), y = high ? garden.height(x, z) : land.height(x, z);
    return (high ? garden.green(x, z) : land.fertility(x, z)) > 0.35 && this.water.levelAt(x, z, y) < y ? y : null;
  }

  /** Those who have come to live in a garden. */
  guestsOf({ heart }: Bed): Guest[] {
    return this.guests.here.filter((g) => { const { home } = this.guests.all[g]; return home && home.aloft === heart.aloft && Math.hypot(home.x - heart.x, home.z - heart.z) < CONFIG.gardenSong.within + 2; });
  }

  /** The colour that a place, or a plant with its own `individual`, has at night. */
  hueAt(at: { x: number; y: number; z: number }, individual = 0.5): Color {
    return nightColour(at.x, at.y, shadeAt(at.x, at.z, individual));
  }

  /** One of the colours of a region: 0 for the first of the family, 0.5 for the second and 1 for the third. */
  colourAt({ x, y }: { x: number; y: number }, shade: number): Color {
    return nightColour(x, y, shade);
  }

  /** What would grow from a seed that lies on the ground here: more of what stands closest, or what is common in the region. */
  seedAt(at: { x: number; y: number; z: number }): string {
    let best = at.y < -7 ? 'rush0' : at.x > 77 ? 'cushion0' : 'fern0', least = 5;
    for (const p of this.plantsNear(at, 5)) {
      const kind = p.kind === 'tree' || Math.abs(p.y - at.y) > 3 ? null : heir(p.species, p.individual), d = Math.hypot(p.x - at.x, p.z - at.z);
      if (kind && d < least) { least = d; best = kind; }
    }
    return best;
  }

  /** A pod of the tree of the year opens. `whole`: one of its seeds can be caught, and would grow into something from anywhere in the canyon. */
  sow(at: { x: number; y: number; z: number }, whole: boolean): void {
    const hue = this.hueAt(at, (at.x * 7.3) % 1);
    this.seeds.release(at, 2, { colour: hue, rising: true });
    if (whole && this.anywhere.length) this.seeds.release(at, 1, { kind: this.anywhere[Math.floor(Math.random() * this.anywhere.length)], colour: hue });
  }

  /** Light climbs a tree from its foot. At night the trees around it answer. */
  wakeTree(tree: Plant): void {
    touchLight.begin(tree, { x: tree.x, y: tree.y, z: tree.z });
    if (this.night > 0.5) this.waves.begin(tree, undefined, 1);
  }

  /** The great fan tree of the terraces. */
  get heroTree(): Plant {
    return this.trees.find((t) => t.species === 'hero')!;
  }

  /** How far along its row a great pad lies, 0..1. */
  shareOf(pad: Plant): number {
    return Math.max(0, this.pads.indexOf(pad)) / (this.pads.length - 1);
  }

  /** A great pad sinks a little, lights up and sings when someone steps on it. */
  private step(feet: Presence): void {
    const pad = raftUnder(this.rafts, feet);
    if (pad === this.pad) return;
    this.pad = pad;
    if (pad < 0) return;
    const { ring } = CONFIG.answers.pads, plant = this.pads[pad], at = { x: plant.x, y: feet.y, z: plant.z };
    touchLight.begin(plant, at);
    lightRings.begin(at, this.hueAt(plant, plant.individual), ring.reach, ring.strength);
    this.water.splash(at.x, at.z, 1.1);
    this.onPad(at, this.shareOf(plant));
  }

  /** A leaf in the crown of the great fan tree sinks a little under a foot, lights up and rings. */
  ringLeaf(leaf: Plant, at: { x: number; y: number; z: number }, share: number): void {
    const { ring } = CONFIG.crown;
    touchLight.begin(leaf, at);
    lightRings.begin(at, this.hueAt(leaf, leaf.individual), ring.reach, ring.strength);
    this.onLeaf(at, share);
  }

  /** How fast the air rises at a place, in m/s. */
  rising(at: { x: number; y: number; z: number }): number {
    const W = CONFIG.glide.warm;
    return Math.max(W.up * Math.max(warmAt(at, this.landings), this.weather.wind * (1 - this.night) * W.wind), CONFIG.skyRocks.flank.up * flankAt(at, this.flanks), this.skyRocks.lift(at), edgeLift(at));
  }

  /** 0 by day, 1 under the stars. Rain clouds don't count. */
  get night(): number {
    return Math.min(1, this.light.waves);
  }

  /** How much things that shine in the dark can be seen where the player is: like `night`, but it is always dark in the cave, and far down in the water. */
  get dark(): number {
    return this.cave.inside ? 1 : this.deep.inside ? Math.max(this.night, this.deep.adapted) : this.night;
  }

  /** Someone in the water lets a few bubbles go. They rise to the surface, or to the rock above. */
  bubble(at: { x: number; y: number; z: number }, count: number, spread?: number, size?: number): void {
    if (this.submerged === null) return;
    this.deep.plants.bubble(at, this.deep.inside ? Math.min(DEEP_LEVEL, deepAlong(at.x, at.y, at.z, 1)) : this.submerged, count, spread, size);
  }

  /** `ahead`: seconds that have passed besides, because the player turns the time ahead. */
  update(camera: PerspectiveCamera, feet: Presence, dt = 0, ahead = 0): void {
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    worldTime.value += dt;
    // While somebody dreams, the night stands still, and whatever falls rises.
    const { look } = this.dreams, D = CONFIG.dreams;
    if (!look) this.clock.advance(dt);
    dream.share.value = look ? 1 : 0;
    dream.lids.value = this.dreams.lids;
    dream.falls.value += look ? -dt * 0.62 : dt;
    this.wonders.update();
    this.weather.fair = this.wonders.fair;
    this.weather.update(dt, this.clock.hour, this.clock.day);
    this.seasons.update(dt, this.clock.hour, this.clock.day, this.weather.rain);
    season.update(this.seasons);
    this.rain.update(look ? 0 : this.weather.rain);
    wetness.value = Math.max(CONFIG.ground.wetness, this.weather.wet * CONFIG.rain.wetness);
    humField.update();
    touchLight.update();
    lightRings.update();
    this.wind.night.value = this.night;
    this.wind.update(dt, this.weather.wind * (1 - (1 - CONFIG.weather.wind.atNight) * this.night));
    this.stones.update(dt);
    this.cave.update(camera.position, dt);
    const eye = camera.position;
    const sea = look === 'sea', W = D.sea;
    this.underwater.wide.value = sea ? 1 : 0;
    this.underwater.clear.value = sea ? W.clear : 1;
    this.submerged = sea ? W.level : inDeep(eye.x, eye.y, eye.z) || inWell(eye.x, eye.y, eye.z) ? DEEP_LEVEL : this.water.over(eye, this.land.height(eye.x, eye.z) - 0.1);
    this.atmosphere.under.value = this.submerged === null ? 0 : 1;
    if (this.submerged !== null) this.underwater.level.value = this.submerged;
    const eyes = { x: feet.x, y: feet.y + feet.eye, z: feet.z };
    if (sea) this.deep.dreamt(dt, { x: eye.x, y: eye.y, z: eye.z, yaw: this.dreams.yaw, speed: this.dreams.speed });
    else this.deep.update(eye, this.frustum, this.submerged !== null, dt, inDeep(eyes.x, eyes.y, eyes.z) ? { ...eyes, speed: feet.speed, still: feet.sitting ? 1 : 0 } : null);
    this.hideOutdoors(this.cave.deep || this.deep.hidden);
    if (dt > 0) this.step(feet);
    if (dt > 0) this.crown.update(dt, feet.level === 'aloft' && !feet.flies ? feet : null);
    const { firstDay } = this, drawn = firstDay.haunt ?? (firstDay.kept.state === 'leads' && firstDay.next === 'still' ? CONFIG.world.lookout : null);
    this.wildlife.lure = firstDay.lure;
    this.wildlife.moths.draw(drawn && { x: drawn.x, y: ('y' in drawn ? drawn.y : this.land.height(drawn.x, drawn.z) + 1) + 0.5, z: drawn.z, r: 1.7, tree: false });
    this.seedLight.update(camera, this.leafSeed, firstDay, this.night);
    if (dt > 0 && !feet.flies) this.places.update(dt, feet);
    const { wonders } = this, sheltered = this.cave.inside || this.deep.inside;
    this.farStorm.update(dt, this.weather.storm, feet.yaw, sheltered);
    this.sky.storm.update(this.weather.storm, this.farStorm.glows);
    const land = this.land.height(feet.x, feet.z);
    this.lowland = this.lowland === null || Math.hypot(feet.x - this.lastFeet.x, feet.z - this.lastFeet.z) > 6 ? land : this.lowland + (land - this.lowland) * (1 - Math.exp(-dt / CONFIG.weather.mist.follow));
    this.lastFeet.x = feet.x; this.lastFeet.z = feet.z;
    const hour = look ? D[look].hour : this.clock.hour;
    this.bringPlanet(look === 'planet');
    this.lightFor(hour, look ? undefined : wonders);
    const V = CONFIG.haze.valley, vale = look || sheltered ? 0 : MathUtils.smoothstep(-eye.z, -V.from, -V.to);
    this.atmosphere.valley.value = vale;
    this.scene.environmentIntensity *= 1 + V.fill * vale * this.atmosphere.daylight.value;
    // An eclipse comes at midday, when two entries of the table are the same. So one of the two maps is free for the dark.
    const { from, to, share } = between(hour);
    if (wonders.dark > 0 && !look) this.sky.light(from, keyHours.length, wonders.dark);
    else this.sky.light(from, to, share);
    if (dt > 0 && !this.cave.inside && !this.deep.inside) this.falling.update(dt, wonders.shower, feet.yaw);
    this.openNight.update(dt, Math.max(wonders.bloom, this.serenade), feet, this.cave.inside || this.deep.inside);
    this.motes.update(this.atmosphere.stars.value);
    // While the grass is in seed, its down is in the air on every day.
    const { seasons } = this, dry = 1 - this.weather.rain;
    this.down.update(Math.max(this.wind.blow.value, seasons.share.seeds * CONFIG.seasons.down) * (1 - this.night));
    if (look) this.flurry.update(look === 'planet' ? 1 : 0, 0);
    // On the Windmoor some petals are always on their way.
    const loose = CONFIG.seasons.flurry.moor * (sheltered ? 0 : MathUtils.smoothstep(eye.x, 76, 90) * MathUtils.smoothstep(eye.y, 26, 30) * (1 - MathUtils.smoothstep(eye.x, 184, 198)));
    if (!look) this.flurry.update(Math.max(seasons.share.buds, loose) * (1 - 0.85 * this.night) * dry, Math.max(seasons.ice, seasons.rime * 0.6, seasons.share.frost * this.night * 0.5) * dry);
    this.seedWind.update(dt, this.weather.wind * (1 - this.night), feet, this.wind.direction.value, sheltered || this.submerged !== null);
    // Neither rain nor fireflies fall or fly below the surface.
    if (this.submerged !== null) this.rain.mesh.visible = this.motes.mesh.visible = this.down.mesh.visible = this.flurry.mesh.visible = false;
    this.waves.update(dt, this.light.waves);
    this.sky.follow(camera.position);
    this.garden.update(camera.position);
    if (dt > 0) this.planting.update(dt, feet, dt + ahead);
    if (dt > 0) this.guests.update(dt, dt + ahead, { x: camera.position.x, y: camera.position.y, z: camera.position.z, ahead: camera.getWorldDirection(this.looks) });
    if (this.outdoors.visible) this.sun.update();
    this.rocks.update(camera, this.frustum);
    if (dt > 0) this.pipes.update(dt, 1 + 0.5 * this.weather.wind - 0.25 * this.night);
    this.pipes.light.forEach((light, i) => this.valeMesh.states[i].set(light, this.pipes.tone[i], this.pipes.awake[i], 0));
    this.valeMesh.update(camera, this.frustum);
    leafLight.update(this.atmosphere.sunDirection.value, dt);
    this.water.update(camera, this.frustum, feet, dt, this.cave.deep, sea ? null : this.submerged);
    const mirror = this.water.reflection.active ? this.water.reflection.frustum : null;
    this.terrain.update(camera.position, mirror);
    this.islands.update(camera, this.frustum, mirror, this.atmosphere.lampDirection.value);
    this.forest.update(camera, this.frustum, mirror, this.atmosphere.lampDirection.value);
    const { cradle } = this.wildlife;
    cradle.shown = this.finds.known.size;
    // Before the herd: when somebody moves the time to the last night of the bud, the grazers have to know about it before they settle.
    if (dt > 0 && !look) cradle.update(dt, { hour: this.clock.hour, day: this.clock.day, buds: this.seasons.share.buds > 0.5 || this.seasons.mode !== 'natural' }, this.wildlife.visitor);
    this.wildlife.update(camera, this.frustum, mirror, feet, this.night, dt, this.weather.wet, { hour: this.clock.hour, rain: this.weather.rain }, this.weather.storm);
    const { young } = this.wildlife;
    if (dt > 0) this.finds.update(dt, this.wildlife.visitor, young.friend ? young : null);
    this.findMesh.update(camera, this.frustum, dt);
    if (dt > 0) this.yearTree.update(dt, this.wildlife.visitor, this.seasons.now, this.wind.gustAt(this.yearTree.x, this.yearTree.z) * Math.min(1, this.wind.strength.value));
    this.yearMesh.update(camera, this.frustum, this.seasons);
    this.budMesh.update(camera, this.frustum, this.night, dt);
    // The grass bends away below it.
    if (dt > 0 && cradle.size > 0 && Math.hypot(cradle.at.x - feet.x, cradle.at.z - feet.z) < CONFIG.floor.wide / 2) touchField.press(cradle.at.x, cradle.at.z, 0, 0, dt, cradle.size * (1.1 + 1.3 * cradle.open));
    if (dt > 0) this.skyRocks.update(dt, this.wildlife.visitor, { night: this.night, rain: this.weather.rain });
    this.skyMesh.update(camera, this.frustum);
    this.eyes.copy(camera.position);
    this.boatMesh.update(camera, this.frustum, { dt, night: this.night, voice: this.stirred, aboard: this.boat.state === 'carries', hidden: !this.outdoors.visible });
    this.skyMesh.shine(camera, this.night, (1 - this.weather.rain * 0.7) * (1 - 0.6 * this.weather.mist * (1 - this.weather.parted)));
    if (dt > 0) this.remember(dt);
    this.dreamMesh.update(dt, this.dreams);
    this.carvedMesh.update(camera, this.frustum);
    this.rimMesh.update(camera, this.frustum);
    this.lampMesh.update(camera, this.frustum, mirror, { dark: this.dark, night: this.night, now: worldTime.value, wind: this.wind.blow.value, thick: Math.min(1, this.weather.mist * (1 - this.weather.parted) + this.weather.rain * 0.7), hidden: !this.outdoors.visible, also: this.budMesh.shine });
    this.floor.update(feet, this.deep.inside || this.boat.state === 'carries' ? Infinity : this.water.depthAt(feet), this.dark, dt);
    this.seeds.update(dt, this.night, this.air, dt > 0 ? camera : null);
  }

  /** The planet stands where it always stands, or comes near in a dream. */
  private bringPlanet(near: boolean): void {
    if (!near && !this.close) return;
    this.close = near;
    const { planet: P } = CONFIG.sky, { azimuthDeg, elevationDeg: e, radiusDeg: r } = CONFIG.dreams.planet.near, k = this.dreams.near;
    if (near) placePlanet(azimuthDeg, e[0] + (e[1] - e[0]) * k, r[0] + (r[1] - r[0]) * k);
    else placePlanet(P.azimuthDeg, P.elevationDeg, P.radiusDeg);
  }

  /**
   * Moves the wandering leaf. Runs before the player looks around, so that whoever sits on it moves along with it. `helm`: what they
   * want, or null if nobody sits there. `who`: somebody on the land, whom it could come to.
   */
  sail(dt: number, helm: Helm | null, who: { x: number; z: number } | null): void {
    const { boat, lilies, water } = this;
    if (dt <= 0) return;
    boat.faithful = lilies.whole;
    boat.update(dt, helm, who);
    lilies.update(dt, this.night, boat);
    this.stirred += dt;
    const tip = boat.at(1), fast = Math.abs(boat.pace);
    wake.update(tip, boat, boat.voice ? 1.5 : 1);
    if (fast < 0.12 || Math.hypot(boat.x - this.eyes.x, boat.z - this.eyes.z) > 40) return;
    // Reeds make way for it, and fish swim along for a while.
    touchField.fold(tip.x, tip.z, dt, 0.8);
    if ((this.shoals -= dt) > 0 || !helm) return;
    this.shoals = 7;
    const side = boat.at(1.4, Math.sin(water.shading.clock.value) * 1.5);
    this.wildlife.shoal.lure(side.x, side.z);
  }

  /** Light runs through the leaf, from whoever sits on it outwards. */
  stirLeaf(): void { this.stirred = 0; }

  /** What the carved stones wait for, and where they lead to. */
  private remember(dt: number): void {
    const { carved, rim, falling, cave, weather, clock, night } = this, { visitor } = this.wildlife;
    if (falling.total > this.fallen) carved.struck();
    if (cave.sung > this.sung) carved.sung(cave.sung - this.sung);
    this.fallen = falling.total;
    this.sung = cave.sung;
    carved.update(dt, visitor, { wet: weather.wet, mist: weather.mist, rain: weather.rain, hour: clock.hour, night });
    rim.update(dt, visitor, { left: carved.left, night, known: carved.known });
    const { lamps } = this, { hand } = lamps, { moths, shoal } = this.wildlife;
    // It is theirs until somebody knows their whole story.
    hand.ready = carved.whole;
    lamps.update(dt);
    for (const l of lamps.old) {
      const free = this.haunted.get(l.name), M = CONFIG.lamps.moths;
      if (l.lit && !free) this.haunted.set(l.name, moths.welcome({ x: l.x, y: l.y + M.up, z: l.z, r: M.r, tree: true }));
      else if (!l.lit && free) { free(); this.haunted.delete(l.name); }
    }
    // Fish come to a light above the water.
    if (!hand.out || this.dark < 0.4 || (this.fishing -= dt) > 0) return;
    const { every, within } = CONFIG.lamps.hand.fish, { heart } = hand, level = this.water.levelAt(heart.x, heart.z, heart.y);
    if (heart.y - level < within && shoal.lure(heart.x, heart.z)) this.fishing = every;
    else this.fishing = 0.5;
  }

  /** Deep in the cave nothing of the forest can be seen, so neither it nor its shadows are drawn. */
  private hideOutdoors(hide: boolean): void {
    if (this.outdoors.visible === !hide) return;
    this.outdoors.visible = !hide;
    this.atmosphere.enclosed.value = hide ? 1 : 0;
    this.sun.pause(hide);
  }

  /** Triangles in the view of the last update, without shadows and mirror images. */
  triangles(camera: PerspectiveCamera): number {
    return trianglesIn(this.scene, camera, this.frustum);
  }

  /** Draws the mirror image in the nearest pool. Runs just before the main view. */
  reflect(): void {
    this.wildlife.simulate(this.renderer);
    this.water.reflection.render(this.renderer, this.scene, this.sun);
  }
}
