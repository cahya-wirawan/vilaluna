import { CONFIG } from '../config.ts';

const H = CONFIG.hum;

/** One breath at a time: a hum lasts as long as the key is held, and needs a moment before the next. */
export class Humming {
  active = false;
  onBegin: () => void = () => {};
  onEnd: () => void = () => {};
  private time = 0;
  private rest = 0;
  private spent = false;

  /** `wish`: the key is down. A short tap still gives a whole note. */
  update(dt: number, wish: boolean): void {
    this.rest -= dt;
    if (!wish) this.spent = false;
    if (this.active) {
      this.time += dt;
      if ((wish || this.time < 0.8) && this.time < H.longest) return;
      this.active = false;
      this.rest = H.rest;
      this.spent = wish; // out of breath: the key has to be pressed again
      this.onEnd();
    } else if (wish && !this.spent && this.rest <= 0) {
      this.active = true;
      this.time = 0;
      this.onBegin();
    }
  }
}
