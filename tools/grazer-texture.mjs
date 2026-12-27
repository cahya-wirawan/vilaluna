// Original, tileable reptilian hide. The shader supplies the animal's colour,
// freckles, moss, eye and voice effects; this material supplies only fine relief.
// 1024 pixels on 85 cm of animal: finer than the ground, and as fine as a screen shows from an arm's length.
export const SIZE = 1024;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const wrap = (i, n) => ((i % n) + n) % n;
const byte = (x) => Math.round(clamp(x) * 255);

// Integer hashing and periodic value noise: no random state or external files.
const hash = (x, y, seed) => {
  let h = Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca77) ^ Math.imul(seed, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (u, v, n, seed) => {
  const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y);
  const a = smooth(0, 1, x - ix), b = smooth(0, 1, y - iy);
  const at = (i, j) => hash(wrap(i, n), wrap(j, n), seed);
  return mix(mix(at(ix, iy), at(ix + 1, iy), a), mix(at(ix, iy + 1), at(ix + 1, iy + 1), a), b);
};
const cells = 52;
const centres = Array.from({ length: cells * cells }, (_, i) => {
  const x = i % cells, y = Math.floor(i / cells);
  return [0.12 + 0.76 * hash(x, y, 4), 0.12 + 0.76 * hash(x, y, 5), hash(x, y, 6)];
});

// A warped periodic cellular field creates non-uniform rounded pebbles,
// with both fine grain and low, soft creases rather than angular stone cracks.
export function skinAt(u, v) {
  u -= Math.floor(u); v -= Math.floor(v);
  const x = u * cells + (noise(u, v, 13, 1) - 0.5) * 1.8;
  const y = v * cells + (noise(u, v, 13, 2) - 0.5) * 1.8;
  const ix = Math.floor(x), iy = Math.floor(y);
  let nearest = Infinity, next = Infinity, tone = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const cx = ix + dx, cy = iy + dy;
    const c = centres[wrap(cy, cells) * cells + wrap(cx, cells)];
    const d = (cx + c[0] - x) ** 2 + (cy + c[1] - y) ** 2;
    if (d < nearest) { next = nearest; nearest = d; tone = c[2]; }
    else if (d < next) next = d;
  }
  const boundary = Math.sqrt(next) - Math.sqrt(nearest);
  const dome = smooth(0.01, 0.30, boundary);
  const fine = noise(u, v, 360, 9);
  const grain = noise(u, v, 720, 10);
  const broad = noise(u, v, 8, 11);
  const ridges = noise(u, v, 102, 12);
  const wrinkle = smooth(0.02, 0.14, Math.abs(ridges - 0.5));
  const height = clamp(0.22 + 0.54 * dome + 0.09 * fine + 0.035 * grain + 0.055 * wrinkle + 0.035 * broad);
  // Neutral, warm albedo (no directional lighting); runtime tint remains authoritative.
  const albedo = clamp(0.53 + 0.17 * dome + 0.065 * (tone - 0.5) * dome + 0.07 * (broad - 0.5) + 0.035 * (fine - 0.5));
  return { height, albedo, roughness: clamp(0.78 - 0.20 * dome + 0.09 * fine), ao: 0.76 + 0.24 * dome };
}

/** The skin at twice the size, each four pixels made one: the finest grain is smaller than a pixel and would only be noise. */
export function makeSkin(size = SIZE) {
  const large = paint(size * 2), row = size * 8;
  const halve = (from) => Uint8Array.from({ length: size * size * 4 }, (_, i) => {
    const at = (i >> 2) % size * 8 + Math.floor((i >> 2) / size) * 2 * row + (i & 3);
    return (from[at] + from[at + 4] + from[at + row] + from[at + row + 4] + 2) >> 2;
  });
  return { ah: halve(large.ah), nra: halve(large.nra) };
}

function paint(size) {
  const heights = new Float32Array(size * size);
  const ah = new Uint8Array(size * size * 4), nra = new Uint8Array(ah.length);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = y * size + x, i = p * 4;
    const s = skinAt((x + 0.5) / size, (y + 0.5) / size);
    heights[p] = s.height;
    ah[i] = byte(s.albedo * 1.02); ah[i + 1] = byte(s.albedo); ah[i + 2] = byte(s.albedo * 0.97);
    ah[i + 3] = byte(s.height);
    nra[i + 2] = byte(s.roughness); nra[i + 3] = byte(s.ao);
  }
  const at = (x, y) => heights[wrap(y, size) * size + wrap(x, size)];
  const strength = size / 256;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength; // OpenGL normal, image rows go down
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    nra[i] = byte(0.5 + 0.5 * dx / l); nra[i + 1] = byte(0.5 + 0.5 * dy / l);
  }
  return { ah, nra };
}
