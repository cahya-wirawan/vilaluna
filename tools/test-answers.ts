// What answers a touch in the Lowfen, on the Windmoor and aloft, without a browser: node tools/test-answers.ts
//  1. The great pads carry people over the pond, both ways and with dry feet. Whoever steps off can climb back up.
//  2. The singing stones: who sings when, and that they fall asleep.
//  3. A called gust travels, dies away, and never grows too strong.
//  4. Lanterns, globes, handrails and the roots of the bridge: who answers, and when.
import { CONFIG } from '../src/config.ts';
import { nightColour } from '../src/rendering/night.ts';
import { createNoiseTexture } from '../src/rendering/noiseTexture.ts';
import { Wind } from '../src/rendering/wind.ts';
import { worldTime } from '../src/rendering/worldTime.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import { railAt, relay, singingRoots, stirred } from '../src/world/answers.ts';
import { touchable } from '../src/world/forestPlan.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { raftSpots, raftUnder } from '../src/world/rafts.ts';
import { StoneRound } from '../src/world/stoneCircle.ts';
import { garden, land, physics, plan, rocks, stones } from './testWorld.ts';

const A = CONFIG.answers, dt = 1 / 60, WATER = CONFIG.world.fen.water;
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); if (!ok) failed++; };

// 1. Pads.
const rafts = raftSpots(), plants = touchable(plan), pads = rafts.map((r) => plants.find((p) => p.species === 'raft' && Math.hypot(p.x - r.x, p.z - r.z) < 0.05));
check(rafts.length >= 12 && pads.every(Boolean) && new Set(pads).size === rafts.length, `every one of ${rafts.length} pads is where the game looks for it`);
for (const [way, speed] of [[rafts, CONFIG.player.walkSpeed], [[...rafts].reverse(), CONFIG.player.walkSpeed], [rafts, CONFIG.player.briskSpeed]] as const) for (const lane of [-0.55, 0, 0.55]) {
  const body = new CharacterBody(physics), trodden = new Set<number>(), dx0 = way[1].x - way[0].x, dz0 = way[1].z - way[0].z, l0 = Math.hypot(dx0, dz0);
  body.teleport(way[0].x - (dx0 / l0) * 4, way[0].z - (dz0 / l0) * 4);
  let n = 0, wet = 0, jump = 0, was = body.position.y, time = 0;
  while (n < way.length && time < 60) {
    const a = way[Math.max(0, n - 1)], b = way[Math.min(way.length - 1, Math.max(1, n))], sx = -(b.z - a.z), sz = b.x - a.x, s = Math.hypot(sx, sz) || 1, dx = way[n].x + (sx / s) * lane - body.position.x, dz = way[n].z + (sz / s) * lane - body.position.z, l = Math.hypot(dx, dz);
    if (l < 0.35) { n++; continue; }
    body.move((dx / l) * speed, (dz / l) * speed, dt);
    time += dt;
    const on = raftUnder(rafts, body.position);
    if (on >= 0) trodden.add(on);
    if (trodden.size > 1 && trodden.size < rafts.length) wet = Math.max(wet, WATER - body.position.y);
    jump = Math.max(jump, Math.abs(body.position.y - was)); was = body.position.y;
  }
  check(n === way.length && trodden.size === rafts.length && wet <= 0 && jump < 0.12 && body.rescues === 0, `over the pads ${way === rafts ? 'from left to right' : 'and back'}, ${lane} m to the side at ${speed} m/s: ${n === way.length ? `${time.toFixed(0)} s` : `stuck after ${n}`}, ${trodden.size} pads sang, feet ${wet > 0 ? `${wet.toFixed(2)} m under water` : 'dry'}, largest step ${jump.toFixed(2)} m`);
}
{
  let back = 0, tried = 0, where = '';
  for (let i = 1; i < rafts.length - 1; i++) for (const side of [-1, 1]) {
    const body = new CharacterBody(physics), r = rafts[i], q = rafts[i + 1], l = Math.hypot(q.x - r.x, q.z - r.z), sx = (-(q.z - r.z) / l) * side, sz = ((q.x - r.x) / l) * side;
    body.teleport(r.x, r.z);
    for (let f = 0; f < 60 * 2.2; f++) body.move(sx * 2, sz * 2, dt);
    const low = body.position.y;
    for (let f = 0; f < 60 * 5; f++) { const dx = r.x - body.position.x, dz = r.z - body.position.z, d = Math.hypot(dx, dz) || 1; body.move((dx / d) * Math.min(2, d * 4), (dz / d) * Math.min(2, d * 4), dt); }
    tried++;
    if (raftUnder(rafts, body.position) === i && low < WATER) back++; else if (low < WATER) where = `pad ${i}`; else back++;
  }
  check(back === tried, `off the pads and back up: ${back} of ${tried}${where ? `, not at ${where}` : ''}`);
}

// 2. Stones.
{
  const round = new StoneRound(), sung: [number, boolean][] = [];
  round.onSing = (i, first) => sung.push([i, first]);
  for (let t = 0; t < 10; t += dt) round.update(dt);
  check(!sung.length && !round.singing, 'the stones are silent until someone comes');
  round.touch(2); round.touch(5);
  const before = sung.length;
  for (let t = 0; t < A.stones.beat * stones.length * 3 + 0.01; t += dt) round.update(dt);
  const later = sung.slice(before);
  check(before === 2 && sung.slice(0, 2).every(([, first]) => first) && later.length === 6 && later.every(([i], k) => i === later[k % 2][0]) && new Set(later.map(([i]) => i)).size === 2, `two stones awake sing in turn: ${later.map(([i]) => i).join(' ')}`);
  round.touch(2);
  sung.length = 0;
  for (let t = 0; t < A.stones.beat * stones.length * 2; t += dt) round.update(dt);
  check(sung.every(([i]) => i === 5) && sung.length === 2, 'a second touch lets one sleep again');
  for (let t = 0; t < A.stones.beat * stones.length * (A.stones.rounds + 1); t += 0.25) round.update(0.25);
  check(!round.singing, `left alone, they fall asleep after ${(A.stones.beat * stones.length * A.stones.rounds / 60).toFixed(1)} minutes`);
  check(stones.every((s) => Math.abs(s.y - (physics.groundHeight(s.x + 1.2, s.z) ?? 99)) < 1.2) && stones.every((s) => obstaclesOf(plan, rocks).every((o) => Math.hypot(o.x - s.x, o.z - s.z) > o.r + 0.6)), 'they stand on open ground');
}

// 3. Wind.
{
  const wind = new Wind(createNoiseTexture()), plain = new Wind(createNoiseTexture()), places = [5, 20, 40]; // the same air, with and without a call
  worldTime.value = 100;
  wind.call(110, 0);
  const peaks = places.map(() => ({ more: 0, t: 0 }));
  let most = 0;
  for (let t = 0; t < 12; t += 0.1) {
    worldTime.value = 100 + t;
    wind.update(0.1);
    plain.update(0.1);
    places.forEach((d, i) => { const now = wind.gustAt(110 + d, 0), more = now - plain.gustAt(110 + d, 0); most = Math.max(most, now); if (more > peaks[i].more + 1e-3) peaks[i] = { more, t }; });
  }
  check(peaks.every((p, i) => p.more > 0.3 && Math.abs(p.t - places[i] / A.wind.speed) < 1), `a called gust arrives after ${peaks.map((p) => p.t.toFixed(1)).join(', ')} s at ${places.join(', ')} m, and adds ${peaks.map((p) => p.more.toFixed(2)).join(', ')}`);
  worldTime.value = 160;
  wind.update();
  check(most <= 1.15 * wind.strength.value + 1e-6 && places.every((d) => wind.gustAt(110 + d, 0) === plain.gustAt(110 + d, 0)), `never stronger than ${most.toFixed(2)}, and afterwards everything is as before`);
  // A gust that turns every half second makes all leaves shake, and at night the lights in them flicker.
  const from = worldTime.value, spots = Array.from({ length: 30 }, (_, i) => ({ x: (i * 37) % 110 - 50, z: (i * 53) % 120 - 70, last: NaN, way: 0 }));
  let turns = 0, day = 0, dark = 0;
  for (let t = 0; t < 120; t += 0.1) {
    worldTime.value = from + t;
    plain.update(0.1);
    for (const s of spots) {
      const now = plain.gustAt(s.x, s.z), step = now - s.last;
      if (Math.abs(step) > 0.01 && Math.sign(step) !== s.way) { turns++; s.way = Math.sign(step); }
      s.last = now;
      day += now;
      plain.night.value = 1;
      dark += plain.gustAt(s.x, s.z);
      plain.night.value = 0;
    }
  }
  const pace = turns / spots.length / 2;
  check(pace > 5 && pace < 35, `the wind turns ${pace.toFixed(0)} times a minute, softly enough for the lights in the leaves`);
  check(Math.abs(dark / day - CONFIG.forest.wind.atNight) < 0.01, `after dark ${((100 * dark) / day).toFixed(0)}% of the breeze is left`);
}

// 4. Who answers.
{
  const trees = plants.filter((p) => p.kind === 'tree'), lanterns = trees.filter((t) => t.species === 'lantern'), sails = trees.filter((t) => t.species === 'sail');
  const chains = lanterns.map((t) => relay(t, trees)), alone = chains.filter((c) => c.length < 3).length;
  check(alone === 0 && chains.every((c, i) => c.length <= A.lanterns.most && c.every((n, k) => n.plant !== lanterns[i] && (!k || n.after >= c[k - 1].after) && (n.plant.species === 'lantern' || n.plant.species === 'elder'))), `each of ${lanterns.length} lanterns wakes ${Math.min(...chains.map((c) => c.length))} to ${Math.max(...chains.map((c) => c.length))} others, the last one after ${Math.max(...chains.flatMap((c) => c.map((n) => n.after))).toFixed(1)} s`);
  const freed = sails.map((t) => stirred(t, plants).length);
  check(Math.min(...freed) >= 3, `a gust from any of ${sails.length} sail trees frees ${Math.min(...freed)} to ${Math.max(...freed)} globes`);
  let held = 0, tried = 0, wrong = 0;
  for (let i = 6; i < garden.path.length - 6; i += 4) for (const side of [-1, 1]) {
    const [x, y, z, sx, sz] = garden.path[i], eye = { x: x + sx * side * 0.3, y: y + 1.62, z: z + sz * side * 0.3 }, to = { x: x + sx * side * (garden.width / 2) - eye.x, y: y + 0.87 - eye.y, z: z + sz * side * (garden.width / 2) - eye.z }, l = Math.hypot(to.x, to.y, to.z);
    tried++;
    if (railAt(garden, eye, { x: to.x / l, y: to.y / l, z: to.z / l }, CONFIG.touch.reach.tree)) held++;
    if (railAt(garden, eye, { x: 0, y: 1, z: 0 }, CONFIG.touch.reach.tree) || railAt(garden, eye, { x: 0, y: -1, z: 0 }, CONFIG.touch.reach.tree)) wrong++;
  }
  check(held === tried && !wrong, `the handrails can be touched everywhere (${held} of ${tried}), but not the sky or the path`);
  const notes = singingRoots(garden, { x: garden.path[0][0], y: garden.path[0][1], z: garden.path[0][2] });
  check(notes.length === A.roots.notes && notes.every((n, i) => !i || n.after > notes[i - 1].after) && notes.at(-1)!.after < 8, `the roots sing from the land to the garden within ${notes.at(-1)!.after.toFixed(1)} s`);
  // Yellow and brown don't suit this world: the light of a hum stays green, teal or blue wherever someone stands.
  const spots = [[1, 0], [6, -11], [110, 30], [-41, 37]].map(([x, y]) => nightColour(x, y, 0.1));
  check(spots.every((c) => Math.max(c.g, c.b) > c.r * 1.5), `a hum shines ${spots.map((c) => `#${c.getHexString()}`).join(', ')}`);
  check(land.height(110, 30) > 27, 'the heath lies where these checks think it does');
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
