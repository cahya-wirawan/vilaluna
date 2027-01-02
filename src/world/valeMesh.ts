// What one sees at the edge of the Windmoor: the sea of clouds beyond it, and the hollow rocks that sing in the wind.
import { Box3, BufferAttribute, Group, InstancedBufferGeometry, Mesh, Sphere, Vector3, Vector4, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { Atmosphere } from '../rendering/atmosphere.ts';
import { createCloudSeaMaterial } from '../rendering/cloudSeaMaterial.ts';
import type { GroundShading } from '../rendering/groundMaterial.ts';
import { createPipeMaterial } from '../rendering/pipeMaterial.ts';
import { castIn } from '../rendering/sun.ts';
import type { Wind } from '../rendering/wind.ts';
import { plainGeometry } from './geometry.ts';
import type { PipeSpot } from './pipePlan.ts';

const P = CONFIG.pipes;

export class ValeMesh {
  readonly group = new Group();
  /** For each rock: light, note and how far it is awake (see createPipeMaterial). */
  readonly states: Vector4[];
  private readonly clouds: Mesh[];
  private readonly pipes: { lods: Mesh[]; ball: Sphere }[];
  private readonly near = P.lod * Math.min(1.3, quality.lodScale);

  constructor(gltf: GLTF, spots: readonly PipeSpot[], shading: GroundShading & { wind: Wind; atmosphere: Atmosphere }) {
    this.group.name = 'vale';
    gltf.scene.updateMatrixWorld(true);
    const sheet = (gltf.scene.getObjectByName('clouds') as Mesh).geometry, depth = sheet.getAttribute('_depth');
    sheet.setAttribute('aDepth', new BufferAttribute(Float32Array.from({ length: depth.count }, (_, i) => depth.getX(i)), 1));
    sheet.deleteAttribute('_depth');
    sheet.computeBoundingSphere();
    sheet.boundingSphere!.radius += CONFIG.cloudSea.high;
    const more = quality.cloudLayers, above = new InstancedBufferGeometry();
    for (const name of ['position', 'aDepth']) above.setAttribute(name, sheet.getAttribute(name));
    above.setIndex(sheet.getIndex());
    above.instanceCount = more;
    above.boundingSphere = sheet.boundingSphere;
    this.clouds = [0, more].slice(0, more ? 2 : 1).map((layers, i) => {
      const mesh = new Mesh(i ? above : sheet, createCloudSeaMaterial(shading.atmosphere, shading.noise, shading.wind, layers));
      mesh.name = i ? 'wisps' : 'clouds';
      mesh.renderOrder = i - 2;
      return mesh;
    });
    this.states = spots.map(() => new Vector4());
    const material = createPipeMaterial(shading, this.states);
    this.pipes = spots.map((s, i) => {
      const lods = [0, 1].map((l) => {
        const from = gltf.scene.getObjectByName(`pipe${i}_lod${l}`) as Mesh, g = plainGeometry(from), hollow = from.geometry.getAttribute('_hollow'), data = new Float32Array(hollow.count * 3);
        for (let v = 0; v < hollow.count; v++) data.set([hollow.getX(v), hollow.getY(v), i], v * 3);
        g.setAttribute('aHollow', new BufferAttribute(data, 3));
        g.setAttribute('aSky', new BufferAttribute(new Float32Array(hollow.count).fill(1), 1));
        const mesh = new Mesh(g, material);
        mesh.name = `pipe ${i}`;
        mesh.position.set(s.x, s.y, s.z);
        mesh.rotation.y = s.yaw;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        castIn(mesh, [0, 1], true);
        this.group.add(mesh);
        return mesh;
      });
      const ball = new Box3().setFromBufferAttribute(lods[1].geometry.getAttribute('position') as BufferAttribute).getBoundingSphere(new Sphere());
      ball.center.add(new Vector3(s.x, s.y, s.z));
      return { lods, ball };
    });
    this.group.add(...this.clouds);
  }

  update(camera: PerspectiveCamera, frustum: Frustum): void {
    // From the terraces and the fen the land hides it.
    for (const c of this.clouds) c.visible = camera.position.x > 60 || camera.position.y > 34;
    // Nobody sees the rocks from down in the canyon or the Lowfen, wherever they stand.
    const up = camera.position.y > P.above;
    for (const { lods, ball } of this.pipes) {
      const d = camera.position.distanceTo(ball.center), seen = up && d < P.farthest && (d < 9 || frustum.intersectsSphere(ball));
      lods[0].visible = seen && d < this.near;
      lods[1].visible = seen && d >= this.near;
    }
  }
}
