import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat } from 'three/webgpu';
import { qualityName } from '../core/quality.ts';
import { params } from '../core/flags.ts';
import { vegetationPixels, type VegetationKind } from './vegetationPixels.ts';

// Keep light exactly as before. Other presets use at most three tiny RGBA8 maps, shared by all instances,
// including the floating islands. No KTX2 transcode, array expansion, new request or startup progress item.
const shared = new Map<VegetationKind, DataTexture>();
export const vegetationTexture = (kind: VegetationKind): DataTexture | undefined => {
  if (qualityName === 'light' || params.has('plainvegetation')) return undefined;
  const existing = shared.get(kind);
  if (existing) return existing;
  const size = qualityName === 'high' ? 256 : 128;
  const t = new DataTexture(vegetationPixels(kind, size), size, size, RGBAFormat);
  t.name = `vegetation:${kind}`;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.colorSpace = NoColorSpace;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  shared.set(kind, t);
  return t;
};
