// What answers a hand or a hum in the world below the fen: bells that ring, anemones that close, lanterns, and the moonwhale.
import { Color, type Vector4 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { lightRings } from '../rendering/lightRings.ts';
import { worldTime } from '../rendering/worldTime.ts';
import type { Glints, Swimmer } from '../wildlife/glints.ts';
import type { Lanterns } from '../wildlife/lanterns.ts';
import type { Moonwhale } from '../wildlife/moonwhale.ts';
import { bellHeart, hueShare, nearestOn, type DeepPlan } from './deepPlan.ts';
import type { DeepPlants } from './deepPlants.ts';

type Place = { x: number; y: number; z: number };
type Ball = Place & { r: number };
/** What a hand can lie on down there. */
export interface DeepReach { kind: 'whale' | 'drifter' | 'waterbell' | 'anemone' | 'shelf' | 'weed' | 'sap' | 'sand'; at: Place; index: number }

const A = CONFIG.deep.answers;
const HUES = CONFIG.deep.hues.map((c) => new Color(c));
/** The colour of something by its own number, as the shaders have it. */
export const deepColour = (own: number): Color => { const [a, b, t] = hueShare(own); return HUES[a].clone().lerp(HUES[b], t); };

export class DeepAnswers {
  /** A bell rings: which one, and how strongly, 0..1. The first ones, up to `plan.voices`, know the notes of the songs. */
  onBell: (at: Place, bell: number, strength: number) => void = () => {};
  /** The hand has stirred up the ground. */
  onStir: (at: Place) => void = () => {};
  private readonly plan: DeepPlan;
  private readonly plants: DeepPlants;
  private readonly glints: Glints;
  private readonly lanterns: Lanterns;
  private readonly whale: Moonwhale;
  private readonly bells: Ball[];
  private readonly anemones: Ball[];
  private readonly shelves: Ball[];
  private readonly sap: Ball[];
  /** Until when each anemone stays shut, or wide open. */
  private readonly shut: Float64Array;
  private readonly wide: Float64Array;
  private readonly later: { after: number; run: () => void }[] = [];

  constructor(plan: DeepPlan, plants: DeepPlants, glints: Glints, lanterns: Lanterns, whale: Moonwhale) {
    this.plan = plan; this.plants = plants; this.glints = glints; this.lanterns = lanterns; this.whale = whale;
    this.bells = plan.bells.map((b) => ({ ...bellHeart(b), r: b[4] * 1.25 + 0.1 }));
    this.anemones = plan.anemones.map(([x, y, z, nx, ny, nz, h]) => ({ x: x + nx * h * 0.7, y: y + ny * h * 0.7, z: z + nz * h * 0.7, r: h * 0.85 }));
    this.shelves = plan.fans.map(([x, y, z, dx, dz, r]) => ({ x: x + dx * r * 0.5, y, z: z + dz * r * 0.5, r: r * 0.62 }));
    this.sap = plan.roots.flatMap((points) => points.map(([x, y, z, r]) => ({ x, y, z, r: r + 0.12 })));
    this.shut = new Float64Array(plan.anemones.length);
    this.wide = new Float64Array(plan.anemones.length);
  }

  /** What a hand would reach on a look along `ahead`. `solid`: metres to the rock. */
  find(eye: Place, ahead: Place, solid: number): DeepReach | null {
    const R = A.reach, on = (d: number): Place => ({ x: eye.x + ahead.x * d, y: eye.y + ahead.y * d, z: eye.z + ahead.z * d });
    const flank = this.flank(eye, ahead);
    if (flank !== null && flank < R.whale && flank < solid + 0.3) return { kind: 'whale', at: on(flank), index: 0 };
    const reach = Math.min(R.plant, solid + 0.35), look = (kind: DeepReach['kind'], list: readonly Ball[]): DeepReach | null => { const i = nearestOn(list, eye, ahead, reach); return i < 0 ? null : { kind, at: { x: list[i].x, y: list[i].y, z: list[i].z }, index: i }; };
    const drifter = nearestOn(this.lanterns.all.map((l) => ({ x: l.x, y: l.y - l.r * 0.3, z: l.z, r: l.r * 1.2 })), eye, ahead, reach);
    if (drifter >= 0) { const { x, y, z } = this.lanterns.all[drifter]; return { kind: 'drifter', at: { x, y, z }, index: drifter }; }
    const near = look('waterbell', this.bells) ?? look('anemone', this.anemones) ?? look('shelf', this.shelves) ?? look('sap', this.sap) ?? this.weed(eye, ahead, reach);
    return near ?? (solid < R.ground && ahead.y < -0.2 ? { kind: 'sand', at: on(solid), index: 0 } : null);
  }

  /** Metres to the skin of the moonwhale along a look. */
  private flank(eye: Place, ahead: Place): number | null {
    let best: number | null = null;
    for (const b of this.whale.balls()) {
      const dx = b.x - eye.x, dy = b.y - eye.y, dz = b.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z, off = dx * dx + dy * dy + dz * dz - along * along;
      if (along < 0 || off > b.r * b.r) continue;
      const d = Math.max(0.2, along - Math.sqrt(b.r * b.r - off));
      if (best === null || d < best) best = d;
    }
    return best;
  }

  /** A ribbon of weed that the look passes closely. */
  private weed(eye: Place, ahead: Place, reach: number): DeepReach | null {
    const flat = Math.hypot(ahead.x, ahead.z);
    if (flat < 0.2) return null;
    let best: DeepReach | null = null, least = 0.2;
    this.plan.weeds.forEach(([x, y, z, height], index) => {
      const dx = x - eye.x, dz = z - eye.z, along = (dx * ahead.x + dz * ahead.z) / flat, d = along / flat;
      if (along < 0.1 || d > reach) return;
      const off = Math.abs(dx * ahead.z - dz * ahead.x) / flat, up = eye.y + ahead.y * d;
      if (off < least && up > y && up < y + height) { least = off; best = { kind: 'weed', at: { x, y: up, z }, index }; }
    });
    return best;
  }

  /** `from`: the eyes of whoever does it. */
  touch({ kind, at, index }: DeepReach, from: Place): void {
    const ring = (reach: number, strength = 0.6) => lightRings.begin(at, this.colourOf({ kind, index }), reach, strength);
    switch (kind) {
      case 'whale': this.whale.touched(); ring(3.4); break;
      case 'drifter': this.lanterns.all[index].nudge(from); ring(4.5, 0.55); break;
      case 'waterbell': this.ring(index, 1); ring(index < this.plan.voices ? 6 : 2.6); break;
      case 'anemone': this.shut[index] = worldTime.value + A.shut; ring(1.6, 0.5); break;
      case 'shelf': ring(3.2); break;
      case 'weed': ring(2.4, 0.45); break;
      case 'sap': ring(7, 0.75); break;
      case 'sand': ring(2.6, 0.5); this.onStir(at);
    }
  }

  /** The colour of its light. */
  colourOf({ kind, index }: Pick<DeepReach, 'kind' | 'index'>): Color {
    const { plan } = this;
    switch (kind) {
      case 'whale': return new Color(CONFIG.deep.whale.light[0]);
      case 'drifter': return deepColour(this.lanterns.all[index].own * 3.9 + 0.1);
      case 'waterbell': return deepColour(plan.bells[index][6] * 2.7);
      case 'anemone': return deepColour(plan.anemones[index][7] * 4.1 + 0.35);
      case 'shelf': return deepColour(plan.fans[index][6] * 3.3);
      case 'weed': return deepColour(plan.weeds[index][6] * 0.5);
      case 'sap': return new Color('#ffb35c');
      case 'sand': return deepColour(0.12);
    }
  }

  private ring(bell: number, strength: number): void {
    if (bell < this.plan.voices) (this.plants.states[bell] as Vector4).set(worldTime.value, strength, 0, 0);
    this.onBell(this.bells[bell], bell, strength);
  }

  /** Someone hums down there. Water carries it far. `hushed`: they sing the song of the forest, and the bells keep quiet. */
  hum(from: Place, hushed = false): void {
    lightRings.begin(from, new Color(CONFIG.deep.hues[0]), A.hum.reach, hushed ? 0.35 : A.hum.strength);
    const after = (at: Place) => 0.2 + Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z) / CONFIG.rings.speed;
    this.anemones.forEach((a, i) => { const t = after(a); if (t < A.hum.reach / CONFIG.rings.speed) this.later.push({ after: t, run: () => { this.shut[i] = 0; this.wide[i] = worldTime.value + A.wide; } }); });
    this.glints.hear(from);
    this.lanterns.hear(from);
    if (hushed) return;
    // Those that are nearest answer first, one after the other.
    this.bells.slice(0, this.plan.voices).map((b, i) => ({ i, t: after(b) })).filter(({ t }) => t < A.hum.reach / CONFIG.rings.speed).sort((a, b) => a.t - b.t)
      .forEach(({ i, t }, n) => this.later.push({ after: t + n * A.apart, run: () => this.ring(i, 0.75 - n * 0.05) }));
    this.whale.hear(from);
  }

  /** `who`: someone in the water, or null. */
  update(dt: number, who: Swimmer | null): void {
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].after -= dt) <= 0) this.later.splice(i, 1)[0].run();
    const { open } = this.plants, now = worldTime.value;
    this.anemones.forEach((a, i) => {
      // They notice when someone rushes past.
      if (who && who.speed > 0.6 && Math.abs(who.x - a.x) < 1 && Math.hypot(who.x - a.x, who.y - a.y, who.z - a.z) < 1) this.shut[i] = Math.max(this.shut[i], now + 2.4);
      const goal = now < this.shut[i] ? 0.04 : now < this.wide[i] ? 1 : A.open;
      open[i] += (goal - open[i]) * (1 - Math.exp(-dt / (goal < open[i] && goal < 0.5 ? 0.16 : 1.5)));
    });
    this.plants.move();
  }
}
