import {
  BufferAttribute, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NearestFilter, NodeMaterial, QuadMesh, RenderTarget, RGBAFormat, Sphere, Vector3, Vector4,
  type DataTexture, type Frustum, type Node, type PerspectiveCamera, type TextureNode, type WebGPURenderer,
} from 'three/webgpu';
import { cos, exp, float, Fn, hash, If, int, ivec2, Loop, mix, sin, smoothstep, step, texture, textureLoad, uint, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createMothMaterial } from '../rendering/mothMaterial.ts';
import { mapUv } from '../rendering/mapUv.ts';
import { reflectIn } from '../rendering/reflection.ts';
import { castIn } from '../rendering/sun.ts';
import type { GardenMap } from '../rendering/gardenMap.ts';
import type { GardenPlan } from '../world/garden.ts';
import type { Land } from '../world/land.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';

type Vec4 = Node<'vec4'>;
const M = CONFIG.wildlife.moths, WIDTH = 16, HOSTED = M.flocks - 1;

export interface Haunt { x: number; y: number; z: number; r: number; /** Trees draw moths at night, water and flowers by day. */ tree: boolean }

/**
 * Six-winged moths in small flocks. Every moth's place and speed live in two textures on the GPU. A
 * pass over the first texture steers each moth by all the others, a second pass moves it. This works
 * the same on WebGPU and WebGL 2, where compute shaders can't read each other's results.
 */
export class Moths {
  readonly mesh: Mesh;
  /** Middle and radius of each flock. The CPU moves these, the GPU does the flying. */
  readonly flocks: Vector4[];
  private readonly count = quality.moths;
  private readonly place: RenderTarget[];
  private readonly flight: RenderTarget[];
  private readonly placeNode: TextureNode;
  private readonly flightNode: TextureNode;
  private readonly steer: QuadMesh;
  private readonly move: QuadMesh;
  private readonly goals: Haunt[];
  private readonly waits: number[];
  private readonly haunts: Haunt[];
  /** One flock has settled here, and stays. */
  private settled: Haunt | null = null;
  private readonly rnd = random(CONFIG.world.seed + 71);
  private readonly dt = uniform(0);
  private readonly clock = uniform(0);
  private readonly fresh = uniform(1);
  private readonly eye = uniform(new Vector4());
  private readonly ahead = uniform(new Vector3());
  private readonly alarm = uniform(0);
  /** Where one of them sits down (w 1), the way it looks there, and which one. */
  private readonly perch = uniform(new Vector4());
  private readonly perchWay = uniform(new Vector3(0, 0, -1));
  private readonly percher = uniform(0, 'int');
  private coming = -1;
  private now = 0;
  private readonly land: Land;
  private readonly garden: GardenPlan;
  /** Which moths to draw: those of flocks in view. */
  private readonly who: InstancedBufferAttribute;
  private readonly sphere = new Sphere();

  constructor(land: Land, garden: GardenPlan, haunts: Haunt[], field: DataTexture, shading: AnimalShading & { garden: GardenMap }) {
    this.land = land;
    this.garden = garden;
    this.haunts = haunts;
    const height = Math.ceil(this.count / WIDTH), target = () => {
      const t = new RenderTarget(WIDTH, height, { type: FloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, generateMipmaps: false });
      t.texture.name = 'moths';
      return t;
    };
    this.place = [target(), target()];
    this.flight = [target(), target()];
    this.placeNode = textureLoad(this.place[0].texture) as unknown as TextureNode;
    this.flightNode = textureLoad(this.flight[0].texture) as unknown as TextureNode;
    this.goals = Array.from({ length: M.flocks }, (_, i) => haunts[(i * 7) % haunts.length]);
    this.waits = this.goals.map((_, i) => 12 + i * 9);
    this.flocks = this.goals.map((h) => new Vector4(h.x, h.y, h.z, h.r));
    this.steer = this.pass(this.steering(field, shading.garden));
    this.move = this.pass(this.moving());
    const geometry = mothGeometry();
    this.who = new InstancedBufferAttribute(new Float32Array(this.count), 1);
    geometry.setAttribute('iWho', this.who);
    this.mesh = new Mesh(geometry, createMothMaterial(shading, { place: this.placeNode, flight: this.flightNode, width: WIDTH }));
    this.mesh.name = 'moths';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.receiveShadow = true;
    castIn(this.mesh, [0], true);
    reflectIn(this.mesh);
  }

  private pass(node: Node<'vec4'>): QuadMesh {
    const material = new NodeMaterial();
    material.fragmentNode = node;
    material.depthTest = material.depthWrite = false;
    return new QuadMesh(material);
  }

  private load(node: TextureNode, i: Node<'int'>): Vec4 {
    return (node as unknown as { load(uv: unknown): Vec4 }).load(ivec2(i.mod(int(WIDTH)), i.div(int(WIDTH))));
  }

  private get self(): Node<'int'> {
    const at = uv().mul(vec2(WIDTH, Math.ceil(this.count / WIDTH))).floor();
    return int(at.y).mul(int(WIDTH)).add(int(at.x));
  }

  /** Works out the new speed of one moth. W holds how hard it beats its wings. */
  private steering(field: DataTexture, garden: GardenMap): Vec4 {
    const flocks = uniformArray(this.flocks, 'vec4');
    return Fn(() => {
      const me = this.self.toVar(), seed = uint(me).toVar(), r1 = hash(seed.add(uint(17))).toVar(), r2 = hash(seed.add(uint(4401))).toVar(), r3 = hash(seed.add(uint(90017))).toVar();
      const before = this.load(this.flightNode, me).toVar(), p = this.load(this.placeNode, me).xyz.toVar(), v = before.xyz.toVar(), flock = me.mod(int(M.flocks)).toVar(), guide = flocks.element(flock) as unknown as Vec4;
      const push = vec3(0).toVar(), way = vec3(0).toVar(), middle = vec3(0).toVar(), n = float(0).toVar();
      Loop({ start: int(0), end: int(this.count), type: 'int', condition: '<' }, ({ i }: { i: Node<'int'> }) => {
        const off = this.load(this.placeNode, i).xyz.sub(p).toVar(), d = off.length().toVar();
        If(i.notEqual(me).and(d.lessThan(M.sight)), () => {
          // Keep a wing's length from everyone, but fly with your own flock.
          push.subAssign(off.div(d.max(0.02)).mul(smoothstep(M.space, 0, d)));
          If(i.mod(int(M.flocks)).equal(flock), () => {
            way.addAssign(this.load(this.flightNode, i).xyz);
            middle.addAssign(off);
            n.addAssign(1);
          });
        });
      });
      const force = push.mul(5).toVar();
      If(n.greaterThan(0), () => { force.addAssign(way.div(n).sub(v).mul(0.55).add(middle.div(n).mul(0.3))); });

      // Each one has its own idea of where to go.
      const t = this.clock, whim = vec3(sin(t.mul(0.83).add(r1.mul(61))).add(sin(t.mul(2.1).add(r2.mul(47))).mul(0.6)), sin(t.mul(1.27).add(r3.mul(53))).mul(0.7), cos(t.mul(0.71).add(r2.mul(59))).add(cos(t.mul(1.9).add(r3.mul(37))).mul(0.6)));
      force.addAssign(whim.mul(1.15));

      // Stillness draws the curious ones to the player's eyes, one after another.
      const eye = this.eye, toEye = eye.xyz.sub(p).toVar(), away = toEye.length().toVar(), curious = smoothstep(r2.mul(0.45).add(0.34), r2.mul(0.45).add(0.5), eye.w).mul(step(r3, M.curious)).mul(smoothstep(30, 20, away)).toVar();
      const orbit = t.mul(r1.mul(0.25).add(0.22)).add(r2.mul(6.28)).toVar(), side = vec3(this.ahead.z.negate(), 0, this.ahead.x);
      const seat = eye.xyz.add(this.ahead.mul(r1.mul(1.4).add(1.5))).add(side.mul(sin(orbit).mul(1.25))).add(vec3(0, cos(orbit.mul(1.3)).mul(0.45).add(0.05), 0));
      const home = guide.xyz.sub(p).toVar(), far = home.length().toVar();
      force.addAssign(home.div(far.max(0.1)).mul(smoothstep(guide.w.mul(0.4), guide.w.mul(1.5), far)).mul(2.6).mul(curious.oneMinus()));
      const visit = seat.sub(p).mul(1.3).toVar();
      force.addAssign(visit.mul(float(3).div(visit.length().max(3))).mul(curious));
      force.subAssign(toEye.div(away.max(0.05)).mul(smoothstep(1.15, 0.5, away).mul(9)));
      // Someone rushing past sends them up and aside.
      force.subAssign(toEye.div(away.max(0.05)).sub(vec3(0, 0.5, 0)).mul(this.alarm).mul(smoothstep(7, 1.5, away)).mul(8));

      const ground = garden.below((texture(field, mapUv(p.xz)).level(int(0)) as unknown as Vec4).r as unknown as Node<'float'>, p), above = p.y.sub(ground).toVar();
      force.y.addAssign(smoothstep(1.1, 0.25, above).mul(7));
      v.addAssign(force.mul(this.dt));
      v.mulAssign(exp(this.dt.mul(-0.75)));
      const speed = v.length().toVar(), top = float(M.speed).mul(r1.mul(0.4).add(0.8)).mul(curious.mul(0.45).oneMinus()).add(this.alarm.mul(1.2));
      v.mulAssign(top.div(speed.max(top)));
      // Climbing takes work. Now and then a moth simply glides.
      const glide = smoothstep(0.55, 0.9, sin(t.mul(0.6).add(r3.mul(71)))).mul(smoothstep(-0.05, -0.3, v.y).max(0.3));
      const effort = v.y.mul(0.5).add(0.62).sub(glide.mul(0.62)).clamp(0.05, 1);
      const next = vec4(v, mix(before.w, effort, exp(this.dt.mul(-4)).oneMinus())).toVar();
      // One of them has found a nose to sit on. It comes down slowly, and folds its wings out flat.
      If(me.equal(this.percher as unknown as Node<'int'>).and(this.perch.w.greaterThan(0.5)), () => {
        const off = this.perch.xyz.sub(p).toVar(), d = off.length().toVar(), sits = smoothstep(0.14, 0.05, d).toVar(), pace = off.div(d.max(0.01)).mul(d.mul(1.1).add(0.08).min(float(M.speed)));
        next.assign(vec4(mix(mix(before.xyz, pace, exp(this.dt.mul(-3.5)).oneMinus()), this.perchWay.mul(0.45), sits), mix(before.w, mix(float(0.6), float(0), sits), exp(this.dt.mul(-2.5)).oneMinus())));
      });
      const start = vec4(sin(r1.mul(40)), 0, cos(r1.mul(40)), 0.5);
      return mix(next, start, this.fresh);
    })() as unknown as Vec4;
  }

  private moving(): Vec4 {
    const flocks = uniformArray(this.flocks, 'vec4');
    return Fn(() => {
      const me = this.self.toVar(), seed = uint(me).toVar(), was = this.load(this.placeNode, me).toVar(), v = this.load(this.flightNode, me).toVar();
      const beat = mix(float(3), float(M.beat * 6.283), v.w).mul(hash(seed.add(uint(17))).mul(0.3).add(0.85));
      const next = vec4(was.xyz.add(v.xyz.mul(this.dt)), was.w.add(beat.mul(this.dt)).mod(6.28318 * 32)).toVar();
      If(me.equal(this.percher as unknown as Node<'int'>).and(this.perch.w.greaterThan(0.5)), () => {
        const off = this.perch.xyz.sub(was.xyz).toVar(), sits = smoothstep(0.14, 0.05, off.length()).toVar();
        next.xyz.assign(mix(next.xyz, was.xyz.add(off.mul(this.dt.mul(9).min(1))), sits));
      });
      const guide = flocks.element(me.mod(int(M.flocks))) as unknown as Vec4, spread = (n: number) => hash(seed.add(uint(n))).sub(0.5);
      const start = vec4(guide.xyz.add(vec3(spread(3), spread(777).mul(0.5), spread(5555)).mul(guide.w).mul(1.4)), hash(seed).mul(6.28));
      return mix(next, start, this.fresh);
    })() as unknown as Vec4;
  }

  update(dt: number, night: number, visitor: Visitor): void {
    if (dt <= 0) return;
    // One flock keeps the player company: the nearest one, once they are still.
    let near = -1, least = 45;
    this.flocks.forEach((f, i) => { const d = Math.hypot(f.x - visitor.x, f.z - visitor.z); if (d < least) { least = d; near = i; } });
    const fx = -Math.sin(visitor.yaw), fz = -Math.cos(visitor.yaw), soft = 1 - Math.exp(-dt / 3.2);
    this.flocks.forEach((f, i) => {
      this.waits[i] -= dt;
      if (this.waits[i] < 0) {
        this.waits[i] = M.stay[0] + this.rnd() * (M.stay[1] - M.stay[0]);
        this.goals[i] = this.choose(f, night, visitor);
      }
      const g = (i === HOSTED && (this.drawn ?? this.settled)) || this.goals[i], shines = (visitor.lamp ?? 0) > 0.3, visits = i === near && (visitor.calm > 0.4 || shines), out = shines ? 1.9 : 3.4;
      const x = visits ? visitor.x + fx * out : g.x, z = visits ? visitor.z + fz * out : g.z, y = visits ? (visitor.level === 'aloft' ? visitor.y : this.land.height(x, z)) + 1.7 : g.y, r = visits ? (shines ? 1.7 : 2.4) : g.r;
      const dx = x - f.x, dy = y - f.y, dz = z - f.z, d = Math.hypot(dx, dy, dz), step = Math.min(d, M.speed * 0.6 * dt, d * soft);
      if (d > 0.01) { f.x += (dx / d) * step; f.y += (dy / d) * step; f.z += (dz / d) * step; }
      // On the way, never lead them through a cliff, and around the rock that carries the garden instead of through it.
      f.y = Math.max(f.y, this.land.height(f.x, f.z) + 1.4);
      const G = this.garden, gx = f.x - G.x, gz = f.z - G.z, off = Math.hypot(gx, gz) || 1, room = G.radius + 2;
      if (off < room && f.y > G.bottom && f.y < G.level + 1.2) { const out = Math.min(room - off, M.speed * 0.8 * dt); f.x += (gx / off) * out; f.z += (gz / off) * out; }
      f.w += (r - f.w) * soft;
    });
    this.dt.value = dt;
    this.clock.value += dt;
    // A lamp in the dark is as good as stillness.
    this.eye.value.set(visitor.x, visitor.y + visitor.eye, visitor.z, Math.max(visitor.calm, (visitor.lamp ?? 0) * M.lamp));
    this.ahead.value.set(fx, 0, fz);
    this.alarm.value = visitor.alarm;
  }

  /** One moth of the nearest flock comes and sits down here, looking along `yaw`, or flies on. Gives the seconds that it needs to get here, or -1 if none is near enough. */
  sit(at: { x: number; y: number; z: number } | null, yaw = 0): number {
    const p = this.perch.value;
    if (!at) { p.w = 0; return -1; }
    if (p.w < 0.5) {
      let least: number = M.visits.within;
      this.coming = -1;
      this.flocks.forEach((f, i) => { const d = Math.hypot(f.x - at.x, f.y - at.y, f.z - at.z); if (d < least) { least = d; p.w = 1; this.percher.value = i; this.coming = 4 + d / (M.speed * 0.8); } });
    }
    p.x = at.x; p.y = at.y; p.z = at.z;
    this.perchWay.value.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    return this.coming;
  }

  /** The one that comes to sit down, or -1. */
  get sitter(): number { return this.perch.value.w > 0.5 ? this.percher.value : -1; }

  /** The same flock keeps near a light, whatever else it has to do. Null: no longer. */
  draw(haunt: Haunt | null): void {
    if (haunt && !this.drawn && this.fresh.value > 0) this.flocks[HOSTED].set(haunt.x, haunt.y, haunt.z, haunt.r);
    this.drawn = haunt;
  }
  private drawn: Haunt | null = null;

  /** One flock moves in at a place, or is free again. */
  settle(haunt: Haunt | null): void {
    this.settled = haunt;
    // Before the first frame nobody has seen where they were.
    if (haunt && this.fresh.value > 0) this.flocks[HOSTED].set(haunt.x, haunt.y, haunt.z, haunt.r);
  }

  /** The flock that has settled somewhere. */
  get hosted(): Vector4 | null { return this.settled && this.flocks[HOSTED]; }

  /** One more place they like. Returns how to take it from them again. */
  welcome(haunt: Haunt): () => void {
    this.haunts.push(haunt);
    return () => { this.haunts.splice(this.haunts.indexOf(haunt), 1); };
  }

  /** A nearby place to go next: crowns at night, flowers and water by day, and a liking for company. */
  private choose(from: Vector4, night: number, visitor: Visitor): Haunt {
    let best = this.haunts[0], most = -1e9;
    for (const h of this.haunts) {
      const d = Math.hypot(h.x - from.x, h.z - from.z), p = Math.hypot(h.x - visitor.x, h.z - visitor.z);
      const score = (h.tree ? night : 1 - night) * 1.2 - d * 0.03 - Math.max(0, p - 14) * 0.035 + this.rnd() * 1.4 - this.flocks.filter((f) => f !== from && Math.hypot(f.x - h.x, f.z - h.z) < 7).length;
      if (d > 4 && score > most) { most = score; best = h; }
    }
    return best;
  }

  /** Flies one step ahead on the GPU. */
  simulate(renderer: WebGPURenderer): void {
    if (this.dt.value <= 0) return;
    const before = renderer.getRenderTarget(), next = 1 - this.now;
    renderer.setRenderTarget(this.flight[next]);
    this.steer.render(renderer);
    this.flightNode.value = this.flight[next].texture;
    renderer.setRenderTarget(this.place[next]);
    this.move.render(renderer);
    this.placeNode.value = this.place[next].texture;
    renderer.setRenderTarget(before);
    this.now = next;
    this.fresh.value = 0;
    this.dt.value = 0;
  }

  /** Where all of them are right now, four numbers for each. It takes a moment, for only the graphics chip knows. */
  async whereabouts(renderer: WebGPURenderer): Promise<Float32Array> {
    const from = this.place[this.now], all = await renderer.readRenderTargetPixelsAsync(from, 0, 0, from.width, from.height) as Float32Array;
    if (!(renderer.backend as { isWebGLBackend?: boolean }).isWebGLBackend) return all;
    // WebGL keeps the rows of a picture from the bottom up.
    const out = new Float32Array(all.length), row = from.width * 4;
    for (let y = 0; y < from.height; y++) out.set(all.subarray(y * row, (y + 1) * row), (from.height - 1 - y) * row);
    return out;
  }

  /** Picks the flocks that can be seen, directly or in the water. */
  cull(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null): void {
    const list = this.who.array as Float32Array;
    let n = 0, near = false;
    this.flocks.forEach((f, flock) => {
      this.sphere.center.set(f.x, f.y, f.z);
      this.sphere.radius = f.w * 1.6 + 2.5;
      const d = this.sphere.center.distanceTo(camera.position), seen = d < M.farthest + this.sphere.radius && (frustum.intersectsSphere(this.sphere) || Boolean(mirror?.intersectsSphere(this.sphere)));
      // Visitors may have left their flock to look at the player.
      if (!seen && d > 20) return;
      near ||= d < 26; // tiny shadows only matter close by
      for (let i = flock; i < this.count; i += M.flocks) list[n++] = i;
    });
    (this.mesh.geometry as InstancedBufferGeometry).instanceCount = n;
    this.mesh.visible = n > 0;
    this.mesh.castShadow = near;
    this.who.needsUpdate = true;
  }
}

/** Body, feelers and six wings in one flat mesh. Wing points carry their place on the wing; the shader folds them. */
const mothGeometry = (): InstancedBufferGeometry => {
  const position: number[] = [], normal: number[] = [], wing: number[] = [], index: number[] = [];
  const add = (x: number, y: number, z: number, n: [number, number, number], w: [number, number, number, number]) => { position.push(x, y, z); normal.push(...n); wing.push(...w); return position.length / 3 - 1; };
  const pairs = [
    { root: -0.07, turn: 24, length: 0.5, width: 0.125, shape: 0.62, tail: 0 },
    { root: 0, turn: -8, length: 0.44, width: 0.12, shape: 0.7, tail: 0 },
    { root: 0.06, turn: -46, length: 0.4, width: 0.105, shape: 0.55, tail: 0.1 },
  ];
  const U = [0, 0.24, 0.5, 0.74, 0.92, 1], V = [-1, -0.34, 0.34, 1];
  pairs.forEach((p, n) => {
    for (const side of [-1, 1]) {
      const a = (p.turn * Math.PI) / 180, dx = Math.cos(a), dz = -Math.sin(a), base = position.length / 3;
      U.forEach((u, i) => V.forEach((v, k) => {
        // Narrow at the shoulder, full past the middle, rounded at the end.
        const half = p.width * (0.16 + 0.84 * Math.sin(Math.PI * Math.min(1, u ** p.shape * 0.94)) ** 0.85), end = p.length * (u - 0.07 * Math.max(0, u - 0.8) * 5 * v * v) + p.tail * Math.max(0, u - 0.8) * 5 * Math.max(0, 1 - Math.abs(v + 0.3) * 1.2);
        add(Math.abs(dx * end - dz * v * -half) + 0.012, 0, p.root + dz * end - dx * v * half, [0, 1, 0], [u, v, n, side]);
        if (i && k) { const q = base + i * 4 + k; index.push(q - 5, q - 4, q - 1, q - 1, q - 4, q); }
      }));
    }
  });
  // Body along z, head at the front.
  const rings: [number, number][] = [[-0.17, 0.008], [-0.14, 0.026], [-0.04, 0.036], [0.08, 0.026], [0.25, 0.006]], SIDES = 5, base = position.length / 3;
  rings.forEach(([z, r], i) => { for (let s = 0; s <= SIDES; s++) { const a = (s / SIDES) * Math.PI * 2; add(Math.cos(a) * r, Math.sin(a) * r, z, [Math.cos(a), Math.sin(a), 0], [0, 0, -1, Math.cos(a) < 0 ? -1 : 1]); if (i && s) { const q = base + i * (SIDES + 1) + s; index.push(q - SIDES - 2, q - SIDES - 1, q - 1, q - 1, q - SIDES - 1, q); } } });
  for (const side of [-1, 1]) {
    const q = add(side * 0.006, 0.012, -0.15, [0, 1, 0], [0, 0, -1, side]);
    add(side * 0.05, 0.05, -0.25, [0, 1, 0], [0, 0, -1, side]); add(side * 0.085, 0.045, -0.235, [0, 1, 0], [0, 0, -1, side]);
    index.push(q, q + 1, q + 2);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('aWing', new BufferAttribute(new Float32Array(wing), 4));
  g.setIndex(index);
  return g;
};
