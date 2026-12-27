// What the carved stones show: line drawings, 100 wide and 100 high. They tell of somebody who lived here before, small people
// in cloaks who carried a light on a stalk above their heads. No browser code, so tools/test-carvings.ts can run it.
import { Pen, type P } from '../core/pen.ts';

/** One line, as many short straight pieces. `wide`: half its width. `light`: it is made of something that shines. */
export interface Stroke { points: P[]; wide: number; light: boolean }
export interface Carving { strokes: Stroke[]; /** Areas that are pecked, not cut. */ areas: P[][] }

const BOLD = 0.66, FINE = 0.4, NUMBER = /-?\d+(?:\.\d+)?/g;

/** Draws like the pen of the field journal, but keeps the lines in the order in which they are cut. */
class Chisel extends Pen {
  readonly strokes: Stroke[] = [];
  readonly areas: P[][] = [];
  private shines = false;
  private pecks = false;

  /** From here on lines are filled with something that shines, or no longer. */
  lit(on = true): this { this.shines = on; return this; }

  /** Cuts the outline, and pecks the area within. */
  body(...points: P[]): this { this.pecks = true; this.loop(...points); this.pecks = false; return this.loop(...points); }

  protected override put(d: string): void {
    for (const part of d.split('M').slice(1)) {
      const points = flat(part);
      if (this.pecks) this.areas.push(points); else this.strokes.push({ points, wide: this.light ? FINE : BOLD, light: this.shines });
    }
  }

  /** A round spot that shines. */
  spark(x: number, y: number, r: number): this { return this.lit().arc(x, y, r).arc(x, y, r * 0.4).lit(false); }

  spiral(x: number, y: number, r: number, turns: number, from = 0, way = 1): this {
    const n = Math.ceil(turns * 9);
    return this.line(...Array.from({ length: n + 1 }, (_, i): P => { const k = i / n, a = from + way * k * turns * Math.PI * 2; return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k]; }));
  }
}

/** Path data of the pen, which only knows straight lines and curves, as points. */
const flat = (part: string): P[] => {
  const [start, ...rest] = part.split(/(?=[CL])/), pair = (t: string) => { const v = (t.match(NUMBER) ?? []).map(Number), out: P[] = []; for (let i = 0; i + 1 < v.length; i += 2) out.push([v[i], v[i + 1]]); return out; };
  const points = pair(start);
  for (const r of rest) {
    const list = pair(r);
    if (r[0] === 'L') { points.push(...list); continue; }
    const [a, [b, c, d]] = [points[points.length - 1], list], steps = Math.max(2, Math.min(12, Math.ceil(Math.hypot(d[0] - a[0], d[1] - a[1]) / 1.2)));
    for (let i = 1; i <= steps; i++) { const t = i / steps, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; points.push([w[0] * a[0] + w[1] * b[0] + w[2] * c[0] + w[3] * d[0], w[0] * a[1] + w[1] * b[1] + w[2] * c[1] + w[3] * d[1]]); }
  }
  return points;
};

/** One of those who lived here. `way`: 1 looks to the right, -1 to the left. */
const someone = (c: Chisel, x: number, foot: number, h: number, way: number, arms: 'up' | 'out' | 'down' = 'down'): Chisel => {
  const q = (u: number, v: number): P => [x + u * h * way, foot - v * h];
  c.body(q(0.04, 0.68), q(0.12, 0.46), q(0.19, 0.12), q(0.21, 0), q(0, -0.02), q(-0.25, 0), q(-0.2, 0.16), q(-0.1, 0.44), q(-0.03, 0.67));
  c.body(...Array.from({ length: 8 }, (_, i): P => q(0.03 + Math.cos(i * 0.785) * 0.115, 0.79 + Math.sin(i * 0.785) * 0.115)));
  if (arms === 'up') c.line(q(0.08, 0.56), q(0.2, 0.62), q(0.3, 0.78)).line(q(-0.05, 0.56), q(-0.17, 0.64), q(-0.25, 0.8));
  if (arms === 'out') c.line(q(0.09, 0.54), q(0.22, 0.52), q(0.36, 0.57));
  // A stalk with a light, and a pattern woven into the hem.
  c.thin().line(q(0.02, 0.91), q(0.05, 1.06), q(0.16, 1.15), q(0.27, 1.12), q(0.31, 1.03)).line(q(-0.2, 0.15), q(0, 0.12), q(0.18, 0.14));
  if (h > 14) c.edge(q(-0.14, 0.27), q(-0.08, 0.2), q(-0.02, 0.27), q(0.04, 0.2), q(0.1, 0.27), q(0.14, 0.21));
  return c.thin(false).spark(...q(0.315, 0.95), 0.05 * h);
};

/** A moss-backed grazer, `s` times as large as in the journal. */
const grazer = (c: Chisel, x: number, foot: number, s: number, way: number, head = 1): Chisel => {
  const q = (u: number, v: number): P => [x + u * s * way, foot - v * s], h = (u: number, v: number): P => q(27 + (u - 27) * head, 48 + (v - 48) * head);
  c.body(q(-62, 6), q(-57, 21), q(-44, 36), q(-25, 46), q(-3, 50), q(15, 47), q(29, 52), h(42, 61), h(55, 63), h(68, 55), h(67, 49), h(56, 47), q(45, 45), q(35, 33), q(29, 18), q(28, 1), q(18, 1), q(15, 17), q(0, 16), q(-17, 18), q(-20, 1), q(-31, 1), q(-34, 20), q(-46, 21), q(-55, 13));
  c.spiral(...q(-12, 32), 9.5 * s, 2, 0.6, way).thin();
  for (const [u, v] of [[-50, 34], [-42, 41], [-33, 46], [-23, 50], [-13, 53], [-3, 54], [7, 53], [17, 52]]) c.line(q(u, v), q(u - 1.5, v + 4.5), q(u - 4, v + 8));
  return c.fan(...h(42, 60), way > 0 ? 118 : 62, 11 * s * head, 86, 2).thin(false).dot(...h(56, 56), 1.4 * s * head);
};

/** A mist-strider on its way to the right. */
const strider = (c: Chisel, x: number, foot: number, s: number): Chisel => {
  const q = (u: number, v: number): P => [x + u * s, foot - v * s];
  c.body(q(18, 78), q(22, 92), q(15, 104), q(16, 114), q(26, 118), q(33, 114), q(48, 108), q(33, 109), q(27, 107), q(30, 94), q(27, 76), q(16, 65), q(-6, 64), q(-26, 70), q(-46, 82), q(-26, 82), q(-4, 80));
  for (const [a, b, f] of [[-12, -20, -14], [-4, -2, -6], [6, 14, 9], [13, 27, 24]]) c.line(q(a, 65), q(b, 38), q(f, 1));
  c.thin().line(q(20, 118), q(12, 126), q(2, 128)).line(q(18, 116), q(9, 119), q(0, 119));
  for (const k of [0, 1, 2]) c.line(q(-18 + k * 9, 77 - k * 0.5), q(-28 + k * 9, 75 - k), q(-40 + k * 11, 78 - k * 3));
  return c.thin(false).dot(...q(23, 112), 1.5 * s);
};

/** A fan leaf that is large enough to stand below. */
const roof = (c: Chisel, x: number, y: number, r: number): Chisel => {
  const q = (a: number, k: number): P => [x + Math.cos((a * Math.PI) / 180) * r * k, y - Math.sin((a * Math.PI) / 180) * r * k * 0.62], N = 8, edge = Array.from({ length: N * 2 + 1 }, (_, i) => q(174 - (168 * i) / (N * 2), i % 2 ? 1.05 : 0.95));
  c.line(...edge).line(edge[0], q(170, 0.6), q(150, 0.2), [x, y + 1]).line([x, y + 1], q(30, 0.2), q(10, 0.6), edge[N * 2]).thin();
  for (let i = 1; i < N; i++) c.edge(q(174 - (168 * i) / N, 0.16), q(174 - (168 * i) / N, 0.9));
  return c.thin(false);
};

/** The great fan tree. */
const tree = (c: Chisel, x: number, foot: number, h: number): Chisel => {
  const q = (u: number, v: number): P => [x + u * h, foot - v * h];
  c.line(q(-0.26, 0), q(-0.12, 0.05), q(-0.065, 0.2), q(-0.055, 0.42), q(-0.11, 0.58), q(-0.26, 0.68)).line(q(0.26, 0), q(0.12, 0.05), q(0.065, 0.2), q(0.055, 0.42), q(0.11, 0.58), q(0.26, 0.68));
  c.line(q(-0.1, 0), q(-0.035, 0.1), q(-0.01, 0.3), q(0, 0.6), q(0, 0.72)).line(q(0.12, 0), q(0.05, 0.1), q(0.02, 0.26));
  for (const [u, v, a, r] of [[-0.27, 0.68, 150, 0.17], [-0.15, 0.74, 118, 0.17], [0, 0.76, 90, 0.19], [0.15, 0.74, 62, 0.17], [0.27, 0.68, 30, 0.17]]) c.fan(...q(u, v), a, r * h, 74, 2);
  for (const [u, v] of [[-0.48, 0.79], [-0.26, 0.95], [0, 1.01], [0.26, 0.95], [0.48, 0.79]]) c.spark(...q(u, v), 0.019 * h);
  return c;
};

const planet = (c: Chisel, x: number, y: number, r: number): Chisel => {
  const tilt = 0.34, ring = (k: number, from: number, to: number) => c.line(...Array.from({ length: 15 }, (_, i): P => { const a = ((from + ((to - from) * i) / 14) * Math.PI) / 180, u = Math.cos(a) * r * k, v = -Math.sin(a) * r * k * 0.24; return [x + u * Math.cos(tilt) - v * Math.sin(tilt), y + u * Math.sin(tilt) + v * Math.cos(tilt)]; }));
  c.arc(x, y, r, r, 0, 180).arc(x, y, r, r, 214, 338);
  ring(1.75, -212, 32);
  c.thin(); ring(1.42, -214, 34);
  return c.thin(false);
};

/** A seed that falls from the sky, with a light in it. `deg`: where it comes from, counted from the right. */
const seed = (c: Chisel, x: number, y: number, r: number, deg: number, tail: number): Chisel => {
  const a = (deg * Math.PI) / 180, ux = Math.cos(a), uy = -Math.sin(a), q = (u: number, v: number): P => [x + ux * u * r - uy * v * r, y + uy * u * r + ux * v * r];
  c.body(q(1.5, 0), q(0.8, 0.62), q(-0.1, 0.92), q(-0.85, 0.55), q(-1, 0), q(-0.85, -0.55), q(-0.1, -0.92), q(0.8, -0.62)).thin();
  for (const [v, from, k] of [[0, 2, 1], [0.62, 1.4, 0.74], [-0.62, 1.4, 0.68]]) c.line(q(from, v), q(from + (tail / r) * k * 0.5, v * 0.92 + 0.12), q(from + (tail / r) * k, v * 0.8));
  return c.thin(false).spark(...q(-0.05, 0), 0.34 * r);
};

/** One of the crystals in the cave. */
const crystal = (c: Chisel, x: number, foot: number, h: number, w: number, lean: number): Chisel => {
  const q = (u: number, v: number): P => [x + u * w + v * h * lean, foot - v * h];
  c.edge(q(-0.5, 0), q(-0.52, 0.78), q(0.08, 1), q(0.5, 0.74), q(0.5, 0)).thin().edge(q(-0.52, 0.78), q(-0.08, 0.7), q(0.5, 0.74)).edge(q(-0.08, 0.7), q(-0.08, 0.04));
  return c.thin(false);
};

/** The moonwhale. */
const whale = (c: Chisel, x: number, y: number, s: number): Chisel => {
  const q = (u: number, v: number): P => [x + (u - 76) * s, y + (v - 50) * s];
  c.body(q(12, 45), q(22, 34), q(42, 27), q(66, 27), q(92, 34), q(116, 43), q(134, 48), q(143, 40), q(154, 32), q(150, 44), q(147, 51), q(150, 57), q(155, 66), q(144, 60), q(134, 53), q(110, 57), q(84, 65), q(58, 71), q(34, 68), q(18, 57));
  c.line(q(48, 66), q(48, 78), q(40, 93), q(55, 85), q(63, 72), q(63, 68)).line(q(13, 47), q(22, 52), q(33, 50));
  c.dot(...q(37, 44), 2.4 * s).thin();
  for (const k of [0, 1, 2]) c.line(q(18 + k * 2, 55 + k * 4), q(33 + k * 2, 59 + k * 4), q(52, 61 + k * 3.4));
  c.thin(false);
  // A moon behind its eye, and more lights along its side.
  c.lit().line(q(57, 32), q(50, 37), q(50, 45), q(57, 50), q(54, 45), q(54, 37), q(57, 32)).lit(false);
  for (const [u, v] of [[70, 40], [82, 43], [94, 45], [106, 48], [117, 49]]) c.spark(...q(u, v), 1.5 * s);
  return c;
};

/** The great sky ray, on its way to the right. Whoever rides on it stands at `back(k)`, 0 at its tail and 1 at its head. */
const great = (c: Chisel, x: number, y: number, s: number): ((k: number) => P) => {
  const q = (u: number, v: number): P => [x + u * s, y - v * s];
  c.body(q(50, 6), q(44, 11), q(30, 13), q(10, 14), q(-14, 12), q(-34, 6), q(-48, 1), q(-34, -1), q(-20, -2), q(-6, -4), q(-18, -14), q(-34, -30), q(-12, -27), q(12, -17), q(26, -5), q(40, -1), q(49, 1));
  c.line(q(-48, 1), q(-62, 1), q(-78, 6), q(-94, 5)).line(q(50, 6), q(57, 9), q(60, 14)).dot(...q(41, 6.4), 1.5 * s).thin();
  c.line(q(20, -4), q(4, -12), q(-14, -20)).line(q(12, -2), q(-2, -8), q(-14, -15)).line(q(-30, 3), q(0, 8), q(28, 8)).thin(false);
  return (k) => q(-30 + 66 * k, 7 + 7 * Math.sin(Math.min(1, k * 1.25) * 1.75));
};

/** A bell flower with a light in it. */
const lamp = (c: Chisel, x: number, foot: number, h: number, way: number): Chisel => {
  c.line([x, foot], [x + 0.4 * way, foot - h * 0.6], [x + 2 * way, foot - h], [x + 4.4 * way, foot - h * 0.94]).line([x + 1.8 * way, foot - h * 0.5], [x + 2.9 * way, foot - h * 0.86], [x + 5.9 * way, foot - h * 0.86], [x + 7 * way, foot - h * 0.5]);
  return c.spark(x + 4.4 * way, foot - h * 0.44, 1);
};

/** Which part of the story it is: as many small hollows below the picture. */
const count = (c: Chisel, n: number, y: number, x = 50): Chisel => { for (let i = 0; i < n; i++) c.dot(x + (i - (n - 1) / 2) * 4.6, y, 0.75); return c; };

const DRAW: Record<string, (c: Chisel) => Chisel> = {
  /** They came down from the sky in seeds of light, and somebody was there already. */
  arrival: (c) => {
    c.line([6, 82], [22, 80.6], [40, 82.4], [62, 81], [80, 82.6], [94, 81.4]);
    seed(c, 60, 29, 7, 142, 27); seed(c, 34, 46, 5.6, 139, 27); seed(c, 87, 46, 4.8, 140, 15);
    // One of them has opened. Whoever was in it looks around.
    c.line([10.5, 57], [7, 63], [6.6, 72], [10, 79.6], [17, 81.6], [24.6, 79.6], [28, 72], [27.6, 64], [24.5, 58.4]).line([24.5, 58.4], [31, 57.4], [35.4, 61.4]).thin().line([9.8, 66], [10.4, 73], [13, 77.4]).line([25.2, 67], [24.6, 73], [22.4, 77.2]).thin(false);
    someone(c, 17.4, 78.4, 16, 1, 'up'); someone(c, 43, 81.8, 17, 1, 'out');
    grazer(c, 74, 81, 0.27, -1);
    c.thin();
    for (const [x, y] of [[12, 13], [27, 7], [82, 9], [92, 22], [57, 7], [7, 40], [52, 47], [73, 45]]) c.edge([x - 1.5, y], [x + 1.5, y]).edge([x, y - 1.5], [x, y + 1.5]);
    return count(c.thin(false), 1, 90.5);
  },
  /** They walk through the mist behind a strider, with their lights. */
  mist: (c) => {
    planet(c, 25, 21, 8);
    c.line([7, 79], [22, 77.5], [40, 79], [60, 77.8], [78, 79], [94, 77.5]);
    strider(c, 71, 78, 0.47);
    someone(c, 47, 78, 17, 1, 'out'); someone(c, 31, 78, 15, 1); someone(c, 17, 78, 12, 1);
    c.thin();
    for (const [y, a, b, k] of [[41, 6, 44, 0], [47, 12, 38, 2], [84, 14, 58, 1], [84.5, 66, 90, 3], [89, 26, 74, 4]]) c.line(...Array.from({ length: 9 }, (_, i): P => [a + ((b - a) * i) / 8, y + Math.sin(i * 1.55 + k) * 1.1]));
    return count(c.thin(false), 2, 94.5);
  },
  /** It rains, and there is room for everybody under the leaf. */
  rain: (c) => {
    roof(c, 50, 36, 37);
    c.line([49, 37], [47.4, 50], [48.4, 66], [46, 82]).line([51.4, 37], [50.4, 50], [51.6, 66], [54, 82]);
    c.line([8, 83], [28, 81.6], [50, 83], [72, 81.8], [92, 83]);
    grazer(c, 26, 82, 0.275, 1); grazer(c, 61.5, 82, 0.125, -1, 1.2);
    someone(c, 75.5, 82, 19, -1, 'out'); someone(c, 85.5, 82, 13, -1);
    c.thin();
    for (const [x, y, l] of [[9, 20, 7], [7, 38, 7], [10, 54, 6], [17, 10, 7], [28, 7, 5], [40, 5, 5], [55, 4.5, 5], [70, 7, 5], [83, 11, 7], [91, 22, 7], [93, 40, 7], [90, 57, 6], [15, 29, 4], [86, 31, 4]]) c.edge([x + l * 0.13, y], [x - l * 0.13, y + l]);
    for (const [x, y] of [[13.5, 41], [86, 43], [30, 43], [70, 43.5]]) c.edge([x, y], [x, y + 2.4]).dot(x, y + 4.2, 0.5);
    return count(c.thin(false), 3, 90.5);
  },
  /** They plant a small tree. Its roots go down to the crystals in the rock below. */
  tree: (c) => {
    c.line([6, 46], [24, 44.6], [41, 45.6], [50, 43.6], [59, 45.6], [78, 44.4], [94, 46]);
    c.line([50, 44], [49.6, 38], [50, 32]).line([49.8, 37], [47.4, 33.6], [46.2, 32]).line([49.8, 37], [52.6, 33.6], [53.8, 32]);
    c.fan(46, 32, 152, 5.4, 88, 1).fan(50, 31, 90, 6.4, 84, 1).fan(54, 32, 28, 5.4, 88, 1);
    someone(c, 32, 45, 23, 1, 'out'); someone(c, 68, 45, 23, -1, 'out'); someone(c, 15, 45, 15, 1, 'up'); someone(c, 84.5, 45, 12, -1);
    for (const [x, y] of [[40, 16], [60, 14], [50, 9]]) c.thin().edge([x - 1.5, y], [x + 1.5, y]).edge([x, y - 1.5], [x, y + 1.5]).thin(false);
    // Below the ground.
    for (const way of [[[49, 46], [46, 54], [37, 59], [29, 68], [28, 74]], [[50, 46], [50.6, 56], [49, 65], [50.4, 72]], [[51.4, 46], [55, 55], [64, 60], [71, 67], [72.6, 73]]] as P[][]) c.line(...way);
    c.thin().line([44, 56], [38, 66], [40, 72]).line([57, 57], [60, 66], [59, 72]).line([33, 63], [24, 65], [19, 71]).line([67.6, 63], [76, 64], [82, 70]).thin(false);
    c.line([8, 86], [12, 72], [24, 61.6]).line([92, 86], [88, 72], [77, 60.8]).line([8, 87], [30, 88.4], [52, 87.4], [74, 88.6], [92, 87]);
    for (const [x, h, w, l] of [[20, 11, 5, -0.18], [31, 15, 6, -0.06], [44, 11, 5, 0.1], [57, 12, 5.4, -0.1], [69, 16, 6.2, 0.05], [80, 11, 5, 0.2]]) crystal(c, x, 87.4, h, w, l);
    for (const [x, y] of [[29.4, 70.4], [50.4, 73.6], [70.4, 69.2]]) c.spark(x, y, 0.95);
    return count(c, 4, 94);
  },
  /** One of them sings, and the great tree answers with its lights. */
  song: (c) => {
    c.line([7, 83], [26, 82], [48, 83.2], [70, 82], [94, 83.2]);
    someone(c, 17, 82, 26, 1, 'up');
    for (const [r, a] of [[11, 30], [18, 34], [25, 36]]) c.arc(20, 61, r, r, a, -a * (r > 20 ? 0.52 : 0.8));
    for (const [x, y] of [[33.5, 52], [35.6, 63.5], [40.5, 46.5], [43, 58], [48.5, 48.5]]) c.spark(x, y, 1.05);
    tree(c, 64, 82, 60);
    someone(c, 38, 82, 12, 1); someone(c, 86.5, 82, 11, -1);
    return count(c, 5, 91);
  },
  /** Down in the water lives somebody who has never seen the sky. They bring a light. */
  deep: (c) => {
    const wave = (y: number, from: number, to: number, high: number, k: number) => { const n = Math.round((to - from) / 5.6); return c.line(...Array.from({ length: n + 1 }, (_, i): P => [from + ((to - from) * i) / n, y + Math.sin(i * 1.5 + k) * high])); };
    wave(24, 6, 94, 1.5, 0.4); c.thin(); wave(28.4, 12, 88, 1.1, 1.7); c.thin(false);
    someone(c, 20, 22.6, 12, 1, 'out'); someone(c, 10.5, 22.6, 9.5, 1);
    whale(c, 60.5, 63, 0.45);
    // Somebody swims, with the light ahead.
    c.body([23, 42.6], [16.6, 39.4], [9.4, 36.4], [7.4, 40.6], [11, 43.8], [16.8, 45.8], [21.6, 46]).body(...Array.from({ length: 8 }, (_, i): P => [25 + Math.cos(i * 0.785) * 2, 45.6 + Math.sin(i * 0.785) * 2]));
    c.line([18, 46], [20.6, 49.6], [24.8, 51.6]).line([15, 43], [13.6, 47.4], [10, 50]).thin().line([26.4, 43.8], [29, 41.6], [32, 42.4], [33, 44.6]).thin(false).spark(33.2, 46.6, 1.2);
    for (const [x, y, k] of [[78, 40, 1], [90, 78, 0.8], [13, 70, 0.95], [53, 41, 0.7]]) { c.line([x - 4 * k, y], [x - 3.6 * k, y - 3.4 * k], [x, y - 5.4 * k], [x + 3.6 * k, y - 3.4 * k], [x + 4 * k, y], [x, y - 0.9 * k], [x - 4 * k, y]).thin(); for (const u of [-2.4, 0, 2.4]) c.line([x + u * k, y], [x + u * k + 0.9, y + 3.6 * k], [x + u * k * 0.7 - 0.5, y + 7.4 * k]); c.thin(false).spark(x, y - 2.7 * k, 0.8 * k); }
    c.line([6, 88], [22, 86], [44, 88], [66, 86.4], [94, 88]).thin();
    for (const [x, h, k] of [[28, 11, 1], [33, 8, -1], [46, 7, 1], [71, 9, -1], [76, 12, 1]]) c.line([x, 87], [x + k * 1.3, 87 - h * 0.4], [x - k * 1.1, 87 - h * 0.75], [x + k * 0.9, 87 - h]);
    return count(c.thin(false), 6, 93.6);
  },
  /** They ride away on the great ray. Their lights stay with whatever grows here. */
  farewell: (c) => {
    planet(c, 21, 18, 8.4);
    const back = great(c, 60.5, 33, 0.58);
    [0.1, 0.45, 0.8].forEach((k, i) => someone(c, back(k)[0], back(k)[1] + 0.6, [10, 14.5, 11.5][i], 1, i === 2 ? 'out' : 'down'));
    c.line([6, 85], [24, 83.6], [46, 85.2], [70, 83.8], [94, 85]);
    tree(c, 25, 84, 34);
    grazer(c, 66.6, 83.6, 0.2, -1); grazer(c, 87.6, 84.6, 0.105, -1, 1.2);
    lamp(c, 43, 84.6, 11, 1); lamp(c, 9, 84.4, 9, -0.8);
    // Small lights have come down from them.
    for (const [x, y] of [[81, 55], [71, 60], [60, 64], [88, 67], [50, 60]]) c.spark(x, y, 0.8).thin().line([x - 0.6, y - 2], [x - 1.7, y - 4.6], [x - 1.4, y - 7.4]).thin(false);
    return count(c, 7, 91.6);
  },
};

/** Four small signs, each on a quarter of the square. They are cut into the stones of the way up to the rim. */
export const signs = (): Carving => {
  const c = new Chisel();
  c.spiral(25, 25, 13, 2.4, 0.4).arc(25, 25, 17.5, 17.5, 20, 200);
  c.fan(75, 35, 90, 21, 120, 4).line([75, 35], [75.6, 39], [74.6, 43]);
  c.arc(25, 75, 9.5).line(...Array.from({ length: 17 }, (_, i): P => { const a = (i / 16) * Math.PI * 2; return [25 + Math.cos(a) * 18, 75 + Math.sin(a) * 4.6 + Math.cos(a) * 4]; }));
  c.line([62, 93], [61.4, 78], [64, 64], [72, 57.6], [80, 59.6], [83.4, 66]).line([74.6, 83], [77, 71.6], [83.4, 66.4], [89.8, 71.6], [92.2, 83], [74.6, 83]).dot(83.4, 89.6, 1.5);
  // Feet have worn them for a long time, so they are broad.
  return { strokes: c.strokes.map((s) => ({ ...s, wide: s.wide * 1.7 })), areas: [] };
};

/** The first three were there first, and keep their places in this list: the shape of a stone depends on it. */
export const CARVED = ['mist', 'rain', 'song', 'arrival', 'tree', 'deep', 'farewell'] as const;
export type CarvingName = (typeof CARVED)[number];
/** As the story goes. */
export const STORY: readonly CarvingName[] = ['arrival', 'mist', 'rain', 'tree', 'song', 'deep', 'farewell'];
export const isCarving = (v: unknown): v is CarvingName => CARVED.includes(v as CarvingName);
export const CARVING_TITLES: Readonly<Record<CarvingName, string>> = {
  arrival: 'The night they came', mist: 'The way through the mist', rain: 'One leaf for all', tree: 'A very small tree', song: 'The song for the great tree', deep: 'The friend below', farewell: 'What they left behind',
};

export const carving = (name: CarvingName): Carving => { const { strokes, areas } = DRAW[name](new Chisel()); return { strokes, areas }; };
