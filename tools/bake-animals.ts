// Sculpts the moss-backed grazer: node tools/bake-animals.ts
//
//  grazer.glb   body_lod0..2 with skin weights and baked shade, and `moss`: points where tufts grow
import { stat } from 'node:fs/promises';
import { Accessor, Document, NodeIO, Primitive } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { EYE, joint } from '../src/wildlife/grazerBody.ts';
import { random } from '../src/world/noise.ts';
import { body, mossAt, normalAt, poreAt, smooth, weightsAt } from './grazerShape.ts';

const OUT = new URL('../public/assets/', import.meta.url).pathname, started = Date.now();
const log = (text: string) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)}s  ${text}`);
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

// ---------------------------------------------------------------- surface nets
const C = 0.0135, LOW = [-0.75, -0.03, -3.3], SIZE = [Math.ceil(1.5 / C), Math.ceil(2.75 / C), Math.ceil(5.8 / C)], [NX, NY, NZ] = SIZE;
const id = (i: number, j: number, k: number) => (k * NY + j) * NX + i, field = new Float32Array(NX * NY * NZ).fill(1), BLOCK = 6;
for (let k = 0; k < NZ; k += BLOCK) for (let j = 0; j < NY; j += BLOCK) for (let i = 0; i < NX; i += BLOCK) {
  const mid = body(LOW[0] + (i + BLOCK / 2) * C, LOW[1] + (j + BLOCK / 2) * C, LOW[2] + (k + BLOCK / 2) * C);
  const far = Math.abs(mid) > BLOCK * C * 1.9 + 0.06;
  for (let c = k; c < Math.min(NZ, k + BLOCK); c++) for (let b = j; b < Math.min(NY, j + BLOCK); b++) for (let a = i; a < Math.min(NX, i + BLOCK); a++) field[id(a, b, c)] = far ? mid : body(LOW[0] + a * C, LOW[1] + b * C, LOW[2] + c * C);
}
log(`field ${NX} x ${NY} x ${NZ}`);
const points: number[] = [], cellVertex = new Int32Array(NX * NY * NZ).fill(-1), corners = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n & 1, (n >> 1) & 1, n >> 2]);
const edges = corners.flatMap((_, a) => [1, 2, 4].filter((b) => !(a & b)).map((b) => [a, a | b]));
for (let k = 0; k + 1 < NZ; k++) for (let j = 0; j + 1 < NY; j++) for (let i = 0; i + 1 < NX; i++) {
  const v = corners.map(([a, b, c]) => field[id(i + a, j + b, k + c)]), inside = v.filter((d) => d < 0).length;
  if (inside === 0 || inside === 8) continue;
  let x = 0, y = 0, z = 0, n = 0;
  for (const [a, b] of edges) {
    if (v[a] < 0 === v[b] < 0) continue;
    const t = v[a] / (v[a] - v[b]), p = corners[a], q = corners[b];
    x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t; n++;
  }
  cellVertex[id(i, j, k)] = points.length / 3;
  let q = [LOW[0] + (i + x / n) * C, LOW[1] + (j + y / n) * C, LOW[2] + (k + z / n) * C];
  // Slide onto the true surface.
  for (let s = 0; s < 3; s++) { const g = normalAt(q[0], q[1], q[2], 0.006), d = body(q[0], q[1], q[2]) * 0.8; q = [q[0] - g[0] * d, q[1] - g[1] * d, q[2] - g[2] * d]; }
  points.push(...q);
}
const faces: number[] = [];
for (let k = 1; k + 1 < NZ; k++) for (let j = 1; j + 1 < NY; j++) for (let i = 1; i + 1 < NX; i++) {
  const here = field[id(i, j, k)] < 0;
  for (const [di, dj, dk, u, v] of [[1, 0, 0, [0, 1, 0], [0, 0, 1]], [0, 1, 0, [0, 0, 1], [1, 0, 0]], [0, 0, 1, [1, 0, 0], [0, 1, 0]]] as [number, number, number, number[], number[]][]) {
    if (here === field[id(i + di, j + dj, k + dk)] < 0) continue;
    const at = (s: number, t: number) => cellVertex[id(i - u[0] * s - v[0] * t, j - u[1] * s - v[1] * t, k - u[2] * s - v[2] * t)];
    const [a, b, c, d] = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
    if (here) faces.push(a, b, c, a, c, d); else faces.push(a, c, b, a, d, c);
  }
}
const full = new Uint32Array(faces), skin = points.length / 3;
log(`skin with ${(full.length / 3).toFixed(0)} triangles`);

// Eyeballs, one pair per level of detail, join the same mesh.
const ballNormals: number[] = [], eyes = [[12, 18], [7, 10], [4, 6]].map(([rings, sides]) => {
  const index: number[] = [];
  for (const side of [1, -1]) {
    const base = points.length / 3;
    for (let r = 0; r <= rings; r++) for (let s = 0; s <= sides; s++) {
      const a = (r / rings) * Math.PI, b = (s / sides) * Math.PI * 2, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      points.push(EYE.at[0] * side + n[0] * EYE.radius, EYE.at[1] + n[1] * EYE.radius, EYE.at[2] + n[2] * EYE.radius);
      ballNormals.push(...n);
      if (r && s) { const i = base + r * (sides + 1) + s; index.push(i - sides - 2, i - sides - 1, i - 1, i - 1, i - sides - 1, i); }
    }
  }
  return index;
});
const P = new Float32Array(points);

// ---------------------------------------------------------------- what the shader needs at every point
const count = P.length / 3, normal = new Float32Array(count * 3), masks = new Uint8Array(count * 4), joints = new Uint8Array(count * 4), weights = new Uint8Array(count * 4), moss = new Float32Array(count);
for (let i = 0; i < count; i++) {
  const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  if (i >= skin) {
    normal.set(ballNormals.slice((i - skin) * 3, (i - skin) * 3 + 3), i * 3);
    masks.set([255, 0, 0, 255], i * 4);
    joints[i * 4] = joint('head');
    weights[i * 4] = 255;
    continue;
  }
  const n = normalAt(x, y, z);
  normal.set(n, i * 3);
  let open = 1;
  for (const [reach, share] of [[0.03, 0.3], [0.08, 0.25], [0.18, 0.25], [0.36, 0.2]]) open -= share * Math.min(1, Math.max(0, (reach - body(x + n[0] * reach, y + n[1] * reach, z + n[2] * reach)) / reach));
  open *= 1 - 0.45 * smooth(0.2, -0.9, n[1]) * smooth(1.6, 0.4, y);
  moss[i] = mossAt(x, y, z, n[1]);
  masks.set([Math.max(0, open) ** 1.2 * 255, moss[i] * 255, poreAt(x, y, z) * 255, 255], i * 4);
  const w = weightsAt(x, y, z), bytes = w.weights.map((v) => Math.round(v * 255));
  bytes[0] += 255 - bytes.reduce((a, b) => a + b, 0);
  joints.set(w.joints, i * 4);
  weights.set(bytes, i * 4);
}
log('shade and skin weights');

const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('grazer'), T = Accessor.Type;
const acc = (type: string, array: unknown, normalized = false) => doc.createAccessor().setType(type as never).setArray(array as never).setNormalized(normalized).setBuffer(buffer);
const pick = <A extends Float32Array | Uint8Array | Int8Array>(a: A, size: number, order: number[]): A => {
  const out = new (a.constructor as new (n: number) => A)(order.length * size);
  order.forEach((from, to) => { for (let c = 0; c < size; c++) out[to * size + c] = a[from * size + c]; });
  return out;
};
const add = (name: string, order: number[], index: Uint32Array | null, extra?: Float32Array) => {
  const bytes = Int8Array.from(pick(normal, 3, order), (v) => Math.round(v * 127)), n4 = new Int8Array(order.length * 4);
  for (let i = 0; i < order.length; i++) n4.set(bytes.subarray(i * 3, i * 3 + 3), i * 4);
  const prim = doc.createPrimitive().setAttribute('POSITION', acc(T.VEC3, pick(P, 3, order))).setAttribute('_FACING', acc(T.VEC4, n4, true))
    .setAttribute('JOINTS_0', acc(T.VEC4, pick(joints, 4, order))).setAttribute('WEIGHTS_0', acc(T.VEC4, pick(weights, 4, order), true)).setAttribute('_MASKS', acc(T.VEC4, pick(masks, 4, order), true));
  if (index) prim.setIndices(acc(T.SCALAR, index)); else prim.setMode(Primitive.Mode.POINTS);
  if (extra) prim.setAttribute('_RANDOM', acc(T.SCALAR, extra));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
};

// Faces and pores matter more than the smooth flanks, so their detail is kept longest.
const traits = new Float32Array(count * 4);
for (let i = 0; i < count; i++) {
  const face = smooth(-2.35, -2.6, P[i * 3 + 2]);
  traits.set([normal[i * 3] * (1 + face), normal[i * 3 + 1] * (1 + face), normal[i * 3 + 2] * (1 + face), masks[i * 4 + 2] / 255], i * 4);
}
for (const [lod, goal, error] of [[0, 15000, 0.004], [1, 5200, 0.02], [2, 1500, 0.08]] as const) {
  const [simple] = MeshoptSimplifier.simplifyWithAttributes(full, P, 3, traits, 4, [0.35, 0.35, 0.35, 0.5], null, goal * 3, error);
  const index = new Uint32Array([...simple, ...eyes[lod]]), [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true), order = new Array<number>(unique);
  remap.forEach((to, from) => { if (to !== 0xffffffff) order[to] = from; });
  add(`body_lod${lod}`, order, index);
  log(`lod ${lod}: ${(index.length / 3).toFixed(0)} triangles`);
}

// ---------------------------------------------------------------- where moss grows
// Points spread evenly: every candidate keeps its distance from the ones before. A first part of the list covers the whole back.
{
  const rnd = random(4711), order: number[] = [], extra: number[] = [], near = 0.03, cells = new Map<string, number[]>();
  const key = (i: number, a = 0, b = 0, c = 0) => `${Math.floor(P[i * 3] / near) + a},${Math.floor(P[i * 3 + 1] / near) + b},${Math.floor(P[i * 3 + 2] / near) + c}`;
  for (let tries = 0; tries < 90000 && order.length < 2600; tries++) {
    const i = Math.floor(rnd() * skin);
    if (moss[i] < 0.3 + rnd() * 0.5) continue;
    let free = true;
    for (let n = 0; n < 27 && free; n++) for (const o of cells.get(key(i, (n % 3) - 1, (Math.floor(n / 3) % 3) - 1, Math.floor(n / 9) - 1)) ?? []) if (Math.hypot(P[i * 3] - P[o * 3], P[i * 3 + 1] - P[o * 3 + 1], P[i * 3 + 2] - P[o * 3 + 2]) < near) free = false;
    if (!free) continue;
    order.push(i);
    extra.push(rnd());
    const list = cells.get(key(i));
    if (list) list.push(i); else cells.set(key(i), [i]);
  }
  add('moss', order, null, new Float32Array(extra));
  log(`${order.length} tufts of moss`);
}

doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(OUT + 'grazer.glb', doc);
log(`grazer.glb ${((await stat(OUT + 'grazer.glb')).size / 1024).toFixed(0)} KB`);
