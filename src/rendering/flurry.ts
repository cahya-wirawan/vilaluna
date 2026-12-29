import { BufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type DataTexture, type Node } from 'three/webgpu';
import { cameraPosition, cameraViewMatrix, cos, exp, float, Fn, hash, instanceIndex, mix, positionGeometry, sin, smoothstep, step, texture, uint, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { Atmosphere } from './atmosphere.ts';
import { dream } from './dream.ts';
import type { GardenMap } from './gardenMap.ts';
import { mapUv } from './mapUv.ts';
import { nightHue, shadeOf } from './night.ts';
import { colour } from './plantMaterials.ts';
import type { Wind } from './wind.ts';
import { worldTime } from './worldTime.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const F = CONFIG.seasons.flurry, [WIDE, HIGH] = F.box;

/**
 * What sinks through the air in two of the seasons: petals that turn over and over, or crystals of ice that catch the light for a
 * moment. They fill a box around the camera that wraps around as you walk, like the rain. One draw call, and none in the other seasons.
 */
export class Flurry {
  readonly mesh: Mesh;
  private readonly amount = uniform(0);
  /** 0: petals, 1: ice. */
  private readonly icy = uniform(0);

  constructor(atmosphere: Atmosphere, wind: Wind, field: DataTexture, garden: GardenMap) {
    const g = new InstancedBufferGeometry(), m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 0;
    m.name = 'flurry';
    m.fog = false;
    const vAt = varyingProperty('vec4', 'vFlurryAt') as unknown as Vec4 & { assign(v: unknown): void }, vTint = varyingProperty('vec3', 'vFlurryTint') as unknown as Vec3 & { assign(v: unknown): void };
    m.positionNode = Fn(() => {
      const seed = uint(instanceIndex).mul(uint(17)), r = [0, 1, 2, 3, 4, 5].map((i) => hash(seed.add(uint(i * 70001 + 5)))) as unknown as Float[], t = worldTime, turn = r[3].mul(6.283), icy = this.icy;
      const wrap = (v: Float, eye: Float) => v.sub(eye).div(WIDE).fract().sub(0.5).mul(WIDE).add(eye);
      const way = wind.direction.mul(wind.travelled.mul(r[4].mul(0.4).add(0.3)).mul(mix(0.42, 0.16, icy)));
      // Petals swing from side to side while they fall.
      const swing = mix(0.42, 0.12, icy), pace = r[5].mul(0.5).add(0.75);
      const x = wrap(r[0].mul(WIDE).add(way.x).add(sin(t.mul(pace).add(turn)).mul(swing)), cameraPosition.x), z = wrap(r[1].mul(WIDE).add(way.y).add(cos(t.mul(pace.mul(0.83)).add(turn.mul(1.7))).mul(swing)), cameraPosition.z);
      const land = garden.lawn((texture(field, mapUv(vec2(x, z))) as unknown as { level(n: number): Vec4 }).level(0) as unknown as Vec4, vec2(x, z)).toVar() as unknown as Vec4;
      const steps = dream.falls.mul(mix(F.petals.fall, F.ice.fall, icy)).mul(pace).div(HIGH).toVar(), down = r[2].sub(steps).fract().toVar();
      // In a dream they rise past somebody who floats far above the ground.
      const past = cameraPosition.y.sub(HIGH * 0.5).toVar(), about = r[2].mul(HIGH).sub(steps.mul(HIGH)).sub(past).div(HIGH).fract().mul(HIGH).add(past), low = land.r.max(CONFIG.world.fen.water).toVar();
      const p = vec3(x, mix(low.add(down.mul(HIGH)).add(0.02), about.max(low), dream.share), z).toVar(), range = p.sub(cameraPosition).length().toVar();
      // They come out of nothing far up, and are gone where they touch the ground.
      const seen = smoothstep(WIDE * 0.5, WIDE * 0.3, range).mul(smoothstep(0.45, 1.3, range)).mul(mix(smoothstep(1, 0.86, down).mul(smoothstep(0, 0.02, down)), smoothstep(HIGH * 0.5, HIGH * 0.36, p.y.sub(cameraPosition.y).abs()), dream.share)).mul(step(r[4], this.amount));
      const a = turn.add(t.mul(pace).mul(1.7)), b = turn.mul(2.3).add(t.mul(pace).mul(1.1));
      // A crystal shines only while one of its faces throws the light over here.
      const glint = sin(t.mul(pace.mul(2.1)).add(turn.mul(5))).mul(0.5).add(0.5).pow(9).mul(F.ice.glint).add(0.1);
      const size = mix(F.petals.size, F.ice.size, icy).mul(r[3].mul(0.7).add(0.65)).mul(dream.share.mul(1.7).add(1)).toVar(), wide = size.max(range.mul(0.0011)).toVar();
      vAt.assign(vec4(positionGeometry.xy, seen.mul(size.div(wide).pow(1.2)).mul(mix(float(1), glint, icy)), r[5]));
      const light = mix(atmosphere.middle, vec3(1, 0.98, 0.95), 0.7).mul(atmosphere.brightness).mul(1.15).add((atmosphere.lampColour as unknown as Vec3).mul(0.05));
      const petal = mix(colour(F.petals.colours[0]), colour(F.petals.colours[1]), r[5]).mul(light).mul(sin(a).mul(0.14).add(0.86));
      const ice = mix(vec3(0.9, 0.97, 1).mul(light).mul(1.5), nightHue(x, land.r, shadeOf(vec2(x, z) as unknown as Vec2, r[5])).mul(0.55).add(0.25), atmosphere.stars);
      vTint.assign(mix(petal, ice, icy));
      const right = (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, up = (vec4(0, 1, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz;
      // Petals turn in space. Ice is a small light, and always faces the eye.
      const u = positionGeometry.x, v = positionGeometry.y.mul(mix(0.78, 1, icy)), ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
      const flat = vec3(ca.mul(cb), sb, sa.mul(cb)).mul(u).add(vec3(sa.negate(), 0, ca).mul(v)), facing = right.mul(u).add(up.mul(v));
      return p.add(mix(flat, facing, icy).mul(wide));
    })();
    m.fragmentNode = Fn(() => {
      const p = vAt.xy, r = p.length().toVar(), icy = this.icy;
      // A petal is narrow at its foot and has a small notch in its rim.
      const rim = p.y.mul(0.3).add(0.78).sub(smoothstep(0.24, 0, p.x.abs()).mul(smoothstep(0.4, 0.9, p.y)).mul(0.24)), petal = smoothstep(rim, rim.sub(0.14), p.x.abs().mul(1.12).max(r.mul(0.9)));
      return vec4(vTint, mix(petal.mul(0.94), exp(r.mul(r).mul(-7)), icy).mul(vAt.z).min(1));
    })();
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'flurry';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 52;
    this.mesh.visible = false;
  }

  /** `petals`, `ice`: how much of each is in the air, 0..1. */
  update(petals: number, ice: number): void {
    const icy = ice > petals;
    this.icy.value = icy ? 1 : 0;
    this.amount.value = Math.max(petals, ice);
    this.mesh.visible = this.amount.value > 0.02;
    (this.mesh.geometry as InstancedBufferGeometry).instanceCount = F.count;
  }
}
