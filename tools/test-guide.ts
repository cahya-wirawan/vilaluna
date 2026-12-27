// Headless check of the guided walk, with the real collision mesh, character controller and path search: node tools/test-guide.ts
//  1. From every stop on the land there is a way to the next one, without detours, and nobody gets stuck or falls on it.
//  2. The bridge, the great pads and the way into the hidden cave can be walked along the lines that the guide follows.
//     (tools/test-dive.ts swims its way below the fen.)
//  3. The stops lead into every place that there is to find.
//  4. The sums for eyes and feet: directions, lines, and what the walking keys would say.
import { CONFIG } from '../src/config.ts';
import { distanceTo, lookOf, rideOn, Way } from '../src/guide/steps.ts';
import { bridgeWay, CAVE_BACK, CAVE_WAY, CRYSTALS, DEEP, LAND, PADS } from '../src/guide/ways.ts';
import { ON_FOOT, Paths, type Spot } from '../src/wildlife/paths.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import { inDeep } from '../src/world/deepShape.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { placesOf } from '../src/world/places.ts';
import { raftSpots } from '../src/world/rafts.ts';
import { upright } from '../src/world/lamps.ts';
import { cave, garden, land, physics, plan, rocks } from './testWorld.ts';

let failures = 0;
const report = (ok: boolean, text: string) => { if (!ok) failures++; console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); };
const dt = 1 / 60, { walkSpeed, briskSpeed } = CONFIG.player;
const paths = new Paths(land, [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, (x, z) => land.height(x, z)), ...upright((x, z) => land.height(x, z))], ON_FOOT);
/** Every place on the way, to see which of the places in the canyon it passes. */
const been: { x: number; y: number; z: number }[] = [];

/** Walks along a line the way the guide does. Returns the seconds it takes, or -1 if something is in the way. */
const walk = (body: CharacterBody, points: readonly Spot[], speed: number, near = 0.3): { seconds: number; drop: number } => {
  const way = new Way([{ x: body.position.x, z: body.position.z }, ...points]);
  let best = 0, idle = 0, drop = 0;
  for (let seconds = 0; seconds < 120; seconds += dt) {
    const at = body.position, left = way.follow(at), to = way.ahead(1.1), l = distanceTo(at, to) || 1, pace = speed * Math.min(1, 0.2 + seconds / 0.8) * Math.min(1, 0.22 + left / 1.3), before = at.y;
    if (left < near) return { seconds, drop };
    if (way.gone > best + 0.12) { best = way.gone; idle = 0; } else if ((idle += dt) > 3.5) break;
    body.move(((to.x - at.x) / l) * pace, ((to.z - at.z) / l) * pace, dt);
    drop = Math.max(drop, (before - body.position.y) / dt);
    been.push({ ...body.position });
  }
  return { seconds: -1, drop };
};

// ---------------------------------------------------------------- 1. on the land
const legs: [string, keyof typeof LAND, keyof typeof LAND, boolean][] = [
  ['to the overlook', 'lookout', 'overlook', false], ['down to the great tree', 'overlook', 'clearing', true], ['to the flowers', 'clearing', 'flowers', false], ['to the bells', 'moss', 'bells', false], ['over the moss', 'bells', 'clearing', false],
  ['along the great pool', 'shore', 'pool', false], ['to the foot of the spring', 'pool', 'foot', false], ['along the brook', 'stream', 'brook', false], ['to the bridge', 'brook', 'root', false],
  ['to the old stone', 'slab', 'carving', false], ['to the old lamp', 'dusk', 'lamp', false], ['away from the elder', 'fen', 'view', false], ['to the striders', 'view', 'striders', false], ['to the tarn', 'heath', 'tarn', true],
];
for (const [name, from, to, brisk] of legs) {
  const a = LAND[from], b = LAND[to], body = new CharacterBody(physics);
  body.teleport(a.x, a.z);
  if (!paths.free(a.x, a.z) || !paths.free(b.x, b.z)) { report(false, `${name}: ${paths.free(a.x, a.z) ? to : from} is not free ground`); continue; }
  const route = paths.clear(a, b) ? [b] : paths.route(a, b, 400);
  if (!route) { report(false, `${name}: no way`); continue; }
  const { seconds, drop } = walk(body, route, brisk ? briskSpeed : walkSpeed), y = body.position.y, straight = distanceTo(a, b);
  report(seconds > 0 && seconds < 24 && drop < 4.5 && body.rescues === 0 && Math.abs(y - land.height(b.x, b.z)) < 0.6, `${name}: ${seconds < 0 ? `stuck at ${body.position.x.toFixed(1)}, ${body.position.z.toFixed(1)}` : `${seconds.toFixed(0)} s for ${straight.toFixed(0)} m as the moth flies`}, sinks ${drop.toFixed(1)} m/s at most`);
}

// ---------------------------------------------------------------- 2. bridge, pads and cave
{
  const body = new CharacterBody(physics);
  body.teleport(LAND.root.x, LAND.root.z);
  const { seconds } = walk(body, bridgeWay(garden.path), walkSpeed);
  report(seconds > 0 && Math.abs(body.position.y - garden.level) < 0.8, `up the bridge into the garden: ${seconds.toFixed(0)} s, ${body.position.y.toFixed(1)} m high`);
  const on = walk(body, [{ x: -39.6, z: -5 }, { x: -38, z: -7.1 }, { x: garden.x + 1.2, z: garden.z - 1.5 }, CONFIG.ride.home], walkSpeed);
  report(on.seconds > 0 && Math.abs(body.position.y - garden.level) < 1.5, `through the garden to its edge: ${on.seconds.toFixed(0)} s`);
}
{
  const body = new CharacterBody(physics), first = PADS[0], route = paths.route(LAND.striders, paths.nearest(first, LAND.striders, 4) ?? first, 200);
  body.teleport(LAND.striders.x, LAND.striders.z);
  const shore = route ? walk(body, route, walkSpeed) : { seconds: -1 }, over = walk(body, PADS, walkSpeed), last = PADS[PADS.length - 1];
  report(shore.seconds > 0 && over.seconds > 0 && distanceTo(body.position, last) < 0.5, `to the pads in ${shore.seconds.toFixed(0)} s, and over them in ${over.seconds.toFixed(0)} s`);
}
{
  const body = new CharacterBody(physics);
  body.teleport(LAND.fall.x, LAND.fall.z);
  const { seconds } = walk(body, CAVE_WAY, walkSpeed), hall = CONFIG.world.cave.halls[0];
  report(seconds > 0 && distanceTo(body.position, hall) < 4 && body.position.y < 8, `behind the fall into the hall of the cave: ${seconds.toFixed(0)} s, floor at ${body.position.y.toFixed(1)} m`);
  // From crystal to crystal, as in the tour, and back around the carved stone.
  const legs = CRYSTALS.map((c) => {
    const v = cave.voices.reduce((a, b) => (Math.hypot(b.x - c.x, b.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z) ? b : a)), k = v.length * 0.5, to = { x: v.x + v.ax * k, z: v.z + v.az * k }, f = body.position, d = distanceTo(f, to);
    return walk(body, [{ x: to.x + ((f.x - to.x) / d) * 1.75, z: to.z + ((f.z - to.z) / d) * 1.75 }], walkSpeed).seconds;
  });
  legs.push(walk(body, CAVE_BACK, walkSpeed).seconds);
  report(legs.every((s) => s >= 0 && s < 9) && distanceTo(body.position, hall) < 0.6, `to two crystals and back around the stone: ${legs.map((s) => s.toFixed(1)).join(', ')} s`);
}

// ---------------------------------------------------------------- 3. every place
{
  // Where chapters begin, and where the guide walks up to something.
  for (const s of Object.values(LAND)) been.push({ x: s.x, y: land.height(s.x, s.z), z: s.z });
  const { stones: circle, fen } = CONFIG.world;
  been.push({ x: circle.x, y: land.height(circle.x, circle.z), z: circle.z }, { x: fen.elder.x + 3, y: land.height(fen.elder.x + 3, fen.elder.z), z: fen.elder.z });
  const foot = { x: -25.7, z: -9 }, hall = CONFIG.world.cave.halls[0];
  for (const p of [...DEEP.well, ...DEEP.hall, ...DEEP.blue]) been.push({ x: p.x, y: p.y - CONFIG.diving.eye, z: p.z });
  // Where the carved stones lead to is not told.
  for (const p of placesOf(garden, raftSpots(), foot).filter((q) => q.name !== 'rim')) {
    const levels = { land: (b: { x: number; y: number; z: number }) => Math.abs(b.y - land.height(b.x, b.z)) < 1.2, aloft: (b: { y: number }) => b.y > garden.level - 1.2, below: (b: { x: number; y: number; z: number }) => (b.y < 8.5 && distanceTo(b, hall) < 12) || inDeep(b.x, b.y + 0.4, b.z) };
    const closest = been.filter(levels[p.level]).reduce((d, b) => Math.min(d, distanceTo(b, p)), Infinity);
    report(closest < p.r - 0.3, `${p.title}: comes as close as ${closest.toFixed(1)} m, it counts within ${p.r.toFixed(1)} m`);
  }
}

// ---------------------------------------------------------------- 4. sums
{
  const eye = { x: 3, y: 2, z: -4 }, l = lookOf({ x: 3, y: 2, z: -9 }, eye), left = lookOf({ x: -2, y: 7, z: -4 }, eye);
  report(Math.abs(l.yaw) < 1e-9 && Math.abs(l.pitch) < 1e-9 && Math.abs(left.yaw - Math.PI / 2) < 1e-9 && Math.abs(left.pitch - Math.PI / 4) < 1e-9, 'directions: straight ahead is 0, left is positive, up is positive');
  let worst = 0;
  for (let i = 0; i < 40; i++) {
    const yaw = i * 0.7, to = { x: Math.sin(i * 1.3) * 5, z: Math.cos(i * 1.3) * 5 }, keys = { x: 0, y: 0 }, sin = Math.sin(yaw), cos = Math.cos(yaw);
    rideOn(keys, { x: 0, z: 0 }, to, yaw, 1);
    // The same sum as in player.ts.
    worst = Math.max(worst, Math.hypot(keys.x * cos - keys.y * sin - to.x / 5, -keys.x * sin - keys.y * cos - to.z / 5));
  }
  report(worst < 1e-9, 'the walking keys lead to the goal, wherever one looks');
  const way = new Way([{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }]);
  way.gone = 3.9;
  const a = way.ahead(1.1), lefts = way.follow({ x: 4, z: 0.6 });
  report(Math.abs(a.x - 4) < 1e-9 && Math.abs(a.z - 1) < 1e-9 && Math.abs(lefts - 2.4) < 0.06, 'lines are followed around corners');
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
