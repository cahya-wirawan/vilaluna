// The tree of the year as one sees it: a single mesh with two levels of detail.
import { BufferAttribute, BufferGeometry, Color, Mesh, Sphere, Vector3, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { castIn } from '../rendering/sun.ts';
import { createYearMaterial, createYearState } from '../rendering/yearMaterial.ts';
import { quality } from '../core/quality.ts';
import type { Seasons } from './seasons.ts';
import type { YearParts } from './yearShape.ts';
import type { YearTree } from './yearTree.ts';

const T = CONFIG.seasons.tree, TONES = { green: new Color(T.colours.drop), seeds: new Color(T.colours.core), frost: new Color(T.colours.ice), buds: new Color(T.colours.rim) };

export class YearMesh {
  readonly mesh: Mesh;
  private readonly tree: YearTree;
  private readonly ranges: YearParts['ranges'];
  private readonly state = createYearState();
  private readonly sphere: Sphere;

  constructor(tree: YearTree, parts: YearParts, shading: AnimalShading) {
    const g = new BufferGeometry(), set = (name: string, data: number[], size: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
    // Numbers of 16 bits are exact enough for all the rest, and save memory on phones. The shader stretches them again.
    const pack = (name: string, data: number[]): number[] => {
      const most = [0, 1, 2, 3].map((c) => { let m = 1e-6; for (let i = c; i < data.length; i += 4) m = Math.max(m, Math.abs(data[i])); return m; });
      g.setAttribute(name, new BufferAttribute(Int16Array.from(data, (v, i) => Math.round((v / most[i % 4]) * 32767)), 4, true));
      return most;
    };
    set('position', parts.position, 3);
    g.setAttribute('normal', new BufferAttribute(Int16Array.from({ length: (parts.normal.length / 3) * 4 }, (_, i) => (i % 4 === 3 ? 0 : Math.round(parts.normal[Math.floor(i / 4) * 3 + (i % 4)] * 32767))), 4, true));
    const scale = { part: pack('aPart', parts.part), more: pack('aMore', parts.more), base: pack('aBase', parts.base) }, count = parts.position.length / 3;
    g.setIndex(new BufferAttribute(count < 65536 ? new Uint16Array(parts.index) : new Uint32Array(parts.index), 1));
    this.tree = tree;
    this.ranges = parts.ranges;
    this.mesh = new Mesh(g, createYearMaterial(shading, this.state, scale));
    this.mesh.name = 'tree of the year';
    this.mesh.position.set(tree.x, tree.y, tree.z);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.sphere = new Sphere(new Vector3(tree.x + T.lean, tree.y + 1.6, tree.z), 2.9);
    g.setDrawRange(0, parts.ranges[0].count);
    castIn(this.mesh, [0], true);
  }

  update(camera: PerspectiveCamera, frustum: Frustum, { share }: Seasons): void {
    const { mesh, state, tree } = this, away = camera.position.distanceTo(this.sphere.center);
    mesh.visible = away < T.farthest && frustum.intersectsSphere(this.sphere);
    if (!mesh.visible) return;
    const { start, count } = this.ranges[away < T.near * quality.lodScale ? 0 : 1];
    mesh.geometry.setDrawRange(start, count);
    mesh.castShadow = away < T.shadow;
    state.shares.value.set(share.green, share.seeds, share.frost, share.buds);
    state.stir.value = tree.stir; state.age.value = tree.age; state.round.value = T.round[tree.season];
    const tone = state.tone.value.setRGB(0, 0, 0);
    for (const s of ['green', 'seeds', 'frost', 'buds'] as const) { tone.r += TONES[s].r * share[s]; tone.g += TONES[s].g * share[s]; tone.b += TONES[s].b * share[s]; }
  }
}
