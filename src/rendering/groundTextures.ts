import {
  CompressedArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace,
  type CompressedPixelFormat, type CompressedTexture, type WebGPURenderer,
} from 'three/webgpu';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { quality } from '../core/quality.ts';

/** Layer order inside both arrays. Downloaded layers first (tools/textures.config.mjs), then original layers. */
export const LAYERS = ['soil', 'moss', 'gravel', 'rock', 'cliff', 'bark', 'grazer_skin'] as const;
export type Layer = (typeof LAYERS)[number];

export interface GroundTextures {
  /** RGB albedo, A height. */
  albedoHeight: CompressedArrayTexture;
  /** RG normal, B roughness, A occlusion. */
  surface: CompressedArrayTexture;
}

/** Joins same-sized compressed textures into one array. */
const stack = (list: CompressedTexture[], srgb: boolean): CompressedArrayTexture => {
  const first = list[0];
  const levels = first.mipmaps!.map((level, i) => {
    const parts = list.map((t) => t.mipmaps![i].data as Uint8Array);
    const data = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
    let offset = 0;
    for (const p of parts) { data.set(p, offset); offset += p.byteLength; }
    return { data, width: level.width, height: level.height };
  });
  const out = new CompressedArrayTexture(levels as never, levels[0].width, levels[0].height, list.length, first.format as CompressedPixelFormat);
  out.type = first.type;
  out.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  out.wrapS = out.wrapT = RepeatWrapping;
  out.magFilter = LinearFilter;
  out.minFilter = LinearMipmapLinearFilter;
  out.anisotropy = quality.anisotropy;
  out.needsUpdate = true;
  list.forEach((t) => t.dispose());
  return out;
};

export const loadGroundTextures = async (renderer: WebGPURenderer, base: string, onFile: () => void): Promise<GroundTextures> => {
  const loader = new KTX2Loader().detectSupport(renderer as never);
  const load = async (name: string) => {
    const t = await loader.loadAsync(`${base}assets/textures/${name}.ktx2`);
    onFile();
    // Three quarters of a texture are in its largest level. A phone lets go of it here, before the others arrive.
    t.mipmaps = t.mipmaps!.slice(quality.skipMips);
    return t as CompressedTexture;
  };
  const [ah, nra] = await Promise.all([
    Promise.all(LAYERS.map((l) => load(`${l}_ah`))),
    Promise.all(LAYERS.map((l) => load(`${l}_nra`))),
  ]);
  loader.dispose();
  return { albedoHeight: stack(ah, true), surface: stack(nra, false) };
};
