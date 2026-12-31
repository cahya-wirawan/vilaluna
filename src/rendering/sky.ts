import {
  BackSide, Color, Mesh, MeshBasicNodeMaterial, PMREMGenerator, Scene, SphereGeometry, Vector3,
  type DataTexture, type Node, type PMREMNode, type Texture, type WebGPURenderer,
} from 'three/webgpu';
import {
  cross, dot, exp, float, Fn, fwidth, hash, If, mix, normalize, pmremTexture, positionLocal, sin, smoothstep, sqrt, step, texture, uint, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { planetFrame } from '../world/planet.ts';
import type { Atmosphere, Vec3 } from './atmosphere.ts';
import { dream } from './dream.ts';
import type { FallingStars } from './fallingStars.ts';
import { season } from './season.ts';
import { StormSky } from './stormSky.ts';
import { finished } from './renderer.ts';
import { reflectIn } from './reflection.ts';
import { worldTime as time } from './worldTime.ts';
import { hill } from './shared.ts';

type Float = Node<'float'>;
const P = CONFIG.sky.planet, E = CONFIG.wonders.eclipse;

/** Sky dome with the ringed planet, high cloud and sun. Also bakes the HDR environment light. */
export class Sky {
  readonly mesh: Mesh;
  private readonly atmosphere: Atmosphere;
  private readonly noise: DataTexture;
  private readonly bakeScene = new Scene();
  private readonly lights: Texture[] = [];
  private from!: PMREMNode;
  private to!: PMREMNode;
  private readonly share = uniform(0);
  /** How large the planet is, see planet.ts. */
  private readonly size = uniform(planetFrame.size);
  private readonly falling: FallingStars;
  /** The clouds of a storm far away. */
  readonly storm: StormSky;

  constructor(atmosphere: Atmosphere, noise: DataTexture, falling: FallingStars) {
    this.atmosphere = atmosphere;
    this.falling = falling;
    this.noise = noise;
    this.storm = new StormSky(noise);

    const material = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
    material.colorNode = this.skyNode(true);
    this.mesh = new Mesh(new SphereGeometry(1400, 48, 24), material);
    this.mesh.name = 'sky';
    this.mesh.frustumCulled = false;
    reflectIn(this.mesh);
    this.mesh.renderOrder = 10; // after the ground, so hidden sky pixels cost nothing

    const bake = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
    bake.colorNode = Fn(() => {
      const dir = normalize(positionLocal);
      return mix(this.skyNode(false), atmosphere.bounce, smoothstep(-0.12, 0.04, dir.y).oneMinus());
    })();
    this.bakeScene.add(new Mesh(new SphereGeometry(10, 48, 24), bake));
  }

  follow(position: Vector3): void {
    this.mesh.position.copy(position);
    this.size.value = planetFrame.size;
  }

  /**
   * Renders the sky into one filtered HDR environment map per entry of the day table, and one for an eclipse, while loading.
   * During play, materials mix the two nearest ones, so the light never jumps and nothing is baked. Each one takes 40 passes, and
   * Safari keeps memory for every pass that waits: some 350 MB for all of them. So the next one begins when the last is done.
   */
  async bakeDay(renderer: WebGPURenderer, scene: Scene, count: number, show: (entry: number) => void): Promise<void> {
    const generator = new PMREMGenerator(renderer), size = quality.skyLight;
    // Three.js 0.188 makes none below 256, although nothing in it depends on that. Should this inner part change, they are 256 again.
    if (size < 256) (generator as unknown as { _setSize(): void; _cubeSize: number })._setSize = function () { this._cubeSize = size; };
    for (let i = 0; i < count; i++) {
      show(i);
      this.lights.push(generator.fromScene(this.bakeScene, 0.02, 0.1, 100, { size }).texture);
      await finished(renderer);
    }
    generator.dispose();
    this.from = pmremTexture(this.lights[0]) as unknown as PMREMNode;
    this.to = pmremTexture(this.lights[0]) as unknown as PMREMNode;
    scene.environmentNode = mix(this.from as unknown as Vec3, this.to as unknown as Vec3, this.share);
  }

  /** Chooses the two environment maps to mix. */
  light(from: number, to: number, share: number): void {
    this.from.value = this.lights[from];
    this.to.value = this.lights[to];
    this.share.value = share;
  }

  private skyNode(withSun: boolean): Vec3 {
    const A = this.atmosphere, C = CONFIG.sky.clouds;
    return Fn(() => {
      const dir = normalize(positionLocal).toVar();
      const colour = A.radiance(dir).toVar();
      const toSun = dot(dir, A.sunDirection).max(0).toVar();

      const planet = this.planetNode(dir).toVar(), veiled = A.overcast.mul(A.stars).toVar(); // rain clouds at night
      if (withSun) colour.addAssign(this.starsNode(dir).mul(planet.a.oneMinus()));
      // The planet sits behind the air, so it glows through the sky and pales toward the horizon.
      // Pure blue air on top would bleach the amber, so its lit side holds some of that back.
      const lit = smoothstep(0.02, 0.4, planet.r).mul(planet.a);
      // With the sun behind it, the globe is darker than the sky around it, for the air in front of it lies in its shadow.
      colour.mulAssign(lit.mul(P.holdBackSky).max(planet.a.mul(A.eclipse).mul(E.globe)).oneMinus());
      colour.addAssign(planet.rgb.mul(smoothstep(-0.02, 0.5, dir.y).mul(0.5).add(0.5)).mul(veiled.mul(CONFIG.rain.planet).oneMinus()));

      if (withSun) colour.addAssign(this.auroraNode(dir).mul(planet.a.mul(0.75).oneMinus()));
      // Shooting stars burn in the air, much closer than the planet.
      if (withSun) colour.addAssign(this.falling.node(dir));

      const plane = dir.xz.div(dir.y.max(0).add(0.14)).toVar();
      const drift = time.mul(C.drift);
      const wide = texture(this.noise, plane.mul(vec2(0.035, 0.075)).add(vec2(drift, 0))).r;
      const fine = texture(this.noise, plane.mul(vec2(0.11, 0.21)).add(vec2(drift.mul(2.1), wide.mul(0.22)))).g;
      const cover = smoothstep(C.cover, C.cover + 0.4, wide.mul(0.62).add(fine.mul(0.38)).add(A.overcast.mul(CONFIG.rain.clouds)));
      const veil = cover.mul(smoothstep(0.03, 0.3, dir.y)).mul(A.overcast.mul(0.36).add(C.opacity));
      const cloud = mix(A.horizon, mix(vec3(1, 0.95, 0.88), uniform(new Color(CONFIG.rain.nightClouds)) as unknown as Vec3, veiled), 0.55).mul(A.brightness).add(A.glow.mul(toSun.pow(5)).mul(0.9));
      colour.assign(mix(colour, cloud, veil));
      if (withSun) colour.assign(this.storm.over(colour, dir, A.planetDirection as unknown as Vec3));

      // The disc shows through the rings, but not through the globe.
      if (withSun) colour.addAssign(A.glow.mul(smoothstep(0.99985, 0.99994, toSun)).mul(planet.a.oneMinus().mul(28)));
      return withSun ? A.overSky(colour, dir) : colour;
    })();
  }

  /** Slow curtains of light, green at their hem and violet to rose above. Each is one line of noise, seen at five heights. */
  private auroraNode(dir: Vec3): Vec3 {
    const A = this.atmosphere, L = CONFIG.night.aurora, noise = this.noise, tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3, LAYERS = 5;
    return Fn(() => {
      const sum = vec3(0).toVar();
      If(A.stars.greaterThan(0.01).and(dir.y.greaterThan(0.03)), () => {
        const low = tint(L.low), middle = tint(L.middle), high = tint(L.high), drift = time.mul(0.0035);
        // They come and go: large parts of the sky stay dark and full of stars. Turned and bent, so that no edge of the noise shows.
        const flat = dir.xz.div(dir.y.add(0.34)).toVar(), turned = vec2(flat.x.mul(0.81).sub(flat.y.mul(0.59)), flat.x.mul(0.59).add(flat.y.mul(0.81))).toVar();
        const wide = texture(noise, turned.mul(0.06).add(vec2(drift.mul(0.7), 0.4))).level(float(0)).toVar(), place = smoothstep(0.36, 0.66, wide.r).toVar(), plain = turned.add(wide.rg.sub(0.5).mul(1.5)).toVar(), rays = texture(noise, plain.mul(1.15).add(vec2(drift.mul(-2), 0.21))).level(float(1)).g.toVar();
        for (let k = 0; k < LAYERS; k++) {
          const h = k / (LAYERS - 1), at = plain.mul(0.105 * (1 + 0.05 * k)).toVar();
          const n = texture(noise, at.add(vec2(drift, drift.mul(-0.6)))).level(float(1.5)).r.sub(0.5).abs().toVar();
          const line = hill(n.div(0.034 + 0.03 * h)).add(exp(n.div(-0.13)).mul(0.14));
          sum.addAssign((h < 0.5 ? mix(low, middle, h * 2) : mix(middle, high, h * 2 - 1)).mul(line).mul(smoothstep(0.28, 0.74, rays).mul(1.1 * h + 0.3).add(0.75 - 0.45 * h)).mul((1.15 - 0.55 * h) / LAYERS));
        }
        sum.mulAssign(place);
        sum.mulAssign(A.stars.mul(smoothstep(0.03, 0.26, dir.y)).mul(A.overcast.mul(CONFIG.rain.aurora).oneMinus()).mul(season.aurora.mul(L.strength)));
      });
      return sum;
    })();
  }

  /** Stars, each in its own cell of a grid folded over the sky, and a faint band of light. They turn with the hours. */
  private starsNode(dir: Vec3): Vec3 {
    const A = this.atmosphere, S = CONFIG.sky.stars, noise = this.noise;
    const signs = (v: Node<'vec2'>) => step(0, v).mul(2).sub(1);
    return Fn(() => {
      const sum = vec3(0).toVar();
      If(A.stars.greaterThan(0.005).and(dir.y.greaterThan(0)), () => {
        const q = (A.starFrame.mul(dir) as unknown as Vec3).toVar(), flat = q.xy.div(q.x.abs().add(q.y.abs()).add(q.z.abs())).toVar();
        const at = q.z.lessThan(0).select(flat.yx.abs().oneMinus().mul(signs(flat)), flat).mul(S.cells).toVar(), cell = at.floor().toVar();
        const seed = uint(cell.x.add(512)).mul(uint(1024)).add(uint(cell.y.add(512))).toVar();
        const r1 = hash(seed), r2 = hash(seed.add(uint(1500000))), r3 = hash(seed.add(uint(3000000))).toVar(), r4 = hash(seed.add(uint(4500000))).toVar();
        const p = cell.add(vec2(r1, r2).mul(0.64).add(0.18)).div(S.cells).toVar(), up = p.x.abs().add(p.y.abs()).oneMinus().toVar();
        const star = vec3(up.lessThan(0).select(p.yx.abs().oneMinus().mul(signs(p)), p), up).normalize();
        const away = q.sub(star).length(), rank = r3.div(S.share).clamp(0, 1).oneMinus().toVar(); // few bright ones, many faint ones
        const size = float(S.size).mul(rank.mul(0.9).add(0.75));
        const shimmer = sin(time.mul(r4.mul(1.6).add(0.7)).add(r1.mul(40))).mul(0.16).add(0.84);
        const tint = mix(vec3(1, 0.78, 0.58), vec3(0.72, 0.86, 1), r4);
        sum.addAssign(tint.mul(smoothstep(size.mul(0.25), size, away).oneMinus()).mul(rank.pow(3).mul(2.6).add(0.28)).mul(step(r3, S.share)).mul(shimmer).mul(S.brightness));
        const river = dot(q, vec3(0.36, 0.48, 0.8)), cloud = texture(noise, q.xy.mul(0.9)).level(float(1)).r.mul(texture(noise, q.yz.mul(2.3)).level(float(1)).g).mul(3.2);
        sum.addAssign(vec3(0.8, 0.86, 1).mul(hill(river.mul(4.2))).mul(cloud).mul(S.band));
        sum.mulAssign(A.stars.mul(A.overcast.mul(CONFIG.rain.stars).oneMinus()).mul(smoothstep(0.02, 0.3, dir.y)));
      });
      return sum;
    })();
  }

  /** The gas giant, drawn analytically in its own tangent plane. No mesh, no texture, always sharp. */
  private planetNode(dir: Vec3): Node<'vec4'> {
    const A = this.atmosphere, noise = this.noise;
    const { centre, along: U, above: V } = planetFrame;
    const c = uniform(centre), u = uniform(U), v = uniform(V);
    const { size } = this;
    const axis = uniform(new Vector3(0, Math.sqrt(1 - P.ringOpening ** 2), P.ringOpening));

    const dark = uniform(new Color(P.dark)), amber = uniform(new Color(P.amber));
    const cream = uniform(new Color(P.cream)), ringTint = uniform(new Color(P.ring));
    const inner = uniform(new Color(E.rim.inner)), outer = uniform(new Color(E.rim.outer));

    const ringDensity = (radius: Float): Float => {
      const x = radius.sub(P.ringInner).div(P.ringOuter - P.ringInner);
      const broad = texture(noise, vec2(x.mul(0.8), 0.31)).r, thin = texture(noise, vec2(x.mul(2.6), 0.77)).g;
      const bands = smoothstep(0.26, 0.66, broad.mul(0.55).add(thin.mul(0.45))).mul(0.8).add(0.2);
      const gap = smoothstep(0.012, 0.026, x.sub(0.63).abs());
      return bands.mul(gap).mul(smoothstep(0, 0.05, x)).mul(smoothstep(0.93, 1, x).oneMinus());
    };

    return Fn(() => {
      const ahead = dot(dir, c).toVar();
      const q = vec2(dot(dir, u), dot(dir, v)).div(ahead.max(0.05)).div(size).toVar();
      const front = smoothstep(0.1, 0.2, ahead);
      // Sunlight in the planet's own frame: x along the rings, z toward the viewer.
      const sun = vec3(dot(A.sunDirection, u), dot(A.sunDirection, v), dot(A.sunDirection, c).negate()).normalize().toVar();

      // Globe
      const r = q.length().toVar();
      const edge = fwidth(r).max(1e-4);
      const disc = smoothstep(edge.negate(), edge, r.oneMinus()).toVar();
      const height = sqrt(q.dot(q).oneMinus().max(0)).toVar();
      const n = vec3(q, height).toVar();
      const latitude = dot(n, axis).toVar();
      const along = n.x.toVar();
      const spin = time.mul(0.0004);
      const swirl = texture(noise, vec2(along.mul(0.3).add(spin), latitude.mul(1.3))).r.sub(0.5);
      const curl = texture(noise, vec2(along.mul(0.75).add(spin.mul(1.7)), latitude.mul(3.1))).g.sub(0.5);
      const bandY = latitude.add(swirl.mul(0.05)).add(curl.mul(0.035)).toVar();
      const broad = texture(noise, vec2(0.13, bandY.mul(0.62))).r;
      const thin = texture(noise, vec2(along.mul(0.02).add(0.71), bandY.mul(1.9))).g;
      const tone = smoothstep(0.24, 0.74, broad.mul(0.6).add(thin.mul(0.4))).toVar();
      const storm = vec2(along.sub(0.3).div(0.17), latitude.add(0.34).add(swirl.mul(0.03)).div(0.065)).length();
      tone.assign(mix(tone, float(0.95), smoothstep(0.5, 1.1, storm).oneMinus().mul(0.7)));
      const surface = mix(mix(dark, amber, smoothstep(0, 0.55, tone)), cream, smoothstep(0.5, 1, tone)).toVar();

      const facing = dot(n, sun).toVar();
      const light = smoothstep(-0.12, 0.95, facing).toVar();
      // Rings cast thin shadows on the globe.
      const reach = latitude.negate().div(dot(sun, axis)).toVar();
      const struck = n.add(sun.mul(reach)).length();
      light.mulAssign(reach.greaterThan(0).select(ringDensity(struck).mul(0.62).oneMinus(), float(1)));
      const limb = height.pow(0.45).mul(0.6).add(0.4);
      const rim = height.oneMinus().max(0).pow(3).mul(smoothstep(-0.05, 0.6, facing));
      const globe = surface.mul(light.max(A.brightness.mul(0.85).add(0.32).mul(P.nightSide))).mul(limb).add(A.glow.mul(rim).mul(0.35));

      // Rings: where the view line crosses the ring plane.
      const depth = q.y.mul(axis.y).div(axis.z).negate().toVar();
      const ringPoint = vec3(q, depth).toVar();
      const density = ringDensity(ringPoint.length()).toVar();
      const behind = dot(ringPoint, sun).toVar();
      const miss = cross(ringPoint, sun).length();
      const shade = behind.lessThan(0).select(smoothstep(0.96, 1.03, miss), float(1)).mul(0.92).add(0.08);
      const ring = mix(ringTint, cream, density.mul(0.5)).mul(shade).mul(0.72);
      const covered = disc.mul(depth.lessThan(height).select(float(1), float(0)));
      const ringAlpha = density.mul(0.86).mul(covered.oneMinus()).toVar();

      const colour = globe.mul(disc).mul(ringAlpha.oneMinus()).add(ring.mul(ringAlpha)).toVar();
      // An eclipse: sunlight bends around the globe through its air and draws a thin ring of fire, brightest where the sun is
      // closest. The rings are lit from behind, and their thin bands shine more than the dense ones.
      If(A.eclipse.greaterThan(0.001), () => {
        const near = dot(dir, A.sunDirection).max(0).toVar(), off = r.sub(1).toVar(), W = E.rim.width;
        // Clouds high in its air let more light through at some places than at others.
        const cloudy = texture(noise, vec2(latitude.mul(0.9), along.mul(0.35).add(0.6))).level(float(1)).g.mul(1.5).add(0.2);
        const air = off.lessThan(0).select(exp(off.div(W)), exp(off.div(-W * 2.2)).mul(0.8)).mul(cloudy).toVar(), wide = exp(off.abs().div(-W * 12)).mul(0.08);
        const fire = mix(inner, outer, smoothstep(0, W * 3, off)).mul(air.add(wide)).mul(near.pow(48).mul(0.75).add(near.pow(420).mul(1.6)).add(0.06)).mul(E.rim.glow);
        const shine = mix(ringTint, cream, 0.4).mul(density.mul(density.mul(0.8).oneMinus())).mul(covered.oneMinus()).mul(shade).mul(near.pow(9)).mul(E.ringGlow);
        colour.addAssign(fire.mul(ringAlpha.mul(0.7).oneMinus()).add(shine).mul(A.eclipse).div(P.brightness));
      });
      // In a dream it is near enough to be touched, and rings like a bowl.
      If(dream.share.greaterThan(0.5), () => {
        const { rung } = dream, age = time.sub(rung.z).max(0).toVar(), off = q.sub(rung.xy).length().toVar(), wave = (k: number) => hill(off.sub(age.mul(0.42).sub(k * 0.24)).div(age.mul(0.02).add(0.045))).mul(exp(age.mul(-0.42))).mul(1 - k * 0.3);
        colour.addAssign(mix(cream, vec3(1, 0.96, 0.9), 0.5).mul(wave(0).add(wave(1)).add(wave(2))).mul(disc.max(ringAlpha)).mul(rung.w).mul(1.5));
      });
      return vec4(colour.mul(P.brightness).mul(front), disc.max(ringAlpha).mul(front));
    })();
  }
}
