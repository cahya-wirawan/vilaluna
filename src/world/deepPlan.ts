/** What grows and shines below the ponds of the fen. Written by tools/bake-deep.ts. Lengths in metres, turns in radians, and `own` a number of each one's own, 0..1. */
export interface DeepPlan {
  /** Ribbon weed: foot xyz, height, turn, half its width, own, how much of the sky it sees. */
  weeds: number[][];
  /** Tufts of sea grass: foot xyz, height, turn, own, sky. */
  grass: number[][];
  /** Shelves that grow out of the walls: xyz, the way they point (x, z), radius, own, sky. */
  fans: number[][];
  /** Water bells: foot xyz, height of the stalk, radius of the bell, turn, own, sky. The first ones are the singing bells, from the lowest note to the highest. */
  bells: number[][];
  /** How many of them sing. */
  voices: number;
  /** Anemones: foot xyz, normal xyz, height, own, sky. */
  anemones: number[][];
  /** Roots of the elder that grows above the hall: points along each one, xyz and radius. */
  roots: number[][][];
  /** Where bubbles rise from the ground: xyz, and the height where they stop. */
  vents: number[][];
}

/** The colour of something by its own number: which two of the four it lies between, and how far on. The shaders do the same, see deepMaterials.ts. */
export const hueShare = (own: number): [from: number, to: number, share: number] => {
  const k = (own - Math.floor(own)) * 3, smooth = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (k - a) / (b - a))); return t * t * (3 - 2 * t); };
  return k < 1.2 ? [0, 1, smooth(0.2, 0.9)] : k < 2.25 ? [1, 2, smooth(1.2, 1.9)] : [2, 3, smooth(2.25, 2.85)];
};

type Place = { x: number; y: number; z: number };

/** Middle of a bell. `row`: from the plan. The bells bend a little to the side, see deepMaterials.ts. */
export const bellHeart = ([x, y, z, height, radius, turn]: number[]): Place => ({ x: x + Math.sin(turn) * height * 0.16, y: y + height + radius * 1.05, z: z + Math.cos(turn) * height * 0.16 });

/** What a ray from the eye meets first within `reach` among round things: its index, or -1. */
export const nearestOn = (list: readonly (Place & { r: number })[], eye: Place, ahead: Place, reach: number): number => {
  let best = -1, least = 1e9;
  list.forEach((o, i) => {
    const dx = o.x - eye.x, dy = o.y - eye.y, dz = o.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
    if (along < 0 || along > reach + o.r) return;
    const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
    if (off < o.r && along + off * 2 < least) { least = along + off * 2; best = i; }
  });
  return best;
};
