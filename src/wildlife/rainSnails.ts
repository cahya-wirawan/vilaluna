// Snails that come out where the visitor walks while everything is wet. Nobody sees them come or go: they are only set down,
// and taken away again, behind one's back or far off.
import { CONFIG } from '../config.ts';
import { random } from '../world/noise.ts';
import type { Land } from '../world/land.ts';
import type { Visitor } from './calm.ts';
import { apart } from './easing.ts';
import type { Newcomers } from './newcomers.ts';
import type { Spot } from './paths.ts';
import { Range, type WaterLevel } from './range.ts';
import { lerp } from './sculpt.ts';
import { Snail } from './snails.ts';

const S = CONFIG.wildlife.snails, R = S.rain;

export class RainSnails {
  readonly all: Snail[] = [];
  private range: Range | null = null;
  private readonly trunks: { x: number; z: number; r: number }[] = [];
  private wait = 0;
  /** How often in a row no place was good enough. */
  private missed = 0;
  private readonly rnd = random(CONFIG.world.seed + 911);
  private readonly at: { land: Land; level: WaterLevel; obstacles: readonly { x: number; z: number; r: number }[] };
  private readonly life: Pick<Newcomers, 'welcome' | 'leave'>;

  constructor(at: RainSnails['at'], life: RainSnails['life']) { this.at = at; this.life = life; }

  /** A tree has been planted in the way, or is `gone` again. */
  block(trunk: { x: number; z: number; r: number }, gone: boolean): void {
    if (gone) { const i = this.trunks.indexOf(trunk); if (i >= 0) this.trunks.splice(i, 1); } else this.trunks.push(trunk);
    const ranges = new Set([this.range, ...this.all.map((s) => s.ground)]);
    for (const r of ranges) if (r && apart(r.home, trunk) < r.home.radius + trunk.r + 1) r.block(trunk, gone);
  }

  /** Can't be seen: it is behind them, or too small to tell from a leaf. */
  private unseen(p: Spot, by: Visitor): boolean {
    const dx = p.x - by.x, dz = p.z - by.z, away = Math.hypot(dx, dz);
    return away > R.hidden || (away > 2.5 && (dx * -Math.sin(by.yaw) + dz * -Math.cos(by.yaw)) / away < R.behind);
  }

  update(dt: number, visitor: Visitor, wet: number): void {
    if (!this.all.length && wet < R.from) return;
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.7 + this.rnd() * 0.6;
    const out = wet > R.from && visitor.level === 'land';
    const goes = this.all.find((s) => (!out || apart(s, visitor) > R.far + 4) && this.unseen(s, visitor));
    if (goes) { this.life.leave(goes); this.all.splice(this.all.indexOf(goes), 1); }
    if (!out || this.all.length >= Math.round(R.count * Math.min(1, wet * 1.4))) return;
    if (!this.range || apart(this.range.home, visitor) > R.far * 0.35) this.range = this.around(visitor);
    const { range } = this, { land } = this.at;
    // Where plants cover the ground everywhere, one that is not so open has to do.
    let best: Spot | null = null, most = 0.2 - this.missed * 0.12;
    for (let i = 0; i < 16; i++) {
      const a = this.rnd() * Math.PI * 2, r = lerp(R.near, R.far, this.rnd()), p = { x: visitor.x + Math.sin(a) * r, z: visitor.z + Math.cos(a) * r };
      if (!range.free(p.x, p.z) || !this.unseen(p, visitor) || Math.abs(land.height(p.x, p.z) - visitor.y) > 2.2) continue;
      // Open ground, some way from the others, and rather close.
      const s = 1 - land.fertility(p.x, p.z) * 1.6 - Math.max(0, 2.6 - Math.min(9, ...this.all.map((o) => apart(o, p)))) - r / R.far * 0.35 + this.rnd() * 0.3;
      if (s > most) { most = s; best = p; }
    }
    this.missed = best ? 0 : this.missed + 1;
    if (!best) return;
    const snail = new Snail(range, best, lerp(S.size[0], S.size[1], this.rnd() ** 1.4), this.rnd, null);
    this.all.push(snail);
    this.life.welcome(snail);
  }

  private around({ x, z }: Spot): Range {
    const home = { x, z, radius: R.far * 1.5 }, range = new Range(this.at.land, this.at.level, home, this.at.obstacles, S.needs);
    for (const t of this.trunks) if (apart(home, t) < home.radius + t.r + 1) range.block(t);
    return range;
  }
}
