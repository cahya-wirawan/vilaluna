import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three/webgpu';

/**
 * A tiling texture for everything that moves on water.
 * RG slope of small waves, B web of light for caustics, A bubbles for foam.
 */
export const createWaterTexture = (size = 256): DataTexture => {
  let s = 90210;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Sums of sines with whole periods tile perfectly, and their slopes are exact.
  const waves = Array.from({ length: 34 }, () => {
    const k = 2 + rnd() ** 1.6 * 15, a = rnd() * Math.PI * 2, x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k), l = Math.hypot(x, y) || 1;
    return { x, y, p: rnd() * Math.PI * 2, a: 1 / l ** 1.15 };
  });
  const cells = (n: number, seed: number) => {
    s = seed;
    const p = Array.from({ length: n * n }, () => [rnd(), rnd()]);
    return (u: number, v: number): [number, number] => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y);
      let a = 9, b = 9;
      for (let k = -1; k <= 1; k++) for (let h = -1; h <= 1; h++) {
        const q = p[((j + k + n) % n) * n + ((i + h + n) % n)], d = Math.hypot(i + h + q[0] - x, j + k + q[1] - y);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      return [a, b];
    };
  };
  const web = cells(7, 77), web2 = cells(11, 78), foam = cells(15, 79), foam2 = cells(31, 80);
  const data = new Uint8Array(size * size * 4), slope = new Float32Array(size * size * 2), cos = Array.from({ length: size }, (_, i) => Math.cos((i / size) * Math.PI * 2)), sin = Array.from({ length: size }, (_, i) => Math.sin((i / size) * Math.PI * 2));
  let peak = 0;
  for (const w of waves) {
    const cp = Math.cos(w.p) * w.a, sp = Math.sin(w.p) * w.a;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (((w.x * x + w.y * y) % size) + size) % size, c = cos[i] * cp - sin[i] * sp, o = (y * size + x) * 2;
      slope[o] += c * w.x;
      slope[o + 1] += c * w.y;
    }
  }
  for (const v of slope) peak = Math.max(peak, Math.abs(v));
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = y * size + x, u = x / size, v = y / size;
    const bend = 0.018 * sin[(x * 3 + y * 2) % size], bend2 = 0.018 * cos[(y * 3 + x) % size];
    const [a, b] = web((u + bend + 1) % 1, (v + bend2 + 1) % 1), [c, d] = web2((u + bend2 + 1) % 1, (v + bend + 1) % 1), [e] = foam(u, v), [f] = foam2(u, v);
    data[o * 4] = byte((slope[o * 2] / peak) * 0.5 + 0.5);
    data[o * 4 + 1] = byte((slope[o * 2 + 1] / peak) * 0.5 + 0.5);
    data[o * 4 + 2] = byte(0.72 * Math.max(0, 1 - (b - a) * 2.3) ** 2.4 + 0.28 * Math.max(0, 1 - (d - c) * 2.3) ** 2.4);
    data[o * 4 + 3] = byte(0.62 * Math.max(0, 1 - e * 1.25) + 0.38 * Math.max(0, 1 - f * 1.2));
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
