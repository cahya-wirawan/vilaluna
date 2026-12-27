// Sailing through the air below a parasol leaf. It goes where the player looks, a hum lifts it, and it always lands softly. Has no
// browser or Three.js dependency, so tools/test-crown.ts can run it.
import { CONFIG } from '../config.ts';
import type { CharacterBody, Physics } from '../world/physics.ts';

const G = CONFIG.glide, R = CONFIG.rim;
type Place = { x: number; y: number; z: number };
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** ground: on their feet. off: the leaf lifts them. air: sailing. */
export type GlidingState = 'ground' | 'off' | 'air';
/** What the player wants: ahead (-1 holds back), and where they look, in radians. */
export interface Wish { y: number; yaw: number; pitch: number; /** From the settings. */ speed: number }

export class Gliding {
  state: GlidingState = 'ground';
  /** They have a leaf of their own. */
  own = false;
  /** They hum. */
  voice = false;
  /** They set down on purpose. */
  coming = false;
  /** Where the leaf flies to, in radians, and how far it leans in a bend, -1..1. */
  yaw = 0;
  lean = 0;
  /** How far the leaf is open, 0..1. */
  open = 0;
  /** For those who asked for reduced motion: slower, and without swinging up. */
  plain = false;
  /** Metres to the ground below. */
  room = 0;
  /** Seconds since the last take-off. */
  time = 0;
  /** How fast the air rises at a place, in m/s. */
  warm: (at: Place) => number = () => 0;
  /** Nobody is to land on the ledge of the canyon wall yet. */
  closed: () => boolean = () => false;
  onState: (state: GlidingState, fell: boolean) => void = () => {};
  private readonly body: CharacterBody;
  private readonly physics: Physics;
  private readonly wish: Place = { x: 0, y: 0, z: 0 };
  private hum = 0;
  private pace = 0;
  /** Seconds that they have been stuck between things. */
  private held = 0;

  constructor(body: CharacterBody, physics: Physics) { this.body = body; this.physics = physics; }

  get active(): boolean { return this.state !== 'ground'; }
  /** Metres per second through the air. */
  get speed(): number { const v = this.body.velocity; return this.active ? Math.hypot(v.x, v.y, v.z) : 0; }

  /** The leaf opens and lifts them. `yaw`: where they look. `fell`: they were falling, and it has opened by itself. */
  launch(yaw: number, fell = false): boolean {
    if (!this.own || this.active) return false;
    const { velocity: v } = this.body;
    this.yaw = yaw;
    this.coming = false;
    this.hum = this.time = this.held = 0;
    this.pace = Math.hypot(v.x, v.z);
    this.state = fell ? 'air' : 'off';
    this.onState(this.state, fell);
    return true;
  }

  /** The key for it goes down while they are in the air: they want to get down, or on after all. */
  turnDown(): void { if (this.state === 'air') this.coming = !this.coming; }

  /** Ends it at once. Whoever calls this puts the player somewhere. */
  abort(): void {
    if (!this.active) return;
    this.state = 'ground';
    this.lean = this.open = 0;
    this.onState('ground', false);
  }

  /** Someone who walks off an edge doesn't fall far. */
  catches(yaw: number): boolean {
    const { velocity: v, position: p, grounded } = this.body;
    if (!this.own || this.active || grounded || v.y > -G.falls.speed) return false;
    return p.y - (this.physics.groundHeight(p.x, p.z, p.y + 0.4, true, false) ?? -99) > G.falls.room && this.launch(yaw, true);
  }

  /** How far the leaf is open. Runs in every frame. */
  unfold(dt: number): void {
    if (!this.active) this.lean *= Math.exp(-dt / 0.35);
    this.open = clamp(this.open + (this.active ? dt : -dt) / G.leaf.opens);
  }

  /** Moves the body. */
  update(dt: number, o: Wish): void {
    const { body, wish } = this, { position: at, velocity: v } = body, kind = this.plain ? 0.8 : 1;
    this.time += dt;
    this.hum += ((this.voice ? 1 : 0) - this.hum) * (1 - Math.exp(-dt / 0.45));
    // It turns to where they look, never in a hurry.
    const left = wrap(o.yaw - this.yaw), turn = clamp(left * G.follows, -G.turn, G.turn);
    this.yaw = wrap(this.yaw + turn * dt);
    this.lean += (turn / G.turn - this.lean) * (1 - Math.exp(-dt / G.bank.seconds));
    this.room = at.y - (this.physics.groundHeight(at.x, at.z, at.y + 0.4, true, false) ?? -99);

    const look = Math.sin(o.pitch), low = Math.max(0, -look), high = Math.max(0, look), back = Math.max(0, -o.y), on = Math.max(0, o.y);
    let ahead = (G.speed + (G.quick - G.speed) * clamp(low * 1.5) - G.speed * 0.3 * clamp(high * 1.3)) * (1 + 0.22 * on), sinks = G.sinks + (G.floats - G.sinks) * clamp(high * 2.2) + G.dives * low ** 1.25;
    ahead += (G.slow - ahead) * back;
    sinks += (G.sinks * 1.25 - sinks) * back * 0.6;
    ahead *= kind * Math.sqrt(o.speed);
    if (this.coming) { ahead = G.down.ahead; sinks = G.down.sinks; }
    // What is left of a fast way down carries them up again.
    const over = Math.max(0, this.pace - ahead);
    let rise = -sinks + (this.plain ? 0 : over * G.swoop * clamp(high * 3 + 0.25));
    // The ground sends the voice back, and that is what lifts them.
    const V = G.voice, near = 1 - smooth(V.free, V.fades, this.room), lifted = V.up * near - sinks * V.holds * (1 - near);
    if (!this.coming) rise += (Math.max(rise, lifted) - rise) * this.hum;
    if (!this.coming) rise += this.warm(at);
    if (this.state === 'off') {
      const k = this.time / G.off.seconds;
      rise = G.off.up;
      ahead = Math.max(this.pace, G.off.ahead * smooth(0, 0.8, k));
      if (k >= 1) { this.state = 'air'; this.onState('air', false); }
    }
    if (rise > 0) rise *= 1 - smooth(G.ceiling[0], G.ceiling[1], at.y);
    // Close to the ground it slows down by itself.
    const F = G.flare, close = this.state === 'air' && rise < 0 ? 1 - smooth(0.2, F.from, this.room) : 0;
    ahead += (Math.min(ahead, F.ahead) - ahead) * close;
    rise += (Math.max(rise, -F.sinks) - rise) * close;
    // From further up too, for those who come down fast.
    const most = F.sinks + Math.sqrt(2 * F.brake * Math.max(0, this.room - 0.5)), brakes = this.state === 'air' && -Math.min(rise, v.y) > most - 0.6;
    rise = Math.max(rise, -most);

    this.pace += (ahead - this.pace) * (1 - Math.exp(-dt / (ahead < this.pace && !close && !this.coming ? 1.5 : 0.6)));
    wish.x = -Math.sin(this.yaw) * this.pace;
    wish.z = -Math.cos(this.yaw) * this.pace;
    wish.y = rise;
    if (this.closed()) this.keepOff(at, wish);
    const { x, y, z } = at, touched = body.soar(wish, dt, brakes ? 0.12 : close || this.coming ? G.settle * 0.6 : G.settle);
    // Between two rocks or in a fork of roots nothing touches the feet, and yet they get no further.
    this.held = rise < 0 && Math.hypot(at.x - x, at.y - y, at.z - z) < G.held.speed * dt ? this.held + dt : 0;
    if (this.state === 'air' && this.time > 0.35 && (touched || this.held > G.held.seconds || (this.room < 0.16 && v.y <= 0.05)) && this.hum < 0.5) this.land();
  }

  /** The wind around the ledge pushes them away. */
  private keepOff(at: Place, wish: Place): void {
    const dx = at.x - R.x, dz = at.z - R.z, d = Math.hypot(dx / R.halfX, dz / R.halfZ) * R.halfZ, edge = R.halfZ + G.ledge.from;
    if (d > edge || at.y < R.level - 7) return;
    const k = G.ledge.push * (1 - smooth(R.halfZ + 1.5, edge, d)), l = Math.hypot(dx, dz) || 1;
    wish.x += (dx / l) * k;
    wish.z += (dz / l) * k - k * 0.6;
  }

  private land(): void {
    this.state = 'ground';
    this.coming = false;
    this.body.settle();
    this.onState('ground', false);
  }
}
