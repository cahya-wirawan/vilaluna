// What one sees of the dreams besides the canyon itself: the petal, and the thing that lies there in the morning.
import { Group, Mesh, type DataTexture } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Atmosphere } from '../rendering/atmosphere.ts';
import { createDreamMaterial, createDreamState } from '../rendering/dreamMaterials.ts';
import { touchField } from '../rendering/touchField.ts';
import { DREAMS, type Dream, type Dreams } from './dreams.ts';
import { KEEPSAKE_SHAPES, petal, type Shape } from './dreamShapes.ts';
import { staticGeometry } from './geometry.ts';

const K = CONFIG.dreams.keepsakes, clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export class DreamMesh {
  readonly group = new Group();
  private readonly things: Record<Dream, Mesh>;
  private readonly petal: Mesh;
  private readonly state = createDreamState();
  private turn = 0;
  private yaw = 0;
  private lean = 0;

  constructor(atmosphere: Atmosphere, noise: DataTexture) {
    const material = createDreamMaterial(atmosphere, noise, this.state);
    const mesh = (name: string, { position, normal, part, index }: Shape): Mesh => {
      const m = new Mesh(staticGeometry({ position: [position, 3], normal: [normal, 3], aPart: [part, 4] }, index), material);
      m.name = `dream_${name}`;
      m.visible = false;
      m.receiveShadow = true;
      m.rotation.order = 'YXZ';
      this.group.add(m);
      return m;
    };
    this.group.name = 'dreams';
    this.things = Object.fromEntries(DREAMS.map((d) => [d, mesh(d, KEEPSAKE_SHAPES[d]())])) as Record<Dream, Mesh>;
    this.petal = mesh('petal', petal());
    this.petal.receiveShadow = false;
  }

  update(dt: number, dreams: Dreams): void {
    const { lies, gone } = dreams, what = lies ?? gone;
    this.turn += dt;
    for (const d of DREAMS) this.things[d].visible = what?.dream === d;
    if (what) {
      const m = this.things[what.dream], since = lies ? 0 : dreams.since, up = smooth(0, K.rises * 0.7, since), k = Math.max(0.001, smooth(0, 1.2, dreams.waits) * (1 - smooth(K.rises * 0.72, K.rises, since)));
      // The grass lies down around it, so that it can be found.
      if (lies) touchField.fold(what.x, what.z, dt, K.bed);
      m.position.set(what.x, what.y + 0.015 + up * K.lifts + (lies ? 0.012 * (1 + Math.sin(this.turn * 0.9)) : 0), what.z);
      m.rotation.set(0, this.turn * 0.22 + up * 5.5, 0);
      m.scale.setScalar(k * K.size * (1 + 0.25 * up));
      this.state.glow.value = K.glow * (1 + 1.6 * up);
    }
    const small = dreams.look === 'small', p = this.petal;
    p.visible = small;
    if (!small) return void (this.yaw = dreams.yaw);
    // It turns to where they look, but takes its time, and leans into the turn.
    const off = Math.atan2(Math.sin(dreams.yaw - this.yaw), Math.cos(dreams.yaw - this.yaw)), step = off * (1 - Math.exp(-dt / 1.1));
    this.yaw += step;
    this.lean += (Math.max(-0.22, Math.min(0.22, off * 0.35)) - this.lean) * (1 - Math.exp(-dt / 0.8));
    const { x, y, z } = dreams.at;
    // Grass and ferns make way for it.
    touchField.fold(x, z, dt * 2, 0.75);
    p.position.set(x, y, z);
    p.rotation.set(0.05 * Math.sin(this.turn * 0.8), this.yaw, this.lean + 0.045 * Math.sin(this.turn * 0.63 + 1));
  }
}
