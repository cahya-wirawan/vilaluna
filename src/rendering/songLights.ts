// The notes of the song of the forest as people see them. While a singer waits for the player, its piece hangs in the air before
// their eyes: a light for each note, as high as they have to look to hum it, and small beads between them. A note is a ring until
// it has been found, then it fills with light. Afterwards the lights fly to whoever has sung, or up into the great tree, and stay there.
import { BufferAttribute, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Vector3, type Node } from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, exp, Fn, mix, positionGeometry, smoothstep, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { heightOf, pieceAt, SINGERS, type Piece } from '../world/forestSong.ts';
import type { Atmosphere } from './atmosphere.ts';
import { worldTime } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Place = { x: number; y: number; z: number };
const S = CONFIG.song, L = S.lights, C = S.crown, RAD = Math.PI / 180, ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const COLOURS = S.pieces.map((p) => new Color(p.colour)), PEARL = new Color('#fff0dc');

/** Round lights that always face the camera, all in one draw. `near`: they are never hidden behind anything. */
class Glows {
  readonly mesh: Mesh;
  private readonly at: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;
  private readonly tint: InstancedBufferAttribute;
  private readonly geometry = new InstancedBufferGeometry();
  private count = 0;
  /** How much brighter they are in full daylight. */
  private readonly sun = uniform(0.75);

  constructor(name: string, most: number, near: boolean, atmosphere: Atmosphere) {
    const g = this.geometry, list = (size: number) => new InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.at = list(4); this.look = list(4); this.tint = list(3);
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iAt', this.at); g.setAttribute('iLook', this.look); g.setAttribute('iTint', this.tint);
    g.instanceCount = 0;
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: !near });
    m.name = name;
    const vAt = varyingProperty('vec4', 'vGlowAt') as unknown as Vec4 & { assign(v: unknown): void }, vLook = varyingProperty('vec4', 'vGlowLook') as unknown as Vec4 & { assign(v: unknown): void }, vTint = varyingProperty('vec3', 'vGlowTint') as unknown as Vec3 & { assign(v: unknown): void };
    m.positionNode = Fn(() => {
      const at = attribute('iAt', 'vec4') as unknown as Vec4, look = attribute('iLook', 'vec4') as unknown as Vec4; // xyz, visible 0..1 | size, filled 0..1, brightness, not used
      const size = look.x.max(at.xyz.sub(cameraPosition).length().mul(0.0024));
      const right = (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, up = (vec4(0, 1, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz;
      vAt.assign(vec4(positionGeometry.xy, at.w, 0));
      vLook.assign(look);
      vTint.assign(attribute('iTint', 'vec3'));
      return at.xyz.add(right.mul(positionGeometry.x.mul(size))).add(up.mul(positionGeometry.y.mul(size)));
    })();
    m.fragmentNode = Fn(() => {
      const r = vAt.xy.length().toVar(), fill = vLook.y, day = atmosphere.brightness.clamp(0, 1);
      const core = exp(r.mul(r).mul(-30)), disc = smoothstep(0.36, 0.22, r), edge = r.sub(0.3).div(0.055), ring = exp(edge.mul(edge).negate()), halo = exp(r.mul(r).mul(-6)).mul(smoothstep(1, 0.55, r));
      const shape = mix(ring.mul(0.85).add(halo.mul(0.16)), disc.mul(0.75).add(core.mul(0.25)).add(halo.mul(0.5)), fill).min(1);
      // In the sun it needs more light of its own to be seen at all.
      const light = mix(vTint, vec3(1), core.mul(fill).mul(0.45)).mul(vLook.z).mul(day.mul(this.sun).mul(fill.oneMinus()).add(1));
      return vec4(light, shape.mul(vAt.z));
    })();
    this.mesh = new Mesh(g, m);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = near ? 70 : 52;
    this.mesh.visible = false;
  }

  begin(): void { this.count = 0; }

  add(at: Place, seen: number, size: number, fill: number, bright: number, tint: Color): void {
    if (seen < 0.004 || this.count >= this.at.count) return;
    const i = this.count++;
    this.at.setXYZW(i, at.x, at.y, at.z, seen);
    this.look.setXYZW(i, size, fill, bright, 0);
    this.tint.setXYZ(i, tint.r, tint.g, tint.b);
  }

  end(): void {
    this.mesh.visible = this.count > 0;
    this.geometry.instanceCount = this.count;
    if (this.count) this.at.needsUpdate = this.look.needsUpdate = this.tint.needsUpdate = true;
  }
}

/** One note. `on` and `fill` follow what they should be. */
interface Light { on: number; lit: boolean; fill: number; found: boolean; /** Seconds since it was lit or found. */ since: number; readonly at: Vector3; fly: { readonly from: Vector3; readonly to: () => Place; readonly stays: boolean; t: number } | null }
/** A piece that hangs in the air. */
interface Strand { readonly piece: Piece; readonly beats: readonly number[]; /** Radians around, and degrees further up than for someone who looks straight ahead. */ yaw: number; readonly level: number; readonly lights: Light[]; gone: boolean }

/** Where the notes of the whole song hang in the great tree: the melody is written around it, low notes low and high notes high. */
export const crownPlaces = (foot: number): Vector3[] => {
  const all = SINGERS.flatMap((_, at) => pieceAt(at).notes), { heroTree: { x, z } } = CONFIG.world;
  return all.map((note, i) => {
    const a = (i / all.length) * C.turns * Math.PI * 2 + 0.7, r = C.radius[0] + (C.radius[1] - C.radius[0]) * ((i * 0.618) % 1);
    return new Vector3(x + Math.sin(a) * r, foot + C.from + note * C.note, z + Math.cos(a) * r);
  });
};

export class SongLights {
  /** Close to the eyes, and in the tree. */
  readonly near: Mesh;
  readonly far = new Group();
  /** Which notes hang in the tree already, 0..1 for each. */
  private readonly crown: { on: number; goal: number; flare: number }[];
  private readonly places: Vector3[];
  private readonly air: Glows;
  private readonly tree: Glows;
  private strand: Strand | null = null;
  private readonly old: Strand[] = [];
  private readonly voice = { on: 0, note: 4, yaw: 0, at: new Vector3() };
  private readonly at = new Vector3();
  private readonly mixed = new Color();

  /** `foot`: height of the ground below the great tree. */
  constructor(atmosphere: Atmosphere, foot: number) {
    this.places = crownPlaces(foot);
    this.crown = this.places.map(() => ({ on: 0, goal: 0, flare: 1e3 }));
    this.air = new Glows('song', 96, true, atmosphere);
    this.tree = new Glows('songtree', this.places.length, false, atmosphere);
    this.near = this.air.mesh;
    this.far.add(this.tree.mesh);
  }

  /** A piece begins. Its lights will hang around a direction in the view. */
  show(piece: Piece, yaw: number, level: number): void {
    this.fade();
    const { beats } = S.pieces[piece.at], starts: number[] = [];
    let sum = 0;
    for (const b of beats) { starts.push(sum); sum += b; }
    const middle = starts.at(-1)! / 2;
    this.strand = { piece, yaw, level, gone: false, beats: starts.map((s) => s - middle), lights: starts.map(() => ({ on: 0, lit: false, fill: 0, found: false, since: 0, at: new Vector3(), fly: null })) };
  }

  /** A note sounds for the first time. */
  light(i: number): void { const l = this.strand?.lights[i]; if (l && !l.lit) { l.lit = true; l.since = 0; } }

  /** The player has found it. */
  fill(i: number): void { const l = this.strand?.lights[i]; if (l) { l.found = true; l.since = 0; } }

  /** All of them go out. */
  fade(): void {
    if (!this.strand) return;
    this.strand.gone = true;
    this.old.push(this.strand);
    this.strand = null;
  }

  /** They fly to somebody. */
  fly(to: () => Place): void { this.leave(() => to, false); }

  /** They fly up into the great tree, and stay there. */
  climb(): void {
    const { strand } = this;
    if (!strand) return;
    const first = strand.piece.at * 4;
    this.leave((i) => () => this.places[first + i], true);
    strand.lights.forEach((_, i) => { this.crown[first + i].goal = 1; });
  }

  private leave(to: (i: number) => () => Place, stays: boolean): void {
    const { strand } = this;
    if (!strand) return;
    strand.lights.forEach((l, i) => { l.fly = { from: l.at.clone(), to: to(i), stays, t: -0.16 * i }; });
    this.old.push(strand);
    this.strand = null;
  }

  /** The first pieces of the song hang in the tree, or none. They are there at once, since an earlier visit. */
  wear(pieces: number): void { this.crown.forEach((c, i) => { c.goal = c.on = i < pieces * 4 ? 1 : 0; }); }

  /** The direction in which a note of the piece in the air hangs, in radians. */
  towards(i: number): { yaw: number; pitch: number } | null {
    const { strand: s } = this, note = s?.piece.notes[i];
    return !s || note === undefined ? null : { yaw: s.yaw - s.beats[i] * L.beatDeg * RAD, pitch: (heightOf(note) + s.level) * RAD };
  }

  /** One of the lights in the tree sounds. */
  flare(i: number): void { this.crown[i].flare = 0; }

  /** Direction from the eyes in degrees up and radians around, as a place. */
  private place(eye: Place, up: number, yaw: number, out: Vector3): Vector3 {
    const p = up * RAD, c = Math.cos(p) * L.away;
    return out.set(eye.x - Math.sin(yaw) * c, eye.y + Math.sin(p) * L.away, eye.z - Math.cos(yaw) * c);
  }

  /**
   * `eye`: where the player looks from, `yaw`: where to, `turned`: how far something that carries them has turned.
   * `wanted`: which note comes next, or -1. `note`: what they hum, or null, and `level`: how much higher it hangs. `calm`: nothing flies around.
   */
  update(dt: number, o: { eye: Place; yaw: number; turned: number; wanted: number; note: number | null; level: number; night: number; calm: boolean }): void {
    const { air, tree, strand, voice, mixed } = this, soon = (seconds: number) => 1 - Math.exp(-dt / seconds), size = Math.tan(L.sizeDeg * RAD) * L.away, now = worldTime.value;
    air.begin();
    for (const s of strand ? [...this.old, strand] : this.old) {
      s.yaw += o.turned;
      const colour = COLOURS[s.piece.at], { lights, piece } = s;
      lights.forEach((l, i) => {
        l.since += dt;
        l.on += ((l.lit && !s.gone ? 1 : 0) - l.on) * soon(s.gone ? 0.5 : 0.22);
        l.fill += ((l.found ? 1 : 0) - l.fill) * soon(0.18);
        const { fly } = l, next = s === strand && i === o.wanted, pop = Math.exp(-l.since / 0.35), calls = next ? 0.5 + 0.5 * Math.sin(now * 2.1) : 0;
        let seen = l.on, wide = size * (1 + 0.45 * pop * (l.found ? 1 : 0.5) + 0.16 * calls);
        if (fly) {
          fly.t += dt;
          const t = fly.t / L.flight, k = ease(t), to = fly.to(), far = Math.hypot(to.x - fly.from.x, to.y - fly.from.y, to.z - fly.from.z), stays = s.piece.at * 4 + i;
          // It rises a little, and goes there in a curve. With reduced motion it only goes out.
          if (!o.calm && t > 0) l.at.set(fly.from.x + (to.x - fly.from.x) * k, fly.from.y + (to.y - fly.from.y) * k + Math.sin(Math.PI * k) * Math.min(2.4, far * 0.12), fly.from.z + (to.z - fly.from.z) * k);
          seen *= o.calm ? 1 - ease(t * 1.6) : 1 - ease((t - 0.82) / 0.18);
          wide = Math.max(size * (1 - 0.35 * k), far * k * 0.012);
          if (t >= 1) { l.lit = false; l.on = 0; if (fly.stays) { this.crown[stays].on = 1; this.crown[stays].flare = 0; } }
        } else this.place(o.eye, heightOf(piece.notes[i]) + s.level, s.yaw - s.beats[i] * L.beatDeg * RAD, l.at);
        air.add(l.at, seen * (l.found ? 1 : 0.62 + 0.38 * Math.max(calls, pop)), wide, l.fill, 0.9 + 0.25 * l.fill + 0.8 * pop + 0.35 * calls, mixed.copy(PEARL).lerp(colour, 0.35 + 0.65 * l.fill));
        // Beads lead the eye from this note to the next.
        const after = lights[i + 1];
        if (!after || fly) return;
        for (let b = 1; b <= L.beads; b++) {
          const k = b / (L.beads + 1), up = s.level + heightOf(piece.notes[i]) + (heightOf(piece.notes[i + 1]) - heightOf(piece.notes[i])) * ease(k), passed = l.found && (after.found || i + 1 === o.wanted) ? 1 : 0;
          this.place(o.eye, up, s.yaw - (s.beats[i] + (s.beats[i + 1] - s.beats[i]) * k) * L.beatDeg * RAD, this.at);
          air.add(this.at, after.on * (0.3 + 0.3 * passed), size * 0.2, 1, 0.8 + 0.5 * passed, mixed.copy(PEARL).lerp(colour, 0.5));
        }
      });
    }
    for (let i = this.old.length - 1; i >= 0; i--) if (this.old[i].lights.every((l) => l.on < 0.01)) this.old.splice(i, 1);
    // The player's own voice, at the height that it has.
    voice.on += ((o.note === null || (!strand && !this.old.length) ? 0 : 1) - voice.on) * soon(0.14);
    if (o.note !== null) voice.note += (o.note - voice.note) * soon(voice.on < 0.1 ? 1e-3 : 0.09);
    voice.yaw = o.yaw;
    if (voice.on > 0.01) air.add(this.place(o.eye, heightOf(voice.note) + o.level, voice.yaw, voice.at), voice.on * 0.85, size * 0.62, 1, 1.5, PEARL);
    air.end();

    tree.begin();
    this.crown.forEach((c, i) => {
      if (c.on < c.goal && !this.old.some((s) => s.piece.at === Math.floor(i / 4))) c.on = Math.min(1, c.on + dt / 2);
      if (c.on > c.goal) c.on = Math.max(0, c.on - dt / 2);
      c.flare += dt;
      if (c.on <= 0 || o.night <= 0.01) return;
      // Each breathes slowly, and at its own time.
      const breath = 0.75 + 0.25 * Math.sin(now * 0.32 + i * 1.9), glow = 1.3 * Math.min(1, c.flare / 0.25) * Math.exp(-c.flare / 1.6);
      tree.add(this.places[i], c.on * o.night, C.size * (1 + 0.7 * glow) * 2.4, 1, (0.9 + 1.5 * glow) * breath, COLOURS[Math.floor(i / 4)]);
    });
    tree.end();
  }
}
