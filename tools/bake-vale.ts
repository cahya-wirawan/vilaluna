// The edge of the Windmoor: node tools/bake-vale.ts
//
//  clouds  a sheet over the valley of clouds, finer close to the edge. `_DEPTH` is how far the ground lies below it, in metres: it thins
//          out where land comes up through it.
//  pipes   the hollow rocks at the edge with two LODs, each around its own foot. `_HOLLOW`: how much a corner belongs to the inside of a
//          hollow (x), how high up it is (y), and which rock it belongs to (z).
import { stat } from 'node:fs/promises';
import { Accessor, Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import { CONFIG } from '../src/config.ts';
import { fbm2, noise3 } from '../src/world/noise.ts';
import { hollowsOf, limbsOf } from '../src/world/pipePlan.ts';
import { baseHeight, clamp, smooth, valeDistance } from '../src/world/terrainShape.ts';
import { computeNormals, simplify, surfaceNets, type Mesh } from './meshing.ts';

const OUT = new URL('../public/assets/', import.meta.url).pathname, W = CONFIG.world, V = W.vale;
await MeshoptEncoder.ready;
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('vale'), log: string[] = [];
const acc = (type: string, array: Float32Array | Uint8Array | Uint16Array | Uint32Array, normalized = false) => doc.createAccessor().setType(type as never).setArray(array as never).setNormalized(normalized).setBuffer(buffer);
const indexOf = (index: Uint32Array, count: number) => acc(Accessor.Type.SCALAR, count < 65535 ? new Uint16Array(index) : index);

{
  // Rings around a place on the edge, each a little wider than the last one.
  const cx = 170, cz = 13, AROUND = 120, RINGS = 62, NEAR = 3, FAR = 470, SIDE = 1.9, at: [number, number, number][] = [], index: number[] = [];
  const towers = W.spires.filter((s) => s.canyon && s.x > 200);
  for (let r = 0; r <= RINGS; r++) for (let k = 0; k <= AROUND; k++) {
    const d = NEAR * (FAR / NEAR) ** (r / RINGS), a = (k / AROUND) * 2 * SIDE - SIDE, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    // The towers stand in the clouds, which pile up against them.
    const depth = towers.some((s) => Math.hypot(s.x - x, s.z - z) < s.r * 2.4) ? 20 : valeDistance(x, z) < -6 ? -20 : V.clouds - baseHeight(x, z);
    at.push([x, z, clamp(depth, -20, 20)]);
  }
  for (let r = 1; r <= RINGS; r++) for (let k = 1; k <= AROUND; k++) {
    const e = r * (AROUND + 1) + k, f = e - AROUND - 1;
    for (const t of [[f - 1, e, e - 1], [f - 1, f, e]]) if (t.some((i) => at[i][2] > -2.5)) index.push(...t);
  }
  const used = new Map<number, number>(), order = index.map((i) => { if (!used.has(i)) used.set(i, used.size); return used.get(i)!; }), position = new Float32Array(used.size * 3), depth = new Float32Array(used.size);
  // Each triangle has to look up.
  for (const [from, to] of used) { position.set([at[from][0], V.clouds, at[from][1]], to * 3); depth[to] = at[from][2]; }
  const [a, b, c] = order.map((i) => [position[i * 3], position[i * 3 + 2]]);
  if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0) for (let i = 0; i < order.length; i += 3) [order[i + 1], order[i + 2]] = [order[i + 2], order[i + 1]];
  const prim = doc.createPrimitive().setAttribute('POSITION', acc(Accessor.Type.VEC3, position)).setAttribute('_DEPTH', acc(Accessor.Type.SCALAR, depth)).setIndices(indexOf(new Uint32Array(order), used.size));
  scene.addChild(doc.createNode('clouds').setMesh(doc.createMesh('clouds').addPrimitive(prim)));
  log.push(`clouds: ${order.length / 3} triangles`);
}

CONFIG.pipes.rocks.forEach((rock, i) => {
  const limbs = limbsOf(i), hollows = hollowsOf(i), C = 0.062, X = rock.wide + rock.thick * 2 + Math.abs(rock.lean) + 0.3, Y0 = -0.5, Y1 = rock.high + 0.5, Z = rock.thick * 1.9 + rock.wide * 0.9 + 0.25;
  const nx = Math.ceil((2 * X) / C), ny = Math.ceil((Y1 - Y0) / C), nz = Math.ceil((2 * Z) / C), d = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let m = 0; m < nx; m++) {
    const x = -X + m * C, y = Y0 + j * C, z = -Z + k * C;
    let best = 9;
    for (const { a, b, ra, rb } of limbs) {
      const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], t = clamp(((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / (ex * ex + ey * ey + ez * ez), 0, 1);
      // Flatter than it is wide, as the wind leaves a wall of rock.
      const q = Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t, (z - a[2] - ez * t) * 1.22) - (ra + (rb - ra) * t), h = clamp(0.5 + (0.5 * (best - q)) / 0.13, 0, 1);
      best = best * (1 - h) + q * h - 0.13 * h * (1 - h);
    }
    if (best < 0.5) {
      // Hard and soft beds lie on top of each other, a little tilted, and sand has worn the soft ones.
      const bed = y * 5.1 + x * 0.55 + 0.9 * noise3(x * 0.8, y * 0.5, z * 0.8, 700 + i), ledge = Math.abs(((bed % 1) + 1) % 1 - 0.5) * 2;
      best += 0.045 * smooth(0.25, 0.8, ledge) * (0.6 + 0.8 * fbm2(x * 0.9 + i * 7, y * 1.7, 2, 720)) + 0.07 * noise3(x * 1.5, y * 1.9, z * 1.5, 710 + i) + 0.028 * noise3(x * 4.6, y * 7.5, z * 4.6, 730 + i);
    }
    d[(k * ny + j) * nx + m] = clamp(best, -1, 1);
  }
  const raw = surfaceNets({ x0: -X, y0: Y0, z0: -Z, c: C, nx, ny, nz, d }), normal = computeNormals(raw.position, raw.index), masks = new Uint8Array((raw.position.length / 3) * 4);
  for (let q = 0; q < masks.length / 4; q++) {
    const [x, y, z] = raw.position.subarray(q * 3, q * 3 + 3), nx0 = normal[q * 3], up = normal[q * 3 + 1];
    let inside = 0;
    for (const h of hollows) { const dx = x - h.at[0], dy = (y - h.at[1]) * (h.wide / h.tall), far = Math.hypot(dx, dy) || 1, facing = -(nx0 * dx + up * dy) / far; inside = Math.max(inside, smooth(0.1, 0.75, facing) * smooth(h.wide * 1.7, h.wide * 0.9, far) * smooth(0.7, 0.25, Math.abs(z))); }
    masks.set([255 * clamp(0.55 + 0.3 * up + 0.12 * y - 0.25 * inside, 0.15, 1), 255 * inside, 255 * clamp(y / rock.high, 0, 1), 255], q * 4);
  }
  const l0 = simplify({ ...raw, normal, masks }, 1, 0.3, false), l1 = simplify(l0, 1, 0.22, false);
  [l0, l1].forEach((m: Mesh, l) => {
    const index = m.index.slice(), [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true), position = new Float32Array(unique * 3), normals = new Float32Array(unique * 3), colour = new Uint8Array(unique * 4), hollow = new Float32Array(unique * 3);
    remap.forEach((to, from) => {
      if (to === 0xffffffff) return;
      position.set(m.position.subarray(from * 3, from * 3 + 3), to * 3); normals.set(m.normal.subarray(from * 3, from * 3 + 3), to * 3);
      colour.set([m.masks[from * 4], 0, 0, 0], to * 4); hollow.set([m.masks[from * 4 + 1] / 255, m.masks[from * 4 + 2] / 255, i], to * 3);
    });
    const prim = doc.createPrimitive().setAttribute('POSITION', acc(Accessor.Type.VEC3, position)).setAttribute('NORMAL', acc(Accessor.Type.VEC3, normals)).setAttribute('COLOR_0', acc(Accessor.Type.VEC4, colour, true)).setAttribute('_HOLLOW', acc(Accessor.Type.VEC3, hollow)).setIndices(indexOf(index, unique));
    scene.addChild(doc.createNode(`pipe${i}_lod${l}`).setMesh(doc.createMesh(`pipe${i}_lod${l}`).addPrimitive(prim)));
  });
  log.push(`pipe ${i}: ${l0.index.length / 3} / ${l1.index.length / 3} triangles`);
});
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(OUT + 'vale.glb', doc);
console.log(log.join('\n') + `\nvale.glb ${((await stat(OUT + 'vale.glb')).size / 1e3).toFixed(0)} kB`);
