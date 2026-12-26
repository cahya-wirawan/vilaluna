// The resting skeleton of a moss-backed grazer. tools/bake-animals.ts sculpts the body around it, and
// the game bends it. Pure data: metres, feet at y = 0, nose toward -Z, +X is the animal's right side.

export type Point = [number, number, number];

const SKULL: Point = [0, 2.32, -2.5];
/** The head is drawn a little larger than life. It makes the animal look young and mild. */
export const HEAD_SCALE = 1.24;
export const onHead = ([x, y, z]: Point): Point => [x * HEAD_SCALE, SKULL[1] + (y - SKULL[1]) * HEAD_SCALE, SKULL[2] + (z - SKULL[2]) * HEAD_SCALE];

/** Joint name, resting place, and the joint it hangs from. */
const TABLE: [name: string, at: Point, parent: string][] = [
  ['hips', [0, 1.42, 0.75], ''],
  ['chest', [0, 1.46, -0.55], 'hips'],
  ['neck0', [0, 1.55, -1.12], 'chest'],
  ['neck1', [0, 1.66, -1.45], 'neck0'],
  ['neck2', [0, 1.8, -1.76], 'neck1'],
  ['neck3', [0, 1.97, -2.04], 'neck2'],
  ['neck4', [0, 2.15, -2.29], 'neck3'],
  ['head', SKULL, 'neck4'],
  ['jaw', onHead([0, 2.25, -2.64]), 'head'],
  ['fanL', onHead([-0.125, 2.462, -2.5]), 'head'],
  ['fanR', onHead([0.125, 2.462, -2.5]), 'head'],
  ['tail0', [0, 1.42, 1.5], 'hips'],
  ['tail1', [0, 1.22, 1.85], 'tail0'],
  ['tail2', [0, 0.98, 2.12], 'tail1'],
  ['foreL0', [-0.34, 1.28, -0.82], 'chest'], ['foreL1', [-0.4, 0.74, -0.64], 'foreL0'], ['foreL2', [-0.4, 0.24, -0.86], 'foreL1'],
  ['foreR0', [0.34, 1.28, -0.82], 'chest'], ['foreR1', [0.4, 0.74, -0.64], 'foreR0'], ['foreR2', [0.4, 0.24, -0.86], 'foreR1'],
  ['hindL0', [-0.32, 1.22, 0.98], 'hips'], ['hindL1', [-0.4, 0.72, 0.72], 'hindL0'], ['hindL2', [-0.4, 0.24, 1.06], 'hindL1'],
  ['hindR0', [0.32, 1.22, 0.98], 'hips'], ['hindR1', [0.4, 0.72, 0.72], 'hindR0'], ['hindR2', [0.4, 0.24, 1.06], 'hindR1'],
];

export const JOINTS: Point[] = TABLE.map(([, at]) => at);
export const JOINT_COUNT = TABLE.length;
export const joint = (name: string): number => {
  const i = TABLE.findIndex(([n]) => n === name);
  if (i < 0) throw new Error(`No joint called ${name}`);
  return i;
};

/** Eyeballs: centre of the right one, and the radius. The left one mirrors it. */
export const EYE = { at: onHead([0.112, 2.4, -2.765]), radius: 0.057 };
/** Middle of the lips, where the animal touches what it eats. */
export const LIPS: Point = onHead([0, 2.17, -3.08]);
/** The top of the nose, where a moth can sit. */
export const NOSE: Point = onHead([0, 2.455, -2.96]);
/** Where the feet stand when the animal is at ease: front left, front right, hind left, hind right. */
export const FEET: Point[] = [[-0.4, 0, -0.9], [0.4, 0, -0.9], [-0.4, 0, 1.02], [0.4, 0, 1.02]];
