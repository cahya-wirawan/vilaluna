import type { FallRow } from '../world/water.ts';
import type { Garden } from '../world/garden.ts';
import type { Land } from '../world/land.ts';
import { poolRadius, type Watercourse } from '../world/watercourse.ts';
import { inFen } from '../world/terrainShape.ts';
import { CONFIG } from '../config.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';

const A = CONFIG.audio.nature;
export interface Outdoors { x: number; y: number; z: number; /** 0..1 */ gust: number; rain: number; night: number; /** How much this is the Windmoor, or the Lowfen: 0..1. */ moor: number; fen: number; /** 0..1: how fast they fly themselves. */ air: number }

/** Waterfalls, streams, pools, wind, leaves and rain. All of it is shaped noise with a place in the world. */
export class Nature {
  private readonly e: Engine;
  private readonly land: Land;
  private readonly garden: Garden;
  private readonly harmony: Harmony;
  private readonly course: Watercourse;
  private readonly falls: { at: Place; air: BiquadFilterNode; level: GainNode; panner: PannerNode; loud: number; near: boolean }[];
  private readonly stream: { panner: PannerNode; level: GainNode; low: BiquadFilterNode; high: BiquadFilterNode };
  private readonly pool: { panner: PannerNode; level: GainNode };
  private readonly wind: { level: GainNode; tone: BiquadFilterNode }[] = [];
  private readonly leaves: GainNode[] = [];
  private readonly rain: GainNode;
  private readonly sails: { level: GainNode; tone: BiquadFilterNode; step: number }[] = [];
  private lap = 0;
  private marsh: Place | null = null;

  constructor(e: Engine, harmony: Harmony, falls: FallRow[], course: Watercourse, land: Land, garden: Garden) {
    this.e = e; this.harmony = harmony; this.course = course; this.land = land; this.garden = garden;
    const out = e.bus.nature;
    this.falls = falls.map((f) => {
      const away = f.aloft && !f.pool, at = away ? { x: f.x, y: f.y - 1, z: f.z } : { x: f.footX, y: f.end + 0.6, z: f.footZ }, tall = Math.min(14, f.y - f.end); // what falls into clouds is only heard where it starts
      const loud = A.fall * Math.min(1.5, 0.35 + f.width * 0.3 + tall * 0.03) * (away ? 0.4 : 1);
      const level = e.gain(0), air = e.filter('lowpass', 9000, 0.3), panner = e.place(at, 2.6, 1.15, true), body = e.gain(0.85), rumble = e.gain(1.1);
      e.hiss('pink', 0.95).connect(e.filter('bandpass', Math.max(480, 1500 - tall * 60), 0.35)).connect(body).connect(air);
      e.hiss('brown').connect(e.filter('lowpass', 210, 0.5)).connect(rumble).connect(air);
      air.connect(level);
      panner.connect(out);
      return { at, air, level, panner, loud, near: false };
    });
    const running = { panner: e.place({ x: 0, y: 0, z: 0 }, 1.6, 1.3, true), level: e.gain(0), low: e.filter('bandpass', 480, 1.6), high: e.filter('bandpass', 1500, 2.4) };
    const source = e.hiss('pink', 0.9);
    source.connect(running.low).connect(running.level);
    source.connect(running.high).connect(running.level);
    running.level.connect(running.panner).connect(out);
    this.stream = running;
    this.pool = { panner: e.place({ x: 0, y: 0, z: 0 }, 2.4, 1.2, true), level: e.gain(0) };
    e.hiss('brown', 1.4).connect(e.filter('bandpass', 330, 0.7)).connect(this.pool.level).connect(this.pool.panner).connect(out);

    for (const side of [-0.7, 0.7]) {
      const pan = () => new StereoPannerNode(e.ctx, { pan: side }), level = e.gain(0), tone = e.filter('bandpass', 220, 0.45), rustle = e.gain(0);
      e.hiss('brown', 0.8 + side * 0.1).connect(tone).connect(level).connect(pan()).connect(out);
      e.hiss('white', 0.9 + side * 0.07).connect(e.filter('highpass', 1900, 0.4)).connect(e.filter('lowpass', 6200, 0.4)).connect(rustle).connect(pan()).connect(out);
      this.wind.push({ level, tone });
      this.leaves.push(rustle);
    }
    // The sail trees of the Windmoor hum when the wind leans on them, like breath across a bottle.
    for (const [step, side] of [[0, -0.5], [4, 0.45], [7, 0.1]]) {
      const tone = e.filter('bandpass', harmony.root * 2 ** (step / 7), 34), level = e.gain(0);
      e.hiss('pink', 1 + side * 0.1).connect(tone).connect(level).connect(new StereoPannerNode(e.ctx, { pan: side })).connect(out);
      this.sails.push({ level, tone, step });
    }
    this.rain = e.gain(0);
    for (const side of [-0.85, 0.85]) e.hiss('pink', 1.1 + side * 0.06).connect(e.filter('highpass', 700, 0.4)).connect(e.filter('lowpass', 6800, 0.3)).connect(new StereoPannerNode(e.ctx, { pan: side })).connect(this.rain);
    this.rain.connect(out);
  }

  /** Runs ten times per second. */
  tick(o: Outdoors): void {
    const { e } = this, soft = 0.35;
    for (const f of this.falls) {
      const d = Math.hypot(f.at.x - o.x, f.at.y - o.y, f.at.z - o.z), near = d < (f.near ? 110 : 100);
      // Placing a sound costs time. Falls that are too far away to be heard are left out.
      if (near !== f.near) { f.near = near; if (near) f.level.connect(f.panner); else f.level.disconnect(); }
      if (!near) continue;
      // Air takes the hiss away first. Water never falls quite evenly.
      e.to(f.air.frequency, 1100 + 9000 / (1 + d / 9), soft);
      e.to(f.level.gain, d > 95 ? 0 : f.loud * (0.9 + 0.2 * Math.random()), soft);
    }

    const near = this.course.near(o.x, o.z), s = this.stream;
    if (near && near.d < 9) {
      const p = this.course.streams[near.stream][Math.min(this.course.streams[near.stream].length - 1, Math.round(near.at))];
      e.move(s.panner, p, 0.25);
      e.to(s.level.gain, A.stream * Math.min(1, near.half) * (0.55 + 0.45 * Math.min(1, near.speed)) * Math.min(1, (9 - near.d) / 3) * (0.8 + 0.4 * Math.random()), 0.12);
      e.to(s.low.frequency, 380 + 260 * Math.random(), 0.09);
      e.to(s.high.frequency, 1100 + 1300 * Math.random(), 0.06);
      if (Math.random() < 0.42) this.bubble(p, 0.16 + 0.2 * Math.random(), 420 + 900 * Math.random());
    } else e.to(s.level.gain, 0, 0.5);

    let shore = 1e9, at: Place | null = null;
    for (const p of CONFIG.world.pools) {
      if (p.open && p.level === CONFIG.world.fen.water) continue;
      const r = poolRadius(p, o.x, o.z), k = r > 1 ? 1 / r : 1, x = p.x + (o.x - p.x) * k, z = p.z + (o.z - p.z) * k, d = Math.hypot(x - o.x, z - o.z, p.level - o.y);
      if (d < shore) { shore = d; at = { x, y: p.level, z }; }
    }
    if (o.fen > 0.1 && this.lap % 0.4 < 0.1) this.marsh = this.shore(o);
    if (o.fen > 0.1 && this.marsh) {
      const d = Math.hypot(this.marsh.x - o.x, this.marsh.z - o.z, this.marsh.y - o.y);
      if (d < shore) { shore = d; at = this.marsh; }
    }
    this.lap += 0.1;
    if (at && shore < 14) {
      e.move(this.pool.panner, at, 0.3);
      e.to(this.pool.level.gain, A.pool * (0.35 + 0.65 * Math.max(0, Math.sin(this.lap * 1.15)) ** 2 + o.gust * 0.4), 0.3);
      // Warm water lets go of a bubble now and then.
      if (Math.random() < 0.05 + 0.09 * o.fen) this.bubble({ x: at.x + Math.random() * 3 - 1.5, y: at.y, z: at.z + Math.random() * 3 - 1.5 }, 0.42, 150 + 160 * Math.random());
    } else e.to(this.pool.level.gain, 0, 0.6);

    const green = this.growth(o);
    this.wind.forEach((w, i) => {
      const g = Math.min(1, o.gust + 0.06 * Math.sin(this.lap * (0.31 + i * 0.12)));
      // The moor lies open to it; down in the fen it only passes overhead. Tall grass hisses where leaves would rustle.
      e.to(w.level.gain, A.wind * (0.16 + 0.95 * g * g) * (1 + 0.55 * o.moor - 0.45 * o.fen) + CONFIG.ride.voice.air * o.air * (0.8 + 0.2 * Math.sin(this.lap * (0.7 + i * 0.21))), 0.6);
      e.to(w.tone.frequency, 150 + 330 * g + i * 24 + 90 * o.moor + 210 * o.air, 0.7);
      e.to(this.leaves[i].gain, A.leaves * (0.05 + g * g) * (0.35 + 0.65 * green) * (1 + 0.6 * o.moor - 0.4 * o.fen), 0.4 + i * 0.15);
    });
    this.sails.forEach((s, i) => {
      const g = Math.min(1, Math.max(0, o.gust + 0.12 * Math.sin(this.lap * (0.23 + i * 0.09) + i * 2)));
      e.to(s.level.gain, A.sails * o.moor * g * g * (1 - i * 0.22), 0.9 + i * 0.3);
      // The note bends a little with the strength of the wind.
      e.to(s.tone.frequency, this.harmony.pitch(this.harmony.settle(s.step)) * (1 + 0.012 * (g - 0.5)), 1.6);
    });

    e.to(this.rain.gain, A.rain * o.rain ** 1.3, 0.6);
    const drops = o.rain * 1.6;
    for (let i = 0; i < 3; i++) if (Math.random() < drops / 3) this.drop(0.4 + 0.6 * green);
  }

  /** How green the ground is at a place. The roots of the bridge are half moss, half wood. */
  private growth(at: Place): number {
    return this.garden.within(at) ? this.garden.green(at.x, at.z) : this.garden.aloft(at) ? 0.4 : this.land.fertility(at.x, at.z);
  }

  /** Where the nearest open water of the fen lies. */
  private shore(o: Outdoors): Place | null {
    const y = CONFIG.world.fen.water;
    for (const r of [0, 1.5, 3, 5, 8, 12]) for (let k = 0; k < (r ? 10 : 1); k++) {
      const a = (k / 10) * Math.PI * 2 + r, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r;
      if (this.land.height(x, z) < y - 0.08 && inFen(x, z)) return { x, y, z };
    }
    return null;
  }

  /** One drop on a leaf or stone close by. */
  private drop(leafy: number): void {
    const { e } = this, t = e.now + Math.random() * 0.1, amp = e.envelope(t, A.drop * (0.3 + 0.7 * Math.random()), 0.001, 0.035 + 0.03 * leafy), tone = e.filter('bandpass', 700 + 2600 * Math.random(), 3.5), pan = new StereoPannerNode(e.ctx, { pan: Math.random() * 1.8 - 0.9 });
    e.burst('white', t, 0.14, [amp, tone, pan]).connect(tone).connect(amp).connect(pan).connect(e.bus.nature);
  }

  /** A bubble that comes up sings a short rising note. */
  private bubble(at: Place, level: number, f: number): void {
    const { e } = this, t = e.now + Math.random() * 0.09, amp = e.envelope(t, A.bubble * level, 0.008, 0.06 + 40 / f), panner = e.place(at, 1.6, 1.3), o = e.tone('sine', f, t, 0.5, [amp, panner]);
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * (1.5 + Math.random() * 0.6), t + 0.09 + 30 / f);
    o.connect(amp).connect(panner).connect(e.bus.nature);
  }

  /** Something breaks the surface: a fish, or a foot. */
  splash(at: Place, strength: number): void {
    const { e } = this, t = e.now + 0.01, panner = e.place(at, 2.6, 1.2, true), amp = e.envelope(t, A.splash * strength, 0.012, 0.3 + 0.25 * strength), tone = e.filter('bandpass', 1700, 0.7);
    tone.frequency.setValueAtTime(2100, t);
    tone.frequency.exponentialRampToValueAtTime(520, t + 0.45);
    e.burst('white', t, 1, [amp, tone, panner]).connect(tone).connect(amp).connect(panner);
    const plop = e.envelope(t, A.splash * 0.9 * strength, 0.006, 0.12), o = e.tone('sine', 260, t, 0.5, [plop]);
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(130, t + 0.09);
    o.frequency.exponentialRampToValueAtTime(540, t + 0.24);
    o.connect(plop).connect(panner);
    panner.connect(e.bus.nature);
    for (let i = 0; i < 4; i++) this.bubble(at, 0.25 * strength, 500 + 900 * Math.random());
  }

  /** One footfall of the player: moss, bare ground or water. */
  step(at: Place, depth: number, brisk: boolean): void {
    const { e } = this;
    if (depth > 0.04) return this.splash(at, 0.16 + Math.min(0.3, depth * 0.35));
    const t = e.now + 0.005, green = this.growth(at), pan = new StereoPannerNode(e.ctx, { pan: Math.random() * 0.3 - 0.15 }), level = A.step * (brisk ? 1.35 : 1) * (0.8 + 0.4 * Math.random());
    const press = e.envelope(t, level, 0.012, 0.09 + 0.05 * green), low = e.filter('lowpass', 260 + 160 * (1 - green), 0.6), brush = e.envelope(t + 0.02, level * (0.2 + 0.24 * (1 - green)), 0.02, 0.1), grain = e.filter('bandpass', 1500 + 1500 * (1 - green) + 500 * Math.random(), 0.6);
    e.burst('brown', t, 0.4, [press, low]).connect(low).connect(press).connect(pan);
    e.burst('white', t + 0.02, 0.4, [brush, grain, pan]).connect(grain).connect(brush).connect(pan);
    pan.connect(e.bus.nature);
  }
}
