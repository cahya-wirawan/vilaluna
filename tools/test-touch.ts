// Checks what feet and hands do, without a browser: node tools/test-touch.ts
import { readFile } from 'node:fs/promises';
import { CONFIG } from '../src/config.ts';
import { touchField } from '../src/rendering/touchField.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import type { ForestPlan } from '../src/world/forestPlan.ts';
import { unpackMap } from '../src/world/packed.ts';
import { Land } from '../src/world/land.ts';
import type { RockRow } from '../src/world/rocks.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { Shoal } from '../src/wildlife/fish.ts';
import { Herd } from '../src/wildlife/grazers.ts';
import { Paths } from '../src/wildlife/paths.ts';

const ASSETS = new URL('../public/assets/', import.meta.url).pathname, F = CONFIG.floor, N = F.mapSize, CELL = F.wide / N, DT = 1 / 60;
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };

// The floor. Reads the bytes that go to the graphics card.
const bytes = (touchField as unknown as { bytes: Uint8Array }).bytes, wrap = (v: number) => ((Math.floor(v / CELL) % N) + N) % N;
const at = (x: number, z: number) => { const k = (wrap(z) * N + wrap(x)) * 4; return { x: (bytes[k] - 128) / 127, z: (bytes[k + 1] - 128) / 127, fold: bytes[k + 2] / 255, light: bytes[k + 3] / 255 }; };
const run = (seconds: number, x: number, z: number, each: () => void = () => {}) => { for (let t = 0; t < seconds; t += DT) { each(); touchField.update(x, z, DT); } };
touchField.update(0, 0, DT);
run(0.6, 0, 0, () => { touchField.press(0, 0, 0, 0, DT); touchField.fold(0, 0, DT); });
check(at(0.2, 0).x > 0.5 && at(-0.2, 0).x < -0.5 && Math.abs(at(0.2, 0.03).z) < 0.4, 'grass bends away from the foot on both sides');
check(at(0.9, 0).x === 0 && at(0.5, 0).fold > 0.95 && at(1.4, 0).fold === 0, 'plants fold close by, and nothing further off is touched');
run(1.5, 0, 0);
check(at(0.5, 0).fold > 0.9, 'plants stay folded for a while');
run(F.rise + F.foldStay + F.foldOpen, 0, 0);
check(at(0.2, 0).x === 0 && at(0.5, 0).fold === 0, 'grass stands up and plants open again');
touchField.light(0, 0, 0.7, 1);
run(0.1, 0, 0);
for (let x = 0; x < F.wide * 1.5; x += 0.25) run(DT, x, 0);
let left = 0;
for (let i = 0; i < bytes.length; i += 4) left += Math.abs(bytes[i] - 128) + bytes[i + 2] + bytes[i + 3];
check(left === 0, 'walking on, old marks do not come back on the far side of the map');
const t0 = process.cpuUsage();
for (let i = 0; i < 600; i++) { touchField.press(i * 0.03, 0, 2, 0, DT); touchField.fold(i * 0.03, 0, DT); touchField.update(i * 0.03, 0, DT); }
const used = process.cpuUsage(t0), ms = (used.user + used.system) / 600 / 1000;
check(ms < 0.5, `the floor costs ${ms.toFixed(2)} ms per frame while walking`);

// Hands on animals.
const land = new Land(await unpackMap(new Uint8Array(await readFile(ASSETS + 'field.bin')).buffer, CONFIG.forest.fieldSize)), plan = JSON.parse(await readFile(ASSETS + 'forest.json', 'utf8')) as ForestPlan, { rocks } = JSON.parse(await readFile(ASSETS + 'rocks.json', 'utf8')) as { rocks: RockRow[] };
const obstacles = obstaclesOf(plan, rocks), herd = new Herd(land, new Paths(land, obstacles)), [bold, shy] = herd.all;
const visitor: Visitor = { x: 0, y: 0, z: 0, eye: 1.6, yaw: 0, speed: 0, calm: 0.6, alarm: 0, sitting: false, level: 'land' };
const beside = () => { visitor.x = bold.x - Math.sin(bold.walker.yaw) * 3.4; visitor.z = bold.z - Math.cos(bold.walker.yaw) * 3.4; visitor.y = land.height(visitor.x, visitor.z); };
beside();
for (let t = 0; t < 5; t += DT) herd.update(DT, visitor);
beside();
const gap = () => Math.hypot(bold.pose.at[8].x - visitor.x, bold.pose.at[8].z - visitor.z);
for (let t = 0; t < 2; t += DT) herd.update(DT, visitor);
const before = gap();
let answered = false, sung = 0, closest = 9;
shy.onHum = () => { answered = true; };
check(herd.touch(bold, visitor) && bold.mood === 'lean', 'a grazer welcomes a calm hand');
for (let t = 0; t < 14; t += DT) { herd.update(DT, visitor); sung = Math.max(sung, bold.mood === 'lean' ? bold.voice : 0); closest = Math.min(closest, gap()); }
check(sung > 0.9 && closest < before - 0.2, `it hums and leans in (head ${before.toFixed(2)} m away, then ${closest.toFixed(2)} m)`);
check(answered, 'the other one joins in');
beside(); visitor.calm = 0.1;
check(!herd.touch(bold, visitor), 'it turns away from a hasty hand');

const shoal = new Shoal(land, obstacles), pool = shoal.basins[0], main = shoal.all.filter((f) => f.basin === pool), spot = { x: pool.pool.x + pool.pool.rx * 0.8, z: pool.pool.z };
visitor.calm = 0; visitor.x = pool.pool.x + pool.pool.rx + 1; visitor.z = pool.pool.z;
for (let t = 0; t < 20; t += DT) shoal.update(DT, visitor);
const close = () => main.filter((f) => f.basin === pool && Math.hypot(f.x - spot.x, f.z - spot.z) < 3).length, few = close();
check(shoal.lure(spot.x, spot.z), 'a hand on the pool is noticed');
let many = 0;
for (let t = 0; t < CONFIG.touch.lureSeconds; t += DT) { shoal.update(DT, visitor); many = Math.max(many, close()); }
check(many >= Math.max(4, few + 1), `fish come to look (${few} close by before, up to ${many} after)`);
check(!shoal.lure(60, 60), 'a hand on dry ground is not');
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
