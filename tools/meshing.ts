// Shared by the tools that turn densities into meshes: meshing, normals, simplification and packing.
import { stat } from 'node:fs/promises';
import { Accessor, type Buffer, type Document, type Material, NodeIO, type Scene } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

/** `masks`: four bytes per vertex. What they mean is up to the material. */
export interface Mesh { position: Float32Array; normal: Float32Array; masks: Uint8Array; index: Uint32Array }

// ---------------------------------------------------------------- surface nets

/** Samples of a density on a lattice of cubes with sides of `c` metres. Below 0 is solid. */
export interface Field { x0: number; y0: number; z0: number; c: number; nx: number; ny: number; nz: number; d: Float32Array }

export type Skip = (x: number, y: number, z: number) => boolean;
export interface Surface { position: Float32Array; index: Uint32Array; /** 1 for each triangle that belongs to this volume and not to a neighbour. */ mine: Uint8Array }

export const surfaceNets = (v: Field, skip?: Skip, owns?: (x: number, z: number) => boolean): Surface => {
  const { nx, ny, nz, d, c } = v;
  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], idx: number[] = [], mine: number[] = [];
  let own = 1;
  const column = new Uint8Array(nx);
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const corner = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let n = 0; n < 8; n++) {
      corner[n] = d[at(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2))];
      if (corner[n] < 0) mask |= 1 << n;
    }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, count = 0;
    for (const [a, b] of EDGES) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const t = corner[a] / (corner[a] - corner[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t;
      sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      count++;
    }
    const x = v.x0 + (i + sx / count) * c, y = v.y0 + (j + sy / count) * c, z = v.z0 + (k + sz / count) * c;
    if (skip?.(x, y, z)) continue;
    cell[at(i, j, k)] = pos.length / 3;
    pos.push(x, y, z);
  }
  const quad = (a: number, b: number, e: number, f: number, flip: boolean) => {
    if (a < 0 || b < 0 || e < 0 || f < 0) return;
    if (flip) idx.push(a, e, b, b, e, f); else idx.push(a, b, e, e, b, f);
    mine.push(own, own);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = d[at(i, j, k)] < 0;
    // Neighbouring volumes agree about every sample near their seam, so each quad is built exactly once.
    if (owns) { if (j === 1) column[i] = owns(v.x0 + i * c, v.z0 + k * c) ? 1 : 0; own = column[i]; }
    if (s !== d[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j - 1, k)], cell[at(i, j, k)], !s);
    if (s !== d[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k - 1)], cell[at(i, j, k)], s === false);
    if (s !== d[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i - 1, j, k)], cell[at(i, j, k)], !s);
  }
  return { position: new Float32Array(pos), index: new Uint32Array(idx), mine: new Uint8Array(mine) };
};

export const computeNormals = (position: Float32Array, index: Uint32Array): Float32Array => {
  const n = new Float32Array(position.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { n[i] += x; n[i + 1] += y; n[i + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
};

export const compact = (m: Mesh, index: Uint32Array): Mesh => {
  const map = new Map<number, number>(), order: number[] = [];
  const out = new Uint32Array(index.length);
  for (let i = 0; i < index.length; i++) {
    let n = map.get(index[i]);
    if (n === undefined) { n = order.length; map.set(index[i], n); order.push(index[i]); }
    out[i] = n;
  }
  const position = new Float32Array(order.length * 3), normal = new Float32Array(order.length * 3), masks = new Uint8Array(order.length * 4);
  order.forEach((v, i) => {
    position.set(m.position.subarray(v * 3, v * 3 + 3), i * 3);
    normal.set(m.normal.subarray(v * 3, v * 3 + 3), i * 3);
    masks.set(m.masks.subarray(v * 4, v * 4 + 4), i * 4);
  });
  return { position, normal, masks, index: out };
};

/** Error-bounded simplification that respects normals and masks. Open borders stay put, so chunks never crack. */
export const simplify = (m: Mesh, error: number, ratio = 0, lockBorder = true, care = 1): Mesh => {
  const count = m.position.length / 3, attr = new Float32Array(count * 7);
  for (let i = 0; i < count; i++) {
    attr.set(m.normal.subarray(i * 3, i * 3 + 3), i * 7);
    for (let c = 0; c < 4; c++) attr[i * 7 + 3 + c] = m.masks[i * 4 + c] / 255;
  }
  const target = Math.max(12, Math.floor((m.index.length * ratio) / 3) * 3);
  const flags = lockBorder ? ['LockBorder', 'ErrorAbsolute'] : ['ErrorAbsolute'];
  const nw = Math.min(0.35, error * 1.5) * care, mw = Math.min(0.3, error) * care; // how much normals and masks count beside the shape
  const [index] = MeshoptSimplifier.simplifyWithAttributes(m.index, m.position, 3, attr, 7, [nw, nw, nw, mw, mw, mw, mw], null, target, error, flags as never);
  return compact(m, index);
};

/** Simplification by shape alone, for meshes that are never seen, only cast shadows. */
export const simplifyShape = (m: Mesh, error: number): Mesh => {
  const [index] = MeshoptSimplifier.simplify(m.index, m.position, 3, 12, error, ['LockBorder', 'ErrorAbsolute']);
  return compact(m, index);
};

/** Adds a mesh to a file. `shapeOnly` leaves out everything but its shape. */
export const addMesh = (target: Document, root: Scene, buf: Buffer, mat: Material, name: string, m: Mesh, shapeOnly = false): void => {
  const index = m.index.slice(); // reorderMesh works in place
  const [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true);
  const position = new Float32Array(unique * 3), normal = new Float32Array(unique * 3), masks = new Uint8Array(unique * 4);
  for (let i = 0; i < remap.length; i++) {
    const n = remap[i];
    if (n === 0xffffffff) continue;
    position.set(m.position.subarray(i * 3, i * 3 + 3), n * 3);
    normal.set(m.normal.subarray(i * 3, i * 3 + 3), n * 3);
    masks.set(m.masks.subarray(i * 4, i * 4 + 4), n * 4);
  }
  const acc = (type: string, array: Float32Array | Uint8Array | Uint32Array | Uint16Array, norm = false) =>
    target.createAccessor().setType(type as never).setArray(array as never).setNormalized(norm).setBuffer(buf);
  const prim = target.createPrimitive()
    .setAttribute('POSITION', acc(Accessor.Type.VEC3, position))
    .setIndices(acc(Accessor.Type.SCALAR, unique < 65535 ? new Uint16Array(index) : index))
    .setMaterial(mat);
  if (!shapeOnly) prim.setAttribute('NORMAL', acc(Accessor.Type.VEC3, normal)).setAttribute('COLOR_0', acc(Accessor.Type.VEC4, masks, true));
  root.addChild(target.createNode(name).setMesh(target.createMesh(name).addPrimitive(prim)));
};

/** Packs a file and returns its size in bytes. */
export const save = async (target: Document, path: string): Promise<number> => {
  await target.transform(quantize({ quantizationVolume: 'scene', quantizePosition: 16, quantizeNormal: 10, quantizeColor: 8 }));
  target.createExtension(KHRMeshQuantization).setRequired(true);
  target.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  await io.write(path, target);
  return (await stat(path)).size;
};
