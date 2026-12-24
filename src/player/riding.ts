// Climbing onto the great sky ray, sitting there, and getting off again. The eyes always move on a smooth line. With reduced
// motion they don't travel to and from the ray at all: the view fades instead, and never turns by itself.
import { CONFIG } from '../config.ts';
import { settings } from '../core/settings.ts';
import type { GreatRay } from '../wildlife/greatRay.ts';
import type { Garden } from '../world/garden.ts';
import type { Player } from './player.ts';

const R = CONFIG.ride, ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * k * (k * (k * 6 - 15) + 10); };
type Place = { x: number; y: number; z: number };
/** ground: on their own feet. up: climbing on. air: flying. down: climbing off. */
export type RidingState = 'ground' | 'up' | 'air' | 'down';

export class Riding {
  state: RidingState = 'ground';
  onState: (state: RidingState) => void = () => {};
  /** The view has to be covered for a moment. */
  onFade: () => void = () => {};
  private readonly player: Player;
  private readonly great: GreatRay;
  private readonly garden: Garden;
  private readonly from: Place = { x: 0, y: 0, z: 0 };
  private readonly seat: Place & { turned: number } = { x: 0, y: 0, z: 0, turned: 0 };
  private time = 0;

  constructor(player: Player, great: GreatRay, garden: Garden) {
    this.player = player; this.great = great; this.garden = garden;
  }

  get active(): boolean { return this.state !== 'ground'; }

  /** Whether the ray waits within reach. `ahead`: where the player looks. */
  offers(eye: Place, ahead: Place): boolean {
    const { great } = this, dx = great.x - eye.x, dy = great.y - eye.y, dz = great.z - eye.z, d = Math.hypot(dx, dy, dz);
    return !this.active && great.waiting && !great.ridden && d < R.reach && (dx * ahead.x + dy * ahead.y + dz * ahead.z) / d > 0.55;
  }

  board(): boolean {
    if (this.active || !this.great.waiting) return false;
    const { player, great } = this, p = player.body.position;
    Object.assign(this.from, { x: p.x, y: p.y + player.eyes.height, z: p.z });
    player.stillness.set(false);
    great.ridden = true;
    if (settings.values.reducedMotion) { this.onFade(); player.face(great.yaw, -0.08); }
    this.enter('up');
    return true;
  }

  /** Gets off in the middle of the flight, at the nearest landing. The ray flies on. */
  leave(): void {
    if (this.state !== 'air') return;
    const { great, player } = this, spots = [...R.landings.map((l) => ({ ...l, aloft: false })), { ...R.home, aloft: true }], [spot] = spots.sort((a, b) => Math.hypot(a.x - great.x, a.z - great.z) - Math.hypot(b.x - great.x, b.z - great.z));
    this.onFade();
    great.ridden = false;
    player.seat = null;
    player.place(spot.x, spot.z, spot.yaw, -4, spot.aloft);
    this.enter('ground');
  }

  /** Ends a ride wherever it is. Whoever calls this has to put the player somewhere. */
  abort(): void {
    if (!this.active) return;
    this.great.ridden = false;
    this.player.seat = null;
    this.enter('ground');
  }

  private enter(state: RidingState): void {
    this.time = 0;
    this.state = state;
    this.onState(state);
  }

  /** Runs after the ray has moved and before the player looks around. */
  update(dt: number): void {
    if (this.state === 'ground') return;
    const { great, player, seat, from } = this, plain = settings.values.reducedMotion, eyes = great.seat(seat);
    this.time += dt;
    seat.turned = plain || this.state !== 'air' ? 0 : great.turned;
    if (this.state === 'up') {
      const k = plain ? 1 : ease(this.time / R.climbSeconds), over = Math.sin(k * Math.PI) * 0.35;
      Object.assign(seat, { x: from.x + (eyes.x - from.x) * k, y: from.y + (eyes.y - from.y) * k + over, z: from.z + (eyes.z - from.z) * k });
      if (!plain) player.lean(great.yaw, -0.08, dt * 1.5 * k);
      if (this.time > R.climbSeconds + 0.7 && great.depart()) this.enter('air');
    } else if (this.state === 'air') {
      if (great.waiting) { Object.assign(from, eyes); this.enter('down'); }
    } else {
      // Back at the edge of the garden.
      const { home } = R, ground = this.garden.height(home.x, home.z) + CONFIG.player.eyeHeight, k = plain ? 0 : ease((this.time - 1) / R.climbSeconds), over = Math.sin(k * Math.PI) * 0.3;
      Object.assign(seat, { x: from.x + (home.x - from.x) * k, y: from.y + (ground - from.y) * k + over, z: from.z + (home.z - from.z) * k });
      if (this.time > R.climbSeconds + 1 || (plain && this.time > 1.2)) {
        if (plain) this.onFade();
        great.ridden = false;
        player.seat = null;
        player.stand(home.x, home.z, true);
        return this.enter('ground');
      }
    }
    player.seat = seat;
  }
}
