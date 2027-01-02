// Headless check with the real collision mesh and the real character controller: node tools/test-walk.ts
//  1. From the spawn point the player can walk to every pool, terrace, the hero clearing, and to the far ends of the Lowfen and the Windmoor.
//  2. Every ramp, and the pass to the Windmoor, works in both directions.
//  3. Nobody gets stuck against a boulder, a trunk or the roots of the hero tree.
//  4. Walking hard against the outer edge, all the way around, never escapes or falls.
//  5. The root bridge leads up to the garden and back down. Nobody can fall from either, or gets stuck below them.
import { CONFIG } from '../src/config.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { boundaryOutline, CLIFFS, inFen, rampHalfLength, rampMask, roaming, terraceEdge } from '../src/world/terrainShape.ts';
import { ROCK_TOPS } from '../src/world/colliders.ts';
import { crownFoot, crownRoot } from '../src/world/crownPlan.ts';
import { garden, physics, plan, rocks, rockTops, stones, trees } from './testWorld.ts';

// Grid path search over slopes, only to plan routes. The controller then has to walk them.
const M = CONFIG.world.map, C = 1, N = M.half * 2, OX = M.x - M.half, OZ = M.z - M.half, at = (i: number, k: number) => k * N + i;
const H = new Float32Array(N * N).fill(-99);
for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) if (roaming(OX + i * C, OZ + k * C) > -1) H[at(i, k)] = physics.groundHeight(OX + i * C, OZ + k * C) ?? -99;
const cellOf = (x: number, z: number) => at(Math.round((x - OX) / C), Math.round((z - OZ) / C));
const blocked = new Uint8Array(N * N);
const block = (x: number, z: number, r: number) => { for (let k = Math.max(0, Math.floor(z - r - OZ)); k <= Math.min(N - 1, z + r - OZ); k++) for (let i = Math.max(0, Math.floor(x - r - OX)); i <= Math.min(N - 1, x + r - OX); i++) if (Math.hypot(OX + i * C - x, OZ + k * C - z) < r) blocked[at(i, k)] = 1; };
for (const r of rocks) if (r[3] > 0.45) block(r[0], r[2], r[3] + 0.7);
for (const t of trees) block(t.x, t.z, t.r + 0.75);
for (const t of crownFoot(crownRoot(plan), 3)) block(t.x, t.z, t.r + 0.6);
for (const t of stones) block(t.x, t.z, t.wide + 0.75);

const route = (from: [number, number], to: [number, number]): [number, number][] | null => {
  const dist = new Float64Array(N * N).fill(1e9), prev = new Int32Array(N * N).fill(-1), start = cellOf(...from);
  // A boulder may sit exactly on the destination, so aim for the nearest free spot.
  let goal = cellOf(...to);
  for (let r = 1; blocked[goal] && r <= 3; r++) for (let q = 0; q < 8 && blocked[goal]; q++) goal = cellOf(to[0] + r * Math.cos(q * 0.785), to[1] + r * Math.sin(q * 0.785));
  // A small binary heap of [distance, cell].
  const heap: [number, number][] = [[0, start]];
  const push = (e: [number, number]) => { let n = heap.push(e) - 1; while (n && heap[(n - 1) >> 1][0] > e[0]) { heap[n] = heap[(n - 1) >> 1]; n = (n - 1) >> 1; } heap[n] = e; };
  const pop = (): [number, number] => {
    const top = heap[0], e = heap.pop()!;
    if (!heap.length) return top;
    let n = 0;
    for (;;) { let c = 2 * n + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[n] = heap[c]; n = c; }
    heap[n] = e;
    return top;
  };
  dist[start] = 0;
  while (heap.length) {
    const [reached, a] = pop();
    if (a === goal) break;
    if (reached > dist[a]) continue;
    const i = a % N, k = (a - i) / N;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      if ((!di && !dk) || i + di < 0 || k + dk < 0 || i + di >= N || k + dk >= N) continue;
      const n = at(i + di, k + dk), l = Math.hypot(di, dk) * C, slope = Math.abs(H[n] - H[a]) / l;
      if (slope > 0.62 || blocked[n]) continue;
      const d = dist[a] + l * (1 + slope * 3);
      if (d < dist[n]) { dist[n] = d; prev[n] = a; push([d, n]); }
    }
  }
  if (dist[goal] === 1e9) return null;
  const path: [number, number][] = [];
  for (let a = goal; a !== -1; a = prev[a]) path.push([OX + (a % N) * C, OZ + Math.floor(a / N) * C]);
  return path.reverse();
};

const S = CONFIG.world.spawn, dt = 1 / 60, speed = CONFIG.player.walkSpeed;
let failures = 0, turn = 0;
// `--part 2/4` runs a share of the checks, so several processes can split the work.
const [part, parts] = (process.argv[process.argv.indexOf('--part') + 1]?.match(/^\d+\/\d+$/)?.[0] ?? '1/1').split('/').map(Number);
const mine = () => turn++ % parts === part - 1;
const report = (ok: boolean, text: string) => { if (!ok) failures++; console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); };

// The animals hold their heads above the boulders by this list.
if (mine()) report(rockTops.length === ROCK_TOPS.length && rockTops.every((top, i) => Math.abs(top - ROCK_TOPS[i]) < 0.02), `boulders are as high as the list says: ${rockTops.map((top) => top.toFixed(2)).join(', ')}`);

const targets: [string, number, number][] = [
  ['hero clearing', CONFIG.world.heroTree.x - 4, CONFIG.world.heroTree.z + 5],
  // East of the lake rises the hill with the old tree.
  ...CONFIG.world.pools.map((p): [string, number, number] => p.name === 'tarn' ? ['lake of the heath', 124, -1.8] : [`${p.name} pool`, p.x + p.rx * 1.25, p.z]),
  ['front rim', 8, -57], ['back left', -58, 48], ['back right', 55, 45], ['front left', -48, -52], ['front right', 45, -54],
  ['elder of the fen', CONFIG.world.fen.elder.x + 6, CONFIG.world.fen.elder.z], ['far left of the fen', -80, -190], ['far right of the fen', 50, -188], ['far end of the bay', 116, -116],
  ['foot of the root bridge', garden.path[0][0], garden.path[0][2] + 1.5], ['below the garden', garden.x, garden.z],
  ['middle of the heath', 131, 10], ['back of the heath', 168, 56], ['front of the heath', 112, -42],
  ['edge above the clouds', 171, 9.8], ['hill of the old tree', CONFIG.world.heath.hill.x + 4.5, CONFIG.world.heath.hill.z + 5],
];
for (const [name, x, z] of targets) {
  if (!mine()) continue;
  const path = route([S.x, S.z], [x, z]);
  if (!path) { report(false, `${name}: no walkable route`); continue; }
  const body = new CharacterBody(physics);
  body.teleport(S.x, S.z);
  let n = 0, time = 0, stuck = 0, best = 1e9;
  while (n < path.length && time < 700) {
    const dx = path[n][0] - body.position.x, dz = path[n][1] - body.position.z, l = Math.hypot(dx, dz);
    if (l < 0.7) { n++; best = 1e9; stuck = 0; continue; }
    body.move((dx / l) * speed, (dz / l) * speed, dt);
    time += dt;
    if (l < best - 0.02) { best = l; stuck = 0; } else if ((stuck += dt) > 4) break;
  }
  report(n === path.length && body.rescues === 0, `${name}: ${n === path.length ? `reached in ${time.toFixed(0)} s` : `stuck at ${body.position.x.toFixed(1)}, ${body.position.y.toFixed(1)}, ${body.position.z.toFixed(1)}`}, rescues ${body.rescues}`);
}

// Each ramp, both ways.
CLIFFS.forEach((t, i) => t.ramps.forEach((x) => {
  if (!mine()) return;
  let zc = t.edge;
  for (let n = 0; n < 8; n++) zc = terraceEdge(i, x, zc);
  for (const dir of [-1, 1]) for (const lane of [-1.6, 0, 1.6]) {
    const body = new CharacterBody(physics), L = rampHalfLength(i) + 1;
    body.teleport(x + lane, zc - dir * L);
    const y0 = body.position.y;
    for (let n = 0; n < 60 * 24 && (body.position.z - zc) * dir < L; n++) body.move((x + lane - body.position.x) * 1.5, dir * speed, dt);
    const rise = body.position.y - y0;
    report((body.position.z - zc) * dir >= L, `ramp ${i + 1} at x=${x + lane} ${dir < 0 ? 'down' : 'up'}: ${rise.toFixed(1)} m (mask ${rampMask(i, x, zc).toFixed(2)})`);
  }
}));

// The pass to the heath, both ways.
for (const dir of [1, -1]) {
  if (!mine()) continue;
  const P = CONFIG.world.heath.pass, body = new CharacterBody(physics), goal = dir > 0 ? P.to + 6 : P.from - 6;
  body.teleport(dir > 0 ? P.from - 6 : P.to + 6, P.z);
  const y0 = body.position.y;
  for (let n = 0; n < 60 * 40 && (goal - body.position.x) * dir > 0; n++) body.move(dir * speed, (P.z - body.position.z) * 0.6, dt);
  report((goal - body.position.x) * dir <= 0 && body.rescues === 0, `pass ${dir > 0 ? 'up to' : 'down from'} the heath: ${(body.position.y - y0).toFixed(1)} m`);
}

// Walk into every obstacle, slide along it, then turn away. It must always be possible to leave.
{
  const obstacles = [
    ...rocks.filter((r) => r[3] > 0.42).map((r) => ({ name: 'boulder', x: r[0], z: r[2], r: r[3] })),
    ...trees.filter((t) => t.r < 3 && physics.groundHeight(t.x + 1.5, t.z) !== null).map((t) => ({ name: 'tree', ...t })),
    ...stones.map((t) => ({ name: 'singing stone', x: t.x, z: t.z, r: t.wide })),
    ...Array.from({ length: 24 }, (_, i) => ({ name: `hero roots ${i * 15} deg`, x: trees[0].x, z: trees[0].z, r: 6, a: (i / 24) * Math.PI * 2 })),
  ];
  let tried = 0, stuck = 0, rescues = 0;
  for (const o of obstacles) {
    if (!mine()) continue;
    // Approach from the open side, where the way back is clear.
    const a = 'a' in o ? Number(o.a) : Math.atan2(roaming(o.x, o.z + 3) - roaming(o.x, o.z - 3), roaming(o.x + 3, o.z) - roaming(o.x - 3, o.z)), dx = Math.cos(a), dz = Math.sin(a), far = o.r + 1.6;
    const x = o.x + dx * far, z = o.z + dz * far;
    if (roaming(x, z) < 2.5 || (inFen(x, z) && (physics.groundHeight(x, z) ?? 0) > CONFIG.world.fen.water + 5) || Math.abs((physics.groundHeight(x, z, (physics.groundHeight(o.x + dx * (o.r + 0.6), o.z + dz * (o.r + 0.6)) ?? 0) + 2) ?? -99) - (physics.groundHeight(o.x + dx * (o.r + 0.6), o.z + dz * (o.r + 0.6)) ?? 0)) > 0.8) continue;
    tried++;
    const body = new CharacterBody(physics);
    body.teleport(x, z);
    const go = (vx: number, vz: number, seconds: number) => { for (let f = 0; f < 60 * seconds; f++) body.move(vx * 2.1, vz * 2.1, dt); };
    go(-dx, -dz, 3);
    go(-dx * 0.7 - dz * 0.7, -dz * 0.7 + dx * 0.7, 1.5);
    const sx = body.position.x, sz = body.position.z;
    let free = 0;
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6]) { // away, or to either side
      const c = Math.cos(turn), s = Math.sin(turn);
      go(dx * c - dz * s, dz * c + dx * s, 1.4);
      free = Math.max(free, Math.hypot(body.position.x - sx, body.position.z - sz));
      if (free > 1.6) break;
    }
    if (free <= 1.6) { stuck++; console.log(`      stuck at ${o.name} ${o.x.toFixed(1)}, ${o.z.toFixed(1)}: moved ${free.toFixed(2)} m`); }
    rescues += body.rescues;
  }
  report(stuck === 0 && rescues === 0, `obstacles: walked into ${tried}, stuck at ${stuck}, rescues ${rescues}`);
}

// Wade across every pool. The view must stay above the water, and the far shore must be in reach.
for (const p of CONFIG.world.pools) {
  if (!mine()) continue;
  let lowest = 9, crossed = 0;
  for (let n = 0; n < 8; n++) {
    const a = (n / 8) * Math.PI * 2, body = new CharacterBody(physics);
    body.teleport(p.x, p.z);
    for (let f = 0; f < 60 * 12; f++) {
      body.move(Math.cos(a) * speed, Math.sin(a) * speed, dt);
      lowest = Math.min(lowest, body.position.y + CONFIG.player.eyeHeight - p.level);
      if (Math.hypot((body.position.x - p.x) / p.rx, (body.position.z - p.z) / p.rz) > 1.15) { crossed++; break; }
    }
  }
  // Cliffs may close off some sides.
  report(lowest > 0.6 && crossed >= 4, `${p.name} pool: eyes stay ${lowest.toFixed(2)} m above the water, ${crossed} of 8 shores reached`);
}

// Push outward everywhere.
{
  const pieces = boundaryOutline(), pushes = 150;
  let worst = 99, rescues = 0, where = '';
  for (let n = 0; n < pushes; n++) {
    if (!mine()) continue;
    const [ax, az, bx, bz] = pieces[Math.floor((n / pushes) * pieces.length)], x = (ax + bx) / 2, z = (az + bz) / 2, gx = roaming(x + 0.5, z) - roaming(x - 0.5, z), gz = roaming(x, z + 0.5) - roaming(x, z - 0.5), l = Math.hypot(gx, gz) || 1;
    for (const skew of [0, 0.9, -0.9]) {
      const body = new CharacterBody(physics), c = Math.cos(skew), s = Math.sin(skew), ox = -gx / l, oz = -gz / l;
      body.teleport(x + (gx / l) * 3, z + (gz / l) * 3);
      for (let f = 0; f < 60 * 5; f++) body.move((ox * c - oz * s) * 3.5, (oz * c + ox * s) * 3.5, dt);
      const left = roaming(body.position.x, body.position.z);
      if (left < worst) { worst = left; where = `${body.position.x.toFixed(0)}, ${body.position.z.toFixed(0)}`; }
      rescues += body.rescues;
    }
  }
  report(worst > -1.2 && rescues === 0, `edge push: furthest ${(-worst).toFixed(2)} m past the edge (at ${where}), rescues ${rescues}`);
}
// The root bridge, up and down, in the middle and along both rails.
const G = garden, plank = (i: number) => { const [x, y, z, sx, sz] = G.path[Math.max(0, Math.min(G.path.length - 1, i))]; return { x, y, z, sx, sz }; }, floorAt = (x: number, z: number) => { const n = Math.sqrt(G.heights.length); return G.heights[Math.round((z - G.z + G.half) / G.cell) * n + Math.round((x - G.x + G.half) / G.cell)]; };
/** Where someone is on the bridge: the nearest step, metres to the side, metres above it. */
const onBridge = (p: { x: number; y: number; z: number }) => { let best = 0, least = 1e9; G.path.forEach(([x, , z], i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < least) { least = d; best = i; } }); const s = plank(best); return { i: best, side: (p.x - s.x) * s.sx + (p.z - s.z) * s.sz, up: p.y - s.y }; };
const inGarden = (p: { x: number; y: number; z: number }) => Math.hypot(p.x - G.x, p.z - G.z) < G.radius && Math.abs(p.y - floorAt(p.x, p.z)) < 0.5;
for (const lane of [0, -0.5, 0.5]) for (const way of ['up', 'down']) {
  if (!mine()) continue;
  const body = new CharacterBody(physics), up = way === 'up', first = plank(0), points = G.path.map((_, i) => { const s = plank(i); return [s.x + s.sx * lane, s.z + s.sz * lane]; });
  const line = [[first.x - 0.4, first.z + 2.5], ...points, [G.x, G.z]];
  if (!up) line.reverse();
  body.teleport(line[0][0], line[0][1], !up);
  let n = 1, time = 0, least = 9, jump = 0, was = body.position.y;
  for (; n < line.length && time < 60; time += dt) {
    const dx = line[n][0] - body.position.x, dz = line[n][1] - body.position.z, l = Math.hypot(dx, dz);
    if (l < 0.5) { n++; continue; }
    body.move((dx / l) * speed, (dz / l) * speed, dt);
    jump = Math.max(jump, Math.abs(body.position.y - was)); was = body.position.y;
    const at = onBridge(body.position);
    if (at.i > 6 && !inGarden(body.position)) least = Math.min(least, at.up);
  }
  report(n === line.length && body.rescues === 0 && least > -0.25 && jump < 0.12, `root bridge ${way}, ${lane} m to the side: ${n === line.length ? `${time.toFixed(0)} s` : `stuck at ${body.position.x.toFixed(1)}, ${body.position.y.toFixed(1)}, ${body.position.z.toFixed(1)}`}, feet never lower than ${least.toFixed(2)} m, largest step ${jump.toFixed(3)} m`);
}
// Leaning over the rails everywhere, straight and at an angle, also at a brisk pace.
{
  let worst = 0, fell = 0, where = '', tried = 0;
  for (let i = 4; i < G.path.length; i += 3) {
    if (!mine()) continue;
    for (const side of [-1, 1]) for (const skew of [0, 1, -1]) {
      const s = plank(i), body = new CharacterBody(physics), c = Math.cos(skew), q = Math.sin(skew), ox = s.sx * side, oz = s.sz * side;
      body.teleport(s.x, s.z, true);
      for (let f = 0; f < 60 * 4; f++) body.move((ox * c - oz * q) * 3.5, (oz * c + ox * q) * 3.5, dt);
      tried++;
      const at = onBridge(body.position), low = plank(at.i).y - (physics.groundHeight(plank(at.i).x, plank(at.i).z) ?? 0) < 0.5;
      if (inGarden(body.position) || low || at.i < 3) continue; // slid along into the garden, or down to where the bridge lies on the ground
      if (Math.abs(at.side) > worst) worst = Math.abs(at.side);
      if (Math.abs(at.side) > G.width / 2 || at.up < -0.4) { fell++; where = `${body.position.x.toFixed(1)}, ${body.position.y.toFixed(1)}, ${body.position.z.toFixed(1)}`; }
    }
  }
  report(!fell, `rails of the bridge: ${tried} pushes, ${fell} fell${fell ? ` (at ${where})` : ''}, furthest ${worst.toFixed(2)} m to the side`);
}
{
  let fell = 0, where = '', tried = 0, furthest = 0;
  for (let k = 0; k < 90; k++) {
    if (!mine()) continue;
    for (const skew of [0, 0.9, -0.9]) {
      const a = (k / 90) * Math.PI * 2, body = new CharacterBody(physics), dx = Math.cos(a + skew), dz = Math.sin(a + skew);
      body.teleport(G.x + Math.cos(a) * 3, G.z + Math.sin(a) * 3, true);
      for (let f = 0; f < 60 * 7; f++) body.move(dx * 3.5, dz * 3.5, dt);
      tried++;
      const at = onBridge(body.position);
      if (inGarden(body.position)) furthest = Math.max(furthest, Math.hypot(body.position.x - G.x, body.position.z - G.z));
      else if (Math.abs(at.up) > 0.5 || Math.abs(at.side) > G.width / 2) { fell++; where = `${body.position.x.toFixed(1)}, ${body.position.y.toFixed(1)}, ${body.position.z.toFixed(1)}`; }
    }
  }
  report(!fell, `edge of the garden: ${tried} pushes, ${fell} fell${fell ? ` (at ${where})` : ''}, furthest ${furthest.toFixed(1)} m from the middle`);
}
// On the land beside and below the bridge: walk against it from both sides, then away again.
{
  let stuck = 0, tried = 0, where = '';
  for (let i = 0; i < 40; i += 2) {
    if (!mine()) continue;
    for (const side of [-1, 1]) {
      const s = plank(i), x = s.x + s.sx * side * 3, z = s.z + s.sz * side * 3, body = new CharacterBody(physics);
      if (Math.abs((physics.groundHeight(x, z) ?? -99) - (physics.groundHeight(s.x, s.z) ?? 99)) > 1.5) continue;
      body.teleport(x, z);
      for (let f = 0; f < 60 * 3; f++) body.move(-s.sx * side * 2.1, -s.sz * side * 2.1, dt);
      const from = { ...body.position };
      let free = 0;
      for (const turn of [0, 1.2, -1.2]) { const c = Math.cos(turn), q = Math.sin(turn), ox = s.sx * side, oz = s.sz * side; for (let f = 0; f < 90; f++) body.move((ox * c - oz * q) * 2.1, (oz * c + ox * q) * 2.1, dt); free = Math.max(free, Math.hypot(body.position.x - from.x, body.position.z - from.z)); }
      tried++;
      if (free < 1.5 || body.rescues) { stuck++; where = `${from.x.toFixed(1)}, ${from.z.toFixed(1)}`; }
    }
  }
  report(!stuck, `foot of the bridge: walked against it ${tried} times, stuck ${stuck}${stuck ? ` (at ${where})` : ''}`);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
