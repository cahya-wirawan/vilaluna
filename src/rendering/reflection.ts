import { Frustum, HalfFloatType, LinearFilter, Matrix4, PerspectiveCamera, Plane, RenderTarget, Vector2, Vector3, Vector4, WebGPUCoordinateSystem, type Object3D, type Scene, type WebGPURenderer } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { quality } from '../core/quality.ts';
import type { Sun } from './sun.ts';

/** Render layer seen only by the mirror camera. */
const LAYER = 4;

/** Shows an object in reflections, or stops showing it. Its other layers stay as they are. */
export const reflectIn = (object: Object3D, on = true): void => {
  if (on) object.layers.enable(LAYER);
  else object.layers.disable(LAYER);
};

/**
 * Mirror image of the world in one level water surface at a time. It draws simplified trees and
 * terrain at a fraction of the resolution; ripples hide the difference.
 */
export class Reflection {
  readonly enabled = quality.reflection > 0;
  readonly target = new RenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
  /** Turns a point in the world into its place in the picture. */
  readonly matrix = uniform(new Matrix4());
  /** Height of the mirrored surface, and how much of the picture to show. */
  readonly level = uniform(-1000);
  readonly weight = uniform(0);
  readonly camera = new PerspectiveCamera();
  readonly frustum = new Frustum();
  active = false;
  private readonly size = new Vector2();
  private readonly product = new Matrix4();
  private readonly crop = new Matrix4();
  private readonly plane = new Plane();
  private readonly clip = new Vector4();
  private readonly corner = new Vector4();

  constructor() {
    this.target.texture.name = 'reflection';
    this.camera.layers.set(LAYER);
    this.camera.rotation.order = 'YXZ';
  }

  /**
   * Points the mirror camera at a round patch of water. Must run before plants and terrain are
   * culled: `frustum` holds only what can show up inside that patch.
   */
  aim(view: PerspectiveCamera, level: number, patch: { x: number; z: number; radius: number }): void {
    const c = this.camera, w = view.matrixWorld.elements;
    this.level.value = level;
    c.position.set(w[12], 2 * level - w[13], w[14]);
    c.rotation.set(-view.rotation.x, view.rotation.y, 0);
    c.near = view.near;
    c.far = view.far;
    c.coordinateSystem = view.coordinateSystem;
    c.updateMatrixWorld(true);
    c.projectionMatrix.copy(view.projectionMatrix);
    this.matrix.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.product.copy(this.matrix.value).premultiply(this.narrow(level, patch)), c.coordinateSystem);
    this.frustum.planes[5].setComponents(0, 1, 0, -level); // nothing below the water

    // Tilt the near plane onto the water, so nothing below the surface is drawn.
    // Eric Lengyel, "Oblique View Frustum Depth Projection and Clipping".
    this.plane.setFromNormalAndCoplanarPoint(new Vector3(0, 1, 0), new Vector3(0, level - 0.02, 0)).applyMatrix4(c.matrixWorldInverse);
    const p = c.projectionMatrix.elements, clip = this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    this.corner.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(1 / clip.dot(this.corner));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = c.coordinateSystem === WebGPUCoordinateSystem ? clip.z : clip.z + 1;
    p[14] = clip.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }

  /** Zooms the view in on the patch of water, as seen on screen. */
  private narrow(level: number, patch: { x: number; z: number; radius: number }): Matrix4 {
    const N = 24, NEAR = 0.05, MARGIN = 0.06; // ripples reach a little past the edge
    let left = 1, right = -1, bottom = 1, top = -1;
    const add = (x: number, y: number, w: number) => {
      left = Math.min(left, x / w); right = Math.max(right, x / w); bottom = Math.min(bottom, y / w); top = Math.max(top, y / w);
    };
    const at = (i: number, to: Vector4) => {
      const a = (i / N) * Math.PI * 2;
      return to.set(patch.x + Math.cos(a) * patch.radius, level, patch.z + Math.sin(a) * patch.radius, 1).applyMatrix4(this.matrix.value);
    };
    for (let i = 0; i < N; i++) {
      const p = at(i, this.clip), q = at(i + 1, this.corner);
      if (p.w > NEAR) add(p.x, p.y, p.w);
      if (p.w > NEAR !== q.w > NEAR) { // the rim passes behind the camera here
        const t = (NEAR - p.w) / (q.w - p.w);
        add(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, NEAR);
      }
    }
    left = Math.max(-1, left - MARGIN); right = Math.min(1, right + MARGIN); bottom = Math.max(-1, bottom - MARGIN); top = Math.min(1, top + MARGIN);
    if (right - left < 0.01 || top - bottom < 0.01) return this.crop.identity();
    const w = (right - left) / 2, h = (top - bottom) / 2;
    return this.crop.set(1 / w, 0, 0, -(left + right) / 2 / w, 0, 1 / h, 0, -(bottom + top) / 2 / h, 0, 0, 1, 0, 0, 0, 0, 1);
  }

  render(renderer: WebGPURenderer, scene: Scene, sun: Sun): void {
    if (!this.active) return;
    renderer.getDrawingBufferSize(this.size);
    this.target.setSize(Math.round(this.size.x * quality.reflection), Math.round(this.size.y * quality.reflection));
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    // Shadows from the last frame are good enough here, and drawing them twice would be a waste.
    sun.hold(() => renderer.render(scene, this.camera));
    renderer.setRenderTarget(before);
  }
}
