// The way up to the ledge and the ledge itself, as one sees them.
import { Box3, BufferAttribute, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, RGBAFormat, Sphere, Vector4, type BufferGeometry, type Frustum, type Material, type PerspectiveCamera } from 'three/webgpu';
import type { GroundShading } from '../rendering/groundMaterial.ts';
import { createRimMaterial, type RimStates } from '../rendering/rimMaterial.ts';
import { castIn } from '../rendering/sun.ts';
import { carve, CELL } from './carvingMap.ts';
import { signs } from './carvings.ts';
import { staticGeometry } from './geometry.ts';
import { noise3 } from './noise.ts';
import type { Rim } from './rim.ts';
import { rimShape, type RimStep } from './rimPlan.ts';

type V3 = [number, number, number];

export class RimMesh {
  readonly group = new Group();
  private readonly rim: Rim;
  private readonly states: RimStates;
  private readonly way: Mesh;
  private readonly ledge: Mesh;
  private readonly balls: [Sphere, Sphere];
  private still = false;

  constructor(rim: Rim, shading: GroundShading, terrain: Material) {
    this.rim = rim;
    this.group.name = 'rim';
    const { position, colour, index } = rimShape(), ledge = staticGeometry({ position: [position, 3], color: [colour, 4] }, index);
    ledge.computeVertexNormals();
    this.ledge = this.put(new Mesh(ledge, terrain), 'rim_ledge');
    const all = [...rim.steps, ...rim.lamps];
    this.states = { middle: all.map((s) => new Vector4(s.x, s.y, s.z, 0)), off: all.map(() => new Vector4()), shine: all.map(() => new Vector4()) };
    this.way = this.put(new Mesh(shapes(rim), createRimMaterial(shading, signMap(), this.states)), 'rim_way');
    const ball = (mesh: Mesh, more: number) => { const b = new Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as BufferAttribute).getBoundingSphere(new Sphere()); b.radius += more; return b; };
    this.balls = [ball(this.ledge, 0), ball(this.way, 14)];
    this.follow();
  }

  private put(mesh: Mesh, name: string): Mesh {
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    castIn(mesh, [0, 1], true);
    this.group.add(mesh);
    return mesh;
  }

  /** Hands the places and the light on to the graphics card. */
  private follow(): void {
    const { rim, states } = this, n = rim.steps.length;
    if (rim.state !== 'there' || !this.still) rim.steps.forEach((_, i) => states.off[i].set(...rim.off(i)));
    this.still = rim.state === 'there';
    rim.shine.forEach((v, i) => { states.shine[i].x = v; });
    rim.light.forEach((v, i) => { states.shine[n + i].x = v; });
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    [this.ledge, this.way].forEach((mesh, i) => { mesh.visible = frustum.intersectsSphere(this.balls[i]) || camera.position.distanceTo(this.balls[i].center) < this.balls[i].radius + 12; });
    if (this.way.visible) this.follow();
  }
}

/** The four signs, on one square. */
const signMap = (): DataTexture => {
  const data = new Uint8Array(CELL * CELL * 4);
  carve(signs(), data, 0, CELL);
  const t = new DataTexture(data, CELL, CELL, RGBAFormat);
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};

const shapes = (rim: Rim): BufferGeometry => {
  const position: number[] = [], normal: number[] = [], sign: number[] = [], sky: number[] = [], index: number[] = [];
  const grid = (rows: number, sides: number, point: (r: number, k: number) => { at: V3; sign: number[]; sky: number }): void => {
    const base = position.length / 3, at: V3[] = [];
    for (let r = 0; r <= rows; r++) for (let k = 0; k <= sides; k++) { const p = point(r, k % sides); at.push(p.at); position.push(...p.at); sign.push(...p.sign); sky.push(p.sky); }
    // Whichever way round it was put together: its outside looks out.
    const inside = at.reduce((m, p) => [m[0] + p[0] / at.length, m[1] + p[1] / at.length, m[2] + p[2] / at.length], [0, 0, 0]);
    let volume = 0;
    // Smooth normals across the seam too.
    const sum = at.map((): V3 => [0, 0, 0]), id = (r: number, k: number) => r * (sides + 1) + (k % sides), key = (v: V3) => v.map((c) => c.toFixed(4)).join(), same = new Map<string, number>();
    for (let r = 1; r <= rows; r++) for (let k = 1; k <= sides; k++) for (const [a, b, c] of [[id(r - 1, k - 1), id(r - 1, k), id(r, k - 1)], [id(r - 1, k), id(r, k), id(r, k - 1)]]) {
      const [p, q, s] = [at[a], at[b], at[c]], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [s[0] - p[0], s[1] - p[1], s[2] - p[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      volume += n.reduce((v, c, d) => v + c * (p[d] - inside[d]), 0);
      if (Math.hypot(...n) < 1e-9) continue;
      for (const i of [a, b, c]) for (let d = 0; d < 3; d++) sum[i][d] += n[d];
    }
    // All corners at the same place share one normal, also where a row is a single point.
    at.forEach((p, i) => { const first = same.get(key(p)); if (first === undefined) same.set(key(p), i); else if (first !== i) for (let d = 0; d < 3; d++) { sum[first][d] += sum[i][d]; } });
    const out = volume < 0 ? -1 : 1;
    at.forEach((p) => { const n = sum[same.get(key(p))!], l = (Math.hypot(...n) || 1) * out; normal.push(n[0] / l, n[1] / l, n[2] / l); });
    for (let r = 1; r <= rows; r++) for (let k = 1; k <= sides; k++) { const e = base + r * (sides + 1) + k, f = e - sides - 1; index.push(...(out > 0 ? [f - 1, f, e - 1, f, e, e - 1] : [f - 1, e - 1, f, f, e - 1, e])); }
  };

  // The stones: flat above, broken and thinner below.
  const SIDES = 14, OUT = [0, 0.5, 0.86, 1, 1.03, 0.82, 0.42, 0], DOWN = [0, 0, 0.02, 0.16, 0.5, 0.92, 1.4, 1.62];
  rim.steps.forEach((s: RimStep, i) => {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), q = i * 3.7;
    grid(OUT.length - 1, SIDES, (r, k) => {
      const a = -(k / SIDES) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), p = 3.2, edge = (1 / (Math.abs(ca) ** p + Math.abs(sa) ** p) ** (1 / p)) * (1 + 0.1 * noise3(ca * 1.4 + q, sa * 1.4, 2.2) + 0.05 * noise3(ca * 4 + q, sa * 4, 6.1)), top = r < 3;
      const x = ca * edge * OUT[r] * s.wide, z = sa * edge * OUT[r] * s.long, rough = top ? 0.012 : 0.09, down = DOWN[r] * s.thick * (r > 4 ? 1 + 0.5 * noise3(ca + q, sa, 9) : 1), bump = rough * noise3(x * 3 + q, down * 5, z * 3);
      // The sign lies in the middle of the stone, as somebody sees it who comes up.
      const u = Math.min(0.98, Math.max(0.02, 0.5 + (x / s.long) * 0.55)), v = Math.min(0.98, Math.max(0.02, 0.5 - (z / s.long) * 0.55));
      return { at: [s.x + x * c + z * n + (top ? 0 : ca * bump), s.y - down + (top ? bump : 0), s.z - x * n + z * c + (top ? 0 : sa * bump)], sign: [(s.sign % 2) * 0.5 + u * 0.5, Math.floor(s.sign / 2) * 0.5 + v * 0.5, i, r < 2 ? 1 : 0], sky: top ? 1 : 0.8 - r * 0.05 };
    });
  });

  // The lamps: a stalk that bends over at its top, and a bell that hangs from it.
  rim.lamps.forEach((l, j) => {
    const i = rim.steps.length + j, c = Math.cos(l.lean), s = Math.sin(l.lean), bow = 0.4, ROWS = 15;
    const path = (t: number): V3 => { const h = l.high; if (t < 0.7) { const k = t / 0.7; return [Math.sin(k * 2.6) * 0.05, k * (h - bow * 0.6), 0]; } const k = ((t - 0.7) / 0.3) * Math.PI * 0.94; return [Math.sin(2.6) * 0.05 + (1 - Math.cos(k)) * bow * 0.5, h - bow * 0.6 + Math.sin(k) * bow * 0.6, 0]; };
    const world = ([x, y, z]: V3): V3 => [l.x + x * c + z * s, l.y - 0.06 + y, l.z - x * s + z * c];
    grid(ROWS, 7, (r, k) => {
      const t = r < 4 ? (r / 4) * 0.68 : 0.68 + ((r - 4) / (ROWS - 4)) * 0.32, a = path(Math.max(0, t - 0.02)), b = path(Math.min(1, t + 0.02)), p = path(t), dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, w = (k / 7) * Math.PI * 2, wide = 0.036 - 0.021 * t;
      return { at: world([p[0] - (dy / d) * Math.cos(w) * wide, p[1] + (dx / d) * Math.cos(w) * wide, Math.sin(w) * wide]), sign: [t, 0, i, 0], sky: 0.9 };
    });
    // Outside of the bell from its top to its hem, and back up within.
    const [ex, ey] = path(1), shape: [r: number, down: number, inner: number][] = [[0, 0, 0], [0.05, 0.008, 0], [0.098, 0.04, 0.05], [0.13, 0.1, 0.14], [0.142, 0.17, 0.26], [0.156, 0.24, 0.38], [0.2, 0.3, 0.5], [0.188, 0.297, 0.9], [0.12, 0.17, 1], [0, 0.07, 1]];
    grid(shape.length - 1, 15, (r, k) => { const [wide, down, inner] = shape[r], a = -(k / 15) * Math.PI * 2, wave = r === 6 || r === 7 ? 1 + 0.09 * Math.cos(a * 5) : 1; return { at: world([ex + Math.cos(a) * wide * wave, ey - 0.02 - down, Math.sin(a) * wide * wave]), sign: [1, 1, i, inner], sky: 0.9 }; });
  });
  return staticGeometry({ position: [position, 3], normal: [normal, 3], aSign: [sign, 4], aSky: [sky, 1], color: [sky.flatMap(() => [1, 0, 0, 0]), 4] }, index);
};
