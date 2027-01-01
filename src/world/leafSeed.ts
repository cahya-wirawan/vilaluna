// The seed of a parasol leaf, and the leaf that somebody grows from it. The leaves at the top of the great fan tree are rolled up, and one
// stalk between them is bare: the wind has carried its seed out to the heath. Whoever brings it back, sets it on the stalk, hums to it
// and gives it a night, finds a leaf of their own in the morning. The others open with it.
// No browser code, so tools/test-leaf.ts can run it.
import { CONFIG } from '../config.ts';
import type { Visitor } from '../wildlife/calm.ts';
import type { Bed, Crown } from './crown.ts';
import { crownParasols, parasolTip } from './crownPlan.ts';
import type { PlantRow } from './plantField.ts';

const O = CONFIG.ownLeaf, T = CONFIG.crown.top;
type Place = { x: number; y: number; z: number };

/** `lost`: it lies on the heath. `along`: it floats beside somebody. `sown`: a small bud on its stalk. `woken`: somebody has hummed to it, and it waits for the morning. `open`: the leaf is there. */
export const SPROUT_STAGES = ['lost', 'along', 'sown', 'woken', 'open'] as const;
export type SproutStage = (typeof SPROUT_STAGES)[number];
/** What is kept of it. `spot`: where on the heath it lies. `shied`: how often it has fled. `night`: it has had its night. `waited`: seconds since somebody hummed to it. `seen`: somebody has seen the bare stalk. */
export interface KeptSprout { stage: SproutStage; spot: number; shied: number; night: boolean; waited: number; seen: boolean }
export const newSprout = (): KeptSprout => ({ stage: 'lost', spot: 0, shied: 0, night: false, waited: 0, seen: false });

const whole = (v: unknown, most: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, Math.floor(v))) : 0);
/** Reads what was kept. Nothing in it is trusted. */
export const recallSprout = (v: unknown): KeptSprout => {
  const k = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>, stage = SPROUT_STAGES.find((s) => s === k.stage) ?? 'lost';
  return { stage, spot: whole(k.spot, O.at.length - 1), shied: whole(k.shied, O.shy.times), night: k.night === true, waited: whole(k.waited, O.patience), seen: k.seen === true };
};

/** What a hand would reach: the seed itself, the bare stalk, the same with the seed above it, or the young leaf on it. */
export type SproutPart = 'seed' | 'bare' | 'graft' | 'shoot';
/** `hidden`: nobody can see it now, since they dive, dream or ride. `wide`: how far the view reaches to the side, in metres at a distance of one. */
export interface SproutTime { hour: number; hidden: boolean; wide: number }

const ease = (t: number) => t * t * (3 - 2 * t);
const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class LeafSeed {
  state: KeptSprout = newSprout();
  /** Where the seed is now. */
  readonly at: Place = { x: 0, y: 0, z: 0 };
  /** The top of the bare stalk, and its foot. */
  readonly tip: Place;
  readonly foot: Place;
  /** The light in it: 0 as always, 1 it has just answered. */
  flare = 0;
  /** It is on its way through the air, to another spot or to somebody's hand. */
  get flies(): boolean { return this.way !== null; }
  /** It answers a hum from far away. `near`: how close it is, 0..1. */
  onAnswer: (at: Place, near: number) => void = () => {};
  /** It flees from somebody who runs at it. */
  onShy: (at: Place, times: number) => void = () => {};
  /** Somebody has it now. `called`: it came by itself. */
  onTake: (at: Place, called: boolean) => void = () => {};
  /** Somebody stands on the landing for the first time, before the bare stalk. */
  onEmpty: (at: Place) => void = () => {};
  /** It shows itself to somebody who looks out from the landing. `times`: how often it has done that. */
  onShine: (at: Place, times: number) => void = () => {};
  /** It hangs above the bare stalk. */
  onOver: (at: Place) => void = () => {};
  onSow: (at: Place) => void = () => {};
  /** Somebody has hummed to the shoot, and it grows. */
  onWake: (at: Place) => void = () => {};
  /** A leaf opens. `index`: which one on the landing. The own one is the first. */
  onOpen: (at: Place, index: number) => void = () => {};

  private readonly crown: Crown;
  private readonly bed: Bed;
  private readonly height: (x: number, z: number) => number;
  private readonly row: PlantRow = { x: 0, y: -999, z: 0, yaw: 0, scale: 0.0004, stretch: 1, hue: 0.3, sky: 1, lean: 0 };
  private way: { from: Place; t: number; seconds: number; hand: boolean } | null = null;
  /** Seconds since it has come back to what was kept. */
  private clock = 0;
  private shown = 0;
  private stays = 0;
  private shone = 0;
  private over = false;
  /** Seconds since the first leaf began to open, or null. */
  private opening: number | null = null;
  private readonly rest: Place = { x: 0, y: 0, z: 0 };

  /** `height`: of the land at a place. */
  constructor(crown: Crown, bed: Bed, height: (x: number, z: number) => number) {
    this.crown = crown; this.bed = bed; this.height = height;
    const p = crown.parasols[crown.own], top = parasolTip(crownParasols[crown.own]);
    this.foot = { x: p.x, y: p.y, z: p.z };
    this.tip = { x: crown.foot.x + top.x, y: crown.foot.y + top.y, z: crown.foot.z + top.z };
    bed.add(this.row, 0.71);
    this.restore(newSprout(), true);
  }

  get stage(): SproutStage { return this.state.stage; }
  /** The leaves at the top are open, and anybody may take one. */
  get open(): boolean { return this.state.stage === 'open'; }

  /** Puts everything back to what was kept. `own`: somebody has a leaf already, so all of them are open. `away`: seconds since then. */
  restore(kept: KeptSprout, own: boolean, away = 0): void {
    const s = this.state = { ...kept };
    if (own) s.stage = 'open';
    if (s.stage === 'woken') s.waited = Math.min(O.patience, s.waited + Math.max(0, away));
    this.way = null; this.opening = null; this.flare = 0; this.stays = 0; this.shone = 0; this.over = false; this.clock = 0; this.shown = s.stage === 'lost' ? 1 : 0;
    if (s.stage === 'lost') this.lie(this.at, s.spot);
    this.settle(true);
    this.draw();
  }

  /** How the leaves at the top stand in this stage. */
  private settle(now: boolean): void {
    const { crown } = this, { stage } = this.state, open = stage === 'open';
    crown.parasols.forEach((_, i) => { if (i !== crown.own) crown.stand(i, open ? 0 : 1, 1, undefined, now); });
    crown.stand(crown.own, open ? 0 : 1, open ? 1 : stage === 'woken' ? O.full : stage === 'sown' ? O.shoot : 0, open ? undefined : stage === 'woken' ? O.grows : O.rises, now);
    if (now) crown.paint(open);
  }

  /** Where it hangs over a spot on the heath. */
  private lie(out: Place, spot: number): Place {
    const p = O.at[spot];
    out.x = p.x; out.z = p.z; out.y = this.height(p.x, p.z) + O.high;
    return out;
  }

  /** Somebody is on the landing, on their feet. */
  private landed(v: Visitor): boolean { const { foot } = this.crown; return v.level === 'aloft' && !v.flies && Math.hypot(v.x - foot.x - T.x, v.z - foot.z - T.z) < T.radius + 0.4 && Math.abs(v.y - foot.y - T.y) < 1.5; }

  /** What a hand would reach, and how far away it is. */
  find(eye: Place, ahead: Place, solid: number): { part: SproutPart; far: number } | null {
    const { stage } = this.state;
    if (this.way || stage === 'open') return null;
    const near = (p: Place, up: number, close: number, reach: number): number | null => {
      const dx = p.x - eye.x, dy = p.y + up - eye.y, dz = p.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
      if (along < 0.1 || along > reach || along > solid + 0.5) return null;
      return Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along)) < close ? along : null;
    };
    let stalk: number | null = null;
    for (let k = 0; k <= 9; k++) { const t = k / 8, d = near({ x: this.foot.x + (this.tip.x - this.foot.x) * t, y: this.foot.y + (this.tip.y - this.foot.y) * t, z: this.foot.z + (this.tip.z - this.foot.z) * t }, 0, k > 6 ? 0.5 : 0.3, O.reach + 0.4); if (d !== null && (stalk === null || d < stalk)) stalk = d; }
    if (stage === 'lost') { const d = near(this.at, 0.15, O.close, O.reach + 0.5); return d !== null ? { part: 'seed', far: d } : stalk !== null ? { part: 'bare', far: stalk } : null; }
    // Along the stalk, and at what is on it or above it.
    const part = stage === 'along' ? 'graft' : 'shoot';
    return stalk === null ? null : { part, far: stalk };
  }

  /** Somebody takes it along. */
  take(called = false): void {
    if (this.state.stage !== 'lost') return;
    this.state.stage = 'along';
    this.way = null;
    this.flare = 1;
    this.onTake({ ...this.at }, called);
  }

  /** It settles on the bare stalk, and rolls up. */
  sow(): boolean {
    if (this.state.stage !== 'along') return false;
    this.state.stage = 'sown';
    this.way = null;
    this.flare = 1;
    this.settle(false);
    this.onSow({ ...this.tip });
    return true;
  }

  /** Somebody hums. True if it was heard. */
  hum(visitor: Visitor): boolean {
    const s = this.state, here = { x: visitor.x, y: visitor.y, z: visitor.z };
    if (s.stage === 'lost') {
      const d = far(this.at, here);
      if (this.way) return false;
      if (d < O.hears) { this.fly(true); return true; }
      // From far away it only answers those who know that it is missing, or who are on the heath already.
      if (d > O.answers || (!s.seen && d > 45)) return false;
      this.flare = 1;
      this.onAnswer({ ...this.at }, 1 - d / O.answers);
      return true;
    }
    if (s.stage === 'along') { this.flare = Math.max(this.flare, 0.7); return false; }
    if (s.stage === 'open' || far(this.foot, here) > O.hums) return false;
    this.flare = 1;
    if (s.stage === 'woken') { this.onAnswer({ ...this.tip }, 1); return true; }
    s.stage = 'woken'; s.waited = 0; s.night = false;
    this.settle(false);
    this.onWake({ ...this.tip });
    return true;
  }

  /** It flies to another spot, or to whoever calls it. */
  private fly(hand: boolean): void { this.way = { from: { ...this.at }, t: 0, seconds: hand ? 1.7 : O.shy.seconds, hand }; this.flare = 1; }

  /** Where it floats beside somebody. */
  private beside(v: Visitor, wide: number, out: Place): Place {
    const [right, up, ahead] = O.along.hold, side = Math.sign(right) * Math.min(Math.abs(right), ahead * wide * O.along.edge), s = Math.sin(v.yaw), c = Math.cos(v.yaw);
    // Its leaf is what one should see, not the end of its stalk.
    out.x = v.x + side * c - ahead * s; out.y = v.y + v.eye + up - 0.3; out.z = v.z - side * s - ahead * c;
    return out;
  }

  update(dt: number, visitor: Visitor, time: SproutTime): void {
    const s = this.state;
    this.clock += dt;
    this.flare = Math.max(0, this.flare - dt / O.flares);
    const landed = this.landed(visitor);
    if (landed && !s.seen && s.stage !== 'open') { s.seen = true; if (s.stage === 'lost') this.onEmpty({ ...this.tip }); }
    if (s.stage === 'lost') this.lies(dt, visitor, time, landed);
    else if (s.stage === 'along') this.floats(dt, visitor, time, landed);
    else if (s.stage === 'woken') {
      const { hour } = time;
      s.waited = Math.min(O.patience, s.waited + dt);
      if (hour > O.dark[0] || hour < O.dark[1]) s.night = true;
      // Whoever has just come back has to look around first.
      if (this.clock > O.lets && ((s.night && hour > O.opens[0] && hour < O.opens[1]) || s.waited >= O.patience)) this.unfold();
    }
    if (this.opening !== null) this.follow(dt);
    const shown = (s.stage === 'lost' || s.stage === 'along') && !(s.stage === 'along' && time.hidden) ? 1 : 0;
    this.shown += Math.max(-dt / 0.7, Math.min(dt / 0.7, shown - this.shown));
    // It sinks down onto its stalk.
    if (s.stage === 'sown' && this.shown > 0) { const k = 1 - Math.exp(-dt / 0.25), { at, tip } = this; at.x += (tip.x - at.x) * k; at.y += (tip.y - 0.3 - at.y) * k; at.z += (tip.z - at.z) * k; }
    this.draw();
  }

  private lies(dt: number, v: Visitor, time: SproutTime, landed: boolean): void {
    const s = this.state, { way, at } = this;
    if (way) {
      way.t = Math.min(1, way.t + dt / way.seconds);
      const to = way.hand ? this.beside(v, time.wide, this.rest) : this.lie(this.rest, s.spot), k = ease(way.t), up = Math.sin(way.t * Math.PI) * (way.hand ? 0.5 : O.shy.high);
      at.x = way.from.x + (to.x - way.from.x) * k; at.y = way.from.y + (to.y - way.from.y) * k + up; at.z = way.from.z + (to.z - way.from.z) * k;
      // Nowhere below the ground on the way.
      at.y = Math.max(at.y, this.height(at.x, at.z) + O.high * 0.6);
      if (way.t < 1) return;
      const { hand } = way;
      this.way = null;
      if (hand) this.take(true);
      return;
    }
    if (v.level === 'land' && s.shied < O.shy.times && v.speed > O.shy.speed && Math.hypot(v.x - at.x, v.z - at.z) < O.shy.within) {
      // To the spot that is furthest from where they come from, though not to the one it has just left.
      const away = O.at.map((p, i) => (i === s.spot ? -1 : Math.hypot(p.x - v.x, p.z - v.z))), from = { ...at };
      s.spot = away.indexOf(Math.max(...away)); s.shied++;
      this.fly(false);
      this.onShy(from, s.shied);
      return;
    }
    if (!landed) { this.stays = 0; return; }
    this.stays += dt;
    if (this.stays < (this.shone ? O.hint.again : O.hint.after)) return;
    this.stays = 0; this.shone++; this.flare = 1;
    this.onShine({ ...at }, this.shone);
  }

  private floats(dt: number, v: Visitor, time: SproutTime, landed: boolean): void {
    const { at, tip } = this, there = landed && Math.hypot(v.x - tip.x, v.z - tip.z) < O.shows, to = there ? Object.assign(this.rest, { x: tip.x, y: tip.y + O.over, z: tip.z }) : this.beside(v, time.wide, this.rest);
    // It pulls upward all the time, as if it wanted to go somewhere.
    to.y += O.along.pull * (0.6 + 0.4 * Math.sin(this.clock * 1.9)) * Math.max(0, Math.sin(this.clock * 0.43)) * 2;
    if (far(at, to) > 14) Object.assign(at, to);
    const k = 1 - Math.exp(-dt / (there ? 0.7 : O.along.late));
    at.x += (to.x - at.x) * k; at.y += (to.y - at.y) * k; at.z += (to.z - at.z) * k;
    if (!there) { this.over = false; return; }
    if (!this.over && far(at, to) < 0.25) { this.over = true; this.flare = 1; this.onOver({ ...tip }); }
  }

  /** The morning has come. */
  private unfold(): void {
    this.state.stage = 'open';
    this.opening = 0;
    this.flare = 1;
    const { crown } = this;
    crown.paint(true);
    // Whoever turns the time ahead may have a small bud yet. It makes up for that now.
    crown.stand(crown.own, 0, 1, 0.22);
    this.onOpen({ ...this.tip }, crown.own);
  }

  /** The others open one after the other. */
  private follow(dt: number): void {
    const was = this.opening!, now = this.opening = was + dt, { crown } = this;
    let left = false;
    crown.parasols.forEach((p, i) => {
      if (i === crown.own) return;
      const t = 3 + i * O.next;
      if (now < t) { left = true; return; }
      if (was >= t) return;
      crown.stand(i, 0);
      this.onOpen({ x: p.x, y: p.y, z: p.z }, i);
    });
    if (!left) this.opening = null;
  }

  private draw(): void {
    const { row, at, clock } = this, k = ease(this.shown), along = this.state.stage === 'along', sway = this.flies ? 1 : 0.5;
    row.x = at.x; row.z = at.z; row.y = k > 0 ? at.y + O.bob * Math.sin(clock * 1.3) * (along ? 0.5 : 1) : -999;
    row.yaw = clock * 0.22 + 0.5 * Math.sin(clock * 0.5);
    row.lean = 0.16 * Math.sin(clock * 0.83) * sway;
    row.scale = Math.max(0.0004, O.size * k);
    this.bed.grow(row);
  }

  /** The light in it, or in the young leaf, if there is any: where, and how bright, 0..1. */
  light(): (Place & { bright: number }) | null {
    const { stage } = this.state;
    if (stage === 'open') return null;
    // The seed hangs at the lower end of its stalk. Later its light is in the heart of the bud.
    if (stage === 'lost' || stage === 'along') return this.shown < 0.01 ? null : { x: this.row.x, y: this.row.y - 0.055, z: this.row.z, bright: ease(this.shown) };
    const { leaf } = this.crown.parasols[this.crown.own];
    return { ...this.tip, y: this.tip.y + 0.5 * leaf, bright: 0.4 + 0.3 * leaf };
  }
}
