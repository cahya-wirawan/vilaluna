// Giving a seed away: the player stands beside a plant of their own, hums a tune to it, hears it come back, and gets a link for a friend.
// The plant stays where it is, and keeps the tune.
import { CONFIG } from '../config.ts';
import { touchLight } from '../rendering/touchLight.ts';
import type { Plant } from '../world/forestPlan.ts';
import { nameOf } from '../world/growth.ts';
import { Ear, noteAt, type Melody } from '../world/melody.ts';
import type { World } from '../world/world.ts';
import { Gifts } from './gifts.ts';
import { linkOf } from './letter.ts';

const G = CONFIG.gift;
type Place = { x: number; y: number; z: number };

/** off. asks: the plant waits for a tune. hears: somebody hums. repeats: it sings the tune back. ready: the link is there. */
export type Stage = 'off' | 'asks' | 'hears' | 'repeats' | 'ready';
export interface Parcel { readonly stage: Stage; /** What people would call the plant. */ readonly name: string; readonly melody: Melody; /** The plant had a tune before. */ readonly knew: boolean; readonly link: string }

export class Giving {
  stage: Stage = 'off';
  /** From the first question until the card is closed. */
  busy = false;
  /** Something has changed that the player should see. Also with every new note. */
  onChange: (parcel: Parcel) => void = () => {};
  /** The plant has learned something. */
  onKeep: () => void = () => {};
  onSay: (text: string, seconds: number) => void = () => {};
  private readonly world: World;
  private readonly gifts: Gifts;
  private readonly page: string;
  private plant: Plant | null = null;
  private ear = new Ear();
  private left = 0;
  /** What the player hums just now. */
  private note: number | null = null;
  private notes = 0;

  /** `page`: address of the game, for the link. */
  constructor(world: World, gifts: Gifts, page: string) {
    this.world = world; this.gifts = gifts; this.page = page;
  }

  /** The plant listens to the player now, and nobody else does. */
  get listens(): boolean { return this.stage === 'asks' || this.stage === 'hears'; }

  private get melody(): Melody { return (this.plant && this.world.planting.seedOf(this.plant)?.trait.melody) ?? []; }

  /** The key. Beside a plant it begins, and from then on it goes one step further. */
  press(eye: Place, ahead: Place): void {
    if (this.stage === 'hears') return this.learn();
    if (this.stage !== 'off') return this.stage === 'ready' ? this.cancel() : this.wrap();
    const { planting } = this.world, plant = planting.nearest(eye, ahead, G.reach);
    if (!plant) return this.onSay(planting.count ? 'Go up to a plant of your own, and you can give a seed of it to a friend' : 'Once something grows here that you have planted, you can give a seed of it to a friend', 5);
    this.plant = plant;
    this.again();
  }

  /** The plant listens, from the beginning. */
  again(): void {
    this.gifts.hush();
    this.ear = new Ear();
    this.notes = 0;
    this.change('asks');
  }

  /** It sings the tune once more. */
  repeat(): void { if (this.plant) this.gifts.play(this.plant); }

  cancel(): void {
    if (this.stage === 'off') return;
    if (this.stage === 'repeats') this.gifts.hush();
    this.plant = null;
    this.change('off');
  }

  private learn(): void {
    const { plant, world } = this, melody = this.ear.melody;
    if (!plant) return;
    if (!melody.length) return this.wrap();
    world.planting.teach(plant, melody);
    this.left = this.gifts.play(plant) + 0.9;
    this.change('repeats');
    this.onKeep();
  }

  /** The seed is ready to travel. */
  private wrap(): void { this.change('ready'); }

  private change(stage: Stage): void {
    const { plant, ear } = this, seed = plant && this.world.planting.seedOf(plant), knew = this.melody;
    this.stage = stage;
    this.onChange({
      stage, name: seed ? nameOf(seed.kind) : '', knew: knew.length > 0, melody: stage === 'hears' ? ear.melody : stage === 'asks' ? [] : knew,
      link: stage === 'ready' && seed ? linkOf({ kind: seed.kind, own: seed.trait.own, hue: seed.trait.hue, melody: knew }, this.page) : '',
    });
  }

  /** The note for a player who looks so many degrees up, while the plant listens. */
  follow(up: number): number | null { return this.listens ? (this.note = noteAt(up, this.note)) : null; }

  /** A hum begins, and the plant lights up. */
  hum(): void { if (this.plant) touchLight.begin(this.plant, Gifts.heart(this.plant), 0.6); }

  update(dt: number, hums: boolean, feet: Place): void {
    const { plant, ear, world } = this;
    if (!hums) this.note = null;
    if (this.stage === 'off' || this.stage === 'ready' || !plant) return;
    if (!world.planting.owns(plant)) return this.cancel();
    if (Math.hypot(plant.x - feet.x, plant.z - feet.z) > G.leaves) {
      this.onSay('You have walked on. The plant waits for another time', 4);
      return this.cancel();
    }
    if (this.stage === 'repeats') { if ((this.left -= dt) <= 0) this.wrap(); return; }
    ear.hear(this.note, dt);
    if (!ear.begun) return;
    const { melody } = ear, notes = melody.reduce((sum, n) => sum + 1 + n.long, 0);
    if (ear.done) return this.learn();
    if (this.stage === 'asks' || notes !== this.notes) { this.notes = notes; this.change('hears'); }
  }
}
