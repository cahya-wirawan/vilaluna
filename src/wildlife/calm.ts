import { CONFIG } from '../config.ts';

const C = CONFIG.wildlife.calm;

/** What animals can tell about the player. */
export interface Visitor {
  x: number; y: number; z: number;
  /** Height of the eyes, and the direction they face (yaw in radians, 0 looks toward -Z). */
  eye: number;
  yaw: number;
  /** Metres per second over the ground. */
  speed: number;
  /** 0 restless, 1 utterly still. Animals come closer as it rises. */
  calm: number;
  /** 0 at ease, 1 someone is rushing about. */
  alarm: number;
  sitting: boolean;
  /** Where in the canyon they are: on the land, in the garden or on its bridge, or in the hidden cave. Only the first is within reach of the animals below. */
  level: 'land' | 'aloft' | 'below';
  /** They sail through the air, on the great ray or below a leaf. */
  flies?: boolean;
  /** How much the lamp in their hand shows in the dark, 0..1. */
  lamp?: number;
}

/** Stillness builds slowly and is spent quickly. Sitting down lets it grow all the way. */
export class Calm {
  value = 0;
  alarm = 0;

  update(dt: number, speed: number, sitting: boolean): void {
    if (speed < C.stillBelow) {
      const goal = sitting ? 1 : C.standing;
      if (this.value < goal) this.value = Math.min(goal, this.value + dt / (sitting ? C.sitSeconds : C.standSeconds));
      else this.value += (goal - this.value) * (1 - Math.exp(-dt / 6));
    } else {
      const rushed = speed > C.rushAbove, goal = rushed ? 0 : C.walking;
      if (this.value > goal) this.value += (goal - this.value) * (1 - Math.exp(-dt / (rushed ? C.lostRushing : C.lostWalking)));
    }
    if (speed > C.rushAbove) this.alarm = Math.min(1, this.alarm + dt / 0.6);
    else this.alarm *= Math.exp(-dt / 3);
  }
}
