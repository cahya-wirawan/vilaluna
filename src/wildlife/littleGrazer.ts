// The little one, which has come out of the great bud. It keeps to the young grazer that has grown up, as that one once kept to
// its mother. It has never learned to be afraid of people. No browser code, so tools/test-growing.ts can run it.
import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import type { Visitor } from './calm.ts';
import { littleBuild } from './childhood.ts';
import { apart } from './easing.ts';
import { smooth, type Grazer } from './grazer.ts';
import type { Paths, Spot } from './paths.ts';
import { YoungGrazer } from './youngGrazer.ts';

const L = CONFIG.wildlife.grazers.young.little, B = CONFIG.bud.wakes;

export class LittleGrazer extends YoungGrazer {
  /** It has been born. */
  override here = false;
  /** Seconds since it came into the world, until it has found its feet. After that null. */
  awakening: number | null = null;
  /** It stands for the first time. */
  onFeet: () => void = () => {};
  /** The other grazer as it sees it: somebody to be with. */
  private readonly companion: Visitor = { x: 0, y: 0, z: 0, eye: 1, yaw: 0, speed: 0, calm: 1, alarm: 0, sitting: false, level: 'land' };
  /** Seconds that the player has been still near it, and for which it goes on turning to them. */
  private still = 0;
  private turned = 0;

  constructor(land: Land, paths: Paths, at: Spot & { yaw: number }, rnd: () => number) {
    super(land, paths, at, rnd, littleBuild, 1 / CONFIG.wildlife.grazers.young.older.seconds);
    this.trust = 1;
    this.visits = 1;
  }

  /** Is born in this place, and lies there asleep. */
  bear(at: Spot & { yaw: number }): void {
    this.here = true;
    this.dawns = 0;
    this.grow(0);
    this.settleDown(at);
    this.awakening = 0;
  }

  /** Has been here for so many mornings already, or isn't here at all. Only for moments when nobody looks. */
  restore(dawns: number | null, beside: Grazer): void {
    this.here = dawns !== null;
    this.awakening = null;
    this.dawns = dawns ?? 0;
    this.grow(this.dawns);
    this.renew(1, beside);
  }

  /** One frame. `parent`: the one that it keeps to. `grown`: all who are larger. */
  accompany(dt: number, player: Visitor, parent: YoungGrazer, grown: readonly Grazer[]): void {
    if (this.awakening !== null) return this.awaken(dt, player, parent);
    const away = player.level === 'land' ? apart(this.walker, player) : Infinity, asleep = this.errand?.what === 'sleep' && this.doing === 'errand';
    this.still = away < L.sees && player.alarm < 0.2 && (player.sitting || player.speed < 0.2) ? this.still + dt : 0;
    this.turned -= dt;
    // Somebody who is quiet is worth a closer look, unless its companion is on the way to somewhere.
    if (this.still > L.after && !asleep && apart(parent, player) < L.trusts && parent.doing !== 'lead' && parent.doing !== 'errand') this.turned = Math.max(this.turned, 1);
    const attends = this.turned > 0 && away < L.sees + 4;
    this.escort = attends ? null : parent;
    this.live(dt, attends ? player : this.regardOf(parent), parent, grown, attends ? null : player);
  }

  /** The player hums, or lays a hand on it: it turns to them. */
  turnTo(player: Visitor): void {
    if (this.awakening === null && player.level === 'land' && apart(this.walker, player) < L.sees) this.turned = 7;
  }

  private regardOf(g: YoungGrazer): Visitor {
    const w = g.walker;
    return Object.assign(this.companion, { x: w.x, y: w.y, z: w.z, eye: 1.7 * g.size, yaw: w.yaw, speed: w.speed, sitting: g.doing === 'rest' && g.low > 0.3 });
  }

  private settleDown(at: Spot & { yaw: number }): void {
    this.walker.place(at.x, at.z, at.yaw, CONFIG.wildlife.daily.lie.forelegs);
    this.path = [];
    this.errand = this.heeding = null;
    this.there = false;
    this.low = 0.66;
    this.drowsy = 1;
    this.begin('graze', 1e9);
  }

  /** It lies curled up, lifts its head, looks at whoever is there, and stands up on legs that it has never used. */
  private awaken(dt: number, player: Visitor, parent: YoungGrazer): void {
    const before = this.awakening!, t = (this.awakening = before + dt), near = player.level === 'land' && apart(this.walker, player) < L.sees, lies = t < B.stands, at = (s: number) => before < s && t >= s;
    this.clock += dt;
    this.moodFor += dt;
    this.sing(dt);
    this.drowsy = smooth(B.stirs + 2.2, B.stirs, t);
    this.low += ((lies ? 0.66 : 0) - this.low) * (1 - Math.exp(-dt / (lies ? 1.1 : 0.8)));
    this.walker.forward = lies ? CONFIG.wildlife.daily.lie.forelegs : 0;
    if (t < B.stirs) this.layHead(0.45);
    else this.lookAt(near && t % 9 < 5.5 ? player : this.regardOf(parent), 1);
    if (at(B.stirs + 1.5) || at(B.stands + 3.4)) this.sing1(0.1, 1.5);
    if (at(B.stands + 1.6)) this.onFeet();
    // The first moments on four legs.
    this.shaking = t > B.stands ? 0.5 * Math.sin((t - B.stands) * 5.4) * smooth(B.stands, B.stands + 1, t) * smooth(B.walks, B.stands + 2, t) : 0;
    this.walker.update(dt, 0, this.walker.yaw);
    this.move(dt);
    if (t < B.walks) return;
    this.shaking = 0;
    this.awakening = null;
  }
}
