// Where the air rises: above pools, where falls come down, along the flanks of floating rocks, and everywhere a little on a windy
// afternoon. No browser code.
import { CONFIG } from '../config.ts';
import type { IslandPlan } from './islands.ts';
import type { CollisionMesh } from './physics.ts';
import { SKY_ROCKS } from './skyPlan.ts';

const W = CONFIG.glide.warm;
type Place = { x: number; y: number; z: number };
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Share of the full lift at a place, 0..1. `falls`: where water comes down. */
export const warmAt = ({ x, y, z }: Place, falls: readonly Place[]): number => {
  let most = 0;
  const column = (d: number, level: number, share: number) => { const up = y - level; if (up > -0.5 && up < W.high && d < W.beside) most = Math.max(most, share * smooth(W.beside, 0, d) * smooth(W.high, W.high * 0.72, up)); };
  // Small pools have less of it.
  for (const p of CONFIG.world.pools) column(Math.max(0, Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) - 1) * Math.min(p.rx, p.rz), p.level, Math.min(1, 0.45 + Math.min(p.rx, p.rz) / 14));
  for (const f of falls) column(Math.max(0, Math.hypot(x - f.x, z - f.z) - 2.5), f.y, 0.8);
  return most;
};

/** Outline of a rock as seen from above: how far it reaches in each of a few directions, and the heights between which air climbs beside it. */
export interface Flank { x: number; z: number; low: number; top: number; out: Float32Array }
const SIDES = 40, F = CONFIG.skyRocks.flank;

/** For the eight rocks that have something to find, and for the one above the clouds. `shape`: what rock `i` looks like. */
export const flanksOf = ({ items }: Pick<IslandPlan, 'items'>, shape: (rock: number) => CollisionMesh): Flank[] => items.flatMap(({ name }, i) => (i < SKY_ROCKS.length || name === 'dawn' ? [i] : [])).map((i) => {
  const { x, y, z } = items[i], out = new Float32Array(SIDES), { positions: p } = shape(i);
  let top = -Infinity;
  for (let k = 0; k < p.length; k += 3) {
    const dx = p[k] - x, dz = p[k + 2] - z, d = Math.hypot(dx, dz), a = (Math.atan2(dz, dx) / (Math.PI * 2) + 1) * SIDES, side = Math.round(a) % SIDES;
    top = Math.max(top, p[k + 1]);
    // A corner counts for the directions beside it as well.
    for (const s of [side, (side + 1) % SIDES, (side + SIDES - 1) % SIDES]) out[s] = Math.max(out[s], d);
  }
  return { x, z, low: y - F.below, top, out };
});

/** Air that climbs along the rocks, 0..1. Above their tops it is calm, so that people can come down there. */
export const flankAt = ({ x, y, z }: Place, flanks: readonly Flank[]): number => {
  let most = 0;
  for (const { x: mx, z: mz, low, top, out } of flanks) {
    if (y < low - 4 || y > top + F.above) continue;
    const dx = x - mx, dz = z - mz, d = Math.hypot(dx, dz);
    if (d > 45) continue;
    const a = (Math.atan2(dz, dx) / (Math.PI * 2) + 1) * SIDES, i = Math.floor(a), t = a - i, edge = out[i % SIDES] + (out[(i + 1) % SIDES] - out[i % SIDES]) * t, off = d - edge;
    // Below the overhang it climbs too, and gets out from under it.
    most = Math.max(most, smooth(F.beside, F.beside * 0.45, off) * (y > top - 1.5 ? smooth(-1.5, 1, off) : smooth(-9, -3, off)) * smooth(low - 4, low + 3, y) * smooth(top + F.above, top + F.above * 0.4, y));
  }
  return most;
};
