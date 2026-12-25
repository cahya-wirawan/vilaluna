// Lives with the animals for a while, without a browser: node tools/test-animals.ts [--part k/n]
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import type { ForestPlan } from '../src/world/forestPlan.ts';
import { unpackMap } from '../src/world/packed.ts';
import { Land } from '../src/world/land.ts';
import { stoneBodies, stoneSpots } from '../src/world/stoneCircle.ts';
import type { RockRow } from '../src/world/rocks.ts';
import { Calm, type Visitor } from '../src/wildlife/calm.ts';
import type { Grazer } from '../src/wildlife/grazer.ts';
import { joint } from '../src/wildlife/grazerBody.ts';
import { Herd } from '../src/wildlife/grazers.ts';
import { Paths, type Obstacle } from '../src/wildlife/paths.ts';
import { Walker } from '../src/wildlife/walker.ts';
import { NeckWatch } from './neckWatch.ts';

const ASSETS = new URL('../public/assets/', import.meta.url).pathname, G = CONFIG.wildlife.grazers;
const [part, parts] = (process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '1/1').split('/').map(Number);
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };

const land = new Land(await unpackMap(new Uint8Array(await readFile(ASSETS + 'field.bin')).buffer, CONFIG.forest.fieldSize)), plan = JSON.parse(await readFile(ASSETS + 'forest.json', 'utf8')) as ForestPlan, { rocks } = JSON.parse(await readFile(ASSETS + 'rocks.json', 'utf8')) as { rocks: RockRow[] };
/** Milliseconds that this thread has worked. Other programs, and other parts of the test beside it, don't count. */
const worked = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
const obstacles: Obstacle[] = [...obstaclesOf(plan, rocks), ...stoneBodies(stoneSpots((x, z) => land.height(x, z)))], before = worked(), paths = new Paths(land, obstacles), built = worked() - before;

const DT = 1 / 60, calm = new Calm();
const visitor: Visitor = { x: 1, y: land.height(1, 39.5), z: 39.5, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' };
const go = (x: number, z: number) => { visitor.x = x; visitor.z = z; visitor.y = land.height(x, z); };
/** Runs the herd, and measures everything that must never happen. */
const worst = { slide: 0, strain: 0, jump: 0, turn: 0, inside: 9, buried: 0, near: 9, stretch: 0 }, jolts: number[] = [], air = { all: 0, pairs: 0 }, heads = { all: 0, inside: 0, longest: 0 };
/** Whether something sticks in the ground, a boulder or a trunk. Obstacles are listed a little wider than they are. */
const stuck = (p: Vector3) => land.height(p.x, p.z) - p.y > 0.05 || obstacles.some((o: Obstacle) => p.y < (o.top ?? Infinity) - 0.1 && Math.abs(p.x - o.x) < o.r && Math.hypot(p.x - o.x, p.z - o.z) < o.r - 0.15);
const necks = new Map<Grazer, NeckWatch>();
const live = (herd: Herd, seconds: number, each?: (t: number) => void | false): number => {
  const last = herd.all.map((g) => ({ feet: g.walker.feet.map((f) => ({ ...f })), stands: [true, true, true, true], head: new Vector3(), hips: [0, 0], set: 0, stuck: 0 })), p = new Vector3();
  for (let t = 0; t < seconds; t += DT) {
    calm.update(DT, visitor.speed, visitor.sitting);
    visitor.calm = calm.value; visitor.alarm = calm.alarm;
    herd.update(DT, visitor);
    herd.all.forEach((g, n) => {
      const l = last[n];
      const carried = l.stands;
      l.stands = g.walker.feet.map((_, i) => g.walker.stands(i));
      g.walker.feet.forEach((f, i) => {
        const moved = Math.hypot(f.x - l.feet[i].x, f.z - l.feet[i].z), up = f.y - land.height(f.x, f.z);
        // A foot on the ground must not move at all.
        if (carried[i] && l.stands[i]) worst.slide = Math.max(worst.slide, moved);
        worst.buried = Math.min(worst.buried, up);
        Object.assign(l.feet[i], f);
      });
      worst.strain = Math.max(worst.strain, g.pose.strain);
      if (!necks.has(g)) necks.set(g, new NeckWatch());
      necks.get(g)!.look(g.pose, g.walker.yaw, DT);
      const head = g.pose.at[7];
      const hips = g.pose.at[joint('hips')].y;
      if (l.set > 1 && g.walker.speed > 0.1) {
        const [fl, fr, hl, hr] = l.stands;
        jolts.push(Math.abs(hips - 2 * l.hips[0] + l.hips[1]) / DT / DT);
        air.all++; if ((!fl && !fr) || (!hl && !hr)) air.pairs++;
      }
      l.hips = [hips, l.hips[0]];
      if (l.set) worst.jump = Math.max(worst.jump, head.distanceTo(l.head) / DT);
      l.head.copy(head); l.set++;
      for (const o of obstacles) worst.inside = Math.min(worst.inside, Math.hypot(o.x - g.x, o.z - g.z) - o.r);
      heads.all++;
      l.stuck = stuck(head) || stuck(g.pose.lips(p)) || stuck(p.add(head).multiplyScalar(0.5)) ? l.stuck + DT : 0;
      if (l.stuck) heads.inside++;
      heads.longest = Math.max(heads.longest, l.stuck);
      worst.near = Math.min(worst.near, g.pose.lips(p).distanceTo(p.clone().set(visitor.x, visitor.y + visitor.eye, visitor.z)));
      if (!Number.isFinite(head.x + head.y + head.z)) throw new Error('not a number');
    });
    if (each?.(t) === false) return t;
  }
  return seconds;
};
const distance = (g: Grazer) => Math.hypot(g.x - visitor.x, g.z - visitor.z);
const report = (what: string) => {
  check(worst.slide < 1e-6, `${what}: feet on the ground never slide (${(worst.slide * 1000).toFixed(2)} mm)`);
  check(worst.buried > -0.03, `${what}: feet stay above the ground (${(worst.buried * 100).toFixed(1)} cm)`);
  check(worst.strain < 0.08, `${what}: legs hardly ever stretch (${(worst.strain * 100).toFixed(1)} cm)`);
  jolts.sort((a, b) => a - b);
  const jolt = jolts[Math.floor(jolts.length * 0.99)] ?? 0;
  check(jolt < 15, `${what}: backs move smoothly over the steps (${jolt.toFixed(1)} m/s2 in the worst hundredth)`);
  check(air.pairs < air.all * 0.02, `${what}: one foot of each pair stays on the ground (both up for ${((100 * air.pairs) / air.all).toFixed(1)}% of the way)`);
  for (const [g, neck] of necks) check(neck.fine, `${what}: the neck of the ${g.bold ? 'bold' : 'other'} one is an even curve (${neck.text})`);
  necks.clear();
  check(heads.inside < heads.all * 0.006 && heads.longest < 2, `${what}: heads keep out of walls, boulders and trunks (inside for ${((100 * heads.inside) / heads.all).toFixed(2)}% of the time, ${heads.longest.toFixed(1)} s at most)`);
  check(worst.jump < 2.6, `${what}: heads move smoothly (${worst.jump.toFixed(2)} m/s at most)`);
  check(worst.inside > 0.4, `${what}: bodies keep clear of trunks and boulders (${worst.inside.toFixed(2)} m)`);
};

const scenes: (() => void)[] = [
  () => {
    check(built < 400, `path grid built in ${built.toFixed(0)} ms`);
    const start = new Herd(land, paths), spots = CONFIG.world.pools.filter((p) => p.rx > 4 && !p.open && p.x < 60).map((p) => paths.nearest(p, start.all[0], 16));
    check(spots.every((s) => s !== null), `room to stand near ${spots.filter(Boolean).length} of ${spots.length} large pools`);
    go(-40, -50);
    const herd = new Herd(land, paths), moods = new Map<string, number>(), seen = new Set<string>();
    let calls = 0, answers = 0, bites = 0, steps = 0, apart = 0, walked = 0;
    const was = herd.all.map((g) => ({ x: g.x, z: g.z }));
    for (const g of herd.all) { g.onHum = (_, answer) => { if (answer) answers++; else calls++; }; g.onBite = () => bites++; g.walker.onStep = () => steps++; }
    const t0 = worked(), minutes = 8;
    live(herd, minutes * 60, () => {
      herd.all.forEach((g, i) => { moods.set(g.mood, (moods.get(g.mood) ?? 0) + DT / 2); seen.add(`${Math.round(g.x / 4)},${Math.round(g.z / 4)}`); walked += Math.hypot(g.x - was[i].x, g.z - was[i].z); was[i] = { x: g.x, z: g.z }; });
      apart = Math.max(apart, Math.hypot(herd.all[0].x - herd.all[1].x, herd.all[0].z - herd.all[1].z));
    });
    console.log(`      ${minutes} minutes: ${[...moods].map(([m, s]) => `${m} ${s.toFixed(0)} s`).join(', ')}; ${walked.toFixed(0)} m walked, ${steps} steps, ${bites} bites, ${((worked() - t0) / (minutes * 60 * 60)).toFixed(3)} ms per frame`);
    check(calls >= 6 && answers >= calls - 2, `${calls} calls and ${answers} answers`);
    check(seen.size > 14, `they get around (${seen.size} different places)`);
    check(apart < 34, `they stay together (${apart.toFixed(0)} m apart at most)`);
    report('alone');
    const [a] = herd.all, end = paths.nearest({ x: -4, z: -14 }, a, 8);
    check(end !== null && paths.route(a, end, 120) !== null, 'there is a way from the upper meadow to the main pool');
  },
  () => {
    const herd = new Herd(land, paths);
    live(herd, 5);
    const spot = paths.nearest({ x: 14, z: 27 }, G.home, 8)!;
    go(spot.x, spot.z);
    visitor.yaw = Math.atan2(visitor.x - herd.all[0].x, visitor.z - herd.all[0].z);
    visitor.sitting = true; visitor.eye = 0.92;
    let first = -1;
    live(herd, 110, (t) => { if (first < 0 && distance(herd.all[0]) < 4.7) first = t; });
    const [a, b] = herd.all;
    check(first > 0 && first < 90, `sitting still: the bold one comes within 4.7 m after ${first.toFixed(0)} s`);
    check(distance(a) < 6 && distance(b) < 11, `they stay around (${distance(a).toFixed(1)} m and ${distance(b).toFixed(1)} m)`);
    check(worst.near > 0.6 && worst.near < 1.7, `lips come as near as ${worst.near.toFixed(2)} m to the eyes, and no nearer`);
    // Stand up and rush at them.
    visitor.sitting = false; visitor.eye = 1.6; visitor.speed = 3.5;
    let fastest = 0;
    live(herd, 20, () => { for (const g of herd.all) fastest = Math.max(fastest, g.walker.speed); });
    check(distance(a) > 8 && distance(b) > 8, `rushing: they move off to ${distance(a).toFixed(1)} m and ${distance(b).toFixed(1)} m`);
    check(fastest < G.leaveSpeed + 0.05, `and never run (${fastest.toFixed(2)} m/s)`);
    visitor.speed = 0;
    report('with a visitor');
  },
  () => {
    // Someone calm sits where no way leads to. Looking for one again and again would hold up every frame.
    const herd = new Herd(land, paths), spot = paths.nearest({ x: 14, z: 27 }, G.home, 8)!, { route } = paths, asked = new Set<number>();
    let now = 0;
    paths.route = (from, to, limit) => { if (Math.hypot(to.x - visitor.x, to.z - visitor.z) > 8) return route.call(paths, from, to, limit); asked.add(now); return null; };
    go(spot.x, spot.z);
    visitor.sitting = true; visitor.eye = 0.92; visitor.speed = 0;
    live(herd, 80, (t) => { now = t; });
    paths.route = route;
    check(asked.size > 1 && asked.size < 80, `someone out of reach: they look for a way ${asked.size} times in 80 s, not in every frame`);
  },
  () => {
    // The walk itself, on level ground.
    const level = { height: () => 0 } as unknown as Land, names = ['front left', 'front right', 'hind left', 'hind right'];
    for (const size of G.size) for (const [speed, most] of [[G.walkSpeed, 0.65], [G.leaveSpeed, 0.9]] as const) {
      const w = new Walker(level, 0, 0, 0, size, G.gait, 0.3), lands: { foot: number; t: number }[] = [];
      let t = 0, rolls = 0, up = 0;
      w.onStep = (f) => lands.push({ foot: w.feet.indexOf(f), t });
      for (; t < 40; t += DT) {
        w.update(DT, speed, 0);
        if (t < 10) continue;
        up = Math.max(up, w.feet[2].y);
        if (w.stands(2)) rolls = Math.max(rolls, -w.feet[2].tip);
      }
      const from = lands.findIndex((l) => l.foot === 2 && l.t > 10), own = lands.slice(from).filter((l) => l.foot === 2), stride = (own.at(-1)!.t - own[0].t) / (own.length - 1), order = lands.slice(from, from + 4).map((l) => l.foot);
      check(order.join() === '2,0,3,1', `size ${size} at ${speed} m/s: the feet come down in the order of a real walk (${order.map((i) => names[i]).join(', ')})`);
      check(1 / stride < most / size ** 0.5, `size ${size} at ${speed} m/s: ${(1 / stride).toFixed(2)} strides a second, slow like a heavy animal`);
      check(rolls > 0.2 && up > 0.1 * size && up < 0.25 * size, `size ${size} at ${speed} m/s: a foot rolls over its toes and is lifted by ${(up * 100).toFixed(0)} cm`);
    }
    // Turning round on the spot, for a heavy animal.
    const w = new Walker(level, 0, 0, 0, 1, G.gait, 0.3);
    let t = 0, reach = 0;
    for (; t < 30 && Math.abs(w.yaw) < Math.PI - 0.1; t += DT) { w.update(DT, 0, t < 6 ? 3 : Math.PI); w.feet.forEach((f, i) => { if (w.stands(i)) reach = Math.max(reach, Math.hypot(f.x - w.x, f.z - w.z)); }); }
    check(t < 13 && reach < 1.4, `it turns round in ${t.toFixed(1)} s, and no foot is left more than ${reach.toFixed(2)} m from the middle`);
  },
];
scenes.forEach((run, i) => { if (parts === 1 || i % parts === part - 1) run(); });
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
