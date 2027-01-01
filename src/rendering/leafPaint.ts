// The colours on somebody's own parasol leaf. They are painted once into a small picture, which the material of these leaves looks up.
// The shapes come from src/journal/leafPaint.ts, and the journal shows the same ones.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, SRGBColorSpace, UnsignedByteType } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { PAINT_FROM, PAINT_TO, paintGround, paintLayers, type Shares } from '../journal/leafPaint.ts';

const size = quality.leafPaint, W = CONFIG.ownLeaf.paint.reach;

/** Seen from above, from -`reach` to `reach` metres around the heart of the leaf. Alpha: how much colour there is. */
export const paintMap = new DataTexture(new Uint8Array(size * size * 4), size, size, RGBAFormat, UnsignedByteType);
paintMap.name = 'leafpaint';
paintMap.colorSpace = SRGBColorSpace;
paintMap.generateMipmaps = true;
paintMap.minFilter = LinearMipmapLinearFilter;
paintMap.magFilter = LinearFilter;
paintMap.anisotropy = quality.anisotropy;
paintMap.needsUpdate = true;

let last = '';
/** Paints the leaf anew. `shares`: how much of each chapter of the journal is filled, 0..1. */
export const paintLeaf = (shares: Shares): void => {
  const layers = paintLayers(shares), now = JSON.stringify(shares);
  if (now === last) return;
  last = now;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return;
  // The shapes are in hundredths of the radius of a leaf.
  const k = (size / 2) * (CONFIG.ownLeaf.paint.radius / W) / 100;
  c.setTransform(k, 0, 0, k, size / 2, size / 2);
  c.lineCap = c.lineJoin = 'round'; // as in the journal
  // A breath of each colour lies all over its field. Otherwise dark rims would show from far away, where pixels are mixed.
  for (const { d, fill, fade, line, wide, alpha } of [...paintGround, ...layers]) {
    const path = new Path2D(d);
    c.globalAlpha = alpha;
    if (fade) {
      const colours = c.createRadialGradient(0, 0, PAINT_FROM, 0, 0, PAINT_TO);
      fade.forEach((f, i) => colours.addColorStop(i, f));
      c.fillStyle = colours;
      c.fill(path);
    } else if (fill) { c.fillStyle = fill; c.fill(path); }
    if (line) { c.strokeStyle = line; c.lineWidth = wide ?? 1; c.stroke(path); }
  }
  (paintMap.image.data as Uint8Array).set(c.getImageData(0, 0, size, size).data);
  paintMap.needsUpdate = true;
};
