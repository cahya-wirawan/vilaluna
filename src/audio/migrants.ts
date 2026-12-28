// Voices of the animals that come for one season only: flutes in the time of buds, a warm hum in the time of deep green, small hollow
// calls in the time of seeds, and hardly more than glass and breath in the time of frost.
import { CONFIG } from '../config.ts';
import type { FrostSound } from '../wildlife/frostwing.ts';
import type { MigrantLife } from '../wildlife/migrants.ts';
import type { KeeperSound, Seedkeeper } from '../wildlife/seedkeepers.ts';
import type { Thrum, ThrumSound } from '../wildlife/thrums.ts';
import type { WhirletSound } from '../wildlife/whirlets.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bowl, crystal } from './instruments.ts';

const A = CONFIG.audio.migrants, any = (from: number, to: number): number => from + Math.random() * (to - from);

export class MigrantSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly carried: { panner: PannerNode; at: Place; until: number }[] = [];
  private ear: Place = { x: 0, y: 0, z: 0 };

  constructor(e: Engine, harmony: Harmony, life: MigrantLife) {
    this.e = e; this.harmony = harmony;
    const { whirlets, thrums, keepers, frostwing } = life;
    whirlets.onSound = (at, what, step) => { if (what === 'gather') whirlets.all.forEach((w, i) => this.flute(w, 'gather', i)); else this.flute(at, what, step); };
    thrums.onSound = (who, what, step, seconds) => this.thrum(who, what, step, seconds);
    keepers.onSound = (who, what, step) => this.keeper(who, what, step);
    frostwing.onSound = (what) => this.frost(frostwing, what);
  }

  private away(p: Place): number { return Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z); }

  /** A sound that stays with whoever makes it. */
  private carry(at: Place, near: number, seconds: number): PannerNode {
    const panner = this.e.place(at, near, 1.1, true);
    panner.connect(this.e.bus.animals);
    this.carried.push({ panner, at, until: this.e.now + seconds });
    return panner;
  }

  private note(step: number): number { return this.harmony.pitch(this.harmony.settle(step)); }

  /** One soft, breathy note that slides into place. */
  private blow(out: AudioNode, f: number, t: number, seconds: number, level: number, from = 0.92): void {
    const { e } = this, amp = e.envelope(t, level, 0.018, seconds), o = e.tone('sine', f, t, seconds * 2.6 + 0.2), over = e.gain(0.16), high = e.tone('triangle', f * 2, t, seconds * 2 + 0.2, [over]);
    o.frequency.setValueAtTime(f * from, t);
    o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.07, seconds));
    o.connect(amp); high.connect(over).connect(amp); amp.connect(out);
  }

  private flute(at: Place, what: WhirletSound, step: number): void {
    if (this.away(at) > 45) return;
    const t = this.e.now + 0.02, out = this.carry(at, 2.4, 3.4);
    // All together they are like a hand that runs over glasses, from low to high.
    if (what === 'gather') return this.blow(out, this.note(10 + step), t + step * 0.13, 0.5, A.flute * 0.8);
    if (what === 'startled') return this.blow(out, this.note(20) * 0.9, t, 0.09, A.flute * 0.7, 1.25);
    const many = 3 + (step % 3), base = 17 + (step % 5);
    for (let i = 0; i < many; i++) this.blow(out, this.note(base + [0, 2, 1, 4, 3][i]), t + i * any(0.085, 0.12), i === many - 1 ? 0.4 : 0.1, A.flute * (0.65 + 0.35 * (i / many)));
  }

  /** The hum of large wings: a low note that trembles as fast as they beat. Close by it can almost be felt. */
  private thrum(who: Thrum, what: ThrumSound, step: number, seconds: number): void {
    const { e } = this, far = this.away(who);
    if (far > 34) return;
    const t = e.now + 0.03, out = this.carry(who, 2, seconds + 1.5), purrs = what === 'purr', f = this.note((what === 'answer' ? -3 : -8) + step + Math.round((0.5 - who.size) * 30)), loud = A.thrum * (what === 'answer' ? 1.25 : purrs ? 1.1 : 0.7);
    const amp = e.gain(0), roll = e.gain(0.62), depth = e.gain(0.38), soft = e.filter('lowpass', purrs ? 420 : 760, 0.5), beat = e.tone('sine', purrs ? any(17, 20) : any(27, 32), t, seconds + 0.6, [depth, roll]), low = e.tone('triangle', f, t, seconds + 0.6), mid = e.tone('sine', f * 2, t, seconds + 0.6), high = e.gain(0.3);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(loud, t + Math.min(0.7, seconds * 0.3));
    amp.gain.setValueAtTime(loud, t + seconds * 0.6);
    amp.gain.linearRampToValueAtTime(0, t + seconds);
    low.frequency.setValueAtTime(f * 0.94, t);
    low.frequency.linearRampToValueAtTime(f, t + 0.35);
    beat.connect(depth).connect(roll.gain);
    low.connect(roll); mid.connect(high).connect(roll); roll.connect(soft).connect(amp).connect(out);
  }

  private keeper(who: Seedkeeper, what: KeeperSound, step: number): void {
    const { e } = this;
    if (this.away(who) > 28) return;
    const t = e.now + 0.02, out = this.carry(who, 1.6, 2.4);
    if (what === 'duck') {
      // Gone, with a small plop and some rustling.
      const f = any(300, 420), amp = e.envelope(t, A.keeper * 0.7, 0.005, 0.07), o = e.tone('sine', f, t, 0.3, [amp]), moss = e.burst('pink', t + 0.03, 0.2), tone = e.filter('bandpass', 1500, 0.8), rustle = e.envelope(t + 0.03, A.keeper * 0.35, 0.02, 0.09);
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.11);
      o.connect(amp).connect(out); moss.connect(tone).connect(rustle).connect(out);
    } else if (what === 'catch') {
      const knock = e.burst('white', t, 0.06), tone = e.filter('bandpass', 2100, 4), amp = e.envelope(t, A.keeper * 0.8, 0.002, 0.025);
      knock.connect(tone).connect(amp).connect(out);
      this.blow(out, this.note(19), t + 0.14, 0.09, A.keeper * 0.5, 0.8);
    } else if (what === 'purr') for (let i = 0; i < 5; i++) this.blow(out, this.note(12 + (i % 2) * 2), t + i * 0.12, 0.09, A.keeper * (0.7 - i * 0.07), 0.85);
    // A wave of small, hollow notes, up and down again.
    else this.blow(out, this.note(9 + [0, 2, 4, 5, 7, 9, 7, 5, 4, 2][step % 10]), t, 0.42, A.keeper);
  }

  private frost(who: Place, what: FrostSound): void {
    const { e } = this;
    if (this.away(who) > (what === 'wing' ? 18 : 70)) return;
    const t = e.now + 0.03;
    if (what === 'wing' || what === 'rises') {
      const out = this.carry(who, 2, 1.6), air = e.burst('pink', t, 0.7), low = e.filter('lowpass', 420, 0.6), amp = e.gain(0), loud = A.wing * (what === 'rises' ? 1.6 : 1);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(loud, t + 0.16);
      amp.gain.linearRampToValueAtTime(0, t + 0.6);
      air.connect(low).connect(amp).connect(out);
      return;
    }
    const out = this.carry(who, what === 'answer' ? 12 : 4, 8), chord = [...this.harmony.chord].sort((a, b) => a - b), run = what === 'touch' ? 7 : what === 'lands' ? 4 : 3;
    bowl(e, out, this.harmony.pitch(chord[0] - 7), t, A.glass * 1.1, 6);
    for (let i = 0; i < run; i++) { const k = what === 'lands' ? run - 1 - i : i; crystal(e, out, this.harmony.pitch(chord[k % chord.length] + 14 + 7 * Math.floor(k / chord.length)), t + 0.15 + i * (what === 'touch' ? 0.12 : 0.3), A.glass * (1 - i * 0.07), 4.5, 0.35); }
  }

  /** Runs ten times per second. */
  tick(ear: Place): void {
    this.ear = ear;
    for (let i = this.carried.length - 1; i >= 0; i--) {
      const s = this.carried[i];
      if (this.e.now > s.until) { s.panner.disconnect(); this.carried.splice(i, 1); } else this.e.move(s.panner, s.at, 0.1);
    }
  }
}
