// Leaves are stored in few bytes: there are hundreds of thousands of corners, and phones have little memory for them.
import { BufferAttribute } from 'three/webgpu';

/** Attributes are stored between -1 and 1. The largest leaf, and the outline of the fan, are so many times as large; the shader makes up for it. */
export const LEAF_SIZE = 4, LEAF_FAN = 2;

const pack = <T extends Int8Array | Int16Array>(out: T, values: ArrayLike<number>, most: number): T => {
  for (let i = 0; i < values.length; i++) out[i] = Math.round(Math.max(-1, Math.min(1, values[i])) * most);
  return out;
};
/** For numbers between -1 and 1: a byte each, or two where a two-hundredth is too coarse. */
export const inBytes = (values: ArrayLike<number>, size: number): BufferAttribute => new BufferAttribute(pack(new Int8Array(values.length), values, 127), size, true);
export const inShorts = (values: ArrayLike<number>, size: number): BufferAttribute => new BufferAttribute(pack(new Int16Array(values.length), values, 32767), size, true);
/** A list of triangles, in half the space where the corners can be counted in 16 bits. */
export const asIndex = (values: ArrayLike<number>, corners: number): BufferAttribute => new BufferAttribute(corners < 65535 ? Uint16Array.from(values) : Uint32Array.from(values), 1);
