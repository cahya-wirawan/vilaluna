import { CONFIG } from '../config.ts';
import { random } from './noise.ts';

const R = CONFIG.rain;
export type WeatherMode = 'natural' | 'dry' | 'rain';

/** Soft showers that come and go. Surfaces get wet within a minute and take several to dry. */
export class Weather {
  mode: WeatherMode = 'natural';
  /** Something in the sky is worth seeing: natural showers end, and none begins. */
  fair = false;
  /** How hard it rains, and how wet things are: 0..1. */
  rain = 0;
  wet = 0;
  private raining = false;
  /** The player has asked for this rain, so it stays. */
  private asked = false;
  private next: number;
  private readonly rnd = random(CONFIG.world.seed + 5);

  constructor() {
    this.next = this.between(R.drySeconds) * 0.6;
  }

  private between([a, b]: readonly number[]): number {
    return a + (b - a) * this.rnd();
  }

  update(dt: number): void {
    if (this.mode === 'natural') {
      this.next -= dt;
      if (this.fair && !this.asked && (this.raining || this.next < 0)) {
        this.raining = false;
        this.next = this.between(R.drySeconds) * 0.5;
      }
      if (this.next < 0) {
        this.raining = !this.raining;
        this.asked = false;
        this.next = this.between(this.raining ? R.rainSeconds : R.drySeconds);
      }
    }
    const goal = (this.mode === 'natural' ? this.raining : this.mode === 'rain') ? 1 : 0;
    this.rain += Math.max(-dt / R.fadeSeconds, Math.min(dt / R.fadeSeconds, goal - this.rain));
    if (this.rain > 0.05) this.wet = Math.min(1, this.wet + (dt * this.rain) / R.wetSeconds);
    else this.wet = Math.max(0, this.wet - dt / R.drySurfaceSeconds);
  }

  /** Rain and wet ground at once, or a dry sky. Natural weather carries on from there. */
  set(on: boolean): void {
    this.mode = 'natural';
    this.raining = this.asked = on;
    this.rain = this.wet = on ? 1 : 0;
    this.next = this.between(on ? R.rainSeconds : R.drySeconds);
  }

  /** Starts or ends a shower now. Natural weather carries on from there. */
  toggle(): boolean {
    const on = this.mode === 'natural' ? !this.raining : this.mode !== 'rain';
    this.mode = 'natural';
    this.raining = this.asked = on;
    this.next = this.between(on ? R.rainSeconds : R.drySeconds);
    return on;
  }
}
