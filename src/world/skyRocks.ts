// What waits on the floating rocks, and how it answers: somebody finds it, touches it, hums to it, sits down beside it, or sails past.
// No browser code, so tools/test-rocks.ts can run it.
import { CONFIG } from '../config.ts';
import type { Visitor } from '../wildlife/calm.ts';
import { clamp, lerp, smooth, type Point } from '../wildlife/sculpt.ts';
import { random } from './noise.ts';
import { cupPlan, harpPlan, poolPlan, SKY_ROCKS, type CupPlan, type HarpPlan, type PoolPlan, type SkyName, type SkySpot } from './skyPlan.ts';

const R = CONFIG.skyRocks, H = R.harp, V = R.vent;
type Place = { x: number; y: number; z: number };

/** A few numbers for the shader besides the usual ones: how far each string swings, how far each cup is tipped, or the rings on the pool. */
export const PARTS = 16;
/** hand: somebody touches it. hum: they hum to it. sit: they have sat still long enough. rain: it runs over. all: every one of the rocks is known by now. */
export type SkyWhy = 'hand' | 'hum' | 'sit' | 'rain';

export interface SkySecret extends SkySpot {
  /** 0 asleep, 1 awake. */
  stir: number;
  /** How far it is meant to wake up. */
  goal: number;
  /** Seconds since it has woken up, and seconds that it still stays awake. */
  age: number;
  left: number;
  /** Where the ground is in its slow breath, in radians. */
  turn: number;
  readonly parts: Float32Array;
}
/** Under a hand. `part`: which string, or which cup. */
export interface SkyReach { secret: SkySecret; part: number; far: number; at: Place }

/** The order in which light goes from rock to rock: once around the canyon. */
const ROUND: readonly SkyName[] = ['vent', 'cups', 'harp', 'seat', 'sleepers', 'lily', 'nest', 'pool'];

export class SkyRocks {
  readonly all: readonly SkySecret[];
  readonly known = new Set<SkyName>();
  readonly harp: HarpPlan;
  readonly cups: readonly CupPlan[];
  readonly pool: PoolPlan;
  /** How far the clouds have risen, 0..1. */
  sea = 0;
  /** How hard the air of the breathing rock rises, 0..1, and how much of that is a deep breath. */
  puff = 0;
  /** How hard it blows at a place, 0..1. */
  gust: (x: number, z: number) => number = () => 0;
  /** Somebody gets to one of them for the first time. */
  onFound: (secret: SkySecret) => void = () => {};
  onAnswer: (secret: SkySecret, why: SkyWhy) => void = () => {};
  /** A string sounds. `loud`: 0..1. */
  onString: (index: number, at: Place, loud: number) => void = () => {};
  /** A cup tips over, or only rings. `last`: its water has come down to the ground. */
  onCup: (index: number, at: Place, tips: boolean) => void = () => {};
  /** Somebody walks on the pool. */
  onStep: (at: Place) => void = () => {};
  /** The ground breathes out. */
  onBreath: (at: Place, deep: boolean) => void = () => {};
  /** The breath would carry whoever stands on it. */
  onCarry: () => void = () => {};
  /** At night light goes round from rock to rock, once all are known. */
  onRound: (secret: SkySecret, index: number) => void = () => {};
  private readonly later: { after: number; run: () => void }[] = [];
  private readonly rnd = random(CONFIG.world.seed + 83);
  private readonly swells = new Map<SkyName, number>();
  private readonly last = { x: 1e6, y: 0, z: 1e6 };
  private near = 0;
  private still = 0;
  private walked = 0;
  private ring = 0;
  private stands = 0;
  /** Seconds for which the breath still goes along with somebody it has carried off. */
  private along = 0;
  private spills = 0;
  private wait = 12;
  private clock = 0;

  constructor(spots: readonly SkySpot[]) {
    this.all = spots.map((s) => ({ ...s, stir: 0, goal: 1, age: 1e3, left: 0, turn: 0, parts: new Float32Array(PARTS) }));
    this.harp = harpPlan(this.of('harp'));
    this.cups = cupPlan(this.of('cups')).cups;
    this.pool = poolPlan(this.of('pool'));
    this.fresh();
  }

  of(name: SkyName): SkySecret { return this.all.find((s) => s.name === name)!; }

  get whole(): boolean { return this.known.size === this.all.length; }

  /** Everything as it is when nobody has touched it for a long time. */
  private fresh(): void {
    for (const s of this.all) { Object.assign(s, { stir: 0, goal: 1, age: 1e3, left: 0 }); s.parts.fill(0); }
    for (let i = 0; i < R.cups.count; i++) this.of('cups').parts[R.cups.count + i] = 1;
    for (let k = 0; k < 3; k++) this.of('pool').parts[3 + k * 3] = 1e3;
    this.later.length = 0;
    this.sea = this.puff = 0;
  }

  /** What an earlier visit has found, and nothing else. */
  restore(names: readonly string[]): void {
    this.known.clear();
    for (const s of this.all) if (names.includes(s.name)) this.known.add(s.name);
    this.fresh();
  }

  /** Where one of its parts is in the world. */
  private at(s: SkySecret, [x, y, z]: Point): Place { return { x: s.x + x, y: s.y + y, z: s.z + z }; }

  private wake(s: SkySecret, why: SkyWhy, goal = 1): void {
    if (s.left <= 0 || s.stir < 0.4) s.age = 0;
    s.goal = Math.max(goal, s.left > 0 ? s.goal : 0);
    s.left = R.awake[s.name];
    this.onAnswer(s, why);
  }

  // ------------------------------------------------------------ hands and voices

  /** What a hand would touch on a look along `ahead`. `solid`: distance to the first solid thing there. */
  find(eye: Place, ahead: Place, solid: number): SkyReach | null {
    const s = this.all.find((a) => Math.hypot(a.x - eye.x, a.z - eye.z) < a.r + R.reach && Math.abs(eye.y - a.y - 1.6) < 3.4);
    if (!s || s.name === 'lily') return null;
    const on = (far: number): Place => ({ x: eye.x + ahead.x * far, y: eye.y + ahead.y * far, z: eye.z + ahead.z * far });
    /** How close the look comes to a point, and after how many metres. */
    const pass = ({ x, y, z }: Place): { off: number; far: number } => { const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, far = dx * ahead.x + dy * ahead.y + dz * ahead.z; return { far, off: Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - far * far)) }; };
    const fits = (far: number, more = 0.5) => far > 0.15 && far < R.reach && far < solid + more;
    if (s.name === 'harp') {
      let best: SkyReach | null = null, least = 0.2;
      this.harp.strings.forEach(({ top, foot }, part) => { for (let k = 1; k < 14; k++) { const t = k / 14, { off, far } = pass(this.at(s, [lerp(foot[0], top[0], t), lerp(foot[1], top[1], t), lerp(foot[2], top[2], t)])); if (off < least && fits(far, 0.35)) { least = off; best = { secret: s, part, far, at: on(far) }; } } });
      return best;
    }
    if (s.name === 'cups') {
      let best: SkyReach | null = null, least = 0.3;
      this.cups.forEach((c, part) => { const { off, far } = pass(this.at(s, c.at)); if (off < least && fits(far)) { least = off; best = { secret: s, part, far, at: on(far) }; } });
      return best;
    }
    if (s.name === 'nest' || s.name === 'sleepers') {
      const { off, far } = pass({ x: s.x, y: s.y + R.high[s.name], z: s.z }), size = R.size[s.name] * (s.name === 'nest' ? 0.95 : 0.8);
      return off < size && far > 0 && far - size * 0.7 < R.reach && far < solid + size + 0.3 ? { secret: s, part: 0, far: Math.max(0.3, far - size * 0.6), at: on(Math.max(0.3, far - size * 0.6)) } : null;
    }
    // The others lie flat.
    if (ahead.y > -0.06) return null;
    const far = (s.y + (s.name === 'pool' ? this.pool.level : R.high[s.name] * 0.6) - eye.y) / ahead.y, p = on(far);
    return fits(far, 0.6) && Math.hypot(p.x - s.x, p.z - s.z) < (s.name === 'pool' ? R.pool.water : R.size[s.name]) ? { secret: s, part: 0, far, at: p } : null;
  }

  touch({ secret: s, part, at }: SkyReach): void {
    switch (s.name) {
      case 'harp': this.pluck(part, 1); this.wake(s, 'hand'); break;
      case 'cups': if (!this.pour(part)) this.chime(part); break;
      case 'pool': this.drop(at); this.dream(s, 'hand'); break;
      case 'sleepers': this.wake(s, 'hand', R.moths.hand); break;
      case 'vent': this.breathe(s, 'hand'); break;
      default: this.wake(s, 'hand');
    }
  }

  /** Somebody hums. */
  hear(at: Visitor): void {
    if (at.level !== 'aloft') return;
    for (const s of this.all) {
      if (Math.hypot(s.x - at.x, s.z - at.z) > R.hears || Math.abs(s.y - at.y) > 7) continue;
      if (s.name === 'harp') {
        // The strings close by begin, and the others take it up.
        const { strings } = this.harp, away = strings.map(({ foot }, i) => ({ i, d: Math.hypot(s.x + foot[0] - at.x, s.z + foot[2] - at.z) })).sort((a, b) => a.d - b.d);
        away.forEach(({ i }, k) => this.later.push({ after: 0.1 + k * H.hum, run: () => this.pluck(i, 0.62) }));
        this.wake(s, 'hum');
      } else if (s.name === 'cups') { this.cups.forEach((_, i) => this.later.push({ after: 0.1 + i * 0.17, run: () => this.chime(i) })); this.wake(s, 'hum'); }
      else if (s.name === 'pool') this.dream(s, 'hum');
      else if (s.name === 'vent') this.breathe(s, 'hum');
      else if (s.name !== 'seat') this.wake(s, 'hum');
    }
  }

  private pluck(i: number, loud: number): void {
    const s = this.of('harp'), { top, foot } = this.harp.strings[i];
    s.parts[i] = Math.max(s.parts[i], loud);
    this.onString(i, this.at(s, [(top[0] + foot[0]) / 2, (top[1] + foot[1]) / 2, (top[2] + foot[2]) / 2]), loud);
  }

  private chime(i: number): void { this.onCup(i, this.at(this.of('cups'), this.cups[i].at), false); }

  /** A cup tips over, and those below it one after the other. False if it is still empty. */
  private pour(from: number, why: SkyWhy = 'hand'): boolean {
    const s = this.of('cups'), { count, every } = R.cups;
    if (s.parts[count + from] < 0.6 || s.parts[from] > 0) return false;
    this.wake(s, why);
    for (let i = from; i < count; i++) this.later.push({ after: (i - from) * every, run: () => { this.tips.set(i, 0); this.onCup(i, this.at(s, this.cups[i].at), true); } });
    return true;
  }
  /** Seconds since each cup has begun to tip. */
  private readonly tips = new Map<number, number>();

  /** Another picture shows in the stars of the pool. */
  private dream(s: SkySecret, why: SkyWhy): void {
    if (s.left <= 0) s.parts[0] = (s.parts[0] + 1) % R.pool.figures;
    this.wake(s, why);
  }

  /** A ring on the pool. */
  private drop(at: Place): void {
    const s = this.of('pool'), k = 1 + (this.ring++ % 3) * 3;
    s.parts[k] = at.x - s.x; s.parts[k + 1] = at.z - s.z; s.parts[k + 2] = 0;
  }

  private breathe(s: SkySecret, why: SkyWhy): void {
    const again = s.left <= 0;
    this.wake(s, why);
    if (again) { s.turn = 0; this.onBreath(s, true); }
  }

  // ------------------------------------------------------------ the air

  /** How fast the air rises at a place, in m/s. */
  lift(at: Place): number {
    const s = this.of('vent'), d = Math.hypot(at.x - s.x, at.z - s.z), up = at.y - s.y;
    if (this.along > 0 && d < V.along.far) return V.deep * smooth(0, 1.5, this.along);
    if (d > V.beside || up < -0.4 || up > V.high) return 0;
    return lerp(V.lifts, V.deep, s.stir * (s.left > 0 ? 1 : 0.6)) * smooth(V.beside, V.beside * 0.35, d) * smooth(V.high, V.high * 0.7, up);
  }

  /** The nest gives way to nobody, so people walk around it. */
  bodies(feet: Place): { x: number; z: number; r: number }[] {
    const s = this.of('nest');
    return Math.abs(feet.y - s.y) < 2 && Math.hypot(feet.x - s.x, feet.z - s.z) < 3 ? [{ x: s.x, z: s.z, r: R.size.nest * 0.92 }] : [];
  }

  // ------------------------------------------------------------ light

  /** The light of one of them as it is seen from far away: how bright it is, 0..1. */
  light(s: SkySecret, night: number): number {
    const known = this.known.has(s.name), [low, high] = R.lights.bright, slow = 0.5 + 0.5 * Math.sin((this.clock / R.lights.breath[known ? 1 : 0]) * Math.PI * 2 + s.rock * 1.7), since = this.swells.get(s.name) ?? 1e3;
    return night * ((known ? high * lerp(0.62, 0.8, slow) : low * lerp(0.35, 1, slow)) + (known ? 0.5 * smooth(0, 1.3, since) * smooth(5.5, 1.8, since) : 0));
  }

  /** `sits`: what somebody asks for who has just sat down. */
  update(dt: number, visitor: Visitor, { night, rain }: { night: number; rain: number }): void {
    this.clock += dt;
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].after -= dt) <= 0) this.later.splice(i, 1)[0].run();
    const here = visitor.level === 'aloft', walks = here && !visitor.flies, away = (s: SkySecret) => (here ? Math.hypot(s.x - visitor.x, s.y - visitor.y, s.z - visitor.z) : Infinity);
    let beside: SkySecret | null = null;
    for (const s of this.all) {
      s.age += dt;
      s.left -= dt;
      const goal = s.left > 0 ? s.goal : 0;
      s.stir = goal > s.stir ? Math.min(goal, s.stir + dt / R.wakes) : Math.max(goal, s.stir - dt / R.sleeps);
      if (walks && away(s) < s.r + R.notice.within) beside = s;
    }
    this.near = beside ? this.near + dt : 0;
    if (beside && this.near > R.notice.seconds && !this.known.has(beside.name)) { this.known.add(beside.name); this.onFound(beside); }

    this.play(dt, visitor, away(this.of('harp')), walks);
    this.dew(dt, rain, away(this.of('cups')));
    this.stars(dt, visitor, walks);
    this.clouds(dt, visitor, walks);
    this.air(dt, visitor, walks, away(this.of('vent')));
    this.go(dt, night);
    Object.assign(this.last, { x: visitor.x, y: visitor.y, z: visitor.z });
  }

  /** The wind plays the harp, and so does whoever walks along it. */
  private play(dt: number, visitor: Visitor, far: number, walks: boolean): void {
    const s = this.of('harp'), { strings } = this.harp;
    for (let i = 0; i < strings.length; i++) s.parts[i] *= Math.exp(-dt / H.fades);
    if (far > 60) return;
    const gust = this.gust(s.x, s.z);
    if (this.rnd() < dt * H.often * (0.12 + gust)) {
      // A breath of wind runs over a few strings side by side.
      const from = Math.floor(this.rnd() * strings.length), way = this.rnd() < 0.5 ? 1 : -1, many = 1 + Math.floor(this.rnd() * (1.5 + gust * 3));
      for (let k = 0; k < many; k++) { const i = from + way * k; if (i >= 0 && i < strings.length) this.later.push({ after: k * (0.14 + 0.16 * this.rnd()), run: () => this.pluck(i, H.wind * (0.5 + 0.5 * gust) * (1 - k * 0.12)) }); }
    }
    if (!walks || visitor.speed < 0.3 || Math.abs(visitor.z - s.z) > 0.62) return;
    const [a, b] = [Math.min(this.last.x, visitor.x) - s.x, Math.max(this.last.x, visitor.x) - s.x];
    strings.forEach(({ foot, top }, i) => { if (foot[0] > a && foot[0] <= b && b - a < 1 && s.y + top[1] > visitor.y) this.pluck(i, 0.5); });
  }

  private dew(dt: number, rain: number, far: number): void {
    const s = this.of('cups'), { count, stays, fills } = R.cups;
    for (let i = 0; i < count; i++) {
      const since = this.tips.get(i);
      if (since === undefined) { s.parts[i] = 0; s.parts[count + i] = Math.min(1, s.parts[count + i] + (dt / fills) * (1 + rain * 2)); continue; }
      const t = since + dt;
      // It goes over quickly, is empty at once, and comes back slowly.
      s.parts[i] = smooth(0, 0.45, t) * smooth(stays + 1.1, stays * 0.55, t);
      s.parts[count + i] = Math.max(0, Math.min(s.parts[count + i], 1 - smooth(0.25, 1.35, t)));
      if (t > stays + 1.1) this.tips.delete(i); else this.tips.set(i, t);
    }
    this.spills = rain > 0.35 && far < 45 ? this.spills + dt : 0;
    if (this.spills > R.cups.rain) { this.spills = 0; this.pour(0, 'rain'); }
  }

  /** The water carries people, and every step leaves a ring on it. */
  private stars(dt: number, visitor: Visitor, walks: boolean): void {
    const s = this.of('pool');
    for (let k = 0; k < 3; k++) s.parts[3 + k * 3] += dt;
    const d = Math.hypot(visitor.x - s.x, visitor.z - s.z), on = walks && d < R.pool.water && Math.abs(visitor.y - s.y - this.pool.level) < 0.2;
    if (!on) { this.walked = 0.6; return; }
    this.walked += Math.hypot(visitor.x - this.last.x, visitor.z - this.last.z);
    if (this.walked < 0.62) return;
    this.walked = 0;
    const at = { x: visitor.x, y: s.y + this.pool.level, z: visitor.z };
    this.drop(at);
    this.onStep(at);
  }

  private clouds(dt: number, visitor: Visitor, walks: boolean): void {
    const S = R.sea, s = this.of('seat'), sits = walks && visitor.sitting && Math.hypot(visitor.x - s.x, visitor.z - s.z) < S.within && Math.abs(visitor.y - s.y) < 2.5;
    const was = this.still;
    this.still = sits ? this.still + dt : 0;
    if (was <= S.after && this.still > S.after) { s.age = 0; this.onAnswer(s, 'sit'); }
    this.sea = clamp(this.sea + (this.still > S.after ? dt / S.comes : -dt / S.goes));
    s.stir = Math.max(s.stir, smooth(0, 0.5, this.sea));
  }

  private air(dt: number, visitor: Visitor, walks: boolean, far: number): void {
    const s = this.of('vent'), was = s.turn, deep = s.left > 0;
    s.turn = (s.turn + (dt * Math.PI * 2) / (deep ? V.seconds * 0.6 : V.seconds)) % (Math.PI * 2);
    if (s.turn < was && far < 40) this.onBreath(s, deep);
    this.puff = Math.max(0.25 + 0.75 * Math.sin(Math.min(Math.PI, s.turn * 1.5)) ** 2 * 0.6, s.stir);
    const on = walks && deep && Math.hypot(visitor.x - s.x, visitor.z - s.z) < V.on && Math.abs(visitor.y - s.y) < 1.2;
    this.stands = on ? this.stands + dt : 0;
    this.along -= dt;
    if (this.stands > V.carries) { this.stands = -20; this.along = V.along.seconds; this.onCarry(); }
  }

  /** Light goes round. */
  private go(dt: number, night: number): void {
    for (const [name, since] of this.swells) if (since > 7) this.swells.delete(name); else this.swells.set(name, since + dt);
    if (!this.whole || night < 0.6) { this.wait = Math.max(this.wait, 9); return; }
    if ((this.wait -= dt) > 0) return;
    this.wait = R.lights.round;
    ROUND.forEach((name, i) => this.later.push({ after: i * R.lights.step, run: () => { if (!this.known.has(name)) return; this.swells.set(name, 0); this.onRound(this.of(name), i); } }));
  }
}

/** Everything that somebody can find there, for tests. */
export const SKY_COUNT = SKY_ROCKS.length;
