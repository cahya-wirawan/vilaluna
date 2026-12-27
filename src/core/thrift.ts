import type { Camera, Frustum, InstancedBufferGeometry, Mesh, Object3D } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality, qualityName } from './quality.ts';

const T = CONFIG.thrift;

/** Triangles that the camera sees, without shadows and mirror images. */
export const trianglesIn = (scene: Object3D, camera: Camera, frustum: Frustum): number => {
  let sum = 0;
  const visit = (o: Object3D): void => {
    if (!o.visible) return;
    const { geometry: g, isMesh } = o as Mesh;
    if (isMesh && o.layers.test(camera.layers) && (!o.frustumCulled || frustum.intersectsObject(o))) {
      const n = (g.index ?? g.getAttribute('position')).count, copies = (o as Mesh & { count?: number }).count ?? 1, many = (g as InstancedBufferGeometry).isInstancedBufferGeometry ? (g as InstancedBufferGeometry).instanceCount : 1;
      sum += (Math.min(n, g.drawRange.count) / 3) * copies * many;
    }
    for (const c of o.children) visit(c);
  };
  visit(scene);
  return sum;
};

/**
 * Keeps the number of triangles below its limit, whatever the player plants. Plants hand over to
 * their simpler shapes a little sooner while a view is too rich, and go back to normal afterwards.
 */
class Thrift {
  /** Distances to plants are multiplied by this, 1 or more. */
  value = 1;
  /** True while draw calls run short. */
  lean = false;
  private wait = 0;
  private calls = 0;
  private rest = 0;

  /** After each frame: how many draw calls it took, with all shadows and mirror images. */
  drawn(calls: number): void {
    this.calls = Math.max(this.calls, calls);
  }

  /** `count`: how many triangles are in view now. Asked a few times per second. */
  update(dt: number, count: () => number): void {
    if (qualityName === 'high' || (this.wait += dt) < T.every) return;
    const share = count() / quality.triangles, passed = Math.min(1, this.wait);
    this.wait = 0;
    // Shadow maps take turns, so look at the most in a while. Stay lean for some time, or plants would come and go in the mirror.
    if (this.calls > T.calls) { this.lean = true; this.rest = 0; } else if (this.lean && (this.rest += passed) > 6 && this.calls < T.calls - T.spare) this.lean = false;
    this.calls = 0;
    if (share > T.above) this.value = Math.min(T.most, this.value + passed * T.pace * Math.min(4, 1 + (share - T.above) * 40));
    else if (share < T.below) this.value = Math.max(1, this.value - passed * T.back);
  }
}

export const thrift = new Thrift();
