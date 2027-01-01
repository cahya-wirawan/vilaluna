// Lets a garden play: when it begins, how often the light goes around, who joins in, and how it ends. It waits for somebody who hums
// beside it. After that it plays by itself, and for those who stay there and are still it goes on. What the piece is, gardenScore.ts
// says. Knows nothing of graphics or sound, so that it can be tested by itself.
import { CONFIG } from '../config.ts';
import { apart, bedsOf, crownOf, plays, slotOf, sounds, turnOf, walkOf, type Bed, type Member, type Voice, type Walk } from './gardenScore.ts';
import { GUESTS, type Guest } from './guests.ts';
import { secondsOf } from './melody.ts';

const G = CONFIG.gardenSong;
type Place = { x: number; y: number; z: number };

/** quiet: nothing is going on. listens: somebody hums to it. gathers: a light rises from its heart. plays: it goes around. closes: all of them together. */
export type Stage = 'quiet' | 'listens' | 'gathers' | 'plays' | 'closes';
/** own: the light has come to a plant. answer: the same plant once more, softly and higher. heart: the deep voice in the middle. last: all together. */
export type Why = 'own' | 'answer' | 'heart' | 'last';
export interface Sounding { readonly member: Member; readonly rank: number; readonly why: Why; /** 0..1 */ readonly loud: number }
/** `ground`: which of the chords everything stands on. */
export interface Round { readonly index: number; readonly seconds: number; readonly ground: number; readonly bed: Bed; readonly walk: Walk; /** A plant that sings a tune of its own meanwhile. */ readonly singer: Member | null }
/** Whoever listens. */
export interface Listener extends Place { readonly still: number; readonly humming: boolean }

export class GardenSong {
  /** A light begins to gather at the heart. */
  onBegin: (bed: Bed) => void = () => {};
  onRound: (round: Round, lead: number) => void = () => {};
  /** Somebody sounds, `lead` seconds from now. */
  onNote: (note: Sounding, lead: number) => void = () => {};
  /** A guest joins in. `ranks`: what it sings. */
  onGuest: (guest: Guest, ranks: readonly number[], lead: number) => void = () => {};
  /** A plant hums the tune that it knows. */
  onTune: (member: Member, lead: number) => void = () => {};
  /** The last chord. */
  onClose: (bed: Bed) => void = () => {};
  /** It is over. `whole`: it has come to its end, and was not left alone. */
  onEnd: (whole: boolean) => void = () => {};
  stage: Stage = 'quiet';
  bed: Bed | null = null;
  /** How often somebody has heard a whole piece. */
  heard = 0;
  private readonly plants: () => readonly Member[];
  private readonly guests: (bed: Bed) => readonly Guest[];
  /** Seconds since the light has begun to gather, and when this round has begun. */
  private clock = 0;
  private began = 0;
  private round: Round | null = null;
  private quietFor = 0;
  /** Somebody has hummed along, and would like to hear more. */
  private again = false;
  private queue: { readonly at: number; readonly run: (lead: number) => void }[] = [];
  /** Where the light is when. */
  private path: { readonly at: number; readonly x: number; readonly y: number; readonly z: number }[] = [];
  /** Where the listener stood when it began. */
  private from = 0;

  /** `plants`: everything the player has planted, the oldest first. `guests`: who lives in a garden. */
  constructor(plants: () => readonly Member[], guests: (bed: Bed) => readonly Guest[] = () => []) { this.plants = plants; this.guests = guests; }

  get active(): boolean { return this.stage !== 'quiet'; }
  /** The light is on its way. */
  get playing(): boolean { return this.stage === 'plays' || this.stage === 'closes'; }

  /** The garden that somebody stands in or beside. `any`: also one that is too small, or too young, to play. */
  near(at: Place, within: number = G.hears, any = false): Bed | null {
    let best: Bed | null = null, least = within;
    for (const bed of bedsOf(this.plants())) {
      if (!any && !plays(bed)) continue;
      for (const p of bed.all) { const d = Math.abs(p.y - at.y) < G.level ? apart(p, at) : Infinity; if (d < least) { least = d; best = bed; } }
    }
    return best;
  }

  /** All gardens that can play, the largest first. */
  get gardens(): Bed[] { return bedsOf(this.plants()).filter(plays).sort((a, b) => b.all.length - a.all.length); }

  /** Somebody begins to hum. True if a garden listens, so that nobody else answers. */
  hum(at: Place): boolean {
    if (this.active) { this.again = true; this.quietFor = 0; return true; }
    const bed = this.near(at);
    if (!bed) return false;
    this.bed = bed;
    this.stage = 'listens';
    this.quietFor = 0;
    this.again = false;
    this.from = slotOf(bed.heart, at);
    return true;
  }

  /** It falls silent at once. */
  stop(): void { if (this.active) this.end(false); }

  private end(whole: boolean): void {
    this.stage = 'quiet';
    this.bed = this.round = null;
    this.queue = [];
    this.path = [];
    if (whole) this.heard = Math.min(1e6, this.heard + 1);
    this.onEnd(whole);
  }

  update(dt: number, who: Listener): void {
    const { bed } = this;
    if (!this.active || !bed || dt <= 0) return;
    // Whoever walks away does not have to say so.
    if (apart(bed.heart, who) > G.leaves || Math.abs(bed.heart.y - who.y) > G.leaves) return this.end(false);
    if (this.stage === 'listens') {
      this.quietFor = who.humming ? 0 : this.quietFor + dt;
      if (this.quietFor >= G.breath) this.gather();
      return;
    }
    this.clock += dt;
    while (this.queue.length && this.queue[0].at <= this.clock + G.ahead) { const { at, run } = this.queue.shift()!; run(Math.max(0, at - this.clock)); if (!this.active) return; }
    if (this.stage === 'gathers' && this.clock + G.ahead >= G.gathers) { this.stage = 'plays'; this.go(0, G.gathers); }
    else if (this.stage === 'plays' && this.clock + G.ahead >= this.began + this.round!.seconds) this.next(who);
    else if (this.stage === 'closes' && this.clock >= this.began + G.closes) this.end(true);
  }

  private gather(): void {
    const { bed } = this;
    if (!bed) return;
    const [first] = walkOf(bed, this.from).stops, { x, y, z } = crownOf(bed.heart, first?.voices[0].member ?? bed.heart);
    this.stage = 'gathers';
    this.clock = 0;
    this.queue = [];
    // Up from the ground to the crown of the heart, and from there to the plant that begins.
    this.path = [{ at: 0, x, y: bed.heart.y + 0.1, z }, { at: G.gathers * 0.45, x, y, z }, ...(first ? [{ at: G.gathers, ...this.middle(turnOf(first, 0)) }] : [])];
    this.onBegin(bed);
  }

  /** A round is over. */
  private next(who: Listener): void {
    const { index, seconds } = this.round!, at = this.began + seconds, enough = index + 1 >= G.rounds && at - G.gathers >= G.seconds;
    // Something may have been planted or taken out meanwhile.
    const fresh = bedsOf(this.plants()).find((b) => b.heart.plant === this.bed!.heart.plant);
    if (!fresh || !plays(fresh)) return this.end(false);
    this.bed = fresh;
    const more = !enough || this.again || who.still >= G.still;
    // Whoever hums along early on has not been forgotten when it could end.
    if (enough) this.again = false;
    if (more) this.go(index + 1, at); else this.close(at);
  }

  private at(time: number, run: (lead: number) => void): void { this.queue.push({ at: time, run }); }

  private go(index: number, start: number): void {
    const bed = this.bed!, walk = walkOf(bed, this.from), singers = bed.all.filter((p) => p.melody?.length && sounds(p, bed.heart)), singer = index % 2 && singers.length ? singers[((index - 1) / 2) % singers.length] : null;
    const beats = Math.max(walk.beats, singer ? Math.ceil(secondsOf(singer.melody!) / G.beat) + 3 : 0), seconds = beats * G.beat, round: Round = this.round = { index, seconds, ground: index % G.grounds, bed, walk, singer };
    const { heart } = bed, t = (beat: number) => start + beat * G.beat, soft = singer ? G.loud.behind : index ? 1 : G.loud.first;
    this.began = start;
    this.queue = [];
    this.at(start, (lead) => this.onRound(round, lead));
    const say = (beat: number, member: Member, rank: number, why: Why, loud: number) => this.at(t(beat), (lead) => this.onNote({ member, rank, why, loud }, lead));
    say(0, heart, round.ground, 'heart', singer ? 0.7 : 1);
    if (beats >= G.twice) say(Math.round(beats / 2), heart, round.ground, 'heart', singer ? 0.5 : 0.7);
    // The voices, in the order in which the light comes to them. Two in the same place follow each other closely.
    const crowd = walk.stops.reduce((sum, s) => sum + turnOf(s, index).length, 0) / walk.beats, loud = soft / Math.sqrt(Math.max(1, crowd / G.crowd));
    let n = 0;
    for (const s of walk.stops) turnOf(s, index).forEach((v, i) => {
      say(s.at + i * G.strum, v.member, v.rank, 'own', loud);
      // From the second round on, some of them answer themselves.
      if (index && !singer && (n + index) % G.answers.every === 0) say(s.at + G.answers.after, v.member, v.rank + G.answers.higher, 'answer', loud * G.answers.loud);
      n++;
    });
    if (singer) this.at(t(1), (lead) => this.onTune(singer, lead));
    if (index) this.join(round, t, beats);
    this.queue.sort((a, b) => a.at - b.at);
    this.lead(round, start);
  }

  /** Those who live here join in, each in its own way. */
  private join({ walk, bed, index }: Round, t: (beat: number) => number, beats: number): void {
    const here = this.guests(bed), tune = walk.stops.slice(0, 3).map((s) => turnOf(s, index)[0].rank), play = (guest: Guest, beat: number, ...ranks: number[]) => this.at(t(beat), (lead) => this.onGuest(guest, ranks, lead));
    for (const guest of GUESTS) {
      if (!here.includes(guest)) continue;
      if (guest === 'snail') play(guest, 2, 3);
      else if (guest === 'tumbler') for (let b = 2; b < beats - 1; b += 4) play(guest, b + (b % 8 === 6 ? 0.5 : 0), 0);
      else if (guest === 'bloomtail') play(guest, Math.max(1, beats - 3), ...tune);
      else play(guest, Math.floor(beats / 2) + 1, 5, 7, 8, 7, 9);
    }
  }

  /** All of them at once, from the heart outwards. Each lets its light go. */
  private close(start: number): void {
    const bed = this.bed!, all = bed.all.filter((p) => p !== bed.heart && sounds(p, bed.heart)).map((member): Voice => ({ member, rank: Math.min(G.notes - 1, Math.floor((apart(member, bed.heart) / G.within) * G.notes)), slot: 0 })).sort((a, b) => apart(a.member, bed.heart) - apart(b.member, bed.heart));
    this.stage = 'closes';
    this.began = start;
    this.queue = [];
    this.at(start, () => this.onClose(bed));
    this.at(start, (lead) => this.onNote({ member: bed.heart, rank: 0, why: 'heart', loud: 1 }, lead));
    all.forEach((v, i) => this.at(start + 0.3 + (i / Math.max(1, all.length - 1)) * G.spread, (lead) => this.onNote({ member: v.member, rank: v.rank, why: 'last', loud: 1 / Math.sqrt(Math.max(1, all.length / 6)) }, lead)));
    const last = this.path.at(-1), { x, y, z } = crownOf(bed.heart, last ?? bed.heart);
    this.path = [...(last ? this.path.filter((p) => p.at < start + 1e-6) : []), { at: start + 1.2, x, y: y + 0.2, z }, { at: start + G.closes, x, y: y + G.light.leaves, z }];
  }

  // ------------------------------------------------------------ the light

  /** Where the light is while these sound. */
  private middle(voices: readonly Voice[]): Place {
    const all = voices.map((v) => crownOf(v.member, this.bed!.heart)), n = all.length;
    return { x: all.reduce((s, p) => s + p.x, 0) / n, y: Math.max(...all.map((p) => p.y)), z: all.reduce((s, p) => s + p.z, 0) / n };
  }

  /** Plans the way of the light for a round, and on to where the next one begins. */
  private lead({ walk, index, seconds }: Round, start: number): void {
    this.path = this.path.filter((p) => p.at < start - 1e-6).slice(-6);
    for (const s of walk.stops) this.path.push({ at: start + s.at * G.beat, ...this.middle(turnOf(s, index)) });
    if (walk.stops.length) this.path.push({ at: start + seconds, ...this.middle(turnOf(walk.stops[0], index + 1)) });
  }

  /** Where the light is, or was `back` seconds ago. Null while there is none. */
  light(back = 0): Place | null {
    const { path } = this, t = this.clock - back;
    if (!path.length || this.stage === 'listens') return null;
    let i = path.findIndex((p) => p.at > t);
    if (i === 0) i = 1;
    const b = path[i < 0 ? path.length - 1 : i], a = path[i < 0 ? path.length - 1 : i - 1];
    if (!b || a === b) return { x: a.x, y: a.y, z: a.z };
    // It sets out slowly and arrives slowly, in a shallow bow.
    const k = Math.min(1, Math.max(0, (t - a.at) / (b.at - a.at))), on = k * k * (3 - 2 * k), rise = Math.sin(Math.PI * on) * Math.min(G.light.bow[1], apart(a, b) * G.light.bow[0]);
    return { x: a.x + (b.x - a.x) * on, y: a.y + (b.y - a.y) * on + rise, z: a.z + (b.z - a.z) * on };
  }

  /** Takes over how often it has been heard, as far as that is sound. */
  restore(heard: unknown): void {
    this.stop();
    this.heard = Number.isInteger(heard) && Number(heard) > 0 ? Math.min(1e6, Number(heard)) : 0;
  }
}
