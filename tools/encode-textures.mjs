// Packs each layer into two KTX2 files:
//   <layer>_ah.ktx2   RGB = albedo (sRGB), A = height          ETC1S
//   <layer>_nra.ktx2  R,G = normal XY, B = roughness, A = AO   UASTC + RDO + Zstd
// The relief is smaller than the colours. These scans are so finely grained that UASTC can save nothing in them, and from the height
// of a walker's eyes nobody sees the difference: 1536 instead of 2048 saves 14 MB of 31.
// The game joins the layers into two texture arrays, so the whole ground costs two bindings.
import { mkdir, writeFile } from 'node:fs/promises';
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import sharp from 'sharp';
import { encodeToKTX2 } from 'ktx2-encoder';
import { layers } from './textures.config.mjs';

const SRC = new URL('../assets-src/', import.meta.url).pathname;
const OUT = new URL('../public/assets/textures/', import.meta.url).pathname;
const SIZE = 2048, RELIEF = 1536;
await mkdir(OUT, { recursive: true });

const raw = async (file, channels) => {
  let img = sharp(SRC + file).resize(SIZE, SIZE, { fit: 'fill' });
  img = channels === 1 ? img.greyscale().toColourspace('b-w') : img.removeAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== channels) throw new Error(`${file}: expected ${channels} channels, got ${info.channels}`);
  return data;
};

const pack = (fn) => {
  const out = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) fn(out, i * 4, i);
  return out;
};

// Stretch heights to the full 0..255 range so height blending behaves the same for every scan.
const normaliseHeight = (h) => {
  const hist = new Uint32Array(256);
  for (const v of h) hist[v]++;
  const cut = h.length * 0.005;
  let lo = 0, hi = 255, acc = 0;
  while ((acc += hist[lo]) < cut) lo++;
  acc = 0;
  while ((acc += hist[hi]) < cut) hi--;
  const s = 255 / Math.max(1, hi - lo);
  return h.map((v) => Math.max(0, Math.min(255, (v - lo) * s)));
};

/** All four channels at another size, each for itself: none of them is a transparency that the others have to be weighted with. */
const resized = async (pixels, size) => {
  const out = new Uint8Array(size * size * 4);
  for (let c = 0; c < 4; c++) {
    const one = Buffer.alloc(SIZE * SIZE);
    for (let p = 0; p < one.length; p++) one[p] = pixels[p * 4 + c];
    const small = await sharp(one, { raw: { width: SIZE, height: SIZE, channels: 1 } }).resize(size, size, { kernel: 'lanczos3' }).toColourspace('b-w').raw().toBuffer();
    for (let p = 0; p < small.length; p++) out[p * 4 + c] = small[p];
  }
  return out;
};

/** Packs the levels of a KTX2 file again, as tightly as Zstandard can. The encoder only does it quickly. The picture stays the same, bit by bit. */
const tightened = (file) => {
  const b = Buffer.from(file), count = b.readUInt32LE(40), entry = (i) => 80 + i * 24, long = (at) => Number(b.readBigUInt64LE(at));
  const levels = Array.from({ length: count }, (_, i) => zstdCompressSync(zstdDecompressSync(b.subarray(long(entry(i)), long(entry(i)) + long(entry(i) + 8))), { params: { [constants.ZSTD_c_compressionLevel]: 22, [constants.ZSTD_c_windowLog]: 22 } }));
  // The smallest level comes first in the file.
  let at = Math.min(...levels.map((_, i) => long(entry(i))));
  const parts = [Buffer.from(b.subarray(0, at))];
  for (let i = count - 1; i >= 0; i--) {
    parts[0].writeBigUInt64LE(BigInt(at), entry(i));
    parts[0].writeBigUInt64LE(BigInt(levels[i].length), entry(i) + 8);
    parts.push(levels[i]);
    at += levels[i].length;
  }
  return Buffer.concat(parts);
};

const encode = async (name, pixels, size, options) => {
  const data = await encodeToKTX2(pixels, {
    imageDecoder: async () => ({ data: pixels, width: size, height: size }),
    generateMipmap: true, isKTX2File: true, ...options,
  }), file = options.needSupercompression ? tightened(data) : data;
  await writeFile(OUT + name, file);
  console.log(`${name}  ${(file.length / 1e6).toFixed(2)} MB`);
};

// `npm run assets:encode -- bark` encodes only the named layers.
const only = process.argv.slice(2);
for (const { key } of layers.filter((l) => only.length === 0 || only.includes(l.key))) {
  const [albedo, normal, arm, height] = await Promise.all([
    raw(`${key}_albedo.jpg`, 3), raw(`${key}_normal.jpg`, 3), raw(`${key}_arm.jpg`, 3), raw(`${key}_height.jpg`, 1),
  ]);
  const h = normaliseHeight(height);
  await encode(`${key}_ah.ktx2`, pack((o, i, p) => {
    o[i] = albedo[p * 3]; o[i + 1] = albedo[p * 3 + 1]; o[i + 2] = albedo[p * 3 + 2]; o[i + 3] = h[p];
  }), SIZE, { isUASTC: false, qualityLevel: 230, compressionLevel: 2, isPerceptual: true, isSetKTX2SRGBTransferFunc: true });
  await encode(`${key}_nra.ktx2`, await resized(pack((o, i, p) => {
    o[i] = normal[p * 3]; o[i + 1] = normal[p * 3 + 1]; o[i + 2] = arm[p * 3 + 1]; o[i + 3] = arm[p * 3];
  }), RELIEF), RELIEF, {
    isUASTC: true, uastcLDRQualityLevel: 1, enableRDO: true, rdoQualityLevel: 1.5, needSupercompression: true,
    isPerceptual: false, isSetKTX2SRGBTransferFunc: false,
  });
}
