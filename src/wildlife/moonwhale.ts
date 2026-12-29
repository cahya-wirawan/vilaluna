// The moonwhale, which lives in the wide blue below the fen. It answers a hum with a song of its own, and comes to have a look
// at whoever is quiet. Has no browser or Three.js dependency, so tools/test-dive.ts can watch it.
import { CONFIG } from '../config.ts';
import type { Swimmer } from './glints.ts';

const M = CONFIG.deep.whale, TURN = Math.PI * 2, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
type Place = { x: number; y: number; z: number };
/** roam: on its round. come: on its way to someone. stay: beside them. */
export type WhaleMood = 'roam' | 'come' | 'stay';

/** Half the width of its body, by the way from the nose to the tail, 0..1. */
export const whaleWidth = (u: number): number => {
  const t = clamp((u - 0.36) / 0.64, 0, 1), s = t * t * (3 - 2 * t);
  return M.length * 0.112 * Math.sin((Math.PI / 2) * Math.min(1, u / 0.34)) ** 0.5 * (1 - 0.87 * s);
};
/** Its nose lies so far ahead of the point that counts as its place, as a share of its length. */
export const WHALE_FRONT = 0.42;

export class Moonwhale implements Place {
  x: number; y: number; z: number;
  /** Which way it looks: 0 toward -Z, more to the left. Its nose goes up with `pitch`. */
  yaw = 0; pitch = 0; roll = 0;
  speed: number = M.speed;
  /** Its spine bends as it turns: one over the radius of the curve, in metres. */
  bend = 0;
  /** How far its tail has beaten, and how strongly it beats, 0..1. */
  beat = 0; effort = 0.6;
  /** Eyes closed, 0..1. */
  blink = 0;
  mood: WhaleMood = 'roam';
  /** How large it is. In a dream it is larger. */
  size = 1;
  /** Its song: seconds since it began, how long it lasts, and how strong the light is that runs along with it. */
  readonly song = { since: 1e9, lasts: 1, light: 0 };
  /** It sings. `why`: on its own, as an answer to a hum, or because somebody has laid a hand on it. */
  onSing: (seconds: number, why: 'alone' | 'answer' | 'touch') => void = () => {};
  onMood: (mood: WhaleMood) => void = () => {};
  private angle = 2.2;
  private rest = 0;
  private stayed = 0;
  private goodwill = 0;
  private quiet = 0;
  private side = 1;
  private lids = 6;
  private closes = 0;
  private answer = 1e9;
  private alone = 24;
  private time = 0;

  constructor() {
    const p = this.round(this.angle);
    this.x = p.x; this.y = p.y; this.z = p.z;
    const q = this.round(this.angle + 0.1);
    this.yaw = Math.atan2(this.x - q.x, this.z - q.z);
  }

  private round(a: number): Place {
    const R = M.round;
    return { x: R.x + Math.cos(a) * R.rx, y: R.y + Math.sin(a * 2 + 0.6) * R.rise * 0.6 + Math.sin(a * 0.31 + this.time * 0.01) * R.rise * 0.4, z: R.z + Math.sin(a) * R.rz };
  }

  /** The nearest place where it has room. */
  static within({ x, y, z }: Place, more = 1): Place {
    const { round: c, room } = M, dx = (x - c.x) / (room.rx * more), dz = (z - c.z) / (room.rz * more), k = Math.max(1, Math.hypot(dx, dz));
    return { x: c.x + (dx / k) * room.rx * more, y: clamp(y, room.low, room.high), z: c.z + (dz / k) * room.rz * more };
  }

  /** Someone hums, at a place in the deep. It answers, and comes if it can get near them. */
  hear(from: Place): void {
    const far = Math.hypot(from.x - this.x, from.y - this.y, from.z - this.z);
    this.goodwill = 40;
    this.rest = 0;
    // It finishes its own song first.
    if (this.answer > 1e8) this.answer = Math.max(0, this.song.lasts - this.song.since) + M.answers + far * 0.02;
  }

  sing(seconds: number, why: 'alone' | 'answer' | 'touch'): void {
    Object.assign(this.song, { since: 0, lasts: seconds });
    this.alone = 40 + 30 * Math.sin(this.time) ** 2;
    this.onSing(seconds, why);
  }

  touched(): boolean {
    this.closes = 1.7;
    this.goodwill = Math.max(this.goodwill, 30);
    if (this.song.since > Math.min(6, this.song.lasts)) this.sing(6.5, 'touch');
    return true;
  }

  /** Points along its body with the radius around them, for hands, for swimmers and for the lens. */
  *balls(): Generator<Place & { r: number }> {
    for (const u of [0.1, 0.24, 0.38, 0.52, 0.66, 0.8]) { const p = this.along(u); yield { ...p, r: whaleWidth(u) * 1.02 * this.size }; }
  }

  /** A place on its spine. */
  along(u: number): Place {
    const d = (WHALE_FRONT - u) * M.length * this.size, side = (this.bend * d * d) / 2, s = Math.sin(this.yaw), c = Math.cos(this.yaw), cp = Math.cos(this.pitch), sway = Math.sin(this.beat - u * 3.2) * (0.05 + 0.62 * u * u) * 0.5 * this.effort * this.size;
    return { x: this.x - s * d * cp - c * side, y: this.y + Math.sin(this.pitch) * d + sway, z: this.z - c * d * cp + s * side };
  }

  private feel(mood: WhaleMood): void { if (this.mood !== mood) { this.mood = mood; this.stayed = 0; this.onMood(mood); } }

  /** `who`: someone in the water below the fen, or null. */
  update(dt: number, who: Swimmer | null): void {
    if (dt <= 0) return;
    this.time += dt;
    const near = who && who.x < -17.5 && who.y < -16, gap = who ? Math.hypot(who.x - this.x, who.y - this.y, who.z - this.z) : 1e9;
    this.voice(dt, who !== null);

    this.goodwill = Math.max(0, this.goodwill - dt);
    this.rest = Math.max(0, this.rest - dt);
    this.quiet = near && who.speed < 0.35 ? this.quiet + dt : Math.max(0, this.quiet - dt * 3);
    this.stayed += dt;
    if (this.mood === 'roam') { if (near && this.rest <= 0 && (this.goodwill > 0 || this.quiet > M.still)) { this.feel('come'); this.side = this.sideOf(who); } }
    else if (!near || (this.mood === 'come' && this.stayed > 60) || (this.mood === 'stay' && this.stayed > (this.goodwill > 0 || this.quiet > 2 ? M.stays[1] : M.stays[0]))) { this.feel('roam'); this.rest = M.alone; this.angle = Math.atan2((this.z - M.round.z) / M.round.rz, (this.x - M.round.x) / M.round.rx) + 0.7; }

    let goal: Place, pace: number = M.speed, heading: number | null = null;
    if (this.mood === 'roam' || !who) {
      goal = this.round(this.angle);
      // The point it follows never gets far ahead, and waits when it falls behind.
      const d = Math.hypot(goal.x - this.x, goal.z - this.z);
      if (d < 6) this.angle += ((6 - d) * 0.5 + 0.1) * dt * 0.35;
    } else {
      // Beside them, a little below their eyes, with room between.
      const away = Math.atan2(this.x - who.x, this.z - who.z), wide = whaleWidth(0.3), apart = Math.hypot(this.x - who.x, this.z - who.z) - wide;
      // Once it is there, it stays when they come nearer.
      const w = wide + (this.mood === 'stay' ? clamp(apart, M.hand, M.near) : M.near);
      goal = Moonwhale.within({ x: who.x + Math.sin(away) * w, y: who.y - 0.35, z: who.z + Math.cos(away) * w });
      const d = Math.hypot(goal.x - this.x, goal.y - this.y, goal.z - this.z);
      pace = this.mood === 'come' ? Math.min(M.coming, 0.16 + d * 0.22) : Math.min(0.3, d * 0.2);
      if (this.mood === 'come' && d < 1.7) this.feel('stay');
      // There it turns its side to them, so that one eye sees them.
      if (d < 3.4) heading = away + this.side * (Math.PI / 2 - 0.22) + Math.PI * 0;
    }
    const want = heading ?? Math.atan2(this.x - goal.x, this.z - goal.z), off = wrap(want - this.yaw);
    // Never into somebody, and slower in tight turns.
    const ahead = who ? this.ahead(who) : 0;
    pace *= (1 - 0.55 * Math.min(1, Math.abs(off) / 1.6)) * (1 - ahead);
    this.speed += (pace - this.speed) * (1 - Math.exp(-dt / 1.8));
    const most = M.turn * (this.mood === 'roam' ? 1 : 1.25), turning = clamp(off * 0.55, -most, most), had = this.bend * 9;
    const rate = had + (turning - had) * (1 - Math.exp(-dt / 1.3));
    this.bend = rate / 9;
    this.yaw = wrap(this.yaw + rate * dt);
    const flat = Math.hypot(goal.x - this.x, goal.z - this.z), up = clamp(Math.atan2(goal.y - this.y, Math.max(3, flat)), -0.3, 0.3) * (this.mood === 'stay' ? 0.35 : 1);
    this.pitch += clamp(up - this.pitch, -M.tilt * dt, M.tilt * dt);
    this.roll += (clamp(rate * 0.9, -0.2, 0.2) + (this.mood === 'stay' ? this.side * -0.13 : 0) - this.roll) * (1 - Math.exp(-dt / 2));

    const s = this.speed, drift = this.mood === 'roam' ? 0.06 : 0.55, k = 1 - Math.exp(-dt * drift);
    this.x += -Math.sin(this.yaw) * Math.cos(this.pitch) * s * dt; this.z += -Math.cos(this.yaw) * Math.cos(this.pitch) * s * dt;
    this.y += Math.sin(this.pitch) * s * dt + clamp((goal.y - this.y) * k, -0.3 * dt, 0.3 * dt);
    if (this.mood === 'stay') { const m = 0.25 * dt; this.x += clamp((goal.x - this.x) * k, -m, m); this.z += clamp((goal.z - this.z) * k, -m, m); }
    // Someone who swims at it moves it gently aside.
    if (who && gap < 9) for (const b of this.balls()) { const dx = this.x - who.x, dz = this.z - who.z, d = Math.hypot(b.x - who.x, b.y - who.y, b.z - who.z) - b.r - 0.7; if (d < 0) { const m = Math.min(0.5, -d) * 0.5 * dt, l = Math.hypot(dx, dz) || 1; this.x += (dx / l) * m; this.z += (dz / l) * m; } }
    Object.assign(this, Moonwhale.within(this, 1.04));

    this.live(dt, clamp(0.24 + s * 0.62 + Math.abs(rate) * 0.8, 0.24, 1));
  }

  /** Its songs. `heard`: there is somebody who could hear it. */
  private voice(dt: number, heard: boolean): void {
    const { song } = this;
    song.since += dt;
    if ((this.answer -= dt) <= 0) { this.answer = 1e9; this.sing(8.5, 'answer'); }
    else if (heard && (this.alone -= dt) <= 0 && song.since > song.lasts + 8 && this.answer > 1e8) this.sing(9.5, 'alone');
    song.light += ((song.since < song.lasts ? 1 : 0) - song.light) * (1 - Math.exp(-dt / 0.9));
  }

  /** Its tail and its eyes. */
  private live(dt: number, effort: number): void {
    this.effort += (effort - this.effort) * (1 - Math.exp(-dt / 1.6));
    this.beat = (this.beat + dt * (0.75 + 0.85 * this.effort)) % (TURN * 100);
    this.closes = Math.max(0, this.closes - dt);
    if ((this.lids -= dt) < -0.28) this.lids = 5 + 7 * Math.abs(Math.sin(this.time * 1.7));
    this.blink += ((this.lids < 0 || this.closes > 0 ? 1 : 0) - this.blink) * (1 - Math.exp(-dt / 0.09));
  }

  /** Lends it to a dream. The answer puts it back to where it was. */
  lend(): () => void {
    const { x, y, z, yaw, pitch, roll, speed, bend, effort, mood, size, answer, alone } = this, song = { ...this.song };
    this.answer = 1e9;
    this.alone = 18;
    return () => { Object.assign(this, { x, y, z, yaw, pitch, roll, speed, bend, effort, mood, size, answer, alone }); Object.assign(this.song, song); };
  }

  /** In a dream somebody else says where it is. `way`: where it leads, and how it bends for each metre. */
  carry(dt: number, at: Place, way: { dx: number; dy: number; dz: number; curve: number }): void {
    this.time += dt;
    this.voice(dt, true);
    const k = 1 - Math.exp(-dt / 0.9);
    this.x = at.x; this.y = at.y; this.z = at.z;
    this.yaw = Math.atan2(-way.dx, -way.dz);
    this.pitch = Math.asin(clamp(way.dy, -1, 1));
    this.bend += (clamp(way.curve, -0.06, 0.06) - this.bend) * k;
    this.roll += (clamp(way.curve * this.speed * 1.6, -0.25, 0.25) - this.roll) * k;
    this.live(dt, clamp(0.3 + this.speed * 0.3, 0.3, 1));
  }

  /** On which side of it somebody is: 1 left, -1 right. */
  private sideOf(who: Place): number {
    const dx = who.x - this.x, dz = who.z - this.z;
    return -Math.cos(this.yaw) * dx + Math.sin(this.yaw) * dz > 0 ? 1 : -1;
  }

  /** How much someone is in its way, 0..1. */
  private ahead(who: Place): number {
    const dx = who.x - this.x, dy = who.y - this.y, dz = who.z - this.z, on = -Math.sin(this.yaw) * dx - Math.cos(this.yaw) * dz, off = Math.hypot(-Math.cos(this.yaw) * dx + Math.sin(this.yaw) * dz, dy);
    return on > 0 ? clamp(1.35 - Math.hypot(Math.max(0, on - 3.6), off * 1.3) / 2.6, 0, 1) : 0;
  }
}
