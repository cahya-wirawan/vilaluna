import {
  CompressedArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace,
  type CompressedPixelFormat, type CompressedTexture, type WebGPURenderer,
} from 'three/webgpu';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { quality } from '../core/quality.ts';

/** Layer order inside both arrays. Must match tools/textures.config.mjs. */
export const LAYERS = ['soil', 'moss', 'gravel', 'rock', 'cliff', 'bark'] as const;
export type Layer = (typeof LAYERS)[number];
/** How many files `loadGroundTextures` fetches: two for each layer, and two for the skin. */
export const TEXTURE_FILES = (LAYERS.length + 1) * 2;

interface Scan<T> {
  /** RGB albedo, A height. */
  albedoHeight: T;
  /** RG normal, B roughness, A occlusion. */
  surface: T;
}

export interface GroundTextures extends Scan<CompressedArrayTexture> {
  /** The skin of the grazers. It covers less than a metre, so it is smaller than the others and can't be one of their layers. */
  skin: Scan<CompressedTexture>;
}

/** The same for all of them: they repeat, and stay sharp at a slant. */
const dress = <T extends CompressedTexture>(t: T, srgb: boolean): T => {
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = quality.anisotropy;
  t.needsUpdate = true;
  return t;
};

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
  list.forEach((t) => t.dispose());
  return dress(out, srgb);
};

export const loadGroundTextures = async (renderer: WebGPURenderer, base: string, onFile: () => void): Promise<GroundTextures> => {
  const loader = new KTX2Loader().detectSupport(renderer as never);
  const load = async (name: string, skip: number = quality.skipMips) => {
    const t = await loader.loadAsync(`${base}assets/textures/${name}.ktx2`);
    onFile();
    // Three quarters of a texture are in its largest level. A phone lets go of it here, before the others arrive.
    t.mipmaps = t.mipmaps!.slice(skip);
    return t as CompressedTexture;
  };
  const [ah, nra, skinColour, skinSurface] = await Promise.all([
    Promise.all(LAYERS.map((l) => load(`${l}_ah`))),
    Promise.all(LAYERS.map((l) => load(`${l}_nra`))),
    load('grazer_skin_ah', 0),
    load('grazer_skin_nra', 0),
  ]);
  loader.dispose();
  return { albedoHeight: stack(ah, true), surface: stack(nra, false), skin: { albedoHeight: dress(skinColour, true), surface: dress(skinSurface, false) } };
};
