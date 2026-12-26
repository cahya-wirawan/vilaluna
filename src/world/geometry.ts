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

/** A geometry from plain lists: name, numbers, and how many of them belong to each corner. */
export const staticGeometry = (attributes: Record<string, [number[], number]>, index: number[]): BufferGeometry => {
  const g = new BufferGeometry();
  for (const [name, [data, size]] of Object.entries(attributes)) g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
  g.setIndex(index);
  return g;
};

/** Roots as tubes. Each is a list of points: xyz and radius. Their shader learns where on the root it is. */
export const rootTubes = (list: number[][][]): BufferGeometry => {
  const position: number[] = [], normal: number[] = [], at: number[] = [], index: number[] = [];
  list.forEach((points, which) => {
    const sides = points[0][3] > 0.09 ? 10 : 6, base = position.length / 3;
    let along = 0;
    points.forEach(([x, y, z, r], i) => {
      const [ax, ay, az] = points[Math.max(0, i - 1)], [bx, by, bz] = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay, bz - az) || 1, d = [(bx - ax) / l, (by - ay) / l, (bz - az) / l];
      if (i) along += Math.hypot(x - points[i - 1][0], y - points[i - 1][1], z - points[i - 1][2]);
      // Two directions across the root. It mostly points down, so the x axis is a safe start.
      const k = d[0], u = [1 - k * d[0], -k * d[1], -k * d[2]], ul = Math.hypot(...u), U = u.map((v) => v / ul), W = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]];
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), N = [U[0] * c + W[0] * n, U[1] * c + W[1] * n, U[2] * c + W[2] * n], bump = r * (1 + 0.12 * Math.sin(a * 3 + along * 3 + which) + 0.07 * Math.sin(a * 5 - along * 7));
        position.push(x + N[0] * bump, y + N[1] * bump, z + N[2] * bump);
        normal.push(...N);
        at.push(a, along, r, which);
        if (i && s) { const e = base + i * (sides + 1) + s, f = e - sides - 1; index.push(f - 1, f, e - 1, f, e, e - 1); }
      }
    });
  });
  return staticGeometry({ position: [position, 3], normal: [normal, 3], aRoot: [at, 4] }, index);
};
