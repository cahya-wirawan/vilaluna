import { CONFIG } from '../config.ts';
import type { Engine } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { harp, pad } from './instruments.ts';

const A = CONFIG.audio.weather, any = (from: number, to: number) => from + Math.random() * (to - from);

/** Thunder from far away, and what a rainbow sounds like. Neither of them ever startles anybody. */
export class WeatherSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) {
    this.e = e; this.harmony = harmony;
  }

  /** A long, low roll. It begins with nothing, comes in a few waves, and sinks away. `strength`: 0..1. */
  thunder(from: { x: number; z: number }, strength: number): void {
    const { e } = this, t = e.now + 0.05, seconds = any(6.2, 8.2), amp = e.gain(0), low = e.filter('lowpass', 70, 0.5), body = e.filter('highpass', 26, 0.5), pan = new StereoPannerNode(e.ctx, { pan: 0 }), l = e.ctx.listener, peak = A.thunder * (0.6 + 0.4 * strength);
    // Which side it comes from depends on where one looks. It is too deep for more than that.
    if (l.forwardX) pan.pan.value = Math.max(-0.6, Math.min(0.6, (from.z * l.forwardX.value - from.x * l.forwardZ.value) * 0.6));
    amp.gain.setValueAtTime(0, t);
    let at = t + any(1.1, 1.6);
    amp.gain.linearRampToValueAtTime(peak * 0.7, at);
    for (let i = 0; i < 4 && at < t + seconds - 2.6; i++) {
      amp.gain.linearRampToValueAtTime(peak * any(0.34, 0.5) * (1 - i * 0.16), (at += any(0.5, 0.8)));
      amp.gain.linearRampToValueAtTime(peak * any(0.7, 1) * (1 - i * 0.2), (at += any(0.5, 0.9)));
    }
    amp.gain.setTargetAtTime(0, at, (t + seconds - at) * 0.3);
    low.frequency.setValueAtTime(70, t);
    low.frequency.linearRampToValueAtTime(190, t + 1.6);
    low.frequency.exponentialRampToValueAtTime(58, t + seconds);
    e.burst('brown', t, seconds, [amp, low, body, pan]).connect(low).connect(body).connect(amp).connect(pan).connect(e.bus.nature);
  }

  /** The bow appears: seven strings, one for each colour, that rise and come to rest on a soft chord. */
  bow(): void {
    const { e, harmony } = this, t = e.now + 0.1;
    let last = -99;
    for (let i = 0; i < 7; i++) {
      const step = Math.max(last + 1, harmony.settle(4 + Math.round(i * 1.9)));
      last = step;
      harp(e, e.bus.music, harmony.pitch(step), t + i * 0.34, A.bow * (0.7 + 0.3 * Math.sin((i / 6) * Math.PI)), 4.2);
    }
    harmony.chord.slice(1).forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c + 7), t + 1.4 + i * 0.5, A.swell, 8, 0.6));
  }
}
