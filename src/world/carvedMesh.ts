// The carved stones as one sees them.
import { Box3, BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, RGBAFormat, Sphere, Vector4, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { createCarvedMaterial } from '../rendering/carvedMaterial.ts';
import type { GroundShading } from '../rendering/groundMaterial.ts';
import { castIn } from '../rendering/sun.ts';
import { AROUND, chips, RINGS, SETTINGS, stonePoints, type CarvedSpot, type CarvedStone, type CarvedStones, type Setting } from './carvedStones.ts';
import { carve } from './carvingMap.ts';
import { carving } from './carvings.ts';
import type { Cave } from './cave.ts';
import type { Deep, Glow } from './deep.ts';
import { noise3 } from './noise.ts';

const C = CONFIG.carved;

/** What the stones in the cave and in the deep need from there. */
export interface Below { cave: Cave; deep: Deep }

export class CarvedMesh {
  /** Those under the open sky. The others are in the cave and in the deep. */
  readonly group = new Group();
  private readonly stones: CarvedStones;
  /** For each stone: how much of its picture shows, how far it is drawn, whether somebody has seen it, and which way it shows itself. */
  private readonly states: Vector4[];
  private readonly meshes: { mesh: Mesh; ball: Sphere }[];
  /** The picture in the cave lights the ground before it, and so does the one in the deep. */
  private readonly lamp: (level: number) => void;
  private readonly glow: Glow;

  constructor(stones: CarvedStones, shading: GroundShading, { cave, deep }: Below) {
    this.stones = stones;
    this.states = stones.all.map(() => new Vector4());
    this.group.name = 'carved';
    const map = draw(stones.all), make = (where = {}) => createCarvedMaterial(shading, map, this.states, stones.all, where), open = make(), inCave = make({ lamps: cave.light }), inDeep = make({ water: deep.water });
    const front = (s: CarvedStone, d: number) => ({ x: s.x + Math.sin(s.yaw) * d, y: s.y + 0.55, z: s.z + Math.cos(s.yaw) * d }); // low, so that it lights the ground and not the picture
    this.lamp = cave.lamp(front(stones.of('tree'), 2.4), CONFIG.cave.colours[3], 6);
    this.glow = { ...front(stones.of('deep'), 2.6), colour: new Color(C.colours.plankton), level: 0, reach: 7 };
    deep.glows.push(this.glow);
    this.meshes = stones.all.map((s, i) => {
      const where = SETTINGS[s.name], mesh = new Mesh(shape(s, i, stones.all.length, where), where === 'cave' ? inCave : where === 'deep' ? inDeep : open), ball = new Sphere();
      mesh.name = `carved_${s.name}`;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      if (where === 'land' || where === 'rim') castIn(mesh, [0, 1], true);
      new Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as BufferAttribute).getBoundingSphere(ball);
      if (where === 'cave') cave.add(mesh);
      else if (where === 'deep') deep.add(mesh);
      else this.group.add(mesh);
      return { mesh, ball };
    });
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    this.stones.all.forEach((s, i) => {
      const { mesh, ball } = this.meshes[i];
      this.states[i].set(s.shown, s.name === 'song' ? s.drawn : 1, this.stones.known.has(s.name) ? 1 : 0, 0);
      const d = camera.position.distanceTo(ball.center);
      // Its shadow may be seen while it stands behind the camera.
      mesh.visible = d < C.farthest && (d < 12 || frustum.intersectsSphere(ball));
    });
    this.lamp(this.stones.of('tree').shown * 0.16);
    this.glow.level = this.stones.of('deep').shown * 0.12;
  }
}

/** All pictures side by side. */
const draw = (spots: readonly CarvedSpot[]): DataTexture => {
  const cell = quality.carving, wide = cell * spots.length, data = new Uint8Array(wide * cell * 4);
  spots.forEach((s, i) => carve(carving(s.name), data, i * cell * 4, wide, cell));
  const t = new DataTexture(data, wide, cell, RGBAFormat);
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};

const shape = (s: CarvedSpot, index: number, count: number, where: Setting): BufferGeometry => {
  const points = stonePoints(s, index), position: number[] = [], carved: number[] = [], sky: number[] = [], order: number[] = [];
  for (const p of points) {
    position.push(...p.at);
    carved.push((index + Math.min(1, Math.max(0, p.u))) / count, p.v, index, p.face);
    sky.push(Math.min(1, 0.6 + (p.at[1] - s.y) * 0.4));
  }
  for (let r = 1; r <= RINGS; r++) for (let k = 1; k <= AROUND; k++) {
    const e = r * (AROUND + 1) + k, f = e - AROUND - 1;
    if (r > 1) order.push(f - 1, e - 1, f);
    if (r < RINGS) order.push(f, e - 1, e); // both middles are single points
  }
  // The pieces around its foot are of the same rock.
  const LONG = 12, LAT = 7, c = Math.cos(s.yaw), n0 = Math.sin(s.yaw), seams: number[][] = [];
  chips(s, index).forEach(({ x, z, r, flat }, i) => {
    const base = position.length / 3;
    for (let j = 0; j <= LAT; j++) for (let k = 0; k <= LONG; k++) {
      const a = ((k % LONG) / LONG) * Math.PI * 2, b = (j / LAT) * Math.PI, d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)], q = i * 5.3 + index * 2.1;
      const k1 = r * (1 + 0.42 * noise3(d[0] * 1.2 + q, d[1] * 1.2, d[2] * 1.2) + 0.14 * noise3(d[0] * 3 + q, d[1] * 3, d[2] * 3)), lx = x + d[0] * k1 * 1.2, lz = z + d[2] * k1;
      position.push(s.x + lx * c + lz * n0, s.y + d[1] * k1 * flat + r * 0.16, s.z + lz * c - lx * n0);
      carved.push(0, 0, index, 0); sky.push(0.62);
      if (j && k) { const e = base + j * (LONG + 1) + k, f = e - LONG - 1; if (j > 1) order.push(f - 1, f, e - 1); if (j < LAT) order.push(f, e, e - 1); }
    }
    for (let j = 1; j < LAT; j++) seams.push([base + j * (LONG + 1), base + j * (LONG + 1) + LONG]);
    for (const j of [0, LAT]) seams.push(Array.from({ length: LONG + 1 }, (_, k) => base + j * (LONG + 1) + k));
  });
  const g = new BufferGeometry(), set = (name: string, data: number[], size: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
  set('position', position, 3); set('aCarve', carved, 4); set('aSky', sky, 1);
  // See createGroundMaterial for what these mean in each place.
  set('color', sky.flatMap((v) => (where === 'cave' ? [0, v, 0, 0] : where === 'deep' ? [0, v, 0.55, 0] : [1, 0, 0, 0])), 4);
  g.setIndex(order);
  g.computeVertexNormals();
  // Close the seam where the surface meets itself, and the two middles.
  const n = g.getAttribute('normal') as BufferAttribute, join = (list: number[]) => { const sum = [0, 1, 2].map((c) => list.reduce((v, i) => v + n.array[i * 3 + c], 0)), l = Math.hypot(...sum) || 1; for (const i of list) n.setXYZ(i, sum[0] / l, sum[1] / l, sum[2] / l); };
  for (let r = 1; r < RINGS; r++) join([r * (AROUND + 1), r * (AROUND + 1) + AROUND]);
  for (const r of [0, RINGS]) join(Array.from({ length: AROUND + 1 }, (_, k) => r * (AROUND + 1) + k));
  for (const list of seams) join(list);
  return g;
};
