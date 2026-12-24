import { DirectionalLight, type DirectionalLightShadow, type Object3D, type PerspectiveCamera, type Scene } from 'three/webgpu';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { reflectIn } from './reflection.ts';
import type { Atmosphere } from './atmosphere.ts';

/**
 * Render layers read only by shadow cameras: one per cascade, near to far. Objects opt in with
 * `castIn(object, cascade)`, so each cascade can draw a mesh as simple as its texels allow.
 */
export const SHADOW_LAYERS = [1, 2, 3] as const;

export const castIn = (object: Object3D, cascades: number[], alsoVisible: boolean): void => {
  object.castShadow = true;
  if (!alsoVisible) object.layers.disableAll();
  for (const c of cascades) object.layers.enable(SHADOW_LAYERS[c]);
};

/** The one light that casts shadows, split into cascades that follow the camera. At night it stands in for the planet. */
export class Sun {
  readonly light: DirectionalLight;
  private readonly cascades: CSMShadowNode;
  private readonly atmosphere: Atmosphere;
  private ready = false;
  private frame = 0;

  constructor(scene: Scene, atmosphere: Atmosphere) {
    const L = CONFIG.light;
    this.atmosphere = atmosphere;
    this.light = new DirectionalLight(0xffffff, 1);
    this.light.castShadow = true;
    const s = this.light.shadow;
    s.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    s.camera.near = 1;
    s.camera.far = 420;
    s.bias = L.shadowBias;
    s.normalBias = L.shadowNormalBias[0];
    s.radius = L.shadowRadius;
    this.cascades = new CSMShadowNode(this.light, {
      cascades: quality.shadowCascades, maxFar: quality.shadowDistance, mode: 'practical', lightMargin: 150,
    });
    this.cascades.fade = true;
    s.shadowNode = this.cascades;
    reflectIn(this.light);
    scene.add(this.light, this.light.target);
    this.update();
  }

  /** Places the light. The near cascade renders every frame, the far ones take turns. */
  update(): void {
    const lights = this.cascades.lights;
    if (!this.ready && lights.length > 0) {
      this.ready = true;
      lights.forEach((l, i) => {
        const s = l.shadow!, far = lights.length - 1;
        // With two cascades, the second one stands in for the far one.
        s.camera.layers.set(SHADOW_LAYERS[i === far ? 2 : i]);
        s.normalBias = CONFIG.light.shadowNormalBias[i === far ? 2 : i];
        s.autoUpdate = i === 0;
        s.needsUpdate = true;
      });
    } else if (lights.length > 1) {
      lights[1 + (this.frame++ % (lights.length - 1))].shadow!.needsUpdate = true;
    }
    this.light.color.copy(this.atmosphere.lampColour.value);
    this.light.position.copy(this.atmosphere.lampDirection.value).multiplyScalar(200);
    this.light.target.position.set(0, 0, 0);
  }

  /** Freezes or resumes shadow rendering. Used to count what the main view alone draws. */
  pause(paused: boolean): void {
    this.cascades.lights.forEach((l, i) => {
      l.shadow!.autoUpdate = !paused && i === 0;
      if (paused) l.shadow!.needsUpdate = false;
    });
  }

  /** Runs a render that reads the current shadow maps without refreshing them. */
  hold(render: () => void): void {
    const shadows = this.cascades.lights.map((l) => l.shadow!), before = shadows.map((s) => [s.autoUpdate, s.needsUpdate]);
    for (const s of shadows) s.autoUpdate = s.needsUpdate = false;
    render();
    shadows.forEach((s, i) => { [s.autoUpdate, s.needsUpdate] = before[i]; });
  }

  /** The shadow maps, near to far, with the view distance each one covers. Empty before the first render. */
  get maps(): { shadow: DirectionalLightShadow; until: number }[] {
    return this.cascades.lights.filter((l) => l.shadow!.map).map((l, i) => ({ shadow: l.shadow as DirectionalLightShadow, until: this.cascades.breaks[i] * quality.shadowDistance }));
  }

  /** Must run after the camera's lens or aspect changes. */
  resize(camera: PerspectiveCamera): void {
    if (this.cascades.camera === camera || this.cascades.camera === null) this.cascades.updateFrustums();
  }
}
