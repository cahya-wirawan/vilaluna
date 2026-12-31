// Ripple lilies float in the quiet corners of the lake, where no way leads. They sleep with closed petals until a wave comes by: from
// the wandering leaf, from a hand on the water, or from a voice. No browser code, so tools/test-boat.ts can run it.
import { CONFIG } from '../config.ts';
import { random } from './noise.ts';

const L = CONFIG.boat.lilies, WATER = CONFIG.world.fen.water, S = CONFIG.boat.size;
type Spot = { x: number; z: number };

export interface Lily extends Spot {
  size: number;
  yaw: number;
  /** Which group it belongs to, and which of the group it is. */
  group: number;
  index: number;
  /** How far its petals are open, and are meant to be, 0..1. */
  open: number;
  goal: number;
  /** Seconds that it stays awake, and until the wave that wakes it has arrived (below 0: none is on its way). */
  left: number;
  after: number;
  /** How far the leaf has pushed it aside, in metres. */
  dx: number;
  dz: number;
}
export interface LilyGroup extends Spot { name: string; index: number; all: Lily[]; known: boolean }

const isAwake = (l: Lily): boolean => l.left > 0;

export class RippleLilies {
  readonly groups: readonly LilyGroup[];
  readonly all: readonly Lily[];
  /** One opens. `step`: how many of its group are open by now, less one. */
  onOpen: (lily: Lily, step: number, group: LilyGroup) => void = () => {};
  /** All of a group are open at once, for the first time. */
  onFound: (group: LilyGroup) => void = () => {};
  /** The same once more. */
  onAgain: (group: LilyGroup) => void = () => {};
  private readonly full = new Set<LilyGroup>();

  /** `room`: metres from a place on the water to the nearest shore. */
  constructor(room: (x: number, z: number) => number) {
    const rnd = random(CONFIG.world.seed + 131);
    this.groups = L.groups.map(({ name, x, z, count, wide }, index) => {
      const all: Lily[] = [];
      for (let tries = 0; all.length < count && tries < 900; tries++) {
        const a = rnd() * Math.PI * 2, r = wide * Math.sqrt(0.06 + 0.94 * rnd()), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, size = L.size[0] + (L.size[1] - L.size[0]) * rnd();
        // They grow in a loose cluster, not in a ring, and each of them has room for its petals.
        if (room(px, pz) < size * 0.8 || all.some((l) => Math.hypot(l.x - px, l.z - pz) < (l.size + size) * (tries < 500 ? 1.25 : 1.02))) continue;
        all.push({ x: px, z: pz, size, yaw: rnd() * Math.PI * 2, group: index, index: all.length, open: L.asleep, goal: L.asleep, left: 0, after: -1, dx: 0, dz: 0 });
      }
      return { name, x, z, index, all, known: false };
    });
    this.all = this.groups.flatMap((g) => g.all);
  }

  get known(): string[] { return this.groups.filter((g) => g.known).map((g) => g.name); }
  get whole(): boolean { return this.groups.every((g) => g.known); }
  /** Those that nobody has seen open yet. */
  get asleep(): LilyGroup[] { return this.groups.filter((g) => !g.known); }

  /** What an earlier visit has found, and nothing else. */
  restore(names: unknown): void {
    const list = Array.isArray(names) ? names : [];
    this.full.clear();
    for (const g of this.groups) {
      g.known = list.includes(g.name);
      for (const l of g.all) Object.assign(l, { left: 0, after: -1, dx: 0, dz: 0, open: L.asleep, goal: L.asleep });
    }
  }

  /** A wave spreads from a place and wakes what it reaches. Returns how many. */
  wave(at: Spot, reach: number): number {
    let count = 0;
    for (const l of this.all) {
      const d = Math.hypot(l.x - at.x, l.z - at.z);
      if (d > reach) continue;
      count++;
      if (isAwake(l)) l.left = Math.max(l.left, L.stays * 0.75);
      else if (l.after < 0) l.after = d * L.travels;
    }
    return count;
  }

  /** Somebody hums. Those within reach open one after the other, the nearest first. */
  hum(at: Spot): number {
    const near = this.all.map((l) => ({ l, d: Math.hypot(l.x - at.x, l.z - at.z) })).filter(({ d }) => d < L.hum).sort((a, b) => a.d - b.d);
    near.forEach(({ l }, i) => { if (isAwake(l)) l.left = L.stays; else if (l.after < 0) l.after = 0.3 + i * L.apart; });
    return near.length;
  }

  /** The lily that somebody looks at, if it is within reach. */
  find(eye: { x: number; y: number; z: number }, ahead: { x: number; y: number; z: number }, reach: number): { lily: Lily; far: number } | null {
    let best: { lily: Lily; far: number } | null = null, least = 1;
    for (const lily of this.all) {
      const dx = lily.x + lily.dx - eye.x, dz = lily.z + lily.dz - eye.z;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const dy = WATER + 0.12 - eye.y, far = dx * ahead.x + dy * ahead.y + dz * ahead.z;
      if (far < 0.2 || far > reach) continue;
      const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - far * far)) / (lily.size * 0.95);
      if (off < least) { least = off; best = { lily, far }; }
    }
    return best;
  }

  /** `boat`: the leaf that carries somebody or comes to them. */
  update(dt: number, night: number, boat: { x: number; z: number; yaw: number; pace: number } | null): void {
    if (boat && Math.abs(boat.pace) > L.least) this.wave(boat, L.wave);
    const ease = 1 - Math.exp(-dt / (L.opens * 0.45)), slow = 1 - Math.exp(-dt / 3.2);
    for (const l of this.all) {
      const g = this.groups[l.group];
      if (l.after >= 0 && (l.after -= dt) < 0) {
        l.after = -1;
        l.left = L.stays;
        this.onOpen(l, g.all.filter(isAwake).length - 1, g);
        if (g.all.every(isAwake) && !this.full.has(g)) {
          this.full.add(g);
          const first = !g.known;
          g.known = true;
          if (first) this.onFound(g); else this.onAgain(g);
        }
      } else if (l.left > 0 && (l.left -= dt) <= 0) this.full.delete(g);
      l.goal = isAwake(l) ? 1 : g.known ? L.day + (L.night - L.day) * night : L.asleep;
      l.open += (l.goal - l.open) * (l.goal > l.open && isAwake(l) ? ease : slow);
      this.push(l, dt, boat);
    }
  }

  /** The leaf pushes aside what floats in its way. */
  private push(l: Lily, dt: number, boat: { x: number; z: number; yaw: number } | null): void {
    let tx = 0, tz = 0;
    if (boat) {
      const x = l.x - boat.x, z = l.z - boat.z;
      if (Math.abs(x) < 3 && Math.abs(z) < 3) {
        const sin = Math.sin(boat.yaw), cos = Math.cos(boat.yaw), on = -x * sin - z * cos, side = x * cos - z * sin, a = on / ((on > 0 ? S.ahead : S.behind) + l.size), b = side / (S.half + l.size), d = Math.hypot(a, b);
        if (d < 1) {
          // Out to the side on which it lies already.
          const goal = Math.sqrt(1 - a * a) * (S.half + l.size) * (side < 0 ? -1 : 1) - side;
          tx = cos * goal; tz = -sin * goal;
        }
      }
    }
    const k = 1 - Math.exp(-dt / (tx || tz ? 0.22 : 1.9));
    l.dx += (tx - l.dx) * k;
    l.dz += (tz - l.dz) * k;
  }
}
