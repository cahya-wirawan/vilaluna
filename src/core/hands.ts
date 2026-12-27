import { handheld } from './device.ts';

/** What the player's hands are on: the screen, or keys, mouse and gamepad. It changes with whatever was used last. */
class Hands {
  touch = handheld;
  private readonly listeners: ((touch: boolean) => void)[] = [];

  /** Runs now, and after every change. */
  watch(run: (touch: boolean) => void): void {
    this.listeners.push(run);
    run(this.touch);
  }

  use(touch: boolean): void {
    if (touch === this.touch) return;
    this.touch = touch;
    for (const run of this.listeners) run(touch);
  }
}

export const hands = new Hands();

/** The words for fingers, or those for keys. */
export const byHand = (touch: string, keys: string): string => (hands.touch ? touch : keys);
