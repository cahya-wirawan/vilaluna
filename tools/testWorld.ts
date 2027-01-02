// The whole world as walls and floors, without graphics. Tests that walk through it share this.
import { readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import type { Node } from '@gltf-transform/core';
import { MeshoptDecoder } from 'meshoptimizer';
import { CONFIG } from '../src/config.ts';
import type { CavePlan } from '../src/world/cavePlan.ts';
import { addCave, addDeep, addGarden, addIslands, addPipes, addPoolFloors, addRock, addTrunks, gardenPlants } from '../src/world/colliders.ts';
import { addCrown, crownRoot } from '../src/world/crownPlan.ts';
import type { ForestPlan } from '../src/world/forestPlan.ts';
import type { GardenPlan } from '../src/world/garden.ts';
import type { IslandPlan } from '../src/world/islands.ts';
import { Land } from '../src/world/land.ts';
import { pipeSpots } from '../src/world/pipePlan.ts';
import { unpackMap } from '../src/world/packed.ts';
import { Physics, type CollisionMesh } from '../src/world/physics.ts';
import { addRafts } from '../src/world/rafts.ts';
import type { RockRow } from '../src/world/rocks.ts';
import { addCarved, carvedSpots } from '../src/world/carvedStones.ts';
import { waitsAt } from '../src/world/handLamp.ts';
import { Lamps, lampSpots } from '../src/world/lamps.ts';
import { DataUtils } from 'three/webgpu';
import { cloudGate } from '../src/world/cloudAir.ts';
import { addRim, boundaryTop, raiseRim, rimHeight } from '../src/world/rimPlan.ts';
import { addSkyRocks, skySpots } from '../src/world/skyPlan.ts';
import { addStones, stoneSpots } from '../src/world/stoneCircle.ts';
import { flanksOf } from '../src/world/warmAir.ts';

const ASSETS = new URL('../public/assets/', import.meta.url).pathname;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(ASSETS + 'terrain.glb');
export const physics = await Physics.create();
const solid = (node: Node): CollisionMesh => {
  const prim = node.getMesh()!.listPrimitives()[0], pos = prim.getAttribute('POSITION')!, m = node.getWorldMatrix();
  const positions = new Float32Array(pos.getCount() * 3), e = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) {
    pos.getElement(i, e);
    for (let r = 0; r < 3; r++) positions[i * 3 + r] = m[r] * e[0] + m[4 + r] * e[1] + m[8 + r] * e[2] + m[12 + r];
  }
  return { positions, indices: new Uint32Array(prim.getIndices()!.getArray()!) };
};
for (const node of doc.getRoot().listNodes()) if (/^terrain_\d+_of\d+_lod0$/.test(node.getName())) physics.addTerrain(solid(node));
export const cave = JSON.parse(await readFile(ASSETS + 'cave.json', 'utf8')) as CavePlan;
{
  const nodes = (await io.read(ASSETS + 'cave.glb')).getRoot().listNodes();
  addCave(physics, ['entry_lod0', 'hall_lod0'].map((name) => solid(nodes.find((n) => n.getName() === name)!)), cave);
}
addDeep(physics, (await io.read(ASSETS + 'deep.glb')).getRoot().listNodes().filter((n) => n.getMesh()).map(solid));
export const { rocks } = JSON.parse(await readFile(ASSETS + 'rocks.json', 'utf8')) as { rocks: RockRow[] };
export const plan = JSON.parse(await readFile(ASSETS + 'forest.json', 'utf8')) as ForestPlan;
/** How high each shape of boulder reaches. */
export const rockTops: number[] = [];
{
  const shapes = await io.read(ASSETS + 'rocks.glb');
  const hulls = [0, 1, 2, 3].map((kind) => {
    const node = shapes.getRoot().listNodes().find((n) => n.getName() === `rock_${kind}_lod2`)!, pos = node.getMesh()!.listPrimitives()[0].getAttribute('POSITION')!, m = node.getWorldMatrix(), e = [0, 0, 0];
    return Float32Array.from({ length: pos.getCount() * 3 }, (_, i) => { pos.getElement(Math.floor(i / 3), e); const r = i % 3; return m[r] * e[0] + m[4 + r] * e[1] + m[8 + r] * e[2] + m[12 + r]; });
  });
  for (const h of hulls) rockTops.push(h.reduce((most, v, i) => (i % 3 === 1 ? Math.max(most, v) : most), 0));
  for (const r of rocks) addRock(physics, r, hulls[r[8]]);
  addTrunks(physics, plan);
}
export const trees = plan.plants.filter((p) => plan.kinds[p[9]].trunk > 0).map((p) => ({ x: p[0], z: p[2], r: plan.kinds[p[9]].name === 'hero' ? 3.2 : plan.kinds[p[9]].trunk * p[4] }));
export const islands = JSON.parse(await readFile(ASSETS + 'islands.json', 'utf8')) as IslandPlan & { garden: GardenPlan };
export const { garden } = islands;
addTrunks(physics, { ...plan, plants: gardenPlants(plan, garden) }, true);
addGarden(physics, garden);
const isles = (await io.read(ASSETS + 'islands.glb')).getRoot().listNodes();
/** What rock `i` looks like. Level 1 is the one that people stand on. */
export const isle = (i: number, level = 1): CollisionMesh => solid(isles.find((n) => n.getName() === `island_${i}_lod${level}`)!);
addIslands(physics, plan, islands, isle);
/** What waits on the eight rocks that no way leads to, and the air that climbs along them. */
export const spots = skySpots(islands, (i) => isle(i, 0));
export const flanks = flanksOf(islands, isle);
addSkyRocks(physics, spots);
addPoolFloors(physics);
addRafts(physics);
/** The map of the land, with the ledge in it. */
export const field = await unpackMap(new Uint8Array(await readFile(ASSETS + 'field.bin')).buffer, CONFIG.forest.fieldSize);
raiseRim(new Uint16Array(field), (v) => DataUtils.toHalfFloat(v));
export const land = new Land(field);
export const stones = stoneSpots((x, z) => land.height(x, z));
addStones(physics, stones);
/** The hollow rocks at the edge of the Windmoor. */
export const pipes = pipeSpots((x, z) => land.height(x, z));
addPipes(physics, pipes);
addCarved(physics, carvedSpots((x, z) => land.height(x, z)));
addRim(physics);
addCrown(physics, crownRoot(plan), (x, z) => land.height(x, z));
const farewell = carvedSpots((x, z) => land.height(x, z)).find((s) => s.name === 'farewell')!;
/** The old lamps, all of them dark, and the one that waits on the ledge. */
export const freshLamps = (): Lamps => new Lamps(lampSpots((x, z) => land.height(x, z)), waitsAt(farewell, rimHeight));
for (const l of freshLamps().old) physics.addPost(l.x, l.y, l.z, 0.07, false);
{ const [x, z] = CONFIG.seasons.tree.at; physics.addPost(x, land.height(x, z), z, 0.15, false); }
physics.addBoundary(boundaryTop, cloudGate);
physics.addFence(CONFIG.glide.clouds.fence, -30, 90);
physics.commit();
