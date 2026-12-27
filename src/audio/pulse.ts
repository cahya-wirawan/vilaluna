// Keeps the sound alive on phones. They stop it whenever another app comes to the front, and it does not always come back:
// Safari then says that it runs, but its clock stands still, or nothing can be heard (WebKit bugs 263627, 276016, 276687).
import { CONFIG } from '../config.ts';

/** What is needed here of an AudioContext. The tests use one that breaks on purpose. */
export interface Heart {
  readonly state: string;
  readonly currentTime: number;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
}

/** The browser may refuse, or never answer. Both are found out by looking at the clock, so nobody waits for the promise. */
const ask = (what: () => Promise<void>): void => { try { what().catch(() => {}); } catch { /* closed already */ } };

export class Pulse {
  private readonly heart: () => Heart;
  private readonly renew: () => void;
  private readonly afresh: boolean;
  private hidden = false;
  /** Somebody was away, so the next touch builds the sound again. */
  private stale = false;
  private beat = -1;
  /** Seconds without a beat, since the last attempt, and in all. */
  private quiet = 0;
  private silent = 0;
  private shaken = 0;
  /** Seconds until a sound that has been stopped for a moment goes on, or 0. */
  private pause = 0;
  private age = 0;
  /** How often it has been built again without a single beat. Each time, it waits twice as long. */
  private vain = 0;
  private last = -1;

  /** `renew` builds the sound anew and must start it, too. `afresh`: do that after every absence, not only when it is needed. */
  constructor(heart: () => Heart, renew: () => void, afresh: boolean) {
    this.heart = heart;
    this.renew = renew;
    this.afresh = afresh;
  }

  leave(): void {
    this.hidden = true;
    this.pause = 0;
    ask(() => this.heart().suspend());
  }

  back(): void {
    if (!this.hidden) return;
    this.hidden = false;
    this.stale = this.afresh;
    this.forget();
    ask(() => this.heart().resume());
  }

  /** Inside a click, a key or the end of a touch. Only then may a new sound begin. */
  touch(): void {
    if (this.hidden) return;
    const broken = this.silent > CONFIG.audio.pulse.broken && this.age > CONFIG.audio.pulse.broken * 2 ** this.vain;
    if (this.stale || broken) {
      this.vain = this.stale ? 0 : Math.min(this.vain + 1, 8);
      this.stale = false;
      this.age = 0;
      this.forget();
      this.renew();
    } else if (this.heart().state !== 'running' && !this.pause) ask(() => this.heart().resume());
  }

  /** Every frame. `now`: seconds. */
  tick(now: number): void {
    const P = CONFIG.audio.pulse, dt = this.last < 0 ? 0 : Math.min(now - this.last, 0.25), heart = this.heart(), t = heart.currentTime;
    this.last = now;
    if (this.hidden) return;
    this.age += dt;
    if (this.pause > 0) {
      if ((this.pause -= dt) <= 0) { this.pause = 0; ask(() => heart.resume()); }
      return;
    }
    if (t !== this.beat) {
      if (this.beat >= 0) this.vain = 0;
      this.forget();
      this.beat = t;
      return;
    }
    this.quiet += dt;
    this.silent += dt;
    if (this.quiet < P.patience) return;
    this.quiet = 0;
    if (heart.state !== 'running') ask(() => heart.resume());
    else if (this.shaken < P.shakes) {
      // It says that it runs, and does not. Stopping it for a moment often helps.
      this.shaken++;
      this.pause = P.pause;
      ask(() => heart.suspend());
    }
  }

  private forget(): void {
    this.quiet = this.silent = this.shaken = this.pause = 0;
    this.beat = -1;
  }
}
