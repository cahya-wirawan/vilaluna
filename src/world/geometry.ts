import { BufferAttribute, BufferGeometry, Vector3, type InterleavedBufferAttribute, type Mesh } from 'three/webgpu';
import type { CollisionMesh } from './physics.ts';

type Attr = BufferAttribute | InterleavedBufferAttribute;

/** World-space positions of a quantized GLB mesh, as plain floats. */
export const worldPositions = (mesh: Mesh): Float32Array => {
  const a = mesh.geometry.getAttribute('position') as Attr, out = new Float32Array(a.count * 3), v = new Vector3();
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a as BufferAttribute, i).applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  return out;
};

export const collisionMesh = (mesh: Mesh): CollisionMesh => ({
  positions: worldPositions(mesh),
  indices: new Uint32Array(mesh.geometry.getIndex()!.array),
});

/** Bakes the node transform into the geometry, for meshes that will be instanced. */
export const plainGeometry = (mesh: Mesh): BufferGeometry => {
  const g = new BufferGeometry(), n = mesh.geometry.getAttribute('normal') as Attr, c = mesh.geometry.getAttribute('color') as Attr;
  const normal = new Float32Array(n.count * 3), color = new Uint8Array(n.count * 4);
  for (let i = 0; i < n.count; i++) {
    normal.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3);
    color.set([c.getX(i) * 255, c.getY(i) * 255, c.getZ(i) * 255, c.getW(i) * 255], i * 4);
  }
  g.setAttribute('position', new BufferAttribute(worldPositions(mesh), 3));
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('color', new BufferAttribute(color, 4, true));
  g.setIndex(mesh.geometry.getIndex()!.clone());
  return g;
};
