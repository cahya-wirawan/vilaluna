import { MeshStandardNodeMaterial, PhysicalLightingModel, type Node } from 'three/webgpu';
import { mix, specularColor, specularColorBlended, specularF90, vec3 } from 'three/tsl';

type Vec3 = Node<'vec3'>;
export interface DirectLight { lightDirection: Vec3; lightColor: Vec3 }
/** Extra light leaving the surface for one lamp. `lightColor` already includes shadows. */
export type Transmission = (light: DirectLight) => Vec3;

class TranslucentLighting extends PhysicalLightingModel {
  private readonly extra: Transmission;
  private readonly mirrors: boolean;
  private readonly glint: Node<'float'> | null;

  constructor(extra: Transmission, mirrors: boolean, glint: Node<'float'> | null) {
    super();
    this.extra = extra;
    this.mirrors = mirrors;
    this.glint = glint;
  }

  override indirectSpecular(builder: Parameters<PhysicalLightingModel['indirectSpecular']>[0]): void {
    if (this.mirrors) super.indirectSpecular(builder);
  }

  override direct(input: Parameters<PhysicalLightingModel['direct']>[0], builder: Parameters<PhysicalLightingModel['direct']>[1]): void {
    const light = input as unknown as DirectLight & { reflectedLight: { directDiffuse: { addAssign(v: Vec3): void }; directSpecular: Vec3 & { toVar(): Vec3; assign(v: Vec3): void } } };
    light.reflectedLight.directDiffuse.addAssign(this.extra(light));
    const { directSpecular } = light.reflectedLight, before = this.glint ? directSpecular.toVar() : null;
    super.direct(input, builder);
    if (before && this.glint) directSpecular.assign(mix(before, directSpecular, this.glint));
  }
}

/**
 * A standard material plus light that passes through the object. Real transmission would need the
 * scene behind it and many samples. This approximation costs a few instructions per pixel.
 */
export class TranslucentMaterial extends MeshStandardNodeMaterial {
  transmission: Transmission | null = null;
  /** Off for water, which works out its own reflections. */
  mirrorsSky = true;
  /** Scales the highlight of the lamp, 0 to 1. */
  glint: Node<'float'> | null = null;

  override setupLightingModel(): PhysicalLightingModel {
    return this.transmission ? new TranslucentLighting(this.transmission, this.mirrorsSky, this.glint) : new PhysicalLightingModel();
  }
}

/** A standard material whose shine can be lowered. Moss scatters light between its leaves, and has no smooth skin that would mirror a low sun. */
export class SoftMaterial extends MeshStandardNodeMaterial {
  /** 1 for the shine that everything has by nature, 0 for none. */
  shine: Node<'float'> | null = null;

  override setupSpecular(): void {
    const shine = this.shine;
    if (!shine) return super.setupSpecular();
    const own = vec3(0.04).mul(shine);
    specularColor.assign(own);
    specularColorBlended.assign(own);
    specularF90.assign(shine);
  }
}
