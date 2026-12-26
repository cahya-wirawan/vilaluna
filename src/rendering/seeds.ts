import { BufferAttribute, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Node, type PerspectiveCamera } from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, exp, Fn, mix, positionGeometry, sin, smoothstep, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { Heirloom } from '../world/growth.ts';
import type { Atmosphere } from './atmosphere.ts';
import { nightColour, shadeAt } from './night.ts';
import { worldTime } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
const S = CONFIG.touch.seeds, P = CONFIG.planting, MOST = S.most;

type Place = { x: number; y: number; z: number };
export interface Seed extends Place { /** It is the seed of one certain plant, which must not get lost. */ dear?: Heirloom; /** The plant that it would grow into. */ kind: string | null; colour: Color; lift: number; /** It sails over the ground at this height, with the wind that has brought it. 0: it sinks. */ skims?: number; vx: number; vy: number; vz: number; age: number; life: number; phase: number; size: number; bright: boolean; /** Thrown, or lying on the ground. The wind doesn't take it. */ heavy: boolean }
/** `kind`: what would grow from them. `colour`: their light at night. `rising`: they climb slowly into the sky instead of sinking. `large`: the seed of a tree. */
export interface Release { kind?: string | null; colour?: Color; rising?: boolean; large?: boolean; /** The wind has brought it from somewhere else. */ adrift?: boolean }
/** What seeds need to know about the place they drift through. */
export interface Air { height(x: number, z: number): number; gust(x: number, z: number): number; direction: { x: number; y: number }; strength: number }

/** Feathery seeds that touched plants let go. They ride the breeze, sink, and settle. One can be caught and carried. One draw for all of them. */
export class Seeds {
  readonly mesh: Mesh;
  private readonly all: Seed[] = [];
  /** The seed of one certain plant has gone out, because nobody has picked it up. */
  onFade: (what: Heirloom) => void = () => {};
  /** The seed in the player's hand. It fades in, and out again once it is gone. */
  private readonly hand = { kind: null as string | null, share: 0, size: 0, colour: new Color(), x: 0, y: 0, z: 0, /** Where it floats once it is there. */ rest: { x: 0, y: 0, z: 0 }, /** Where it was caught, and how much of the way from there lies behind it. */ from: { x: 0, y: 0, z: 0 }, way: 1, bright: 1 };
  private readonly at = new InstancedBufferAttribute(new Float32Array((MOST + 1) * 4), 4).setUsage(DynamicDrawUsage);
  private readonly look = new InstancedBufferAttribute(new Float32Array((MOST + 1) * 4), 4).setUsage(DynamicDrawUsage);
  private readonly tint = new InstancedBufferAttribute(new Float32Array((MOST + 1) * 3), 3).setUsage(DynamicDrawUsage);
  private readonly night = uniform(0);
  private readonly plain = new Color(CONFIG.touch.seed);
  private readonly warm = new Color(CONFIG.touch.sap);
  private readonly geometry = new InstancedBufferGeometry();

  constructor(atmosphere: Atmosphere) {
    const g = this.geometry;
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iSeed', this.at);
    g.setAttribute('iLook', this.look);
    g.setAttribute('iTint', this.tint);
    g.instanceCount = 0;
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.name = 'seed';
    const vAt = varyingProperty('vec4', 'vSeedAt') as unknown as Vec4 & { assign(v: unknown): void }, vTint = varyingProperty('vec3', 'vSeedTint') as unknown as Vec3 & { assign(v: unknown): void };
    m.positionNode = Fn(() => {
      const seed = attribute('iSeed', 'vec4') as unknown as Vec4, look = attribute('iLook', 'vec4') as unknown as Vec4; // xyz, visible 0..1 | phase, size, 1 for bright ones, 1 in the hand
      const range = seed.xyz.sub(cameraPosition).length(), size = look.y.max(range.mul(look.z.mul(0.0011).add(0.0016))), a = look.x.add(sin(worldTime.mul(0.8).add(look.x.mul(3))).mul(0.6)).toVar();
      const right = (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, up = (vec4(0, 1, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz;
      const x = positionGeometry.x.mul(a.cos()).sub(positionGeometry.y.mul(a.sin())), y = positionGeometry.x.mul(a.sin()).add(positionGeometry.y.mul(a.cos()));
      vAt.assign(vec4(positionGeometry.xy, seed.w.mul(smoothstep(0.25, 0.6, range).max(look.w)), look.z.add(look.w)));
      vTint.assign(attribute('iTint', 'vec3'));
      return seed.xyz.add(right.mul(x.mul(size))).add(up.mul(y.mul(size)));
    })();
    m.fragmentNode = Fn(() => {
      const p = vAt.xy.toVar(), r = p.length().toVar(), angle = p.y.atan(p.x);
      // A bright grain in the middle, and a crown of fine hairs.
      const grain = exp(r.mul(r).mul(-46)), hairs = sin(angle.mul(11)).mul(0.5).add(0.5).pow(3).mul(smoothstep(0.1, 0.3, r)).mul(smoothstep(0.98, 0.6, r)), halo = exp(r.mul(r).mul(-5)).mul(smoothstep(1, 0.6, r));
      const light = mix(atmosphere.middle, vec3(1), 0.6).mul(atmosphere.brightness).mul(1.5), rises = vAt.w.min(1), held = vAt.w.sub(1).max(0), night = this.night.max(held.mul(0.45)).toVar(), glow = vTint.mul(night).mul(S.glow).mul(rises.mul(1.6).add(1));
      const shape = grain.add(hairs.mul(0.6)).add(halo.mul(night.mul(rises.mul(0.3).add(0.32)).add(0.05))).min(1);
      return vec4(light.add(glow.mul(grain.mul(2).add(0.8))), shape.mul(vAt.z));
    })();
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'seeds';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 50;
    this.mesh.visible = false;
  }

  /** Lets `count` seeds go from one place. The oldest make room if there are too many. */
  release(at: Place, count: number, { kind = null, colour, rising = false, large = false, adrift = false }: Release = {}): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, out = large ? 0.12 : (rising ? 0.4 : 0.15) + 0.5 * Math.random();
      this.room();
      this.all.push({
        kind, heavy: false, bright: rising || large || adrift,
        colour: colour ?? (Math.random() > 0.7 ? this.warm : this.plain), lift: rising ? S.lift * (0.6 + 0.8 * Math.random()) : large ? 0.035 : 0, skims: adrift ? S.skim[0] + (S.skim[1] - S.skim[0]) * Math.random() : 0,
        x: at.x + Math.cos(a) * 0.07, y: at.y + 0.04 * Math.random(), z: at.z + Math.sin(a) * 0.07, vx: Math.cos(a) * out, vy: adrift ? 0.1 * Math.random() : large ? 0.25 : 0.5 + 0.9 * Math.random(), vz: Math.sin(a) * out,
        age: large ? 0 : -0.5 * Math.random(), life: (S.seconds[0] + (S.seconds[1] - S.seconds[0]) * Math.random()) * (large ? 1.6 : 1), phase: Math.random() * 6.283, size: large ? S.treeSize : S.size * (adrift ? 2.6 : rising ? 1.9 : 1) * (0.7 + 0.6 * Math.random()),
      });
    }
  }

  /** Puts a seed down for somebody. No wind takes it, and it waits for `seconds`. */
  lay(at: Place, kind: string | null, colour: Color, seconds: number, size = P.flight.size, dear?: Heirloom): Seed {
    const seed: Seed = { kind, dear, heavy: true, bright: true, colour, lift: 0, x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, age: 0, life: seconds, phase: 1.3, size };
    this.room();
    this.all.push(seed);
    return seed;
  }

  /** Everything that is in the air or lies on the ground. */
  get lying(): readonly Seed[] { return this.all; }

  /** Seeds of certain plants that are in no hand and in no ground. */
  get heirlooms(): Heirloom[] { return this.all.flatMap((s) => s.dear ?? []); }

  /** The oldest seed in the air makes room if there are too many. */
  private room(): void {
    if (this.all.length < MOST) return;
    const light = this.all.findIndex((s) => !s.heavy);
    this.all.splice(light >= 0 ? light : Math.max(0, this.all.findIndex((s) => !s.dear)), 1);
  }

  /** The seed leaves the hand, but not to the wind: whoever throws it moves it from now on. It can't be caught before it lies somewhere. */
  toss(): Seed {
    const { hand } = this, { x, y, z } = hand, seed: Seed = { kind: null, heavy: true, bright: true, colour: hand.colour.clone(), lift: 0, x, y, z, vx: 0, vy: 0, vz: 0, age: 1, life: Infinity, phase: 1.3, size: hand.size * 0.8 };
    this.room();
    this.all.push(seed);
    hand.kind = null;
    hand.share = 0;
    return seed;
  }

  /** The seed closest to the middle of the view that a hand could catch. */
  near(eye: Place, ahead: Place, reach: number): Seed | null {
    let best: Seed | null = null, least = 1;
    for (const s of this.all) {
      if (!s.kind || s.age < 0.25 || s.life - s.age < 1) continue;
      const dx = s.x - eye.x, dy = s.y - eye.y, dz = s.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
      if (along < 0.3 || along > reach) continue;
      const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along)) / (P.hand * (s.bright ? 1.3 : 1)) + along * 0.05;
      if (off < least) { least = off; best = s; }
    }
    return best;
  }

  /** The seed that is easiest to catch from a place: close, and not far from where one looks. `was`: rather the same as before. */
  easiest(eye: Place, ahead: Place, within: number, was: Seed | null = null): Seed | null {
    const effort = (s: Seed): number => {
      const dx = s.x - eye.x, dy = s.y - eye.y, dz = s.z - eye.z, d = Math.hypot(dx, dy, dz);
      return !s.kind || s.age < 0.4 || s.life - s.age < 1.6 || d > within || d < 0.45 ? Infinity : d * 0.5 + 1 - (dx * ahead.x + dy * ahead.y + dz * ahead.z) / d - (s === was ? 0.8 : 0);
    };
    let best: Seed | null = null, least = Infinity;
    for (const s of this.all) { const e = effort(s); if (e < least) { least = e; best = s; } }
    return best;
  }

  /** The hand closes around a drifting seed, and it leaves the air. */
  take(seed: Seed): void {
    const i = this.all.indexOf(seed);
    if (i >= 0) this.all.splice(i, 1);
  }

  /** Shows a seed in the hand, or none. `from`: where it comes from, so that it floats over instead of appearing there. */
  carry(kind: string | null, tree = false, from?: Place & { colour?: Color; bright?: boolean }): void {
    const h = this.hand;
    h.kind = kind;
    if (!kind) return;
    h.size = tree ? S.treeSize : S.size * 1.5;
    h.share = from ? 1 : 0;
    h.way = from ? 0 : 1;
    h.bright = !from || from.bright ? 1 : 0;
    if (from) { Object.assign(h, { x: from.x, y: from.y, z: from.z }); Object.assign(h.from, { x: from.x, y: from.y, z: from.z }); if (from.colour) h.colour.copy(from.colour); }
    h.rest.x = 1e6;
  }

  /** Where the seed in the hand floats now. */
  get held(): Place { return this.hand; }

  /** The hand is at the lower right of the view. A caught seed floats over in a curve. Then it follows a little late. */
  private follow(dt: number, eye: PerspectiveCamera): void {
    const h = this.hand, e = eye.matrixWorld.elements, t = worldTime.value, wide = Math.min(0.3, 0.17 * eye.aspect), right = wide + 0.012 * Math.sin(t * 0.9), up = -0.2 + 0.014 * Math.sin(t * 1.3), back = -0.66, goal = (i: number) => e[12 + i] + e[i] * right + e[4 + i] * up + e[8 + i] * back;
    const x = goal(0), y = goal(1), z = goal(2), k = 1 - Math.exp(-dt / 0.09), { rest, from } = h, far = Math.hypot(x - rest.x, y - rest.y, z - rest.z);
    if (far > 6) Object.assign(rest, { x, y, z });
    else { rest.x += (x - rest.x) * k; rest.y += (y - rest.y) * k; rest.z += (z - rest.z) * k; }
    const dx = rest.x - from.x, dy = rest.y - from.y, dz = rest.z - from.z, d = Math.hypot(dx, dy, dz);
    h.way = d > 6 ? 1 : Math.min(1, h.way + dt / P.catch.seconds);
    const on = h.way * h.way * (3 - 2 * h.way), swing = Math.sin(Math.PI * on) * P.catch.swing * d;
    h.x = rest.x - dx * (1 - on); h.y = rest.y - dy * (1 - on) + swing; h.z = rest.z - dz * (1 - on);
    h.share += ((h.kind ? 1 : 0) - h.share) * (1 - Math.exp(-dt / 0.2));
    // It shows the colours that it would grow in here.
    if (h.kind) h.colour.lerp(nightColour(x, y - 1.4, shadeAt(x, z, 0.5)), far > 6 ? 1 : 1 - Math.exp(-dt / 0.8));
  }

  /** `eye`: whose hand holds a seed, or null while a picture is taken. */
  update(dt: number, night: number, air: Air, eye: PerspectiveCamera | null): void {
    this.night.value = night;
    const { all, hand } = this;
    if (eye) this.follow(dt, eye);
    const holds = eye !== null && hand.share > 0.02;
    if (!all.length && !holds) { this.mesh.visible = false; return; }
    if (dt > 0) for (const s of all) {
      s.age += dt;
      if (s.age < 0 || s.heavy) continue;
      const g = air.gust(s.x, s.z), t = s.age, ground = air.height(s.x, s.z), low = Math.max(0, 1 - (s.y - ground) / 0.6);
      // They follow the wind, each with little turns of its own; thrown up at first, then sinking slowly.
      // Around somebody who stands in its way the wind is weaker, and a hand can follow what it carries.
      const lee = s.skims && eye ? Math.min(1, Math.max(0, (4.2 - Math.hypot(s.x - eye.position.x, s.z - eye.position.z)) / 2.6)) : 0, pace = (0.22 + 1.1 * g) * air.strength * (s.skims ? S.pace * (1 - S.lee * lee) : 1), wx = air.direction.x * pace + Math.sin(t * 1.1 + s.phase) * 0.16, wz = air.direction.y * pace + Math.cos(t * 0.9 + s.phase * 1.7) * 0.16;
      const wy = 0.34 * Math.exp(-t / 3.5) - 0.045 + s.lift + Math.sin(t * 0.8 + s.phase * 2.3) * 0.07 + g * 0.1 + low * 0.16, k = 1 - Math.exp(-dt / 0.55);
      const vy = s.skims ? Math.max(-0.6, Math.min(0.6, (ground + s.skims * (1 + 0.25 * Math.sin(t * 0.55 + s.phase)) - s.y) * 0.8)) + Math.sin(t * 1.7 + s.phase * 2.3) * 0.06 : wy;
      s.vx += (wx - s.vx) * k; s.vy += (vy - s.vy) * k; s.vz += (wz - s.vz) * k;
      s.x += s.vx * dt; s.y = Math.max(ground + 0.05, s.y + s.vy * dt); s.z += s.vz * dt;
    }
    for (let i = all.length - 1; i >= 0; i--) if (all[i].age > all[i].life) { const [{ dear }] = all.splice(i, 1); if (dear) this.onFade(dear); }
    all.forEach((s, i) => {
      const seen = Math.min(1, Math.max(0, s.age / 0.4)) * Math.min(1, (s.life - s.age) / (s.heavy ? 0.8 : 3));
      this.at.setXYZW(i, s.x, s.y, s.z, seen);
      this.look.setXYZW(i, s.phase, s.size, s.skims ? 2 : s.bright ? 1 : 0, s.heavy ? 1 : 0);
      this.tint.setXYZ(i, s.colour.r, s.colour.g, s.colour.b);
    });
    if (holds) {
      const i = all.length, c = hand.colour;
      this.at.setXYZW(i, hand.x, hand.y, hand.z, hand.share);
      this.look.setXYZW(i, 1.3, hand.size * 0.8, Math.max(hand.bright, hand.way), hand.way);
      this.tint.setXYZ(i, c.r, c.g, c.b);
    }
    this.at.needsUpdate = this.look.needsUpdate = this.tint.needsUpdate = true;
    this.geometry.instanceCount = all.length + (holds ? 1 : 0);
    this.mesh.visible = true;
  }
}
