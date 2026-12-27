import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { vegetationPixels, type VegetationKind } from '../src/rendering/vegetationPixels.ts';

const kinds: VegetationKind[] = ['fan', 'grass', 'meadow'];
for (const size of [128, 256]) {
  const maps = kinds.map((kind) => vegetationPixels(kind, size));
  for (const [i, pixels] of maps.entries()) {
    assert.equal(pixels.byteLength, size * size * 4);
    assert.deepEqual(pixels, vegetationPixels(kinds[i], size), 'deterministic');
    const ranges = Array.from({ length: 4 }, (_, c) => {
      let low = 255, high = 0;
      for (let j = c; j < pixels.length; j += 4) { low = Math.min(low, pixels[j]); high = Math.max(high, pixels[j]); }
      assert.ok(high - low > 5, `${kinds[i]} channel ${c} has detail`);
      return [low, high];
    });
    assert.ok(ranges[0][0] > 45 && ranges[0][1] < 250, 'bounded albedo');
    assert.ok(ranges[1][0] > 50, 'roughness stays plausible');
    assert.ok(ranges[3][0] > 170, 'no opaque baked shadows');
    console.log(`${kinds[i]} ${size}: ${JSON.stringify(ranges)}`);
  }
  assert.notDeepEqual(maps[0], maps[1]);
  assert.notDeepEqual(maps[1], maps[2]);
  // RGBA8 full mip chains of three maps, ignoring implementation overhead.
  let bytes = 0;
  for (let n = size; n >= 1; n /= 2) bytes += 3 * n * n * 4;
  assert.ok(bytes <= (size === 128 ? 256 : 1024) * 1024);
  console.log(`full mipmaps of 3 textures: ${bytes} bytes`);
}
assert.throws(() => vegetationPixels('fan', 127), RangeError);
console.log('pass: 3 distinct deterministic surface maps, varied packed channels, mip memory budgets');

// Import in isolated processes: quality selection is intentionally fixed at startup.
for (const [query, size] of [['?quality=light', 0], ['?quality=low', 128], ['?quality=medium', 128], ['?quality=high', 256], ['?quality=high&plainvegetation', 0]] as const) {
  const code = `
    import assert from 'node:assert/strict';
    import { ClampToEdgeWrapping, LinearMipmapLinearFilter, NoColorSpace } from 'three/webgpu';
    Object.defineProperty(globalThis, 'location', { value: { search: ${JSON.stringify(query)} } });
    const { vegetationTexture } = await import('./src/rendering/vegetationTextures.ts');
    for (const kind of ['fan', 'grass', 'meadow']) {
      const a = vegetationTexture(kind);
      if (${size} === 0) { assert.equal(a, undefined); continue; }
      assert.equal(a.image.width, ${size}); assert.equal(a.image.height, ${size});
      assert.equal(a.image.data.byteLength, ${size} * ${size} * 4);
      assert.equal(a, vegetationTexture(kind), 'shared singleton texture');
      assert.equal(a.wrapS, ClampToEdgeWrapping); assert.equal(a.wrapT, ClampToEdgeWrapping);
      assert.equal(a.colorSpace, NoColorSpace); assert.equal(a.minFilter, LinearMipmapLinearFilter);
      assert.equal(a.generateMipmaps, true);
    }
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  console.log(`pass: ${query} ${size ? `${size}px shared textures` : 'no extra textures'}`);
}
