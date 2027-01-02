// The hidden places, and how the young grazer shows them, without a browser: node tools/test-finds.ts [--part k/n]
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { Finds, FINDS, FIND_TITLES, type Find, type Why } from '../src/world/finds.ts';
import { shapeFinds } from '../src/world/findShapes.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import { upright } from '../src/world/lamps.ts';
import { crownRoot } from '../src/world/crownPlan.ts';
import { placesOf } from '../src/world/places.ts';
import { raftSpots } from '../src/world/rafts.ts';
import { roaming, watercourse } from '../src/world/terrainShape.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { isVisit, maturity, opened, recallWorn } from '../src/wildlife/childhood.ts';
import { Herd } from '../src/wildlife/grazers.ts';
import { EVERYWHERE, ON_FOOT, Paths, type Spot } from '../src/wildlife/paths.ts';
import { garden, land, plan, rocks } from './testWorld.ts';

const [part, parts] = (process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '1/1').split('/').map(Number), DT = 1 / 60, F = CONFIG.finds, Y = CONFIG.wildlife.grazers.young;
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const height = (x: number, z: number) => land.height(x, z), apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const obstacles = [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, height), ...upright((x, z) => land.height(x, z))], terraces = new Paths(land, obstacles), wide = new Paths(land, obstacles, EVERYWHERE), feet = new Paths(land, obstacles, ON_FOOT);
const someone = (x: number, z: number, more: Partial<Visitor> = {}): Visitor => ({ x, y: height(x, z), z, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land', ...more });
const stories: [name: string, run: () => void][] = [];

// ---------------------------------------------------------------- where they are

stories.push(['the places', () => {
  const finds = new Finds(height), { all } = finds, places = placesOf(garden, raftSpots(), { x: 0, z: 0 }, { tree: crownRoot(plan), onRock: () => false }).filter((p) => p.level === 'land' && p.name !== 'foot'), water = watercourse(), { spawn } = CONFIG.world, home = CONFIG.wildlife.grazers.home;
  check(all.length === 7 && new Set(all.map((f) => FIND_TITLES[f.name])).size === 7, 'there are seven hidden places, each with a name of its own');
  const close = all.flatMap((a) => all.filter((b) => b !== a).map((b) => apart(a, b))), known = all.flatMap((f) => places.filter((p) => !p.holds).map((p) => apart(f, p) - p.r - f.r));
  check(Math.min(...close) > F.farthest, `they are far apart: only one is ever drawn (${Math.min(...close).toFixed(0)} m, drawn up to ${F.farthest} m)`);
  check(all.every((f) => places.every((p) => !p.holds?.(f))), 'and none of them at the edge above the clouds');
  check(Math.min(...known) > 8, `none of them lies at a place that everybody finds (${Math.min(...known).toFixed(0)} m off)`);
  check(all.every((f) => roaming(f.x, f.z) > 2 && f.y > CONFIG.world.fen.water + 0.1), 'all are inside the canyon and above the water');
  const small = plan.plants.map((p) => apart({ x: p[0], z: p[2] }, all.reduce((a, b) => (apart(a, { x: p[0], z: p[2] }) < apart(b, { x: p[0], z: p[2] }) ? a : b)))), inside = plan.plants.filter((p) => all.some((f) => apart(f, { x: p[0], z: p[2] }) < f.r + 0.15));
  check(inside.length === 0 && small.length > 0, `no plant grows in the middle of one (${inside.length})`);
  const stream = all.map((f) => { const s = water.near(f.x, f.z); return s ? s.d - s.half - f.r : 9; });
  check(Math.min(...stream) > 0.4, 'no stream runs through one');
  for (const f of all) {
    const paws = wide.route(home, f, 700), way = feet.route(spawn, f, 700);
    check(paws !== null && way !== null && obstacles.every((o) => apart(o, f) > o.r + f.r * 0.8), `${f.name}: there is a way for paws and for people, and room around it`);
  }
  const regions = new Set(all.map((f) => (f.y < -7 ? 'fen' : f.x > 77 ? 'moor' : 'terraces')));
  check(regions.size === 3, 'there is something in every region');
}]);

stories.push(['the shapes', () => {
  const finds = new Finds(height), s = shapeFinds(finds.all, height), most = Math.max(...Object.values(s.ranges).map((r) => r.count / 3));
  check([s.position, s.normal, s.part, s.more, s.base].every((l) => l.every(Number.isFinite)), 'every number in the shapes is one');
  check(most < 3200, `none of them has more than 3200 triangles (${most})`);
  check(s.index.every((i) => i < s.position.length / 3) && s.normal.length === s.position.length && s.base.length / 4 === s.position.length / 3, 'the lists fit together');
  let end = 0, sunk = 0, lost = 0;
  for (const f of finds.all) {
    const { start, count } = s.ranges[f.name];
    if (start !== end) lost++;
    end = start + count;
    for (let k = start; k < end; k++) { const i = s.index[k] * 3, x = s.position[i], y = s.position[i + 1], z = s.position[i + 2]; if (Math.hypot(x, z) > f.r * 1.5 + 0.1) lost++; if (y + f.y - height(f.x + x, f.z + z) < -0.16) sunk++; }
  }
  check(lost === 0, `everything lies where it belongs (${lost})`);
  check(sunk === 0, `nothing lies deep in the ground (${sunk})`);
}]);

// ---------------------------------------------------------------- what they do

const run = (finds: Finds, seconds: number, visitor: Visitor, friend: Spot | null = null, each?: () => void) => { for (let t = 0; t < seconds; t += DT) { finds.update(DT, visitor, friend); each?.(); } };
const heard = (finds: Finds) => { const list: string[] = []; finds.onAnswer = (f, why: Why) => list.push(`${f.name} ${why}`); finds.onFound = (f) => list.push(`${f.name} found`); return list; };

stories.push(['asleep and awake', () => {
  const finds = new Finds(height), list = heard(finds), far = someone(1, 39.5), at = (n: Find['name'], dx = 1.5, more: Partial<Visitor> = {}) => { const f = finds.of(n)!; return someone(f.x + dx, f.z, more); };
  for (const f of finds.all) finds.hear(at(f.name));
  run(finds, 3, at('moths'));
  check(list.length === 0 && finds.left.length === 7 && finds.all.every((f) => f.open === 0), 'nobody who walks over one, or hums there, finds anything');
  const look = (f: Find) => { const eye = { x: f.x + 1.4, y: f.y + 1.6, z: f.z }, dy = f.y + F.high[f.name] * (f.name === 'flower' ? 1 : 0.5) - eye.y, l = Math.hypot(1.4, dy); return finds.find(eye, { x: -1.4 / l, y: dy / l, z: 0 }, l + 0.2); };
  check(finds.all.every((f) => look(f) === null), 'a hand finds nothing there either');
  for (let s = 0; s <= 1; s += 0.01) { finds.scrape('star', s); finds.update(DT, far, null); }
  check(list.join() === '' && Math.abs(finds.of('star')!.open - 0.99) < 0.02, 'it opens as fast as somebody scrapes');
  finds.scrape('star', 1);
  check(list.join() === 'star found,star open' && !finds.left.some((f) => f.name === 'star'), 'then it has been found, and it wakes up');
  finds.scrape('star', 1);
  check(list.length === 2, 'and that happens only once');
  finds.scrape('print', 0.4); run(finds, 6, far);
  check(finds.known.has('print'), 'moss that has begun to give way falls back by itself');
  finds.restore(FINDS);
  check(finds.left.length === 0 && finds.all.every((f) => f.open === 1 && f.stir === 0), 'after a visit all that has been found is free, and asleep');
  check(finds.all.every((f) => look(f)?.find === f), 'a hand reaches each of them now');
  list.length = 0;
  for (const f of finds.all) if (f.name !== 'flower') {
    finds.touch(f);
    let jump = 0, was = f.stir;
    run(finds, 3, far, null, () => { jump = Math.max(jump, Math.abs(f.stir - was)); was = f.stir; });
    const up = f.stir; run(finds, F.awake[f.name] + F.sleeps, far, null, () => { jump = Math.max(jump, Math.abs(f.stir - was)); was = f.stir; });
    check(up === 1 && f.stir === 0 && jump < 0.02, `${f.name}: a hand wakes it softly, and it falls asleep again`);
  }
  list.length = 0;
  finds.hear(at('grove', 5)); finds.hear(at('breath', 40)); finds.hear(at('moths', 2, { level: 'aloft' }));
  check(list.join() === 'grove hum', 'they hear a hum close by, and none from far away or from above');
}]);

stories.push(['the flower for two', () => {
  const finds = new Finds(height), f = finds.of('flower')!, list = heard(finds), near = someone(f.x + 2, f.z), pal = { x: f.x - 2, z: f.z };
  finds.restore(['flower']);
  run(finds, 12, near); check(f.stir === 0, 'it stays closed for one alone');
  run(finds, 12, someone(f.x + 30, f.z), pal); check(f.stir === 0, 'and for the young grazer alone');
  finds.touch(f); check(list.join() === 'flower shut', 'a hand on the bud gets an answer');
  run(finds, 6, someone(f.x + 2, f.z, { speed: 1.4 }), pal); check(f.stir === 0, 'it waits until nobody walks');
  run(finds, 9, near, pal); check(f.stir === 1 && list.filter((l) => l === 'flower two').length === 1, 'it opens for two, once');
  run(finds, 5, someone(f.x + 5, f.z, { speed: 1 }), pal); check(f.stir === 1, 'a few steps don\'t matter');
  finds.touch(f); run(finds, 2, near, pal); check(f.stir === 0, 'below a hand it closes');
  run(finds, 16, near, pal); check(f.stir === 1, 'and opens again after a while');
  run(finds, 8, near, { x: f.x + 20, z: f.z }); check(f.stir === 0, 'when one of them goes, it closes');
}]);

stories.push(['the old bed', () => {
  const finds = new Finds(height), f = finds.of('bed')!, list = heard(finds);
  finds.restore(['bed']);
  run(finds, 9, someone(f.x + 0.5, f.z)); check(list.length === 0, 'it does nothing for someone who stands in it');
  run(finds, 40, someone(f.x + 0.5, f.z, { sitting: true })); check(list.join() === 'bed sit', 'someone who sits down there hears the canyon, once in a while');
}]);

// ---------------------------------------------------------------- being shown

const seen = new Vector3();
/** How far someone stands from the line between two others. */
const beside = (who: Spot, a: Spot, b: Spot): number => { const d = apart(a, b), dx = (b.x - a.x) / d, dz = (b.z - a.z) / d, t = Math.min(d, Math.max(0, (who.x - a.x) * dx + (who.z - a.z) * dz)); return apart(who, { x: a.x + dx * t, z: a.z + dz * t }); };
/** A friend goes for a walk near one of them. `follows`: whether they go where it leads. `age`: how far it has grown up. */
const walk = (name: Find['name'], follows: boolean, age = 0) => {
  const herd = new Herd(land, terraces, wide), young = herd.young!, finds = new Finds(height), f = finds.of(name)!, list = heard(finds);
  if (age) young.grow(age);
  young.trust = 0.9;
  young.sights = () => finds.left.filter((o) => o.name === name).map((o) => ({ x: o.x, z: o.z, name: o.name, hidden: true }));
  young.onScrape = (n, s) => finds.scrape(n, s);
  const news: string[] = []; young.onNews = (w) => { news.push(w); };
  // Somewhere on the way there, some thirty metres before it.
  const way = feet.route(CONFIG.world.spawn, f, 700)!, points: Spot[] = [];
  let at: Spot = CONFIG.world.spawn;
  for (const p of way) { const d = apart(at, p); for (let t = 0; t < d; t += 0.5) points.push({ x: at.x + ((p.x - at.x) * t) / d, z: at.z + ((p.z - at.z) * t) / d }); at = p; }
  const start = Math.max(0, points.findLastIndex((p) => apart(p, f) > 27)), from = points[start], begin = wide.nearest({ x: from.x + 1.6, z: from.z }, from, 6)!;
  const v = someone(from.x, from.z);
  young.walker.place(begin.x, begin.z, 0);
  const did: Record<string, number> = {}, worst = { slide: 0, strain: 0, off: 9, inside: 9, view: 9 }, was = young.walker.feet.map((p) => ({ ...p })), stood = [false, false, false, false];
  let t = 0, along = start, ended = 0;
  const step = (speed: number, goal: Spot | null) => {
    if (goal && speed > 0) { const d = apart(goal, v); if (d > 0.05) { v.yaw = Math.atan2(v.x - goal.x, v.z - goal.z); v.x += ((goal.x - v.x) / d) * Math.min(d, speed * DT); v.z += ((goal.z - v.z) / d) * Math.min(d, speed * DT); v.y = height(v.x, v.z); v.speed = speed; } else v.speed = 0; } else v.speed = 0;
    herd.update(DT, v, v); finds.update(DT, v, young); t += DT;
    did[young.doing] = (did[young.doing] ?? 0) + DT;
    young.walker.feet.forEach((p, i) => { const s = young.walker.stands(i); if (s && stood[i]) worst.slide = Math.max(worst.slide, Math.hypot(p.x - was[i].x, p.z - was[i].z)); stood[i] = s; Object.assign(was[i], p); });
    worst.strain = Math.max(worst.strain, young.pose.strain);
    for (const o of obstacles) worst.inside = Math.min(worst.inside, apart(o, young) - o.r);
    if (young.doing === 'show' && f.open > 0.2 && f.open < 1) { young.pose.lips(seen); worst.view = Math.min(worst.view, beside(young, v, f)); worst.off = Math.min(worst.off, Math.hypot(seen.x - f.x, seen.y - f.y, seen.z - f.z)); }
  };
  young.hurry();
  // They walk on until it has an idea.
  while (t < 60 && young.doing !== 'lead') { along = Math.min(points.length - 14, along + 0.02); step(1.1, points[Math.floor(along)]); }
  const led = t;
  let trail: Spot[] | null = null, again = 0;
  while (t < 260 && !(finds.known.has(name) && (ended += DT) > 7) && !(!follows && did.follow > led + 6)) {
    if (!follows) { step(0, null); continue; }
    // A friend follows it, a few metres behind, on a way of their own.
    if ((again -= DT) < 0) { again = 0.5; trail = apart(v, young) > 3.4 ? feet.route(v, young, 60) : null; }
    while (trail && trail.length > 1 && apart(trail[0], v) < 0.3) trail.shift();
    step(1.5, trail?.[0] ?? null);
  }
  return { young, finds, f, v, did, worst, list, news, led, t };
};

for (const [name, age] of [...FINDS.map((n) => [n, 0] as const), ['grove', 1], ['print', 0.6], ['breath', 1]] as [Find['name'], number][]) stories.push([`shown: ${name}${age ? `, by one that has grown up (${age})` : ''}`, () => {
  const w = walk(name, true, age);
  check(w.news.includes('lead') && w.led < 59, `${name}: it wants to show something (after ${w.led.toFixed(0)} s)`);
  check(w.finds.known.has(name) && w.list[0] === `${name} found`, `${name}: it leads there and scrapes it free (${w.t.toFixed(0)} s, at the place ${(w.did.show ?? 0).toFixed(0)} s)`);
  check(w.worst.off < 0.22, `${name}: its lips are where the moss gives way (${w.worst.off.toFixed(2)} m)`);
  check(w.worst.slide < 0.004 && w.worst.strain < 0.09 && w.worst.inside > 0, `${name}: it walks as well as ever (feet ${(w.worst.slide * 1000).toFixed(1)} mm, legs ${w.worst.strain.toFixed(3)}, room ${w.worst.inside.toFixed(2)} m)`);
  check(w.worst.view > 0.3, `${name}: it doesn't stand between its friend and the place (${w.worst.view.toFixed(2)} m)`);
  check(w.young.doing === 'follow', `${name}: afterwards it stays with its friend (${w.young.doing})`);
}]);

stories.push(['not followed', () => {
  const w = walk('grove', false);
  check(!w.finds.known.has('grove') && w.finds.of('grove')!.open === 0, 'if nobody follows, it shows nothing');
  check(w.young.doing === 'follow' && w.young.friend && w.young.trust === 0.9, `it comes back, and is no less of a friend (${w.young.doing})`);
}]);

// ---------------------------------------------------------------- growing up

stories.push(['growing up', () => {
  const herd = new Herd(land, terraces, wide), young = herd.young!, [mother] = herd.all, feet = young.walker.feet.length, G = Y.grow;
  check(maturity(0, 0) === 0 && maturity(1, 0) === G.visit && maturity(3, 7) > 0.95 && maturity(50, 7) === 1, 'it grows with every visit and with everything it has shown, up to a point');
  check(!isVisit(60) && isVisit(G.apart * 3600), 'someone who only loads the page again has not been away');
  const sizes = [0, 0.3, 0.6, 1].map((a) => { young.grow(a); return { size: young.size, head: (young.pose as unknown as { size: Vector3[] }).size[7].x, moss: young.pose.moss }; });
  check(sizes.every((s, i) => i === 0 || (s.size > sizes[i - 1].size && s.head < sizes[i - 1].head && s.moss > sizes[i - 1].moss)), `it gets larger (${sizes.map((s) => s.size.toFixed(2)).join(', ')}), its head less so, and its moss spreads`);
  check(young.size < mother.size * 0.75 && young.walker.size === young.size && young.walker.feet.length === feet, 'and it is still a child beside its mother');
  check(!young.wear('bell0', '#ff8800') && young.worn.length === 0, 'it takes seeds only from a friend');
  young.trust = 0.9;
  for (let i = 0; i < Y.flowers.most + 2; i++) young.wear('bell0', '#ff8800');
  check(young.worn.length === Y.flowers.most, `there is room for ${Y.flowers.most} flowers on its back`);
  const v = someone(young.x + 20, young.z);
  for (let t = 0; t < 10; t += DT) herd.update(DT, v, v);
  check(Math.abs(young.worn[0].age - 10) < 0.1 && opened(0) === 0 && opened(2.5) === 0.3 && opened(60) > 0.31 && opened(60) < 0.9 && opened(Y.flowers.minutes * 60) === 1, 'a bud comes at once, and it opens in some minutes');
  let jump = 0; for (let t = DT; t < 400; t += DT) jump = Math.max(jump, opened(t) - opened(t - DT));
  check(jump < 0.02, 'without a jump');
  const all = (kind: string) => kind === 'bell0', kept = JSON.parse(JSON.stringify(young.worn));
  check(recallWorn(kept, 100, all).length === 5 && Math.abs(recallWorn(kept, 100, all)[0].age - 110) < 0.1, 'they are still there on the next visit, and older');
  check(recallWorn([null, 3, { kind: 'x', colour: '#ff8800', age: 1 }, { kind: 'bell0', colour: 'red', age: 1 }, { kind: 'bell0', colour: '#ff8800', age: -4 }, { kind: 'bell0', colour: '#ff8800' }], 0, all).length === 0 && recallWorn('hello', 0, all).length === 0 && recallWorn(undefined, 0, all).length === 0, 'and nonsense in the memory of the browser does no harm');
}]);

// ----------------------------------------------------------------

const mine = stories.filter((_, i) => i % parts === part - 1);
for (const [name, tell] of mine) { console.log(`\n${name}`); tell(); }
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
