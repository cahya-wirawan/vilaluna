// The garden on a floating rock and the way up to it, as plain functions: where its floor lies, and the line that the
// root bridge follows. tools/islandShapes.ts builds stone and roots around them, tools/bake-islands.ts the rest.
import { CONFIG } from '../src/config.ts';
import { noise2 } from '../src/world/noise.ts';

const I = CONFIG.world.islands, G = I.garden, RAD = Math.PI / 180, SEED = I.seed + 7000;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const ROCK = I.rocks.find((r) => r.name === 'garden')!;
/** Height of the garden where it is level. */
export const LEVEL = ROCK.bottom + ROCK.height;
/** A place in the garden, from an angle in degrees and the distance from its middle. */
export const place = (deg: number, off: number): { x: number; z: number } => ({ x: ROCK.x + Math.cos(deg * RAD) * off, z: ROCK.z + Math.sin(deg * RAD) * off });
/** Smallest angle between two directions, in radians. */
export const between = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

const SPRING = I.springs.find((s) => s.from === 'garden')!, out = SPRING.towardDeg * RAD;
export const POOL = { ...place(SPRING.towardDeg, G.pool.off), radius: G.pool.radius, level: LEVEL - G.pool.below, dx: Math.cos(out), dz: Math.sin(out) };
const KNOLL = place(G.knoll.deg, G.knoll.off);
/** Half width of the runnel that leads from the pool to the edge. */
export const RUNNEL = 0.42;

/** The way of the water: metres past the middle of the pool, and to the side. */
export const downstream = (x: number, z: number): { along: number; aside: number } => {
  const dx = x - POOL.x, dz = z - POOL.z, along = dx * POOL.dx + dz * POOL.dz;
  return { along, aside: dz * POOL.dx - dx * POOL.dz + 0.16 * Math.sin(along * 1.7) * smooth(0, 2, along) };
};
/** Height of the water, which sinks a little on its way to the edge. */
export const waterLevel = (x: number, z: number): number => POOL.level - 0.07 * smooth(1.2, 5, downstream(x, z).along);

/** Height of the garden's floor, before the bridge cuts into its edge. */
const openFloor = (x: number, z: number): number => {
  const pool = Math.hypot(x - POOL.x, z - POOL.z) / (POOL.radius * (1 + 0.12 * noise2(x / 1.1, z / 1.1, SEED + 1))), { along, aside } = downstream(x, z), wide = Math.abs(aside) / RUNNEL;
  const rise = G.knoll.height * smooth(G.knoll.radius, 0.6, Math.hypot(x - KNOLL.x, z - KNOLL.z)), shore = Math.max(smooth(2, 1.15, pool), along > 0 ? smooth(2.8, 1.5, wide) : 0);
  // Gently uneven, but level around the water.
  let y = LEVEL + (0.2 * noise2(x / 4.3, z / 4.3, SEED + 2) + 0.07 * noise2(x / 1.5, z / 1.5, SEED + 3)) * (1 - shore) + rise * (1 - shore);
  y -= (G.pool.depth + G.pool.below) * smooth(1.12, 0.45, pool);
  if (along > 0) y = Math.min(y, mix(y, waterLevel(x, z) - 0.13, smooth(1.25, 0.6, wide)));
  return y;
};

/** One step along the bridge: the middle of the path, the unit vector to its right, and how far along it is, 0..1. */
export interface Step { t: number; x: number; y: number; z: number; sx: number; sz: number }
const from = G.bridge, away = Math.hypot(from.x - ROCK.x, from.z - ROCK.z), ENTRY = { x: (from.x - ROCK.x) / away, z: (from.z - ROCK.z) / away };
/** Direction from the garden toward the bridge. */
export const entrance = Math.atan2(ENTRY.z, ENTRY.x);
/** The bridge ends this far from the middle of the garden. */
export const ENDS = 7.3;
/** Length of the bridge as seen from above. */
export const LENGTH = away - ENDS;

export const step = (t: number): Step => {
  const off = away - LENGTH * t, bend = (v: number) => G.bridge.sway * Math.sin(v * Math.PI * 2) * smooth(0, 0.12, v) * smooth(1, 0.88, v), side = bend(t), turn = (bend(t + 0.005) - bend(t - 0.005)) / (0.01 * LENGTH);
  // Along the way in (-ENTRY), right is (ENTRY.z, -ENTRY.x).
  const rx = ENTRY.z, rz = -ENTRY.x, x = ROCK.x + ENTRY.x * off + rx * side, z = ROCK.z + ENTRY.z * off + rz * side, l = Math.hypot(1, turn);
  // It reaches the level of the garden at the rim, and lies flat from there.
  const rim = (away - 8.9) / LENGTH, share = t / rim, line = mix(G.bridge.y - 0.12, LEVEL + 0.02, share) - 4 * G.bridge.sag * share * (1 - share) * (share < 1 ? 1 : 0), top = Math.max(LEVEL + 0.03, openFloor(x, z) + 0.03);
  const h = Math.max(0.5 - Math.abs(line - top), 0) / 0.5, y = Math.min(line, top) - h * h * 0.5 * 0.25 - 0.12 * smooth(0.985, 1, t);
  return { t, x, y, z, sx: (rx + ENTRY.x * turn) / l, sz: (rz + ENTRY.z * turn) / l };
};
/** The bridge from its foot to the garden, in even steps. */
export const walkway = (n: number): Step[] => Array.from({ length: n + 1 }, (_, i) => step(i / n));
/** How far along the bridge a place is. */
export const along = (x: number, z: number): number => (away - ((x - ROCK.x) * ENTRY.x + (z - ROCK.z) * ENTRY.z)) / LENGTH;
/** Height of the garden's floor. Where the bridge arrives, the edge slopes down to meet it, and the roots grow into the ground. */
export const gardenFloor = (x: number, z: number): number => {
  const y = openFloor(x, z), t = along(x, z);
  if (t < 0.8 || t > 1.04) return y;
  const s = step(Math.min(1, t)), aside = Math.abs((x - s.x) * s.sx + (z - s.z) * s.sz);
  return mix(y, Math.min(y, s.y - 0.05), smooth(1.9, 1.15, aside) * smooth(1.04, 0.99, t));
};
