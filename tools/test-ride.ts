// Headless checks of the flight on the great sky ray: node tools/test-ride.ts
//  1. Its ways join without a jolt, and nothing about them is fast, steep or sharp.
//  2. There is room on all sides: to the land, trees, floating rocks, roots, hovering stones and falling water.
//  3. It comes to those who are still or hum in the garden, and to nobody else. It waits, and leaves if someone rushes about.
//  4. A whole flight with the real player: the eyes move smoothly at every frame rate, and end up in the garden.
//  5. One can get off at any moment and always stands on good ground.
//  6. The small rays of the heath fly along, and never come too close.
import { readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import type { Input } from '../src/player/input.ts';
import { crownsOf } from '../src/wildlife/bark.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { GreatRay, waysOfTheGreatRay, type GreatMood } from '../src/wildlife/greatRay.ts';
import { Rays, type Breeze } from '../src/wildlife/rays.ts';
import type { Bearing, Skyway } from '../src/wildlife/skyway.ts';
import { Garden } from '../src/world/garden.ts';
import type { IslandPlan } from '../src/world/islands.ts';
import { garden as plan, land, physics, plan as forest } from './testWorld.ts';

Object.assign(globalThis, { localStorage: { getItem: () => null, setItem: () => {} }, matchMedia: () => ({ matches: false }) });
const { Player } = await import('../src/player/player.ts'), { Riding } = await import('../src/player/riding.ts'), { settings } = await import('../src/core/settings.ts');

const R = CONFIG.ride, rock = CONFIG.world.islands.rocks.find((r) => r.name === 'garden')!, deg = 180 / Math.PI;
const [part, parts] = (process.argv[process.argv.indexOf('--part') + 1]?.match(/^\d+\/\d+$/)?.[0] ?? '1/1').split('/').map(Number);
let failures = 0, turn = 0;
const mine = () => turn++ % parts === part - 1;
const report = (ok: boolean, text: string) => { if (!ok) failures++; console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); };
const ways = waysOfTheGreatRay(), named = Object.entries(ways) as [GreatMood | 'tour', Skyway][];
const visitor = (o: Partial<Visitor> = {}): Visitor => ({ x: R.home.x, y: 37.6, z: R.home.z, eye: 1, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'aloft', ...o });
const breeze: Breeze = { gustAt: (x, z) => 0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.03), direction: { value: { x: 0.8, y: 0.6 } } };

if (mine()) {
  const at = (w: Skyway, s: number) => w.at(s, {} as Bearing), gap = (a: Bearing, b: Bearing) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) + Math.hypot(a.dx - b.dx, a.dy - b.dy, a.dz - b.dz) + Math.abs(a.curve - b.curve) * 5;
  const joints: [string, Bearing, Bearing][] = [
    ['circle to come', at(ways.circle, ways.circle.knot(R.come.from)), at(ways.come, 0)], ['leave to circle', at(ways.leave, ways.leave.length), at(ways.circle, ways.circle.knot(R.leave.to))],
    ['come to tour', at(ways.come, ways.come.length), at(ways.tour, 0)], ['tour to leave', at(ways.tour, ways.tour.length), at(ways.leave, 0)], ['circle to itself', at(ways.circle, 1e-6), at(ways.circle, ways.circle.length - 1e-6)],
  ];
  for (const [name, a, b] of joints) report(gap(a, b) < 1e-3, `${name}: joined without a jolt (${gap(a, b).toExponential(0)})`);
  for (const [name, way] of named) {
    const b = {} as Bearing, last = {} as Bearing;
    let side = 0, turning = 0, steep = 0, push = 0, time = 0, wrong = 0, twist = 0;
    way.at(0, last);
    for (let s = 0.1; s <= way.length; s += 0.1) {
      way.at(s, b);
      const v = way.speed(s), u = way.speed(s - 0.1), yaw = Math.atan2(-b.dx, -b.dz) - Math.atan2(-last.dx, -last.dz), step = Math.atan2(Math.sin(yaw), Math.cos(yaw)) / 0.1;
      if (Math.abs(step - (b.curve + last.curve) / 2) > 0.004) wrong++;
      twist = Math.max(twist, Math.abs(b.curve - last.curve) * v * v * 10);
      side = Math.max(side, v * v * Math.abs(b.curve)); turning = Math.max(turning, v * Math.abs(b.curve)); steep = Math.max(steep, Math.abs(b.dy)); push = Math.max(push, Math.abs(v * v - u * u) / 0.2);
      time += 0.1 / Math.max(0.1, (v + u) / 2);
      Object.assign(last, b);
    }
    const tour = name === 'tour', G = R.gentle, k = tour ? 1 : R.alone;
    report(wrong === 0, `${name}: the bends are what they say (${wrong} differ)`);
    report(side < G.side * k * k * 1.03 && turning < G.turn * k * 1.03 && push < G.push * k * 1.05 && steep < 0.32, `${name}: ${way.length.toFixed(0)} m in ${time.toFixed(0)} s, at most ${side.toFixed(2)} m/s² sideways, ${push.toFixed(2)} ahead, ${(turning * deg).toFixed(0)}° per second, ${(Math.asin(steep) * deg).toFixed(0)}° steep`);
    if (tour) report(time > 140 && time < 210 && twist < 0.9, `tour: just under three minutes, and bends begin slowly (${twist.toFixed(2)} m/s³)`);
  }
}
if (mine()) {
  // Everything that is above the land.
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), A = new URL('../public/assets/', import.meta.url).pathname, S = 8, grid = new Map<string, number[]>(), key = (x: number, y: number, z: number) => `${Math.floor(x / S)},${Math.floor(y / S)},${Math.floor(z / S)}`;
  let count = 0;
  for (const file of ['islands.glb', 'islandLeaves.glb']) for (const node of (await io.read(A + file)).getRoot().listNodes()) {
    if (!node.getMesh() || /lod[1-9]|_far|shade|pebble/.test(node.getName())) continue;
    const p = node.getMesh()!.listPrimitives()[0].getAttribute('POSITION')!, m = node.getWorldMatrix(), e = [0, 0, 0];
    for (let i = 0; i < p.getCount(); i++) {
      p.getElement(i, e);
      const [x, y, z] = [0, 1, 2].map((r) => m[r] * e[0] + m[4 + r] * e[1] + m[8 + r] * e[2] + m[12 + r]), k = key(x, y, z), cell = grid.get(k);
      if (cell) cell.push(x, y, z); else grid.set(k, [x, y, z]);
      count++;
    }
  }
  const near = (x: number, y: number, z: number): number => {
    let d = S;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const c = grid.get(key(x + i * S, y + j * S, z + k * S)); if (c) for (let n = 0; n < c.length; n += 3) d = Math.min(d, Math.hypot(c[n] - x, c[n + 1] - y, c[n + 2] - z)); }
    return d;
  };
  const crowns = crownsOf(forest), { stones, falls } = JSON.parse(await readFile(A + 'islands.json', 'utf8')) as IslandPlan & { stones: number[][]; falls: { footX: number; footZ: number; x: number; z: number; y: number; end: number }[] };
  const edge = (x: number, z: number) => Math.hypot(x - rock.x, z - rock.z) < rock.radius + 7;
  for (const [name, way] of named) {
    const b = {} as Bearing;
    let ground = 99, tree = 99, rocks = 99, stone = 99, fall = 99, solid = 99, wing = 99;
    for (let s = 0; s < way.length; s += 0.5) {
      way.at(s, b);
      const flat = Math.hypot(b.dx, b.dz), rx = -b.dz / flat, rz = b.dx / flat, atEdge = edge(b.x, b.z);
      for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const x = b.x + rx * u * R.span, z = b.z + rz * u * R.span;
        ground = Math.min(ground, b.y - land.height(x, z));
        for (const c of crowns) if (Math.hypot(c.x - x, c.z - z) < c.r + 0.5) tree = Math.min(tree, b.y - c.top);
        if (!atEdge) wing = Math.min(wing, near(x, b.y, z));
      }
      if (!atEdge) rocks = Math.min(rocks, near(b.x, b.y, b.z)); else solid = Math.min(solid, near(b.x, b.y, b.z), near(b.x, b.y + R.seat.up, b.z));
      for (const q of stones) stone = Math.min(stone, Math.hypot(q[0] - b.x, Math.max(0, Math.abs(q[1] - b.y) - q[7]), q[2] - b.z) - q[3]);
      for (const f of falls) if (b.y < f.y + 1 && b.y > f.end - 1) for (let t = 0; t <= 1; t += 0.1) fall = Math.min(fall, Math.hypot(f.x + (f.footX - f.x) * t - b.x, f.z + (f.footZ - f.z) * t - b.z));
      // The same with the solid world: nothing within an arm's length of the rider, in any direction.
      for (let k = 0; k < 14; k++) { const a = k * 2.4, up = 1 - (2 * k + 1) / 14, r = Math.sqrt(1 - up * up), hit = physics.distance({ x: b.x, y: b.y + R.seat.up, z: b.z }, { x: Math.cos(a) * r, y: up, z: Math.sin(a) * r }, 4); if (hit !== null && hit < 4) solid = Math.min(solid, hit); }
    }
    report(ground > 5 && tree > 1.2, `${name}: at least ${ground.toFixed(1)} m above the land and ${tree.toFixed(1)} m above every crown`);
    report(rocks > 4 && wing > 2, `${name}: ${rocks >= S ? 'more than 8' : rocks.toFixed(1)} m to floating rocks and roots, ${wing >= S ? 'more than 8' : wing.toFixed(1)} m from the wings (${count} points)`);
    report(stone > 2 && fall > 4.5, `${name}: ${stone > 50 ? 'far' : `${stone.toFixed(1)} m`} from hovering stones, ${fall > 50 ? 'far' : `${fall.toFixed(1)} m`} from falling water`);
    report(solid > 0.9, `${name}: nothing solid comes closer to the rider than ${solid.toFixed(1)} m`);
  }
  report(Math.abs(ways.come.at(ways.come.length, {} as Bearing).y - plan.level) < 0.8, 'its back is level with the edge of the garden');
}

/** Lets time pass for the ray alone. */
const pass = (g: GreatRay, v: Visitor, seconds: number, until: () => boolean = () => false, dt = 1 / 30): number => { let t = 0; for (; t < seconds && !until(); t += dt) g.update(dt, v); return t; };
if (mine()) {
  const moods: GreatMood[] = [], fresh = () => { const g = new GreatRay(rock); moods.length = 0; g.onMood = (m) => moods.push(m); return g; };
  let slowest = 0, fastest = 1e9, heard = 0;
  for (let i = 0; i < 16; i++) {
    const g = fresh();
    g.onHeard = () => heard++;
    pass(g, visitor(), i * 3.4);
    const time = pass(g, visitor({ calm: 0.6 }), 120, () => g.waiting);
    slowest = Math.max(slowest, time); fastest = Math.min(fastest, time);
  }
  report(slowest < 46 && heard === 16, `it comes to a quiet person in the garden within ${fastest.toFixed(0)} to ${slowest.toFixed(0)} s, and says once that it has noticed them`);
  let g = fresh();
  pass(g, visitor({ calm: 0.1 }), 200);
  report(moods.length === 0, 'it does not come to someone who walks about');
  pass(g, visitor({ calm: 1, level: 'land', y: 16 }), 200);
  report(moods.length === 0, 'nor to someone on the land below');
  g.hear(visitor({ level: 'land', y: 16 }));
  pass(g, visitor({ level: 'land', y: 16 }), 100);
  report(moods.length === 0, 'who only gets an answer when they hum');
  g.hear(visitor());
  const time = pass(g, visitor(), 120, () => g.waiting);
  report(g.waiting && moods.join() === 'come,wait', `a hum in the garden is enough (${time.toFixed(0)} s)`);
  pass(g, visitor({ calm: 0.2 }), 200);
  report(g.waiting, 'it waits as long as someone is near');
  pass(g, visitor({ x: rock.x - 200, level: 'land' }), R.waits + 40);
  report(g.mood === 'circle' && moods.join() === 'come,wait,leave,circle', `and goes back to its circle ${R.waits} s after they have gone`);
  g = fresh();
  g.hear(visitor());
  pass(g, visitor(), 120, () => g.waiting);
  pass(g, visitor({ alarm: 1, speed: 3 }), 1);
  report((g.mood as GreatMood) === 'leave', 'it leaves when someone rushes about');
  const soon = pass(g, visitor({ calm: 1 }), 200, () => g.waiting);
  report(g.waiting && soon > 20, `but comes again to those who are still (${soon.toFixed(0)} s)`);
  g = fresh();
  let jump = 0, spin = 0, bad = 0, last = { x: g.x, y: g.y, z: g.z, yaw: g.yaw };
  const rnd = [0.016, 0.034, 0.008, 0.05, 0.02];
  for (let i = 0; i < 40000; i++) {
    const dt = rnd[i % 5], v = i % 9000 < 4500 ? visitor({ calm: 0.8 }) : visitor({ level: 'land', x: 60 });
    g.update(dt, v);
    jump = Math.max(jump, Math.hypot(g.x - last.x, g.y - last.y, g.z - last.z) / dt); spin = Math.max(spin, Math.abs(Math.atan2(Math.sin(g.yaw - last.yaw), Math.cos(g.yaw - last.yaw))) / dt);
    if (![g.x, g.y, g.z, g.yaw, g.speed, g.phase, g.effort, g.voice, g.climb, g.curve, g.turn.w].every(Number.isFinite)) bad++;
    last = { x: g.x, y: g.y, z: g.z, yaw: g.yaw };
  }
  report(jump < R.gentle.speed * R.alone * 1.1 && spin < 0.36 && bad === 0, `over ${(40000 * 0.0256 / 60).toFixed(0)} minutes of coming and going it never jumps (${jump.toFixed(1)} m/s, ${(spin * deg).toFixed(0)}° per second, ${bad} broken numbers)`);
}

const input = { x: 0, y: 0, yaw: 0, pitch: 0, brisk: false } as unknown as Input, camera = new PerspectiveCamera(62, 16 / 9, 0.1, 1000), garden = new Garden(plan, land, physics, null as never);
/** Someone who stands beside the waiting ray. */
const scene = () => {
  const great = new GreatRay(rock), player = new Player(physics, camera), riding = new Riding(player, great, garden), fades = { count: 0 };
  riding.onFade = () => { fades.count++; };
  player.place(R.home.x, R.home.z, 20, 0, true);
  great.hear(visitor());
  pass(great, visitor(), 120, () => great.waiting);
  const step = (dt: number) => { great.update(dt, visitor({ ...player.body.position })); riding.update(dt); player.update(input, dt); };
  return { great, player, riding, fades, step, done: () => physics.world.removeCollider(player.body.collider, false) };
};
if (mine()) {
  const s = scene(), eye = { x: 0, y: 0, z: 0 };
  s.step(1 / 60);
  Object.assign(eye, camera.position);
  const to = { x: s.great.x - eye.x, y: s.great.y - eye.y, z: s.great.z - eye.z }, l = Math.hypot(to.x, to.y, to.z), look = { x: to.x / l, y: to.y / l, z: to.z / l };
  report(s.riding.offers(eye, look) && !s.riding.offers(eye, { x: -look.x, y: 0, z: -look.z }), `it can be reached from the edge (${l.toFixed(1)} m), by looking at it`);
  report(!s.riding.offers({ ...eye, x: eye.x - 9, z: eye.z + 8 }, look), 'but not from the far side of the garden');
  s.done();
}
const flight = (dt: (i: number) => number, name: string, plain = false) => {
  settings.values.reducedMotion = plain;
  const s = scene();
  s.step(1 / 60);
  let fades = s.fades.count;
  s.riding.board();
  let t = 0, i = 0, quick = 0, push = 0, before = 1 / 60, when = '', spin = 0, tilt = 0, far = 0, low = 99, apart = 0;
  const p = { ...{ x: camera.position.x, y: camera.position.y, z: camera.position.z } }, v = { x: 0, y: 0, z: 0 };
  let yaw = camera.rotation.y;
  for (; t < 260 && s.riding.active; i++) {
    const d = dt(i);
    s.step(d);
    t += d;
    const c = camera.position, n = { x: (c.x - p.x) / d, y: (c.y - p.y) / d, z: (c.z - p.z) / d }, w = Math.atan2(Math.sin(camera.rotation.y - yaw), Math.cos(camera.rotation.y - yaw)) / d, faded = s.fades.count > fades;
    if (!faded && s.riding.active) {
      quick = Math.max(quick, Math.hypot(n.x, n.y, n.z));
      if (i > 1) { const now = Math.hypot(n.x - v.x, n.y - v.y, n.z - v.z) / Math.max((d + before) / 2, 1 / 60); if (now > push) { push = now; when = `${s.riding.state} ${t.toFixed(1)} s`; } }
      if (s.riding.state === 'air') { spin = Math.max(spin, Math.abs(w)); low = Math.min(low, c.y - land.height(c.x, c.z)); apart = Math.max(apart, Math.abs(Math.hypot(c.x - s.great.x, c.z - s.great.z) - Math.abs(R.seat.ahead))); }
    }
    fades = s.fades.count;
    far = Math.max(far, Math.hypot(c.x - rock.x, c.z - rock.z));
    tilt = Math.max(tilt, Math.abs(camera.rotation.z));
    Object.assign(p, { x: c.x, y: c.y, z: c.z }); Object.assign(v, faded ? { x: 0, y: 0, z: 0 } : n);
    yaw = camera.rotation.y; before = d;
  }
  for (let k = 0; k < 90; k++) s.step(1 / 60);
  const b = s.player.body, home = Math.hypot(b.position.x - R.home.x, b.position.z - R.home.z);
  report(!s.riding.active && home < 0.6 && garden.aloft({ ...b.position, y: b.position.y + 0.1 }) && b.grounded && b.rescues === 0, `${name}: ${t.toFixed(0)} s there and back, up to ${far.toFixed(0)} m away, and then on their feet in the garden`);
  report(quick < 6.4 && push < 2.2 && tilt === 0 && apart < 0.02, `${name}: the eyes move at most ${quick.toFixed(1)} m/s, change by ${push.toFixed(2)} m/s² (${when}), stay level and in their seat`);
  report(plain ? spin < 1e-6 && s.fades.count === 2 : spin < 0.215 && s.fades.count === 0, plain ? `${name}: the view never turns by itself, and fades instead of climbing (${s.fades.count} times)` : `${name}: the view turns by ${(spin * deg).toFixed(0)}° per second at most`);
  report(low > 6, `${name}: never lower than ${low.toFixed(1)} m`);
  report(s.great.waiting && !s.great.ridden, `${name}: the ray waits again, for another flight`);
  settings.values.reducedMotion = false;
  s.done();
};
if (mine()) flight(() => 1 / 60, '60 pictures per second');
if (mine()) { flight((i) => [0.016, 0.033, 0.05, 0.012, 0.021][i % 5], 'an uneven rate'); flight(() => 1 / 30, 'reduced motion', true); }
if (mine()) {
  // Off at every moment of the flight.
  let wet = 0, stuck = 0, lost = 0, close = 0;
  const seen = new Map<string, number>(), { length } = ways.tour;
  for (let i = 0; i < 24; i++) {
    const s = scene();
    s.step(1 / 60);
    s.riding.board();
    const when = ((i + 0.5) / 24) * length;
    for (let t = 0; t < 260 && !(s.riding.state === 'air' && s.great.flown > when); t += 1 / 20) s.step(1 / 20);
    s.riding.leave();
    const { body } = s.player;
    for (let k = 0; k < 40; k++) s.step(1 / 60);
    const at = { ...body.position }, aloft = garden.aloft({ ...at, y: at.y + 0.1 }), ground = aloft ? garden.height(at.x, at.z) : land.height(at.x, at.z);
    if (s.riding.active || !body.grounded || Math.abs(at.y - ground) > 0.35 || s.fades.count !== 1) lost++;
    if (!aloft && at.z < -70 && ground < CONFIG.world.fen.water + 0.05) wet++;
    // From there they can walk on.
    let free = 0;
    for (let a = 0; a < 6.28; a += 0.785) { body.teleport(at.x, at.z, aloft); for (let k = 0; k < 150; k++) body.move(Math.sin(a) * 1.4, Math.cos(a) * 1.4, 1 / 60); if (Math.hypot(body.position.x - at.x, body.position.z - at.z) > 2) free++; }
    if (free < 5) stuck++;
    const name = `${at.x.toFixed(0)}, ${at.z.toFixed(0)}`;
    seen.set(name, (seen.get(name) ?? 0) + 1);
    if (forest.plants.some((q) => forest.kinds[q[9]].trunk > 0 && Math.hypot(q[0] - at.x, q[2] - at.z) < forest.kinds[q[9]].trunk * q[4] + 0.5)) close++;
    // The ray finishes its way alone.
    if (i % 6 === 0) { const g = s.great; pass(g, visitor({ level: 'land', x: at.x, z: at.z }), 400, () => g.mood === 'circle', 1 / 20); if (g.mood !== 'circle') lost++; }
    s.done();
  }
  report(lost === 0 && wet === 0, `whoever gets off on the way stands on dry land (${lost} lost, ${wet} in the water): ${[...seen].map(([k, n]) => `${n}x at ${k}`).join('; ')}`);
  report(stuck === 0 && close === 0, `and can walk on from there (${stuck} stuck, ${close} beside a trunk)`);
}
if (mine()) {
  // The small ones of the heath, with and without a rider above them.
  let who = '', least = 99, head = 99, aside = 99, together = 0, joined = 0, below = 99, runs = 0, quick = 0, after = 0;
  const air = new Rays(land, crownsOf(forest), breeze).air;
  for (let run = 0; run < 4; run++) {
    const rays = new Rays(land, crownsOf(forest), breeze), g = new GreatRay(rock), away = visitor({ z: 700, level: 'land' });
    for (let t = 0; t < 20 + run * 23; t += 1 / 30) rays.update(1 / 30, away);
    g.hear(visitor());
    pass(g, visitor(), 120, () => g.waiting);
    g.depart();
    if (run === 3) g.ridden = false;
    const mates = new Set<unknown>(), last = rays.all.map((r) => ({ x: r.x, y: r.y, z: r.z }));
    for (let t = 0; t < 200 && !g.waiting; t += 1 / 30) {
      g.update(1 / 30, visitor()); rays.update(1 / 30, away, g);
      for (const [i, r] of rays.all.entries()) {
        const flat = Math.hypot(r.x - g.x, r.z - g.z), d = Math.hypot(flat, r.y - g.y);
        if (d < least) { least = d; who = `${r.mood}, run ${run}, ${g.flown.toFixed(0)} m, ${flat.toFixed(1)} m aside, ${(r.y - g.y).toFixed(1)} m above`; }
        head = Math.min(head, Math.hypot(flat, r.y - g.y - R.seat.up));
        if (r.mood === 'escort') { mates.add(r); if (d < 14) together += 1 / 30; }
        below = Math.min(below, r.y - air.top(r.x, r.z));
        for (const c of air.towers) aside = Math.min(aside, Math.hypot(r.x - c.x, r.z - c.z) - c.r - r.span / 2);
        quick = Math.max(quick, Math.hypot(r.x - last[i].x, r.y - last[i].y, r.z - last[i].z) * 30);
        last[i] = { x: r.x, y: r.y, z: r.z };
      }
    }
    after += rays.all.filter((r) => r.mood === 'escort').length;
    if (run < 3) { joined += mates.size; runs++; } else report(mates.size === 0, 'without a rider, none of the small rays follows it');
  }
  report(joined / runs >= 2 && together / runs > 20, `over the heath ${(joined / runs).toFixed(1)} small rays fly along, for ${(together / runs / Math.max(1, joined / runs)).toFixed(0)} s each`);
  report(least > 3.6 && head > 3.4, `they never come closer than ${least.toFixed(1)} m to the great one (${who}), ${head.toFixed(1)} m to the rider`);
  report(air.towers.length > 0 && aside > 0.5, `and ${aside.toFixed(1)} m away from the crown of the old tree, which is too high for them`);
  report(below > 0.5 && quick < 11 && after === 0, `they stay ${below.toFixed(1)} m above the crowns, fly up to ${quick.toFixed(1)} m/s, and go home afterwards`);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
