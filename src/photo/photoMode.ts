import { Vector3, type PerspectiveCamera } from 'three/webgpu';
import type { Collider } from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config.ts';
import type { Input } from '../player/input.ts';
import type { World } from '../world/world.ts';
import { handheld } from '../core/device.ts';
import type { View } from '../gift/postcard.ts';
import { edge, PhotoPanel } from './photoPanel.ts';

const P = CONFIG.photo, RAD = Math.PI / 180;

/**
 * The world holds its breath while the camera moves freely around the spot where the player stands.
 * Pictures are saved as PNG, on this computer only.
 */
export class PhotoMode {
  active = false;
  readonly panel: PhotoPanel;
  /** Metres to the sharp plane, or null to focus on whatever is in the middle. */
  focus: number | null = null;
  /** Strength of the blur. 1 is the way the game looks. */
  blur = 1;
  onClose: () => void = () => {};
  onSaved: (file: string) => void = () => {};
  /** Someone wants this picture in the journal. */
  onKeep: () => void = () => {};
  /** Someone wants to send it to a friend. */
  onSend: () => void = () => {};
  /** Something lies over it, and takes the keys: the camera stays as it is. */
  resting = false;
  private readonly camera: PerspectiveCamera;
  private readonly world: World;
  private readonly canvas: HTMLCanvasElement;
  private readonly body: { collider: Collider };
  private readonly at = new Vector3();
  private readonly from = new Vector3();
  private readonly step = new Vector3();
  private readonly held = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private fov = 60;
  /** Frames to draw at full size before the picture is taken. */
  private countdown = 0;
  private large = true;
  /** Waits for a small copy of the next frame. */
  private wanted: ((canvas: HTMLCanvasElement) => void) | null = null;

  constructor(o: { camera: PerspectiveCamera; world: World; canvas: HTMLCanvasElement; root: HTMLElement; body: { collider: Collider } }) {
    this.camera = o.camera; this.world = o.world; this.canvas = o.canvas; this.body = o.body;
    this.panel = new PhotoPanel(o.root, {
      zoom: (v) => { this.fov = v; }, tilt: (v) => { this.roll = v * RAD; }, light: (v) => { this.world.exposure = 2 ** v; }, blur: (v) => { this.blur = v; },
      focus: (v) => { this.focus = v; }, time: (v) => { this.world.clock.set(v); }, large: (v) => { this.large = v; }, save: () => this.save(), keep: () => this.onKeep(), send: () => this.onSend(), close: () => this.close(),
    });
    addEventListener('keydown', (e) => {
      if (!this.active || this.resting || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape') this.close();
      else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) this.save();
      else if (e.code === 'KeyH') this.panel.fold();
      else this.held.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    o.canvas.addEventListener('wheel', (e) => {
      if (!this.active || this.resting) return;
      e.preventDefault();
      this.fov = Math.min(P.fov[1], Math.max(P.fov[0], this.fov * Math.exp(e.deltaY * 0.0012)));
      this.panel.setZoom(this.fov);
    }, { passive: false });
  }

  /** Height of the surface above the player, or null for those who are not in the water. */
  private water: number | null = null;

  open(): void {
    if (this.active) return;
    this.active = true;
    this.at.copy(this.camera.position);
    this.water = this.world.submerged;
    this.from.copy(this.at);
    this.yaw = this.camera.rotation.y;
    this.pitch = this.camera.rotation.x;
    this.roll = 0;
    this.fov = this.camera.fov;
    this.focus = null;
    this.blur = 1;
    this.world.exposure = 1;
    this.held.clear();
    this.resting = false;
    const awake = !this.world.dreams.look; // a dream has its own light, and nobody else can get there
    this.panel.open({ zoom: this.fov, hour: awake ? this.world.clock.hour : null, large: this.large, send: awake });
  }

  close(): void {
    if (!this.active || this.countdown) return;
    this.active = false;
    this.world.exposure = 1;
    this.panel.close();
    this.onClose();
  }

  save(): void {
    if (this.countdown) return;
    this.countdown = 4;
    this.panel.busy(true);
  }

  /** A small copy of the picture as it is, as a JPEG. Null if the browser can't make one. */
  async snap(longEdge: number, quality: number): Promise<{ picture: Blob; width: number; height: number } | null> {
    const copy = await new Promise<HTMLCanvasElement>((done) => {
      this.wanted = (from) => {
        const k = Math.min(1, longEdge / Math.max(from.width, from.height)), to = document.createElement('canvas');
        to.width = Math.round(from.width * k);
        to.height = Math.round(from.height * k);
        const g = to.getContext('2d')!;
        g.imageSmoothingQuality = 'high';
        g.drawImage(from, 0, 0, to.width, to.height);
        done(to);
      };
    });
    const picture = await new Promise<Blob | null>((done) => copy.toBlob(done, 'image/jpeg', quality));
    return picture && { picture, width: copy.width, height: copy.height };
  }

  /** Where the camera looks, in radians, and the share of a turn that is left when it is zoomed in. */
  get look(): { yaw: number; pitch: number } { return { yaw: this.yaw, pitch: this.pitch }; }
  get gentle(): number { return Math.min(1, this.fov / 60); }

  /** All that one needs to take the same picture again. */
  get view(): View {
    const { x, y, z } = this.at;
    return { eye: { x, y, z }, yaw: this.yaw, pitch: this.pitch, roll: this.roll, fov: this.fov, shape: this.camera.aspect, light: Math.log2(this.world.exposure), blur: this.blur, focus: this.focus };
  }

  /** Moves the camera. Takes the place of the player while photo mode is on. */
  update(input: Input, dt: number): void {
    if (this.resting) return;
    const c = this.camera, slow = this.gentle;
    if (input.zoom !== 1) {
      this.fov = Math.min(P.fov[1], Math.max(P.fov[0], this.fov / input.zoom));
      this.panel.setZoom(this.fov);
    }
    this.yaw += input.yaw * slow;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + input.pitch * slow));
    const up = Number(this.held.has('KeyE')) - Number(this.held.has('KeyQ')) + input.lift, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), tilt = Math.sin(this.pitch), flat = Math.cos(this.pitch);
    this.step.set(input.x * cos - input.y * sin * flat, input.y * tilt + up, -input.x * sin - input.y * cos * flat);
    const l = this.step.length();
    if (l > 0.01 && !this.countdown) {
      const speed = P.speed * (input.brisk ? 2.5 : 1) * dt, dir = this.step.divideScalar(l), free = (this.world.physics.distance(this.at, dir, 1, this.body.collider) ?? 1) - 0.25, length = Math.max(0, Math.min(speed * Math.min(1, l), free));
      this.at.addScaledVector(dir, length);
      // Stay near the player, above the ground, and on the side of the surface where they are.
      const off = this.at.clone().sub(this.from), d = off.length();
      if (d > P.reach) this.at.copy(this.from).addScaledVector(off, P.reach / d);
      if (this.water !== null) this.at.y = Math.min(this.at.y, this.water - 0.2);
      else this.at.y = Math.max(this.at.y, Math.max(this.world.garden.ground(this.at), this.world.water.levelAt(this.at.x, this.at.z, this.at.y)) + 0.25);
    }
    c.position.copy(this.at);
    c.rotation.set(this.pitch, this.yaw, this.roll);
    if (c.fov !== this.fov) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }

  /** Size to draw at, in pixels, while a picture is being taken. */
  get size(): { width: number; height: number } | null {
    if (!this.countdown) return null;
    const scale = this.large ? Math.max(1, edge / Math.max(innerWidth, innerHeight)) : Math.min(2, devicePixelRatio || 1);
    return { width: Math.round(innerWidth * scale), height: Math.round(innerHeight * scale) };
  }

  /** Call right after drawing: the canvas can only be read in the same task. Returns true when the normal size should come back. */
  drawn(): boolean {
    if (this.wanted && !this.countdown) { this.wanted(this.canvas); this.wanted = null; }
    if (!this.countdown || --this.countdown > 0) return false;
    const { width, height } = this.canvas, now = new Date(), two = (n: number) => String(n).padStart(2, '0');
    const name = `vilaluna-${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.png`;
    this.canvas.toBlob((blob) => {
      this.panel.busy(false);
      if (!blob) return this.onSaved('');
      const done = () => this.onSaved(`${name} (${width} x ${height})`), download = () => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 20000);
        done();
      };
      // On a phone, the menu for sharing is also the way into the photos. Some browsers find that it comes too late after the tap.
      const files = [new File([blob], name, { type: 'image/png' })];
      if (handheld && navigator.canShare?.({ files })) void navigator.share({ files }).then(done, (e: unknown) => { if ((e as Error).name !== 'AbortError') download(); });
      else download();
    }, 'image/png');
    return true;
  }
}
