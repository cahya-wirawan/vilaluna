// Joins the dreams to whoever dreams them: takes the eyes away once they are shut, and brings them back in the morning. For the
// animals and for everything that can be found, the player sits beside the grazers all the time.
import { Color, type Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { dream as picture } from '../rendering/dream.ts';
import { lightRings } from '../rendering/lightRings.ts';
import { touchLight } from '../rendering/touchLight.ts';
import { worldTime } from '../rendering/worldTime.ts';
import type { Presence } from '../wildlife/wildlife.ts';
import type { Dream } from '../world/dreams.ts';
import type { Plant } from '../world/forestPlan.ts';
import { onPlanet, planetFrame } from '../world/planet.ts';
import type { World } from '../world/world.ts';
import type { Player } from './player.ts';

const D = CONFIG.dreams, T = D.touch, RAD = Math.PI / 180, AMBER = new Color(D.keepsakes.colours.planet[0]);
type Place = { x: number; y: number; z: number };
/** What a hand can lie on in a dream. */
export type DreamReach = { kind: 'planet'; at: Place } | { kind: 'whale'; at: Place } | { kind: 'drifter'; at: Place; index: number } | { kind: 'flower'; at: Place; plant: Plant };

export class Dreaming {
  /** Their eyes are shut, and open somewhere else. */
  onBegin: (dream: Dream) => void = () => {};
  /** Their eyes are shut, and they are back. `slept`: hours of the night that have passed. */
  onEnd: (dream: Dream, soft: boolean, slept: number) => void = () => {};
  /** It is over, in whatever way. This comes before `onEnd`. */
  onLeave: () => void = () => {};
  /** A hand lies on something in the dream. */
  onTouch: (kind: DreamReach['kind'], at: Place) => void = () => {};
  /** What a hand would touch now. */
  reach: DreamReach | null = null;
  private readonly world: World;
  private readonly player: Player;
  private now: Presence | null = null;
  private sleeper: { is: Presence; look: { yaw: number; pitch: number } } | null = null;

  constructor(world: World, player: Player) {
    this.world = world;
    this.player = player;
    const { dreams } = world, { drifting } = player;
    drifting.toward = planetFrame.centre;
    drifting.water = (at) => world.water.levelAt(at.x, at.z, at.y);
    drifting.onStep = () => dreams.wake();
    dreams.onBegin = (dream) => this.begin(dream);
    dreams.onEnd = (dream, soft) => this.end(dream, soft);
  }

  get active(): boolean { return this.sleeper !== null; }
  /** Where they sit, for everybody who is awake. */
  get presence(): Presence | null { return this.sleeper?.is ?? null; }

  /** Metres from a place to the nearest grazer that is fast asleep. */
  far(at: { x: number; z: number }): number {
    return Math.min(...this.world.wildlife.herd.all.map((g) => (g.bedded && g.drowsy > 0.6 ? Math.hypot(g.x - at.x, g.z - at.z) : Infinity)));
  }

  /** `is`: the player as everybody sees them. `free`: they have nothing else to do. `waits`: they are in a menu or in the journal. */
  update(dt: number, is: Presence, free: boolean, waits = false): void {
    const { dreams } = this.world, { drifting, stillness, body } = this.player;
    if (!this.active) this.now = is;
    dreams.near = drifting.near;
    drifting.waits = waits && dreams.stage === 'dreams';
    dreams.yaw = this.player.look.yaw;
    dreams.speed = drifting.speed;
    Object.assign(dreams.at, body.position);
    dreams.update(drifting.waits ? 0 : dt, { sitting: stillness.sitting && (free || this.active), far: dreams.stage === 'awake' || dreams.stage === 'drowsy' ? this.far(is) : 0, night: this.world.night > 0.5 && is.level === 'land' });
  }

  private begin(dream: Dream): void {
    const { player, now } = this, p = player.body.position;
    this.sleeper = { is: { ...(now ?? { ...p, eye: CONFIG.stillness.eyeHeight, yaw: 0, level: 'land' as const }), speed: 0, sitting: true, lamp: 0 }, look: { ...player.look } };
    if (dream === 'small') {
      const { at, yaw } = this.clearing(this.sleeper.is);
      player.drifting.begin(dream, at);
      player.face(yaw, 0.04);
    } else {
      const [x, y, z, yaw, pitch] = D[dream].from;
      player.drifting.begin(dream, { x, y: y - CONFIG.player.eyeHeight, z });
      player.face(yaw * RAD, pitch * RAD);
    }
    const { x, y, z } = p;
    if (dream === 'sea') this.world.deep.sea.begin({ x, y: y + CONFIG.player.eyeHeight, z, yaw: player.look.yaw, speed: 0 });
    picture.rung.value.set(0, 0, -1e3, 0);
    this.onBegin(dream);
  }

  private end(dream: Dream, soft: boolean): void {
    const { sleeper, player, world } = this, { clock, dreams } = world;
    this.leave();
    if (sleeper) {
      const { is, look } = sleeper, at = this.beside(is);
      // Whoever wakes up with a bowed head sees what lies there.
      const { yaw } = look, off = Math.atan2(is.x - at.x, is.z - at.z) - yaw, near = Math.hypot(is.x - at.x, is.z - at.z) > 0.3;
      player.seated(is.x, is.z, near ? { yaw: yaw + Math.atan2(Math.sin(off), Math.cos(off)) * 0.6, pitch: D.sleep.bowed } : look);
      if (dreams.leaves) dreams.lay(at);
    }
    // Whoever holds the time wakes up in the same night.
    const slept = clock.held ? 0 : (D.sleep.morning + 24 - clock.hour) % 24;
    clock.shift(slept);
    this.onEnd(dream, soft, slept);
  }

  /** Metres to the nearest thing that grows higher than the grass. */
  private free(x: number, z: number): number {
    return Math.min(3, ...this.world.plantsNear({ x, z }, 3).map((p) => Math.hypot(p.x - x, p.z - z) - p.radius));
  }

  /** Where the petal begins: in open grass beside the sleepers, and so that one drifts past them. */
  private clearing(is: Presence): { at: Place; yaw: number } {
    const { physics, wildlife } = this.world, { herd } = wildlife, { all } = herd, M = D.moves.small, apart = (x: number, z: number) => Math.min(...all.map((g) => Math.hypot(g.x - x, g.z - z)));
    let best: Place = { x: is.x, y: is.y, z: is.z }, most = -Infinity;
    for (let i = 0; i < 40; i++) {
      const a = i * 2.39996, r = M.room * Math.sqrt(i / 40), x = is.x + Math.sin(a) * r, z = is.z + Math.cos(a) * r, y = physics.groundHeight(x, z, is.y + 1.5), room = Math.min(1.4, this.free(x, z)) + Math.min(2.2, apart(x, z)) * 0.8 - r * 0.12;
      if (y !== null && Math.abs(y - is.y) < 0.6 && room > most) { most = room; best = { x, y: y + M.above, z }; }
    }
    // Of all ways, one that leads past a sleeper into open grass.
    let yaw = is.yaw, score = -Infinity;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2, dx = -Math.sin(a), dz = -Math.cos(a);
      let s = physics.distance({ ...best, y: best.y + 0.5 }, { x: dx, y: 0.02, z: dz }, 46, this.player.body.collider) ?? 46;
      for (let d = 0.8; d < 7; d += 0.7) s += Math.min(0.5, this.free(best.x + dx * d, best.z + dz * d)) * 3;
      for (const g of all) { const gx = g.x - best.x, gz = g.z - best.z, along = gx * dx + gz * dz, off = Math.abs(gx * dz - gz * dx); if (along > 0) s += off < 1.5 ? -16 : off < 4 ? 9 : 0; }
      if (s > score) { score = s; yaw = a; }
    }
    return { at: best, yaw };
  }

  /** A place on the ground in front of somebody who sits there, where nothing is in the way. */
  beside(is: Presence): Place {
    const { physics } = this.world, K = D.keepsakes, eye = { x: is.x, y: is.y + 0.55, z: is.z };
    let best: Place = { x: is.x, y: is.y, z: is.z }, most = 0;
    for (const far of [1, 1.25, 0.8]) for (const side of [1, -1, 0, 1.7, -1.7, 2.4, -2.4]) {
      const a = is.yaw - side * K.aside, ahead = K.ahead * far, dx = -Math.sin(a), dz = -Math.cos(a), x = is.x + dx * ahead, z = is.z + dz * ahead, y = physics.groundHeight(x, z, is.y + 1.2);
      if (y !== null && Math.abs(y - is.y) < 0.35 && (physics.distance(eye, { x: dx, y: 0, z: dz }, ahead + 0.2, this.player.body.collider) ?? 9) > ahead) {
        const free = Math.min(K.bed * 2, this.free(x, z)) + 1;
        if (free > most + 0.05) { most = free; best = { x, y, z }; }
      }
    }
    return best;
  }

  /** What a hand would find along a look. */
  find(eye: Place, ahead: Vector3): DreamReach | null {
    const { world, player } = this, { dream } = player.drifting, on = (d: number): Place => ({ x: eye.x + ahead.x * d, y: eye.y + ahead.y * d, z: eye.z + ahead.z * d });
    if (dream === 'planet') return player.drifting.near > T.near && onPlanet(ahead).globe < 1 ? { kind: 'planet', at: on(T.planet) } : null;
    if (dream === 'sea') {
      const hits = (b: Place & { r: number }, more: number): number | null => { const dx = b.x - eye.x, dy = b.y - eye.y, dz = b.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z, r = b.r + more, off = dx * dx + dy * dy + dz * dz - along * along; return along > 0 && off < r * r ? Math.max(0.2, along - Math.sqrt(r * r - off)) : null; };
      let best = Infinity;
      for (const b of world.deep.whale.balls()) best = Math.min(best, hits(b, 0) ?? Infinity);
      if (best < T.whale) return { kind: 'whale', at: on(best) };
      const index = world.deep.lanterns.all.findIndex((l) => (hits(l, 0.4) ?? Infinity) < T.lantern);
      return index < 0 ? null : { kind: 'drifter', at: { ...world.deep.lanterns.all[index] }, index };
    }
    let least = T.aim, best: Plant | null = null;
    for (const p of world.plantsNear(eye, T.flower)) { if (p.kind !== 'bell') continue; const dx = p.x - eye.x, dy = p.y + p.height - eye.y, dz = p.z - eye.z, d = Math.hypot(dx, dy, dz), off = Math.acos(Math.min(1, (dx * ahead.x + dy * ahead.y + dz * ahead.z) / d)); if (off < least) { least = off; best = p; } }
    return best && { kind: 'flower', at: { x: best.x, y: best.y + best.height, z: best.z }, plant: best };
  }

  /** `ahead`: where they look, or where a finger points. */
  touch(eye: Place, ahead: Vector3): void {
    const { world } = this, reach = this.find(eye, ahead);
    if (!reach) return;
    const { at } = reach;
    if (reach.kind === 'planet') {
      this.ring(ahead, 1);
      // The whole canyon lights up below it.
      world.waves.begin({ x: eye.x, z: eye.z }, AMBER, 1);
    } else if (reach.kind === 'whale') {
      world.deep.whale.touched();
      lightRings.begin(at, new Color(CONFIG.deep.whale.light[0]), 7, 0.7);
    } else if (reach.kind === 'drifter') {
      world.deep.lanterns.all[reach.index].nudge(eye);
      lightRings.begin(at, world.deep.answers.colourOf({ kind: 'drifter', index: reach.index }), 6, 0.5);
    } else {
      const { plant } = reach;
      touchLight.begin(plant, at);
      lightRings.begin(plant, world.hueAt(plant, plant.individual), 3, 0.5);
      world.seeds.release(at, 5, { colour: world.hueAt(plant, plant.individual), rising: true });
    }
    this.onTouch(reach.kind, at);
  }

  private ring(ahead: Vector3, strength: number): void {
    const { centre, along, above, size } = planetFrame, k = ahead.dot(centre) * size;
    picture.rung.value.set(ahead.dot(along) / k, ahead.dot(above) / k, worldTime.value, strength);
  }

  /** They hum in their sleep. */
  hum(eye: Place, ahead: Vector3): void {
    const { world, player } = this, { dream } = player.drifting;
    if (dream === 'sea') return world.deep.sea.hear(eye);
    if (dream === 'small') return void world.flowersNear(eye, 5).slice(0, 5).forEach((f) => lightRings.begin(f, world.hueAt(f, f.individual), 2, 0.35));
    world.waves.begin({ x: eye.x, z: eye.z }, undefined, 0.9);
    if (this.find(eye, ahead)) { this.ring(ahead, 0.55); this.onTouch('planet', { x: eye.x + ahead.x * T.planet, y: eye.y + ahead.y * T.planet, z: eye.z + ahead.z * T.planet }); }
  }

  private leave(): void {
    this.player.drifting.end();
    this.world.deep.sea.end();
    this.sleeper = this.reach = null;
    this.onLeave();
  }

  /** As if they had never fallen asleep: they sit where they sat, in the same night. */
  abort(): void {
    const { sleeper, player } = this;
    this.world.dreams.abort();
    if (!sleeper) return;
    this.leave();
    player.seated(sleeper.is.x, sleeper.is.z, sleeper.look);
  }
}
