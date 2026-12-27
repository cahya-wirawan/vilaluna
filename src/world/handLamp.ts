// A lamp flower of one's own: small, on its stalk, and held a little ahead. It takes on the colour of whatever its owner touches while it
// is out. Until somebody takes it, it leans beside the last of the carved stones. No browser code, so tools/test-lamps.ts can run it.
import { Color, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { lampAlong, lightOf, stemOf, tipOf, type LampForm } from './lampShape.ts';

const L = CONFIG.lamps, H = L.hand, RAD = Math.PI / 180;
type Place = { x: number; y: number; z: number };
const ease = (v: number) => v * v * (3 - 2 * v), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The lamp as it is made: its foot is at zero. */
export const HAND: LampForm = { x: 0, y: 0, z: 0, high: H.high, lean: H.turnDeg * RAD, bow: H.bow, bell: H.bell, thick: H.thick, wild: H.wild };
const TIP = tipOf(HAND), HEART = lightOf(HAND), STEM = stemOf(HAND), DOWN = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), AHEAD = new Vector3(0, 0, 1);

/** How somebody holds it: where their eyes are and where they look, in radians, and how fast they walk. */
export interface Grip { eye: Place; yaw: number; pitch: number; speed: number; /** Metres to the first solid thing ahead. */ solid: number; /** Nothing swings. */ calm: boolean; /** Half the width of the view, at one metre. */ wide: number }

/** Two colours look the same. They are kept with eight bits, so nothing finer counts. */
export const alike = (a: Color, b: Color): boolean => a.getHex() === b.getHex();
/** The colour of something that glows, as a lamp shows it: as bright as any other, and never so deep that nothing around it can be told apart. */
export const asLight = (c: Color): Color => { const most = Math.max(c.r, c.g, c.b, 1e-4), { white } = L; return new Color(c.r / most, c.g / most, c.b / most).lerp(WHITE, white); };
const WHITE = new Color(1, 1, 1);

/** Where it leans: its foot, which way the stone beside it looks, and how far it leans, in radians. */
export interface Waits extends Place { yaw: number; tilt: number }
/** Beside the last of the carved stones. */
export const waitsAt = (stone: Place & { yaw: number }, ground: (x: number, z: number) => number): Waits => {
  const { side, before, lean } = H.waits, c = Math.cos(stone.yaw), n = Math.sin(stone.yaw), x = stone.x + c * side + n * before, z = stone.z - n * side + c * before;
  return { x, y: ground(x, z), z, yaw: stone.yaw, tilt: lean };
};

export class HandLamp {
  /** Somebody has it. */
  own = false;
  /** They hold it. */
  out = false;
  /** It can be taken. */
  ready = false;
  /** They hum, and it answers. */
  voice = false;
  /** The colour that it has now, and the one that it is turning to. */
  readonly colour = new Color(L.colour);
  readonly goal = new Color(L.colour);
  /** Where it is, and how the bell hangs: radians to the side and ahead, seen from the lamp itself. */
  readonly matrix = new Matrix4();
  readonly sway = { x: 0, z: 0 };
  /** The middle of its bell. */
  readonly heart = new Vector3();
  /** How far it is up in the hand, 0..1. */
  raised = 0;
  private level = 0;
  private bright = 0;
  private flare = 0;
  private turn: number | null = null;
  private clock = 0;
  private walked = 0;
  private readonly waits: Waits;
  private readonly foot = new Vector3();
  private readonly turned = new Quaternion();
  private readonly bent = new Quaternion();
  private readonly tip = new Vector3();
  private readonly before = new Vector3(NaN, 0, 0);
  private readonly pace = new Vector3();
  /** The bell, away from where it would hang at rest, in metres. */
  private readonly off = { x: 0, z: 0, vx: 0, vz: 0 };

  constructor(waits: Waits) {
    this.waits = waits;
    this.lay();
  }

  /** There is something to see of it. */
  get seen(): boolean { return this.own ? this.raised > 0.01 : true; }

  /** As it was at the end of an earlier visit. */
  restore(own: boolean, out: boolean, colour: unknown): void {
    this.own = own;
    this.out = own && out;
    this.raised = this.out ? 1 : 0;
    this.level = this.raised;
    this.flare = this.bright = 0;
    this.voice = false;
    this.goal.set(typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour) ? colour : L.colour);
    this.colour.copy(this.goal);
    this.turn = null;
    if (!own) this.lay();
  }

  /** Beside the stone, against its edge. */
  private lay(): void {
    const { x, y, z, yaw, tilt } = this.waits;
    this.turned.setFromAxisAngle(DOWN, yaw).multiply(this.bent.setFromAxisAngle(AHEAD, tilt)).multiply(this.bent.setFromAxisAngle(DOWN, H.waits.turnDeg * RAD));
    this.matrix.compose(this.foot.set(0, -H.sunk, 0).applyQuaternion(this.turned).add(this.tip.set(x, y, z)), this.turned, ONE);
    this.heart.set(HEART.x, HEART.y, HEART.z).applyMatrix4(this.matrix);
    this.sway.x = this.sway.z = 0;
  }

  /** How far away it is for a hand that would take it, or null. */
  find(eye: Place, ahead: Place): number | null {
    return this.own || Math.hypot(this.waits.x - eye.x, this.waits.z - eye.z) > L.reach + 0.6 ? null : lampAlong({ stem: STEM.map(({ x, y, z }) => this.tip.set(x, y, z).applyMatrix4(this.matrix).clone()), heart: this.heart, bell: H.bell }, eye, ahead, L.reach);
  }

  take(): void {
    this.own = this.out = true;
    this.flare = 1;
  }

  /** Takes on a colour. */
  dip(colour: Color): boolean {
    if (alike(this.goal, colour)) return false;
    this.goal.copy(colour);
    this.flare = 1;
    return true;
  }

  /** It burns in the hand, and beside the stone once it can be taken. */
  burn(dt: number): void {
    this.clock += dt;
    this.colour.lerp(this.goal, 1 - Math.exp(-dt / (L.turns / 3)));
    this.flare = Math.max(0, this.flare - dt / L.flares);
    this.bright += ((this.voice && this.out ? 1 : 0) - this.bright) * (1 - Math.exp(-dt / 0.35));
    const goal = this.own ? (this.out ? 1 : 0) : this.ready ? 0.6 + 0.14 * Math.sin(this.clock * 0.9) : 0;
    this.level += (goal - this.level) * (1 - Math.exp(-dt / (this.own ? 0.3 : 1.6)));
  }

  /** How far its petals have opened, 0..1. */
  get open(): number { return this.own ? 1 : ease(Math.min(1, this.level / 0.45)); }

  /** How brightly it shines, `dark` 0..1. */
  shine(dark: number): number {
    return this.level * (L.byDay + (1 - L.byDay) * dark) * (1 + H.hum * this.bright + L.flare * 0.7 * ease(this.flare)) * (0.96 + 0.04 * Math.sin(this.clock * 0.7));
  }

  /** Moves along with whoever holds it. */
  hold(dt: number, g: Grip): void {
    if (!this.own) return;
    this.raised = Math.min(1, Math.max(0, this.raised + (this.out ? dt : -dt) / H.seconds));
    if (this.raised <= 0) { this.turn = null; this.before.x = NaN; return; }
    // The hand follows the view a little late.
    let behind = this.turn === null ? 0 : wrap(g.yaw - this.turn) * Math.exp(-dt / H.late);
    behind = Math.max(-H.behind, Math.min(H.behind, behind));
    this.turn = g.yaw - behind;
    const [right, down, ahead] = H.hold, pitch = g.pitch * H.follows, near = Math.min(1, Math.max(0.45, (g.solid - 0.15) / ahead));
    this.turned.setFromAxisAngle(DOWN, this.turn).multiply(this.bent.setFromAxisAngle(SIDE, pitch));
    // The bell has its place in the view, and the foot is wherever that takes it.
    this.foot.set(Math.min(right, H.edge * g.wide * ahead) * near, down - H.below * (1 - ease(this.raised)), -ahead * near).applyQuaternion(this.turned);
    this.foot.x += g.eye.x; this.foot.y += g.eye.y; this.foot.z += g.eye.z;
    this.turned.multiply(this.bent.setFromAxisAngle(SIDE, -H.lean[0])).multiply(this.bent.setFromAxisAngle(AHEAD, H.lean[1]));
    this.foot.sub(this.tip.set(HEART.x, HEART.y, HEART.z).applyQuaternion(this.turned));
    this.matrix.compose(this.foot, this.turned, ONE);
    this.swing(dt, g);
    this.heart.set(HEART.x + this.sway.x * 0.2 * H.bell, HEART.y, HEART.z + this.sway.z * 0.2 * H.bell).applyMatrix4(this.matrix);
  }

  /** Stands in the ground beside somebody who takes a picture. */
  stand(at: Place, yaw: number, beside: number): void {
    if (!this.own || !this.out) return;
    this.turned.setFromAxisAngle(DOWN, yaw);
    this.matrix.compose(this.foot.set(at.x + Math.cos(yaw) * beside, at.y - H.sunk, at.z - Math.sin(yaw) * beside), this.turned, ONE);
    this.sway.x = this.sway.z = 0;
    this.heart.set(HEART.x, HEART.y, HEART.z).applyMatrix4(this.matrix);
    this.turn = null;
    this.before.x = NaN;
  }

  /** The bell is a small pendulum below the tip of the stalk. */
  private swing(dt: number, { speed, calm }: Grip): void {
    const { tip, before, pace, off, sway } = this, S = H.swing;
    tip.set(TIP.x, TIP.y, TIP.z).applyMatrix4(this.matrix);
    const fresh = Number.isNaN(before.x) || before.distanceToSquared(tip) > 1 || calm;
    if (fresh || dt <= 0) { if (fresh) { Object.assign(off, { x: 0, z: 0, vx: 0, vz: 0 }); pace.set(0, 0, 0); sway.x = sway.z = 0; } before.copy(tip); return; }
    const vx = (tip.x - before.x) / dt, vz = (tip.z - before.z) / dt;
    this.walked += speed * dt;
    // Every step gives it a small push to the side.
    const step = Math.sin(this.walked * 3.9) * S.step * Math.min(1, speed / 1.5), ax = (vx - pace.x) / dt - Math.cos(this.turn!) * step, az = (vz - pace.z) / dt + Math.sin(this.turn!) * step;
    pace.x = vx; pace.z = vz;
    before.copy(tip);
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, most = S.long * S.most;
    for (let i = 0; i < n; i++) {
      off.vx += (-(9.8 / S.long) * off.x - S.calms * 2 * off.vx - ax) * h;
      off.vz += (-(9.8 / S.long) * off.z - S.calms * 2 * off.vz - az) * h;
      off.x += off.vx * h; off.z += off.vz * h;
      const l = Math.hypot(off.x, off.z);
      if (l > most) { off.x *= most / l; off.z *= most / l; off.vx *= 0.5; off.vz *= 0.5; }
    }
    const c = Math.cos(this.turn!), s = Math.sin(this.turn!);
    sway.x = (off.x * c - off.z * s) / S.long;
    sway.z = (off.x * s + off.z * c) / S.long;
  }
}

const ONE = new Vector3(1, 1, 1);
