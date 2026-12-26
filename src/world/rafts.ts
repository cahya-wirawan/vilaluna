// The great pads that lie across a pond of the fen. The bake places them, the game lets people walk over them.
import { CONFIG } from '../config.ts';
import type { Physics } from './physics.ts';

const P = CONFIG.world.pads, A = CONFIG.answers.pads, WATER = CONFIG.world.fen.water, DEEP = CONFIG.water.wadeDepth;

export interface Raft { x: number; y: number; z: number; yaw: number; size: number }

/** A smooth way through the points of the config, `every` metres one place. */
const along = (every: number): [x: number, z: number, dx: number, dz: number][] => {
  const { way } = P, fine: [number, number][] = [], at = (i: number) => way[Math.min(way.length - 1, Math.max(0, i))];
  for (let i = 0; i + 1 < way.length; i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    fine.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)) as [number, number]);
  }
  fine.push(way[way.length - 1]);
  const total = fine.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - fine[i - 1][0], p[1] - fine[i - 1][1]) : 0), 0), step = total / Math.round(total / every), out: [number, number, number, number][] = [];
  for (let i = 1, gone = 0, next = 0; i < fine.length; i++) {
    const [ax, az] = fine[i - 1], dx = fine[i][0] - ax, dz = fine[i][1] - az, l = Math.hypot(dx, dz);
    while (next <= gone + l + 1e-6 && l > 0) { const t = (next - gone) / l; out.push([ax + dx * t, az + dz * t, dx / l, dz / l]); next += step; }
    gone += l;
  }
  return out;
};

/** Where they lie. No two are turned alike, and every other one is a little to the side. */
export const raftSpots = (): Raft[] => along(P.every).map(([x, z, dx, dz], i, all) => {
  const aside = i === 0 || i === all.length - 1 ? 0 : (i % 2 ? 1 : -1) * 0.13;
  return { x: x - dz * aside, y: WATER + 0.03, z: z + dx * aside, yaw: i * 2.4, size: P.size[0] + (P.size[1] - P.size[0]) * ((i * 0.618) % 1) };
});

/** A firm way over the pads, a little wider than they are. Its sides slope down to the bed, so that anyone who steps off can climb back up anywhere. */
export const addRafts = (physics: Physics): void => {
  const line = along(0.8), y = WATER + A.above, half = 0.98, first = line[0], last = line[line.length - 1];
  // It begins and ends under water, where the shore takes over.
  const rows: [number, number, number, number, number][] = [
    [first[0] - first[2] * 1.7, y - 0.42, first[1] - first[3] * 1.7, first[2], first[3]], [first[0] - first[2] * 0.9, y, first[1] - first[3] * 0.9, first[2], first[3]],
    ...line.slice(1, -1).map(([x, z, dx, dz]): [number, number, number, number, number] => [x, y, z, dx, dz]),
    [last[0] + last[2] * 0.9, y, last[1] + last[3] * 0.9, last[2], last[3]], [last[0] + last[2] * 1.7, y - 0.42, last[1] + last[3] * 1.7, last[2], last[3]],
  ];
  const positions = new Float32Array(rows.flatMap(([x, h, z, dx, dz]) => [-half - 1.2, -half, half, half + 1.2].flatMap((side, k) => [x - dz * side, k === 0 || k === 3 ? WATER - DEEP - 0.08 : h, z + dx * side]))), indices: number[] = [];
  for (let i = 1; i < rows.length; i++) for (let k = 1; k < 4; k++) { const a = (i - 1) * 4 + k - 1, b = a + 1, c = a + 4, d = c + 1; indices.push(a, b, c, c, b, d); }
  physics.addTerrain({ positions, indices: new Uint32Array(indices) }, false, true);
};

/** Which pad someone stands on, or -1. */
export const raftUnder = (rafts: readonly Raft[], { x, y, z }: { x: number; y: number; z: number }): number =>
  Math.abs(y - WATER - A.above) > 0.12 ? -1 : rafts.findIndex((r) => Math.hypot(r.x - x, r.z - z) < r.size);
