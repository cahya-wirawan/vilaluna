import { Color, Matrix3, Vector3, type Node } from 'three/webgpu';
import { cameraPosition, dot, exp, float, Fn, mix, output, positionWorld, uniform, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { DayLight } from '../world/day.ts';

export type Vec3 = Node<'vec3'>;

const BRIGHTEST = Math.max(...CONFIG.day.keys.map((k) => k.brightness));

/** Unit vector for a sky position. Azimuth 0 looks down the canyon (-Z), 90 is to the right (+X). */
export const direction = (azimuthDeg: number, elevationDeg: number): Vector3 => {
  const a = (azimuthDeg * Math.PI) / 180, e = (elevationDeg * Math.PI) / 180;
  return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

/**
 * Colour of the air. The sky and the haze share this one function, so distant cliffs fade into
 * exactly the sky behind them. Everything is a uniform, set from the hour of the day.
 */
export class Atmosphere {
  /** Where the sun is, also below the horizon. */
  readonly sunDirection = uniform(new Vector3(0, 1, 0));
  /** Where light and shadows come from: the sun by day, the planet at night. */
  readonly lampDirection = uniform(new Vector3(0, 1, 0));
  /** Colour times strength of that light. */
  readonly lampColour = uniform(new Color());
  /** What the green of moss and grass is multiplied with, so that orange light does not turn it brown. */
  readonly verdure = uniform(new Color(1, 1, 1));
  /** 1 in full sunlight, close to 0 at night. */
  readonly daylight = uniform(1);
  readonly zenith = uniform(new Color());
  readonly middle = uniform(new Color());
  readonly horizon = uniform(new Color());
  readonly glow = uniform(new Color());
  readonly brightness = uniform(0.8);
  /** Light that sunlit rock throws back up. */
  readonly bounce = uniform(new Color());
  readonly mist = uniform(1);
  /** 0 by day, 1 deep in the night. Everything that glows follows it, also under rain clouds, which only the sky itself takes into account. */
  readonly stars = uniform(0);
  /** 0 fair, 1 a sky full of rain clouds. */
  readonly overcast = uniform(0);
  /** 1 deep in the cave, where neither mist nor sunbeams reach. */
  readonly enclosed = uniform(0);
  /** 1 while the eyes, or a part of the picture, are below the surface of a pool. */
  readonly under = uniform(0);
  readonly starFrame = uniform(new Matrix3());
  readonly planetDirection = uniform(direction(CONFIG.sky.planet.azimuthDeg, CONFIG.sky.planet.elevationDeg));
  readonly planetGlow = uniform(new Color());
  /** 1 while the sun is in the open, 0 when it stands behind the planet. Its glare goes with it. */
  readonly sunlight = uniform(1);
  /** 0 on a usual day, 1 when the planet has taken all light from the sky. */
  readonly eclipse = uniform(0);
  readonly airDensity = uniform(CONFIG.haze.air.density);
  readonly mistDensity = uniform(CONFIG.haze.mist.density);

  set(light: DayLight): void {
    this.zenith.value.copy(light.zenith);
    this.middle.value.copy(light.middle);
    this.horizon.value.copy(light.horizon);
    this.glow.value.copy(light.glow);
    this.brightness.value = light.brightness;
    this.lampColour.value.copy(light.lamp).multiplyScalar(light.power * CONFIG.sky.sunIntensity);
    this.daylight.value = light.power;
    const { r, g, b } = light.lamp, grey = r * 0.3 + g * 0.6 + b * 0.1, keep = CONFIG.ground.evergreen * (1 - light.stars);
    // Blue is raised less than it is missing, or the shade would turn cold. What a low sun loses in strength comes back in part.
    this.verdure.value.setRGB((grey / r) ** keep, (grey / g) ** keep, (grey / b) ** (keep * 0.35)).multiplyScalar(1 + Math.max(0, 1 - g / r) * keep * 0.9);
    this.mist.value = light.mist;
    this.stars.value = light.stars;
    this.planetGlow.value.copy(light.lamp).multiplyScalar(light.planetGlow);
    const L = CONFIG.light, share = 0.85 * light.power + 0.15 * light.brightness / BRIGHTEST;
    this.bounce.value.set(L.bounce).multiplyScalar(L.bounceStrength * CONFIG.sky.sunIntensity * 0.32 * share);
  }

  /** Sky radiance in a direction, without planet or clouds. */
  readonly radiance = Fn(([dir]: [Vec3]) => {
    const up = dir.y.max(0).toVar();
    const toSun = dot(dir, this.sunDirection).max(0).toVar();
    const low = up.oneMinus().max(0).pow(2.4).toVar();
    const base = mix(mix(this.zenith, this.middle, low), this.horizon, up.oneMinus().max(0).pow(8));
    const halo = toSun.pow(6).mul(0.22).add(toSun.pow(48).mul(0.4).add(toSun.pow(400).mul(1.2)).mul(this.sunlight));
    // At night the planet lights the air around it.
    const near = this.planetGlow.mul(dot(dir, this.planetDirection).max(0).pow(7)).mul(low.mul(0.5).add(0.5));
    return base.add(this.glow.mul(halo).mul(low.mul(0.6).add(0.4))).add(near).mul(this.brightness);
  });

  /** Fog for `scene.fogNode`: thin air everywhere, dense mist lying in the canyon. */
  fogNode(): Node<'vec4'> {
    const H = CONFIG.haze;
    return Fn(() => {
      const ray = positionWorld.sub(cameraPosition).toVar();
      const distance = ray.length().toVar();
      const dir = ray.div(distance.max(1e-4)).toVar();
      const layer = (density: Node<'float'>, level: number, falloff: number) => {
        // Exact integral of exp(-(y - level) / falloff) along the ray, clamped below the layer top.
        const y0 = cameraPosition.y.sub(level).div(falloff).toVar();
        const dy = ray.y.div(falloff).toVar();
        const slope = dy.abs().lessThan(1e-3).select(float(1), exp(dy.negate().max(-30)).oneMinus().div(dy.abs().lessThan(1e-3).select(float(1), dy)));
        return density.mul(exp(y0.negate().min(3))).mul(slope).mul(distance);
      };
      const depth = layer(this.airDensity, 0, H.air.falloff).add(layer(this.mistDensity, H.mist.level, H.mist.falloff));
      const amount = exp(depth.negate()).oneMinus().min(H.maxOpacity).mul(this.under.oneMinus()); // water has a haze of its own, see underwater.ts
      const colour = this.radiance(vec3(dir.x, dir.y.max(0).add(0.04), dir.z).normalize());
      return vec4(mix(output.rgb, colour, amount), output.a);
    })();
  }
}
