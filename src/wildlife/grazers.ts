// The grazers together: where they live, the calls that pass between them, and the young one.
import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { Grazer } from './grazer.ts';
import type { Paths } from './paths.ts';
import { YoungGrazer } from './youngGrazer.ts';

const G = CONFIG.wildlife.grazers;

export class Herd {
  /** The two grown ones, the bold one first. */
  readonly all: [Grazer, Grazer];
  /** Child of the bold one. */
  readonly young: YoungGrazer | null = null;
  private readonly rnd = random(CONFIG.world.seed + 17);
  /** The middle of the ground they like best at the moment. */
  private readonly home = { x: G.home.x, z: G.home.z };
  private next = G.humEvery[0] * 0.5;
  /** Who still has to answer, and when. */
  private answer: { from: Grazer; after: number } | null = null;

  /** `everywhere`: ways for someone small, all over the land. Without them there is no young one. */
  constructor(land: Land, paths: Paths, everywhere?: Paths) {
    this.all = G.start.map((s, i) => {
      const at = paths.nearest(s, G.home, 14) ?? s;
      return new Grazer(land, paths, { ...at, yaw: (s.yawDeg * Math.PI) / 180 }, G.size[i], i === 0, this.rnd);
    }) as [Grazer, Grazer];
    if (!everywhere) return;
    const m = this.all[0], at = everywhere.nearest({ x: m.x + 2.4, z: m.z + 1.6 }, m, 8) ?? m;
    this.young = new YoungGrazer(land, everywhere, { x: at.x, z: at.z, yaw: m.walker.yaw }, random(CONFIG.world.seed + 23));
  }

  /** All of them, the young one last. */
  get everyone(): readonly Grazer[] {
    return this.young ? [...this.all, this.young] : this.all;
  }

  /** `friend`: the player as the young one sees them, who also knows when they are up on the bridge. */
  update(dt: number, visitor: Visitor, friend = visitor): void {
    const [a, b] = this.all;
    const drift = 1 - Math.exp(-dt / G.home.driftSeconds);
    this.home.x += (visitor.x - this.home.x) * drift;
    this.home.z += (visitor.z - this.home.z) * drift;
    a.update(dt, visitor, b, this.home, this.young);
    b.update(dt, visitor, a, this.home, this.young);
    this.young?.live(dt, friend, a, this.all);
    this.next -= dt;
    if (this.answer) {
      this.answer.after -= dt;
      if (this.answer.after > 0) return;
      if (this.answer.from.atEase) this.answer.from.hum(true);
      else if (this.answer.after > -4) return; // still busy: wait a moment, then let it go
      this.answer = null;
      return;
    }
    if (this.next > 0) return;
    this.call(this.rnd() < 0.5 ? a : b);
  }

  /** The grown one that is closest to the player, and free to sing. Or any, if nobody is. */
  singer(visitor: Visitor): Grazer {
    const far = (g: Grazer) => Math.hypot(g.x - visitor.x, g.z - visitor.z) + (g.atEase ? 0 : 100), [a, b] = this.all;
    return far(a) <= far(b) ? a : b;
  }

  /** Someone sings the song of the forest for so many seconds. `together`: and the others with them. Nobody calls in between. */
  recite(who: Grazer, seconds: number, together: boolean): void {
    who.hum(false, seconds, true);
    if (together) {
      for (const g of this.all) if (g !== who && g.atEase) g.hum(false, seconds, true);
      this.young?.join(seconds);
    }
    this.answer = null;
    this.next = Math.max(this.next, seconds + 40);
  }

  /** The player hums. Whoever is near enough, and not busy, hums back. `hushed`: they sing something that everybody listens to. */
  hear(visitor: Visitor, friend = visitor, hushed = false): void {
    this.young?.hear(friend, hushed);
    if (hushed) return;
    const near = this.all.filter((g) => g.atEase && Math.hypot(g.x - visitor.x, g.z - visitor.z) < G.hears).sort((a, b) => Math.hypot(a.x - visitor.x, a.z - visitor.z) - Math.hypot(b.x - visitor.x, b.z - visitor.z));
    if (!near.length || this.answer) return;
    this.answer = { from: near[0], after: 2.2 + this.rnd() * 1.4 };
    this.next = Math.max(this.next, 18);
  }

  /** Somebody sits where one of them used to sleep. Wherever they are now, they call, and the other one answers. */
  remember(): void {
    if (!this.answer) this.next = Math.min(this.next, 3);
  }

  /** The player puts out a hand. Someone welcome is answered with a hum, and the other one joins in. */
  touch(who: Grazer, visitor: Visitor): boolean {
    if (who === this.young) return this.young.touched(visitor);
    const other = who === this.all[0] ? this.all[1] : this.all[0];
    if (!who.touched(visitor, other)) return false;
    this.answer = { from: other, after: 6.5 + this.rnd() };
    this.next = Math.max(this.next, 20);
    return true;
  }

  /** One of them hums, and the other will answer. */
  call(who: Grazer): boolean {
    if (!who.atEase) { this.next = 3; return false; }
    const seconds = 5 + this.rnd() * 2, [from, to] = G.humEvery;
    who.hum(false, seconds);
    this.answer = { from: who === this.all[0] ? this.all[1] : this.all[0], after: seconds + 1.9 + this.rnd() * 1.2 };
    this.next = from + this.rnd() * (to - from);
    return true;
  }
}
