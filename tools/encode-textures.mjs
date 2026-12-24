// Packs each layer into two KTX2 files:
//   <layer>_ah.ktx2   RGB = albedo (sRGB), A = height          ETC1S
//   <layer>_nra.ktx2  R,G = normal XY, B = roughness, A = AO   UASTC + RDO + Zstd
// The game joins the layers into two texture arrays, so the whole ground costs two bindings.
import { mkdir, stat, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { encodeToKTX2 } from 'ktx2-encoder';
import { layers } from './textures.config.mjs';

const SRC = new URL('../assets-src/', import.meta.url).pathname;
const OUT = new URL('../public/assets/textures/', import.meta.url).pathname;
const SIZE = 2048;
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

const encode = async (name, pixels, options) => {
  const data = await encodeToKTX2(pixels, {
    imageDecoder: async () => ({ data: pixels, width: SIZE, height: SIZE }),
    generateMipmap: true, isKTX2File: true, ...options,
  });
  await writeFile(OUT + name, data);
  console.log(`${name}  ${((await stat(OUT + name)).size / 1e6).toFixed(2)} MB`);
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
  }), { isUASTC: false, qualityLevel: 230, compressionLevel: 2, isPerceptual: true, isSetKTX2SRGBTransferFunc: true });
  await encode(`${key}_nra.ktx2`, pack((o, i, p) => {
    o[i] = normal[p * 3]; o[i + 1] = normal[p * 3 + 1]; o[i + 2] = arm[p * 3 + 1]; o[i + 3] = arm[p * 3];
  }), {
    isUASTC: true, uastcLDRQualityLevel: 1, enableRDO: true, rdoQualityLevel: 1.5, needSupercompression: true,
    isPerceptual: false, isSetKTX2SRGBTransferFunc: false,
  });
}
