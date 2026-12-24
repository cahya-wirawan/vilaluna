import { DataUtils } from 'three/webgpu';
import { CONFIG } from '../config.ts';

const N = CONFIG.forest.fieldSize, M = CONFIG.world.map;

/** The same map of the land that the shaders read (field.bin), for code that runs on the CPU. */
export class Land {
  private readonly heights = new Float32Array(N * N);
  private readonly growth = new Float32Array(N * N);

  constructor(field: ArrayBuffer) {
    const half = new Uint16Array(field);
    for (let i = 0; i < N * N; i++) {
      this.heights[i] = DataUtils.fromHalfFloat(half[i * 4]);
      this.growth[i] = DataUtils.fromHalfFloat(half[i * 4 + 1]);
    }
  }

  private read(from: Float32Array, x: number, z: number): number {
    const u = Math.min(N - 1.001, Math.max(0, ((x - M.x) / (M.half * 2) + 0.5) * N - 0.5)), v = Math.min(N - 1.001, Math.max(0, ((z - M.z) / (M.half * 2) + 0.5) * N - 0.5));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * N + i;
    return (from[o] * (1 - a) + from[o + 1] * a) * (1 - b) + (from[o + N] * (1 - a) + from[o + N + 1] * a) * b;
  }

  /** Height of the ground. */
  height(x: number, z: number): number {
    return this.read(this.heights, x, z);
  }

  /** 0 bare, 1 lush. */
  fertility(x: number, z: number): number {
    return this.read(this.growth, x, z);
  }
}
