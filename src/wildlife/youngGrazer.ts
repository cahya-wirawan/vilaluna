// The young grazer. It keeps to its mother at first, gets to know someone who sits still and hums, and walks with a friend.
// With the mornings that it lives to see beside them it grows up, see childhood.ts.
import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import type { Visitor } from './calm.ts';
import { buildOf, GROWN, habitsOf, stageOf, type Build, type Stage } from './childhood.ts';
import type { Errand } from './grazer.ts';
import { apart } from './easing.ts';
import { clamp, Grazer, headingTo, smooth } from './grazer.ts';
import type { Paths, Spot } from './paths.ts';
import { wrapAngle } from './walker.ts';

const Y = CONFIG.wildlife.grazers.young, T = Y.trust, D = CONFIG.wildlife.daily, A = Y.adult;
/** How far in front of its middle its lips reach the ground, in body units. */
const SCRAPE = -2.5;

/**
 * home: near its mother, grazing or at play. hide: behind her. visit: coming to look at someone who is still. follow: walking
 * with a friend. rest: lying beside a friend who sits. lead: going ahead to a place. show: standing over something hidden, and
 * scraping the moss away once the friend is there. wait: the friend has gone where it can't follow. errand: sleeping between the
 * grown ones, drinking beside its mother or standing with them under a tree, or on its way there.
 */
export type Doing = 'home' | 'hide' | 'visit' | 'follow' | 'rest' | 'lead' | 'show' | 'wait' | 'errand';
/** Somewhere worth going. */
export interface Sight extends Spot { name: string; /** It lies below the moss, and nobody else knows it. */ hidden?: boolean; /** It won't be there for ever, so it comes first. */ urgent?: boolean }

export class YoungGrazer extends Grazer {
  doing: Doing = 'home';
  /** 0 a stranger, 1 a friend for life. */
  trust = 0;
  /** How often its friend has come back, and the mornings that it has seen since it has one. */
  visits = 0;
  dawns = 0;
  /** Where it stands in its life, see `ageOf`. */
  age = 0;
  /** Places that the player has not seen yet. */
  sights: () => readonly Sight[] = () => [];
  /** It comes to look for the first time, it has made a friend, or it wants to show something. */
  onNews: (what: 'curious' | 'friend' | 'lead') => boolean | void = () => {};
  /** It scrapes the moss away from something hidden. `share`: how far it has come, 0..1. */
  onScrape: (name: string, share: number) => void = () => {};
  /** Where it is going to show the player around. */
  sight: Sight | null = null;
  protected mother!: Grazer;
  private grown: readonly Grazer[] = [];
  /** Seconds until each of these may happen again. */
  protected readonly rests = { hum: 0, hand: 0, scare: 0, sing: 0, plan: 0, dodge: 0, play: 12, look: 4, note: 0 };
  /** A hum of its own: seconds until it begins, and how long it lasts. */
  private tune: { wait: number; since: number; seconds: number } | null = null;
  private search: { steps: Generator<void, Spot[] | null>; then: (path: Spot[] | null) => void } | null = null;
  /** Seconds in which it will come to a friend from further away. */
  private called = 0;
  private together = 0;
  /** How far away the player is. */
  private near = Infinity;
  /** Somebody else on their feet whom it has to walk around: the player, when it keeps to another grazer. And those who are smaller than it is. */
  private passer: Visitor | null = null;
  private smaller: readonly Grazer[] = [];
  /** The one that it keeps to, if that is not the player. */
  protected escort: YoungGrazer | null = null;
  /** The age that it is growing towards, how fast it does, and what that makes of its body and its habits. */
  private goal = 0;
  private readonly shape: (age: number) => Build;
  private readonly pace: number;
  private habits = habitsOf(0);
  /** How much of the way from a child to a grown one it has come in size, 0..1. */
  private bulk = 0;
  /** The direction it walks in, and when there was last nobody in its way. */
  private heading = 0;
  private blocked = 0;
  /** The last place where it could not get on, and how often it has tried there. */
  private readonly jam = { x: 1e9, z: 1e9, times: 0 };
  /** Its path leads around something, all the way. */
  private planned = false;
  private show = Y.showEvery[0];
  private stuck = 0;
  private playing = false;
  private idle = 0;
  private waited = 0;
  /** Its friend, while they stand in its way. */
  private pal: Spot | null = null;
  /** Seconds that it has been scraping. */
  private scraped = 0;
  /** Seconds that it has been lying beside its friend, and that somebody has been sitting near its bed. */
  private lain = 0;
  /** Metres before its head would touch one of the others. */
  private space = 3;
  /** A straight way between two others who lie or stand still. It takes that without shying away from them. */
  private lane: Spot | null = null;
  /** Where it steps to let a grown one pass. It goes there even when it is with its friend already. */
  private yields: Spot | null = null;
  private sat = 0;
  /** Where it lies at night beside a friend, and which way. Not before their eyes: they came to see all of them. */
  private flank: (Spot & { yaw: number }) | null = null;
  private side: -1 | 1 = 1;
  /** Seconds since when there is room to walk beside its friend. */
  private room = 0;
  /** The speed it means to go. It changes softly, however often it thinks again about the way. */
  private tempo = 0;
  private route: Spot[] = [];
  /** Where its friend has walked lately, the newest last. */
  private readonly trail: Spot[] = [];
  private readonly push: Spot = { x: 0, z: 0 };
  /** Where its friend was, how they move, and the way they last went, wherever they look meanwhile. */
  private readonly course = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, set: false };
  /** It walks along with its friend. Otherwise it stands and watches them. */
  private joined = false;

  /** `shape`: what its body is like at an age. `pace`: how much of that it takes on per second. */
  constructor(land: Land, paths: Paths, at: Spot & { yaw: number }, rnd: () => number, shape: (age: number) => Build = buildOf, pace = Y.older.dawn / Y.older.seconds) {
    const { size, head } = shape(0);
    super(land, paths, at, size, false, rnd, Y.gait, head);
    this.shape = shape;
    this.pace = pace;
  }

  get stage(): Stage { return stageOf(this.age); }
  /** It has grown up, or will have in a moment. */
  get grownUp(): boolean { return this.goal >= GROWN; }
  /** How near it comes to a friend, how near it stays to one on the way, and how much ground it takes up itself. */
  private get close(): number { return Y.distance[1] + (A.near - Y.distance[1]) * this.bulk; }
  private get besideFriend(): [number, number] { return [0, 1].map((i) => Y.beside[i] + (A.beside[i] - Y.beside[i]) * this.bulk) as [number, number]; }
  private get own(): number { return 0.38 + 1.4 * Math.max(0, this.size - Y.grow.size); }

  get friend(): boolean { return this.trust >= T.friend; }
  override get humming(): boolean { return this.tune !== null; }
  protected override get song(): { calls: boolean; loud: number } {
    const t = this.tune;
    return t && t.wait <= 0 ? { calls: true, loud: smooth(0.1, 0.45, t.since) * smooth(t.seconds + 0.5, t.seconds, t.since) } : { calls: false, loud: 0 };
  }

  /** One frame. `mother` is one of `grown`, the other grazers that it has to walk around. `passer`: the player, if `visitor` is somebody else. `smaller`: those who have to get out of its way in time. */
  live(dt: number, visitor: Visitor, mother: Grazer, grown: readonly Grazer[], passer: Visitor | null = null, smaller: readonly Grazer[] = []): void {
    this.mother = mother;
    this.grown = grown;
    this.passer = passer && passer.level === 'land' ? passer : null;
    this.smaller = smaller;
    if (this.age !== this.goal) this.become(this.age + clamp(this.goal - this.age, -this.pace * dt, this.pace * dt), true);
    this.clock += dt;
    this.moodFor += dt;
    for (const k of Object.keys(this.rests) as (keyof typeof this.rests)[]) this.rests[k] -= dt;
    this.called -= dt;
    // A friend with a lamp in the dark: that is as good as a call.
    if (this.friend && (visitor.lamp ?? 0) > 0.3 && visitor.level === 'land' && apart(this.walker, visitor) < Y.lamp) this.called = Math.max(this.called, 2);
    if (this.heeding && (this.heeding.left -= dt) < 0) this.heeding = null;
    for (const f of this.worn) f.age += dt;
    const w = this.walker, away = visitor.level !== 'land' ? Infinity : apart(w, visitor);
    this.near = this.passer ? apart(w, this.passer) : this.escort ? Infinity : away;
    this.pal = this.passer ?? (this.doing === 'lead' && away < 4 && visitor.speed < 0.3 ? visitor : null);
    this.notice(dt, visitor);
    this.learn(dt, visitor, away);
    this.sing(dt);
    this.think();
    this.decide(visitor, away);

    this.sat = visitor.sitting && away < Y.night.near ? this.sat + dt : 0;
    if (this.path.length === 0 && this.doing !== 'errand') this.dodge(visitor, away);
    let speed = 0;
    if (this.mood !== 'shake') this.shaking = 0;
    if (this.mood === 'shake') this.shake();
    else switch (this.doing) {
      case 'home': speed = this.atHome(dt, visitor, away); break;
      case 'hide': speed = this.hide(visitor); break;
      case 'visit': speed = this.come(visitor, away); break;
      case 'follow': speed = this.along(dt, visitor, away); break;
      case 'rest': speed = this.lieDown(visitor, away); break;
      case 'lead': speed = this.lead(dt, visitor, away); break;
      case 'show': speed = this.unearth(dt, visitor, away); break;
      case 'wait': speed = this.linger(dt, visitor); break;
      case 'errand': speed = this.obey(dt, visitor, away); break;
    }
    if (this.mood === 'lean') { speed = 0; this.face = null; this.lookAt(visitor, 1); if (this.moodFor > 4.5) this.begin('watch', 2); }

    // Down to the ground, and up again before it walks.
    const beside = this.doing === 'rest' && this.path.length === 0 && this.moodFor > 1.5 && away < this.close + 1.4 && (this.low > 0.1 || !w.walking), lies = beside || (this.doing === 'errand' && this.bedded && (this.low > 0.1 || (this.moodFor > 0.8 && !w.walking)));
    this.lain = beside ? this.lain + dt : 0;
    const sleeps = lies && this.low > 0.5 && this.mood !== 'lean' && !this.tune && (this.doing === 'errand' || this.dozes);
    this.drowsy += ((sleeps ? (this.heeding ? 0.3 : 1) : 0) - this.drowsy) * (1 - Math.exp(-dt / (sleeps ? 1.8 : 0.5)));
    if (this.drowsy < 0.004) this.drowsy = 0;
    w.forward = lies && this.low > 0.15 ? D.lie.forelegs : 0;
    this.low += ((lies ? 0.66 : 0) - this.low) * (1 - Math.exp(-dt / (lies ? 1.1 : 0.4)));
    if (this.low > 0.14 && !lies) speed = 0;
    this.fond += ((this.mood === 'lean' ? 1 : 0) - this.fond) * (1 - Math.exp(-dt / 0.6));
    // Among the others there is less room for its head.
    this.space += (Math.min(3, this.doing === 'errand' || (this.lane && this.path[0] === this.lane) ? this.beforeNose() : 3) - this.space) * (1 - Math.exp(-dt / 0.35));
    this.tempo += (speed - this.tempo) * (1 - Math.exp(-dt / (speed > this.tempo ? 0.3 : 0.4)));
    if ((this.doing === 'follow' || this.doing === 'lead') && this.low < 0.14 && this.mood !== 'lean') speed = this.tempo > 0.12 ? this.tempo : speed;
    this.going = this.path.length ? this.going + dt : 0;
    speed = this.careful(dt, speed, visitor);
    let face = this.face ?? w.yaw;
    if (this.size > Y.grow.size) {
      // As long as a grown one by now: it needs room for its shoulders and its hips as well.
      const free = Math.min(1, ...this.grown.map((g) => this.spares(g))), off = wrapAngle(face - w.yaw);
      this.held = speed > 0 && free < 0.3 ? this.held + dt : 0;
      speed *= free;
      if (this.held > 2.5) { this.giveUp(); this.rests.plan = 2 + this.rnd() * 2; }
      if (Math.abs(off) < 0.9 || off * this.round > 0) this.round = 0;
      face = this.turns(this.round ? w.yaw + this.round * 1.2 : face, this.grown, CONFIG.wildlife.grazers.room.least);
    }
    w.update(dt, speed, face);
    // The feet stay where they are, only the body gives way to a trunk.
    if (this.paths.aside(w, 0.4, this.push)) { const k = 1 - Math.exp(-dt * 7); w.x += this.push.x * k; w.z += this.push.z * k; }
    this.move(dt);
    if (this.doing === 'rest' && this.low > 0.3) this.stance.lids = Math.max(this.stance.lids, 0.42 + 0.2 * Math.sin(this.clock * 0.5));
  }

  /** Begins anew beside its mother, with as much trust as given. Only while nobody looks. */
  renew(trust: number, mother: Grazer): void {
    const spot = this.beside(mother);
    this.trust = trust;
    this.free();
    this.go('home');
    this.path = [];
    this.tune = null;
    this.called = this.together = 0;
    this.show = Y.showEvery[0];
    this.trail.length = 0;
    this.joined = false;
    Object.assign(this.rests, { hum: 0, hand: 0, scare: 0, sing: 0, plan: 0, dodge: 0, play: 12, look: 4, note: 0 });
    if (spot) this.walker.place(spot.x, spot.z, mother.walker.yaw);
  }

  /** At night it falls asleep beside a friend who sits for a while. */
  private get dozes(): boolean { return this.errand?.what === 'sleep' && this.lain > Y.night.dozes; }

  override send(errand: Errand | null): void {
    const { errand: was, there } = this;
    this.errand = errand;
    this.again = 0;
    if (!there || !was) return;
    if (errand && apart(errand.at, was.at) < 0.5) return this.begin('graze', 0);
    // Out between the heads of the grown ones, before it does anything else.
    this.go(this.friend ? 'follow' : 'home');
    this.out = was.at.out;
    if (was.what === 'shelter' && !errand) this.begin('shake', 0); else this.walkOut();
  }

  protected override walkOut(): void {
    const { out } = this;
    this.out = null;
    if (out) { this.path = [(this.lane = out)]; this.begin('wander', 1e9); } else this.begin('graze', 1e9);
  }

  override appear(errand: Errand): void {
    this.go('errand');
    this.tune = null;
    super.appear(errand);
  }

  override free(): void {
    if (this.doing === 'errand') this.go('home');
    super.free();
  }

  override heed(at: { x: number; y: number; z: number } | Visitor, seconds: number): void {
    if (this.there || (this.doing === 'home' && !this.path.length)) this.heeding = { at, left: seconds };
  }

  /** Is as old as that at once, see `ageOf`. Only for moments when nobody looks. */
  grow(age: number): void {
    this.goal = age;
    this.become(age, false);
  }

  /** Grows until it is as old as that, so slowly that nobody sees it. */
  ripen(age: number): void { this.goal = age; }

  private become(age: number, slowly: boolean): void {
    const { size, head, moss, slim } = this.shape(age);
    this.age = age;
    this.habits = habitsOf(age);
    this.bulk = clamp((size - Y.grow.size) / (Y.older.size - Y.grow.size), 0, 1);
    this.pose.moss = moss;
    this.resize(size, head, slim, slowly);
  }

  /** A friend puts a seed into its moss. False if there is no more room. */
  wear(kind: string, colour: string): boolean {
    if (!this.friend || this.worn.length >= Y.flowers.most) return false;
    this.worn.push({ kind, colour, age: 0 });
    return true;
  }

  /** It has something to show at the next opportunity. */
  hurry(): void { this.show = 0; }

  /** Shows a friend this one at once. */
  reveal(name: string): void {
    const sight = this.sights().find((s) => s.name === name);
    if (sight && this.friend) { this.go('follow'); this.showTo(sight); }
  }

  /** Notices which way the player walks. */
  private notice(dt: number, { x, z, yaw }: Visitor): void {
    const c = this.course, k = 1 - Math.exp(-dt / 0.25), jump = !c.set || Math.hypot(x - c.x, z - c.z) > 1;
    if (jump) Object.assign(c, { vx: 0, vz: 0, yaw, set: true });
    else if (dt > 0) { c.vx += ((x - c.x) / dt - c.vx) * k; c.vz += ((z - c.z) / dt - c.vz) * k; }
    c.x = x; c.z = z;
    if (Math.hypot(c.vx, c.vz) > 0.3) c.yaw = Math.atan2(-c.vx, -c.vz);
  }

  // ------------------------------------------------------------ trust

  private learn(dt: number, visitor: Visitor, away: number): void {
    if (away < 16 && visitor.calm > 0.5 && visitor.alarm < 0.1) this.gain((T.sit * dt) / 60);
  }

  private gain(share: number): void {
    const before = this.friend;
    this.trust = clamp(this.trust + share, 0, 1);
    if (before || !this.friend) return;
    this.onNews('friend');
    this.sing1(0.3, 2);
    this.rests.play = 2.5;
  }

  /** Sings along with the grown ones. */
  join(seconds: number): void {
    if (this.path.length === 0 && this.doing !== 'rest') this.begin('watch', seconds);
    this.tune = { wait: 0, since: 0, seconds };
  }

  /** The player hums. `hushed`: they sing something that everybody listens to. */
  hear(visitor: Visitor, hushed = false): void {
    const away = visitor.level !== 'land' ? Infinity : apart(this.walker, visitor);
    if (this.friend && away < Y.comes) this.called = 25;
    if (away > (this.friend ? Y.comes : Y.hears) || visitor.alarm > 0.4) return;
    if (this.rests.hum < 0 && this.doing !== 'hide') { this.rests.hum = Y.rest.hum; this.gain(T.hum); }
    if (this.there) this.heed(visitor, 4);
    else if (this.path.length === 0 && this.doing !== 'rest') { this.begin('watch', 4); this.rests.look = 8; }
    if (!hushed && (this.trust > 0.12 || visitor.calm > 0.3)) this.sing1(1.5 + this.rnd() * 0.7, 1.4 + this.rnd() * 0.7);
  }

  /** Soon answers with a short hum. */
  sing1(wait: number, seconds: number): void {
    if (this.tune || this.rests.sing > 0) return;
    this.tune = { wait, since: 0, seconds };
  }

  protected sing(dt: number): void {
    const t = this.tune;
    if (!t) return;
    if (t.wait > 0) { if ((t.wait -= dt) <= 0) this.onHum(t.seconds, true); return; }
    if ((t.since += dt) > t.seconds + 0.6) { this.tune = null; this.rests.sing = 1.5; }
  }

  /** A hand reaches out. Only someone it knows a little may touch it. */
  override touched(visitor: Visitor): boolean {
    if (this.mood === 'lean') return true;
    if (visitor.alarm > (this.friend ? 0.6 : 0.3) || (!this.friend && (visitor.calm < 0.2 || this.trust < 0.2))) {
      this.startle(visitor, 0);
      return false;
    }
    if (this.rests.hand < 0) { this.rests.hand = Y.rest.hand; this.gain(T.hand); }
    if (this.doing !== 'rest') this.path = [];
    this.begin('lean', 0);
    this.sing1(0.4, 2.2);
    return true;
  }

  private startle(visitor: Visitor, loss: number): void {
    if (loss && this.rests.scare < 0) { this.rests.scare = Y.rest.scare; this.trust = Math.max(0, this.trust - loss); }
    this.go('hide');
    this.path = [];
    this.rests.plan = 0;
    void visitor;
  }

  // ------------------------------------------------------------ what to do

  private go(doing: Doing): void {
    if (this.doing === doing) return;
    this.doing = doing;
    this.path = [];
    this.route = [];
    this.search = null;
    this.playing = false;
    this.idle = this.waited = this.scraped = 0;
    this.there = false;
    this.heeding = null;
    this.flank = null;
    this.rests.plan = 0;
    if (doing !== 'lead' && doing !== 'show') this.sight = null;
    this.begin(doing === 'home' ? 'graze' : 'watch', 1e9);
  }

  private decide(visitor: Visitor, away: number): void {
    const near = this.distanceFor();
    if (this.doing !== 'errand' && this.lane && this.path[0] === this.lane && visitor.alarm < 0.35) return; // first out from between the others
    if (this.errand && this.follows(this.errand, visitor, away)) return;
    if (!this.friend) {
      if (this.doing === 'hide') return;
      if (visitor.alarm > 0.35 && away < Y.hides * (0.45 + 0.55 * visitor.alarm)) return this.startle(visitor, T.scare);
      // Someone who comes closer than it likes. No harm done, but it would rather stand elsewhere.
      if (away < near * 0.5 && visitor.speed > 0.5) return this.startle(visitor, 0);
      if (this.doing === 'visit') { if (visitor.calm < 0.2 || away > Y.within + 8) this.go('home'); return; }
      if (this.doing !== 'home') return this.go('home');
      if (visitor.calm > Y.calm && away < Y.within && visitor.alarm < 0.1) { this.go('visit'); if (this.rests.note < 0) { this.rests.note = this.onNews('curious') === false ? 1 : 1e9; } }
      return;
    }
    const far = apart(this.walker, visitor);
    if (this.doing === 'show' && this.scraped > 0) return; // now it wants to see it, too
    if (visitor.level !== 'land') { if (this.doing !== 'home' && this.doing !== 'wait') this.go(far < Y.lost ? 'wait' : 'home'); return; }
    if (this.doing === 'home' || this.doing === 'wait' || this.doing === 'hide') { if (away < Y.lost - 4 || (this.called > 0 && away < Y.comes)) this.go('follow'); return; }
    if (away > (this.called > 0 ? Y.comes + 5 : Y.lost)) return this.go('home');
    if (this.doing === 'visit') return this.go('follow');
    if (visitor.sitting && this.doing !== 'show') { if (this.doing !== 'rest' && away < 20) this.go('rest'); return; }
    if (this.doing === 'rest') this.go('follow');
  }

  /** Whether it does what the hour asks for. A friend can be more important, but not than a good sleep. */
  private follows({ what, at }: Errand, visitor: Visitor, away: number): boolean {
    // Whoever keeps to another grazer does what that one does, and has a bed of its own.
    const { escort } = this, calls = !escort && this.friend && this.called > 0 && away < Y.comes, company = this.friend && what !== 'sleep' && away < Y.lost - 4 && escort?.doing !== 'errand';
    if (this.doing === 'errand') {
      if (!this.friend && visitor.alarm > 0.35 && away < Y.hides * 0.6 * (0.45 + 0.55 * visitor.alarm)) { this.startle(visitor, T.scare); return true; }
      if (calls || company) this.go('follow');
      else if (this.friend && this.sat > Y.night.sits) this.go('rest');
      return true;
    }
    if (calls || company || this.doing === 'hide') return false;
    if (this.doing === 'home' || this.doing === 'visit' || (this.doing === 'follow' && this.idle > Y.night.stands && apart(this.walker, at) < (at.out ? Y.night.bed : Y.night.vigil))) { this.go('errand'); return true; }
    return false;
  }

  /** How close it dares to come. */
  protected override distanceFor(): number {
    return Y.distance[0] + (this.close - Y.distance[0]) * smooth(0, T.friend, this.trust);
  }

  // ------------------------------------------------------------ each of them

  /** Goes to its place among the grown ones, and does there what they do. */
  private obey(dt: number, visitor: Visitor, away: number): number {
    const e = this.errand, w = this.walker;
    if (!e) { this.go(this.friend && away < Y.lost ? 'follow' : 'home'); return 0; }
    if (this.there) {
      this.face = null;
      if (e.what === 'drink') { this.drink(dt); return 0; }
      if (!this.heeding && away < D.wary.within && visitor.speed > D.wary.speed && this.clock > this.again) { this.again = this.clock + 11; this.heeding = { at: visitor, left: 3 }; }
      if (this.heeding) this.gazeAt(this.heeding.at);
      else if (e.what === 'sleep' && this.low > 0.4) this.layHead(this.inward * 0.18);
      else { this.wantHead.set(0, 1.9, -2.3); this.wantGaze.set(0, -0.2, -1); this.headSeconds = 1.4; }
      return 0;
    }
    if (this.path.length) return this.travel(Y.walk * 1.2);
    const { at } = e, x = w.x - at.x, z = w.z - at.z, s = Math.sin(at.yaw), c = Math.cos(at.yaw), behind = x * s + z * c;
    if (Math.hypot(x, z) < 0.38) {
      this.face = at.yaw;
      if (w.speed < 0.05 && Math.abs(wrapAngle(at.yaw - w.yaw)) < 0.12) this.arrive(e.what);
      return 0;
    }
    this.wantHead.set(0, 2, -2.3); this.wantGaze.set(0, -0.2, -1);
    if (this.rests.plan > 0 || this.search) return 0;
    // In from behind, never over the necks of the others.
    this.rests.plan = 2;
    // The way in from right behind it has been checked, so it is also good from half a step beside that.
    if (behind > 0.6 && Math.abs(x * c - z * s) < 0.6 && (this.paths.clear(w, at) || apart(w, at.from) < 0.5)) this.set([(this.lane = { x: at.x, z: at.z })]);
    else if (apart(w, at.from) > 0.5) this.plan(at.from);
    return 0;
  }

  /** Its mother lies on its left. */
  protected override get inward(): number { return 1; }

  private atHome(dt: number, visitor: Visitor, away: number): number {
    const m = this.mother, off = apart(this.walker, m);
    // Left behind far from home, and nobody is there to see it: it has found its own way back.
    if (off > 34 && apart(this.walker, visitor) > Y.lost - 2 && apart(m, visitor) > 30) {
      const spot = this.beside(m);
      if (spot) { this.walker.place(spot.x, spot.z, m.walker.yaw); this.path = []; }
    }
    if (this.path.length) return this.travel(this.playing ? Y.play : off > 11 ? Y.play : Y.walk);
    if (off > this.habits.stray && this.rests.plan < 0) { this.rests.plan = 1.2; this.plan(this.besides(m, 2.8 + this.rnd() * 1.6, visitor)); }
    return this.potter(dt, visitor, away, m);
  }

  /** A free place at its mother's side where nobody else stands. */
  private beside(mother: Grazer): Spot | null {
    for (let i = 0; i < 8; i++) {
      const a = 1.2 + i * 0.785, spot = this.paths.nearest({ x: mother.x + Math.sin(a) * 2.8, z: mother.z + Math.cos(a) * 2.8 }, mother, 6);
      if (spot && !this.crowded(spot, 0.3)) return spot;
    }
    return null;
  }

  /** Grazes, looks up, and plays around someone. */
  private potter(dt: number, visitor: Visitor, away: number, centre: Spot): number {
    if (this.path.length) return this.travel(this.playing ? Y.play : Y.walk);
    this.playing = false;
    if (this.heeding) { this.face = null; this.gazeAt(this.heeding.at); return 0; }
    if (this.mood === 'watch') {
      this.lookAt(visitor, 1);
      if (this.moodFor > Math.min(4, this.until)) this.begin('graze', 1e9);
      return 0;
    }
    if (this.mood !== 'graze') this.begin('graze', 1e9);
    if (this.rests.look < 0 && away < 15 && visitor.speed > 0.4) { this.rests.look = 9 + this.rnd() * 9; this.begin('watch', 2.5 + this.rnd() * 1.5); return 0; }
    if (this.rests.play < 0 && this.play(centre)) return 0;
    return this.graze(dt, this.mother);
  }

  protected override goSomewhere(): boolean { return false; }

  /** A round at a trot, for no reason at all. */
  private play(centre: Spot): boolean {
    const [from, to] = Y.playEvery, w = this.walker, start = Math.atan2(w.x - centre.x, w.z - centre.z), way = this.rnd() < 0.5 ? 1 : -1, r = 3 + this.rnd() * 2.2, path: Spot[] = [];
    this.rests.play = (from + this.rnd() * (to - from)) * this.habits.plays;
    let last: Spot = w;
    for (let i = 1; i <= 6; i++) {
      const a = start + way * i * 0.85, k = r * (0.85 + 0.3 * this.rnd()), p = { x: centre.x + Math.sin(a) * k, z: centre.z + Math.cos(a) * k };
      if (!this.paths.clear(last, p) || this.crowded(p)) break;
      path.push(p);
      last = p;
    }
    if (path.length < 3) { this.rests.play = 3; return false; }
    this.begin('wander', 1e9);
    this.path = path;
    this.playing = true;
    return true;
  }

  private hide(visitor: Visitor): number {
    const w = this.walker;
    if (this.path.length) return this.travel(Y.play + 0.4);
    const spot = this.refuge(visitor);
    if (apart(w, spot) > 2 && this.rests.plan < 0) { this.rests.plan = 1; this.plan(this.paths.nearest(spot, w, 4)); }
    this.lookAt(visitor, 1);
    if (this.moodFor > 4.5 && (visitor.alarm < 0.15 || apart(w, visitor) > 16) && !this.search) this.go(this.friend ? 'follow' : 'home');
    return 0;
  }

  /** The place at its mother's side that is best hidden from the player. Never where she is about to walk. */
  private refuge(visitor: Visitor): Spot {
    const m = this.mother, away = Math.atan2(m.x - visitor.x, m.z - visitor.z);
    let best: Spot = this.walker, least = Infinity;
    for (let i = -4; i <= 4; i++) {
      const a = away + i * 0.42, p = { x: m.x + Math.sin(a) * 2.4, z: m.z + Math.cos(a) * 2.4 }, cost = Math.abs(i) * 0.3 + apart(this.walker, p) * 0.2;
      if (cost < least && this.paths.free(p.x, p.z) && !this.crowded(p) && !this.ahead(p)) { best = p; least = cost; }
    }
    return best;
  }

  private come(visitor: Visitor, away: number): number {
    const near = this.distanceFor();
    if (this.path.length) {
      this.lookAt(visitor, smooth(12, 4, away) * 0.7);
      if (away < near && this.path[0] !== this.yields) { this.path = []; this.begin('visit', 1e9); return 0; }
      return this.travel(Y.walk * (0.7 + 0.3 * this.trust));
    }
    this.regard(visitor);
    if (away > near + 0.8 && this.rests.plan < 0 && !this.search) { this.rests.plan = 2.5; this.plan(this.facingSpot(visitor, near)); }
    return 0;
  }

  /** Stands and looks, turned toward the player. */
  private regard(visitor: Visitor): void {
    const w = this.walker, to = headingTo(w, visitor);
    if (this.mood !== 'visit' && this.mood !== 'lean') this.begin('visit', 1e9);
    if (Math.abs(wrapAngle(to - w.yaw)) > 0.3) this.face = to;
    this.lookAt(visitor, 1);
  }

  private lieDown(visitor: Visitor, away: number): number {
    const near = this.close;
    if (this.path.length) return away < near && !this.flank && this.path[0] !== this.yields ? ((this.path = []), 0) : this.travel(away > 6 && !this.flank ? Y.play : Y.walk);
    if (this.errand?.what === 'sleep' && !this.flank && this.low < 0.1 && this.rests.plan < 0 && !this.search && (this.flank = this.flankOf(visitor, near + 0.2))) { this.rests.plan = 2; this.plan(this.flank); return 0; }
    if (away > near + 1.1 && this.rests.plan < 0 && !this.search) { this.rests.plan = 2; this.plan(this.facingSpot(visitor, near + 0.15)); }
    if (this.low < 0.1) {
      this.regard(visitor);
      if (this.flank) this.face = this.flank.yaw;
    } else {
      this.face = null;
      if (this.dozes) this.layHead(clamp(wrapAngle(headingTo(this.walker, visitor) - this.walker.yaw), -0.5, 0.5));
      else this.lookAt(visitor, 1);
    }
    return 0;
  }

  /** Walks with a friend: a little behind and to one side, never underfoot. */
  private along(dt: number, visitor: Visitor, away: number): number {
    const [close, far] = this.besideFriend, wide = 2.1 + 0.4 * this.bulk, w = this.walker, moves = visitor.speed > 0.35, c = Math.cos(this.course.yaw), s = Math.sin(this.course.yaw);
    // Where it is, seen from a friend who looks where they go: to the right, and behind.
    const right = (w.x - visitor.x) * c - (w.z - visitor.z) * s, behind = (w.x - visitor.x) * s + (w.z - visitor.z) * c, comes = moves && behind < -0.7 * away;
    this.together += moves && away < 12 ? dt : 0;
    this.remember(visitor);
    if (this.together > this.show && moves && !this.search && this.offer()) return this.travel(Y.walk);
    // It doesn't run after every step. Somebody who walks about near it, or comes its way, is something to look at.
    if (!moves) this.joined = false;
    else if (this.joined) { if (comes && behind < -1.6) { this.joined = false; this.path = []; } }
    else if (!comes && away > close + 1.2) this.joined = true;
    if (comes && Math.abs(right) < 1.2 && away < close && !this.path.length) { this.rests.plan = 0.8; this.stepAside(right > 0 ? 1 : -1, c, s); }
    if (this.joined || (away > far + 0.8 && !(comes && away < 12))) {
      this.idle = 0;
      this.playing = false;
      if (this.rests.plan < 0 && !this.search) {
        this.rests.plan = 0.3;
        const at = (side: number, back: number) => ({ x: visitor.x + c * side + s * back, z: visitor.z - s * side + c * back });
        // It stays on the side where it is.
        if (Math.abs(right) > 0.8) this.side = right > 0 ? 1 : -1;
        // Beside the friend where there is a lane that goes on for a while, else right behind them, where they have just walked.
        const lane = (side: number) => { const p = at(side, 0.7); return this.paths.clear(visitor, p) && this.paths.clear(p, at(side, -3.2)); }, open = [this.side, -this.side].find((s) => lane(s * wide));
        this.room = open ? this.room + 0.3 : 0;
        // Not into every gap between two trunks, or it would weave from side to side.
        // It looks some way ahead, or it would sway to and fro. Its pace keeps it from getting there.
        const goals = open && this.room > (Math.abs(right) > 1.2 && right * open > 0 ? 0 : 1.3) ? [at(open * wide, -1.2), at(open * wide, 0.7)] : [at(0, 0.4), at(0, 1.6), at(0, 2.4)].filter((p) => this.paths.clear(visitor, p)), goal = goals.at(-1);
        const direct = (away < 14 && goals.find((p) => this.walkable(w, p))) || null, detour = !direct && this.planned && this.path.length > 0;
        // A way around something is walked to its end, unless its friend has gone somewhere else meanwhile.
        const keeps = detour && apart(this.path.at(-1)!, visitor) < 4.5, step = direct ?? (detour ? null : this.footstep(visitor, away));
        if (keeps) this.rests.plan = 0.3;
        else if (step && away < close + 0.9 && Math.abs(wrapAngle(headingTo(w, step) - w.yaw)) > 1.8) { this.joined = false; this.path = []; } // they have turned round: let them pass
        else if (step) { this.path = apart(w, step) > 0.5 ? [step] : []; this.planned = false; }
        else if (away > close + 0.9) { this.rests.plan = 0.9; this.plan(goal ?? this.paths.nearest(visitor, w, 5), true); }
      }
      const pace = clamp((away - close - 0.6) * 0.6 + visitor.speed, 0.35, Y.run);
      if (this.path.length) return this.travel(pace, moves);
      this.lookAt(visitor, 1);
      return 0;
    }
    if (moves) {
      if (this.path.length && this.mood === 'wander' && !this.playing) return this.travel(Y.walk);
      this.path = [];
      this.playing = false;
      this.idle = 0;
      if (this.mood !== 'watch') this.begin('watch', 1e9);
      const to = headingTo(w, visitor);
      if (Math.abs(wrapAngle(to - w.yaw)) > 1.1) this.face = to;
      this.lookAt(visitor, 1);
      return 0;
    }
    // The friend stands still: look at them for a moment, then see what grows here.
    if (!this.playing && this.idle === 0) { this.path = []; this.begin('watch', 3); }
    this.idle += dt;
    return this.potter(dt, visitor, away, visitor);
  }

  private remember({ x, z }: Visitor): void {
    const { trail } = this, last = trail.at(-1), d = last ? apart(last, { x, z }) : 9;
    if (d < 0.7) return;
    if (d > 4) trail.length = 0; // from somewhere else altogether
    trail.push({ x, z });
    if (trail.length > 40) trail.shift();
  }

  /** The latest footstep of its friend that it can walk to in a straight line. Null when that brings it hardly nearer to them. */
  private footstep(visitor: Visitor, away: number): Spot | null {
    for (let i = this.trail.length - 1; i >= 0; i--) { const s = this.trail[i], left = apart(s, visitor); if (left > away * 0.75) return null; if (left > 1.5 && this.walkable(this.walker, s)) return apart(s, this.walker) > 0.9 ? s : null; }
    return null;
  }

  /** Out of the way of a friend who comes straight on. `side`: to their right or left, `c` and `s`: the direction they go in. */
  private stepAside(side: number, c: number, s: number): void {
    const w = this.walker;
    for (const on of [side, -side]) for (const back of [0, 0.8, -0.8]) {
      const p = { x: w.x + c * on * 1.5 + s * back, z: w.z - s * on * 1.5 + c * back };
      if (this.walkable(w, p)) { this.path = [p]; this.begin('wander', 1e9); return; }
    }
  }

  /** The friend is up on the bridge or in the garden. It stays near the place where they went, and looks up now and then. */
  private linger(dt: number, visitor: Visitor): number {
    if (this.rests.look < 0) { this.rests.look = 12 + this.rnd() * 10; if (!this.path.length) this.begin('watch', 4); }
    return this.potter(dt, visitor, 20, this.walker);
  }

  // ------------------------------------------------------------ showing the way

  /** Finds a place that the friend has not seen yet, and a way there. */
  private offer(): boolean {
    const w = this.walker, [from, to] = Y.showEvery;
    this.together = 0;
    this.show = from + this.rnd() * (to - from);
    const far = (s: Sight) => (s.urgent ? 0 : apart(s, w) * (s.hidden ? Y.show.closer : 1)), sight = [...this.sights()].filter((s) => apart(s, w) > 14 && apart(s, w) < (s.urgent ? 1e3 : this.habits.within)).sort((a, b) => far(a) - far(b))[0];
    if (sight) this.showTo(sight);
    return false;
  }

  /** Looks for a way there, and sets out as soon as it has found one. */
  private showTo(sight: Sight): void {
    const w = this.walker, goal = sight.hidden ? this.over(sight, w) : this.paths.nearest(sight, sight, 9);
    if (!goal) return;
    this.search = { steps: this.paths.search(w, goal, (sight.urgent ? A.within : this.habits.within) * 2.2), then: (path) => {
      if (!path || !this.friend) return;
      this.go('lead');
      this.route = path;
      this.sight = sight;
      this.sing1(0.2, 1.8);
      this.onNews('lead');
    } };
  }

  /**
   * Where it has to stand so that its lips reach something in the ground. A friend comes from the same side as it does, so it
   * goes a little further around: they should see the place, and not its back.
   */
  private over(what: Spot, from: Spot): Spot | null {
    const r = -SCRAPE * this.size, a = Math.atan2(from.x - what.x, from.z - what.z), spots: { p: Spot; cost: number }[] = [];
    for (let i = 0; i < 24; i++) {
      const turn = wrapAngle(i * 0.2618), b = a + turn, p = { x: what.x + Math.sin(b) * r, z: what.z + Math.cos(b) * r };
      if (this.paths.free(p.x, p.z) && !this.crowded(p) && this.paths.clear(p, { x: what.x + Math.sin(b) * r * 1.5, z: what.z + Math.cos(b) * r * 1.5 })) spots.push({ p, cost: Math.abs(Math.abs(turn) - 1.6) + apart(p, this.walker) * 0.02 });
    }
    if (spots.length) return spots.reduce((x, y) => (y.cost < x.cost ? y : x)).p;
    return this.paths.nearest(what, what, 4);
  }

  /** Stands over something hidden, waits for its friend, and scrapes the moss away with its nose. */
  private unearth(dt: number, visitor: Visitor, away: number): number {
    const S = Y.show, w = this.walker, what = this.sight;
    if (!what) { this.go('follow'); return 0; }
    this.face = headingTo(w, what);
    const turned = Math.abs(wrapAngle(this.face - w.yaw)) < 0.12;
    if (!this.scraped && (away > S.near || !turned || apart(visitor, what) < 0.75)) {
      // It looks at its friend, then at the place, then at its friend again.
      if (this.mood !== 'watch') this.begin('watch', 1e9);
      if (this.waited % 8 < dt) this.sing1(0.4, 1.7);
      this.waited += dt;
      if (this.waited % 5 < 3.2) this.lookAt(visitor, 1); else this.point(0);
      if (this.waited > S.waits || away > 34) this.go('follow');
      return 0;
    }
    this.scraped += dt;
    const on = this.scraped - 1.3; // the head has to come down first
    if (on < S.scrapes) {
      this.point(clamp(on, 0, 1));
      if (on > 0) this.onScrape(what.name, on / S.scrapes);
      if (on > 0 && on % (1 / S.pace) < dt) this.onBite();
      return 0;
    }
    this.onScrape(what.name, 1);
    this.lookAt(visitor, 1);
    if (on > S.scrapes + 0.5 && on - dt <= S.scrapes + 0.5) this.sing1(0, 2.2);
    if (on > S.scrapes + 2.6) { this.go('follow'); this.together = 0; }
    return 0;
  }

  /** Lowers its nose to what lies in front of it. `share`: how far it swings its head from side to side there. */
  private point(share: number): void {
    const S = Y.show, swing = Math.sin(this.scraped * S.pace * Math.PI * 2) * S.swing * share;
    this.wantGaze.set(-swing * 0.35, -1.6, -1);
    this.reachFor(swing, SCRAPE + 0.06 * Math.cos(this.scraped * S.pace * Math.PI * 4) * share);
    this.headSeconds = share ? 0.42 : 1.1;
  }

  private lead(dt: number, visitor: Visitor, away: number): number {
    const w = this.walker, end = this.route.at(-1);
    if (end && this.sight?.hidden && apart(w, end) < 0.4) { this.go('show'); return 0; }
    if (!end || !this.sight || !this.sights().some((s) => s.name === this.sight!.name) || (!this.sight.hidden && apart(w, end) < 1.6)) {
      this.sing1(0.4, 2.2);
      this.go('follow');
      return 0;
    }
    // Too far ahead: stop, turn around, call.
    const { ahead } = this.habits, waits = away > (this.waited > 0 ? ahead * 0.62 : ahead);
    if (waits) {
      if (this.waited === 0 || this.waited % 9 < dt) this.sing1(0.6, 1.6);
      this.waited += dt;
      this.regard(visitor);
      if (this.waited > 26 || away > 26) this.go('follow');
      return 0;
    }
    // Somebody stands where it wants to stand: then from another side.
    if (this.sight.hidden && this.crowded(end) && apart(w, end) < 4) {
      const p = this.over(this.sight, w);
      if (p && !this.crowded(p) && this.walkable(w, p)) this.route = this.path = [p];
      else { this.waited += dt; this.regard(visitor); if (this.waited > 26) this.go('follow'); return 0; }
    }
    if (this.waited > 0 || !this.path.length) {
      this.waited = 0;
      // Corners that it has passed meanwhile are taken off the route.
      while (this.route.length > 1 && this.walkable(w, this.route[1])) this.route.shift();
      this.path = this.route;
      this.begin('wander', 1e9);
    }
    return this.travel(clamp(visitor.speed * 0.9 + (ahead * 0.8 - away) * 0.35, 0.7, Y.play + 0.5));
  }

  // ------------------------------------------------------------ getting there

  /** A place beside someone, on the side away from the player. */
  private besides(who: Grazer, r: number, visitor: Visitor): Spot | null {
    const out = Math.atan2(who.x - visitor.x, who.z - visitor.z);
    for (const turn of [0.9, -0.9, 0.3, -0.3, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const p = { x: who.x + Math.sin(out + turn) * r, z: who.z + Math.cos(out + turn) * r };
      if (this.paths.free(p.x, p.z) && !this.crowded(p)) return p;
    }
    return this.paths.nearest(who, who, 8);
  }

  /** A place in front of the player's eyes, as near to the straight way there as it can be. */
  private facingSpot(visitor: Visitor, near: number): Spot | null {
    const w = this.walker, here = Math.atan2(w.x - visitor.x, w.z - visitor.z), front = visitor.yaw + Math.PI, side = clamp(wrapAngle(here - front), -0.65, 0.65);
    for (let i = 0; i < 18; i++) {
      const a = front + side + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.32, r = near + Math.floor(i / 6) * 0.5, p = { x: visitor.x + Math.sin(a) * r, z: visitor.z + Math.cos(a) * r };
      if (this.paths.free(p.x, p.z) && !this.crowded(p) && !this.disturbs(p, a)) return p;
    }
    return null;
  }

  /** A place at somebody's side, a little ahead of them. On the side from which it comes, if there is room. */
  private flankOf(visitor: Visitor, near: number): (Spot & { yaw: number }) | null {
    const w = this.walker, c = Math.cos(visitor.yaw), s = Math.sin(visitor.yaw), here = (w.x - visitor.x) * c - (w.z - visitor.z) * s > 0 ? 1 : -1;
    for (const side of [here, -here]) for (const turn of [1.25, 1.5, 1.05, 1.75]) for (const r of [near, near + 0.4]) {
      const a = visitor.yaw - side * turn, p = { x: visitor.x - Math.sin(a) * r, z: visitor.z - Math.cos(a) * r, yaw: visitor.yaw + side * 0.75 };
      if (this.paths.free(p.x, p.z) && !this.crowded(p) && !this.disturbs(p, p.yaw)) return p;
    }
    return null;
  }

  /** Whether it would lie on somebody's nose there. `a`: the direction in which its back is. */
  private disturbs(p: Spot, a: number): boolean {
    return this.grown.some((g) => g.low > 0.3 && [0, 0.6].some((d) => apart(g.pose.at[7], { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }) < 1.25));
  }

  override reconsider(): void {
    const going = this.path.length > 0;
    super.reconsider();
    this.search = null;
    if (going && !this.path.length && this.doing === 'lead') this.go('follow');
  }

  /** Looks for a way, a little in every frame. `keep`: goes on along the old one meanwhile. */
  private plan(goal: Spot | null, keep = false): void {
    if (!goal) return;
    const w = this.walker;
    if (!keep) this.path = [];
    if (this.walkable(w, goal)) { this.set([goal]); return; }
    // Around the grown ones, if that is no great detour. They may have moved on by the time it gets there.
    const others = (p: Spot) => apart(p, w) < 12 && this.crowded(p, 0.1), then = (path: Spot[] | null) => { if (path && !(keep && this.prefers(path, goal))) this.set(path); };
    this.search = { steps: this.paths.search(w, goal, Math.min(130, apart(w, goal) * 1.6 + 8), 100, others), then: (path) => { if (path) then(path); else this.search = { steps: this.paths.search(w, goal, 130), then }; } };
  }

  /** Rather goes on the way it is on than turn round for one that is hardly shorter. */
  private prefers(other: Spot[], goal: Spot): boolean {
    const w = this.walker, old = this.path;
    if (!this.planned || !old.length || !this.walkable(w, old[0])) return false; // somebody stands there now
    const turn = (path: Spot[]) => Math.abs(wrapAngle(headingTo(w, path[0]) - w.yaw)), length = (path: Spot[]) => path.reduce((sum, p, i) => sum + apart(i ? path[i - 1] : w, p), 0);
    return turn(other) > 1.6 && turn(old) < 1 && length(old) + 1.4 * apart(old.at(-1)!, goal) < length(other) + 2.5;
  }

  private set(path: Spot[]): void {
    // It has walked on while it was thinking. Don't turn back for corners that no longer matter.
    while (path.length > 1 && this.walkable(this.walker, path[1])) path.shift();
    this.path = path;
    this.planned = true;
    this.stuck = 0;
    if (this.mood !== 'wander') this.begin('wander', 1e9);
  }

  private think(): void {
    const s = this.search;
    if (!s) return;
    const step = s.steps.next();
    if (!step.done) return;
    this.search = null;
    s.then(step.value); // which may begin another one
  }

  /** Follows its path. `on`: the end of it moves on as well, so there is no need to slow down for it. */
  private travel(speed: number, on = false): number {
    const w = this.walker, path = this.path;
    if (this.mood !== 'wander' && this.mood !== 'lean') this.begin('wander', 1e9);
    while (path.length && apart(path[0], w) < (path.length > 1 ? 0.75 : 0.35)) path.shift();
    if (!path.length) { this.begin(this.doing === 'visit' || this.doing === 'rest' ? 'visit' : this.doing === 'home' ? 'graze' : 'watch', 2); return 0; }
    const goal = path[0], left = apart(goal, w);
    if (path.length === 1 && goal !== this.lane && this.crowded(goal)) { this.path = []; return 0; } // somebody stands there now
    const straight = headingTo(w, goal);
    this.face = this.heading = goal === this.lane ? straight : this.around(straight, left);
    // Somebody stands in the way: soon it looks for a way around them. If there is none, it waits a little instead of turning in circles.
    const detour = Math.abs(wrapAngle(this.face - straight));
    if (detour < 0.2) this.blocked = this.clock;
    else if (this.clock - this.blocked > (detour > 0.9 ? 0.7 : 1.6) && !this.search) {
      const jam = this.jam;
      this.blocked = this.clock + 1;
      if (apart(jam, w) > 2) Object.assign(jam, { x: w.x, z: w.z, times: 0 });
      if (++jam.times > 1) { jam.times = 0; this.path = []; this.rests.plan = 2 + this.rnd() * 2; this.begin('watch', 2); return 0; }
      this.plan(path.at(-1)!, true);
    }
    const side = clamp(wrapAngle(this.face - w.yaw), -0.7, 0.7);
    // Close to someone it draws its head back before it stops, not after.
    const reach = clamp(Math.min(this.near - CONFIG.wildlife.grazers.nearestTouch, this.space) / this.size - 0.45, 1.45, 2.35);
    this.wantHead.set(-Math.sin(side) * 1.1, 2.2 + (2.35 - reach) * 0.25, -reach); // the walker lets it nod with its steps
    this.wantGaze.set(-Math.sin(side), -0.12, -Math.cos(side));
    this.headSeconds = this.size < Y.size ? 1.15 : 0.9;
    return path.length > 1 || on ? speed : Math.max(0.2, Math.min(speed, left * 1.5));
  }

  /** Circles that the grown ones stand in. While it shows the way, its friend is one of those that it walks around. */
  private *bodies(): Generator<{ x: number; z: number; r: number }> {
    if (this.pal) yield { x: this.pal.x, z: this.pal.z, r: 0.92 };
    // Whoever sleeps has the head on the ground, where somebody small could step on it.
    for (const g of this.grown) if (g.low > 0.3) { const head = g.pose.at[7]; yield { x: head.x, z: head.z, r: 0.6 }; }
    for (const g of this.grown) for (const along of [-1.1, -0.3, 0.6, 1.3]) yield { x: g.x + Math.sin(g.walker.yaw) * along * g.size, z: g.z + Math.cos(g.walker.yaw) * along * g.size, r: 0.62 * g.size + this.own };
  }

  /** Metres from its chest to the flank of a grown one in front of it, and a little more. */
  private beforeNose(): number {
    const w = this.walker, on = 0.7 * this.size, x = w.x - Math.sin(w.yaw) * on, z = w.z - Math.cos(w.yaw) * on;
    let least = Infinity;
    for (const b of this.bodies()) if ((x - b.x) * Math.sin(w.yaw) + (z - b.z) * Math.cos(w.yaw) > -0.2) least = Math.min(least, Math.hypot(x - b.x, z - b.z) - b.r + this.own);
    return least + 0.3;
  }

  private crowded(p: Spot, room = 0): boolean {
    for (const b of this.bodies()) if (Math.hypot(p.x - b.x, p.z - b.z) < b.r + room) return true;
    return false;
  }

  /** Free ground all the way, and nobody stands on it. Looks at the others for a few metres only: they move. */
  private walkable(a: Spot, b: Spot): boolean {
    if (!this.paths.clear(a, b)) return false;
    const d = apart(a, b), dx = (b.x - a.x) / (d || 1), dz = (b.z - a.z) / (d || 1);
    for (let t = Math.min(0.6, d); t <= Math.min(d, 9); t += 0.4) if (this.crowded({ x: a.x + dx * t, z: a.z + dz * t })) return false;
    return true;
  }

  /** Bends its way around the grown ones, who never look out for it. `left`: metres to go. */
  private around(face: number, left: number): number {
    const w = this.walker;
    if (!this.crowded(w, 2.6)) return face;
    const open = (a: number) => [0.35, 0.7, 1.1, 1.6].every((d) => { if (d > left + 0.1) return true; const p = { x: w.x - Math.sin(a) * d, z: w.z - Math.cos(a) * d }; return !this.crowded(p) && this.paths.free(p.x, p.z); });
    // The least detour, but not left now and right in the next moment: it keeps to the way it has begun to turn.
    let best = Infinity, way = 0;
    for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7]) {
      const cost = Math.abs(turn) + 0.6 * Math.abs(wrapAngle(face + turn - this.heading));
      if (cost < best && open(face + turn)) { best = cost; way = turn; }
    }
    if (best < Infinity) return face + way;
    // Hemmed in: straight away from the nearest of them.
    let near = 1e9, out = face;
    for (const b of this.bodies()) { const d = Math.hypot(w.x - b.x, w.z - b.z) - b.r; if (d < near) { near = d; out = Math.atan2(b.x - w.x, b.z - w.z); } }
    return out;
  }

  /** Whether a grown one is about to walk over this place. */
  private ahead(p: Spot, room = 0): boolean { return this.grown.some((g) => g.bound && g.aside(p, 3.5) < CONFIG.wildlife.grazers.child.clear + room + this.own - 0.38); }

  /** Steps out of the way of a grown one that comes too close: away from it, rather ahead than back, and never into the face of the player. */
  private dodge(visitor: Visitor, away: number): boolean {
    const w = this.walker;
    if (this.rests.dodge > 0 || !(this.length.some((p) => this.ahead(p)) || this.crowded(w, this.grown.some((g) => g.walker.speed > 0.1 || Math.abs(g.walker.turning) > 0.1) ? 0.3 : 0.12))) return false;
    this.rests.dodge = 0.6;
    let near = Infinity, out = 0, best: Spot | null = null, least = Infinity;
    for (const b of this.bodies()) { const d = Math.hypot(w.x - b.x, w.z - b.z) - b.r; if (d < near) { near = d; out = Math.atan2(b.x - w.x, b.z - w.z); } }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, p = { x: w.x - Math.sin(a) * 1.9, z: w.z - Math.cos(a) * 1.9 }, cost = Math.abs(wrapAngle(a - out)) * 1.5 + Math.abs(wrapAngle(a - w.yaw));
      if (away < 6 && apart(p, visitor) < Math.min(away + 0.1, this.close)) continue;
      if (cost < least && !this.crowded(p, 0.35) && !this.ahead(p, 0.1) && this.paths.clear(w, p)) { best = p; least = cost; }
    }
    if (best) this.set([(this.yields = best)]);
    return best !== null;
  }

  /** Never runs into anyone, and notices when it gets nowhere. */
  private careful(dt: number, speed: number, visitor: Visitor): number {
    if (speed <= 0) { this.stuck = 0; return 0; }
    const w = this.walker, nose = 0.85 + 1.5 * Math.max(0, this.size - Y.grow.size), fx = w.x - Math.sin(w.yaw) * nose, fz = w.z - Math.cos(w.yaw) * nose;
    for (const v of [visitor, this.passer]) if (v && v.level === 'land' && Math.hypot(v.x - fx, v.z - fz) < 0.85) speed = 0;
    speed *= this.givesWay(this.smaller);
    // Out from between the others it goes straight on, but not before the feet of one who walks.
    if (this.lane && this.path[0] === this.lane && this.grown.some((g) => g.walker.speed > 0.1 && (g.aside({ x: fx, z: fz }, 3.6, -0.9) < 0.4 || g.aside(w, 3.6, -0.9) < 0.4))) { this.stuck = 0; return 0; }
    // Turn first, then go on, where a trunk or a grown one stands in the way.
    // The faster it goes, the sooner it has to begin.
    const soon = w.speed * 0.45;
    if (this.crowded({ x: fx, z: fz }, -0.05) || (soon > 0.3 && this.crowded({ x: fx - Math.sin(w.yaw) * soon, z: fz - Math.cos(w.yaw) * soon }, -0.05))) speed = Math.min(speed, 0.25);
    else if (Math.abs(wrapAngle((this.face ?? w.yaw) - w.yaw)) > 0.3 && !this.paths.free(fx - Math.sin(w.yaw) * w.speed * 0.25, fz - Math.cos(w.yaw) * w.speed * 0.25)) speed = Math.min(speed, 0.55);
    this.stuck = w.speed < 0.08 && Math.abs(w.turning) < 0.1 ? this.stuck + dt : 0;
    if (this.stuck > 1.6) { this.stuck = 0; this.path = []; this.rests.plan = 0.2; }
    return speed;
  }
}
