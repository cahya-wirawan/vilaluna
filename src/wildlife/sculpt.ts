// Shapes for animals, worked out while the game loads. Volumes melt into each other in a distance field, and
// loops of points are cast from a line inside the body onto its skin. So limbs grow out of a trunk without a seam.
import { BufferAttribute, InstancedBufferGeometry } from 'three/webgpu';

export type Point = readonly [number, number, number];
export type Four = readonly [number, number, number, number];
export type Field = (x: number, y: number, z: number) => number;
export interface Volume { blend: number; field: Field }
/** What the shaders are told about a point: two groups of four numbers. */
export interface Tag { part: Four; more: Four }

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const plus = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const unit = (p: Point): Point => { const l = Math.hypot(...p) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
export const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const between = (a: Point, b: Point, t: number): Point => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mirrored = (p: Point): Point => [-p[0], p[1], p[2]];

export const ball = ([cx, cy, cz]: Point, [rx, ry, rz]: Point): Field => (x, y, z) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz, k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / rx, py / ry, pz / rz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};

/** Thick at one end, thinner at the other. */
export const limb = (a: Point, b: Point, ra: number, rb: number): Field => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * dx + py * dy + pz * dz) / l2);
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
  };
};

/** All volumes as one body. */
export const melt = (volumes: Volume[]): Field => (x, y, z) => {
  let d = 1e9;
  for (const v of volumes) { const e = v.field(x, y, z), h = Math.max(v.blend - Math.abs(d - e), 0) / v.blend; d = Math.min(d, e) - h * h * h * v.blend * (1 / 6); }
  return d;
};

/** From a point inside, the first place along `d` where the body ends. */
export const cast = (f: Field, o: Point, d: Point, most = 2): Point => {
  let t = 0;
  for (let i = 0; i < 60 && t < most; i++) {
    const v = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
    if (v > -2e-4) break;
    t += Math.max(-v * 0.92, 1e-3);
  }
  return plus(o, d, t);
};

export const slope = (f: Field, [x, y, z]: Point, e = 0.003): Point =>
  unit([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]);

/** How open to the sky a place on the skin is: 0 deep in a fold, 1 free. */
export const openness = (f: Field, p: Point, n: Point, reach: number): number => {
  let sum = 0;
  for (const k of [0.35, 1, 2.2]) { const h = reach * k; sum += clamp(f(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h) / h); }
  return sum / 3;
};

export class Sculpture {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly part: number[] = [];
  readonly more: number[] = [];
  readonly index: number[] = [];

  get triangles(): number { return this.index.length / 3; }

  point(p: Point, n: Point, tag: Tag): number {
    this.position.push(...p); this.normal.push(...n); this.part.push(...tag.part); this.more.push(...tag.more);
    return this.position.length / 3 - 1;
  }

  /** Wraps the skin of a field around a line inside it. `aside` must not run along the line. Ends are closed unless `open`. */
  wrap(f: Field, line: Point[], sides: number, tag: (p: Point, along: number, round: number, n: Point) => Tag, o: { aside?: Point; open?: [boolean, boolean]; twist?: number; most?: number; /** The whole body, if the part is only a piece of it: light then flows over the joint. */ whole?: Field } = {}): void {
    const { aside = [1, 0, 0], open = [false, false], twist = 0, most, whole = f } = o, last = line.length - 1, rows: number[][] = [];
    const add = (p: Point, along: number, round: number) => { const n = slope(whole, p); return this.point(p, n, tag(p, along, round, n)); };
    const way = (i: number) => unit(plus(line[Math.min(last, i + 1)], line[Math.max(0, i - 1)], -1));
    if (!open[0]) rows.push([add(cast(f, line[0], unit(plus(line[0], line[1], -1)), most), 0, 0)]);
    line.forEach((c, i) => {
      const t = way(i), up = unit(cross(t, aside)), side = cross(up, t);
      rows.push(Array.from({ length: sides }, (_, k) => {
        const a = ((k + twist) / sides) * Math.PI * 2, co = Math.cos(a), si = Math.sin(a);
        return add(cast(f, c, [side[0] * co + up[0] * si, side[1] * co + up[1] * si, side[2] * co + up[2] * si], most), i / last, k / sides);
      }));
    });
    if (!open[1]) rows.push([add(cast(f, line[last], unit(plus(line[last], line[last - 1], -1)), most), 1, 0)]);
    for (let i = 1; i < rows.length; i++) for (let k = 0; k < sides; k++) {
      const a = rows[i - 1], b = rows[i], l = (k + 1) % sides;
      if (a.length > 1) this.index.push(a[k], b[k % b.length], a[l]);
      if (b.length > 1) this.index.push(a[l % a.length], b[k], b[l]);
    }
  }

  /** A grid of points, `columns` + 1 across and `rows` + 1 along. */
  sheet(rows: number, columns: number, at: (along: number, across: number) => { p: Point; n: Point; tag: Tag }): void {
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
      const v = at(r / rows, c / columns), i = this.point(v.p, v.n, v.tag);
      if (r && c) this.index.push(i - columns - 2, i - columns - 1, i - 1, i - 1, i - columns - 1, i);
    }
  }

  /** A narrow leaf or feather: `steps` pieces that end in a point. */
  blade(steps: number, at: (along: number) => { p: Point; side: Point; n: Point }, tag: (along: number, across: number) => Tag): void {
    let left = -1, right = -1;
    for (let i = 0; i <= steps; i++) {
      const s = i / steps, { p, side, n } = at(s);
      if (i === steps) { this.index.push(left, right, this.point(p, n, tag(1, 0))); break; }
      const l = this.point(plus(p, side, -1), n, tag(s, -1)), r = this.point(plus(p, side), n, tag(s, 1));
      if (i) this.index.push(left, right, l, l, right, r);
      left = l; right = r;
    }
  }

  geometry(extra?: { name: string; data: number[]; size: number }): InstancedBufferGeometry {
    const g = new InstancedBufferGeometry(), set = (name: string, data: number[], size: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
    set('position', this.position, 3); set('normal', this.normal, 3); set('aPart', this.part, 4); set('aMore', this.more, 4);
    if (extra) set(extra.name, extra.data, extra.size);
    g.setIndex(this.index);
    return g;
  }
}
