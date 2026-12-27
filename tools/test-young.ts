// Makes friends with the young grazer, without a browser: node tools/test-young.ts [--part k/n]
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import type { ForestPlan } from '../src/world/forestPlan.ts';
import type { GardenPlan } from '../src/world/garden.ts';
import { unpackMap } from '../src/world/packed.ts';
import { Land } from '../src/world/land.ts';
import { upright } from '../src/world/lamps.ts';
import type { RockRow } from '../src/world/rocks.ts';
import { Calm, type Visitor } from '../src/wildlife/calm.ts';
import { Herd } from '../src/wildlife/grazers.ts';
import { EVERYWHERE, Paths, type Spot, type Obstacle } from '../src/wildlife/paths.ts';
import { joint } from '../src/wildlife/grazerBody.ts';
import { Walker } from '../src/wildlife/walker.ts';
import type { Doing } from '../src/wildlife/youngGrazer.ts';
import { NeckWatch } from './neckWatch.ts';

const ASSETS = new URL('../public/assets/', import.meta.url).pathname, DT = 1 / 60;
const [part, parts] = (process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '1/1').split('/').map(Number);
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const json = async <T>(file: string) => JSON.parse(await readFile(ASSETS + file, 'utf8')) as T;

const land = new Land(await unpackMap(new Uint8Array(await readFile(ASSETS + 'field.bin')).buffer, CONFIG.forest.fieldSize)), plan = await json<ForestPlan>('forest.json'), { rocks } = await json<{ rocks: RockRow[] }>('rocks.json'), { garden } = await json<{ garden: GardenPlan }>('islands.json');
const obstacles: Obstacle[] = [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, (x, z) => land.height(x, z)), ...upright((x, z) => land.height(x, z))], terraces = new Paths(land, obstacles), wide = new Paths(land, obstacles, EVERYWHERE);

/** Whether something sticks in the ground, a boulder or a trunk. Obstacles are listed a little wider than they are. */
const stuck = (p: Vector3) => land.height(p.x, p.z) - p.y > 0.05 || obstacles.some((o: Obstacle) => p.y < (o.top ?? Infinity) - 0.1 && Math.abs(p.x - o.x) < o.r && Math.hypot(p.x - o.x, p.z - o.z) < o.r - 0.15);
/** Milliseconds that this thread has worked. Other programs, and other parts of the test beside it, don't count. */
const worked = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
/** A player and a herd of their own for each story. */
const story = (trust = 0) => {
  const herd = new Herd(land, terraces, wide), young = herd.young!, mother = herd.all[0], calm = new Calm();
  young.trust = trust;
  const visitor: Visitor = { x: 1, y: land.height(1, 39.5), z: 39.5, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' };
  const worst = { slide: 0, strain: 0, jump: 0, buried: 0, inside: 9, adults: 9, near: 9, slow: 0, spins: 0, stuck: 0 }, jolts: number[] = [], hips = [0, 0], past: { x: number; z: number; turned: number }[] = [], last = { feet: young.walker.feet.map((f) => ({ ...f })), stands: [true, true, true, true], head: new Vector3(), set: false }, lips = new Vector3(), eye = new Vector3(), did = new Map<Doing, number>();
  const neck = new NeckWatch();
  let inside = 0;
  const step = () => {
    calm.update(DT, visitor.speed, visitor.sitting);
    visitor.calm = calm.value; visitor.alarm = calm.alarm;
    const before = worked(), jumped = { x: young.x, z: young.z };
    herd.update(DT, visitor.level !== 'land' ? { ...visitor, z: visitor.z + 500, calm: 0, alarm: 0, speed: 0, sitting: false } : visitor, visitor);
    worst.slow = Math.max(worst.slow, worked() - before);
    did.set(young.doing, (did.get(young.doing) ?? 0) + DT);
    const w = young.walker, carried = last.stands, away = Math.hypot(young.x - jumped.x, young.z - jumped.z) > 1;
    last.stands = w.feet.map((_, i) => w.stands(i));
    w.feet.forEach((f, i) => { if (carried[i] && last.stands[i] && !away) worst.slide = Math.max(worst.slide, Math.hypot(f.x - last.feet[i].x, f.z - last.feet[i].z)); worst.buried = Math.min(worst.buried, f.y - land.height(f.x, f.z)); Object.assign(last.feet[i], f); });
    if (process.env.STRAIN && young.pose.strain > 0.05 && young.pose.strain > worst.strain) console.log('strain', young.pose.strain.toFixed(3), young.doing, 'speed', w.speed.toFixed(2), 'turning', w.turning.toFixed(2), 'pitch', w.pitch.toFixed(2), 'lift', w.lift.toFixed(3), 'low', (young.y - young.stance.y).toFixed(2), 'stands', w.feet.map((_, i) => Number(w.stands(i))).join(''), 'feet', w.feet.map((f) => Math.hypot(f.x - w.x, f.z - w.z).toFixed(2)).join(' '));
    worst.strain = Math.max(worst.strain, young.pose.strain);
    // How hard its hips are thrown up and down while it walks, and whether it turns round and round on the spot.
    const hip = young.pose.at[joint('hips')].y;
    if (w.speed > 0.15 && last.set && !away) jolts.push(Math.abs(hip - 2 * hips[0] + hips[1]) / DT / DT);
    hips[1] = away ? hip : hips[0]; hips[0] = hip;
    past.push({ x: young.x, z: young.z, turned: (past.at(-1)?.turned ?? 0) + Math.abs(w.turning) * DT });
    if (past.length > 480) { const then = past.shift()!; if (past.at(-1)!.turned - then.turned > 7.5 && Math.hypot(then.x - young.x, then.z - young.z) < 3) worst.spins += DT; }
    const head = young.pose.at[7];
    if (!Number.isFinite(head.x + head.y + head.z)) throw new Error('not a number');
    if (last.set && !away) worst.jump = Math.max(worst.jump, head.distanceTo(last.head) / DT - w.speed);
    last.head.copy(head); last.set = !away;
    neck.look(young.pose, w.yaw, DT, away);
    for (const o of obstacles) worst.inside = Math.min(worst.inside, Math.hypot(o.x - young.x, o.z - young.z) - o.r);
    for (const g of herd.all) for (const along of [-0.95, 0, 0.95]) worst.adults = Math.min(worst.adults, Math.hypot(g.x + Math.sin(g.walker.yaw) * along * g.size - young.x, g.z + Math.cos(g.walker.yaw) * along * g.size - young.z) - 0.62 * g.size);
    inside = stuck(head) || stuck(young.pose.lips(lips)) ? inside + DT : 0;
    worst.stuck = Math.max(worst.stuck, inside);
    worst.near = Math.min(worst.near, young.pose.lips(lips).distanceTo(eye.set(visitor.x, visitor.y + visitor.eye, visitor.z)));
  };
  const run = (seconds: number, each?: (t: number) => void | false): number => { for (let t = 0; t < seconds; t += DT) { step(); if (each?.(t) === false) return t; } return seconds; };
  const at = (x: number, z: number) => { visitor.x = x; visitor.z = z; visitor.y = land.height(x, z); };
  /** The player walks along a path. */
  const walk = (path: Spot[], speed: number, each?: (t: number) => void | false) => {
    let t = 0;
    for (const p of path) for (;;) {
      const dx = p.x - visitor.x, dz = p.z - visitor.z, d = Math.hypot(dx, dz), on = Math.min(d, speed * DT);
      if (d < 0.05) break;
      visitor.speed = speed; visitor.yaw = Math.atan2(-dx, -dz);
      at(visitor.x + (dx / d) * on, visitor.z + (dz / d) * on);
      step(); t += DT;
      if (each?.(t) === false) { visitor.speed = 0; return t; }
    }
    visitor.speed = 0;
    return t;
  };
  const away = () => Math.hypot(young.x - visitor.x, young.z - visitor.z);
  const report = (what: string) => {
    check(worst.slide < 1e-6 && worst.buried > -0.03, `${what}: feet never slide (${(worst.slide * 1000).toFixed(2)} mm) or sink in (${(worst.buried * 100).toFixed(1)} cm)`);
    check(worst.strain < 0.05, `${what}: legs hardly ever stretch (${(worst.strain * 100).toFixed(1)} cm)`);
    jolts.sort((a, b) => a - b);
    const jolt = jolts[Math.floor(jolts.length * 0.99)] ?? 0;
    check(jolt < 60, `${what}: its back moves smoothly over the steps (${jolt.toFixed(0)} m/s2 in the worst hundredth)`);
    check(worst.spins < 4.5, `${what}: it doesn't turn round and round on the spot (${worst.spins.toFixed(1)} s)`);
    check(worst.jump < 5, `${what}: the head moves smoothly (${worst.jump.toFixed(2)} m/s at most)`);
    check(neck.fine, `${what}: the neck is an even curve (${neck.text})`);
    check(worst.stuck < 1.5, `${what}: the head keeps out of walls, boulders and trunks (${worst.stuck.toFixed(1)} s inside at most)`);
    check(worst.inside > 0.25 && worst.adults > -0.05, `${what}: keeps clear of trunks and boulders (${worst.inside.toFixed(2)} m) and of the grown ones (${worst.adults.toFixed(2)} m)`);
    check(worst.slow < 14, `${what}: never holds up a frame (${worst.slow.toFixed(1)} ms at most)`);
  };
  return { herd, young, mother, visitor, run, walk, at, away, report, did, worst };
};
const way = (from: Spot, to: Spot) => { const goal = wide.nearest(to, to, 8), path = goal && wide.route(from, goal, 420); if (!path) throw new Error(`no way to ${to.x}, ${to.z}`); return path; };
const doings = (did: Map<Doing, number>) => [...did].map(([k, v]) => `${k} ${v.toFixed(0)} s`).join(', ');

const stories: (() => void)[] = [
  () => {
    const s = story();
    let far = 0, moved = 0, plays = 0, bites = 0, was = { x: s.young.x, z: s.young.z }, fast = 0;
    s.young.onBite = () => bites++;
    s.at(118, -40); // nobody is near
    s.run(420, () => { far = Math.max(far, Math.hypot(s.young.x - s.mother.x, s.young.z - s.mother.z)); moved += Math.hypot(s.young.x - was.x, s.young.z - was.z); was = { x: s.young.x, z: s.young.z }; if (s.young.walker.speed > 1.6 && fast <= 1.6) plays++; fast = s.young.walker.speed; });
    console.log(`      7 minutes alone: ${doings(s.did)}; ${moved.toFixed(0)} m walked, ${plays} runs, ${bites} bites`);
    check(far < 16, `it stays with its mother (${far.toFixed(1)} m apart at most)`);
    check(plays >= 3 && bites > 15 && moved > 60, 'it grazes, and plays now and then');
    s.report('alone');
  },
  () => {
    const s = story(), spot = wide.nearest({ x: 14, z: 27 }, s.mother, 8)!, news: string[] = [];
    s.young.onNews = (what) => void news.push(what);
    // Someone comes running.
    s.at(s.young.x + 14, s.young.z + 6);
    s.young.trust = 0.2;
    s.walk([{ x: s.young.x + 4, z: s.young.z + 2 }], 3.5);
    check(s.young.doing === 'hide' && s.young.trust < 0.2, `someone runs up: it hides, and trusts them less (${s.young.trust.toFixed(2)})`);
    s.run(5);
    const m = s.mother, side = ((s.young.x - m.x) * (s.visitor.x - m.x) + (s.young.z - m.z) * (s.visitor.z - m.z)) / (Math.hypot(s.young.x - m.x, s.young.z - m.z) * Math.hypot(s.visitor.x - m.x, s.visitor.z - m.z));
    check(s.away() > 5 || side < 0.3, `it stands behind its mother (${s.away().toFixed(1)} m away)`);
    // Then they sit down, and hum now and then.
    s.young.trust = 0;
    s.at(spot.x, spot.z);
    Object.assign(s.visitor, { speed: 0, sitting: true, eye: 0.95, yaw: Math.atan2(s.visitor.x - s.young.x, s.visitor.z - s.young.z) });
    let hum = 12, answers = 0, friends = 0;
    const near: string[] = [], marks = [0.1, 0.3, 0.5, 0.7];
    s.young.onHum = () => answers++;
    let settled = 0, distances: number[] = [];
    const took = s.run(420, (t) => {
      if ((hum -= DT) < 0) { hum = 9; s.herd.hear(s.visitor); }
      if (s.young.trust > marks[0] && s.away() < 14) { settled += DT; if (settled > 6) { settled = 0; near.push(`${marks[0]}: ${s.away().toFixed(1)} m`); distances.push(s.away()); marks.shift(); } }
      if (s.young.friend && !friends) friends = t;
      return friends && t > friends + 40 ? false : undefined;
    });
    console.log(`      trust and distance: ${near.join(', ')}; ${answers} hums`);
    check(friends > 60 && friends < 240, `sitting still and humming makes a friend in ${friends.toFixed(0)} s`);
    check(distances.length >= 3 && distances.every((d, i) => !i || d < distances[i - 1] + 1.2) && distances[0] > distances.at(-1)! + 2, 'it comes closer as it learns to trust');
    check(answers >= 5 && news.join() === 'curious,friend', `it answers, and says so when it is curious and when it is a friend (${news.join()})`);
    check(s.young.doing === 'rest' && s.away() < 3 && s.young.stance.y < s.young.y - 0.2, `at last it lies down beside them, ${s.away().toFixed(1)} m away`);
    check(s.worst.near > 0.45, `lips never come closer than ${s.worst.near.toFixed(2)} m to the eyes`);
    void took;
    s.report('with a visitor');
  },
  () => {
    const s = story(0.8), P = CONFIG.player;
    s.at(8, 30);
    s.run(20);
    check(s.young.doing === 'follow' && s.away() < 5, `a friend stands there: it comes over (${s.away().toFixed(1)} m)`);
    for (const [name, to, speed] of [['the Lowfen', { x: -20, z: -112 }, P.walkSpeed], ['the terraces', { x: 6, z: 20 }, P.briskSpeed], ['the Windmoor', { x: 112, z: -44 }, P.walkSpeed]] as const) {
      const path = way(s.visitor, to);
      let far = 0, sum = 0, n = 0, under = 0;
      const t = s.walk(path, speed, () => { const d = s.away(); far = Math.max(far, d); sum += d; n++; if (d < 0.75) under++; });
      s.run(12);
      check(far < (speed > 3 ? 20 : 12) && s.away() < 6, `it walks along to ${name} (${(t * speed).toFixed(0)} m in ${t.toFixed(0)} s at ${speed} m/s): ${(sum / n).toFixed(1)} m behind on average, ${far.toFixed(1)} m at most, ${s.away().toFixed(1)} m at the end`);
      check(under * DT < 1.5, `it is hardly ever underfoot (${(under * DT).toFixed(1)} s)`);
    }
    s.report('on the way');
  },
  () => {
    const s = story(0.8), [bx, by, bz] = garden.path[0], foot = wide.nearest({ x: bx, z: bz }, { x: bx, z: bz }, 6)!, near = wide.nearest({ x: 10, z: 10 }, { x: 10, z: 10 }, 8)!;
    s.at(near.x, near.z);
    s.run(15);
    s.walk(way(s.visitor, foot), 2.1);
    // Up the bridge, for two minutes.
    const [ux, uy, uz] = garden.path[12];
    Object.assign(s.visitor, { x: ux, z: uz, y: uy, level: 'aloft' });
    s.run(4);
    Object.assign(s.visitor, { x: garden.x, z: garden.z, y: garden.level });
    let far = 0;
    s.run(120, () => { far = Math.max(far, Math.hypot(s.young.x - foot.x, s.young.z - foot.z)); });
    check(s.young.doing === 'wait' && far < 14, `the friend goes up to the garden (${by.toFixed(0)} m to ${garden.level} m): it waits below, ${far.toFixed(1)} m from the bridge at most`);
    s.visitor.level = 'land';
    s.at(foot.x, foot.z);
    s.run(12);
    check(s.young.doing === 'follow' && s.away() < 6, `they come back: it is there again (${s.away().toFixed(1)} m)`);
    // The friend goes far away, and it goes home.
    s.at(118, -40);
    s.run(150);
    check(s.young.doing === 'home' && Math.hypot(s.young.x - s.mother.x, s.young.z - s.mother.z) < 12, 'the friend is gone: it goes back to its mother');
    // They hum from sixty metres away. It hears its friend from a little farther than that, and wanders about at home until they do.
    const { comes } = CONFIG.wildlife.grazers.young, off = (p: Spot) => Math.hypot(p.x - s.young.x, p.z - s.young.z);
    // Somewhere along the way to one of these places, wherever the herd has gone meanwhile.
    const hill = [{ x: 1, z: -30 }, { x: 20, z: 24 }, { x: -20, z: -100 }].map((end) => { let last: Spot = s.young; return way(s.young, end).flatMap((p) => { const a = last, n = Math.ceil(Math.hypot(p.x - a.x, p.z - a.z)); last = p; return Array.from({ length: n }, (_, i) => ({ x: a.x + ((p.x - a.x) * (i + 1)) / n, z: a.z + ((p.z - a.z) * (i + 1)) / n })); }).find((p) => off(p) > comes - 10); }).find((p) => p)!;
    s.at(hill.x, hill.z);
    const from = s.away();
    let left = 1e9;
    s.run(80, (t) => { if (t % 20 < DT) s.herd.hear(s.visitor); left = Math.min(left, s.away()); });
    check(left < 5, `they hum ${from.toFixed(0)} m away: it comes (${left.toFixed(1)} m)`);
    s.report('waiting and coming');
    // Nobody looks, and it is put back at its mother's side. The other grown one stands just there.
    const other = s.herd.all[1];
    other.walker.place(s.mother.x + 2.6, s.mother.z + 1, 0);
    s.young.renew(0.5, s.mother);
    const room = Math.hypot(s.young.x - other.x, s.young.z - other.z);
    check(room > 1 && Math.hypot(s.young.x - s.mother.x, s.young.z - s.mother.z) < 9, `back at its mother's side, and not on top of the other one (${room.toFixed(1)} m apart)`);
  },
  () => {
    const s = story(0.9), sight = { name: 'elder', x: CONFIG.world.fen.elder?.x ?? -20, z: CONFIG.world.fen.elder?.z ?? -112 }, start = wide.nearest({ x: 10, z: 12 }, { x: 10, z: 12 }, 8)!;
    let found = false, led = 0;
    s.young.sights = () => (found ? [] : [sight]);
    s.young.onNews = (what) => { if (what === 'lead') led++; };
    s.at(start.x, start.z);
    s.run(10);
    // Walk to and fro until it has an idea, then go where it goes.
    const other = wide.nearest({ x: 16, z: -6 }, start, 8)!;
    for (let i = 0; i < 14 && !led; i++) s.walk(way(s.visitor, i % 2 ? start : other), 2.1, () => (led ? false : undefined));
    check(led === 1 && s.young.sight?.name === 'elder', 'after a while it wants to show something');
    let far = 0, t = 0, still = 0;
    for (; t < 200 && !found && s.young.doing === 'lead'; ) {
      const d = s.away();
      far = Math.max(far, d);
      if (d > 4) { const p = way(s.visitor, s.young)[0]; const l = Math.hypot(p.x - s.visitor.x, p.z - s.visitor.z) || 1; t += s.walk([{ x: s.visitor.x + ((p.x - s.visitor.x) / l) * Math.min(1, l), z: s.visitor.z + ((p.z - s.visitor.z) / l) * Math.min(1, l) }], 2.1); }
      else { t += s.run(0.4); still += 0.4; }
      if (Math.hypot(s.visitor.x - sight.x, s.visitor.z - sight.z) < 13) found = true;
    }
    check(found, `it leads the way to the elder of the fen in ${t.toFixed(0)} s, ${far.toFixed(1)} m ahead at most`);
    s.run(2);
    check(s.young.doing === 'follow', 'once they are there, it walks along again');
    s.report('leading');
  },
  () => {
    // Its mother stands right beside the two when the friend gets up and leaves. She is as wide as a gate, and never looks out for it.
    let starts = 0, most = 0, last = 0, slow = 0;
    for (let k = 0; k < 24; k++) {
      const s = story(0.8), m = s.mother, a = k * 0.9, beside = (turn: number) => wide.nearest({ x: m.x + Math.sin(a + turn) * 3.4, z: m.z + Math.cos(a + turn) * 3.4 }, m, 6)!, own = beside(0.8), seat = beside(0);
      s.young.walker.place(own.x, own.z, 0); s.at(seat.x, seat.z); s.visitor.yaw = a; s.visitor.sitting = true;
      s.run(14); s.visitor.sitting = false;
      const goal = Array.from({ length: 12 }, (_, j) => a + 2.1 + j * 0.5 * (j % 2 ? 1 : -1)).map((b) => ({ x: s.visitor.x + Math.sin(b) * 17, z: s.visitor.z + Math.cos(b) * 17 })).find((q) => wide.clear(s.visitor, q));
      if (!goal) continue;
      starts++;
      s.walk([goal], CONFIG.player.walkSpeed, () => { most = Math.max(most, s.away()); });
      s.run(3.5); last = Math.max(last, s.away()); slow = Math.max(slow, s.worst.slow);
    }
    check(starts > 15 && most < 14 && last < 6.5, `${starts} times it finds its way around its mother to follow (${most.toFixed(1)} m behind at most, ${last.toFixed(1)} m a moment later)`);
    check(slow < 14, `and never holds up a frame meanwhile (${slow.toFixed(1)} ms at most)`);
  },
  () => {
    // On level ground: which foot follows which, and how hurried its steps are.
    const level = { height: () => 0 } as unknown as Land, names = ['fore left', 'fore right', 'hind left', 'hind right'];
    for (const [speed, most] of [[0.8, 1.45], [2.1, 2.1], [4, 2.7]] as const) {
      const w = new Walker(level, 0, 0, 0, CONFIG.wildlife.grazers.young.size, CONFIG.wildlife.grazers.young.gait, 0.3), lands: { foot: number; t: number }[] = [];
      let t = 0;
      w.onStep = (foot) => { if (t > 6) lands.push({ foot: w.feet.indexOf(foot), t }); };
      for (; t < 16; t += DT) w.update(DT, speed, 0);
      const own = lands.filter((l) => l.foot === 2), stride = (own.at(-1)!.t - own[0].t) / (own.length - 1), after = [0, 1, 2, 3].map((foot) => ((lands.find((l) => l.foot === foot && l.t >= own[0].t)!.t - own[0].t) / stride) % 1);
      check(1 / stride < most, `at ${speed} m/s it takes ${(1 / stride).toFixed(2)} strides a second, no more than ${most}`);
      if (speed < 1) check(after[0] < after[3] && after[3] < after[1], `it walks like an animal of its kind: ${[2, 0, 3, 1].map((i) => names[i]).join(', ')} (${after.map((v) => v.toFixed(2)).join(' ')})`);
      else if (speed < 3) { const apart = (a: number, b: number) => Math.abs(((after[a] - after[b] + 1.5) % 1) - 0.5); check(apart(0, 3) < 0.12 && apart(1, 2) < 0.12, `it trots: legs that stand across from each other come down together (${after.map((v) => v.toFixed(2)).join(' ')})`); }
    }
  },
  () => {
    // A friend who walks to and fro close to it and its mother, and stops now and then, looking about all the time.
    const s = story(0.9), m = s.mother, corners = [0, 1, 2, 3].map((i) => wide.nearest({ x: m.x + Math.sin(0.8 + 2.4 * i) * 5, z: m.z + Math.cos(0.8 + 2.4 * i) * 5 }, m, 8)!);
    s.young.sights = () => [];
    s.at(corners[3].x, corners[3].z);
    s.run(8);
    let under = 0;
    for (let k = 0; k < 12; k++) {
      const goal = corners[k % 4];
      s.walk(wide.clear(s.visitor, goal) ? [goal] : way(s.visitor, goal), 1.6, (t) => { s.visitor.yaw += Math.sin(t * 2) * 1.2; if (s.away() < 0.6) under++; });
      s.run(k % 3 === 2 ? 7 : 1);
    }
    check(under * DT < 4, `someone walks to and fro near it: it keeps out of their way (${(under * DT).toFixed(1)} s too close)`);
    s.report('near someone who walks about');
  },
  () => {
    // Someone rushes at the grown ones, again and again. The young one hides behind its mother, and she walks off, away from the haste.
    let over = 0, least = 9, hid = 0;
    for (let k = 0; k < 6; k++) {
      const s = story(), { all } = s.herd, v = s.visitor;
      const watch = () => {
        let gap = 9;
        for (const g of all) for (const along of [-0.95, 0, 0.95]) gap = Math.min(gap, Math.hypot(g.x + Math.sin(g.walker.yaw) * along * g.size - s.young.x, g.z + Math.cos(g.walker.yaw) * along * g.size - s.young.z) - 0.62 * g.size);
        if (gap < -0.05) over += DT;
        least = Math.min(least, gap);
      };
      for (let n = 0; n < 6; n++) {
        const g = all[n % 2], a = k * 1.1 + n * 2.3;
        s.at(-40, -50); s.run(26 + k * 3, watch);
        s.at(g.x + Math.sin(a) * 8, g.z + Math.cos(a) * 8);
        for (let t = 0; t < 12; t += DT) {
          const dx = g.x - v.x, dz = g.z - v.z, d = Math.hypot(dx, dz), on = d > 3 ? 3.5 * DT : 0;
          v.speed = 3.5; s.at(v.x + (dx / d) * on, v.z + (dz / d) * on);
          s.run(DT / 2, watch);
        }
        v.speed = 0;
      }
      hid += s.did.get('hide') ?? 0;
    }
    check(hid > 60 && over < 0.3, `someone rushes at them: no grown one walks through the young one that hides (${over.toFixed(1)} s in ${hid.toFixed(0)} s, ${least.toFixed(2)} m at least)`);
  },
  () => {
    // Someone sits near the grown ones, with the young one beside them, right where its mother wants to go.
    let longest = 0, visits = 0;
    for (let k = 0; k < 8; k++) {
      const s = story(0.8), since = s.herd.all.map((g) => ({ x: g.x, z: g.z, t: 0 }));
      for (let n = 0; n < 3; n++) {
        const m = s.herd.all[n % 2], a = k * 0.8 + n * 2.1, seat = wide.nearest({ x: m.x + Math.sin(a) * 11, z: m.z + Math.cos(a) * 11 }, m, 5);
        if (!seat) continue;
        s.at(seat.x, seat.z); s.visitor.sitting = true;
        s.run(75, () => s.herd.all.forEach((g, i) => { const o = since[i]; if (g.bound && Math.hypot(g.x - o.x, g.z - o.z) < 0.4) longest = Math.max(longest, (o.t += DT)); else since[i] = { x: g.x, z: g.z, t: 0 }; }));
        if (s.herd.all.some((g) => Math.hypot(g.x - seat.x, g.z - seat.z) < 7.5)) visits++;
        s.visitor.sitting = false;
      }
    }
    check(visits > 12 && longest < 24, `someone sits with the young one: the grown ones come too, and never get stuck behind it or each other (${visits} visits, ${longest.toFixed(1)} s at most)`);
  },
];
stories.forEach((run, i) => { if (i % parts === part - 1) run(); });
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
