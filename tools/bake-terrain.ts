// Turns the terrain shape into game assets: node tools/bake-terrain.ts
//
//  inner   40 cm density field, meshed with surface nets, so cliffs get real ledges and overhangs.
//          Three boxes on one lattice: the terraces, the Lowfen and the Windmoor. Split into chunks with
//          three LODs. Also the collision mesh.
//  middle  1.5 m density field for the canyon walls around it.
//  far     6 m height grid for the distant canyon and mesas.
//  cave    the hidden cave, carved out of the terraces: part of the same lattice, in a file of its own.
//  deep    the water below the Lowfen, in a file of its own too. The ponds above it get holes where it opens.
//  rocks   four boulder shapes with three LODs, plus their placements.
//
// Each vertex carries four baked masks: R sky visibility, G mineral crust, B moisture, A gravel.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { Document } from '@gltf-transform/core';
import { CONFIG } from '../src/config.ts';
import { CAVE_BOX, caveDistance, cavePart } from '../src/world/caveShape.ts';
import { DEEP_BOX, deepDistance } from '../src/world/deepShape.ts';
import { fbm2, noise2, noise3, random } from '../src/world/noise.ts';
import { causewayDistance, clamp, farRimDistance, fordAt, onRamp, poolAt, rimDistance, shoreDistance, smooth, streamDistance, wallDistance } from '../src/world/terrainShape.ts';
import { createOccupancy, HeightGrid, skyVisibility, Volume } from './density.ts';
import { addMesh as packMesh, compact, computeNormals, save as pack, simplify, simplifyShape, surfaceNets, type Mesh, type Surface } from './meshing.ts';

const W = CONFIG.world;
const OUT = new URL('../public/assets/', import.meta.url).pathname;

const started = Date.now();
const log = (text: string) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)}s  ${text}`);

/** Removes small pieces of rock that ended up floating free of the canyon. */
const dropFragments = (m: Surface, minTriangles: number): Surface => {
  const parent = new Int32Array(m.position.length / 3).map((_, i) => i);
  const find = (a: number): number => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  for (let t = 0; t < m.index.length; t += 3) {
    const a = find(m.index[t]);
    parent[find(m.index[t + 1])] = a;
    parent[find(m.index[t + 2])] = a;
  }
  const size = new Int32Array(parent.length);
  for (let t = 0; t < m.index.length; t += 3) size[find(m.index[t])]++;
  const keep: number[] = [], mine: number[] = [];
  for (let t = 0; t < m.index.length; t += 3) if (size[find(m.index[t])] >= minTriangles) { keep.push(m.index[t], m.index[t + 1], m.index[t + 2]); mine.push(m.mine[t / 3]); }
  log(`removed ${(m.index.length - keep.length) / 3} floating triangles`);
  return { position: m.position, index: new Uint32Array(keep), mine: new Uint8Array(mine) };
};

/** Triangle winding must agree with "outward is up" on open ground. */
const assertUpward = (name: string, normal: Float32Array) => {
  let up = 0;
  for (let i = 1; i < normal.length; i += 3) up += Math.sign(normal[i]);
  if (up < 0) throw new Error(`${name}: triangles face inward`);
};

// ---------------------------------------------------------------- baked masks, on all cores

let inner: Volume[], middle: Volume, farGrid: HeightGrid;

const bakeMasks = async (position: Float32Array, normal: Float32Array): Promise<Uint8Array> => {
  const count = position.length / 3, jobs = Math.min(8, Math.max(1, availableParallelism() - 2)), size = Math.ceil(count / jobs);
  const out = new Uint8Array(count * 4);
  await Promise.all(Array.from({ length: jobs }, (_, j) => new Promise<void>((resolve, reject) => {
    const from = j * size, to = Math.min(count, from + size);
    const worker = new Worker(new URL('./bake-masks.worker.ts', import.meta.url), {
      workerData: { inner, middle, farGrid, position: position.slice(from * 3, to * 3), normal: normal.slice(from * 3, to * 3) },
    });
    worker.once('message', (m: Uint8Array) => { out.set(m, from * 4); resolve(); });
    worker.once('error', reject);
  })));
  return out;
};

// ---------------------------------------------------------------- mesh helpers

/** Pushes vertices into the rock, by up to `amount`, as they get deeper inside a neighbouring mesh. */
const sink = (m: Mesh, depth: (x: number, y: number, z: number) => number, from: number, to: number, amount: number): void => {
  for (let i = 0; i < m.position.length; i += 3) {
    const s = amount * smooth(from, to, depth(m.position[i], m.position[i + 1], m.position[i + 2]));
    for (let c = 0; c < 3; c++) m.position[i + c] -= m.normal[i + c] * s;
  }
};

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('vilaluna');
const material = doc.createMaterial('ground');
let totals: Record<string, number> = {};
const addMesh = (target: Document, root: typeof scene, buf: typeof buffer, mat: typeof material, name: string, m: Mesh, shapeOnly = false) => {
  packMesh(target, root, buf, mat, name, m, shapeOnly);
  const key = name.replace(/_\d+(_of\d+)?_/, '_');
  totals[key] = (totals[key] ?? 0) + m.index.length / 3;
};
const save = async (target: Document, file: string) => {
  log(`${file}  ${((await pack(target, OUT + file)) / 1e6).toFixed(2)} MB  ${JSON.stringify(totals)}`);
  totals = {};
};

// ---------------------------------------------------------------- build

type Box = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
/** The seams lie halfway between two samples of the lattice. */
const CELL = 0.4, SEAM_X = 87, SEAM_Z = -78.2;
/** All on one 0.4 m lattice, overlapping by several metres. `owns` splits the overlap at a seam. */
const INNER: { name: string; box: Box; owns: (x: number, z: number) => boolean; across: number; along: number }[] = [
  { name: 'terraces', box: [-90, -22, -84, 90, 62, 90], owns: (x, z) => x < SEAM_X && z > SEAM_Z, across: 5, along: 5 },
  { name: 'fen', box: [-116, -22, -216, 144, 42, -72], owns: (_x, z) => z < SEAM_Z, across: 7, along: 4 },
  { name: 'heath', box: [84, -22, -84, 192, 58, 84], owns: (x, z) => x > SEAM_X && z > SEAM_Z, across: 3, along: 5 },
];
/**
 * What each of them owns, and more boxes across each seam. A point well inside any of them is covered by the fine meshes. (Where only
 * one of two neighbours reaches as far as this, its overlap is not drawn. The walls around it have to begin right at the seam.)
 */
const OWNED: Box[] = [[-90, -22, SEAM_Z, SEAM_X, 62, 90], [-116, -22, -216, 144, 42, SEAM_Z], [SEAM_X, -22, SEAM_Z, 192, 58, 84]];
const COVER: Box[] = [...OWNED, [-90, -22, -110, 90, 42, -58], [64, -22, -84, 110, 58, 84], [84, -22, -110, 144, 42, -58], [64, -22, -104, 110, 42, -58]];
const covered = (x: number, y: number, z: number, floor = true): number => {
  let best = -1e9;
  for (const [x0, y0, z0, x1, y1, z1] of COVER) best = Math.max(best, Math.min(x - x0, x1 - x, floor ? y - y0 : 1e9, y1 - y, z - z0, z1 - z));
  return best;
};
const MIDDLE: Box = [-180, -58, -300, 318, 110, 141];
inner = INNER.map(({ name, box }) => {
  const v = new Volume(...box, CELL, 1);
  if (name === 'terraces') v.carve(CAVE_BOX, caveDistance);
  if (name === 'fen') v.carve(DEEP_BOX, deepDistance);
  log(`${name} field ${v.nx} x ${v.ny} x ${v.nz}`);
  return v;
});
middle = new Volume(...MIDDLE, 1.5, 1);
log(`middle field ${middle.nx} x ${middle.ny} x ${middle.nz}`);
farGrid = new HeightGrid(-720, -780, 780, 540, 6, 12);
log('far grid');

const finish = async (name: string, raw: { position: Float32Array; index: Uint32Array; mine?: Uint8Array }): Promise<Mesh> => {
  // Normals come from the whole volume, including the overlap, so that light runs smoothly across a seam.
  const normal = computeNormals(raw.position, raw.index);
  assertUpward(name, normal);
  const index = raw.mine ? raw.index.filter((_, i) => raw.mine![Math.floor(i / 3)] === 1) : raw.index;
  const mesh = compact({ position: raw.position, normal, masks: new Uint8Array((raw.position.length / 3) * 4), index: raw.index }, index);
  mesh.masks = await bakeMasks(mesh.position, mesh.normal);
  log(`${name}: ${index.length / 3} triangles before simplification`);
  return mesh;
};

/** Rock around a point that keeps light away: 0 in a tight corner, 1 in the open. For the cave and the deep. */
const openness = (distance: typeof caveDistance, x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
  let free = 0, all = 0;
  for (let i = 0; i < 40; i++) {
    const h = 1 - (2 * (i + 0.5)) / 40, r = Math.sqrt(1 - h * h), a = i * 2.399963, dx = r * Math.cos(a), dz = r * Math.sin(a), up = dx * nx + h * ny + dz * nz;
    if (up < 0.08) continue;
    let t = 0.25, reach = 2.4;
    for (; t < 2.4; t += 0.3) if (distance(x + dx * t, y + h * t, z + dz * t) > 0) { reach = t; break; }
    all += up;
    free += up * (reach / 2.4);
  }
  return free / all;
};
const cave: Record<'entry' | 'hall', number[]> = { entry: [], hall: [] }, SKIRT = 0.9;
let caveMesh: Mesh | null = null;

let chunk = 0, block = 0;
for (const [n, { name, box, owns, across, along }] of INNER.entries()) {
  const mesh = await finish(name, dropFragments(surfaceNets(inner[n], undefined, owns), 6000));
  const x0 = Math.max(box[0], name === 'heath' ? SEAM_X : -1e9), x1 = Math.min(box[3], name === 'terraces' ? SEAM_X : 1e9);
  const z0 = Math.max(box[2], name === 'fen' ? -1e9 : SEAM_Z), z1 = Math.min(box[5], name === 'fen' ? SEAM_Z : 1e9);
  const parts: number[][] = Array.from({ length: across * along }, () => []), blocks = new Map<number, { id: number; list: number[] }>();
  for (let t = 0; t < mesh.index.length; t += 3) {
    let cx = 0, cz = 0;
    for (let n = 0; n < 3; n++) { cx += mesh.position[mesh.index[t + n] * 3] / 3; cz += mesh.position[mesh.index[t + n] * 3 + 2] / 3; }
    if (name === 'terraces') {
      const cy = (mesh.position[mesh.index[t] * 3 + 1] + mesh.position[mesh.index[t + 1] * 3 + 1] + mesh.position[mesh.index[t + 2] * 3 + 1]) / 3, part = cavePart(cx, cy, cz);
      if (part !== 'cliff') { cave[part].push(mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]); caveMesh = mesh; continue; }
      // A strip of cliff around the way in belongs to both, see below.
      if (cz > W.cave.seam - SKIRT && Math.abs(cx - W.cave.path[0][0]) < 3 && cy < 11.5 && Math.abs(caveDistance(cx, cy, cz)) < 0.7) cave.entry.push(mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]);
    }
    if (name === 'fen') {
      const cy = (mesh.position[mesh.index[t] * 3 + 1] + mesh.position[mesh.index[t + 1] * 3 + 1] + mesh.position[mesh.index[t + 2] * 3 + 1]) / 3;
      if (cy < W.deep.seam && Math.abs(deepDistance(cx, cy, cz)) < 0.8) continue; // see below
    }
    const i = clamp(Math.floor(((cx - x0) / (x1 - x0)) * across), 0, across - 1), k = clamp(Math.floor(((cz - z0) / (z1 - z0)) * along), 0, along - 1);
    parts[k * across + i].push(mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]);
  }
  for (const [n, list] of parts.entries()) {
    if (list.length === 0) continue;
    const i = chunk++, full = compact(mesh, new Uint32Array(list)), key = Math.floor(Math.floor(n / across) / 2) * 16 + Math.floor((n % across) / 2);
    const own = blocks.get(key) ?? { id: block++, list: [] };
    blocks.set(key, own);
    for (const v of list) own.list.push(v);
    const l0 = simplify(full, name === 'fen' ? 0.028 : 0.022); // most of the fen lies below its water
    const l1 = simplify(l0, 0.075);
    const l2 = simplify(l1, 0.24);
    [l0, l1, l2].forEach((m, l) => addMesh(doc, scene, buffer, material, `terrain_${i}_of${own.id}_lod${l}`, m));
  }
  // Up to four chunks share one mesh for the distance, and two that are never seen but cast shadows in the middle and far cascades.
  for (const { id, list } of blocks.values()) {
    const full = compact(mesh, new Uint32Array(list));
    addMesh(doc, scene, buffer, material, `block_${id}_lod0`, simplify(simplify(full, 0.06), 0.3, 0, true, 0.45));
    [0.14, 0.3].forEach((error, n) => addMesh(doc, scene, buffer, material, `shade_${id}_lod${n + 1}`, simplifyShape(full, error), true));
  }
  log(`${name}: ${chunk} chunks so far  ${JSON.stringify(totals)}`);
}
{
  // Leave out what the inner meshes already cover, apart from an overlap that is sunk into the rock.
  // The two surfaces never match exactly, so without it sky would show through the seam.
  const mesh = await finish('middle', dropFragments(surfaceNets(middle, (x, y, z) => covered(x, y, z) > 6), 1500));
  sink(mesh, (x, y, z) => covered(x, y, z), 0.3, 3.5, 1.5);
  const parts = new Map<number, number[]>();
  for (let t = 0; t < mesh.index.length; t += 3) {
    const x = mesh.position[mesh.index[t] * 3], z = mesh.position[mesh.index[t] * 3 + 2];
    const key = (z < -84 ? 0 : z < 40 ? 1 : 2) * 3 + (x < 0 ? 0 : x < 100 ? 1 : 2), list = parts.get(key);
    if (list) list.push(mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]); else parts.set(key, [mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]]);
  }
  for (const [i, list] of parts) {
    const l0 = simplify(compact(mesh, new Uint32Array(list)), 0.3);
    addMesh(doc, scene, buffer, material, `middle_${i}_lod0`, l0);
    addMesh(doc, scene, buffer, material, `middle_${i}_lod1`, simplifyShape(l0, 0.4)); // for reflections in pools
  }
  addMesh(doc, scene, buffer, material, 'wall_0_lod0', simplifyShape(mesh, 0.55), true); // all of it in one piece, for shadows
}
{
  const g = farGrid, o = 30, position = new Float32Array(g.nx * g.nz * 3), index: number[] = [];
  for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) position.set([g.x0 + i * g.c, g.h[k * g.nx + i], g.z0 + k * g.c], (k * g.nx + i) * 3);
  for (let k = 0; k < g.nz - 1; k++) for (let i = 0; i < g.nx - 1; i++) {
    const x = g.x0 + (i + 0.5) * g.c, z = g.z0 + (k + 0.5) * g.c;
    if (x > MIDDLE[0] + o && x < MIDDLE[3] - o && z > MIDDLE[2] + o && z < MIDDLE[5] - o) continue;
    const a = k * g.nx + i, b = a + 1, c = a + g.nx, d = c + 1;
    // Cut along the crest where there is one. Otherwise it would have teeth.
    if (Math.abs(g.h[b] - g.h[c]) <= Math.abs(g.h[a] - g.h[d])) index.push(a, c, b, b, c, d); else index.push(a, c, d, a, d, b);
  }
  const mesh = await finish('far', { position, index: new Uint32Array(index) });
  sink(mesh, (x, _y, z) => Math.min(x - MIDDLE[0], MIDDLE[3] - x, z - MIDDLE[2], MIDDLE[5] - z), 0, 14, 6);
  addMesh(doc, scene, buffer, material, 'far_0_lod0', simplify(mesh, 1.1));
}
await mkdir(OUT, { recursive: true });
await save(doc, 'terrain.glb');

// ---------------------------------------------------------------- cave

if (caveMesh) {
  const cdoc = new Document(), cbuf = cdoc.createBuffer(), cscene = cdoc.createScene('cave'), cmat = cdoc.createMaterial('cave');
  for (const part of ['entry', 'hall'] as const) {
    const full = compact(caveMesh as Mesh, new Uint32Array(cave[part])), { position: p, normal: n } = full;
    // There is no mineral crust in here. Its place in the masks says how much light a corner gets.
    for (let i = 0; i < p.length / 3; i++) full.masks[i * 4 + 1] = 255 * openness(caveDistance, p[i * 3] + n[i * 3] * 0.12, p[i * 3 + 1] + n[i * 3 + 1] * 0.12, p[i * 3 + 2] + n[i * 3 + 2] * 0.12, n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
    // The two files round their positions differently, which would leave a hairline of sky at the seam. So the cave goes on for a
    // little way behind the surface of the cliff.
    for (let i = 0; i < p.length; i += 3) { const s = 0.07 * smooth(W.cave.seam - 0.02, W.cave.seam - 0.4, p[i + 2]); for (let c = 0; c < 3; c++) p[i + c] -= n[i + c] * s; }
    const l0 = simplify(full, 0.018);
    addMesh(cdoc, cscene, cbuf, cmat, `${part}_lod0`, l0);
    addMesh(cdoc, cscene, cbuf, cmat, `${part}_lod1`, simplify(l0, part === 'entry' ? 0.16 : 0.1)); // from afar, and in the mirror of the pool
  }
  await save(cdoc, 'cave.glb');
}

// ---------------------------------------------------------------- deep

{
  // The same lattice as the fen, further down.
  const v = new Volume(-66, -38.4, -149.2, 16.4, -12, -74.8, CELL, 1);
  v.carve(DEEP_BOX, deepDistance);
  const mesh = await finish('deep', surfaceNets(v)), D = W.deep, ddoc = new Document(), dbuf = ddoc.createBuffer(), dscene = ddoc.createScene('deep'), dmat = ddoc.createMaterial('deep'), parts: Record<string, number[]> = {};
  /** Which piece of the deep a place belongs to. The mouths are pieces of their own, for they can be seen from above. */
  const partOf = (x: number, y: number, z: number): string => {
    for (const m of D.mouths) if (y > m.to && Math.hypot(x - m.x, z - m.z) < m.r + 2.6) return m.name;
    return x > 1.2 && z > -108 ? 'way' : z < -126.5 ? 'well' : x < -19 ? (z < -109 ? 'blue0' : 'blue1') : 'hall';
  };
  for (let t = 0; t < mesh.index.length; t += 3) {
    const [x, y, z] = [0, 1, 2].map((c) => (mesh.position[mesh.index[t] * 3 + c] + mesh.position[mesh.index[t + 1] * 3 + c] + mesh.position[mesh.index[t + 2] * 3 + c]) / 3);
    if (y > D.seam + 0.6 || Math.abs(deepDistance(x, y, z)) > 0.8) continue;
    (parts[partOf(x, y, z)] ??= []).push(mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]);
  }
  for (const [part, list] of Object.entries(parts)) {
    const full = compact(mesh, new Uint32Array(list)), { position: p, normal: n } = full;
    // The masks: R the sky, as everywhere. G how open a place is. B green growth. A sand.
    for (let i = 0; i < p.length / 3; i++) {
      const [x, y, z] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], up = n[i * 3 + 1], [nx, nz] = [n[i * 3], n[i * 3 + 2]];
      const bed = Math.min(...D.rooms.map((r) => (Math.hypot((x - r.x) / r.rx, (z - r.z) / r.rz) < 1.1 ? y - r.floor : 9)));
      const sand = smooth(1.1, 0.35, bed) * smooth(0.45, 0.8, up), patch = noise2(x / 4.4 + y / 6, z / 4.4, W.seed + 941) + 0.5 * noise2(x / 1.5, z / 1.5 + y / 2, W.seed + 942);
      const lit = Math.max(...D.mouths.map((m) => smooth(m.r * 3.6, m.r * 1.2, Math.hypot(x - m.x, z - m.z))));
      full.masks[i * 4 + 1] = 255 * openness(deepDistance, x + nx * 0.12, y + up * 0.12, z + nz * 0.12, nx, up, nz);
      full.masks[i * 4 + 2] = 255 * clamp(smooth(-0.25, 0.4, patch + 0.35 * up + 0.35 * lit) * (0.45 + 0.55 * smooth(-0.5, 0.4, up)) * (1 - 0.75 * sand), 0, 1);
      full.masks[i * 4 + 3] = 255 * sand;
    }
    // Where it meets the bed of a pond, it goes on for a little way behind it, so that no gap shows.
    for (let i = 0; i < p.length; i += 3) { const s = 0.07 * smooth(D.seam + 0.02, D.seam + 0.4, p[i + 1]); for (let c = 0; c < 3; c++) p[i + c] -= n[i + c] * s; }
    addMesh(ddoc, dscene, dbuf, dmat, `${part}_lod0`, simplify(full, part.startsWith('blue') ? 0.05 : 0.024));
  }
  await save(ddoc, 'deep.glb');
}

// ---------------------------------------------------------------- rocks

{
  const rdoc = new Document(), rbuf = rdoc.createBuffer(), rscene = rdoc.createScene('rocks'), rmat = rdoc.createMaterial('rock');
  const N = 44, L = 1.35;
  for (let kind = 0; kind < 4; kind++) {
    const rnd = random(W.seed + kind * 101);
    const planes = Array.from({ length: 13 }, () => {
      const y = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      return [r * Math.cos(a), y, r * Math.sin(a), 0.56 + rnd() * 0.3];
    });
    const flat = [1, 0.62, 0.8, 0.5][kind];
    // Reuse the surface-nets mesher on a small density field.
    const v = Object.create(Volume.prototype) as Volume;
    Object.assign(v, { x0: -L, y0: -L, z0: -L, c: (2 * L) / (N - 1), nx: N, ny: N, nz: N, d: new Float32Array(N * N * N) });
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -L + i * v.c, y = (-L + j * v.c) / flat, z = -L + k * v.c;
      let d = Math.hypot(x, y, z) - 0.95;
      for (const [px, py, pz, w] of planes) {
        const p = x * px + y * py + z * pz - w, h = clamp(0.5 + (0.5 * (p - d)) / 0.07, 0, 1);
        d = d * (1 - h) + p * h + 0.07 * h * (1 - h);
      }
      d += 0.05 * noise3(x * 2.6, y * 2.6, z * 2.6, kind + 400) + 0.025 * noise3(x * 6, y * 7, z * 6, kind + 410);
      v.d[(k * N + j) * N + i] = clamp(d, -1, 1);
    }
    const raw = surfaceNets(v), normal = computeNormals(raw.position, raw.index), masks = new Uint8Array((raw.position.length / 3) * 4);
    for (let i = 0; i < masks.length / 4; i++) {
      const y = raw.position[i * 3 + 1] / flat, up = normal[i * 3 + 1];
      masks[i * 4] = 255 * clamp(0.42 + 0.34 * up + 0.3 * y, 0.12, 1);
    }
    const full: Mesh = { ...raw, normal, masks };
    const l0 = simplify(full, 1, 0.24, false), l1 = simplify(l0, 1, 0.26, false), l2 = simplify(l1, 1, 0.3, false);
    [l0, l1, l2].forEach((m, l) => addMesh(rdoc, rscene, rbuf, rmat, `rock_${kind}_lod${l}`, m));
  }
  await save(rdoc, 'rocks.glb');

  const occupied = createOccupancy(inner, middle, farGrid);
  const volumeAt = (x: number, z: number) => inner[INNER.findIndex((v) => v.owns(x, z))];
  // The rocks of the terraces keep the places they were given before the land around them was added, and so do those of the heath.
  const placed = (await Promise.all(['terraces', 'heath'].map(async (name) => (JSON.parse(await readFile(new URL(`./${name}.json`, import.meta.url), 'utf8')) as { rocks: number[][] }).rocks))).flat().filter((r) => {
    const off = volumeAt(r[0], r[2]).ground(r[0], r[2]) - r[1], fits = off > -0.1 && off < r[3] + 0.3;
    if (!fits) log(`left out the rock at ${r[0]}, ${r[2]}: the ground there has changed by ${off.toFixed(2)} m`);
    return fits;
  });
  const old = placed.length;
  // Rubble below cliffs and along edges, clear of paths and pools.
  const rnd = random(W.seed + 999);
  const tryPlace = (big: boolean): boolean => {
    const x = -112 + rnd() * 248, z = -206 + rnd() * 140;
    const wall = wallDistance(x, z), rim = rimDistance(x, z), far = farRimDistance(x, z), way = causewayDistance(x, z), shore = shoreDistance(x, z);
    if (wall > -0.5 || rim < 1.5 || far > -1.4 || shore < (big ? -2.6 : -1.4)) return false;
    if (way < (big ? 3.4 : 1.6)) return false;
    const pool = poolAt(x, z);
    if (pool.inside > (big ? 0 : 0.35) || (big && streamDistance(x, z) < 2.4)) return false;
    const v = volumeAt(x, z), slope = v.grid.sample(v.grid.slope, x, z);
    if (onRamp(x, z) > 0.02 || slope > 0.55) return false;
    const cluster = smooth(0, 0.35, fbm2(x / 11, z / 11, 2, W.seed + 510));
    // Below the rim and around the towers, and in groups along the shore of the lake, some of them with their feet in the water.
    let foot = 0.7 * Math.exp(-(rim - 1.5) / 3);
    for (const p of W.spires) if (p.canyon) foot = Math.max(foot, 0.8 * smooth(p.r + 6, p.r + 2, Math.hypot(x - p.x, z - p.z)));
    const chance = Math.max(foot, 0.5 * smooth(-7, -1, wall), 0.4 * smooth(-6, -1.5, far), 1.3 * smooth(-2.8, -0.6, shore) * smooth(2.4, 0.8, shore), 0.02) * (0.08 + 0.92 * cluster);
    if (rnd() > chance) return false;
    const size = big ? 0.85 + rnd() ** 1.8 * 1.7 : 0.16 + rnd() ** 2 * 0.5;
    for (const p of placed) if (Math.hypot(p[0] - x, p[2] - z) < (p[3] + size) * 0.72) return false;
    const kind = Math.floor(rnd() * 4), squash = 0.75 + rnd() * 0.45;
    const y = v.ground(x, z) - size * (0.16 + rnd() * 0.22) * squash;
    const vis = skyVisibility(occupied, x, y + size * 0.8, z, 0, 1, 0);
    placed.push([x, y, z, size, squash, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, kind, vis].map((v) => +v.toFixed(3)));
    return true;
  };
  for (const [count, big] of [[W.rocks.fen.large, true], [W.rocks.fen.small, false]] as const) {
    let made = 0;
    for (let n = 0; n < 90000 && made < count; n++) if (tryPlace(big)) made++;
    log(`fen: ${big ? 'large' : 'small'} rocks placed: ${made}/${count}, after ${old} on the terraces and the heath`);
  }
  // Rocks make way for the fords. The forest still has to know where they were, or its plants would all find other places.
  const inFord = (r: number[]) => [0, 1, 2, 3, 4, 5].some((k) => fordAt(r[0] + Math.cos(k * 1.047) * r[3], r[2] + Math.sin(k * 1.047) * r[3]) > 0.5), gone = placed.filter(inFord);
  log(`${gone.length} rocks made way for the fords`);
  await writeFile(OUT + 'rocks.json', JSON.stringify({ fields: ['x', 'y', 'z', 'size', 'squash', 'yaw', 'pitch', 'roll', 'kind', 'sky'], rocks: placed.filter((r) => !gone.includes(r)), gone: gone.map(([x, , z, size]) => [x, 0, z, size]) }));
}
log('done');
