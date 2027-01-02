// Grows and places every plant: node tools/bake-forest.ts   (run it after bake-terrain.ts)
//
//  forest.glb   wood meshes with three LODs, and leaves as points that the game unfolds into fans
//  forest.json  where each plant stands, and simple colliders for the trunks
//  field.bin    a map of the ground for grass and shade: height, fertility, moisture, canopy (half floats, packed)
//
// `--shapes` only writes the meshes and the list of kinds. All plants stay where they are, and so does everything that depends on them.
import { readFile, stat, writeFile } from 'node:fs/promises';
import { Accessor, Document, NodeIO, Primitive } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import { CONFIG } from '../src/config.ts';
import { alongArch, archAt } from '../src/world/archPlan.ts';
import { fbm2, noise2, random } from '../src/world/noise.ts';
import { baseHeight, causewayDistance, clamp, CLIFFS, farRimDistance, fordAt, fordCut, heathDistance, inFen, poolAt, rampHalfLength, rampMask, rimDistance, shoreDistance, smooth, streamDistance, terraceEdge, valeDistance, wallDistance, watercourse } from '../src/world/terrainShape.ts';
import { raftSpots } from '../src/world/rafts.ts';
import { stoneSpots } from '../src/world/stoneCircle.ts';
import { GroundMap } from './groundMap.ts';
import { heroTree, pad } from './heroTree.ts';
import { growCushion, growElder, growGlobe, growLantern, growLily, growPads, growRaft, growParasol, growRush, growLandingLeaf, growSail, growStep, type SkinPlant } from './membranes.ts';
import { growBell, growFern, growReed, growTree, growVine, meshWood, type Leaf, type Plant, type Strand, type TreeSpec, type WoodDetail } from './plants.ts';

const W = CONFIG.world, F = CONFIG.forest;
const OUT = new URL('../public/assets/', import.meta.url).pathname, SHAPES = process.argv.includes('--shapes');
await MeshoptEncoder.ready;
const started = Date.now();
const log = (text: string) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)}s  ${text}`);
const io = () => new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const N = F.fieldSize, M = W.map, X0 = M.x - M.half, Z0 = M.z - M.half, CELL = (2 * M.half) / N;
const map = await GroundMap.read(OUT + 'terrain.glb', X0, Z0, N, N, CELL);
const sample = (g: Float32Array, x: number, z: number) => map.sample(g, x, z);
const groundY = (x: number, z: number) => map.sample(map.y, x, z);
log('ground map');

// ---------------------------------------------------------------- species

const hero = W.heroTree, heroY = groundY(hero.x, hero.z) - 0.1, heroGround = (x: number, z: number) => groundY(hero.x + x, hero.z + z) - heroY;
const seeded = (n: number) => random(F.seed + n * 131);
const heroSpec = heroTree(() => seeded(0), heroGround);

/** The old tree of the Windmoor: a short, thick trunk on a hill, and above it a roof of leaves that is wider than the tree is high. Long threads of blossoms hang from its edge. */
const old = W.heath.tree, oldY = groundY(old.x, old.z) - 0.1, oldGround = (x: number, z: number) => Math.max(groundY(old.x + x, old.z + z) - oldY, -5);
const oldSpec: TreeSpec = {
  strands: 9, fork: [-0.9, 4.7, 0.5], braid: 1.42, twist: 1.5, rootLength: 7.4, rootRadius: 0.66,
  pads: [
    pad(-0.8, 14, 0.2, 5.2, 1.5), pad(6.3, 12.3, 2.2, 4.5, 1.25), pad(-7.4, 12, 1.7, 4.5, 1.2), pad(1.2, 12.6, 6.7, 4.2, 1.15), pad(0.4, 12.7, -6.6, 4.3, 1.2), pad(7.6, 11, -4.6, 3.7, 1),
    pad(-6.3, 11.1, -5.5, 3.7, 1), pad(-5.6, 10.7, 7, 3.5, 0.95), pad(6.6, 10.3, 7.4, 3.2, 0.9), pad(11.4, 9.7, 0.6, 3.1, 0.85), pad(-11.6, 9.5, -1, 3.2, 0.85), pad(-10.4, 8.3, 4.6, 2.2, 0.6), pad(3.6, 8.9, -10.2, 2.5, 0.7),
  ],
  leafSize: [0.32, 0.56], leavesPerTip: 7, attractorsPerSquareMetre: 6.2, hanging: 110, tipRadius: 0.016,
};

/** Blossom trees: round, soft crowns, more blossoms than leaves. */
const blossoms: TreeSpec[] = [
  // Cloud: low and wide.
  { strands: 3, fork: [0.35, 2.1, 0.1], braid: 0.21, twist: 1.9, rootLength: 1.4, rootRadius: 0.62, pads: [pad(0.3, 4.6, 0, 1.95, 1), pad(1.9, 3.8, 0.7, 1.4, 0.75), pad(-1.5, 3.9, 0.9, 1.45, 0.78), pad(0.2, 3.6, -1.7, 1.4, 0.7), pad(0.9, 3.3, 2, 1.1, 0.55)], leafSize: [0.14, 0.25], leavesPerTip: 7, attractorsPerSquareMetre: 17, hanging: 12, tipRadius: 0.008 },
  // Spray: taller, leaning, in three steps.
  { strands: 3, fork: [-0.5, 3, 0.2], braid: 0.19, twist: 2.4, rootLength: 1.2, rootRadius: 0.6, pads: [pad(-0.7, 6, 0.1, 1.75, 0.95), pad(1.1, 5, 0.6, 1.35, 0.72), pad(-2.1, 4.9, -0.7, 1.35, 0.7), pad(-0.2, 4.3, 1.7, 1.15, 0.6), pad(0.4, 4, -1.5, 1.05, 0.55)], leafSize: [0.14, 0.24], leavesPerTip: 7, attractorsPerSquareMetre: 18, hanging: 16, tipRadius: 0.008 },
];
/** Which share of its leaves is pink, white and violet, in the crown and on the hanging threads. All others are green. */
const TONES: Record<string, { crown: [number, number, number]; hangs: [number, number, number] }> = {
  oldtree0: { crown: [0, 0.03, 0.1], hangs: [0, 0.12, 0.84] },
  blossom0: { crown: [0.7, 0.08, 0], hangs: [0.8, 0.1, 0] },
  blossom1: { crown: [0.07, 0.7, 0], hangs: [0.05, 0.85, 0] },
};

/** The species of the fan trees. Each is drawn once; placement varies size, turn, lean and colour. */
const species: ((rnd: () => number) => TreeSpec)[] = [
  // Parasol: slender, with wide flat tiers.
  () => ({ strands: 3, fork: [0.25, 4.6, 0.1], braid: 0.2, twist: 2.6, rootLength: 1.3, rootRadius: 0.6, pads: [pad(0.4, 7.9, 0, 2.5, 0.55), pad(2, 6.2, 1.1, 1.5), pad(-1.7, 6.5, -0.9, 1.6), pad(0.3, 5.7, -2, 1.2)], leafSize: [0.17, 0.3], leavesPerTip: 6, attractorsPerSquareMetre: 15, hanging: 4, tipRadius: 0.008 }),
  // Stair: small pads climbing a leaning trunk.
  () => ({ strands: 3, fork: [1.2, 5.4, 0.4], braid: 0.24, twist: 3.2, rootLength: 1.6, rootRadius: 0.62, pads: [pad(1.6, 9.6, 0.5, 1.7), pad(3, 7.9, 1, 1.45), pad(-0.4, 7.4, 1.4, 1.5), pad(2.1, 6.5, -1.7, 1.4), pad(-1.2, 5.6, -0.9, 1.25), pad(2.9, 5.1, 2, 1.05)], leafSize: [0.17, 0.3], leavesPerTip: 6, attractorsPerSquareMetre: 15, hanging: 6, tipRadius: 0.008 }),
  // Weeper: a low dome with many hanging threads.
  () => ({ strands: 4, fork: [-0.2, 2.9, 0.2], braid: 0.27, twist: 1.6, rootLength: 1.5, rootRadius: 0.65, pads: [pad(0, 5.6, 0, 1.9), pad(1.9, 4.9, 0.6, 1.4), pad(-1.7, 4.9, 1, 1.45), pad(-0.6, 4.7, -1.9, 1.4)], leafSize: [0.18, 0.3], leavesPerTip: 6, attractorsPerSquareMetre: 15, hanging: 34, tipRadius: 0.008 }),
  // Vase: opens low into spreading stems.
  () => ({ strands: 5, fork: [0, 1.5, 0], braid: 0.3, twist: 0.9, rootLength: 1.4, rootRadius: 0.55, pads: [pad(2.1, 5.2, 0.4, 1.45), pad(0.5, 6.4, -1.7, 1.55), pad(-1.9, 5.6, -0.8, 1.4), pad(-1.1, 4.7, 1.8, 1.3), pad(0.8, 7.1, 0.7, 1.5)], leafSize: [0.17, 0.29], leavesPerTip: 6, attractorsPerSquareMetre: 15, hanging: 8, tipRadius: 0.008 }),
  // Lantern: young, with one round crown.
  () => ({ strands: 2, fork: [0.1, 2.2, 0], braid: 0.12, twist: 3, rootLength: 0.8, rootRadius: 0.6, pads: [pad(0.15, 3.9, 0, 1.15, 0.7), pad(0.9, 2.9, 0.5, 0.7, 0.3)], leafSize: [0.16, 0.26], leavesPerTip: 6, attractorsPerSquareMetre: 20, hanging: 3, tipRadius: 0.006 }),
  // Those of the lake come last. Bough: leans far out over the water, with a broad flat crown and long threads that nearly touch it.
  () => ({ strands: 5, fork: [2.7, 4.5, 0.2], braid: 0.4, twist: 2.1, rootLength: 2.7, rootRadius: 0.68, pads: [pad(5.5, 7.4, 0.4, 2.7, 0.5), pad(2.6, 8.5, -1.7, 2.35, 0.55), pad(1.5, 7.7, 2.3, 1.95, 0.45), pad(-1.3, 6.7, -0.5, 1.6, 0.4), pad(7.9, 6.2, -1.3, 1.5, 0.35), pad(4.5, 6.3, 3.1, 1.35, 0.35)], leafSize: [0.2, 0.35], leavesPerTip: 6, attractorsPerSquareMetre: 9.5, hanging: 52, threads: 1.75, tipRadius: 0.009 }),
  // Umbrella: tall and bare below, with a flat roof of leaves.
  () => ({ strands: 4, fork: [0.5, 7.6, -0.2], braid: 0.27, twist: 3, rootLength: 1.9, rootRadius: 0.64, pads: [pad(0.6, 10.4, -0.1, 2.5, 0.42), pad(3, 9.4, 1, 1.75, 0.36), pad(-2, 9.6, -1.1, 1.8, 0.36), pad(-0.2, 9, 2.4, 1.45, 0.32), pad(1.4, 9.2, -2.5, 1.35, 0.3)], leafSize: [0.2, 0.34], leavesPerTip: 6, attractorsPerSquareMetre: 10, hanging: 16, tipRadius: 0.009 }),
];

interface Kind { name: string; plant: Plant; detail: WoodDetail[] }
const TREE = [{ minRadius: 0, sides: 12, step: 0.34 }, { minRadius: 0.018, sides: 7, step: 0.8 }, { minRadius: 0.032, sides: 6, step: 1.5 }, { minRadius: 0.042, sides: 3, step: 1.8 }];
/** The big trees of the lake: longer steps, and no twigs that are thinner than their leaves are thick. Their threads stay. */
const LAKE = [{ minRadius: 0.0105, sides: 9, step: 0.5, threads: true }, TREE[1], { minRadius: 0.044, sides: 5, step: 2 }, { minRadius: 0.06, sides: 3, step: 2.4 }];
const SMALL = [{ minRadius: 0, sides: 14, step: 0.2 }, { minRadius: 0, sides: 3, step: 0.6 }];
const kinds: Kind[] = [
  { name: 'hero', plant: growTree(heroSpec, seeded(0), heroGround), detail: [{ minRadius: 0, sides: 13, step: 0.42, fine: { sides: 11, step: 0.8 } }, { minRadius: 0.022, sides: 7, step: 1 }, { minRadius: 0.06, sides: 5, step: 1.5, fine: { sides: 5, step: 1.5, skip: 2 } }] },
  ...species.map((make, i): Kind => ({ name: `tree${i}`, plant: growTree(make(seeded(20 + i)), seeded(10 + i), () => 0), detail: i < 5 ? TREE : LAKE })),
  ...[0, 1].map((i): Kind => ({ name: `fern${i}`, plant: growFern(seeded(30 + i)), detail: SMALL })),
  ...[0, 1].map((i): Kind => ({ name: `reed${i}`, plant: growReed(seeded(40 + i)), detail: SMALL })),
  ...[0].map((i): Kind => ({ name: `bell${i}`, plant: growBell(seeded(50 + i)), detail: SMALL })),
  ...[0, 1].map((i): Kind => ({ name: `vine${i}`, plant: growVine(seeded(60 + i)), detail: SMALL })),
  { name: 'oldtree0', plant: growTree(oldSpec, seeded(61), oldGround), detail: [{ minRadius: 0, sides: 11, step: 0.5 }, { minRadius: 0.026, sides: 7, step: 1.1 }, { minRadius: 0.062, sides: 5, step: 1.7 }] },
  ...blossoms.map((spec, i): Kind => ({ name: `blossom${i}`, plant: growTree(spec, seeded(63 + i), () => 0), detail: TREE })),
];
log('grown');

/** Plants of the new regions: one skin each (see membranes.ts). */
const skins: { name: string; plant: SkinPlant }[] = [
  { name: 'lantern0', plant: growLantern(() => seeded(70), { height: 6.2, cap: 2.7, sides: 2 }) },
  { name: 'lantern1', plant: growLantern(() => seeded(71), { height: 8.4, cap: 3.3, sides: 3 }) },
  { name: 'elder0', plant: growElder(() => seeded(72)) },
  { name: 'pads0', plant: growPads(() => seeded(73), false) },
  { name: 'pads1', plant: growPads(() => seeded(74), true) },
  { name: 'rush0', plant: growRush(() => seeded(75)) },
  { name: 'rush1', plant: growRush(() => seeded(76)) },
  { name: 'sail0', plant: growSail(() => seeded(80), { height: 5.4, sails: 7 }) },
  { name: 'sail1', plant: growSail(() => seeded(81), { height: 6.8, sails: 9 }) },
  { name: 'globe0', plant: growGlobe(() => seeded(82)) },
  { name: 'globe1', plant: growGlobe(() => seeded(83)) },
  { name: 'cushion0', plant: growCushion(() => seeded(84)) },
  { name: 'cushion1', plant: growCushion(() => seeded(85)) },
  { name: 'raft0', plant: growRaft(() => seeded(90)) },
  // The way up into the crown. The game sets them where they belong (src/world/crownPlan.ts).
  { name: 'step0', plant: growStep(() => seeded(91), 1) },
  { name: 'step1', plant: growLandingLeaf(() => seeded(92)) },
  { name: 'parasol0', plant: growParasol(() => seeded(93)) },
  // They grow on one of the floating rocks (src/world/skyPlan.ts), and in gardens. New kinds come last.
  { name: 'lily0', plant: growLily(() => seeded(94)) },
  // More leaves of the way up: those that point toward the trunk, and level ones.
  { name: 'step2', plant: growStep(() => seeded(95), -1) },
  { name: 'step3', plant: growStep(() => seeded(96), 0) },
];
const names = [...kinds.map((k) => k.name), ...skins.map((k) => k.name)];
/** Whether a kind has a trunk, or gives way easily. */
const kindOf = (k: number) => ([...kinds, ...skins][k].plant.trunk > 0 ? 'tree' : names[k].startsWith('vine') ? 'vine' : 'small');

// ---------------------------------------------------------------- placement

const { rocks, gone } = JSON.parse(await readFile(OUT + 'rocks.json', 'utf8')) as { rocks: number[][]; /** They have made way for the fords. */ gone: number[][] }, once = [...rocks, ...gone];
let rnd = random(F.seed + 1);
type Row = [x: number, y: number, z: number, yaw: number, scale: number, stretch: number, hue: number, sky: number, lean: number, kind: number];
const rows: Row[] = [];
const row = (kind: string, x: number, y: number, z: number, yaw: number, scale: number, stretch: number, hue: number, lean = 0) =>
  rows.push([x, y, z, yaw, scale, stretch, clamp(hue, 0, 1), sample(map.sky, x, z), lean, names.indexOf(kind)].map((v) => +v.toFixed(3)) as Row);
/** Neighbours share a colour, so the plants read as groves instead of confetti. */
const groveHue = (x: number, z: number) => clamp(0.14 + 1.9 * fbm2(x / 27 + 3, z / 27, 2, F.seed + 7) + (rnd() - 0.5) * 0.24, 0, 1);
const slopeAt = (x: number, z: number) => 1 - sample(map.up, x, z);
const rampNear = (x: number, z: number, margin: number) => CLIFFS.some((_, i) => rampMask(i, x, z) > 0.02 && Math.abs(z - terraceEdge(i, x, z)) < rampHalfLength(i) + margin);
const rockNear = (x: number, z: number, margin: number) => once.some((r) => r[3] > 0.4 && Math.hypot(r[0] - x, r[2] - z) < r[3] + margin);
const passNear = (x: number, z: number) => x > 58 && x < 92 && Math.abs(z - W.heath.pass.z) < 6;
/** Depth of the lake, as it was before there were fords. */
const wet = (x: number, z: number) => W.fen.water - groundY(x, z) - fordCut(x, z);

{
  // The terraces keep the plants they had before the land around them was opened up.
  const old = (JSON.parse(await readFile(new URL('./terraces.json', import.meta.url), 'utf8')) as { plants: (number | string)[][] }).plants;
  let moved = 0, lost = 0;
  for (const p of old) {
    const [x, y, z] = p as number[], kind = p[9] as string, off = groundY(x, z) - y, beyond = rimDistance(x, z) > 0 || wallDistance(x, z) > 0;
    let at = y;
    if (kind !== 'hero' && !kind.startsWith('vine') && (off < -0.35 || off > 1.2)) {
      if (!beyond) { lost++; continue; }
      at = groundY(x, z) - 0.6;
      moved++;
    }
    // A vine hangs from the edge itself, so any ground beside it will do.
    if (kind.startsWith('vine') && ![0, 1, 2, 3, 4, 5, 6, 7].some((q) => Math.abs(groundY(x + 0.6 * Math.cos(q * 0.785), z + 0.6 * Math.sin(q * 0.785)) - y) < 0.6)) { lost++; continue; }
    if (!beyond && (rampMask(CLIFFS.length - 1, x, z) > 0.6 && rimDistance(x, z) > -rampHalfLength(CLIFFS.length - 1) || passNear(x, z)) && !kind.startsWith('vine')) { lost++; continue; }
    rows.push([x, +at.toFixed(3), z, ...(p.slice(3, 9) as number[]), names.indexOf(kind)] as Row);
  }
  log(`terraces: ${rows.length} plants kept, ${moved} set on new ground, ${lost} made way for the new ramps`);
}

interface Region { x0: number; x1: number; z0: number; z1: number }
const FEN: Region = { x0: -112, x1: 136, z0: -206, z1: -60 };
const taken: [x: number, z: number, r: number][] = [];
/** Scatters one kind over a region. `gap` keeps plants of a kind apart; those with a `room` keep everything else out too. */
const scatter = (o: { name: string; variants: number; count: number; gap: number; room?: number; region: Region; chance: (x: number, z: number) => number; y?: (x: number, z: number) => number; scale: () => number; yaw?: (x: number, z: number) => number; steep?: number }) => {
  const placed: [number, number][] = [], R = o.region;
  for (let n = 0; n < 200000 && placed.length < o.count; n++) {
    const x = R.x0 + rnd() * (R.x1 - R.x0), z = R.z0 + rnd() * (R.z1 - R.z0);
    if (slopeAt(x, z) > (o.steep ?? 0.2) || rnd() > o.chance(x, z)) continue;
    if (placed.some((p) => Math.abs(p[0] - x) < o.gap && Math.hypot(p[0] - x, p[1] - z) < o.gap) || taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + (o.room ?? 0))) continue;
    placed.push([x, z]);
    if (o.room) taken.push([x, z, o.room]);
    row(o.variants ? `${o.name}${Math.floor(rnd() * o.variants)}` : o.name, x, o.y?.(x, z) ?? groundY(x, z) - 0.02, z, o.yaw?.(x, z) ?? rnd() * 6.283, o.scale(), 0.88 + rnd() * 0.28, groveHue(x, z) + (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.12);
  }
  log(`${o.name}: ${placed.length}/${o.count}`);
};

// ---- the Lowfen
const E = W.fen.elder;
row('elder0', E.x, groundY(E.x, E.z) - 0.05, E.z, 0.6, 1, 1, 0.35);
taken.push([E.x, E.z, 5.4]);
{
  // Room for what stands or happens at a fixed place: the carved stone and those who look at it, lamps, landings, ways down, and good views.
  const { mist } = CONFIG.carved.at, face = (mist.yawDeg * Math.PI) / 180, { elder, west, bay, far } = CONFIG.lamps.at, { outside } = W.deep;
  taken.push([mist.x, mist.z, 2.1], ...[1.8, 3.4, 5].map((d): [number, number, number] => [mist.x + Math.sin(face) * d, mist.z + Math.cos(face) * d, 1.3]));
  for (const s of [elder, west, bay, far]) taken.push([s.x, s.z, 1.3]);
  for (const l of CONFIG.ride.landings) if (inFen(l.x, l.z)) taken.push([l.x, l.z, 1.6]);
  taken.push([outside.x, outside.z, 1.4], [W.fen.shade[0], W.fen.shade[1], 1.6], [CONFIG.finds.at.print[0], CONFIG.finds.at.print[1], 1.7], [-30, -180, 2.6], [6, -122, 1.2]);
}
/** Metres to the way of the great sky ray, where it glides low over the lake. Nothing tall grows there. */
const glideNear = (x: number, z: number): number => {
  const { tour } = CONFIG.ride;
  let best = Infinity;
  for (let i = 0; i + 1 < tour.length; i++) {
    const [ax, ay, az] = tour[i], [bx, by, bz] = tour[i + 1], t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
    if (ay + (by - ay) * t < 7) best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
  }
  return best;
};
/** Metres to the line of the great arch, seen from above. */
const archNear = (x: number, z: number): number => { const p = archAt(alongArch(x, z)); return Math.hypot(p.x - x, p.z - z); };
{
  // Trees on the heads of the towers. Those beyond the far rim stand outside the map.
  const top = (x: number, z: number) => (z > Z0 + 2 ? groundY(x, z) : baseHeight(x, z));
  for (const s of W.spires) if (s.canyon && s.x < 200) {
    const n = s.r > 6 ? 3 : 2, turn = rnd() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = turn + i * (6.283 / n) + rnd() * 0.6, off = i ? s.r * (0.3 + 0.14 * rnd()) : s.r * 0.12, x = s.x + Math.cos(a) * off, z = s.z + Math.sin(a) * off, y = top(x, z);
      if (y < s.top - 5 || archNear(x, z) < 8) continue;
      row(`tree${[0, 6, 3, 1][Math.floor(rnd() * 4)]}`, x, y - 0.35, z, rnd() * 6.283, (0.5 + 0.3 * rnd()) * Math.min(1.15, 0.7 + s.r / 18), 1, groveHue(x, z), (rnd() - 0.5) * 0.12);
    }
  }
}
/** The direction in which the lake lies, and how far out the water goes there. */
const toLake = (x: number, z: number): { yaw: number; open: number } => {
  let yaw = 0, open = 0;
  for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283, dx = Math.cos(a), dz = Math.sin(a), far = [3, 6, 9, 13].reduce((s, d) => s + clamp(-shoreDistance(x + dx * d, z + dz * d), -2, 5), 0); if (far > open) { open = far; yaw = Math.atan2(-dz, dx); } }
  return { yaw, open };
};
// The first ones are chosen for the view from the slopes that lead down, and from the ways.
for (const [x, z, scale] of F.fen.boughs) { row('tree5', x, groundY(x, z) - 0.12, z, toLake(x, z).yaw, scale, 1, groveHue(x, z)); taken.push([x, z, 2.2]); }
const airy = (x: number, z: number) => glideNear(x, z) > 7.5;
const fenOpen = (x: number, z: number) => inFen(x, z) && wallDistance(x, z) < -0.6 && farRimDistance(x, z) < -2 && !rampNear(x, z, 0.5) && !rockNear(x, z, 0.1);
scatter({
  name: 'tree5', variants: 0, count: F.fen.leaning, gap: 15, room: 2, region: FEN, scale: () => 0.72 + 0.4 * rnd(), yaw: (x, z) => toLake(x, z).yaw + (rnd() - 0.5) * 0.5,
  chance: (x, z) => { const d = shoreDistance(x, z); return fenOpen(x, z) && airy(x, z) && d > 0.6 && d < 2.6 && causewayDistance(x, z) > 2.2 && !rockNear(x, z, 0.7) && rimDistance(x, z) > 4 && Math.hypot(x - E.x, z - E.z) > 13 && toLake(x, z).open > 11 ? 0.5 : 0; },
  y: (x, z) => groundY(x, z) - 0.12,
});
scatter({
  name: 'tree6', variants: 0, count: F.fen.umbrellas, gap: 6.5, room: 1.4, region: FEN, scale: () => 0.66 + 0.42 * rnd(),
  chance: (x, z) => (fenOpen(x, z) && airy(x, z) && shoreDistance(x, z) > 1.8 && causewayDistance(x, z) > 2.8 && !rockNear(x, z, 0.6) && Math.hypot(x - E.x, z - E.z) > 13 ? 0.15 + smooth(-0.1, 0.3, fbm2(x / 19, z / 19, 2, F.seed + 55)) : 0),
  y: (x, z) => groundY(x, z) - 0.1,
});
scatter({
  name: 'tree', variants: 5, count: F.fen.trees, gap: 4.4, room: 1.1, region: FEN, scale: () => 0.7 + 0.4 * rnd(),
  chance: (x, z) => (fenOpen(x, z) && airy(x, z) && shoreDistance(x, z) > 1 && causewayDistance(x, z) > 2.5 && !rockNear(x, z, 0.5) && Math.hypot(x - E.x, z - E.z) > 12 ? 0.1 + smooth(-0.1, 0.35, fbm2(x / 16 + 9, z / 16, 2, F.seed + 56)) : 0),
  y: (x, z) => groundY(x, z) - 0.08,
});
scatter({
  name: 'lantern', variants: 2, count: F.fen.lanterns, gap: F.fen.spacing, room: 1.1, region: FEN, scale: () => 0.58 + 0.62 * rnd() ** 1.3,
  chance: (x, z) => (fenOpen(x, z) && airy(x, z) && wet(x, z) < 0.55 && wet(x, z) > -0.95 && causewayDistance(x, z) > 2.8 && !rockNear(x, z, 0.9) && poolAt(x, z).inside < 0.15 && rimDistance(x, z) > 7 && Math.hypot(x - E.x, z - E.z) > 12 ? smooth(-0.25, 0.3, fbm2(x / 24, z / 24, 2, F.seed + 51)) : 0),
  y: (x, z) => groundY(x, z) - 0.05,
});
scatter({
  name: 'pads', variants: 2, count: F.fen.pads, gap: 1.5, region: FEN, scale: () => 0.75 + 0.7 * rnd(),
  chance: (x, z) => (inFen(x, z) && wet(x, z) > 0.24 && wallDistance(x, z) < -1 && !rockNear(x, z, 0.8) && streamDistance(x, z) > 2.5 ? smooth(0, 0.35, noise2(x / 9, z / 9, F.seed + 61)) : 0),
  y: () => W.fen.water + 0.012,
});
scatter({
  name: 'rush', variants: 2, count: F.fen.rushes, gap: 0.55, region: FEN, scale: () => 0.75 + 0.6 * rnd(),
  chance: (x, z) => (fenOpen(x, z) && causewayDistance(x, z) > 1.1 ? smooth(0.42, 0.25, wet(x, z)) * smooth(-0.2, -0.05, wet(x, z)) * smooth(-0.05, 0.3, noise2(x / 6.5, z / 6.5, F.seed + 71)) : 0),
});

// A thick green edge along the water: ferns in the shade, bell flowers in the light, reeds with their feet in the lake.
scatter({
  name: 'fern', variants: 2, count: F.fen.ferns, gap: 0.62, region: FEN, scale: () => 0.9 + 0.75 * rnd(),
  chance: (x, z) => (fenOpen(x, z) && shoreDistance(x, z) > 0.4 && causewayDistance(x, z) > 1.7 ? Math.max(0.9 * smooth(0.02, 0.35, noise2(x / 7, z / 7, F.seed + 111)), rockNear(x, z, 0.6) ? 0.8 : 0) : 0),
});
scatter({
  name: 'bell', variants: 1, count: F.fen.bells, gap: 0.5, region: FEN, scale: () => 0.85 + 0.6 * rnd(),
  chance: (x, z) => (fenOpen(x, z) && shoreDistance(x, z) > 0.3 && causewayDistance(x, z) > 1.2 ? smooth(0.08, 0.4, noise2(x / 6, z / 6, F.seed + 121)) : 0),
});
scatter({
  name: 'reed', variants: 2, count: F.fen.reeds, gap: 0.4, region: FEN, scale: () => 0.85 + 0.65 * rnd(),
  chance: (x, z) => { const d = shoreDistance(x, z); return inFen(x, z) && wallDistance(x, z) < -0.8 && !rockNear(x, z, 0.05) && !rampNear(x, z, 0.5) && d < 0.15 && d > -2.4 && causewayDistance(x, z) > 1.5 ? smooth(0.05, 0.32, noise2(x / 5.5, z / 5.5, F.seed + 131)) : 0; },
});

/** Hangs curtains over cliffs: walks outward from random points until the ground drops away. Returns how many it has hung. */
const hang = (o: { count: number; tries: number; at: () => [number, number]; skip: (x: number, z: number) => boolean }): number => {
  let made = 0;
  const spots: [number, number][] = [];
  for (let n = 0; n < o.tries && made < o.count; n++) {
    const [x, z] = o.at();
    if (o.skip(x, z)) continue;
    if (rnd() > smooth(-0.15, 0.35, noise2(x / 12, z / 12, F.seed + 41))) continue;
    const a = rnd() * 6.283, dx = Math.cos(a), dz = Math.sin(a), y = groundY(x, z);
    let t = 0;
    while (t < 2.4 && groundY(x + dx * t, z + dz * t) > y - 0.5) t += 0.08;
    if (t >= 2.4 || t < 0.2) continue;
    // The steepest way down is the right way to face.
    let drop = 0, face = a;
    for (let q = -4; q <= 4; q++) {
      const b = a + q * 0.18, d = y - Math.max(groundY(x + Math.cos(b) * (t + 0.9), z + Math.sin(b) * (t + 0.9)), groundY(x + Math.cos(b) * (t + 1.5), z + Math.sin(b) * (t + 1.5)));
      if (d > drop) { drop = d; face = b; }
    }
    if (drop < 2.6) continue;
    const ex = x + Math.cos(a) * (t - 0.05), ez = z + Math.sin(a) * (t - 0.05);
    if (spots.some((s) => Math.hypot(s[0] - ex, s[1] - ez) < 1.35) || rows.some((r) => names[r[9]].startsWith('vine') && Math.hypot(r[0] - ex, r[2] - ez) < 1.35)) continue;
    spots.push([ex, ez]);
    row(`vine${Math.floor(rnd() * 2)}`, ex, groundY(ex, ez) + 0.02, ez, Math.atan2(Math.cos(face), Math.sin(face)), clamp((drop / 3.3) * (0.8 + rnd() * 0.5), 0.7, 2.1), 1, groveHue(ex, ez) + 0.1);
    made++;
  }
  return made;
};

// ---- the Windmoor. It draws from numbers of its own, so that nothing else moves when it changes.
{
  const shared = rnd, O = F.moor, H = W.heath, MOOR: Region = { x0: 82, x1: 182, z0: -54, z1: 74 };
  rnd = random(F.seed + 901);
  // The curtains on its cliffs toward the terraces and the bay stay where they were.
  const hung = (JSON.parse(await readFile(new URL('./heath.json', import.meta.url), 'utf8')) as { vines: (number | string)[][] }).vines;
  for (const p of hung) rows.push([...(p.slice(0, 9) as number[]), names.indexOf(p[9] as string)] as Row);
  row('oldtree0', old.x, oldY, old.z, 0, 1, 1, 0.42);
  // Room for the roots, the stones, the landing, the lamp, whatever lies on the ground, and the ways.
  const S = W.stones, L = CONFIG.lamps.at.heath, { song } = CONFIG.carved.at, face = (song.yawDeg * Math.PI) / 180, { bed, breath } = CONFIG.finds.at, land = CONFIG.ride.landings[3];
  const open: [x: number, z: number, r: number][] = [
    [old.x, old.z, 5.5], [S.x, S.z, S.radius + 2.4], [L.x, L.z, 2], [song.x, song.z, 2.1], ...[1.8, 3.4, 5].map((d): [number, number, number] => [song.x + Math.sin(face) * d, song.z + Math.cos(face) * d, 1.4]),
    [bed[0], bed[1], 2.2], [breath[0], breath[1], 2.4], [land.x, land.z, 3], ...CONFIG.ownLeaf.at.map(({ x, z }): [number, number, number] => [x, z, 2]), ...O.open,
  ];
  taken.push(...open);
  /** Metres to the nearest of the lines along which one looks out from the pass, over the lake and over the clouds. No crown stands there. */
  const view = (x: number, z: number) => Math.min(...O.views.map(([ax, az, bx, bz]) => { const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1); return Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z); }));
  const meres = W.pools.filter((p) => p.name === 'tarn' || p.name === 'mere'), shore = (x: number, z: number) => Math.min(...meres.map((p) => (Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) - 1) * Math.min(p.rx, p.rz)));
  const inland = (x: number, z: number, edge: number) => heathDistance(x, z) < -edge && valeDistance(x, z) < -edge && groundY(x, z) > 27 && poolAt(x, z).inside < 0.02 && streamDistance(x, z) > 1.1 && !passNear(x, z);
  const patch = (x: number, z: number, size: number, n: number) => fbm2(x / size, z / size, 2, F.seed + n);
  // Blossoms stand together in groves: along the lake, below the hill and where one comes in.
  for (const [x, z, scale, kind] of O.trees) { row(`blossom${kind}`, x, groundY(x, z) - 0.1, z, rnd() * 6.283, scale, 1, groveHue(x, z), (rnd() - 0.5) * 0.1); taken.push([x, z, 1.5]); }
  scatter({
    name: 'blossom', variants: 2, count: O.blossoms, gap: 4.6, room: 1.3, region: MOOR, scale: () => 0.72 + 0.5 * rnd(),
    chance: (x, z) => (inland(x, z, 4) && shore(x, z) > 1.2 && view(x, z) > 7 && !rockNear(x, z, 0.5) && !rampNear(x, z, 1) ? smooth(0.02, 0.3, patch(x, z, 15, 911)) : 0),
    y: (x, z) => groundY(x, z) - 0.1,
  });
  scatter({
    name: 'tree', variants: 5, count: O.trees5, gap: 7, room: 1.3, region: MOOR, scale: () => 0.6 + 0.32 * rnd(),
    chance: (x, z) => (inland(x, z, 3) && shore(x, z) > 2 && view(x, z) > 8 && !rockNear(x, z, 0.5) && x < 150 ? smooth(0.1, 0.35, patch(x, z, 17, 912)) : 0),
    y: (x, z) => groundY(x, z) - 0.1,
  });
  // Sails stand in the wind, near the edge and on the open heights. They all turn out of it alike.
  const wind = Math.atan2(-Math.cos((F.wind.towardsDeg * Math.PI) / 180), Math.sin((F.wind.towardsDeg * Math.PI) / 180));
  scatter({
    name: 'sail', variants: 2, count: O.sails, gap: 9, room: 1.5, region: MOOR, scale: () => 0.72 + 0.5 * rnd(), yaw: () => wind + (rnd() - 0.5) * 0.7,
    chance: (x, z) => (inland(x, z, 2.6) && shore(x, z) > 5 && view(x, z) > 5.5 && !rockNear(x, z, 0.8) ? smooth(-16, -5, Math.max(heathDistance(x, z), valeDistance(x, z))) * 0.8 + 0.06 : 0),
  });
  scatter({
    name: 'globe', variants: 2, count: O.globes, gap: 2.4, room: 0.5, region: MOOR, scale: () => 0.75 + 0.6 * rnd(),
    chance: (x, z) => (inland(x, z, 1.4) && shore(x, z) > 2 && !rockNear(x, z, 0.3) ? smooth(0.05, 0.4, patch(x, z, 12, 913)) : 0),
  });
  scatter({
    name: 'cushion', variants: 2, count: O.cushions, gap: 0.85, region: MOOR, scale: () => 0.7 + 0.75 * rnd(), steep: 0.3,
    chance: (x, z) => (inland(x, z, 0.5) && shore(x, z) > 0.5 && !rockNear(x, z, 0.1) ? Math.max(smooth(0.1, 0.42, patch(x, z, 8, 914)), rockNear(x, z, 0.7) ? 0.7 : 0, 0.5 * smooth(-4, -1, valeDistance(x, z))) : 0),
  });
  scatter({
    name: 'fern', variants: 2, count: O.ferns, gap: 0.8, region: MOOR, scale: () => 0.85 + 0.7 * rnd(), steep: 0.3,
    chance: (x, z) => { const d = shore(x, z); return inland(x, z, 1) && d > 0.5 && !rockNear(x, z, 0.05) ? Math.max(0.8 * smooth(9, 1, d) * smooth(-0.1, 0.25, patch(x, z, 7, 915)), rockNear(x, z, 0.6) ? 0.5 : 0, 0.7 * smooth(15, 7, Math.hypot(x - old.x, z - old.z)) * smooth(0, 0.3, patch(x, z, 6, 916))) : 0; },
  });
  scatter({
    name: 'bell', variants: 1, count: O.bells, gap: 0.55, region: MOOR, scale: () => 0.95 + 0.7 * rnd(),
    chance: (x, z) => (inland(x, z, 1) && shore(x, z) > 0.4 ? smooth(0.12, 0.4, patch(x, z, 9, 917)) : 0),
  });
  scatter({
    name: 'reed', variants: 2, count: O.reeds, gap: 0.45, region: MOOR, scale: () => 0.8 + 0.55 * rnd(),
    chance: (x, z) => { const d = shore(x, z); return heathDistance(x, z) < -2 && d < 0.35 && d > -1.5 && !rockNear(x, z, 0.05) ? smooth(0, 0.3, noise2(x / 5.5, z / 5.5, F.seed + 918)) : 0; },
  });
  const made = hang({ count: O.vines, tries: 200000, at: () => { const a = rnd() * 6.283, far = rnd() * 12; return rnd() < 0.3 ? [H.hill.x + Math.cos(a) * far, H.hill.z + Math.sin(a) * far] : [140 + rnd() * 44, -58 + rnd() * 134]; }, skip: (x, z) => groundY(x, z) < 26 || slopeAt(x, z) > 0.3 || heathDistance(x, z) > 2 || streamDistance(x, z) < 1.2 });
  log(`vines of the moor: ${hung.length} + ${made}/${O.vines}`);
  // The heads of the towers in the clouds. They stand outside the map.
  for (const s of W.spires) if (s.canyon && s.x > 200) {
    const n = s.r > 8 ? 4 : s.r > 6 ? 3 : 2, turn = rnd() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = turn + i * (6.283 / n) + rnd() * 0.6, off = i ? s.r * (0.3 + 0.16 * rnd()) : s.r * 0.12, x = s.x + Math.cos(a) * off, z = s.z + Math.sin(a) * off, y = baseHeight(x, z);
      if (y < s.top - 5) continue;
      const pink = rnd() < 0.5;
      row(pink ? `blossom${Math.floor(rnd() * 2)}` : `tree${[0, 6, 3][Math.floor(rnd() * 3)]}`, x, y - 0.35, z, rnd() * 6.283, (pink ? 1 : 0.55) + 0.35 * rnd(), 1, groveHue(x, z), (rnd() - 0.5) * 0.12);
    }
  }
  rnd = shared;
}

{
  // Hanging gardens on the cliffs of the fen.
  const made = hang({
    count: F.fen.vines, tries: 300000, at: () => [-106 + rnd() * 250, -214 + rnd() * 152],
    skip: (x, z) => groundY(x, z) < -9 || slopeAt(x, z) > 0.3 || rampNear(x, z, 1) || wallDistance(x, z) > 24 || groundY(x, z) > 40 || (rimDistance(x, z) < -6 && x < 64),
  });
  log(`vine: ${made}/${F.fen.vines}`);
}

{
  // Great pads across the pond, and a clearing for the singing stones. Small plants make way for both.
  const rafts = raftSpots(), S = W.stones, before = rows.length;
  const kept = rows.filter(([x, , z, , , , , , , k]) => !(kindOf(k) === 'small' && (rafts.some((r) => Math.hypot(r.x - x, r.z - z) < 1.9) || Math.hypot(S.x - x, S.z - z) < S.radius + 0.9)));
  rows.splice(0, rows.length, ...kept);
  const dry = rows.filter(([x, , z, , , , , , , k]) => !(fordAt(x, z) > (kindOf(k) === 'tree' ? 0.02 : 0.25) && !names[k].startsWith('pads')));
  log(`fords: ${rows.length - dry.length} plants made way`);
  rows.splice(0, rows.length, ...dry);
  for (const r of rafts) row('raft0', r.x, r.y, r.z, r.yaw, r.size, 1, 0.5);
  log(`rafts: ${rafts.length}, ${before - kept.length} small plants made way`);
}

// ---------------------------------------------------------------- field map

{
  const field = new Float32Array(N * N * 4);
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
    const o = k * N + i;
    field[o * 4] = Math.max(map.y[o], -40);
    field[o * 4 + 1] = map.y[o] < -14 ? 0 : smooth(0.8, 0.93, map.up[o]) * (1 - 0.9 * map.worn[o]) * (1 - map.crust[o]) ** 2;
    field[o * 4 + 2] = map.damp[o];
    const wet = watercourse().surface(X0 + (i + 0.5) * CELL, Z0 + (k + 0.5) * CELL);
    if (wet && wet.y > map.y[o] - 0.05) field[o * 4 + 1] = 0; // nothing sprouts under water
  }
  const each = (x: number, z: number, r: number, f: (o: number, d: number) => void) => {
    const i0 = Math.floor((x - r - X0) / CELL), i1 = Math.ceil((x + r - X0) / CELL), k0 = Math.floor((z - r - Z0) / CELL), k1 = Math.ceil((z + r - Z0) / CELL);
    for (let k = Math.max(0, k0); k <= Math.min(N - 1, k1); k++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
      const d = Math.hypot(X0 + (i + 0.5) * CELL - x, Z0 + (k + 0.5) * CELL - z);
      if (d < r) f(k * N + i, d / r);
    }
  };
  for (const s of stoneSpots(groundY)) each(s.x, s.z, 0.62, (o, d) => { field[o * 4 + 1] *= smooth(0.6, 1, d); });
  for (const r of rocks) each(r[0], r[2], r[3] * 1.05 + 0.2, (o, d) => { field[o * 4 + 1] *= smooth(0.55, 1, d); });
  for (const r of rows) {
    const skin = skins[r[9] - kinds.length];
    if (skin) {
      if (!skin.plant.trunk) continue;
      each(r[0], r[2], skin.plant.trunk * r[4] * 1.5 + 0.1, (o, d) => { field[o * 4 + 1] *= smooth(0.7, 1, d); });
      const off = skin.name.startsWith('sail') ? skin.plant.radius * 0.45 * r[4] : 0;
      each(r[0] + Math.cos(r[3]) * off, r[2] - Math.sin(r[3]) * off, skin.plant.radius * r[4] * 1.15, (o, d) => { field[o * 4 + 3] = 1 - (1 - field[o * 4 + 3]) * (1 - 0.6 * smooth(1, 0.3, d)); });
      continue;
    }
    const kind = kinds[r[9]];
    if (!/hero|tree|blossom/.test(kind.name)) continue;
    const number = Number(kind.name.slice(-1)), c = Math.cos(r[3]), s = Math.sin(r[3]), spec = kind.name === 'hero' ? heroSpec : kind.name === 'oldtree0' ? oldSpec : kind.name.startsWith('blossom') ? blossoms[number] : species[number](seeded(20 + number));
    each(r[0], r[2], kind.plant.trunk * r[4] * 1.5 + 0.1, (o, d) => { field[o * 4 + 1] *= smooth(0.7, 1, d); });
    for (const p of spec.pads) {
      const px = p.c[0] * r[4], pz = p.c[2] * r[4];
      each(r[0] + c * px + s * pz, r[2] - s * px + c * pz, p.r * r[4] * 1.6 + 0.8, (o, d) => { field[o * 4 + 3] = 1 - (1 - field[o * 4 + 3]) * (1 - 0.62 * smooth(1, 0.15, d)); });
    }
  }
  // Whoever reads beyond the map gets its last column. Above the valley of clouds nothing may grow there.
  for (let k = 0; k < N; k++) if (Math.abs(Z0 + (k + 0.5) * CELL - 10) < 90) { field[(k * N + N - 1) * 4] = Math.min(field[(k * N + N - 1) * 4], W.vale.clouds - 4); field[(k * N + N - 1) * 4 + 1] = 0; }
  const half = new Uint16Array(field.length), f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  for (let i = 0; i < field.length; i++) {
    f32[0] = field[i];
    const u = u32[0], e = ((u >>> 23) & 255) - 112;
    half[i] = ((u >>> 16) & 0x8000) | (e <= 0 ? 0 : e >= 31 ? 0x7bff : (e << 10) | ((u >>> 13) & 0x3ff));
  }
  const packed = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(half.buffer), N * N, 8);
  if (!SHAPES) await writeFile(OUT + 'field.bin', packed);
  log(`field.bin ${(packed.byteLength / 1e6).toFixed(2)} MB, ${(half.byteLength / 1e6).toFixed(2)} MB unpacked`);
}

// ---------------------------------------------------------------- export

{
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('forest'), counts: Record<string, string> = {};
  const acc = (type: string, array: number[] | Float32Array | Uint32Array | Uint16Array | Uint8Array, normalized = false) =>
    doc.createAccessor().setType(type as never).setArray((Array.isArray(array) ? new Float32Array(array) : array) as never).setNormalized(normalized).setBuffer(buffer);
  const T = Accessor.Type;
  const reorder = (values: number[], size: number, remap: Uint32Array, unique: number) => {
    const out = new Float32Array(unique * size);
    remap.forEach((to, from) => { if (to !== 0xffffffff) for (let c = 0; c < size; c++) out[to * size + c] = values[from * size + c]; });
    return out;
  };
  for (const { name, plant, detail } of kinds) {
    const tris: number[] = [];
    detail.forEach((d, l) => {
      const m = meshWood(plant.strands, d), index = new Uint32Array(m.index), [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true);
      tris.push(index.length / 3);
      const prim = doc.createPrimitive()
        .setAttribute('POSITION', acc(T.VEC3, reorder(m.position, 3, remap, unique)))
        .setAttribute('NORMAL', acc(T.VEC3, reorder(m.normal, 3, remap, unique)))
        .setAttribute('_ALONG', acc(T.VEC4, reorder(m.along, 4, remap, unique)))
        .setAttribute('TEXCOORD_0', acc(T.VEC2, reorder(m.uv, 2, remap, unique)))
        .setAttribute('_WOOD', acc(T.VEC3, reorder(m.wood, 3, remap, unique)))
        .setAttribute('_SWAY', acc(T.VEC2, reorder(m.sway, 2, remap, unique)))
        .setIndices(acc(T.SCALAR, unique < 65535 ? new Uint16Array(index) : index));
      scene.addChild(doc.createNode(`${name}_wood_lod${l}`).setMesh(doc.createMesh().addPrimitive(prim)));
    });
    // Shuffled, so that any first part of the list is an even thinning of the whole crown.
    const leaves = [...plant.leaves], pick = seeded(99);
    for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(pick() * (i + 1)); [leaves[i], leaves[j]] = [leaves[j], leaves[i]]; }
    // Those that must stay move forward, into the first part of it.
    const place = new Map(leaves.map((q, i) => [q, q.keep ? i * CONFIG.crown.braid.keeps : i]));
    leaves.sort((a, b) => place.get(a)! - place.get(b)!);
    // The shader draws leaves with random > 0.96 as petals, so only bell flowers may have them. Blossoms of trees have a number below 0,
    // which also says what colour they are: 0 to -1/3 is pink, then come white and violet.
    const tones = TONES[name], tone = seeded(98), numberOf = (q: Leaf): number => {
      if (name.startsWith('bell')) return q.random;
      if (!tones) return q.random * 0.95;
      const t = tone(), [pink, white, violet] = q.hangs ? tones.hangs : tones.crown, which = t < pink ? 0 : t < pink + white ? 1 : t < pink + white + violet ? 2 : -1;
      return which < 0 ? q.random * 0.95 : -(which + 0.02 + 0.96 * q.random) / 3;
    };
    const prim = doc.createPrimitive().setMode(Primitive.Mode.POINTS)
      .setAttribute('POSITION', acc(T.VEC3, leaves.flatMap((q) => q.at)))
      .setAttribute('NORMAL', acc(T.VEC3, leaves.flatMap((q) => q.facing)))
      .setAttribute('_STEM', acc(T.VEC4, leaves.flatMap((q) => [...q.stem, q.ao])))
      .setAttribute('_LEAF', acc(T.VEC4, leaves.flatMap((q) => [q.size, numberOf(q), q.flex, q.phase])));
    scene.addChild(doc.createNode(`${name}_leaves`).setMesh(doc.createMesh().addPrimitive(prim)));
    counts[name] = `${leaves.length} leaves, wood ${tris.join('/')}, ${plant.height.toFixed(1)} m`;
  }
  for (const { name, plant } of skins) {
    plant.levels.forEach((m, l) => {
      const index = new Uint32Array(m.index), [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true);
      const bytes = (values: number[]) => acc(T.VEC4, Uint8Array.from(reorder(values, 4, remap, unique), (v) => Math.round(clamp(v, 0, 1) * 255)), true);
      const prim = doc.createPrimitive()
        .setAttribute('POSITION', acc(T.VEC3, reorder(m.position, 3, remap, unique)))
        .setAttribute('NORMAL', acc(T.VEC3, reorder(m.normal, 3, remap, unique)))
        .setAttribute('_TINT', bytes(m.tint.map((v, i) => (i % 4 === 3 ? v : Math.sqrt(v))))) // colours are stored as square roots
        .setAttribute('_VEIN', acc(T.VEC4, reorder(m.vein, 4, remap, unique)))
        .setAttribute('_SWAY', bytes(m.sway))
        .setIndices(acc(T.SCALAR, unique < 65535 ? new Uint16Array(index) : index));
      scene.addChild(doc.createNode(`${name}_skin_lod${l}`).setMesh(doc.createMesh().addPrimitive(prim)));
    });
    counts[name] = `skin ${plant.levels.map((m) => m.index.length / 3).join('/')}, ${plant.height.toFixed(1)} m`;
  }
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io().write(OUT + 'forest.glb', doc);
  console.table(counts);
  log(`forest.glb ${((await stat(OUT + 'forest.glb')).size / 1e6).toFixed(2)} MB`);
}

/** Capsules around everything thick enough to bump into, near the ground. */
const capsules = (strands: Strand[], minRadius: number, below: (x: number, z: number) => number): number[][] => {
  const out: number[][] = [];
  for (const s of strands) for (let i = 0; i + 1 < s.points.length; i += 2) {
    const a = s.points[i], b = s.points[Math.min(i + 2, s.points.length - 1)], r = (s.radii[i] + s.radii[Math.min(i + 2, s.radii.length - 1)]) / 2;
    if (r < minRadius || Math.min(a[1], b[1]) > below(a[0], a[2]) || Math.max(a[1], b[1]) + r < below(a[0], a[2]) - 2.6) continue;
    out.push([...a, ...b, r].map((v) => +v.toFixed(3)));
  }
  return out;
};
const heroKind = kinds[0].plant, oldKind = kinds.find((k) => k.name === 'oldtree0')!.plant;
const json = {
  fields: ['x', 'y', 'z', 'yaw', 'scale', 'stretch', 'hue', 'sky', 'lean', 'kind'],
  kinds: [...kinds, ...skins].map((k) => ({ name: k.name, height: +k.plant.height.toFixed(3), radius: +k.plant.radius.toFixed(3), trunk: +k.plant.trunk.toFixed(3), ...('levels' in k.plant ? { skin: true } : {}) })),
  heroCapsules: capsules(heroKind.strands, 0.17, (x, z) => groundY(hero.x + x, hero.z + z) - heroY + 2.6),
  oldCapsules: capsules(oldKind.strands, 0.15, (x, z) => groundY(old.x + x, old.z + z) - oldY + 2.6),
  plants: rows,
};
if (SHAPES) {
  const before = JSON.parse(await readFile(OUT + 'forest.json', 'utf8')) as typeof json;
  // New kinds may only come after the old ones, or every plant would turn into another.
  before.kinds.forEach((k, i) => { if (json.kinds[i]?.name !== k.name) throw new Error(`${k.name} is no longer in its place. Run the whole bake.`); });
  Object.assign(json, { plants: before.plants, heroCapsules: before.heroCapsules, oldCapsules: before.oldCapsules });
}
await writeFile(OUT + 'forest.json', JSON.stringify(json));
log(`forest.json ${((await stat(OUT + 'forest.json')).size / 1e3).toFixed(0)} kB, ${rows.length} plants, ${json.heroCapsules.length} hero capsules`);
