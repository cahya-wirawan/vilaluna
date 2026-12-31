// The parts of the great bud: sepals around petals, a few leaves on the ground, and fine threads within. How each of them bends
// is worked out in the shader, because it changes while the bud opens. Pure data, without a browser.
import { random } from './noise.ts';

/** sepal: green, outside. petal: soft, inside. leaf: on the ground around it. thread: fine, with a light at its tip. */
export const BUD = { sepal: 0, petal: 1, leaf: 2, thread: 3 } as const;

/** How long the longest petals are, from the root over the shoulder of the closed bud to its tip, in metres. */
export const ARC = 3.2;

export interface BudParts {
  /** For every point: 0..1 from the root to the tip, -1..1 across, and the direction in which this part grows, in radians. */
  position: number[];
  /** Kind, chance, length and half of its width, for a bud of full size. */
  part: number[];
  index: number[];
}

export const shapeBud = (): BudParts => {
  const out: BudParts = { position: [], part: [], index: [] }, rnd = random(4711), vary = (by: number) => 1 + (rnd() - 0.5) * 2 * by;
  const blade = (kind: number, turn: number, long: number, wide: number, along: number, across: number) => {
    const base = out.position.length / 3, chance = rnd();
    for (let i = 0; i <= along; i++) for (let k = 0; k <= across; k++) {
      out.position.push(i / along, (k / across) * 2 - 1, turn);
      out.part.push(kind, chance, long, wide);
      if (i && k) { const p = base + i * (across + 1) + k; out.index.push(p - across - 2, p - 1, p - across - 1, p - across - 1, p - 1, p); }
    }
  };
  const TAU = Math.PI * 2;
  for (let i = 0; i < 6; i++) blade(BUD.petal, (i / 6) * TAU + 0.06 * (rnd() - 0.5), ARC, 0.78 * vary(0.05), 18, 6);
  // A second ring within, which stays a little steeper, like the rim of a nest.
  for (let i = 0; i < 6; i++) blade(BUD.petal, ((i + 0.5) / 6) * TAU + 0.12 * (rnd() - 0.5), 2.45 * vary(0.04), 0.66 * vary(0.06), 14, 6);
  for (let i = 0; i < 5; i++) blade(BUD.sepal, ((i + 0.5) / 5) * TAU + 0.1 * (rnd() - 0.5), 2.5 * vary(0.07), 0.8 * vary(0.05), 16, 6);
  for (let i = 0; i < 12; i++) blade(BUD.leaf, (i / 12) * TAU + 0.4 * (rnd() - 0.5), 1.35 * vary(0.25), 0.25 * vary(0.2), 8, 2);
  for (let i = 0; i < 30; i++) blade(BUD.thread, (i / 30) * TAU + 0.15 * (rnd() - 0.5), 0.6 * vary(0.3), 0.01, 6, 1);
  return out;
};
