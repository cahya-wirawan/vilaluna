// All that lives only high up: sailkins and noddlings in the crown of the great fan tree, the young sailkins in their nest on a floating
// rock, and how they are drawn.
import { Group, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { AnimalShading } from '../rendering/animalMaterials.ts';
import { createNoddlingMaterial, createSailkinMaterial } from '../rendering/treetopMaterials.ts';
import type { Visitor } from './calm.ts';
import { Crowd } from './crowd.ts';
import type { Touchable } from './newcomers.ts';
import type { SkySpot } from '../world/skyPlan.ts';
import { Nestlings } from './nestlings.ts';
import { noddlingGeometry } from './noddlingShape.ts';
import { Noddlings } from './noddlings.ts';
import { sailkinGeometry } from './sailkinShape.ts';
import { Sailkins } from './sailkins.ts';

const FIELDS = [['iPlace', 4], ['iTurn', 4], ['iPose', 4], ['iLook', 4]] as const;
type Place = { x: number; y: number; z: number };

export class Treetop {
  readonly group = new Group();
  readonly sailkins: Sailkins;
  readonly noddlings: Noddlings;
  readonly nestlings: Nestlings;
  private readonly sails: Crowd;
  private readonly nods: Crowd;

  constructor(foot: Place, floor: (at: Place) => number, nest: SkySpot, shading: AnimalShading) {
    this.group.name = 'treetop';
    this.sailkins = new Sailkins(foot, floor);
    this.noddlings = new Noddlings(foot);
    this.nestlings = new Nestlings(nest);
    const { sailkins: K, noddlings: N } = CONFIG.wildlife, k = quality.lodScale;
    const crowd = (name: string, count: number, near: number, far: number, shapes: (level: 0 | 1) => ReturnType<typeof sailkinGeometry>, material: ReturnType<typeof createSailkinMaterial>): Crowd => {
      const c = new Crowd(name, count, FIELDS);
      c.add(shapes(0), material, { shows: (s) => s.seen && s.distance < near * k });
      c.add(shapes(1), material, { shows: (s) => s.seen && s.distance >= near * k && s.distance < far * k });
      c.add(shapes(1), material, { use: 'shadow', cascades: [0], shows: (s) => s.distance < 16 });
      this.group.add(c.group);
      return c;
    };
    this.sails = crowd('sailkins', this.sailkins.all.length + this.nestlings.all.length, K.lod, K.farthest, sailkinGeometry, createSailkinMaterial(shading));
    this.nods = crowd('noddlings', this.noddlings.all.length, N.lod, N.farthest, noddlingGeometry, createNoddlingMaterial(shading));
  }

  update(camera: PerspectiveCamera, frustum: Frustum, above: Visitor, night: number, dt: number, wet: number): void {
    if (dt > 0) { this.sailkins.update(dt, above); this.noddlings.update(dt, above, night, wet); this.nestlings.update(dt, above); }
    const write = (rows: Float32Array, k: number, a: Place & { size: number; turn: { x: number; y: number; z: number; w: number } }, pose: number[], look: number[]) => rows.set([a.x, a.y, a.z, a.size, a.turn.x, a.turn.y, a.turn.z, a.turn.w, ...pose, ...look], k);
    const sails = [...this.sailkins.all, ...this.nestlings.all];
    sails.forEach((a, i) => write(this.sails.rows, i * this.sails.stride, a, [a.open, a.look.yaw, a.look.nod, a.beats], [a.lids, a.glow, a.chance, a.swing]));
    this.noddlings.all.forEach((a, i) => write(this.nods.rows, i * this.nods.stride, a, [a.lean, a.look.yaw, a.look.nod, a.stretch], [a.lids, a.fluff, a.glow, a.chance]));
    this.sails.update(camera, frustum, null, (i, sphere) => { const a = sails[i]; sphere.center.set(a.x, a.y, a.z); sphere.radius = a.size * 0.95; });
    this.nods.update(camera, frustum, null, (i, sphere) => { const a = this.noddlings.all[i]; sphere.center.set(a.x, a.y + 0.1 * a.size, a.z); sphere.radius = a.size * 1.1; });
  }

  hear(above: Visitor): void { this.sailkins.hear(above); this.noddlings.hear(above); this.nestlings.hear(above); }

  /** The first of them along a view ray. */
  hit(from: Place, towards: Place): { who: Touchable; distance: number } | null {
    let nearest = Infinity, who: Touchable | null = null;
    for (const a of [...this.sailkins.all, ...this.noddlings.all, ...this.nestlings.all]) a.balls((x, y, z, r) => {
      const dx = x - from.x, dy = y - from.y, dz = z - from.z, along = dx * towards.x + dy * towards.y + dz * towards.z, off2 = dx * dx + dy * dy + dz * dz - along * along;
      if (along <= 0 || off2 >= r * r) return;
      const d = Math.max(0.3, along - Math.sqrt(r * r - off2));
      if (d < nearest) { nearest = d; who = a; }
    });
    return who && { who, distance: nearest };
  }
}
