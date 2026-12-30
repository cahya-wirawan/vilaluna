// The great arch over the lake in the Lowfen, as a line from one tower to the other. The bake builds the stone around it, and the
// game asks it whether somebody stands up there.
import { CONFIG } from '../config.ts';

const A = CONFIG.world.islands.arch;
export interface ArchPoint { x: number; y: number; z: number; /** Half the width of the stone. */ r: number }

/** A point in the middle of the stone, `t` from 0 at one foot to 1 at the other. It is steepest at its feet and wanders a little to the sides. */
export const archAt = (t: number): ArchPoint => {
  const { from, to, rise, radius } = A, u = Math.min(1, Math.max(-1, 2 * (t + 0.055 * Math.sin(Math.PI * t)) - 1)), up = Math.pow(1 - Math.abs(u) ** 2.35, 0.64);
  const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz), side = Math.sin(Math.PI * t) * (2.6 * Math.sin(t * 5.4 + 0.5) - 0.8);
  return { x: from.x + dx * t - (dz / l) * side, y: from.y + (to.y - from.y) * t + rise * up, z: from.z + dz * t + (dx / l) * side, r: radius * (0.8 + 0.85 * Math.abs(u) ** 2.4) };
};

/** The nearest place along the arch, seen from above. */
export const alongArch = (x: number, z: number): number => {
  const { from, to } = A, dx = to.x - from.x, dz = to.z - from.z;
  return Math.min(1, Math.max(0, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz)));
};

/** Somebody is on top of the arch, or just above it. */
export const onArch = ({ x, y, z }: { x: number; y: number; z: number }): boolean => {
  const t = alongArch(x, z), p = archAt(t);
  return t > 0.04 && t < 0.96 && Math.hypot(x - p.x, z - p.z) < p.r + 1.5 && y > p.y - 0.5 && y < p.y + 6;
};
