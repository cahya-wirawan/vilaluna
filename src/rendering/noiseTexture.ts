import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three/webgpu';

/**
 * One small tiling texture used for all large-scale variation: terrain colour, clouds, planet bands.
 * R soft billows, G finer billows, B ridges, A fine grain.
 */
export const createNoiseTexture = (size = 256): DataTexture => {
  const lattice = (seed: number) => {
    const g = new Float32Array(64 * 64 * 2);
    let s = seed >>> 0;
    for (let i = 0; i < g.length; i += 2) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const a = (s / 4294967296) * Math.PI * 2;
      g[i] = Math.cos(a);
      g[i + 1] = Math.sin(a);
    }
    return g;
  };
  const tiled = (g: Float32Array, x: number, y: number, period: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
    const d = (i: number, j: number) => {
      const o = (((yi + j) % period) * 64 + ((xi + i) % period)) * 2;
      return g[o] * (xf - i) + g[o + 1] * (yf - j);
    };
    const u = f(xf), a = d(0, 0) + (d(1, 0) - d(0, 0)) * u, b = d(0, 1) + (d(1, 1) - d(0, 1)) * u;
    return (a + (b - a) * f(yf)) * 1.4;
  };
  const seeds = [11, 23, 37, 51].map(lattice);
  const fbm = (n: number, x: number, y: number, base: number, octaves: number, ridged = false) => {
    let sum = 0, amp = 0.5, p = base;
    for (let o = 0; o < octaves; o++) {
      const v = tiled(seeds[(n + o) % 4], (x / size) * p, (y / size) * p, p);
      sum += amp * (ridged ? 1 - 2 * Math.abs(v) : v);
      amp *= 0.5;
      p *= 2;
    }
    return sum;
  };
  const data = new Uint8Array(size * size * 4);
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    data[i] = byte(fbm(0, x, y, 4, 4) * 1.35);
    data[i + 1] = byte(fbm(1, x, y, 8, 3) * 1.35);
    data[i + 2] = byte(fbm(2, x, y, 6, 3, true));
    data[i + 3] = byte(fbm(3, x, y, 32, 2) * 1.35);
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};
