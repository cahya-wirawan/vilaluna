import { GPUTimer, type WebGPURenderer } from 'three/webgpu';

export interface StatsSample {
  fps: number;
  /** Slowest 1% of frames, as FPS. */
  low: number;
  cpuMs: number;
  /** Null when the browser offers no GPU timer. */
  gpuMs: number | null;
  drawCalls: number;
  triangles: number;
}

/** Frame timing. `gpuMs` is measured by the GPU itself, so it means something even at a capped 60 FPS. */
export class Stats {
  private readonly renderer: WebGPURenderer;
  private readonly timer: GPUTimer;
  private frames: number[] = [];
  private cpu: number[] = [];
  private gpu: number[] = [];
  private last = 0;
  private started = 0;
  private count = 0;
  private timing = false;

  constructor(renderer: WebGPURenderer) {
    this.renderer = renderer;
    this.timer = new GPUTimer(renderer);
  }

  begin(now: number): void {
    if (this.last > 0) this.frames.push(now - this.last);
    this.last = now;
    this.started = performance.now();
    this.renderer.info.reset();
    // One timed frame in four keeps the cost of timing itself negligible.
    this.timing = this.count++ % 4 === 0;
    if (this.timing) this.timer.begin();
  }

  end(): void {
    this.cpu.push(performance.now() - this.started);
    if (!this.timing) return;
    this.timer.end().then((r) => { if (r && r.delta > 0) this.gpu.push(r.delta); }).catch(() => { /* device busy or lost */ });
  }

  /** Averages since the last call, then starts a new window. */
  take(): StatsSample {
    const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
    const sorted = [...this.frames].sort((a, b) => b - a);
    const worst = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.01)));
    const { drawCalls, triangles } = this.renderer.info.render;
    const out: StatsSample = {
      fps: this.frames.length ? 1000 / mean(this.frames) : 0,
      low: worst.length ? 1000 / mean(worst) : 0,
      cpuMs: mean(this.cpu),
      gpuMs: this.gpu.length ? mean(this.gpu) : null,
      drawCalls,
      triangles,
    };
    this.frames = [];
    this.cpu = [];
    this.gpu = [];
    return out;
  }
}
