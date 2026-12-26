// A top-down map of the baked terrain: height, slope and the four baked masks on a regular grid.
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { DEEP_LEVEL, mouthDepth } from '../src/world/deepShape.ts';
import { baseHeight } from '../src/world/terrainShape.ts';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class GroundMap {
  readonly x0: number; readonly z0: number; readonly nx: number; readonly nz: number; readonly cell: number;
  readonly y: Float32Array; readonly up: Float32Array; readonly sky: Float32Array; readonly crust: Float32Array; readonly damp: Float32Array; readonly worn: Float32Array;

  private constructor(x0: number, z0: number, nx: number, nz: number, cell: number) {
    this.x0 = x0; this.z0 = z0; this.nx = nx; this.nz = nz; this.cell = cell;
    const grid = () => new Float32Array(nx * nz);
    this.y = grid().fill(-99); this.up = grid(); this.sky = grid(); this.crust = grid(); this.damp = grid(); this.worn = grid();
  }

  /** Draws the highest surface of every full-detail terrain chunk into the grid. Values sit at cell centres. */
  static async read(file: string, x0: number, z0: number, nx: number, nz: number, cell: number): Promise<GroundMap> {
    await MeshoptDecoder.ready;
    const map = new GroundMap(x0, z0, nx, nz, cell);
    const doc = await new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(file);
    for (const node of doc.getRoot().listNodes()) {
      if (!/^terrain_\d+_of\d+_lod0$/.test(node.getName())) continue;
      const prim = node.getMesh()!.listPrimitives()[0], m = node.getWorldMatrix(), pos = prim.getAttribute('POSITION')!, nor = prim.getAttribute('NORMAL')!, col = prim.getAttribute('COLOR_0')!;
      const count = pos.getCount(), P = new Float32Array(count * 3), up = new Float32Array(count), C = new Float32Array(count * 4), e = [0, 0, 0, 0];
      for (let i = 0; i < count; i++) {
        pos.getElement(i, e);
        for (let r = 0; r < 3; r++) P[i * 3 + r] = m[r] * e[0] + m[4 + r] * e[1] + m[8 + r] * e[2] + m[12 + r];
        up[i] = nor.getElement(i, e)[1];
        col.getElement(i, e);
        C.set(e, i * 4);
      }
      const index = prim.getIndices()!.getArray()!, gx = (i: number) => (P[i * 3] - x0) / cell - 0.5, gz = (i: number) => (P[i * 3 + 2] - z0) / cell - 0.5;
      for (let t = 0; t < index.length; t += 3) {
        const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
        const ax = gx(a), az = gz(a), bx = gx(b), bz = gz(b), cx = gx(c), cz = gz(c), area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-9) continue;
        for (let k = Math.max(0, Math.ceil(Math.min(az, bz, cz))); k <= Math.min(nz - 1, Math.floor(Math.max(az, bz, cz))); k++) {
          for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); i <= Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx))); i++) {
            const v = ((i - ax) * (cz - az) - (cx - ax) * (k - az)) / area, w = ((bx - ax) * (k - az) - (i - ax) * (bz - az)) / area, u = 1 - v - w;
            if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
            const o = k * nx + i, y = u * P[a * 3 + 1] + v * P[b * 3 + 1] + w * P[c * 3 + 1];
            if (y <= map.y[o]) continue;
            const at = (q: number) => u * C[a * 4 + q] + v * C[b * 4 + q] + w * C[c * 4 + q];
            map.y[o] = y; map.up[o] = u * up[a] + v * up[b] + w * up[c];
            map.sky[o] = at(0); map.crust[o] = at(1); map.damp[o] = at(2); map.worn[o] = at(3);
          }
        }
      }
    }
    map.close();
    return map;
  }

  /** Where the water goes further down than a pond is deep, the map keeps the bed that the pond would have. */
  private close(): void {
    for (let k = 0; k < this.nz; k++) for (let i = 0; i < this.nx; i++) {
      const x = this.x0 + (i + 0.5) * this.cell, z = this.z0 + (k + 0.5) * this.cell, o = k * this.nx + i;
      if (mouthDepth(x, z) === 0 && !(this.y[o] === -99 && mouthDepth(x + 0.5, z) + mouthDepth(x - 0.5, z) + mouthDepth(x, z + 0.5) + mouthDepth(x, z - 0.5) > 0)) continue;
      this.y[o] = Math.min(DEEP_LEVEL, baseHeight(x, z)); this.up[o] = 1; this.sky[o] = 0.8; this.crust[o] = 0; this.damp[o] = 1; this.worn[o] = 0;
    }
  }

  /** Bilinear lookup in one of the grids. */
  sample(g: Float32Array, x: number, z: number): number {
    const fx = clamp((x - this.x0) / this.cell - 0.5, 0, this.nx - 1.001), fz = clamp((z - this.z0) / this.cell - 0.5, 0, this.nz - 1.001), i = Math.floor(fx), k = Math.floor(fz), u = fx - i, v = fz - k, n = this.nx;
    return (g[k * n + i] * (1 - u) + g[k * n + i + 1] * u) * (1 - v) + (g[(k + 1) * n + i] * (1 - u) + g[(k + 1) * n + i + 1] * u) * v;
  }
}
