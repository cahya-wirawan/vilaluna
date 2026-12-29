// Shapes for the animals below the fen, and what their shaders learn about them in each frame.
import { DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type BufferGeometry, type DataTexture } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { createGlintMaterial, createLanternMaterial, createWhaleMaterial, createWhaleState } from '../rendering/deepAnimalMaterials.ts';
import type { Underwater } from '../rendering/underwater.ts';
import { staticGeometry } from '../world/geometry.ts';
import type { Glints } from './glints.ts';
import type { Lanterns } from './lanterns.ts';
import { WHALE_FRONT, whaleWidth, type Moonwhale } from './moonwhale.ts';

const L = CONFIG.deep.whale.length, TURN = Math.PI * 2, smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const herd = (shape: BufferGeometry, count: number, parts: [string, number][]): { geometry: InstancedBufferGeometry; at: Record<string, InstancedBufferAttribute> } => {
  const geometry = new InstancedBufferGeometry(), at: Record<string, InstancedBufferAttribute> = {};
  for (const [name, a] of Object.entries(shape.attributes)) geometry.setAttribute(name, a);
  geometry.setIndex(shape.getIndex());
  for (const [name, size] of parts) { const a = (at[name] = new InstancedBufferAttribute(new Float32Array(count * size), size)); a.setUsage(DynamicDrawUsage); geometry.setAttribute(name, a); }
  geometry.instanceCount = count;
  return { geometry, at };
};

export class DeepMeshes {
  readonly group = new Group();
  private readonly glints: Glints;
  private readonly lanterns: Lanterns;
  private readonly whale: Moonwhale;
  private readonly fish;
  private readonly bells;
  private readonly state = createWhaleState();
  private readonly body: Mesh;

  constructor(glints: Glints, lanterns: Lanterns, whale: Moonwhale, water: Underwater, noise: DataTexture) {
    this.glints = glints; this.lanterns = lanterns; this.whale = whale;
    this.group.name = 'deep_animals';
    this.fish = herd(glint(), glints.count, [['iAt', 4], ['iGo', 4], ['iOwn', 1]]);
    this.bells = herd(lantern(), lanterns.all.length, [['iAt', 4], ['iMore', 4], ['iOwn', 1]]);
    this.fish.at.iOwn.set(glints.own);
    lanterns.all.forEach((l, i) => this.bells.at.iOwn.setX(i, l.own));
    const put = (mesh: Mesh, name: string, order = 0) => { mesh.name = `deep_${name}`; mesh.renderOrder = order; mesh.frustumCulled = mesh.matrixAutoUpdate = false; this.group.add(mesh); return mesh; };
    put(new Mesh(this.fish.geometry, createGlintMaterial(water)), 'glints');
    put(new Mesh(this.bells.geometry, createLanternMaterial(water, noise)), 'lanterns', 38);
    this.body = put(new Mesh(moonwhale(), createWhaleMaterial(water, noise, this.state)), 'whale');
    this.body.rotation.order = 'YXZ';
    this.body.geometry.computeBoundingSphere();
    this.body.frustumCulled = true;
    this.update();
  }

  update(): void {
    const { glints: g, whale: w, state: s, fish, bells } = this;
    for (let i = 0; i < g.count; i++) {
      fish.at.iAt.setXYZW(i, g.at[i * 3], g.at[i * 3 + 1], g.at[i * 3 + 2], g.beat[i]);
      fish.at.iGo.setXYZW(i, g.go[i * 3], g.go[i * 3 + 1], g.go[i * 3 + 2], g.size[i] * g.grown);
    }
    fish.at.iAt.needsUpdate = fish.at.iGo.needsUpdate = true;
    this.lanterns.all.forEach((l, i) => { bells.at.iAt.setXYZW(i, l.x, l.y, l.z, l.r); bells.at.iMore.setXYZW(i, l.closed, l.leanX, l.leanZ, l.flash); });
    bells.at.iAt.needsUpdate = bells.at.iMore.needsUpdate = true;
    this.body.position.set(w.x, w.y, w.z);
    this.body.rotation.set(w.pitch, w.yaw, w.roll);
    this.body.scale.setScalar(w.size);
    this.body.updateMatrix();
    s.bend.value = w.bend * w.size; s.beat.value = w.beat; s.effort.value = w.effort; s.blink.value = w.blink; s.light.value = w.song.light;
    // The light runs along it again and again, as long as it sings.
    s.front.value = ((Math.min(w.song.since, 60) * 2.6) % (L * 1.35)) - 0.8;
  }
}

/** A small fish of length 2, nose at +z. */
const glint = (): BufferGeometry => {
  const position: number[] = [], normal: number[] = [], part: number[] = [], index: number[] = [], ROWS = 6, SIDES = 6;
  for (let r = 0; r <= ROWS; r++) for (let k = 0; k <= SIDES; k++) {
    const s = r / ROWS, a = (k / SIDES) * TURN, t = Math.sin(Math.PI * Math.min(1, s * 0.95 + 0.03)) ** 0.7 * (1 - 0.35 * s), w = 0.13 * t, h = 0.27 * t;
    position.push(Math.cos(a) * w, Math.sin(a) * h, 1 - s * 1.62); normal.push(Math.cos(a), Math.sin(a) * 0.45, (0.4 - s) * 0.7); part.push(s * 0.81, 0);
    if (r && k) { const e = r * (SIDES + 1) + k, f = e - SIDES - 1; index.push(f - 1, f, e - 1, f, e, e - 1); }
  }
  // Tail and a fin on the back.
  const fin = (...points: [number, number, number][]) => { const b = position.length / 3; for (const [y, z, s] of points) { position.push(0, y, z); normal.push(1, 0, 0); part.push(s, 1); } for (let i = 2; i < points.length; i++) index.push(b, b + i - 1, b + i); };
  fin([0, -0.56, 0.78], [0.29, -1, 1], [0, -0.82, 0.92], [-0.29, -1, 1]);
  fin([0.22, 0.3, 0.35], [0.4, -0.12, 0.56], [0.13, -0.3, 0.65]);
  return staticGeometry({ position: [position, 3], normal: [normal, 3], aPart: [part, 2] }, index);
};

/** A bell of radius 1, four broad arms and ten threads. The shader bends all of them. */
const lantern = (): BufferGeometry => {
  const position: number[] = [], normal: number[] = [], part: number[] = [], index: number[] = [], ROWS = 9, SIDES = 24;
  for (let r = 0; r <= ROWS; r++) for (let k = 0; k <= SIDES; k++) {
    const s = r / ROWS, a = (k / SIDES) * TURN, t = s * 1.72, frill = s > 0.99 ? 0.035 * Math.sin(k * Math.PI) : 0, R = Math.sin(t) * (1 + 0.05 * s), y = Math.cos(t) * 0.78 - (r === ROWS ? 0.05 : 0);
    position.push(Math.cos(a) * (R + frill), y, Math.sin(a) * (R + frill)); normal.push(Math.cos(a) * Math.sin(t), Math.cos(t) * 1.25, Math.sin(a) * Math.sin(t)); part.push(0, s, a, 0);
    if (r && k) { const e = r * (SIDES + 1) + k, f = e - SIDES - 1; index.push(f - 1, f, e - 1, f, e, e - 1); }
  }
  const strip = (kind: number, a: number, rows: number) => {
    const b = position.length / 3;
    for (let r = 0; r <= rows; r++) { for (const x of [-1, 1]) { position.push(0, 0, 0); normal.push(0, 0, 1); part.push(kind, r / rows, a, x); } if (r) { const e = b + r * 2; index.push(e - 2, e - 1, e, e - 1, e + 1, e); } }
  };
  for (let i = 0; i < 4; i++) strip(1, (i / 4) * TURN + 0.4, 20);
  for (let i = 0; i < 10; i++) strip(2, (i / 10) * TURN + 0.1, 12);
  return staticGeometry({ position: [position, 3], normal: [normal, 3], aPart: [part, 4] }, index);
};

/** The moonwhale at rest, nose toward -z. */
const moonwhale = (): BufferGeometry => {
  const position: number[] = [], body: number[] = [], index: number[] = [], ROWS = 46, SIDES = 30;
  const zOf = (u: number) => (u - WHALE_FRONT) * L;
  for (let r = 0; r <= ROWS; r++) for (let k = 0; k <= SIDES; k++) {
    const u = (r / ROWS) ** 1.25 * 0.94, a = (k / SIDES) * TURN, c = -Math.cos(a), s = Math.sin(a), w = whaleWidth(u) * (r ? 1 : 0.02);
    // Flat above the jaw, full at the throat, and higher than wide where the tail begins.
    const top = w * (0.8 - 0.16 * smooth(0.22, 0.02, u) + 0.5 * smooth(0.6, 0.94, u)) + L * 0.012 * Math.exp(-(((u - 0.66) / 0.05) ** 2)), low = w * (0.84 + 0.3 * Math.exp(-(((u - 0.24) / 0.16) ** 2)) + 0.4 * smooth(0.6, 0.94, u)), lift = L * (0.012 * smooth(0.3, 0, u) + 0.02 * smooth(0.45, 0.95, u));
    const square = 0.86, x = Math.sign(c) * Math.abs(c) ** square * w, y = s > 0 ? s ** square * top : -((-s) ** square) * low;
    position.push(x, y + lift, zOf(u)); body.push(u, a, 0, 0);
    if (r && k) { const e = r * (SIDES + 1) + k, f = e - SIDES - 1; index.push(f - 1, e - 1, f, f, e - 1, e); }
  }
  /** A flat limb with a rounded front edge. `at`: middle of its front and back edge at `out`, 0..1. */
  const limb = (kind: number, u: number, rows: number, at: (out: number) => { front: [number, number, number]; back: [number, number, number]; thick: number }, flip: boolean) => {
    const b = position.length / 3, SEG = 12;
    for (let r = 0; r <= rows; r++) {
      const out = r / rows, { front, back, thick } = at(out);
      for (let k = 0; k <= SEG; k++) {
        const a = (k / SEG) * TURN, t = 0.5 - 0.5 * Math.cos(a), h = Math.sin(a) * thick * (1 - t * 0.75) * (r === rows ? 0.05 : 1);
        position.push(front[0] + (back[0] - front[0]) * t, front[1] + (back[1] - front[1]) * t + h, front[2] + (back[2] - front[2]) * t); body.push(u + t * 0.04, a, out, kind);
        if (r && k) { const e = b + r * (SEG + 1) + k, f = e - SEG - 1; index.push(...(flip ? [f - 1, e - 1, f, f, e - 1, e] : [f - 1, f, e - 1, f, e, e - 1])); }
      }
    }
  };
  for (const side of [-1, 1]) {
    limb(side < 0 ? 2 : 3, 0.3, 14, (o) => {
      const x = side * L * (0.07 + 0.27 * o), sweep = L * (0.02 + 0.11 * o ** 1.35), root = Math.exp(-((o / 0.17) ** 2)), chord = L * 0.088 * (1 - o) ** 0.42 * (0.86 + 0.32 * o + 0.45 * root), y = -L * (0.045 + 0.045 * o);
      return { front: [x, y, zOf(0.265) + sweep - L * 0.012 * root], back: [x - side * L * 0.012 * o, y - L * 0.006, zOf(0.265) + sweep + chord], thick: L * 0.012 * (1 - 0.7 * o + 1.1 * root) };
    }, side > 0);
    limb(1, 0.94, 12, (o) => {
      const x = side * L * 0.155 * o, sweep = L * 0.075 * o ** 1.5, chord = L * 0.085 * (1 - o) ** 0.5 * (1 + 0.25 * o) + L * 0.012 * (1 - o), y = L * 0.02;
      return { front: [x, y, zOf(0.925) + sweep], back: [x, y, zOf(0.925) + sweep + chord], thick: L * 0.0095 * (1 - 0.75 * o) };
    }, side > 0);
  }
  const g = staticGeometry({ position: [position, 3], aBody: [body, 4] }, index);
  g.computeVertexNormals();
  // The seam under the spine, where the first and the last corner of each ring lie at the same place.
  const n = g.getAttribute('normal');
  for (let r = 0; r <= ROWS; r++) { const a = r * (SIDES + 1), b = a + SIDES, v = [n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)], l = Math.hypot(...v) || 1; for (const i of [a, b]) n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
  return g;
};
