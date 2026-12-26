// Where the bark of a tree really is, for animals small enough to sit on it.
import { Ray, Vector3, type Mesh } from 'three/webgpu';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { ForestPlan } from '../world/forestPlan.ts';
import type { Home } from './range.ts';
import type { Crown } from './rays.ts';

/** A trunk to climb: its foot, how far its bark reaches by angle and height, the middle that this is measured from, and where climbing starts. */
export interface Trunk { x: number; y: number; z: number; r: number; low: number; out(angle: number, high: number): number; middle(high: number): readonly [x: number, z: number] }
const FOOT = [0, 0] as const;

const AROUND = 28, ROWS = 11, STEP = 0.2;

/** Reads a map of the bark between its samples. */
const read = (map: Float32Array) => (angle: number, high: number): number => {
  const u = ((((angle / (Math.PI * 2)) % 1) + 1) % 1) * AROUND, v = Math.min(ROWS - 1.001, Math.max(0, high / STEP)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, get = (p: number, q: number) => map[q * AROUND + (p % AROUND)];
  return (get(i, j) * (1 - a) + get(i + 1, j) * a) * (1 - b) + (get(i, j + 1) * (1 - a) + get(i + 1, j + 1) * a) * b;
};

/** Trunks near a place, at most `most` of them. Without the shapes of the trees they are plain poles. */
export const trunksOf = (plan: ForestPlan, forest: GLTF | null, home: Home, most: number): Trunk[] => plan.plants
  .filter((p) => { const { name, trunk } = plan.kinds[p[9]], r = trunk * p[4]; return trunk > 0 && name !== 'hero' && !name.startsWith('elder') && r > 0.13 && r < 1 && Math.hypot(p[0] - home.x, p[2] - home.z) < home.radius; })
  .sort((a, b) => ((a[0] * 7.3 + a[2]) % 1) - ((b[0] * 7.3 + b[2]) % 1)).slice(0, most)
  .map(([x, y, z, yaw, scale, stretch, , , lean, kind]) => {
    const { name, trunk } = plan.kinds[kind], r = trunk * scale, skin = forest?.scene.getObjectByName(`${name}_skin_lod0`) as Mesh | undefined, wood = (skin ?? forest?.scene.getObjectByName(`${name}_wood_lod0`)) as Mesh | undefined;
    if (!wood) return { x, y, z, r, low: 0, out: () => r, middle: () => FOOT };
    // The corners of all pieces near the ground, turned and scaled the way the shader does it.
    const at = wood.geometry.getAttribute('position'), index = wood.geometry.getIndex()!, c = Math.cos(yaw), s = Math.sin(yaw), pieces: Vector3[][] = [], top = STEP * ROWS;
    const corner = (i: number) => { const px = (at.getX(i) + at.getY(i) * lean) * scale, pz = at.getZ(i) * scale; return new Vector3(px * c + pz * s, at.getY(i) * stretch * scale, pz * c - px * s); };
    for (let i = 0; i < index.count; i += 3) { const t = [0, 1, 2].map((k) => corner(index.getX(i + k))); if (Math.min(t[0].y, t[1].y, t[2].y) < top) pieces.push(t); }
    const map = new Float32Array(AROUND * ROWS), ray = new Ray(), hit = new Vector3();
    if (skin) {
      // A stem on stilts, slender and bowed. Follow its middle from the top row down, and look for the bark from inside, so that the stilts do not count.
      const axis: [number, number][] = [], low = Math.min(STEP * (ROWS - 3), 0.62 * scale * stretch + 0.1);
      let cx = 0, cz = 0;
      for (let j = ROWS - 1; j >= 0; j--) {
        const high = Math.max(low, j * STEP), near = pieces.filter((t) => Math.min(t[0].y, t[1].y, t[2].y) <= high && Math.max(t[0].y, t[1].y, t[2].y) >= high);
        const shoot = (a: number) => {
          ray.origin.set(cx, high, cz); ray.direction.set(Math.cos(a), 0, Math.sin(a));
          let least = 1;
          for (const t of near) if (ray.intersectTriangle(t[0], t[1], t[2], false, hit)) least = Math.min(least, hit.distanceTo(ray.origin));
          return least;
        };
        // The first row starts from the average of what is there. Then opposite sides are evened out.
        if (j === ROWS - 1) { let n = 0, sx = 0, sz = 0; for (const t of near) for (const c of t) if (Math.hypot(c.x, c.z) < 0.9 * scale) { sx += c.x; sz += c.z; n++; } if (n) { cx = sx / n; cz = sz / n; } }
        for (let k = 0; k < 6; k++) { const [e, n, w, s] = [0, 1, 2, 3].map((q) => Math.min(0.5, shoot((q * Math.PI) / 2))); cx += (e - w) / 2; cz += (n - s) / 2; }
        axis[j] = [cx, cz];
        for (let i = 0; i < AROUND; i++) map[j * AROUND + i] = Math.min(r * 2, shoot((i / AROUND) * Math.PI * 2));
      }
      return { x, y, z, r, low, out: read(map), middle: (high) => { const v = Math.min(ROWS - 1.001, Math.max(0, high / STEP)), j = Math.floor(v), b = v - j; return [axis[j][0] * (1 - b) + axis[j + 1][0] * b, axis[j][1] * (1 - b) + axis[j + 1][1] * b]; } };
    }
    for (let j = 0; j < ROWS; j++) {
      const high = j * STEP, near = pieces.filter((t) => Math.min(t[0].y, t[1].y, t[2].y) <= high && Math.max(t[0].y, t[1].y, t[2].y) >= high);
      for (let i = 0; i < AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2;
        ray.origin.set(Math.cos(a) * 3, high, Math.sin(a) * 3);
        ray.direction.set(-Math.cos(a), 0, -Math.sin(a));
        let least = 3;
        for (const t of near) if (ray.intersectTriangle(t[0], t[1], t[2], false, hit)) least = Math.min(least, hit.distanceTo(ray.origin));
        map[j * AROUND + i] = least < 3 ? 3 - least : 0;
      }
    }
    return { x, y, z, r, low: 0, out: read(map), middle: () => FOOT };
  });

/** Where the roots of the great tree lie on the ground. */
export const rootsOf = (plan: ForestPlan, forest: GLTF, land: { height(x: number, z: number): number }): { x: number; z: number }[] => {
  const p = plan.plants.find((q) => plan.kinds[q[9]].name === 'hero'), wood = forest.scene.getObjectByName('hero_wood_lod0') as Mesh | undefined, found = new Map<string, { x: number; z: number }>();
  if (!p || !wood) return [];
  const [x, y, z, yaw, scale, stretch, , , lean] = p, at = wood.geometry.getAttribute('position'), c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < at.count; i++) {
    const px = (at.getX(i) + at.getY(i) * lean) * scale, pz = at.getZ(i) * scale, q = { x: x + px * c + pz * s, z: z + pz * c - px * s }, up = y + at.getY(i) * stretch * scale - land.height(q.x, q.z);
    if (up > -0.03 && up < 1.7) found.set(`${Math.round(q.x / 0.3)},${Math.round(q.z / 0.3)}`, q);
  }
  return [...found.values()];
};

/** Treetops, for animals that fly over them. */
export const crownsOf = (plan: ForestPlan): Crown[] => plan.plants.flatMap((p) => {
  const { height, radius, trunk } = plan.kinds[p[9]];
  return trunk > 0 ? [{ x: p[0], z: p[2], top: p[1] + height * p[4], r: radius * p[4] }] : [];
});
