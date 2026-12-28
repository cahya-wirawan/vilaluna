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
import type { Rim } from './rim.ts';
import { rimShape } from './rimPlan.ts';
import { addRimStone } from './rimStone.ts';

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
  // The first few lie close to the ground, where moss has no room to hang.
  rim.steps.forEach((s, i) => addRimStone(skin, s, i, i > 4));
  rim.lamps.forEach((l, j) => addLamp(skin, l, rim.steps.length + j, { rows: 24, around: 6, leaves: 'ledge' }));
  const { position, normal, sign, sky, index } = skin;
  return staticGeometry({ position: [position, 3], normal: [normal, 3], aSign: [sign, 4], aSky: [sky, 1], color: [sky.flatMap(() => [1, 0, 0, 0]), 4] }, index);
};
