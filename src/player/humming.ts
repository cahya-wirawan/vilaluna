import { CONFIG } from '../config.ts';

const H = CONFIG.hum, V = CONFIG.gift.voice;

/** One breath at a time: a hum lasts as long as the key is held, and needs a moment before the next. */
export class Humming {
  active = false;
  /** Somebody listens to every note: they begin and end with the key, and can follow each other quickly. */
  nimble = false;
  onBegin: () => void = () => {};
  onEnd: () => void = () => {};
  private time = 0;
  private rest = 0;
  private spent = false;

  /** `wish`: the key is down. A short tap still gives a whole note. */
  update(dt: number, wish: boolean): void {
    this.rest = Math.min(this.rest - dt, this.nimble ? V.rest : H.rest);
    if (!wish) this.spent = false;
    if (this.active) {
      this.time += dt;
      if ((wish || this.time < (this.nimble ? V.least : H.least)) && this.time < H.longest) return;
      this.active = false;
      this.rest = this.nimble ? V.rest : H.rest;
      this.spent = wish; // out of breath: the key has to be pressed again
      this.onEnd();
    } else if (wish && !this.spent && this.rest <= 0) {
      this.active = true;
      this.time = 0;
      this.onBegin();
    }
  }
}
