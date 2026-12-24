import { CONFIG } from '../config.ts';

const S = CONFIG.stillness;

/**
 * Sitting down anywhere and letting the place settle around you. `depth` grows while you sit; the
 * interface, the picture, the sound and the animals all follow it.
 */
export class Stillness {
  sitting = false;
  /** 0 standing, 1 seated: eased over the time it takes to sit down. */
  lowered = 0;
  /** 0 just arrived, 1 completely still. */
  depth = 0;
  onChange: (sitting: boolean) => void = () => {};
  private progress = 0;

  toggle(): void {
    this.set(!this.sitting);
  }

  set(sitting: boolean): void {
    if (sitting === this.sitting) return;
    this.sitting = sitting;
    this.onChange(sitting);
  }

  /** Up again at once, as if they had never sat. */
  rest(): void {
    this.set(false);
    this.progress = this.lowered = this.depth = 0;
  }

  update(dt: number): void {
    this.progress = Math.min(1, Math.max(0, this.progress + (this.sitting ? dt : -dt * 1.3) / S.sitSeconds));
    this.lowered = this.progress * this.progress * (3 - 2 * this.progress);
    this.depth = this.sitting ? Math.min(1, this.depth + dt / S.settleSeconds) : Math.max(0, this.depth - dt / S.wakeSeconds);
  }

  /** `depth`, easing in and out. */
  get value(): number {
    return this.depth * this.depth * (3 - 2 * this.depth);
  }
}
