// Somebody looks at a postcard, and steps into it: the camera stands where a friend's camera stood, and then glides to the player's own eyes.
// Meanwhile the player already stands where that leads. No browser code, so tools/test-postcard.ts can run it.
import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Postcard, View } from './postcard.ts';

const P = CONFIG.postcard, RAD = Math.PI / 180;
const half = (deg: number) => Math.tan((deg * RAD) / 2), whole = (tan: number) => (Math.atan(tan) * 2) / RAD, ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** What a friend's picture covers of a screen, in pixels, and the angle from top to bottom that shows exactly that picture inside of it. */
export const frameOn = ({ fov, shape }: Pick<View, 'fov' | 'shape'>, screen: { width: number; height: number }): { width: number; height: number; fov: number } => {
  const F = P.frame, wide = screen.width - F.side * 2, high = screen.height - (screen.height < 520 ? F.low : F.end) * 2;
  let height = Math.min(high, wide / shape);
  // On an upright screen, a wide picture would need a far too wide angle. Then it loses its sides instead.
  height = Math.min(high, Math.max(height, (half(fov) / half(F.widest)) * screen.height));
  return { width: Math.min(wide, height * shape), height, fov: whole((half(fov) * screen.height) / height) };
};

export class Visiting {
  /** shows: the picture is on the screen. glides: on the way from there to their own eyes. */
  state: 'off' | 'shows' | 'glides' = 'off';
  /** The way is too far, or they would rather not be moved. */
  onFade: () => void = () => {};
  /** They look through their own eyes again. */
  onArrive: () => void = () => {};
  private readonly camera: PerspectiveCamera;
  private card: Postcard | null = null;
  private share = 0;
  private readonly eye = new Vector3();
  private readonly turned = new Quaternion();
  private readonly own = new Quaternion();

  constructor(camera: PerspectiveCamera) { this.camera = camera; }

  get active(): boolean { return this.state !== 'off'; }

  show(card: Postcard): void {
    this.card = card;
    this.state = 'shows';
    this.share = 0;
    this.eye.set(card.eye.x, card.eye.y, card.eye.z);
    this.turned.setFromEuler(new Euler(card.pitch, card.yaw, card.roll, this.camera.rotation.order));
  }

  /** `eyes`: their own, where they stand now. `plain`: the camera does not move by itself. */
  step(eyes: { x: number; y: number; z: number }, plain: boolean): void {
    if (this.state !== 'shows') return;
    if (!plain && Math.hypot(eyes.x - this.eye.x, eyes.y - this.eye.y, eyes.z - this.eye.z) <= P.near) { this.state = 'glides'; return; }
    this.onFade();
    this.leave();
    this.onArrive();
  }

  leave(): void {
    this.state = 'off';
    this.card = null;
  }

  /** Call once the player has put the camera at their own eyes. `fov`: their own angle. */
  update(dt: number, fov: number, screen: { width: number; height: number }): void {
    const { camera, card } = this;
    if (!card) return;
    if (this.state === 'glides' && (this.share += dt / P.glide) >= 1) { this.leave(); return this.onArrive(); }
    const k = ease(this.share), start = half(frameOn(card, screen).fov);
    this.own.copy(camera.quaternion);
    camera.position.lerpVectors(this.eye, camera.position, k);
    camera.quaternion.slerpQuaternions(this.turned, this.own, k);
    camera.fov = whole(start + (half(fov) - start) * k);
    camera.updateProjectionMatrix();
  }

  /** How bright the picture is, how blurred whatever lies behind it, and the distance that is sharp, or null for the middle. */
  get light(): number { return this.card ? 2 ** (this.card.light * (1 - ease(this.share))) : 1; }
  get blur(): number { return this.card ? this.card.blur + (1 - this.card.blur) * ease(this.share) : 1; }
  get focus(): number | null { return this.state === 'shows' ? this.card!.focus : null; }
}
