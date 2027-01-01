// The first day of somebody who has never been here. A small light comes up to meet them, and shows them one thing at a time: to sit still,
// to hum, to plant a seed, and the way up into the great fan tree. Whoever would rather go their own way is left alone. It then waits at
// the top of the tree, and never calls again. What it has shown counts wherever it was learnt.
// No browser code, so tools/test-first.ts can run it.
import { CONFIG } from '../config.ts';
import type { Visitor } from '../wildlife/calm.ts';

const F = CONFIG.firstDay, STEP = 0.5;
type Place = { x: number; y: number; z: number };
type Spot = { x: number; z: number };

export const LESSONS = ['still', 'hum', 'seed', 'up'] as const;
export type Lesson = (typeof LESSONS)[number];
/** `leads`: it is with them, or on its way. `waits`: at the top of the tree. `over`: it has gone home. `called`: how often it has come back for somebody who didn't follow. */
export interface KeptDay { state: 'leads' | 'waits' | 'over'; learnt: Lesson[]; called: number }
export const newDay = (): KeptDay => ({ state: 'leads', learnt: [], called: 0 });
export const dayOver = (): KeptDay => ({ state: 'over', learnt: [...LESSONS], called: 0 });
/** Reads what was kept. Nothing in it is trusted, and a forest from before there was such a light does without it. */
export const recallDay = (v: unknown): KeptDay => {
  if (typeof v !== 'object' || !v) return dayOver();
  const k = v as Record<string, unknown>, learnt = Array.isArray(k.learnt) ? LESSONS.filter((l) => (k.learnt as unknown[]).includes(l)) : [];
  return { state: k.state === 'leads' || k.state === 'waits' ? k.state : 'over', learnt, called: k.called === 0 ? 0 : 1 };
};

/** What it has to know about the canyon. */
export interface Ways {
  height(x: number, z: number): number;
  free(x: number, z: number): boolean;
  nearest(p: Spot, home: Spot, reach: number): Spot | null;
  clear(a: Spot, b: Spot): boolean;
  search(a: Spot, b: Spot, limit: number): Generator<void, Spot[] | null>;
  /** Bell flowers on the land around a place, the nearest first. `y`: where they bloom. */
  bells(at: Spot, within: number): readonly Place[];
  /** Whether a seed of this kind would grow here. */
  soil(at: Place, kind: string): boolean;
  /** From the foot of the great fan tree up to its landing, and the top of the bare stalk there. */
  up: readonly Place[];
  tip: Place;
  /** The seed that is missing on the stalk, while it still lies out on the heath. */
  seed(): Place | null;
}
/** `hidden`: nobody can follow it now, since they ride, fly, dive or dream. `carries`: the kind of the seed in their hand. `seeds`: some float close enough to be caught. `visited`: an animal has come to where it rests. `view`: how far they see to each side, as an angle. */
export interface DayTime { hidden: boolean; carries: string | null; seeds: boolean; visited: boolean; view: number }
/** What it waits for now. `rest`: that they stay seated. `rise`: they have sat long enough, and may get up. `look`: it is out of their view. */
export type Wish = 'sit' | 'rest' | 'rise' | 'look' | 'follow' | 'hum' | 'touch' | 'catch' | 'plant';

const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** How far somebody is from a place on the way. Height counts more: the way up the tree winds, and passes above itself. */
const along = (a: Place, b: Place) => Math.hypot(a.x - b.x, (a.y - b.y) * 3, a.z - b.z);
/** How far to the left of where somebody looks something is, as an angle on the map, and how far on either side. */
const left = (v: Visitor, at: Spot) => { const a = Math.atan2(v.x - at.x, v.z - at.z) - v.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
const aside = (v: Visitor, at: Spot) => Math.abs(left(v, at));
const ease = (t: number) => t * t * (3 - 2 * t);

export class FirstDay {
  kept: KeptDay = dayOver();
  /** Where it is, whether it can be seen, 0..1, and the light in it: 0 as always, 1 it is glad. `glow`: it grows brighter while somebody sits beside it. */
  readonly at: Place = { x: 0, y: -999, z: 0 };
  shown = 0;
  flare = 0;
  glow = 0;
  /** Nobody has to guess what it waits for: this is said on the screen until it is done. */
  wish: Wish | null = null;
  /** Where it is for those who have to look for it: the shorter way to turn, and whether it is behind them. */
  readonly side = { left: false, behind: false };
  /** Seconds since it has left their view. */
  private out = 0;
  /** A hand could reach what is below it. */
  private close = false;
  /** How long it has wished for something else already. */
  private turns = 0;
  /** The places where it has just been, the latest first. */
  readonly trail: Place[] = [];
  /** What it does: nothing yet, flying somewhere, leading along a way, or resting where there is something to learn. */
  doing: 'away' | 'flies' | 'leads' | 'rests' = 'away';

  /** It comes up from below. Then it is there, for the first time on this visit. */
  onRise: (at: Place) => void = () => {};
  onMeet: (at: Place) => void = () => {};
  /** It rests, and this can be learnt here. */
  onRest: (lesson: Lesson, at: Place) => void = () => {};
  /** `here`: it was waiting for just that. */
  onLearnt: (lesson: Lesson, at: Place, here: boolean) => void = () => {};
  /** It flies ahead. */
  onLead: (lesson: Lesson, at: Place) => void = () => {};
  /** Somebody looks the other way, or has stopped. */
  onBeckon: (at: Place) => void = () => {};
  /** It no longer leads, and waits at the top. */
  onWait: (at: Place) => void = () => {};
  /** It leaves the landing, and then it is home. */
  onLeave: (at: Place) => void = () => {};
  onHome: (at: Place) => void = () => {};

  private readonly ways: Ways;
  private clock = 0;
  /** Seconds since somebody could have seen it. */
  private since = 0;
  private flight: { from: Place; to: () => Place; t: number; seconds: number; high: number; then: () => void } | null = null;
  private searching: { find: Generator<void, Spot[] | null>; to: Place; lesson: Lesson } | null = null;
  /** The way, a point every half metre, how far somebody has come on it, and how far it is itself. */
  private way: Place[] = [];
  private mine = 0;
  private lead = 0;
  /** Where on the way the tree begins. */
  private foot = Infinity;
  private lost = 0;
  private astray = 0;
  private idle = 0;
  /** Seconds since it has begun to lead, and since somebody has last come closer. */
  private led = 0;
  private slow = 0;
  private patience: number = F.beckons;
  /** Where it rests, and for how long already. */
  private readonly rest: Place = { x: 0, y: 0, z: 0 };
  private rests = 0;
  private sat = 0;
  private soiled = false;
  /** Seconds until it looks for ground once more. */
  private looks = 0;
  private told = false;
  /** Seconds of joy before it goes on. */
  private glad = 0;
  private dropped = 0;
  private readonly calm: Place = { x: 0, y: -999, z: 0 };

  constructor(ways: Ways) { this.ways = ways; }

  get over(): boolean { return this.kept.state === 'over'; }
  /** What it would like to show next. */
  get next(): Lesson | null { return LESSONS.find((l) => !this.kept.learnt.includes(l)) ?? null; }

  /** Puts everything back to what was kept. */
  restore(kept: KeptDay): void {
    this.kept = { ...kept, learnt: [...kept.learnt] };
    this.away();
    this.told = false;
  }

  private away(): void {
    this.doing = 'away';
    this.shown = this.flare = this.glow = this.since = this.lost = this.astray = this.idle = this.rests = this.sat = this.glad = 0;
    this.flight = this.searching = null;
    this.way = [];
    this.trail.length = 0;
    this.at.y = this.calm.y = -999;
    this.soiled = this.leaving = false;
    this.target = this.wish = null;
  }

  /** Where a moth may come and sit down, while somebody sits beside it. */
  get lure(): Place | null { return this.doing === 'rests' && this.next === 'still' && this.sat > F.still.after ? this.rest : null; }
  /** Where moths like to be already. */
  get haunt(): Place | null { return this.doing === 'rests' && (this.next === 'still' || this.sat > 0) ? this.rest : null; }

  /** What a hand would reach, and how far away it is. */
  find(eye: Place, ahead: Place, solid: number): number | null {
    // One thing at a time: not while it leads, and not while it shows them something else.
    if (this.shown < 0.5 || this.doing === 'leads' || (this.doing === 'rests' && this.target !== 'up' && this.next === this.target)) return null;
    const dx = this.at.x - eye.x, dy = this.at.y - eye.y, dz = this.at.z - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
    if (along < 0.1 || along > F.reach || along > solid + 0.5) return null;
    return Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along)) < F.close ? along : null;
  }

  /** A hand on it, or a voice close by. */
  greet(): void { this.flare = 1; this.glad = Math.max(this.glad, 1.6); }

  /** Somebody has done this, here or anywhere else. True if it was new. */
  learn(lesson: Lesson): boolean {
    const { kept } = this;
    if (this.over || kept.learnt.includes(lesson)) return false;
    const now = this.next === lesson && this.doing === 'rests';
    kept.learnt = LESSONS.filter((l) => l === lesson || kept.learnt.includes(l));
    if (kept.state !== 'leads' || this.doing === 'away') return true;
    this.flare = 1;
    if (now) { this.glad = F.glad; this.rests = 0; }
    this.onLearnt(lesson, { ...this.at }, now);
    // Nobody has to be shown what they know already.
    if (!now && (this.doing === 'leads' || this.doing === 'rests') && this.target !== this.next) { this.way = []; this.doing = 'rests'; Object.assign(this.rest, this.calm); this.glad = F.glad; }
    return true;
  }
  /** What the way or the resting place is for. */
  private target: Lesson | null = null;

  update(dt: number, v: Visitor, now: DayTime): void {
    this.move(dt, v, now);
    const sits = this.doing !== 'away' && this.next === 'still' && v.sitting, turn = left(v, this.at);
    this.out = Math.abs(turn) > now.view ? this.out + dt : 0;
    // Right behind them both ways are as short, and it stays with one of them.
    if (Math.abs(turn) < 2.7 || this.out === 0) this.side.left = turn > 0;
    this.side.behind = Math.abs(turn) > (this.side.behind ? 2 : 2.4);
    const [near, away] = F.hints.hand, off = Math.hypot(v.x - this.at.x, v.z - this.at.z);
    this.close = off < (this.close ? away : near);
    const wish = this.wants(v, now);
    this.glow += ((sits ? 1 - Math.exp(-this.sat / F.still.grows) : 0) - this.glow) * (1 - Math.exp(-dt / 0.8));
    // Something new is only said once it is certain. Seeds drift out of reach and back again.
    this.turns = wish === this.wish ? 0 : this.turns + dt;
    if (wish === null || (this.wish !== null && this.wish !== 'catch') || this.turns > F.hints.steady) this.wish = wish;
  }

  /** What somebody has to do next, if they are there for it. */
  private wants(v: Visitor, now: DayTime): Wish | null {
    const { next, target, at } = this, off = Math.hypot(v.x - at.x, v.z - at.z);
    if (this.kept.state !== 'leads' || this.doing === 'away' || this.shown < 0.5 || now.hidden) return null;
    if (v.sitting && next === 'still') return 'rest';
    if (this.doing !== 'rests') {
      if (!this.way.length || v.sitting || off > F.lost.far) return null;
      if (this.out > F.hints.look && this.slow > 0.7) return 'look';
      return this.led < F.hints.follow || this.slow > F.hints.idle ? 'follow' : null;
    }
    if (this.glad > 0 || this.searching || off > F.hints.near) return null;
    if (v.sitting && target !== next) return this.rests > F.hints.rise ? 'rise' : null;
    if (target !== next) return null;
    if (next === 'still') return 'sit';
    if (next === 'hum') return 'hum';
    if (next === 'seed' && !now.seeds && this.out > F.hints.look * 2.5) return 'look';
    if (next !== 'seed') return null;
    return now.carries ? 'plant' : now.seeds ? 'catch' : this.close ? 'touch' : 'follow';
  }

  private move(dt: number, v: Visitor, now: DayTime): void {
    this.clock += dt;
    this.flare = Math.max(0, this.flare - dt / F.flares);
    this.glad = Math.max(0, this.glad - dt);
    if (this.over) { this.fade(dt, false); return; }
    const here = { x: v.x, y: v.y, z: v.z }, follows = !now.hidden && (v.level === 'land' || (v.level === 'aloft' && !v.flies && this.target === 'up'));
    if (this.kept.state === 'waits') return this.waits(dt, v, here, now);
    if (this.doing === 'away') {
      if (!follows || v.level !== 'land') return;
      if ((this.since += dt) > F.begins) this.meet(v);
      return;
    }
    this.seek();
    if (this.flight) this.fly(dt);
    else if (this.doing === 'leads') this.leads(dt, v, here);
    else if (this.doing === 'rests') this.stays(dt, v, here, now);
    this.fade(dt, follows || this.leaving);
    this.follow(dt);
    if (this.leaving) return;
    // Whoever goes somewhere else is fetched once. After that it knows better.
    this.lost = far(here, this.at) > F.lost.far || !follows ? this.lost + dt : Math.max(0, this.lost - dt * 2);
    if (this.lost < F.lost.after || (!follows && this.kept.called === 0)) return;
    this.lost = 0;
    if (this.kept.called++ === 0) return this.meet(v);
    this.kept.state = 'waits';
    this.way = [];
    this.searching = null;
    this.onWait({ ...this.at });
    this.send(() => this.star(), 7, 6, () => { this.doing = 'rests'; });
  }

  /** It is on its way home. */
  private leaving = false;

  private fade(dt: number, seen: boolean): void { this.shown += Math.max(-dt / 0.9, Math.min(dt / 0.9, (seen ? 1 : 0) - this.shown)); }

  /** From here to there, in a bow. */
  private send(to: () => Place, seconds: number, high: number, then: () => void): void {
    this.flight = { from: { ...this.calm }, to, t: 0, seconds, high, then };
    this.doing = 'flies';
  }

  private fly(dt: number): void {
    const f = this.flight!, to = f.to();
    f.t = Math.min(1, f.t + dt / f.seconds);
    const k = ease(f.t), { calm } = this;
    calm.x = f.from.x + (to.x - f.from.x) * k;
    calm.z = f.from.z + (to.z - f.from.z) * k;
    calm.y = Math.max(f.from.y + (to.y - f.from.y) * k + Math.sin(Math.PI * f.t) * f.high, this.ways.height(calm.x, calm.z) + 0.3);
    if (f.t < 1) return;
    this.flight = null;
    f.then();
  }

  /** In front of somebody's eyes, a few steps away. */
  private before(v: Visitor, ahead: number): Place {
    const x = v.x - Math.sin(v.yaw) * ahead, z = v.z - Math.cos(v.yaw) * ahead;
    return { x, y: Math.max(this.ways.height(x, z) + 0.7, v.y + v.eye - 0.3), z };
  }

  /** It comes up from below, out of the canyon, and stops in front of them. */
  private meet(v: Visitor): void {
    const { calm } = this, late = this.shown > 0.1;
    this.way = [];
    this.searching = null;
    this.target = null;
    if (!late) {
      const out = this.before(v, F.meet.from);
      calm.x = out.x; calm.z = out.z;
      calm.y = Math.max(this.ways.height(out.x, out.z) + 0.6, v.y - F.meet.below);
      Object.assign(this.at, calm);
      this.trail.length = 0;
    }
    this.flare = 1;
    this.onRise({ ...calm });
    this.send(() => this.before(v, F.meet.ahead), late ? 3 : F.meet.seconds, late ? 1 : 0.6, () => {
      if (!this.told) this.onMeet({ ...calm });
      this.told = true;
      Object.assign(this.rest, calm);
      this.doing = 'rests';
      this.glad = F.glad;
      this.rests = 0;
    });
  }

  /** Where it goes next. */
  private go(v: Visitor): void {
    const lesson = this.next ?? 'up', { ways } = this, here = { x: v.x, z: v.z };
    this.target = lesson;
    this.rests = this.sat = this.idle = this.astray = 0;
    this.soiled = false;
    if (lesson === 'still') {
      // Beside a flower, if there is one close by where they look. Otherwise over the grass in front of them.
      const bell = ways.bells(here, F.still.within).find((b) => aside(v, b) < F.still.side && ways.clear(here, ways.nearest(b, here, 2) ?? b)), ahead = this.before(v, F.still.ahead), spot = bell ?? { ...ahead, y: ways.height(ahead.x, ahead.z) + 0.3 }, to = { x: spot.x, y: spot.y + F.above, z: spot.z };
      return this.send(() => to, 2.6, 0.7, () => this.settle(to));
    }
    const to = lesson === 'up' ? ways.up[0] : this.flowers(here), foot = to && (lesson === 'up' && ways.free(to.x, to.z) ? to : ways.nearest(to, here, 3.5));
    if (!to) { this.kept.learnt = LESSONS.filter((l) => l === lesson || this.kept.learnt.includes(l)); this.target = null; return; } // there are no flowers anywhere near
    this.searching = { find: ways.search(here, foot ?? to, F.limit), to, lesson };
  }

  /** Flowers that are not alone. Many voices answer more beautifully than one. */
  private flowers(here: Spot): Place | null {
    const all = this.ways.bells(here, F.flowers.within);
    return all.find((b) => all.filter((o) => Math.hypot(o.x - b.x, o.z - b.z) < F.flowers.around).length >= F.flowers.least) ?? all[0] ?? null;
  }

  /** Looks for the way, a little in every frame. */
  private seek(): void {
    const s = this.searching;
    if (!s || this.flight) return;
    const step = s.find.next();
    if (!step.done) return;
    this.searching = null;
    const { calm, ways } = this, corners = [{ x: calm.x, z: calm.z }, ...(step.value ?? [{ x: s.to.x, z: s.to.z }])], way: Place[] = [];
    for (let i = 1; i < corners.length; i++) {
      const a = corners[i - 1], b = corners[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / STEP));
      for (let k = 1; k <= n; k++) { const x = a.x + ((b.x - a.x) * k) / n, z = a.z + ((b.z - a.z) * k) / n; way.push({ x, y: ways.height(x, z), z }); }
    }
    this.foot = s.lesson === 'up' ? way.length : Infinity;
    if (s.lesson === 'up') way.push(...ways.up);
    this.way = way;
    this.mine = this.lead = this.led = this.slow = 0;
    this.doing = 'leads';
    this.onLead(s.lesson, { ...calm });
  }

  private leads(dt: number, v: Visitor, here: Place): void {
    const { way, calm } = this, last = way.length - 1;
    let best = this.mine, least = Infinity;
    for (let i = Math.max(0, this.mine - 12); i <= Math.min(last, this.mine + 26); i++) { const d = along(way[i], here); if (d < least) { least = d; best = i; } }
    const came = best > this.mine;
    this.led += dt;
    this.slow = came ? 0 : this.slow + dt;
    if (least < F.beside) this.mine = best;
    // It goes up the tree with them, not before them. Otherwise they would stand below it. Whoever hesitates is shown a few steps more.
    const climbs = v.level === 'aloft' || v.y - this.ways.height(v.x, v.z) > 0.35;
    // Whoever comes right up to it on a bend is on the way as well.
    const near = Math.hypot(here.x - this.at.x, here.z - this.at.z) < F.ahead * 0.8 && Math.abs(this.at.y - F.high - here.y) < 3, goal = Math.min(last, climbs ? last : this.foot + (F.step * (1 + Math.min(1.5, this.idle / 2))) / STEP, this.mine + F.most / STEP, Math.max(this.mine + F.ahead / STEP, near ? this.lead + 4 : 0));
    // It never turns back, and waits for those who take their time. It sets off slowly, so that their eyes can follow.
    this.lead += Math.max(0, Math.min((F.speed * Math.min(1, 0.22 + this.led / 3.5) * dt) / STEP, (goal - this.lead) * (1 - Math.exp(-dt / 0.5))));
    const i = Math.floor(this.lead), t = this.lead - i, a = way[i], b = way[Math.min(last, i + 1)], k = 1 - Math.exp(-dt / 0.45);
    calm.x += (a.x + (b.x - a.x) * t - calm.x) * k;
    calm.y += (a.y + (b.y - a.y) * t + F.high - calm.y) * k;
    calm.z += (a.z + (b.z - a.z) * t - calm.z) * k;
    // Whoever sits down is not called. And it calls less and less often.
    if (came) { this.idle = 0; this.patience = F.beckons; }
    else if (!v.sitting && (this.idle += dt) > this.patience) { this.idle = 0; this.patience *= 2; this.flare = 1; this.onBeckon({ ...this.at }); if (this.out > 0) return this.fetch(v); }
    // They have taken another way, and it takes that too.
    this.astray = least > F.beside ? this.astray + dt : 0;
    if (this.astray > 5 && v.level === 'land' && far(here, this.at) < F.lost.far) { this.astray = 0; return this.go(v); }
    if (last - this.lead > 1.5 || far(here, way[last]) > F.near) return;
    const { target } = this;
    if (target === 'up') { const { tip } = this.ways; return this.send(() => tip, 1.6, 0.3, () => this.settle(tip)); }
    const bell = this.ways.bells(way[last], 6)[0] ?? calm, to = { x: bell.x, y: bell.y + F.above, z: bell.z };
    this.send(() => to, 1.4, 0.4, () => this.settle(to));
  }

  /** They look the other way. It comes round in front of them, and from there it flies back to where it has waited, so that they see where it goes. */
  private fetch(v: Visitor): void {
    const to = { ...this.calm };
    this.send(() => this.before(v, F.meet.ahead), 1.7, 0.6, () => this.send(() => to, 2.6, 0.5, () => { this.doing = 'leads'; }));
  }

  private settle(at: Place): void {
    Object.assign(this.rest, at);
    this.doing = 'rests';
    this.rests = this.sat = 0;
    if (this.target === 'up') this.learn('up');
    if (this.target && (this.target === 'up' || this.target === this.next)) this.onRest(this.target, { ...at });
  }

  private stays(dt: number, v: Visitor, here: Place, now: DayTime): void {
    const { calm, rest, target } = this, glad = ease(Math.min(1, this.glad)), a = this.clock * 2.6, k = 1 - Math.exp(-dt / 0.4);
    this.rests += dt;
    // When it is glad, it goes round in small circles.
    calm.x += (rest.x + Math.cos(a) * 0.55 * glad - calm.x) * k;
    calm.y += (rest.y + (0.16 + 0.12 * Math.sin(a * 0.7)) * glad - calm.y) * k;
    calm.z += (rest.z + Math.sin(a) * 0.55 * glad - calm.z) * k;
    if (v.sitting && v.level === 'land') {
      this.sat += dt;
      // They sit somewhere else. Then it comes to them.
      if (this.next === 'still' && this.sat > 1.5 && far(here, rest) > F.still.beside) { const p = this.before(v, 2.4), to = { ...p, y: this.ways.height(p.x, p.z) + 0.3 + F.above }; this.target = 'still'; return this.send(() => to, 2.2, 0.8, () => { Object.assign(this.rest, to); this.doing = 'rests'; }); }
      if (this.next === 'still' && ((now.visited && this.sat > F.still.least) || this.sat > F.still.most)) this.learn('still');
      return; // nobody is hurried
    }
    this.sat = 0;
    if (this.glad > 0) return;
    if (target === null || (target !== 'up' && target !== this.next)) return this.searching ? undefined : this.go(v);
    if (target === 'up') {
      if (this.rests > F.lingers && far(here, this.ways.tip) < F.landing) this.leave();
      return;
    }
    // With a seed in their hand, it shows them where it would grow.
    if (target === 'seed' && now.carries && !this.soiled) {
      if ((this.looks -= dt) > 0) return;
      this.looks = 0.5;
      const soil = this.ground(v, now.carries);
      this.soiled = soil !== null;
      if (soil) { const to = { x: soil.x, y: soil.y + 0.55, z: soil.z }; this.send(() => to, 1.3, 0.4, () => { Object.assign(this.rest, to); this.doing = 'rests'; }); }
    } else if (!now.carries) this.soiled = false;
  }

  /** Green ground in front of somebody, where nothing else grows. */
  private ground(v: Visitor, kind: string): Place | null {
    for (const d of [1.9, 2.2, 1.6, 2.7, 3.4]) for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3]) {
      const a = v.yaw + turn, x = v.x - Math.sin(a) * d, z = v.z - Math.cos(a) * d, p = { x, y: this.ways.height(x, z), z };
      if (Math.abs(p.y - v.y) < 0.8 && this.ways.soil(p, kind)) return p;
    }
    return null;
  }

  /** Nobody follows it any more. Whoever comes up to the landing later still sees it fly home. */
  /** Where it waits, above the crown of the great fan tree. */
  private star(): Place { const { tip } = this.ways; return { x: tip.x, y: tip.y + F.star, z: tip.z }; }

  private waits(dt: number, v: Visitor, here: Place, now: DayTime): void {
    const { tip } = this.ways;
    const there = v.level === 'aloft' && !v.flies && far(here, tip) < F.landing, star = this.star();
    if (this.doing === 'away') { Object.assign(this.calm, star); Object.assign(this.at, star); this.doing = 'rests'; }
    if (this.flight) this.fly(dt);
    else if (this.doing === 'rests') {
      const a = this.clock * 2.6, glad = ease(Math.min(1, this.glad)), k = 1 - Math.exp(-dt / 0.4);
      // It stands high enough to be seen from below, and comes down to the stalk as soon as somebody is there.
      this.calm.x += (tip.x + Math.cos(a) * 0.55 * glad - this.calm.x) * k; this.calm.y += ((there ? tip : star).y - this.calm.y) * (1 - Math.exp(-dt / 0.9)); this.calm.z += (tip.z + Math.sin(a) * 0.55 * glad - this.calm.z) * k;
      if (there && this.rests === 0) this.greet();
      this.rests = there ? this.rests + dt : 0;
      if (this.rests > F.lingers) this.leave();
    }
    this.fade(dt, !now.hidden || this.leaving);
    this.follow(dt);
  }

  /** It flies out over the heath, to the seed from which it comes. */
  private leave(): void {
    const seed = this.ways.seed(), from = { ...this.calm }, to = seed ?? { x: from.x, y: from.y + 9, z: from.z };
    this.leaving = true;
    this.flare = 1;
    this.onLeave({ ...this.at });
    this.send(() => this.ways.seed() ?? to, seed ? F.home : 4, seed ? 7 : 0, () => {
      this.leaving = false;
      this.kept = dayOver();
      this.doing = 'away';
      this.shown = 0;
      this.trail.length = 0;
      this.onHome({ ...to });
    });
  }

  /** It is never quite still, and it leaves a thread of light behind. */
  private follow(dt: number): void {
    const { at, calm, clock: t, trail } = this, w = this.doing === 'rests' ? 0.55 : 1;
    at.x = calm.x + 0.13 * w * Math.sin(t * 1.7) + 0.06 * w * Math.sin(t * 3.1 + 1);
    at.y = calm.y + 0.1 * w * Math.sin(t * 2.1 + 2) + 0.04 * w * Math.sin(t * 4.3);
    at.z = calm.z + 0.13 * w * Math.cos(t * 1.5) + 0.06 * w * Math.sin(t * 2.7 + 4);
    if ((this.dropped += dt) < F.light.every) return;
    this.dropped = 0;
    trail.unshift({ ...at });
    if (trail.length > F.light.trail) trail.length = F.light.trail;
  }
}
