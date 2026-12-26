import type { Node } from 'three/webgpu';
import { exp, int, Loop, renderGroup, uniform, uniformArray } from 'three/tsl';

/**
 * A list of numbers that is the same for everything in a picture. By default Three.js gives every object a copy of its own
 * and uploads it again for each draw call. In this group there is one copy, uploaded once for each picture.
 */
export const sharedArray = ((values: never[], type: never) => (uniformArray(values, type) as unknown as { setGroup(g: unknown): unknown }).setGroup(renderGroup)) as unknown as typeof uniformArray;

/** How many entries of such a list matter right now. Loops stop there, so what is not going on costs nothing. */
export const sharedCount = () => {
  const node = uniform(0, 'int');
  (node as unknown as { setGroup(g: unknown): unknown }).setGroup(renderGroup);
  return node;
};

/**
 * Goes through the first `count` entries in the shader itself. A plain `for` would write its body out once for each entry, in
 * every place that uses it, and long shaders are slow even where they are skipped.
 */
export const each = (count: Node<'int'>, body: (i: Node<'int'>) => void): void => void Loop({ start: int(0), end: count, type: 'int', condition: '<' }, ({ i }) => body(i as unknown as Node<'int'>));

/** The number of entries up to the last one that is still going on. */
export const upTo = <T>(list: readonly T[], going: (entry: T, index: number) => boolean): number => list.reduce((most, entry, i) => (going(entry, i) ? i + 1 : most), 0);

/** 1 at zero, and a soft fall to both sides. `pow(x, 2)` is not defined below zero: some graphics cards then answer with nonsense. */
export const hill = (x: Node<'float'>): Node<'float'> => exp(x.mul(x).negate());
