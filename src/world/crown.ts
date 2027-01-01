// The crown of the great fan tree as people meet it: leaves that ring below their feet, and the parasol leaves on the landing, one of
// which carries them through the air. No browser code, so tools/test-crown.ts can run it.
import { CONFIG } from '../config.ts';
import { crownParasols, crownSteps, onCrown, stepBelow, type CrownStep } from './crownPlan.ts';
import type { PlantRow } from './plantField.ts';

const P = CONFIG.crown.parasols;
type Place = { x: number; y: number; z: number };
/** Draws the parasol leaves, see PlantField. */
export interface Bed { add(row: PlantRow, own: number): void; grow(row: PlantRow): void }

/** How a leaf stands. `grown`: 0 it has just been taken, 1 it is as large as ever. `rolled`: 1 it is rolled up like a bud, 0 it is open. `leaf`: how large it is for its stalk, 0 if that is bare. */
export interface Stand { grown: number; rolled: number; leaf: number }
/** `goal`: what it is on its way to. `pace`: how much it grows each second. */
export interface StandingParasol extends Place, Stand { size: number; goal: Stand; pace: number; row: PlantRow }

export class Crown {
  /** The foot of the tree. */
  readonly foot: Place;
  readonly parasols: StandingParasol[];
  /** The one that somebody may grow there from a seed. */
  readonly own = crownParasols.length - 1;
  /** Somebody steps onto another leaf of the way. */
  onStep: (step: CrownStep, at: Place, index: number) => void = () => {};
  private readonly bed: Bed;
  private under = -1;

  constructor(foot: Place, bed: Bed) {
    this.foot = { x: foot.x, y: foot.y, z: foot.z };
    this.bed = bed;
    this.parasols = crownParasols.map((p, i) => {
      const at = { x: foot.x + p.x, y: foot.y + p.y, z: foot.z + p.z }, row: PlantRow = { ...at, yaw: p.yaw, scale: p.size, stretch: 1, hue: 0.25 + 0.2 * i, sky: 1, lean: 0 };
      bed.add(row, (0.2 + i * 0.618) % 1);
      return { ...at, size: p.size, grown: 1, rolled: 0, leaf: 1, goal: { grown: 1, rolled: 0, leaf: 1 }, pace: 1 / P.regrows, row };
    });
  }

  /** How a leaf shall stand, and how much it grows each second on the way there. `now`: it stands like that at once. */
  stand(index: number, rolled: number, leaf = 1, pace = 1 / P.regrows, now = false): void {
    const p = this.parasols[index];
    p.goal.rolled = rolled; p.goal.leaf = leaf; p.pace = pace;
    if (now) { p.grown = 1; p.rolled = rolled; p.leaf = leaf; this.shape(p); }
  }

  /** The leaf of its own gets the colours that somebody has earned for it. */
  paint(on: boolean): void {
    const p = this.parasols[this.own], hue = (p.row.hue % 1) + (on ? 1 : 0);
    if (p.row.hue === hue) return;
    p.row.hue = hue;
    this.shape(p);
  }

  /** Somebody is on the way up, or on the landing. */
  holds(at: Place): boolean { return onCrown(this.foot, at); }

  /** How far up the way a place is, 0..1. */
  shareAt(at: Place): number { return Math.min(1, Math.max(0, (at.y - this.foot.y) / CONFIG.crown.top.y)); }

  /** Which parasol leaf a hand would reach, and how far away it is. `rolled`: it is still rolled up. */
  find(eye: Place, ahead: Place, solid: number): { index: number; far: number; rolled: boolean } | null {
    let best: { index: number; far: number; rolled: boolean } | null = null;
    this.parasols.forEach((p, index) => {
      if (p.grown < 0.7 || Math.hypot(p.x - eye.x, p.z - eye.z) > P.reach || Math.abs(p.y - eye.y) > 3) return;
      // Along its stalk, and at the leaf on top.
      for (let k = 0; k <= 8; k++) {
        const top = k === 8, dx = p.x - eye.x, dy = p.y + (top ? 2.45 : 0.3 + k * 0.28) * p.size - eye.y, dz = p.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
        if (along < 0.2 || along > P.reach + 0.6 || along > solid + 0.6) continue;
        const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
        if (off < (top ? 0.95 : 0.3) && (!best || along < best.far)) best = { index, far: along, rolled: p.rolled > 0.35 };
      }
    });
    return best;
  }

  /** Someone takes it along. Another one grows in its place. */
  take(index: number): void {
    const p = this.parasols[index];
    p.grown = 0; p.rolled = p.leaf = 1; p.pace = 1 / P.regrows;
    this.shape(p);
  }

  private shape(p: StandingParasol): void {
    const k = p.grown, up = 1 - (1 - k) ** 2.4, r = p.rolled;
    p.row.scale = p.size * (0.03 + 0.97 * up);
    p.row.stretch = p.leaf;
    p.row.sky = 1 - r * r * (3 - 2 * r);
    this.bed.grow(p.row);
  }

  /** `feet`: null while nobody walks up here. */
  update(dt: number, feet: Place | null): void {
    for (const p of this.parasols) {
      const { grown, rolled, leaf, goal } = p;
      p.grown = Math.min(goal.grown, grown + dt * p.pace);
      p.leaf = goal.leaf < leaf ? goal.leaf : Math.min(goal.leaf, leaf + dt * p.pace);
      // Small ones stay rolled up, whatever they are to become.
      const roll = p.grown < P.rolled || p.leaf < P.rolled ? 1 : goal.rolled;
      p.rolled = roll < rolled ? Math.max(roll, rolled - dt / P.unrolls) : Math.min(roll, rolled + dt / P.unrolls);
      if (p.grown !== grown || p.rolled !== rolled || p.leaf !== leaf) this.shape(p);
    }
    const on = feet ? stepBelow(this.foot, feet) : -1;
    if (on === this.under) return;
    this.under = on;
    if (on >= 0) { const s = crownSteps[on]; this.onStep(s, { x: this.foot.x + s.x, y: this.foot.y + s.y, z: this.foot.z + s.z }, on); }
  }
}
