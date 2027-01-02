// Headless check of the edge of the Windmoor, with the real collision mesh: node tools/test-edge.ts
//  1. The hollow rocks: where they stand, what a hand and a voice do with them, how they play together, and what is kept of it.
//  2. Nobody who walks gets over the edge, or off the land beside it.
//  3. Below a leaf one gets out over the clouds from everywhere, never into them, and back. Also to the island, over its meadow, and home from there.
//  4. The cloudwings: where they land, for whom they come, and that they go in time.
import { CONFIG } from '../src/config.ts';
import { CLOUD_FLIGHT, LAND } from '../src/guide/ways.ts';
import { Gliding } from '../src/player/gliding.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { Cloudwings } from '../src/wildlife/cloudwings.ts';
import { ON_FOOT, Paths } from '../src/wildlife/paths.ts';
import { cloudAirAt, cloudGate, edgeLift } from '../src/world/cloudAir.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { pipeRoom } from '../src/world/pipePlan.ts';
import { onIsle } from '../src/world/places.ts';
import { valeDistance, watercourse } from '../src/world/terrainShape.ts';
import { flankAt } from '../src/world/warmAir.ts';
import { recallPipes, WindPipes } from '../src/world/windPipes.ts';
import { flanks, islands, land, physics, pipes as spots, plan, rocks, trees } from './testWorld.ts';

let failures = 0;
const check = (what: string, ok: boolean, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${detail && ` (${detail})`}`); };
const DT = 1 / 60, EYE = CONFIG.player.eyeHeight, P = CONFIG.pipes, S = P.song, CLOUDS = CONFIG.world.vale.clouds, paths = new Paths(land, obstaclesOf(plan, rocks), ON_FOOT);
type Place = { x: number; y: number; z: number };
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), on = (x: number, z: number): Place => ({ x, y: land.height(x, z), z });
const towards = (from: Place, to: Place) => { const l = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z); return { x: (to.x - from.x) / l, y: (to.y - from.y) / l, z: (to.z - from.z) / l }; };

// ---------------------------------------------------------------- 1. the hollow rocks
{
  const water = watercourse();
  check('seven rocks stand along the edge, on dry land and not on a plant', spots.length === 7 && spots.every((s) => valeDistance(s.x, s.z) < -1 && valeDistance(s.x, s.z) > -9 && !water.surface(s.x, s.z) && trees.every((t) => far(t, s) > t.r + 1.5)), spots.map((s) => (-valeDistance(s.x, s.z)).toFixed(1)).join(', ') + ' m from it');
  const buried = spots.map((s) => Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => Math.abs(land.height(s.x + 0.9 * Math.cos(k * 0.785), s.z + 0.9 * Math.sin(k * 0.785)) - s.y))));
  check('the ground below them is even enough', Math.max(...buried) < 0.75, Math.max(...buried).toFixed(2));
  // A hand reaches each of them from the land, from several sides, also through the middle of a hollow.
  const ways = spots.map((s, i) => { let n = 0; for (let k = 0; k < 16; k++) { const a = k * 0.3927, at = on(s.x + Math.cos(a) * 2, s.z + Math.sin(a) * 2), eye = { ...at, y: at.y + EYE }; if (valeDistance(at.x, at.z) > -0.8) continue; const ahead = towards(eye, s.mouth), solid = physics.distance(eye, ahead, 30) ?? 30; if (new WindPipes(spots).find(eye, ahead, solid)?.index === i) n++; } return n; });
  check('a hand reaches each of them from many sides', Math.min(...ways) >= 7, ways.join(', ') + ' of 16');
  const solid = spots.filter((s) => { const from = { x: s.x - 3, y: s.y + 0.5, z: s.z }; return [0, 0.25, -0.25, 0.5, -0.5].some((dz) => (physics.distance({ ...from, z: s.z + dz }, { x: 1, y: 0, z: 0 }, 3.6) ?? 9) < 3.6); }).length;
  check('and nobody walks through one', solid === 7);

  const pipes = new WindPipes(spots), news: string[] = [], played: boolean[] = [], ended: boolean[] = [], waves: number[] = [];
  pipes.onNote = (i, first, why) => news.push(`${i}${first ? '!' : ''}${why}`);
  pipes.onPlay = (first) => played.push(first); pipes.onEnd = (first) => ended.push(first); pipes.onWave = (i) => waves.push(i);
  const run = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += DT) { pipes.update(DT); each?.(); } };
  run(20);
  check('at first all of them sleep', pipes.known === 0 && pipes.stage === 'silent' && pipes.light.every((l) => l < 0.3) && news.length === 0);
  const notes = new Set<number>();
  for (let k = 0; k < S.notes + 1; k++) { pipes.touch(2); notes.add(pipes.notes[2]); run(0.6); }
  check('a hand goes through all of its notes', notes.size === S.notes && news[0] === '2!hand' && news.slice(1).every((n) => n === '2hand'), `${notes.size} notes`);
  const beside = on(spots[4].x - 2, spots[4].z), heard = [-40, -20, -11, -2, 7, 16, 40].map((up) => { run(0.6); pipes.hum(beside, up); return pipes.notes[4]; });
  check('a voice gives it the height to which one looks', heard.every((n, i) => !i || n >= heard[i - 1]) && heard[0] === 0 && heard[3] === 2 && heard[6] === 4, heard.join(' '));
  check('and nobody else hears it from far away', !pipes.hum(on(140, 20), 0) && pipes.known === 2);
  { const was = news.length; for (let k = 0; k < 120; k++) { pipes.hum(beside, k % 2 ? -30 : 30); pipes.update(DT); } check('a wandering look does not make it stutter', news.length - was < 6, `${news.length - was} notes in 2 s`); }
  for (const i of [0, 1, 3, 5]) pipes.touch(i);
  run(10);
  check('with one still asleep they don\'t begin', pipes.stage === 'silent' && played.length === 0);
  pipes.touch(6); run(S.after - 1); pipes.touch(6); run(S.after - 1);
  check('whoever still looks for a note is given the time', pipes.stage === 'ready');
  run(2);
  check('then the wind plays them all', pipes.playing && played.length === 1 && played[0]);
  const light = [0, 0]; let broken = 0, was = [...pipes.light];
  run(S.seconds - 1, () => { light[0] = Math.max(light[0], ...pipes.light); light[1] = Math.max(light[1], Math.max(...pipes.light.map((l, i) => Math.abs(l - was[i])))); was = [...pipes.light]; if (![...pipes.light, ...pipes.breath, ...pipes.tone, ...pipes.awake].every((v) => v >= -0.01 && v < 2)) broken++; });
  const rounds = Math.floor((S.seconds - S.chord) / S.wave);
  check('gust after gust reaches each of them', [0, 1, 2, 3, 4, 5, 6].every((i) => Math.abs(waves.filter((w) => w === i).length - rounds) <= 1), `${waves.length} times in ${rounds} gusts`);
  check('their light swells slowly', light[1] / DT < 3 && broken === 0, `${(light[1] / DT).toFixed(1)} per second at most, up to ${light[0].toFixed(2)}`);
  run(3);
  check('and it ends', !pipes.playing && ended.length === 1 && ended[0] && pipes.heard === 1);
  pipes.touch(1); run(S.after + 2);
  check('they rest for a while', !pipes.playing);
  run(S.rest); pipes.touch(1); run(S.after + 1);
  check('and play again for whoever gives one another note', pipes.playing && played.length === 2 && !played[1]);
  let stopped = 0; pipes.onStop = () => stopped++;
  const kept = JSON.parse(JSON.stringify(pipes.kept)), again = new WindPipes(spots);
  pipes.restore(null);
  check('forgetting them ends it, and says so', stopped === 1 && pipes.known === 0 && pipes.stage === 'silent');
  again.restore(kept);
  check('the next visit has the same notes', JSON.stringify(again.kept) === JSON.stringify(kept) && again.full && !again.playing);
  const odd = [null, 3, 'x', {}, { notes: 'abc' }, { notes: [9, -4, 1.5, '2', null, NaN, 3, 4, 4], heard: -2 }, { notes: [], heard: Infinity }].map((o) => recallPipes(o));
  check('nothing odd gets in from outside', odd.every((k) => k.notes.length === 7 && k.notes.every((n) => Number.isInteger(n) && n >= -1 && n < S.notes) && k.heard === 0) && odd[5].notes[6] === 3);
  check('the guide and the rocks agree on where the gap is', spots.every((s) => far(s, LAND.edge) > 3.5));
}

// ---------------------------------------------------------------- 2. those who walk
{
  let out = 0, lowest = Infinity, closest = -Infinity, n = 0; const where: string[] = [];
  for (let z = -40; z <= 60; z += 2.5) for (const turn of [-0.9, 0, 0.9]) {
    let x = 192; while (valeDistance(x, z) > -5 && x > 150) x -= 0.5;
    if (!paths.free(x, z)) continue;
    const body = new CharacterBody(physics), v = CONFIG.player.briskSpeed; n++;
    body.teleport(x, z);
    for (let t = 0; t < 9; t += DT) { const a = turn * Math.cos(t * 0.8); body.move(Math.cos(a) * v, Math.sin(a) * v, DT); closest = Math.max(closest, valeDistance(body.position.x, body.position.z)); }
    const { x: px, y, z: pz } = body.position;
    lowest = Math.min(lowest, y);
    if (valeDistance(px, pz) > 1 || y < land.height(px, pz) - 0.5 || body.rescues) { out++; where.push(`${px.toFixed(0)}/${y.toFixed(0)}/${pz.toFixed(0)}`); }
  }
  check(`nobody walks over the edge`, out === 0 && n > 80, `${n} tries, as close as ${(-closest).toFixed(1)} m, ${where.slice(0, 4).join(' ')}`);
}

// ---------------------------------------------------------------- 3. below a leaf
const lift = (at: Place) => Math.max(edgeLift(at), CONFIG.skyRocks.flank.up * flankAt(at, flanks));
interface Trip { seconds: number; low: number; fast: number; end: Place; lands: boolean; body: CharacterBody; leaf: Gliding; outs: number }
const fly = (from: { x: number; z: number; y?: number }, steer: (t: number, at: Place, leaf: Gliding) => { yaw: number; pitch?: number; down?: boolean; y?: number; speed?: number }, most = 60): Trip => {
  const body = new CharacterBody(physics), leaf = new Gliding(body, physics);
  body.teleport(from.x, from.z, from.y !== undefined, from.y);
  leaf.own = true; leaf.warm = lift; leaf.sea = cloudAirAt;
  let outs = 0, seconds = 0, low = Infinity, fast = 0;
  leaf.onOut = (why) => { if (why === 'down') outs++; };
  leaf.launch(steer(0, body.position, leaf).yaw);
  for (; seconds < most && leaf.active; seconds += DT) {
    const s = steer(seconds, body.position, leaf), y = body.position.y;
    if (s.down) leaf.turnDown();
    leaf.update(DT, { y: s.y ?? 0, yaw: s.yaw, pitch: s.pitch ?? 0, speed: s.speed ?? 1 });
    if (valeDistance(body.position.x, body.position.z) > 2) low = Math.min(low, body.position.y);
    fast = Math.max(fast, Math.abs(body.position.y - y) / DT);
  }
  return { seconds, low, fast, end: body.position, lands: !leaf.active, body, leaf, outs };
};
const EAST = -Math.PI / 2, to = (at: Place, p: { x: number; z: number }) => Math.atan2(at.x - p.x, at.z - p.z);
{
  let n = 0, short = 0; const where: string[] = [];
  for (let z = -34; z <= 52; z += 4) for (const v of [-15, -11, -7, -4]) {
    let x = 192; while (valeDistance(x, z) > v && x > 140) x -= 0.25;
    if (!paths.free(x, z)) continue;
    for (const a of [-0.5, 0.5]) { n++; if (fly({ x, z }, () => ({ yaw: EAST + a }), 8).lands) { short++; where.push(`${x.toFixed(0)}/${z}`); } }
  }
  check('a leaf carries from everywhere along the edge', n > 120 && short === 0, `${n} starts ${where.slice(0, 5).join(' ')}`);
}
{
  let n = 0, home = 0, isle = 0, low = Infinity, fast = 0, longest = 0, rescued = 0; const odd: string[] = [];
  for (let z = -32; z <= 52; z += 7) for (const wide of [0, 1]) {
    let x = 185; while (valeDistance(x, z) > -6) x -= 0.5;
    if (!paths.free(x, z)) continue;
    const t0 = 7 + (n % 4) * 4, r = fly({ x, z }, (t, at) => ({ yaw: t < t0 ? EAST + (wide ? 0.5 * Math.sin(t * 0.4) : 0) : to(at, { x: 150, z: z * 0.6 + 5 }) }), 80); n++;
    low = Math.min(low, r.low); fast = Math.max(fast, r.fast); longest = Math.max(longest, r.seconds); rescued += r.body.rescues;
    if (r.lands && valeDistance(r.end.x, r.end.z) < -1 && Math.abs(r.end.y - land.height(r.end.x, r.end.z)) < 3) home++; else if (r.lands && onIsle(r.end)) isle++; else odd.push(`${r.end.x.toFixed(0)}/${r.end.y.toFixed(0)}/${r.end.z.toFixed(0)}`);
  }
  check('out over the clouds and back', home + isle === n && home > n * 0.7 && rescued === 0, `${n} flights, ${isle} of them end on the island, ${longest.toFixed(0)} s at most ${odd.join(' ')}`);
  check('never into the clouds, and never in a hurry', low > CLOUDS + CONFIG.glide.clouds.top + 1 && fast < 7, `as low as ${low.toFixed(1)} m, the clouds end at ${(CLOUDS + CONFIG.glide.clouds.top).toFixed(1)} m, ${fast.toFixed(1)} m/s up or down`);
}
{
  const dive = fly({ x: 170, z: 20 }, (t) => ({ yaw: EAST, pitch: t > 5 ? -1.2 : 0, y: 1, speed: 1.6 }), 45), stuck = fly({ x: 170, z: 10 }, (t) => ({ yaw: EAST, down: Math.abs(t - 9) < DT / 2 || Math.abs(t - 13) < DT / 2 }), 30), back = fly({ x: 172, z: 10 }, () => ({ yaw: EAST, y: -1 }), 45);
  check('whoever looks straight down still doesn\'t get into them', !dive.lands && dive.low > CLOUDS + CONFIG.glide.clouds.top + 1, `${dive.low.toFixed(1)} m`);
  check('the key to come down does nothing there, and says why', !stuck.lands && stuck.outs === 2);
  check('the wind turns everybody back before the end of the world', [dive, stuck, back].every((r) => cloudAirAt(r.end) !== null && r.end.x < 238), [dive, stuck, back].map((r) => r.end.x.toFixed(0)).join(', '));
  const step: number[] = [], bump: number[] = [];
  for (let z = -30; z < 50; z += 5) { let was: ReturnType<typeof cloudAirAt> = null; for (let x = 165; x < 234; x += 0.25) { const a = cloudAirAt({ x, y: 30, z }); if (a && was) { bump.push(Math.abs(a.floor - was.floor)); step.push(Math.hypot(a.x - was.x, a.z - was.z)); } was = a; } }
  check('and it has no steps', Math.max(...step) < 0.5 && Math.max(...bump) < 1.4, `${Math.max(...step).toFixed(2)} m/s and ${Math.max(...bump).toFixed(2)} m within 25 cm`);
  check('only the edge itself is open', !cloudGate(150, 10) && !cloudGate(20, 20) && cloudGate(184, 10));
}
{
  // To the island as the guide does it, across its meadow, and home.
  const { out, isle, end } = CLOUD_FLIGHT, line = [...out, ...isle, end], last = line.length - 1;
  let next = 0, yaw = to({ ...on(LAND.edge.x, LAND.edge.z) }, line[0]), least = Infinity;
  const there = fly(LAND.edge, (_, at, leaf) => {
    const d = far(at, line[next]);
    least = Math.min(least, d);
    if (next < last && (d < 5.5 || (least < 12 && d > least + 2))) { next++; least = Infinity; }
    const turn = Math.atan2(Math.sin(to(at, line[next]) - yaw), Math.cos(to(at, line[next]) - yaw));
    yaw += Math.max(-0.8, Math.min(0.8, turn * 1.7)) * DT;
    return { yaw, pitch: line[next].pitch, down: next === last && d < 9 && !leaf.out && !leaf.coming };
  });
  check('the guide gets to the island', there.lands && onIsle(there.end) && there.seconds > 15 && there.seconds < 40, `${there.seconds.toFixed(0)} s, at ${there.end.x.toFixed(1)}, ${there.end.y.toFixed(1)}, ${there.end.z.toFixed(1)}`);
  const item = islands.items.find((i) => i.name === 'dawn')!, own = islands.trees.filter(([x, , z]) => far({ x, z }, item) < item.radius + 2), { body } = there;
  const trunks = own.filter(([x, y, z]) => (physics.distance({ x: x - 2.5, y: y + 1, z }, { x: 1, y: 0, z: 0 }, 3, body.collider) ?? 9) < 2.6).length;
  check('three trees stand there, and nobody walks through them', own.length === 3 && trunks === 3, `${trunks} of ${own.length}`);
  const walk = (x: number, z: number) => { for (let t = 0; t < 12 && far(body.position, { x, z }) > 0.5; t += DT) { const d = far(body.position, { x, z }); body.move(((x - body.position.x) / d) * 1.8, ((z - body.position.z) / d) * 1.8, DT); } return far(body.position, { x, z }) < 0.8 && onIsle(body.position); };
  const spots = [[206, 37.6], [211.4, 43.6], [206.6, 46], [200.6, 41.4], [204, 36]] as const, reached = spots.map(([x, z]) => walk(x, z));
  check('one can walk all over its meadow', reached.every(Boolean), reached.map(Number).join(''));
  check('small plants grow on it', islands.plants.length > 20 && islands.plants.every(([x, y, z]) => Math.abs((physics.groundHeight(x, z, y + 1, true, false) ?? -99) - y) < 0.6), `${islands.plants.length}`);
  const home = fly({ x: 204, z: 36, y: 36.4 }, (_, at) => ({ yaw: to(at, { x: 160, z: 22 }) }), 60);
  check('and the wind brings one home from there', home.lands && valeDistance(home.end.x, home.end.z) < -1 && home.low > CLOUDS + 4, `${home.seconds.toFixed(0)} s`);
  // Whoever walks off it by mistake.
  const fall = new CharacterBody(physics), leaf = new Gliding(fall, physics); leaf.own = true; leaf.warm = lift; leaf.sea = cloudAirAt; fall.teleport(204, 36, true, 36.4);
  let caught = false, low = 99;
  for (let t = 0; t < 30; t += DT) { if (!leaf.active) { fall.move(-1.2, -2.4, DT); caught ||= leaf.catches(EAST); } else leaf.update(DT, { y: 0, yaw: Math.PI / 2, pitch: 0, speed: 1 }); low = Math.min(low, fall.position.y); }
  check('whoever steps off it is caught by their leaf', caught && low > CLOUDS + 2 && fall.rescues === 0, `as low as ${low.toFixed(1)} m`);
}

// ---------------------------------------------------------------- 4. the cloudwings
{
  const C = CONFIG.wildlife.cloudwings, bodies = [...obstaclesOf(plan, rocks), ...pipeRoom(spots)].filter((o) => o.x > 150), make = () => new Cloudwings({ height: (x, z) => land.height(x, z), bodies });
  const at = (x: number, z: number, more: Partial<Visitor> = {}): Visitor => ({ ...on(x, z), eye: land.height(x, z) + EYE, yaw: EAST, speed: 0, calm: 0.9, alarm: 0, sitting: true, level: 'land', ...more }) as Visitor;
  const birds = make(), water = watercourse();
  check('there are places to land all along the edge', birds.perches.length > 11 && birds.perches.every((p) => Math.abs(p.y - land.height(p.x, p.z)) < 0.05 && valeDistance(p.x, p.z) < -0.5 && !water.surface(p.x, p.z) && bodies.every((b) => far(b, p) > b.r + (((b as { top?: number }).top ?? Infinity) < p.y + 0.5 ? 0 : 0.9))), `${birds.perches.length}`);
  let odd = 0, low = Infinity, turn = 0, jump = 0; const last = birds.all.map(() => ({ x: 0, y: 0, z: 0, yaw: 0 }));
  const run = (flock: Cloudwings, seconds: number, v: Visitor, sky = {}, each?: () => boolean | void) => {
    for (let t = 0; t < seconds; t += DT) {
      flock.update(DT, v, sky);
      flock.all.forEach((c, i) => {
        if (![c.x, c.y, c.z, c.yaw, c.turn.x, c.turn.w, c.spread.value, c.bend].every(Number.isFinite)) odd++;
        if (t > 0) { jump = Math.max(jump, Math.hypot(c.x - last[i].x, c.y - last[i].y, c.z - last[i].z) / DT); turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(c.yaw - last[i].yaw), Math.cos(c.yaw - last[i].yaw))) / DT); }
        Object.assign(last[i], { x: c.x, y: c.y, z: c.z, yaw: c.yaw });
        const ground = valeDistance(c.x, c.z) < 0 ? land.height(c.x, c.z) : CLOUDS;
        low = Math.min(low, c.y - ground);
      });
      if (each?.()) return t;
    }
    return seconds;
  };
  run(birds, 120, at(120, 10));
  check('from the lake one only sees them far out', birds.guest === null && birds.all.every((c) => valeDistance(c.x, c.z) > 0));
  const me = at(LAND.edge.x, LAND.edge.z); let landed = 0;
  birds.onLand = () => landed++;
  run(birds, 60, { ...me, calm: 0.3, speed: 1.2, sitting: false });
  check('none comes to somebody who walks about', birds.guest === null);
  const comes = run(birds, 70, me, {}, () => birds.guest?.landed), guest = birds.guest!;
  check('one comes down to somebody who is calm', landed === 1 && comes < 45 && far(guest, me) > C.perch.away[0] - 1.5 && far(guest, me) < C.perch.away[1] + 1, `after ${comes.toFixed(0)} s, ${far(guest, me).toFixed(1)} m away`);
  let near = Infinity, others = 0;
  run(birds, 30, me, {}, () => { near = Math.min(near, far(guest, me)); others = Math.max(others, birds.all.filter((c) => c.mood !== 'soar').length); });
  check('it looks who that is, but not from too close', guest.landed && near > C.nearest - 0.4 && others === 1, `${near.toFixed(1)} m`);
  const said: string[] = []; birds.onSound = (_, what) => said.push(what);
  birds.hear(me);
  check('it answers a voice', said.includes('answer'));
  check('it likes a calm hand', guest.touched(me) && said.includes('touch'));
  const gone = run(birds, 200, me, {}, () => birds.guest === null);
  check('after a while it goes back to the others', gone < C.stays[1] + 40, `${gone.toFixed(0)} s`);
  run(birds, 25, at(120, 10));
  check('and flies its round again', birds.all.every((c) => c.mood === 'soar'));
  const shy = make(); run(shy, 60, me, {}, () => shy.guest?.landed);
  const flees = run(shy, 20, { ...me, x: shy.guest!.x - 3, speed: 3, calm: 0, alarm: 0.9, sitting: false }, {}, () => shy.guest === null);
  check('it flies off from somebody who hurries', flees < 2, `${flees.toFixed(1)} s`);
  const wet = make(); run(wet, 60, me, { rain: 1 });
  check('in the rain none comes', wet.guest === null);
  const asked = make(); run(asked, 5, { ...me, calm: 0.3 }); asked.invite(); const soon = run(asked, 60, { ...me, calm: 0.3 }, {}, () => asked.guest?.landed);
  check('after the rocks have played, one comes sooner', soon < 30, `${soon.toFixed(0)} s`);
  // Along the whole edge, wherever somebody sits.
  let missed = 0, n = 0;
  for (let z = -14; z <= 42; z += 7) { const flock = make(); let x = 190; while (valeDistance(x, z) > -5) x -= 0.5; n++; if (run(flock, 60, at(x, z), {}, () => flock.guest?.landed) >= 60) missed++; }
  check('one comes wherever somebody sits along the edge', missed === 0, `${n - missed} of ${n}`);
  check('they never fly through the ground, jump or spin', odd === 0 && low > -0.12 && jump < 14 && turn < 4.6, `${low.toFixed(2)} m above it, ${jump.toFixed(1)} m/s, ${turn.toFixed(1)} rad/s`);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
