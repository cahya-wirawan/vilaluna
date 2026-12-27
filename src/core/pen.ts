// A pen for small sketches: smooth lines through a few points, and the shapes that this forest is made of.
export type P = readonly [x: number, y: number];

const RAD = Math.PI / 180, n = (v: number) => String(Math.round(v * 10) / 10);

/** Strokes of two weights, as SVG path data. Angles in degrees: 0 points to the right, 90 up. */
export class Pen {
  bold = '';
  fine = '';
  protected light = false;
  private x0 = 0;
  private y0 = 0;
  private size = 1;

  /** From here on everything is moved, and scaled. */
  at(x = 0, y = 0, size = 1): this { this.x0 = x; this.y0 = y; this.size = size; return this; }

  /** From here on with the finer point, or no longer. */
  thin(on = true): this { this.light = on; return this; }

  protected put(d: string): void { if (this.light) this.fine += d; else this.bold += d; }
  private p([x, y]: P): string { return `${n(this.x0 + x * this.size)} ${n(this.y0 + y * this.size)}`; }

  /** A smooth line through all the points. */
  line(...points: P[]): this { return this.through(points, false); }

  /** The same, back to where it began. */
  loop(...points: P[]): this { return this.through(points, true); }

  /** Straight from point to point. */
  edge(...points: P[]): this { this.put(`M${points.map((q) => this.p(q)).join('L')}`); return this; }

  private through(points: P[], closed: boolean): this {
    const m = points.length, at = (i: number): P => (closed ? points[(i + m) % m] : points[Math.min(m - 1, Math.max(0, i))]);
    let d = `M${this.p(points[0])}`;
    for (let i = 0; i < (closed ? m : m - 1); i++) {
      const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      d += `C${this.p([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${this.p([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${this.p(c)}`;
    }
    this.put(d);
    return this;
  }

  /** Part of an ellipse. */
  arc(x: number, y: number, rx: number, ry = rx, from = 0, to = 360): this {
    const steps = Math.max(3, Math.ceil(Math.abs(to - from) / 40)), points: P[] = Array.from({ length: steps + 1 }, (_, i) => { const a = (from + ((to - from) * i) / steps) * RAD; return [x + Math.cos(a) * rx, y - Math.sin(a) * ry]; });
    return Math.abs(to - from) >= 360 ? this.loop(...points.slice(0, -1)) : this.line(...points);
  }

  dot(x: number, y: number, r = 0.7): this { return this.arc(x, y, r); }

  /** A pointed leaf, or a wing. */
  leaf(x: number, y: number, angle: number, length: number, width: number, rib = true): this {
    const c = Math.cos(angle * RAD), s = -Math.sin(angle * RAD), q = (along: number, side: number): P => [x + c * along * length - s * side * width, y + s * along * length + c * side * width];
    this.line(q(0, 0), q(0.3, 0.42), q(0.65, 0.42), q(1, 0));
    this.line(q(0, 0), q(0.3, -0.42), q(0.65, -0.42), q(1, 0));
    if (rib) { const was = this.light; this.thin().line(q(0.06, 0), q(0.8, 0)).thin(was); }
    return this;
  }

  /** The leaf of this forest: a pleated fan. */
  fan(x: number, y: number, angle: number, r: number, spread = 120, ribs = 4): this {
    const q = (a: number, k: number): P => [x + Math.cos(a * RAD) * r * k, y - Math.sin(a * RAD) * r * k], from = angle - spread / 2, steps = 6;
    this.edge(q(from, 1), [x, y], q(from + spread, 1));
    this.line(...Array.from({ length: steps + 1 }, (_, i) => q(from + (spread * i) / steps, i % 2 ? 1.05 : 0.97)));
    const was = this.light;
    this.thin();
    for (let i = 1; i <= ribs; i++) { const a = from + (spread * i) / (ribs + 1); this.edge(q(a, 0.25), q(a, 0.88)); }
    return this.thin(was);
  }

  /** Blades of grass, or moss. */
  grass(x: number, y: number, blades = 3, height = 6): this {
    for (let i = 0; i < blades; i++) { const k = i - (blades - 1) / 2; this.line([x + k * 1.6, y], [x + k * 2.3, y - height * 0.55], [x + k * 3.6, y - height * (1 - 0.12 * Math.abs(k))]); }
    return this;
  }

  /** Rings on still water. */
  rings(x: number, y: number, r: number, many = 2): this {
    for (let i = 0; i < many; i++) { const k = 1 + i * 0.75; this.arc(x, y, r * k, r * k * 0.24, 200 - i * 14, 338 + i * 10); if (!i) this.arc(x, y, r, r * 0.24, 20, 150); }
    return this;
  }

  /** An open blossom, seen from the front. */
  blossom(x: number, y: number, r: number, petals = 6, flat = 1): this {
    const points: P[] = [];
    for (let i = 0; i < petals * 2; i++) { const a = (i / petals) * 180 * RAD + 0.3, k = i % 2 ? 0.62 : 1; points.push([x + Math.cos(a) * r * k, y - Math.sin(a) * r * k * flat]); }
    return this.loop(...points).arc(x, y, r * 0.2, r * 0.2 * flat);
  }
}
