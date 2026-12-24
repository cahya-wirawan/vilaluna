import { CONFIG } from '../config.ts';
import type { StatsSample } from './stats.ts';
import { quality } from './quality.ts';

/** Keeps the pixel count within the preset's budget, and lowers it further when frames run late. */
export class DynamicResolution {
  scale = 1;
  enabled = CONFIG.dynamicResolution.enabled;
  private sinceChange = 0;
  private calm = 0;
  private patience = CONFIG.dynamicResolution.retrySeconds;
  private rising = false;

  pixelRatio(width: number, height: number): number {
    const budget = Math.sqrt(quality.maxPixels / Math.max(1, width * height));
    return Math.min(window.devicePixelRatio || 1, budget) * this.scale;
  }

  /** Returns true when the scale changed. */
  update(sample: StatsSample, seconds: number): boolean {
    const D = CONFIG.dynamicResolution, budgetMs = 1000 / D.targetFps;
    this.sinceChange += seconds;
    if (!this.enabled || this.sinceChange < D.cooldown || sample.fps === 0) return false;
    // Late frames only count when the GPU is the cause. Fewer pixels can't fix a busy CPU.
    const late = sample.fps < D.targetFps * 0.93 && (sample.gpuMs === null || sample.gpuMs > budgetMs * 0.6);
    this.calm = sample.fps > D.targetFps * 0.98 ? this.calm + seconds : 0;
    // A GPU with little to do slows its clock, so its times look longer than they need to be. When they
    // leave clear room, sharpen soon. Otherwise just try it now and then, and less often after each failure.
    const room = sample.gpuMs !== null && sample.gpuMs < budgetMs * 0.55;
    let next = this.scale;
    if (late) next = Math.max(D.minScale, this.scale - D.step);
    else if (this.calm > (room ? 3 : this.patience)) next = Math.min(1, this.scale + D.step);
    if (Math.abs(next - this.scale) < 1e-3) return false;
    if (late && this.rising) this.patience = Math.min(160, this.patience * 2);
    else if (!late && this.rising) this.patience = D.retrySeconds; // the last step up held
    this.rising = !late;
    this.scale = next;
    this.sinceChange = 0;
    this.calm = 0;
    return true;
  }
}
