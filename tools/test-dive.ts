// Headless checks of the water below the Lowfen, with the real rock and the real swimmer: node tools/test-dive.ts
//  1. One can slip under in every deep pool, swims where one looks, and comes up again on firm feet.
//  2. The whole way is open: down the well, through the arch into the hall, out into the blue, and up through the passage.
//  3. Nobody can leave the water through the rock, wherever they swim.
//  4. On the surface everything is as before: pools hold up whoever walks into them, and shallow ones let nobody dive.
//  5. The rock is closed all around, and what can't be seen from outside really can't, so the game may leave it out.
//  6. Plants grow on the ground and the walls, and the animals keep to open water, alone and with somebody among them.
//  7. The moonwhale comes to those who hum or are still, lets a hand touch it, and nobody gets into it.
//  8. Bells answer a hum one after the other, anemones close and open, and a hand finds what it is held out to.
//  9. The way of the guided walk is free.
import { readFile } from 'node:fs/promises';
import { CONFIG } from '../src/config.ts';
import { swimOn } from '../src/guide/steps.ts';
import { DEEP } from '../src/guide/ways.ts';
import { Diving, type Stroke } from '../src/player/diving.ts';
import { worldTime } from '../src/rendering/worldTime.ts';
import { Glints, type Swimmer } from '../src/wildlife/glints.ts';
import { Lanterns } from '../src/wildlife/lanterns.ts';
import { Moonwhale } from '../src/wildlife/moonwhale.ts';
import { carvedSpots } from '../src/world/carvedStones.ts';
import { DeepAnswers } from '../src/world/deepAnswers.ts';
import { bellHeart, type DeepPlan } from '../src/world/deepPlan.ts';
import type { DeepPlants } from '../src/world/deepPlants.ts';
import { DEEP_LEVEL, deepDistance, inDeep } from '../src/world/deepShape.ts';
import { random } from '../src/world/noise.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import { land, physics } from './testWorld.ts';

const W = CONFIG.world, D = W.deep, S = CONFIG.diving, dt = 1 / 60;
const [part, parts] = (process.argv[process.argv.indexOf('--part') + 1]?.match(/^\d+\/\d+$/)?.[0] ?? '1/1').split('/').map(Number);
let failures = 0, turn = 0;
const mine = () => turn++ % parts === part - 1;
const report = (ok: boolean, text: string) => { if (!ok) failures++; console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); };
type Place = { x: number; y: number; z: number };
const water = (at: Place) => watercourse().surface(at.x, at.z)?.y ?? -Infinity;
const swimmer = () => { const body = new CharacterBody(physics); return { body, diving: new Diving(body, physics, water) }; };
const calm: Stroke = { x: 0, y: 0, lift: 0, brisk: false, yaw: 0, pitch: 0, speed: 1 };
const run = (d: Diving, seconds: number, stroke: Partial<Stroke> = {}) => { for (let t = 0; t < seconds; t += dt) d.update(dt, { ...calm, ...stroke }); };
const eyes = (d: Diving, b: CharacterBody): Place => ({ x: b.position.x, y: d.eye, z: b.position.z });

/** Swims from place to place, always looking at the next one. Returns the seconds it took, or -1 if somebody got stuck. */
const swim = (d: Diving, b: CharacterBody, way: readonly Place[], near = 0.7, brisk = false): number => {
  let time = 0;
  for (const to of way) for (let t = 0; ; t += dt) {
    const p = eyes(d, b), dx = to.x - p.x, dy = to.y - p.y, dz = to.z - p.z, flat = Math.hypot(dx, dz), far = Math.hypot(flat, dy);
    if (far < near) break;
    if (t > 40 || d.state !== 'under') { console.log(`      stuck at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)} on the way to ${to.x}, ${to.y}, ${to.z} (${d.state})`); return -1; }
    d.update(dt, { ...calm, y: 1, brisk, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, flat) });
    time += dt;
  }
  return time;
};
const at = (x: number, y: number, z: number): Place => ({ x, y, z });
const [eye, basin] = D.mouths, [well, hall, blue] = D.rooms;
/** From the pond called eye to the pond called basin. */
const WAY = [at(eye.x, -19, eye.z), at(well.x, -23, well.z), at(-12.6, -23, -126), at(hall.x, -22.5, hall.z), at(-1, -23.4, -107.5), ...D.ways[2].slice(1).map(([x, y, z]) => at(x, y, z)), at(basin.x, -16, basin.z), at(basin.x, DEEP_LEVEL - 0.7, basin.z)];

if (mine()) {
  // Every pool: is it deep enough, and what happens there?
  const deep: string[] = [], shallow: string[] = [];
  for (const p of W.pools) {
    const { body, diving } = swimmer();
    let found = false;
    for (let r = 0; r < 0.62 && !found; r += 0.12) for (let i = 0; i < 12 && !found; i++) {
      body.teleport(p.x + Math.sin(i * 0.5236) * p.rx * r, p.z + Math.cos(i * 0.5236) * p.rz * r);
      for (let t = 0; t < 1; t += dt) body.move(0, 0, dt);
      found = diving.offers;
    }
    (found ? deep : shallow).push(p.name);
    if (!found) continue;
    const before = { ...body.position };
    diving.slip(body.position.y + CONFIG.player.eyeHeight);
    run(diving, 2);
    if (!(diving.state === 'under' && diving.eye < p.level - S.skin && diving.eye > p.level - 2)) report(false, `${p.name}: under after two seconds (${diving.state}, eyes ${(p.level - diving.eye).toFixed(2)} m down)`);
    run(diving, 6, { lift: 1 });
    const up = body.position, still = diving.state === 'dry' && Math.hypot(up.x - before.x, up.z - before.z) < 0.3 && Math.abs(up.y - before.y) < 0.15;
    if (!still) report(false, `${p.name}: up again where they were (${diving.state}, ${(up.y - before.y).toFixed(2)} m)`);
  }
  report(['main', 'eye', 'basin', 'bay', 'lower', 'west', 'tarn'].every((n) => deep.includes(n)), `one can dive, and comes up again, in: ${deep.join(', ')}`);
  report(shallow.includes('step1') && shallow.includes('mirror') && shallow.includes('mere'), `too shallow for it: ${shallow.join(', ')}`);
  // Dry land, and the edge of a pool.
  const { body, diving } = swimmer();
  body.teleport(-15.5, -118);
  report(!diving.offers && !diving.slip(1), 'nobody can dive on dry land');
}
if (mine()) {
  const { body, diving } = swimmer();
  body.teleport(eye.x, eye.z);
  for (let t = 0; t < 1; t += dt) body.move(0, 0, dt);
  report(Math.abs(DEEP_LEVEL - body.position.y - CONFIG.water.wadeDepth) < 0.05 && body.grounded, `the water holds up whoever stands above the well, ${(DEEP_LEVEL - body.position.y).toFixed(2)} m deep`);
  report(diving.depth() > 12, `below them it goes down ${diving.depth().toFixed(1)} m`);
  let states = '';
  diving.onState = (s) => { states += ` ${s}`; };
  diving.slip(body.position.y + CONFIG.player.eyeHeight);
  run(diving, 1.6);
  const there = swim(diving, body, WAY);
  report(there > 0, `down the well, through the hall and up to the other pond in ${there.toFixed(0)} s`);
  run(diving, 3, { lift: 1 });
  report(diving.state === 'dry' && Math.hypot(body.position.x - basin.x, body.position.z - basin.z) < 1.2, `and up into the air there (${states.trim()})`);
  // The other way round, and briskly.
  for (let t = 0; t < 0.5; t += dt) body.move(0, 0, dt);
  diving.slip(body.position.y + CONFIG.player.eyeHeight);
  run(diving, 1.6);
  const back = swim(diving, body, [...WAY].reverse(), 0.8, true);
  run(diving, 9, { lift: 1 });
  report(back > 0 && diving.state === 'dry', `back again in ${back.toFixed(0)} s, for those in a hurry`);
  report(body.rescues === 0, 'nobody had to be rescued on the way');
}
if (mine()) {
  const { body, diving } = swimmer();
  diving.plunge(at(hall.x, -22, hall.z));
  const into = swim(diving, body, [at(-18, -23.4, -110.5), at(blue.x + 8, -26, blue.z), at(blue.x - 12, -28, blue.z - 6), at(blue.x, -31.5, blue.z + 8), at(blue.x + 8, -25, blue.z)]);
  report(into > 0, `through the gate and around the blue in ${into.toFixed(0)} s`);
  // Where they look is where they go, and without a wish they come to rest.
  diving.plunge(at(blue.x, -26, blue.z));
  run(diving, 3, { y: 1, pitch: 0.7 });
  const up = eyes(diving, body), rate = (up.y + 26) / Math.hypot(up.x - blue.x, up.z - blue.z);
  report(Math.abs(rate - Math.tan(0.7)) < 0.08 && up.z < blue.z - 2, 'they swim where they look, also upward');
  run(diving, 3);
  const rest = eyes(diving, body);
  run(diving, 2);
  report(Math.hypot(body.velocity.x, body.velocity.y, body.velocity.z) < 0.02 && Math.abs(diving.eye - rest.y) < 0.03 && diving.idle > S.settle, 'whoever stops hangs still in the water');
  diving.plunge(at(blue.x, -26, blue.z));
  run(diving, 2, { lift: 1 });
  report(diving.eye > -25 && Math.hypot(body.position.x - blue.x, body.position.z - blue.z) < 0.01, 'the key takes them straight up');
}
if (mine()) {
  // Hundreds of wild swims into every wall.
  const rnd = random(71), { body, diving } = swimmer();
  let out = 0, worst = -9, stuck = 0, high = 0;
  for (let n = 0; n < 60; n++) {
    const r = D.rooms[n % 3];
    diving.plunge(at(r.x + (rnd() - 0.5) * r.rx * 0.8, r.y, r.z + (rnd() - 0.5) * r.rz * 0.8));
    for (let leg = 0; leg < 5; leg++) {
      const yaw = rnd() * 6.283, pitch = (rnd() - 0.5) * 2.4, before = eyes(diving, body);
      run(diving, 3.5, { y: 1, x: (rnd() - 0.5) * 0.6, brisk: true, yaw, pitch });
      if (diving.state !== 'under') break;
      const p = eyes(diving, body), d = deepDistance(p.x, p.y, p.z), pond = p.y > D.seam;
      if (!pond) { worst = Math.max(worst, d); if (d > 0.1) out++; }
      if (p.y > DEEP_LEVEL - S.skin + 0.02) high++;
      if (Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z) < 0.02 && leg > 0) stuck++;
    }
  }
  report(out === 0 && high === 0, `300 swims against walls, ground and ceiling: nobody gets into the rock (nearest ${(-worst).toFixed(2)} m)`);
  report(stuck < 12, `and hardly anyone stops dead (${stuck})`);
}
if (mine()) {
  // Closed rock: rays from many places in the water must meet a wall, except through the two ponds.
  const rnd = random(5);
  const slab = carvedSpots((x, z) => land.height(x, z)).find((s) => s.name === 'deep')!;
  let open = 0, rays = 0, wrong = 0, slabs = 0;
  physics.sunk = true;
  for (let n = 0; n < 400; n++) {
    const r = D.rooms[n % 3], p = at(r.x + (rnd() - 0.5) * r.rx * 1.6, r.y + (rnd() - 0.5) * r.ry * 1.2, r.z + (rnd() - 0.5) * r.rz * 1.6);
    if (deepDistance(p.x, p.y, p.z) > -0.4) continue;
    for (let i = 0; i < 24; i++) {
      const y = rnd() * 2 - 1, a = rnd() * 6.283, c = Math.sqrt(1 - y * y), d = at(Math.cos(a) * c, y, Math.sin(a) * c), far = physics.distance(p, d, 90);
      rays++;
      const end = at(p.x + d.x * (far ?? 90), p.y + d.y * (far ?? 90), p.z + d.z * (far ?? 90));
      // The carved stone stands free in the hall, and may be in the way.
      if (far !== null && Math.hypot(end.x - slab.x, end.z - slab.z) < slab.wide + 0.4 && end.y > slab.y - 0.3 && end.y < slab.y + slab.high + 0.3) { slabs++; continue; }
      if (end.y < D.seam && (far === null || Math.abs(deepDistance(end.x, end.y, end.z)) > 0.35)) open++;
      // From the hall and the blue one never sees up to the surface.
      if (r !== well && end.y > D.seam) wrong++;
    }
  }
  physics.sunk = false;
  report(rays > 4000 && open === 0 && slabs < rays * 0.05, `${rays} looks around all end on rock where it should be, ${slabs} of them on the carved stone`);
  report(wrong === 0, 'the surface can not be seen from the hall or the blue');
  report(inDeep(hall.x, -22, hall.z) && !inDeep(hall.x, -12, hall.z) && !inDeep(eye.x, DEEP_LEVEL - 0.5, eye.z), 'the game knows who is in the deep and who is only in a pond');
}
const life = JSON.parse(await readFile(new URL('../public/assets/deep.json', import.meta.url), 'utf8')) as DeepPlan;
const gap = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
if (mine()) {
  // Where things grow.
  const feet: [string, number[][]][] = [['weed', life.weeds], ['sea grass', life.grass], ['bells', life.bells], ['shelves', life.fans], ['anemones', life.anemones]];
  const off = feet.map(([name, list]) => [name, list.reduce((most, [x, y, z]) => Math.max(most, Math.abs(deepDistance(x, y, z))), 0)] as const);
  report(off.every(([, d]) => d < 0.5), `everything grows on the rock (${off.map(([n, d]) => `${n} ${d.toFixed(2)} m`).join(', ')} away from it at most)`);
  const tight = life.bells.filter((b) => { const h = bellHeart(b); return deepDistance(h.x, h.y, h.z) > -b[4] * 0.6; }).length;
  report(tight === 0, `all ${life.bells.length} bells hang in open water`);
  // The animals, first alone and then with somebody who swims through all of it.
  const glints = new Glints(), lanterns = new Lanterns();
  let inside = 0, near = 9, crowd = 9, quick = 0;
  for (let t = 0, n = 0; t < 200; t += dt, n++) {
    const s = (t / 7) % WAY.length, a = WAY[Math.floor(s)], b = WAY[(Math.floor(s) + 1) % WAY.length], k = s % 1, who: Swimmer | null = t < 70 ? null : { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, speed: 1.2, still: 0 }, was = n % 6 ? null : glints.at.slice();
    glints.update(dt, who); lanterns.update(dt, who);
    if (!was) continue;
    for (let i = 0; i < glints.count; i++) {
      const p = at(glints.at[i * 3], glints.at[i * 3 + 1], glints.at[i * 3 + 2]);
      if (deepDistance(p.x, p.y, p.z) > 0) inside++;
      quick = Math.max(quick, Math.hypot(p.x - was[i * 3], p.y - was[i * 3 + 1], p.z - was[i * 3 + 2]) / dt);
      if (who) crowd = Math.min(crowd, gap(p, who));
    }
    for (const l of lanterns.all) near = Math.min(near, -deepDistance(l.x, l.y, l.z) - l.r);
  }
  report(inside === 0 && quick < CONFIG.deep.glints.quick * 1.05, `the shoal never swims into rock, at ${quick.toFixed(1)} m/s at most, and keeps ${crowd.toFixed(2)} m from a swimmer`);
  report(near > 0.15, `lanterns drift at least ${near.toFixed(2)} m from the rock`);
}
if (mine()) {
  // The moonwhale: alone, with somebody who is still, with somebody who hums.
  const moods: string[] = [], songs: [number, string][] = [], still: Swimmer = { x: -27, y: -24.5, z: -107, speed: 0, still: 1 };
  let t = 0, rock = 9, fast = 0, turn = 0, close = 9;
  const whale = new Moonwhale();
  whale.onMood = (m) => moods.push(`${m} ${t.toFixed(0)}`);
  whale.onSing = (_, why) => songs.push([t, why]);
  const live = (seconds: number, who: () => Swimmer | null) => {
    for (const end = t + seconds; t < end; t += dt) {
      const was = { ...at(whale.x, whale.y, whale.z), yaw: whale.yaw }, w = who();
      whale.update(dt, w);
      fast = Math.max(fast, gap(was, whale) / dt); turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(whale.yaw - was.yaw), Math.cos(whale.yaw - was.yaw))) / dt);
      for (const b of whale.balls()) { rock = Math.min(rock, -deepDistance(b.x, b.y, b.z) - b.r); if (w) close = Math.min(close, gap(b, w) - b.r); }
    }
  };
  live(100, () => null);
  report(moods.length === 0 && songs.length === 0, 'the moonwhale goes its round, and keeps quiet as long as nobody is there');
  live(60, () => still);
  report(moods.some((m) => m.startsWith('stay')), `it comes to someone who is still (${moods.join(', ')})`);
  live(170, () => still);
  report(moods.some((m, i) => i > 1 && m.startsWith('roam')), `and goes on again after a while (${moods.join(', ')})`);
  while (whale.song.since < whale.song.lasts + 1) live(1, () => still);
  songs.length = 0; const asked = t;
  whale.hear(still); live(6, () => still);
  report(songs.some(([, why]) => why === 'answer'), `it answers a hum after ${((songs[0]?.[0] ?? NaN) - asked).toFixed(1)} s`);
  // A hum while it sings by itself.
  live(14, () => still); whale.sing(9.5, 'alone'); live(2, () => still); songs.length = 0; whale.hear(still); live(14, () => still);
  report(songs.length === 1 && songs[0][1] === 'answer', 'it finishes its own song before it answers');
  report(rock > 0.4 && fast < 1.8 && turn < 0.4, `it stays ${rock.toFixed(1)} m from the rock, at ${fast.toFixed(1)} m/s at most, and turns by ${((turn * 180) / Math.PI).toFixed(0)}° a second at most`);
  report(close > 0.6, `on its own it leaves them ${close.toFixed(1)} m of room`);
}
if (mine()) {
  // Somebody swims up to it with their hand held out, and then right into it.
  const whale = new Moonwhale(), { body, diving } = swimmer();
  body.afloat = { [Symbol.iterator]: () => whale.balls() };
  diving.plunge(at(-29, -24.6, -109));
  const swims = (seconds: number, y: number) => {
    let least = 9, lines = 0;
    for (let t = 0; t < seconds; t += dt) {
      const p = eyes(diving, body), b = [...whale.balls()].slice(1, 4).sort((a, c) => gap(a, p) - gap(c, p))[0], flat = Math.hypot(b.x - p.x, b.z - p.z);
      diving.update(dt, { ...calm, y, yaw: Math.atan2(p.x - b.x, p.z - b.z), pitch: Math.atan2(b.y - p.y, flat) });
      whale.update(dt, { ...p, speed: Math.hypot(body.velocity.x, body.velocity.y, body.velocity.z), still: y ? 0 : 1 });
      for (const o of whale.balls()) { const d = gap(o, p) - o.r; least = Math.min(least, d); if (d < CONFIG.deep.answers.reach.whale) lines++; }
    }
    return { least, lines };
  };
  whale.hear(eyes(diving, body));
  for (let i = 0; i < 60 && whale.mood !== 'stay'; i++) swims(1, 0);
  report(whale.mood === 'stay', 'it comes to whoever hums out there');
  swims(4, 0);
  const on = swims(5, 0.55);
  report(on.least < CONFIG.deep.answers.reach.whale - 0.4, `it lets them come near enough for a hand (${on.least.toFixed(1)} m)`);
  const into = swims(12, 1);
  report(into.least > 0 && body.rescues === 0, `nobody swims into it (eyes stay ${into.least.toFixed(2)} m from its skin)`);
}
if (mine()) {
  const glints = new Glints(), lanterns = new Lanterns(), whale = new Moonwhale(), n = life.anemones.length;
  const plants = { states: Array.from({ length: life.voices }, () => ({ x: 0, set(v: number) { this.x = v; } })), open: new Float32Array(n).fill(CONFIG.deep.answers.open), move() {} }, answers = new DeepAnswers(life, plants as unknown as DeepPlants, glints, lanterns, whale);
  const rung: { bell: number; at: number }[] = [], here: Swimmer = { x: hall.x, y: -22.6, z: hall.z, speed: 0, still: 1 };
  answers.onBell = (_, bell) => rung.push({ bell, at: worldTime.value });
  const live = (seconds: number) => { for (let t = 0; t < seconds; t += dt) { worldTime.value += dt; answers.update(dt, here); } };
  worldTime.value = 50;
  live(0.5);
  answers.hum(here);
  live(6);
  const least = rung.slice(1).reduce((m, r, i) => Math.min(m, r.at - rung[i].at), 9);
  report(rung.length >= 5 && rung.every((r) => r.bell < life.voices) && new Set(rung.map((r) => r.bell)).size === rung.length && least > CONFIG.deep.answers.apart * 0.8, `${rung.length} of ${life.voices} bells answer a hum in the hall, at least ${least.toFixed(2)} s apart`);
  rung.length = 0;
  answers.hum(here, true);
  live(6);
  report(rung.length === 0, 'they keep quiet while somebody sings the song of the forest');
  const flower = life.anemones.reduce((best, a, i) => (gap(at(a[0], a[1], a[2]), here) < gap(at(life.anemones[best][0], life.anemones[best][1], life.anemones[best][2]), here) ? i : best), 0), wide = plants.open[flower];
  answers.touch({ kind: 'anemone', at: here, index: flower }, here);
  live(1);
  const shut = plants.open[flower];
  live(12);
  report(wide > 0.95 && shut < 0.1 && plants.open[flower] > 0.6, `an anemone opens wide at a hum (${wide.toFixed(2)}), closes under a hand (${shut.toFixed(2)}), and opens again (${plants.open[flower].toFixed(2)})`);
  // A hand held out to each bell, from the side with the most room.
  let missed = 0, blocked = 0;
  life.bells.forEach((b, i) => {
    const h = bellHeart(b);
    let eye: Place | null = null, room = 0.35;
    for (let k = 0; k < 16; k++) for (const up of [0.2, 0.7]) { const e = at(h.x + Math.sin(k * 0.3927) * 1.5, h.y + up, h.z + Math.cos(k * 0.3927) * 1.5), r = -deepDistance(e.x, e.y, e.z); if (r > room) { room = r; eye = e; } }
    if (!eye) { blocked++; return; }
    const d = gap(h, eye), ahead = at((h.x - eye.x) / d, (h.y - eye.y) / d, (h.z - eye.z) / d), found = answers.find(eye, ahead, 20);
    if (found?.kind !== 'waterbell' || gap(bellHeart(life.bells[found.index]), h) > 0.6) { missed++; if (missed < 4) console.log(`      bell ${i} at ${h.x.toFixed(1)}, ${h.y.toFixed(1)}, ${h.z.toFixed(1)}: found ${found?.kind ?? 'nothing'}`); }
  });
  report(missed <= life.bells.length * 0.05 && blocked < 4, `a hand finds the bells (${life.bells.length - missed - blocked} of ${life.bells.length}, ${blocked} of them out of reach)`);
}
if (mine()) {
  // The way of the guided walk, with the same sums as in guide.ts. They never look right where they go.
  const { body, diving } = swimmer(), way = [...DEEP.well, ...DEEP.hall, ...DEEP.blue], wish = { x: 0, y: 0, lift: 0 };
  body.teleport(DEEP.shore.x, DEEP.shore.z);
  let seconds = 0;
  for (; seconds < 20 && gap(at(body.position.x, 0, body.position.z), at(DEEP.pond.x, 0, DEEP.pond.z)) > 0.5; seconds += dt) { const dx = DEEP.pond.x - body.position.x, dz = DEEP.pond.z - body.position.z, l = Math.hypot(dx, dz); body.move((dx / l) * CONFIG.player.walkSpeed, (dz / l) * CONFIG.player.walkSpeed, dt); }
  report(seconds < 15 && diving.offers, `from the shore into deep water in ${seconds.toFixed(0)} s`);
  diving.slip(body.position.y + CONFIG.player.eyeHeight);
  run(diving, 2);
  let time = 0, lost = '', rock = 9;
  for (const [i, p] of way.entries()) {
    const end = i === way.length - 1;
    for (let t = 0; gap(eyes(diving, body), p) > (end ? 0.45 : 1.1); t += dt) {
      if (t > 30) { lost = `${p.x}, ${p.y}, ${p.z}`; break; }
      const e = eyes(diving, body), look = { yaw: Math.atan2(e.x - p.x, e.z - p.z) + 0.5 * Math.sin(time), pitch: 0.4 * Math.cos(time * 0.7) };
      swimOn(wish, e, p, look, end ? Math.min(1, 0.2 + gap(e, p) / 1.6) : 1, S.speed, S.rise);
      diving.update(dt, { ...calm, ...wish, ...look });
      if (e.y < D.seam) rock = Math.min(rock, -deepDistance(e.x, e.y, e.z));
      time += dt;
    }
    if (lost) break;
  }
  report(!lost && diving.state === 'under' && rock > 2 * S.radius, lost ? `the guide gets stuck on the way to ${lost}` : `the guide swims from the pond to the blue in ${time.toFixed(0)} s, with ${rock.toFixed(1)} m of room to the rock at least`);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
