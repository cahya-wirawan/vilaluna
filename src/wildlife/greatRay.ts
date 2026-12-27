// The great sky ray. It circles in front of the garden in the sky, glides up to those who sit quietly at its edge, and
// carries them around the canyon. It always follows ways that have been measured beforehand, so it never comes too close
// to anything and never turns too sharply.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Visitor } from './calm.ts';
import { soon, wrapAngle } from './easing.ts';
import type { Flyer, RayCall } from './rays.ts';
import { clamp, smooth } from './sculpt.ts';
import { Skyway, type Bearing, type Gentle, type Point } from './skyway.ts';

const R = CONFIG.ride, points = (list: readonly (readonly number[])[]) => list as unknown as Point[], Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), q = new Quaternion();

/** All the ways it knows. */
export const waysOfTheGreatRay = () => {
  const n = R.circle.length, on = (k: number) => R.circle[k % n], { come, leave } = R, alone: Gentle = { speed: R.gentle.speed * R.alone, push: R.gentle.push * R.alone, side: R.gentle.side * R.alone ** 2, turn: R.gentle.turn * R.alone };
  return {
    circle: new Skyway(points(R.circle), { ...alone, speed: R.gentle.speed * 0.85 }, { closed: true }),
    come: new Skyway(points([on(come.from), on(come.from + 1), on(come.from + 2), ...come.via, ...R.perch]), alone, { stops: true }),
    leave: new Skyway(points([...R.perch, ...leave.via, on(leave.to), on(leave.to + 1), on(leave.to + 2)]), alone, { starts: true }),
    tour: new Skyway(points([...R.perch, ...R.tour, ...R.perch]), R.gentle, { starts: true, stops: true }),
  };
};

/** circle: flying in front of the garden. come: on its way to the edge. wait: at the edge. carry: flying around the canyon. leave: back to its circle. */
export type GreatMood = 'circle' | 'come' | 'wait' | 'carry' | 'leave';

export class GreatRay implements Flyer {
  x = 0; y = 0; z = 0; yaw = 0;
  readonly span = R.span;
  readonly chance = 0.62;
  readonly turn = new Quaternion();
  speed = 0;
  phase = 1;
  effort = 0;
  voice = 0;
  climb = 0;
  turning = 0;
  /** Radians that it has turned in the last step. */
  turned = 0;
  bank = 0;
  mood: GreatMood = 'circle';
  /** Someone sits on its back. */
  ridden = false;
  onCall: (seconds: number, kind: RayCall) => void = () => {};
  onMood: (mood: GreatMood) => void = () => {};
  /** It has heard or seen someone in the garden, and is on its way. */
  onHeard: () => void = () => {};
  readonly ways = waysOfTheGreatRay();
  private way: Skyway = this.ways.circle;
  private s = 0;
  private wanted = false;
  private quiet = 0;
  private alone = 0;
  private rest = 0;
  private answer = 1e9;
  private nextCall = 20;
  private sing = { at: 1e9, seconds: 0 };
  private readonly here = {} as Bearing;
  private readonly then = {} as Bearing;
  private readonly garden: { x: number; z: number; radius: number };

  constructor(garden: { x: number; z: number; radius: number }) {
    this.garden = garden;
    this.follow(this.ways.circle, this.ways.circle.length * 0.55);
    this.speed = this.way.speed(this.s);
    this.settle(0);
  }

  /** Metres flown on the present way, and how many there are. */
  get flown(): number { return this.s; }
  get left(): number { return this.way.length - this.s; }
  get waiting(): boolean { return this.mood === 'wait'; }

  private follow(way: Skyway, s = 0): void { this.way = way; this.s = way.wrap(s); }

  private feel(mood: GreatMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.alone = 0;
    this.onMood(mood);
  }

  /** `song`: it sings the song of the forest, which has a voice of its own. */
  call(kind: RayCall, seconds: number, song = false): void {
    this.sing = { at: 0, seconds };
    this.nextCall = Math.max(this.nextCall, seconds + (song ? 40 : 14));
    if (song) this.answer = 1e9;
    else this.onCall(seconds, kind);
  }

  /** Asks it to come to the edge of the garden. */
  invite(): void {
    if (this.mood !== 'circle' && this.mood !== 'leave' || this.wanted) return;
    this.wanted = true;
    this.onHeard();
    this.rest = 0;
    this.answer = Math.min(this.answer, 0.8);
  }

  /** Begins anew: on its circle, some metres before it can turn to the garden, or right at the edge. Only while nobody looks. */
  restart(where: number | 'edge'): void {
    this.ridden = this.wanted = false;
    this.rest = this.quiet = this.alone = 0;
    if (where === 'edge') this.follow(this.ways.come, this.ways.come.length - 0.001);
    else this.follow(this.ways.circle, this.ways.circle.knot(R.come.from) - where);
    this.speed = where === 'edge' ? 0 : this.way.speed(this.s);
    this.mood = where === 'edge' ? 'wait' : 'circle';
    this.settle(0);
  }

  /** Sets out for the flight around the canyon. */
  depart(): boolean {
    if (this.mood !== 'wait') return false;
    this.follow(this.ways.tour);
    this.ridden = true;
    this.feel('carry');
    return true;
  }

  /** The player hums. */
  hear(v: Visitor): void {
    if (Math.hypot(v.x - this.x, v.y - this.y, v.z - this.z) < R.hears) this.answer = Math.min(this.answer, 1.6);
    if (this.inGarden(v) && v.alarm < 0.3) this.invite();
  }

  private inGarden(v: Visitor): boolean { return v.level === 'aloft' && !v.flies && Math.hypot(v.x - this.garden.x, v.z - this.garden.z) < this.garden.radius + 1; }

  update(dt: number, v: Visitor): void {
    const near = Math.hypot(v.x - this.x, v.z - this.z), there = this.inGarden(v) && !this.ridden;
    this.rest -= dt;
    this.quiet = there && v.calm > R.calm && v.alarm < 0.2 ? this.quiet + dt : 0;
    if (this.quiet > R.patience && this.rest < 0) this.invite();
    if (this.wanted && !this.inGarden(v) && this.mood !== 'come') this.wanted = false;

    // Out of rest it needs a first push. At the edge it comes to rest ever more slowly.
    const { ways } = this, before = this.s, first = this.s < 1 && !this.way.closed ? this.way.speed(this.s + 0.4) : 0, landing = this.mood === 'come' || this.mood === 'carry' ? this.left * 1.3 + 0.012 : Infinity, target = Math.min(landing, Math.max(this.way.speed(this.s), first) * (this.wanted && this.mood === 'circle' ? R.eager : 1)), push = R.gentle.push * (this.ridden ? 1 : R.alone) * 1.15;
    this.speed += clamp(target - this.speed, -push * (this.left < 1.5 ? 2.2 : 1.3) * dt, push * dt);
    if (this.mood !== 'wait') this.s += this.speed * dt;
    switch (this.mood) {
      case 'circle': {
        const gate = ways.circle.knot(R.come.from), past = this.s >= gate && before < gate;
        if (this.s >= this.way.length) this.s -= this.way.length;
        if (this.wanted && past) { this.wanted = false; this.follow(ways.come, this.s - gate); this.feel('come'); }
        break;
      }
      case 'come': case 'carry':
        if (this.s >= this.way.length - 1e-4) { this.speed = 0; this.feel('wait'); }
        break;
      case 'wait':
        this.speed = 0;
        this.alone = near < R.reach * 1.6 && there ? 0 : this.alone + dt;
        // It is patient, but does not like people who rush about.
        if (!this.ridden && (this.alone > R.waits || (v.alarm > 0.6 && near < 14))) { this.rest = R.rest; this.follow(ways.leave); this.feel('leave'); }
        break;
      case 'leave':
        if (this.s >= this.way.length) { this.follow(ways.circle, ways.circle.knot(R.leave.to) + this.s - this.way.length); this.feel('circle'); }
    }

    if ((this.answer -= dt) < 0) { this.answer = 1e9; this.call('answer', this.ridden ? 5 : 4.4); }
    if ((this.nextCall -= dt) < 0) { this.nextCall = 34 + 30 * ((this.phase * 0.731) % 1); this.call('song', 5.5); }
    this.sing.at += dt;
    const { at, seconds } = this.sing;
    this.voice += (smooth(0, 0.8, at) * smooth(seconds + 0.4, seconds - 0.8, at) - this.voice) * soon(dt, 0.3);
    this.settle(dt);
  }

  /** Puts the body where the way leads. */
  private settle(dt: number): void {
    const at = this.way.at(this.s, this.here), yaw = Math.atan2(-at.dx, -at.dz), hover = smooth(1.2, 0, this.speed);
    this.turned = dt > 0 ? wrapAngle(yaw - this.yaw) : 0;
    this.turning = dt > 0 ? this.turned / dt : 0;
    this.yaw = yaw;
    this.climb = at.dy * this.speed;
    this.bank += (clamp(at.curve * this.speed * 1.15, -0.22, 0.22) - this.bank) * soon(dt, 0.9);
    // Long glides, and slow strong beats while it climbs, sets out or hovers.
    const work = Math.max(smooth(0.05, 0.22, at.dy) * 0.8, hover * 0.34, smooth(4, 1.5, this.speed) * 0.5, 0.75 * smooth(0.55, 0.9, Math.sin(this.s * 0.045 + 1)));
    this.effort += (work * (this.ridden ? 0.62 : 0.8) - this.effort) * soon(dt, 1.4);
    this.phase += dt * Math.PI * 2 * R.beat * (0.55 + 0.45 * this.effort);
    // The body rises against each beat. Whoever sits on it does not: the seat stays on the smooth way.
    this.x = at.x; this.z = at.z;
    this.y = at.y - Math.sin(this.phase + 0.6) * this.effort * 0.07 + Math.sin(this.phase * 0.31) * 0.05 * hover;
    this.turn.setFromAxisAngle(Y, yaw).multiply(q.setFromAxisAngle(X, Math.asin(at.dy) * 0.8 * (1 - hover))).multiply(q.setFromAxisAngle(Z, this.bank));
  }

  /** How sharply its way curves, 1/m. Its ribbons follow it. */
  get curve(): number { return this.here.curve; }

  /** Eyes of someone on its back, free of all beats and sway. */
  seat(out: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    const at = this.here, flat = Math.hypot(at.dx, at.dz) || 1;
    out.x = at.x + (at.dx / flat) * R.seat.ahead; out.y = at.y + R.seat.up; out.z = at.z + (at.dz / flat) * R.seat.ahead;
    return out;
  }

  /** Where it will be after some metres. */
  ahead(metres: number): { x: number; y: number; z: number } {
    return this.way.at(this.s + metres, this.then);
  }

  /** Its back and wings, for hands and for the focus of the lens. */
  balls(add: (x: number, y: number, z: number, r: number) => void): void {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = this.span;
    for (const u of [-0.36, -0.2, 0, 0.2, 0.36]) add(this.x + c * u * k, this.y + Math.sin(this.bank) * u * k, this.z - s * u * k, 0.13 * k);
  }
}
