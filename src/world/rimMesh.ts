// The way up to the ledge and the ledge itself, as one sees them.
import { Box3, BufferAttribute, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, RGBAFormat, Sphere, Vector4, type BufferGeometry, type Frustum, type Material, type PerspectiveCamera } from 'three/webgpu';
import type { GroundShading } from '../rendering/groundMaterial.ts';
import { createRimMaterial, type RimStates } from '../rendering/rimMaterial.ts';
import { castIn } from '../rendering/sun.ts';
import { quality } from '../core/quality.ts';
import { carve } from './carvingMap.ts';
import { signs } from './carvings.ts';
import { staticGeometry } from './geometry.ts';
import { addLamp, Skin } from './lampShape.ts';
import { noise3 } from './noise.ts';
import type { Rim } from './rim.ts';
import { rimShape, type RimStep } from './rimPlan.ts';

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
  const cell = quality.carving, data = new Uint8Array(cell * cell * 4);
  carve(signs(), data, 0, cell, cell);
  const t = new DataTexture(data, cell, cell, RGBAFormat);
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};

const shapes = (rim: Rim): BufferGeometry => {
  const skin = new Skin();
  // The stones: flat above, broken and thinner below.
  const SIDES = 14, OUT = [0, 0.5, 0.86, 1, 1.03, 0.82, 0.42, 0], DOWN = [0, 0, 0.02, 0.16, 0.5, 0.92, 1.4, 1.62];
  rim.steps.forEach((s: RimStep, i) => {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), q = i * 3.7;
    skin.grid(OUT.length - 1, SIDES, (r, k) => {
      const a = -(k / SIDES) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), p = 3.2, edge = (1 / (Math.abs(ca) ** p + Math.abs(sa) ** p) ** (1 / p)) * (1 + 0.1 * noise3(ca * 1.4 + q, sa * 1.4, 2.2) + 0.05 * noise3(ca * 4 + q, sa * 4, 6.1)), top = r < 3;
      const x = ca * edge * OUT[r] * s.wide, z = sa * edge * OUT[r] * s.long, rough = top ? 0.012 : 0.09, down = DOWN[r] * s.thick * (r > 4 ? 1 + 0.5 * noise3(ca + q, sa, 9) : 1), bump = rough * noise3(x * 3 + q, down * 5, z * 3);
      // The sign lies in the middle of the stone, as somebody sees it who comes up.
      const u = Math.min(0.98, Math.max(0.02, 0.5 + (x / s.long) * 0.55)), v = Math.min(0.98, Math.max(0.02, 0.5 - (z / s.long) * 0.55));
      return { at: [s.x + x * c + z * n + (top ? 0 : ca * bump), s.y - down + (top ? bump : 0), s.z - x * n + z * c + (top ? 0 : sa * bump)], sign: [(s.sign % 2) * 0.5 + u * 0.5, Math.floor(s.sign / 2) * 0.5 + v * 0.5, i, r < 2 ? 1 : 0], sky: top ? 1 : 0.8 - r * 0.05 };
    });
  });

  rim.lamps.forEach((l, j) => addLamp(skin, l, rim.steps.length + j, { rows: 24, around: 6, leaves: 'ledge' }));
  const { position, normal, sign, sky, index } = skin;
  return staticGeometry({ position: [position, 3], normal: [normal, 3], aSign: [sign, 4], aSky: [sky, 1], color: [sky.flatMap(() => [1, 0, 0, 0]), 4] }, index);
};
