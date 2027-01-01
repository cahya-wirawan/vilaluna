// The guide: walks, looks around and presses keys by itself, to show the canyon and everything one can do there. It has no
// powers of its own. All it does goes through the same input as keyboard and mouse, so what it shows is what a player can do.
// What it shows is written down in tour.ts.
import type { PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { settings, type Action } from '../core/settings.ts';
import type { Book } from '../journal/book.ts';
import type { Gifts } from '../gift/gifts.ts';
import type { Giving } from '../gift/giving.ts';
import type { Journal } from '../journal/journal.ts';
import type { PhotoMode } from '../photo/photoMode.ts';
import { hands } from '../core/hands.ts';
import type { Input, Pilot } from '../player/input.ts';
import { TOUCH_WORDS } from './touchWords.ts';
import { isPast, type Pass } from './ways.ts';
import type { Player } from '../player/player.ts';
import type { Boating } from '../player/boating.ts';
import type { Riding } from '../player/riding.ts';
import type { Singing } from '../player/singing.ts';
import type { Reach, Touching } from '../player/touching.ts';
import type { Cap } from '../ui/guidePanel.ts';
import type { Dreaming } from '../player/dreaming.ts';
import type { Interface } from '../ui/interface.ts';
import type { Spot } from '../wildlife/paths.ts';
import type { Season } from '../world/seasons.ts';
import type { Sky } from '../world/weather.ts';
import type { Wonder } from '../world/wonders.ts';
import type { World } from '../world/world.ts';
import { distanceTo, isPlace, lookOf, rideOn, swimOn, Way, wrapAngle, type Gaze } from './steps.ts';
import type { KeptChildhood } from '../wildlife/childhood.ts';

const G = CONFIG.guide;

/** Something that takes more than one frame. Every `yield` is the end of a frame. */
export type Act<T = void> = Generator<undefined, T, undefined>;
/** Where to look. A function is asked again in every frame, for things that move. */
export type Target = Gaze | (() => Gaze | null);

export interface Chapter {
  /** For the address line and for tests. */
  readonly name: string;
  readonly title: string;
  /** How long it takes, as measured. */
  readonly seconds: number;
  readonly run: (guide: Guide) => Act;
}

/** Where a chapter begins. */
export interface Scene {
  /** It goes on where the chapter before has ended. Only someone who jumps here is brought to the place. */
  follows?: boolean;
  x: number; z: number;
  /** Degrees. */
  yaw: number; pitch?: number;
  aloft?: boolean;
  /** The first ground below this height, for the cave. */
  from?: number;
  hour?: number;
  rain?: boolean;
  /** What the day brings besides showers. Usually nothing. */
  sky?: Sky;
  /** The rare day or night that it is. Usually none. */
  rare?: Wonder;
  /** The time of the year. Usually that of deep green. */
  season?: Season;
  /** How far the young grazer has grown up. Usually it is a child. */
  grown?: KeptChildhood;
  /** Runs in the dark, once the visitor stands there. */
  ready?: () => void;
}

export interface Walk {
  /** Looks there on the way. Otherwise it looks where it goes. */
  look?: Target;
  brisk?: boolean;
  /** Share of the full speed. */
  pace?: number;
  /** Ends this far from the goal, in metres. */
  near?: number;
  /** The level that it leads to, if that is another one: up to the garden, or to the first ground below a height. */
  onto?: { aloft?: boolean; from?: number };
  /** Ends as soon as this is true. Then it does not matter if something is in the way. */
  until?: () => boolean;
}

export interface Game {
  world: World; camera: PerspectiveCamera; player: Player; input: Input; touching: Touching; riding: Riding; boating: Boating; singing: Singing; photo: PhotoMode; book: Book; journal: Journal; ui: Interface; gifts: Gifts; giving: Giving; dreaming: Dreaming;
}

/** One line of what happened, for tests. */
export interface Note { chapter: string; what: string; ok: boolean; at: number }

export class Guide implements Pilot {
  readonly game: Game;
  readonly chapters: readonly Chapter[];
  active = false;
  paused = false;
  chapter = 0;
  /** What has been shown, and whether it worked. */
  readonly log: Note[] = [];
  /** `back`: to the welcome screen. Otherwise the visitor walks on from here. Runs in the dark. */
  onEnd: (back: boolean) => void = () => {};
  /** The visitor walks on alone. Runs at once, while the browser still knows that they have pressed something. */
  onTake: () => void = () => {};

  // What it wishes in this frame.
  yaw = 0; pitch = 0; x = 0; y = 0; lift = 0;
  readonly held = new Set<Action>();

  private act: Act | null = null;
  private leaving = false;
  /** The visitor has jumped to this chapter, and did not walk here. */
  private jumped = true;
  /** They have seen everything from the beginning, without leaving anything out. */
  whole = false;
  private dt = 0;
  private clock = 0;
  private gaze: Target | null = null;
  /** It has just turned to something else. And: somebody waits until it is right in the middle. */
  private fresh = true;
  private exact = false;
  private readonly spin = { yaw: 0, pitch: 0 };
  /** How fast the thing in view moves past, in radians per second, and where it was in the last frame. */
  private readonly drift = { yaw: 0, pitch: 0, was: null as { yaw: number; pitch: number } | null };
  /** Until when the last sentence is being read. */
  private read = 0;
  private readonly down = new Set<Cap>();
  private readonly heard = new Map<string, number>();

  constructor(game: Game, chapters: readonly Chapter[]) {
    this.game = game;
    this.chapters = chapters;
    const { guide } = game.ui;
    guide.prepare(chapters.map((c) => c.title));
    guide.onBack = () => this.go(this.chapter - 1);
    guide.onNext = () => this.go(this.chapter + 1);
    guide.onPause = () => this.pause();
    guide.onTake = () => this.take();
    guide.onChapter = (i) => this.go(i);
  }

  /** With reduced motion, nothing moves the view: it fades from one place to the next. */
  get plain(): boolean { return settings.values.reducedMotion; }

  // ------------------------------------------------------------ steering the walk

  start(from = 0): void {
    this.active = true;
    this.leaving = false;
    this.log.length = 0;
    this.game.input.pilot = this;
    this.game.ui.guided(true);
    this.go(from);
  }

  /** Jumps to a chapter. After the last one, the walk ends. */
  go(index: number, jumped = true): void {
    if (!this.active || this.leaving || index < 0) return;
    if (index >= this.chapters.length) return this.end();
    this.pause(false);
    this.quit();
    this.chapter = index;
    this.jumped = jumped;
    this.whole = jumped ? index === 0 : this.whole;
    this.read = 0;
    this.game.ui.guide.chapter(index, this.chapters[index].title);
    this.act = this.chapters[index].run(this);
  }

  pause(on = !this.paused): void {
    if (on === this.paused || this.leaving) return;
    this.paused = on;
    this.game.ui.guide.paused(on);
  }

  /** Back to the welcome screen. */
  end(): void { this.leave(true); }

  /** The visitor walks on alone from here. */
  take(): void {
    if (!this.active || this.leaving) return;
    this.onTake();
    this.leave(false);
  }

  private leave(back: boolean): void {
    if (!this.active || this.leaving) return;
    this.pause(false);
    this.quit();
    this.leaving = true;
    this.act = this.farewell(back);
  }

  private *farewell(back: boolean): Act {
    const { ui, input } = this.game;
    ui.dim(true);
    yield* this.wait(G.dim);
    this.active = false;
    input.pilot = null;
    ui.guided(false);
    this.onEnd(back);
    ui.dim(false);
  }

  /** Puts away whatever a chapter has opened. */
  private quit(): void {
    const { photo, book, ui, singing, gifts, giving, world, player, dreaming } = this.game;
    this.act = null;
    dreaming.abort();
    world.dreams.only = world.dreams.lies = null; // a dream belongs to its chapter
    singing.song.asleep = true; // it has a chapter of its own
    if (book.isOpen) book.onClose();
    giving.cancel();
    gifts.clear(); // those of the player are set aside
    world.lamps.hand.restore(false, false, null); // so is their lamp, and this one was only lent
    player.gliding.own = false; // and their leaf
    this.gaze = null;
    this.spin.yaw = this.spin.pitch = 0;
    photo.close();
    ui.settings.close();
  }

  key(code: string, action: Action | undefined, on: EventTarget | null): boolean {
    // Buttons and sliders keep their keys.
    if (on instanceof HTMLElement && on.matches('button, input') && code !== 'Escape') return false;
    if (code === 'Escape') this.end();
    else if (code === 'ArrowRight') this.go(this.chapter + 1);
    else if (code === 'ArrowLeft') this.go(this.chapter - 1);
    else if (code === 'Space') this.pause();
    else if (action === 'forward' || action === 'back' || action === 'left' || action === 'right') this.take();
    else if (action === 'stats') this.game.input.act('stats');
    else return false;
    return true;
  }

  pad(what: 'walk' | 'pause' | 'back' | 'next'): void {
    if (what === 'walk') this.take();
    else if (what === 'pause') this.pause();
    else this.go(this.chapter + (what === 'next' ? 1 : -1));
  }

  /** Something was touched, or a hum has begun. */
  touched(kind: string): void { this.heard.set(kind, (this.heard.get(kind) ?? 0) + 1); }

  /** Runs before the input is read. */
  update(dt: number): void {
    if (!this.active) return;
    this.yaw = this.pitch = this.x = this.y = this.lift = 0;
    this.held.clear();
    const { guide } = this.game.ui;
    if (!this.paused) {
      this.dt = dt;
      this.clock += dt;
      if (this.act?.next().done && this.active && !this.leaving) this.go(this.chapter + 1, false);
      if (!this.active) return;
      this.turn(dt);
    }
    const { down } = this;
    down.clear();
    for (const a of this.held) down.add(a);
    if (this.y > 0.35) down.add('forward');
    if (this.y < -0.35) down.add('back');
    if (this.x > 0.35) down.add('right');
    if (this.x < -0.35) down.add('left');
    if (Math.hypot(this.spin.yaw, this.spin.pitch) > 0.12) down.add('mouse');
    guide.press(down, this.clock);
  }

  // ------------------------------------------------------------ looking

  private get viewer(): { look: { yaw: number; pitch: number }; gentle: number } { return this.game.photo.active ? this.game.photo : this.game.player; }

  /** Turns to something, and keeps looking at it. Null: leaves the view as it is. */
  look(at: Target | null): void { this.gaze = at; this.fresh = true; }

  /** Direction in which the gaze lies, or null. */
  private get goal(): { yaw: number; pitch: number } | null {
    const at = typeof this.gaze === 'function' ? this.gaze() : this.gaze;
    return at && lookOf(at, this.game.camera.position);
  }

  /** Radians between the view and what it turns to. */
  get off(): number {
    const { goal } = this, { look } = this.viewer;
    return goal ? Math.hypot(wrapAngle(goal.yaw - look.yaw) * Math.cos(look.pitch), goal.pitch - look.pitch) : 0;
  }

  /** The head turns like that of someone who has time: it starts and stops softly, and is never fast. */
  private turn(dt: number): void {
    const { goal, spin, viewer } = this;
    if (!goal) { this.drift.was = null; spin.yaw *= Math.exp(-dt / 0.2); spin.pitch *= Math.exp(-dt / 0.2); if (Math.hypot(spin.yaw, spin.pitch) < 1e-3) return; }
    else {
      const dyaw = wrapAngle(goal.yaw - viewer.look.yaw), dpitch = goal.pitch - viewer.look.pitch;
      if (this.plain) {
        // No turning before one's eyes: a small step at once, a large one behind a fade.
        // It does not follow what moves, unless it has to.
        if (this.off > (this.fresh ? 0.02 : this.exact ? 0.05 : 0.35)) { if (this.off > 0.5) this.game.ui.blink(); this.yaw = dyaw / viewer.gentle; this.pitch = dpitch / viewer.gentle; }
        this.fresh = false;
        return;
      }
      // Eyes move along with what they follow, and do not lag behind it. In the air, the whole view moves along already.
      const { drift } = this, before = drift.was, my = before ? wrapAngle(goal.yaw - before.yaw) / dt : 0, mp = before ? (goal.pitch - before.pitch) / dt : 0, leap = Math.hypot(my, mp) > 2.5 || this.game.riding.active || this.game.player.gliding.active, even = 1 - Math.exp(-dt / 0.12);
      drift.yaw += ((leap ? 0 : my) - drift.yaw) * even;
      drift.pitch += ((leap ? 0 : mp) - drift.pitch) * even;
      drift.was = goal;
      const most = (G.turnDeg * Math.PI) / 180, soon = 1 - Math.exp(-dt / 0.22), wish = (d: number, cap: number) => Math.min(cap, Math.max(-cap, d * 1.7)), close = Math.max(0, 1 - this.off / 0.5);
      spin.yaw += (wish(dyaw + drift.yaw * 0.6 * close, most) - spin.yaw) * soon;
      spin.pitch += (wish(dpitch + drift.pitch * 0.6 * close, most * 0.7) - spin.pitch) * soon;
    }
    this.yaw = (spin.yaw * dt) / viewer.gentle;
    this.pitch = (spin.pitch * dt) / viewer.gentle;
  }

  /** Turns to something and waits until it is in the middle of the view. */
  *aim(at: Target, within = 0.06, limit = 6): Act<boolean> {
    this.look(at);
    this.exact = true;
    const there = yield* this.until(() => this.off < within, limit);
    this.exact = false;
    return there;
  }

  // ------------------------------------------------------------ time and words

  *wait(seconds: number, each?: (dt: number) => void): Act { for (const end = this.clock + seconds; this.clock < end; each?.(this.dt)) yield; }

  /** Waits for something, but not forever. */
  *until(ready: () => boolean, limit: number): Act<boolean> {
    for (const end = this.clock + limit; !ready();) { if (this.clock > end) return false; yield; }
    return true;
  }

  /** Says something once the last sentence has been read. `caps`: the keys that it is about. */
  *say(words: string, ...caps: Cap[]): Act {
    yield* this.silence();
    this.speak(words, caps);
  }

  private speak(words: string, caps: readonly Cap[]): void {
    const text = hands.touch ? TOUCH_WORDS[words] ?? words : words;
    this.game.ui.guide.say(text, [...caps]);
    this.read = this.clock + 1.1 + text.split(' ').length * G.word;
  }

  /** Waits until the last sentence has been read. */
  *silence(): Act { while (this.clock < this.read) yield; }

  /** Waits a moment for the canyon to notice that the visitor has found a place. */
  *found(name: string): Act<boolean> { return yield* this.until(() => this.game.world.places.found.has(name), 1.5); }

  /** Notes whether something worked. */
  check(what: string, ok: boolean): boolean {
    this.log.push({ chapter: this.chapters[this.chapter].name, what, ok, at: Math.round(this.clock * 10) / 10 });
    return ok;
  }

  // ------------------------------------------------------------ keys

  /** Presses a key once. */
  *tap(action: Action): Act {
    this.game.input.act(action);
    yield* this.hold(action, 0.14);
  }

  *hold(action: Action, seconds: number, until: () => boolean = () => false): Act {
    for (const end = this.clock + seconds; this.clock < end && !until();) { this.held.add(action); yield; }
  }

  // ------------------------------------------------------------ places

  /** Fades to dark, does something, and lets the picture come back. */
  *behind(run: () => void): Act {
    const { ui } = this.game;
    ui.dim(true);
    yield* this.wait(G.dim);
    run();
    this.gaze = null;
    this.spin.yaw = this.spin.pitch = 0;
    // A few frames for shadows, plants and mirrors of the new place.
    for (let i = 0; i < 5; i++) yield;
    yield* this.wait(0.2);
    ui.dim(false);
  }

  /** Begins somewhere else, with everything as a chapter expects it. */
  *scene(scene: Scene | (() => Scene)): Act {
    const { world, player, riding, touching, photo, ui } = this.game;
    if (typeof scene !== 'function' && scene.follows && !this.jumped) return;
    yield* this.behind(() => {
      const s = typeof scene === 'function' ? scene() : scene;
      photo.close();
      ui.settings.close();
      riding.abort();
      this.game.boating.abort();
      world.gardenSong.stop();
      touching.empty();
      player.stillness.rest();
      world.clock.held = false;
      world.wonders.only = s.rare ?? 'none';
      if (s.hour !== undefined) world.clock.set(s.hour);
      world.weather.only = s.sky ?? 'none';
      world.weather.set(s.rain ?? false);
      world.seasons.only = s.season ?? 'green';
      world.seasons.settle(world.clock.hour, world.clock.day, s.rain ? 1 : 0);
      world.wildlife.migrants.settle();
      const { cradle, young } = world.wildlife;
      if (s.grown || young.dawns || cradle.state !== 'none') cradle.restore(s.grown ?? { dawns: 0, bud: null, little: null });
      player.place(s.x, s.z, s.yaw, s.pitch ?? -4, s.aloft, s.from);
      // The herd is where it would be at this hour.
      if (s.hour !== undefined) world.wildlife.herd.rhythm?.settle({ hour: s.hour, rain: 0 }, this.feet);
      s.ready?.();
    });
    yield* this.wait(0.5);
  }

  private get feet(): { x: number; y: number; z: number } { return this.game.player.body.position; }

  /** Walks along a line of points. False if something was in the way; it gets there nevertheless. */
  *walk(points: readonly Spot[], o: Walk = {}): Act<boolean> {
    const { player, world } = this.game, { near = 0.3, pace = 1 } = o, end = points[points.length - 1], start = { ...this.feet };
    if (this.plain) { if (distanceTo(start, end) > near + 0.4) yield* this.behind(() => this.stand(end, points[points.length - 2] ?? start, o.onto)); if (o.look) this.look(o.look); return true; }
    const way = new Way([start, ...points]);
    let since = 0, best = 0, idle = 0;
    if (o.look) this.look(o.look);
    for (;;) {
      const at = this.feet, left = way.follow(at);
      if (left < near || o.until?.()) return true;
      since += this.dt;
      if (!o.look) {
        const far = way.ahead(5), away = distanceTo(at, far);
        // Close to the end it keeps looking where it did, and not at its own feet.
        if (away > 1.6) {
          const rise = world.garden.ground({ x: far.x, y: at.y + 1, z: far.z }) - at.y;
          this.gaze = { yaw: Math.atan2(at.x - far.x, at.z - far.z), pitch: Math.abs(rise) < 4 ? Math.atan2(rise, away) * 0.6 - 0.07 : -0.07 };
        }
      }
      // First it turns to where it wants to go, then it sets out.
      rideOn(this, at, way.ahead(1.1), player.eyes.yaw, 1);
      const turned = o.look ? 1 : Math.min(1, Math.max(0.12, (this.y + 0.1) / 0.8)), speed = pace * turned * Math.min(1, 0.2 + since / 0.8) * Math.min(1, 0.22 + left / 1.3);
      this.x *= speed;
      this.y *= speed;
      if (way.gone > best + 0.12) { best = way.gone; idle = 0; } else if (turned > 0.5 && !player.stillness.lowered) idle += this.dt;
      if (idle > (o.until ? 1.2 : 3.5)) break;
      if (o.brisk) this.held.add('brisk');
      yield;
    }
    if (o.until) return false;
    this.check(`the way to ${end.x.toFixed(1)}, ${end.z.toFixed(1)} was blocked at ${this.feet.x.toFixed(1)}, ${this.feet.z.toFixed(1)}`, false);
    yield* this.behind(() => this.stand(end, start, o.onto));
    return false;
  }

  /** Swims from place to place below the surface, looking where it goes or at something else. */
  *swim(points: readonly { x: number; y: number; z: number }[], o: { look?: Target; pace?: number; near?: number; until?: () => boolean } = {}): Act<boolean> {
    const { player, camera } = this.game, S = CONFIG.diving, { near = 0.45, pace = 1 } = o, end = points[points.length - 1], from = points[points.length - 2] ?? { ...camera.position }, eye = camera.position, far = (p: { x: number; y: number; z: number }) => Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
    const jump = () => { const l = lookOf(end, from); player.plunge(end.x, end.y, end.z, (l.yaw * 180) / Math.PI, (l.pitch * 90) / Math.PI); };
    if (this.plain) { if (far(end) > near + 0.4) yield* this.behind(jump); if (o.look) this.look(o.look); return true; }
    let since = 0;
    if (o.look) this.look(o.look);
    for (let i = 0; i < points.length; i++) {
      const p = points[i], last = i === points.length - 1;
      for (let idle = 0, best = far(p); far(p) > (last ? near : 1.1); yield) {
        if (o.until?.()) return true;
        since += this.dt;
        if (!o.look) { const next = points[i + 1], k = next ? Math.max(0, 1 - far(p) / 4) : 0; if (far(p) > 1.2 || next) this.gaze = next ? { x: p.x + (next.x - p.x) * k, y: p.y + (next.y - p.y) * k, z: p.z + (next.z - p.z) * k } : p; }
        const { yaw, pitch } = player.look;
        swimOn(this, eye, p, { yaw, pitch }, pace * Math.min(1, 0.2 + since / 1.2) * (last ? Math.min(1, 0.2 + far(p) / 1.6) : 1), S.speed * settings.values.speed, S.rise);
        if (far(p) < best - 0.1) { best = far(p); idle = 0; } else idle += this.dt;
        if (idle < 5) continue;
        this.check(`the way through the water to ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)} was blocked`, false);
        yield* this.behind(jump);
        return false;
      }
    }
    return true;
  }

  /** Sails from place to place below a leaf, which flies where one looks. Ends once it has passed the last one, or stands on the ground.
   *  It can't wait in the air until a sentence has been read, so it talks on the way: each of the `words` from a certain point on. */
  *fly(points: readonly Pass[], words: readonly { from: number; say: string; caps?: readonly Cap[] }[] = [], passed: (index: number) => void = () => {}): Act {
    const { gliding } = this.game.player, left = [...words];
    for (const [i, p] of points.entries()) {
      this.look(() => { const at = this.feet; return { yaw: Math.atan2(at.x - p.x, at.z - p.z), pitch: p.pitch }; });
      // Whoever has just missed one does not turn back for it.
      for (let end = this.clock + 20, least = Infinity; gliding.active && this.clock < end; yield) {
        const far = distanceTo(this.feet, p);
        least = Math.min(least, far);
        if (isPast(far, least)) break;
        if (left.length && left[0].from <= i && this.clock >= this.read) { const { say, caps = [] } = left.shift()!; this.speak(say, caps); }
      }
      passed(i);
    }
    for (const { say, caps = [] } of left) yield* this.say(say, ...caps);
  }

  /** Goes on somewhere else, with everything as it is. */
  *move(s: Pick<Scene, 'x' | 'z' | 'yaw' | 'pitch' | 'aloft' | 'from'>): Act {
    yield* this.behind(() => this.game.player.place(s.x, s.z, s.yaw, s.pitch ?? -4, s.aloft, s.from));
    yield* this.wait(0.4);
  }

  /** Stands somewhere at once, on the level where the visitor is, looking away from `from`. */
  private stand(at: Spot, from: Spot, onto: { aloft?: boolean; from?: number } = {}): void {
    const { player, world } = this.game, { garden } = world, here = { ...this.feet }, yaw = Math.atan2(from.x - at.x, from.z - at.z) * (180 / Math.PI);
    player.stillness.rest();
    player.place(at.x, at.z, yaw, -4, onto.aloft ?? garden.aloft(here), onto.from ?? (garden.below(here) ? here.y + 1.6 : undefined));
  }

  /** Finds a way over the land and walks it. */
  *to(to: Spot, o: Walk = {}): Act<boolean> {
    const paths = this.game.world.wildlife.onFoot, from = { x: this.feet.x, z: this.feet.z }, goal = paths.free(to.x, to.z) ? to : paths.nearest(to, from, 4);
    if (!goal) { this.check(`nowhere to stand near ${to.x.toFixed(1)}, ${to.z.toFixed(1)}`, false); return false; }
    if (this.plain) return yield* this.walk([goal], o);
    if (paths.clear(from, goal)) return yield* this.walk([goal], o);
    const search = paths.search(from, goal, 400, 500);
    for (;;) {
      const step = search.next();
      if (!step.done) { yield; continue; }
      if (!step.value) this.check(`no way to ${goal.x.toFixed(1)}, ${goal.z.toFixed(1)}`, false);
      return yield* this.walk(step.value ?? [goal], o);
    }
  }

  /** Walks up to something and stops at arm's length. */
  *approach(what: Spot, distance = 1.7, o: Walk = {}): Act<boolean> {
    const paths = this.game.world.wildlife.onFoot, me = { x: this.feet.x, z: this.feet.z }, spots: Spot[] = [];
    if (distanceTo(me, what) < distance + 0.25) return true;
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, s = { x: what.x + Math.sin(a) * distance, z: what.z + Math.cos(a) * distance }; if (paths.free(s.x, s.z)) spots.push(s); }
    spots.sort((a, b) => distanceTo(a, me) - distanceTo(b, me));
    return yield* this.to(spots[0] ?? what, { near: 0.25, ...o });
  }

  /** Walks behind someone, where they have walked, for some seconds. */
  *trail(who: () => Spot, seconds: number, distance: number): Act {
    if (this.plain) { yield* this.wait(Math.min(5, seconds)); return; }
    const steps: Spot[] = [], end = this.clock + seconds, { player } = this.game;
    this.look(() => { const w = who(); return { x: w.x, y: this.feet.y + 0.9, z: w.z }; });
    while (this.clock < end) {
      const w = who(), at = this.feet, last = steps[steps.length - 1];
      if (!last || distanceTo(last, w) > 0.5) steps.push({ x: w.x, z: w.z });
      while (steps.length > 1 && distanceTo(at, steps[0]) < 0.9) steps.shift();
      const away = distanceTo(at, w), speed = Math.min(1, Math.max(0, (away - distance) / 1.6));
      if (speed > 0) rideOn(this, at, steps[0], player.eyes.yaw, speed);
      yield;
    }
  }

  // ------------------------------------------------------------ hands

  /** Looks at something and presses the touch key. `kinds`: what the ring has to say first. True if it was touched. */
  *touch(kinds: Reach['kind'] | readonly Reach['kind'][], at: Target, o: { which?: (reach: Reach) => boolean; hold?: number; limit?: number; /** Looks only there, and not around it. */ only?: boolean } = {}): Act<boolean> {
    const { touching, camera } = this.game, all = typeof kinds === 'string' ? [kinds] : kinds, name = all.join(' or ');
    const fits = () => { const r = touching.reach; return r !== null && all.includes(r.kind) && (o.which?.(r) ?? true); };
    // If the ring does not light up at first, it looks around a little.
    for (const [side, up] of [[0, 0], [0, -0.06], [0.06, 0], [-0.06, 0], [0, 0.07], [0.12, -0.03], [-0.12, -0.03], [0, -0.14], [0, 0.15]]) {
      const first = !side && !up;
      if (!first && o.only) break;
      const aim: Target = first ? at : () => { const t = typeof at === 'function' ? at() : at; if (!t) return null; const l = lookOf(t, camera.position); return { yaw: l.yaw + side, pitch: l.pitch + up }; };
      this.look(aim);
      this.exact = true;
      const found = yield* this.until(() => fits() && this.off < 0.09, first ? o.limit ?? 5 : 0.9);
      this.exact = false;
      if (!found) continue;
      const kind = touching.reach!.kind, before = this.heard.get(kind) ?? 0;
      yield* this.wait(0.35); // long enough to see the ring
      if (!fits()) continue;
      this.game.input.act('touch');
      yield* this.hold('touch', o.hold ?? 0.16);
      if (yield* this.until(() => (this.heard.get(touching.reach?.kind ?? kind) ?? 0) > before || (this.heard.get(kind) ?? 0) > before, 0.5)) return this.check(`touch ${name}`, true);
    }
    return this.check(`touch ${name}`, false);
  }

  /** Moves a slider on the screen. False if there is none of that name. */
  *slide(label: string, to: number, seconds: number): Act<boolean> {
    const input = this.game.ui.slider(label);
    if (!input) return false;
    const from = Number(input.value), start = this.clock;
    for (let k = 0; k < 1;) {
      k = Math.min(1, (this.clock - start) / seconds);
      input.value = String(from + (to - from) * k * k * (3 - 2 * k));
      input.dispatchEvent(new Event('input'));
      yield;
    }
    return true;
  }

  /** Metres from the eyes to a place. */
  away(at: Gaze): number { const c = this.game.camera.position; return isPlace(at) ? Math.hypot(at.x - c.x, at.y - c.y, at.z - c.z) : 0; }

  /** How often something of this kind has been touched. */
  count(kind: string): number { return this.heard.get(kind) ?? 0; }
}
