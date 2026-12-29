// Falling asleep among the grazers, what somebody dreams there, and what lies beside them in the morning. Nothing here draws
// anything or knows the keys; tools/test-dreams.ts runs it without a browser.
import { CONFIG } from '../config.ts';

const D = CONFIG.dreams;
type Place = { x: number; y: number; z: number };

/** planet: it is near enough to be touched, and everything falls upwards. sea: the sky is an ocean. small: the grass is a forest. */
export type Dream = 'planet' | 'sea' | 'small';
export const DREAMS: readonly Dream[] = ['planet', 'sea', 'small'];
export const isDream = (v: unknown): v is Dream => DREAMS.includes(v as Dream);
export const KEEPSAKES: Record<Dream, string> = { planet: 'A small planet', sea: 'A shell, far from any sea', small: 'A very small cup' };

/** awake. drowsy: their eyes keep falling shut. sinks: the lids close. dreams. rises: the lids close once more, and morning comes. */
export type Slumber = 'awake' | 'drowsy' | 'sinks' | 'dreams' | 'rises';

/** Somebody who may fall asleep. */
export interface Sleeper { sitting: boolean; /** Metres to the nearest grazer that is fast asleep. */ far: number; night: boolean }
/** What lies there in the morning. */
export interface Keepsake extends Place { dream: Dream }

const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export class Dreams {
  stage: Slumber = 'awake';
  /** What they dream, or have dreamt last. */
  dream: Dream = 'planet';
  /** Seconds in this stage. */
  time = 0;
  /** How near the planet has come, 0..1. */
  near = 0;
  /** Where the dreamer looks, in radians, and how fast they drift. */
  yaw = 0;
  speed = 0;
  /** Where they are, from the feet up. */
  readonly at: Place = { x: 0, y: 0, z: 0 };
  /** What has happened to them since they slept last, the latest first. */
  day: Dream[] = [];
  /** The dreams from which they have kept something. */
  readonly known = new Set<Dream>();
  /** What lies there and waits. */
  lies: Keepsake | null = null;
  /** For how many seconds it has been there. */
  waits = 0;
  /** It has just been picked up, and how many seconds ago. */
  gone: Keepsake | null = null;
  since = 0;
  /** For tests, and for the guided walk: nothing but this one. */
  only: Dream | null = null;
  onDrowsy: () => void = () => {};
  /** Their eyes are shut, and the dream begins. */
  onBegin: (dream: Dream) => void = () => {};
  /** Their eyes are shut, and the night is over. `soft`: the dream has come to its end, and nobody has ended it. */
  onEnd: (dream: Dream, soft: boolean) => void = () => {};
  onFound: (what: Keepsake) => void = () => {};
  private rest = 0;
  /** How far the lids were shut when somebody interrupted them. */
  private from = 0;
  private soft = true;
  /** Seconds that they have dreamt. */
  private lasted = 0;
  /** They have slept, and have to get up before they can sleep again. */
  private slept = false;

  /** They are in the dream, and not where they sit. */
  get away(): boolean { return this.stage === 'dreams' || this.stage === 'rises'; }
  /** What the picture shows, or null while it shows the world. */
  get look(): Dream | null { return this.away ? this.dream : null; }

  /** How far the lids are shut, 0..1. */
  get lids(): number {
    const { stage, time: t } = this, S = D.sleep;
    if (stage === 'drowsy') {
      // They sink a little further each time, and open again.
      const k = t / S.drowsy, sinks = 0.5 - 0.5 * Math.cos(k * Math.PI * 2 * S.nods);
      return (0.2 + 0.62 * k) * sinks * smooth(0, 0.12, k);
    }
    if (stage === 'sinks') return smooth(0, S.shuts, t);
    if (stage === 'dreams') return 1 - smooth(0.25, S.opens, t);
    if (stage === 'rises') return this.from + (1 - this.from) * smooth(0, this.soft ? S.fades : S.starts, t);
    return this.slept ? 1 - smooth(0.4, S.wakes, t) : this.from * (1 - smooth(0, 0.6, t));
  }

  /** Something that will find its way into a dream. */
  live(what: Dream): void { this.day = [what, ...this.day.filter((d) => d !== what)]; }

  /** What they would dream now: of the day, and first of what they haven't dreamt yet. */
  next(): Dream { return this.only ?? this.day.find((d) => !this.known.has(d)) ?? this.day[0] ?? 'planet'; }

  private enter(stage: Slumber): void { this.stage = stage; this.time = 0; }

  /** They have been sitting here for long enough. For the guided walk, which can't wait. */
  tire(): void { this.slept = false; this.rest = D.sleep.after; }

  /** Asleep at once, with eyes that are shut already. */
  sleep(): void {
    if (this.stage === 'dreams' || this.stage === 'rises') return;
    this.dream = this.next();
    this.enter('dreams');
    this.onBegin(this.dream);
  }

  /** The dream ends. `soft`: by itself. */
  wake(soft = false): void {
    if (this.stage !== 'dreams') return;
    this.soft = soft;
    this.lasted = this.time;
    this.from = this.lids;
    this.enter('rises');
  }

  /** As if there had been no dream. Whoever calls this puts the player somewhere. */
  abort(): void {
    this.rest = this.from = 0;
    this.slept = false;
    this.enter('awake');
  }

  /** They get up while their eyes are falling shut. */
  private startle(): void { this.from = this.lids; this.enter('awake'); }

  update(dt: number, who: Sleeper): void {
    this.time += dt;
    this.waits += dt;
    if (this.gone && (this.since += dt) > D.keepsakes.rises) this.gone = null;
    const { stage, time } = this, S = D.sleep, tired = who.sitting && who.night && who.far < S.within;
    if (!who.sitting && stage === 'awake' && time > S.wakes) this.slept = false;
    if (stage === 'awake') {
      this.rest = tired && !this.slept ? this.rest + dt : 0;
      if (this.rest > S.after) { this.rest = 0; this.enter('drowsy'); this.onDrowsy(); }
    } else if (stage === 'drowsy') {
      if (!tired) this.startle();
      else if (time > S.drowsy) this.enter('sinks');
    } else if (stage === 'sinks') {
      if (!who.sitting) this.startle();
      else if (time > S.shuts + S.dark) this.sleep();
    } else if (stage === 'dreams') {
      if (time > D[this.dream].seconds) this.wake(true);
    } else if (time > (this.soft ? S.fades : S.starts) + S.dark) {
      const { dream, soft } = this;
      // The day is told. But what they have not kept yet, they will dream again.
      if (this.known.has(dream)) this.day = this.day.filter((d) => d !== dream);
      this.slept = true;
      this.from = 0;
      this.enter('awake');
      this.onEnd(dream, soft);
    }
  }

  /** They have dreamt long enough to keep something of it, and have nothing of this dream yet. */
  get leaves(): boolean { return this.lasted >= D.keepsakes.counts && !this.known.has(this.dream); }

  /** Something from this dream lies here now. */
  lay(at: Place): void {
    this.lies = { x: at.x, y: at.y, z: at.z, dream: this.dream };
    this.waits = 0;
  }

  /** Metres to it along a look, or null. `solid`: metres to the first solid thing. */
  find(eye: Place, ahead: Place, solid: number): number | null {
    const { lies } = this, [reach, wide] = D.keepsakes.reach;
    if (!lies || this.away) return null;
    const dx = lies.x - eye.x, dy = lies.y + 0.07 - eye.y, dz = lies.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
    return along > 0.15 && along < reach && along < solid + 0.4 && dx * dx + dy * dy + dz * dz - along * along < wide * wide ? along : null;
  }

  /** They pick it up. */
  take(): Keepsake | null {
    const { lies } = this;
    if (!lies) return null;
    this.lies = null;
    this.gone = lies;
    this.since = 0;
    this.known.add(lies.dream);
    this.day = this.day.filter((d) => d !== lies.dream);
    this.onFound(lies);
    return lies;
  }

  get whole(): boolean { return DREAMS.every((d) => this.known.has(d)); }

  /** What has been saved. Counts as untrusted. */
  restore(saved: unknown): void {
    const { known, day } = (saved ?? {}) as { known?: unknown; day?: unknown }, list = (v: unknown) => (Array.isArray(v) ? DREAMS.filter((d) => v.includes(d)) : []);
    this.known.clear();
    for (const d of list(known)) this.known.add(d);
    this.day = list(day).filter((d) => d !== 'planet');
    this.lies = this.gone = null;
    this.abort();
  }

  get kept(): { known: Dream[]; day: Dream[] } { return { known: [...this.known], day: [...this.day] }; }
}
