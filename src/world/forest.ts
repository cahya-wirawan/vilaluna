import { ClampToEdgeWrapping, DataTexture, Group, HalfFloatType, LinearFilter, RGBAFormat, type Frustum, type InstancedBufferGeometry, type Mesh, type PerspectiveCamera, type Points, type Vector3 } from 'three/webgpu';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { thrift } from '../core/thrift.ts';
import { createBarkMaterial, createLeafMaterial, type PlantShading } from '../rendering/plantMaterials.ts';
import { createSkinMaterial } from '../rendering/skinMaterial.ts';
import type { TreeRow } from './islands.ts';
import { Grass } from './grass.ts';
import type { ForestPlan } from './forestPlan.ts';
import { PlantField, sameShape, skinGeometry, unfoldLeaves, woodGeometry, type Level, type PlantRow } from './plantField.ts';

/**
 * A map of the land in half floats. field.bin: R height, G fertility, B moisture, A shade under the
 * trees. mist.bin: R ground height, G mist, B its thickness, A spray.
 */
export const createMapTexture = (data: ArrayBuffer, n: number): DataTexture => {
  const t = new DataTexture(new Uint16Array(data), n, n, RGBAFormat, HalfFloatType);
  t.magFilter = t.minFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
};

/** The hero tree, the smaller trees, undergrowth, hanging gardens and grass. */
export class Forest {
  readonly group = new Group();
  /** One for each kind in the plan, in the same order. */
  readonly fields: PlantField[] = [];
  private readonly grass: Grass;

  /** `aloft`: trees on the floating rocks. They are drawn like all others, but nobody can reach them. */
  constructor(gltf: GLTF, plan: ForestPlan, shading: PlantShading, aloft: TreeRow[]) {
    this.group.name = 'forest';
    const leaf = createLeafMaterial(shading), bark = createBarkMaterial(shading), image = createBarkMaterial(shading, false), mirrors = quality.reflection > 0, [near, wide, short] = [CONFIG.water.reflection.plants, CONFIG.water.reflection.trees, CONFIG.water.reflection.lean], L = CONFIG.forest.lod, k = quality.lodScale;
    // Several levels use the same shape: for the eye, for shadows and in the mirror.
    const shapes = new Map<string, InstancedBufferGeometry>(), once = (name: string, make: (mesh: Mesh) => InstancedBufferGeometry) => {
      const known = shapes.get(name);
      if (known) return sameShape(known);
      const made = make(gltf.scene.getObjectByName(name) as Mesh);
      shapes.set(name, made);
      return made;
    };
    const wood = (name: string, lod: number) => ({ geometry: once(`${name}_wood_lod${lod}`, woodGeometry), material: bark });
    const few = quality.leaves, large = few ** -0.42;
    const leaves = (name: string, level: number, share = 1, grow = 1) => ({ geometry: unfoldLeaves(gltf.scene.getObjectByName(`${name}_leaves`) as Points, level, share, grow), material: leaf });
    const thin = createSkinMaterial(shading), sail = createSkinMaterial(shading, true), skin = (name: string, lod: number) => ({ geometry: once(`${name}_skin_lod${lod}`, skinGeometry), material: name.startsWith('parasol') ? sail : thin });
    const [t0, second, t2] = L.trees.map((d) => d * k), h0 = L.hero * k, [p0, p1] = L.plants.map((d) => d * k);
    const nearShadow = L.shadow, farShadow = quality.shadowDistance;

    plan.kinds.forEach(({ name, height, radius, trunk, skin: skinned }, kind) => {
      const rows = [...plan.plants.filter((r) => r[9] === kind), ...aloft.filter((r) => r[9] === name).map((r) => r.slice(0, 9) as number[])].map(([x, y, z, yaw, scale, stretch, hue, sky, lean]): PlantRow => ({ x, y, z, yaw, scale, stretch, hue, sky, lean }));
      let levels: Level[];
      if (name === 'hero' || name.startsWith('oldtree')) {
        const h1 = (name === 'hero' ? L.heroFar : L.oldFar) * k;
        levels = [
          { parts: [wood(name, 0), leaves(name, 0, few, large)], cascades: [], visible: true, shows: (d, v) => v && d < h0 },
          { parts: [wood(name, 1), leaves(name, 1, few, large)], cascades: [], visible: true, shows: (d, v) => v && d >= h0 && d < h1 },
          { parts: [wood(name, 2), leaves(name, 2, 0.5 * (0.4 + 0.6 * few), 1.36 * (few < 1 ? 1.14 : 1))], cascades: [], visible: true, shows: (d, v) => v && d >= h1 },
          { parts: [wood(name, 2), leaves(name, 2)], cascades: [0], visible: false, shows: (d, _v, _m, c) => c && d < nearShadow },
          { parts: [wood(name, 2), leaves(name, 2, 0.4, 1.52)], cascades: [1, 2], visible: false, shows: (d, _v, _m, c) => c && d < farShadow },
        ];
        if (mirrors) levels.push({ parts: [{ ...wood(name, 2), material: image }, leaves(name, 2, 0.6, 1.24)], cascades: [], visible: false, mirrored: true, shows: (d, _v, m) => m && d < wide });
      } else if (skinned && trunk > 0) {
        const near = (name.startsWith('elder') ? L.elder : L.skins[0]) * k, far = L.skins[1] * k;
        levels = [
          { parts: [skin(name, 0)], cascades: [0], visible: true, shows: (d, v) => v && d < near },
          { parts: [skin(name, 1)], cascades: [], visible: true, shows: (d, v) => v && d >= near && d < far },
          { parts: [skin(name, 2)], cascades: [], visible: true, shows: (d, v) => v && d >= far },
          { parts: [skin(name, 1)], cascades: [0], visible: false, shows: (d, v, _m, c) => c && d < nearShadow && !(v && d < near) },
          { parts: [skin(name, 2)], cascades: [1, 2], visible: false, shows: (d, _v, _m, c) => c && d < farShadow },
        ];
        if (mirrors) levels.push({ parts: [skin(name, 2)], cascades: [], visible: false, mirrored: true, shows: (d, _v, m) => m && d < wide });
      } else if (skinned) {
        const cull = L.plantCull * k * (name.startsWith('parasol') ? L.crown[1] : name.startsWith('step') ? L.crown[0] : name.startsWith('globe') ? 1.5 : 1);
        levels = [
          { parts: [skin(name, 0)], cascades: [0], visible: true, shows: (d, v) => v && d < p0 },
          { parts: [skin(name, 1)], cascades: [0], visible: true, shows: (d, v) => v && d >= p0 && d < p1 },
          { parts: [skin(name, 2)], cascades: [], visible: true, shows: (d, v) => v && d >= p1 && d < cull },
        ];
      } else if (/^(tree|blossom)/.test(name)) {
        // So many stand on the Windmoor, with so many petals, that they get simpler a little sooner.
        const many = name.startsWith('blossom'), half = many ? 0.7 : 1, t1 = second * (many ? L.blossoms : 1);
        levels = [
          { parts: [wood(name, 0), leaves(name, 0, few, large)], cascades: [], visible: true, shows: (d, v) => v && d < t0 },
          { parts: [wood(name, 1), leaves(name, 1, few * half, large * Math.sqrt(1 / half))], cascades: [], visible: true, shows: (d, v) => v && d >= t0 && d < t1 },
          { parts: [wood(name, 2), leaves(name, 2, 0.42 * (0.4 + 0.6 * few), 1.5 * (few < 1 ? 1.14 : 1))], cascades: [], visible: true, shows: (d, v) => v && d >= t1 && (d < t2 || thrift.lean) },
          // From the terraces one sees all the trees of the lake at once. One more draw call each is worth it, unless those are what is short.
          { parts: [wood(name, 3), leaves(name, 2, 0.26 * (0.4 + 0.6 * few), 1.84 * (few < 1 ? 1.14 : 1))], cascades: [], visible: true, shows: (d, v) => v && d >= t2 && !thrift.lean },
          { parts: [wood(name, 2), leaves(name, 2, 0.7, 1.18)], cascades: [0], visible: false, shows: (d, _v, _m, c) => c && d < nearShadow },
          { parts: [wood(name, 3), leaves(name, 2, 0.25, 1.86)], cascades: [1, 2], visible: false, shows: (d, _v, _m, c) => c && d < (many ? Math.min(farShadow, L.blossomShadow) : farShadow) },
        ];
        if (mirrors) levels.push({ parts: [{ ...wood(name, 2), material: image }, leaves(name, 2, 0.4, 1.54)], cascades: [], visible: false, mirrored: true, shows: (d, _v, m) => m && d < (thrift.lean ? wide * short : wide) });
      } else {
        const vine = name.startsWith('vine'), cull = (vine ? L.vineCull : L.plantCull) * k, bare = vine ? L.vineStem * k : p1; // from `bare` on, no stems are drawn
        levels = [
          { parts: [wood(name, 0), leaves(name, 0)], cascades: [0], visible: true, shows: (d, v) => v && d < p0 },
          { parts: [wood(name, 1), leaves(name, 1)], cascades: [0], visible: true, shows: (d, v) => v && d >= p0 && d < p1 },
          { parts: [leaves(name, 2, vine ? L.vineShare : 1, vine ? Math.sqrt(1 / L.vineShare) : 1)], cascades: [], visible: true, shows: (d, v) => v && d >= bare && d < cull },
        ];
        // Without its stem, and its shadow on the rock, a hanging vine falls apart into single leaves.
        if (vine) levels.push({ parts: [wood(name, 1), leaves(name, 2)], cascades: [0, 1], visible: true, shows: (d, v) => v && d >= p1 && d < bare });
        // Ferns and reeds close to the shore show up in the water beside them.
        if (mirrors) levels.push({ parts: [{ ...wood(name, 1), material: image }, leaves(name, 1)], cascades: [], visible: false, mirrored: true, shows: (d, _v, m) => m && !thrift.lean && d < near });
      }
      const field = new PlantField(name, rows, { height, radius, hangs: name.startsWith('vine') }, levels);
      this.fields.push(field);
      this.group.add(field.group);
    });
    this.grass = new Grass(shading);
    this.group.add(this.grass.group);
  }

  update(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null, lamp: Vector3): void {
    for (const f of this.fields) f.update(camera, frustum, mirror, lamp);
    this.grass.update(camera);
  }
}
