// The ledge high on the canyon wall and the way up to it, without a browser: node tools/test-rim.ts
import { CONFIG } from '../src/config.ts';
import { carvedSpots } from '../src/world/carvedStones.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { Rim } from '../src/world/rim.ts';
import { addRimStone } from '../src/world/rimStone.ts';
import { Skin } from '../src/world/lampShape.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { addRimWay, onRim, onRimWay, RIM_AROUND, RIM_TOP, rimAt, rimHeight, rimLamps, rimPlants, rimShape, rimShare, rimSteps, rimWay, stepUnder } from '../src/world/rimPlan.ts';
import { waysOfTheGreatRay } from '../src/wildlife/greatRay.ts';
import type { Bearing } from '../src/wildlife/skyway.ts';
import { roaming } from '../src/world/terrainShape.ts';
import { garden, land, physics, plan, rocks } from './testWorld.ts';

const R = CONFIG.rim, P = CONFIG.player, DT = 1 / 60, ground = (x: number, z: number) => land.height(x, z);
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const way = rimWay(ground), steps = rimSteps(ground), stone = carvedSpots(ground).find((s) => s.name === 'farewell')!, foot = way[0], end = way.at(-1)!;

// ---------------------------------------------------------------- the ledge

{
  const { position, index } = rimShape(), at = (i: number) => position.slice(i * 3, i * 3 + 3);
  let down = 0, top = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [at(index[i]), at(index[i + 1]), at(index[i + 2])], y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), mid = { x: (a[0] + b[0] + c[0]) / 3, z: (a[2] + b[2] + c[2]) / 3 };
    if (i < (RIM_AROUND * (RIM_TOP * 2 - 1)) * 3 && rimShare(mid.x, mid.z) < 0.97) { top++; if (y <= 0) down++; }
  }
  check(position.every(Number.isFinite) && top > 500 && down === 0, `the ledge is whole: ${index.length / 3} triangles, and its ground looks up`);
  let off = 0, buried = 0, n = 0;
  for (let i = 0; i < 400; i++) {
    const p = rimAt(i * 2.399, Math.sqrt((i + 0.5) / 400) * 0.9), y = physics.groundHeight(p.x, p.z, R.level + 2.5) ?? -99, mine = rimHeight(p.x, p.z);
    if (Math.hypot(p.x - stone.x, p.z - stone.z) < 2.6 || p.z > stone.z) continue;
    n++; off = Math.max(off, Math.abs(ground(p.x, p.z) - mine));
    if (Math.abs(y - mine) > 0.08) buried++;
  }
  check(off < 0.08, `the map of the land knows its ground (${(off * 100).toFixed(1)} cm off at most)`);
  check(buried === 0, `and nothing of the old rock comes through it (${buried} of ${n} places)`);
  const high = Math.max(...way.filter((p) => rimShare(p[0], p[2]) > 1.05).map((p) => ground(p[0], p[2])));
  check(high < 36, 'the land beside it is as it was');
}

// ---------------------------------------------------------------- the way

const slope = Math.max(...way.slice(1).map((p, i) => (Math.atan2(p[1] - way[i][1], Math.hypot(p[0] - way[i][0], p[2] - way[i][2])) * 180) / Math.PI));
check(slope < P.maxSlopeDeg - 12, `${steps.length} stones lead ${(end[1] - foot[1]).toFixed(1)} m up, over ${(way.length * 0.25).toFixed(0)} m, at ${slope.toFixed(0)}° at most`);
check(roaming(foot[0], foot[2]) > 4, `the first one lies where people walk (${roaming(foot[0], foot[2]).toFixed(1)} m inside)`);
{
  let gap = 0, off = 0;
  steps.forEach((s, i) => {
    const under = way.reduce((m, p) => (Math.hypot(p[0] - s.x, p[2] - s.z) < Math.hypot(m[0] - s.x, m[2] - s.z) ? p : m));
    off = Math.max(off, Math.abs(s.y - under[1]));
    if (i) { const b = steps[i - 1]; gap = Math.max(gap, Math.hypot(s.x - b.x, s.z - b.z) - s.long - b.long); }
  });
  check(off < 0.25, `feet and stones are at the same height (${(off * 100).toFixed(0)} cm off at most)`);
  check(gap < 0.12, `and no gap between them is wide (${(gap * 100).toFixed(0)} cm)`);
  const all = obstaclesOf(plan, rocks), tight = Math.min(...way.flatMap((p) => all.filter((o) => o.top === undefined ? p[1] < ground(o.x, o.z) + 6 : p[1] < o.top + 0.3).map((o) => Math.hypot(o.x - p[0], o.z - p[2]) - o.r)));
  check(tight > R.width / 2 + 0.3, `no trunk or boulder stands in it (${tight.toFixed(1)} m)`);
  const crowns = plan.plants.filter((p) => plan.kinds[p[9]].trunk > 0).map((p) => ({ x: p[0], z: p[2], top: p[1] + plan.kinds[p[9]].height * p[4], r: 2.6 * p[4] })), hidden = way.filter((w) => crowns.some((c) => Math.hypot(c.x - w[0], c.z - w[2]) < c.r && w[1] < c.top && w[1] + 2 > c.top - 3));
  console.log(`      ${hidden.length} of ${way.length} points of the way lead through the leaves of a tree`);
}

const body = new CharacterBody(physics);
/** Walks along points, and says how far it came. */
const follow = (points: number[][], limit = 60): { left: number; lowest: number; seconds: number } => {
  let i = 0, t = 0, lowest = Infinity;
  for (; t < limit && i < points.length; t += DT) {
    const [x, , z] = points[i], dx = x - body.position.x, dz = z - body.position.z, d = Math.hypot(dx, dz);
    if (d < 0.35) { i++; continue; }
    body.move((dx / d) * P.walkSpeed, (dz / d) * P.walkSpeed, DT);
    const near = way.reduce((m, p) => (Math.hypot(p[0] - body.position.x, p[2] - body.position.z) < Math.hypot(m[0] - body.position.x, m[2] - body.position.z) ? p : m));
    lowest = Math.min(lowest, body.position.y - near[1]);
  }
  return { left: points.length - i, lowest, seconds: t };
};
const line = way.filter((_, i) => i % 4 === 0), back = [...line].reverse(), start = [foot[0] + (foot[0] - way[8][0]), foot[2] + (foot[2] - way[8][2])];

body.teleport(start[0], start[1]);
follow(line, 40);
check(!onRim(body.position) && body.position.y < ground(body.position.x, body.position.z) + 1, 'before the stones have come nobody gets up there');
/** How far people get who cross below the way, for some places along it. */
const crossings = (): number[] => way.flatMap(([x, y, z, sx, sz], i) => {
  if (i < 40 || i % 10 || roaming(x + sx * 2.5, z + sz * 2.5) < 1 || roaming(x - sx * 2.5, z - sz * 2.5) < 1) return [];
  body.carry(x + sx * 2.5, (physics.groundHeight(x + sx * 2.5, z + sz * 2.5, y - 1) ?? 0) + 0.05, z + sz * 2.5);
  for (let t = 0; t < 4; t += DT) body.move(-sx * P.walkSpeed, -sz * P.walkSpeed, DT);
  return [(body.position.x - x) * sx + (body.position.z - z) * sz];
});
const without = crossings(), solids = addRimWay(physics, way, ground);
body.teleport(start[0], start[1]);
{
  const up = follow(line);
  check(up.left === 0 && up.lowest > -0.3 && onRim(body.position), `one can walk up in ${up.seconds.toFixed(0)} s`);
  const down = follow([...back, [start[0], 0, start[1]]]);
  check(down.left === 0 && down.lowest > -0.3 && body.position.y < foot[1] + 0.8, `and down again in ${down.seconds.toFixed(0)} s`);
}
{
  let fell = 0, tries = 0, stuck = 0;
  for (let i = 8; i < way.length - 12; i += 8) for (const side of [-1, 1]) for (const along of [-0.6, 0, 0.6]) {
    const [x, y, z, sx, sz] = way[i], l = Math.hypot(1, along);
    body.carry(x, y + 0.05, z);
    for (let t = 0; t < 3; t += DT) { const vx = (sx * side + sz * along) / l, vz = (sz * side - sx * along) / l; body.move(vx * P.walkSpeed * 1.6, vz * P.walkSpeed * 1.6, DT); }
    tries++;
    if (!onRimWay(way, body.position) && !onRim(body.position) && y > ground(x, z) + 2.6) fell++;
    const from = { ...body.position };
    // Whoever has pressed against the edge can walk on.
    const goal = way.reduce((m, p) => (Math.hypot(p[0] - from.x, p[2] - from.z) < Math.hypot(m[0] - from.x, m[2] - from.z) ? p : m));
    if (y > ground(x, z) + 2.6) { follow([goal, ...way.slice(way.indexOf(goal)).filter((_, k) => k % 4 === 3)], 50); if (!onRim(body.position)) stuck++; }
  }
  check(fell === 0, `nobody falls from it (${tries} tries)`);
  check(stuck === 0, `nor gets stuck at its edge (${stuck})`);
}
{
  let fell = 0, stuck = 0;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    body.carry(R.x, R.level + 0.2, R.z - 2);
    for (let t = 0; t < 7; t += DT) body.move(Math.cos(a) * P.walkSpeed * 1.6, Math.sin(a) * P.walkSpeed * 1.6, DT);
    if (!onRim(body.position) && !onRimWay(way, body.position)) fell++;
    // Whoever stands behind the stone goes around it.
    const { x, z } = body.position, aside = z > stone.z ? [[stone.x + (x < stone.x ? -3.2 : 3.2), 0, stone.z]] : [];
    if (onRim(body.position)) { follow([...aside, [R.x, 0, R.z - 3]], 14); if (Math.hypot(body.position.x - R.x, body.position.z - R.z + 3) > 1) stuck++; }
  }
  check(fell === 0 && stuck === 0, `nobody falls from the ledge or gets stuck there (${fell}, ${stuck} of 48 directions)`);
}
{
  const now = crossings();
  check(now.length > 7 && now.every((v, i) => Math.abs(v - without[i]) < 0.1), `below it people walk as before (${now.length} places)`);
}
check(steps.every((s, i) => stepUnder(steps, { ...s, y: s.y + 0.05 }) === i) && stepUnder(steps, { x: foot[0] + 9, y: foot[1], z: foot[2] }) === -1, 'each stone notices who stands on it');
physics.remove(solids);
check((physics.groundHeight(way[80][0], way[80][2], 80, true) ?? 99) < ground(way[80][0], way[80][2]) + 1, 'and it can be taken away again');

// ---------------------------------------------------------------- before that, and what is up there

{
  const air = steps.map((s) => ({ x: s.x + s.aside, y: s.y + s.up, z: s.z + s.out })), low = Math.min(...air.filter((p) => rimShare(p.x, p.z) > 1.05).map((p) => p.y - 1 - (physics.groundHeight(p.x, p.z, p.y - 1) ?? -99)));
  check(low > 7, `until then the stones hover above everybody (${low.toFixed(0)} m at least)`);
  const crowns = plan.plants.filter((p) => plan.kinds[p[9]].trunk > 0).map((p) => ({ x: p[0], z: p[2], top: p[1] + plan.kinds[p[9]].height * p[4], r: 3 * p[4] })), branches = Math.min(...air.map((p) => Math.min(...crowns.filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r + 1).map((c) => p.y - 1.9 - c.top))));
  check(branches > 0.3, `and above the trees (${branches === Infinity ? 'none stands below' : `${branches.toFixed(1)} m`})`);
  const apart = Math.min(...air.flatMap((p, i) => air.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z))));
  check(apart > 1.5, `none sticks in another (${apart.toFixed(1)} m from middle to middle at least)`);
  const inRock = air.filter((p) => [[0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, -1, 0]].some(([dx, dy, dz]) => (physics.distance(p, { x: dx, y: dy, z: dz }, 1.3) ?? 9) < 1.3)).length;
  check(inRock === 0, `and none in the canyon wall (${inRock})`);
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length, climbs = mean(air.slice(-8).map((p) => p.y)) - mean(air.slice(0, 8).map((p) => p.y)), strays = Math.max(...steps.map((s) => Math.hypot(s.aside, s.out)));
  check(climbs > 9 && strays < 3.5, `one can guess where they lead: they climb ${climbs.toFixed(0)} m, and none is more than ${strays.toFixed(1)} m beside its place`);
  check(steps.every((s) => Math.hypot(s.x - garden.x, s.z - garden.z) > garden.radius + 8), 'and far from the garden in the sky');
}
{
  const skin = new Skin(), from: number[] = [];
  steps.forEach((s, i) => { from.push(skin.position.length / 3); addRimStone(skin, s, i, i > 4); });
  const { position, normal, sign, index } = skin;
  let inward = 0, moss = 0, buried = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => position.slice(index[t + k] * 3, index[t + k] * 3 + 3)), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], o = index[t] * 3;
    if (n[0] * normal[o] + n[1] * normal[o + 1] + n[2] * normal[o + 2] < -1e-6) inward++;
  }
  for (let v = 0; v < sign.length / 4; v++) if (sign[v * 4 + 3] === -1) {
    moss++;
    const i = sign[v * 4 + 2], [x, y, z] = position.slice(v * 3, v * 3 + 3);
    for (const s of steps.slice(Math.max(0, i - 3), i)) { const dx = x - s.x, dz = z - s.z, c = Math.cos(s.yaw), n = Math.sin(s.yaw); if (y < s.y && y > s.y - s.thick && Math.abs(dx * c - dz * n) < s.wide * 0.8 && Math.abs(dx * n + dz * c) < s.long * 0.6) buried++; }
  }
  check(position.every(Number.isFinite) && normal.every(Number.isFinite) && inward === 0 && index.length / 3 < 16000, `the stones are whole: ${index.length / 3} triangles and ${position.length / 3} corners`);
  check(moss > 1000 && buried < moss * 0.02, `moss hangs beside the stones, not in the next one (${buried} of ${moss} points)`);
}
{
  // Somebody sails through the middle of them, along the way and across it.
  let least = Infinity, jump = 0;
  for (const speed of [CONFIG.glide.speed, CONFIG.glide.quick]) for (const s of [6, 15, 24, 33, 42].map((i) => steps[i])) for (const [vx, vz] of [[1, 0], [-1, 0], [0, 1], [0.7, -0.7]]) {
    const rim = new Rim(physics, ground), seen = { x: s.x + s.aside - vx * 14, y: s.y + s.up - 1, z: s.z + s.out - vz * 14, eye: 0, yaw: 0, speed, calm: 0, alarm: 0, sitting: false, level: 'aloft', flies: true } as Visitor;
    let last = rim.steps.map((_, i) => rim.off(i));
    for (let t = 0; t < 28 / speed; t += DT) {
      seen.x += vx * speed * DT; seen.z += vz * speed * DT;
      rim.update(DT, seen, { left: 6, night: 0, known: new Set() });
      const now = rim.steps.map((_, i) => rim.off(i));
      now.forEach((o, i) => { const q = rim.steps[i]; least = Math.min(least, Math.hypot(q.x + o[0] - seen.x, q.y + o[1] - seen.y - 1, q.z + o[2] - seen.z)); jump = Math.max(jump, Math.hypot(o[0] - last[i][0], o[1] - last[i][1], o[2] - last[i][2]) / DT); });
      last = now;
    }
  }
  check(least > 1.7 && jump < 9, `nobody who flies runs into one: they drift aside (${least.toFixed(1)} m at least, at ${jump.toFixed(1)} m/s at most)`);
}
{
  const spots = [...rimPlants().map((p) => ({ x: p[0] as number, y: p[1] as number, z: p[2] as number })), ...rimLamps()], near = (p: { x: number; z: number }) => Math.min(...way.filter((w) => rimShare(w[0], w[2]) < 1.1).map((w) => Math.hypot(w[0] - p.x, w[2] - p.z)));
  check(spots.every((p) => Math.abs(p.y - rimHeight(p.x, p.z)) < 0.03 && rimShare(p.x, p.z) < 0.93), 'plants and lights stand on its ground');
  check(Math.min(...rimLamps().map(near)) > 1.3, `the lights don't stand in the way (${Math.min(...rimLamps().map(near)).toFixed(1)} m)`);
  const eye = { x: R.x, y: R.level + 1.62, z: R.z - 4.5 }, sees = (x: number, y: number, z: number) => { const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z), hit = physics.distance(eye, { x: (x - eye.x) / d, y: (y - eye.y) / d, z: (z - eye.z) / d }, d); return hit === null || hit > d - 6; };
  const { heroTree, fen, stones } = CONFIG.world, view: [string, boolean][] = [['the great tree', sees(heroTree.x, ground(heroTree.x, heroTree.z) + 16, heroTree.z)], ['the garden in the sky', sees(garden.x, garden.level + 2, garden.z)], ['the elder of the fen', sees(fen.elder.x, ground(fen.elder.x, fen.elder.z) + 14, fen.elder.z)], ['the singing stones', sees(stones.x, ground(stones.x, stones.z) + 2.5, stones.z)]];
  check(view.every((v) => v[1]), `from there one sees ${view.filter((v) => v[1]).map((v) => v[0]).join(', ')}${view.some((v) => !v[1]) ? `, but not ${view.filter((v) => !v[1]).map((v) => v[0]).join(', ')}` : ''}`);
}
{
  // Those who ride on the great ray come past here. Its wings are wide, and nobody should have to duck.
  const ways = Object.values(waysOfTheGreatRay()), b = {} as Bearing, room = CONFIG.ride.span / 2 + R.width / 2 + R.asleep.bob;
  let hovering = Infinity, lying = Infinity;
  for (const w of ways) for (let s = 0; s < w.length; s += 0.4) {
    w.at(s, b);
    for (const q of steps) { hovering = Math.min(hovering, Math.hypot(q.x + q.aside - b.x, q.y + q.up - b.y, q.z + q.out - b.z)); lying = Math.min(lying, Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z)); }
  }
  check(hovering - room > 2.5 && lying - room > 2.5, `the great ray has ${(hovering - room).toFixed(1)} m of room to the hovering stones, and ${(lying - room).toFixed(1)} m once they have come down`);
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
