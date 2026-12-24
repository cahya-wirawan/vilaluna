import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Unpacks a map written by the bake tools: `size` x `size` texels of four half floats. */
export const unpackMap = async (packed: ArrayBuffer, size: number): Promise<ArrayBuffer> => {
  await MeshoptDecoder.ready;
  const out = new Uint8Array(size * size * 8);
  MeshoptDecoder.decodeVertexBuffer(out, size * size, 8, new Uint8Array(packed));
  return out.buffer;
};
