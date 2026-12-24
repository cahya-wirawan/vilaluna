// Watches the ribbon fish for ten minutes, without a browser: node tools/test-fish.ts
import { readFile } from 'node:fs/promises';
import { CONFIG } from '../src/config.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import type { ForestPlan } from '../src/world/forestPlan.ts';
import { unpackMap } from '../src/world/packed.ts';
import { Land } from '../src/world/land.ts';
import type { RockRow } from '../src/world/rocks.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { Shoal } from '../src/wildlife/fish.ts';

const ASSETS = new URL('../public/assets/', import.meta.url).pathname, F = CONFIG.wildlife.fish;
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const land = new Land(await unpackMap(new Uint8Array(await readFile(ASSETS + 'field.bin')).buffer, CONFIG.forest.fieldSize)), plan = JSON.parse(await readFile(ASSETS + 'forest.json', 'utf8')) as ForestPlan, { rocks } = JSON.parse(await readFile(ASSETS + 'rocks.json', 'utf8')) as { rocks: RockRow[] };
const shoal = new Shoal(land, obstaclesOf(plan, rocks)), DT = 1 / 60, POINTS = 13, spine = new Float32Array(POINTS * 4);
const visitor: Visitor = { x: -11, y: 8, z: -15, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' };
const worst = { dry: 9, bed: 9, above: -9, jump: 0, crease: 0, splashOff: 0, outside: 0 }, ways = new Map<string, number>(), nearShore: number[] = [];
let splashes = 0, where = '';
shoal.onSplash = (x, y, z) => { splashes++; const b = shoal.basins.find((b) => Math.abs(b.pool.level - y) < 1e-6 && b.depth(x, z) > 0.1); if (!b) worst.splashOff++; };
const last = shoal.all.map((f) => ({ x: f.x, y: f.y, z: f.z, state: f.state as string, pool: f.basin.pool.name }));
const start = process.cpuUsage(), run = (seconds: number) => {
  for (let t = 0; t < seconds; t += DT) {
    shoal.update(DT, visitor);
    shoal.all.forEach((f, i) => {
      const l = last[i], step = Math.hypot(f.x - l.x, f.y - l.y, f.z - l.z);
      worst.jump = Math.max(worst.jump, step / DT);
      if (f.state === 'swim') {
        worst.dry = Math.min(worst.dry, f.basin.depth(f.x, f.z));
        worst.bed = Math.min(worst.bed, f.y - land.height(f.x, f.z));
        worst.above = Math.max(worst.above, f.y - f.basin.pool.level);
        if (f.basin.room(f.x, f.z) < -0.12) worst.outside += DT;
      }
      if (l.state === 'fly' && f.state === 'dive') { const w = `${l.pool} > ${f.basin.pool.name}`; ways.set(w, (ways.get(w) ?? 0) + 1); }
      Object.assign(l, { x: f.x, y: f.y, z: f.z, state: f.state, pool: f.basin.pool.name });
      f.spine(spine, 0, POINTS);
      for (let k = 1; k + 1 < POINTS; k++) {
        const o = k * 4, ax = spine[o] - spine[o - 4], ay = spine[o + 1] - spine[o - 3], az = spine[o + 2] - spine[o - 2], bx = spine[o + 4] - spine[o], by = spine[o + 5] - spine[o + 1], bz = spine[o + 6] - spine[o + 2];
        const c = (ax * bx + ay * by + az * bz) / (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz));
        if (!Number.isFinite(c)) throw new Error(`fish ${i}: broken spine`);
        const bend = (Math.acos(Math.min(1, c)) * 180) / Math.PI;
        if (bend > worst.crease) { worst.crease = bend; where = `${f.state} in ${f.basin.pool.name}, joint ${k}`; }
      }
    });
  }
};
run(420);
const quiet = splashes;
visitor.calm = 1; visitor.sitting = true;
run(40);
const near = shoal.all.filter((f) => f.basin.pool.name === 'main'), close = near.filter((f) => Math.hypot(f.x - visitor.x, f.z - visitor.z) < 4.5).length;
nearShore.push(close);
run(140);
const used = process.cpuUsage(start), cost = (used.user + used.system) / 1000 / (600 / DT); // processor time, so other programs do not count
check(worst.dry > 0.2 && worst.outside < 6, `fish stay in the water (shallowest ${worst.dry.toFixed(2)} m, ${worst.outside.toFixed(1)} s too close to the shore)`);
check(worst.bed > 0.05 && worst.above < -0.03, `they swim between bed and surface (${worst.bed.toFixed(2)} m above, ${(-worst.above).toFixed(2)} m below)`);
check(worst.jump < 9, `no sudden moves (fastest ${worst.jump.toFixed(1)} m/s, in a leap)`);
check(worst.crease < 100, `bodies bend, but never fold (${worst.crease.toFixed(0)} degrees between two joints, ${where})`);
check(worst.splashOff === 0 && splashes > 40, `${splashes} splashes, all of them in a pool (${quiet} in the first 7 minutes)`);
check(['main > step1', 'step1 > step2', 'step2 > step3', 'main > main', 'upper > upper', 'mirror > mirror', 'lower > lower'].every((w) => ways.has(w)), `leaps: ${[...ways].map(([w, n]) => `${w} ${n}`).join(', ')}`);
check(shoal.basins.every((b) => shoal.all.filter((f) => f.basin === b).length <= (F.most[b.pool.name] ?? 0)), `no pool gets crowded (${shoal.basins.map((b) => shoal.all.filter((f) => f.basin === b).length).join(' ')})`);
check(close >= 3, `${close} of ${near.length} fish in the main pool come to someone who sits still`);
check(cost < 0.25, `${cost.toFixed(3)} ms per frame, spines included`);
process.exit(failed ? 1 : 0);
