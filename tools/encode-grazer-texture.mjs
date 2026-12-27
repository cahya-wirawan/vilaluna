// Rebuild the original grazer skin without downloading anything.
import { writeFile, mkdir } from 'node:fs/promises';
import { encodeToKTX2 } from 'ktx2-encoder';
import { makeSkin, SIZE } from './grazer-texture.mjs';

const out = new URL('../public/assets/textures/', import.meta.url);
await mkdir(out, { recursive: true });
const { ah, nra } = makeSkin();
for (const [suffix, pixels, options] of [
  ['ah', ah, { isUASTC: false, qualityLevel: 230, compressionLevel: 2, isPerceptual: true, isSetKTX2SRGBTransferFunc: true }],
  ['nra', nra, { isUASTC: true, uastcLDRQualityLevel: 1, enableRDO: true, rdoQualityLevel: 1.5, needSupercompression: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false }],
]) {
  const data = await encodeToKTX2(pixels, {
    imageDecoder: async () => ({ data: pixels, width: SIZE, height: SIZE }),
    generateMipmap: true, isKTX2File: true, ...options,
  });
  const name = 'grazer_skin_' + suffix + '.ktx2';
  await writeFile(new URL(name, out), data);
  console.log(name + ' ' + (data.length / 1e6).toFixed(2) + ' MB');
}
