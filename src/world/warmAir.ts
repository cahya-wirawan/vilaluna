// Where the air rises: above pools, where falls come down, and everywhere a little on a windy afternoon. No browser code.
import { CONFIG } from '../config.ts';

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
