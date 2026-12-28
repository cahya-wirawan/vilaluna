import type { Node } from 'three/webgpu';
import { fwidth, sin, smoothstep } from 'three/tsl';
import { flags } from '../core/flags.ts';
import { qualityName } from '../core/quality.ts';

type Float = Node<'float'>;
export const wildlifeDetail = qualityName !== 'light' && !flags.plainWildlife;
export const skinDetail = qualityName !== 'light' && !flags.plainSkin;

/** Body-local fibre ridges. Fade once their frequency approaches a pixel to avoid shimmer.
 * Returns a signed, bounded value in [-1, 1]. No additional texture allocation or reads.
 */
export const fibres = (u: Float, v: Float): Float => {
  const phase = u.add(sin(v).mul(0.65)).toVar();
  const fade = smoothstep(1.7, 0.45, fwidth(phase)).toVar();
  return sin(phase).mul(fade) as unknown as Float;
};
