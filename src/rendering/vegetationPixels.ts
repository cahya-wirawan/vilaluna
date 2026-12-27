// Original botanical surface maps. Pure CPU code, shared by the game and asset tests.
// Channels: R relative reflectance, G dry roughness, B transverse relief slope, A ambient occlusion.
// No baked lighting or green colour: the game's regional palette remains in charge.
export type VegetationKind = 'fan' | 'grass' | 'meadow';
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const bell = (x: number, width: number) => Math.exp(-((x / width) ** 2));
const ridge = (x: number, width: number) => bell(x - Math.round(x), width);
const hash = (x: number, y: number, seed: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
function noise(x: number, y: number, seed: number): number {
  const a = Math.floor(x), b = Math.floor(y), u = smooth(x - a), v = smooth(y - b);
  const l = hash(a, b, seed) * (1 - u) + hash(a + 1, b, seed) * u;
  const r = hash(a, b + 1, seed) * (1 - u) + hash(a + 1, b + 1, seed) * u;
  return l * (1 - v) + r * v;
}
const sample = (kind: VegetationKind, x: number, y: number) => {
  const broad = noise(x * 7, y * 8, 41), cells = noise(x * 62, y * 77, 19), wax = noise(x * 23, y * 31, 87);
  let veins: number, tiny: number, wear: number;
  if (kind === 'fan') {
    // Palmate veins diverge from the attachment, with faint branching veinlets between them.
    const dx = x * 2 - 1, dy = Math.max(0.045, y - 0.16);
    const a = Math.atan2(dx, dy), r = Math.hypot(dx, dy), phase = a * 4.7 + 0.035 * Math.sin(r * 19);
    const start = smooth((y - 0.13) / 0.12);
    veins = ridge(phase, 0.067) * start;
    tiny = ridge(phase * 2 + r * 9 + Math.sin(a * 12) * 0.13, 0.09) * start * (1 - veins);
    wear = smooth((r - 0.67) / 0.31) * (0.25 + 0.75 * broad);
  } else if (kind === 'grass') {
    // Parallel fibres, a pale keel, and restrained dry tips.
    const bend = 0.007 * Math.sin(y * 11) + (broad - 0.5) * 0.009;
    veins = Math.max(bell(x - 0.5, 0.035), ridge((x + bend) * 10, 0.11) * 0.56);
    tiny = noise(x * 92, y * 9, 15);
    wear = smooth((y - 0.72) / 0.28) * (0.3 + broad * 0.7);
  } else {
    // Pinnate leaflets and soft petal fibres, all within the original geometry silhouettes.
    const dx = Math.abs(x - 0.5), curve = y * 7.5 - dx * (8.5 - y * 3);
    veins = Math.max(bell(dx, 0.023), ridge(curve, 0.075) * smooth(dx / 0.12) * 0.76);
    tiny = ridge(curve * 1.7 + dx * 19, 0.10) * 0.55;
    wear = smooth((y - 0.77) / 0.23) * broad;
  }
  const height = 0.35 + veins * 0.22 + tiny * 0.07 + (cells - 0.5) * 0.06;
  return { height, reflectance: clamp(0.50 + (broad - 0.5) * 0.29 + (cells - 0.5) * 0.10 + veins * 0.23 + tiny * 0.06 - wear * 0.10),
    roughness: clamp(0.52 + (wax - 0.5) * 0.22 + wear * 0.23 - veins * 0.08),
    ao: clamp(0.91 - tiny * 0.06 - (1 - cells) * 0.06 + veins * 0.03) };
};
export function vegetationPixels(kind: VegetationKind, size: number): Uint8Array {
  if (!Number.isInteger(size) || size < 16 || size > 512 || (size & (size - 1)) !== 0) throw new RangeError('vegetation texture size must be a power of two from 16 to 512');
  const pixels = new Uint8Array(size * size * 4), byte = (x: number) => Math.round(clamp(x) * 255);
  const du = 1 / size;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + 0.5) * du, y = (j + 0.5) * du, s = sample(kind, x, y);
    const slope = (sample(kind, clamp(x + du), y).height - sample(kind, clamp(x - du), y).height) * 2.2;
    const p = (j * size + i) * 4;
    pixels[p] = byte(s.reflectance); pixels[p + 1] = byte(s.roughness); pixels[p + 2] = byte(0.5 + slope); pixels[p + 3] = byte(s.ao);
  }
  return pixels;
}
