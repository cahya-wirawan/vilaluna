// Brings the music of the player's garden to life: a light that goes from plant to plant, the voices, and everybody who listens.
// What happens when is decided in world/gardenSong.ts, and what the piece is in world/gardenScore.ts.
import type { Soundscape } from '../audio/soundscape.ts';
import { CONFIG } from '../config.ts';
import { humField } from '../rendering/humField.ts';
import { lightRings } from '../rendering/lightRings.ts';
import { touchField } from '../rendering/touchField.ts';
import { worldTime } from '../rendering/worldTime.ts';
import type { Plant } from '../world/forestPlan.ts';
import { bedsOf, between, crownOf, plays, rankOf, readingOf, slotOf, turnOf, walkOf, type Bed, type Member, type Reading } from '../world/gardenScore.ts';
import type { GardenSong, Sounding } from '../world/gardenSong.ts';
import type { Orchestra } from '../journal/scorePage.ts';
import type { World } from '../world/world.ts';
import type { Player } from './player.ts';

const G = CONFIG.gardenSong;
type Place = { x: number; y: number; z: number };

export class Conducting implements Orchestra {
  readonly song: GardenSong;
  /** Something that is said once per visit. */
  onSay: (what: 'waits' | 'voices' | 'kept' | 'fits', after: number) => void = () => {};
  /** It begins, or it is over. */
  onPlay: (on: boolean) => void = () => {};
  /** Somebody has heard it to the end. `first`: for the first time. */
  onHeard: (first: boolean) => void = () => {};
  private readonly world: World;
  private readonly player: Player;
  private readonly sound: Soundscape;
  private later: { after: number; run: () => void }[] = [];
  /** Which note the ground ahead has, for how long somebody has held a seed over it, and when the next one may sound. */
  private readonly aimed = { key: '', since: 0, rest: 0, look: 0 };
  /** Seconds in which somebody has stood beside a garden that could play. */
  private beside = 0;
  /** Lets what plays for a reader fall silent. */
  private shut: (() => void) | null = null;

  constructor({ world, player, sound }: { world: World; player: Player; sound: Soundscape }) {
    this.world = world; this.player = player; this.sound = sound;
    const song = this.song = world.gardenSong, { planting } = world;
    song.onBegin = (bed) => {
      const { heart } = bed, at = this.foot(heart);
      this.onPlay(true);
      sound.garden((g) => g.begin(at));
      this.ring(at, 'begin');
      world.gardenLights.tint(world.hueAt(heart, heart.own), true);
    };
    song.onRound = ({ index, ground, seconds, bed }, lead) => {
      sound.garden((g) => g.ground(ground, seconds, lead));
      if (index) this.ring(this.foot(bed.heart), 'round');
      for (const guest of this.world.guestsOf(bed)) world.wildlife.company.lodgers.enjoy(guest, seconds + 0.6);
      if (index === 1 && !song.heard) this.onSay('voices', 1);
    };
    song.onNote = (note, lead) => this.note(note, lead);
    song.onTune = (member, lead) => {
      if (!member.melody) return;
      sound.recall(member.melody, this.heartOf(member), CONFIG.gift.sings.loud, 0.02 + lead);
      planting.ring(member.plant, worldTime.value + lead);
    };
    song.onGuest = (guest, ranks, lead) => {
      const at = world.wildlife.company.lodgers.join(guest);
      if (at) sound.garden((g) => g.guest(guest, ranks, { x: at.x, y: at.y + 0.3, z: at.z }, lead));
    };
    song.onClose = ({ heart }) => {
      const at = this.foot(heart);
      this.ring(at, 'close');
      humField.begin(at.x, at.z);
      if (world.night > 0.5) world.waves.begin(at, world.hueAt(heart, heart.own), 0.7);
    };
    song.onEnd = (whole) => {
      this.onPlay(false);
      if (!whole) return;
      if (song.heard === 1) this.onSay('kept', 1.5);
      this.onHeard(song.heard === 1);
    };
  }

  private foot(p: Place): Place { return { x: p.x, y: p.y + 0.1, z: p.z }; }
  private heartOf(p: Member): Place { return { x: p.x, y: p.y + Math.min(2.2, p.plant.height * 0.7), z: p.z }; }
  private ring(at: Place, which: 'begin' | 'round' | 'close'): void {
    const [reach, strength] = G.rings[which];
    lightRings.begin(at, this.world.hueAt(at, 0.45), reach, strength * (0.35 + 0.65 * this.world.dark));
  }

  private note({ member, rank, why, loud }: Sounding, lead: number): void {
    const { world, sound } = this;
    sound.garden((g) => g.note({ species: member.species, rank, why, loud, at: this.heartOf(member) }, lead));
    if (why === 'answer') return;
    this.shine(member, lead, why === 'heart' ? 1.5 : 1);
    if (why === 'own') world.gardenLights.tint(world.hueAt(member, member.own));
    // In the end each of them lets a little of its light go.
    if (why === 'last' && this.song.bed && this.song.bed.all.length < 26) world.seeds.release(crownOf(member, this.song.bed.heart), 1, { colour: world.hueAt(member, member.own), rising: true });
  }

  private shine(member: Member, lead = 0, size = 1): void {
    const { world } = this, heart = this.song.bed?.heart ?? member;
    world.planting.ring(member.plant, worldTime.value + lead);
    world.gardenLights.note(crownOf(member, heart), world.hueAt(member, member.own), lead, size);
    touchField.light(member.x, member.z, G.glow.foot.radius, G.glow.foot.strength);
  }

  /** The player begins to hum. True if a garden listens, so that nobody else answers. */
  hum(at: Place): boolean { return this.song.hum(at); }

  /** It falls silent at once, because something else begins. */
  stop(): void { this.song.stop(); this.later = []; }

  // ------------------------------------------------------------ hands and seeds

  /** A hand on a plant of a garden wakes its own note. True if it has one. */
  sample(plant: Plant): boolean {
    const bed = bedsOf(this.world.planting.players).find((b) => plays(b) && b.all.some((p) => p.plant === plant)), member = bed?.all.find((p) => p.plant === plant);
    if (!bed || !member) return false;
    const heart = member === bed.heart;
    this.sound.garden((g) => g.note({ species: member.species, rank: heart ? 0 : rankOf(bed.heart, member), why: heart ? 'heart' : 'hand', loud: G.hand, at: this.heartOf(member) }, 0));
    this.shine(member);
    return true;
  }

  /** The garden that a place would belong to. */
  private around(at: Place): Bed | null {
    const near = (b: Bed) => Math.hypot(b.heart.x - at.x, b.heart.z - at.z);
    return bedsOf(this.world.planting.players).filter((b) => plays(b) && Math.abs(b.heart.y - at.y) < G.level && near(b) < G.within).sort((a, b) => near(a) - near(b))[0] ?? null;
  }

  /** Somebody holds a seed over good ground. Once they keep it there, they hear what it would sing. */
  aim(dt: number, kind: string | null, at: Place | null): void {
    const { aimed } = this;
    aimed.rest -= dt;
    if (!kind || !at || this.song.active) { aimed.key = ''; return; }
    if ((aimed.look -= dt) > 0) return;
    aimed.look = 0.1;
    const bed = this.around(at), key = bed ? `${slotOf(bed.heart, at)} ${rankOf(bed.heart, at)} ${kind}` : '';
    if (key !== aimed.key) { aimed.key = key; aimed.since = 0; return; }
    if (!bed || aimed.since < 0 || (aimed.since += 0.1) < 0.15 || aimed.rest > 0) return;
    aimed.since = -1;
    aimed.rest = G.tries.every;
    this.sound.garden((g) => g.note({ species: kind.replace(/\d+$/, ''), rank: rankOf(bed.heart, at), why: 'try', loud: G.tries.loud, at: { ...at, y: at.y + 0.4 } }, 0));
  }

  /** A seed has gone into the ground. Where there is a garden, the one before it, the new one and the one after it sound in turn. */
  planted(kind: string, at: Place): void {
    const bed = this.around(at);
    if (!bed || this.song.active) return;
    const [before, after] = between(walkOf(bed), slotOf(bed.heart, at)), species = kind.replace(/\d+$/, ''), rank = rankOf(bed.heart, at), step = G.beat * 1.5;
    const say = (stop: typeof before, when: number) => stop && this.later.push({ after: when, run: () => { const v = turnOf(stop, 0)[0]; this.sound.garden((g) => g.note({ species: v.member.species, rank: v.rank, why: 'hand', loud: 0.6, at: this.heartOf(v.member) }, 0)); this.shine(v.member); } });
    say(before, 1.9);
    this.later.push({ after: 1.9 + step, run: () => this.sound.garden((g) => g.note({ species, rank, why: 'hand', loud: 0.9, at: { ...at, y: at.y + 0.3 } }, 0)) });
    say(after, 1.9 + step * 2);
    this.onSay('fits', 1.9 + step * 3 + 0.6);
  }

  // ------------------------------------------------------------ the journal

  get audible(): boolean { return this.sound.running; }

  get heard(): number { return this.song.heard; }

  hue(member: Member): string { return `#${this.world.hueAt(member, member.own).getHexString()}`; }

  /** The garden that the journal shows: the one that the player is beside, or the largest. */
  get shown(): Bed | null { return this.song.near(this.player.body.position, G.within * 2) ?? this.song.gardens[0] ?? null; }

  /** Plays a garden to somebody who reads about it, as if it lay in front of them. */
  recite(bed: Bed): Reading {
    const reading = readingOf(bed), { position: { x, y, z } } = this.player.body, { yaw } = this.player.look, from = { x: x - Math.sin(yaw) * 5, y: y + 0.6, z: z - Math.cos(yaw) * 5 };
    this.stop();
    this.hush(true);
    this.sound.hush(true);
    this.sound.garden((g) => {
      const { out, stop } = g.aside();
      this.shut = stop;
      for (const r of reading.grounds) g.ground(r.ground, r.seconds, r.at + 0.1, out, 0.9);
      for (const n of reading.notes) g.note({ species: n.member.species, rank: n.rank, why: n.why, loud: n.loud, at: { x: from.x + (n.member.x - bed.heart.x) * 0.7, y: from.y, z: from.z + (n.member.z - bed.heart.z) * 0.7 } }, n.at + 0.1, out, true);
    });
    return reading;
  }

  hush(cut: boolean): void {
    if (cut) this.shut?.();
    this.shut = null;
    this.onPlay(false);
  }

  // ------------------------------------------------------------ every frame

  /** `here`: the player is in the canyon with their thoughts, and nobody else sings or plays. */
  update(dt: number, humming: boolean, here: boolean): void {
    const { song, world, player } = this, at = player.body.position;
    for (const l of this.later) l.after -= dt;
    while (this.later.length && this.later[0].after <= 0) this.later.shift()!.run();
    song.update(dt, { x: at.x, y: at.y, z: at.z, still: player.stillness.value, humming });
    world.gardenLights.update(dt, (back) => song.light(back));
    // Somebody who has never heard it may not know what they have planted.
    if (song.heard || song.active || !here) this.beside = 0;
    else if ((this.beside += dt) > 1) {
      const waits = song.near(at, G.hears) !== null;
      this.beside = waits ? this.beside : 0;
      if (this.beside > 5) { this.beside = -60; this.onSay('waits', 0); }
    }
  }
}
