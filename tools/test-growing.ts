// The young grazer grows up, a bud opens at dawn, and somebody small comes out of it: node tools/test-growing.ts [--part k/n]
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import { shapeBud } from '../src/world/budShape.ts';
import { upright } from '../src/world/lamps.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import { bushesOf, canopiesOf, ringAround, rowOf } from '../src/wildlife/beds.ts';
import { Calm, type Visitor } from '../src/wildlife/calm.ts';
import { ageOf, buildOf, GROWN, habitsOf, littleBuild, maturity, recallChildhood, stageOf } from '../src/wildlife/childhood.ts';
import { Cradle } from '../src/wildlife/cradle.ts';
import type { Grazer } from '../src/wildlife/grazer.ts';
import { Herd } from '../src/wildlife/grazers.ts';
import { EVERYWHERE, Paths, type Spot } from '../src/wildlife/paths.ts';
import { NeckWatch } from './neckWatch.ts';
import { garden, land, plan, rocks } from './testWorld.ts';

const [part, parts] = (process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '1/1').split('/').map(Number);
let failed = 0, section = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const mine = () => section++ % parts === part - 1;

const DT = 1 / 60, B = CONFIG.bud, G = CONFIG.wildlife.grazers, Y = G.young, apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const height = (x: number, z: number) => land.height(x, z), obstacles = [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, height), ...upright(height)], level = (x: number, z: number) => watercourse().surface(x, z)?.y ?? -Infinity;
const NAMES = ['the bold one', 'its mate', 'the young one', 'the little one'];
/** Circles along a body, as in the game. */
const body = (g: Grazer) => [-0.95, -0.3, 0.35, 0.95].map((a) => ({ x: g.x + Math.sin(g.walker.yaw) * a * g.size, z: g.z + Math.cos(g.walker.yaw) * a * g.size, r: 0.62 * g.size }));

/** A herd at a certain age, somebody who walks with it, the clock, and everything that must never happen to the bodies. */
class Life {
  readonly paths = new Paths(land, obstacles);
  readonly small = new Paths(land, obstacles, EVERYWHERE);
  readonly herd = new Herd(land, this.paths, this.small, { trees: canopiesOf(plan), bushes: bushesOf(plan), level });
  readonly cradle = new Cradle(this.herd, [this.paths, this.small], height);
  readonly visitor: Visitor = { x: 0, y: 0, z: 0, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' };
  readonly calm = new Calm();
  readonly necks = NAMES.map(() => new NeckWatch());
  readonly worst = { slide: 0, jump: 0, strain: 0, trunk: -9, bodies: -9, player: 9, grows: 0 };
  /** Where bodies came closest: who, when, and what they did. */
  close = '';
  news: string[] = [];
  hour: number;
  day: number;
  rain = 0;
  buds = false;
  private readonly last = NAMES.map(() => ({ head: new Vector3(), set: false, feet: [] as Spot[], stands: [] as boolean[], size: 0 }));

  constructor(hour: number, day: number, kept: { visits?: number; dawns?: number; little?: number | null; bud?: number } = {}) {
    this.hour = hour; this.day = day;
    const { young } = this, { visits = 9, dawns = 7, little = null, bud } = kept;
    young.trust = 1;
    young.visits = visits;
    this.cradle.restore({ dawns, little, bud: bud === undefined ? null : { days: bud, place: 0, seen: false } });
    young.grow(ageOf(visits, 0, dawns));
    if (little !== null) this.little.restore(little, young);
    for (const [k, v] of Object.entries({ onStage: 'stage', onSprout: 'sprout', onSeen: 'seen', onVigil: 'vigil', onOpen: 'open', onFeet: 'feet' })) (this.cradle as unknown as Record<string, unknown>)[k] = (x: unknown) => this.news.push(typeof x === 'string' ? `${v} ${x}` : v);
    this.leave();
  }

  /** The player is far away. */
  leave(): void { this.stand({ x: 118, z: -40 }); }

  get all() { return this.herd.everyone; }
  get young() { return this.herd.young!; }
  get little() { return this.herd.little!; }
  get rhythm() { return this.herd.rhythm!; }

  stand(p: Spot, sits = false): void { const v = this.visitor, at = this.small.nearest(p, p, 8) ?? p; Object.assign(v, { x: at.x, z: at.z, y: height(at.x, at.z), eye: sits ? 0.92 : 1.6, sitting: sits, speed: 0 }); }

  step(): void {
    this.hour += DT / 30;
    if (this.hour >= 24) { this.hour -= 24; this.day++; }
    const v = this.visitor;
    this.calm.update(DT, v.speed, v.sitting);
    v.calm = this.calm.value; v.alarm = this.calm.alarm;
    this.cradle.update(DT, { hour: this.hour, day: this.day, buds: this.buds }, v);
    this.herd.update(DT, v, v, { hour: this.hour, rain: this.rain });
    this.look();
  }

  /** Until `hour`, or until `each` returns false. */
  until(hour: number, each?: () => void | false): number {
    for (let left = Math.round((((hour - this.hour + 24) % 24) * 30) / DT); left > 0; left--) { this.step(); if (each?.() === false) break; }
    return this.hour;
  }
  run(seconds: number, each?: () => void | false): number { for (let t = 0; t < seconds; t += DT) { this.step(); if (each?.() === false) return t; } return seconds; }

  /** The player walks along a way. */
  walk(path: readonly Spot[], speed: number, each?: () => void | false): void {
    const v = this.visitor;
    for (const p of path) for (;;) {
      const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz), on = Math.min(d, speed * DT);
      if (d < 0.05) break;
      const x = v.x + (dx / d) * on, z = v.z + (dz / d) * on;
      Object.assign(v, { speed, yaw: Math.atan2(-dx, -dz), x, z, y: height(x, z), sitting: false, eye: 1.6 });
      this.step();
      if (each?.() === false) { v.speed = 0; return; }
    }
    v.speed = 0;
  }

  private look(): void {
    const { all, worst, visitor: v } = this;
    all.forEach((g, i) => {
      const w = g.walker, l = this.last[i], head = g.pose.at[7], stands = w.feet.map((_, k) => w.stands(k)), away = l.set && head.distanceTo(l.head) > 1;
      if (!Number.isFinite(head.x + head.y + head.z)) throw new Error(`${NAMES[i]}: not a number`);
      if (l.set && !away) {
        worst.jump = Math.max(worst.jump, head.distanceTo(l.head) / DT / (i > 1 ? 2 : 1));
        worst.grows = Math.max(worst.grows, Math.abs(g.size - l.size));
        w.feet.forEach((f, k) => { if (stands[k] && l.stands[k]) worst.slide = Math.max(worst.slide, apart(f, l.feet[k])); });
      }
      this.necks[i].look(g.pose, w.yaw, DT, !l.set || away);
      l.head.copy(head); l.set = true; l.size = g.size; l.feet = w.feet.map((f) => ({ x: f.x, z: f.z })); l.stands = stands;
      worst.strain = Math.max(worst.strain, g.pose.strain);
      for (const o of obstacles) worst.trunk = Math.max(worst.trunk, o.r - apart(o, g));
      // People don't walk through animals: only those count who stand still.
      if (v.speed === 0) for (const b of body(g)) worst.player = Math.min(worst.player, apart(b, v) - b.r);
      all.forEach((other, k) => {
        if (k <= i) return;
        // Whoever is small is slim, and slips through between the others.
        for (const a of body(other)) for (const b of body(g)) {
          const deep = a.r * (k > 2 ? 0.5 : 1) + b.r - apart(a, b);
          if (deep > worst.bodies) { worst.bodies = deep; this.close = `${NAMES[i]} (${g.mood}) and ${NAMES[k]} (${(other as { doing?: string }).doing ?? other.mood}, ${other.mood}) at ${this.hour.toFixed(1)}`; }
        }
      });
    });
  }

  /** What must hold however the days went. */
  sound(when: string): void {
    const { worst } = this, { necks } = this;
    // The smaller somebody is, the quicker they can turn.
    const bent = necks.filter((n, i) => !n.fine && !(i === 3 && n.worst.bend < 60 && n.worst.twist < 25 && n.worst.speed < 400));
    check(worst.slide < 0.002, `${when}: feet stay where they are (${(worst.slide * 1000).toFixed(1)} mm)`);
    check(worst.jump < 3.2, `${when}: heads move smoothly (${worst.jump.toFixed(1)} m/s at most)`);
    check(worst.strain < 0.06, `${when}: legs hardly stretch (${(worst.strain * 100).toFixed(1)} cm)`);
    check(worst.trunk < -0.25, `${when}: nobody walks through a trunk or a boulder (${(-worst.trunk).toFixed(2)} m)`);
    check(worst.bodies < 0.3, `${when}: nobody walks through anybody else (${(worst.bodies * 100).toFixed(0)} cm deep at most: ${this.close})`);
    check(worst.grows < 5e-5, `${when}: nobody is seen growing (${(worst.grows * 1000 / DT).toFixed(2)} mm per second)`);
    check(!bent.length, `${when}: necks are even curves (${bent.map((n) => `${NAMES[this.necks.indexOf(n)]}: ${n.text}`).join('; ') || 'all of them'})`);
  }
}
const way = (life: Life, from: Spot, to: Spot): Spot[] => { const goal = life.small.nearest(to, to, 8), path = goal && life.small.route(from, goal, 420); if (!path) throw new Error(`no way to ${to.x}, ${to.z}`); return path; };

if (mine()) {
  console.log('-- how it ages');
  const ages = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(buildOf);
  check(ages.every((b, i) => !i || (b.size > ages[i - 1].size && b.head < ages[i - 1].head && b.moss >= ages[i - 1].moss)), `it grows all the time, from ${ages[0].size} to ${ages[8].size}, and its head becomes smaller for its size`);
  check(ages[4].size === Y.grow.size && ages[4].head === Y.grow.head && ages[0].size === Y.size, 'as a child it is as large as it always was');
  check(ages[8].size < G.size[1] && ages[8].size > 0.9 * G.size[1], 'grown up it is nearly as large as the smaller one of the grown ones');
  check(Math.min(...ages.map((b) => b.slim)) < 0.93 && ages[4].slim < ages[8].slim, 'half grown it is lanky');
  check(ageOf(0, 0, 0) === 0 && ageOf(50, 7, 0) === 1 && ageOf(50, 7, 100) === 2, 'visits and secrets make it a big child, only mornings make it a grown one');
  check(stageOf(ageOf(9, 0, 1)) === 'child' && stageOf(ageOf(9, 0, 3)) === 'half' && stageOf(ageOf(9, 0, 7)) === 'grown', 'the stages come one after the other');
  const year = CONFIG.seasons.days * 4, first = Array.from({ length: 3 * year }, (_, d) => d).find((d) => ageOf(3, 4, d) >= 1.95)!;
  check(first < year - 2, `whoever makes friends with it in the first days sees it grown up before the first year is over (${first} days of ${year})`);
  const [child, old] = [habitsOf(0), habitsOf(2)];
  check(child.stray === Y.stray && child.within === Y.showWithin && old.stray > child.stray * 1.5 && old.plays > 2, 'grown up it goes further, and plays less');
  const little = [0, 1, 3, 8, 14, 40].map(littleBuild);
  check(little[0].size < 0.4 && little.every((b, i) => !i || b.size >= little[i - 1].size) && little[5].size === little[4].size && little[5].size === Y.grow.size && maturity(9, 0) === 1, 'the little one begins smaller than the young one ever was, and stays a child');
  const row = rowOf({ young: 0.8, little: 0.64 }), sizes = [...G.size, 0.8, 0.64], order = row.map((at, i) => ({ at, half: 0.62 * sizes[i] })).sort((p, q) => p.at - q.at);
  check(order.every((o, i) => !i || o.at - order[i - 1].at > o.half + order[i - 1].half + 0.2), `four of them have room beside each other (${(order[3].at - order[0].at).toFixed(1)} m)`);
  check(rowOf({ young: 0.6, little: 0 }).join() === [-CONFIG.wildlife.daily.nest.beside[0], CONFIG.wildlife.daily.nest.beside[1], 0].join(), 'as long as it is a child, all three lie as they always did');
}

if (mine()) {
  console.log('-- what is kept of it');
  const nothing = { dawns: 0, little: null, bud: null }, same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), bud = { days: 1.2, place: 1, seen: true };
  check([undefined, null, 7, 'x', [], {}, { dawns: -3 }, { dawns: 1.5, little: 'a' }, { dawns: NaN, bud: 4 }, { bud: { days: 'x', place: 0 } }, { bud: { days: -1, place: 0 } }, { bud: { days: 1, place: 99 } }, { bud: { days: 1, place: -1 } }, { bud: { days: 1, place: 'length' } }, { little: Infinity }].every((k) => same(recallChildhood(k, false), nothing)), 'a forest from before, and anything that makes no sense, begins with a child');
  check(same(recallChildhood({ dawns: 9, bud, little: null }, false), { dawns: 9, little: null, bud }), 'a page that is loaded again changes nothing');
  check(same(recallChildhood({ dawns: 9, bud, little: null }, true), { dawns: 10, little: null, bud: { ...bud, days: B.days } }), 'a morning has passed for whoever comes back later, and the bud waits for them');
  check(same(recallChildhood({ dawns: 9, bud, little: 3 }, true), { dawns: 10, little: 4, bud: null }), 'the little one gets older as well, and there is no bud beside it');
  check(recallChildhood({ dawns: 1e300, bud: null, little: 1e300 }, true).dawns < 1e6, 'no number is too large');
  const l = new Life(12, 4, { visits: 0, dawns: 0 }), c = l.cradle, away = { x: c.at.x + 9.5, z: c.at.z };
  c.restore({ dawns: Math.ceil(2 / Y.older.dawn), bud: { days: B.days, place: 0, seen: true }, little: null });
  check(l.young.grownUp && l.young.size > 0.78, `it can be grown up at once, as the guided walk needs it (${l.young.age.toFixed(2)} of ${GROWN})`);
  l.hour = 4.45;
  c.gather(4.45, away);
  check(l.all.every((g) => g.bedded && g.low > 0.7 && Math.abs(apart(g, c.at) - B.wide - B.vigil.nose * g.size) < 0.6), `and all of them can lie around the bud at once (${l.all.map((g) => `${apart(g, c.at).toFixed(1)} m, ${g.bedded ? 'in bed' : 'up'}, ${g.low.toFixed(2)} low`).join('; ')})`);
  c.restore(nothing);
  // The first moment of a game that begins at night, and a day on which somebody moves the time to the evening all at once.
  for (const [from, to] of [[22, 22], [3, 3], [10, 22], [10.5, 4.6]]) {
    const n = new Life(from, 8, { dawns: 9, bud: B.days + 0.02 - ((B.dawn - from + 24) % 24) / 24 }), b = n.cradle;
    if (to !== from) { n.run(3); if (to < from) n.day++; n.hour = to; }
    n.run(0.5);
    const lie = n.all.every((g) => g.bedded && Math.abs(apart(g, b.at) - B.wide - B.vigil.nose * g.size) < 0.6);
    if (from !== 10.5) n.until(5.4);
    check(lie && n.news.includes('vigil'), `${from === to ? `the game begins at ${from}:00` : `the time moves from ${from} to ${to}`}: they lie around the bud at once`);
    if (from !== 10.5) check(n.news.includes('open') && n.little.here, 'and at dawn it opens');
  }
  check(!l.young.grownUp && c.state === 'none' && c.body === null && !l.little.here && l.young.size < 0.6, 'afterwards it is a child again, without a bud');
  const { position, part: kinds, index } = shapeBud(), points = position.length / 3;
  check(kinds.length === points * 4 && index.every((i) => i < points) && [...position, ...kinds].every(Number.isFinite) && index.length / 3 < 6000, `every part of the bud is whole (${index.length / 3} triangles)`);
}

if (mine()) {
  console.log('-- a day with the grown one');
  const l = new Life(18.9, 4);
  check(l.young.grownUp && l.young.stage === 'grown' && Math.abs(l.young.size - Y.older.size) < 0.01, `it is ${l.young.size} large`);
  let quiet = 0;
  l.until(4.5, () => { if (l.all.every((g) => g.habit === 'asleep')) quiet += DT; });
  check(quiet > 60, `all three sleep side by side (${quiet.toFixed(0)} s)`);
  let drank = 0;
  l.until(11, () => { if (l.young.habit === 'drinking') drank += DT; });
  check(drank > 3, `it drinks beside them (${drank.toFixed(0)} s)`);
  l.rain = 1;
  let dry = 0;
  l.until(14, () => { if (l.young.habit === 'sheltered') dry += DT; });
  check(dry > 10, `and waits with them for the end of the rain (${dry.toFixed(0)} s)`);
  l.sound('grown up');
}

if (mine()) {
  console.log('-- a walk with the grown one');
  const l = new Life(12, 4), v = l.visitor;
  l.stand({ x: l.young.x + 4, z: l.young.z + 3 });
  l.run(6);
  let far = 0;
  for (const to of [{ x: 2, z: 34 }, { x: 20, z: 10 }, { x: 34, z: 16 }]) l.walk(way(l, v, to), 1.9, () => { far = Math.max(far, apart(l.young, v)); });
  check(far < 14, `it keeps up with a friend (${far.toFixed(1)} m behind at most)`);
  l.stand(v, true);
  l.run(25);
  check(l.young.doing === 'rest' && l.young.low > 0.4, `it lies down beside somebody who sits (${l.young.doing}, ${apart(l.young, v).toFixed(1)} m away)`);
  check(l.worst.player > 0.1, `and never walks into them (${l.worst.player.toFixed(2)} m)`);
  l.sound('with a friend');
}

if (mine()) {
  console.log('-- the bud');
  const l = new Life(4.9, 8), c = l.cradle, b = c.at;
  l.until(7);
  check(c.state === 'none' && l.young.dawns === 8, 'nothing sprouts before the time of buds, but a morning counts');
  l.buds = true;
  l.until(5); l.until(7);
  check(c.state === 'grows' && l.news.includes('sprout') && c.size < 0.3, `in the time of buds it comes up at dawn (${(c.size * B.tall).toFixed(1)} m high)`);
  // The young one leads its friend there.
  l.stand({ x: l.young.x + 3, z: l.young.z + 2 });
  const v = l.visitor;
  l.young.sights = () => (c.state === 'grows' && !c.seen ? [{ x: b.x, z: b.z, name: 'bud', urgent: true }] : []);
  l.run(3);
  let leads = false;
  const there = way(l, v, { x: 2, z: 34 });
  l.walk(there, 1.7, () => { leads ||= l.young.doing === 'lead'; if (leads) return false; });
  check(leads, 'the grown one wants to show it to its friend at once');
  for (let i = 0; i < 90 && !c.seen; i++) l.walk([{ x: v.x + (l.young.x - v.x) * 0.3, z: v.z + (l.young.z - v.z) * 0.3 }], 1.7), l.run(0.4);
  check(c.seen, `and brings them there (${apart(v, b).toFixed(1)} m away)`);
  check(ringAround({ ...b, r: B.wide }, l.all.slice(0, 3), l.paths, l.small) !== null, 'there is room for three around it');
  const size: number[] = [];
  l.until(17, () => { size.push(c.size); });
  check(size.at(-1)! > size[0] + 0.2 && size.every((s, i) => !i || s >= size[i - 1]), `it grows by the hour (${(size[0] * B.tall).toFixed(1)} to ${(size.at(-1)! * B.tall).toFixed(1)} m)`);
  l.until(4.5);
  check(!l.news.includes('vigil'), 'in the first night the grazers sleep under their tree');
  l.stand({ x: b.x + 5, z: b.z - 5 });
  l.until(17);
  check(c.state === 'grows', 'it takes its time');
  l.until(3);
  check(l.news.includes('vigil') && l.all.every((g) => g.bedded && Math.abs(apart(g, b) - B.wide - B.vigil.nose * g.size) < 0.6), `in the last night all of them lie around it (${l.all.map((g) => apart(g, b).toFixed(1)).join(', ')} m)`);
  const nose = Math.min(...l.all.map((g) => apart(g.pose.lips(new Vector3()), b)));
  check(nose > 1.75, `with their noses close to it, not in it (${nose.toFixed(2)} m)`);
  l.until(5.3);
  check(l.all.every((g) => g.drowsy < 0.6 && g.low > 0.3), 'before dawn they lift their heads, and stay where they are');
  l.until(5.5, () => { if (l.news.includes('open')) return false; });
  check(l.news.includes('open') && l.little.here && l.little.size < 0.4 && c.open < 0.05, 'at dawn it opens, and somebody small lies in it');
  let out = 0;
  l.run(B.wakes.stirs, () => { for (const p of [7, 2, 0, 1, 13]) out = Math.max(out, Math.hypot(l.little.pose.at[p].x - b.x, l.little.pose.at[p].z - b.z)); });
  check(out < B.wide * 0.95, `asleep it fits into the bud (${out.toFixed(2)} m from the middle)`);
  check(c.open === 1 && l.little.low > 0.5 && l.little.drowsy > 0.5, 'it sleeps until the petals lie on the ground');
  l.run(B.wakes.walks - B.wakes.stirs + 1);
  check(l.little.awakening === null && l.little.low < 0.1 && l.news.includes('feet'), 'it stands up');
  l.run(60);
  check(l.all.every((g) => g.low < 0.1) && l.rhythm.vigil === null, 'then the day begins for all of them');
  check(apart(l.little, l.young) < 9, `and it keeps to the young one that has grown up (${apart(l.little, l.young).toFixed(1)} m)`);
  l.leave();
  l.until(4);
  check(l.rhythm.nest!.berths.length === 4 && l.little.habit === 'asleep', 'in the next night it sleeps between them');
  const { kept } = c;
  check(kept.bud === null && kept.little === 0 && kept.dawns === 11 && c.state === 'flower', `all of it can be kept (${JSON.stringify(kept)})`);
  l.sound('with the bud');
}

if (mine()) {
  console.log('-- days with four of them');
  const l = new Life(18.8, 14, { dawns: 20, little: 4 });
  let quiet = 0, drank = 0, far = 0;
  l.until(4.5, () => { if (l.all.every((g) => g.bedded && g.low > 0.4)) quiet += DT; });
  check(quiet > 50, `all four sleep side by side (${quiet.toFixed(0)} s)`);
  l.until(11, () => { if (l.little.habit === 'drinking') drank += DT; far = Math.max(far, apart(l.little, l.young)); });
  check(drank > 3, `the little one drinks beside its mother (${drank.toFixed(0)} s)`);
  check(far < 24, `it is never far from the grown child (${far.toFixed(1)} m)`);
  l.sound('four of them');
}

if (mine()) {
  console.log('-- a walk with two of them');
  const l = new Life(12, 14, { dawns: 20, little: 2 }), v = l.visitor;
  l.stand({ x: l.young.x + 4, z: l.young.z + 3 });
  l.run(8);
  let far = 0;
  for (const to of [{ x: 2, z: 34 }, { x: 20, z: 10 }, { x: 34, z: 16 }, { x: 14, z: 24 }]) l.walk(way(l, v, to), 1.9, () => { far = Math.max(far, apart(l.little, v)); });
  check(far < 20, `both of them walk with a friend (the little one ${far.toFixed(1)} m behind at most)`);
  l.stand(v, true);
  // The grown ones come to see them as well, and then the smaller ones move over.
  const side = l.run(70, () => { if (l.little.low > 0.4 && l.young.low > 0.4) return false; });
  check(side < 60 && apart(l.little, v) < 5 && apart(l.young, v) < 5, `they lie down beside somebody who sits (after ${side.toFixed(0)} s, ${apart(l.young, v).toFixed(1)} and ${apart(l.little, v).toFixed(1)} m away)`);
  l.little.turnTo(v);
  check(l.herd.touch(l.little, v) === true, 'the little one likes to be touched');
  l.run(6);
  check(l.worst.player > 0.05, `nobody walks into them (${l.worst.player.toFixed(2)} m)`);
  l.sound('with a friend');
}

console.log(failed ? `FAIL  ${failed} of them failed` : 'all of them hold');
process.exit(failed ? 1 : 0);
