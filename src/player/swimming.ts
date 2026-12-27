// Everything around being in the water: bubbles, splashes, and the few words that help someone who does it for the first time.
import type { Soundscape } from '../audio/soundscape.ts';
import { CONFIG } from '../config.ts';
import { byHand } from '../core/hands.ts';
import { keyName, settings } from '../core/settings.ts';
import type { World } from '../world/world.ts';
import type { Player } from './player.ts';

const S = CONFIG.diving;

export class Swimming {
  /** A line for the player. */
  onSay: (text: string, seconds: number) => void = () => {};
  /** They have done this before, so nobody has to tell them. */
  private readonly told = new Set<'deep' | 'swim' | 'hum' | 'whale'>();
  private readonly world: World;
  private readonly player: Player;
  private readonly sound: Soundscape;
  private stands = 0;
  private blue = 0;
  private breath = 0;

  constructor(world: World, player: Player, sound: Soundscape, blink: () => void) {
    this.world = world; this.player = player; this.sound = sound;
    const { diving } = player, { whale } = world.deep;
    diving.onFade = blink;
    diving.onBreak = (at, strength) => {
      const down = diving.state === 'down';
      world.water.burst(at.x, at.y, at.z, strength);
      sound.through(at, down);
      if (down) this.foam = 3;
    };
    diving.onState = (state) => {
      if (state === 'under') this.say('swim', `Swim where you look. Hold ${this.key('sit')} to rise`, 6);
      if (state === 'dry') this.stands = 0;
    };
    whale.onMood = (mood) => { if (mood === 'come' && world.deep.inside) this.say('whale', 'Something very large has noticed you. Stay where you are, and be still', 6); };
    settings.watch((v) => { diving.plain = v.reducedMotion; });
  }

  /** Frames until the bubbles of a dive are let go: the surface has to be above the eyes first. */
  private foam = 0;

  private key(action: 'sit' | 'hum'): string { const [key] = settings.values.keys[action]; return key ? keyName(key) : action === 'sit' ? 'the key for sitting' : 'the key for humming'; }

  private say(what: 'deep' | 'swim' | 'hum' | 'whale', text: string, seconds: number): void {
    if (this.told.has(what)) return;
    this.told.add(what);
    this.onSay(text, seconds);
  }

  /** `humming`: the voice of the player can be heard. */
  update(dt: number, humming: boolean, eye: { x: number; y: number; z: number }, ahead: { x: number; y: number; z: number }): void {
    const { world, player } = this, { diving } = player;
    if (this.foam > 0 && --this.foam === 0) world.bubble({ x: eye.x + ahead.x * 0.5, y: eye.y - 0.1, z: eye.z + ahead.z * 0.5 }, 22, 0.42, 0.011);
    if (!diving.active) {
      // Somebody stands in deep water and does not know yet what is below.
      this.stands = diving.offers ? this.stands + dt : 0;
      if (this.stands > S.hint) this.say('deep', byHand('The water is deep here. Dive takes you under', `The water is deep here. Press ${this.key('sit')} to slip under`), 6);
      return;
    }
    this.told.add('deep');
    if (humming) {
      this.told.add('hum');
      if ((this.breath -= dt) <= 0) {
        this.breath = 0.34 + Math.random() * 0.3;
        const at = { x: eye.x + ahead.x * 0.34, y: eye.y - 0.16, z: eye.z + ahead.z * 0.34 };
        world.bubble(at, 2, 0.05, 0.0065);
        this.sound.bubbles(at, 2);
      }
    }
    this.blue = eye.x < CONFIG.deep.whale.round.x + 16 && world.deep.inside ? this.blue + dt : 0;
    if (this.blue > 14) this.say('hum', `Hum, and listen who answers`, 5);
  }
}
