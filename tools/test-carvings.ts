// The carved stones and their pictures, without a browser: node tools/test-carvings.ts
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { AROUND, carvedBodies, carvedSpots, CarvedStones, RINGS, SETTINGS, standing, stonePoints, type Moment } from '../src/world/carvedStones.ts';
import { carve, CELL } from '../src/world/carvingMap.ts';
import { CARVED, carving, CARVING_TITLES, STORY, type CarvingName } from '../src/world/carvings.ts';
import { crystalAt } from '../src/world/cavePlan.ts';
import { caveFloor, inCave } from '../src/world/caveShape.ts';
import { deepAlong, inDeep } from '../src/world/deepShape.ts';
import { Rim } from '../src/world/rim.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import { sunAt } from '../src/world/day.ts';
import { roaming, watercourse } from '../src/world/terrainShape.ts';
import { Weather } from '../src/world/weather.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { ON_FOOT, Paths, type Spot } from '../src/wildlife/paths.ts';
import { cave, garden, land, physics, plan, rocks } from './testWorld.ts';

const C = CONFIG.carved, DT = 1 / 60, height = (x: number, z: number) => land.height(x, z), apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };

// ---------------------------------------------------------------- the pictures

check(new Set(STORY).size === CARVED.length && new Set(CARVED.map((c) => CARVING_TITLES[c])).size === CARVED.length, `${CARVED.length} pictures, each with a title of its own`);
for (const name of CARVED) {
  const { strokes, areas } = carving(name), all = strokes.flatMap((s) => s.points), map = new Uint8Array(CELL * CELL * 4), t = performance.now();
  carve({ strokes, areas }, map, 0, CELL);
  const ms = performance.now() - t, x = all.map((p) => p[0]), y = all.map((p) => p[1]);
  let line = 0, light = 0, pecked = 0, late = 0;
  for (let i = 0; i < map.length; i += 4) { if (map[i] > 127) { line++; if (map[i + 2]) light++; late = Math.max(late, map[i + 1]); } if (map[i + 3]) pecked++; }
  const share = (n: number) => `${((n / CELL / CELL) * 100).toFixed(1)} %`;
  check(all.every((p) => p.every(Number.isFinite)) && Math.min(...x, ...y) > 2 && Math.max(...x, ...y) < 98, `${name}: ${strokes.length} lines, from ${Math.min(...x).toFixed(0)} to ${Math.max(...x).toFixed(0)} across and ${Math.min(...y).toFixed(0)} to ${Math.max(...y).toFixed(0)} down`);
  check(line / CELL / CELL > 0.05 && line / CELL / CELL < 0.25 && light > 200 && pecked > 2000 && late === 255, `${name}: lines on ${share(line)}, lights on ${share(light)}, pecked ${share(pecked)}, ready in ${ms.toFixed(0)} ms`);
}

// ---------------------------------------------------------------- where they stand

const spots = carvedSpots(height), others = [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, height)], water = watercourse(), feet = new Paths(land, [...others, ...standing(height)], ON_FOOT), open = spots.filter((s) => SETTINGS[s.name] === 'land');
/** The floor on which a stone stands. */
const floor = (s: (typeof spots)[number], x: number, z: number) => (SETTINGS[s.name] === 'cave' ? caveFloor(x, z) : SETTINGS[s.name] === 'deep' ? deepAlong(x, C.water, z, -1) : height(x, z));
const before = (s: (typeof spots)[number], d: number) => ({ x: s.x + Math.sin(s.yaw) * d, z: s.z + Math.cos(s.yaw) * d });
const nearest = Math.min(...spots.flatMap((a) => spots.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z))));
check(nearest > 15, `they are apart from each other (${nearest.toFixed(0)} m at least)`);
spots.forEach((s, i) => {
  const points = stonePoints(s, i), top = Math.max(...points.map((p) => p.at[1])) - s.y, along = (p: (typeof points)[number]) => ((p.at[0] - s.x) * Math.cos(s.yaw) - (p.at[2] - s.z) * Math.sin(s.yaw)) / s.wide;
  check(points.length === (AROUND + 1) * (RINGS + 1) && points.every((p) => p.at.every(Number.isFinite)), `${s.name}: the stone is whole, ${top.toFixed(2)} m high`);
  const deep = Array.from({ length: 11 }, (_, k) => { const x = -0.9 + k * 0.18; return Math.min(...points.filter((p) => Math.abs(along(p) - x) < 0.12).map((p) => p.at[1] - floor(s, p.at[0], p.at[2]))); }), least = -Math.max(...deep);
  check(least > 0.05, `${s.name}: its foot is in the ground along its whole width (${(least * 100).toFixed(0)} cm at least)`);
  // Everything that is drawn lies on the worn side of the stone, and above the grass.
  const ring = Array.from({ length: AROUND }, (_, k) => points.filter((p, j) => j % (AROUND + 1) === k && p.face > 0.5).at(-1)!), within = (u: number, v: number) => { let odd = false; ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length]; if (a.v > v !== b.v > v && u < ((b.u - a.u) * (v - a.v)) / (b.v - a.v) + a.u) odd = !odd; }); return odd; };
  const drawn = carving(s.name).strokes.flatMap((q) => q.points), off = drawn.filter(([x, y]) => !within(x / 100, y / 100)).length, lowest = s.mid + (0.5 - Math.max(...drawn.map((p) => p[1])) / 100) * s.side;
  check(off / drawn.length < 0.02, `${s.name}: the picture fits on its worn side (${off} of ${drawn.length} points are outside)`);
  check(lowest > 0.3, `${s.name}: it begins ${(lowest * 100).toFixed(0)} cm above the ground, so the grass does not hide it`);
  const setting = SETTINGS[s.name], eye = { ...before(s, 4), y: s.y + 1.5 }, d = physics.distance(eye, { x: -Math.sin(s.yaw), y: 0, z: -Math.cos(s.yaw) }, 6) ?? 99;
  check(d > 4 - s.thick - 0.6 && d < 4.4, `${s.name}: it is solid, and nothing stands before it (${d.toFixed(2)} m from someone who stands 4 m away)`);
  if (setting === 'cave' || setting === 'deep') {
    const inside = setting === 'cave' ? inCave : inDeep, room = [2, 3, 4].every((k) => [-1, 0, 1].every((w) => { const p = before(s, k), x = p.x + Math.cos(s.yaw) * w, z = p.z - Math.sin(s.yaw) * w; return inside(x, floor(s, x, z) + 1.6, z); }));
    check(room && inside(s.x, s.y + s.high, s.z), `${s.name}: there is room before it, and above it`);
    if (setting === 'cave') check(points.every((p) => crystalAt(cave, { x: p.at[0], y: p.at[1], z: p.at[2] }) < 0), `${s.name}: no crystal grows through it`);
    return;
  }
  if (setting === 'rim') {
    const v = sunAt(18.2, new Vector3()), low = v.x * Math.sin(s.yaw) + v.z * Math.cos(s.yaw), blocked = physics.distance({ ...before(s, 1.2), y: s.y + s.mid }, v, 300);
    check(low > 0.8 && blocked === null, `${s.name}: the evening sun shines straight at it (${low.toFixed(2)}), and nothing is in between`);
    return;
  }
  const near = others.reduce((m, o) => Math.min(m, apart(o, s) - o.r), 99), stream = water.near(s.x, s.z), plants = plan.plants.filter((p) => carvedBodies([s]).some((b) => Math.hypot(p[0] - b.x, p[2] - b.z) < b.r));
  check(near > 1.6 && plants.length === 0 && (!stream || stream.d - stream.half > 1.5) && roaming(s.x, s.z) > 2 && s.y > CONFIG.world.fen.water + 0.2, `${s.name}: there is room around it (${near.toFixed(1)} m to the next trunk or boulder), and no plant grows in it`);
  const ways = [...CONFIG.world.fen.causeways, ...CONFIG.world.streams.map((q) => q.path)], path = Math.min(...ways.flatMap((w) => w.slice(1).map((b, k) => { const a = w[k], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.min(1, Math.max(0, ((s.x - a[0]) * (b[0] - a[0]) + (s.z - a[1]) * (b[1] - a[1])) / l2)); return Math.hypot(a[0] + (b[0] - a[0]) * t - s.x, a[1] + (b[1] - a[1]) * t - s.z); })));
  check(path > s.wide + 1, `${s.name}: it stands beside the paths, not on one (${path.toFixed(1)} m)`);
  const tall = plan.plants.filter((p) => { const u = (p[0] - s.x) * Math.sin(s.yaw) + (p[2] - s.z) * Math.cos(s.yaw), w = Math.abs((p[0] - s.x) * Math.cos(s.yaw) - (p[2] - s.z) * Math.sin(s.yaw)); return u > 0.3 && u < 5 && w < 0.8 && plan.kinds[p[9]].height * p[4] > 0.6; });
  check(tall.length === 0, `${s.name}: nothing tall stands before the picture`);
  const lit = [9, 12, 15].map((h) => { const v = sunAt(h, new Vector3()); return v.x * Math.sin(s.yaw) + v.z * Math.cos(s.yaw); });
  if (s.name === 'arrival') check(physics.distance({ ...before(s, 3), y: s.y + 1.6 }, { x: 0, y: 1, z: 0 }, 60) === null, `${s.name}: it stands under the open sky`);
  check(lit.filter((v) => v > 0.2).length >= 2, `${s.name}: the sun shines on it for most of the day (${lit.map((v) => v.toFixed(2)).join(', ')})`);
  check(feet.route(CONFIG.world.spawn, before(s, 3.4), 900) !== null, `${s.name}: one can walk there`);
});
check(standing(height).filter((b) => open.some((s) => apart(b, s) < s.wide)).length === open.length * 3 && standing(height).every((b) => open.some((s) => apart(b, s) < s.wide) || Math.hypot(b.x - CONFIG.world.stones.x, b.z - CONFIG.world.stones.z) < CONFIG.world.stones.radius + 3), 'animals of the land only walk around those that stand there');

// ---------------------------------------------------------------- when they show themselves

const someone = (s: Spot & { yaw: number }, d: number, more: Partial<Visitor> = {}): Visitor => ({ x: s.x + Math.sin(s.yaw) * d, y: (s as { y?: number }).y ?? height(s.x, s.z), z: s.z + Math.cos(s.yaw) * d, eye: 1.6, yaw: s.yaw, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land', ...more });
const far = { x: 0, y: 0, z: 40, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' } satisfies Visitor;
const DAY: Moment = { wet: 0, mist: 0, rain: 0, hour: 12, night: 0 };
const stage = () => { const c = new CarvedStones(spots), seen: CarvingName[] = [], shown: CarvingName[] = []; c.onSeen = (s) => seen.push(s.name); c.onShow = (s) => shown.push(s.name); return { c, seen, shown, run: (seconds: number, v: Visitor, wet = 0, mist = 0, more: Partial<Moment> = {}) => { for (let t = 0; t < seconds; t += DT) c.update(DT, v, { ...DAY, wet, mist, ...more }); } }; };
{
  const { c, seen, shown, run } = stage();
  run(60, someone(c.of('rain'), 3));
  check(c.all.every((s) => s.shown === 0) && !seen.length && !shown.length, 'on a dry and clear day all of them are plain rock');
}
{
  const { c, seen, run } = stage(), s = c.of('rain'), w = new Weather(), v = someone(s, 3.5);
  let first = 0, full = 0, left = 0, most = 0, last = 0, t = 0;
  w.toggle();
  for (; t < 900; t += DT) { w.update(DT); if (t > 60 && w.rain > 0 && w.mode === 'natural' && t < 61) w.toggle(); c.update(DT, v, { ...DAY, wet: w.wet, mist: w.mist, rain: w.rain }); most = Math.max(most, Math.abs(s.shown - last)); last = s.shown; if (!first && s.shown > 0.05) first = t; if (!full && s.shown > 0.95) full = t; if (full && !left && s.shown < 0.05) left = t; }
  check(full > 0 && full < 60, `a shower of a minute is enough: the picture begins after ${first.toFixed(0)} s and is complete after ${full.toFixed(0)} s`);
  check(left - full > 60, `it stays for a while on the wet stone (gone after ${left.toFixed(0)} s)`);
  check(most < 0.01, 'and it never jumps');
  check(seen.join() === 'rain', 'whoever stands before it sees it, once');
  run(1, far);
}
{
  const { c, seen } = stage(), s = c.of('mist'), w = new Weather(), v = someone(s, 3);
  w.only = 'mist';
  const hours = CONFIG.day.minutes * 60 / 24;
  let on = 0;
  for (let t = 0; t < 12 * hours; t += DT) { w.update(DT, t / hours, 3); c.update(DT, v, { ...DAY, wet: w.wet, mist: w.mist, rain: w.rain }); if (s.shown > 0.9) on += DT; }
  check(on > 90 && s.shown < 0.05 && seen.join() === 'mist', `in the mist of a morning it shows for ${on.toFixed(0)} s, and is gone at noon`);
}
{
  const { c, seen, shown, run } = stage(), s = c.of('song');
  c.hear(someone(s, 20)); run(3, someone(s, 20));
  check(s.shown === 0, 'a hum from 20 m away does not wake the one that listens');
  const v = someone(s, 3);
  c.hear(v); run(C.hum.draws * 0.5, v);
  check(s.drawn > 0.4 && s.drawn < 0.6 && !seen.length, 'a hum beside it does, and light draws the picture line by line');
  run(C.hum.draws, v);
  check(s.drawn === 1 && seen.join() === 'song' && shown.join() === 'song', 'then it is complete, and seen');
  c.hear(v); run(C.hum.stays - 2, v);
  check(s.shown === 1 && s.drawn === 1, 'another hum keeps it there for longer, and does not draw it again');
  run(C.hum.stays + C.goes + 4, v);
  check(s.shown === 0 && s.drawn === 0, 'it fades by itself');
  c.hear({ ...v, level: 'aloft' }); run(2, v);
  check(s.shown === 0, 'nobody on another level wakes it');
}
{
  const { c, seen, run } = stage(), s = c.of('rain');
  run(40, someone(s, -3, { yaw: s.yaw + Math.PI }), 1);
  check(!seen.length, 'from behind nobody sees the picture');
  run(10, someone(s, 3, { yaw: s.yaw + Math.PI }), 1);
  check(!seen.length, 'nor with the back to it');
  run(10, someone(s, 14), 1);
  check(!seen.length, 'nor from far away');
  run(3, someone(s, 5), 1);
  check(seen.length === 1, 'but from five metres away');
}
{
  const { c, seen, shown, run } = stage(), s = c.of('arrival'), v = someone(s, 3), dark = { hour: 22, night: 1 };
  let wishes = 0;
  c.onWish = () => { wishes++; c.struck(); };
  run(60, someone(s, 30), 0, 0, dark);
  check(wishes === 0 && s.shown === 0, 'on a clear night the one under the open sky is plain rock as well');
  run(C.star.wish.after - 1, v, 0, 0, dark);
  check(wishes === 0, `whoever waits beside it (${C.star.wish.after} s)`);
  run(2 + C.star.flashes + C.seen.seconds + 1, v, 0, 0, dark);
  check(wishes === 1 && s.shown > 0.95 && shown.join() === 'arrival' && seen.join() === 'arrival', 'sees a star fall, and its light stays in the lines');
  run(C.star.stays + C.goes, v, 0, 0, dark);
  check(s.shown === 0 && wishes === 1, `it fades after ${C.star.stays} s, and there is not another star right away`);
  run(C.star.wish.rest, v, 0, 0, dark);
  check(wishes === 2, 'but later in the night there is');
  const b = stage();
  let asked = 0;
  b.c.onWish = () => asked++;
  b.run(60, v, 0, 0, { hour: 12, night: 0 }); b.run(60, v, 1, 0, { hour: 22, night: 1, rain: 1 });
  check(asked === 0, 'neither by day nor in the rain');
}
{
  const { c, seen, run } = stage(), s = c.of('tree'), v = someone(s, 3, { level: 'below' });
  c.sung(0.5); run(6, v);
  check(s.shown === 0, 'one soft crystal is not enough for the one in the cave');
  for (let i = 0; i < 6; i++) { c.sung(1); run(1.4, v); }
  run(3, v);
  check(s.shown > 0.9 && seen.join() === 'tree', 'but six of them are');
  run(C.crystals.leaks + C.goes, v);
  check(s.shown === 0, 'it falls silent with them');
  const b = stage();
  for (let i = 0; i < 8; i++) b.c.sung(0.5);
  b.run(9, v);
  check(b.seen.join() === 'tree', 'so is one hum that all of them answer');
}
{
  const { c, seen, run } = stage(), s = c.of('deep'), v = someone(s, 3, { level: 'below' });
  run(30, v);
  check(s.shown === 0, 'the one in the deep stays dark for those who swim about');
  run(C.still.gathers + 4, { ...v, sitting: true });
  check(s.shown > 0.95 && seen.join() === 'deep', 'around those who are still, small lights settle in it');
  run(C.still.scatters + C.goes, v);
  check(s.shown === 0, 'and they scatter again');
}
{
  const { c, seen, run } = stage(), s = c.of('farewell'), v = someone(s, 3.4, { level: 'aloft' }), at = (hour: number, rain = 0) => { run(20, v, rain, 0, { hour, rain }); return s.shown; };
  const by = [6, 12, 16, 18.2, 20, 1].map((h) => at(h));
  check(by[3] === 1 && by.every((x, i) => i === 3 || x === 0) && seen.join() === 'farewell', 'the last one waits for the low sun of the evening');
  check(at(18.2, 1) === 0, 'and for a dry one');
  const hours = (CONFIG.day.minutes * 60) / 24, lasts = (C.evening.goes[0] - C.evening.comes[1]) * hours;
  check(lasts > 40, `which gives everybody ${lasts.toFixed(0)} s`);
}
{
  const { c, run } = stage();
  c.restore(['rain', 'mist', 'nobody', 7, 'rain']);
  check([...c.known].join() === 'rain,mist' && c.left === 4 && !c.whole, 'what was kept is there again, and nothing else');
  c.lent = true; c.struck(); run(5, someone(c.of('arrival'), 3), 0, 0, { hour: 22, night: 1 });
  check(c.known.size === 2, 'what is seen while the guide walks does not count');
}

// ---------------------------------------------------------------- where they lead to

{
  const rim = new Rim(physics, height), known = new Set<CarvingName>(), [x0, , z0] = rim.way[0], near: Visitor = { ...far, x: x0 - 20, z: z0 - 20 }, run = (seconds: number, v: Visitor, left: number, night = 0) => { for (let t = 0; t < seconds; t += DT) rim.update(DT, v, { left, night, known }); };
  let came = 0, landed = 0, steps = 0, lamps = 0, lifted = 0, jump = 0;
  rim.onComes = () => came++; rim.onLands = (_, i) => { if (i === landed) landed++; }; rim.onStep = () => steps++; rim.onLamp = () => lamps++; rim.onLift = () => lifted++;
  run(30, near, 1);
  check(rim.state === 'asleep' && rim.shine.every((v) => v === 0), 'as long as one picture is missing, the stones of the way hover where they are');
  run(30, { ...near, x: x0 - 90 }, 0);
  check(rim.state === 'asleep' && Math.max(...rim.shine) > 0.2, 'then a slow light runs through them, and they wait for somebody');
  let last = rim.steps.map((_, i) => rim.off(i));
  for (let t = 0; t < 30; t += DT) { rim.update(DT, near, { left: 0, night: 0, known }); const now = rim.steps.map((_, i) => rim.off(i)); jump = Math.max(jump, ...now.map((p, i) => Math.hypot(p[0] - last[i][0], p[1] - last[i][1], p[2] - last[i][2]))); last = now; }
  check(rim.state === 'there' && came === 1 && landed === rim.steps.length && lifted === 0, `they come down one after another, and all ${landed} arrive`);
  check(jump / DT < 14, `none of them jumps (${(jump / DT).toFixed(1)} m/s at most)`);
  const s = rim.steps[20], up: Visitor = { ...far, x: s.x, y: s.y, z: s.z, level: 'aloft' };
  check(rim.holds(up) && !rim.holds({ ...up, y: height(s.x, s.z) }), 'somebody up there is not on the land any more, and somebody below is');
  run(1, up, 0);
  check(steps === 1 && rim.shine[20] === 1 && rim.shine[24] === 0, 'a stone lights up below a foot');
  for (const n of STORY.slice(0, 6)) known.add(n);
  run(5, near, 0, 1);
  check(rim.light.filter((v) => v > 0.5).length === 6 && rim.light[6] === 0, 'at night one lamp burns for each picture that somebody has seen');
  known.add('farewell'); rim.feast(); run(8, near, 0, 0);
  check(lamps === 7 && rim.light.every((v) => v > 0.9), 'after the last one all seven light up');
  rim.close();
  check(rim.state === 'asleep' && !rim.holds(up), 'and everything can be forgotten');
  rim.open();
  check(rim.state === 'there' && rim.holds(up), 'or be there from the beginning');
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
