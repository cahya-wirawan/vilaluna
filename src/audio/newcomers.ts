// Voices of the fen, the heath and the garden: flutes of the reedstriders, glass of the snails, slow songs of the sky rays, chirps and purrs of the
// tumblers, and the trills of the bloomtail.
import { CONFIG } from '../config.ts';
import type { Bloomtail, BloomtailSound } from '../wildlife/bloomtail.ts';
import type { Newcomers as Life } from '../wildlife/newcomers.ts';
import type { GreatRay } from '../wildlife/greatRay.ts';
import type { Flyer, RayCall } from '../wildlife/rays.ts';
import type { Snail, SnailSound } from '../wildlife/snails.ts';
import type { Strider, StriderCall } from '../wildlife/strider.ts';
import type { Tumbler, TumblerSound } from '../wildlife/tumblers.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';

const W = CONFIG.wildlife, any = (from: number, to: number) => from + Math.random() * (to - from);

export class Newcomers {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  /** Sounds that travel with an animal. */
  private readonly carried: { panner: PannerNode; at: () => Place; until: number }[] = [];
  private ear: Place = { x: 0, y: 0, z: 0 };
  private readonly great: GreatRay;
  private beat = 0;

  constructor(e: Engine, harmony: Harmony, life: Life, guest: Bloomtail) {
    this.e = e; this.harmony = harmony;
    for (const s of life.striders.all) s.onCall = (seconds, kind) => this.flute(s, seconds, kind);
    life.striders.onDrip = (at, strength) => this.drip(at, strength);
    for (const r of life.rays.all) { r.onCall = (seconds, kind) => this.song(r, seconds, kind); r.onPass = () => this.air(r); }
    this.great = life.great;
    life.great.onCall = (seconds, kind) => this.song(life.great, seconds, kind, 0.5, life.great.ridden ? CONFIG.ride.voice.song : 1);
    for (const a of [...life.snails.all, ...life.tumblers.all]) this.give(a);
    life.onWelcome = (who) => this.give(who);
    guest.onSound = (what) => this.bloomtail(guest, what);
  }

  /** Gives a voice to a snail or a tumbler. */
  private give(who: Snail | Tumbler): void {
    if ('trunk' in who) who.onSound = (what) => this.glass(who, what); else who.onSound = (what) => this.tumbler(who, what);
  }

  private away(p: Place): number { return Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z); }

  private carry(at: () => Place, near: number, fall: number, until: number): PannerNode {
    const panner = this.e.place(at(), near, fall, true);
    panner.connect(this.e.bus.animals);
    this.carried.push({ panner, at, until });
    return panner;
  }

  /** Low and hollow, with breath in it. Two or three notes that lean into each other. */
  private flute(s: Strider, seconds: number, kind: StriderCall): void {
    const { e, harmony } = this, head = () => s.pose.head;
    if (this.away(head()) > 130) return;
    const t = e.now + (kind === 'greeting' ? 1.35 : 0.95), end = t + seconds, first = harmony.settle((kind === 'answer' ? 6 : 4) - Math.round(s.size * 2)), steps = kind === 'greeting' ? [first, harmony.settle(first + 2)] : kind === 'answer' ? [harmony.settle(first + 3), first] : [first, harmony.settle(first + 4), harmony.settle(first + 2)];
    const peak = W.striders.voice.call * (kind === 'greeting' ? 0.6 : 1), panner = this.carry(head, 6, 1.05, end + 2), amp = e.gain(0), warm = e.filter('lowpass', 1500, 0.4), third = e.gain(0.11), breath = e.gain(0.34), pipe = e.filter('bandpass', harmony.pitch(first) * 2, 7), chain: AudioNode[] = [amp, warm, third, breath, pipe];
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.45);
    steps.forEach((_, i) => { if (i) { const at = t + (seconds * i) / steps.length; amp.gain.setValueAtTime(peak, at - 0.16); amp.gain.linearRampToValueAtTime(peak * 0.55, at); amp.gain.linearRampToValueAtTime(peak * 0.95, at + 0.3); } });
    amp.gain.setTargetAtTime(0, end - 0.8, 0.4);
    const tail = seconds + 1.8, low = e.tone('sine', harmony.pitch(first), t, tail, chain), high = e.tone('triangle', harmony.pitch(first) * 3, t, tail), waver = e.tone('sine', any(4.2, 5), t, tail), sway = e.gain(0);
    chain.push(sway);
    sway.gain.setValueAtTime(0, t);
    sway.gain.linearRampToValueAtTime(harmony.pitch(first) * 0.008, t + seconds * 0.6);
    waver.connect(sway).connect(low.frequency);
    for (const [o, k] of [[low.frequency, 1], [high.frequency, 3], [pipe.frequency, 2]] as const) steps.forEach((step, i) => {
      const f = harmony.pitch(step) * k, at = t + (seconds * i) / steps.length;
      if (i) o.setTargetAtTime(f, at - 0.05, 0.09); else { o.setValueAtTime(f * 0.94, t); o.linearRampToValueAtTime(f, t + 0.3); }
    });
    e.burst('pink', t, Math.min(4.5, tail)).connect(pipe).connect(breath).connect(amp);
    high.connect(third).connect(amp);
    low.connect(amp).connect(warm).connect(panner);
  }

  /** A few drops fall back into the water. */
  private drip(at: Place, strength: number): void {
    const { e } = this;
    if (this.away(at) > 18) return;
    const panner = e.place(at, 1.6, 1.3), drops = 1 + Math.floor(Math.random() * 2 + strength * 4);
    panner.connect(e.bus.animals);
    let last = 0;
    for (let i = 0; i < drops; i++) {
      const t = e.now + 0.03 + (last += any(0.03, 0.16)), f = any(520, 1300), amp = e.envelope(t, W.striders.voice.drip * any(0.4, 1) * (0.5 + strength), 0.004, 0.09), o = e.tone('sine', f, t, 0.3, i === drops - 1 ? [amp, panner] : [amp]);
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * any(1.5, 2.1), t + 0.07);
      o.connect(amp).connect(panner);
    }
  }

  /** Drawing in falls, peeking out rises, and a touch rings the whole shell. */
  private glass(s: Snail, what: SnailSound): void {
    const { e, harmony } = this;
    if (this.away(s) > 16) return;
    const top = 16 + Math.round((0.45 - s.size) * 30), notes = what === 'hide' ? [top + 3, top] : what === 'peek' ? [top, top + 2] : [top, top + 2, top + 5, top + 7], panner = e.place(s, 1.7, 1.2), loud = W.snails.voice.chime * (what === 'peek' ? 0.45 : what === 'hide' ? 0.8 : 1);
    panner.connect(e.bus.animals);
    notes.forEach((n, i) => {
      const f = harmony.pitch(harmony.settle(n)), t = e.now + 0.02 + i * (what === 'touch' ? 0.085 : 0.12), amp = e.envelope(t, loud * (1 - i * 0.12), 0.004, 1.9), over = e.gain(0.22), last = i === notes.length - 1;
      e.tone('sine', f, t, 2.4, last ? [amp, over, panner] : [amp, over]).connect(amp);
      e.tone('sine', f * 2.756, t, 0.7).connect(over).connect(amp);
      amp.connect(panner);
    });
  }

  /** A long call that climbs, hangs, and sinks below where it began, like a whale far off. `deep`: 0.5 is an octave lower. */
  private song(r: Flyer, seconds: number, kind: RayCall, deep = 1, loud = 1): void {
    const { e, harmony } = this;
    if (this.away(r) > 170) return;
    const t = e.now + 0.05, end = t + seconds, low = harmony.settle((kind === 'touch' ? 4 : 0) + Math.round((1 - r.chance) * 4)), high = harmony.settle(low + (kind === 'answer' ? 3 : 5)), f0 = harmony.pitch(low) * deep, f1 = harmony.pitch(high) * deep, f2 = harmony.pitch(harmony.settle(kind === 'touch' ? low + 7 : low - 2)) * deep;
    const panner = this.carry(() => r, 9, 0.9, end + 3), amp = e.gain(0), throat = e.filter('bandpass', f0 * 2, 1.5), open = e.gain(1.1), soft = e.filter('lowpass', 1100, 0.3), sway = e.gain(f0 * 0.011), chain = [amp, throat, open, soft, sway];
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(W.rays.voice.call * loud * (kind === 'pass' ? 0.65 : kind === 'answer' ? 0.5 : 1), t + seconds * 0.3);
    amp.gain.setTargetAtTime(0, t + seconds * 0.68, seconds * 0.14);
    throat.frequency.setValueAtTime(f0 * 1.6, t);
    throat.frequency.linearRampToValueAtTime(f1 * 2.6, t + seconds * 0.45);
    throat.frequency.linearRampToValueAtTime(f2 * 1.8, end);
    const tail = seconds + 2.4, a = e.tone('triangle', f0, t, tail, chain), b = e.tone('sawtooth', f0, t, tail), waver = e.tone('sine', any(2.6, 3.4), t, tail);
    waver.connect(sway);
    for (const o of [a, b]) {
      o.frequency.setValueAtTime(f0 * 0.9, t);
      o.frequency.exponentialRampToValueAtTime(f0, t + seconds * 0.12);
      o.frequency.exponentialRampToValueAtTime(f1, t + seconds * 0.42);
      o.frequency.setValueAtTime(f1, t + seconds * 0.52);
      o.frequency.exponentialRampToValueAtTime(f2, end);
      sway.connect(o.frequency);
    }
    b.connect(throat).connect(open).connect(soft);
    a.connect(soft).connect(amp).connect(panner);
  }

  /** Wind over wide wings, close by. */
  private air(r: Flyer): void {
    const { e } = this, t = e.now, panner = this.carry(() => r, 2.6, 1.4, t + 4.5), amp = e.gain(0), tone = e.filter('bandpass', 320, 0.8);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(W.rays.voice.wings, t + 1.5);
    amp.gain.setTargetAtTime(0, t + 1.9, 0.7);
    tone.frequency.setValueAtTime(280, t);
    tone.frequency.linearRampToValueAtTime(560, t + 1.6);
    tone.frequency.linearRampToValueAtTime(240, t + 4);
    e.burst('pink', t, 4.2, [amp, tone]).connect(tone).connect(amp).connect(panner);
  }

  /** One slow stroke of the great wings. */
  private stroke(g: GreatRay): void {
    const { e } = this;
    if (this.away(g) > 40) return;
    const t = e.now, panner = this.carry(() => g, 4, 1.2, t + 3.2), amp = e.gain(0), tone = e.filter('lowpass', 240, 0.6);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(CONFIG.ride.voice.wings * g.effort, t + 0.8);
    amp.gain.setTargetAtTime(0, t + 1, 0.45);
    tone.frequency.setValueAtTime(190, t);
    tone.frequency.linearRampToValueAtTime(520, t + 0.9);
    tone.frequency.linearRampToValueAtTime(170, t + 2.6);
    e.burst('pink', t, 3, [amp, tone]).connect(tone).connect(amp).connect(panner);
  }

  private tumbler(b: Tumbler, what: TumblerSound): void {
    const { e } = this, away = this.away(b), V = W.tumblers.voice;
    if (what === 'chirp' || what === 'answer') { if (away < 32) this.chirp(b, V.chirp * (what === 'answer' ? 1 : 0.7), what === 'answer' ? 0.3 + b.chance * 0.9 : 0); return; }
    if (what === 'purr') { if (away < 12) { this.purr(b, V.purr, any(23, 27), -3); this.chirp(b, V.chirp * 0.6, 0); } return; }
    if (away > (what === 'land' ? 8 : 14)) return;
    // Down on dry leaves: a small brush, a longer one as it rolls off, a flutter as it shakes.
    const t = e.now, seconds = what === 'land' ? 0.09 : what === 'roll' ? 1.1 : 0.85, wait = what === 'shake' ? 0.9 : 0, panner = e.place(b, 1.4, 1.4), amp = e.gain(0), tone = e.filter('bandpass', any(1500, 2300), 0.7), peak = V.rustle * (what === 'land' ? 0.55 : 1);
    amp.gain.setValueAtTime(0, t + wait);
    if (what === 'shake') for (let i = 0; i < 11; i++) { amp.gain.linearRampToValueAtTime(peak * Math.sin(((i + 0.7) / 11.4) * Math.PI), t + wait + (i + 0.4) * 0.075); amp.gain.linearRampToValueAtTime(peak * 0.12, t + wait + (i + 1) * 0.075); }
    else { amp.gain.linearRampToValueAtTime(peak, t + seconds * 0.25); amp.gain.setTargetAtTime(0, t + seconds * 0.3, seconds * 0.25); }
    e.burst('pink', t + wait, seconds + 0.3, [amp, tone, panner]).connect(tone).connect(amp).connect(panner).connect(e.bus.animals);
  }

  /** Two or three quick notes that turn up at the end, in tune with everything else. */
  private chirp(b: Tumbler, loud: number, wait: number): void {
    const { e, harmony } = this, panner = e.place({ x: b.x, y: b.y + 0.2, z: b.z }, 2, 1.2), notes = 2 + Math.floor(b.chance * 1.99), base = 17 + Math.round((0.45 - b.size) * 22);
    panner.connect(e.bus.animals);
    for (let i = 0; i < notes; i++) {
      const f = harmony.pitch(harmony.settle(base + i * 2)), t = e.now + 0.03 + wait + i * any(0.12, 0.17), amp = e.envelope(t, loud * any(0.7, 1), 0.018, 0.13), o = e.tone('sine', f, t, 0.4, i === notes - 1 ? [amp, panner] : [amp]);
      o.frequency.setValueAtTime(f * 0.82, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      o.frequency.setTargetAtTime(f * (i === notes - 1 ? 1.12 : 0.93), t + 0.07, 0.04);
      o.connect(amp).connect(panner);
    }
  }

  /** `beat`: how many times per second it rolls. `step`: how high it is. */
  private purr(b: Place, loud: number, beats: number, step: number): void {
    const { e } = this, t = e.now + 0.12, seconds = 4.2, panner = this.carry(() => b, 1.3, 1.3, t + seconds + 1), amp = e.gain(0), flutter = e.gain(0.5), depth = e.gain(0.5), body = e.filter('lowpass', 420, 0.9), hush = e.gain(0.5), chain = [amp, flutter, depth, body, hush];
    // In and out, like breath.
    amp.gain.setValueAtTime(0, t);
    for (let i = 0; i < 3; i++) { amp.gain.linearRampToValueAtTime(loud * (1 - i * 0.18), t + i * 1.4 + 0.5); amp.gain.linearRampToValueAtTime(loud * 0.25, t + i * 1.4 + 1.3); }
    amp.gain.setTargetAtTime(0, t + seconds - 0.3, 0.2);
    const beat = e.tone('triangle', beats, t, seconds + 0.8, chain);
    beat.connect(depth).connect(flutter.gain);
    e.tone('triangle', this.harmony.pitch(this.harmony.settle(step)), t, seconds + 0.8).connect(body);
    e.burst('brown', t, seconds + 0.6).connect(hush).connect(body);
    body.connect(flutter).connect(amp).connect(panner);
  }

  private bloomtail(b: Bloomtail, what: BloomtailSound): void {
    const { e, harmony } = this, away = this.away(b), V = W.bloomtail.voice;
    if (away > (what === 'trill' || what === 'answer' ? 26 : 13)) return;
    if (what === 'purr') { this.purr(b, V.purr, any(29, 33), 1); this.trill(b, V.trill * 0.5, 14, 0.5, 0.1); return; }
    if (what === 'trill') { this.trill(b, V.trill * 0.8, 15, 0.75, 0); return; }
    if (what === 'answer') { this.trill(b, V.trill, 15, 0.6, 0.45); this.trill(b, V.trill * 0.85, 18, 0.95, 1.2); return; }
    const t = e.now + 0.01, panner = e.place(b, 1.5, 1.3);
    panner.connect(e.bus.animals);
    if (what === 'give') {
      // Two clear drops: here, for you.
      [14, 19].forEach((n, i) => { const f = harmony.pitch(harmony.settle(n)), amp = e.envelope(t + i * 0.17, V.trill * 0.9, 0.006, 0.9), over = e.gain(0.16); e.tone('sine', f, t + i * 0.17, 1.3, i ? [amp, over, panner] : [amp, over]).connect(amp); e.tone('sine', f * 3.01, t + i * 0.17, 0.5).connect(over).connect(amp); amp.connect(panner); });
      return;
    }
    // Leaves that are brushed aside. When it is startled, a small squeak goes before.
    if (what === 'startle') { const f = harmony.pitch(harmony.settle(20)), amp = e.envelope(t, V.trill * 0.7, 0.012, 0.1), o = e.tone('sine', f, t, 0.3, [amp]); o.frequency.setValueAtTime(f * 1.18, t); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.14); o.connect(amp).connect(panner); }
    const start = t + (what === 'startle' ? 0.12 : 0), seconds = what === 'startle' ? 0.35 : 0.7, amp = e.gain(0), tone = e.filter('bandpass', any(2100, 3000), 0.8);
    amp.gain.setValueAtTime(0, start);
    for (let i = 0; i < 4; i++) { amp.gain.linearRampToValueAtTime(V.rustle * (1 - i * 0.2) * any(0.6, 1), start + (i + 0.35) * seconds / 4); amp.gain.linearRampToValueAtTime(V.rustle * 0.15, start + (i + 1) * seconds / 4); }
    amp.gain.linearRampToValueAtTime(0, start + seconds + 0.1);
    e.burst('pink', start, seconds + 0.2, [amp, tone, panner]).connect(tone).connect(amp).connect(panner);
  }

  /** One soft note that rolls, and rises a little at its end. `rolls`: how many times per second. */
  private trill(b: Bloomtail, loud: number, step: number, seconds: number, wait: number): void {
    const { e, harmony } = this, t = e.now + 0.03 + wait, f = harmony.pitch(harmony.settle(step)), rolls = any(15, 18), panner = this.carry(() => ({ x: b.x, y: b.y + 0.2, z: b.z }), 2, 1.2, t + seconds + 0.6), amp = e.gain(0), roll = e.gain(0.62), depth = e.gain(0.38), bend = e.gain(f * 0.025), over = e.gain(0.09);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(loud, t + seconds * 0.3);
    amp.gain.setTargetAtTime(0, t + seconds * 0.6, seconds * 0.16);
    const tail = seconds + 0.45, o = e.tone('sine', f, t, tail, [amp, roll, depth, bend, over]), high = e.tone('triangle', f * 2, t, tail), beat = e.tone('sine', rolls, t, tail);
    for (const [q, k] of [[o, 1], [high, 2]] as const) { q.frequency.setValueAtTime(f * k * 0.94, t); q.frequency.linearRampToValueAtTime(f * k, t + seconds * 0.35); q.frequency.linearRampToValueAtTime(f * k * 1.05, t + seconds); }
    beat.connect(depth).connect(roll.gain);
    beat.connect(bend).connect(o.frequency);
    o.connect(roll);
    high.connect(over).connect(roll);
    roll.connect(amp).connect(panner);
  }

  /** Runs ten times per second. */
  tick(ear: Place): void {
    this.ear = ear;
    const beat = Math.floor(this.great.phase / (Math.PI * 2));
    if (beat !== this.beat) { this.beat = beat; if (this.great.effort > 0.12) this.stroke(this.great); }
    for (let i = this.carried.length - 1; i >= 0; i--) {
      const s = this.carried[i];
      if (this.e.now > s.until) { s.panner.disconnect(); this.carried.splice(i, 1); }
      else this.e.move(s.panner, s.at(), 0.1);
    }
  }
}
