// The air over the valley of clouds. At the edge of the Windmoor the wind climbs up the cliffs, and above the clouds it carries whoever
// hangs below a leaf, so that nobody sinks into them. Further out it blows them back. No browser code.
import { CONFIG } from '../config.ts';
import { baseHeight, valeDistance } from './terrainShape.ts';

const A = CONFIG.glide.clouds, LEVEL = CONFIG.world.vale.clouds, LINE: readonly (readonly [number, number])[] = A.fence, [FIRST] = LINE, LAST = LINE[LINE.length - 1];
/** The same with the strip of land before the edge, where the air rises already. */
const AREA: readonly (readonly [number, number])[] = [...LINE, [LAST[0] - A.inland, LAST[1]], [FIRST[0] - A.inland, FIRST[1]]];
type Place = { x: number; y: number; z: number };
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Whether a place lies within the air that one can sail through, which begins on the land. */
const within = (x: number, z: number): boolean => {
  let odd = false;
  for (let i = 0, j = AREA.length - 1; i < AREA.length; j = i++) {
    const [ax, az] = AREA[i], [bx, bz] = AREA[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
/** Here only those who walk are kept from falling. Whoever hangs below a leaf gets out over the clouds. */
export const cloudGate = (x: number, z: number): boolean => x > 140 && valeDistance(x, z) > -6 && within(x, z);

/** What the air does with somebody above the clouds. */
export interface CloudAir {
  /** Nobody sinks below this height. */
  floor: number;
  /** Top of the clouds. They send a voice back, as the ground does. */
  clouds: number;
  /** The wind that blows them back from far out, in m/s. */
  x: number; z: number;
  /** How much of that wind there is, 0..1. */
  back: number;
}
/** Null above land that one can walk on. */
export const cloudAirAt = ({ x, z }: Place): CloudAir | null => {
  if (x < 140) return null;
  const v = valeDistance(x, z);
  if (v < A.rim.from || !within(x, z)) return null;
  // Each part of the line pushes, the closest one most, so that the wind doesn't change its direction at once in a corner.
  let nx = 0, nz = 0;
  for (let i = 1; i < LINE.length; i++) {
    const [ax, az] = LINE[i - 1], [bx, bz] = LINE[i], t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)), ox = x - ax - (bx - ax) * t, oz = z - az - (bz - az) * t, l = Math.hypot(ox, oz) || 1;
    const near = 1 - smooth(A.back.keeps, A.back.from, l);
    nx += (ox / l) * near;
    nz += (oz / l) * near;
  }
  const l = Math.hypot(nx, nz), most = l > 1 ? 1 / l : 1;
  // Right beside the edge the line begins on land, and nobody has to be blown anywhere.
  const share = smooth(2, 12, v), back = Math.min(1, l) * share, open = smooth(3, A.rim.to, v), push = A.back.push * most * share;
  return { floor: mix(Math.max(baseHeight(x, z), A.rim.level) + A.rim.above, LEVEL + A.above, open), clouds: LEVEL + A.top, x: nx * push, z: nz * push, back };
};

/** How fast the air rises, in m/s: strong along the edge, and a little everywhere above the clouds. */
export const edgeLift = ({ x, y, z }: Place): number => {
  if (x < 140 || y < LEVEL || y > A.high) return 0;
  const v = valeDistance(x, z);
  if (v < A.begins || !within(x, z)) return 0;
  return Math.max(A.up * smooth(A.begins, A.full, v) * (1 - smooth(A.beside * 0.4, A.beside, v)), A.over * smooth(0, 10, v)) * (1 - smooth(A.high * 0.78, A.high, y));
};
