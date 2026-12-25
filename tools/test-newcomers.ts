// Lives with the animals of the fen and the heath for a while, without a browser: node tools/test-newcomers.ts [--part k/n]
import { readFile } from 'node:fs/promises';
import { Vector2, Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import type { ForestPlan } from '../src/world/forestPlan.ts';
import { Land } from '../src/world/land.ts';
import { random } from '../src/world/noise.ts';
import { unpackMap } from '../src/world/packed.ts';
import { stoneBodies, stoneSpots } from '../src/world/stoneCircle.ts';
import type { RockRow } from '../src/world/rocks.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import { crownsOf, trunksOf } from '../src/wildlife/bark.ts';
import { Calm, type Visitor } from '../src/wildlife/calm.ts';
import type { Homes } from '../src/wildlife/newcomers.ts';
import { Rays } from '../src/wildlife/rays.ts';
import { Snails } from '../src/wildlife/snails.ts';
import { Striders } from '../src/wildlife/striders.ts';
import { Tumblers } from '../src/wildlife/tumblers.ts';

const ASSETS = new URL('../public/assets/', import.meta.url).pathname, W = CONFIG.wildlife, DT = 1 / 60;
const [part, parts] = (process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '1/1').split('/').map(Number);
let failed = 0, section = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
/** Chance, but the same in every run. */
let rnd = random(5);
const mine = () => { rnd = random(section * 97 + 5); return section++ % parts === part - 1; };

const land = new Land(await unpackMap(new Uint8Array(await readFile(ASSETS + 'field.bin')).buffer, CONFIG.forest.fieldSize)), plan = JSON.parse(await readFile(ASSETS + 'forest.json', 'utf8')) as ForestPlan, { rocks } = JSON.parse(await readFile(ASSETS + 'rocks.json', 'utf8')) as { rocks: RockRow[] };
/** Without the one giant tree: there is none on the heath. */
const crowns = crownsOf(plan).filter((c) => c.top - land.height(c.x, c.z) < 18);
const obstacles = [...obstaclesOf(plan, rocks), ...stoneBodies(stoneSpots((x, z) => land.height(x, z)))], level = (x: number, z: number) => watercourse().surface(x, z)?.y ?? -Infinity;
const homes: Homes = {};
/** Wind that comes and goes. */
let clock = 0, gusts = 1;
const breeze = { direction: { value: new Vector2(0.8, 0.6) }, gustAt: (x: number, z: number) => gusts * Math.max(0, Math.sin(clock * 0.45 - (x * 0.8 + z * 0.6) * 0.12)) ** 2 };

const calm = new Calm(), visitor: Visitor = { x: 0, y: 0, z: 0, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' };
const go = (x: number, z: number) => { visitor.x = x; visitor.z = z; visitor.y = land.height(x, z); };
const away = (p: { x: number; z: number }) => Math.hypot(p.x - visitor.x, p.z - visitor.z);
const run = (seconds: number, step: () => void, each?: (t: number) => void | false): number => {
  for (let t = 0; t < seconds; t += DT) {
    clock += DT;
    calm.update(DT, visitor.speed, visitor.sitting);
    visitor.calm = calm.value; visitor.alarm = calm.alarm;
    step();
    if (each?.(t) === false) return t;
  }
  return seconds;
};
/** Someone arrives and sits down. */
const sit = (x: number, z: number) => { go(x, z); visitor.speed = 0; visitor.sitting = true; calm.value = 0; calm.alarm = 0; };
const far = () => { go(60, 60); visitor.speed = 0; visitor.sitting = false; calm.value = 0; calm.alarm = 0; };
/** For someone tall, arching roots are in the way too. */
const tall = obstacles.map((o: { x: number; z: number; r: number; roots?: number }) => ({ x: o.x, z: o.z, r: o.roots ?? o.r }));
/** How far inside a trunk or stone, in metres. Negative is free. */
const inside = (p: { x: number; z: number }, all: readonly { x: number; z: number; r: number }[] = obstacles) => Math.max(...all.map((o) => o.r - Math.hypot(o.x - p.x, o.z - p.z)));
const beyond = (p: { x: number; z: number }, home: { x: number; z: number; radius: number }) => Math.hypot(p.x - home.x, p.z - home.z) - home.radius;
const moodsOf = (all: readonly { mood: string }[], seen: Set<string>) => { for (const a of all) seen.add(a.mood); };

if (mine()) {
  // ---------------------------------------------------------- reedstriders
  const S = new Striders(land, level, obstacles, homes.striders), home = S.range.home, moods = new Set<string>(), worst = { slide: 0, buried: 9, strain: 0, deep: 0, wall: -9, out: -9, near: 9, jump: 0 }, last = S.all.map((s) => ({ feet: s.walker.feet.map((f) => ({ ...f })), stands: [false, false, false, false], head: new Vector3().copy(s.pose.head) }));
  let steps = 0, songs = 0, drips = 0, far0 = 0;
  S.onRipple = () => { drips++; };
  for (const s of S.all) s.onCall = () => { songs++; };
  const from = S.all.map((s) => ({ x: s.x, z: s.z }));
  const step = () => {
    S.update(DT, visitor);
    moodsOf(S.all, moods);
    S.all.forEach((s, n) => {
      const l = last[n], w = s.walker;
      w.feet.forEach((f, i) => {
        const stands = w.stands(i);
        if (stands && l.stands[i]) worst.slide = Math.max(worst.slide, Math.hypot(f.x - l.feet[i].x, f.z - l.feet[i].z));
        if (stands && !l.stands[i]) { steps++; worst.deep = Math.max(worst.deep, level(f.x, f.z) - land.height(f.x, f.z)); worst.wall = Math.max(worst.wall, inside(f, tall)); }
        worst.buried = Math.min(worst.buried, f.y - land.height(f.x, f.z));
        l.stands[i] = stands; Object.assign(l.feet[i], f);
      });
      worst.strain = Math.max(worst.strain, s.pose.strain); worst.out = Math.max(worst.out, beyond(s, home));
      worst.jump = Math.max(worst.jump, s.pose.head.distanceTo(l.head) / DT); l.head.copy(s.pose.head);
      for (const o of S.all) if (o !== s) worst.near = Math.min(worst.near, Math.hypot(o.x - s.x, o.z - s.z));
      far0 = Math.max(far0, Math.hypot(s.x - from[n].x, s.z - from[n].z));
      if (!Number.isFinite(s.pose.head.x + s.pose.head.y)) throw new Error('strider: not a number');
    });
  };
  far();
  run(300, step);
  check(moods.has('wade') && moods.has('sip') && moods.has('call') && steps > 60 && far0 > 4, `striders: five minutes on their own: ${[...moods].join(', ')}; ${steps} steps, ${songs} calls, ${drips} ripples, up to ${far0.toFixed(0)} m apart from the start`);
  // Somebody sits down nearby.
  const s0 = S.all[0], seat = S.range.pick(rnd, s0, 7, 10, rnd, 60) ?? { x: s0.x + 8, z: s0.z };
  sit(seat.x, seat.z);
  let closest = 99;
  const came = run(150, step, () => { closest = Math.min(closest, ...S.all.map(away)); return !S.all.some((s) => s.mood === 'visit' && away(s) < W.striders.visitDistance[1] + 1.5) && undefined; });
  check(came < 150, `striders: one comes to a still visitor (after ${came.toFixed(0)} s, ${closest.toFixed(1)} m)`);
  run(12, step);
  const guest = [...S.all].sort((a, b) => away(a) - away(b))[0], hand = new Vector3();
  let bill = 99;
  const answered = guest.touched(visitor);
  run(6, step, () => { guest.pose.bill(hand); bill = Math.min(bill, hand.y - visitor.y); });
  check(answered && bill < 1.75, `striders: a quiet hand is greeted with a lowered head (bill ${bill.toFixed(2)} m above the ground)`);
  run(20, step);
  visitor.sitting = false; visitor.speed = 5; const was = away(guest); calm.alarm = 1;
  run(3, step);
  const refused = guest.touched(visitor);
  run(8, step);
  check(!refused && away(guest) > was + 1.5, `striders: they stride off when someone rushes (${was.toFixed(1)} m to ${away(guest).toFixed(1)} m)`);
  far();
  run(60, step);
  check(worst.slide < 1e-6, `striders: feet on the ground never slide (${(worst.slide * 1000).toFixed(2)} mm)`);
  check(worst.buried > -0.03 && worst.strain < 0.06, `striders: feet stay above the ground, legs hardly stretch (${(worst.buried * 100).toFixed(1)} cm, ${(worst.strain * 100).toFixed(1)} cm)`);
  check(worst.deep < 0.95, `striders: never in deep water (${worst.deep.toFixed(2)} m)`);
  check(worst.wall < 0 && worst.out < 0.6, `striders: clear of trunks and stones, and at home (${(-worst.wall).toFixed(2)} m free, ${worst.out.toFixed(1)} m outside)`);
  check(worst.near > 1, `striders: never through each other (${worst.near.toFixed(1)} m)`);
  check(worst.jump < 4.5, `striders: heads move softly (at most ${worst.jump.toFixed(1)} m/s)`);
}

if (mine()) {
  // ---------------------------------------------------------- reedstriders with someone at their heels, who drives them past trunks, stones and each other
  // Each number is another chase. In the first two they used to step into a trunk, in the other two into each other.
  const seconds = 180;
  for (const seed of [376, 347, 371, 185]) {
    const S = new Striders(land, level, obstacles, homes.striders), dice = random(seed), worst = { foot: -9, body: -9, near: 9, deep: 0 }, stood = S.all.map(() => [true, true, true, true]);
    let hunted = S.all[0], next = 0, way = 0;
    go(hunted.x + 12, hunted.z);
    visitor.speed = 4; visitor.sitting = false; visitor.calm = 0; visitor.alarm = 1;
    for (let t = 0; t < seconds; t += DT) {
      if ((next -= DT) < 0) { next = 8 + dice() * 14; hunted = S.all[Math.floor(dice() * 3)]; }
      const a = Math.atan2(hunted.x - visitor.x, hunted.z - visitor.z);
      if (away(hunted) > 3) go(visitor.x + Math.sin(a) * 2.2 * DT, visitor.z + Math.cos(a) * 2.2 * DT);
      S.update(DT, visitor);
      S.all.forEach((s, n) => {
        const w = s.walker;
        way += w.speed * DT;
        worst.body = Math.max(worst.body, inside(w, tall));
        w.feet.forEach((f, i) => { const down = w.stands(i); if (down && !stood[n][i]) { worst.foot = Math.max(worst.foot, inside(f, tall)); worst.deep = Math.max(worst.deep, level(f.x, f.z) - land.height(f.x, f.z)); } stood[n][i] = down; });
        for (const o of S.all) if (o !== s) worst.near = Math.min(worst.near, Math.hypot(o.x - s.x, o.z - s.z));
      });
    }
    check(way > seconds * 0.4 && worst.foot < 0 && worst.body < -0.3 && worst.near > 1.4 && worst.deep < 0.95, `striders: driven about for ${seconds} s (chase ${seed}): ${(way / 3).toFixed(0)} m each, feet ${(-worst.foot).toFixed(2)} m and bodies ${(-worst.body).toFixed(2)} m clear of trunks and stones, ${worst.near.toFixed(1)} m between them`);
  }
}

if (mine()) {
  // ---------------------------------------------------------- tumblers
  const T = new Tumblers(land, level, obstacles, breeze, homes.tumblers), home = T.range.home, moods = new Set<string>(), worst = { slide: 0, buried: 9, wet: 0, wall: -9, out: -9, near: 9, jump: 0 }, last = T.all.map((t) => ({ x: t.x, y: t.y, z: t.z, down: true, mood: t.mood }));
  let hops = 0, rolled = 0, most = 0, sounds = 0;
  for (const t of T.all) t.onSound = (what) => { sounds++; if (what === 'land') hops++; };
  const step = () => {
    T.update(DT, visitor);
    moodsOf(T.all, moods);
    T.all.forEach((t, n) => {
      const l = last[n], moved = Math.hypot(t.x - l.x, t.z - l.z), ground = land.height(t.x, t.z);
      if (t.mood === 'roll') { rolled += moved; most = Math.max(most, moved / DT); }
      else if (t.grounded && l.down && l.mood !== 'roll') worst.slide = Math.max(worst.slide, moved);
      worst.buried = Math.min(worst.buried, t.y - ground); worst.jump = Math.max(worst.jump, Math.hypot(moved, t.y - l.y));
      worst.wet = Math.max(worst.wet, level(t.x, t.z) - ground); worst.wall = Math.max(worst.wall, inside(t)); worst.out = Math.max(worst.out, beyond(t, home));
      for (const o of T.all) if (o !== t && t.grounded && o.grounded) worst.near = Math.min(worst.near, Math.hypot(o.x - t.x, o.z - t.z) - 0.4 * (o.size + t.size));
      Object.assign(l, { x: t.x, y: t.y, z: t.z, down: t.grounded, mood: t.mood });
      if (!Number.isFinite(t.x + t.y + t.turn.x + t.stretch + t.look.yaw)) throw new Error('tumbler: not a number');
    });
  };
  far();
  run(150, step);
  check(moods.has('hop') && moods.has('roll') && moods.has('shake') && moods.has('sit'), `tumblers: on their own: ${[...moods].join(', ')}; ${hops} landings, rolled ${rolled.toFixed(0)} m, at most ${most.toFixed(1)} m/s, ${sounds} sounds`);
  // Among them, sitting still, on a day with little wind.
  gusts = 0.4;
  const t0 = T.all.find((t) => t.atEase) ?? T.all[0], seat = T.range.pick(rnd, t0, 4, 7, rnd, 60) ?? { x: t0.x + 5, z: t0.z };
  sit(seat.x, seat.z);
  run(75, step);
  const around = T.all.filter((t) => away(t) < 3.2).length;
  check(around >= 3, `tumblers: they come and sit around a still visitor (${around} within 3.2 m)`);
  check(Math.min(...T.all.map(away)) > 0.45, `tumblers: but not on their feet (${Math.min(...T.all.map(away)).toFixed(2)} m)`);
  const friend = [...T.all].sort((a, b) => away(a) - away(b))[0];
  let glow = 0;
  const purred = friend.touched(visitor);
  run(4, step, () => { glow = Math.max(glow, friend.glow * friend.fluff); });
  check(purred && glow > 0.7, `tumblers: a quiet hand gets a purr, and it fluffs up (${glow.toFixed(2)})`);
  T.hear(visitor);
  run(4, step);
  visitor.sitting = false; visitor.speed = 5; calm.alarm = 1; visitor.calm = 0.1; visitor.alarm = 1;
  const refused = friend.touched(visitor);
  run(2.5, step);
  const shy = T.all.filter((t) => away(t) < 5).every((t) => t.mood === 'curl' || t.mood === 'roll' || t.mood === 'hop' || !t.grounded);
  check(!refused && shy, `tumblers: shy when rushed: they roll up or hop off (${T.all.filter((t) => away(t) < 5).map((t) => t.mood).join(' ')})`);
  far(); gusts = 1;
  run(40, step);
  check(worst.slide < 1e-6, `tumblers: no sliding between hops (${(worst.slide * 1000).toFixed(2)} mm)`);
  check(worst.buried > -0.02 && worst.jump < 0.11, `tumblers: always on or above the ground, never jumping about (${(worst.buried * 100).toFixed(1)} cm, ${(worst.jump * 100).toFixed(1)} cm a frame)`);
  check(worst.wet < 0.12 && worst.wall < 0.05 && worst.out < 0.8, `tumblers: dry, clear of trunks and stones, and at home (${worst.wet.toFixed(2)} m deep, ${(-worst.wall).toFixed(2)} m free, ${worst.out.toFixed(1)} m outside)`);
  check(worst.near > -0.12, `tumblers: room for each other (${worst.near.toFixed(2)} m)`);
}

if (mine()) {
  // ---------------------------------------------------------- lantern snails
  const N = new Snails(land, level, obstacles, (home, most) => trunksOf(plan, null, home, most), homes.snails), home = N.range.home, worst = { speed: 0, wet: 0, off: 0, out: -9 }, last = N.all.map((s) => ({ x: s.x, y: s.y, z: s.z }));
  const step = () => {
    N.update(DT, visitor, 1);
    N.all.forEach((s, i) => {
      const l = last[i];
      worst.speed = Math.max(worst.speed, Math.hypot(s.x - l.x, s.z - l.z) / DT);
      if (!s.trunk) { worst.wet = Math.max(worst.wet, level(s.x, s.z) - land.height(s.x, s.z)); worst.off = Math.max(worst.off, Math.abs(s.y - land.height(s.x, s.z))); worst.out = Math.max(worst.out, beyond(s, home)); }
      Object.assign(l, { x: s.x, y: s.y, z: s.z });
      if (!Number.isFinite(s.x + s.y + s.turn.x)) throw new Error('snail: not a number');
    });
  };
  far();
  run(200, step);
  const way = N.all.reduce((sum, s) => sum + s.way, 0) / N.all.length, climbers = N.all.filter((s) => s.trunk).length;
  check(way > 0.8 && worst.speed < 0.12, `snails: slow, but they get about (${way.toFixed(1)} m in 200 s, at most ${(worst.speed * 100).toFixed(1)} cm/s, ${climbers} on trunks)`);
  check(worst.wet < 0.1 && worst.off < 0.02 && worst.out < 0.6, `snails: on dry ground at home (${worst.wet.toFixed(2)} m deep, ${worst.out.toFixed(1)} m outside)`);
  const s = N.all.find((n) => !n.trunk)!;
  sit(s.x + 1, s.z);
  run(10, step);
  check(s.mood !== 'hide' && s.tuck.value < 0.05, 'snails: they stay out beside someone quiet');
  s.touched();
  run(1.2, step);
  const inShell = s.tuck.value, out = run(20, step, () => (s.tuck.value < 0.1 ? false : undefined));
  check(inShell > 0.9 && out > 2 && out < 14, `snails: a touch sends them in, and they peek out again (${out.toFixed(1)} s)`);
  visitor.sitting = false; visitor.speed = 5;
  run(1, step);
  check(s.mood === 'hide', 'snails: they draw in when someone runs past');
}

if (mine()) {
  // ---------------------------------------------------------- sky rays
  const heath = land, few = crowns;
  const R = new Rays(heath, few, breeze), worst = { low: 99, out: -99, near: 99, high: -99, turn: 0, slow: 99, fast: 0 }, last = R.all.map((r) => ({ yaw: r.yaw }));
  let roof = R.air.base + W.rays.height[1];
  for (let i = 0; i < 4000; i++) { const x = R.air.home.x + (rnd() - 0.5) * 60, z = R.air.home.z + (rnd() - 0.5) * 60; if (R.air.outside(x, z) < 0) roof = Math.max(roof, R.air.top(x, z) + W.rays.clearance); }
  let calls = 0, passes = 0, nearest = 99, banked = 0, close = 0;
  for (const r of R.all) { r.onCall = () => { calls++; }; r.onPass = () => { passes++; }; }
  const step = () => {
    R.update(DT, visitor);
    R.all.forEach((r, i) => {
      worst.low = Math.min(worst.low, r.y - heath.height(r.x, r.z)); worst.out = Math.max(worst.out, R.air.outside(r.x, r.z)); worst.high = Math.max(worst.high, r.y - roof);
      worst.turn = Math.max(worst.turn, Math.abs(Math.atan2(Math.sin(r.yaw - last[i].yaw), Math.cos(r.yaw - last[i].yaw))) / DT); worst.slow = Math.min(worst.slow, r.speed); worst.fast = Math.max(worst.fast, r.speed);
      last[i].yaw = r.yaw; banked = Math.max(banked, Math.abs(r.bank)); nearest = Math.min(nearest, Math.hypot(r.x - visitor.x, r.y - visitor.y - visitor.eye, r.z - visitor.z));
      for (const o of R.all) if (o !== r) { const d = Math.hypot(o.x - r.x, o.y - r.y, o.z - r.z); worst.near = Math.min(worst.near, d); if (d < 1.2) close += DT / 2; }
      if (!Number.isFinite(r.x + r.y + r.turn.x)) throw new Error('ray: not a number');
    });
  };
  far();
  run(200, step);
  check(calls > 3 && banked > 0.25, `rays: circling, banking and calling (${calls} calls, bank up to ${((banked * 180) / Math.PI).toFixed(0)}°)`);
  check(worst.slow > 1.4 && worst.fast < 6 && worst.turn < W.rays.turnRate * 1.1, `rays: gliders, never abrupt (${worst.slow.toFixed(1)} to ${worst.fast.toFixed(1)} m/s, ${worst.turn.toFixed(2)} rad/s)`);
  // Someone sits down where the sky is open.
  const home = R.air.home, open = (x: number, z: number) => { let high = 0; for (let a = 0; a < 12; a++) for (const d of [3, 6, 9]) high += Math.max(0, R.air.top(x + Math.sin(a * 0.524) * d, z + Math.cos(a * 0.524) * d) - heath.height(x, z) - 1); return high; };
  let seat = { x: home.x, z: home.z };
  for (let i = 0; i < 300; i++) { const p = { x: home.x + (rnd() - 0.5) * home.radius * 1.3, z: home.z + (rnd() - 0.5) * home.radius * 1.3 }; if (open(p.x, p.z) < open(seat.x, seat.z)) seat = p; }
  sit(seat.x, seat.z);
  visitor.y = heath.height(seat.x, seat.z);
  nearest = 99;
  run(240, step);
  check(passes > 0 && nearest < 3.6, `rays: low passes for a calm visitor (${passes}, as near as ${nearest.toFixed(1)} m)`);
  check(worst.low > 0.5 && worst.high < 9, `rays: clear of the ground, and not lost in the sky (${worst.low.toFixed(1)} m above ground, ${worst.high.toFixed(1)} m over the highest trees)`);
  check(worst.out < 9, `rays: at home in the air (${worst.out.toFixed(1)} m outside)`);
  check(close < 1.5, `rays: room for each other (${worst.near.toFixed(1)} m, ${close.toFixed(1)} s closer than 1.2 m)`);
  const before = calls;
  R.all[0].touched();
  run(3, step);
  R.hear(visitor);
  run(6, step);
  check(calls > before + 1, 'rays: they answer a touch and a hum');
}

if (mine()) {
  // ---------------------------------------------------------- all together: time per frame, and life on land that isn't there yet
  const S = new Striders(land, level, obstacles, homes.striders), N = new Snails(land, level, obstacles, (home, most) => trunksOf(plan, null, home, most), homes.snails), R = new Rays(land, crowns, breeze, homes.rays), T = new Tumblers(land, level, obstacles, breeze, homes.tumblers);
  sit(R.air.home.x, R.air.home.z);
  const all = () => { S.update(DT, visitor); N.update(DT, visitor, 1); R.update(DT, visitor); T.update(DT, visitor); };
  run(20, all);
  let least = 1e9;
  for (let i = 0; i < 4; i++) { const t = process.cpuUsage(); run(20, all); const { user, system } = process.cpuUsage(t); least = Math.min(least, (user + system) / 1000 / (20 / DT)); }
  check(least < 0.35, `all four together: ${least.toFixed(3)} ms per frame`);
  const nowhere = { x: 4000, z: 4000, radius: 20 }, lost = [new Striders(land, () => -Infinity, [], nowhere), new Tumblers(land, () => -Infinity, [], breeze, nowhere)];
  run(5, () => { for (const l of lost) l.update(DT, visitor); });
  check(true, 'no trouble where the land has not been built yet');
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
