// Writes a shaded top-down map of the terrain shape and measures the new regions: node tools/preview-terrain.ts out.png
import sharp from 'sharp';
import { baseHeight, boundaryOutline, heathDistance, inFen, roaming } from '../src/world/terrainShape.ts';
import { CONFIG } from '../src/config.ts';

const out = process.argv[2] ?? 'terrain-preview.png', W = CONFIG.world;
const size = 760, x0 = -140, z0 = -255, span = 360, c = span / size;
const at = (i: number) => (i / size) * span;
const H = new Float32Array((size + 1) * (size + 1));
for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) H[j * (size + 1) + i] = baseHeight(x0 + at(i), z0 + at(j));
const img = new Uint8Array(size * size * 3);
const area = { all: 0, fen: 0, wet: 0, deep: 0, heath: 0, steepHeath: 0, steepFen: 0 };
let lowest = 1e9, highest = -1e9;
for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
  const h = H[j * (size + 1) + i], x = x0 + at(i), z = z0 + at(j);
  const dx = (H[j * (size + 1) + i + 1] - h) / c, dz = (H[(j + 1) * (size + 1) + i] - h) / c;
  const l = 1 / Math.hypot(dx, 1, dz), shade = Math.max(0, (-dx * 0.7 + 0.6 - dz * 0.25) * l), slope = Math.hypot(dx, dz);
  const steep = slope > 0.96, t = Math.max(0, Math.min(1, (h + 50) / 110)), fen = inFen(x, z), wet = fen && h < W.fen.water;
  const o = ((size - 1 - j) * size + i) * 3; // -z down the canyon points to the bottom of the picture
  img[o] = shade * (steep ? 230 : 120 + 110 * t); img[o + 1] = shade * (steep ? 120 : 220 - 30 * t); img[o + 2] = shade * (steep ? 90 : 120 + 60 * t);
  if (wet) { const d = Math.min(1, (W.fen.water - h) / 1.2); img[o] = 60 - 40 * d; img[o + 1] = 150 - 70 * d; img[o + 2] = 210 - 60 * d; }
  if (roaming(x, z) <= 0) continue;
  const s = c * c;
  area.all += s;
  if (fen) { area.fen += s; if (wet) area.wet += s; if (h < W.fen.water - 0.8) area.deep += s; if (steep) area.steepFen += s; }
  if (heathDistance(x, z) < 0) { area.heath += s; if (steep) area.steepHeath += s; lowest = Math.min(lowest, h); highest = Math.max(highest, h); }
}
const px = (x: number, z: number) => [((x - x0) / span) * size, size - ((z - z0) / span) * size];
const outline = boundaryOutline();
const lines = outline.map(([ax, az, bx, bz]) => { const [a, b] = px(ax, az), [p, q] = px(bx, bz); return `M${a.toFixed(1)} ${b.toFixed(1)}L${p.toFixed(1)} ${q.toFixed(1)}`; }).join('');
const [sx, sz] = px(W.spawn.x, W.spawn.z), [hx, hz] = px(W.heroTree.x, W.heroTree.z);
let grid = '';
for (let v = -250; v <= 220; v += 50) { const [a] = px(v, 0), [, b] = px(0, v); grid += `<path d="M${a} 0V${size}M0 ${b}H${size}" stroke="#fff" stroke-opacity="0.14"/><text x="${a + 2}" y="12" fill="#fff" font-size="12">${v}</text><text x="2" y="${b - 2}" fill="#fff" font-size="12">${v}</text>`; }
const svg = `<svg width="${size}" height="${size}">${grid}<path d="${lines}" fill="none" stroke="#fff" stroke-width="2"/><circle cx="${sx}" cy="${sz}" r="7" fill="#ff0"/><circle cx="${hx}" cy="${hz}" r="9" fill="none" stroke="#0ff" stroke-width="3"/></svg>`;
await sharp(img, { raw: { width: size, height: size, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).png().toFile(out);
const m = (v: number) => `${Math.round(v)} m²`;
console.log(`open land ${m(area.all)}; fen ${m(area.fen)} (${Math.round((100 * area.wet) / area.fen)}% water, ${m(area.deep)} deeper than 0.8 m, ${m(area.steepFen)} steep); heath ${m(area.heath)} (${lowest.toFixed(1)} to ${highest.toFixed(1)} m high, ${m(area.steepHeath)} steep); ${outline.length} pieces of boundary`);
