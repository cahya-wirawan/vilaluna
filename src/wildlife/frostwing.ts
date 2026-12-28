// The frostwing: a pale moth as wide as a person is tall, which flies through frosty nights without a sound. It circles over whoever is out
// there, and comes down to those who hum or sit still. Ice flowers glow in its wings while it rests.
// No browser code, so tools/test-seasons.ts can run it.
import { Euler, Quaternion } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Visitor } from './calm.ts';
import { Glide, soon, wrapAngle } from './easing.ts';
import { clamp, lerp, smooth } from './sculpt.ts';

const F = CONFIG.wildlife.migrants.frostwing, EULER = new Euler();
type Place = { x: number; y: number; z: number };
export type FrostSound = 'answer' | 'wing' | 'lands' | 'touch' | 'rises';
/** What it has to know about the canyon. `roof`: how high the ground and the crowns reach. `room`: metres to the nearest trunk or boulder. `open`: metres to the nearest crown. */
export interface Sky { floor(x: number, z: number): number; roof(x: number, z: number): number; room(x: number, z: number): number; open(x: number, z: number): number; wet(x: number, z: number): boolean; /** What it flies around instead of over: floating rocks and the largest trees. */ rocks: readonly { x: number; z: number; r: number; from: number; to: number }[] }

export class Frostwing {
  x: number = F.home[0]; y: number; z: number = F.home[1];
  readonly size: number = F.size;
  readonly chance = 0.5;
  readonly turn = new Quaternion();
  readonly look = { yaw: 0, nod: 0 };
  /** Angle of the wings in radians, above 0 upward, and how much the tips lag behind. */
  flap = 0;
  lag = 0;
  glow = 0;
  /** Seconds since light last ran through its wings. */
  since = 1e3;
  /** 0 away, 1 here. */
  here = 0;
  state: 'away' | 'roam' | 'come' | 'sit' | 'rise' = 'away';
  onSound: (what: FrostSound) => void = () => {};
  /** It has landed next to somebody. */
  onLand: () => void = () => {};
  /** Somebody has touched it. */
  onTouch: () => void = () => {};
  private readonly sky: Sky;
  private readonly height: Glide;
  private readonly speed = { x: 0, z: 0 };
  private readonly middle = { x: F.home[0] as number, z: F.home[1] as number };
  private spot: Place & { yaw: number } = { x: 0, y: 0, z: 0, yaw: 0 };
  private round = 0;
  private yaw = 0;
  private pitch = 0;
  private bank = 0;
  private beat = 0;
  private clock = 0;
  private left = 0;
  private company = 0;
  private rested = 0;

  constructor(sky: Sky) {
    this.sky = sky;
    this.y = sky.roof(this.x, this.z) + F.above;
    this.height = new Glide(this.y);
  }

  balls(ball: (x: number, y: number, z: number, r: number) => void): void { if (this.here > 0.9) { ball(this.x, this.y + 0.1, this.z, 0.4 * this.size); if (this.state === 'sit') ball(this.x, this.y + 0.35, this.z, 0.5 * this.size); } }

  touched(visitor: Visitor): boolean {
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) { this.rise(); return false; }
    this.since = 0; this.left = Math.max(this.left, 14);
    this.onSound('touch'); this.onTouch();
    return true;
  }

  hear(visitor: Visitor): void {
    if (visitor.level !== 'land' || this.here < 0.6 || Math.hypot(visitor.x - this.x, visitor.z - this.z) > F.hears) return;
    this.since = 0;
    this.onSound('answer');
    if (this.state === 'sit') this.left = Math.max(this.left, 16);
    else if (this.state === 'roam') this.invite(visitor);
  }

  /** Looks for a free place in front of somebody, or else beside or behind them. */
  private invite(v: Visitor): boolean {
    const { sky } = this;
    for (const far of [2.7, 3.4, 4.4, 5.6, 7]) for (const side of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.4, -2.4]) {
      const a = v.yaw + side, x = v.x - Math.sin(a) * far, z = v.z - Math.cos(a) * far, y = sky.floor(x, z);
      if (sky.room(x, z) < F.size * 0.75 || sky.open(x, z) < F.size || sky.wet(x, z) || Math.abs(y - v.y) > 1.2) continue;
      const slope = Math.hypot(sky.floor(x + 0.6, z) - sky.floor(x - 0.6, z), sky.floor(x, z + 0.6) - sky.floor(x, z - 0.6)) / 1.2;
      if (slope > 0.42) continue;
      // Where it would be pushed away again, it never gets down.
      if (sky.rocks.some((r) => y > r.from - 3 && y < r.to + 3 && Math.hypot(x - r.x, z - r.z) < r.r + F.size * 2.2)) continue;
      this.spot = { x, y: y + F.stands, z, yaw: Math.atan2(x - v.x, z - v.z) };
      this.state = 'come'; this.left = 24;
      return true;
    }
    return false;
  }

  private rise(): void {
    if (this.state !== 'sit' && this.state !== 'come') return;
    if (this.state === 'sit') this.onSound('rises');
    this.state = 'rise'; this.left = 3.4; this.rested = F.again;
  }

  /** `share`: how much of the time of frost it is. */
  update(dt: number, visitor: Visitor, night: number, share: number): void {
    const { sky, speed: v } = this, present = share > 0.5 && night > 0.55;
    if (!present && this.here <= 0) { this.state = 'away'; return; }
    this.clock += dt; this.since += dt; this.rested -= dt; this.left -= dt;
    this.here = clamp(this.here + (present ? dt : -dt) / F.comes);
    const near = visitor.level === 'land', away = near ? Math.hypot(visitor.x - this.x, visitor.z - this.z) : Infinity;
    if (this.state === 'away') {
      // It comes over the trees from the side to which nobody looks.
      this.state = 'roam';
      if (near) { this.middle.x = visitor.x; this.middle.z = visitor.z; this.round = -visitor.yaw + Math.PI * 0.5; }
      this.x = this.middle.x + Math.cos(this.round) * F.wide; this.z = this.middle.z + Math.sin(this.round) * F.wide;
      this.height.set(sky.roof(this.x, this.z) + F.above + 14);
    }
    if (!present && (this.state === 'sit' || this.state === 'come')) this.rise();
    this.company = near && visitor.calm > 0.9 && away < F.hears ? this.company + dt : 0;
    if (this.state === 'roam' && this.company > F.waits && this.rested <= 0 && this.here > 0.9 && !this.invite(visitor)) this.rested = 8;
    if (this.state === 'come' && (this.left < 0 || visitor.alarm > 0.5 || Math.hypot(visitor.x - this.spot.x, visitor.z - this.spot.z) > 9)) this.rise();
    if (this.state === 'sit' && (visitor.alarm > 0.4 || (visitor.speed > 1.6 && away < 2) || away > 10 || this.left < 0)) this.rise();
    if (this.state === 'rise' && this.left < 0) this.state = 'roam';

    let goal: { x: number; z: number }, up: number, slow = 2.2, pace: number = F.speed;
    if (this.state === 'come') {
      goal = this.spot;
      const far = Math.hypot(this.spot.x - this.x, this.spot.z - this.z), down = smooth(5.5, 0.7, far);
      up = lerp(Math.max(sky.roof(this.x, this.z), this.spot.y + 2) + 1.2, this.spot.y, down);
      slow = lerp(2, 1.5, down); pace = Math.min(F.speed * 1.15, 0.25 + far * 0.62);
      if (far < 0.1 && Math.abs(this.y - this.spot.y) < 0.05) { this.state = 'sit'; this.left = F.stays; this.since = 0; this.onSound('lands'); this.onLand(); }
    } else if (this.state === 'sit') { goal = this.spot; up = this.spot.y; slow = 0.8; pace = Math.min(1, Math.hypot(this.spot.x - this.x, this.spot.z - this.z) * 2); }
    else {
      const k = soon(dt, 9), c = near ? visitor : { x: F.home[0], z: F.home[1] };
      this.middle.x += (c.x - this.middle.x) * k; this.middle.z += (c.z - this.middle.z) * k;
      this.round += (F.speed / F.wide) * dt;
      const r = F.wide * (0.78 + 0.3 * Math.sin(this.clock * 0.13)), a = this.round + 0.3;
      goal = this.state === 'rise' ? { x: this.x + v.x, z: this.z + v.z } : { x: this.middle.x + Math.cos(a) * r, z: this.middle.z + Math.sin(a) * r };
      up = Math.max(sky.roof(this.x, this.z), sky.roof(this.x + v.x * 1.6, this.z + v.z * 1.6), sky.roof(this.x + v.x * 3, this.z + v.z * 3) - 1) + F.above + 0.7 * Math.sin(this.clock * 0.4) + (1 - this.here) * 14;
      if (this.state === 'rise') { slow = 2.6; pace = 0.9; }
    }
    const tx = goal.x - this.x, tz = goal.z - this.z, far = Math.hypot(tx, tz), f = far > 1e-4 ? pace / far : 0, k = soon(dt, this.state === 'sit' ? 0.3 : 0.8);
    v.x += (tx * f - v.x) * k; v.z += (tz * f - v.z) * k;
    this.x += v.x * dt; this.z += v.z * dt;
    for (const r of sky.rocks) { const rx = this.x - r.x, rz = this.z - r.z, d = Math.hypot(rx, rz), wide = r.r + F.size * 2.2; if (d < wide && d > 1e-3 && this.y > r.from - 3 && this.y < r.to + 3) { const push = Math.min((wide - d) * soon(dt, 0.5), 3.4 * dt); this.x += (rx / d) * push - (rz / d) * push * 0.7; this.z += (rz / d) * push + (rx / d) * push * 0.7; } }
    const was = this.y;
    this.y = Math.max(this.height.follow(clamp(up, this.y - 5, this.y + 9), slow, dt), sky.floor(this.x, this.z) + F.stands * 0.9);
    const climb = dt > 0 ? (this.y - was) / dt : 0, flat = Math.hypot(v.x, v.z), sits = this.state === 'sit';

    const face = sits || (this.state === 'come' && far < 2.2) ? this.spot.yaw : flat > 0.2 ? Math.atan2(-v.x, -v.z) : this.yaw, turn = wrapAngle(face - this.yaw), step = clamp(turn * soon(dt, sits ? 1.2 : 0.7), -1.9 * dt, 1.9 * dt);
    this.yaw += step;
    this.pitch += ((sits ? 0.12 : clamp(climb * 0.18, -0.35, 0.5) + 0.1) - this.pitch) * soon(dt, 0.5);
    this.bank += ((sits ? 0 : clamp(turn * 0.5, -0.5, 0.5)) - this.bank) * soon(dt, 0.6);
    this.turn.setFromEuler(EULER.set(this.pitch, this.yaw, this.bank, 'YXZ'));
    // Long, soft beats. It works harder on the way up, and glides whenever it can.
    const works = sits ? 0 : clamp(0.5 + climb * 0.35 + 0.4 * Math.sin(this.clock * 0.55) + (this.state === 'come' && far < 3 ? 0.5 : 0)), before = Math.sin(this.beat);
    this.beat += dt * (sits ? F.breath : lerp(3.2, 6.6, works));
    const wave = Math.sin(this.beat);
    if (!sits && works > 0.35 && before <= 0.3 && wave > 0.3 && away < 16) this.onSound('wing');
    const wing = sits ? 0.62 + 0.5 * wave : lerp(0.16, 0.12 + 0.62 * wave, smooth(0, 0.5, works));
    this.flap += (wing - this.flap) * soon(dt, sits ? 0.7 : 0.08);
    this.lag += ((sits ? 0.06 : -Math.cos(this.beat) * 0.42 * works) - this.lag) * soon(dt, sits ? 0.7 : 0.1);
    this.look.yaw += ((sits ? clamp(wrapAngle(Math.atan2(this.x - visitor.x, this.z - visitor.z) - this.yaw), -0.5, 0.5) : 0) - this.look.yaw) * soon(dt, 0.4);
    this.look.nod += ((sits ? 0.25 : 0) - this.look.nod) * soon(dt, 0.4);
    this.glow += ((sits ? 1 : this.since < 5 ? 0.9 : 0.5) - this.glow) * soon(dt, 1.4);
  }
}
