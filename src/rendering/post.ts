import { HalfFloatType, LinearFilter, Matrix4, NearestFilter, RedFormat, RenderPipeline, Vector2, Vector3, type DataTexture, type Node, type PerspectiveCamera, type Scene, type WebGPURenderer } from 'three/webgpu';
import {
  convertToTexture, cross, dot, exp, float, Fn, If, interleavedGradientNoise, max, mix, pass, rtt, screenCoordinate, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { Atmosphere } from './atmosphere.ts';
import { dream } from './dream.ts';
import type { LightWaves } from './lightWaves.ts';
import { mapUv } from './mapUv.ts';
import type { Sun } from './sun.ts';
import type { Underwater } from './underwater.ts';
import { hill } from './shared.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const P = CONFIG.post, M = CONFIG.water.mist, HALF = 0.5;
const BOW = CONFIG.weather.bow, RAD = Math.PI / 180;

/** Colours of the bow for the cosine of the angle from its middle: violet inside, red outside. The second bow is the other way round. `sun`: the light it is made of, `pale`: the same without its colour. */
const rainbow = (cosine: Float, sun: Vec3, pale: Vec3): Vec3 => {
  const angle = cosine.clamp(-1, 1).acos().div(RAD).toVar();
  const band = (radius: number, wide: number) => {
    const x = angle.sub(radius).div(wide).toVar(), peak = (at: number, soft: number) => hill(x.sub(at).div(soft) as unknown as Float);
    // The red in violet is no stronger than its blue, or an evening sun turns it into a second red bow.
    return vec3(peak(0.33, 0.2).mul(sun.r).add(peak(-0.52, 0.13).mul(0.35).mul(sun.r.min(sun.b) as unknown as Float)), peak(0.05, 0.2).mul(0.9).mul(sun.g), peak(-0.3, 0.2).mul(sun.b));
  };
  const second = band(BOW.second.radiusDeg, -BOW.second.wideDeg).mul(BOW.second.strength);
  // Inside the first bow the sky is a little brighter than outside. A low sun would dye the whole land there, so this light has no colour.
  return band(BOW.radiusDeg, BOW.wideDeg).add(second).add(pale.mul(BOW.inside / BOW.strength).mul(smoothstep(BOW.radiusDeg + 0.5, BOW.radiusDeg - 2.5, angle))) as unknown as Vec3;
};
const buffer = { resolutionScale: HALF, type: HalfFloatType, depthBuffer: false, generateMipmaps: false };

export interface PostSources {
  atmosphere: Atmosphere;
  waves: LightWaves;
  sun: Sun;
  noise: DataTexture;
  /** From tools/bake-water.ts: R ground height, G mist, B its thickness, A spray. */
  mist: DataTexture;
  /** What it looks like from within the water. */
  underwater: Underwater;
}

/**
 * Everything between the 3D scene and the screen, in this order: the scene itself, a small depth
 * map, occlusion and lit ground mist (one shared pass), a depth-aware blur, focus blur, bloom,
 * and a final pass that puts them together. Tone mapping comes last, once.
 */
export class Post {
  private readonly renderer: WebGPURenderer;
  private readonly camera: PerspectiveCamera;
  private readonly sources: PostSources;
  private readonly pipeline: RenderPipeline;
  private readonly scenePass: ReturnType<typeof pass>;
  private readonly lens = uniform(new Vector2(1, 1));
  private readonly view = uniform(new Matrix4());
  private readonly eye = uniform(new Vector3());
  private readonly texel = uniform(new Vector2(1, 1));
  private readonly clock = uniform(0);
  /** Distance to whatever the player looks at. */
  private readonly focus = uniform(20);
  /** Whatever is closer than this many metres stays sharp: the lamp in the hand. */
  readonly held = uniform(0);
  /** Strength of the lens blur. Photo mode changes it. */
  readonly blur = uniform(1);
  /** 0 awake, 1 completely still: the edges of the picture sink into shade. */
  readonly stillness = uniform(0);
  private readonly size = new Vector2();

  constructor(renderer: WebGPURenderer, scene: Scene, camera: PerspectiveCamera, sources: PostSources) {
    this.renderer = renderer;
    this.camera = camera;
    this.sources = sources;
    this.scenePass = pass(scene, camera, { samples: quality.msaa ? 4 : 0, type: HalfFloatType });
    this.pipeline = new RenderPipeline(renderer);
    renderer.dithering = true; // hides steps in the smooth evening sky
  }

  /** Compiles the scene, then wires up the effects, which read the shadow maps created on the way. */
  async compile(): Promise<void> {
    this.update(20, 0);
    await this.scenePass.compileAsync(this.renderer);
    this.pipeline.outputNode = this.graph();
    this.pipeline.needsUpdate = true;
  }

  update(focus: number, dt: number): void {
    const p = this.camera.projectionMatrix.elements, k = dt > 0 ? 1 - Math.exp(-dt / P.focus.seconds) : 1;
    this.lens.value.set(1 / p[0], 1 / p[5]);
    this.view.value.copy(this.camera.matrixWorld);
    this.eye.value.setFromMatrixPosition(this.camera.matrixWorld);
    this.renderer.getDrawingBufferSize(this.size);
    this.texel.value.set(1 / Math.max(1, Math.floor(this.size.x * HALF)), 1 / Math.max(1, Math.floor(this.size.y * HALF)));
    this.focus.value = Math.exp(Math.log(this.focus.value) + (Math.log(Math.max(0.9, focus)) - Math.log(this.focus.value)) * k);
    this.clock.value += dt;
  }

  render(): void {
    this.pipeline.render();
  }

  private graph(): Vec4 {
    const scene = this.scenePass.getTextureNode('output'), viewZ = this.scenePass.getViewZNode() as unknown as Float;
    const { atmosphere, waves, underwater } = this.sources, texel = this.texel;
    const at = uv();
    const point = (q: Vec2, depth: Float) => vec3(q.x.mul(2).sub(1).mul(this.lens.x), q.y.mul(-2).add(1).mul(this.lens.y), -1).mul(depth);

    const depths = rtt(vec4(viewZ.negate(), 0, 0, 1), null, null, { ...buffer, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter } as never);
    const depthAt = (q: Vec2) => (depths as unknown as { sample(q: Vec2): Vec4 }).sample(q).r as unknown as Float;

    // R sunlit mist, G mist in the shade, B occlusion, A how much of the scene shines through
    const air = rtt(this.airNode(depthAt, point), null, null, { ...buffer, minFilter: NearestFilter, magFilter: NearestFilter } as never);
    const airAt = (q: Vec2) => (air as unknown as { sample(q: Vec2): Vec4 }).sample(q);
    const smoothAir = rtt(Fn(() => {
      const here = depthAt(at).toVar(), sum = airAt(at).mul(1.2).toVar(), weight = float(1.2).toVar();
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -2], [0, 2], [-2, 0], [2, 0], [-2, -2], [2, 2], [2, -2], [-2, 2]]) {
        const q = at.add(texel.mul(vec2(x, y))), w = exp(depthAt(q).sub(here).abs().div(here.mul(0.035).add(0.03)).negate()).toVar();
        sum.addAssign(airAt(q).mul(w));
        weight.addAssign(w);
      }
      return sum.div(weight);
    })(), null, null, { ...buffer, minFilter: NearestFilter, magFilter: NearestFilter } as never) as unknown as { sample(q: Vec2): Vec4 };

    // How far out of focus a point is, 0 to 1. Real lenses follow the difference of inverse distances.
    const blurOf = (d: Float) => {
      const off = float(1).div(this.focus).sub(float(1).div(d.max(0.12))).toVar();
      return smoothstep(0.02, 1, off.abs().mul(P.focus.range).mul(this.blur)).mul(step(0, off).mul(P.focus.far - P.focus.near).add(P.focus.near)).mul(step(this.held, d));
    };
    const small = rtt(Fn(() => vec4((scene as unknown as { sample(q: Vec2): Vec4 }).sample(at).rgb.min(24), blurOf(depthAt(at))))(), null, null, { ...buffer, minFilter: LinearFilter, magFilter: LinearFilter } as never);
    const smallAt = (q: Vec2) => (small as unknown as { sample(q: Vec2): Vec4 }).sample(q);
    const soft = quality.focusBlur ? rtt(Fn(() => {
      const here = smallAt(at).toVar(), sum = here.rgb.toVar(), weight = float(1).toVar(), reach = here.a.max(0.12).mul(9).toVar(), spin = interleavedGradientNoise(screenCoordinate.xy).mul(6.283).toVar();
      for (let i = 0; i < 14; i++) {
        const r = Math.sqrt((i + 0.6) / 14), a = spin.add(i * 2.39996), s = smallAt(at.add(vec2(a.cos(), a.sin()).mul(reach).mul(r).mul(texel))).toVar();
        const w = smoothstep(r * 0.5, r * 0.5 + 0.25, s.a.max(here.a.mul(0.6)).add(0.12)).toVar();
        sum.addAssign(s.rgb.mul(w));
        weight.addAssign(w);
      }
      return vec4(sum.div(weight), here.a);
    })(), null, null, { ...buffer, minFilter: LinearFilter, magFilter: LinearFilter } as never) as unknown as { sample(q: Vec2): Vec4 } : null;

    const glow = bloom(convertToTexture(small as never), P.bloom.strength, P.bloom.radius, P.bloom.threshold);
    glow.smoothWidth.value = 1.4;
    glow.setResolutionScale(quality.bloomScale);

    return Fn(() => {
      const depth = viewZ.negate().toVar(), colour = scene.rgb.toVar();
      if (soft) {
        const blur = blurOf(depth);
        colour.assign(mix(colour, soft.sample(at).rgb, smoothstep(0.04, 0.32, blur)));
      }
      // Half-size results are matched to full-size edges by depth.
      const sum = vec4(0).toVar(), weight = float(0).toVar();
      for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
        const q = at.add(texel.mul(vec2(x, y))), w = float(1).div(depthAt(q).sub(depth).abs().div(depth.mul(0.02).add(0.02)).add(0.08)).toVar();
        sum.addAssign(smoothAir.sample(q).mul(w));
        weight.addAssign(w);
      }
      const layer = sum.div(weight).toVar(), bright = smoothstep(0.7, 3, dot(colour, vec3(0.3, 0.6, 0.1)));
      colour.mulAssign(mix(layer.b, 1, bright.mul(0.7)));
      const shade = atmosphere.radiance(vec3(0, 0.55, -0.83)).add(atmosphere.horizon.mul(atmosphere.brightness).mul(0.16));
      // Mist picks up the light of glowing trees along the way.
      const lamps = vec3(0).toVar();
      If(waves.amount.greaterThan(0.001), () => {
        const ray = this.view.mul(vec4(point(at, depth.min(M.reach)), 0)).xyz.toVar();
        for (const t of [0.22, 0.5, 0.86]) lamps.addAssign(waves.around(this.eye.xz.add(ray.xz.mul(t))));
        lamps.mulAssign(CONFIG.waves.mist / 3);
      });
      const rim = smoothstep(0.32, 0.95, at.sub(0.5).mul(vec2(1.25, 1.1)).length().mul(1.35)).mul(this.stillness).mul(CONFIG.stillness.vignette).oneMinus();
      const cool = atmosphere.valley.mul(CONFIG.haze.valley.mist).toVar();
      const seen = colour.mul(layer.a).add(atmosphere.cooled(atmosphere.lampColour as unknown as Vec3, cool.mul(0.75) as unknown as Float).mul(layer.r)).add(atmosphere.cooled(shade as unknown as Vec3, cool as unknown as Float).add(lamps).mul(layer.g)).toVar();
      If(atmosphere.under.greaterThan(0.5), () => {
        const ray = this.view.mul(vec4(point(at, float(1)), 0)).xyz.toVar(), long = ray.length().toVar(), dir = ray.div(long).toVar(), high = underwater.top(this.eye as unknown as Vec3, dir as unknown as Vec3).toVar(), range = depth.mul(long).toVar(), p = this.eye.add(dir.mul(range)).toVar();
        // While the eyes pass the surface, a part of the picture is still in the air. The border is where the front of the lens meets the water.
        const front = this.eye.add(ray.mul(CONFIG.camera.near)).toVar(), wave = front.x.mul(21).add(this.clock.mul(2.1)).sin().add(front.z.mul(17).sub(this.clock.mul(1.7)).sin()).mul(0.0022), off = underwater.level.add(wave).sub(front.y).toVar();
        const wet = smoothstep(-0.0008, 0.0008, off).toVar();
        // On the bed of the ponds lie webs of light. The rock of the deep has worked out its own.
        const bed = smoothstep(CONFIG.world.deep.seam - 2.6, CONFIG.world.deep.seam, p.y).mul(smoothstep(0.03, 0.25, underwater.level.sub(p.y))).toVar(), below = colour.toVar();
        If(bed.greaterThan(0.01), () => { below.mulAssign(underwater.web(underwater.spot(p), underwater.level.sub(p.y), range).sub(0.42).mul(bed).mul(mix(0.8, 0.5, underwater.wide)).mul(atmosphere.daylight.min(1)).add(1).max(0.55)); });
        If(high.lessThan(range), () => { range.assign(high); below.assign(underwater.roof(this.eye as unknown as Vec3, dir as unknown as Vec3, high as unknown as Float)); });
        const middle = this.eye.add(dir.mul(range.mul(0.5).min(float(7).div(underwater.clear)))).toVar(), tint = underwater.tint(middle).toVar(), D = CONFIG.deep;
        const toSun = dot(dir, underwater.toward).max(0).toVar(), beams = (underwater.sun as unknown as Vec3).mul(mix(vec3(0.8, 1, 0.92), tint, 0.6)).mul(underwater.left(underwater.level.sub(middle.y))).mul(toSun.pow(6).mul(0.9).add(toSun.pow(2).mul(0.35)).add(0.4)).mul(D.beams);
        const water = below.mul(underwater.left(range)).mul(layer.a).add(beams.mul(layer.r)).add(tint.mul(underwater.glow).mul(D.haze).mul(layer.g)).toVar();
        water.addAssign(underwater.lamps.halo(this.eye, dir, range).mul(D.halo));
        seen.assign(mix(colour.mul(layer.b), water, wet));
        // A dark, bright-edged line where the water touches the lens.
        seen.mulAssign(hill(off.div(0.0032)).mul(0.55).oneMinus());
      });
      // The bow stands in the air between here and there, so it shows against far cliffs as well as against the sky.
      If(atmosphere.bow.greaterThan(0.001).and(atmosphere.under.lessThan(0.5)).and(atmosphere.enclosed.lessThan(0.5)), () => {
        const ray = this.view.mul(vec4(point(at, float(1)), 0)).xyz.toVar(), long = ray.length().toVar(), away = depth.mul(long).toVar();
        const sun = mix(atmosphere.lampColour.mul(0.32), atmosphere.horizon.mul(atmosphere.brightness), 0.35).toVar(), pale = vec3(dot(sun, vec3(0.3, 0.6, 0.1)));
        seen.addAssign(rainbow(dot(ray.div(long), atmosphere.bowAxis) as unknown as Float, sun as unknown as Vec3, pale as unknown as Vec3).mul(atmosphere.bow).mul(exp(away.div(-BOW.air)).oneMinus().mul(smoothstep(5, 48, away))));
      });
      const done = seen.add((glow as unknown as Vec4).rgb).mul(rim).toVar();
      // The edges of a dream are never quite there. And the lids of somebody who falls asleep: two soft shades that meet a little below the middle.
      done.mulAssign(smoothstep(0.42, 1, at.sub(0.5).mul(vec2(1.2, 1.15)).length().mul(1.3)).mul(dream.share).mul(0.5).oneMinus());
      If(dream.lids.greaterThan(0.001), () => {
        const x = at.x.mul(2).sub(1), y = at.y.mul(2).sub(1.12).abs(), gap = mix(1.75, -0.03, dream.lids).sub(x.mul(x).mul(dream.lids).mul(0.24));
        done.mulAssign(smoothstep(gap, gap.sub(mix(0.5, 0.34, dream.lids)), y).mul(dream.lids.mul(0.35).oneMinus()));
      });
      return vec4(done, 1);
    })();
  }

  private airNode(depthAt: (q: Vec2) => Float, point: (q: Vec2, depth: Float) => Vec3): Vec4 {
    const { atmosphere, noise, mist, sun, underwater } = this.sources, O = P.occlusion, texel = this.texel, clock = this.clock;
    const maps = sun.maps.map(({ shadow, until }) => ({ map: shadow.map!.depthTexture!, matrix: uniform(shadow.matrix), until }));

    /** 1 in sunlight, 0 in shadow. One sample per step is plenty, the blur does the rest. */
    const lit = (p: Vec3, away: Float): Float => {
      const result = float(1).toVar();
      const look = (i: number) => {
        const c = maps[i].matrix.mul(vec4(p, 1)).xyz.toVar();
        result.assign(texture(maps[i].map, vec2(c.x, c.y.oneMinus())).compare(c.z.sub(0.0006)).r);
      };
      const choose = (i: number): void => {
        if (i === maps.length - 1) return void If(away.lessThan(maps[i].until), () => look(i));
        If(away.lessThan(maps[i].until), () => look(i)).Else(() => choose(i + 1));
      };
      if (maps.length) choose(0);
      return result;
    };

    return Fn(() => {
      const at = uv(), depth = depthAt(at).toVar(), p = point(at, depth).toVar(), grain = interleavedGradientNoise(screenCoordinate.xy).toVar();

      // ---- occlusion: how much of the space just above this point is taken up
      const open = float(1).toVar();
      If(depth.lessThan(70), () => {
        const side = (o: Vec2) => {
          const a = depthAt(at.add(o)).toVar(), b = depthAt(at.sub(o)).toVar();
          return a.sub(depth).abs().lessThan(b.sub(depth).abs()).select(point(at.add(o), a).sub(p), p.sub(point(at.sub(o), b)));
        };
        const n = cross(side(vec2(0, texel.y)), side(vec2(texel.x, 0))).normalize().toVar();
        const reach = float(O.radius).div(depth.mul(this.lens.y).mul(2)).clamp(0.004, 0.11).toVar(), blocked = float(0).toVar(), count = quality.occlusionSamples;
        for (let i = 0; i < count; i++) {
          const a = grain.add(i * 0.618034).mul(6.283), r = reach.mul(grain.mul(0.9).add(i + 0.1).div(count));
          const q = at.add(vec2(a.cos().mul(this.lens.y.div(this.lens.x)), a.sin()).mul(r)), v = point(q, depthAt(q)).sub(p).toVar(), far = dot(v, v).toVar();
          blocked.addAssign(max(dot(v, n).sub(depth.mul(0.0022)), 0).div(far.add(0.012).sqrt()).mul(smoothstep(O.radius * O.radius * 0.2, O.radius * O.radius * 2.2, far).oneMinus()));
        }
        open.assign(blocked.mul(O.strength * 1.9 / count).oneMinus().clamp(0.12, 1).pow(1.25));
        open.assign(mix(open, 1, smoothstep(22, 70, depth)));
      });

      // ---- mist: walk along the ray and collect what the sun and the sky light up
      const ray = this.view.mul(vec4(p, 0)).xyz.toVar(), length = ray.length().toVar(), dir = ray.div(length).toVar(), end = length.min(M.reach).toVar();
      const through = float(1).toVar(), bright = float(0).toVar(), dim = float(0).toVar(), beams = float(0).toVar(), shaded = float(0).toVar(), steps = quality.mistSteps, before = float(0).toVar();
      const toSun = dot(dir, atmosphere.lampDirection).max(0).toVar(), phase = toSun.pow(8).mul(0.75).add(toSun.pow(2).mul(0.2)).add(0.085).toVar();
      const cosine = depth.div(length).toVar();
      If(atmosphere.enclosed.lessThan(0.5).and(atmosphere.under.lessThan(0.5)), () => { for (let i = 0; i < steps; i++) {
        // Short steps close by, longer ones further out.
        const t = grain.add(i).div(steps).pow(1.7).mul(end).toVar(), span = float((i + 1) / steps).pow(1.7).mul(end).sub(before).toVar();
        before.addAssign(span);
        const q = this.eye.add(dir.mul(t)).toVar();
        const land = texture(mist, mapUv(q.xz)).toVar() as unknown as Vec4, above = q.y.sub(land.r).toVar();
        // Mist drifts down the canyon in slow billows. Steps longer than a layer is thick see it spread out.
        const drift = q.xz.add(vec2(clock.mul(0.12), clock.mul(M.drift)));
        const billow = texture(noise, drift.div(23)).r.mul(0.6).add(texture(noise, vec2(drift.x.add(above.mul(1.3)), drift.y.add(clock.mul(M.drift * 0.6))).div(8.3)).g.mul(0.4));
        const thick = land.b.max(span.mul(dir.y.abs()).mul(0.4)).toVar(), curls = smoothstep(0.34, 0.66, billow).mul(1.5).add(0.12);
        const layer = exp(above.max(0).div(thick).negate()).mul(land.b.div(thick)).mul(smoothstep(-2.4, -0.4, above)).toVar();
        const splash = exp(above.max(0).div(1.7).negate()).mul(land.a).mul(curls.mul(0.5).add(0.5)).mul(smoothstep(-1.5, 0, above));
        const dense = layer.mul(land.g).mul(curls).mul(M.density).mul(atmosphere.mist).mul(atmosphere.valley.mul(CONFIG.haze.valley.thin - 1).add(1)).mul(atmosphere.beyond(t as unknown as Float)).add(splash.mul(M.spray)).toVar();
        const kept = exp(dense.mul(span).negate()).toVar(), part = through.mul(kept.oneMinus()).toVar(), sunny = lit(q, t.mul(cosine)).toVar();
        bright.addAssign(part.mul(sunny));
        dim.addAssign(part);
        beams.addAssign(exp(above.max(0).div(-9)).mul(span).mul(sunny).mul(through));
        shaded.addAssign(sunny.oneMinus().mul(span));
        through.mulAssign(kept);
      } });
      // Sunlit air only stands out where part of the way lies in shade. In the open it is simply haze, and the deep
      // shadow of a floating rock stays dark.
      const share = shaded.div(end).toVar(), shafts = beams.mul(M.shafts).mul(atmosphere.beams).mul(atmosphere.valley.mul(CONFIG.haze.valley.beams - 1).add(1)).mul(smoothstep(0.08, 0.6, share)).mul(smoothstep(0.55, 0.95, share).mul(0.6).oneMinus()).min(0.5);
      const result = vec4(bright.add(shafts).mul(phase), dim, open, through).toVar();
      // In the water: sunbeams below the wells and between the leaves on the ponds, and the light of the water itself.
      If(atmosphere.under.greaterThan(0.5), () => {
        const { clear } = underwater, far = length.min(underwater.top(this.eye as unknown as Vec3, dir as unknown as Vec3)).toVar(), S = clear.mul(CONFIG.deep.scatter).toVar(), rays = float(0).toVar(), water = float(0).toVar();
        If(underwater.wide.lessThan(0.5), () => { rays.assign(underwater.shafts(this.eye, dir, far.min(42) as unknown as Float, grain, Math.max(8, steps))); });
        const some = far.min(float(42).div(clear)).toVar();
        for (let i = 0; i < 6; i++) {
          const t = grain.add(i).div(6).pow(1.4).mul(some).toVar(), span = some.mul(((i + 1) / 6) ** 1.4 - (i / 6) ** 1.4);
          water.addAssign(underwater.haze(this.eye.add(dir.mul(t))).mul(exp(t.mul(S).negate())).mul(span).mul(S));
        }
        If(atmosphere.enclosed.lessThan(0.5).and(this.eye.y.greaterThan(CONFIG.world.deep.seam - 1)), () => {
          const end = far.min(float(16).div(clear)).toVar();
          for (let i = 0; i < 7; i++) {
            const t = grain.add(i).div(7).mul(end).toVar(), q = this.eye.add(dir.mul(t)).toVar(), high = smoothstep(CONFIG.world.deep.seam - 1, CONFIG.world.deep.seam, q.y);
            // In the ocean of the dream the beams are broad, so that they can be told apart from far away.
            const web = mix(underwater.web(underwater.spot(q), float(6)).mul(0.9).add(0.25), smoothstep(0.35, 1.15, underwater.web(underwater.spot(q).div(5.5) as unknown as Vec2, float(5))).mul(2.6).add(0.05), underwater.wide);
            rays.addAssign(lit(q, t.mul(cosine)).mul(high).mul(web).mul(exp(t.mul(S).negate())).mul(end.div(7)).mul(clear).mul(0.45));
          }
        });
        result.assign(vec4(rays, water, open, exp(far.mul(S).negate())));
      });
      return result;
    })();
  }
}
