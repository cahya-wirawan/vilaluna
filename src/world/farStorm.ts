// The storm far away: when light swells in its clouds, when its thunder arrives, and when the trees answer. Every light rises
// and falls as slowly as a breath, so nothing flashes. No graphics in here; tools/test-weather.ts runs it without a browser.
import { CONFIG } from '../config.ts';

const S = CONFIG.weather.storm, RAD = Math.PI / 180, SOUND = 340;
/** Lights in the clouds at the same time. */
export const GLOWS = 3;

export interface Glow {
  /** Direction, and half of its size in radians. */
  x: number; y: number; z: number; wide: number;
  age: number; swell: number; fade: number; strength: number;
  /** Some swell a second time while they fade: when, and how much. */
  again: number; more: number;
  /** Seconds until one can hear it, and whether that has happened. */
  thunder: number; heard: boolean;
}

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How bright a light is now, 0..1. */
export const glowOf = (g: Glow): number => {
  const fall = smooth(g.swell + g.fade, g.swell * 0.8, g.age), late = (g.age - g.again) / (g.swell * 0.75);
  return Math.min(1, smooth(0, g.swell, g.age) * fall + g.more * Math.exp(-late * late) * smooth(0, g.swell, g.age) * smooth(g.swell + g.fade, g.swell + g.fade * 0.8, g.age)) * g.strength;
};

export class FarStorm {
  readonly glows: Glow[] = [];
  /** All the light that comes from there now, and from which direction. */
  light = 0;
  readonly towards = { x: 0, y: 0.1, z: -1 };
  /** The thunder of one of them arrives. */
  onThunder: (from: Glow) => void = () => {};
  /** The forest has heard it. */
  onAnswer: (from: Glow) => void = () => {};
  private wait = 3;
  private count = 0;
  private readonly rnd: () => number;

  constructor(rnd: () => number = Math.random) {
    this.rnd = rnd;
  }

  private between([a, b]: readonly number[]): number { return a + (b - a) * this.rnd(); }

  /** `yaw`: where one looks. `inside`: where neither its light nor its thunder gets. */
  update(dt: number, amount: number, yaw: number, inside: boolean): void {
    const { glows } = this;
    for (const g of glows) {
      g.age += dt;
      if (g.heard || g.age < g.thunder) continue;
      g.heard = true;
      if (inside) continue;
      this.onThunder(g);
      if (++this.count % S.answer === 0) this.onAnswer(g);
    }
    for (let i = glows.length - 1; i >= 0; i--) if (glows[i].heard && glows[i].age > glows[i].swell + glows[i].fade) glows.splice(i, 1);
    if (amount > 0.4 && dt > 0 && (this.wait -= dt) < 0 && glows.length < GLOWS) { this.wait = this.between(S.every); this.begin(yaw, amount); }
    let light = 0, x = 0, y = 0, z = 0;
    for (const g of glows) { const v = glowOf(g); light += v; x += g.x * v; y += g.y * v; z += g.z * v; }
    this.light = light;
    const far = Math.hypot(x, y, z);
    if (far > 1e-4) { this.towards.x = x / far; this.towards.y = y / far; this.towards.z = z / far; }
  }

  private begin(yaw: number, amount: number): void {
    const { rnd } = this, side = rnd() < 0.8 ? (rnd() + rnd() - 1) * S.asideDeg * RAD : (rnd() - 0.5) * 2 * Math.PI, a = yaw + side, up = this.between(S.heightDeg) * RAD, swell = this.between(S.swell), fade = this.between(S.fade), twice = rnd() < 0.45;
    this.glows.push({
      x: -Math.sin(a) * Math.cos(up), y: Math.sin(up), z: -Math.cos(a) * Math.cos(up), wide: this.between(S.wideDeg) * RAD, age: 0, swell, fade,
      strength: amount * (0.6 + 0.4 * rnd()), again: swell + fade * 0.42, more: twice ? 0.5 : 0, thunder: (this.between(S.away) * 1000) / SOUND, heard: false,
    });
  }
}
