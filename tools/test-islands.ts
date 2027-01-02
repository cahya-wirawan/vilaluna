// Checks the floating rocks against the land and against each other: node tools/test-islands.ts
//  1. Nothing hangs low over a place where people walk, and nothing touches the land by accident.
//  2. Rocks keep apart, root bridges are joined at both ends, trees stand on their crowns.
//  3. Hovering stones have room to rise and sink. The water aloft falls clear and lands in a pool.
//  4. The sky rays of the heath never meet a rock.
//  5. The garden: its bridge grows out of the land and into the rock, the way up is whole and free, plants stand on the
//     floor, and the spring is held by its banks.
import { readFile } from 'node:fs/promises';
import { NodeIO, type Document } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { CONFIG } from '../src/config.ts';
import { alongArch, onArch } from '../src/world/archPlan.ts';
import type { ForestPlan } from '../src/world/forestPlan.ts';
import type { GardenPlan } from '../src/world/garden.ts';
import type { IslandPlan } from '../src/world/islands.ts';
import { inFen, roaming, valeDistance, watercourse } from '../src/world/terrainShape.ts';
import type { FallRow } from '../src/world/water.ts';
import { ENDS, LENGTH, POOL, ROCK, RUNNEL, along, downstream, waterLevel } from './gardenShape.ts';
import { GroundMap } from './groundMap.ts';

const ASSETS = new URL('../public/assets/', import.meta.url).pathname, I = CONFIG.world.islands;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const X0 = -116, Z0 = -216, C = 0.5, [land, shapes, foliage, text, water, trees] = await Promise.all([
  GroundMap.read(ASSETS + 'terrain.glb', X0, Z0, 616, 600, C), io.read(ASSETS + 'islands.glb'), io.read(ASSETS + 'islandLeaves.glb'), readFile(ASSETS + 'islands.json', 'utf8'), readFile(ASSETS + 'water.json', 'utf8'), readFile(ASSETS + 'forest.json', 'utf8'),
]);
const plan = JSON.parse(text) as IslandPlan & { falls: FallRow[]; garden: GardenPlan }, { falls } = JSON.parse(water) as { falls: FallRow[] };
const forest = JSON.parse(trees) as ForestPlan;
type Cloud = Float32Array;
const points = (doc: Document, name: string): Cloud => {
  const node = doc.getRoot().listNodes().find((n) => n.getName() === name);
  if (!node) return new Float32Array();
  const pos = node.getMesh()!.listPrimitives()[0].getAttribute('POSITION')!, m = node.getWorldMatrix(), out = new Float32Array(pos.getCount() * 3), e = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, e); for (let r = 0; r < 3; r++) out[i * 3 + r] = m[r] * e[0] + m[4 + r] * e[1] + m[8 + r] * e[2] + m[12 + r]; }
  return out;
};
const triangles = (name: string): number => (shapes.getRoot().listNodes().find((n) => n.getName() === name)?.getMesh()!.listPrimitives()[0].getIndices()!.getCount() ?? 0) / 3;
const inMap = (x: number, z: number) => x > X0 + 1 && x < X0 + 616 * C - 1 && z > Z0 + 1 && z < Z0 + 600 * C - 1;
const ground = (x: number, z: number): number => (inMap(x, z) ? land.sample(land.y, x, z) : -99);
const nearest = (c: Cloud, x: number, y: number, z: number): number => { let best = 1e9; for (let i = 0; i < c.length; i += 3) best = Math.min(best, (c[i] - x) ** 2 + (c[i + 1] - y) ** 2 + (c[i + 2] - z) ** 2); return Math.sqrt(best); };

let passed = 0, failed = 0;
const check = (what: string, ok: boolean, detail: string): void => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${detail}`); if (ok) passed++; else failed++; };

const count = I.rocks.length, all = plan.items.map((item, i) => ({ ...item, i, bridge: i >= count, fine: points(shapes, `island_${i}_lod0`), body: points(shapes, `island_${i}_lod1`), leaves: points(foliage, `leaves_${i}_near`) }));
const walkway = all[count + I.bridges.length], foot = I.garden.bridge;
const near = all.filter((a) => a.bridge || !I.rocks[a.i].distant), rocks = all.filter((a) => !a.bridge), arch = all.find((a) => a.name === 'arch')!, bridges = all.filter((a) => a.bridge && a !== walkway && a !== arch);
/** The arch stands in the lake with both feet, so a part of it is below everything. */
const onFeet = (x: number, z: number): boolean => { const t = alongArch(x, z); return t < 0.13 || t > 0.89; };

// 1. Room to walk below, and no accidental contact.
{
  let least = 1e9, where = ''; // the pillars of the fen are too steep to climb, so roots may rest on them
  for (const a of near) if (a !== walkway) for (const cloud of [a.fine, a.leaves]) for (let i = 0; i < cloud.length; i += 3) {
    const [x, y, z] = cloud.subarray(i, i + 3);
    if (inMap(x, z) && roaming(x, z) > -1.5 && !(a === arch && onFeet(x, z))) { const floor = ground(x, z), room = y - floor; if (room < least && !(inFen(x, z) && floor > -7)) { least = room; where = `${a.name} at ${x.toFixed(0)}, ${z.toFixed(0)}`; } }
  }
  check('room below the rocks', least > 7, `least ${least.toFixed(1)} m, ${where}`);
  let gap = 1e9; where = '';
  for (const a of near) if (!a.bridge) for (let i = 0; i < a.body.length; i += 3) { const [x, y, z] = a.body.subarray(i, i + 3), room = y - ground(x, z); if (room < gap) { gap = room; where = a.name; } }
  check('rocks clear of the land', gap > 3, `closest ${gap.toFixed(1)} m, ${where}`);
}

// Trees of the land below. What they reach is taken as a cylinder. Roots may lie on the ground beside a trunk.
{
  let least = 1e9, where = '';
  for (const p of forest.plants) {
    const kind = forest.kinds[p[9]];
    if (!kind.trunk) continue;
    const top = p[1] + kind.height * p[4] * p[5], r = kind.radius * p[4];
    for (const a of near) if (Math.hypot(a.x - p[0], a.z - p[2]) < a.radius + r) for (const cloud of [a.fine, a.leaves]) for (let i = 0; i < cloud.length; i += 3) if (cloud[i + 1] > p[1] + 2.5 && !(a === arch && onFeet(cloud[i], cloud[i + 2])) && Math.hypot(cloud[i] - p[0], cloud[i + 2] - p[2]) < r) { const room = cloud[i + 1] - top; if (room < least) { least = room; where = `${a.name} above a ${kind.name} at ${p[0].toFixed(0)}, ${p[2].toFixed(0)}`; } }
  }
  check('clear of the trees below', least > 0.5, `least ${least.toFixed(1)} m, ${where}`);
}

// 2. Rocks, roots and trees.
{
  let gap = 1e9, pair = '';
  for (const a of rocks) for (const b of rocks) if (a.i < b.i && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < a.radius + b.radius + 5) for (let i = 0; i < a.body.length; i += 3) { const d = nearest(b.body, a.body[i], a.body[i + 1], a.body[i + 2]); if (d < gap) { gap = d; pair = `${a.name} and ${b.name}`; } }
  check('rocks keep apart', gap > 3, gap > 1e8 ? 'none come close' : `${gap.toFixed(1)} m between ${pair}`);
  I.bridges.forEach((b, i) => {
    const line = bridges[i].body, touches = (name: string) => { const r = rocks.find((q) => q.name === name)!; let best = 1e9; for (let k = 0; k < line.length; k += 9) best = Math.min(best, nearest(r.body, line[k], line[k + 1], line[k + 2])); return best; };
    const from = touches(b.from);
    if (typeof b.to === 'string') { const to = touches(b.to); check(`roots ${b.from} to ${b.to}`, from < 1.2 && to < 1.2, `${from.toFixed(2)} m and ${to.toFixed(2)} m from the stone`); return; }
    let inside = 0;
    for (let k = 0; k < line.length; k += 3) if (line[k + 1] < ground(line[k], line[k + 2]) - 0.5 && Math.hypot(line[k] - b.to.x, line[k + 2] - b.to.z) < 6) inside++;
    check(`roots ${b.from} to a pillar`, from < 1.2 && inside > 20, `${from.toFixed(2)} m from the stone, ${inside} points inside the pillar`);
  });
  for (const t of plan.trees) {
    const own = onArch({ x: t[0], y: t[1] + 0.5, z: t[2] }) ? arch : rocks.reduce((a, b) => (Math.hypot(a.x - t[0], a.z - t[2]) < Math.hypot(b.x - t[0], b.z - t[2]) ? a : b)), d = nearest(own.fine, t[0], t[1], t[2]);
    let above = 0;
    for (let i = 0; i < own.fine.length; i += 3) if (Math.hypot(own.fine[i] - t[0], own.fine[i + 2] - t[2]) < 0.8 && own.fine[i + 1] > t[1] + 1.8) above++;
    check(`tree on ${own.name}`, d < 1.6 && !above, `${d.toFixed(2)} m from the crown, ${above} points above its foot`);
  }
}

// 3. Stones and falling water.
{
  let stone = 1e9, low = 1e9, pair = 1e9;
  for (const [n, [x, y, z, size, , , , bob]] of plan.stones.entries()) {
    const reach = size * 1.05 + bob * 1.5;
    for (const a of near) if (Math.hypot(a.x - x, a.y - y, a.z - z) < a.radius + reach + 3) stone = Math.min(stone, nearest(a.body, x, y - size * 0.5, z) - reach);
    low = Math.min(low, y - size * 2 - bob * 1.5 - ground(x, z));
    for (const [m, o] of plan.stones.entries()) if (m > n) pair = Math.min(pair, Math.hypot(o[0] - x, o[1] - y, o[2] - z) - reach - o[3] * 1.05 - o[7] * 1.5);
  }
  check('stones have room', stone > 0.05 && low > 3 && pair > 0, `${plan.stones.length} stones, ${stone.toFixed(2)} m to a rock, ${low.toFixed(1)} m to the land, ${pair.toFixed(2)} m to each other`);
  for (const f of plan.falls) {
    const g = CONFIG.water.fall.gravity, surface = watercourse().surface(f.footX, f.footZ);
    if (surface === null && valeDistance(f.footX, f.footZ) > 4) check('the fall ends in the clouds', f.end < CONFIG.world.vale.clouds + 1 && f.end > CONFIG.world.vale.clouds - 12, `${(f.end - CONFIG.world.vale.clouds).toFixed(1)} m from their top`);
    else check('the fall lands in water', surface !== null && Math.abs(surface.y - f.end) < 0.1 && ground(f.footX, f.footZ) < f.end - 0.1, `${(f.end - ground(f.footX, f.footZ)).toFixed(2)} m deep at ${f.footX.toFixed(1)}, ${f.footZ.toFixed(1)}`);
    let clear = 1e9;
    for (let y = f.y - 3; y > f.end + 0.5; y -= 0.5) { const out = f.speed * Math.sqrt((2 * (f.y - y)) / g), x = f.x + f.dx * out, z = f.z + f.dz * out; clear = Math.min(clear, y - ground(x, z)); for (const a of near) if (Math.hypot(a.x - x, a.y - y, a.z - z) < a.radius + 3) clear = Math.min(clear, nearest(a.body, x, y, z)); }
    check('the fall is free', clear > 0.4, `${clear.toFixed(2)} m of room`);
    check('water.json has the same fall', falls.some((q) => q.aloft && q.x === f.x && q.y === f.y && q.z === f.z), 'run bake:water after bake:islands if not');
  }
}

// 4. Sky rays.
{
  const { home, beyond, height } = CONFIG.wildlife.rays, top = land.sample(land.y, home.x, home.z) + height[1] + 3;
  let least = 1e9, who = '';
  for (const a of [...near.map((n) => ({ name: n.name, cloud: n.body })), { name: 'a stone', cloud: new Float32Array(plan.stones.flatMap((s) => [s[0], s[1], s[2]])) }]) for (let i = 0; i < a.cloud.length; i += 3) {
    if (a.cloud[i + 1] > top) continue;
    const dx = a.cloud[i] - home.x, dz = a.cloud[i + 2] - home.z, t = Math.min(beyond.metres, Math.max(0, dx * beyond.x + dz * beyond.z)), d = Math.hypot(dx - beyond.x * t, dz - beyond.z * t) - home.radius;
    if (d < least) { least = d; who = a.name; }
  }
  check('sky rays have the air to themselves', least > 6, `${least.toFixed(1)} m from their home to ${who}`);
}

// 5. The garden and the way up.
{
  const g = plan.garden, size = Math.sqrt(g.heights.length), rock = rocks.find((a) => a.name === ROCK.name)!;
  const sample = (list: number[], x: number, z: number): number => { const u = Math.min(size - 1.001, Math.max(0, (x - g.x + g.half) / g.cell)), v = Math.min(size - 1.001, Math.max(0, (z - g.z + g.half) / g.cell)), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, at = (p: number, q: number) => list[(k + q) * size + i + p]; return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b; };
  // Every part of the bridge that comes near the land does so at the foot. Further on, people can walk below it.
  let reach = 0, low = 1e9;
  for (const cloud of [walkway.fine, walkway.leaves]) for (let i = 0; i < cloud.length; i += 3) { const [x, y, z] = cloud.subarray(i, i + 3), room = y - ground(x, z), off = along(x, z) * LENGTH; if (room < 2.3) reach = Math.max(reach, off); if (off > 12 && roaming(x, z) > -1.5) low = Math.min(low, room); }
  check('room below the root bridge', reach < 12 && low > 2.3, `it leaves the land within ${reach.toFixed(1)} m, then at least ${low.toFixed(1)} m`);
  const start = g.path[0], buried = [...Array(walkway.fine.length / 3).keys()].filter((i) => walkway.fine[i * 3 + 1] < ground(walkway.fine[i * 3], walkway.fine[i * 3 + 2]) - 0.1).length;
  check('it grows out of the land', Math.abs(start[1] - ground(start[0], start[2])) < 0.25 && Math.hypot(start[0] - foot.x, start[2] - foot.z) < 0.5 && buried > 20, `path ${(start[1] - ground(start[0], start[2])).toFixed(2)} m above the ground at its foot, ${buried} points below ground`);
  const end = g.path[g.path.length - 1], sill = sample(g.heights, end[0], end[2]) - end[1];
  check('it grows into the garden', Math.abs(sill) < 0.3 && Math.abs(Math.hypot(end[0] - g.x, end[2] - g.z) - ENDS) < 0.6 && nearest(rock.fine, end[0], end[1], end[2]) < 1, `floor ${sill.toFixed(2)} m above the end of the path`);
  // The path is where the roots are, and nothing hangs into it.
  let off = 0, blocked = 0, steep = 0;
  for (const [i, [x, y, z, sx, sz]] of g.path.entries()) {
    const l = Math.hypot(sx, sz);
    if (i) { const q = g.path[i - 1]; steep = Math.max(steep, Math.abs(y - q[1]) / Math.hypot(x - q[0], z - q[2])); }
    if (i > 1 && i < g.path.length - 6) off = Math.max(off, nearest(walkway.fine, x, y, z));
    for (const cloud of [walkway.fine, walkway.leaves, rock.fine, rock.leaves]) for (let k = 0; k < cloud.length; k += 3) { const dx = cloud[k] - x, dz = cloud[k + 2] - z, v = cloud[k + 1] - y; if (v > 0.35 && v < 2 && Math.abs((dx * sz - dz * sx) / l) < 0.3 && Math.abs((dx * sx + dz * sz) / l) < g.width / 2 - 0.3) blocked++; }
  }
  check('the path is whole', off < 0.75 && steep < 0.5 && g.path.length > 20, `${g.path.length} steps, roots within ${off.toFixed(2)} m, slope at most ${steep.toFixed(2)}`);
  check('the path is free', !blocked, `${blocked} points in the way`);
  // The floor that people stand on is the one they see.
  let worst = 0, sum = 0, n = 0;
  for (let i = 0; i < rock.fine.length; i += 3) { const [x, y, z] = rock.fine.subarray(i, i + 3); if (Math.hypot(x - g.x, z - g.z) > 5.5 || y < g.level - 0.9 || y > g.level + 1.2) continue; const d = Math.abs(y - sample(g.heights, x, z)); worst = Math.max(worst, d); sum += d; n++; }
  check('floor and stone agree', n > 60 && worst < 0.2, `${n} points, ${((sum / n) * 100).toFixed(1)} cm apart on average, at most ${(worst * 100).toFixed(0)} cm`);
  let lift = 0, astray = 0, close = 1e9;
  for (const p of g.plants) { lift = Math.max(lift, Math.abs(p[1] - sample(g.heights, p[0], p[2]))); if (Math.hypot(p[0] - g.x, p[2] - g.z) > g.radius) astray++; if (p[9].startsWith('tree')) for (const [x, , z] of g.path) close = Math.min(close, Math.hypot(p[0] - x, p[2] - z)); }
  check('plants stand on the floor', lift < 0.3 && !astray && close > 1.5, `${g.plants.length} plants, at most ${(lift * 100).toFixed(0)} cm off, trunks ${close.toFixed(1)} m from the path`);
  // Water: held by a bank all around, except where it leaves.
  let leak = 1e9, deep = 0;
  for (let a = 0; a < 6.283; a += 0.05) { let bank = -9; for (let r = 0.2; r < 2.9; r += 0.05) { const x = POOL.x + Math.cos(a) * r, z = POOL.z + Math.sin(a) * r, d = downstream(x, z), rise = sample(g.heights, x, z) - POOL.level; deep = Math.max(deep, -rise); if (d.along > 0.5 && Math.abs(d.aside) < RUNNEL * 1.7) { bank = 9; break; } bank = Math.max(bank, rise); } leak = Math.min(leak, bank); }
  const f = plan.falls.find((q) => Math.hypot(q.x - g.x, q.z - g.z) < g.half)!;
  check('the spring is held', leak > 0 && deep > 0.25, `banks at least ${(leak * 100).toFixed(0)} cm above the water, ${deep.toFixed(2)} m deep`);
  check('it feeds the fall', Math.abs(waterLevel(f.x, f.z) - f.y) < 0.12, `water ${waterLevel(f.x, f.z).toFixed(2)} m, fall from ${f.y.toFixed(2)} m`);
}

// 6. Every level is simpler than the one before.
{
  const wrong = all.filter((a) => { const n = [0, 1, 2].map((l) => triangles(`island_${a.i}_lod${l}`)); return n[2] >= n[1] || (n[0] > 0 && n[1] >= n[0]) || (!n[0] && !I.rocks[a.i]?.distant); });
  check('levels of detail', !wrong.length, wrong.length ? wrong.map((a) => a.name).join(', ') : `${all.length} shapes`);
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
