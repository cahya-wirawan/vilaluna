// Lantern snails: very slow, a little shy, and never in a hurry to come out again.
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { touchField } from '../rendering/touchField.ts';
import type { Land } from '../world/land.ts';
import { random } from '../world/noise.ts';
import type { Trunk } from './bark.ts';
import type { Visitor } from './calm.ts';
import { apart, Glide, soon } from './easing.ts';
import type { Spot } from './paths.ts';
import { Range, type Home, type WaterLevel } from './range.ts';
import { clamp, lerp, smooth } from './sculpt.ts';

const S = CONFIG.wildlife.snails, m = new Matrix4(), side = new Vector3(), up = new Vector3(), back = new Vector3(), q = new Quaternion(), v = new Vector3();
export type SnailSound = 'hide' | 'peek' | 'touch';

export class Snail {
  x: number; y = 0; z: number; yaw: number;
  readonly size: number;
  readonly chance: number;
  readonly hue: number;
  readonly trunk: Trunk | null;
  readonly turn = new Quaternion();
  /** Lives in a garden on the floating rock. */
  aloft = false;
  mood: 'creep' | 'rest' | 'hide' = 'creep';
  /** 0 stretched out, 1 all in the shell. */
  readonly tuck = new Glide(0);
  lit = 1;
  /** Metres crept so far. */
  way = 0;
  readonly look = { x: 0, z: 0 };
  onSound: (what: SnailSound) => void = () => {};
  private readonly range: Range;
  /** The ground it creeps over. */
  get ground(): Range { return this.range; }
  private readonly rnd: () => number;
  private wait: number;
  private bend = 0;
  private high = 0;
  private angle = 0;
  private flash = 0;
  private since = 0;
  private settled = false;

  constructor(range: Range, at: Spot, size: number, rnd: () => number, trunk: Trunk | null) {
    this.range = range; this.x = at.x; this.z = at.z; this.size = size; this.rnd = rnd; this.trunk = trunk;
    this.yaw = rnd() * Math.PI * 2; this.chance = rnd(); this.hue = rnd(); this.wait = 5 + rnd() * 30; this.since = rnd() * 0.4;
    if (trunk) { this.angle = rnd() * Math.PI * 2; this.high = lerp(this.least, this.most, rnd()); this.yaw = (rnd() - 0.5) * 1.6; }
    this.lie(1);
    this.settled = true;
  }

  touched(): boolean { this.hide('touch'); this.flash = 1; return true; }

  /** Its shell lights up once, and it goes on. */
  shine(): void { this.flash = Math.max(this.flash, 0.7); }

  private hide(what: SnailSound): void {
    if (this.mood !== 'hide' || what === 'touch') this.onSound(what);
    this.mood = 'hide';
    this.wait = S.hideSeconds[0] + this.rnd() * (S.hideSeconds[1] - S.hideSeconds[0]);
  }

  /** `wet`: how wet everything is. They love it. */
  update(dt: number, visitor: Visitor, night: number, wet = 0): void {
    const away = Math.hypot(visitor.x - this.x, visitor.y - this.y, visitor.z - this.z), near = away < 12;
    const scared = near && ((visitor.speed > CONFIG.wildlife.calm.rushAbove && away < S.shyWithin * (1 - 0.4 * wet)) || (visitor.speed > 0.3 && away < S.tooClose + this.size * 0.5));
    if (scared) this.hide('hide');
    this.wait -= dt * (this.mood === 'creep' ? 1 : 1 + 1.5 * wet);
    if (this.mood === 'hide') {
      if (this.wait < 0) { this.mood = 'rest'; this.wait = 2.5 + this.rnd() * 3; this.onSound('peek'); }
    } else if (this.wait < 0) {
      this.mood = this.mood === 'creep' ? 'rest' : 'creep';
      this.wait = this.mood === 'creep' ? 25 + this.rnd() * 50 : 6 + this.rnd() * 16;
      this.bend = (this.rnd() - 0.5) * 0.12;
    }
    this.tuck.follow(this.mood === 'hide' ? 1 : 0, this.mood === 'hide' ? 0.32 : 2.6, dt);
    this.flash = Math.max(0, this.flash - dt / 2.2);
    this.lit += ((this.mood === 'hide' ? 0.5 : 1 + 0.5 * wet) - this.lit) * soon(dt, 0.8);
    this.since += dt;
    if (this.mood === 'creep' && this.tuck.value < 0.05) this.creep(dt, 1 + (S.rain.livelier - 1) * wet);
    if (!near) { this.look.x *= 0.98; this.look.z *= 0.98; }
    else {
      // Eyes on whoever comes close.
      v.set(visitor.x - this.x, visitor.y + visitor.eye - this.y, visitor.z - this.z).normalize().applyQuaternion(q.copy(this.turn).conjugate());
      const care = smooth(6, 2.5, away) * soon(dt, 0.9);
      this.look.x += (v.x - this.look.x) * care; this.look.z += (v.z - this.look.z) * care;
    }
    if (this.since < 0.4) return;
    this.since = 0;
    if (!this.trunk && night > 0.25 && away < CONFIG.floor.wide * 0.5) touchField.light(this.x + Math.sin(this.yaw) * 0.3 * this.size, this.z + Math.cos(this.yaw) * 0.3 * this.size, S.trail.radius * (0.7 + this.size), S.trail.strength * night);
  }

  /** Brightness of the shell. */
  get glow(): number { return this.lit + 1.6 * Math.sin(Math.PI * Math.sqrt(this.flash)); }

  /** Lowest and highest place on its trunk. */
  private get least(): number { return Math.max(S.climb[0], (this.trunk?.low ?? 0) + 0.12); }
  private get most(): number { return Math.max(S.climb[1], this.least + 0.35); }

  private creep(dt: number, pace: number): void {
    const step = S.speed * pace * dt * (0.75 + 0.25 * Math.sin(this.way * 60)) * (this.size / S.size[1]) ** 0.5;
    this.way += step;
    if (this.trunk) {
      this.yaw = clamp(this.yaw + this.bend * dt * 0.4, -2.9, 2.9);
      this.high += Math.cos(this.yaw) * step;
      this.angle += (Math.sin(this.yaw) * step) / this.trunk.r;
      // Turns around in good time at both ends of its way.
      const out = this.high > this.most ? 1 : this.high < this.least ? -1 : 0;
      if (out && Math.cos(this.yaw) * out > -0.4) this.yaw += (this.yaw < 0 ? -1 : 1) * out * dt * 0.25;
      this.high = clamp(this.high, this.least - 0.05, this.most + 0.1);
    } else {
      const ahead = 0.55, ax = this.x - Math.sin(this.yaw) * ahead, az = this.z - Math.cos(this.yaw) * ahead, { land } = this.range;
      // Turns back at the edge of tall grass, where nobody would see it glow.
      const blocked = !this.range.free(ax, az) || (land.fertility(ax, az) > 0.5 && land.fertility(this.x, this.z) < 0.5);
      this.yaw += (blocked ? (this.bend < 0 ? -0.3 : 0.3) : this.bend * 0.6 + 0.05 * Math.sin(this.way * 9 + this.chance * 9)) * dt;
      const x = this.x - Math.sin(this.yaw) * step, z = this.z - Math.cos(this.yaw) * step;
      if (!this.range.free(x, z) && this.range.free(this.x, this.z)) return;
      this.x = x; this.z = z;
    }
    this.lie(soon(dt, 0.5));
  }

  /** Sits flat on whatever it creeps over. */
  private lie(share: number): void {
    if (this.trunk) {
      const { trunk: t, high: h } = this, c = Math.cos(this.angle), s = Math.sin(this.angle), r = t.out(this.angle, h) || t.r, e = this.size * 0.4, w = Math.min(0.6, e / r), [mx, mz] = t.middle(h), above = t.middle(h + e), below = t.middle(h - e);
      // Upright on the bark, whichever way it bulges.
      const round = (t.out(this.angle + w, h) - t.out(this.angle - w, h)) / (2 * w * r), rise = (t.out(this.angle, h + e) - t.out(this.angle, h - e) + (above[0] - below[0]) * c + (above[1] - below[1]) * s) / (2 * e), k = clamp(round, -0.8, 0.8);
      up.set(c + s * k, -clamp(rise, -0.8, 0.8), s - c * k).normalize();
      this.x = t.x + mx + c * r; this.z = t.z + mz + s * r; this.y = t.y + h;
      back.set(-s, 0, c).multiplyScalar(Math.sin(this.yaw)).add(v.set(0, Math.cos(this.yaw), 0)).negate();
    } else {
      const L = this.range.land, e = 0.3 * this.size, h = L.height(this.x, this.z);
      this.y = h;
      up.set((L.height(this.x - e, this.z) - L.height(this.x + e, this.z)) / (2 * e), 1, (L.height(this.x, this.z - e) - L.height(this.x, this.z + e)) / (2 * e)).normalize();
      back.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    }
    side.crossVectors(up, back).normalize();
    back.crossVectors(side, up);
    q.setFromRotationMatrix(m.makeBasis(side, up, back));
    if (this.settled) this.turn.slerp(q, share); else this.turn.copy(q);
  }

  balls(add: (x: number, y: number, z: number, r: number) => void): void {
    v.set(0, 0.32, 0.08).multiplyScalar(this.size).applyQuaternion(this.turn);
    add(this.x + v.x, this.y + v.y, this.z + v.z, Math.max(0.17, 0.46 * this.size));
  }
}

export class Snails {
  readonly all: Snail[];
  readonly range: Range;

  constructor(land: Land, level: WaterLevel, obstacles: readonly { x: number; z: number; r: number }[], trunks: (home: Home, most: number) => Trunk[], home: Home = S.home) {
    const rnd = random(CONFIG.world.seed + 733), range = this.range = new Range(land, level, home, obstacles, S.needs), taken: Spot[] = [];
    const trees = trunks(home, S.climbers);
    // Most of them stay close to water, in loose company.
    const damp = (p: Spot) => { let best = 0; for (let i = 0; i < 8; i++) for (const r of [1.4, 3]) if (range.depth(p.x + Math.sin(i * 0.785) * r, p.z + Math.cos(i * 0.785) * r) > 0.03) best = Math.max(best, r < 2 ? 1 : 0.7); return best; };
    this.all = Array.from({ length: S.count }, (_, i) => {
      const trunk = trees[i] ?? null, size = lerp(S.size[0], S.size[1], rnd()) * (trunk ? 0.85 : 1);
      const at = trunk ?? range.anywhere(rnd, (p) => { const near = Math.min(99, ...taken.map((t) => apart(t, p))); return damp(p) - Math.max(0, 0.9 - near) * 4 - Math.max(0, Math.min(near, 40) - 7) * 0.05 - land.fertility(p.x, p.z) * 1.2 + rnd() * 0.5; }, 60);
      taken.push(at);
      return new Snail(range, at, Math.max(S.size[0], size), rnd, trunk);
    });
  }

  /** `above`: the same visitor for those who live on the floating rock. */
  update(dt: number, visitor: Visitor, night: number, above = visitor, wet = 0): void { for (const s of this.all) s.update(dt, s.aloft ? above : visitor, night, wet); }
}
