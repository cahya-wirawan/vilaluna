// Small deterministic gradient noise, shared by the offline bake and the game.

const hash = (x: number, y: number, z: number, seed: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177) ^ Math.imul(seed, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
};

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const grad = (h: number, x: number, y: number, z: number): number => {
  switch (h & 15) {
    case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y;
    case 4: return x + z; case 5: return -x + z; case 6: return x - z; case 7: return -x - z;
    case 8: return y + z; case 9: return -y + z; case 10: return y - z; case 11: return -y - z;
    case 12: return x + y; case 13: return -x + y; case 14: return -y + z; default: return -y - z;
  }
};

/** Perlin noise, roughly -1..1. */
export const noise3 = (x: number, y: number, z: number, seed = 0): number => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = fade(xf), v = fade(yf), w = fade(zf);
  const g = (i: number, j: number, k: number) => grad(hash(xi + i, yi + j, zi + k, seed), xf - i, yf - j, zf - k);
  return mix(
    mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 1, 0), g(1, 1, 0), u), v),
    mix(mix(g(0, 0, 1), g(1, 0, 1), u), mix(g(0, 1, 1), g(1, 1, 1), u), v),
    w,
  );
};

export const noise2 = (x: number, y: number, seed = 0): number => {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = fade(xf), v = fade(yf);
  const g = (i: number, j: number) => {
    const a = (hash(xi + i, yi + j, 0, seed) / 4294967296) * Math.PI * 2;
    return Math.cos(a) * (xf - i) + Math.sin(a) * (yf - j);
  };
  return 1.4 * mix(mix(g(0, 0), g(1, 0), u), mix(g(0, 1), g(1, 1), u), v);
};

export const fbm2 = (x: number, y: number, octaves: number, seed = 0): number => {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * f, y * f, seed + i * 17);
    amp *= 0.5;
    f *= 2.03;
  }
  return sum;
};

export const hash1 = (i: number, seed = 0): number => hash(i, 11, 5, seed) / 4294967296;

/** Seeded random generator (mulberry32). */
export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
