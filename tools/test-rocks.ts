// The eight floating rocks that no way leads to: sails to each of them from the crown of the great fan tree, lands beside what waits there,
// walks around it, touches it, hums to it and sits down beside it.
import { CONFIG } from '../src/config.ts';
import { Gliding } from '../src/player/gliding.ts';
import { pageOf, PAGES, PLANT_PAGES } from '../src/journal/pages.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { Nestlings } from '../src/wildlife/nestlings.ts';
import { heir, SCARCE } from '../src/world/growth.ts';
import { onArch } from '../src/world/archPlan.ts';
import { crownRoot } from '../src/world/crownPlan.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { cupPlan, harpPlan, poolPlan, SKY_ROCKS, SKY_TITLES, smallTree, type SkyName } from '../src/world/skyPlan.ts';
import { SkyRocks, type SkySecret } from '../src/world/skyRocks.ts';
import { flankAt, warmAt } from '../src/world/warmAir.ts';
import { flanks, islands, physics, plan, spots } from './testWorld.ts';

let failed = 0;
const check = (what: string, ok: boolean, detail = '') => { console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${detail && ` (${detail})`}`); if (!ok) failed++; };
const DT = 1 / 60, RAD = Math.PI / 180, R = CONFIG.skyRocks, G = CONFIG.glide, foot = crownRoot(plan), T = CONFIG.crown.top, top = { x: foot.x + T.x, y: foot.y + T.y, z: foot.z + T.z };
type Place = { x: number; y: number; z: number };
const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const rocks = (): SkyRocks => new SkyRocks(spots);
const visitor = (at: Place, more: Partial<Visitor> = {}): Visitor => ({ ...at, speed: 0, sitting: false, still: 0, level: 'aloft', flies: false, ...more } as Visitor);

// ---------------------------------------------------------------- where they are
{
  check('there are eight of them, one on each rock', spots.length === 8 && new Set(spots.map((s) => s.rock)).size === 8 && spots.every((s) => !['garden', 'walkway'].includes(islands.items[s.rock].name)));
  const steep = spots.map((s) => { let most = 0; for (let k = 0; k < 24; k++) for (const d of [0.5, 1]) { const a = (k / 24) * Math.PI * 2; most = Math.max(most, Math.abs(s.ground(s.x + Math.sin(a) * s.r * d, s.z + Math.cos(a) * s.r * d) - s.y)); } return most; });
  check('the ground is even enough for them', Math.max(...steep) < 1.2, spots.map((s, i) => `${s.name} ${steep[i].toFixed(2)}`).join(', '));
  const off = spots.map((s) => { const y = physics.groundHeight(s.x + (s.name === 'sleepers' || s.name === 'cups' ? 0.8 : 0), s.z + (s.name === 'harp' ? 1.2 : 0), s.y + 1.1, true) ?? -99; return y - (s.name === 'pool' ? s.y + poolPlan(s).level : s.ground(s.x + (s.name === 'sleepers' || s.name === 'cups' ? 0.8 : 0), s.z + (s.name === 'harp' ? 1.2 : 0))); });
  check('people stand where the ground is', off.every((d) => Math.abs(d) < 0.35), spots.map((s, i) => `${s.name} ${off[i].toFixed(2)}`).join(', '));
  const trees = islands.trees.map(([x, , z]) => ({ x, y: 0, z }));
  check('no tree of the rock stands in one of them', spots.every((s) => trees.every((t) => far(s, t) > s.r + 1)), spots.map((s) => `${s.name} ${Math.min(...trees.map((t) => far(s, t))).toFixed(1)}`).join(', '));
}

// ---------------------------------------------------------------- the way there
const body = new CharacterBody(physics), glide = new Gliding(body, physics), sky = rocks();
glide.own = true;
glide.closed = () => true;
let vents = true;
/** The air on a calm evening: no wind helps. */
glide.warm = (at) => Math.max(G.warm.up * warmAt(at, []), R.flank.up * flankAt(at, flanks), vents ? sky.lift(at) : 0);
const RINGS = 40;
const TRACE = process.env.TRACE;
/** Steers like somebody who looks where they want to go: to the rock, slowly to and fro beside it while the air lifts them, and over to the middle once they are higher. */
const sail = (goal: SkySecret, hums = 3, most = 200): { seconds: number; there: boolean; end: Place; high: number } => {
  const f = flanks[goal.rock], out = (a: number) => { const u = (a / (Math.PI * 2) + 2) * RINGS; return f.out[Math.round(u) % RINGS]; };
  let t = 0, yaw = 0, high = -Infinity, over = false, side: number | null = null, slow = false;
  { const p = body.position; yaw = Math.atan2(-(goal.x - p.x), -(goal.z - p.z)); }
  glide.launch(yaw);
  for (; t < most && glide.active; t += DT) {
    const p = body.position, dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx), d0 = far(p, goal);
    over = over || p.y > goal.y + 3.2 + Math.max(0, d0 - 14) * 0.17;
    let want = Math.atan2(-(goal.x - p.x), -(goal.z - p.z)), pitch = 4 * RAD;
    slow = !over && d < out(a) + 9;
    if (slow) {
      side ??= a;
      const ahead = side + (5 * Math.sin(t / 3)) / Math.max(5, d), r = out(ahead) + 2.5;
      want = Math.atan2(-(f.x + Math.cos(ahead) * r - p.x), -(f.z + Math.sin(ahead) * r - p.z));
      pitch = 25 * RAD;
    }
    if (over && p.y < goal.y + 1 && d0 > goal.r + 3) { over = false; side = null; if (glide.coming) glide.turnDown(); }
    const back = over && d0 < 13;
    glide.voice = !over && t < hums;
    yaw += clamp(wrap(want - yaw), -2.4 * DT, 2.4 * DT);
    if (over && d0 < 2.4 && !glide.coming) glide.turnDown();
    glide.update(DT, { y: back ? -1 : slow ? -0.6 : 0, yaw, pitch, speed: 1 });
    high = Math.max(high, p.y);
    if (TRACE === goal.name && Math.round(t / DT) % 120 === 0) console.log(t.toFixed(0), p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1), 'd0', d0.toFixed(1), over ? 'over' : slow ? 'slow' : 'way', glide.coming ? 'coming' : '', 'yaw', (yaw / RAD).toFixed(0), (glide.yaw / RAD).toFixed(0), 'air', glide.warm(p).toFixed(1), 'room', glide.room.toFixed(1));
  }
  // The rest of the way on foot.
  const end = { ...body.position }, on = !glide.active && Math.abs(end.y - goal.y) < 3;
  for (let i = 0; on && i < 600 && far(body.position, goal) > goal.r + R.notice.within - 0.5; i++) { const d = far(body.position, goal); body.move(((goal.x - body.position.x) / d) * 1.9, ((goal.z - body.position.z) / d) * 1.9, DT); }
  glide.voice = false;
  return { seconds: t, there: on && far(body.position, goal) < goal.r + R.notice.within && Math.abs(body.position.y - goal.y) < 2, end, high };
};
{
  const times: string[] = [], from = (s: Place) => { glide.abort(); Object.assign(body.velocity, { x: 0, y: 0, z: 0 }); body.teleport(s.x, s.z, true, s.y + 1.5); };
  let all = true;
  const go = (name: SkyName, start: Place, note = ''): void => {
    from(start);
    let f = sail(sky.of(name)), rests = '';
    // The great arch lies on the way to one of them. Whoever comes down on it goes on from there.
    if (!f.there && onArch(f.end)) { const before = f.seconds; f = sail(sky.of(name)); f.seconds += before; rests = ' by way of the arch'; }
    all = all && f.there;
    times.push(`${name}${note}${rests} ${f.there ? f.seconds.toFixed(0) + ' s' : `NOT: ${f.end.x.toFixed(0)},${f.end.y.toFixed(0)},${f.end.z.toFixed(0)}, high ${f.high.toFixed(0)}, ${f.seconds.toFixed(0)} s`}`);
  };
  for (const name of SKY_ROCKS) if (name !== 'lily') go(name, top);
  check('from the crown of the great fan tree a leaf gets to seven of them', all, times.join(', '));
  all = true;
  times.length = 0;
  go('lily', sky.of('pool'), ' from the pool');
  go('lily', sky.of('nest'), ' from the nest');
  check('and from there to the lilies, on the highest', all, times.join(', '));
  // From the land below, for somebody who only hums until the air beside the rock takes over.
  all = true;
  times.length = 0;
  vents = false;
  for (const name of ['nest', 'harp', 'cups'] as const) {
    const s = sky.of(name), f = flanks[s.rock], a = name === 'nest' ? 1.2 : -1.6, p = { x: f.x + Math.cos(a) * (f.out[Math.round((a / (Math.PI * 2) + 1) * RINGS) % RINGS] + 6), z: f.z + Math.sin(a) * (f.out[Math.round((a / (Math.PI * 2) + 1) * RINGS) % RINGS] + 6) };
    glide.abort();
    body.teleport(p.x, p.z);
    const low = body.position.y;
    const got = sail(s, 60);
    all = all && got.there;
    times.push(`${name} ${got.there ? `${(s.y - low).toFixed(0)} m up in ${got.seconds.toFixed(0)} s` : `NOT: high ${got.high.toFixed(0)}`}`);
  }
  vents = true;
  check('a voice and the air beside a rock are enough, even from the land below', all, times.join(', '));
}

// ---------------------------------------------------------------- on foot around them
{
  // Towards the middle from twelve sides, then around and away again.
  const stuck: string[] = [], inside: string[] = [];
  for (const s of spots) for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, sin = Math.sin(a), cos = Math.cos(a), start = { x: s.x + sin * (s.r + 1), z: s.z + cos * (s.r + 1) }, y0 = physics.groundHeight(start.x, start.z, s.y + 2.2, true) ?? -99;
    if (Math.abs(y0 - s.y) > 1.6) continue;
    Object.assign(body.velocity, { x: 0, y: 0, z: 0 });
    body.carry(start.x, y0 + 0.05, start.z);
    for (let t = 0; t < 2.4; t += DT) body.move(-sin * 1.9, -cos * 1.9, DT);
    const p = { ...body.position };
    if (p.y > s.y + 1.2) inside.push(`${s.name} ${k}: ${(p.y - s.y).toFixed(1)} m up`);
    let free = 0;
    for (let q = 0; q < 8; q++) { const b = (q * Math.PI) / 4; Object.assign(body.velocity, { x: 0, y: 0, z: 0 }); body.carry(p.x, p.y + 0.02, p.z); for (let i = 0; i < 60; i++) body.move(Math.sin(b) * 1.9, Math.cos(b) * 1.9, DT); free = Math.max(free, far(body.position, p)); }
    if (free < 1) stuck.push(`${s.name} ${k}`);
  }
  check('nobody gets stuck beside them', stuck.length === 0, stuck.join(', '));
  check('and nobody ends up on top of them', inside.length === 0, inside.join(', '));
  const pool = sky.of('pool'), { level, bank, edge } = poolPlan(pool);
  body.carry(pool.x, pool.y + level + 0.3, pool.z);
  for (let t = 0; t < 1; t += DT) body.move(0, 0, DT);
  check('the water of the pool carries people', Math.abs(body.position.y - pool.y - level) < 0.06, `${(body.position.y - pool.y - level).toFixed(3)} m`);
  let steep = 0, wide = 0, easy = 0;
  for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, [x, y, z] = bank(a, 1), [x2, y2, z2] = bank(a, 0.2); const t = (y2 - y) / Math.hypot(x - x2, z - z2); wide = Math.max(wide, edge(a)); steep = Math.max(steep, t); if (t < 0.7) easy++; }
  check('its bank is no wall', steep < 1.2 && easy >= 36, `${easy} of 72 directions are gentle, ${(Math.atan(steep) / RAD).toFixed(0)} degrees at most, ${wide.toFixed(2)} m from the middle`);
  let up = 0;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, x = pool.x + Math.sin(a) * 3, z = pool.z + Math.cos(a) * 3, y = physics.groundHeight(x, z, pool.y + 2, true) ?? -99;
    Object.assign(body.velocity, { x: 0, y: 0, z: 0 });
    body.carry(x, y + 0.05, z);
    for (let t = 0; t < 2.2 && Math.hypot(body.position.x - pool.x, body.position.z - pool.z) > 0.5; t += DT) body.move(-Math.sin(a) * 1.9, -Math.cos(a) * 1.9, DT);
    if (Math.hypot(body.position.x - pool.x, body.position.z - pool.z) < 0.9) up++;
  }
  check('one can walk onto it from most sides', up >= 8, `${up} of 12`);
}

// ---------------------------------------------------------------- how they are built
{
  const h = harpPlan(sky.of('harp')), long = h.strings.map(({ top: a, foot: b }) => a[1] - b[1]);
  check('the strings hang from the bough to the root', long.every((l) => l > 0.6) && h.strings.length === R.harp.strings, long.map((l) => l.toFixed(1)).join(' '));
  check('their lengths differ, as on a harp', Math.max(...long) > Math.min(...long) * 1.8);
  check('there is room to stand below the bough', Math.max(...h.arch.map((p) => p[1])) > 2.6, `${Math.max(...h.arch.map((p) => p[1])).toFixed(1)} m`);
  const t = smallTree(sky.of('sleepers'));
  check('every moth has a twig of its own', t.perches.length === R.moths.count, `${t.perches.length} on ${t.boughs.length} boughs`);
  const c = cupPlan(sky.of('cups'));
  check('each cup pours into the next one', c.cups.every((q, i) => i === 0 || (q.at[1] < c.cups[i - 1].at[1] && Math.hypot(q.at[0] - c.cups[i - 1].at[0], q.at[2] - c.cups[i - 1].at[2]) < 0.75)), c.cups.map((q) => q.at[1].toFixed(2)).join(' '));
}

// ---------------------------------------------------------------- what they do
const run = (s: SkyRocks, v: Visitor, seconds: number, sky2 = { night: 0, rain: 0 }, each: (t: number) => void = () => {}): void => { for (let t = 0; t < seconds; t += 1 / 30) { s.update(1 / 30, v, sky2); each(t); } };
const nobody = visitor({ x: 0, y: 0, z: 0 }, { level: 'land' } as Partial<Visitor>);
const beside = (s: SkyRocks, name: SkyName, d = 1.6, more: Partial<Visitor> = {}): Visitor => { const o = s.of(name); return visitor({ x: o.x, y: o.y, z: o.z + d }, more); };
/** Looks at a point from there. */
const look = (s: SkyRocks, from: Place, at: Place) => { const dx = at.x - from.x, dy = at.y - from.y, dz = at.z - from.z, l = Math.hypot(dx, dy, dz); return s.find(from, { x: dx / l, y: dy / l, z: dz / l }, 80); };
{
  const s = rocks(), found: string[] = [];
  s.onFound = (a) => found.push(a.name);
  run(s, nobody, 5);
  for (const name of SKY_ROCKS) run(s, beside(s, name, 2, { flies: true }), 1);
  check('nobody finds one while they sail past', found.length === 0);
  for (const name of SKY_ROCKS) run(s, beside(s, name, 2), 1);
  check('whoever comes down beside one has found it, once', found.join() === SKY_ROCKS.join() && s.whole);
  const later = rocks();
  later.restore(['pool', 'nonsense']);
  check('a later visit knows what an earlier one has found', later.known.size === 1 && later.known.has('pool'));
}
{
  const s = rocks(), answers: string[] = [], rung: number[] = [], tipped: number[] = [];
  s.onAnswer = (a, why) => answers.push(`${a.name} ${why}`);
  s.onString = (i) => rung.push(i);
  s.onCup = (i, _at, tips) => { if (tips) tipped.push(i); };
  const harp = s.of('harp'), { top: a, foot: b } = s.harp.strings[6], mid = { x: harp.x + (a[0] + b[0]) / 2, y: harp.y + (a[1] + b[1]) / 2, z: harp.z + (a[2] + b[2]) / 2 }, eye = { x: harp.x, y: harp.y + 1.62, z: harp.z + 1.7 }, reach = look(s, eye, mid);
  check('a hand finds the string that somebody looks at', reach?.part === 6, `${reach?.part}, ${reach?.far.toFixed(1)} m`);
  if (reach) s.touch(reach);
  run(s, beside(s, 'harp'), 0.2);
  check('it sounds and swings', rung[0] === 6 && harp.parts[6] > 0.6, harp.parts[6].toFixed(2));
  rung.length = 0;
  s.hear(beside(s, 'harp'));
  run(s, beside(s, 'harp'), 3);
  check('a hum runs over all strings', new Set(rung).size === R.harp.strings, `${rung.length}`);
  rung.length = 0;
  s.gust = () => 0.8;
  run(s, beside(s, 'harp', 3), 30);
  check('the wind plays by itself, but not all the time', rung.length > 12 && rung.length < 75, `${rung.length} notes in 30 s`);
  s.gust = () => 0.05;
  run(s, beside(s, 'harp', 3), 5);
  rung.length = 0;
  run(s, beside(s, 'harp', 3), 30);
  check('on a calm day hardly', rung.length < 16, `${rung.length} notes in 30 s`);
  s.gust = () => 0;
  run(s, beside(s, 'harp', 3), 5);
  rung.length = 0;
  for (let t = 0; t < 3; t += 1 / 60) s.update(1 / 60, visitor({ x: harp.x - 1.5 + t, y: harp.y, z: harp.z + 0.2 }, { speed: 1 }), { night: 0, rain: 0 });
  check('whoever walks along it plays it', new Set(rung).size >= 9, `${rung.length} strings`);

  // The cups.
  const cups = s.of('cups'), at = (i: number) => ({ x: cups.x + s.cups[i].at[0], y: cups.y + s.cups[i].at[1], z: cups.z + s.cups[i].at[2] });
  let hands = 0;
  for (let i = 0; i < R.cups.count; i++) { const c = s.cups[i].at, l = Math.hypot(c[0], c[2]), eye2 = { x: cups.x + (c[0] / l) * 1.7, y: cups.y + 1.62, z: cups.z + (c[2] / l) * 1.7 }; if (look(s, eye2, at(i))?.part === i) hands++; }
  check('a hand gets to every cup', hands === R.cups.count, `${hands} of ${R.cups.count}`);
  s.touch({ secret: cups, part: 2, far: 1, at: at(2) });
  let least = 1;
  run(s, beside(s, 'cups'), 8, undefined, () => { least = Math.min(least, cups.parts[R.cups.count + 6]); });
  check('a cup pours, and those below it one after the other', tipped.join() === '2,3,4,5,6', tipped.join());
  check('then they are empty', least < 0.05 && cups.parts[R.cups.count] > 0.95);
  tipped.length = 0;
  s.touch({ secret: cups, part: 2, far: 1, at: at(2) });
  run(s, beside(s, 'cups'), 4);
  check('and do not pour again so soon', tipped.length === 0);
  run(s, beside(s, 'cups'), R.cups.fills + 3);
  check('until dew has filled them', cups.parts[R.cups.count + 6] > 0.95 && cups.parts.slice(0, 7).every((v) => v < 0.01));
  run(s, beside(s, 'cups'), R.cups.rain + 6, { night: 0, rain: 1 });
  check('in the rain they run over by themselves', tipped[0] === 0 && tipped.length === R.cups.count, tipped.join());

  // The pool.
  const pool = s.of('pool'), level = pool.y + poolPlan(pool).level, steps: number[] = [], figure = pool.parts[0], water = look(s, { x: pool.x, y: level + 1.6, z: pool.z + 1.8 }, { x: pool.x, y: level, z: pool.z });
  s.onStep = () => steps.push(1);
  check('a hand finds the water', water?.secret.name === 'pool');
  if (water) s.touch(water);
  run(s, visitor({ x: pool.x, y: level, z: pool.z + 1.8 }), 3);
  check('it shows another picture in the stars', pool.parts[0] !== figure && pool.stir > 0.9 && pool.parts[3] < 3.1);
  for (let t = 0; t < 2.2; t += 1 / 60) s.update(1 / 60, visitor({ x: pool.x - 1.1 + t, y: level, z: pool.z }, { speed: 1 }), { night: 0, rain: 0 });
  check('every step on it leaves a ring', steps.length >= 2 && steps.length <= 5, `${steps.length}`);

  // The moths.
  const tree = s.of('sleepers'), hand = look(s, { x: tree.x, y: tree.y + 1.6, z: tree.z + 2 }, { x: tree.x, y: tree.y + 1.9, z: tree.z });
  check('a hand finds the small tree', hand?.secret.name === 'sleepers');
  if (hand) s.touch(hand);
  run(s, beside(s, 'sleepers'), 4);
  const some = tree.stir;
  s.hear(beside(s, 'sleepers', 3));
  run(s, beside(s, 'sleepers'), 4);
  check('a hand wakes them a little, a hum all of them', Math.abs(some - R.moths.hand) < 0.01 && tree.stir === 1, `${some.toFixed(2)}, then ${tree.stir.toFixed(2)}`);
  run(s, beside(s, 'sleepers'), R.awake.sleepers + R.sleeps + 1);
  check('and they come back to sleep', tree.stir === 0);

  // The clouds.
  const seat = s.of('seat');
  run(s, visitor(seat, { sitting: true }), R.sea.after - 0.4);
  const before = s.sea;
  run(s, visitor(seat, { sitting: true }), R.sea.comes + 2);
  check('for somebody who sits still the clouds rise', before === 0 && s.sea === 1);
  run(s, visitor(seat), R.sea.goes + 1);
  check('and they sink when that person gets up', s.sea === 0);

  // The ground that breathes.
  const vent = s.of('vent'), over = { x: vent.x, y: vent.y + 10, z: vent.z }, usual = s.lift(over), next = s.lift({ ...over, x: vent.x + 6 });
  let carried = 0;
  s.onCarry = () => carried++;
  run(s, visitor(vent), 6);
  check('it does not carry anybody off who only stands there', carried === 0);
  s.hear(beside(s, 'vent'));
  run(s, visitor(vent), 5);
  check('after a hum it does, once', carried === 1, `${carried}`);
  check('its air lifts a leaf, more after a hum', usual > 1.5 && s.lift(over) > usual + 1.5 && next === 0, `${usual.toFixed(1)} and ${s.lift(over).toFixed(1)} m/s`);
  check('all of them answer', ['harp hand', 'harp hum', 'cups hand', 'cups rain', 'pool hand', 'sleepers hand', 'sleepers hum', 'seat sit', 'vent hum'].every((k) => answers.includes(k)), [...new Set(answers)].join(', '));
  const quiet = rocks(), said: string[] = [];
  quiet.onAnswer = (a) => said.push(a.name);
  for (const name of SKY_ROCKS) quiet.hear({ ...beside(quiet, name), level: 'land' } as Visitor);
  check('nobody on the land below is heard up there', said.length === 0);
}
{
  // Up from the breathing rock, as far as it goes.
  const s = sky, vent = s.of('vent');
  s.hear(beside(s, 'vent'));
  glide.abort();
  body.teleport(vent.x, vent.z, true, vent.y + 1.5);
  glide.launch(0);
  let high = 0;
  for (let t = 0; t < 30 && glide.active; t += DT) { s.update(DT, visitor(body.position, { flies: true }), { night: 0, rain: 0 }); glide.update(DT, { y: -1, yaw: t * 1.2, pitch: 0.3, speed: 1 }); high = Math.max(high, body.position.y); }
  glide.abort();
  check('a deep breath of the ground carries a leaf high up', high > 60 && high < G.ceiling[1], `${high.toFixed(1)} m`);
}
{
  // At night.
  const s = rocks(), lit: string[] = [], dark = { night: 1, rain: 0 };
  s.onRound = (a) => lit.push(a.name);
  const v = beside(s, 'seat', 30, { flies: true });
  run(s, v, 200, dark);
  check('no light goes round as long as a rock is unknown', lit.length === 0);
  s.restore(SKY_ROCKS);
  let fast = 0;
  const was = s.all.map((o) => s.light(o, 1));
  run(s, v, 30, dark, () => s.all.forEach((o, i) => { const now = s.light(o, 1); fast = Math.max(fast, Math.abs(now - was[i]) * 30); was[i] = now; }));
  check('once all are known it goes from rock to rock', new Set(lit).size === 8 && lit.length === 8, lit.join(', '));
  check('and it swells slowly', fast < 0.75, `${fast.toFixed(2)} per second at most`);
  check('by day there is none', s.all.every((o) => s.light(o, 0) === 0));
}
{ // Its breath goes along with whoever it has carried off, for a while.
  const s = rocks(), vent = s.of('vent'), v = visitor({ x: vent.x, y: vent.y, z: vent.z }), away = { x: vent.x + 25, y: vent.y + 8, z: vent.z };
  const before = s.lift(away);
  s.hear(v);
  for (let t = 0; t < 2.5; t += DT) s.update(DT, v, { night: 0, rain: 0 });
  const along = s.lift(away);
  for (let t = 0; t < 9; t += DT) s.update(DT, visitor(away, { flies: true }), { night: 0, rain: 0 });
  check('its breath goes along with somebody it has carried off, for a while', before === 0 && along > 4 && s.lift(away) === 0, `${along.toFixed(1)} m/s, then ${s.lift(away)}`);
}
{ // The young sailkins
  const s = spots.find((o) => o.name === 'nest')!, n = new Nestlings(s), v = visitor({ x: s.x, y: s.ground(s.x, s.z + 2), z: s.z + 2 }), last = n.all.map((a) => ({ x: a.x, y: a.y, z: a.z }));
  let fast = 0, came = 0, most = 0, landed = false, lowest = Infinity;
  const quiet = v as unknown as { calm: number; alarm: number };
  Object.assign(quiet, { calm: 0, alarm: 0 });
  n.onCome = () => came++;
  for (let i = 0; i < 60 * 60; i++) {
    const t = i / 60;
    quiet.calm = t > 10 && t < 40 ? 0.8 : 0;
    if (t > 40) (v as { z: number }).z = s.z + 7;
    n.update(DT, v);
    n.all.forEach((a, k) => { if (i > 2) fast = Math.max(fast, Math.hypot(a.x - last[k].x, a.y - last[k].y, a.z - last[k].z) * 60); last[k] = { x: a.x, y: a.y, z: a.z }; });
    if (t < 40) { most = Math.max(most, n.out); landed ||= n.nurse.landed; }
    for (const y of n.young) lowest = Math.min(lowest, y.y - s.ground(y.x, y.z));
  }
  check('three young sailkins come out to somebody who is calm, and one of the old ones visits them', came === 1 && most === 3 && landed);
  check('they go back in when that person leaves', n.out === 0);
  check('none of them jumps from place to place, or sinks into the ground', fast < 7.5 && lowest > -0.05, `${fast.toFixed(1)} m/s at most, never lower than ${lowest.toFixed(2)} m above the ground`);
}
{ // The journal, and the seed that grows nowhere else
  const pages = PAGES.filter((p) => p.name.startsWith('rock-'));
  check('each of the eight has a page in the journal, with the title that one reads up there', pages.length === 8 && SKY_ROCKS.every((name) => pageOf(`rock-${name}`)?.title === SKY_TITLES[name]) && PLANT_PAGES.lily === 'rock-lily');
  check('the cloud lily gives seeds, but none come down by themselves', heir('lily', 0.3) === 'lily0' && SCARCE.includes('lily0'));
}
console.log(failed ? `\n${failed} checks failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
