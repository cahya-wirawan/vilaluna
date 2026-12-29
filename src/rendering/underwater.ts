// Light below the surface: how the sun gets in, how far the day reaches, and what is left of a colour after some metres of
// water. The rock of the deep, everything that lives there, the surface from below and the finished picture all ask here.
import { Color, Vector2, Vector3, type DataTexture, type Node, type UniformNode } from 'three/webgpu';
import { dot, exp, float, Fn, If, mix, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { DEEP_LEVEL, mouthRadius } from '../world/deepShape.ts';
import type { Atmosphere } from './atmosphere.ts';
import { lampLight } from './lampLight.ts';
import { Lamps } from './lamps.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const D = CONFIG.deep, W = CONFIG.world.deep, S = CONFIG.dreams.sea, SLOTS = 12;
const colour = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;

export class Underwater {
  readonly lamps = new Lamps(SLOTS);
  /** Height of the surface above the eyes. */
  readonly level = uniform(DEEP_LEVEL);
  /** The way to the sun as it looks from below, and how many metres a sunbeam moves sideways for each metre up. */
  readonly toward = uniform(new Vector3(0, 1, 0));
  readonly slant = uniform(new Vector2());
  /** What gets through the surface: of the sun or the planet, and of the sky. */
  readonly sun = uniform(new Color());
  readonly sky = uniform(new Color());
  /** How brightly the water itself glows with that. It never gets quite dark. */
  readonly glow = uniform(0);
  /** 1 at night, 0 as soon as the day gets into the water. */
  readonly night = uniform(0);
  /** Share of its murk that is left. In a dream one can see much further. */
  readonly clear = uniform(1);
  /** 1 in the dream in which the sky is an ocean: then the sun reaches everything, and there is a surface far above. */
  readonly wide = uniform(0);
  /** 1 while the sun shines on the wells, 0 while a cliff stands before it. */
  readonly open = uniform(1);
  private readonly atmosphere: Atmosphere;
  private readonly ripples: DataTexture;
  private readonly noise: DataTexture;
  private readonly clock: UniformNode<'float', number>;

  constructor(atmosphere: Atmosphere, water: { ripples: DataTexture; noise: DataTexture; clock: UniformNode<'float', number> }) {
    this.atmosphere = atmosphere;
    this.ripples = water.ripples;
    this.noise = water.noise;
    this.clock = water.clock;
  }

  /** Follows the lamp in the sky. */
  update(): void {
    const { lampDirection, lampColour } = this.atmosphere, l = lampDirection.value, flat = Math.hypot(l.x, l.z);
    // Water bends light upright. Here it does so a little more than in nature, so that some of it finds the ground of a well.
    const angle = Math.asin(Math.min(1, flat / 1.333)) * D.upright, k = Math.tan(angle) / Math.max(1e-4, flat);
    this.slant.value.set(l.x * k, l.z * k);
    this.toward.value.set(l.x * k, 1, l.z * k).normalize();
    const passed = 1 - 0.98 * (1 - l.y) ** 5;
    const { zenith, horizon, brightness } = this.atmosphere, sky = this.sky.value.copy(zenith.value).multiplyScalar(0.7);
    sky.r += horizon.value.r * 0.3; sky.g += horizon.value.g * 0.3; sky.b += horizon.value.b * 0.3;
    sky.multiplyScalar(brightness.value);
    this.glow.value = Math.max(sky.g, sky.b) + D.least;
    this.night.value = Math.max(0, 1 - Math.max(sky.g, sky.b) / 0.3);
    this.sun.value.copy(lampColour.value).multiplyScalar(passed * (0.4 + 0.6 * Math.min(1, l.y * 1.4)));
  }

  /** The way to the sun, or to the planet. */
  get lamp(): Vector3 {
    return this.atmosphere.lampDirection.value;
  }


  /** Where the sunbeam that reaches a point has passed the surface. */
  spot(p: Vec3): Vec2 {
    return p.xz.add(this.slant.mul(this.level.sub(p.y))) as unknown as Vec2;
  }

  /** Metres to the surface of the ocean in the sky, along a way that leads up. Far away while nobody dreams of it. */
  top(eye: Vec3, dir: Vec3): Float {
    return mix(1e6, this.level.sub(eye.y).max(0.1).div(dir.y.max(1e-4)), this.wide) as unknown as Float;
  }

  /** That surface from below. `far`: metres to it. Straight above one sees through it, and further out it mirrors the water. */
  roof(eye: Vec3, dir: Vec3, far: Float): Vec3 {
    const at = eye.xz.add(dir.xz.mul(far)), web = this.web(at.div(4.6) as unknown as Vec2, far.mul(0.14) as unknown as Float).toVar(), sun = dot(dir, this.toward).max(0).toVar();
    const through = smoothstep(0.42, 0.86, dir.y.add(web.sub(0.5).mul(0.22))), water = this.tint(eye).mul(this.glow).mul(D.haze);
    return mix(water.mul(web.mul(0.3).add(0.6)), (this.sky as unknown as Vec3).mul(web.mul(1.1).add(0.8)), through).add((this.sun as unknown as Vec3).mul(sun.pow(60).mul(1.7).add(sun.pow(9).mul(web).mul(0.5)))) as unknown as Vec3;
  }

  /** Slow webs of light that the ripples draw, about 0 to 2. They get softer further down, and in the dream also with the distance to the eye. */
  web(spot: Vec2, depth: Float, far?: Float): Float {
    const { clock, ripples } = this, near = depth.mul(0.22).clamp(0, 2.6), soft = far ? near.add(far.mul(0.05).min(3.4).mul(this.wide)) : near;
    const a = texture(ripples, spot.div(2.9).add(vec2(clock.mul(0.017), clock.mul(0.011)))).level(soft) as unknown as Vec4, b = texture(ripples, vec2(spot.y, spot.x.negate()).div(2.3).add(vec2(clock.mul(-0.013), clock.mul(0.018)))).level(soft) as unknown as Vec4;
    return a.b.min(b.b).mul(3.4) as unknown as Float;
  }

  /** How much of the sun reaches a point through one of the wells, 0..1. */
  beam(p: Vec3): Float {
    return Fn(() => {
      const sum = float(0).toVar();
      for (const m of W.mouths) {
        const at = (y: number) => p.xz.add(this.slant.mul(float(y).sub(p.y).max(0))).sub(vec2(m.x, m.z)).length();
        const past = (y: number) => { const r = mouthRadius(m, y); return smoothstep(r * 0.72, r * 1.04, at(y)).oneMinus(); };
        // It has to clear the rim at the top and the edge at the foot.
        sum.addAssign(past(DEEP_LEVEL - 0.6).mul(past(-16)).mul(past(m.to)));
      }
      return sum.min(1).mul(this.open).max(this.wide);
    })() as unknown as Float;
  }

  /** How bright the water itself is by day, 0..1. In the pools it is, and further in only near the foot of a well. */
  haze(p: Vec3): Float {
    return Fn(() => {
      const sum = float(D.ember).toVar();
      W.mouths.forEach((m, i) => sum.addAssign(exp(p.sub(vec3(m.x, m.to + 2.5, m.z)).mul(vec3(1, 0.7, 1)).length().sub(m.r).max(0).div(-D.spread[i]))));
      // A little of it finds its way into the wide blue, from somewhere high up.
      sum.addAssign(smoothstep(-19, -27, p.x).mul(smoothstep(-33, -19, p.y).mul(0.29).add(0.075)));
      return mix(sum.min(1), 1, smoothstep(W.seam - 2.5, W.seam + 0.5, p.y).max(this.wide));
    })() as unknown as Float;
  }

  /** How much things that shine stand out at a place: 1 in the dark, less in daylight. */
  dim(p: Vec3): Float {
    return mix(1, D.glows.byDay, this.haze(p).mul(this.glow.sub(D.least).div(0.3).clamp(0, 1))) as unknown as Float;
  }

  /** The colour of the water at a place. */
  tint(p: Vec3): Vec3 {
    const [near, down, wide] = D.water.map(colour);
    const water = mix(mix(near, down, smoothstep(-15, -25, p.y)), wide, smoothstep(-20, -34, p.x).mul(smoothstep(-20, -25, p.y)));
    const [low, high] = S.water.map(colour);
    return mix(water, mix(low, high, smoothstep(-4, S.level * 0.95, p.y)), this.wide) as unknown as Vec3;
  }

  /** What `depth` metres of water leave of the light that comes from above. */
  left(depth: Float): Vec3 {
    return exp(vec3(...D.absorption).mul(depth.max(0)).mul(this.clear).negate()) as unknown as Vec3;
  }

  /** The light that a surface in the deep sends to the eye. `sky`: how much of a mouth it can see, `v`: the way to the eye. */
  light(p: Vec3, n: Vec3, v: Vec3, albedo: Vec3, gloss: Float, sky: Float): Vec3 {
    return Fn(() => {
      const depth = this.level.sub(p.y).max(0).toVar(), left = this.left(depth).toVar(), sum = vec3(0).toVar(), beam = this.beam(p).toVar();
      If(beam.greaterThan(0.002), () => {
        const web = this.web(this.spot(p), depth).mul(mix(1, 0.12, this.wide)).add(this.wide.mul(0.42));
        sum.addAssign(albedo.mul(this.sun).mul(left).mul(beam).mul(dot(n, this.toward).max(0).mul(0.8).add(0.2)).mul(web.mul(D.web).add(0.35)).mul(D.sunlit));
      });
      sum.addAssign(albedo.mul(this.sky).mul(left).mul(sky).mul(n.y.mul(0.35).add(0.65)).mul(D.sky));
      // The bright water below a well is a light of its own. What faces it stands out, and the rest lies in shade.
      const to = vec3(0, 0.12, 0).toVar();
      W.mouths.forEach((m, i) => { const way = vec3(m.x, m.to + 0.5, m.z).sub(p).toVar(), far = way.length().toVar(); to.addAssign(way.div(far.max(0.5)).mul(exp(far.div(-D.spread[i])))); });
      const faces = dot(n, to.normalize()).mul(0.5).add(0.5);
      sum.addAssign(albedo.mul(this.tint(p)).mul(faces.mul(faces).mul(1.25).add(0.14)).mul(this.haze(p).mul(this.glow).mul(D.fill)));
      sum.addAssign(this.lamps.at(p, n, v, albedo, gloss).mul(D.light));
      sum.addAssign(lampLight.on(p, n, albedo)); // what somebody carries down there
      return sum;
    })() as unknown as Vec3;
  }

  /** Sunbeams along a ray: the part of it that lies in one of the wells' beams, `steps` looks each. The result still has to be coloured. */
  shafts(eye: Vec3, dir: Vec3, end: Float, grain: Float, steps: number): Float {
    return Fn(() => {
      const sum = float(0).toVar();
      W.mouths.forEach((m, i) => {
        // Pushed along the light, a slanting beam becomes an upright one, and a straight ray stays straight.
        const from = this.spot(eye).sub(vec2(m.x, m.z)).toVar(), go = dir.xz.sub(this.slant.mul(dir.y)).toVar(), a = dot(go, go).max(1e-5).toVar(), b = dot(from, go).toVar(), c = dot(from, from).sub((m.r + m.lip) ** 2).toVar();
        const h = b.mul(b).sub(a.mul(c)).toVar();
        If(h.greaterThan(0), () => {
          const root = h.sqrt(), t0 = b.negate().sub(root).div(a).max(0).toVar(), t1 = b.negate().add(root).div(a).min(end).toVar(), n = Math.max(2, i ? Math.round(steps / 3) : steps), span = t1.sub(t0).div(n).toVar();
          If(span.greaterThan(0), () => {
            for (let k = 0; k < n; k++) {
              const t = t0.add(span.mul(grain.add(k))).toVar(), q = eye.add(dir.mul(t)).toVar(), spot = this.spot(q).toVar();
              const rays = (texture(this.noise, spot.div(5.2).add(vec2(this.clock.mul(0.006), this.clock.mul(-0.004)))) as unknown as Vec4).a.sub(0.5).mul(D.streaks * 2).add(1).max(0.06).mul(smoothstep(0.1, 0.9, this.web(spot, float(9))).mul(0.8).add(0.5));
              sum.addAssign(this.beam(q).mul(rays).mul(exp(this.level.sub(q.y).mul(-0.055).sub(t.mul(D.scatter)))).mul(span));
            }
          });
        });
      });
      return sum;
    })() as unknown as Float;
  }
}
