import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeSkin, skinAt, SIZE } from './grazer-texture.mjs';

for (const [u, v] of [[0, 0], [0.012, 0.984], [0.32, 0.68], [0.999, 0.001], [-0.12, -0.51]]) {
  const a = skinAt(u, v), b = skinAt(u + 1, v - 1);
  for (const k of Object.keys(a)) {
    assert.ok(a[k] >= 0 && a[k] <= 1, k + ' range');
    assert.ok(Math.abs(a[k] - b[k]) < 1e-10, k + ' repeats exactly');
  }
}
const a = makeSkin(128), b = makeSkin(128);
assert.deepEqual(a, b, 'generation is deterministic');
for (const [name, data] of Object.entries(a)) {
  assert.equal(data.length, 128 * 128 * 4);
  for (let channel = 0; channel < 4; channel++) {
    const values = data.filter((_, i) => i % 4 === channel);
    assert.ok(Math.max(...values) - Math.min(...values) > 5, name + ' channel has detail');
  }
}
const dir = new URL('../public/assets/textures/', import.meta.url);
for (const suffix of ['ah', 'nra']) {
  const data = await readFile(new URL('grazer_skin_' + suffix + '.ktx2', dir));
  const reference = await readFile(new URL('cliff_' + suffix + '.ktx2', dir));
  assert.deepEqual(data.subarray(0, 12), reference.subarray(0, 12), 'KTX2 identifier');
  for (const offset of [12, 16, 28, 32, 36, 44]) {
    assert.equal(data.readUInt32LE(offset), reference.readUInt32LE(offset), 'compatible KTX2 header at ' + offset);
  }
  assert.equal(data.readUInt32LE(20), SIZE);
  assert.equal(data.readUInt32LE(24), SIZE);
  assert.equal(data.readUInt32LE(40), Math.log2(SIZE) + 1, 'full mip chain');
  for (let i = 0; i < data.readUInt32LE(40); i++) {
    const start = Number(data.readBigUInt64LE(80 + i * 24));
    const length = Number(data.readBigUInt64LE(88 + i * 24));
    assert.ok(length > 0 && start + length <= data.length, 'valid mip payload');
  }
}
// The first visit has to load all of this, so the skin must stay small.
const sizes = await Promise.all(['ah', 'nra'].map(async (s) => (await readFile(new URL('grazer_skin_' + s + '.ktx2', dir))).length));
assert.ok(sizes[0] + sizes[1] < 2e6, 'both files together stay below 2 MB');
console.log('pass: periodic and deterministic skin, all channels vary, small and compatible KTX2 files, full mip chains');
