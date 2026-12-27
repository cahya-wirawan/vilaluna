// Headless checks of the hidden cave, with the real rock and the real character controller: node tools/test-cave.ts
//  1. One can walk in behind the fall, to every crystal, into the pool, and out again. Nobody gets stuck or falls through.
//  2. The rock is closed all around, and what can't be seen from outside really can't, so the game may leave it out.
//  3. The land above is as firm as before, and each of the three levels knows its own ground and water.
//  4. Nothing hangs so low that one would bump into it.
//  5. The crystals answer a hum, play back what a hand has played, and remember the song of the stones.
import { CONFIG } from '../src/config.ts';
import { CAVE_BOX, CAVE_POOL, caveCeiling, caveDepth, caveDistance, caveFloor, inCave } from '../src/world/caveShape.ts';
import { crystalAt } from '../src/world/cavePlan.ts';
import { CaveSong, recallTune, type Why } from '../src/world/caveSong.ts';
import { Garden } from '../src/world/garden.ts';
import { random } from '../src/world/noise.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { placesOf, Places } from '../src/world/places.ts';
import { RANKS, StoneRound, type Tune } from '../src/world/stoneCircle.ts';
import { cave, garden as plan, land, physics, plan as forest } from './testWorld.ts';

const C = CONFIG.world.cave, S = CONFIG.cave.song, dt = 1 / 60, speed = CONFIG.player.walkSpeed;
const [part, parts] = (process.argv[process.argv.indexOf('--part') + 1]?.match(/^\d+\/\d+$/)?.[0] ?? '1/1').split('/').map(Number);
let failures = 0, turn = 0;
const mine = () => turn++ % parts === part - 1;
const report = (ok: boolean, text: string) => { if (!ok) failures++; console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); };
type Spot = readonly [number, number];

/** Walks from place to place. Returns the seconds it took, or -1 if somebody got stuck. */
const walk = (body: CharacterBody, way: readonly Spot[], near = 0.5): number => {
  let time = 0;
  for (const [x, z] of way) for (let t = 0; ; t += dt) {
    const p = body.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < near) break;
    if (t > 25) return -1;
    body.move((dx / d) * speed, (dz / d) * speed, dt);
    time += dt;
  }
  return time;
};
const way: Spot[] = C.path.slice(1).map(([x, , z]) => [x, z] as const), hall: Spot = [5.5, 17.5];

if (mine()) {
  const body = new CharacterBody(physics);
  body.teleport(C.outside.x, C.outside.z);
  const into = walk(body, [[-9.2, -0.6], ...way, hall]);
  report(into > 0, `one can walk in behind the fall, ${into.toFixed(0)} s from the shore to the middle of the hall`);
  report(Math.abs(body.position.y - caveFloor(body.position.x, body.position.z)) < 0.25 && body.grounded, `the feet are on the floor there (${body.position.y.toFixed(2)} m)`);
  const out = walk(body, [...way].reverse().concat([[-9.4, -0.8], [C.outside.x, C.outside.z]]));
  report(out > 0 && Math.abs(body.position.y - land.height(body.position.x, body.position.z)) < 0.6, `and out again, ${out.toFixed(0)} s`);
  // Straight through the falling water, too.
  body.teleport(-10.4, -2.4);
  report(walk(body, [[-10.35, 0.6], [-10.5, 4]]) > 0, 'also straight through the falling water');
  report(body.rescues === 0, 'nobody had to be rescued on the way');
}
if (mine()) {
  // To each crystal, as close as a hand reaches.
  let far = 0, stuck = 0, missed = 0;
  for (const [i, v] of cave.voices.entries()) {
    const body = new CharacterBody(physics);
    body.teleport(hall[0], hall[1], false, 9);
    const dx = hall[0] - v.x, dz = hall[1] - v.z, d = Math.hypot(dx, dz), before: Spot = [v.x + (dx / d) * 1.2, v.z + (dz / d) * 1.2], round: Spot[] = i === 0 ? [[3.6, 22.5], [3.2, 26]] : i === 2 ? [[2.6, 21.6]] : i === 4 ? [[8.8, 21.5]] : [];
    if (walk(body, [...round, before], 0.75) < 0) stuck++;
    const eye = { x: body.position.x, y: body.position.y + CONFIG.player.eyeHeight, z: body.position.z }, to = { x: v.x + v.ax * 0.7 - eye.x, y: v.y + v.ay * 0.7 - eye.y, z: v.z + v.az * 0.7 - eye.z }, l = Math.hypot(to.x, to.y, to.z), ahead = { x: to.x / l, y: to.y / l, z: to.z / l };
    const hit = physics.distance(eye, ahead, 4, body.collider) ?? 99;
    far = Math.max(far, hit);
    if (crystalAt(cave, { x: eye.x + ahead.x * hit, y: eye.y + ahead.y * hit, z: eye.z + ahead.z * hit }) !== i) { missed++; console.log(`      crystal ${i}: hit ${hit.toFixed(2)} m of ${l.toFixed(2)} m, from ${eye.x.toFixed(1)}, ${eye.y.toFixed(1)}, ${eye.z.toFixed(1)}`); }
    physics.world.removeCollider(body.collider, false);
  }
  report(stuck === 0, `all ${cave.voices.length} singing crystals can be reached on foot${stuck ? `, but not ${stuck} of them` : ''}`);
  report(missed === 0 && far < CONFIG.touch.reach.tree, `and a hand finds each of them (${far.toFixed(2)} m away at most, ${missed} missed)`);
}
if (mine()) {
  const body = new CharacterBody(physics);
  body.teleport(hall[0], hall[1], false, 9);
  const time = walk(body, [[CAVE_POOL.x - 1.5, CAVE_POOL.z], [CAVE_POOL.x + 1, CAVE_POOL.z + 1]]), depth = CAVE_POOL.level - body.position.y;
  report(time > 0 && depth > 0.3 && depth < CONFIG.water.wadeDepth, `one can wade through the pool, ${(depth * 100).toFixed(0)} cm deep`);
  report(walk(body, [hall]) > 0, 'and come out of it again');
}
{
  // Many people who wander about at random.
  let lost = 0, held = 0, escaped = 0, low = 99, high = -99, walked = 0;
  const rnd = random(400 + part);
  for (let n = 0; n < 16; n++) {
    const body = new CharacterBody(physics);
    let a = rnd() * 6.283, still = 0;
    body.teleport(hall[0] + rnd() * 3 - 1.5, hall[1] + rnd() * 3 - 1.5, false, 9);
    for (let t = 0; t < 45; t += dt) {
      if (rnd() < dt * 0.5) a += (rnd() - 0.5) * 2.5;
      const { x, z } = body.position;
      body.move(Math.sin(a) * speed * 1.4, Math.cos(a) * speed * 1.4, dt);
      const p = body.position, moved = Math.hypot(p.x - x, p.z - z);
      walked += moved;
      if (moved < 0.003) { if ((still += dt) > 0.25) a += 1.7 + rnd(); } else still = 0;
      if (still > 6) held++;
      if (!inCave(p.x, p.y + 0.4, p.z, 0.45)) { if (p.z < 2) { escaped++; break; } lost++; }
      low = Math.min(low, p.y); high = Math.max(high, p.y);
    }
    if (body.rescues) lost++;
    physics.world.removeCollider(body.collider, false);
  }
  report(lost === 0 && held === 0, `16 people wandered ${walked.toFixed(0)} m through the cave: nobody got through the rock (${lost}) or stuck (${held}); ${escaped} found the way out`);
  report(low > CAVE_POOL.level - CAVE_POOL.depth - 0.4 && high < 10, `their feet stayed between ${low.toFixed(1)} and ${high.toFixed(1)} m`);
}
if (mine()) {
  // Rays from everywhere in the cave must meet rock, except for those that leave through the mouth.
  const rnd = random(77), [x0, y0, z0, x1, y1, z1] = CAVE_BOX;
  let open = 0, seenIn = 0, seenOut = 0, rays = 0;
  for (let n = 0; n < 60000;) {
    const p = { x: x0 + rnd() * (x1 - x0), y: y0 + rnd() * (y1 - y0), z: z0 + rnd() * (z1 - z0) };
    if (p.z < 3 || caveDistance(p.x, p.y, p.z) > -0.25) continue;
    n++;
    const u = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - u * u), d = { x: r * Math.cos(a), y: u, z: r * Math.sin(a) }, hit = physics.distance(p, d, 60) ?? 60, end = { x: p.x + d.x * hit, y: p.y + d.y * hit, z: p.z + d.z * hit };
    rays++;
    const leaves = end.z < 1.5;
    if (!leaves && !inCave(end.x, end.y, end.z, 0.6)) open++;
    if (leaves && p.x > C.deep) seenOut++;
    if (leaves && p.x > C.bend) seenIn++;
  }
  report(open === 0, `the rock is closed: ${open} of ${rays} rays got through it`);
  report(seenOut === 0, `from the hall nobody can see out (${seenOut} rays)`);
  report(seenIn === 0, `and from outside nobody can see past the bend (${seenIn} rays)`);
  // The same from outside, aimed at the mouth.
  let past = 0;
  for (let n = 0; n < 40000; n++) {
    const from = { x: -10.3 + (rnd() - 0.5) * 40, y: 8 + rnd() * 8, z: -0.5 - rnd() * 25 }, to = { x: -11.4 + rnd() * 2.4, y: 8 + rnd() * 2.6, z: 2 }, dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, l = Math.hypot(dx, dy, dz), d = { x: dx / l, y: dy / l, z: dz / l }, hit = physics.distance(from, d, 80) ?? 80;
    if (hit > l && from.x + d.x * hit > C.bend && inCave(from.x + d.x * hit, from.y + d.y * hit, from.z + d.z * hit, 0.6)) past++;
  }
  report(past === 0, `40000 looks at the way in from outside never met the hall (${past})`);
}
const garden = new Garden(plan, land, physics, null as never);
if (mine()) {
  let off = 0, thin = 99, places = 0;
  for (let x = -12; x <= 20; x += 0.5) for (let z = 3; z <= 31; z += 0.5) {
    const top = physics.groundHeight(x, z);
    if (top === null || caveDistance(x, caveFloor(x, z) + 1, z) > 0) continue;
    places++;
    if (Math.hypot(x - CONFIG.world.heroTree.x, z - CONFIG.world.heroTree.z) > 9) off = Math.max(off, Math.abs(top - land.height(x, z)) - 0.9);
    thin = Math.min(thin, land.height(x, z) - caveCeiling(x, caveFloor(x, z) + 1, z));
  }
  report(off <= 0 && thin > 2.5, `the ground above is still where it was, with at least ${thin.toFixed(1)} m of rock below it (${places} places)`);
  const inside = { x: hall[0], y: caveFloor(...hall), z: hall[1] }, above = { ...inside, y: land.height(...hall) };
  report(garden.below(inside) && !garden.below(above) && !garden.aloft(inside) && !garden.aloft(above), 'the game knows who is in the cave and who stands above it');
  let worst = 0;
  for (const v of [...cave.voices, ...C.halls]) { const x = v.x + 0.7 * Math.sign(hall[0] - v.x), z = v.z + 0.7 * Math.sign(hall[1] - v.z), y = physics.groundHeight(x, z, caveFloor(x, z) + 1)!; worst = Math.max(worst, Math.abs(garden.ground({ x, y, z }) - y)); }
  report(worst < 0.01 && Math.abs(garden.ground(above) - above.y) < 0.01, 'and the height of the ground on both levels');
  let ok = true;
  for (let x = -4; x < 18; x += 0.7) for (let z = 13; z < 29; z += 0.7) { const f = caveFloor(x, z); if (caveDistance(x, f + 1.2, z) < -0.3 && !inCave(x, f + 0.4, z)) ok = false; }
  report(ok, 'no gaps in what counts as the cave');
}
if (mine()) {
  let drip = 99, root = 99;
  for (const [x, y, z, length] of cave.drips) if (length < 0) drip = Math.min(drip, y + length - caveFloor(x, z));
  for (const points of cave.roots) if (points[0][3] < 0.09) { const [x, y, z] = points.at(-1)!; if (caveDistance(x, caveFloor(x, z) + 1, z) < -0.35) root = Math.min(root, y - caveFloor(x, z)); }
  report(drip > CONFIG.player.height + 0.35, `no stone hangs lower than ${drip.toFixed(2)} m`);
  report(root > CONFIG.player.height + 0.25, `no thin root hangs lower than ${root.toFixed(2)} m`);
  const blocked = cave.drips.filter(([x, , z, length]) => length > 0 && C.path.slice(0, 5).some(([px, , pz]) => Math.hypot(px - x, pz - z) < 1.1)).length;
  report(blocked === 0, 'no stone stands in the passage');
  const outside = forest.plants.filter((p) => inCave(p[0], p[1] + 0.3, p[2])).length;
  report(outside === 0, `no plant of the forest grows in the cave (${outside})`);
  report(cave.crystals.every((c) => c[9] >= 0 && c[9] < cave.voices.length && c.every(Number.isFinite)), `all ${cave.crystals.length} crystals belong to a voice`);
}
if (mine()) {
  // The song, without graphics or sound.
  const heard: { voice: number; at: number; why: Why }[] = [], song = new CaveSong();
  let now = 0, whole = 0, waiting = 0;
  song.onSing = (voice, _s, why) => heard.push({ voice, at: now, why });
  song.onWhole = () => { whole++; };
  song.onWaiting = () => { waiting++; };
  const run = (seconds: number, step = dt) => { for (let t = 0; t < seconds; t += step) { now += step; song.update(step); } };
  const delays = cave.voices.map((v) => Math.hypot(v.x - hall[0], v.z - hall[1]) / CONFIG.rings.speed);
  song.hum(delays); run(6);
  const order = heard.map((h) => h.voice), wanted = delays.map((d, i) => [d, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  report(order.length === 8 && order.every((v, i) => v === wanted[i]), `a hum wakes all crystals, the nearest first (${order.join(' ')})`);
  report(waiting === 1 && whole === 0, 'without a song they only answer');
  heard.length = 0;
  for (const [voice, wait] of [[2, 0.5], [4, 0.9], [5, 0.4], [2, 0]]) { song.touch(voice); run(wait); }
  run(S.echoAfter - 0.3);
  const early = heard.filter((h) => h.why === 'echo').length;
  run(6);
  const mineNotes = heard.filter((h) => h.why === 'touch'), echo = heard.filter((h) => h.why === 'echo'), same = echo.length === 4 && echo.every((h, i) => h.voice === mineNotes[i].voice && Math.abs(h.at - echo[0].at - (mineNotes[i].at - mineNotes[0].at)) < 0.05);
  report(early === 0 && same, `they play back what a hand has played, in the same rhythm (${echo.map((h) => h.voice).join(' ')})`);
  heard.length = 0;
  song.touch(3); run(5);
  report(heard.length === 1, 'a single note has no echo');

  // The stones sing their old song when someone hums among them, and the cave learns it.
  const stones = new StoneRound(), sung: number[] = [];
  let learned = null as Tune | null;
  stones.onSing = (i) => sung.push(RANKS[i]);
  stones.onTune = (t) => { learned = t; };
  stones.hum(S.old);
  for (let t = 0; t < 30; t += dt) stones.update(dt);
  report(learned === S.old && sung.join() === S.old.filter((n) => n !== null).join() && !stones.singing, `a hum among the sleeping stones brings back their old song (${sung.length} notes)`);
  learned = null; sung.length = 0;
  stones.touch(1); stones.touch(4); stones.touch(6);
  for (let t = 0; t < 12; t += dt) stones.update(dt);
  const own = learned as Tune | null; // the callback above has set it

  report(own !== null && own.length === 8 && own.filter((n) => n !== null).length === 3 && own[1] === RANKS[1] && own[4] === RANKS[4], `a melody that the player has made is remembered, too (${own?.map((n) => n ?? '-').join(' ')})`);
  stones.hum(S.old);
  report(!stones.recital, 'and a hum does not talk over it');

  for (const [name, tune, step] of [['the old song', S.old, dt], ['a melody of their own', own!, dt], ['the old song at 8 pictures per second', S.old, 0.125]] as const) {
    heard.length = 0; whole = 0; song.tune = tune;
    song.hum(delays); run(tune.length * S.beat + 6, step);
    const notes = heard.filter((h) => h.why === 'song').map((h) => h.voice);
    report(notes.join() === tune.filter((n) => n !== null).join() && whole === 1, `a hum brings back ${name}: ${notes.join(' ')}`);
  }
  song.hum(delays); run(3); song.hum(delays); run(30);
  report(whole === 2, 'a second hum in the middle does not start it again');
  report(recallTune(JSON.parse(JSON.stringify(S.old))) !== null && [null, undefined, 7, 'x', [], [1], [null, null], [1, 99], [1, -1], [1, 2.5], [0, 'a'], Array(400).fill(1)].every((v) => recallTune(v) === null), 'a stored song is checked before it is used');
}
if (mine()) {
  const places = new Places(placesOf(plan, [{ x: 0, z: -130, y: -12 }] as never, { x: -11, z: -134 }, { tree: { x: 9, y: 16.18, z: 17 }, onRock: () => false })), found: string[] = [];
  places.onFound = (p) => found.push(p.name);
  const lead = places.left.find((p) => p.name === 'cave');
  report(lead !== undefined && lead.x === C.outside.x && land.height(lead.x, lead.z) > CONFIG.world.pools[0].level, 'the young grazer can show the way as far as the fall, on dry ground');
  places.update(1, { x: hall[0], y: 20, z: hall[1], level: 'land' });
  const above = found.includes('cave');
  places.update(1, { x: hall[0], y: 4, z: hall[1], level: 'below' });
  report(!above && found.includes('cave') && !places.left.some((p) => p.name === 'cave'), 'the cave is found by those who are in it, not by those who stand above');
  report(caveDepth(-10.3, 0) < 0.05 && caveDepth(...hall) === 1, 'the way in is measured from the fall to the hall');
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
