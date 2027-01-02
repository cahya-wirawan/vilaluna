// Walks up into the crown of the great fan tree and down again, takes a parasol leaf there, and sails all over the canyon with it.
import { CONFIG } from '../src/config.ts';
import { Gliding } from '../src/player/gliding.ts';
import { Crown } from '../src/world/crown.ts';
import { CROWN_LENGTH, crownBraid, crownParasols, crownPlants, crownRests, crownRoot, crownSteps, crownWay, onCrown } from '../src/world/crownPlan.ts';
import { cloudAirAt, edgeLift } from '../src/world/cloudAir.ts';
import { CharacterBody } from '../src/world/physics.ts';
import type { PlantRow } from '../src/world/plantField.ts';
import { roaming } from '../src/world/terrainShape.ts';
import { warmAt } from '../src/world/warmAir.ts';
import { islandsInReach, onIsland } from '../src/world/colliders.ts';
import { garden, islands, land, physics, plan } from './testWorld.ts';

let failed = 0;
const check = (what: string, ok: boolean, detail = '') => { console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${detail && ` (${detail})`}`); if (!ok) failed++; };
const inside = (x: number, z: number, more = 0): boolean => roaming(x, z) > -more;
const DT = 1 / 60, G = CONFIG.glide, T = CONFIG.crown.top, foot = crownRoot(plan), RAD = Math.PI / 180, top = { x: foot.x + T.x, y: foot.y + T.y, z: foot.z + T.z };
type Place = { x: number; y: number; z: number };
const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------------------------------------------------------------- the way
{
  const steep = Math.max(...crownWay.map((p) => Math.abs(p.steep))), gaps = crownWay.slice(1).map((p, i) => Math.hypot(p.x - crownWay[i].x, p.z - crownWay[i].z));
  check('the way is evenly spaced', Math.max(...gaps) < 0.24 && Math.min(...gaps) > 0.12, `${CROWN_LENGTH.toFixed(1)} m, ${Math.min(...gaps).toFixed(2)} to ${Math.max(...gaps).toFixed(2)}`);
  check('it is never steeper than people like to walk', steep < Math.tan(30 * RAD), `${(Math.atan(steep) / RAD).toFixed(1)} degrees`);
  check('there are two places to rest', crownRests.length === 2 && crownRests.every((r) => r.out > 1.8), crownRests.map((r) => `${r.y.toFixed(1)} m up`).join(', '));
  check('every leaf has a kind that has been baked', crownPlants(foot).every((p) => plan.kinds.some((k) => k.name === p[9])) && plan.kinds.some((k) => k.name === 'parasol0'));
  // The branches begin a little after the first leaf, and spread out below the landing.
  const boughs = crownBraid(), middle = crownWay.slice(4, -3), wood = boughs.flatMap((b) => b.points.slice(0, -5).flatMap(([x, y, z], i, all) => [0, 0.5].map((t) => { const [u, v, w] = all[Math.min(i + 1, all.length - 1)]; return { x: x + (u - x) * t, y: y + (v - y) * t + b.radii[i], z: z + (w - z) * t }; })));
  const below = middle.map((p) => wood.filter((w) => Math.hypot(w.x - p.x, w.z - p.z) < 0.45 && Math.abs(w.y - p.y) < 0.6));
  check('branches carry every step', below.every((near) => near.length > 1), `${boughs.length} branches, at least ${Math.min(...below.map((near) => near.length))} points of them below a step`);
  const high = Math.max(...wood.map((w) => { const p = middle.reduce((a, b) => (Math.hypot(b.x - w.x, b.y - w.y, b.z - w.z) < Math.hypot(a.x - w.x, a.y - w.y, a.z - w.z) ? b : a)), ahead = (w.x - p.x) * p.sz * -1 + (w.z - p.z) * p.sx; return w.y - p.y - Math.abs(ahead * p.steep); }));
  check('none of them sticks out where people walk', high < 0.05, `${high.toFixed(2)} m above it at most`);
  const between = middle.map((p) => Math.min(...crownSteps.filter((s) => Math.abs(s.y - p.y) < 0.6).map((s) => Math.hypot(s.x - p.x, s.z - p.z))));
  check('from each leaf the next one is one step away', Math.max(...between) < 1, `${crownSteps.length} leaves, never further than ${Math.max(...between).toFixed(2)} m`);
  const row = crownSteps.filter((s) => s.side);
  check('they grow on both sides', [-1, 1].every((side) => row.filter((s) => s.side === side).length > row.length * 0.35));
}
const walker = (): CharacterBody => new CharacterBody(physics);
/** Follows the points, and says how far it strayed and how long it took. */
const follow = (body: CharacterBody, line: Place[], speed: number, watch: () => void = () => {}): { seconds: number; low: number; there: boolean } => {
  let i = 0, t = 0, low = Infinity;
  for (; i < line.length && t < 200; t += DT) {
    const p = line[i], dx = p.x - body.position.x, dz = p.z - body.position.z, d = Math.hypot(dx, dz);
    if (d < 0.45) { i++; continue; }
    body.move((dx / d) * speed, (dz / d) * speed, DT);
    low = Math.min(low, body.position.y - p.y);
    watch();
  }
  return { seconds: t, low, there: i >= line.length };
};
const line = crownWay.filter((_, i) => i % 4 === 0).map((p) => ({ x: foot.x + p.x, y: foot.y + p.y, z: foot.z + p.z }));
{
  const body = walker(), start = line[0];
  body.teleport(start.x - 1, start.z + 3);
  const rows: PlantRow[] = [], bed = { add: (row: PlantRow) => { rows.push(row); }, grow: () => {} }, crown = new Crown(foot, bed), rung: number[] = [];
  crown.onStep = (s, _at, i) => { if (!s.still) rung.push(i); };
  const up = follow(body, line, 1.9, () => crown.update(DT, body.position));
  check('one can walk up to the landing', up.there && Math.abs(body.position.y - top.y) < 0.3, `${up.seconds.toFixed(0)} s, ends ${(body.position.y - foot.y).toFixed(1)} m up`);
  const steps = crownSteps.filter((s) => !s.still).length;
  check('almost every leaf rings on the way', rung.length > steps * 0.8 && rung.length < steps * 1.4, `${rung.length} of ${steps}`);
  check('the crown counts as aloft all the way', line.filter((p) => p.y > foot.y + 1.2).every((p) => onCrown(foot, p)));
  check('and the land below it does not', [0, 1, 2, 3, 4, 5, 6, 7].every((k) => { const a = (k * Math.PI) / 4, x = foot.x + Math.sin(a) * 5, z = foot.z + Math.cos(a) * 5; return !onCrown(foot, { x, y: land.height(x, z), z }); }));
  check('the parasols stand on the landing', crown.parasols.length === crownParasols.length && crown.parasols.every((p) => far(p, top) < T.radius && Math.abs(p.y - top.y) < 0.2) && rows.length === crown.parasols.length);
  // From every side of the landing towards its edge.
  let fell = 0;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    body.teleport(top.x, top.z, true);
    for (let i = 0; i < 260; i++) body.move(Math.sin(a) * 3.4, Math.cos(a) * 3.4, DT);
    if (body.position.y < top.y - 6) fell++;
  }
  check('nobody walks off the landing', fell === 0, `${fell} of 24`);
  // Sideways off the way, at every third point.
  let off = 0, tried = 0;
  for (let i = 12; i < line.length - 3; i += 3) for (const side of [-1, 1]) {
    const p = crownWay[i * 4];
    body.teleport(line[i].x, line[i].z, true, line[i].y + 1.2);
    for (let n = 0; n < 150; n++) body.move(p.sx * side * 3, p.sz * side * 3, DT);
    tried++;
    if (body.position.y < line[i].y - 1.2 && line[i].y - land.height(line[i].x, line[i].z) > 1.5) off++;
  }
  check('nor off the way', off === 0, `${off} of ${tried}`);
  body.teleport(top.x, top.z, true);
  const down = follow(body, [...line].reverse(), 1.9);
  check('one can walk down again', down.there && Math.abs(body.position.y - land.height(body.position.x, body.position.z)) < 0.5, `${down.seconds.toFixed(0)} s`);
  // A hand finds the leaf, and another one grows.
  const eye = { x: top.x, y: top.y + 1.6, z: top.z }, p = crown.parasols[0], dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz), found = crown.find(eye, { x: dx / d, y: 0, z: dz / d }, 80);
  check('a hand finds a parasol', found?.index === 0, found ? `${found.far.toFixed(1)} m` : 'none');
  check('but not from the ground', crown.find({ x: foot.x + 5, y: foot.y + 1.6, z: foot.z + 5 }, { x: 0, y: 1, z: 0 }, 80) === null);
  crown.take(0);
  check('one that was taken is gone', crown.find(eye, { x: dx / d, y: 0, z: dz / d }, 80)?.index !== 0 && p.row.scale < 0.05);
  for (let t = 0; t < CONFIG.crown.parasols.regrows + 1; t += 0.1) crown.update(0.1, null);
  check('and grows again', Math.abs(p.row.scale - p.size) < 0.01);
}

// ---------------------------------------------------------------- the flight
interface Flight { seconds: number; far: number; high: number; /** Most metres above the ground. */ room: number; low: number; hard: number; end: Place; path: Place[] }
/** Flies until the feet are on something. `how`: what they want at each moment. */
const fly = (body: CharacterBody, g: Gliding, yawDeg: number, how: (t: number, g: Gliding) => { pitch?: number; yaw?: number; y?: number; hum?: boolean; down?: boolean }, most = 240): Flight => {
  g.abort();
  const from = { ...body.position }, path: Place[] = [];
  let t = 0, high = -Infinity, room = 0, low = Infinity, hard = 0, yaw = yawDeg;
  g.launch(yawDeg * RAD);
  for (; t < most && g.active; t += DT) {
    const w = how(t, g);
    yaw = w.yaw ?? yaw;
    g.voice = w.hum ?? false;
    if (w.down && !g.coming) g.turnDown();
    const was = body.velocity.y;
    g.update(DT, { y: w.y ?? 0, yaw: yaw * RAD, pitch: (w.pitch ?? -3) * RAD, speed: 1 });
    if (!g.active) hard = -was;
    high = Math.max(high, body.position.y);
    room = Math.max(room, g.room);
    low = Math.min(low, body.position.y - land.height(body.position.x, body.position.z));
    if (Math.round(t / DT) % 30 === 0) path.push({ ...body.position });
  }
  return { seconds: t, far: far(body.position, from), high, room, low, hard, end: { ...body.position }, path };
};
const body = walker(), g = new Gliding(body, physics);
// Over the clouds beyond the Windmoor the air is as in the game.
g.sea = cloudAirAt; g.warm = edgeLift;
check('nobody flies without a leaf', !g.launch(0) && !g.active);
g.own = true;
{
  body.teleport(top.x, top.z, true);
  const f = fly(body, g, 20, () => ({}));
  check('from the landing it carries people far', f.far > 60 && f.seconds > 15 && !g.active, `${f.far.toFixed(0)} m in ${f.seconds.toFixed(0)} s`);
  check('and sets them down softly', f.hard < 1.2 && Math.abs(f.end.y - (physics.groundHeight(f.end.x, f.end.z, f.end.y + 0.5, true) ?? -99)) < 0.3, `${f.hard.toFixed(2)} m/s`);
  body.teleport(48, 42);
  const flat = fly(body, g, 135, () => ({}));
  check('from flat ground it is a long, slow leap', flat.far > 3 && flat.far < 30 && flat.room < 4, `${flat.far.toFixed(0)} m, ${flat.room.toFixed(1)} m high`);
  body.teleport(1, 39.5);
  const hum = fly(body, g, 0, (t) => ({ hum: t < 30, y: -1, yaw: t * 40 }));
  check('a hum carries them up', hum.room > 11 && hum.room < 26, `${hum.room.toFixed(1)} m`);
  body.teleport(1, 39.5);
  const long = fly(body, g, 0, (t) => ({ hum: t < 90, yaw: t * 14 }), 100);
  check('but not out of the canyon', long.high < G.ceiling[1], `${long.high.toFixed(1)} m high`);
  body.teleport(top.x, top.z, true);
  const down = fly(body, g, 20, (t) => ({ down: t > 3 }));
  check('they can set down when they like', down.seconds > 3 && down.seconds < 16 && down.hard < 1.2, `${down.seconds.toFixed(1)} s, ${down.hard.toFixed(2)} m/s`);
  body.teleport(top.x, top.z, true);
  const dive = fly(body, g, 200, () => ({ pitch: -60 }));
  check('straight down is quick, and still soft', dive.seconds < 9 && dive.hard < 1.4, `${dive.seconds.toFixed(1)} s, ${dive.hard.toFixed(2)} m/s`);
}
{
  // Someone who walks off an edge.
  const { x, z } = garden;
  body.teleport(top.x, top.z, true);
  body.carry(top.x + 6, top.y + 2, top.z);
  let t = 0;
  for (; t < 5 && !g.active; t += DT) { body.move(0, 0, DT); g.catches(0); }
  check('the leaf opens by itself for someone who falls', g.active && t < 1.5, `after ${t.toFixed(2)} s`);
  while (g.active) g.update(DT, { y: 0, yaw: 0, pitch: 0, speed: 1 });
  g.own = false;
  body.carry(x, garden.level + 20, z);
  for (let i = 0; i < 60; i++) { body.move(0, 0, DT); g.catches(0); }
  check('but not for someone who has none', !g.active);
  g.own = true;
}
{
  // Many flights from everywhere to everywhere, steered at random.
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const starts: Place[] = [], M = CONFIG.world.map;
  while (starts.length < 60) { const x = M.x + (rnd() * 2 - 1) * M.half, z = M.z + (rnd() * 2 - 1) * M.half; if (inside(x, z)) starts.push({ x, y: 0, z }); }
  let aloft = 0, hard = 0, lost = 0, stuck = 0, late = 0, high = 0, behind = 0, ledge = 0;
  g.closed = () => true;
  const where: string[] = [];
  for (const s of starts) {
    body.teleport(s.x, s.z);
    const hums = 10 + rnd() * 50, turn = (rnd() - 0.5) * 50, up = rnd() < 0.4, f = fly(body, g, rnd() * 360, (t, { yaw }) => ({ hum: t < hums, yaw: yaw / RAD + (Math.sin(t / 7) * 60 + turn), pitch: Math.sin(t / 5) * 25 + (up ? 8 : -4), y: Math.sin(t / 9) < -0.8 ? -1 : 0 }), 240);
    // Above the clouds one may sail for as long as one likes.
    if (g.active && cloudAirAt(f.end) !== null) { aloft++; g.abort(); continue; }
    if (g.active) { late++; g.abort(); where.push(`late ${s.x.toFixed(0)},${s.z.toFixed(0)} at ${f.end.x.toFixed(0)},${f.end.y.toFixed(0)},${f.end.z.toFixed(0)}`); }
    hard = Math.max(hard, f.hard); high = Math.max(high, f.high);
    if (f.path.some((p) => !inside(p.x, p.z, 0.6) && cloudAirAt(p) === null && far(p, { x: CONFIG.rim.x, y: 0, z: CONFIG.rim.z }) > 16)) { lost++; where.push(`outside from ${s.x.toFixed(0)},${s.z.toFixed(0)}`); }
    if (f.path.some((p) => p.z > 87)) behind++;
    if (f.path.some((p) => p.y > CONFIG.rim.level - 3 && Math.hypot((p.x - CONFIG.rim.x) / CONFIG.rim.halfX, (p.z - CONFIG.rim.z) / CONFIG.rim.halfZ) < 1)) ledge++;
    // They can walk on from where they have come down.
    const at = { ...body.position };
    let free = 0;
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; Object.assign(body.velocity, { x: 0, y: 0, z: 0 }); body.carry(at.x, at.y + 0.02, at.z); for (let i = 0; i < 70; i++) body.move(Math.sin(a) * 1.9, Math.cos(a) * 1.9, DT); free = Math.max(free, far(body.position, at)); }
    if (free < 1) { stuck++; where.push(`stuck ${at.x.toFixed(1)},${at.y.toFixed(1)},${at.z.toFixed(1)}`); }
  }
  check('60 flights all come down', late === 0 && aloft < 6, `${late} did not, ${aloft} are still over the clouds`);
  check('all of them softly', hard < 2.6, `${hard.toFixed(2)} m/s at most`);
  check('none leaves the canyon', lost === 0 && behind === 0 && high < G.ceiling[1] + 1, `${lost} outside, ${behind} behind the wall, ${high.toFixed(0)} m at most`);
  check('nobody gets to the ledge too early', ledge === 0, `${ledge}`);
  check('and all can walk on', stuck === 0, `${stuck} stuck`);
  for (const w of where.slice(0, 12)) console.log('     ', w);
}
{
  // Straight at the ledge, from the front, from the sides and from above.
  let early = 0, late = 0, behind = 0;
  const R = CONFIG.rim;
  for (const open of [false, true]) for (const [x, y, z] of [[10, 52, 40], [-20, 54, 60], [42, 54, 58], [12, 58, 50], [2, 49, 55]]) for (const aim of [-4, 0, 5]) {
    g.closed = () => !open;
    g.abort();
    body.carry(x, y, z);
    g.launch(0, true);
    let on = false, back = false;
    for (let t = 0; t < 60 && g.active; t += DT) {
      const p = body.position;
      g.voice = p.y < R.level + 3;
      g.update(DT, { y: 0, yaw: Math.atan2(-(R.x + aim - p.x), -(R.z + 3 - p.z)), pitch: -0.05, speed: 1 });
      if (p.y > R.level - 1 && Math.hypot((p.x - R.x) / R.halfX, (p.z - R.z) / R.halfZ) < 0.95) on = true;
      if (p.z > 87.5) back = true;
    }
    if (on && !open) early++;
    if (on && open) late++;
    if (back) behind++;
    g.abort();
  }
  check('the wind keeps people from the ledge until its way is open', early === 0, `${early} of 15 got there`);
  check('afterwards they can fly there', late > 5, `${late} of 15`);
  check('nobody gets behind the wall', behind === 0, `${behind}`);
}
{
  // Down onto every floating rock, from twelve places above it, and off again.
  const reach = islandsInReach(islands).map((i) => islands.items[i]), rocks = reach.filter((r) => r.name !== 'garden' && r.name !== 'walkway');
  let landed = 0, hard = 0, held = 0, stayed = 0, through = 0; // some end beside their rock, on the tower next to it
  const on = new Map<string, number>(), where: string[] = [];
  for (const [n, r] of rocks.entries()) for (let k = 0; k < 12; k++) {
    const a = k * 2.4 + n, off = r.radius * 0.45 * Math.sqrt((k + 0.5) / 12), x = r.x + Math.sin(a) * off, z = r.z + Math.cos(a) * off, below = physics.groundHeight(x, z, 78, true) ?? -99;
    if (below < land.height(x, z) + 3 || below > 76) continue;
    g.abort();
    Object.assign(body.velocity, { x: 0, y: 0, z: 0 });
    body.carry(x, below + 4, z);
    const f = fly(body, g, k * 30, (t) => ({ down: t > 0.96, y: -1 }), 60), p = body.position;
    hard = Math.max(hard, f.hard);
    const high = p.y > land.height(p.x, p.z) + 3;
    if (!g.active && high) { landed++; on.set(r.name, (on.get(r.name) ?? 0) + 1); if (!onIsland(islands, p) && !CONFIG.world.spires.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < s.r + 3)) stayed++; }
    if (g.active && cloudAirAt(p) !== null) { g.abort(); continue; }
    if (g.active) { through++; where.push(`${r.name} still in the air at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`); continue; }
    if (!high) continue;
    const at = { ...p }, away = Math.atan2(-(at.x - r.x), -(at.z - r.z)) / RAD, next = Math.max(...[0, 90, 180, 270].map((turn) => { g.abort(); Object.assign(body.velocity, { x: 0, y: 0, z: 0 }); body.carry(at.x, at.y + 0.03, at.z); return fly(body, g, away + turn, () => ({}), 12).far; }));
    if (next < 1.5) { held++; where.push(`${r.name} held at ${at.x.toFixed(1)},${at.y.toFixed(1)},${at.z.toFixed(1)}: ${next.toFixed(1)} m`); }
  }
  check('people can land on every large floating rock', ['great', 'twin', 'carrot', 'hammer', 'stack', 'crumb', 'bay', 'terrace', 'dawn'].every((n) => (on.get(n) ?? 0) > 0), [...on].map(([n, c]) => `${n} ${c}`).join(', '));
  check('there they are neither lost nor held', through === 0 && held === 0 && stayed === 0 && hard < 3.2, `${landed} landings, ${hard.toFixed(2)} m/s at most`);
  for (const w of where.slice(0, 12)) console.log('     ', w);
}
{
  const main = CONFIG.world.pools[0];
  check('the air rises above the great pool', warmAt({ x: main.x, y: main.level + 8, z: main.z }, []) > 0.9 && warmAt({ x: main.x + main.rx + 9, y: main.level + 8, z: main.z }, []) === 0);
}
console.log(failed ? `\n${failed} checks failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
