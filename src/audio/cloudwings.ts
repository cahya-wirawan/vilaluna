import { CONFIG } from '../config.ts';
import type { Cloudwing, Cloudwings, CloudwingSound } from '../wildlife/cloudwings.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';

const A = CONFIG.audio.cloudwings, any = (from: number, to: number): number => from + Math.random() * (to - from);

/** Cloudwings call in long, clear notes that bend upward at the end, like a flute far above the clouds. Close by one hears their wings. */
export class CloudwingSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly carried: { panner: PannerNode; at: Place; until: number }[] = [];
  private ear: Place = { x: 0, y: 0, z: 0 };

  constructor(e: Engine, harmony: Harmony, life: Cloudwings) {
    this.e = e; this.harmony = harmony;
    life.onSound = (who, what) => this.play(who, what);
  }

  private carry(at: Place, near: number, seconds: number): PannerNode {
    const panner = this.e.place(at, near, 0.9, true);
    panner.connect(this.e.bus.animals);
    this.carried.push({ panner, at, until: this.e.now + seconds });
    return panner;
  }

  private note(step: number): number { return this.harmony.pitch(this.harmony.settle(step)); }

  /** One note, which slides into another one before it ends. */
  private glide(out: AudioNode, from: number, to: number, t: number, seconds: number, level: number): void {
    const { e } = this, amp = e.envelope(t, level, Math.min(0.28, seconds * 0.3), seconds, 0.36), over = e.gain(0.13), air = e.gain(0.5), depth = e.gain(from * 0.006), long = seconds * 2.4, low = e.tone('sine', from, t, long, [amp, over, air, depth]), high = e.tone('triangle', from * 2, t, long), wave = e.tone('sine', any(4.6, 5.3), t, long), tone = e.filter('bandpass', from, 7), breath = e.burst('pink', t, Math.min(4, long), [tone]);
    for (const [o, k] of [[low, 1], [high, 2]] as const) {
      o.frequency.setValueAtTime(from * 0.97 * k, t);
      o.frequency.exponentialRampToValueAtTime(from * k, t + 0.1);
      o.frequency.setValueAtTime(from * k, t + seconds * 0.55);
      o.frequency.exponentialRampToValueAtTime(to * k, t + seconds * 0.8);
      depth.connect(o.frequency);
    }
    wave.connect(depth);
    low.connect(amp); high.connect(over).connect(amp); breath.connect(tone).connect(air).connect(amp); amp.connect(out);
  }

  /** Large soft wings. */
  private wings(out: AudioNode, t: number, beats: number, level: number): void {
    const { e } = this;
    for (let i = 0; i < beats; i++) {
      const at = t + i * 0.34, amp = e.envelope(at, level * (1 - (i / beats) * 0.5), 0.09, 0.22), low = e.filter('bandpass', 260, 0.6), air = e.burst('brown', at, 0.5, [amp, low]);
      low.frequency.setValueAtTime(420, at);
      low.frequency.exponentialRampToValueAtTime(170, at + 0.3);
      air.connect(low).connect(amp).connect(out);
    }
  }

  private play(who: Cloudwing, what: CloudwingSound): void {
    const far = Math.hypot(who.x - this.ear.x, who.y - this.ear.y, who.z - this.ear.z), t = this.e.now + 0.03, high = Math.round(who.chance * 2);
    if (far > A.hears) return;
    if (what === 'land' || what === 'leave') return this.wings(this.carry(who, 3, 3.5), t, what === 'land' ? 5 : 6, A.wings);
    const loud = A.call * (what === 'touch' ? 0.45 : 1), out = this.carry(who, what === 'song' ? 22 : 9, 9), a = this.note(9 + high), b = this.note(12 + high), c = this.note(14 + high);
    if (what === 'touch') { this.glide(out, a, b, t + 0.2, 1.3, loud); this.glide(out, b, c, t + 1.5, 1.7, loud * 0.8); return; }
    this.glide(out, a, c, t, 1.7, loud);
    this.glide(out, b, a, t + 1.75, 2.3, loud * 0.75);
  }

  /** A few times per second. */
  tick(ear: Place): void {
    this.ear = ear;
    const { e } = this;
    for (let i = this.carried.length - 1; i >= 0; i--) {
      const c = this.carried[i];
      if (e.now > c.until) { c.panner.disconnect(); this.carried.splice(i, 1); } else e.move(c.panner, c.at);
    }
  }
}
