import { handheld } from '../core/device.ts';
import { Pulse } from './pulse.ts';
import { CONFIG } from '../config.ts';
import { watercourse } from '../world/terrainShape.ts';
import type { World } from '../world/world.ts';
import { caveDepth } from '../world/caveShape.ts';
import type { DeepReach } from '../world/deepAnswers.ts';
import type { Piece, Singer } from '../world/forestSong.ts';
import type { Melody } from '../world/melody.ts';
import { Cavern } from './cavern.ts';
import { Creatures } from './creatures.ts';
import { Depths } from './depths.ts';
import { Engine, type Place } from './engine.ts';
import { Harmony } from './harmony.ts';
import { Music, type Setting } from './music.ts';
import { Nature } from './nature.ts';
import { Singers } from './singers.ts';
import { Voice, type Tone, type Touched } from './voice.ts';
import { WeatherSounds } from './weather.ts';
import { WonderSounds } from './wonders.ts';
import type { Find, Why } from '../world/finds.ts';
import type { SkySecret, SkyWhy } from '../world/skyRocks.ts';
import type { Season } from '../world/seasons.ts';
import type { YearWhy } from '../world/yearTree.ts';
import type { CarvedStone } from '../world/carvedStones.ts';
import { CarvingSounds } from './carvings.ts';
import { CradleSounds } from './cradle.ts';
import { FindSounds } from './finds.ts';
import { GardenSounds } from './garden.ts';
import { SkyRockSounds } from './skyRocks.ts';
import { SeasonSounds } from './seasons.ts';
import { DreamSounds } from './dreams.ts';
import type { Dream } from '../world/dreams.ts';
import { FlightSounds, type FlightSound } from './flight.ts';
import { SparkSounds, type SparkSound } from './spark.ts';
import { SailingSounds, type SailingSound } from './sailing.ts';
import { LampSounds, type LampSound } from './lamps.ts';
import { PipeSounds } from './pipes.ts';
import { CloudwingSounds } from './cloudwings.ts';
import type { PipeWhy } from '../world/windPipes.ts';

const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export interface Volumes { master: number; music: number; nature: number; animals: number }
export interface Hearing { eye: Place; ahead: Place; feet: Place; still: number; speed: number; wade: number; brisk: boolean; /** How fast the air passes, 0..1: on the back of the great ray, or below a leaf. */ flight: number }

/** Everything there is to hear. Silent, and without an audio context, until `start`. */
export class Soundscape {
  private readonly world: World;
  private volumes: Volumes;
  private ctx: AudioContext | null = null;
  private engine: Engine | null = null;
  private nature!: Nature;
  private creatures!: Creatures;
  private music!: Music;
  private voice!: Voice;
  private cavern!: Cavern;
  private depths!: Depths;
  private wonders!: WonderSounds;
  private weather!: WeatherSounds;
  private finds!: FindSounds;
  private skyRocks!: SkyRockSounds;
  private seasons!: SeasonSounds;
  private cradle!: CradleSounds;
  private dreams!: DreamSounds;
  private carvings!: CarvingSounds;
  private lamps!: LampSounds;
  private pipes!: PipeSounds;
  private cloudwings!: CloudwingSounds;
  private flights!: FlightSounds;
  private sparks!: SparkSounds;
  private sailing!: SailingSounds;
  private gardens!: GardenSounds;
  private singers: Singers | null = null;
  /** Pieces of the song of the forest that the player has sung. */
  known: () => readonly Piece[] = () => [];
  private pulse: Pulse | null = null;
  /** Behind a menu, and while somebody sings. */
  private behind = false;
  private hushed = false;
  private wait = 0;
  private stride = 0;
  private ears: Place = { x: 0, y: 0, z: 0 };

  constructor(world: World, volumes: Volumes) {
    this.world = world;
    this.volumes = volumes;
  }

  /** Must run inside a click, or the browser keeps it silent. */
  start(): void {
    if (this.pulse) return this.pulse.touch();
    this.begin();
    const pulse = this.pulse = new Pulse(() => this.ctx!, () => this.begin(), handheld);
    document.addEventListener('visibilitychange', () => (document.hidden ? pulse.leave() : pulse.back()));
    // A finger counts when it is lifted.
    for (const kind of ['pointerup', 'touchend', 'keydown']) addEventListener(kind, () => pulse.touch(), { capture: true, passive: true });
  }

  /** The first sound, or a new one in place of one that fell silent. What was hummed last stays in the music. */
  private begin(): void {
    const old = this.ctx, motif = old ? [...this.voice.motif] : [];
    if (old) void old.close().catch(() => {});
    this.ctx = new AudioContext({ latencyHint: 'playback' });
    this.build(this.ctx, motif);
    if (old) {
      this.engine!.rise(this.behind);
      this.music.hush(this.hushed);
    }
    void this.ctx.resume().catch(() => {});
  }

  /** Separate from `start`, so that tests can render the sound faster than time. */
  build(ctx: BaseAudioContext, motif: readonly number[] = []): Engine {
    const { world } = this, e = new Engine(ctx), harmony = new Harmony();
    this.engine = e;
    this.voice = new Voice(e, harmony);
    this.voice.motif.push(...motif);
    this.nature = new Nature(e, harmony, world.water.falls, watercourse(), world.land, world.garden);
    this.creatures = new Creatures(e, harmony, world.wildlife, this.voice.motif);
    this.music = new Music(e, harmony, this.voice.motif, () => this.known());
    this.singers = new Singers(e, harmony);
    this.cavern = new Cavern(e, harmony, world.cave);
    this.cavern.onDrip = (at) => world.water.splash(at.x, at.z, 0.55);
    const { deep } = world;
    this.depths = new Depths(e, harmony, deep, this.voice.motif);
    deep.answers.onBell = (at, bell, strength) => this.depths.bell(at, bell, strength);
    deep.lanterns.onBeat = () => { const near = [...deep.lanterns.all].sort((a, b) => Math.hypot(a.x - this.ears.x, a.z - this.ears.z) - Math.hypot(b.x - this.ears.x, b.z - this.ears.z))[0]; this.depths.beat(near, deep.lanterns.together); };
    deep.whale.onSing = (seconds, why) => this.depths.song(seconds, why, () => deep.whale);
    this.wonders = new WonderSounds(e, harmony);
    this.weather = new WeatherSounds(e, harmony);
    this.finds = new FindSounds(e, harmony);
    this.skyRocks = new SkyRockSounds(e, harmony);
    this.seasons = new SeasonSounds(e, harmony);
    this.cradle = new CradleSounds(e, harmony);
    this.dreams = new DreamSounds(e, harmony);
    const { skyRocks } = world, near = (at: Place, far: number) => Math.hypot(at.x - this.ears.x, at.y - this.ears.y, at.z - this.ears.z) < far;
    skyRocks.onString = (i, at, loud) => { if (near(at, 60)) this.skyRocks.string(i, at, loud); };
    skyRocks.onCup = (i, at, tips) => { if (near(at, 40)) this.skyRocks.cup(i, at, tips); };
    skyRocks.onStep = (at) => this.skyRocks.step(at);
    skyRocks.onBreath = (at, deep) => this.skyRocks.breath(at, deep);
    skyRocks.onRound = (secret, i) => this.skyRocks.round(secret, i);
    this.carvings = new CarvingSounds(e, harmony);
    this.lamps = new LampSounds(e, harmony);
    this.pipes = new PipeSounds(e, harmony, world.pipes);
    this.cloudwings = new CloudwingSounds(e, harmony, world.wildlife.cloudwings);
    this.flights = new FlightSounds(e, harmony);
    this.sparks = new SparkSounds(e, harmony);
    this.sailing = new SailingSounds(e, harmony);
    this.gardens = new GardenSounds(e, harmony);
    world.openNight.onOpen = (flower) => this.voice.flower(flower, 0.05, Math.floor(flower.individual * 8));
    world.cave.onSing = (at, voice, strength) => this.cavern.sing(at, voice, strength);
    world.onSplash = (at, strength) => this.nature.splash(at, strength);
    world.onPad = (at, share) => { this.voice.pad(at, share); this.nature.splash(at, 0.22); };
    world.onLeaf = (at, share) => this.flights.step(at, share, Math.round(share * 102));
    world.stones.onSing = (at, step, first, note) => { if (Math.hypot(at.x - this.ears.x, at.z - this.ears.z) < CONFIG.answers.stones.hears) this.voice.stone(at, step, first, note); };
    world.waves.onBegin = () => { if (world.waves.amount.value > 0.4) this.music.swell(); };
    e.volume(this.volumes);
    return e;
  }

  get running(): boolean {
    return this.engine !== null;
  }

  volume(v: Volumes): void {
    this.volumes = v;
    this.engine?.volume(v);
  }

  /** Quieter while a menu is open. */
  menu(open: boolean): void {
    this.behind = open;
    this.engine?.duck(open);
  }

  /** `tone`: which note, or how high the player looks. */
  hum(on: boolean, tone?: Tone): void {
    if (!this.engine) return;
    if (on) this.voice.begin(tone);
    else this.voice.end();
  }

  /** The look goes up or down while the player hums. */
  lean(tone: Tone): void {
    if (this.engine) this.voice.lean(tone);
  }

  /** A plant or a seed hums the tune that it knows. What it returns lets it fall silent. */
  recall(melody: Melody, at: Place, loud = 1, lead = 0.05): () => void {
    return this.engine ? this.voice.recall(melody, at, loud, lead) : () => {};
  }

  /** A garden that plays. */
  garden(play: (voices: GardenSounds) => void): void {
    if (this.engine) play(this.gardens);
  }

  /** The song of the forest: the music steps back while somebody sings it. */
  hush(on: boolean): void {
    this.hushed = on;
    if (this.engine) this.music.hush(on);
  }

  /** Somebody sings a piece of the song of the forest, `lead` seconds from now. What it returns lets them fall silent. */
  sing(who: Singer | 'young', piece: Piece, lead: number, at: () => Place, loud = 1): () => void {
    return this.singers?.sing(who, piece, lead, at, loud) ?? (() => {});
  }

  /** The player has found a note of it. */
  found(note: number, at: Place): void {
    this.singers?.found(note, at);
  }

  /** The great tree plucks a string. */
  string(note: number, at: Place, loud = 1): void {
    this.singers?.string(note, at, loud);
  }

  /** Everybody sings, on one long chord. */
  chord(seconds: number, share: number, last: boolean): void {
    this.singers?.chord(seconds, share, last);
  }

  flower(at: Place, seconds: number, index: number): void {
    if (this.engine) this.voice.flower(at, seconds, index);
  }

  /** The touch key. Animals, lamps and hidden places have voices of their own. */
  touch(kind: 'animal' | 'spark' | 'rolled' | 'leafseed' | 'bare' | 'graft' | 'shoot' | 'bud' | 'ride' | 'find' | 'sky' | 'year' | 'lamp' | 'ember' | 'handlamp' | 'pipe' | 'step' | 'parasol' | 'keepsake' | 'surface' | 'boat' | 'ashore' | 'overboard' | 'lily' | DeepReach['kind'] | Touched, at: Place, size: number): void {
    if (!this.engine || kind === 'animal' || kind === 'spark' || kind === 'rolled' || kind === 'leafseed' || kind === 'bare' || kind === 'graft' || kind === 'shoot' || kind === 'bud' || kind === 'ride' || kind === 'find' || kind === 'sky' || kind === 'year' || kind === 'lamp' || kind === 'ember' || kind === 'handlamp' || kind === 'step' || kind === 'parasol' || kind === 'keepsake' || kind === 'boat' || kind === 'ashore' || kind === 'overboard' || kind === 'lily' || kind === 'pipe') return;
    if (kind === 'surface' || kind === 'whale' || kind === 'drifter' || kind === 'waterbell' || kind === 'anemone' || kind === 'shelf' || kind === 'weed' || kind === 'sap' || kind === 'sand') return this.depths.touch(kind, at);
    this.voice.touch(kind, at, size);
    if (kind === 'water' || kind === 'spring' || kind === 'raft') this.nature.splash(at, 0.3);
  }

  /** Someone goes below the surface, or comes up again. */
  through(at: Place, down: boolean): void {
    if (!this.engine) return;
    this.depths.through(at, down);
    this.nature.splash(at, down ? 0.5 : 0.35);
  }

  /** Bubbles that somebody lets go. */
  bubbles(at: Place, count: number): void {
    if (this.engine) this.depths.bubbles(at, count);
  }

  /** A star falls over the canyon. */
  star(from: Place, to: Place, seconds: number, great: boolean): void {
    if (this.engine) this.wonders.star(from, to, seconds, great);
  }

  /** The planet takes the light of the sun away, or gives it back. */
  eclipse(over: boolean): void {
    if (!this.engine) return;
    if (over) this.wonders.light();
    else this.wonders.shade();
  }

  /** Thunder, from very far away. `from`: a direction. */
  thunder(from: { x: number; z: number }, strength: number): void {
    if (this.engine) this.weather.thunder(from, strength);
  }

  /** Something that the young grazer has shown wakes up, or answers. */
  find(find: Find, why: Why): void {
    if (this.engine) this.finds.answer(find, why);
  }

  /** Something on one of the floating rocks wakes up. Without `why`, somebody has just found it. */
  skyRock(secret: SkySecret, why?: SkyWhy): void {
    if (!this.engine) return;
    if (why) this.skyRocks.answer(secret, why); else this.skyRocks.found(secret);
  }

  /** The tree of the year wakes. */
  yearTree(at: Place, season: Season, why: YearWhy): void {
    if (this.engine) this.seasons.wakes({ x: at.x, y: at.y + 1.6, z: at.z }, season, why);
  }

  /** A drop, a pod or a chime of the tree of the year. */
  yearNote(season: Season, index: number, at: Place, loud: number): void {
    if (this.engine) this.seasons.note(season, index, at, loud);
  }

  /** Somebody has turned the year on. */
  yearTurns(at: Place, next: Season): void {
    if (this.engine) this.seasons.turns({ x: at.x, y: at.y + 1.6, z: at.z }, next);
  }

  /** The great bud. `share`: how near it is to opening for a beat, and how many seconds it takes to open. */
  bud(at: Place, what: 'beat' | 'hand' | 'hum' | 'sprouts' | 'opens', share = 0): void {
    if (!this.engine) return;
    const heart = { x: at.x, y: at.y + 0.9, z: at.z };
    if (what === 'beat') this.cradle.beat(heart, share);
    else if (what === 'sprouts') this.cradle.sprouts(heart);
    else if (what === 'opens') this.cradle.opens(heart, share);
    else this.cradle.answers(heart, what);
  }

  /** Somebody falls asleep, dreams, and wakes up. */
  slumber(what: 'drowsy' | 'begin' | 'wake', soft = true): void {
    if (!this.engine) return;
    if (what === 'drowsy') this.dreams.drowsy();
    else if (what === 'begin') this.dreams.begin();
    else this.dreams.wake(soft);
  }

  /** The planet of the dream rings. `soft`: it answers a hum. */
  planet(at: Place, soft = false): void {
    if (this.engine) this.dreams.rings(at, soft);
  }

  /** Somebody picks up what a dream has left. */
  keepsake(dream: Dream, at: Place): void {
    if (this.engine) this.dreams.keep(dream, at);
  }

  /** The picture on a carved stone begins to show, or somebody sees it for the first time. */
  carving(stone: CarvedStone, seen: boolean): void {
    if (!this.engine) return;
    if (seen) this.carvings.seen(stone); else this.carvings.show(stone);
  }

  /** The way up to the rim. */
  way(what: 'comes' | 'lands' | 'step' | 'lamp', at: Place, index = 0): void {
    if (this.engine) this.carvings.way(what, at, index);
  }

  /** One of the singing rocks gets a note, the great gust reaches it, or all of them begin to play. */
  pipe(index: number, first: boolean, why: PipeWhy | 'wave'): void {
    if (!this.engine) return;
    if (why === 'wave') this.pipes.wave(index); else this.pipes.note(index, first, why);
  }
  edgePlays(seconds: number): void {
    if (this.engine) this.pipes.play(seconds);
  }
  edgeStops(): void {
    if (this.engine) this.pipes.stop();
  }

  /** Something about a lamp. `index`: which of them, while light runs from one to the next. */
  lamp(what: LampSound, at: Place, index = 0): void {
    if (this.engine) this.lamps.play(what, at, index);
  }

  /** The small light of the first day. */
  spark(what: SparkSound, at: Place): void {
    if (this.engine) this.sparks.play(what, at);
  }

  /** The leaf that carries somebody through the air. */
  leaf(what: FlightSound, at: Place): void {
    if (this.engine) this.flights.play(what, at);
  }

  /** The leaf that carries somebody over the water. `hard`: how hard it touches a shore, 0..1. */
  boat(what: SailingSound, at: Place, hard?: number): void {
    if (this.engine) this.sailing.play(what, at, hard);
  }

  /** A ripple lily opens. `step`: how many of its group are open already. */
  lily(at: Place, step: number, group: number): void {
    if (this.engine) this.sailing.lily(at, step, group);
  }

  /** A whole group of them is open. */
  lilies(at: Place, whole: boolean, again: boolean): void {
    if (this.engine) this.sailing.chord(at, whole, again);
  }

  /** A rainbow stands over the canyon. */
  rainbow(): void {
    if (this.engine) this.weather.bow();
  }

  /** The whole cave wakes up. */
  swell(): void {
    if (this.engine) this.cavern.swell();
  }

  /** Something further away answers a hand. */
  answer(kind: 'lantern' | 'globe' | 'root' | 'spring', at: Place, share: number): void {
    if (!this.engine) return;
    this.voice.answer(kind, at, share);
    if (kind === 'spring') this.nature.splash(at, 0.6);
  }

  update(h: Hearing, dt: number): void {
    this.pulse?.tick(performance.now() / 1000);
    const e = this.engine, { world } = this;
    if (!e || dt <= 0) return;
    e.listen(h.eye, h.ahead);
    this.ears = h.eye;
    this.dreams.tick(world.dreams.look, dt);
    this.stride += h.speed * dt;
    const pace = h.brisk ? 1.05 : 0.8;
    if (h.speed < 0.2 || world.submerged !== null) this.stride = pace * 0.6;
    else if (this.stride > pace) { this.stride -= pace; this.nature.step(h.feet, h.wade, h.brisk); }
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.1;

    const { hour } = world.clock, night = world.night, tree = CONFIG.world.heroTree, { rain, mist, parted } = world.weather;
    const { x, y, z } = h.feet, moor = smooth(26.6, 29.4, y) * smooth(70, 84, x), fen = smooth(-5, -9.5, y);
    let water = 1e9;
    for (const p of CONFIG.world.pools) water = Math.min(water, Math.max(0, Math.hypot(p.x - x, p.z - z) - Math.max(p.rx, p.rz)));
    const indoors = world.cave.inside ? smooth(0.12, 0.85, caveDepth(h.eye.x, h.eye.z)) : 0;
    const setting: Setting = {
      hour, night, rain, still: h.still, day: clamp(1 - night) * smooth(5, 9, hour) * smooth(20.5, 17, hour),
      tree: smooth(26, 7, Math.hypot(tree.x - x, tree.z - z)) * (1 - indoors), water: Math.max(smooth(13, 2, water), fen * 0.85), open: smooth(2, 14, y - 8),
      moor, fen,
    };
    const under = world.submerged === null ? 0 : 1, far = world.deep.inside ? smooth(-14, -21, h.eye.y) : 0;
    e.enclose(indoors, under, far);
    this.depths.tick(under, far, h.speed);
    this.depths.follow();
    e.deepen(h.still, mist * (1 - 0.7 * parted));
    this.cavern.tick(indoors);
    this.nature.tick({ ...h.eye, gust: world.wind.gustAt(x, z), rain, night, moor, fen, air: Math.min(1, h.flight) });
    this.creatures.tick(h.eye);
    this.sailing.tick(0.1, { x: world.boat.x, y: CONFIG.world.fen.water, z: world.boat.z }, h.flight < 0 ? 0 : world.boat.pace, h.eye);
    this.singers?.tick();
    this.gardens.tick();
    this.pipes.tick(h.eye, 0.1);
    this.cloudwings.tick(h.eye);
    this.music.tick(setting);
  }
}
