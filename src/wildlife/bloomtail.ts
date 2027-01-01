// The bloomtail: it goes from plant to plant, sits up to look and to smell, and naps in the shade. If someone startles it, it
// curls up below its own blossom and is a flower among others. To those who are quiet it comes, and from its nest it brings them a seed.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { touchField } from '../rendering/touchField.ts';
import type { Visitor } from './calm.ts';
import { apart, Glide, headingTo, soon, wrapAngle } from './easing.ts';
import type { Spot } from './paths.ts';
import type { Range } from './range.ts';
import { clamp, lerp, smooth } from './sculpt.ts';

const B = CONFIG.wildlife.bloomtail, Y = new Vector3(0, 1, 0), v = new Vector3(), q = new Quaternion(), tilt = new Quaternion();
/** Nobody comes closer to the middle of its house than this, in metres, except through the door. */
const WALL = 0.46;

/**
 * look: sits and looks about. go: on the way somewhere. smell: up on its hind legs beside a plant. nap: curled up, the blossom
 * half open. hide: the same, but wide awake, and the blossom wide open. visit: coming to someone quiet, and sitting with them.
 * give: lays down a seed. purr: under a hand.
 */
export type BloomtailMood = 'look' | 'go' | 'smell' | 'nap' | 'hide' | 'visit' | 'give' | 'purr';
export type BloomtailSound = 'trill' | 'answer' | 'purr' | 'rustle' | 'startle' | 'give';

export class Bloomtail {
  x = 0; y = 0; z = 0; yaw = 0;
  /** There is one, and this is where it lives. */
  present = false;
  aloft = false;
  /** It has a nest here. Then it is braver, and has something to give. */
  settled = false;
  /** Its nest, and a place in front of the door. */
  den: (Spot & { door: Spot }) | null = null;
  readonly size = B.size;
  readonly chance = 0.37;
  readonly turn = new Quaternion();
  mood: BloomtailMood = 'look';
  /** Where it is in its step, in radians, and how much of it is a leap. */
  step = 0;
  gait = 0;
  /** 1: up on its hind legs. 1: curled up. 1: the blossom is wide open. */
  readonly rear = new Glide(0);
  readonly curl = new Glide(0);
  readonly bloom = new Glide(0.35);
  readonly look = { yaw: 0, nod: 0 };
  readonly swing = { x: 0, z: 0 };
  lids = 0;
  glow = 0;
  /** What grows around its home. */
  plants: readonly Spot[] = [];
  onSound: (what: BloomtailSound) => void = () => {};
  /** It lays something down here. */
  onGift: (at: { x: number; y: number; z: number }) => void = () => {};
  private range: Range | null = null;
  private readonly rnd: () => number;
  private readonly head = new Glide(0);
  private readonly nod = new Glide(0);
  private wantYaw = 0;
  private wantNod = 0;
  private goal: Spot | null = null;
  /** What it does once it is there. */
  private then: BloomtailMood = 'look';
  private hurry = 0;
  /** On the way to the door to sleep inside, and on the way through the door. */
  private entering = false;
  private threshold = false;
  private pace = 0;
  private facing = 0;
  private clock = 0;
  private moodFor = 0;
  private until = 3;
  private lookNext = 0;
  private blink = 1;
  private listen = 0;
  /** Seconds for which it sways along with the garden, and when that began. */
  private sways = 0;
  private swayed = 0;
  /** Seconds until it has found another seed. */
  private seeking = B.gift.first;

  constructor(rnd: () => number) { this.rnd = rnd; }

  /** Comes to live in a place, or leaves it. */
  settle(range: Range | null, at: Spot | null, den: (Spot & { door: Spot }) | null, aloft: boolean): void {
    const moved = range !== null && range !== this.range;
    this.present = range !== null && at !== null;
    this.settled = den !== null;
    this.den = den;
    this.aloft = aloft;
    this.range = range;
    if (!range || !at || !moved) return;
    const from = range.nearest(at, 6) ?? at;
    this.x = from.x; this.z = from.z; this.y = range.land.height(from.x, from.z);
    this.yaw = this.facing = this.rnd() * Math.PI * 2;
    this.goal = null;
    this.pace = this.gait = 0;
    for (const g of [this.rear, this.curl]) g.value = 0;
    this.begin('look', 2);
    this.stand(1);
  }

  /** Nobody would tell it from a plant now. */
  get disguised(): boolean { return this.mood === 'hide' && this.curl.value > 0.9; }

  private begin(mood: BloomtailMood, seconds = 0): void { this.mood = mood; this.moodFor = 0; this.until = seconds; }

  /** Under the leaves of its nest. */
  get inside(): boolean { return this.den !== null && apart(this, this.den) < 0.4; }

  /** Straight from here to there, and not through its own house. */
  private open(to: Spot): boolean { return this.range!.clear(this, to) && !this.blocked(to); }

  private blocked(to: Spot): boolean {
    const { den } = this;
    if (!den) return false;
    const x = to.x - this.x, z = to.z - this.z, t = clamp(((den.x - this.x) * x + (den.z - this.z) * z) / (x * x + z * z || 1));
    return Math.hypot(this.x + x * t - den.x, this.z + z * t - den.z) < Math.min(WALL, apart(this, den));
  }

  private walk(to: Spot, then: BloomtailMood, hurry: number, threshold = false): void { this.goal = to; this.then = then; this.hurry = hurry; this.threshold = threshold; this.entering = false; this.begin('go'); }

  /** A hand: it opens its blossom under a quiet one, and turns into a flower under any other. */
  touched(visitor: Visitor): boolean {
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) { this.curlUp(); return false; }
    if (this.mood !== 'purr') this.onSound('purr');
    this.goal = null;
    this.begin('purr', 5);
    return true;
  }

  private curlUp(): void {
    this.goal = null;
    if (this.mood !== 'hide') this.onSound('startle');
    this.begin('hide', B.hideSeconds[0] + this.rnd() * (B.hideSeconds[1] - B.hideSeconds[0]));
  }

  /** Someone hums: it sits up, opens its blossom, and trills. */
  hear(): void {
    if (!this.present || this.mood === 'hide' || this.mood === 'give') return;
    this.goal = null;
    if (this.mood !== 'visit' && this.mood !== 'purr') this.begin('look', 4 + this.rnd() * 3);
    this.listen = 4;
    this.lookNext = this.clock + 4;
    this.onSound('answer');
  }

  /** The garden plays: it sits up, opens its blossom, and sways along for so many seconds. */
  enjoy(seconds: number): void {
    if (!this.present || this.mood === 'hide' || this.mood === 'give') return;
    this.goal = null;
    if (this.mood !== 'visit' && this.mood !== 'purr') this.begin('look', seconds);
    if (this.sways <= 0) this.swayed = this.clock;
    this.listen = this.sways = Math.max(this.listen, seconds);
  }

  update(dt: number, visitor: Visitor): void {
    const { range } = this;
    if (!this.present || !range) return;
    this.clock += dt;
    this.moodFor += dt;
    this.seeking -= dt;
    const away = apart(this, visitor), need = this.settled ? B.visitCalm[1] : B.visitCalm[0];
    // Too fast, or a foot too close: away, and then down between the plants.
    if (this.mood !== 'hide' && ((away < B.shyWithin && visitor.alarm > 0.35) || (away < B.tooClose && visitor.speed > 0.5))) this.flee(visitor, away);
    // There is no room to sit up in the nest: out first.
    if (this.den && this.inside && (this.mood === 'look' || this.mood === 'visit')) this.walk(this.den.door, this.mood, 0.3, true);
    switch (this.mood) {
      case 'look':
        this.gaze(visitor, away);
        if (visitor.calm > need && away < B.visitWithin && this.moodFor > 1) this.begin('visit');
        else if (this.moodFor > this.until) this.wander(visitor);
        break;
      case 'go':
        if (!this.goal && this.entering && this.den) this.walk(this.den, 'nap', 0, true);
        else if (!this.goal) { this.threshold = false; if (this.then === 'hide') this.curlUp(); else this.begin(this.then, this.then === 'smell' ? 3 + this.rnd() * 3 : this.then === 'nap' ? 18 + this.rnd() * 25 : 2 + this.rnd() * 5); }
        else if (this.moodFor > 14) { this.goal = null; this.then = 'look'; this.entering = false; }
        break;
      case 'smell': {
        const plant = this.plants.reduce<Spot | null>((best, p) => (!best || apart(p, this) < apart(best, this) ? p : best), null);
        if (plant) this.facing = headingTo(this, plant);
        this.wantYaw = 0.22 * Math.sin(this.clock * 1.7);
        this.wantNod = 0.12 + 0.16 * Math.sin(this.clock * 5.2) * smooth(-0.2, 0.6, Math.sin(this.clock * 0.9));
        if (this.moodFor > this.until) this.begin('look', 1 + this.rnd() * 3);
        break;
      }
      case 'nap':
        this.wantYaw = this.wantNod = 0;
        if (this.moodFor > this.until) this.begin('look', 2 + this.rnd() * 3);
        break;
      case 'hide':
        this.wantYaw = this.wantNod = 0;
        if (visitor.alarm > 0.25 && away < B.shyWithin * 1.4) this.moodFor = Math.min(this.moodFor, 1);
        if (this.moodFor > this.until) { this.begin('look', 2 + this.rnd() * 2); this.onSound('trill'); }
        break;
      case 'visit': this.visit(visitor, away, need); break;
      case 'give':
        this.lookTo(visitor, 1);
        this.wantNod = -0.75 * smooth(0.1, 0.6, this.moodFor) * smooth(1.7, 1.1, this.moodFor);
        if (this.moodFor - dt < 0.9 && this.moodFor >= 0.9) { const s = this.size * 0.75; this.onSound('give'); this.onGift({ x: this.x - Math.sin(this.yaw) * s, y: this.y + 0.12, z: this.z - Math.cos(this.yaw) * s }); }
        if (this.moodFor > 2) { this.seeking = B.gift.every; this.begin('visit'); }
        break;
      case 'purr':
        this.lookTo(visitor, 1);
        this.facing = headingTo(this, visitor);
        if (this.moodFor > this.until) this.begin(visitor.calm > need * 0.6 ? 'visit' : 'look', 4);
        break;
    }
    this.move(dt, visitor);
    this.express(dt);
    // It slips through tall grass, which closes behind it.
    if (Math.max(Math.abs(this.x - visitor.x), Math.abs(this.z - visitor.z)) < CONFIG.floor.wide / 2) touchField.press(this.x, this.z, 0, 0, dt, 0.38);
  }

  // ------------------------------------------------------------ moods

  private wander(visitor: Visitor): void {
    const range = this.range!, { home } = range, nap = this.rnd() < (this.settled ? 0.22 : 0.08), clear = (p: Spot) => Math.max(0, 1.5 - apart(p, visitor)) * 3;
    if (nap && this.den) {
      // Home, and in through the door.
      const { door } = this.den;
      if (this.open(door)) { this.walk(door, 'nap', 0); this.entering = true; return; }
      const step = range.pick(this.rnd, this, 1, 5, (p) => -apart(p, door));
      if (step && this.open(step)) return this.walk(step, 'look', 0.3);
    }
    if (!nap && this.plants.length && this.rnd() < 0.75) {
      // To another plant: not the closest, for it has just been there.
      const near = this.plants.filter((p) => apart(p, this) > 1.1 && apart(p, home) < home.radius), plant = near[Math.floor(this.rnd() * near.length)];
      if (plant) {
        for (let i = 0; i < 10; i++) {
          const a = headingTo(plant, this) + (this.rnd() - 0.5) * 2.4, at = { x: plant.x - Math.sin(a) * B.beside, z: plant.z - Math.cos(a) * B.beside };
          if (range.free(at.x, at.z) && this.open(at) && !clear(at)) return this.walk(at, 'smell', this.rnd() * 0.7);
        }
      }
    }
    const goal = nap ? range.nearest(home, 3) : range.pick(this.rnd, this, 1, 4.5, (p) => -apart(p, home) * 0.12 - clear(p) - (this.blocked(p) ? 9 : 0) + this.rnd());
    if (goal && this.open(goal)) this.walk(goal, nap ? 'nap' : 'look', nap ? 0 : this.rnd());
    else this.begin(nap ? 'nap' : 'look', nap ? 20 : 2);
  }

  private flee(visitor: Visitor, away: number): void {
    if (this.mood === 'go' && this.then === 'hide') return;
    if (this.inside) { this.curlUp(); return; }
    // Where other plants stand, one more is not noticed.
    const among = (p: Spot) => this.plants.reduce((sum, o) => sum + Math.max(0, 1 - Math.abs(apart(o, p) - 0.6) * 1.2), 0);
    const goal = away < 1.1 ? null : this.range!.pick(this.rnd, this, 1.4, 4, (p) => (this.blocked(p) ? -9 : 0) + Math.min(apart(p, visitor), 5) * 0.5 + Math.min(2, among(p)) - Math.max(0, Math.cos(headingTo(this, p) - headingTo(this, visitor))) * 2, 24);
    this.onSound('startle');
    if (goal) this.walk(goal, 'hide', 1); else { this.goal = null; this.begin('hide', B.hideSeconds[1]); }
  }

  private visit(visitor: Visitor, away: number, need: number): void {
    if (visitor.calm < need * 0.6) { this.goal = null; this.begin('look', 2); return; }
    const near = this.settled ? B.visitDistance[0] : B.visitDistance[1];
    if (away > near + 0.45) {
      // In short runs, with a look in between.
      if (this.moodFor < 0.7 + this.chance) { this.gaze(visitor, away); return; }
      const front = visitor.yaw + Math.PI, here = Math.atan2(this.x - visitor.x, this.z - visitor.z), range = this.range!;
      for (let i = 0; i < 9; i++) {
        const a = front + wrapAngle(here - front) * 0.4 + (this.rnd() - 0.5) * 1.2, r = near + i * 0.12, p = { x: visitor.x + Math.sin(a) * r, z: visitor.z + Math.cos(a) * r };
        if (range.free(p.x, p.z) && this.open(p)) return this.walk(p, 'visit', 0.35);
      }
      const nearer = range.pick(this.rnd, this, 0.8, 3, (p) => -apart(p, visitor) - (this.blocked(p) ? 9 : 0));
      if (nearer && this.open(nearer) && apart(nearer, visitor) < away - 0.3) return this.walk(nearer, 'visit', 0.35);
      this.gaze(visitor, away);
      return;
    }
    this.facing = headingTo(this, visitor);
    this.lookTo(visitor, 1);
    // Only for someone who sits down with it.
    if (this.settled && visitor.sitting && this.seeking < 0 && this.moodFor > 1.6 && this.moodFor < 40) { this.begin('give'); return; }
    if (this.moodFor > 7 + this.chance * 6) { this.moodFor = 2; if (this.rnd() < 0.6) this.onSound('trill'); }
  }

  /** From one side to the other in two beats. */
  private get beat(): number { return this.sways > 0 ? Math.sin(((this.clock - this.swayed) / (CONFIG.gardenSong.beat * 4)) * Math.PI * 2) : 0; }

  private gaze(visitor: Visitor, away: number): void {
    if (this.sways > 0) { this.wantYaw = this.beat * 0.34; this.wantNod = 0.16 + 0.1 * Math.abs(this.beat); return; }
    if (this.listen > 0) { this.lookTo(visitor, 1); return; }
    if (this.clock < this.lookNext) return;
    this.lookNext = this.clock + 0.8 + this.rnd() * 2.4;
    if (away < 9 && this.rnd() < 0.6) { this.lookTo(visitor, 1); return; }
    this.wantYaw = (this.rnd() - 0.5) * 1.9;
    this.wantNod = (this.rnd() - 0.4) * 0.5;
  }

  private lookTo(visitor: Visitor, share: number): void {
    const up = visitor.y + visitor.eye - this.y - (0.45 + 0.3 * this.rear.value) * this.size;
    this.wantYaw = clamp(wrapAngle(headingTo(this, visitor) - this.yaw), -1.1, 1.1) * share;
    this.wantNod = clamp(Math.atan2(up, Math.max(0.35, apart(this, visitor))), -0.35, 0.75) * share;
  }

  // ------------------------------------------------------------ on its feet

  private move(dt: number, visitor: Visitor): void {
    const range = this.range!, g = this.goal, L = range.land;
    let want = 0;
    if (g) {
      const left = apart(this, g), to = headingTo(this, g), off = Math.abs(wrapAngle(to - this.yaw));
      if (left < 0.1) this.goal = null;
      else { this.facing = to; want = lerp(B.speed[0], B.speed[1], this.hurry) * smooth(1.5, 0.35, off) * clamp(left / 0.5, 0.25, 1); }
    }
    // It turns on the spot, or in a bow while it runs.
    const swing = wrapAngle(this.facing - this.yaw), step = clamp(swing, -1, 1) * Math.min(1, dt * (this.goal ? 9 : 5));
    if (this.mood !== 'nap' && this.mood !== 'hide') this.yaw += step;
    this.pace += (want - this.pace) * soon(dt, want > this.pace ? 0.16 : 0.07);
    const x = this.x - Math.sin(this.yaw) * this.pace * dt, z = this.z - Math.cos(this.yaw) * this.pace * dt;
    const { den } = this, walled = den !== null && Math.hypot(x - den.x, z - den.z) < Math.min(WALL, apart(this, den)) - 1e-4;
    if ((this.threshold || (!walled && range.free(x, z)) || range.leaves(this, x, z) || (!walled && range.passes({ x, z }, this.yaw))) && (Math.hypot(x - visitor.x, z - visitor.z) > 0.45 || Math.hypot(x - visitor.x, z - visitor.z) > apart(this, visitor))) { this.x = x; this.z = z; }
    else { this.pace = 0; if (this.moodFor > 0.6) this.goal = null; }
    this.y = L.height(this.x, this.z);
    // Small quick steps when it walks, long leaps when it runs.
    const turning = this.goal ? 0 : Math.min(0.3, Math.abs(step) / Math.max(dt, 1e-3) * 0.12), run = smooth(B.speed[0] * 0.8, B.speed[1], this.pace);
    this.step = (this.step + (this.pace / (this.size * lerp(0.75, 2.1, run)) + turning * 2.2) * Math.PI * 2 * dt) % (Math.PI * 200);
    this.gait += (Math.min(1, smooth(0.02, B.speed[0], this.pace) * lerp(0.42, 1, run) + turning) - this.gait) * soon(dt, 0.08);
    this.stand(soon(dt, 0.1));
    // The tail is late for every turn.
    this.swing.x += (clamp(swing, -1, 1) * 0.16 * (this.goal ? 1 : 0.5) + this.beat * B.sways - this.swing.x) * soon(dt, 0.22);
    this.swing.z += (this.pace * 0.05 - this.swing.z) * soon(dt, 0.3);
  }

  private stand(share: number): void {
    const L = this.range!.land, e = 0.16, sx = (L.height(this.x + e, this.z) - L.height(this.x - e, this.z)) / (2 * e), sz = (L.height(this.x, this.z + e) - L.height(this.x, this.z - e)) / (2 * e);
    v.set(-sx * 0.8, 1, -sz * 0.8).normalize();
    tilt.setFromUnitVectors(Y, v).multiply(q.setFromAxisAngle(Y, this.yaw));
    if (share >= 1) this.turn.copy(tilt); else this.turn.slerp(tilt, share);
  }

  // ------------------------------------------------------------ body language

  private express(dt: number): void {
    this.listen = Math.max(0, this.listen - dt);
    this.sways = Math.max(0, this.sways - dt);
    const { mood } = this, still = !this.goal && this.pace < 0.05, home = still && this.inside, down = mood === 'nap' || (mood === 'hide' && still) || home;
    const rear = !still || down ? 0 : mood === 'smell' ? 0.92 : this.listen > 0 ? 0.85 : mood === 'purr' ? 0.3 : mood === 'give' ? 0.12 : mood === 'visit' ? 0.62 : this.moodFor > 0.4 ? 0.55 : 0;
    this.rear.follow(rear, 0.34, dt);
    if (this.curl.value > 0.02 || down) { const was = this.curl.value; this.curl.follow(down ? 1 : 0, mood === 'hide' ? 0.3 : 0.75, dt); if (was < 0.5 && this.curl.value >= 0.5) this.onSound('rustle'); if (!down && this.curl.value < 0.02) this.curl.value = 0; }
    // When it sleeps in its nest, the blossom looks out of the roof.
    this.bloom.follow(home ? 0.3 : mood === 'hide' ? 1 : mood === 'purr' || this.listen > 0 ? 1 : mood === 'visit' && still ? 0.8 : mood === 'nap' ? 0.3 : mood === 'go' ? 0.12 : 0.42, mood === 'hide' ? 0.4 : 0.8, dt);
    this.look.yaw = this.head.follow(this.wantYaw, 0.26, dt);
    this.look.nod = this.nod.follow(this.wantNod, 0.28, dt);
    if (!still) this.wantYaw = this.wantNod = 0;
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.4 + this.rnd() * 4;
    this.lids += (Math.max(this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0, mood === 'purr' ? 0.65 : mood === 'nap' ? 1 : 0) - this.lids) * soon(dt, mood === 'nap' ? 0.4 : 0.045);
    this.glow += ((mood === 'purr' ? 1 : this.listen > 0 ? 0.55 : mood === 'visit' && still ? 0.25 : 0) - this.glow) * soon(dt, 0.7);
  }

  balls(add: (x: number, y: number, z: number, r: number) => void): void {
    if (!this.present) return;
    const s = this.size, up = this.rear.value * (1 - this.curl.value), low = this.curl.value;
    add(this.x, this.y + (0.3 + 0.14 * up) * s, this.z, 0.36 * s + 0.03);
    // The blossom can be touched as well.
    v.set(0, lerp(0.84, 0.62, low), lerp(0.6, 0, low)).multiplyScalar(s).applyQuaternion(this.turn);
    add(this.x + v.x, this.y + v.y, this.z + v.z, 0.2 * s + 0.02);
  }
}
