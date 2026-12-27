// The crown of the great fan tree as people meet it: leaves that ring below their feet, and the parasol leaves on the landing, one of
// which carries them through the air. No browser code, so tools/test-crown.ts can run it.
import { CONFIG } from '../config.ts';
import { crownParasols, crownSteps, onCrown, stepBelow, type CrownStep } from './crownPlan.ts';
import type { PlantRow } from './plantField.ts';

const P = CONFIG.crown.parasols;
type Place = { x: number; y: number; z: number };
/** Draws the parasol leaves, see PlantField. */
export interface Bed { add(row: PlantRow, own: number): void; grow(row: PlantRow): void }

/** `grown`: 0 it has just been taken, 1 it is as large as ever. */
export interface StandingParasol extends Place { size: number; grown: number; row: PlantRow }

export class Crown {
  /** The foot of the tree. */
  readonly foot: Place;
  readonly parasols: StandingParasol[];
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
      return { ...at, size: p.size, grown: 1, row };
    });
  }

  /** Somebody is on the way up, or on the landing. */
  holds(at: Place): boolean { return onCrown(this.foot, at); }

  /** How far up the way a place is, 0..1. */
  shareAt(at: Place): number { return Math.min(1, Math.max(0, (at.y - this.foot.y) / CONFIG.crown.top.y)); }

  /** Which parasol leaf a hand would reach, and how far away it is. */
  find(eye: Place, ahead: Place, solid: number): { index: number; far: number } | null {
    let best: { index: number; far: number } | null = null;
    this.parasols.forEach((p, index) => {
      if (p.grown < 0.7 || Math.hypot(p.x - eye.x, p.z - eye.z) > P.reach || Math.abs(p.y - eye.y) > 3) return;
      // Along its stalk, and at the leaf on top.
      for (let k = 0; k <= 8; k++) {
        const top = k === 8, dx = p.x - eye.x, dy = p.y + (top ? 2.45 : 0.3 + k * 0.28) * p.size - eye.y, dz = p.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
        if (along < 0.2 || along > P.reach + 0.6 || along > solid + 0.6) continue;
        const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
        if (off < (top ? 0.95 : 0.3) && (!best || along < best.far)) best = { index, far: along };
      }
    });
    return best;
  }

  /** Someone takes it along. Another one grows in its place. */
  take(index: number): void {
    this.parasols[index].grown = 0;
    this.shape(this.parasols[index]);
  }

  private shape(p: StandingParasol): void {
    const k = p.grown, up = 1 - (1 - k) ** 2.4;
    p.row.scale = p.size * (0.03 + 0.97 * up);
    this.bed.grow(p.row);
  }

  /** `feet`: null while nobody walks up here. */
  update(dt: number, feet: Place | null): void {
    for (const p of this.parasols) if (p.grown < 1) { p.grown = Math.min(1, p.grown + dt / P.regrows); this.shape(p); }
    const on = feet ? stepBelow(this.foot, feet) : -1;
    if (on === this.under) return;
    this.under = on;
    if (on >= 0) { const s = crownSteps[on]; this.onStep(s, { x: this.foot.x + s.x, y: this.foot.y + s.y, z: this.foot.z + s.z }, on); }
  }
}
