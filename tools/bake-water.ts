// Fits the water to the baked ground: node tools/bake-water.ts   (run it after bake-terrain.ts and bake-islands.ts)
//
//  water.glb   one mesh for all pools and streams. Each vertex knows its depth, flow, calm and foam
//  water.json  the path of every waterfall
//  mist.bin    a map of the ground mist: height, amount, thickness, spray (half floats, packed)
import { readFile, stat, writeFile } from 'node:fs/promises';
import { Accessor, Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { CONFIG } from '../src/config.ts';
import { noise2 } from '../src/world/noise.ts';
import { clamp, CLIFFS, inFen, rampMask, smooth, terraceEdge, wallDistance, watercourse } from '../src/world/terrainShape.ts';
import type { FallRow } from '../src/world/water.ts';
import type { GardenPlan } from '../src/world/garden.ts';
import { downstream, POOL, RUNNEL, waterLevel } from './gardenShape.ts';
import { GroundMap } from './groundMap.ts';

const W = CONFIG.world, OUT = new URL('../public/assets/', import.meta.url).pathname;
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const started = Date.now();
const log = (text: string) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)}s  ${text}`);

const course = watercourse();
const C = 0.25, X0 = -116, Z0 = -216, NX = 1010, NZ = 1170;
const map = await GroundMap.read(OUT + 'terrain.glb', X0, Z0, NX, NZ, C);
const ground = (x: number, z: number) => map.sample(map.y, x, z);
const rocks = (JSON.parse(await readFile(OUT + 'rocks.json', 'utf8')) as { rocks: number[][] }).rocks;
log('ground map');

// ---------------------------------------------------------------- waterfalls

const GRAVITY = CONFIG.water.fall.gravity;
const falls: FallRow[] = course.falls.map(({ stream, lip, foot }) => {
  const s = course.streams[stream], top = s[Math.max(0, lip - 1)].y, bottom = s[Math.min(s.length - 1, foot + 1)].y;
  // The baked rock differs a little from the ideal shape, so look for the edge where the ground really drops.
  let edge = Math.max(0, lip - 6);
  for (let i = edge; i <= Math.min(s.length - 2, foot + 6); i++) if (ground(s[i].x, s[i].z) > top - 0.6) edge = i;
  for (let i = 0; i < s.length; i++) {
    if (i >= lip - 1 && i <= edge) s[i].y = Math.max(s[i].y, top - 0.02 * (i - lip + 1));
    if (i > edge && i <= foot + 1) s[i].y = bottom;
    if (i >= lip - 1 && i <= foot + 1) s[i].steep = 0;
  }
  const a = s[Math.max(0, edge - 2)], b = s[edge], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
  // Throw the sheet just far enough to clear every ledge below.
  const width = b.half * 1.5, y0 = b.y + 0.02;
  let speed = 0.9;
  for (; speed < 3.4; speed += 0.1) {
    let clear = true;
    for (let y = y0 - 0.5; y > bottom + 0.7 && clear; y -= 0.15) {
      const reach = speed * Math.sqrt((2 * (y0 - y)) / GRAVITY);
      for (const side of [-0.6, 0, 0.6]) if (ground(b.x + dx * reach - dz * width * side, b.z + dz * reach + dx * width * side) > y - 0.1) clear = false;
    }
    if (clear) break;
  }
  const time = Math.sqrt((2 * (y0 - bottom)) / GRAVITY), end = bottom;
  return { x: b.x, y: y0, z: b.z, dx, dz, speed, width, end, footX: b.x + dx * speed * time, footZ: b.z + dz * speed * time, pool: course.poolAt(b.x + dx * speed * time, b.z + dz * speed * time).inside > 0 };
}).map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v])) as unknown as FallRow);
const islands = JSON.parse(await readFile(OUT + 'islands.json', 'utf8')) as { falls: FallRow[]; garden: GardenPlan };
falls.push(...islands.falls);
for (const f of falls) log(`fall ${(f.y - f.end).toFixed(1)} m at (${f.x.toFixed(1)}, ${f.z.toFixed(1)}), speed ${f.speed}, lands at (${f.footX.toFixed(1)}, ${f.footZ.toFixed(1)})${f.pool ? ' in a pool' : ''}`);
await writeFile(OUT + 'water.json', JSON.stringify({ falls }));

// ---------------------------------------------------------------- surface mesh

{
  const M = 7; // depth, foam, calm, speed, flow x, flow z, height
  const id = new Int32Array(NX * NZ).fill(-1), position: number[] = [], data: number[] = [];
  let leak = 0, worst = 0, leaks: string[] = [];
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const x = X0 + (i + 0.5) * C, z = Z0 + (k + 0.5) * C, s = course.surface(x, z);
    if (!s || map.y[k * NX + i] < -50) continue;
    let raw = s.y - map.y[k * NX + i];
    let limit = s.calm > 0.5 ? smooth(1.07, 1.01, s.edge) : smooth(1.22, 1.08, s.edge);
    if (raw > 2.2) continue; // in the air beyond a lip
    if (falls.some((f) => { const past = (x - f.x) * f.dx + (z - f.z) * f.dz; return past > -0.1 && past < 3 && Math.abs((z - f.z) * f.dx - (x - f.x) * f.dz) < f.width + 2 && s.y > f.end + 0.4 && s.y < f.y + 0.3; })) continue;
    if (limit < 0.25 && raw > 0.05 && s.steep < 0.5) { leak++; if (raw > worst) { worst = raw; } if (leaks.length < 8 && raw > 0.15) leaks.push(`${x.toFixed(1)},${z.toFixed(1)}:${raw.toFixed(2)}`); }
    // Thin and clear where it tips over an edge, so that it melts into the falling sheet.
    for (const f of falls) {
      const past = (x - f.x) * f.dx + (z - f.z) * f.dz, across = Math.abs((z - f.z) * f.dx - (x - f.x) * f.dz);
      if (past > -1.2 && past < 3 && across < f.width + 1.5 && Math.abs(s.y - f.y) < 0.6) { limit *= smooth(-0.16, -0.6, past); raw = Math.min(raw, 0.35); }
    }
    const depth = raw > 0 ? raw * limit : Math.max(-0.4, raw);
    let foam = smooth(0.1, 0.55, s.steep) * 0.85;
    for (const f of falls) { const d = Math.hypot(x - f.footX, z - f.footZ); if (Math.abs(s.y - f.end) < 1) foam = Math.max(foam, 1.1 * Math.exp(-((d / (0.75 + f.width * 0.45)) ** 2)), 0.42 * Math.exp(-d / 1.9)); }
    for (const r of rocks) { const d = Math.hypot(x - r[0], z - r[2]); if (d < r[3] + 0.5 && r[1] + r[3] * r[4] > s.y) foam = Math.max(foam, (0.18 + 0.5 * smooth(0.3, 1, s.speed)) * smooth(r[3] + 0.42, r[3] * 0.8, d)); }
    id[k * NX + i] = position.length / 3;
    position.push(x, s.y, z);
    data.push(depth, clamp(foam, 0, 1), s.calm, s.speed, s.dx * s.speed, s.dz * s.speed, s.y);
  }
  const index: number[] = [];
  for (let k = 0; k + 1 < NZ; k++) for (let i = 0; i + 1 < NX; i++) {
    const q = [id[k * NX + i], id[k * NX + i + 1], id[(k + 1) * NX + i], id[(k + 1) * NX + i + 1]];
    if (q.some((v) => v < 0)) continue;
    const ys = q.map((v) => position[v * 3 + 1]);
    if (Math.max(...q.map((v) => data[v * M])) <= 0 || Math.max(...ys) - Math.min(...ys) > 0.5) continue;
    index.push(q[0], q[2], q[1], q[1], q[2], q[3]);
  }
  // The spring in the garden aloft, and its way to the edge.
  {
    const g = islands.garden, C = 0.125, n = Math.round((g.half * 2) / C) + 1, ids = new Int32Array(n * n).fill(-1), size = Math.sqrt(g.heights.length), f = islands.falls.find((q) => q.pool && Math.abs(q.y - g.level) < 3 && Math.hypot(q.x - g.x, q.z - g.z) < g.half)!;
    const floor = (x: number, z: number) => { const u = clamp((x - g.x + g.half) / g.cell, 0, size - 1.001), v = clamp((z - g.z + g.half) / g.cell, 0, size - 1.001), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, at = (p: number, q: number) => g.heights[(k + q) * size + i + p]; return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b; };
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const x = g.x - g.half + i * C, z = g.z - g.half + k * C, { along, aside } = downstream(x, z), off = Math.hypot(x - POOL.x, z - POOL.z) / POOL.radius, past = (x - f.x) * f.dx + (z - f.z) * f.dz;
      const run = along > 0 ? smooth(RUNNEL * 1.9, RUNNEL * 1.2, Math.abs(aside)) : 0, hold = Math.max(smooth(1.45, 1.25, off), run);
      if (hold <= 0 || past > 0.2) continue;
      const y = waterLevel(x, z), raw = y - floor(x, z), calm = smooth(1.3, 0.8, off), speed = 0.55 * (1 - calm) * run;
      ids[k * n + i] = position.length / 3;
      position.push(x, y, z);
      data.push(raw > 0 ? Math.min(raw, 0.6) * hold * smooth(0.12, -0.35, past) : Math.max(-0.4, raw), clamp(0.4 * smooth(-0.8, 0, past) + 0.03 * run * (1 - calm), 0, 1), calm, speed, f.dx * speed, f.dz * speed, y);
    }
    let count = 0;
    for (let k = 0; k + 1 < n; k++) for (let i = 0; i + 1 < n; i++) {
      const q = [ids[k * n + i], ids[k * n + i + 1], ids[(k + 1) * n + i], ids[(k + 1) * n + i + 1]];
      if (q.some((v) => v < 0) || Math.max(...q.map((v) => data[v * M])) <= 0) continue;
      index.push(q[0], q[2], q[1], q[1], q[2], q[3]);
      count += 2;
    }
    log(`spring aloft: ${count} triangles`);
  }
  log(`surface ${index.length / 3} triangles, ${leak} edge points not held by a bank (worst ${worst.toFixed(2)} m) ${leaks.join(' ')}`);
  const P = new Float32Array(position), A = new Float32Array(data);
  const [simple] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index), P, 3, A, M, [0.35, 0.25, 0.25, 0.1, 0.1, 0.1, 0.3], null, 3, 0.014, ['ErrorAbsolute']);
  const [remap, unique] = MeshoptEncoder.reorderMesh(simple, true, true);
  const pos = new Float32Array(unique * 3), water = new Float32Array(unique * 4), flow = new Float32Array(unique * 2);
  remap.forEach((to, from) => {
    if (to === 0xffffffff) return;
    pos.set(P.subarray(from * 3, from * 3 + 3), to * 3);
    water.set(A.subarray(from * M, from * M + 4), to * 4);
    flow.set(A.subarray(from * M + 4, from * M + 6), to * 2);
  });
  const doc = new Document(), buffer = doc.createBuffer(), T = Accessor.Type;
  const acc = (type: string, array: Float32Array | Uint16Array | Uint32Array) => doc.createAccessor().setType(type as never).setArray(array as never).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute('POSITION', acc(T.VEC3, pos)).setAttribute('_WATER', acc(T.VEC4, water)).setAttribute('_FLOW', acc(T.VEC2, flow))
    .setIndices(acc(T.SCALAR, unique < 65535 ? new Uint16Array(simple) : simple));
  doc.createScene('water').addChild(doc.createNode('surface').setMesh(doc.createMesh().addPrimitive(prim)));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(OUT + 'water.glb', doc);
  log(`water.glb ${simple.length / 3} triangles, ${((await stat(OUT + 'water.glb')).size / 1e3).toFixed(0)} kB`);
}

// ---------------------------------------------------------------- mist

{
  const N = CONFIG.water.mist.mapSize, M = W.map, x0 = M.x - M.half, z0 = M.z - M.half, cell = (2 * M.half) / N, wide = await GroundMap.read(OUT + 'terrain.glb', x0, z0, N, N, cell);
  const rivers = W.mistRivers.map((path) => path.flatMap(([ax, az], i) => {
    const b = path[i + 1];
    if (!b) return [];
    const n = Math.ceil(Math.hypot(b[0] - ax, b[1] - az));
    return Array.from({ length: n }, (_, k) => { const t = k / n, q = (i + t) * 1.7; return [ax + (b[0] - ax) * t + 2.4 * noise2(q, 4.1, W.seed + 320), az + (b[1] - az) * t]; });
  }));
  let base = wide.y.map((y) => Math.max(y, -40));
  // A blurred floor turns every cliff into a slope for the mist to pour down.
  const r = 1;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(N * N);
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      let s = 0;
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) s += base[clamp(k + b, 0, N - 1) * N + clamp(i + a, 0, N - 1)];
      next[k * N + i] = s / (2 * r + 1) ** 2;
    }
    base = next;
  }
  const out = new Float16Array(N * N * 4);
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (k + 0.5) * cell, o = k * N + i, fen = inFen(x, z);
    const s = course.near(x, z), pool = course.nearestPool(x, z);
    let river = 0;
    for (const line of rivers) for (const [px, pz] of line) { const d = Math.hypot(x - px, z - pz); if (d < 9) river = Math.max(river, smooth(8.5, 1.5, d)); }
    if (s) river = Math.max(river, 0.85 * smooth(6.5, 0.8, s.d));
    // Cliffs: mist thickens where it pours over an edge, and gathers below.
    let foot = 0;
    for (let t = 0; t < CLIFFS.length; t++) { const e = z - terraceEdge(t, x, z); if (e < 1) foot = Math.max(foot, (1 - rampMask(t, x, z)) * Math.exp(Math.min(0, e) / 2.6)); }
    const still = pool ? smooth(1.75, 0.8, pool.r) : 0, wall = smooth(4, -2, wallDistance(x, z)) ;
    let spray = 0;
    for (const f of falls) { const d = Math.hypot(x - f.footX, z - f.footZ); if ((f.aloft || f.y - f.end < 20) && base[o] < f.y - 2) spray = Math.max(spray, Math.exp(-((d / 2.3) ** 2))); }
    const patch = clamp(0.62 + 0.8 * noise2(x / 13, z / 17, W.seed + 330), 0.2, 1.15);
    // Over the fen it lies in thin sheets, thickest above the water.
    const low = fen ? 0.42 * smooth(0.9, -0.1, wide.y[o] - W.fen.water) * smooth(-0.35, 0.35, noise2(x / 21, z / 21, W.seed + 331)) : 0;
    out[o * 4] = pool && pool.r < 1 ? pool.pool.level : fen ? Math.max(base[o], W.fen.water) : base[o];
    out[o * 4 + 1] = Math.max(river, 0.5 * still, 0.3 * foot, low) * patch * wall;
    out[o * 4 + 2] = 0.45 + 0.4 * river + 2.1 * river * foot + 0.5 * foot;
    out[o * 4 + 3] = spray;
  }
  const packed = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(out.buffer), N * N, 8);
  await writeFile(OUT + 'mist.bin', packed);
  log(`mist.bin ${(packed.byteLength / 1e6).toFixed(2)} MB, ${(out.byteLength / 1e6).toFixed(2)} MB unpacked`);
}
