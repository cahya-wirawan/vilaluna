// Turns the shapes in islandShapes.ts into floating rocks: node tools/bake-islands.ts   (run it after bake-terrain.ts)
//
// islands.glb   for every rock and root bridge: three levels of detail, a coarse shape for shadows, and leaves as
//               points; plus the shapes of the small hovering stones.
// islands.json  where each one is, the places of the stones, the trees on the crowns, and water that falls from them;
//               and the garden: a map of its floor, its plants, the bridge that leads up, and where people have to stop.
//
// Each vertex carries four baked masks: R sky visibility, G bushes, B moisture, A wood.
import { writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { Accessor, Document, Logger, Primitive } from '@gltf-transform/core';
import { CONFIG } from '../src/config.ts';
import { archAt } from '../src/world/archPlan.ts';
import { noise3, random } from '../src/world/noise.ts';
import type { GardenPlan } from '../src/world/garden.ts';
import { between, downstream, ENDS, entrance, gardenFloor, LEVEL, place, POOL, ROCK, RUNNEL, walkway, waterLevel } from './gardenShape.ts';
import { archSolid, bridgeSolid, needleSolid, pebbleSolid, probe, rockSolid, walkwaySolid, type P3, type Solid, type Tube } from './islandShapes.ts';
import type { FallRow } from '../src/world/water.ts';
import { GroundMap } from './groundMap.ts';
import { addMesh, computeNormals, save, simplify, simplifyShape, surfaceNets, type Mesh } from './meshing.ts';

const I = CONFIG.world.islands, OUT = new URL('../public/assets/', import.meta.url).pathname, started = Date.now();
const log = (text: string) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)}s  ${text}`);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const norm = (v: P3): P3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

const RAYS: P3[] = Array.from({ length: 26 }, (_, i) => { const y = 1 - (2 * i + 1) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)]; });

/** Meshes a solid and works out its masks. `size` sets how far neighbouring stone can shade a place. */
const meshSolid = ({ field, stone, wood }: Solid, size: number): Mesh => {
  const raw = surfaceNets(field), normal = computeNormals(raw.position, raw.index), count = raw.position.length / 3, masks = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = raw.position.subarray(i * 3, i * 3 + 3), [nx, ny, nz] = normal.subarray(i * 3, i * 3 + 3);
    let open = 0, total = 0;
    for (const [a, b, c] of RAYS) {
      const facing = a * nx + b * ny + c * nz;
      if (facing <= 0.05) continue;
      let light = 1;
      for (let s = 0, t = 0.5 * size; s < 6; s++, t *= 1.75) if (probe(field, field.d, x + nx * 0.2 * size + a * t, y + ny * 0.2 * size + b * t, z + nz * 0.2 * size + c * t) < 0) { light = 0.55 * smooth(1, 9, t / size); break; }
      // Less light comes up from the land than down from the sky.
      const weight = facing * (b > 0 ? 1 : 0.6);
      open += light * weight;
      total += weight;
    }
    masks[i * 4] = 255 * clamp(open / total, 0.08, 1);
    masks[i * 4 + 1] = 255 * smooth(0.12, 0.42, probe(field, stone, x, y, z));
    masks[i * 4 + 2] = 255 * clamp(0.35 + 0.6 * noise3(x / 5, y / 9, z / 5, I.seed + 1), 0, 1);
    masks[i * 4 + 3] = 255 * wood;
  }
  return { position: raw.position, normal, masks, index: raw.index };
};

/** Threads and roots as thin tubes, joined to a mesh. */
const withTubes = (m: Mesh, tubes: Tube[], sides: number, skip: number, thinnest: number): Mesh => {
  const position = [...m.position], normal = [...m.normal], masks = [...m.masks], index = [...m.index];
  for (const { points, radii, leafy } of tubes) {
    if (radii[0] < thinnest) continue;
    const ring = points.map((_, i) => i).filter((i) => i % skip === 0 || i === points.length - 1);
    ring.forEach((i, n) => {
      const [x, y, z] = points[i], base = position.length / 3;
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2, r = radii[i] * (i === 0 ? 1.5 : 1);
        position.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); normal.push(Math.cos(a), 0, Math.sin(a)); masks.push(190, leafy ? 200 : 40, 80, 255);
        if (!n) continue;
        const p = base + k, q = base + ((k + 1) % sides);
        index.push(p - sides, q - sides, p, p, q - sides, q);
      }
    });
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), masks: new Uint8Array(masks), index: new Uint32Array(index) };
};

/** Handrails and loops: tubes that may run in any direction. */
const withRopes = (m: Mesh, ropes: Tube[], sides: number, skip: number, thinnest: number): Mesh => {
  const position = [...m.position], normal = [...m.normal], masks = [...m.masks], index = [...m.index];
  for (const { points, radii } of ropes) {
    if (radii[0] < thinnest) continue;
    const ring = points.map((_, i) => i).filter((i) => i % (points.length > 24 ? skip : Math.min(skip, 2)) === 0 || i === points.length - 1);
    let u: P3 = [0, 1, 0];
    ring.forEach((i, n) => {
      const a = points[ring[Math.max(0, n - 1)]], b = points[ring[Math.min(ring.length - 1, n + 1)]], along = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), base = position.length / 3;
      // The first direction across is carried along, so that the tube does not twist.
      if (!n && Math.abs(along[1]) > 0.9) u = [1, 0, 0];
      const d = u[0] * along[0] + u[1] * along[1] + u[2] * along[2];
      u = norm([u[0] - along[0] * d, u[1] - along[1] * d, u[2] - along[2] * d]);
      const v: P3 = [along[1] * u[2] - along[2] * u[1], along[2] * u[0] - along[0] * u[2], along[0] * u[1] - along[1] * u[0]];
      for (let k = 0; k < sides; k++) {
        const w = (k / sides) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), q: P3 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
        position.push(points[i][0] + q[0] * radii[i], points[i][1] + q[1] * radii[i], points[i][2] + q[2] * radii[i]); normal.push(...q); masks.push(200, 30, 110, 255);
        if (!n) continue;
        const e = base + k, f = base + ((k + 1) % sides);
        index.push(e - sides, e, f - sides, f - sides, e, f);
      }
    });
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), masks: new Uint8Array(masks), index: new Uint32Array(index) };
};

interface Leaf { at: P3; facing: P3; stem: P3; ao: number; size: number; random: number; flex: number; phase: number; root: P3; hue: number }

/** Scatters leaves over the bushes, and along the vines. `density` is the share of the surface they cover. */
const growLeaves = (m: Mesh, { lumps, tubes, ropes = [] }: Solid, size: number, density: number, vine: number, rnd: () => number): Leaf[] => {
  const leaves: Leaf[] = [], at = (list: Float32Array, i: number): P3 => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]], range = (a: number, b: number) => a + (b - a) * rnd();
  let owed = 0;
  for (let t = 0; t < m.index.length; t += 3) {
    const v = [m.index[t], m.index[t + 1], m.index[t + 2]], leafy = v.reduce((s, i) => s + m.masks[i * 4 + 1], 0) / 765;
    if (leafy < 0.4) continue;
    const [a, b, c] = v.map((i) => at(m.position, i)), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    owed += (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2) * density * leafy / (1.1 * size * size);
    for (; owed > 0; owed -= 1) {
      let p = rnd(), q = rnd();
      if (p + q > 1) { p = 1 - p; q = 1 - q; }
      const place = [0, 1, 2].map((k) => a[k] + u[k] * p + w[k] * q) as P3, n = norm([0, 1, 2].map((k) => at(m.normal, v[0])[k] * (1 - p - q) + at(m.normal, v[1])[k] * p + at(m.normal, v[2])[k] * q) as P3);
      let lump = lumps[0], near = 1e9;
      for (const l of lumps) { const d = Math.hypot(l.c[0] - place[0], l.c[1] - place[1], l.c[2] - place[2]) - l.r; if (d < near) { near = d; lump = l; } }
      const s = size * (0.65 + 0.75 * rnd() ** 1.5);
      leaves.push({
        at: [place[0] - n[0] * s * 0.15, place[1] - n[1] * s * 0.15, place[2] - n[2] * s * 0.15],
        facing: norm([n[0] * 0.7 + range(-0.4, 0.4), n[1] * 0.7 + 0.45 + range(-0.2, 0.2), n[2] * 0.7 + range(-0.4, 0.4)]),
        stem: norm([n[0] * 0.55 + range(-0.8, 0.8), n[1] * 0.4 + range(-0.55, 0.6), n[2] * 0.55 + range(-0.8, 0.8)]),
        ao: clamp((m.masks[v[0] * 4] / 255) * 0.85 + 0.25, 0.3, 1), size: s, random: rnd() * 0.95, flex: range(0.15, 0.4), phase: (lump.c[0] * 0.37 + lump.c[2] * 0.21) % 1,
        root: [lump.c[0], lump.c[1] - lump.r, lump.c[2]], hue: clamp(lump.hue + 0.12 * (n[1] - 0.3), 0, 0.76),
      });
    }
  }
  if (vine > 0) for (const { points, leafy, phase } of tubes) {
    if (!leafy) continue;
    const top = points[0], long = top[1] - points[points.length - 1][1], n = Math.round(long / (vine * 0.62));
    for (let i = 1; i <= n; i++) {
      const t = (i / n) * (points.length - 1), k = Math.min(points.length - 2, Math.floor(t)), f = t - k, a = i * 2.39996 + phase * 6;
      leaves.push({
        at: [0, 1, 2].map((c) => points[k][c] * (1 - f) + points[k + 1][c] * f) as P3, stem: norm([Math.cos(a), -0.6, Math.sin(a)]), facing: norm([Math.cos(a) * 0.8, 0.7, Math.sin(a) * 0.8]),
        ao: 0.85, size: vine * (1.1 - 0.5 * (i / n)) * range(0.8, 1.2), random: rnd() * 0.95, flex: i / n, phase, root: top, hue: clamp(0.3 + 0.3 * phase, 0, 0.6),
      });
    }
  }
  // Along the handrails they grow in tufts, with bare wood to hold in between.
  if (vine > 0) for (const { points, leafy, phase } of ropes) {
    if (!leafy) continue;
    const step = 0.55 / points.length, n = Math.round((points.length * 0.55) / (vine * 0.42));
    for (let i = 0; i < n; i++) {
      const t = (i / n) * (points.length - 1), k = Math.min(points.length - 2, Math.floor(t)), f = t - k, a = rnd() * 6.283, at = [0, 1, 2].map((c) => points[k][c] * (1 - f) + points[k + 1][c] * f) as P3;
      if (noise3(at[0] / 1.7, at[2] / 1.7, phase * 9, I.seed + 33) < 0.05 + step) continue;
      leaves.push({
        at, stem: norm([Math.cos(a), range(-0.7, 0.35), Math.sin(a)]), facing: norm([Math.cos(a) * 0.7, 0.8, Math.sin(a) * 0.7]), ao: 0.95, size: vine * range(0.55, 0.95), random: rnd() * 0.95, flex: 0.12, phase,
        root: [at[0], at[1] - 1, at[2]], hue: clamp(0.34 + 0.3 * phase + range(-0.08, 0.08), 0, 0.66),
      });
    }
  }
  // Shuffled, so that any first part of the list is an even thinning of the whole.
  for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [leaves[i], leaves[j]] = [leaves[j], leaves[i]]; }
  return leaves;
};

/** Leaves as flat lists, ready for a file. */
const flat = (leaves: Leaf[]) => ({
  at: new Float32Array(leaves.flatMap((l) => l.at)), facing: new Float32Array(leaves.flatMap((l) => l.facing)), stem: new Float32Array(leaves.flatMap((l) => [...l.stem, l.ao])),
  leaf: new Float32Array(leaves.flatMap((l) => [l.size, l.random, l.flex, l.phase])), root: new Float32Array(leaves.flatMap((l) => [...l.root, l.hue])),
});
type TreeRow = [x: number, y: number, z: number, yaw: number, scale: number, stretch: number, hue: number, sky: number, lean: number, kind: string];
interface Made { trees: TreeRow[]; plants: TreeRow[]; falls: FallRow[]; meshes: (Mesh | null)[]; shade: Mesh | null; near: ReturnType<typeof flat>; away: ReturnType<typeof flat>; item: { name: string; x: number; y: number; z: number; radius: number; size: number }; garden?: GardenPlan; note: string }
const tris = (m: Mesh) => m.index.length / 3;
const ROCKS = I.rocks.length;

/** Height of the uppermost surface at a place, or null in the open air. */
const topOf = ({ field: f }: Solid, x: number, z: number, from: number, to: number): number | null => {
  for (let y = from; y > to; y -= f.c * 0.5) if (probe(f, f.d, x, y, z) < 0) return y;
  return null;
};

/** Trees on top of a rock, apart from each other. Only slender kinds, which look right on a height. */
const plant = (rock: (typeof I.rocks)[number], solid: Solid, rnd: () => number): TreeRow[] => {
  const rows: TreeRow[] = [], count = I.trees[rock.name] ?? 0, top = rock.bottom + rock.height * 1.3, reach = rock.radius * (rock.shape === 'hammer' ? 2 : 0.75);
  for (let tries = 0; rows.length < count && tries < 400; tries++) {
    const x = rock.x + (rnd() * 2 - 1) * reach, z = rock.z + (rnd() * 2 - 1) * reach, y = topOf(solid, x, z, top, rock.bottom + rock.height * 0.8);
    if (y === null || [0, 1, 2, 3, 4, 5, 6, 7].some((k) => (topOf(solid, x + Math.cos(k * 0.785) * 0.9, z + Math.sin(k * 0.785) * 0.9, top, y) ?? 0) > y + 0.8)) continue; // not under a bush
    if (rows.some((r) => Math.hypot(r[0] - x, r[2] - z) < rock.radius * 0.7)) continue;
    rows.push([x, y - 0.35, z, rnd() * 6.283, 0.85 + 0.5 * rnd(), 0.95 + 0.15 * rnd(), 0.25 + 0.4 * rnd(), 1, (rnd() - 0.5) * 0.16, ['tree0', 'tree1', 'tree3'][Math.floor(rnd() * 3)]].map((v) => (typeof v === 'number' ? +v.toFixed(3) : v)) as TreeRow);
  }
  return rows;
};

/** What grows on a meadow up there: the trees where they are wanted, and small plants between them. */
const sowMeadow = (rock: (typeof I.rocks)[number], solid: Solid, rnd: () => number): { trees: TreeRow[]; plants: TreeRow[] } => {
  const top = rock.bottom + rock.height * 1.3, ground = (x: number, z: number) => topOf(solid, x, z, top, rock.bottom + rock.height * 0.8), lowest = (x: number, z: number, r: number) => Math.min(...[0, 1, 2, 3, 4, 5].map((k) => ground(x + Math.cos(k * 1.047) * r, z + Math.sin(k * 1.047) * r) ?? -99), ground(x, z) ?? -99);
  const row = (x: number, z: number, kind: string, scale: number, sink: number, r: number): TreeRow => [x, lowest(x, z, r) - sink, z, rnd() * 6.283, scale, 0.95 + 0.15 * rnd(), 0.25 + 0.4 * rnd(), 1, (rnd() - 0.5) * 0.1, kind].map((v) => (typeof v === 'number' ? +v.toFixed(3) : v)) as TreeRow;
  const trees = (I.planted[rock.name] ?? []).map(([dx, dz, kind, size]) => row(rock.x + dx, rock.z + dz, kind, size, 0.16, 0.3)), plants: TreeRow[] = [], way = I.springs.find((s) => s.from === rock.name), a = ((way?.towardDeg ?? 0) * Math.PI) / 180;
  if (rock.clear) for (const [kind, count] of Object.entries(I.meadow)) for (let n = 0, tries = 0; n < count && tries < 300; tries++) {
    const b = rnd() * 6.283, d = rock.radius * rock.clear * (0.42 + 0.56 * rnd()), x = rock.x + Math.cos(b) * d, z = rock.z + Math.sin(b) * d, along = (x - rock.x) * Math.cos(a) + (z - rock.z) * Math.sin(a), aside = (z - rock.z) * Math.cos(a) - (x - rock.x) * Math.sin(a);
    // The water needs its way, and nothing hangs over the edge.
    if ((way && along > 0 && Math.abs(aside) < 1.1) || trees.some((t) => Math.hypot(t[0] - x, t[2] - z) < 1.1) || plants.some((t) => Math.hypot(t[0] - x, t[2] - z) < 0.8) || Math.abs(lowest(x, z, 0.5) - (ground(x, z) ?? 99)) > 0.35) continue;
    plants.push(row(x, z, kind, 0.8 + 0.35 * rnd(), 0.02, 0.15));
    n++;
  }
  return { trees, plants };
};

/** Trees on the back of the arch. */
const plantArch = (solid: Solid, rnd: () => number): TreeRow[] => I.arch.trees.map(([t, kind, scale], i) => {
  const p = archAt(t), q = archAt(t + 0.01), l = Math.hypot(q.x - p.x, q.z - p.z), side = (i % 2 ? 1 : -1) * p.r * 0.42, x = p.x - ((q.z - p.z) / l) * side, z = p.z + ((q.x - p.x) / l) * side;
  return [x, (topOf(solid, x, z, p.y + 8, p.y - 2) ?? p.y) - 0.3, z, rnd() * 6.283, scale, 1, 0.3 + 0.3 * rnd(), 1, (rnd() - 0.5) * 0.12, kind].map((v) => (typeof v === 'number' ? +v.toFixed(3) : v)) as TreeRow;
});

/** Water that runs over the edge of a crown and falls free into the fen. */
const spring = (rock: (typeof I.rocks)[number], solid: Solid): FallRow[] => I.springs.filter((s) => s.from === rock.name).map(({ towardDeg, width, into }) => {
  const a = (towardDeg * Math.PI) / 180, dx = Math.cos(a), dz = Math.sin(a), low = rock.bottom + rock.height * 0.62, end = CONFIG.world.pools.find((p) => p.name === into)?.level ?? CONFIG.world.vale.clouds, g = CONFIG.water.fall.gravity;
  let off = rock.radius * 1.6, y: number | null = null;
  const aloft = rock.name === 'garden'; // its water starts at the edge of the floor, not on the bulge below
  while (off > 0 && ((y = topOf(solid, rock.x + dx * off, rock.z + dz * off, rock.bottom + rock.height * 1.3, low)) === null || (aloft && y < LEVEL - 0.5))) off -= 0.1;
  off -= aloft ? 0.3 : 0.5;
  const x = rock.x + dx * off, z = rock.z + dz * off, start = aloft ? waterLevel(x, z) + 0.02 : topOf(solid, x, z, rock.bottom + rock.height * 1.3, low) ?? y!;
  let speed = 1.2;
  for (; speed < 3.6; speed += 0.1) {
    let clear = true;
    for (let down = 1.2; down < rock.height && clear; down += 0.25) { const out = speed * Math.sqrt((2 * down) / g); for (const side of [-0.7, 0, 0.7]) if (probe(solid.field, solid.field.d, x + dx * out - dz * side * width, start - down, z + dz * out + dx * side * width) < 0.1) clear = false; }
    if (clear) break;
  }
  const time = Math.sqrt((2 * (start - end)) / g), n = (v: number) => +v.toFixed(3);
  return { x: n(x), y: n(start), z: n(z), dx: n(dx), dz: n(dz), speed: n(speed), width, end, footX: n(x + dx * speed * time), footZ: n(z + dz * speed * time), pool: into !== 'clouds', aloft: true };
});

/** The garden, read from the finished shape of its rock, so that feet, grass and plants stand on what is seen. */
const layGarden = (m: Mesh): GardenPlan => {
  const C = 0.25, half = 11, n = (half * 2) / C + 1, G = I.garden, top = new Float32Array(n * n).fill(-99), leafy = new Float32Array(n * n), n3 = (v: number) => +v.toFixed(3);
  for (let t = 0; t < m.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.index[t + k]), [ax, ay, az] = m.position.subarray(a * 3, a * 3 + 3), [bx, by, bz] = m.position.subarray(b * 3, b * 3 + 3), [cx, cy, cz] = m.position.subarray(c * 3, c * 3 + 3);
    if (Math.max(ay, by, cy) < LEVEL - 1.5) continue;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-9) continue;
    const u = (v: number) => (v - ROCK.x + half) / C, w = (v: number) => (v - ROCK.z + half) / C;
    for (let j = Math.max(0, Math.ceil(w(Math.min(az, bz, cz)))); j <= Math.min(n - 1, w(Math.max(az, bz, cz))); j++) for (let i = Math.max(0, Math.ceil(u(Math.min(ax, bx, cx)))); i <= Math.min(n - 1, u(Math.max(ax, bx, cx))); i++) {
      const x = ROCK.x - half + i * C, z = ROCK.z - half + j * C, q = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, r = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (q < -1e-6 || r < -1e-6 || q + r > 1 + 1e-6) continue;
      const y = ay + (by - ay) * q + (cy - ay) * r;
      if (y > top[j * n + i]) { top[j * n + i] = y; leafy[j * n + i] = (m.masks[a * 4 + 1] * (1 - q - r) + m.masks[b * 4 + 1] * q + m.masks[c * 4 + 1] * r) / 255; }
    }
  }
  const floor = (x: number, z: number): boolean => { const i = Math.round((x - ROCK.x + half) / C), j = Math.round((z - ROCK.z + half) / C), k = j * n + i; return i >= 0 && j >= 0 && i < n && j < n && leafy[k] < 0.4 && Math.abs(top[k] - gardenFloor(x, z)) < 0.3; };
  const height = (x: number, z: number): number => { const u = clamp((x - ROCK.x + half) / C, 0, n - 1.001), v = clamp((z - ROCK.z + half) / C, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, at = (a: number, b: number) => map[(j + b) * n + i + a]; return (at(0, 0) * (1 - s) + at(1, 0) * s) * (1 - t) + (at(0, 1) * (1 - s) + at(1, 1) * s) * t; };
  const map = new Float32Array(n * n).map((_, k) => { const x = ROCK.x - half + (k % n) * C, z = ROCK.z - half + Math.floor(k / n) * C; return floor(x, z) ? top[k] : gardenFloor(x, z); });

  // How far one can go in every direction, before the hedge or the edge.
  const RING = 72, reach = Array.from({ length: RING }, (_, k) => { const a = (k / RING) * Math.PI * 2; let r = 2.5; while (r < 9.4 && floor(ROCK.x + Math.cos(a) * r, ROCK.z + Math.sin(a) * r)) r += 0.05; return r - 0.4; });
  const even = reach.map((_, k) => Math.min(...[-2, -1, 0, 1, 2].map((d) => reach[(k + d + RING) % RING] + Math.abs(d) * 0.12)));
  const edge = (a: number): number => { const u = ((a / (Math.PI * 2)) * RING + RING * 2) % RING, k = Math.floor(u); return even[k] + (even[(k + 1) % RING] - even[k]) * (u - k); };

  // The bridge as a strip of floor, and a wall along each side of it that joins the one around the garden.
  const B = G.bridge, line = walkway(84), wide = B.width / 2, path = line.map((s) => [s.x, s.y, s.z, s.sx, s.sz].map(n3)), walls: number[][] = [], first = line.findIndex((s) => s.t > 0.055);
  const inside = (x: number, z: number) => Math.hypot(x - ROCK.x, z - ROCK.z) < edge(Math.atan2(z - ROCK.z, x - ROCK.x));
  const ends = [-1, 1].map((side) => {
    const rail = line.map((s) => ({ x: s.x + s.sx * side * wide, y: s.y, z: s.z + s.sz * side * wide })), last = rail.findIndex((p, i) => i > first && inside(p.x, p.z));
    for (let i = first; i < last; i += 3) { const a = rail[i], b = rail[Math.min(last, i + 3)]; walls.push([a.x, a.z, b.x, b.z, Math.min(a.y, b.y) - 0.35, Math.max(a.y, b.y) + 2.4, side]); }
    return rail[last];
  });
  // The ring runs from the right side of the bridge around to its left.
  const angles = ends.map((p) => Math.atan2(p.z - ROCK.z, p.x - ROCK.x)), [low, high] = angles[0] < angles[1] ? [angles[1], angles[0] + Math.PI * 2] : [angles[0], angles[1] + Math.PI * 2], ring = angles[0] < angles[1] ? [ends[1]] : [ends[0]];
  for (let k = 1; k < RING; k++) { const a = low + ((high - low) * k) / RING, r = edge(a); ring.push({ x: ROCK.x + Math.cos(a) * r, y: LEVEL, z: ROCK.z + Math.sin(a) * r }); }
  ring.push(angles[0] < angles[1] ? ends[0] : ends[1]);
  for (let i = 0; i + 1 < ring.length; i++) walls.push([ring[i].x, ring[i].z, ring[i + 1].x, ring[i + 1].z, LEVEL - 1, LEVEL + 3.2, 0]);

  const wet = (x: number, z: number): boolean => waterLevel(x, z) > height(x, z) - 0.03 && (Math.hypot(x - POOL.x, z - POOL.z) < POOL.radius * 1.5 || (downstream(x, z).along > 0 && Math.abs(downstream(x, z).aside) < RUNNEL * 1.6));
  const way = (x: number, z: number): number => { const dx = x - ROCK.x, dz = z - ROCK.z, off = dx * Math.cos(entrance) + dz * Math.sin(entrance), aside = Math.abs(dz * Math.cos(entrance) - dx * Math.sin(entrance) + 0.5 * Math.sin(off * 0.8)); return smooth(1.3, 0.5, aside) * smooth(1.5, 4.5, off); };
  const green = Array.from(map, (_, k) => { const x = ROCK.x - half + (k % n) * C, z = ROCK.z - half + Math.floor(k / n) * C; return floor(x, z) && !wet(x, z) ? +(1 - 0.8 * way(x, z)).toFixed(2) : 0; });

  // Plants: trees at chosen places, the rest where each kind likes it.
  const rnd = random(I.seed + 7100), range = (a: number, b: number) => a + (b - a) * rnd(), plants: TreeRow[] = [], put = (kind: string, x: number, z: number, scale: number, hue: number, lean: number, sink: number) => plants.push([x, height(x, z) - sink, z, rnd() * 6.283, scale, range(0.95, 1.08), hue, 1, lean, kind].map((v) => (typeof v === 'number' ? n3(v) : v)) as TreeRow);
  for (const t of G.trees) { const p = place(t.deg, t.off); put(t.kind, p.x, p.z, t.scale, range(0.3, 0.55), range(-0.07, 0.07), 0.12); }
  const trunks = plants.map((p) => ({ x: p[0], z: p[2] })), view = (G.view.deg * Math.PI) / 180;
  for (const [kind, count] of Object.entries(G.plants)) for (let c = 0; c < count; c++) {
    let best: [number, number] | null = null, most = -1e9;
    for (let tries = 0; tries < 90; tries++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 8.8, x = ROCK.x + Math.cos(a) * r, z = ROCK.z + Math.sin(a) * r, room = edge(a) - r, pool = Math.hypot(x - POOL.x, z - POOL.z) - POOL.radius, trunk = Math.min(...trunks.map((t) => Math.hypot(t.x - x, t.z - z))), next = Math.min(9, ...plants.map((p) => Math.hypot(p[0] - x, p[2] - z)));
      if (room < -0.25 || !floor(x, z) || way(x, z) > 0.05 || trunk < 0.5 || next < 0.42 || (wet(x, z) !== kind.startsWith('reed'))) continue;
      const seen = between(a, view) < (G.view.half * Math.PI) / 180;
      const score = kind.startsWith('fern') ? -Math.abs(room - 0.5) * 0.9 - trunk * 0.12 - (seen ? 0.5 : 0) - Math.max(0, 1 - next) : kind.startsWith('bell') ? -Math.abs(pool - 0.9) * 0.5 - Math.max(0, 0.7 - next) + (seen ? 0.35 : 0) - Math.max(0, 1 - room) : kind.startsWith('reed') ? -Math.abs(pool + 0.35) : (seen ? 0.8 : 0) - Math.abs(room - 0.7) * 0.6;
      if (score + rnd() * 0.5 > most) { most = score; best = [x, z]; }
    }
    if (best) put(kind, best[0], best[1], kind.startsWith('fern') ? range(0.75, 1.15) : range(0.8, 1.1), range(0.2, 0.6), 0, 0.02);
  }
  return {
    x: ROCK.x, z: ROCK.z, radius: ROCK.radius, bottom: ROCK.bottom, level: LEVEL, cell: C, half, heights: Array.from(map, n3), green, plants, path, width: B.width, walls: walls.map((w) => w.map(n3)),
    pool: { x: POOL.x, z: POOL.z, radius: n3(POOL.radius * 1.15), level: n3(POOL.level) }, entrance: n3(entrance), ends: ENDS,
  };
};

/** A shape that lies a little below the surface, wherever it faces up, so that ground people stand on never shades itself. */
const sunk = (m: Mesh, by: number): Mesh => ({ ...m, position: m.position.map((v, i) => (i % 3 === 1 ? v - by * smooth(0.3, 0.8, m.normal[i]) * (1 - m.masks[Math.floor(i / 3) * 4 + 1] / 255) : v)) });

/** Makes one rock, or one of the bridges that follow them in the list. The last two are the way up to the garden and the arch. */
const make = (i: number): Made => {
  const rock = I.rocks[i] as (typeof I.rocks)[number] | undefined, stairs = i === ROCKS + I.bridges.length, arch = i > ROCKS + I.bridges.length, solid = rock ? (rock.shape === 'needles' ? needleSolid(rock, i) : rockSolid(rock, i)) : stairs ? walkwaySolid() : arch ? archSolid() : bridgeSolid(i - ROCKS), size = rock ? Math.sqrt(rock.radius / 9) : arch ? 1.05 : 0.7;
  const far = rock?.distant ?? false, name = rock?.name ?? (stairs ? 'walkway' : arch ? 'arch' : `bridge ${i - ROCKS}`), garden = name === 'garden';
  const budget = rock ? 9000 * ((rock.radius * rock.height) / 800) ** 0.6 * (rock.shape === 'hammer' || rock.shape === 'stack' ? 1.2 : 1) * (far ? 0.8 : 1) * (garden ? 3 : 1) : stairs ? 9000 : arch ? 17000 : 3600;
  const rnd = random(I.seed + 400 + i), full = meshSolid(solid, size), share = (n: number, m: Mesh) => Math.min(1, n / tris(m));
  const l0 = simplify(full, 5, share(budget, full), false), l1 = simplify(l0, 9, share(budget * 0.3, l0), false, 0.7), l2 = simplify(l1, 14, share(budget * 0.09, l1), false, 0.4), shade = far ? null : simplifyShape(garden || stairs ? sunk(l0, garden ? 0.45 : 0.2) : l0, (garden || stairs ? 0.16 : 0.34) * size);
  // Rocks beyond reach never need the finest level.
  const ropes = solid.ropes ?? [], tied = (m: Mesh, sides: number, skip: number, thinnest: number) => (ropes.length ? withRopes(m, ropes, sides, skip, thinnest) : m);
  const meshes = far ? [null, l1, l2] : [tied(withTubes(l0, solid.tubes, 4, 1, 0), arch ? 9 : 5, 1, 0), tied(withTubes(l1, solid.tubes, 3, 2, 0.03), arch ? 6 : 3, 2, 0.03), tied(withTubes(l2, solid.tubes, 3, 4, 0.09), 3, 5, 0.06)];
  const leaf = clamp(0.27 + 0.18 * size, 0.34, 0.6), near = far ? [] : growLeaves(l0, solid, garden || arch ? 0.34 : leaf, garden ? 2.1 : arch ? 1.35 : 0.78, 0.3, rnd), away = growLeaves(l1, solid, leaf * (far ? 2.2 : garden ? 1.25 : 1.5), garden ? 1.1 : arch ? 0.95 : 0.74, far ? 0 : 0.55, rnd);
  const lo: P3 = [1e9, 1e9, 1e9], hi: P3 = [-1e9, -1e9, -1e9];
  for (let v = 0; v < full.position.length; v += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], full.position[v + c]); hi[c] = Math.max(hi[c], full.position[v + c]); }
  const [x, y, z] = [0, 1, 2].map((c) => +((lo[c] + hi[c]) / 2).toFixed(2)), meadow = rock ? sowMeadow(rock, solid, random(I.seed + 700 + i)) : { trees: [], plants: [] };
  return {
    plants: meadow.plants, trees: rock ? [...plant(rock, solid, rnd), ...meadow.trees] : arch ? plantArch(solid, rnd) : [], falls: rock ? spring(rock, solid) : [], garden: garden ? layGarden(l0) : undefined, meshes, shade: shade && ropes.length ? withRopes(shade, ropes, 3, 3, 0.05) : shade, near: flat(near), away: flat(away), item: { name, x, y, z, radius: +(Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2).toFixed(2), size: +size.toFixed(2) },
    note: `${meshes.map((m) => (m ? tris(m) : '-')).join('/')} shade ${shade ? tris(shade) : '-'}, leaves ${near.length}/${away.length}, ${lo.map((v) => v.toFixed(0)).join(' ')} to ${hi.map((v) => v.toFixed(0)).join(' ')}`,
  };
};

if (!isMainThread) {
  parentPort!.on('message', (i: number) => parentPort!.postMessage(make(i)));
  await new Promise(() => {}); // the main thread ends this one
}

/** One worker per core, each asking for the next piece when it is done. The largest rocks go first. */
const made: Made[] = [];
{
  const cost = (i: number) => { const r = I.rocks[i]; return i >= ROCKS + I.bridges.length || r?.name === 'garden' ? 1e4 : !r ? 3e3 : (r.shape === 'hammer' ? 3 : 1) * Math.min(r.radius, 21) ** 0.2 * r.height; };
  const queue = Array.from({ length: ROCKS + I.bridges.length + 2 }, (_, i) => i).sort((a, b) => cost(b) - cost(a));
  await Promise.all(Array.from({ length: Math.min(8, Math.max(1, availableParallelism() - 2)) }, () => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url)), next = () => { const i = queue.shift(); if (i === undefined) { void worker.terminate(); resolve(); } else { worker.once('message', (m: Made) => { made[i] = m; next(); }); worker.postMessage(i); } };
    worker.once('error', reject);
    next();
  })));
  log(`${made.length} shapes`);
}

const quiet = new Logger(Logger.Verbosity.ERROR);
const doc = new Document().setLogger(quiet), buffer = doc.createBuffer(), scene = doc.createScene('islands'), material = doc.createMaterial('island');
const flora = new Document().setLogger(quiet), pots = flora.createBuffer(), garden = flora.createScene('leaves');
const addLeaves = (name: string, l: ReturnType<typeof flat>): void => {
  if (!l.at.length) return;
  const acc = (type: 'VEC3' | 'VEC4', values: Float32Array) => flora.createAccessor().setType(Accessor.Type[type]).setArray(values as never).setBuffer(pots);
  garden.addChild(flora.createNode(name).setMesh(flora.createMesh().addPrimitive(flora.createPrimitive().setMode(Primitive.Mode.POINTS).setAttribute('POSITION', acc('VEC3', l.at)).setAttribute('NORMAL', acc('VEC3', l.facing))
    .setAttribute('_STEM', acc('VEC4', l.stem)).setAttribute('_LEAF', acc('VEC4', l.leaf)).setAttribute('_ROOT', acc('VEC4', l.root)))));
};
made.forEach(({ meshes, shade, near, away }, i) => {
  meshes.forEach((m, l) => { if (m) addMesh(doc, scene, buffer, material, `island_${i}_lod${l}`, m); });
  if (shade) addMesh(doc, scene, buffer, material, `island_${i}_shade`, shade);
  addLeaves(`leaves_${i}_near`, near);
  addLeaves(`leaves_${i}_far`, away);
});

const PEBBLES = 5;
for (let k = 0; k < PEBBLES; k++) {
  const full = meshSolid(pebbleSolid(k), 0.25), l0 = simplify(full, 1, 300 / tris(full), false), l1 = simplify(l0, 1, 0.3, false);
  [l0, l1].forEach((m, l) => addMesh(doc, scene, buffer, material, `pebble_${k}_lod${l}`, m));
}

/** Whether any vertex lies within `reach` of a place. */
const nearer = (p: Float32Array, x: number, y: number, z: number, reach: number): boolean => { for (let i = 0; i < p.length; i += 3) if ((p[i] - x) ** 2 + (p[i + 1] - y) ** 2 + (p[i + 2] - z) ** 2 < reach * reach) return true; return false; };

// Stones gather around the rocks, mostly below their crowns.
const stones: number[][] = [];
{
  const land = await GroundMap.read(OUT + 'terrain.glb', -116, -216, 308, 300, 1), ground = (x: number, z: number) => (x > -115 && x < 191 && z > -215 && z < 83 ? land.sample(land.y, x, z) : -99);
  const rnd = random(I.seed + 900), range = (a: number, b: number) => a + (b - a) * rnd(), S = I.stones, near = I.rocks.filter((r) => !r.distant), weight = near.map((r) => Math.sqrt(r.radius * r.height)), all = weight.reduce((a, b) => a + b);
  for (let tries = 0; stones.length < S.count && tries < 20000; tries++) {
    let pick = rnd() * all, r = 0;
    while ((pick -= weight[r]) > 0) r++;
    const rock = near[r], a = rnd() * 6.283, t = range(-0.12, 0.75), size = S.size[0] + (S.size[1] - S.size[0]) * rnd() ** 2.2;
    const off = rock.radius * (0.35 + 0.75 * clamp(t, 0, 1)) + size + range(0.6, 0.75 * rock.radius), x = rock.x + Math.cos(a) * off, z = rock.z + Math.sin(a) * off, y = rock.bottom + rock.height * t;
    if (y < (rock.name === 'dawn' ? 21 : rock.x > 180 ? 40 : 2) || stones.some((s) => Math.hypot(s[0] - x, s[1] - y, s[2] - z) < 2.2 * (s[3] + size))) continue;
    if ([[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, b]) => y - 2 * size - 1.5 * S.bob[1] - ground(x + a, z + b) < 4)) continue;
    // Clear of the real shapes, slabs and roots included, also when it moves.
    const room = size * 1.05 + 1.5 * S.bob[1] + 0.5;
    if (made.some(({ item, meshes }) => Math.hypot(item.x - x, item.y - y, item.z - z) < item.radius + room + 2 && nearer(meshes[1]!.position, x, y - size * 0.5, z, room))) continue;
    stones.push([x, y, z, size, rnd() * 6.283, Math.floor(rnd() * PEBBLES), rnd(), range(S.bob[0], S.bob[1]), range(S.riseSeconds[0], S.riseSeconds[1]), range(S.turnSeconds[0], S.turnSeconds[1]) * (rnd() < 0.5 ? -1 : 1)].map((v) => +v.toFixed(3)));
  }
}

console.table(Object.fromEntries(made.map((m) => [m.item.name, m.note])));
const size = await save(doc, OUT + 'islands.glb'), size2 = await save(flora, OUT + 'islandLeaves.glb');
await writeFile(OUT + 'islands.json', JSON.stringify({ items: made.map((m) => m.item), treeFields: ['x', 'y', 'z', 'yaw', 'scale', 'stretch', 'hue', 'sky', 'lean', 'kind'], trees: made.flatMap((m) => m.trees), plants: made.flatMap((m) => m.plants), falls: made.flatMap((m) => m.falls), pebbles: PEBBLES, stoneFields: ['x', 'y', 'z', 'size', 'yaw', 'shape', 'phase', 'bob', 'riseSeconds', 'turnSeconds'], stones, garden: made.find((m) => m.garden)!.garden }));
log(`islands.glb ${(size / 1e3).toFixed(0)} kB, islandLeaves.glb ${(size2 / 1e3).toFixed(0)} kB, ${stones.length} stones`);
