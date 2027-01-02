// Simple collision shapes for boulders, trunks and roots. The game and tools/test-walk.ts both use
// these functions, so the headless test walks through exactly the same world.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { CavePlan } from './cavePlan.ts';
import { caveFloor } from './caveShape.ts';
import { crownFoot } from './crownPlan.ts';
import type { ForestPlan } from './forestPlan.ts';
import type { GardenPlan } from './garden.ts';
import { onArch } from './archPlan.ts';
import type { IslandPlan } from './islands.ts';
import type { CollisionMesh, Physics } from './physics.ts';
import { pipeBodies, type PipeSpot } from './pipePlan.ts';
import type { RockRow } from './rocks.ts';
import { roaming } from './terrainShape.ts';

/** Placement of a boulder. */
export const rockMatrix = ([x, y, z, size, squash, yaw, pitch, roll]: RockRow): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ')), new Vector3(size, size * squash, size));

/** How high each of the four shapes of boulders reaches above its middle, for a size of 1. tools/test-walk.ts compares it with the shapes. */
export const ROCK_TOPS = [0.93, 0.53, 0.6, 0.33];

/** `hull`: points of the boulder's simplest mesh. Pebbles are small enough to step over. */
export const addRock = (physics: Physics, row: RockRow, hull: Float32Array): void => {
  if (row[3] <= 0.42) return;
  const points = new Float32Array(hull.length), m = rockMatrix(row), v = new Vector3();
  for (let i = 0; i < hull.length; i += 3) v.fromArray(hull, i).applyMatrix4(m).toArray(points, i);
  physics.addConvex(points);
};

export const addTrunks = (physics: Physics, plan: ForestPlan, aloft = false): void => {
  for (const [x, y, z, , scale, , , , , kind] of plan.plants) {
    const { name, trunk } = plan.kinds[kind];
    if (name === 'hero' || name === 'oldtree0') for (const c of name === 'hero' ? plan.heroCapsules : plan.oldCapsules) physics.addCapsule(x + c[0], y + c[1], z + c[2], x + c[3], y + c[4], z + c[5], c[6]);
    else if (trunk > 0) physics.addCapsule(x, y, z, x, y + 3, z, trunk * scale + 0.04, aloft);
  }
};

/** The hollow rocks at the edge of the Windmoor. */
export const addPipes = (physics: Physics, spots: readonly PipeSpot[]): void => { for (const b of pipeBodies(spots)) physics.addCapsule(...b); };

/** The deep part of each pool holds the player up, as if they trod water. Those who dive pass through it. */
export const addPoolFloors = (physics: Physics): void => {
  for (const p of CONFIG.world.pools) {
    if (p.depth <= CONFIG.water.wadeDepth) continue;
    // A flat disc. Ponds of the fen have no shore of their own, so theirs reaches a little further.
    const N = 24, share = p.open ? 1.08 : 0.82, y = p.level - CONFIG.water.wadeDepth, positions = [p.x, y, p.z], indices: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      positions.push(p.x + Math.cos(a) * p.rx * share, y, p.z + Math.sin(a) * p.rz * share);
      indices.push(0, 1 + ((i + 1) % N), 1 + i);
    }
    physics.addTerrain({ positions: new Float32Array(positions), indices: new Uint32Array(indices) }, false, true);
  }
};

/** The rock around the water below the Lowfen. */
export const addDeep = (physics: Physics, rock: CollisionMesh[]): void => {
  for (const mesh of rock) physics.addTerrain(mesh);
};

/** The garden aloft and the bridge that leads up to it, with unseen walls along their edges, so that nobody falls. */
export const addGarden = (physics: Physics, { x, z, cell, half, heights, path, width, walls, ends }: GardenPlan): void => {
  const n = Math.sqrt(heights.length), positions = new Float32Array(n * n * 3), indices: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, dx = i * cell - half, dz = j * cell - half;
    positions.set([x + dx, heights[k], z + dz], k * 3);
    // Where the bridge arrives from below, its own strip is the floor.
    const taken = Math.hypot(dx, dz) > ends + 1.1 && path.some(([px, , pz]) => Math.hypot(x + dx - px, z + dz - pz) < width / 2 + 0.4);
    if (i && j && !taken && Math.hypot(dx, dz) < half - 1) indices.push(k - n - 1, k - 1, k - n, k - n, k - 1, k);
  }
  physics.addTerrain({ positions, indices: new Uint32Array(indices) }, true);
  // The path is a little wider than it looks, so that no foot finds a gap beside it.
  const strip = path.flatMap(([px, py, pz, sx, sz]) => [-1, 1].flatMap((side) => [px + sx * side * (width / 2 + 0.25), py, pz + sz * side * (width / 2 + 0.25)])), planks: number[] = [];
  for (let i = 0; i + 1 < path.length; i++) planks.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  physics.addTerrain({ positions: new Float32Array(strip), indices: new Uint32Array(planks) }, true);
  for (const [ax, az, bx, bz, low, high, side] of walls) physics.addWall(ax, az, bx, bz, low, high, side === 0 ? (ax - x) * (bz - z) - (az - z) * (bx - x) < 0 : side > 0);
};

/** Floating rocks that somebody with a leaf can get to. */
export const islandsInReach = ({ items }: IslandPlan): number[] => items.flatMap(({ name, x, z }, i) => (roaming(x, z) > 0 || name === 'dawn' ? [i] : []));

/** Somebody is on one of them, or just beside it. The arch is too long for a round reach, so it is asked itself. */
export const onIsland = ({ items }: IslandPlan, { x, y, z }: { x: number; y: number; z: number }): boolean =>
  onArch({ x, y, z }) || items.some((i) => i.name !== 'arch' && Math.hypot(x - i.x, z - i.z) < i.radius && Math.abs(y - i.y) < i.radius + 2);

/** Those rocks, and the trees on them. `shape`: what rock `i` looks like. The garden and its bridge have their own floors, so only what lies below those counts. */
export const addIslands = (physics: Physics, plan: ForestPlan, islands: IslandPlan & { garden: GardenPlan }, shape: (i: number) => CollisionMesh): void => {
  const { garden } = islands, floorAt = (x: number, z: number) => garden.path.reduce((best, [px, py, pz]) => { const d = Math.hypot(x - px, z - pz); return d < best.d ? { d, y: py } : best; }, { d: Infinity, y: 0 }).y;
  for (const i of islandsInReach(islands)) {
    const { name } = islands.items[i], mesh = shape(i), { positions: p } = mesh;
    if (name !== 'garden' && name !== 'walkway') { physics.addTerrain(mesh, true); continue; }
    const kept: number[] = [];
    for (let k = 0; k < mesh.indices.length; k += 3) {
      const corners = [...mesh.indices.subarray(k, k + 3)];
      if (corners.every((c) => p[c * 3 + 1] < (name === 'garden' ? garden.level - 1 : floorAt(p[c * 3], p[c * 3 + 2]) - 0.6))) kept.push(...corners);
    }
    physics.addTerrain({ positions: p, indices: new Uint32Array(kept) }, true);
  }
  addTrunks(physics, { ...plan, plants: gardenPlants(plan, { ...garden, plants: islands.trees }) }, true);
};

/** The hidden cave: its rock, and whatever grows from the ground in there. Roots only count as far down as a head reaches. */
export const addCave = (physics: Physics, rock: CollisionMesh[], { voices, drips, roots }: CavePlan): void => {
  for (const mesh of rock) physics.addTerrain(mesh);
  for (const v of voices) physics.addCapsule(v.x, v.y, v.z, v.x + v.ax * v.length * 0.86, v.y + v.ay * v.length * 0.86, v.z + v.az * v.length * 0.86, v.radius * 0.9);
  for (const [x, y, z, length, radius] of drips) if (length > 0) physics.addCapsule(x, y, z, x, y + length * 0.8, z, radius * 0.7);
  for (const points of roots) for (let i = 1; i < points.length; i++) {
    const [ax, ay, az, r] = points[i - 1], [bx, by, bz] = points[i];
    if (r > 0.09 && by < caveFloor(bx, bz) + 2.3) physics.addCapsule(ax, ay, az, bx, by, bz, r);
  }
};

/** The forest's plan with the plants of the garden added, so that they are drawn, touched and lit like all others. */
export const gardenPlants = (plan: ForestPlan, { plants }: GardenPlan): number[][] => plants.map((p) => [...(p.slice(0, 9) as number[]), plan.kinds.findIndex((k) => k.name === p[9])]);

/** Where the bridge is still low, large animals walk around it. */
export const bridgeFoot = ({ path }: GardenPlan, ground: (x: number, z: number) => number): { x: number; z: number; r: number }[] => path.filter(([x, y, z], i) => i % 2 === 0 && y < ground(x, z) + 3).map(([x, , z]) => ({ x, z, r: 1.35 }));

/** Everything large animals have to walk around. Whoever is tall keeps away from arching `roots` as well. */
export const obstaclesOf = (plan: ForestPlan, rocks: RockRow[]): { x: number; z: number; r: number; top?: number; roots?: number }[] => [
  ...plan.plants.flatMap((p) => {
    const { name, trunk } = plan.kinds[p[9]];
    return name === 'hero' ? [{ x: p[0], z: p[2], r: 3 }, ...crownFoot({ x: p[0], y: p[1], z: p[2] }, 3)] : trunk > 0 ? [{ x: p[0], z: p[2], r: trunk * p[4] + 0.15, ...(name === 'elder0' && { roots: CONFIG.world.fen.elder.roots }) }] : [];
  }),
  ...rocks.filter((r) => r[3] > 0.32).map((r) => ({ x: r[0], z: r[2], r: r[3] * 0.95, top: r[1] + r[3] * r[4] * ROCK_TOPS[r[8]] })),
];
