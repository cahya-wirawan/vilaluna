// Plants seeds, lets them grow and takes them back, without a browser: node tools/test-planting.ts [--part k/n]
import { readFile } from 'node:fs/promises';
import { Frustum, InstancedBufferGeometry, Material, Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import type { WaveTree } from '../src/rendering/lightWaves.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import type { Flower, ForestPlan, Plant } from '../src/world/forestPlan.ts';
import { fullAge, fullScale, grown, heir, nameOf, NAMES, recall, refusal, type Sown } from '../src/world/growth.ts';
import { Land } from '../src/world/land.ts';
import { unpackMap } from '../src/world/packed.ts';
import { PlantField } from '../src/world/plantField.ts';
import { Planting, type Trunk } from '../src/world/planting.ts';
import type { RockRow } from '../src/world/rocks.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import { Calm, type Visitor } from '../src/wildlife/calm.ts';
import { Herd } from '../src/wildlife/grazers.ts';
import { EVERYWHERE, Paths } from '../src/wildlife/paths.ts';
import { Striders } from '../src/wildlife/striders.ts';
import { Tumblers } from '../src/wildlife/tumblers.ts';

const ASSETS = new URL('../public/assets/', import.meta.url).pathname, P = CONFIG.planting, DT = 1 / 60;
const [part, parts] = (process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '1/1').split('/').map(Number);
let failed = 0, section = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const mine = () => section++ % parts === part - 1;

const land = new Land(await unpackMap(new Uint8Array(await readFile(ASSETS + 'field.bin')).buffer, CONFIG.forest.fieldSize)), plan = JSON.parse(await readFile(ASSETS + 'forest.json', 'utf8')) as ForestPlan, { rocks } = JSON.parse(await readFile(ASSETS + 'rocks.json', 'utf8')) as { rocks: RockRow[] };
const kind = (name: string) => plan.kinds.find((k) => k.name === name)!, obstacles = obstaclesOf(plan, rocks);

/** Milliseconds that this thread has worked. Other programs, and other parts of the test beside it, don't count. */
const worked = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };

if (mine()) {
  // ---------------------------------------------------------- what becomes of a seed
  for (const tree of [true, false]) {
    const what = tree ? 'a tree' : 'a small plant', first = P.sprout[tree ? 'tree' : 'small'];
    let falls = 0, leap = 0;
    for (let t = 0, last = grown(0, tree); t <= fullAge(tree) + 60; t += 0.5) { const now = grown(t, tree); if (now < last) falls++; if (t > P.sproutSeconds) leap = Math.max(leap, now - last); last = now; }
    check(falls === 0 && leap < 0.01, `${what} only ever grows, and never by leaps`);
    check(grown(0, tree) === 0 && Math.abs(grown(P.sproutSeconds, tree) - first) < 1e-9 && grown(fullAge(tree), tree) === 1 && grown(1e8, tree) === 1, `${what} sprouts to ${(first * 100).toFixed(0)} % in ${P.sproutSeconds} s and is grown after ${(fullAge(tree) / 60).toFixed(0)} minutes`);
  }
  for (const k of plan.kinds) {
    const name = heir(k.name, 0.7), species = k.name.replace(/\d+$/, '');
    if (['vine', 'pads', 'raft', 'step', 'parasol'].includes(species)) check(name === null, `${k.name} gives no seed`);
    else check(name !== null && !!kind(name) && nameOf(name) !== 'a plant' && heir(name, 0.7) === (/^(fern|reed)/.test(name) ? `${species}1` : name), `${k.name} gives seeds of ${name && nameOf(name)}`);
  }
  for (const own of [0, 0.2, 0.5, 0.999, 1]) check(!!kind(heir('tree', own)!), `a fan tree of number ${own} has an heir: ${heir('tree', own)}`);
  const heights = plan.kinds.filter((k) => k.trunk > 0 && heir(k.name) === k.name).flatMap((k) => [0, 1].map((own) => k.height * fullScale(k, own)));
  check(Math.min(...heights) > 4.2 && Math.max(...heights) < 6.5, `planted trees grow ${Math.min(...heights).toFixed(1)} to ${Math.max(...heights).toFixed(1)} m tall`);
  check(Object.keys(NAMES).length >= 9, 'every kind of seed has a name');

  const soil = { fertility: 1, slope: 0, keep: [{ x: 50, z: 50, r: 3 }] }, at = { x: 0, y: 0, z: 0 }, tree = kind('tree1'), bell = kind('bell0');
  const by = (x: number, trunk: number, y = 0): Plant => ({ x, y, z: 0, kind: trunk ? 'tree' : 'fern', species: trunk ? 'tree' : 'fern', individual: 0, height: trunk ? 6 : 0.5, radius: 1, trunk });
  check(refusal(tree, at, soil, [], []) === null && refusal(bell, at, soil, [], []) === null, 'good, free ground takes any seed');
  check(refusal(bell, at, { ...soil, slope: 0.9 }, [], []) === 'steep' && refusal(bell, at, { ...soil, fertility: 0.05 }, [], []) === 'bare', 'steep and bare ground does not');
  check(refusal(tree, at, soil, [by(2, 0.3)], []) === 'close' && refusal(bell, at, soil, [by(2, 0.3)], []) === null, 'a tree needs room, a flower may stand below it');
  check(refusal(bell, at, soil, [by(0.2, 0)], []) === 'taken' && refusal(tree, at, soil, [by(0.2, 0)], []) === 'taken' && refusal(bell, at, soil, [by(0.2, 0, 30)], []) === null, 'nothing is planted on top of something else, but what grows far above does not count');
  check(refusal(tree, { x: 51, y: 0, z: 50 }, soil, [], []) === 'close' && refusal(bell, { x: 51, y: 0, z: 50 }, soil, [], []) === null, 'paths that have to stay open take no trees');
  const many = (n: number, trees: number) => Array.from({ length: n }, (_, i) => ({ tree: i < trees }));
  check(refusal(tree, at, soil, [], many(20, P.trees)) === 'full' && refusal(bell, at, soil, [], many(20, P.trees)) === null && refusal(bell, at, soil, [], many(P.most, 0)) === 'full', `${P.trees} trees and ${P.most} plants at most`);

  const good: Sown = { kind: 'tree1', x: 1, y: 0, z: 2, yaw: 1, hue: 0.5, own: 0.5, age: 100 };
  const wrong = [null, undefined, 3, 'x', {}, [], { ...good, kind: 'hero' }, { ...good, kind: 'elder0' }, { ...good, kind: 'vine0' }, { ...good, kind: 'nothing' }, { ...good, kind: 5 }, { ...good, x: NaN }, { ...good, x: '1' }, { ...good, z: 1e9 }, { ...good, y: -500 }, { ...good, x: undefined }];
  check([null, undefined, 'x', 5, {}].every((v) => recall(v, plan.kinds, 0).length === 0) && recall(wrong, plan.kinds, 0).length === 0, 'damaged memories are left out');
  const again = recall([{ ...good, yaw: 'no', hue: 9, own: -1, age: 'old' }, good], plan.kinds, 600);
  check(again.length === 2 && again[0].hue === 0.4 && again[0].own === 0.5 && again[0].age === 600 && again[1].age === 700, 'what is sound is kept, and has grown in the meantime');
  check(recall([good], plan.kinds, NaN)[0].age === 100 && recall([good], plan.kinds, -50)[0].age === 100, 'a clock that was changed does no harm');
  check(recall(Array.from({ length: 90 }, () => good), plan.kinds, 0).length === P.trees && recall(Array.from({ length: 90 }, () => ({ ...good, kind: 'bell0' })), plan.kinds, 0).length === P.most, 'the limits hold for memories too');
  check(JSON.stringify(recall(JSON.parse(JSON.stringify([good])), plan.kinds, 0)) === JSON.stringify([good]), 'writing and reading change nothing');
}

if (mine()) {
  // ---------------------------------------------------------- the life of planted things
  const shapes: InstancedBufferGeometry[] = [], fields = plan.kinds.map((k) => { const geometry = new InstancedBufferGeometry(); shapes.push(geometry); return new PlantField(k.name, [], { height: k.height, radius: k.radius, hangs: false }, [{ parts: [{ geometry, material: new Material() }], cascades: [], visible: true, shows: (_d, inView) => inView }]); });
  const trees: Plant[] = [], plants: Plant[] = [], flowers: Flower[] = [], waves = new Map<WaveTree, number>(), blocked = new Map<Trunk, boolean>(), posts = new Set<object>(), haunts = new Set<object>();
  let welcomes = 0, thick = 0, twice = 0;
  const planting = new Planting({
    kinds: plan.kinds, fields, trees, plants, flowers, keep: [], below: () => 0, green: () => 1, aloft: (at) => at.y > 3,
    waves: { welcome: (t, s) => { welcomes++; waves.set(t, s); }, leave: (t) => { waves.delete(t); } },
    post: (_x, _y, _z, r) => { const p = { grow: (radius: number) => { thick = Math.max(thick, radius); }, remove: () => { if (!posts.delete(p)) twice++; } }; thick = Math.max(thick, r); posts.add(p); return p; },
    block: (t, gone, aloft) => { if (gone ? blocked.get(t) !== aloft || !blocked.delete(t) : blocked.has(t)) twice++; if (!gone) blocked.set(t, aloft); },
    haunt: () => { const h = {}; haunts.add(h); return () => { if (!haunts.delete(h)) twice++; }; },
  });
  const camera = new PerspectiveCamera(60, 1.6, 0.1, 500), frustum = new Frustum(), lamp = new Vector3(0.3, 0.8, 0.2);
  camera.position.set(0, 6, 30); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  frustum.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
  const drawn = () => { fields.forEach((f) => f.update(camera, frustum, null, lamp)); return shapes.reduce((n, g) => n + g.instanceCount, 0); };
  const away = { x: 99, y: 0, z: 99 }, sow = (name: string, x: number, z: number, y = 0, age = 0) => planting.plant({ kind: name, x, y, z, yaw: 0, hue: 0.4, own: 0.5, age });
  const live = (seconds: number, feet = away, pace = 1) => { for (let t = 0; t < seconds; t += DT) planting.update(DT, feet, DT * pace); };

  sow('tree1', 0, 0); sow('bell0', 2, 0); sow('lantern0', 5, 0, 4);
  check(planting.count === 3 && plants.length === 3 && trees.length === 0 && flowers.length === 1 && [...blocked.values()].sort().join() === 'false,true' && drawn() === 3, 'three seeds: all are drawn, animals know of the tree on the ground and of the one on the floating rock');
  check(plants[0].height < 0.05 && posts.size === 0, 'a seed is tiny, and nobody bumps into it');
  live(P.sproutSeconds + 0.5);
  check(plants[0].height > 0.5 && plants[0].height < 1 && plants[1].height > 0.2 && Math.abs(flowers[0].y - plants[1].height) < 1e-6, `sprouts after ${P.sproutSeconds} s: tree ${plants[0].height.toFixed(2)} m, flower ${plants[1].height.toFixed(2)} m`);
  live(20, { x: 0, y: 0, z: 0 }, 60);
  check(posts.size === 1 && trees.length === 1, 'while someone stands where a sapling grows, its trunk lets them through');
  live(1.2);
  check(posts.size === 2 && trees.length === 2 && plants.length === 1 && trees.every((t) => t.trunk > 0.05), 'once they are gone, it is solid, and a tree like the others');
  live(35, away, 60);
  const [oak] = trees.filter((t) => t.y === 0), full = kind('tree1').height * fullScale(kind('tree1'), 0.5);
  check(Math.abs(oak.height - full) < 1e-6 && [...waves.values()].every((s) => s === 1) && waves.size === 2 && haunts.size === 3, `grown: ${oak.height.toFixed(1)} m, light of its own, moths visit`);
  const mesh = shapes[plan.kinds.findIndex((k) => k.name === 'tree1')].getAttribute('iMore'); drawn();
  check(Math.abs(mesh.getX(0) - full) < 1e-3, 'and is drawn at that height');
  const calls = welcomes; live(5); check(welcomes === calls, 'what is grown costs nothing more');
  check(planting.owns(oak) && !planting.owns({ ...oak }), 'only what was planted belongs to the player');

  check(planting.takeBack(oak, 0.5) === null && planting.count === 3, 'a hand laid on it folds it, slowly');
  planting.update(DT, away); planting.update(DT, away); live(1.5);
  check(planting.count === 3 && Math.abs(oak.height - full) < 1e-6, 'let go early, it opens again');
  let seed: string | null = null, frames = 0;
  while (!seed && frames++ < 200) { seed = planting.takeBack(oak, DT); planting.update(DT, away); }
  check(seed === 'tree1' && Math.abs(frames * DT - P.back) < 0.1, `held for ${(frames * DT).toFixed(1)} s it is a seed again: ${seed}`);
  check(planting.count === 2 && trees.length === 1 && [...blocked.values()].join() === 'true' && posts.size === 1 && waves.size === 1 && haunts.size === 2 && drawn() === 2, 'nothing of it is left behind');
  const kept = planting.sown; planting.clear();
  check(planting.count === 0 && !trees.length && !plants.length && !flowers.length && !waves.size && !blocked.size && !posts.size && !haunts.size && drawn() === 0 && twice === 0, 'the forest forgets all of it, and each thing only once');
  for (const s of recall(JSON.parse(JSON.stringify(kept)), plan.kinds, 1e5)) planting.plant(s);
  check(planting.count === 2 && posts.size === 1 && trees.length === 1 && drawn() === 2, 'the next visit finds it grown and solid from the first moment');
  planting.clear();

  // Everything there is room for, in all kinds, planted and taken back at random.
  const names = [...new Set(plan.kinds.map((k) => heir(k.name, 0.3)).filter((n): n is string => !!n))];
  let n = 0, slow = 0;
  for (let i = 0; i < 400; i++) {
    const name = names[i % names.length], at = { x: (n % 7) * 3 - 9, y: 0, z: Math.floor(n / 7) * -3 };
    if (planting.refuse(name, at) === null) sow(name, at.x, at.z, 0, (i * 137) % 2500);
    n = (n + 1) % 49;
    if (i % 5 === 4) { const own = [...plants, ...trees][(i * 31) % (plants.length + trees.length)]; while (planting.owns(own) && !planting.takeBack(own, 0.2)); }
    const before = worked(); planting.update(DT, away, i % 9 ? DT : 30); slow = Math.max(slow, worked() - before);
  }
  check(planting.count <= P.most && planting.count === plants.length + trees.length && blocked.size === planting.sown.filter((s) => kind(s.kind).trunk > 0).length && twice === 0, `400 times planted or taken back: ${planting.count} grow, all lists agree`);
  check(slow < 4, `never holds up a frame (${slow.toFixed(2)} ms at most)`);
  planting.clear(); check(!waves.size && !blocked.size && !posts.size && !haunts.size && !plants.length && !trees.length && !flowers.length && drawn() === 0, 'and all of it can go');
}

if (mine()) {
  // ---------------------------------------------------------- forests from before the lake
  const plants: Plant[] = [], trees: Plant[] = [], field = { add() {}, grow() {}, remove() {}, ring() {} }, { water, most } = P.moves, height = (x: number, z: number) => land.height(x, z);
  const planting = new Planting({
    kinds: plan.kinds, fields: plan.kinds.map(() => field), trees, plants, flowers: [], keep: [], below: (at) => height(at.x, at.z), green: (at) => land.fertility(at.x, at.z), aloft: () => false,
    waves: { welcome() {}, leave() {} }, post: () => ({ grow() {}, remove() {} }), block() {}, haunt: () => () => {},
  });
  check(water === CONFIG.world.fen.water, 'both know how high the lake stands');
  const old = (i: number, x: number, z: number, y: number): Sown => ({ kind: i % 3 ? 'bell0' : 'tree1', x, y, z, yaw: 0, hue: 0.4, own: (i * 0.37) % 1, age: 5000 });
  // Ground of the old wetland, all over the valley, where now are water, shores and towers.
  const valleyWide = Array.from({ length: 36 }, (_, i) => old(i, -45 + (i % 9) * 20, -84 - Math.floor(i / 9) * 29, -11.7));
  planting.restore(valleyWide);
  const after = planting.sown, moved = after.map((s, i) => Math.hypot(s.x - valleyWide[i].x, s.z - valleyWide[i].z)), sunk = valleyWide.filter((s) => height(s.x, s.z) < water).length;
  check(sunk > 10 && after.length === 36, `${sunk} of ${after.length} plants of an old forest would stand in the lake`);
  check(after.every((s) => s.y > water + 0.05 && s.y < water + 5 && Math.abs(s.y - height(s.x, s.z)) < 0.07), 'now all of them stand on dry ground');
  check(Math.max(...moved) < most, `and none is further than ${Math.max(...moved).toFixed(0)} m from its old place (${(moved.reduce((a, b) => a + b, 0) / 36).toFixed(1)} m on average)`);
  check(after.every((a, i) => after.every((b, k) => k <= i || Math.hypot(a.x - b.x, a.z - b.z) > P.room.small * 0.99)), 'nor on top of another');
  planting.clear();
  const elsewhere = [old(1, 4, 26, height(4, 26)), old(1, 20, -150, 34), old(0, 110, -60, height(110, -60))];
  planting.restore(elsewhere);
  check(JSON.stringify(planting.sown) === JSON.stringify(elsewhere), 'plants on the terraces, on the heath and up in the air stay where they are');
  planting.clear();
  // And all over the Windmoor as it was before version 1.18, almost flat.
  for (const t of plan.plants.filter((p) => plan.kinds[p[9]].trunk > 0 && p[0] > P.moves.moor - 5)) trees.push({ x: t[0], y: t[1], z: t[2], kind: 'tree', species: 'tree', individual: 0, height: 9, radius: 3, trunk: plan.kinds[t[9]].trunk * t[4] });
  const moor = Array.from({ length: 36 }, (_, i) => old(i, 88 + (i % 9) * 9.5, -24 + Math.floor(i / 9) * 19, 31)), water2 = watercourse();
  planting.restore(moor);
  const now = planting.sown, wet = (s: { x: number; z: number }) => (water2.surface(s.x, s.z)?.y ?? -99) > height(s.x, s.z) - 0.02, far = now.map((s, i) => Math.hypot(s.x - moor[i].x, s.z - moor[i].z));
  check(moor.filter(wet).length > 0 && now.length === 36 && !now.some(wet) && now.every((s) => Math.abs(s.y - height(s.x, s.z)) < 0.07), `${moor.filter(wet).length} of ${now.length} plants on the old Windmoor would stand in its lake, and now all are on dry ground`);
  check(Math.max(...far) < 24 && far.filter((d) => d < 0.01).length > 14, `${far.filter((d) => d < 0.01).length} of them stay, and none moves further than ${Math.max(...far).toFixed(0)} m`);
  const stable = JSON.stringify(now);
  planting.clear(); planting.restore(now);
  check(JSON.stringify(planting.sown) === stable, 'on the next visit they stay where they are');
}

const calm = new Calm(), visitor: Visitor = { x: 300, y: 0, z: 300, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' };
/** Trees around some animals, one of them right where each stands, as many and as close together as the rules allow. */
const thicket = (all: readonly { x: number; z: number }[]): Trunk[] => {
  const wood: Trunk[] = [];
  for (const { x, z } of all.slice(0, 3)) for (const [dx, dz] of [[0, 0], [2.9, 0.4], [-1.2, 2.8], [-2.7, -1.2], [1.1, -2.9]]) { const t = { x: x + dx, z: z + dz, r: 0.3 }; if (wood.length < P.trees && wood.every((w) => Math.hypot(w.x - t.x, w.z - t.z) > P.room.tree)) wood.push(t); }
  return wood;
};

if (mine()) {
  // ---------------------------------------------------------- grazers among planted trees
  const terraces = new Paths(land, obstacles), wide = new Paths(land, obstacles, EVERYWHERE), herd = new Herd(land, terraces, wide), all = herd.everyone;
  const spots = Array.from({ length: 400 }, (_, i) => ({ x: 22 + ((i % 20) - 10) * 0.7, z: 22 + (Math.floor(i / 20) - 10) * 0.7 })), open = () => spots.map(({ x, z }) => `${Number(terraces.free(x, z))}${Number(wide.free(x, z))}`).join(''), before = open();
  const wood = thicket(all), block = (gone: boolean) => { for (const t of wood) for (const p of [terraces, wide]) if (gone) p.unblock(t); else p.block(t); for (const g of all) g.reconsider(); };
  block(false);
  check(open() !== before, `${wood.length} trees around the herd close some ground to it`);
  const from = all.map((g) => ({ x: g.x, z: g.z })), far = all.map(() => 0), out = all.map(() => false);
  let near = 9, slow = 0;
  for (let t = 0; t < 150; t += DT) {
    calm.update(DT, 0, false);
    const start = worked(); herd.update(DT, visitor, visitor); slow = Math.max(slow, worked() - start);
    all.forEach((g, i) => {
      far[i] = Math.max(far[i], Math.hypot(g.x - from[i].x, g.z - from[i].z));
      const gap = Math.min(...wood.map((w) => Math.hypot(w.x - g.x, w.z - g.z) - w.r));
      if (gap > (i < 2 ? 1 : 0.5)) out[i] = true;
      if (out[i]) near = Math.min(near, gap);
    });
  }
  check(far.every((d) => d > 4) && out.every(Boolean), `each finds its way out of the thicket and goes on (${far.map((d) => d.toFixed(0)).join(', ')} m)`);
  check(near > 0.1, `and then walks around the trunks (${near.toFixed(2)} m)`);
  check(slow < 20, `never holds up a frame for long (${slow.toFixed(1)} ms at most)`);
  block(true);
  check(open() === before, 'when the trees are gone, all ways are open as before');
}

if (mine()) {
  // ---------------------------------------------------------- the animals of the fen and the heath among planted trees
  const level = (x: number, z: number) => watercourse().surface(x, z)?.y ?? -Infinity, breeze = { direction: { value: new Vector2(0.8, 0.6) }, gustAt: () => 0.3 };
  for (const [what, S] of [['reedstriders', new Striders(land, level, obstacles)], ['tumblers', new Tumblers(land, level, obstacles, breeze)]] as const) {
    const all: readonly { x: number; z: number }[] = S.all, { range } = S, { home } = range, count = () => { let n = 0; for (let x = -home.radius; x < home.radius; x += 0.7) for (let z = -home.radius; z < home.radius; z += 0.7) n += Number(range.free(home.x + x, home.z + z)); return n; }, before = count();
    const wood = thicket(all), from = all.map((a) => ({ x: a.x, z: a.z })), far = all.map(() => 0), out = all.map(() => false);
    for (const t of wood) range.block(t);
    Object.assign(visitor, { x: home.x + home.radius * 0.8, z: home.z, y: land.height(home.x + home.radius * 0.8, home.z) });
    const less = count();
    let near = 9;
    // Some of them like to rest and drink for a long while first.
    for (let t = 0; t < 150 || (t < 1200 && far.some((d) => d < 2.5)); t += DT) {
      S.update(DT, visitor);
      all.forEach((a, i) => {
        far[i] = Math.max(far[i], Math.hypot(a.x - from[i].x, a.z - from[i].z));
        const gap = Math.min(...wood.map((w) => Math.hypot(w.x - a.x, w.z - a.z) - w.r));
        if (gap > 0.6) out[i] = true;
        if (out[i]) near = Math.min(near, gap);
      });
    }
    check(less < before && far.every((d) => d > 2.5), `${what}: each finds its way out of a thicket (${far.map((d) => d.toFixed(0)).join(', ')} m)`);
    check(near > 0.1, `${what}: and does not walk through trunks (${near.toFixed(2)} m)`);
    for (const t of wood) range.block(t, true);
    check(count() === before, `${what}: when the trees are gone, all their ground is free again`);
  }
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
