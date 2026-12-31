// Stepping onto the wandering leaf, sitting there, and stepping ashore again. The eyes always move on a smooth line. With reduced
// motion the view fades instead. Whoever looks around never has their view turned, except while the leaf finds its own way.
import { CONFIG } from '../config.ts';
import { settings } from '../core/settings.ts';
import { mouthDepth } from '../world/deepShape.ts';
import type { Shore } from '../world/lake.ts';
import type { LeafBoat } from '../world/leafBoat.ts';
import type { Player } from './player.ts';

const B = CONFIG.boat, S = B.seat, WATER = CONFIG.world.fen.water, ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * k * (k * (k * 6 - 15) + 10); };
type Place = { x: number; y: number; z: number };
/** ground: on their own feet. on: stepping onto it. aboard: sitting there. off: stepping ashore. */
export type BoatingState = 'ground' | 'on' | 'aboard' | 'off';

export class Boating {
  state: BoatingState = 'ground';
  onState: (state: BoatingState) => void = () => {};
  /** The view has to be covered for a moment. */
  onFade: () => void = () => {};
  private readonly player: Player;
  private readonly boat: LeafBoat;
  private readonly from: Place = { x: 0, y: 0, z: 0 };
  private readonly seat: Place & { turned: number; up: number; keys: number } = { x: 0, y: 0, z: 0, turned: 0, up: S.up, keys: 0 };
  private to: Shore | null = null;
  private time = 0;

  constructor(player: Player, boat: LeafBoat) { this.player = player; this.boat = boat; }

  get active(): boolean { return this.state !== 'ground'; }

  /** Whether the leaf lies within reach of somebody who looks at it. */
  offers(eye: Place, ahead: Place): boolean {
    const { boat } = this;
    if (this.active || boat.state === 'carries' || Math.hypot(boat.x - eye.x, boat.z - eye.z) > B.reach || eye.y > WATER + 3.4 || eye.y < WATER + 0.2) return false;
    return [-1.2, -0.4, 0.4, 1.2].some((a) => {
      const p = boat.at(a), dx = p.x - eye.x, dy = WATER + 0.12 - eye.y, dz = p.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
      return along > 0.2 && Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along)) < 0.72;
    });
  }

  /** Where they would step ashore, if they look at land close by. `solid`: metres to the first solid thing that way. */
  ashore(eye: Place, ahead: Place, solid: number): Shore | null {
    const { boat } = this, reach = B.lake.shore.far + 1.1;
    if (this.state !== 'aboard' || solid > reach + 1.2) return null;
    const x = eye.x + ahead.x * solid, z = eye.z + ahead.z * solid;
    if (boat.lake.clearance(x, z) > 0.45 || Math.hypot(x - boat.x, z - boat.z) > reach + 0.6) return null;
    return boat.lake.shore(boat.x, boat.z, Math.atan2(boat.x - x, boat.z - z));
  }

  /** A place on the leaf itself, or in its shade. */
  covers(at: { x: number; z: number }): boolean {
    const { boat } = this, sin = Math.sin(boat.yaw), cos = Math.cos(boat.yaw), x = at.x - boat.x, z = at.z - boat.z, on = -x * sin - z * cos;
    return ((x * cos - z * sin) / (B.size.half * 1.1)) ** 2 + (on / ((on > 0 ? B.size.ahead : B.size.behind) * 1.08)) ** 2 < 1;
  }

  /** Water at a shore, where one can stand. */
  shallow(at: { x: number; z: number }): boolean { return this.boat.lake.clearance(at.x, at.z) < 0.45; }

  /** Somebody who comes down from the air lands on it. */
  catches(at: Place): boolean { return !this.active && at.y < WATER + 0.95 && this.covers(at); }

  /** Whether there is deep water below, at the place that they look at. */
  deep(at: { x: number; z: number }): boolean { return this.state === 'aboard' && mouthDepth(at.x, at.z) > 2; }

  board(): boolean {
    if (this.active || !this.boat.board()) return false;
    const { player } = this, p = player.body.position;
    Object.assign(this.from, { x: p.x, y: p.y + player.eyes.height, z: p.z });
    player.stillness.set(false);
    if (settings.values.reducedMotion) this.onFade();
    this.enter('on');
    return true;
  }

  /** Steps ashore. False if there is no good place for that. */
  leave(to: Shore | null = this.boat.lake.shore(this.boat.x, this.boat.z, this.player.look.yaw)): boolean {
    if (this.state !== 'aboard' || !to) return false;
    const { player, seat } = this;
    player.stillness.set(false);
    Object.assign(this.from, { x: seat.x, y: seat.y, z: seat.z });
    this.to = to;
    if (settings.values.reducedMotion) this.onFade();
    this.boat.leave();
    this.enter('off');
    return true;
  }

  /** Off the leaf at once, into the water or anywhere else. Whoever calls this puts the player somewhere. */
  abort(): void {
    if (!this.active) return;
    this.boat.leave();
    this.player.seat = null;
    this.enter('ground');
  }

  private enter(state: BoatingState): void {
    this.time = 0;
    this.state = state;
    this.onState(state);
  }

  /** Runs after the leaf has moved and before the player looks around. */
  update(dt: number): void {
    if (this.state === 'ground') return;
    const { boat, player, seat, from } = this, plain = settings.values.reducedMotion, at = boat.at(-S.behind), up = WATER + S.up + boat.lift;
    this.time += dt;
    const k = plain ? 1 : ease(this.time / S.seconds), over = plain ? 0 : Math.sin(k * Math.PI) * S.over;
    seat.turned = 0;
    seat.keys = this.state === 'aboard' ? B.turn.keys : 0;
    seat.up = S.up - B.size.floor;
    if (this.state === 'on') {
      Object.assign(seat, { x: from.x + (at.x - from.x) * k, y: from.y + (up - from.y) * k + over, z: from.z + (at.z - from.z) * k });
      if (k >= 1) this.enter('aboard');
    } else if (this.state === 'aboard') {
      Object.assign(seat, { x: at.x, y: up, z: at.z });
      if (player.stillness.sitting && !plain) seat.turned = boat.spin * dt;
    } else {
      const to = this.to!, y = to.y + CONFIG.player.eyeHeight;
      Object.assign(seat, { x: from.x + (to.x - from.x) * k, y: from.y + (y - from.y) * k + over, z: from.z + (to.z - from.z) * k });
      if (k >= 1) {
        player.seat = null;
        player.stand(to.x, to.z);
        return this.enter('ground');
      }
    }
    player.seat = seat;
  }
}
