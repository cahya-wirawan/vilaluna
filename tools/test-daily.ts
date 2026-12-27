// The daily life of the animals, without a browser: node tools/test-daily.ts [--part k/n]
// Evening, night and morning of the herd, a shower at noon, a friend who sits down beside them, thunder, and how the mist-striders sleep.
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Vector3 } from 'three/webgpu';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../src/config.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import { random } from '../src/world/noise.ts';
import { standing } from '../src/world/carvedStones.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import { rootsOf } from '../src/wildlife/bark.ts';
import { Beds, bushesOf, canopiesOf, type Canopy } from '../src/wildlife/beds.ts';
import { Calm, type Visitor } from '../src/wildlife/calm.ts';
import { during, NoseMoth } from '../src/wildlife/daily.ts';
import type { Grazer } from '../src/wildlife/grazer.ts';
import { Herd } from '../src/wildlife/grazers.ts';
import { EVERYWHERE, Paths, type Spot } from '../src/wildlife/paths.ts';
import { Striders } from '../src/wildlife/striders.ts';
import { NeckWatch } from './neckWatch.ts';
import { garden, land, plan, rocks } from './testWorld.ts';

const [part, parts] = (process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '1/1').split('/').map(Number);
let failed = 0, section = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const mine = () => section++ % parts === part - 1;

const DT = 1 / 60, D = CONFIG.wildlife.daily, G = CONFIG.wildlife.grazers, apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const height = (x: number, z: number) => land.height(x, z), obstacles = [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, height), ...standing((x, z) => land.height(x, z))], paths = new Paths(land, obstacles), small = new Paths(land, obstacles, EVERYWHERE);
const level = (x: number, z: number) => watercourse().surface(x, z)?.y ?? -Infinity, { heroTree } = CONFIG.world;
/** The wood of the great tree, as far as `rootsOf` asks for it. */
const forest = await (async () => {
  await MeshoptDecoder.ready;
  const doc = await new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(new URL('../public/assets/forest.glb', import.meta.url).pathname);
  const at = doc.getRoot().listNodes().find((n) => n.getName() === 'hero_wood_lod0')!.getMesh()!.listPrimitives()[0].getAttribute('POSITION')!, p = [0, 0, 0], read = (i: number, k: number) => at.getElement(i, p)[k];
  return { scene: { getObjectByName: () => ({ geometry: { getAttribute: () => ({ count: at.getCount(), getX: (i: number) => read(i, 0), getY: (i: number) => read(i, 1), getZ: (i: number) => read(i, 2) }) } }) } } as unknown as GLTF;
})();
const roots = rootsOf(plan, forest, land), trees = (): Canopy[] => canopiesOf(plan).map((t) => (apart(t, heroTree) < 1 ? { ...t, roots } : t));
const NAMES = ['the bold one', 'its mate', 'the young one'];
/** Circles along a body, as in the game. */
const body = (g: Grazer) => [-0.95, -0.3, 0.35, 0.95].map((a) => ({ x: g.x + Math.sin(g.walker.yaw) * a * g.size, z: g.z + Math.cos(g.walker.yaw) * a * g.size, r: 0.62 * g.size }));

/** A herd, somebody who watches it, and everything that must never happen to the bodies. */
class Life {
  readonly canopies = trees();
  readonly herd = new Herd(land, paths, small, { trees: this.canopies, bushes: bushesOf(plan), level });
  readonly visitor: Visitor = { x: 0, y: 0, z: 0, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' };
  readonly calm = new Calm();
  readonly necks = [new NeckWatch(), new NeckWatch(), new NeckWatch()];
  readonly worst = { slide: 0, jump: 0, strain: 0, trunk: -9, bodies: -9 };
  /** Seconds in which a head was inside somebody else. */
  inside = 0;
  sips = 0;
  spray: number[] = [];
  hour: number;
  rain = 0;
  private readonly last = [0, 1, 2].map(() => ({ head: new Vector3(), set: false, feet: [] as Spot[], stands: [] as boolean[] }));

  constructor(hour: number, trust = 0) {
    this.hour = hour;
    const { young } = this.herd;
    young!.trust = trust;
    this.stand({ x: young!.x + 20, z: young!.z + 20 });
    for (const g of this.herd.everyone) g.onSip = () => { this.sips++; };
    this.herd.everyone.forEach((g) => { g.onSpray = (_, high) => { this.spray.push(high / g.size); }; });
  }

  get all() { return this.herd.everyone; }
  get young() { return this.herd.young!; }
  get rhythm() { return this.herd.rhythm!; }

  stand(p: Spot, sits = false): void { const v = this.visitor, at = small.nearest(p, p, 8) ?? p; Object.assign(v, { x: at.x, z: at.z, y: height(at.x, at.z), eye: sits ? 0.92 : 1.6, sitting: sits, speed: 0 }); }

  /** Until `hour`, or until `each` returns false. Gives the hour at which it ended. */
  until(hour: number, each?: (now: number) => void | false): number {
    for (const end = hour < this.hour ? hour + 24 : hour; this.hour < end;) {
      this.hour += DT / 30;
      const v = this.visitor;
      this.calm.update(DT, v.speed, v.sitting);
      v.calm = this.calm.value; v.alarm = this.calm.alarm;
      this.herd.update(DT, v, v, { hour: this.hour % 24, rain: this.rain });
      this.look();
      if (each?.(this.hour % 24) === false) break;
    }
    return (this.hour %= 24);
  }

  private look(): void {
    const { all, worst } = this;
    all.forEach((g, i) => {
      const w = g.walker, l = this.last[i], head = g.pose.at[7], stands = w.feet.map((_, k) => w.stands(k));
      if (l.set) { worst.jump = Math.max(worst.jump, head.distanceTo(l.head) / DT / (i === 2 ? 2 : 1)); w.feet.forEach((f, k) => { if (stands[k] && l.stands[k]) worst.slide = Math.max(worst.slide, apart(f, l.feet[k])); }); }
      this.necks[i].look(g.pose, w.yaw, DT, !l.set);
      l.head.copy(head); l.set = true; l.feet = w.feet.map((f) => ({ x: f.x, z: f.z })); l.stands = stands;
      worst.strain = Math.max(worst.strain, g.pose.strain);
      for (const o of obstacles) worst.trunk = Math.max(worst.trunk, o.r - apart(o, g));
      all.forEach((other, k) => {
        if (k === i) return;
        const circles = body(other);
        // The young one is slim, and slips through: its middle counts.
        if (k > i) for (const a of k === 2 ? [{ x: other.x, z: other.z, r: 0 }] : circles) for (const b of body(g)) worst.bodies = Math.max(worst.bodies, a.r + b.r - apart(a, b));
        if (head.y < other.stance.y + 1.3 * other.size && circles.some((c) => 0.5 * other.size - apart(head, c) > 0.05)) this.inside += DT;
      });
    });
  }

  /** What must hold however the day went. */
  sound(when: string): void {
    const { worst } = this;
    check(worst.slide < 0.002 && worst.strain < 0.075, `${when}: no foot slides (${(worst.slide * 1000).toFixed(1)} mm), and no leg is stretched by more than ${(worst.strain * 100).toFixed(1)} cm`);
    check(worst.jump < 3 && this.necks.every((n) => n.fine), `${when}: heads move calmly, ${worst.jump.toFixed(1)} m/s at most, and their necks bend as they should`);
    check(worst.trunk < 0.1 && worst.bodies < 0.05 && this.inside < 2.5, `${when}: nobody walks into a trunk, and they don't go through each other (bodies ${(worst.bodies * 100).toFixed(0)} cm, heads for ${this.inside.toFixed(1)} s)`);
  }
}

if (mine()) { // From the evening to the morning
  const l = new Life(19.4), { all, young, rhythm } = l, water = new Vector3(), lay: number[] = [], rose: number[] = [], drank = new Set<string>();
  const lowest = [9, 9, 9];
  let calls = 0;
  l.until(19.6);
  check(all.every((g) => !g.errand), 'before the evening nobody thinks of sleep');
  all.forEach((g) => { g.onHum = () => { if (g.bedded) calls++; }; });
  l.until(23.8, (h) => { all.forEach((g, i) => { if (g.habit === 'asleep') lay[i] ??= h; }); });
  const { nest } = rhythm, [a, b, c] = all;
  check([0, 1, 2].every((i) => lay[i] !== undefined), `all three sleep, since ${lay.map((h) => h?.toFixed(1)).join(', ')}`);
  check(nest !== null && all.every((g, i) => apart(g, nest.berths[i]) < 0.35 && apart(g, nest.tree) < Math.max(nest.tree.r, nest.tree.trunk + 6)), 'each in its place, all under the same tree');
  const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  check(apart(c, middle) < 0.75 && apart(a, b) < 3.1, `close together, ${apart(a, b).toFixed(1)} m from back to back, with the young one in the middle`);
  check(all.every((g) => g.pose.lips(new Vector3()).y - height(g.x, g.z) < 0.55), 'and their heads lie on the ground');
  const beds = all.map((g) => ({ x: g.x, z: g.z }));
  l.until(5);
  check(all.every((g, i) => g.habit === 'asleep' && apart(g, beds[i]) < 0.12) && calls === 0, 'they stay there all night, and nobody calls');
  l.until(11.6, (h) => {
    all.forEach((g, i) => {
      if (g.low < 0.05 && !g.bedded) rose[i] ??= h;
      if (g.habit === 'drinking') drank.add(NAMES[i]);
      // Lips that drink are in the water, and not above it or on the bank.
      if (g.habit === 'drinking' && g.errand?.at.water !== undefined) lowest[i] = Math.min(lowest[i], g.pose.lips(water).y - g.errand.at.water);
    });
  });
  check(rose.length === 3 && rose[2] < rose[0] && rose[0] < rose[1] - 0.15 && rose[1] < 6.4, `in the morning the young one is up first, then one after the other: ${[2, 0, 1].map((i) => rose[i]?.toFixed(2)).join(', ')}`);
  check(drank.size === 3 && l.sips >= 20 && lowest.every((h) => Math.abs(h) < 0.06), `then ${[...drank].join(', ')} drink, ${l.sips} sips, with their lips on the water (${lowest.map((h) => (h * 100).toFixed(0)).join(', ')} cm)`);
  check(all.every((g) => !g.errand) && (young.doing === 'home' || young.doing === 'visit'), 'and after that the day is their own');
  l.sound('evening to morning');
}

if (mine()) { // Places to sleep
  const rnd = random(11), beds = new Beds(land, paths, trees(), bushesOf(plan)), all: { nest: NonNullable<ReturnType<Beds['find']>>; from: Spot }[] = [];
  let looked = 0, most = 0;
  while (looked < 60) {
    const from = { x: rnd() * 90 - 45, z: rnd() * 100 - 40 };
    if (!paths.free(from.x, from.z)) continue;
    looked++;
    const t = performance.now(), nest = beds.find(from, D.nest.reach);
    most = Math.max(most, performance.now() - t);
    if (nest) all.push({ nest, from });
  }
  check(roots.length > 200, `${roots.length} spots where the great tree has a root`);
  check(all.length >= looked * 0.9, `from ${all.length} of ${looked} places on the terraces they find a bed, in ${most.toFixed(0)} ms at most`);
  const slopes = all.map(({ nest }) => { const y = nest.berths.flatMap((b) => [-1, 0, 1].map((k) => height(b.x + Math.sin(b.yaw) * k, b.z + Math.cos(b.yaw) * k))); return Math.max(...y) - Math.min(...y); });
  check(slopes.every((s) => s < 0.6), `on even ground, with ${Math.max(...slopes).toFixed(2)} m between the highest and the lowest place`);
  check(all.every(({ nest }) => nest.berths.every((b, i) => obstacles.every((o) => apart(o, b) > o.r + (i === 2 ? 0.25 : 0.55)))), 'and no trunk or stone in it');
  check(all.every(({ nest }) => nest.berths.every((b) => (nest.tree.roots ?? []).every((r) => apart(r, b) > 0.45))), 'nor a root under a belly');
  const green = all.map(({ nest }) => land.fertility(nest.berths[2].x, nest.berths[2].z));
  check(green.filter((g) => g > 0.45).length >= green.length * 0.7, `most of them are green (${green.filter((g) => g > 0.45).length} of ${green.length})`);
  const same = all.filter(({ nest, from }) => { const a = rnd() * 6.28, other = paths.nearest({ x: from.x + Math.sin(a) * 18, z: from.z + Math.cos(a) * 18 }, from, 8) ?? from, again = beds.find(other, D.nest.reach, nest); return again?.tree === nest.tree; }).length;
  check(same >= all.length * 0.9, `and the next evening they go back to the same tree (${same} of ${all.length})`);
}

if (mine()) { // A shower at noon
  const l = new Life(11.9), { all, young } = l;
  l.until(12);
  l.rain = 0.8;
  let two = 0;
  const all3 = l.until(17, () => { if (all.slice(0, 2).every((g) => g.habit === 'sheltered')) two ||= l.hour; return all.every((g) => g.habit === 'sheltered') ? false : undefined; });
  check(two > 0 && all3 < 16, `when it rains, both stand under a tree after ${((two - 12) * 30).toFixed(0)} s, and the young one after ${((all3 - 12) * 30).toFixed(0)} s`);
  const { tree } = l.rhythm.nest!;
  check(all.every((g) => apart(g, tree) < tree.r + 0.6), 'and are out of the rain there');
  l.until(all3 + 0.5);
  check(all.every((g) => g.habit === 'sheltered' && g.low < 0.02), 'they wait on their feet');
  l.rain = 0;
  const shook = new Set<number>(), order: number[] = [];
  l.until(all3 + 2.2, () => { all.forEach((g, i) => { if (g.habit === 'shaking' && !shook.has(i)) { shook.add(i); order.push(i); } }); });
  check(shook.size === 3 && order[0] === 0 && order[2] === 1, `afterwards they shake themselves dry: ${order.map((i) => NAMES[i]).join(', ')}`);
  check(l.spray.length >= 36 && l.spray.every((h) => h > 1.4 && h < 2.4), `${l.spray.length} times drops fly off a wet back`);
  check(all.every((g) => !g.errand) && young.doing === 'home', 'and then they go their ways');
  l.sound('rain');
}

if (mine()) { // A friend sits down beside them at night
  const l = new Life(22, 0.9), { all, young, rhythm, visitor } = l;
  l.stand({ x: 200, z: -60 });
  l.until(22.2);
  check(all.every((g) => g.habit === 'asleep'), 'whoever comes at night finds them asleep');
  const bed = rhythm.nest!.berths[2], seat = small.nearest({ x: bed.x - Math.sin(bed.yaw + 0.4) * 4.8, z: bed.z - Math.cos(bed.yaw + 0.4) * 4.8 }, bed, 4)!;
  visitor.yaw = Math.atan2(seat.x - bed.x, seat.z - bed.z);
  l.stand(seat, true);
  const near = l.until(24.6, () => (young.doing === 'rest' && apart(young, visitor) < 3 && young.low > 0.6 && young.drowsy > 0.9 ? false : undefined)), seconds = ((near < 12 ? near + 24 : near) - 22.2) * 30;
  const side = Math.abs(Math.atan2(Math.sin(Math.atan2(visitor.x - young.x, visitor.z - young.z) - visitor.yaw), Math.cos(Math.atan2(visitor.x - young.x, visitor.z - young.z) - visitor.yaw)));
  check(seconds < 60 && apart(young, visitor) < 2.6, `beside a friend the young one lies down, ${apart(young, visitor).toFixed(1)} m away, and is asleep after ${seconds.toFixed(0)} s`);
  check(side > 0.85 && side < 2, `at their side, ${((side * 180) / Math.PI).toFixed(0)} degrees from where they look, so that they see the others`);
  check(all.slice(0, 2).every((g) => g.habit === 'asleep'), 'the grown ones sleep on');
  l.until(1);
  visitor.sitting = false;
  l.stand({ x: seat.x - Math.sin(bed.yaw) * 5, z: seat.z - Math.cos(bed.yaw) * 5 });
  l.until(3.5);
  check(apart(young, bed) < 0.4 && young.habit === 'asleep', 'and when they go, it goes back to bed');
  l.sound('a friend at night');
}

if (mine()) { // A stranger, somebody in a hurry, and a night that ends at once
  const l = new Life(23), { all, young, rhythm, visitor } = l;
  l.stand({ x: 200, z: -60 });
  l.until(23.1);
  const bed = rhythm.nest!.berths[2], at = (d: number, turn: number) => small.nearest({ x: bed.x - Math.sin(bed.yaw + turn) * d, z: bed.z - Math.cos(bed.yaw + turn) * d }, bed, 4)!;
  l.stand(at(6, 0.5), true);
  l.until(0.6);
  check(young.habit === 'asleep' && apart(young, bed) < 0.3, 'for a stranger nobody gets up');
  visitor.sitting = false;
  const from = at(8, 0.9), to = at(8, -0.9);
  let up = 0, left = false;
  for (let i = 0; i <= 60 * 5; i++) {
    const k = i / 300, x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k;
    Object.assign(visitor, { x, z, y: height(x, z), speed: i < 300 ? apart(from, to) / 5 : 0 });
    l.until((l.hour + DT / 30) % 24 || 24, () => false);
    up = Math.max(up, ...all.map((g) => (g.drowsy < 0.5 ? 1 : 0)));
    left ||= all.some((g) => g.mood === 'leave');
  }
  check(up === 1 && !left, 'when somebody hurries past, heads go up, but nobody runs away');
  visitor.speed = 0;
  l.stand(at(20, 0.5));
  l.until(2);
  check(all.every((g) => g.habit === 'asleep'), 'and they fall asleep again');
  // Morning all at once: somebody far away has turned the time.
  l.stand({ x: 200, z: -60 });
  l.hour = 11;
  l.until(11.01);
  check(all.every((g) => !g.errand && g.low === 0), 'after a jump in time they are where the hour wants them');
  l.hour = 0;
  l.until(0.02);
  check(all.every((g) => g.habit === 'asleep'), 'at midnight as well');
}

if (mine()) { // Trees of the player's own, thunder, and somebody large above them
  const l = new Life(22.5), { all, rhythm, canopies } = l;
  l.stand({ x: 200, z: -60 });
  l.until(22.6);
  const first = rhythm.nest!, own: Canopy = { x: first.berths[0].x, z: first.berths[0].z, r: 3.4, trunk: 0.3, own: true };
  canopies.push(own);
  rhythm.changed(own, false);
  check(rhythm.nest === null && rhythm.phase === 'roam', 'a tree that is planted in their bed wakes them');
  l.until(4);
  const second = rhythm.nest;
  check(second !== null && second.berths.every((b) => apart(b, own) > 0.8) && all.every((g) => g.habit === 'asleep'), 'they find another place, and sleep there');
  if (second) {
    const other: Canopy = { x: second.tree.x + 60, z: second.tree.z, r: 3, trunk: 0.3 };
    rhythm.changed(other, true);
    check(rhythm.nest === second, 'what happens to other trees doesn\'t matter to them');
  }
  const up = () => all.filter((g) => g.drowsy < 0.6 || g.mood === 'gaze').length;
  let most = 0;
  rhythm.heed({ x: 300, y: 90, z: 0 });
  l.until((l.hour + 0.2) % 24, () => { most = Math.max(most, up()); });
  check(most >= 2, `thunder makes ${most} of them lift their heads`);
  l.until((l.hour + 0.7) % 24);
  check(all.every((g) => g.drowsy > 0.9), 'for a moment');
  // By day the great ray flies over.
  const d = new Life(10), looks = new Set<number>(), g = d.all[0];
  d.until(10.1);
  let turned = 9, since = 0;
  for (let t = 0; t < 12; t += DT) {
    const flyer = { x: g.x - 45 + t * 7, y: g.y + 26, z: g.z - 12 };
    d.herd.update(DT, d.visitor, d.visitor, { hour: 10.1, rain: 0 }, flyer);
    d.all.forEach((a, i) => { if (a.mood === 'gaze') looks.add(i); });
    since = g.mood === 'gaze' ? since + DT : 0;
    if (since > 2) { const h = g.pose.at[7], to = new Vector3(flyer.x - h.x, flyer.y - h.y, flyer.z - h.z).normalize(), look = new Vector3(0, 0, -1).applyQuaternion(g.pose.turn[7]); turned = Math.min(turned, look.angleTo(to)); }
  }
  check(looks.size >= 1 && (turned === 9 || turned < 0.9), `the great ray makes ${looks.size} of them look up${turned < 9 ? `, ${((turned * 180) / Math.PI).toFixed(0)} degrees past it at best` : ''}`);
}

if (mine()) { // A moth on a nose
  const l = new Life(23), { all, visitor } = l, moth = new NoseMoth(random(3));
  l.stand({ x: 200, z: -60 });
  l.until(23.05);
  const g = all[0];
  l.stand({ x: g.x + 6, z: g.z + 6 });
  let landed = 0, tickled = false, seats = 0, off = 0;
  const nose = new Vector3();
  l.until(2.5, () => {
    moth.update(DT, all, visitor, (at) => { if (at && moth.who) { seats += DT; off = Math.max(off, at instanceof Vector3 ? at.distanceTo(moth.who.pose.nose(nose)) : 1); } return at ? 12 : -1; });
    if (moth.who) landed ||= l.hour;
    if (landed && !moth.who && all.some((a) => a.bedded && a.drowsy < 0.7)) tickled = true;
  });
  check(landed > 0 && seats > 40 && off < 1e-6, `at night a moth sits on a sleeping nose, and stays on it for ${seats.toFixed(0)} s in all`);
  check(tickled && all.every((a) => a.bedded), 'then the sleeper blinks, and it flies on');
  l.stand({ x: 200, z: -60 });
  const before = seats;
  l.until(3.4, () => { moth.update(DT, all, visitor, (at) => { if (at) seats += DT; return at ? 12 : -1; }); });
  check(seats - before < 40, 'where nobody is, there is no moth either');
}

if (mine()) { // The mist-striders
  const S = CONFIG.wildlife.striders, N = D.striders, striders = new Striders(land, level, obstacles), v: Visitor = { x: 200, y: 0, z: 200, eye: 1.6, yaw: 0, speed: 0, calm: 1, alarm: 0, sitting: true, level: 'land' };
  const last = striders.all.map(() => ({ feet: [] as Spot[], stands: [] as boolean[] })), legs = striders.all.map(() => new Set<number>());
  let slide = 0, strain = 0, sang = 0, deep = 0, shallow = 9, ups = 0, hour = 20.5;
  striders.all.forEach((s) => { s.onCall = () => { sang++; }; });
  const run = (to: number, each?: () => void) => {
    for (const end = to < hour ? to + 24 : to; hour < end;) {
      hour += DT / 30;
      striders.update(DT, v, hour % 24);
      striders.all.forEach((s, i) => {
        const w = s.walker, l = last[i], stands = w.feet.map((_, k) => w.stands(k));
        if (l.stands.length) w.feet.forEach((f, k) => { if (stands[k] && l.stands[k]) slide = Math.max(slide, apart(f, l.feet[k])); });
        l.feet = w.feet.map((f) => ({ x: f.x, z: f.z })); l.stands = stands;
        strain = Math.max(strain, s.pose.strain ?? 0);
        if (s.tucked) { legs[i].add(stands.indexOf(false)); ups = Math.max(ups, stands.filter((x) => !x).length); }
      });
      each?.();
    }
    hour %= 24;
  };
  run(22.6);
  check(striders.all.every((s) => s.mood === 'sleep'), 'the mist-striders are asleep at half past ten');
  striders.all.forEach((s) => { const d = level(s.x, s.z) - height(s.x, s.z); deep = Math.max(deep, d); shallow = Math.min(shallow, d); });
  check(shallow > -0.02 && deep < N.depth[1] + 0.15, `in shallow water, ${shallow.toFixed(2)} to ${deep.toFixed(2)} m deep`);
  sang = 0;
  run(5);
  check(sang === 0, 'at night they are silent');
  check(ups === 1 && legs.every((l) => l.size >= 2), `each with one leg drawn up, and now and then with another one (${legs.map((l) => l.size).join(', ')} different legs)`);
  // Somebody hums close by.
  const s = striders.all[0];
  Object.assign(v, { x: s.x + 5, z: s.z, y: s.y });
  hour = 1;
  striders.hear(v);
  let answered = false;
  run(1.4, () => { answered ||= striders.all.some((q) => q.mood === 'call'); });
  check(answered, 'a hum close by wakes one of them, and it answers');
  Object.assign(v, { x: 200, z: 200, calm: 0 });
  run(3.4);
  check(striders.all.filter((q) => q.mood === 'sleep').length === 3, `and later they all sleep again (${striders.all.map((q) => q.mood).join(', ')})`);
  hour = 5;
  sang = 0;
  run(6.6);
  check(striders.all.every((q) => q.mood !== 'sleep' && q.walker.ready) && sang > 0, `in the morning they put the leg down and sing (${sang} calls)`);
  check(slide < 0.002, `no foot slides, ${(slide * 1000).toFixed(1)} mm at most`);
  void S; void strain;
}

if (mine()) { // Hours that go past midnight
  check(during(23, [19.7, 5.1]) && during(3, [19.7, 5.1]) && !during(12, [19.7, 5.1]) && during(7, [5.1, 9]) && !during(4, [5.1, 9]), 'the night goes past midnight');
  check(G.young.night.bed > 0 && D.wakes[0] > 3, 'and there is time between those who wake');
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
