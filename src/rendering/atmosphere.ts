import { Color, MathUtils, Matrix3, Vector3, type DataTexture, type Node } from 'three/webgpu';
import { cameraPosition, dot, exp, float, Fn, If, log2, mix, output, positionWorld, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { DayLight } from '../world/day.ts';
import { inValley } from './regions.ts';
import { season } from './season.ts';
import { worldTime } from './worldTime.ts';

export type Vec3 = Node<'vec3'>;
type Float = Node<'float'>;

const M = CONFIG.weather.mist, V = CONFIG.haze.valley, BOW = CONFIG.weather.bow, RAD = Math.PI / 180;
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
  /** 0 none, 1 a sea of clouds lies below somebody on a floating rock. */
  readonly sea = uniform(0);
  /** 0 on a usual day, 1 when the planet has taken all light from the sky. */
  readonly eclipse = uniform(0);
  /** 1 while the eyes are in the valley of the lake, where the air is cool. */
  readonly valley = uniform(0);
  readonly airDensity = uniform(CONFIG.haze.air.density);
  readonly mistDensity = uniform(CONFIG.haze.mist.density);
  /** The mist of the morning: how dense it is, at which height, and over how many metres it thins out above that. */
  readonly bank = uniform(0);
  readonly bankLevel = uniform(0);
  readonly bankFalloff = uniform(M.falloff);
  /** How far it has drawn back from the visitor, in metres. */
  readonly parted = uniform(0);
  /** How much brighter than usual sunbeams stand in the air. */
  readonly beams = uniform(1);
  /** Light of a storm far away, and where it comes from. */
  readonly flare = uniform(new Color(0, 0, 0));
  readonly flareDirection = uniform(new Vector3(0, 0, -1));
  /** The bow after a shower: how bright it is, and the middle of its circle, opposite the light. */
  readonly bow = uniform(0);
  readonly bowAxis = uniform(new Vector3(0, -1, 0));
  private readonly noise: DataTexture;
  private readonly bankColour = uniform(new Color(M.colour).multiplyScalar(1 / 0.86));

  constructor(noise: DataTexture) {
    this.noise = noise;
  }

  /** What the weather does to the air. `ground`: height of the land below the visitor. */
  weather({ mist, lift, parted, bow }: { mist: number; lift: number; parted: number; bow: number }, ground: number): void {
    this.bank.value = mist * M.density;
    this.bankLevel.value = ground + M.climb * lift;
    this.bankFalloff.value = M.falloff * (1 + (M.wider - 1) * lift);
    this.parted.value = parted * M.part.metres;
    // A sun that has only just risen would draw round spots into it.
    this.beams.value = 1 + M.beams * mist * MathUtils.smoothstep(this.sunDirection.value.y, 0.2, 0.5);
    // The higher the sun, the lower the bow. It is never allowed to sink out of sight.
    const { x, y, z } = this.lampDirection.value, up = Math.max(BOW.lowestDeg * RAD, -Math.asin(y)), flat = Math.cos(up) / Math.max(1e-4, Math.hypot(x, z)), night = this.stars.value;
    this.bowAxis.value.set(-x * flat, Math.sin(up), -z * flat);
    this.bow.value = bow * BOW.strength * (1 - night + night * BOW.atNight);
  }

  /** Clouds that lie below somebody on a floating rock. `share`: how far they have risen, 0..1, `level`: up to which height. */
  clouds(share: number, level: number): void {
    this.sea.value = share * share * (3 - 2 * share);
    if (share <= 0) return;
    const { density, falloff } = CONFIG.skyRocks.sea, own = share * density, k = own / (own + this.bank.value);
    this.bankLevel.value = MathUtils.lerp(this.bankLevel.value, level - (1 - share) * 16, k);
    this.bankFalloff.value = MathUtils.lerp(this.bankFalloff.value, falloff, k);
    this.bank.value = Math.max(this.bank.value, own);
  }

  /** A direction in which the bow can be seen. `along`: degrees from its top. */
  onBow(along: number): Vector3 {
    const axis = this.bowAxis.value, side = new Vector3(-axis.z, 0, axis.x).normalize(), top = new Vector3().crossVectors(side, axis), r = BOW.radiusDeg * RAD, a = along * RAD;
    return axis.clone().multiplyScalar(Math.cos(r)).addScaledVector(top, Math.sin(r) * Math.cos(a)).addScaledVector(side, Math.sin(r) * Math.sin(a));
  }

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
    this.verdure.value.r *= season.verdure.x; this.verdure.value.g *= season.verdure.y; this.verdure.value.b *= season.verdure.z;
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
    const storm = dot(dir, this.flareDirection).max(0).pow(5).mul(low.mul(0.8).add(0.2));
    return base.add(this.glow.mul(halo).mul(low.mul(0.6).add(0.4))).add(near).mul(this.brightness).add(this.flare.mul(storm));
  });

  /** Light in the valley of the lake loses its warmth, but not its strength. */
  cooled(light: Vec3, share: Float | Node<'float'>): Vec3 {
    return mix(light, vec3(...V.tint).mul(dot(light, vec3(0.3, 0.6, 0.1))), share) as unknown as Vec3;
  }

  /** How much of its own colour the air of the valley has in a direction: least of it towards the sun. */
  coolness(dir: Vec3): Float {
    return mix(float(V.own), float(V.towards), dot(dir, this.lampDirection).max(0).pow(5).mul(this.daylight.min(1))) as unknown as Float;
  }

  /** Turns the colour of the air into that of the mist. A part of it is its own, or a morning sky would dye the whole land. */
  private milky(air: Vec3): Vec3 {
    return mix(air, this.bankColour.mul(dot(air, vec3(0.3, 0.6, 0.1))), M.own) as unknown as Vec3;
  }

  /** The morning mist in front of the sky. */
  overSky(sky: Vec3, dir: Vec3): Vec3 {
    return Fn(() => {
      const colour = sky.toVar();
      If(this.bank.greaterThan(1e-5), () => {
        const above = exp(cameraPosition.y.sub(this.bankLevel).div(this.bankFalloff).negate().min(2.2)), depth = this.bank.mul(above).mul(this.bankFalloff).div(dir.y.max(0.02));
        colour.assign(mix(colour, this.milky(this.radiance(vec3(dir.x, dir.y.max(0).add(0.04), dir.z).normalize()) as unknown as Vec3), exp(depth.negate()).oneMinus()));
      });
      return colour;
    })() as unknown as Vec3;
  }

  /** 0 where the mist has drawn back from the visitor, 1 beyond. */
  beyond(distance: Float): Float {
    return this.parted.greaterThan(0.01).select(smoothstep(this.parted.mul(0.45), this.parted.mul(1.25).max(0.01), distance), float(1)) as unknown as Float;
  }

  /**
   * The top of a sea of clouds, where a look meets it: hills of cloud that drift, bright towards the light and dark behind. At
   * night the planet shines on them, and the lights of the forest shine through from below.
   */
  private billows(dir: Vec3, distance: Float, shade: Float, gleam: Vec3): void {
    const { cloud } = CONFIG.skyRocks.sea, fall = dir.y.negate().max(1e-3).toVar(), way = vec2(0.8, 0.6).mul(worldTime.mul(cloud.drift));
    const meet = (y: Float) => cameraPosition.y.sub(this.bankLevel.add(y)).div(fall) as unknown as Float, at = (far: Float) => cameraPosition.xz.add(dir.xz.mul(far)).toVar();
    const first = meet(float(0)).toVar(), blur = log2(first.div(fall).div(110).max(1)).toVar();
    const read = (p: Node<'vec2'>, size: number, more: number) => texture(this.noise, p.add(way.mul(1 + more * 0.3)).div(size)).level(blur.add(more) as unknown as Float) as unknown as Node<'vec4'>;
    // Round tops, and creases between them.
    const wide = (p: Node<'vec2'>) => smoothstep(0.3, 0.7, read(p, cloud.wide[0], 3).r), puff = (p: Node<'vec2'>, size: number, more: number) => read(p, size, more).g.sub(0.5).abs().mul(4.5).min(1).sqrt();
    const high = (p: Node<'vec2'>) => wide(p).mul(0.5).add(puff(p, cloud.wide[1], 2.4).mul(0.34)).add(puff(p, cloud.wide[1] * 0.37, 2.4).mul(0.16));
    const p = at(meet(wide(at(first as unknown as Float) as unknown as Node<'vec2'>).sub(0.5).mul(cloud.high) as unknown as Float)), h = high(p as unknown as Node<'vec2'>).toVar();
    const light = mix(this.sunDirection, this.planetDirection, this.stars), slope = h.sub(high(p.add(light.xz.normalize().mul(cloud.wide[1] * 0.09)) as unknown as Node<'vec2'>)).toVar();
    const on = this.sea.mul(smoothstep(first.mul(0.9), first.mul(1.05), distance)).mul(smoothstep(0.015, 0.16, fall)).toVar();
    shade.assign(mix(float(1), h.mul(cloud.deep).add(1 - cloud.deep * 0.45).add(slope.mul(cloud.lit)).clamp(0.45, 1.9), on));
    const below = mix(vec3(0.16, 0.75, 0.55), vec3(0.62, 0.35, 0.95), smoothstep(0.35, 0.65, read(p as unknown as Node<'vec2'>, cloud.wide[0] * 2.2, 2).b)).mul(h.oneMinus().pow(2)).mul(cloud.through);
    const above = vec3(0.5, 0.62, 1).mul(h.mul(0.7).add(slope.mul(1.4)).add(0.18).max(0)).mul(cloud.night);
    gleam.assign(below.add(above).mul(this.stars).add(this.glow.mul(slope.max(0)).mul(this.brightness).mul(cloud.warm)).mul(on));
  }

  /** Fog for `scene.fogNode`: thin air everywhere, dense mist lying in the canyon. */
  fogNode(): Node<'vec4'> {
    const H = CONFIG.haze;
    return Fn(() => {
      const ray = positionWorld.sub(cameraPosition).toVar();
      const distance = ray.length().toVar();
      const dir = ray.div(distance.max(1e-4)).toVar();
      const layer = (density: Float, level: number | Float, falloff: number | Float, most = 3) => {
        // Exact integral of exp(-(y - level) / falloff) along the ray, clamped below the layer top.
        const y0 = cameraPosition.y.sub(level).div(falloff).toVar();
        const dy = ray.y.div(falloff).toVar();
        const slope = dy.abs().lessThan(1e-3).select(float(1), exp(dy.negate().max(-30)).oneMinus().div(dy.abs().lessThan(1e-3).select(float(1), dy)));
        return density.mul(exp(y0.negate().min(most))).mul(slope).mul(distance);
      };
      // Of a way that is only partly in the valley, that part counts.
      const vale = inValley(positionWorld.z as unknown as Float).add(this.valley).mul(0.5).mul(this.enclosed.oneMinus()).toVar();
      const east = smoothstep(H.east.from, H.east.to, positionWorld.x).mul(this.enclosed.oneMinus()).toVar();
      const depth = layer(this.airDensity.mul(east.mul(H.east.more).add(1)) as unknown as Float, 0, H.air.falloff).add(layer(this.mistDensity, H.mist.level, H.mist.falloff)).add(layer(vale.mul(V.density) as unknown as Float, V.level, V.falloff, 0.5)).toVar(), white = float(0).toVar(), shade = float(1).toVar(), gleam = vec3(0).toVar();
      If(this.bank.greaterThan(1e-5), () => {
        // Banks of it drift down the canyon. They are read halfway, so that they hang in the air and are not painted on what lies behind.
        const middle = cameraPosition.xz.add(ray.xz.mul(0.5)).div(M.bank).add(vec2(worldTime.mul(0.35), worldTime).mul(M.drift / M.bank));
        const thick = texture(this.noise, middle).level(float(2)).r.sub(0.5).mul(M.uneven * 2).add(1).clamp(0.25, 1.9);
        const more = layer(this.bank.mul(thick) as unknown as Float, this.bankLevel as unknown as Float, this.bankFalloff as unknown as Float, 2.2).mul(this.beyond(distance as unknown as Float)).toVar();
        white.assign(more.div(depth.add(more).max(1e-4)));
        depth.addAssign(more);
        If(this.sea.greaterThan(0.01), () => this.billows(dir as unknown as Vec3, distance as unknown as Float, shade as unknown as Float, gleam as unknown as Vec3));
      });
      const amount = exp(depth.negate()).oneMinus().min(H.maxOpacity).mul(this.under.oneMinus()); // water has a haze of its own, see underwater.ts
      const colour = this.radiance(vec3(dir.x, dir.y.max(0).add(0.04), dir.z).normalize()).toVar();
      colour.assign(this.cooled(colour as unknown as Vec3, vale.max(east.mul(H.east.cool)).mul(this.coolness(dir as unknown as Vec3)) as unknown as Float));
      colour.assign(mix(colour, this.milky(colour as unknown as Vec3).mul(shade).add(gleam), white));
      return vec4(mix(output.rgb, colour, amount), output.a);
    })();
  }
}
