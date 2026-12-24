/** What grows and hangs in the hidden cave. Written by tools/bake-cave.ts. */
export interface CavePlan {
  /** The crystals that sing, from the lowest note to the highest: foot, direction, length and radius. */
  voices: { x: number; y: number; z: number; ax: number; ay: number; az: number; length: number; radius: number }[];
  /** All crystals, the singing ones first: foot xyz, direction xyz, length, radius, turn, which voice they belong to, a number of their own (0..1). */
  crystals: number[][];
  /** Stones that drip: foot xyz, length, radius, lean x and z, a number of their own. Those with a length above 0 grow up, the others hang down. */
  drips: number[][];
  /** Roots of the great tree: points along each one, xyz and radius. */
  roots: number[][][];
  /** Where drops fall from: tip xyz, and the height where they land. */
  tips: number[][];
}

/** The singing crystal at a place on its surface, or -1. */
export const crystalAt = ({ voices }: CavePlan, p: { x: number; y: number; z: number }): number =>
  voices.findIndex((v) => {
    const up = (p.x - v.x) * v.ax + (p.y - v.y) * v.ay + (p.z - v.z) * v.az;
    return up > -0.2 && up < v.length + 0.25 && Math.hypot(p.x - v.x - v.ax * up, p.y - v.y - v.ay * up, p.z - v.z - v.az * up) < v.radius + 0.2;
  });
