// The old lamp flowers in the canyon. Those who lived here before planted them to see their way at night, and carried others with
// them. They have been asleep for a long time. A voice close by wakes them, and from then on they glow every night. No browser code, so tools/test-lamps.ts can run it.
import { Color } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Visitor } from '../wildlife/calm.ts';
import { standing } from './carvedStones.ts';
import { alike, HandLamp, type Waits } from './handLamp.ts';
import { lampAlong, lightOf, stemOf, type LampForm } from './lampShape.ts';
import { random } from './noise.ts';
import { pipeRoom, pipeSpots } from './pipePlan.ts';

const L = CONFIG.lamps;
type Place = { x: number; y: number; z: number };
export type LampName = keyof typeof L.at;
export const LAMPS = Object.keys(L.at) as readonly LampName[];
export const isLamp = (v: unknown): v is LampName => LAMPS.includes(v as LampName);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export interface OldLamp extends LampForm {
  readonly name: LampName;
  /** The middle of its bell. */
  readonly heart: Place;
  /** Places along its stalk. */
  readonly stem: readonly Place[];
  lit: boolean;
  /** The colour that it has now, and the one that it is turning to. */
  readonly colour: Color;
  readonly goal: Color;
  /** How far it burns, 0..1, and how much brighter than usual it is for a moment. */
  level: number;
  flare: number;
  /** Seconds until the light that runs from lamp to lamp gets here, or -1. */
  runs: number;
}

/** Where they stand, how tall they are and which way they lean. */
export const lampSpots = (ground: (x: number, z: number) => number): (LampForm & { name: LampName })[] => {
  const rnd = random(CONFIG.world.seed + 97), [low, high] = L.height;
  return LAMPS.map((name) => { const { x, z } = L.at[name]; return { name, x, y: ground(x, z), z, high: low + (high - low) * rnd(), lean: rnd() * 6.283, bow: L.bow, bell: L.bell, thick: L.thick }; });
};

/** Circles that animals walk around, and where nothing should be planted. */
export const lampBodies = (spots: readonly { x: number; z: number }[]): { x: number; z: number; r: number }[] => spots.map(({ x, z }) => ({ x, z, r: 0.2 }));
const { at: TREE } = CONFIG.seasons.tree;
/** Everything that stands on the land and is not in the plan of the forest: stones, carved stones, lamps and the tree of the year. */
export const upright = (ground: (x: number, z: number) => number): { x: number; z: number; r: number }[] => [...standing(ground), ...pipeRoom(pipeSpots(ground)), ...lampBodies(lampSpots(ground)), { x: TREE[0], z: TREE[1], r: 0.24 }];

export class Lamps {
  readonly old: readonly OldLamp[];
  /** The one that somebody carries. */
  readonly hand: HandLamp;
  /** One of them wakes. `first`: it has never burned before. */
  onWake: (lamp: OldLamp) => void = () => {};
  /** One that burns already answers a voice. */
  onAnswer: (lamp: OldLamp) => void = () => {};
  /** All of them burn. Light runs from one to the next, and has just come to this one. */
  onRun: (lamp: OldLamp, index: number) => void = () => {};
  private readonly order: readonly number[];

  /** `waits`: where the one to carry leans until somebody takes it. */
  constructor(spots: readonly (LampForm & { name: LampName })[], waits: Waits) {
    this.old = spots.map((s) => ({ ...s, heart: lightOf(s), stem: stemOf(s), lit: false, colour: new Color(L.colour), goal: new Color(L.colour), level: 0, flare: 0, runs: -1 }));
    this.hand = new HandLamp(waits);
    // From the first one always on to the closest that is left.
    const left = this.old.map((_, i) => i), order = [left.shift()!];
    while (left.length) { const at = this.old[order.at(-1)!]; left.sort((a, b) => Math.hypot(this.old[a].x - at.x, this.old[a].z - at.z) - Math.hypot(this.old[b].x - at.x, this.old[b].z - at.z)); order.push(left.shift()!); }
    this.order = order;
  }

  of(name: LampName): OldLamp { return this.old.find((l) => l.name === name)!; }
  get burning(): number { return this.old.filter((l) => l.lit).length; }
  get whole(): boolean { return this.old.every((l) => l.lit); }

  /** Which of them burn, and in which colour. */
  private get kept(): Record<string, string> { return Object.fromEntries(this.old.filter((l) => l.lit).map((l) => [l.name, `#${l.goal.getHexString()}`])); }

  /** Everything that lasts: the one to carry, and which of the old ones burn. */
  get all(): { own: boolean; out: boolean; colour: string; lit: Record<string, string> } { const { own, out, goal } = this.hand; return { own, out, colour: `#${goal.getHexString()}`, lit: this.kept }; }

  /** What an earlier visit has left burning, and nothing else. */
  restore(kept: { own: boolean; out: boolean; colour: unknown; lit: unknown } | null): void {
    const lit = (kept?.lit && typeof kept.lit === 'object' ? kept.lit : {}) as Record<string, unknown>;
    this.hand.restore(kept?.own ?? false, kept?.out ?? false, kept?.colour);
    for (const l of this.old) {
      const c = lit[l.name], sound = typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
      l.lit = sound;
      l.level = sound ? 1 : 0;
      l.flare = 0;
      l.runs = -1;
      l.goal.set(sound ? c : L.colour);
      l.colour.copy(l.goal);
    }
  }

  /** Somebody hums. Those close by wake, in the colour that they have always had. */
  hear(at: Visitor): void {
    if (at.level !== 'land') return;
    for (const l of this.old) if (Math.hypot(l.x - at.x, l.z - at.z) < L.hears && Math.abs(l.y - at.y) < 4) { if (l.lit) this.answer(l); else this.wake(l); }
  }

  private wake(l: OldLamp, colour?: Color): void {
    l.lit = true;
    if (colour) { l.goal.copy(colour); l.colour.copy(colour); } else { l.goal.set(L.colour); l.colour.copy(l.goal); }
    this.onWake(l);
    if (this.whole) this.run(L.wakes);
  }

  private answer(l: OldLamp): void {
    l.flare = 1;
    this.onAnswer(l);
  }

  /** Light runs from one to the next, all the way through the canyon. */
  run(after = 0): void {
    let t = after;
    this.order.forEach((i, k) => {
      if (k) { const a = this.old[this.order[k - 1]], b = this.old[i]; t += Math.hypot(a.x - b.x, a.z - b.z) / L.feast; }
      this.old[i].runs = t;
    });
  }

  /** The lamp that a hand would reach, and how far away. */
  find(eye: Place, ahead: Place, solid: number): { lamp: OldLamp; far: number } | null {
    for (const lamp of this.old) {
      if (Math.hypot(lamp.x - eye.x, lamp.z - eye.z) > L.reach + 0.8) continue;
      const far = lampAlong({ stem: lamp.stem, heart: lamp.heart, bell: L.bell }, eye, ahead, L.reach);
      if (far !== null && far < solid + 0.4) return { lamp, far };
    }
    return null;
  }

  /** A hand on one of them. With a lamp in the other hand, light goes from one to the other. */
  touch(l: OldLamp): 'cold' | 'answers' | 'lights' | 'trades' {
    const { hand } = this;
    if (!hand.out) { if (!l.lit) return 'cold'; this.answer(l); return 'answers'; }
    if (!l.lit) { this.wake(l, hand.goal); return 'lights'; }
    l.flare = 1;
    if (alike(hand.goal, l.goal)) return 'answers';
    const theirs = l.goal.clone();
    l.goal.copy(hand.goal);
    hand.dip(theirs);
    return 'trades';
  }

  update(dt: number): void {
    const soon = 1 - Math.exp(-dt / (L.turns / 3));
    this.old.forEach((l) => {
      l.level = l.lit ? Math.min(1, l.level + dt / L.wakes) : Math.max(0, l.level - dt / L.fades);
      l.flare = Math.max(0, l.flare - dt / L.flares);
      l.colour.lerp(l.goal, soon);
      if (l.runs < 0) return;
      l.runs -= dt;
      if (l.runs < 0) { l.flare = 1; this.onRun(l, this.order.indexOf(this.old.indexOf(l))); }
    });
    this.hand.burn(dt);
  }

  /** How far its petals have opened, 0..1. Those of one that sleeps are closed. */
  open(l: OldLamp): number { const k = clamp(l.level * 1.15); return k * k * (3 - 2 * k); }

  /** How brightly a lamp shines, `night` 0..1. A little of it breathes, each at its own time. */
  shine(l: OldLamp, night: number, now: number): number {
    const k = clamp(l.level), up = k * k * (3 - 2 * k), breath = 0.94 + 0.06 * Math.sin(now * 0.55 + l.lean * 3);
    return up * (L.byDay + (1 - L.byDay) * night) * (1 + L.flare * l.flare * l.flare * (3 - 2 * l.flare)) * breath;
  }
}
