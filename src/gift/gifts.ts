// Seeds from friends: where they wait, that none of them gets lost, and who sings the tunes that came with them.
import type { Soundscape } from '../audio/soundscape.ts';
import { CONFIG } from '../config.ts';
import { lightRings } from '../rendering/lightRings.ts';
import type { Seed } from '../rendering/seeds.ts';
import { touchField } from '../rendering/touchField.ts';
import { touchLight } from '../rendering/touchLight.ts';
import { worldTime } from '../rendering/worldTime.ts';
import type { Plant } from '../world/forestPlan.ts';
import { recallTrait, sowable, type Heirloom } from '../world/growth.ts';
import { secondsOf, type Melody } from '../world/melody.ts';
import type { World } from '../world/world.ts';
import type { Opened } from './letter.ts';

const G = CONFIG.gift, W = G.waits, S = G.sings;
type Place = { x: number; y: number; z: number };
/** What has become of a link: a new gift, one that waits already, one that has been here before, no room, or it can't be opened. */
export type Arrival = 'new' | 'waiting' | 'known' | 'full' | 'broken' | 'newer';
/** How many links it remembers, so that none of them brings the same seed twice. */
const KNOWN = 60;

export class Gifts {
  /** The plant or the seed that sings just now, and for how much longer. */
  private song: { left: number; stop: () => void } | null = null;
  private readonly known: string[] = [];
  /** Somebody else sings, and the music makes room for them. */
  others: () => boolean = () => false;
  /** Seeds that float where gifts arrive: the place of each one, and when it sings and shines next. */
  private readonly here = new Map<Seed, { spot: number; at: Place; calls: number; ring: number; around: Seed[] }>();
  /** When each plant may sing again. */
  private readonly rests = new WeakMap<Plant, number>();
  private readonly world: World;
  private readonly sound: Soundscape;

  constructor(world: World, sound: Soundscape) {
    this.world = world;
    this.sound = sound;
    world.seeds.onFade = (what) => this.await(what);
  }

  /** How many wait to be picked up. */
  get waiting(): number { return this.here.size; }

  /** What to remember until the next visit. */
  get kept(): { waiting: Heirloom[]; known: string[] } { return { waiting: this.world.seeds.heirlooms, known: [...this.known] }; }

  restore(kept: unknown): void {
    this.clear();
    const { waiting, known } = (kept ?? {}) as { waiting?: unknown; known?: unknown };
    if (Array.isArray(known)) this.known.push(...known.filter((c): c is string => typeof c === 'string' && c.length < 100).slice(-KNOWN));
    if (!Array.isArray(waiting)) return;
    for (const w of waiting.slice(0, W.most * 2) as Partial<Heirloom>[]) {
      const trait = recallTrait(w?.trait);
      if (trait && typeof w.kind === 'string' && this.grows(w.kind)) this.await({ kind: w.kind, trait });
    }
  }

  clear(): void {
    this.hush();
    for (const seed of [...this.world.seeds.lying]) if (seed.dear) this.world.seeds.take(seed);
    for (const { around } of this.here.values()) for (const s of around) this.world.seeds.take(s);
    this.here.clear();
    this.known.length = 0;
  }

  private grows(kind: string): boolean { return sowable(kind) && this.world.planting.kinds.some((k) => k.name === kind); }

  /** Somebody has followed a link. Nothing changes unless there is a sound gift in it. */
  receive(opened: Opened): Arrival {
    if ('why' in opened) return opened.why;
    const { gift: { kind, own, hue, melody }, code } = opened;
    if (!this.grows(kind)) return 'broken';
    if (this.known.includes(code)) return this.world.seeds.heirlooms.some((h) => h.trait.gift && h.kind === kind && h.trait.own === own && h.trait.hue === hue) ? 'waiting' : 'known';
    if (this.waiting >= W.most) return 'full';
    this.known.push(code);
    if (this.known.length > KNOWN) this.known.shift();
    this.await({ kind, trait: { own, hue, gift: true, ...(melody.length && { melody }) } });
    return 'new';
  }

  /** A seed that must not get lost waits a little ahead of where visits begin. */
  await(what: Heirloom): void {
    const { world, here } = this, taken = new Set([...here.values()].map((h) => h.spot));
    let spot = 0;
    while (taken.has(spot)) spot++;
    // The first one in the middle, the others to its left and right in turn, on a shallow arc.
    const side = Math.ceil(spot / 2) * (spot % 2 ? 1 : -1) * W.apart, x = W.x + side, z = W.z + side * side * 0.07, at = { x, y: world.land.height(x, z) + W.height, z };
    const colour = world.hueAt(at, what.trait.own), around = spot < W.around.gifts ? Array.from({ length: W.around.count }, () => world.seeds.lay(at, null, colour, Infinity, W.around.size)) : [];
    here.set(world.seeds.lay(at, what.kind, colour, Infinity, W.size, what), { spot, at, calls: 1.5, ring: 0.5 + spot * 0.8, around });
  }

  get singing(): boolean { return this.song !== null; }

  /** Lets something hum its tune, and returns how long that takes. `plant`: it lights up meanwhile. */
  sing(melody: Melody, at: Place, plant: Plant | null = null, loud = S.loud): number {
    this.hush();
    if (!melody.length) return 0;
    const seconds = secondsOf(melody);
    this.sound.hush(true);
    this.song = { left: seconds + 0.8, stop: this.sound.recall(melody, at, loud) };
    if (plant) touchLight.begin(plant, at, S.light);
    lightRings.begin(at, this.world.hueAt(at, 0.4), 3.2, 0.4);
    return seconds;
  }

  /** The heart of a plant, where its voice comes from. */
  static heart(p: Plant): Place { return { x: p.x, y: p.y + Math.min(2.4, p.height * 0.75), z: p.z }; }

  /** Lets a plant of the player's own hum the tune that it knows. Returns the seconds. */
  play(plant: Plant): number {
    const { trait } = this.world.planting.seedOf(plant) ?? {}, melody = trait?.melody;
    if (!melody) return 0;
    this.rests.set(plant, worldTime.value + S.every[0]);
    return this.sing(melody, Gifts.heart(plant), plant, S.asked);
  }

  /** Whoever hums falls silent. */
  hush(): void {
    if (!this.song) return;
    this.song.stop();
    this.song = null;
    this.sound.hush(this.others());
  }

  /** `free`: nobody else sings, and the player is out there with their thoughts. */
  update(dt: number, eye: Place, free: boolean): void {
    const { world, here } = this, t = worldTime.value;
    if (this.song && this.others()) this.hush();
    if (this.song && (this.song.left -= dt) <= 0) { this.song = null; this.sound.hush(false); }
    if (dt <= 0) return;
    const lying = here.size ? new Set(world.seeds.lying) : null;
    for (const [seed, h] of here) {
      if (!lying!.has(seed)) {
        // Somebody has taken it. What has circled around it goes out.
        for (const s of h.around) s.life = s.age + 0.8;
        here.delete(seed);
        continue;
      }
      seed.y = h.at.y + W.sway * Math.sin(t * 0.9 + h.spot * 1.7);
      h.around.forEach((s, i) => {
        const { radius: [near, far], seconds, count } = W.around, a = (t / seconds + i / count) * 6.283 * (i % 2 ? -1 : 1), r = near + (far - near) * ((i * 0.618) % 1), tilt = 0.5 + i * 1.05;
        Object.assign(s, { x: seed.x + Math.cos(a) * r, y: seed.y + Math.sin(a) * r * Math.sin(tilt), z: seed.z + Math.sin(a) * r * Math.cos(tilt) });
      });
      touchField.light(h.at.x, h.at.z, W.light.radius, W.light.strength);
      if ((h.ring -= dt) <= 0) { h.ring = W.ring; lightRings.begin({ ...h.at, y: h.at.y - W.height + 0.1 }, seed.colour, 2.2, 0.45); }
      h.calls -= dt;
      const melody = seed.dear?.trait.melody;
      if (!melody || !free || this.song || h.calls > 0 || Math.hypot(h.at.x - eye.x, h.at.z - eye.z) > G.calls.within) continue;
      h.calls = G.calls.every;
      this.sing(melody, seed);
    }
    if (this.song || !free || world.night < 0.5) return;
    for (const { plant, melody } of world.planting.singers) {
      if (Math.hypot(plant.x - eye.x, plant.z - eye.z) > S.within || Math.abs(plant.y - eye.y) > 9) continue;
      // Someone who has just come closer hears it after a moment.
      const next = this.rests.get(plant) ?? this.rests.set(plant, t + 2 + Math.random() * 4).get(plant)!;
      if (t < next) continue;
      this.rests.set(plant, t + secondsOf(melody) + S.every[0] + (S.every[1] - S.every[0]) * Math.random());
      this.sing(melody, Gifts.heart(plant), plant);
      return;
    }
  }
}
