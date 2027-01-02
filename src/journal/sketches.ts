// What stands on a page of the journal until a picture takes its place: a sketch from memory, 160 wide and 100 high.
import { Pen, type P } from '../core/pen.ts';
import { onLeaf } from '../world/leafBoatShape.ts';

const RAD = Math.PI / 180;

const grazer = (p: Pen, head = 1): Pen => {
  const h = (x: number, y: number): P => [122 + (x - 122) * head, 24 + (y - 24) * head];
  p.line([15, 76], [21, 61], [34, 46], [53, 35], [75, 31], [94, 34], [108, 29], h(121, 20), h(133, 18), h(147, 26), h(147, 31), h(137, 33), [124, 34], [115, 43], [107, 53]);
  p.line([15, 76], [23, 68], [33, 60], [40, 56]).line([98, 60], [80, 64], [62, 61]);
  p.line([41, 52], [38, 66], [36, 81], [46, 82], [48, 70], [54, 58]).line([57, 63], [58, 73], [57, 80], [64, 80], [66, 71], [66, 62]);
  p.line([91, 56], [94, 69], [95, 81], [104, 82], [104, 69], [107, 54]).line([81, 64], [84, 72], [84, 79], [90, 79], [91, 68]);
  p.dot(...h(135, 24), 0.9).fan(...h(121, 21), 120, 8, 80, 2).thin();
  for (const [x, y, t] of [[36, 45, 3], [45, 39, 4], [54, 35, 3], [63, 32, 4], [72, 31, 3], [81, 31, 4], [90, 33, 3], [99, 32, 3]]) p.grass(x, y + 1, t, 6);
  p.line([44, 45], [60, 41], [78, 42], [94, 44]);
  for (const [x, y] of [[105, 36], [110, 33], [115, 30], [101, 40], [107, 41]]) p.dot(x, y, 0.8);
  return p.thin(false);
};

/** The great bud, with its foot at x, y. */
const budding = (p: Pen, x: number, y: number, k: number): Pen => {
  const q = (u: number, v: number): P => [x + u * k, y - v * k];
  p.line(q(-9, 1), q(-22, 8), q(-28, 22), q(-26, 38), q(-29, 52)).line(q(-29, 52), q(-22, 42), q(-17, 47), q(-9, 58), q(-3, 68)).line(q(9, 1), q(23, 8), q(28, 22), q(25, 38), q(29, 51)).line(q(29, 51), q(22, 42), q(16, 48), q(8, 57), q(-3, 68));
  p.line(q(-17, 47), q(-10, 62), q(1, 76), q(6, 86)).line(q(16, 48), q(13, 62), q(9, 74), q(6, 86)).line(q(-3, 68), q(-1, 72));
  p.thin().line(q(-3, 66), q(-4, 44), q(-2, 20), q(0, 3)).line(q(-10, 55), q(-14, 36), q(-12, 16), q(-6, 3)).line(q(8, 55), q(12, 36), q(11, 16), q(6, 3)).line(q(-24, 40), q(-23, 22), q(-14, 6)).line(q(23, 40), q(22, 22), q(14, 6)).line(q(2, 74), q(4, 66), q(3, 60)).thin(false);
  for (const [u, a, l] of [[-10, 196, 26], [-4, 172, 32], [10, -16, 26], [5, 6, 32]] as const) p.leaf(...q(u, 2), a, l * k, 7 * k);
  return p;
};

/** An animal that lies with its nose towards something. `s`: 1 when that is to its right. */
const lying = (p: Pen, x: number, y: number, k: number, s: 1 | -1): Pen => {
  const q = (u: number, v: number): P => [x + s * u * k, y - v * k];
  p.line(q(-34, 0), q(-30, 13), q(-16, 23), q(2, 24), q(15, 16), q(22, 8)).line(q(-34, 0), q(-20, -2), q(0, -2), q(14, -1)).line(q(15, 14), q(26, 12), q(34, 8), q(43, 5), q(46, 1), q(38, -2), q(26, -2), q(14, -1)).line(q(-34, 0), q(-43, -1), q(-50, 3));
  p.fan(...q(28, 11), s > 0 ? 120 : 60, 7 * k, 80, 2).thin().line(q(36, 4), q(38, 3), q(40, 4));
  for (const [u, v, t] of [[-26, 16, 3], [-18, 21, 4], [-9, 24, 3], [0, 24, 4], [8, 21, 3]]) p.grass(...q(u, v), t, 6 * k);
  return p.line(q(-27, 12), q(-12, 16), q(8, 13)).thin(false);
};

/** The flower that has come of the bud, wide open. The near petals are left for later, so that somebody can stand in it. */
const nest = (p: Pen, x: number, y: number, k: number): Pen => {
  const q = (u: number, v: number): P => [x + u * k, y - v * k], petal = (...a: P[]) => p.line(...a.map(([u, v]) => q(u, v)));
  petal([-20, 6], [-38, 14], [-60, 12], [-46, 4], [-24, 0]); petal([20, 6], [38, 14], [60, 12], [46, 4], [24, 0]);
  petal([-32, 9], [-44, 22], [-50, 33], [-34, 25], [-23, 11]); petal([32, 9], [44, 22], [50, 33], [34, 25], [23, 11]);
  petal([-24, 0], [-32, -8], [-36, -17], [-16, -15], [0, -7]); petal([24, 0], [32, -8], [36, -17], [16, -15], [0, -7]);
  p.thin(); petal([-26, 4], [-42, 9], [-54, 11]); petal([26, 4], [42, 9], [54, 11]); petal([-29, 13], [-38, 22], [-46, 30]); petal([29, 13], [38, 22], [46, 30]); petal([-10, -8], [-22, -12], [-32, -15]); petal([10, -8], [22, -12], [32, -15]);
  return p.thin(false);
};

const ray = (p: Pen): Pen => p
  .line([80, 34], [62, 36], [38, 46], [14, 66], [40, 60], [58, 60], [74, 66]).line([80, 34], [98, 34], [122, 40], [148, 56], [122, 55], [102, 58], [86, 66])
  .line([80, 34], [76, 30], [78, 26], [82, 26], [84, 30], [80, 34]).line([74, 66], [80, 70], [86, 66])
  .thin().line([80, 36], [80, 50], [80, 68]).line([74, 42], [52, 48], [30, 60]).line([86, 42], [108, 44], [132, 53]).line([76, 52], [62, 55]).line([84, 52], [98, 54])
  .line([79, 69], [74, 82], [60, 92], [40, 95]).line([82, 69], [80, 84], [70, 95], [56, 99]).thin(false);

const moth = (p: Pen): Pen => {
  for (const side of [0, 1]) for (const [a, l, w] of [[38, 44, 13], [4, 38, 12], [-36, 34, 11]]) p.leaf(80 + (side ? -2.5 : 2.5), 50 - a * 0.1, side ? 180 - a : a, l, w);
  return p.loop([80, 38], [82.5, 45], [82, 55], [80, 63], [78, 55], [77.5, 45]).line([79.5, 38], [75, 28], [67, 23]).line([80.5, 38], [85, 28], [93, 23]);
};

const crown = (p: Pen, x: number, y: number, w: number): Pen => {
  p.line([x - w, y + 2], [x - w * 0.8, y - w * 0.22], [x - w * 0.35, y - w * 0.34], [x, y - w * 0.46], [x + w * 0.42, y - w * 0.32], [x + w * 0.85, y - w * 0.2], [x + w, y + 3]);
  p.line([x - w, y + 2], [x - w * 0.6, y + w * 0.1], [x - w * 0.2, y + 1], [x + w * 0.3, y + w * 0.12], [x + w, y + 3]).thin();
  for (const [k, u, a] of [[-0.66, -0.02, 150], [-0.3, -0.12, 100], [0.08, -0.18, 80], [0.46, -0.08, 50], [0.74, 0.02, 20]]) p.fan(x + w * k, y + w * u, a, w * 0.17, 110, 2);
  return p.thin(false);
};

const cap = (p: Pen, x: number, y: number, w: number, threads = 5): Pen => {
  p.line([x - w, y], [x - w * 0.72, y - w * 0.36], [x, y - w * 0.56], [x + w * 0.72, y - w * 0.36], [x + w, y]);
  p.line([x - w, y], [x - w * 0.6, y - w * 0.06], [x - w * 0.2, y + w * 0.05], [x + w * 0.2, y + w * 0.05], [x + w * 0.6, y - w * 0.06], [x + w, y]).thin();
  for (const k of [-0.6, -0.22, 0.22, 0.6]) p.line([x + k * w * 0.1, y - w * 0.54], [x + k * w * 0.7, y - w * 0.32], [x + k * w, y - w * 0.03]);
  for (let i = 0; i < threads; i++) { const k = -0.85 + (1.7 * i) / (threads - 1), l = w * (0.28 + 0.2 * ((i * 0.618) % 1)); p.line([x + k * w, y - 1], [x + k * w, y + l]).dot(x + k * w, y + l + 1, 0.8); }
  return p.thin(false);
};

const whale = (p: Pen): Pen => {
  p.line([12, 45], [22, 34], [42, 27], [66, 27], [92, 34], [116, 43], [136, 49]).line([12, 45], [18, 57], [34, 68], [58, 71], [84, 65], [110, 57], [136, 52]);
  p.line([135, 50], [143, 40], [154, 32], [150, 44], [146, 51]).line([135, 51], [144, 60], [155, 66], [150, 57], [146, 51]);
  p.line([48, 64], [48, 76], [40, 92], [54, 84], [62, 72], [62, 66]).line([12, 46], [22, 51], [33, 50]).arc(37, 45, 2.1).dot(36.6, 45, 0.8);
  p.line([57, 32], [51, 37], [51, 45], [57, 50], [54, 45], [54, 37], [57, 32]);
  p.thin();
  for (const k of [0, 1, 2, 3, 4]) p.line([17 + k * 1.6, 54 + k * 2.4], [32 + k * 1.4, 58 + k * 2.4], [52, 60 + k * 2.2]);
  for (const [x, y] of [[66, 40], [73, 38], [80, 43], [88, 41], [95, 46], [103, 45], [110, 49], [118, 48], [70, 48], [79, 51], [90, 52], [101, 53], [62, 35]]) p.dot(x, y, 0.9);
  return p.line([66, 27], [70, 22], [77, 29]).thin(false);
};

/** A broad leaf that lies almost flat, from its stalk at x, y towards one side. */
const tread = (p: Pen, x: number, y: number, w: number, side: 1 | -1, tilt = 0): Pen => {
  const q = (u: number, v: number): P => [x + side * u * w, y - v * w - u * tilt * w], rim = Array.from({ length: 9 }, (_, i): P => { const a = ((-82 + i * 20.5) * Math.PI) / 180; return q(0.5 + 0.5 * Math.cos(a) * (i % 2 ? 1.04 : 0.98), 0.2 * Math.sin(a)); });
  p.line(q(0, 0), q(0.2, -0.13), ...rim, q(0.2, 0.12), q(0, 0)).thin();
  for (const i of [1, 3, 4, 5, 7]) p.edge(q(0.08, 0), [rim[i][0] * 0.94 + q(0.08, 0)[0] * 0.06, rim[i][1] * 0.94 + q(0.08, 0)[1] * 0.06]);
  return p.thin(false).line(q(1, -0.03), q(0.99, -0.09), q(0.8, -0.2), q(0.5, -0.25), q(0.2, -0.17));
};

/** A parasol leaf: a wide pleated dome on a long stalk. */
const parasol = (p: Pen, x: number, y: number, w: number, foot: P): Pen => {
  const rim = Array.from({ length: 13 }, (_, i): P => { const a = (i / 12) * Math.PI; return [x - Math.cos(a) * w, y + Math.sin(a) * w * 0.13 + (i % 2 ? 1.6 : -0.6) * (w / 40)]; });
  p.line([x - w, y], [x - w * 0.86, y - w * 0.22], [x - w * 0.5, y - w * 0.4], [x, y - w * 0.47], [x + w * 0.5, y - w * 0.4], [x + w * 0.86, y - w * 0.22], [x + w, y]).line(...rim).thin();
  for (const i of [2, 4, 6, 8, 10]) p.line([x + (rim[i][0] - x) * 0.06, y - w * 0.46], [x + (rim[i][0] - x) * 0.66, y - w * 0.3], rim[i]);
  p.thin(false);
  const t = w * 0.028;
  return p.line([x - t, y + w * 0.11], [x + (foot[0] - x) * 0.35 - t, y + (foot[1] - y) * 0.5], [foot[0] - t, foot[1]]).line([x + t, y + w * 0.11], [x + (foot[0] - x) * 0.35 + t, y + (foot[1] - y) * 0.5], [foot[0] + t, foot[1]]);
};

const noddling = (p: Pen, x: number, y: number, k: number, lean = 0, awake = false): Pen => {
  const q = (u: number, v: number): P => [x + (u + v * lean) * k, y - v * k], points: P[] = [];
  // Down stands out all around it.
  for (let i = 0; i <= 26; i++) { const a = ((-62 + i * (304 / 26)) * Math.PI) / 180, r = i % 2 ? 1.1 : 0.97; points.push(q(Math.cos(a) * 9.4 * r, 11 + Math.sin(a) * 11.4 * r)); }
  p.edge(...points).edge(q(-1.6, 21.6), q(-2.2, 26), q(0, 22.6), q(0.8, 27), q(1.8, 22)).line(q(-1.2, 12.6), q(0, 10.6), q(1.2, 12.6), q(0, 13.2), q(-1.2, 12.6));
  for (const s of [-1, 1]) {
    if (awake) p.arc(...q(s * 4, 14.6), 1.9 * k).dot(...q(s * 3.8, 14.8), 0.8 * k); else p.line(q(s * 2.4, 14.4), q(s * 4, 13.5), q(s * 5.6, 14.6));
    p.line(q(s * 8.6, 12), q(s * 9.6, 7), q(s * 6.4, 2.6)).line(q(s * 2.6, 0.6), q(s * 2.8, -1.4)).line(q(s * 3.8, 0.8), q(s * 4.2, -1.2));
  }
  p.thin();
  for (const [u, v] of [[-3, 8], [0, 7], [3, 8], [-4.6, 5], [-1.5, 4.4], [1.5, 4.4], [4.6, 5], [0, 18.6], [-3.4, 18], [3.4, 18]]) p.edge(q(u - 0.9, v + 0.8), q(u, v - 1), q(u + 0.9, v + 0.8));
  p.thin(false);
  const [tx, ty] = q(0.4, -3.4);
  return p.leaf(tx, ty, 268 + lean * 20, 14 * k, 4.6 * k);
};

const stem = (p: Pen, x: number, top: number, foot: number, w = 1.6): Pen => {
  p.line([x - w * 0.7, top], [x - w, (top + foot) / 2], [x - w, foot - 8]).line([x + w * 0.7, top], [x + w, (top + foot) / 2], [x + w, foot - 8]);
  for (const k of [-1, -0.45, 0.4, 1]) p.line([x + k * w, foot - 9], [x + k * 6, foot - 8 + Math.abs(k)], [x + k * 9.5, foot]);
  return p;
};

const rock = (p: Pen, x: number, y: number, w: number): Pen => {
  p.line([x - w, y], [x - w * 0.8, y + w * 0.42], [x - w * 0.42, y + w * 0.75], [x - w * 0.12, y + w * 1.5], [x + w * 0.1, y + w * 1.1], [x + w * 0.5, y + w * 0.72], [x + w * 0.86, y + w * 0.34], [x + w, y]);
  p.line([x - w, y], [x - w * 0.5, y - w * 0.1], [x, y - w * 0.05], [x + w * 0.5, y - w * 0.12], [x + w, y]).thin();
  for (const [k, l] of [[-0.86, 0.6], [-0.6, 0.35], [-0.3, 0.5], [0.24, 0.32], [0.55, 0.62], [0.84, 0.44]]) { p.line([x + k * w, y], [x + k * w - 1, y + l * w * 0.5], [x + k * w + 0.6, y + l * w]); for (const q of [0.35, 0.65, 1]) p.fan(x + k * w, y + l * w * q, 270, 2, 100, 0); }
  p.line([x - w * 0.3, y + w * 0.7], [x - w * 0.12, y + w * 0.95]).line([x + w * 0.2, y + w * 0.5], [x + w * 0.1, y + w * 0.85]);
  return p.thin(false);
};

const planet = (p: Pen, x: number, y: number, r: number): Pen => {
  const c = Math.cos(0.36), s = Math.sin(0.36), ring = (k: number, from: number, to: number) => p.line(...Array.from({ length: 17 }, (_, i): P => { const a = ((from + ((to - from) * i) / 16) * Math.PI) / 180, u = Math.cos(a) * r * k, v = -Math.sin(a) * r * k * 0.26; return [x + u * c - v * s, y + u * s + v * c]; }));
  p.arc(x, y, r, r, 6, 186).arc(x, y, r, r, 212, 340);
  ring(1.35, -217, 37); ring(2.05, -208, 28);
  p.thin();
  ring(1.6, -213, 33); ring(1.75, -211, 31);
  return p.thin(false);
};

/** A white flier of the clouds, seen from a little above. `beat`: how high its wings are. */
const cloudwing = (p: Pen, beat = 1): Pen => {
  // The long neck, the head with its pale crest, and the narrow body.
  p.line([84, 53], [99, 49], [113, 44], [124, 37], [131, 33]).line([82, 60], [99, 55], [115, 49], [126, 41], [132, 38]);
  p.line([131, 33], [136, 31], [141, 33], [150, 37], [141, 38], [136, 39], [132, 38]).dot(137.5, 34.4, 0.8).line([133, 32], [127, 27], [119, 26]).line([131, 33], [124, 30.5], [117, 31]);
  p.line([84, 53], [70, 55], [54, 61], [44, 66]).line([82, 60], [68, 63], [55, 66], [44, 66]);
  // Each wing has an arm, and long separate feathers behind it.
  const wing = (root: P, elbow: P, tip: P, many: number, drop: number) => {
    p.line(root, [(root[0] + elbow[0]) / 2 + 1, (root[1] + elbow[1]) / 2 - 2], elbow, [(elbow[0] + tip[0]) / 2 - 1, (elbow[1] + tip[1]) / 2 - 2], tip);
    const on = (t: number): P => (t < 0.5 ? [root[0] + (elbow[0] - root[0]) * t * 2, root[1] + (elbow[1] - root[1]) * t * 2] : [elbow[0] + (tip[0] - elbow[0]) * (t * 2 - 1), elbow[1] + (tip[1] - elbow[1]) * (t * 2 - 1)]), ends: P[] = [];
    for (let i = 0; i <= many; i++) { const t = i / many, [x, y] = on(t), l = 13 + 13 * Math.sin(t * 2.6); ends.push([x - l * (0.62 + 0.3 * t), y + l * (0.52 - 0.5 * t) * drop]); }
    const edge: P[] = []; ends.forEach((e, i) => { if (i) { const q = ends[i - 1], [mx, my] = on((i - 0.5) / many); edge.push([(q[0] + e[0]) / 2 * 0.86 + mx * 0.14, (q[1] + e[1]) / 2 * 0.86 + my * 0.14]); } edge.push(e); });
    p.line([root[0] - 16, root[1] + 3 * drop], ...edge, tip).thin();
    ends.forEach((e, i) => { const [x, y] = on(i / many); if (i && i < many) p.line([x - 1, y + 1], [(x + e[0]) / 2, (y + e[1]) / 2 - 1], [e[0] * 0.94 + x * 0.06, e[1] * 0.94 + y * 0.06]); });
    p.thin(false);
  };
  wing([90, 52], [84, 52 - 21 * beat], [52, 52 - 43 * beat], 8, 1); wing([88, 58], [92, 58 + 15 * beat], [68, 58 + 34 * beat], 8, -0.5);
  // The tail, three long ribbons.
  return p.line([45, 66], [32, 69], [22, 68], [10, 72]).line([45, 66], [33, 73], [22, 76], [13, 83]).line([45, 66], [34, 66], [24, 62], [14, 61]).thin().line([78, 57], [66, 59], [56, 62]).line([92, 54], [106, 50], [118, 44]).thin(false);
};

/** A trunk that has grown with the wind, and a cloud of blossoms on it. */
const blossomTree = (p: Pen, x: number, foot: number, k: number): Pen => {
  const q = (u: number, v: number): P => [x + u * k, foot - v * k];
  p.line(q(-4, 0), q(-3, 7), q(-1, 15), q(3, 23), q(3, 31)).line(q(4, 0), q(3, 8), q(5, 15), q(8, 21), q(15, 28)).line(q(5.4, 25), q(5, 29), q(7, 34)).line(q(1, 20), q(-5, 26), q(-11, 29)).line(q(-4, 0), q(-9, -1.4)).line(q(4, 0), q(9, -1.2));
  for (const [u, v, w] of [[-15, 33, 11], [2, 41, 14], [19, 34, 12], [-5, 30, 7]].slice(0, k > 1 ? 4 : 3)) {
    const many = Math.round(6 + w * 0.5), rim = Array.from({ length: many * 2 }, (_, i): P => { const a = (i / many) * Math.PI, r = i % 2 ? 0.82 : 1.05 + 0.08 * Math.sin(i * 2.4 + u); return q(u + Math.cos(a) * w * r, v + Math.sin(a) * w * 0.62 * r); });
    p.loop(...rim).thin();
    const all = w * (k > 1 ? 0.7 : 0.3);
    for (let i = 0; i < all; i++) { const a = i * 2.4, r = Math.sqrt((i + 0.5) / all) * 0.66, [bx, by] = q(u + Math.cos(a) * w * r, v + Math.sin(a) * w * 0.55 * r); if (k > 1) p.blossom(bx, by, 1.9 * k, 5); else p.dot(bx, by, 0.8); }
    p.thin(false);
  }
  return p;
};

/** One very old tree: a short, divided trunk, and a crown much wider than it is high. */
const oldTree = (p: Pen, x: number, foot: number, k: number, fine = true): Pen => {
  const q = (u: number, v: number): P => [x + u * k, foot - v * k];
  p.line(q(-13, -1), q(-7, 2), q(-5, 9), q(-6, 18), q(-16, 27), q(-30, 33)).line(q(13, -1.4), q(7, 2), q(5, 9), q(6, 17), q(17, 26), q(32, 33)).line(q(-2, 23), q(-8, 30), q(-13, 38)).line(q(-2, 23), q(1, 30), q(-1, 40)).line(q(3, 22), q(9, 31), q(15, 38)).line(q(3, 22), q(0, 20), q(-2, 23));
  p.line(q(-52, 35), q(-46, 45), q(-32, 51), q(-16, 57), q(0, 59), q(17, 57), q(34, 51), q(47, 44), q(53, 34)).line(q(-52, 35), q(-42, 33), q(-34, 36), q(-24, 33), q(-12, 37), q(0, 35), q(12, 38), q(23, 33), q(34, 36), q(43, 32), q(53, 34)).thin();
  if (fine) {
    for (const [u, v, a] of [[-40, 39, 150], [-28, 44, 125], [-14, 49, 105], [1, 51, 90], [16, 49, 75], [30, 44, 55], [42, 38, 30], [-20, 39, 130], [-4, 43, 95], [12, 43, 80], [25, 38, 50]]) p.fan(...q(u, v), a, 6.6 * k, 120, 2);
    p.line(q(-1.5, 2), q(-1, 10), q(-3, 19)).line(q(2, 1), q(2, 9), q(3, 17));
    for (const [u, l] of [[-46, 9], [-37, 6], [-27, 10], [26, 7], [38, 10], [47, 6]]) p.line(q(u, 34), q(u - 0.6, 34 - l / 2), q(u, 34 - l));
  } else for (const [u, v, a] of [[-32, 40, 140], [-10, 46, 105], [14, 46, 75], [34, 40, 40]]) p.fan(...q(u, v), a, 8 * k, 120, 1);
  return p.thin(false);
};

/** The top of a bank of clouds, from x to x. */
const clouds = (p: Pen, from: number, to: number, y: number, size: number): Pen => {
  for (let x = from, i = 0; x < to; i++) { const w = size * (0.8 + 0.5 * ((i * 0.618) % 1)), h = w * (0.55 + 0.25 * ((i * 0.38) % 1)); p.arc(x + w / 2, y, w / 2, h / 2, 168, 12); x += w * 0.86; }
  return p;
};

/** An opening in the moss, with blades around its edge. */
const hollow = (p: Pen, x: number, y: number, w: number, h: number): Pen => {
  p.arc(x, y, w, h).thin().arc(x, y + h * 0.12, w * 0.9, h * 0.82, 188, 352);
  for (let i = 0; i < 9; i++) { const a = ((200 + i * 17.5) * Math.PI) / 180; p.grass(x + Math.cos(a) * w * 1.04, y - Math.sin(a) * h * 1.06, 3, 7); }
  return p.thin(false);
};

/** A moth asleep with its wings folded over its back. */
const sleeper = (p: Pen, x: number, y: number, a: number, s: number): Pen => p.leaf(x - 9 * s, y, a + 6, 21 * s, 5.4 * s).leaf(x - 9 * s, y, a - 14, 17 * s, 4.4 * s).line([x - 9 * s, y], [x - 14 * s, y - 3 * s]);
/** A moth in the air, further away. */
const moth3 = (p: Pen, x: number, y: number, s: number): Pen => { for (const side of [0, 1]) for (const [a, l, w] of [[38, 44, 13], [4, 38, 12], [-36, 34, 11]]) p.leaf(x + (side ? -2.5 : 2.5) * s, y - a * 0.1 * s, side ? 180 - a : a, l * s, w * s); return p; };

/** A small fish, looking to the left. */
const glint = (p: Pen, x: number, y: number, s: number, up = 0): Pen => {
  const q = (u: number, v: number): P => [x + u * s, y + (v - u * up) * s];
  p.line(q(-10, 0), q(-4, -4), q(4, -3), q(10, 0), q(4, 3), q(-4, 4), q(-10, 0)).line(q(10, 0), q(15, -5), q(13.6, 0), q(15, 5), q(10, 0)).dot(...q(-6.4, -0.6), 0.6);
  return p.thin().line(q(-3, -0.4), q(3, -0.6), q(9, 0)).thin(false);
};

/** A drop of glass on a stalk. */
const waterbell = (p: Pen, x: number, y: number, r: number, foot: number, lean = 3): Pen => {
  p.line([x - r * 0.4, y - r * 1.2], [x - r * 0.86, y - r * 0.4], [x - r * 0.9, y + r * 0.35], [x - r * 0.4, y + r * 0.95], [x, y + r * 1.05], [x + r * 0.4, y + r * 0.95], [x + r * 0.9, y + r * 0.35], [x + r * 0.86, y - r * 0.4], [x + r * 0.4, y - r * 1.2]).arc(x, y - r * 1.2, r * 0.4, r * 0.12);
  p.line([x, y + r * 1.05], [x + lean * 0.4, (y + foot) / 2 + r * 0.5], [x + lean, foot]).arc(x, y + r * 0.05, r * 0.24);
  p.thin().line([x - r * 0.2, y - r * 1.05], [x - r * 0.42, y], [x - r * 0.2, y + r * 0.85]).line([x + r * 0.2, y - r * 1.05], [x + r * 0.42, y], [x + r * 0.2, y + r * 0.85]);
  return p.thin(false);
};

/** A ribbon that grows from the ground and leans with the water. */
const ribbon = (p: Pen, x: number, foot: number, top: number, w: number, lean: number): Pen => {
  const h = foot - top, mid = (k: number) => x + lean * k * k + Math.sin(k * 5 + x) * 2.4, side = (s: number): P[] => [0, 0.25, 0.5, 0.75, 1].map((k): P => [mid(k) + s * w * Math.sin(Math.PI * Math.min(1, 0.22 + k * 0.78)) ** 0.7, foot - h * k]);
  p.line(...side(-1)).line(...side(1));
  return p.thin().line(...[0.08, 0.35, 0.6, 0.86].map((k): P => [mid(k), foot - h * k])).thin(false);
};

/** One that sleeps, seen from the front: a mound of moss, and before it a head on the ground. `hidden`: the side where somebody lies in front of it. */
const mound = (p: Pen, x: number, foot: number, w: number, hidden = 0): Pen => {
  const q = (u: number, v: number): P => [x + u * w, foot - v * w], hill: P[] = [q(-1, 0.02), q(-0.97, 0.4), q(-0.72, 0.86), q(-0.3, 1.1), q(0.16, 1.12), q(0.66, 0.88), q(0.96, 0.42), q(1, 0.02)];
  p.line(...hill.slice(hidden < 0 ? 1 : 0, hidden > 0 ? 7 : 8)).line(q(-0.36, 0.3), q(-0.3, 0.5), q(0, 0.6), q(0.3, 0.5), q(0.36, 0.3), q(0.25, 0.08), q(0, 0), q(-0.25, 0.08), q(-0.36, 0.3));
  p.line(q(-0.27, 0.34), q(-0.2, 0.29), q(-0.13, 0.33)).line(q(0.13, 0.33), q(0.2, 0.29), q(0.27, 0.34)).fan(...q(-0.32, 0.5), 150, 0.26 * w, 80, 2).fan(...q(0.32, 0.5), 30, 0.26 * w, 80, 2);
  p.thin().dot(...q(-0.07, 0.13), 0.6).dot(...q(0.07, 0.13), 0.6);
  const small = w < 25;
  for (const [i, h] of hill.slice(small ? 2 : 1, small ? 6 : 7).entries()) p.grass(h[0], h[1] + 1, 3 + (i % 2), 0.17 * w);
  if (!small) for (const [u, v] of [[-0.6, 0.5], [-0.38, 0.8], [0.02, 0.86], [0.44, 0.74], [0.66, 0.42]]) p.grass(...q(u, v), 3, 0.12 * w);
  return p.thin(false);
};

/** The tree of the year without anything on it. Gives back the ends of its twigs and which way they point, and the places below its boughs where something can hang. */
const little = (p: Pen, x: number, y: number, k: number): { tips: [number, number, number][]; hooks: P[] } => {
  const q = ([u, v]: P): P => [x + u * k, y + v * k], l = (...points: P[]) => p.line(...points.map(q));
  l([-10, 2], [-5, -2], [-3.4, -12], [-4, -24], [-3, -34]); l([11, 2], [5, -2], [3.4, -12], [2.6, -24], [4, -33]);
  l([-18, 3], [-10, 0], [-4, -4]); l([19, 3], [10, 0], [4, -4]);
  const boughs: P[][] = [[[-3, -28], [-18, -36], [-34, -40], [-50, -53]], [[3, -28], [18, -35], [34, -39], [48, -50]], [[-2, -34], [-12, -48], [-20, -62], [-24, -78]], [[3, -34], [10, -50], [22, -62], [30, -76]], [[0, -36], [1, -52], [-2, -68], [3, -86]]];
  for (const b of boughs) l(...b);
  p.thin();
  l([-2.4, -26], [-16, -33.4], [-32, -37.6]); l([3.6, -25.6], [18, -32.6], [32, -36.6]); l([-0.6, -10], [-1, -22], [0, -32]); l([1.6, -6], [1, -16]);
  const twigs: P[][] = [[[-34, -40], [-44, -40], [-55, -43]], [[-26, -38], [-32, -47], [-40, -60]], [[-18, -36], [-28, -33], [-38, -30]], [[34, -39], [44, -38], [54, -40]], [[26, -37], [34, -46], [42, -61]], [[18, -35], [28, -31], [40, -29]], [[-16, -56], [-27, -61], [-36, -71]], [[-19, -62], [-14, -72], [-13, -82]], [[16, -56], [28, -59], [40, -70]], [[22, -62], [19, -73], [18, -84]], [[0, -58], [-6, -70], [-8, -80]], [[0, -62], [8, -72], [11, -80]]];
  for (const t of twigs) l(...t);
  p.thin(false);
  const low: P[] = [[-55, -43], [-44, -40], [-38, -30], [-28, -33], [-18, -36], [18, -35], [28, -31], [40, -29], [44, -38], [54, -40]];
  return { tips: [...boughs, ...twigs].map((b) => { const [a, e] = b.slice(-2), [ex, ey] = q(e); return [ex, ey, (Math.atan2(a[1] - e[1], e[0] - a[0]) * 180) / Math.PI]; }), hooks: low.map(q) };
};

const DRAW: Record<string, (p: Pen) => Pen> = {
  // Animals
  moth: (p) => moth(p.at(0, 0)).at(108, 2, 0.3) && moth(p).at(6, 60, 0.24) && moth(p),
  grazer: (p) => grazer(p).thin().line([8, 84], [50, 83], [100, 84], [152, 82]).grass(18, 84).grass(128, 83, 4).grass(72, 84),
  young: (p) => {
    grazer(p.at(14, 22, 0.78), 1.32);
    moth(p.at(120, 4, 0.2));
    return p.at().thin().line([6, 87], [70, 86], [152, 87]).grass(14, 87, 4).grass(74, 87).grass(140, 87, 5, 9);
  },
  fish: (p) => {
    p.line([24, 60], [36, 52], [52, 52], [68, 62], [86, 70], [104, 64], [118, 54], [134, 50], [148, 56]).line([24, 60], [38, 60], [52, 61], [68, 72], [87, 80], [106, 73], [119, 62], [134, 55], [148, 56]).dot(33, 56.5, 0.9).line([40, 53], [42, 57], [40, 60]);
    p.thin().line([44, 52], [50, 43], [62, 46], [72, 56], [86, 61], [100, 56], [114, 45], [128, 43], [138, 48]);
    for (const [x, y] of [[50, 48], [58, 50], [66, 56], [75, 61], [84, 64], [93, 63], [102, 59], [111, 53], [120, 48]]) p.line([x, y - 3], [x + 1.6, y + 5]);
    p.line([148, 56], [156, 50]).line([148, 56], [157, 60]);
    return p.rings(56, 24, 14, 3).rings(120, 26, 7, 2);
  },
  strider: (p) => {
    p.line([42, 21], [50, 14], [57, 14], [61, 20], [57, 28], [54, 36], [60, 43], [72, 40], [88, 39], [104, 44]).line([42, 21], [50, 20], [54, 22], [50, 30], [47, 38], [52, 49], [66, 54], [84, 54], [100, 50]).dot(54, 17.6, 0.8);
    for (const [x, k, f] of [[64, 62, 60], [71, 74, 72], [82, 80, 84], [90, 92, 93]]) p.line([x, 53], [k, 68], [f, 90]).edge([f - 3.5, 91], [f, 90], [f + 3.5, 91]);
    p.thin().line([57, 14], [64, 9], [71, 9]).line([57, 15], [66, 13], [72, 14]);
    for (const [y, l] of [[41, 128], [43, 135], [46, 138], [49, 134], [51, 126]]) p.line([84, 43 + (y - 41) * 0.8], [108, y], [l, y + 8]);
    for (const x of [66, 73, 80, 87]) p.line([x, 43], [x + 7, 45], [x + 12, 50]);
    return p.rings(66, 92, 9).rings(90, 93, 11).grass(142, 92, 4, 22).grass(22, 90, 3, 16);
  },
  snail: (p) => {
    p.line([28, 74], [46, 72], [58, 70], [52, 58], [56, 42], [72, 32], [90, 35], [101, 48], [99, 62], [92, 70], [104, 70], [114, 62], [122, 56], [130, 58], [131, 66], [122, 74], [104, 78], [70, 79], [28, 74]);
    p.line([92, 70], [78, 71], [65, 65], [62, 52], [70, 42], [83, 42], [91, 51], [88, 61], [78, 63], [71, 57], [74, 50], [81, 51]).line([123, 56], [124, 46], [130, 38]).line([128, 57], [133, 48], [141, 43]).dot(130, 37, 1.3).dot(142, 42, 1.3);
    p.thin();
    for (const [a, b] of [[60, 26], [84, 19], [108, 24], [130, 33], [150, 44], [36, 34]]) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); p.edge([78 + c * (b * 0.4 + 20), 52 - s * (b * 0.4 + 20)], [78 + c * (b * 0.4 + 27), 52 - s * (b * 0.4 + 27)]); }
    return p.line([10, 80], [60, 82], [110, 81], [152, 78]).grass(20, 80).grass(143, 79);
  },
  ray: (p) => ray(p.at(0, -8)).at(112, 4, 0.22) && ray(p).at(10, 6, 0.16) && ray(p).at().thin().line([98, 92], [118, 84], [138, 86], [156, 80]),
  tumbler: (p) => {
    p.line([74, 32], [66, 20], [61, 14], [65, 27], [66, 36]).line([92, 32], [100, 19], [106, 14], [101, 28], [99, 36]);
    const fluff: P[] = Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * Math.PI * 2, k = i % 2 ? 0.88 : 1.04; return [83 + Math.cos(a) * 27 * k, 56 - Math.sin(a) * 26 * k]; });
    p.edge(...fluff, fluff[0]).arc(92, 47, 4).dot(93, 46.5, 1.6).arc(76, 47, 3.4, 4).dot(76.4, 46.5, 1.5).line([83, 53], [86, 55], [84, 58], [82, 55], [83, 53]).line([74, 82], [71, 87], [78, 87]).line([92, 82], [90, 87], [97, 87]);
    p.thin();
    for (const [x, y] of [[70, 62], [78, 68], [88, 66], [96, 60], [84, 74], [72, 72], [97, 70]]) p.edge([x, y], [x + 1.6, y + 3], [x + 3.4, y]);
    p.arc(134, 77, 9).arc(134, 77, 5, 5, 30, 250).line([112, 74], [119, 73]).line([110, 79], [120, 79]);
    return p.line([10, 88], [60, 88], [110, 87], [154, 88]).grass(26, 88, 5, 16).grass(46, 88, 4, 12).grass(118, 88, 3, 7);
  },
  great: (p) => {
    p.line([82, 30], [58, 30], [30, 40], [6, 62], [36, 57], [58, 58], [74, 66]).line([82, 30], [104, 28], [130, 34], [155, 50], [128, 51], [106, 56], [88, 66]).line([82, 30], [76, 25], [78, 19], [84, 18], [88, 24], [82, 30]).line([74, 66], [81, 71], [88, 66]);
    p.arc(80, 37, 1.6).line([80, 39], [78, 44], [80, 48]).line([80, 48], [76, 49], [75, 52]).line([80, 48], [84, 49], [85, 52]).line([79, 41], [75, 45]).line([80, 41], [84, 45]);
    p.thin().line([72, 40], [48, 44], [22, 56]).line([90, 38], [114, 40], [140, 48]).line([80, 54], [81, 69]).line([68, 50], [52, 53]).line([92, 48], [108, 50]);
    p.line([79, 70], [74, 82], [58, 90], [36, 92]).line([83, 70], [82, 84], [70, 94], [50, 98]);
    return rock(p.at(130, 72, 1), 0, 0, 9).at().thin().line([8, 16], [18, 12], [28, 15]).line([118, 12], [130, 9], [144, 13]);
  },

  // Family
  grown: (p) => {
    // Its mother stands further back, and is hardly taller any more.
    grazer(p.at(-2, -3, 0.42));
    grazer(p.at(8, 15, 0.94), 1.04);
    p.at().blossom(74, 41, 6, 6, 0.6).blossom(88, 42, 5, 6, 0.6);
    return p.thin().line([4, 91], [60, 91], [112, 92], [156, 89]).line([2, 32], [22, 32]).line([46, 32], [58, 32]).grass(18, 91).grass(130, 91, 5, 9).thin(false);
  },
  bud: (p) => {
    budding(p, 80, 88, 0.92);
    return p.thin().line([6, 88], [40, 90]).line([118, 90], [154, 88]).grass(18, 89, 5, 11).grass(34, 90, 3, 7).grass(134, 90, 5, 12).grass(148, 88, 3, 7).thin(false);
  },
  vigil: (p) => {
    budding(p, 80, 64, 0.5);
    lying(p, 32, 76, 0.7, 1); lying(p, 128, 77, 0.68, -1); lying(p, 62, 94, 0.5, 1);
    for (const [x, y] of [[20, 12], [38, 20], [58, 9], [104, 12], [122, 22], [142, 10], [152, 30], [10, 32]]) p.dot(x, y, 0.7);
    return p.thin().line([2, 80], [12, 79]).line([146, 80], [158, 79]).line([92, 95], [124, 96], [156, 94]).grass(110, 95, 4, 7).grass(146, 94, 3, 6).thin(false);
  },
  little: (p) => {
    nest(p, 80, 76, 1.1);
    grazer(p.at(47, 35, 0.42), 1.36);
    p.at().thin();
    for (const [x, y] of [[36, 78], [50, 86], [66, 91], [94, 91], [110, 86], [124, 78]]) p.line([x, y], [x + (x < 80 ? -1.5 : 1.5), y - 12]).dot(x + (x < 80 ? -1.7 : 1.7), y - 13, 0.8);
    for (const a of [20, 55, 90, 125, 160]) p.edge([80 + Math.cos(a * RAD) * 16, 26 - Math.sin(a * RAD) * 14], [80 + Math.cos(a * RAD) * 23, 26 - Math.sin(a * RAD) * 20]);
    return p.line([4, 90], [28, 92]).line([132, 92], [156, 90]).grass(14, 91, 4, 9).grass(146, 91, 5, 10).thin(false);
  },
  // Habits
  asleep: (p) => {
    mound(p, 38, 82, 34, 1); mound(p, 123, 83, 33, -1); mound(p, 80, 92, 19);
    p.line([2, 10], [30, 13], [64, 9], [92, 14]);
    for (const [x, y, a] of [[12, 11, 250], [30, 13, 285], [48, 11, 262], [68, 10, 280], [88, 13, 310]]) p.fan(x, y, a, 12, 110, 3);
    for (const [x, y] of [[112, 12], [128, 22], [146, 14], [154, 32], [104, 28]]) p.dot(x, y, 0.7);
    return p.thin().line([2, 86], [30, 89], [56, 91]).line([104, 92], [130, 89], [158, 87]).thin(false).grass(8, 90, 3, 7).grass(152, 91, 4, 8);
  },
  drinking: (p) => {
    p.line([9, 72], [15, 57], [28, 42], [47, 31], [69, 27], [88, 30], [103, 30], [117, 35], [127, 46], [135, 59], [143, 69], [145, 76], [140, 80], [133, 77], [125, 69], [118, 58], [109, 52], [101, 51]);
    p.line([9, 72], [17, 64], [27, 56], [34, 52]).line([92, 57], [74, 60], [56, 57]);
    p.line([35, 48], [32, 62], [30, 78], [40, 79], [42, 66], [48, 54]).line([51, 59], [52, 69], [51, 77], [58, 77], [60, 67], [60, 58]);
    p.line([85, 53], [89, 66], [92, 78], [101, 79], [99, 66], [101, 51]).line([75, 60], [78, 69], [79, 76], [85, 76], [86, 64]);
    p.dot(134, 66, 0.9).fan(127, 48, 50, 8, 80, 2).thin();
    for (const [x, y, t] of [[30, 41, 3], [39, 35, 4], [48, 31, 3], [57, 28, 4], [66, 27, 3], [75, 27, 4], [84, 29, 3], [94, 30, 3]]) p.grass(x, y + 1, t, 6);
    p.line([38, 41], [54, 37], [72, 38], [88, 40]);
    for (const [x, y] of [[105, 37], [111, 39], [102, 43], [118, 45], [110, 46]]) p.dot(x, y, 0.8);
    p.line([4, 82], [40, 82], [78, 81], [104, 83], [112, 87], [108, 92]).thin(false);
    p.rings(140, 81, 8, 3).thin().line([118, 95], [136, 94], [156, 96]).line([142, 90], [154, 91]).thin(false);
    return p.grass(12, 86, 4, 10).grass(66, 87, 3, 7).grass(100, 90, 3, 8);
  },
  sheltered: (p) => {
    crown(p, 82, 34, 58);
    p.line([88, 32], [90, 52], [89, 70], [84, 86]).line([95, 32], [98, 52], [99, 70], [105, 86]);
    grazer(p.at(16, 42, 0.5)); grazer(p.at(104, 60, 0.3), 1.3); p.at().thin();
    for (const [x, y, l] of [[5, 6, 12], [14, 30, 11], [8, 52, 12], [16, 74, 9], [28, 5, 9], [146, 8, 12], [154, 28, 11], [148, 48, 12], [156, 70, 11], [128, 5, 9], [60, 3, 7], [100, 3, 7]]) p.edge([x, y], [x - l * 0.22, y + l]);
    for (const [x, y] of [[27, 46], [44, 44], [68, 43], [112, 45], [136, 44]]) p.edge([x, y], [x, y + 3]).dot(x, y + 4.6, 0.8);
    return p.line([4, 88], [50, 87], [100, 89], [156, 88]).rings(10, 93, 5).rings(148, 94, 5).thin(false).grass(68, 90, 3, 6).grass(128, 92, 4, 7);
  },
  shaking: (p) => {
    grazer(p.at(8, 14, 0.94)).at();
    for (let i = 0; i < 34; i++) { const a = ((8 + i * 5.1) * Math.PI) / 180, k = 1 + 0.34 * ((i * 0.618) % 1), x = 78 + Math.cos(a) * 60 * k, y = 58 - Math.sin(a) * 39 * k, l = 2.4 + 2 * ((i * 0.38) % 1); if (y > 3 && x > 2 && x < 158 && (x < 112 || y < 22)) i % 3 ? p.edge([x, y], [x + Math.cos(a) * l, y - Math.sin(a) * l]) : p.dot(x, y, 0.9); }
    p.thin();
    for (const k of [0, 1, 2]) p.line([26 - k * 3, 48 - k * 4], [42 - k * 2, 37 - k * 4], [60, 31 - k * 3.6]);
    for (const k of [0, 1]) p.line([133 + k * 4, 26 - k * 2], [139 + k * 5, 31], [141 + k * 5, 39 + k * 2]);
    return p.line([4, 92], [50, 91], [100, 92], [156, 90]).rings(46, 95, 6).rings(112, 96, 7).thin(false).grass(14, 93, 3, 7).grass(146, 92, 4, 8);
  },
  tucked: (p) => {
    p.line([51, 40], [59, 34], [74, 31], [92, 32], [107, 38]).line([51, 40], [50, 46], [56, 51], [70, 54], [87, 53], [102, 46]);
    p.line([51, 41], [44, 33], [44, 22], [52, 14], [63, 14], [70, 20], [75, 27]).line([54, 36], [51, 28], [53, 22], [58, 21], [63, 25], [67, 31]).line([75, 27], [82, 33], [90, 36]).line([67, 31], [77, 35], [90, 36]).line([63, 19], [66, 20.6], [68.6, 20]);
    for (const [x, k, f] of [[60, 58, 56], [75, 77, 76], [90, 95, 97]]) p.line([x, 52], [k, 68], [f, 90]).edge([f - 3.5, 91], [f, 90], [f + 3.5, 91]);
    p.line([67, 53], [62, 63], [59, 72]).line([59, 72], [66, 66], [72, 60]).line([72, 60], [75, 62], [76, 65]).line([72, 60], [76, 60], [78, 62]);
    p.thin().line([56, 14], [50, 8], [43, 7]).line([57, 14], [53, 6], [47, 3]);
    for (const [y, l] of [[34, 130], [36, 137], [39, 140], [42, 136], [44, 128]]) p.line([87, 37 + (y - 34) * 0.8], [111, y], [l, y + 9]);
    for (const x of [70, 77, 84, 91]) p.line([x, 38], [x + 6, 40], [x + 11, 45]);
    p.line([4, 91], [40, 90]).line([112, 91], [130, 90], [156, 91]).thin(false);
    for (const [x, y] of [[20, 12], [106, 10], [124, 20], [146, 8], [28, 30], [152, 26]]) p.dot(x, y, 0.7);
    return p.rings(56, 92, 8).rings(97, 93, 9).rings(76, 92, 5, 1).grass(146, 92, 4, 24).grass(20, 91, 4, 20);
  },
  nose: (p) => {
    p.line([158, 20], [140, 24], [124, 31], [108, 41], [92, 47], [72, 49], [54, 51], [41, 57], [35, 67], [37, 78], [48, 86], [72, 90], [104, 90], [132, 87], [158, 83]);
    p.line([37, 77], [48, 81], [62, 79], [74, 73], [80, 67]).line([45, 61], [49, 59.6], [51, 63], [47, 65]).line([102, 54], [108, 60], [117, 61], [124, 56]);
    p.fan(134, 27, 122, 20, 84, 3).fan(146, 23, 74, 18, 74, 3).thin();
    for (const [x, y] of [[104, 57], [108.6, 60.6], [113, 61.8], [118, 61]]) p.edge([x, y], [x - 1.2, y + 2.8]);
    for (const [x, y] of [[128, 41], [136, 47], [144, 39], [138, 57], [148, 52], [153, 43], [152, 63], [144, 69], [132, 72]]) p.dot(x, y, 0.9);
    p.line([64, 60], [80, 57], [92, 56]).line([88, 81], [108, 81], [126, 78]).line([4, 92], [50, 94], [100, 95], [156, 92]).thin(false);
    // The moth, about to fall asleep as well.
    for (const [a, l, w] of [[34, 40, 10], [66, 39, 11], [98, 31, 9]]) p.leaf(68, 41, a, l, w);
    p.loop([54, 41], [58, 38.6], [66, 39.6], [78, 43], [83, 45.4], [76, 46], [64, 44.8], [56, 43.6]).line([55, 40], [49, 32], [40, 29]).line([56, 39.4], [53, 29], [46, 23]).dot(57.4, 41, 0.7);
    p.thin().edge([62, 45], [60, 50]).edge([67, 45.6], [66, 49.4]).edge([72, 46], [72, 49]).thin(false);
    return p.grass(12, 93, 4, 11).grass(24, 95, 3, 7).grass(116, 97, 3, 6).grass(150, 95, 4, 9);
  },

  // Plants
  fantree: (p) => {
    crown(p, 54, 32, 26); crown(p, 104, 24, 30); crown(p, 116, 50, 20);
    p.line([70, 90], [74, 74], [74, 60], [66, 46], [58, 36]).line([84, 90], [82, 76], [84, 62], [94, 46], [101, 30]).line([75, 60], [80, 52], [88, 42]).line([84, 64], [98, 58], [110, 52]);
    return p.line([70, 90], [60, 93], [48, 93]).line([84, 90], [95, 93], [108, 92]).thin().line([78, 88], [78, 72], [80, 60]).line([20, 94], [70, 95], [140, 93]).grass(34, 94).grass(124, 93, 4);
  },
  lantern: (p) => { cap(p, 84, 34, 40, 8); stem(p, 84, 36, 92, 2.4); cap(p, 48, 56, 19, 5); return p.line([82, 62], [70, 58], [56, 50], [49, 50]).thin().rings(84, 94, 20).grass(134, 93, 3, 14); },
  sail: (p) => {
    p.line([78, 92], [81, 70], [84, 46], [88, 22], [92, 8]).line([84, 92], [86, 70], [88, 46], [91, 24], [92, 8]);
    for (const [y, l, h] of [[70, 34, 22], [51, 36, 22], [33, 30, 19], [17, 20, 13]]) { const x = 90 - (y - 10) * 0.12; p.line([x, y + 6], [x - l * 0.6, y + 3], [x - l, y - h * 0.35], [x - l * 0.7, y - h * 0.75], [x + 1, y - h * 0.6]).thin(); for (const k of [0.25, 0.5, 0.75]) p.line([x, y + 4 - h * k], [x - l * 0.45, y + 1 - h * k * 0.9], [x - l * 0.9, y - h * 0.3 - k * 3]); p.thin(false); }
    return p.line([78, 92], [70, 94]).line([84, 92], [93, 94]).thin().line([104, 30], [120, 26], [136, 30]).line([108, 48], [128, 44], [148, 49]).line([104, 66], [118, 63], [130, 66]).line([20, 95], [80, 96], [140, 94]).grass(40, 95, 4, 9).grass(116, 95, 4, 9);
  },
  globe: (p) => {
    for (const [x, y, r, f] of [[84, 26, 17, 80], [52, 46, 13, 76], [116, 48, 12, 84]]) {
      p.line([f, 92], [(f + x) / 2 + (x - 80) * 0.12, (92 + y) / 2 + 8], [x, y + r]).thin().arc(x, y, r);
      for (let i = 0; i < 12; i++) { const a = i * 2.4, k = Math.sqrt((i + 0.6) / 12.6) * r * 0.86; p.blossom(x + Math.cos(a) * k, y - Math.sin(a) * k, r * 0.17, 4); }
      p.thin(false);
    }
    p.thin();
    for (const [x, y] of [[122, 18], [134, 12], [142, 26], [112, 10]]) { for (const a of [90, 30, 150, 60, 120]) p.edge([x, y], [x + Math.cos((a * Math.PI) / 180) * 3.6, y - Math.sin((a * Math.PI) / 180) * 3.6]); p.edge([x, y], [x, y + 3]); }
    return p.thin(false).leaf(80, 92, 160, 18, 7).leaf(80, 92, 20, 18, 7).thin().line([30, 94], [80, 95], [136, 93]);
  },
  bell: (p) => {
    for (const [x, y, a, b] of [[48, 34, 60, 215], [76, 20, 78, 235], [106, 26, 92, 300], [126, 46, 100, 330]]) {
      p.line([82, 84], [(82 + x) / 2 + (x < 82 ? -2 : 2), (84 + y) / 2 - 6], [x + (x < 82 ? 5 : -5), y - 8], [x, y]);
      for (const k of [-44, -15, 15, 44]) p.leaf(x, y, b + k, 15, 7, k === 15 || k === -15);
      void a;
    }
    for (const [a, r] of [[170, 26], [145, 20], [10, 26], [35, 20], [205, 18], [335, 18]]) p.fan(82, 86, a, r, 52, 3);
    return p.thin().line([24, 95], [80, 96], [142, 94]).grass(32, 95);
  },
  fern: (p) => {
    for (const [x, y, a, r] of [[36, 52, 150, 19], [58, 32, 118, 19], [90, 26, 82, 20], [120, 40, 44, 19], [132, 64, 12, 17], [28, 74, 188, 14]]) p.line([80, 90], [(80 + x) / 2 + (x < 80 ? -3 : 3), (90 + y) / 2 - 8], [x, y]).fan(x, y, a, r, 128, 5);
    return p.thin().line([16, 93], [80, 94], [146, 92]);
  },
  reed: (p) => {
    for (const [x, t, l] of [[62, 10, 52], [72, 4, 70], [84, 12, 92], [94, 6, 108], [104, 22, 126]]) p.line([78 + (x - 82) * 0.4, 88], [x, 50], [l, t]).line([80 + (x - 82) * 0.4, 88], [x + 3, 50], [l, t]);
    for (const [x, y, a, r] of [[58, 66, 165, 14], [98, 60, 15, 14], [66, 44, 150, 12], [104, 78, 350, 13], [56, 82, 190, 13], [92, 40, 40, 11]]) p.fan(x, y, a, r, 120, 3);
    return p.thin().rings(80, 91, 26).rings(128, 88, 8, 1);
  },
  cushion: (p) => {
    p.line([30, 82], [36, 58], [56, 40], [82, 35], [108, 42], [126, 60], [131, 82]).line([30, 82], [56, 87], [84, 88], [110, 87], [131, 82]);
    for (const [x, y, r, f] of [[62, 56, 6, 0.8], [86, 50, 6.5, 0.8], [108, 60, 6, 0.85], [48, 70, 5, 0.9], [76, 72, 6.5, 0.95], [98, 77, 5.5, 0.9], [118, 74, 4.6, 0.9]]) p.blossom(x, y, r, 6, f);
    p.thin().line([82, 35], [70, 60], [64, 86]).line([82, 35], [96, 58], [106, 87]).line([12, 88], [30, 87]).line([131, 87], [152, 86]);
    return p.grass(18, 88, 4, 18).grass(142, 87, 5, 20).grass(134, 88, 3, 12);
  },
  rush: (p) => {
    for (const [x, y, f] of [[54, 24, 72], [70, 10, 76], [88, 18, 82], [104, 32, 88], [40, 44, 70]]) p.line([f, 90], [(f + x) / 2 + (x < 78 ? -1 : 1), (90 + y) / 2], [x, y + 13]).loop([x, y + 14], [x - 3, y + 7], [x, y - 2], [x + 3, y + 7]).thin().line([x, y + 12], [x, y + 3]).thin(false);
    p.leaf(76, 90, 118, 44, 5).leaf(82, 90, 52, 50, 5).leaf(86, 90, 30, 40, 5);
    return p.thin().rings(78, 92, 18, 3).line([20, 22], [40, 20], [58, 21]);
  },

  // Guests
  trace: (p) => {
    // Small paws on their way to the upper right, a bitten leaf, and a wing.
    for (let i = 0; i < 7; i++) {
      const s = i % 2 ? 5.5 : -5.5, x = 20 + i * 15.5 + s * 0.6, y = 84 - i * 8.6 + s, k = 1 - i * 0.05;
      p.loop([x - 3 * k, y + 1.4 * k], [x + 0.4, y - 2 * k], [x + 3.4 * k, y - 1.2 * k], [x + 2.6 * k, y + 2.4 * k], [x - 1, y + 3.4 * k]);
      for (const [u, v] of [[-1.2, -5.4], [2.6, -6], [5.8, -4.2], [7, -0.8]]) p.arc(x + u * k, y + v * k, 1.2 * k, 1.5 * k);
    }
    p.line([88, 84], [98, 73], [104, 71], [105, 75], [110, 74], [112, 68], [121, 65], [123, 69], [128, 67], [138, 58]).line([88, 84], [104, 86], [122, 80], [132, 70], [138, 58]).line([88, 84], [80, 89]);
    p.thin().line([88, 84], [106, 80], [124, 71], [136, 60]).line([100, 81], [104, 76]).line([112, 77], [114, 71]).line([102, 82], [110, 84]).line([114, 76], [122, 78]).thin(false);
    p.leaf(24, 38, 24, 34, 12);
    p.thin();
    for (const [x, y] of [[20, 24], [30, 18], [42, 22], [54, 15], [62, 28], [48, 44], [36, 48], [16, 48], [66, 40], [28, 54]]) p.dot(x, y, 0.8);
    return p.line([8, 95], [60, 94], [110, 95], [152, 93]).grass(146, 93, 4, 11).grass(12, 95, 3, 8);
  },
  cocoons: (p) => {
    for (const [f, h, x, y, s] of [[70, 16, 40, 30, 1], [76, 6, 62, 22, 0.9], [84, 9, 106, 25, 1.05], [90, 22, 128, 40, 0.9]]) {
      p.line([f, 92], [f + (x - f) * 0.04, 60], [f + (x - f) * 0.3, h + 8], [(f + x) / 2 + (x - f) * 0.12, h], [x, y - 4]).thin().edge([x, y - 4], [x, y + 3]).thin(false);
      p.loop([x, y + 3], [x + 5.4 * s, y + 11 * s], [x + 5 * s, y + 22 * s], [x, y + 28 * s], [x - 5 * s, y + 22 * s], [x - 5.4 * s, y + 11 * s]).thin();
      for (const k of [9, 14, 19, 24]) p.line([x - 4.6 * s, y + (k - 1.4) * s], [x, y + (k + 1.4) * s], [x + 4.6 * s, y + (k - 1.4) * s]);
      p.thin(false);
    }
    for (const [a, r] of [[165, 22], [15, 22], [40, 16], [140, 16]]) p.fan(80, 92, a, r, 50, 3);
    moth(p.at(66, 40, 0.2));
    return p.at().thin().line([14, 95], [80, 96], [148, 94]).grass(24, 95, 4, 10).grass(138, 94, 3, 8);
  },
  pearls: (p) => {
    for (const [x, y, r] of [[70, 62, 9], [87, 58, 9.5], [102, 66, 9.5], [98, 80, 10], [80, 84, 10], [62, 78, 9.5], [82, 71, 8.5], [116, 78, 8], [48, 68, 7.5]]) p.arc(x, y, r).thin().arc(x, y, r * 0.66, r * 0.66, 110, 170).dot(x + r * 0.1, y + r * 0.1, 1.1).arc(x, y, r * 0.7, r * 0.7, 290, 340).thin(false);
    for (const [x, t, l] of [[30, 12, 22], [38, 4, 44], [128, 8, 138], [136, 20, 150]]) p.line([x, 88], [(x + l) / 2 - 1, 46], [l, t]).line([x + 3, 88], [(x + l) / 2 + 2, 46], [l, t]);
    p.thin();
    for (const a of [35, 60, 90, 120, 145]) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); p.edge([82 + c * 34, 62 - s * 28], [82 + c * 42, 62 - s * 35]); }
    return p.line([10, 92], [50, 94], [110, 95], [152, 90]).rings(24, 94, 8, 1).grass(144, 90, 3, 9);
  },
  bowl: (p) => {
    p.arc(80, 56, 42, 13).line([38, 56], [42, 70], [54, 82], [80, 87], [106, 82], [118, 70], [122, 56]).line([34, 54], [50, 45], [66, 42]).line([96, 42], [112, 45], [127, 53]).thin();
    for (const [a, b, c] of [[60, 66, 0], [64, 72, 3], [69, 78, 8], [74, 83, 16]]) p.line([40 + c, a], [60, b], [84, b + 3], [104, b], [120 - c, a - 1]);
    for (const [x, y, u, v] of [[44, 62, 58, 74], [58, 68, 74, 84], [76, 70, 92, 84], [94, 68, 110, 76], [112, 62, 100, 80], [66, 70, 52, 80], [88, 72, 72, 86]]) p.line([x, y], [(x + u) / 2 + 1, (y + v) / 2 - 1], [u, v]);
    p.thin(false);
    for (const [x, y] of [[54, 56], [66, 60], [78, 55], [90, 61], [102, 56], [72, 51], [88, 51]]) for (const a of [100, 60, 140]) p.leaf(x, y, a, 9, 3.4, false);
    p.line([120, 20], [126, 14], [128, 8]).line([120, 20], [114, 13], [113, 7]).thin();
    for (const a of [-20, 20, 60, 120, 160, 200]) p.edge([120, 20], [120 + Math.cos((a * Math.PI) / 180) * 6, 20 - Math.sin((a * Math.PI) / 180) * 6]);
    return p.line([12, 90], [60, 92], [110, 91], [150, 89]).grass(20, 90, 5, 14).grass(142, 89, 4, 12);
  },
  bloomtail: (p) => {
    // Body, from the nose over the back to the tail, and back along the belly.
    p.line([33, 45], [38, 38], [47, 35], [55, 39], [60, 49], [72, 55], [90, 55], [103, 57], [110, 65]).line([33, 45], [39, 49], [47, 50], [52, 58], [58, 67], [66, 68], [82, 66], [94, 69]);
    p.line([57, 65], [56, 76], [54, 86], [50, 88], [59, 88], [61, 78], [65, 68]).line([68, 68], [69, 78], [68, 87], [74, 87], [74, 78], [75, 67]).line([94, 62], [92, 72], [99, 78], [97, 88], [91, 89], [103, 89], [106, 78], [110, 65]).line([86, 67], [89, 78], [86, 87], [92, 86]);
    p.leaf(49, 36, 76, 23, 8).leaf(44, 36, 104, 22, 8).arc(43, 42, 2.4).dot(42.6, 41.6, 1).dot(33.5, 45, 0.9);
    p.line([108, 61], [120, 62], [128, 52], [130, 38]).line([110, 65], [123, 65], [131, 53], [133, 38]);
    for (const [a, l] of [[150, 20], [122, 23], [92, 24], [62, 23], [34, 20]]) p.leaf(131.5, 37, a, l, 9);
    p.thin();
    for (const [x, y] of [[66, 58], [73, 60], [80, 58], [87, 60], [94, 60], [101, 62], [76, 64], [90, 65], [70, 64]]) p.dot(x, y, 1);
    return p.line([12, 92], [60, 93], [110, 92], [150, 91]).grass(22, 92, 5, 12).grass(122, 92, 4, 11).grass(142, 91, 3, 16);
  },
  leafhouse: (p) => {
    p.line([44, 88], [40, 66], [48, 44], [64, 29], [80, 25], [96, 29], [112, 44], [120, 66], [116, 88]).line([70, 88], [69, 74], [75, 65], [84, 65], [90, 74], [89, 88]);
    for (const [x, y, a, l] of [[52, 88, 96, 26], [62, 88, 90, 25], [100, 88, 90, 25], [110, 88, 84, 26], [50, 66, 78, 26], [62, 66, 82, 27], [98, 66, 98, 27], [110, 66, 102, 26], [80, 64, 90, 25], [60, 46, 58, 21], [72, 42, 74, 20], [88, 42, 106, 20], [100, 46, 122, 21]]) p.leaf(x, y, a, l, 12);
    for (const a of [60, 90, 120]) p.leaf(80, 26, a, 15, 6, false);
    p.thin();
    for (const [x, y] of [[74, 72], [79, 70], [84, 73], [76, 78], [83, 80], [79, 85]]) p.line([x - 3, y], [x + 3, y + 1]);
    for (const [x, y] of [[66, 94], [74, 96], [83, 94], [92, 96], [99, 93]]) p.arc(x, y, 1.6, 2);
    return p.leaf(118, 95, 12, 14, 5).line([10, 91], [44, 89]).line([116, 89], [152, 90]).grass(20, 91, 4, 13).grass(142, 90, 5, 11);
  },
  plays: (p) => {
    // The oldest plant in the middle, a lantern flower, and what stands around it.
    p.line([79, 90], [77, 72], [80, 56], [87, 46]).line([83, 90], [81, 73], [84, 58], [89, 49]);
    for (const [a, l] of [[200, 15], [232, 18], [268, 19], [302, 17], [334, 13]]) p.leaf(89, 46, a, l, 7);
    for (const [a, l] of [[150, 16], [28, 17], [122, 12]]) p.leaf(80, 76, a, l, 6);
    p.line([33, 92], [30, 78], [33, 66]).arc(34, 57, 9).line([123, 90], [126, 76], [122, 62]).leaf(122, 64, 72, 26, 10).leaf(123, 68, 112, 24, 9);
    for (const [a, l] of [[150, 15], [118, 18], [88, 19], [60, 18], [28, 15]]) p.leaf(56, 92, a, l, 5, false);
    p.line([102, 92], [103, 84], [107, 80]).line([107, 80], [102, 77], [103, 72], [110, 71], [114, 76], [107, 80]);
    p.thin();
    for (const a of [60, 110, 160, 210, 260, 310, 10]) p.dot(34 + Math.cos((a * Math.PI) / 180) * 5.4, 57 - Math.sin((a * Math.PI) / 180) * 5.4, 0.8);
    // The light, with its tail over all of them, and a ring where it has just been.
    p.line([20, 40], [32, 31], [48, 30], [62, 38], [74, 34], [92, 20], [112, 20], [126, 27]).line([44, 32], [56, 37], [66, 40], [78, 34]).line([88, 24], [104, 20], [120, 24]);
    p.thin(false).arc(131, 29, 3.4).thin();
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.2; p.edge([131 + Math.cos(a) * 6, 29 - Math.sin(a) * 6], [131 + Math.cos(a) * 9, 29 - Math.sin(a) * 9]); }
    for (const [x, y, n] of [[34, 93, 2], [81, 92, 3]]) p.rings(x, y, n * 7, n);
    return p.line([8, 92], [24, 91]).line([136, 91], [152, 92]).grass(16, 92, 4, 12).grass(146, 92, 4, 10);
  },

  // Places
  'at-tree': (p) => {
    crown(p, 40, 34, 32); crown(p, 86, 20, 40); crown(p, 128, 36, 26);
    p.line([58, 88], [70, 74], [72, 58], [62, 46], [46, 38]).line([100, 88], [90, 74], [90, 58], [104, 46], [122, 40]).line([74, 56], [80, 44], [84, 30]).line([88, 56], [88, 44], [90, 30]);
    p.line([58, 88], [44, 90], [30, 94]).line([72, 78], [64, 88], [60, 95]).line([88, 78], [94, 88], [98, 96]).line([100, 88], [114, 89], [130, 94]);
    return p.arc(138, 82, 1.5).line([138, 84], [138, 90]).line([138, 90], [136, 95]).line([138, 90], [140, 95]).line([136, 87], [138, 85], [140, 87]).thin().line([78, 92], [78, 74], [80, 58]).line([84, 92], [85, 74], [84, 58]).line([8, 96], [80, 98], [152, 96]);
  },
  'at-bridge': (p) => {
    rock(p, 128, 24, 24);
    p.line([6, 88], [22, 72], [44, 56], [70, 42], [92, 32], [106, 26]).line([10, 94], [28, 78], [48, 63], [72, 50], [94, 40], [108, 33]);
    p.thin().line([12, 80], [28, 64], [48, 48], [72, 35], [92, 26]);
    for (const [x, y] of [[20, 74], [34, 63], [48, 54], [62, 46], [76, 39], [90, 33]]) p.line([x, y], [x + 1, y - 7]).line([x + 3, y + 5], [x + 2, y + 14], [x + 3, y + 21]).fan(x + 3, y + 21, 270, 2.6, 100, 0).fan(x + 2.5, y + 14, 270, 2.2, 100, 0);
    return p.line([2, 96], [16, 90], [30, 94]).line([84, 94], [104, 90], [128, 95], [150, 91]);
  },
  'at-garden': (p) => {
    p.at(8, 2, 0.9); rock(p, 82, 44, 40);
    p.line([62, 42], [64, 30], [60, 20]).line([67, 42], [67, 31], [74, 22]); crown(p, 62, 18, 17); crown(p, 80, 24, 11);
    p.thin().line([110, 41], [112, 56], [112, 78], [111, 97]).line([114, 41], [116, 58], [115, 80], [116, 97]).blossom(94, 40, 3, 6, 0.7).blossom(102, 39, 2.4, 6, 0.7).grass(48, 42).grass(86, 41);
    return p.thin(false).loop([22, 26], [16, 30], [18, 38], [23, 44], [27, 36], [29, 29]).loop([142, 14], [137, 17], [140, 25], [144, 28], [148, 19]);
  },
  'at-foot': (p) => {
    p.line([10, 6], [24, 12], [40, 10], [58, 16], [62, 34], [58, 52], [62, 68]).line([150, 8], [134, 14], [112, 12], [96, 18], [92, 36], [97, 54], [94, 68]);
    p.thin();
    for (const [x, k] of [[68, 0], [73, 1], [78, -1], [83, 1], [88, 0]]) p.line([x + k, 14], [x, 34], [x - k, 54], [x + k, 70]);
    p.line([56, 72], [62, 68], [70, 73], [78, 69], [86, 73], [94, 68], [102, 73]).line([20, 24], [36, 26]).line([30, 38], [48, 36]).line([112, 26], [130, 24]).line([108, 42], [122, 44]);
    p.thin(false).line([14, 84], [30, 76], [56, 74]).line([102, 74], [130, 76], [148, 84]);
    return p.thin().rings(78, 80, 20, 3).grass(20, 84, 4, 14).grass(140, 84, 3, 12);
  },
  'at-elder': (p) => {
    p.at(8, 6, 0.9); cap(p, 84, 30, 54, 11); cap(p, 40, 54, 20, 5); cap(p, 126, 58, 17, 5);
    p.line([78, 34], [76, 56], [74, 76]).line([90, 34], [92, 56], [94, 76]).line([76, 58], [62, 54], [42, 48]).line([92, 60], [108, 58], [125, 53]);
    for (const [k, f] of [[74, 54], [78, 68], [84, 84], [90, 100], [94, 114]]) p.line([k, 74], [(k + f) / 2 + (f < 84 ? -3 : 3), 78], [f, 94]);
    return p.thin().line([83, 34], [82, 56], [82, 78]).rings(84, 95, 34);
  },
  'at-arch': (p) => {
    // Two towers and the bow between them, with trees on its back, and below it the lake and what stands on the far shore.
    p.line([4, 84], [8, 62], [7, 44], [14, 34], [22, 26], [34, 16], [50, 10], [72, 7], [94, 9], [112, 15], [126, 25], [138, 40], [148, 52], [150, 68], [156, 84]);
    p.line([36, 84], [33, 70], [36, 56], [33, 47], [41, 35], [54, 26], [72, 22], [91, 23], [106, 30], [115, 42], [119, 54], [116, 66], [120, 84]);
    for (const [x, y, h, w] of [[46, 11, 9, 8], [70, 7, 12, 10], [98, 9, 8, 7]]) { p.line([x, y], [x + 0.6, y - h * 0.5], [x - 0.4, y - h]).thin(); p.line([x - w, y - h], [x - w * 0.5, y - h - 2.6], [x, y - h - 3.4], [x + w * 0.6, y - h - 2.2], [x + w, y - h + 0.4]).thin(false); }
    p.thin();
    for (const [x, y, l] of [[47, 31, 16], [55, 26, 24], [63, 24, 13], [79, 22, 20], [88, 23, 28], [98, 27, 15], [106, 31, 22]]) { p.line([x, y], [x - 0.8, y + l * 0.5], [x + 0.6, y + l]); for (const k of [0.3, 0.55, 0.8, 1]) p.fan(x, y + l * k, 270, 1.8, 110, 0); }
    p.line([12, 48], [22, 46], [30, 49]).line([12, 62], [20, 60], [31, 63]).line([122, 44], [132, 46], [140, 43]).line([122, 62], [136, 64], [148, 61]).line([24, 34], [31, 30]).line([112, 24], [120, 30]);
    p.line([58, 80], [60, 66], [64, 62], [68, 67], [69, 80]).line([92, 80], [93, 72], [97, 69], [101, 73], [102, 80]);
    return p.line([40, 86], [58, 84], [82, 86], [116, 84]).line([62, 90], [80, 91], [96, 89]).rings(78, 94, 9, 1).thin(false).grass(20, 90, 5, 20).grass(138, 90, 5, 18);
  },
  'at-pads': (p) => {
    for (const [x, y, r] of [[30, 82, 24], [70, 66, 19], [102, 54, 15], [126, 45, 11], [143, 39, 8]]) { p.arc(x, y, r, r * 0.32, -10, 330).edge([x + r * 0.9, y + r * 0.12], [x + r * 0.2, y], [x + r * 0.98, y - r * 0.06]).thin(); for (const a of [40, 75, 110, 145, 180, 215, 250, 285]) p.edge([x + r * 0.12 * Math.cos((a * Math.PI) / 180), y - r * 0.04 * Math.sin((a * Math.PI) / 180)], [x + r * 0.88 * Math.cos((a * Math.PI) / 180), y - r * 0.28 * Math.sin((a * Math.PI) / 180)]); p.thin(false); }
    cap(p, 40, 34, 16, 4); p.line([39, 35], [38, 48], [39, 56]);
    return p.thin().line([4, 60], [24, 57], [44, 58]).line([84, 88], [108, 85], [140, 88]).line([112, 70], [132, 68], [152, 70]).rings(120, 90, 8, 1);
  },
  'at-stones': (p) => {
    for (const [x, y, w, h] of [[56, 46, 7, 20], [84, 42, 6, 24], [110, 48, 6, 18], [28, 62, 8, 28], [134, 64, 8, 25], [50, 84, 10, 40], [104, 86, 10, 34]]) {
      p.line([x - w / 2, y], [x - w * 0.52, y - h * 0.6], [x - w * 0.3, y - h * 0.96], [x + w * 0.2, y - h], [x + w * 0.5, y - h * 0.7], [x + w / 2, y]).thin();
      for (const k of [0.28, 0.52, 0.76]) p.line([x - w * 0.48, y - h * k], [x, y - h * k + 2], [x + w * 0.48, y - h * (k + 0.1)]);
      p.thin(false);
    }
    return p.thin().arc(80, 66, 60, 22, 200, 345).arc(80, 66, 60, 22, 60, 120).grass(76, 72).grass(18, 80, 4, 10).grass(144, 82, 4, 10).line([64, 24], [68, 19], [73, 21]).line([94, 16], [98, 11], [103, 13]);
  },
  'at-cave': (p) => {
    p.line([16, 92], [20, 60], [34, 32], [62, 14], [96, 12], [126, 28], [142, 58], [146, 92]).line([30, 92], [36, 62], [48, 42], [70, 28], [94, 27], [116, 40], [128, 62], [132, 92]);
    for (const [x, y, a, l, w] of [[58, 88, 104, 34, 9], [68, 90, 84, 44, 10], [78, 90, 62, 28, 8], [106, 90, 96, 26, 8], [114, 90, 72, 20, 7]]) { const c = Math.cos((a * Math.PI) / 180), s = -Math.sin((a * Math.PI) / 180), q = (u: number, v: number): P => [x + c * u * l - s * v * w, y + s * u * l + c * v * w]; p.edge(q(0, 0.5), q(0.8, 0.5), q(1, 0), q(0.8, -0.5), q(0, -0.5)).thin().edge(q(1, 0), q(0.72, 0.06), q(0, 0.06)).edge(q(0.8, 0.5), q(0.72, 0.06), q(0.8, -0.5)).thin(false); }
    p.thin().line([62, 31], [64, 42], [63, 50]).line([82, 27], [80, 38], [84, 46], [82, 54]).line([100, 29], [102, 40], [100, 47]);
    return p.line([26, 40], [20, 58], [18, 76]).line([136, 40], [140, 56], [142, 74]).line([4, 94], [80, 95], [156, 94]);
  },
  'at-tarn': (p) => {
    // Two round waters that meet, the hill behind them with its tree, and the springs that come down from it.
    planet(p, 137, 17, 8);
    oldTree(p, 62, 44, 0.66, false);
    p.line([0, 62], [16, 58], [32, 50], [48, 45], [62, 43.6], [78, 45], [94, 51], [110, 58], [128, 62], [160, 60]);
    p.line([44, 47], [43, 55], [40, 60], [41, 66]).line([48, 46.4], [47.4, 54], [45, 60], [46, 66]).line([86, 48.4], [90, 55], [90, 60], [93, 65]).line([89.6, 49.8], [93.6, 56], [94, 60], [97, 64.4]);
    p.line([14, 78], [22, 70], [42, 66.4], [62, 66.4], [78, 69.4], [92, 65.4], [114, 64.4], [134, 68], [142, 76], [134, 85], [112, 89], [92, 87], [80, 83.4], [64, 89.4], [40, 92], [20, 87], [14, 78]);
    p.thin().line([45, 49], [44.6, 57], [42.6, 62]).line([88, 51], [91.4, 57], [92, 62]).line([104, 76], [118, 78], [128, 76]).line([26, 79], [38, 81], [48, 79]).line([56, 75], [66, 76.4], [74, 75]);
    p.rings(44, 71, 6, 1).rings(96, 70, 6, 1).rings(110, 82, 7, 2).thin(false).grass(10, 92, 4, 15).grass(148, 88, 4, 17);
    for (const [x, y, r] of [[18, 96, 3.4], [30, 97, 2.6], [128, 94, 3], [140, 97, 3.6], [153, 95, 2.6]]) p.line([x, y + 2], [x - 0.6, 100]).blossom(x, y, r, 5);
    return p;
  },
  cloudwing: (p) => cloudwing(cloudwing(p.at(112, 2, 0.28), 0.8).at(6, 4, 0.2), 0.6) && clouds(cloudwing(p.at(0, -1)).at().thin(), -4, 162, 99, 24).thin(false),
  blossom: (p) => {
    blossomTree(p, 76, 94, 1.55);
    p.line([14, 97], [40, 94.6], [66, 95], [92, 95], [120, 96], [148, 94]).grass(32, 94, 4, 7).grass(116, 95, 3, 6).grass(134, 94, 4, 8).thin();
    // What has come loose drifts away with the wind.
    for (const [x, y, a] of [[22, 58, 20], [34, 72, 60], [14, 76, -10], [126, 74, 35], [44, 84, 10], [138, 62, 70], [112, 84, -20], [8, 44, 40]]) p.leaf(x, y, a, 4.6, 2.6, false);
    return p.thin(false);
  },
  oldtree: (p) => {
    oldTree(p, 80, 84, 1.34);
    p.line([0, 98], [24, 93], [50, 87], [66, 84.6]).line([95, 85], [114, 88], [138, 94], [160, 97]).grass(40, 90, 4, 6).grass(122, 91, 4, 7);
    // Somebody, for the size of it.
    p.line([104, 86], [104.4, 81], [105, 78]).line([106.4, 86.4], [105.8, 81]).arc(105, 76.4, 1.2);
    return p.thin().line([56, 90], [70, 88], [88, 89], [102, 91]).line([30, 97], [60, 94.6], [96, 96], [126, 98]).thin(false);
  },
  'at-edge': (p) => {
    // Hollow rocks on the last ground, and the wind that comes up from the clouds.
    const pipe = (x: number, y: number, k: number, lean: number, holes: [number, number, number][]) => {
      const q = (u: number, v: number): P => [x + (u - lean * v) * k, y - v * k];
      p.line(q(-7, 0), q(-7.6, 9), q(-5.4, 19), q(-5.8, 29), q(-2.6, 37), q(2, 38.6), q(5.4, 34), q(5, 25), q(7.4, 15), q(6.4, 7), q(8.6, 0));
      for (const [u, v, r] of holes) p.loop(q(u - r, v), q(u - r * 0.5, v + r * 1.5), q(u + r * 0.6, v + r * 1.4), q(u + r, v - 0.3), q(u + r * 0.3, v - r * 1.5), q(u - r * 0.7, v - r * 1.2));
      p.thin().line(q(-4.4, 3), q(-4.8, 12), q(-3.4, 21)).line(q(3.6, 2), q(3.6, 9)).line(q(-3.4, 31), q(0, 32), q(3, 30.6)).line(q(-5, 23), q(0, 24), q(4.6, 22)).thin(false);
    };
    planet(p, 128, 20, 9);
    pipe(95, 62, 0.56, 0.16, [[0, 27, 2.6], [1, 14, 2.2]]); pipe(68, 69, 0.84, 0.2, [[-0.6, 29, 2.6], [1, 17, 3], [-2, 8, 1.8]]); pipe(32, 78, 1.34, 0.22, [[0, 30, 2.8], [0.6, 18, 3.2], [-1.6, 9, 2]]);
    p.line([0, 60], [8, 59], [20, 58.6]).line([41, 57.6], [50, 57.8], [60, 57]).line([73.6, 56.6], [80, 56.4], [90, 55.8]).line([98.6, 55.4], [106, 54.6], [113, 56], [112, 64], [116, 73], [111, 84], [115, 92], [112, 100]);
    p.line([18, 79], [14, 79.6], [10, 79]).line([44, 78.6], [49, 79.2], [54, 78.6]).line([76, 69.6], [80, 70], [84, 69.6]).grass(8, 78, 4, 7).grass(53, 77, 3, 6).grass(83, 69, 3, 4).grass(84, 88, 4, 7).grass(22, 95, 4, 8).thin();
    for (const [x, y, r] of [[60, 88, 2.2], [66, 91, 1.8], [36, 93, 2.4], [97, 76, 1.5], [102, 74, 1.3]]) p.line([x, y + 1.6], [x - 0.6, y + 6]).blossom(x, y, r, 5);
    p.line([108, 60], [107, 70], [109, 80]).line([105, 84], [104, 92], [106, 98]);
    clouds(p, 114, 162, 80, 15); clouds(p, 110, 164, 92, 20);
    for (const [x, y, l] of [[150, 66, 30], [146, 56, 34], [152, 46, 40]]) p.line([x, y], [x - l * 0.35, y - 5], [x - l * 0.7, y - 4], [x - l, y - 11], [x - l - 5, y - 9], [x - l - 3, y - 5.4]);
    return p.thin(false);
  },
  'at-isle': (p) => {
    rock(p, 84, 54, 30);
    blossomTree(p, 69, 53.4, 0.5); blossomTree(p, 90, 52.4, 0.8); blossomTree(p, 107, 54, 0.44);
    // The spring, and what becomes of it.
    p.line([56, 54], [51.6, 57], [50, 64], [50.4, 74], [49, 82]).line([60, 53.6], [55, 58], [53.6, 65], [54, 75], [54.6, 82]).thin().line([52.6, 60], [52, 69], [52.2, 78]).line([51, 85], [49, 89]).line([54, 86], [55.4, 90]);
    clouds(p, -4, 60, 96, 22); clouds(p, 58, 164, 99, 26); clouds(p, 118, 164, 88, 16);
    cloudwing(p.at(118, 8, 0.2).thin(false), 0.8).at();
    return p.thin().line([0, 44], [8, 42], [13, 45], [14, 56], [11, 66], [14, 76]).grass(5, 43, 3, 4).thin(false).grass(79, 53, 3, 4);
  },

  'at-rim': (p) => {
    // The wall, the ledge with its lamps, and the stones that lead up to it.
    p.line([160, 4], [140, 8], [128, 20], [122, 34]).line([92, 42], [104, 39], [122, 37], [142, 39], [158, 37]).line([92, 42], [96, 49], [106, 53], [112, 62], [124, 68], [128, 82], [140, 90], [144, 99]);
    for (const [x, y, k] of [[101, 40, 0.8], [113, 38, 1], [130, 38, 0.9], [145, 39, 1.1]]) p.line([x, y], [x - 0.6 * k, y - 9 * k], [x + 1.6 * k, y - 13 * k], [x + 5 * k, y - 13.4 * k], [x + 6.4 * k, y - 10.6 * k]).fan(x + 6.4 * k, y - 11.6 * k, 270, 4 * k, 110, 1);
    [[6, 92, 9], [20, 87, 8.4], [33, 81, 7.8], [45, 74.4, 7.2], [56, 67.6, 6.6], [66, 60.6, 6], [75, 53.8, 5.4], [83.6, 47.4, 5]].forEach(([x, y, w]) => p.line([x - w * 0.7, y], [x, y - w * 0.17], [x + w * 0.7, y], [x + w * 0.4, y + w * 0.36], [x - w * 0.3, y + w * 0.42], [x - w * 0.7, y]));
    planet(p, 34, 26, 12);
    p.thin().line([116, 45], [128, 48], [140, 46], [154, 49]).line([118, 58], [132, 60], [150, 57]).line([134, 74], [146, 72], [157, 75]).line([134, 12], [146, 16], [158, 14]).line([4, 56], [18, 52], [30, 55], [44, 50]).line([62, 14], [70, 11], [77, 14]).line([82, 22], [88, 20], [93, 22]);
    return p.thin(false).grass(120, 37, 3, 5).grass(153, 38, 4, 6).grass(12, 99, 4, 6);
  },

  // Deep
  wanderleaf: (p) => {
    // As it is, seen from the side and a little from above.
    const c = Math.cos(0.66), n = Math.sin(0.66), q = (t: number, s: number, low = 0): P => { const [x, y, z] = onLeaf(t, s), u = x * c - z * n, v = x * n + z * c; return [62 + u * (1 - low * 0.05) * 34, 63 + v * (1 - low * 0.05) * 21 - (low ? -3 : (y - 0.05) * 30)]; };
    const rim = (s: number, from = 0, to = 1, low = 0) => Array.from({ length: 13 }, (_, i) => q(from + ((to - from) * i) / 12, s, low));
    p.line(...rim(-1)).line(...rim(1)).line(...rim(-1, 0.02, 0.36, 1)).line(...rim(1, 0.02, 0.86, 1)).thin().line(...rim(0, 0.02, 0.98));
    for (let i = 0; i < 9; i++) { const t = 0.1 + i * 0.095; p.line(q(t, 0), q(t + 0.012, 0.45), q(t + 0.03, 0.86)).line(q(t + 0.04, 0), q(t + 0.052, -0.45), q(t + 0.07, -0.86)); }
    p.thin(false);
    const [x, y] = q(1, 0);
    p.line([x, y], [x + 5, y - 15], [x + 15, y - 25], [x + 25, y - 20], [x + 26, y - 9]).line([x + 1.6, y - 1], [x + 7, y - 15], [x + 16, y - 23], [x + 23.4, y - 18], [x + 24, y - 9]);
    p.loop([x + 25, y - 10], [x + 20.4, y - 3], [x + 21, y + 4], [x + 25, y + 1], [x + 29, y + 4], [x + 29.6, y - 3]).line([x + 3, y - 9], [x - 3, y - 13], [x - 7, y - 10], [x - 5, y - 7], [x - 3, y - 9]);
    return p.thin().line([3, 88], [14, 82], [24, 80]).line([10, 97], [24, 90], [38, 88]).line([32, 98], [50, 94], [70, 95]).line([122, 84], [138, 80], [154, 83]).line([8, 40], [28, 37], [46, 39]).line([132, 62], [146, 60], [157, 62]).thin(false);
  },
  ripplelily: (p) => {
    const pad = (x: number, y: number, r: number, a: number) => { const at = (deg: number, k = 1): P => [x + Math.cos((deg * Math.PI) / 180) * r * k, y - Math.sin((deg * Math.PI) / 180) * r * 0.3 * k]; p.line(...Array.from({ length: 10 }, (_, i) => at(a + 14 + (i * 332) / 9))).edge(at(a + 14), at(a, 0.12), at(a - 14)).thin(); for (let i = 1; i < 8; i++) p.edge(at(a + i * 45, 0.3), at(a + i * 45, 0.86)); p.thin(false); };
    const open = (x: number, y: number, k: number) => { for (const [a, l, w] of [[176, 27, 7], [4, 27, 7], [156, 26, 8], [24, 26, 8], [132, 23, 8], [48, 23, 8], [108, 21, 8], [72, 21, 8]] as const) p.leaf(x, y, a, l * k, w * k); p.thin(); for (let i = -2; i < 3; i++) p.edge([x + i * 1.6 * k, y - 2 * k], [x + i * 2.6 * k, y - 8 * k]).dot(x + i * 2.6 * k, y - 9 * k, 0.7); p.thin(false); };
    pad(27, 63, 15, 215); pad(100, 80, 26, 330); pad(45, 84, 19, 190); pad(134, 55, 15, 20);
    open(72, 76, 1.12); open(118, 50, 0.62);
    // One of them is still asleep.
    p.loop([26, 62], [19, 53], [21, 42], [26, 34], [31, 42], [33, 53]).line([26, 62], [23, 52], [26, 36]).line([26, 62], [29.6, 52], [26, 36]).thin().line([20, 55], [22, 48], [24.4, 40]).line([32, 55], [30.4, 48], [28, 40]);
    return p.rings(66, 88, 30, 2).rings(140, 88, 7, 1).line([4, 26], [26, 23], [44, 25]).line([112, 22], [134, 20], [154, 23]).thin(false).grass(150, 34, 4, 12).grass(8, 32, 3, 9);
  },
  sevenpetals: (p) => {
    p.line([6, 97], [22, 66], [40, 32], [62, 12], [84, 10], [94, 22]).line([11, 98], [26, 68], [43, 36], [63, 16.4], [81, 14.6], [90, 24]).line([19, 72], [10, 64], [6, 54], [11, 49], [15, 54], [12, 58]);
    // No two of its petals are filled alike, for each has another colour.
    for (let i = 0; i < 7; i++) {
      const a = 102 + (i * 360) / 7, r = (a * Math.PI) / 180, c = Math.cos(r), s = -Math.sin(r), q = (u: number, v: number): P => [94 + (c * u - s * v), 56 + (s * u + c * v) * 0.94];
      p.line(q(6, -2), q(15, -8.4), q(27, -9), q(37, 0), q(27, 9), q(15, 8.4), q(6, 2)).thin();
      if (i === 0) p.line(q(10, 0), q(33, 0)).line(q(12, 3), q(28, 5)).line(q(12, -3), q(28, -5));
      else if (i === 1) for (let k = 0; k < 6; k++) p.line(q(12 + k * 3.6, -5), q(14 + k * 3.6, 0), q(12 + k * 3.6, 5));
      else if (i === 2) for (const [u, v] of [[13, 0], [18, 4], [18, -4], [23, 0], [28, 4], [28, -4], [32, 0]]) p.dot(...q(u, v), 0.9);
      else if (i === 3) p.line(q(12, 0), q(18, 4), q(24, -4), q(30, 3), q(34, 0));
      else if (i === 4) for (const k of [-4.6, -2.3, 0, 2.3, 4.6]) p.edge(q(14, k), q(29 - Math.abs(k), k * 1.2));
      else if (i === 5) for (const k of [0.42, 0.7]) p.loop(q(22 - 13 * k, 0), q(20, -8 * k), q(22 + 13 * k, 0), q(20, 8 * k));
      else for (let k = 0; k < 5; k++) p.edge(q(12 + k * 4.4, -5), q(17 + k * 4, 4));
      p.thin(false);
    }
    p.arc(94, 56, 5.4).dot(92.4, 54.6, 0.8).dot(95.8, 54.8, 0.8).dot(94, 58.2, 0.8);
    return p.thin().line([34, 92], [70, 95], [112, 93], [154, 95]).rings(134, 88, 9, 2).line([28, 84], [44, 82], [56, 84]).thin(false).dot(148, 20, 0.7).dot(142, 44, 0.5).dot(38, 60, 0.6).dot(118, 10, 0.5);
  },
  'at-deep': (p) => {
    p.line([8, 92], [12, 60], [26, 34], [50, 18], [80, 13], [110, 18], [134, 34], [148, 60], [152, 92]);
    for (const [x, y, l, k] of [[42, 23, 26, -5], [58, 16, 40, 4], [76, 13, 30, -3], [92, 14, 46, 5], [112, 19, 28, 6]]) { p.line([x - 2, y], [x - 2 + k * 0.4, y + l * 0.5], [x + k, y + l]).line([x + 2.4, y], [x + 2 + k * 0.5, y + l * 0.5], [x + k, y + l]); p.thin().line([x + k * 0.3, y + l * 0.42], [x + k * 0.3 - 5, y + l * 0.6], [x + k * 0.3 - 7, y + l * 0.82]).thin(false); }
    waterbell(p, 34, 66, 6, 91); waterbell(p, 50, 74, 4.4, 92, -2); waterbell(p, 118, 62, 7, 91, -3); waterbell(p, 134, 76, 4, 92, 1);
    p.thin();
    for (const r of [9, 18, 27]) p.arc(80, 72, r, r * 0.9, 20, 160);
    return p.line([4, 93], [44, 92], [82, 94], [120, 92], [156, 93]).grass(66, 93, 4).grass(98, 93, 3).thin(false).line([74, 80], [80, 76], [88, 80]).dot(80, 73, 2);
  },
  'at-blue': (p) => {
    p.at(74, 40, 0.42);
    p.line([14, 46], [34, 32], [60, 28], [90, 34], [118, 44], [142, 50]).line([14, 46], [28, 62], [52, 67], [84, 61], [116, 55], [142, 50]).line([142, 50], [154, 40], [151, 51], [155, 62], [142, 50]).line([52, 63], [48, 78], [38, 90], [58, 76], [64, 65]);
    p.at().thin();
    for (const [a, b, l] of [[30, 16, 60], [48, 38, 74], [70, 66, 34], [94, 98, 30], [116, 128, 66], [134, 150, 56]]) p.edge([a, 8], [b, 8 + l]);
    p.line([4, 7], [40, 9], [80, 6], [120, 9], [156, 7]).line([4, 91], [30, 88], [66, 92], [104, 90], [156, 93]);
    p.thin(false).line([22, 74], [27, 71], [34, 74], [40, 78]).dot(20, 72, 1.7).line([27, 72], [24, 78]);
    for (const [x, y] of [[46, 66], [50, 60], [49, 54]]) p.arc(x, y, 1.1);
    return p.grass(12, 91, 4, 12).grass(144, 92, 4, 14).grass(120, 91, 3, 9);
  },
  whale,
  drifter: (p) => {
    p.line([46, 42], [48, 27], [60, 14], [78, 9], [96, 14], [108, 27], [110, 42]).line([46, 42], [53, 47], [60, 43], [67, 48], [74, 44], [81, 48], [88, 44], [95, 48], [102, 43], [110, 42]);
    p.line([70, 45], [66, 56], [71, 66], [66, 78], [68, 86]).line([76, 47], [79, 58], [74, 68], [78, 80]).line([85, 46], [82, 58], [88, 70], [84, 84]);
    p.thin();
    for (const [x, k, y] of [[50, 44, 90], [56, 52, 96], [62, 58, 90], [94, 96, 95], [101, 106, 89], [107, 112, 94]]) p.line([x, 45], [x + (k - x) * 0.2 + 2, 60], [x + (k - x) * 0.7 - 2, 76], [k, y]);
    p.line([78, 10], [66, 22], [60, 41]).line([78, 10], [76, 24], [75, 42]).line([78, 10], [92, 22], [97, 42]).arc(78, 20, 9, 5);
    p.at(112, 52, 0.24).thin(false).line([46, 42], [48, 27], [60, 14], [78, 9], [96, 14], [108, 27], [110, 42], [78, 48], [46, 42]).line([66, 48], [62, 70], [66, 92]).line([90, 48], [94, 70], [88, 92]);
    return p.at();
  },
  glint: (p) => {
    for (const [x, y, s, up] of [[42, 30, 1.25, 0.1], [84, 22, 0.9, 0.05], [118, 34, 1.05, -0.1], [66, 50, 1.5, 0.02], [108, 58, 1.3, -0.06], [36, 66, 1, -0.12], [74, 78, 1.1, -0.15], [134, 76, 0.8, -0.2], [24, 46, 0.7, 0]]) glint(p, x, y, s, up);
    return p.thin().line([12, 90], [60, 88], [110, 91], [150, 89]).grass(20, 90, 4, 12).grass(144, 89, 4, 14).grass(96, 90, 3, 8);
  },
  waterbell: (p) => {
    waterbell(p, 62, 36, 19, 92, 5); waterbell(p, 106, 56, 10, 92, -4); waterbell(p, 128, 70, 6, 92, 2); waterbell(p, 28, 66, 7.5, 92, 3);
    p.thin().line([8, 93], [60, 92], [110, 94], [152, 92]).grass(44, 92, 4, 9).grass(86, 93, 3, 7).grass(142, 92, 4, 10);
    for (const [r, a] of [[30, 28], [37, 22]]) p.arc(62, 34, r, r, 90 - a, 90 + a).arc(62, 34, r, r, -a * 0.6, a * 0.6).arc(62, 34, r, r, 180 - a * 0.6, 180 + a * 0.6);
    return p.thin(false);
  },
  anemone: (p) => {
    p.line([64, 90], [66, 74], [62, 60], [72, 55]).line([98, 90], [95, 74], [99, 60], [89, 55]).arc(80.5, 56, 18, 4.6);
    for (const [a, l, k] of [[12, 40, 6], [30, 46, 5], [48, 48, 3], [66, 50, 2], [84, 47, 0], [100, 50, -2], [118, 47, -3], [136, 46, -4], [152, 44, -6], [168, 38, -7]]) {
      const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180), x = 80.5 + c * 14, y = 55 - s * 3;
      p.line([x - 1.7, y], [x + c * l * 0.5 - 1.3, y - s * l * 0.62 + k * 0.2], [x + c * l, y - s * l * 0.86 + 3]).line([x + 1.7, y], [x + c * l * 0.5 + 1.3, y - s * l * 0.58 + k * 0.2], [x + c * l, y - s * l * 0.86 + 3]);
    }
    p.thin().line([71, 86], [72, 72], [70, 62]).line([80, 88], [80, 74], [81, 62]).line([90, 86], [89, 72], [91, 62]);
    return p.line([20, 91], [64, 92], [100, 92], [144, 90]).grass(34, 91, 3).grass(128, 91, 4).dot(48, 88, 1.4).dot(112, 89, 1).thin(false);
  },
  shelf: (p) => {
    p.line([22, 6], [28, 24], [22, 44], [30, 64], [24, 94]);
    for (const [y, r, d] of [[76, 58, 15], [54, 46, 12], [35, 36, 9.5], [19, 25, 7]]) {
      p.line([26, y], [26 + r * 0.4, y - d * 0.5], [26 + r * 0.8, y - d * 0.2], [26 + r, y + d * 0.35], [26 + r * 0.86, y + d * 0.8], [26 + r * 0.5, y + d * 0.95], [26, y + d * 0.55]);
      p.line([26 + r, y + d * 0.35], [26 + r * 0.98, y + d * 0.6], [26 + r * 0.84, y + d * 1.05], [26 + r * 0.5, y + d * 1.2], [26, y + d * 0.8]).thin();
      for (const k of [0.35, 0.65]) p.line([26, y + d * 0.1 * k], [26 + r * k, y - d * 0.16 * k], [26 + r * k * 1.05, y + d * 0.5], [26 + r * k * 0.6, y + d * 0.72], [26, y + d * 0.42]);
      p.thin(false);
    }
    glint(p, 126, 30, 0.8); glint(p, 138, 42, 0.6);
    return p.thin().line([10, 10], [14, 40], [10, 70], [14, 92]).line([90, 94], [120, 92], [152, 94]).grass(112, 93, 4, 16).grass(140, 93, 3, 11).thin(false);
  },
  weed: (p) => {
    for (const [x, top, w, lean] of [[26, 34, 3.4, 9], [44, 12, 4.4, 12], [62, 26, 3.8, 9], [80, 8, 4.6, 14], [100, 22, 4, 10], [118, 40, 3.2, 8], [134, 58, 2.6, 6]]) ribbon(p, x, 92, top, w, lean);
    glint(p, 126, 24, 0.8); glint(p, 22, 20, 0.7);
    return p.thin().line([6, 93], [50, 92], [104, 94], [154, 92]).grass(14, 93, 3).grass(146, 92, 4).thin(false);
  },

  // Crown
  'at-crown': (p) => {
    // The canyon from above, over the rim of the landing.
    p.line([4, 34], [18, 31], [27, 37], [36, 36], [44, 45], [58, 47]).line([156, 26], [140, 28], [132, 36], [121, 38], [114, 47], [100, 49]).thin().line([6, 42], [22, 41], [32, 46]).line([154, 36], [142, 38], [130, 45]).line([10, 50], [26, 50]).line([152, 45], [138, 48]).thin(false);
    p.at(0, 0); rock(p, 110, 16, 11); crown(p, 112, 9, 8); rock(p, 88, 27, 6); planet(p, 62, 16, 7);
    p.thin().line([60, 50], [70, 53], [66, 58], [78, 62], [74, 68], [86, 73]).line([66, 50], [77, 53], [73, 58], [86, 62], [83, 68], [96, 73]);
    for (const [x, y, w] of [[42, 57, 7], [54, 64, 8], [112, 58, 8], [124, 54, 6], [104, 66, 7]]) p.line([x - w, y], [x - w * 0.5, y - w * 0.5], [x + w * 0.4, y - w * 0.52], [x + w, y], [x, y + w * 0.16], [x - w, y]).line([x, y + 1], [x, y + w * 0.7]);
    p.thin(false); parasol(p, 26, 22, 24, [33, 84]);
    for (const [x, y, w, a] of [[30, 99, 26, 100], [62, 101, 28, 92], [96, 102, 29, 86], [130, 100, 27, 78]]) p.fan(x, y, a, w, 104, 6);
    return p.line([4, 96], [14, 91], [22, 90]).line([140, 88], [150, 90], [157, 95]);
  },
  step: (p) => {
    // The trunk, and the leaves that wind around it.
    p.line([92, 4], [90, 26], [92, 50], [88, 74], [78, 94]).line([116, 4], [117, 26], [115, 50], [120, 74], [134, 95]).thin().line([98, 6], [97, 30], [99, 54], [96, 80]).line([106, 6], [106, 40], [107, 88]).line([111, 8], [111, 34], [110, 60], [114, 84]).thin(false);
    tread(p, 92, 33, 25, -1, 0.05); tread(p, 91, 45, 32, -1, 0.05); tread(p, 91, 58, 39, -1, 0.05); tread(p, 88, 73, 46, -1, 0.04); tread(p, 80, 89, 54, -1, 0.03);
    tread(p, 116, 25, 20, 1, 0.02); tread(p, 116, 15, 17, 1, 0.02);
    return p.thin().arc(56, 58, 7, 2, 0, 360).arc(56, 58, 13, 3.8, 190, 350).thin(false).grass(14, 97, 4, 10).grass(146, 96, 4, 12).line([4, 97], [40, 98], [80, 96]).line([134, 95], [156, 97]);
  },
  parasol: (p) => {
    parasol(p, 84, 32, 46, [74, 93]); parasol(p, 138, 58, 17, [135, 94]);
    // Its stalk ends in a small knot, and pulls.
    p.line([71, 90], [68, 93], [72, 96], [78, 95], [77, 90]).thin().line([74, 80], [70, 76], [66, 77]).line([78, 72], [83, 68], [87, 70]);
    for (const [x, y, a] of [[22, 40, 30], [34, 60, 50], [118, 82, 20], [16, 70, 40], [100, 66, 60]]) p.leaf(x, y, a, 7, 2.6, false);
    p.line([10, 20], [20, 17], [30, 19]).line([6, 28], [14, 26], [22, 27]).thin(false);
    for (const [x, w, a] of [[34, 25, 96], [66, 21, 90], [108, 24, 88], [142, 22, 80]]) p.fan(x, 103, a, w * 0.62, 118, 5);
    return p.line([6, 97], [16, 94], [22, 95]);
  },
  sailkin: (p) => {
    // One sails, seen from above and a little from behind. The other one still sits on its leaf.
    const c = Math.cos(-0.36), s = Math.sin(-0.36), q = (u: number, v: number): P => [57 + (u * c - v * s) * 92, 43 + (u * s + v * c) * 76], l = (...points: P[]) => p.line(...points.map(([u, v]) => q(u, v)));
    l([0.05, -0.16], [0.2, -0.17], [0.47, -0.25]); l([-0.05, -0.16], [-0.2, -0.17], [-0.47, -0.25]);
    l([0.47, -0.25], [0.44, -0.12], [0.385, 0.03], [0.375, 0.16], [0.35, 0.3]); l([-0.47, -0.25], [-0.44, -0.12], [-0.385, 0.03], [-0.375, 0.16], [-0.35, 0.3]);
    // Its paws.
    l([0.44, -0.27], [0.5, -0.29], [0.5, -0.23], [0.45, -0.22]); l([-0.44, -0.27], [-0.5, -0.29], [-0.5, -0.23], [-0.45, -0.22]); l([0.33, 0.28], [0.36, 0.35], [0.39, 0.3]); l([-0.33, 0.28], [-0.36, 0.35], [-0.39, 0.3]);
    l([0.35, 0.3], [0.18, 0.21], [0.04, 0.2]); l([-0.35, 0.3], [-0.18, 0.21], [-0.04, 0.2]);
    l([-0.05, -0.16], [-0.055, 0.02], [-0.04, 0.2]); l([0.05, -0.16], [0.055, 0.02], [0.04, 0.2]);
    l([-0.05, -0.17], [-0.085, -0.24], [-0.06, -0.33], [0, -0.37], [0.06, -0.33], [0.085, -0.24], [0.05, -0.17]);
    l([-0.064, -0.325], [-0.12, -0.39], [-0.14, -0.49], [-0.065, -0.43], [-0.018, -0.366]); l([0.064, -0.325], [0.12, -0.39], [0.14, -0.49], [0.065, -0.43], [0.018, -0.366]);
    p.dot(...q(0.05, -0.31), 1.5).dot(...q(-0.05, -0.31), 1.5);
    l([0, 0.2], [0.02, 0.32], [-0.01, 0.42]); l([-0.01, 0.42], [-0.09, 0.52], [-0.07, 0.64], [0.02, 0.72], [0.09, 0.62], [0.08, 0.5], [-0.01, 0.42]);
    p.thin(); l([-0.01, 0.44], [0.01, 0.56], [0.02, 0.68]);
    for (const k of [-0.12, -0.04, 0.05, 0.13]) { l([0.06, k], [0.22, k * 1.25 - 0.01], [0.41 - Math.abs(k - 0.02) * 0.1, k * 1.7 - 0.02]); l([-0.06, k], [-0.22, k * 1.25 - 0.01], [-0.41 + Math.abs(k - 0.02) * 0.1, k * 1.7 - 0.02]); }
    p.thin(false).fan(131, 101, 90, 41, 82, 6);
    p.line([121, 61], [119, 55], [122, 49], [128, 47], [134, 50], [136, 56], [134, 61]).line([122, 50], [117, 42], [118, 34], [123, 40], [126, 47.4]).line([131, 47.6], [134, 39], [140, 34], [139, 43], [134.6, 50.4]).dot(124.6, 53.6, 1.6).dot(131.6, 54, 1.6).line([127, 56.6], [128, 57.6], [129.2, 56.8]).edge([122, 60], [124, 63], [126, 60.4], [128, 63.4], [130, 60.6], [132, 63], [134, 60]);
    return p.thin().line([8, 74], [20, 70], [34, 71]).line([14, 82], [24, 79], [36, 80]).line([84, 12], [96, 9], [108, 11]).thin(false);
  },
  noddling: (p) => {
    p.line([4, 66], [40, 70], [84, 71], [126, 68], [156, 62]).line([4, 72], [40, 76], [84, 77], [126, 74], [156, 68]).thin().line([14, 69.6], [34, 72.6]).line([62, 74], [80, 74.4]).line([112, 72], [132, 69.6]).thin(false);
    noddling(p, 27, 69, 1.24, 0.2); noddling(p, 55, 71.4, 1.12, 0.26); noddling(p, 84, 71.6, 1.42, -0.04, true); noddling(p, 113, 70, 1.14, -0.24); noddling(p, 138, 67, 1.02, -0.3);
    p.line([10, 72], [16, 84], [14, 99]).line([4, 72.4], [9, 84], [7, 98]);
    p.fan(150, 88, 150, 12, 120, 4).fan(32, 14, 280, 13, 120, 4).fan(12, 22, 320, 12, 110, 4).fan(146, 18, 230, 12, 110, 4);
    return p.thin().line([96, 30], [101, 26], [106, 29]).line([98, 23], [104, 18], [111, 22]).line([4, 12], [18, 16], [32, 14]).line([156, 8], [150, 14], [146, 18]).thin(false);
  },
  'rock-harp': (p) => {
    // One bough arches over, a second one runs up to it, and strings hang between them.
    p.line([28, 94], [24, 70], [30, 42], [48, 20], [74, 11], [98, 16], [116, 36], [122, 62], [122, 94]).line([37, 94], [32, 70], [38, 45], [53, 27], [75, 18], [94, 23], [108, 40], [113, 64], [111, 94]);
    p.line([33, 52], [50, 66], [78, 80], [112, 88]).line([35, 46], [54, 61], [80, 74], [112, 82]);
    p.thin();
    const top = (x: number) => 18 + ((x - 75) / 34) ** 2 * 21, foot = (x: number) => 51 + (x - 42) * 0.62 - ((x - 42) / 66) ** 2 * 9;
    for (let i = 0; i < 11; i++) { const x = 44 + i * 5.9; p.edge([x, top(x) + 1], [x + 0.6, foot(x) - 1]); }
    p.line([31, 80], [28, 64], [34, 46]).line([117, 84], [118, 60], [111, 36]).thin(false);
    for (const [x, y, a] of [[40, 28, 140], [56, 16, 110], [70, 11, 70], [88, 13, 60], [106, 24, 40], [118, 44, 20], [25, 60, 170], [92, 23, 280], [60, 24, 260]]) p.leaf(x, y, a, 9, 3.6);
    for (const [x, y] of [[50, 33], [84, 26], [102, 40]]) p.dot(x, y, 1.1);
    return p.line([8, 95], [30, 94], [76, 97], [118, 94], [152, 96]).grass(14, 95, 4, 9).grass(134, 95, 4, 10).grass(70, 97, 3, 6).line([28, 94], [20, 96], [13, 99]).line([122, 94], [130, 97], [139, 98]);
  },
  'rock-nest': (p) => {
    p.arc(80, 58, 46, 12).line([34, 58], [38, 74], [52, 87], [80, 92], [108, 87], [122, 74], [126, 58]).thin();
    for (let i = 0; i < 26; i++) { const a = 188 + i * 6.6, b = a + 26 + ((i * 7) % 13), k = 0.2 + 0.8 * ((i * 0.618) % 1), y = 58 + k * 6, q = (d: number, m: number): P => [80 + Math.cos((d * Math.PI) / 180) * (46 - k * 5 * m), y - Math.sin((d * Math.PI) / 180) * (12 + 21 * k * m)]; if (b < 356) p.line(q(a, 0.8), q((a + b) / 2, 1.05), q(b, 0.9)); }
    for (const [x, y, u, v] of [[36, 54, 24, 47], [120, 53, 137, 46], [60, 48, 52, 41], [104, 49, 113, 42], [44, 82, 33, 88], [116, 80, 128, 86]]) p.edge([x, y], [u, v]);
    p.thin(false);
    // Three of them look over the edge.
    for (const [x, y, k] of [[58, 50, 1], [81, 46, 1.16], [103, 51, 0.94]]) {
      const l = (...q: P[]) => p.line(...q.map(([u, v]): P => [x + u * k, y + v * k]));
      l([-8, 8], [-8.6, 0], [-5.6, -6], [0, -8], [5.6, -6], [8.6, 0], [8, 8]); l([-5, -6.4], [-10, -13], [-9, -21], [-4, -16], [-1.6, -8]); l([5, -6.4], [10, -13], [9, -21], [4, -16], [1.6, -8]);
      p.dot(x - 3.8 * k, y - 0.6 * k, 1.5 * k).dot(x + 3.8 * k, y - 0.6 * k, 1.5 * k); l([-1.2, 2.6], [0, 3.6], [1.2, 2.6]); l([-7, 8.4], [-5, 11], [-3, 8.8]); l([3, 8.8], [5, 11], [7, 8.4]);
    }
    p.thin().line([10, 26], [22, 20], [36, 24]).line([122, 16], [136, 11], [150, 15]).thin(false);
    return p.line([6, 94], [40, 95], [80, 97], [120, 95], [154, 93]).grass(18, 94, 4, 10).grass(142, 94, 4, 11);
  },
  'rock-pool': (p) => {
    p.arc(80, 54, 58, 22).thin().arc(80, 56, 54, 19, 190, 350).thin(false);
    // Some of the stars have joined hands.
    const s: P[] = [[44, 54], [56, 46], [70, 51], [86, 43], [102, 49], [112, 58], [92, 62], [70, 51]];
    p.thin().edge(...s).edge([86, 43], [92, 62]).thin(false);
    for (const [x, y] of s) p.dot(x, y, 1.6);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, k = Math.sqrt((i + 0.5) / 26) * 0.9; p.dot(80 + Math.cos(a) * 54 * k, 55 + Math.sin(a) * 18 * k, i % 3 ? 0.4 : 0.7); }
    p.thin().rings(62, 64, 7, 2).thin(false);
    for (let i = 0; i < 20; i++) { const a = ((196 + i * 7.8) * Math.PI) / 180; p.grass(80 + Math.cos(a) * 62, 55 - Math.sin(a) * 25, 3, 5 + (i % 3) * 2); }
    p.line([20, 60], [12, 74], [4, 88]).line([140, 60], [149, 74], [156, 88]).thin().line([26, 74], [40, 82], [62, 87]).line([136, 73], [122, 82], [100, 87]).thin(false);
    for (const [x, y, h] of [[24, 48, 14], [36, 38, 12], [128, 39, 13], [138, 50, 15]]) p.line([x, y], [x + 1, y - h * 0.6], [x + 3, y - h]).dot(x + 3, y - h - 1.8, 1.7);
    planet(p, 82, 15, 7);
    return p.thin().dot(24, 14, 0.5).dot(48, 9, 0.6).dot(120, 12, 0.5).dot(142, 20, 0.6).thin(false);
  },
  'rock-lily': (p) => {
    for (const [x, y, k, f] of [[78, 30, 1.25, 80], [34, 46, 0.9, 52], [126, 42, 0.95, 106], [108, 16, 0.6, 96], [52, 16, 0.5, 66]] as const) {
      // Petals around a glow, and threads that don't quite hold them.
      for (const [a, l, w] of [[172, 24, 7], [8, 24, 7], [150, 22, 8], [30, 22, 8], [122, 19, 8], [58, 19, 8], [90, 17, 8]] as const) p.leaf(x, y, a, l * k, w * k, l > 20);
      p.thin().line([x, y], [x + 1, y + 14 * k], [(x + f) / 2, (y + 84) / 2 + 8], [f, 84]);
      for (const d of [-8, -3, 5, 9]) p.line([x + d * 0.4 * k, y + 1], [x + d * 0.7 * k, y + 12 * k], [x + d * 0.6 * k - 1, y + (20 + d) * k]);
      p.thin(false);
    }
    for (const [x, a, r] of [[46, 168, 24], [62, 140, 20], [80, 160, 22], [84, 28, 22], [100, 40, 20], [114, 12, 24], [72, 96, 17]]) p.fan(x, 92, a, r, 84, 4);
    return p.thin().line([10, 94], [50, 96], [110, 96], [150, 93]).thin(false).grass(18, 94, 3, 8).grass(142, 94, 3, 8).dot(20, 24, 0.7).dot(144, 22, 0.7).dot(92, 6, 0.6).dot(14, 60, 0.5).dot(148, 66, 0.6);
  },
  'rock-sleepers': (p) => {
    p.line([72, 94], [75, 78], [72, 62], [76, 48]).line([86, 94], [83, 78], [82, 62], [83, 49]);
    for (const [ax, ay, bx, by, cx, cy] of [[76, 50, 62, 38, 48, 34], [73, 62, 56, 54, 38, 54], [83, 50, 98, 36, 112, 32], [82, 62, 104, 54, 122, 52], [79, 48, 80, 32, 78, 20], [78, 38, 68, 26, 62, 18], [80, 36, 92, 24, 100, 16]]) p.line([ax, ay], [bx, by], [cx, cy]);
    p.thin();
    for (const [ax, ay, cx, cy] of [[62, 38, 54, 26], [52, 53, 44, 44], [100, 35, 108, 22], [106, 54, 116, 62], [58, 55, 48, 64], [80, 32, 86, 22]]) p.line([ax, ay], [(ax + cx) / 2 + 1, (ay + cy) / 2 + 1], [cx, cy]);
    p.thin(false);
    // Some still sleep below their twigs, the others are on their way.
    for (const [x, y] of [[40, 55], [47, 54], [118, 53], [111, 54], [106, 34], [54, 36]]) p.leaf(x, y, 262, 12, 4.2).leaf(x, y, 282, 10, 3.6);
    for (const [x, y, k] of [[28, 26, 0.2], [44, 12, 0.24], [20, 44, 0.17], [82, 8, 0.2], [118, 12, 0.24], [136, 30, 0.22], [142, 52, 0.17], [60, 6, 0.15]]) moth3(p, x, y, k);
    p.line([72, 94], [62, 95], [54, 99]).line([86, 94], [97, 95], [105, 99]).line([79, 88], [80, 95], [78, 99]);
    return p.thin().line([10, 28], [16, 14], [32, 5]).line([150, 40], [148, 22], [134, 8]).line([8, 95], [50, 96]).line([108, 96], [152, 94]).thin(false).grass(22, 95, 4, 9).grass(136, 95, 4, 9);
  },
  'rock-seat': (p) => {
    // The seat, a little from the side, and the clouds below it.
    p.line([20, 80], [24, 62], [28, 42], [40, 31], [54, 34], [60, 46], [60, 57], [72, 60], [86, 59], [96, 64], [100, 76], [98, 86]).line([60, 57], [52, 61], [46, 68]).line([28, 46], [38, 40], [48, 42], [54, 52]).thin();
    for (const [x, y] of [[34, 56], [44, 52], [40, 66], [56, 70], [70, 68], [84, 67], [90, 76], [30, 72], [66, 78], [50, 80]]) p.grass(x, y, 3, 4);
    p.thin(false).grass(34, 34, 4, 9).grass(48, 32, 4, 8).grass(60, 57, 3, 5).grass(88, 59, 3, 6);
    for (const [x, y, h] of [[26, 44, 12], [40, 30, 13], [56, 35, 11]]) p.line([x, y], [x + 1, y - h * 0.6], [x + 3, y - h]).dot(x + 3, y - h - 1.8, 1.6);
    // Clouds.
    const cloud = (x: number, y: number, k: number) => p.line([x - 24 * k, y], [x - 20 * k, y - 6 * k], [x - 12 * k, y - 6 * k], [x - 7 * k, y - 12 * k], [x + 3 * k, y - 12 * k], [x + 8 * k, y - 6 * k], [x + 17 * k, y - 7 * k], [x + 24 * k, y]);
    cloud(128, 76, 1); cloud(114, 92, 1.15); cloud(146, 92, 0.7); cloud(66, 98, 1); cloud(22, 98, 0.9);
    p.thin(); cloud(120, 62, 0.5); cloud(148, 60, 0.5); p.line([98, 70], [112, 69]).thin(false);
    p.at(0, 0); rock(p, 124, 34, 9); crown(p, 125, 28, 7); planet(p, 92, 18, 8);
    return p.thin().line([136, 50], [146, 40], [152, 42], [158, 38]).line([66, 50], [80, 44], [96, 48]).thin(false);
  },
  'rock-cups': (p) => {
    p.line([78, 94], [80, 70], [77, 44], [80, 20], [83, 7]).line([84, 94], [85, 70], [81.6, 44], [83.6, 20], [84.4, 7]);
    const cups: [number, number, number][] = [[64, 17, 8], [98, 25, 8.6], [60, 36, 9.2], [103, 46, 9.8], [56, 58, 10.4], [107, 69, 11]];
    for (const [x, y, r] of cups) {
      p.arc(x, y, r, r * 0.26).line([x - r, y], [x - r * 0.72, y + r * 0.62], [x - r * 0.1, y + r * 0.86], [x + r * 0.5, y + r * 0.72], [x + r, y]).line([x + (x < 80 ? r * 0.7 : -r * 0.7), y + r * 0.6], [(x + 81) / 2, y + r * 0.9], [81, y + r * 0.4]).thin().arc(x, y + 0.7, r * 0.72, r * 0.15);
      for (const k of [-0.5, 0, 0.5]) p.line([x + k * r, y + r * 0.3], [x + k * r * 0.7, y + r * 0.72]);
      p.thin(false);
    }
    p.thin();
    for (let i = 0; i + 1 < cups.length; i++) { const [x, y, r] = cups[i], [u, v] = cups[i + 1], s = u > x ? 1 : -1; if (i < 3) p.line([x + s * r, y + 0.6], [x + s * (r + 7), y + 2], [u - s * 3, (y + v) / 2 + 2], [u - s * 2, v]).line([x + s * r, y - 0.6], [x + s * (r + 8), y + 0.4], [u - s * 1, (y + v) / 2], [u, v]); }
    p.thin(false).arc(62, 88, 18, 4.4).thin().rings(62, 88, 8, 1).line([97, 73], [84, 80], [70, 88]).thin(false);
    for (const [x, a] of [[80, 150], [82, 95], [85, 40]]) p.leaf(x, 9, a, 14, 5);
    for (const [x, y] of [[90, 40], [72, 52], [94, 60], [70, 74]]) p.dot(x, y, 0.9);
    return p.line([78, 94], [70, 96], [60, 99]).line([84, 94], [93, 96], [102, 99]).thin().line([8, 94], [40, 95]).line([106, 96], [152, 94]).thin(false).grass(18, 94, 4, 10).grass(134, 95, 4, 11).grass(42, 90, 3, 7);
  },
  'rock-vent': (p) => {
    p.line([10, 92], [28, 84], [44, 70], [54, 58]).line([150, 92], [132, 84], [116, 70], [106, 58]);
    // Lips in folds.
    p.arc(80, 54, 27, 8.6).arc(80, 55, 17, 4.6);
    for (let i = 0; i < 9; i++) { const a = ((192 + i * 21) * Math.PI) / 180, x = 80 + Math.cos(a) * 27, y = 54 - Math.sin(a) * 8.6; p.line([80 + Math.cos(a) * 17.5, 55 - Math.sin(a) * 5], [x, y], [80 + Math.cos(a) * 30, y + 6]); }
    p.thin().line([50, 76], [58, 68], [56, 82], [64, 90]).line([82, 68], [78, 77], [86, 84], [82, 94]).line([110, 76], [103, 72], [106, 84], [98, 92]).line([34, 88], [42, 82], [48, 90]).line([122, 90], [116, 82], [126, 80]);
    for (const [x, k] of [[68, -1], [80, 0.4], [92, 1]]) p.line([x, 50], [x + k * 5 - 3, 40], [x + k * 9 + 3, 30], [x + k * 13 - 2, 19]);
    p.thin(false);
    // Somebody is carried up.
    parasol(p, 80, 12, 21, [80, 33]);
    for (const [x, y] of [[58, 38], [66, 26], [98, 34], [104, 20], [54, 18], [90, 43], [70, 44]]) p.dot(x, y, 0.8);
    for (const [x, y] of [[24, 87], [38, 77], [122, 76], [138, 87], [66, 72], [96, 74]]) p.grass(x, y, 3, 6);
    return p.line([4, 95], [40, 96], [80, 98], [120, 96], [156, 95]).grass(12, 95, 4, 9).grass(148, 95, 4, 9);
  },
  'at-rock': (p) => {
    rock(p, 52, 50, 32); rock(p, 128, 26, 13); rock(p, 142, 66, 8);
    p.line([46, 49], [47, 38], [43, 27]).line([50, 49], [50.6, 39], [57, 29]); crown(p, 45, 25, 14); crown(p, 62, 28, 9); crown(p, 130, 17, 9);
    p.thin().line([129, 25], [129, 20]).thin(false).grass(30, 49, 4, 6).grass(68, 48, 4, 5).grass(76, 49, 3, 6);
    // Somebody comes sailing.
    parasol(p, 98, 48, 9, [97, 62]);
    p.arc(97.6, 63.4, 1.5).line([97.4, 65], [96.6, 70], [94.4, 74]).line([96.6, 70], [98, 75]).line([97.2, 66.4], [98.6, 63], [97.4, 59.6]);
    p.thin().line([84, 40], [78, 41], [74, 44]).line([112, 52], [120, 53], [127, 50]).line([4, 84], [18, 80], [30, 83]).line([96, 90], [112, 86], [132, 89], [156, 85]).line([104, 96], [126, 93], [148, 95]).line([6, 14], [16, 11], [25, 13]);
    return p.thin(false);
  },

  // Sky
  planet: (p) => planet(p, 80, 48, 25).thin().line([57, 40], [70, 45], [86, 46], [102, 42]).line([56, 50], [66, 53]).dot(20, 20).dot(36, 78, 0.5).dot(136, 24, 0.5).dot(146, 74).dot(118, 88, 0.5).dot(58, 10, 0.5),
  rain: (p) => {
    p.line([18, 38], [22, 28], [34, 27], [42, 16], [60, 14], [72, 22], [84, 18], [98, 22], [102, 32], [116, 32], [120, 40]).line([18, 38], [50, 42], [90, 41], [120, 40]).thin();
    for (const [x, y, l] of [[30, 48, 12], [44, 54, 16], [58, 47, 10], [72, 56, 18], [88, 48, 13], [102, 54, 16], [36, 72, 10], [64, 78, 9], [94, 76, 12], [114, 48, 9]]) p.edge([x, y], [x - l * 0.28, y + l]);
    p.thin(false).line([150, 96], [140, 84], [128, 76]).fan(128, 76, 155, 22, 120, 5);
    return p.loop([108, 88], [105.6, 92], [108, 95], [110.4, 92]).thin().rings(48, 92, 10, 2);
  },
  rainbow: (p) => {
    for (const r of [62, 57, 52]) p.arc(80, 88, r, r * 1.02, 8, 172);
    p.thin();
    for (const r of [59.5, 54.5]) p.arc(80, 88, r, r * 1.02, 10, 170);
    p.arc(80, 88, 74, 75, 38, 142).thin(false);
    p.line([2, 84], [12, 66], [24, 60], [34, 62], [38, 74], [52, 78], [70, 80]).line([98, 82], [116, 78], [124, 60], [138, 54], [150, 57], [158, 70]);
    p.line([146, 57], [145, 70], [146, 86]).line([152, 59], [153, 70], [152, 86]).thin().line([149, 60], [149, 84]).rings(146, 91, 8, 2);
    return p.line([6, 95], [50, 93], [98, 95]).grass(20, 94, 3, 7).grass(66, 94, 4, 9).loop([84, 90], [81.6, 94], [84, 97], [86.4, 94]).thin(false);
  },
  mist: (p) => {
    // Crowns and a floating rock look out of it.
    p.line([22, 30], [20, 22], [32, 17], [46, 16], [58, 21], [57, 30], [48, 43], [41, 52], [34, 44], [22, 30]).thin().line([24, 31], [36, 34], [48, 32], [57, 29]).line([33, 38], [38, 46]).grass(34, 17, 4, 6).grass(48, 17, 3, 5).thin(false);
    crown(p, 112, 40, 26).line([110, 44], [109, 54], [110, 63]).line([115, 44], [116, 54], [116, 62]);
    crown(p, 74, 58, 13).line([73, 60], [72.6, 64], [73, 68]).line([76, 60], [76.4, 64], [76, 68]);
    p.line([4, 68], [20, 63], [38, 67], [52, 70]).line([80, 69], [98, 65], [118, 67], [136, 63], [156, 67]);
    p.line([10, 78], [34, 74], [58, 78], [84, 75]).line([96, 78], [122, 74], [152, 78]).thin();
    p.line([2, 73], [22, 70], [44, 73]).line([62, 72], [90, 71], [112, 73]).line([26, 85], [52, 82], [78, 85], [104, 82], [130, 85]).line([48, 92], [76, 90], [102, 92]);
    return p.thin(false);
  },
  wind: (p) => {
    for (const [x, h, w] of [[8, 34, 1], [20, 44, 1.1], [31, 38, 1], [44, 48, 1.2], [57, 40, 1], [70, 50, 1.2], [84, 41, 1], [97, 47, 1.1], [111, 38, 1]]) p.line([x, 94], [x + 8 * w, 94 - h * 0.55], [x + 25 * w, 94 - h * 0.9], [x + 44 * w, 94 - h]);
    p.thin();
    for (const [x, h] of [[14, 30], [26, 36], [38, 31], [51, 37], [64, 33], [77, 38], [91, 33], [104, 34]]) p.line([x, 94], [x + 7, 94 - h * 0.55], [x + 22, 94 - h * 0.92]);
    // Seeds with their tufts, and the way that the wind takes.
    for (const [x, y, s] of [[36, 26, 1], [78, 16, 1.2], [112, 30, 0.9], [138, 14, 1]]) { p.thin(false).loop([x, y], [x + 2 * s, y + 1.6 * s], [x + 5 * s, y + 1 * s], [x + 2.4 * s, y - 1.2 * s]).thin(); for (const a of [150, 170, 190, 212, 232]) p.edge([x, y], [x + Math.cos(a * 0.01745) * 10 * s, y - Math.sin(a * 0.01745) * 10 * s]); }
    return p.line([6, 14], [26, 10], [48, 12], [62, 8]).line([88, 30], [104, 20], [124, 22]).line([44, 38], [66, 32], [92, 36]).line([4, 95], [80, 96], [156, 94]).thin(false);
  },
  storm: (p) => {
    p.line([14, 66], [10, 54], [20, 45], [22, 34], [36, 28], [44, 18], [60, 14], [72, 20], [84, 14], [100, 18], [106, 28], [120, 30], [128, 40], [142, 44], [146, 56], [142, 66]);
    p.line([36, 50], [40, 40], [52, 38], [60, 44]).line([92, 34], [102, 36], [106, 46]).thin();
    p.line([24, 56], [32, 50], [42, 54]).line([112, 54], [122, 50], [132, 55]).line([64, 26], [74, 28], [80, 24]);
    // Light swells inside.
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, r = i % 2 ? 12 : 9, l = i % 2 ? 6 : 10; p.edge([79 + Math.cos(a) * r, 48 - Math.sin(a) * r * 0.8], [79 + Math.cos(a) * (r + l), 48 - Math.sin(a) * (r + l) * 0.8]); }
    p.thin(false).line([2, 80], [14, 70], [32, 68], [40, 78], [62, 82], [84, 80], [104, 83], [114, 71], [138, 68], [158, 78]);
    return p.thin().line([8, 90], [40, 88], [78, 91], [116, 88], [152, 90]).dot(16, 16).dot(132, 14, 0.5).dot(150, 26).dot(30, 8, 0.5).thin(false);
  },
  eclipse: (p) => {
    p.arc(80, 50, 24).arc(80, 50, 27, 27, -30, 210).thin();
    for (let i = -5; i <= 5; i++) { const x = i * 4, h = Math.sqrt(Math.max(0, 23 * 23 - x * x)); p.edge([80 + x - h * 0.35, 50 + h * 0.8], [80 + x + h * 0.35, 50 - h * 0.8]); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, l = i % 2 ? 6 : 11; p.edge([80 + Math.cos(a) * 31, 50 - Math.sin(a) * 31], [80 + Math.cos(a) * (31 + l), 50 - Math.sin(a) * (31 + l)]); }
    return p.dot(20, 26).dot(140, 22, 0.5).dot(148, 66).dot(12, 70, 0.5).dot(36, 88, 0.5).dot(126, 90, 0.5);
  },
  stars: (p) => {
    for (const [x, y, l] of [[46, 52, 40], [92, 44, 30], [128, 62, 34], [74, 24, 18]]) { p.edge([x + 1, y - 2], [x + l * 0.42, y - l]).blossom(x, y, 3.4, 4).thin().edge([x + 3, y - 2], [x + l * 0.36 + 3, y - l * 0.72]).edge([x - 1, y - 4], [x + l * 0.24 - 1, y - l * 0.62]).thin(false); }
    p.line([4, 88], [18, 74], [34, 72], [40, 82], [58, 86], [80, 84], [104, 87], [116, 74], [136, 70], [156, 84]).thin();
    return p.dot(20, 20).dot(112, 14, 0.5).dot(148, 24).dot(28, 50, 0.5).dot(104, 68, 0.5).line([52, 94], [72, 92], [96, 94]);
  },
  bloom: (p) => {
    for (const [x, y, r] of [[32, 60, 13], [72, 50, 17], [116, 58, 14], [52, 80, 9], [96, 80, 10], [140, 78, 9]]) { p.blossom(x, y, r, 8, 0.86).thin(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.3; p.edge([x + Math.cos(a) * r * 0.32, y - Math.sin(a) * r * 0.28], [x + Math.cos(a) * r * 0.8, y - Math.sin(a) * r * 0.7]); } p.thin(false).line([x, y + r * 0.85], [x + 1, 92]); }
    p.thin();
    for (const [x, y] of [[24, 28], [48, 18], [84, 14], [104, 28], [134, 20], [146, 44], [12, 44]]) for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; p.edge([x + Math.cos(a) * 1.2, y - Math.sin(a) * 1.2], [x + Math.cos(a) * 3.6, y - Math.sin(a) * 3.6]); }
    return p.line([6, 94], [80, 95], [154, 94]).grass(18, 94, 4, 10).grass(84, 94, 3, 8).grass(128, 94, 3, 8);
  },

  // Secrets
  'find-moths': (p) => {
    hollow(p, 80, 74, 62, 17);
    for (const [x, y, a, s] of [[52, 70, 20, 0.9], [68, 78, -8, 1], [84, 68, 14, 0.95], [98, 77, -20, 1], [112, 70, 8, 0.85], [76, 64, -14, 0.7]]) sleeper(p, x, y, a, s);
    p.thin(); moth3(p, 46, 26, 0.34); moth3(p, 88, 14, 0.42); moth3(p, 122, 32, 0.3);
    return p.line([58, 60], [52, 48], [48, 38]).line([92, 56], [94, 42], [90, 28]).line([110, 60], [120, 52], [122, 42]).thin(false);
  },
  'find-grove': (p) => {
    hollow(p, 80, 78, 64, 14);
    for (const [x, y, w, f] of [[80, 34, 17, 78], [52, 48, 12, 76], [108, 46, 13, 77], [66, 60, 8, 82], [96, 62, 7, 84], [124, 60, 7, 78], [36, 62, 7, 77]]) { crown(p, x, y, w); p.line([x - 1, y + 2], [x - 1.4, f]).line([x + 1, y + 2], [x + 1.4, f]); }
    // Two blades of ordinary grass, for the size of it.
    return p.line([16, 92], [13, 56], [22, 12]).line([19, 92], [18, 58], [22, 12]).line([144, 92], [149, 50], [138, 20]).line([141, 92], [144, 54], [138, 20]).grass(28, 92, 3, 12).grass(134, 92, 4, 14);
  },
  'find-star': (p) => {
    hollow(p, 80, 78, 56, 14);
    p.line([80, 24], [89, 42], [106, 46], [92, 58], [96, 73], [80, 65], [64, 73], [68, 58], [54, 46], [71, 42], [80, 24]).thin().line([80, 24], [80, 50], [96, 73]).line([80, 50], [64, 73]).line([54, 46], [80, 50], [106, 46]);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 36 : 33, l = i % 2 ? 5 : 10; if (Math.sin(a) > -0.5) p.edge([80 + Math.cos(a) * r, 50 - Math.sin(a) * r], [80 + Math.cos(a) * (r + l), 50 - Math.sin(a) * (r + l)]); }
    return p.dot(40, 82).dot(116, 84, 0.7).dot(100, 88, 0.6).thin(false).grass(16, 92, 4, 14).grass(144, 91, 4, 16).grass(30, 94, 3, 9);
  },
  'find-flower': (p) => {
    p.blossom(80, 36, 24, 8, 0.62).thin().blossom(80, 33, 13, 6, 0.6).arc(80, 32, 4, 2.4).thin(false);
    p.line([79, 50], [77, 68], [79, 90]).line([82, 50], [80.5, 68], [83, 90]).leaf(80, 88, 158, 34, 10).leaf(81, 88, 22, 34, 10).leaf(80, 90, 128, 22, 8);
    // Somebody small on the one side, and two boots on the other.
    p.line([4, 60], [16, 52], [26, 54], [34, 61], [34, 66], [24, 68], [12, 72], [4, 74]).dot(24, 59, 1);
    p.fan(13, 54, 118, 9, 80, 2);
    return p.line([138, 8], [137, 66], [128, 76], [130, 80], [148, 80], [148, 8]).line([153, 8], [153, 70], [146, 82]).line([137, 62], [148, 62]).thin().line([6, 93], [60, 94], [112, 92], [156, 93]).grass(48, 93, 4, 12).grass(116, 92, 4, 11).thin(false);
  },
  'find-bed': (p) => {
    p.arc(80, 62, 64, 26).arc(80, 60, 48, 16.5).thin();
    for (let i = 0; i < 40; i++) { const a = i * 2.399, k = 0.8 + 0.2 * ((i * 0.618) % 1), x = 80 + Math.cos(a) * 58 * k, y = 61.5 + Math.sin(a) * 22 * k, d = 1.4 + 0.5 * Math.sin(i); p.edge([x + Math.sin(a + d) * 6, y - Math.cos(a + d) * 2.6], [x - Math.sin(a + d) * 6, y + Math.cos(a + d) * 2.6]); }
    p.line([52, 60], [62, 53], [80, 51], [98, 54], [108, 61], [98, 67], [80, 69], [62, 66], [52, 60]).thin(false);
    for (const [x, y, a] of [[66, 60, 30], [92, 62, 160], [80, 57, 80]]) p.leaf(x, y, a, 12, 3.4);
    return p.grass(12, 90, 4, 16).grass(146, 90, 4, 18).grass(30, 94, 3, 10).grass(128, 95, 3, 10).line([6, 34], [24, 24], [48, 20]).line([112, 20], [136, 24], [154, 34]);
  },
  'find-print': (p) => {
    p.line([48, 66], [50, 54], [64, 48], [84, 48], [100, 54], [106, 66], [98, 78], [80, 83], [60, 80], [48, 66]);
    for (const [x, y, w, h] of [[36, 48, 8, 9], [52, 34, 8.5, 10], [72, 26, 9, 11], [94, 28, 9, 10.5], [113, 40, 8, 9]]) p.arc(x, y, w, h).thin().arc(x, y + 0.6, w * 0.66, h * 0.62).thin(false);
    p.thin().line([54, 65], [60, 57], [78, 54], [94, 58], [100, 66]).rings(78, 68, 9, 3).line([6, 92], [44, 94], [104, 92], [154, 94]);
    return p.thin(false).grass(20, 74, 4, 13).grass(128, 74, 4, 14).grass(138, 60, 3, 9).grass(26, 92, 3, 8).dot(62, 72, 0.8).dot(92, 72, 0.8);
  },
  'find-breath': (p) => {
    p.line([8, 82], [30, 78], [52, 60], [80, 52], [108, 60], [130, 78], [152, 82]).thin().line([34, 74], [56, 52], [80, 44], [104, 52], [126, 74]).line([40, 66], [60, 44], [80, 37], [100, 44], [120, 66]);
    for (const [x, y, k] of [[80, 56, 0], [66, 60, -1], [94, 60, 1], [52, 66, -2], [108, 66, 2]]) p.line([x, y], [x + k * 3, y + 9], [x + k * 7 - 2, y + 17], [x + k * 9, y + 26]);
    p.thin(false);
    for (const [x, y] of [[42, 69], [58, 58], [74, 53], [90, 53.6], [104, 59], [120, 70]]) p.grass(x, y, 3, 6);
    return p.thin().line([24, 72], [48, 46], [80, 29], [112, 46], [136, 72]).thin(false).dot(36, 30, 0.7).dot(122, 26, 0.7).dot(134, 38, 0.5).dot(26, 44, 0.5).grass(14, 92, 4, 13).grass(146, 92, 4, 14);
  },
  // The four faces of one small tree, and those who only come with them.
  'at-year': (p) => {
    p.line([4, 88], [30, 82], [62, 75], [96, 73], [128, 79], [156, 86]);
    const { tips } = little(p, 92, 75, 0.62);
    for (const [i, [x, y, a]] of tips.entries()) p.leaf(x, y, a, 5 + (i % 3), 2);
    // The bridge of roots sets out right beside it.
    p.line([18, 85], [28, 72], [46, 56], [60, 46], [70, 34], [74, 22]).line([27, 84], [38, 72], [54, 58], [67, 47], [77, 34], [80, 23]).thin().line([12, 74], [24, 60], [42, 45], [56, 35], [66, 24], [71, 15]).line([35, 76], [47, 63], [62, 51], [73, 40], [82, 27], [85, 16]);
    for (const [a, b, c, d] of [[14, 72, 20, 82], [27, 57, 33, 66], [43, 44, 48, 54], [57, 34, 61, 44], [37, 74, 34, 78], [49, 62, 47, 66], [63, 50, 61, 54]]) p.edge([a, b], [c, d]);
    p.thin(false).arc(132, 26, 13, 13).thin().arc(132, 26, 23, 5, 160, 380).thin(false);
    return p.grass(66, 80, 4, 9).grass(112, 80, 4, 8).grass(134, 86, 4, 10).grass(48, 88, 3, 7).grass(150, 90, 3, 8).grass(92, 86, 3, 7);
  },
  'year-green': (p) => {
    p.line([10, 95], [50, 91], [80, 90], [116, 91], [150, 95]);
    const { tips, hooks } = little(p, 80, 91, 0.92);
    for (const [i, [x, y, a]] of tips.entries()) if (y < 50) p.leaf(x, y, a + 14, 7 + (i % 3), 3).leaf(x, y, a - 40, 6, 2.6);
    for (const [i, [x, y]] of hooks.entries()) { const l = [5, 11, 4, 9, 6, 9, 5, 10, 13, 4][i]; p.thin().edge([x, y], [x, y + l]).thin(false).line([x, y + l], [x - 2.2, y + l + 4.4], [x, y + l + 6.6], [x + 2.2, y + l + 4.4], [x, y + l]).thin().arc(x, y + l + 4, 5.4, 5.4, 200, 340).thin(false); }
    return p.grass(24, 95, 4, 9).grass(130, 95, 4, 10).grass(60, 97, 3, 6);
  },
  'year-seeds': (p) => {
    p.line([10, 95], [50, 91], [80, 90], [116, 91], [150, 95]);
    const { tips, hooks } = little(p, 80, 91, 0.92);
    for (const [x, y, a] of tips) if (y < 50) p.leaf(x, y, a, 6.4, 2.4);
    const pod = (x: number, y: number, l: number, open: boolean) => {
      p.thin().edge([x, y], [x, y + l]).thin(false); const t = y + l;
      if (open) { for (const s of [-1, 1]) p.line([x, t], [x + s * 5, t + 3], [x + s * 8.5, t + 1.4], [x + s * 10, t - 3]); p.line([x, t], [x - 1.6, t + 6], [x, t + 9], [x + 1.6, t + 6], [x, t]).dot(x - 4, t + 9, 1).dot(x + 5, t + 11, 1).dot(x, t + 14, 1); }
      else p.line([x, t], [x - 5, t + 4.6], [x - 4, t + 10], [x, t + 14], [x + 4, t + 10], [x + 5, t + 4.6], [x, t]).thin().line([x, t + 1], [x - 2, t + 6], [x, t + 13]).line([x, t + 1], [x + 2, t + 6], [x, t + 13]).thin(false);
    };
    for (const [i, l, open] of [[0, 4, 0], [2, 3, 1], [4, 6, 0], [6, 4, 0], [7, 3, 0], [9, 4, 1]]) pod(...hooks[i], l, !!open);
    p.thin();
    for (const [x, y] of [[136, 38], [146, 26], [128, 8], [18, 26], [8, 58]]) { p.fan(x, y, 90, 5, 100, 3); p.edge([x, y], [x, y + 4]); }
    return p.thin(false).grass(20, 95, 5, 15).grass(136, 95, 5, 17).grass(58, 97, 3, 8);
  },
  'year-frost': (p) => {
    p.line([10, 95], [50, 91], [80, 90], [116, 91], [150, 95]);
    const { hooks } = little(p, 80, 91, 0.92);
    for (const [i, [x, y]] of hooks.entries()) { const l = [15, 21, 12, 18, 13, 17, 12, 19, 22, 14][i]; p.thin().edge([x, y], [x, y + 4]).thin(false).line([x, y + 4], [x - 1.5, y + 7], [x - 0.9, y + 4 + l * 0.7], [x, y + 4 + l], [x + 0.9, y + 4 + l * 0.7], [x + 1.5, y + 7], [x, y + 4]); }
    p.thin();
    for (const [x, y, r] of [[18, 20, 5], [142, 18, 6], [148, 62, 4], [12, 62, 4], [112, 7, 4]]) for (const a of [0, 60, 120]) { const c = Math.cos((a * Math.PI) / 180) * r, s = Math.sin((a * Math.PI) / 180) * r; p.edge([x - c, y - s], [x + c, y + s]); }
    return p.thin(false).grass(26, 95, 3, 6).grass(128, 95, 3, 7);
  },
  'year-buds': (p) => {
    p.line([10, 95], [50, 91], [80, 90], [116, 91], [150, 95]);
    const { tips } = little(p, 80, 91, 0.92);
    for (const [i, [x, y]] of tips.entries()) p.blossom(x, y, 4.4 + (i % 3) * 0.7, 5);
    for (const [x, y] of [[52, 44], [62, 50], [97, 49], [108, 44], [74, 34], [88, 32], [66, 26]]) p.blossom(x, y, 3.6, 5);
    p.thin();
    for (const [x, y, a] of [[30, 66, 30], [46, 76, 140], [102, 74, 60], [126, 70, 20], [66, 84, 170], [138, 82, 100], [18, 84, 60]]) p.leaf(x, y, a, 4.6, 2.2, false);
    return p.thin(false).grass(22, 95, 4, 8).grass(134, 95, 4, 9);
  },
  // What one remembers of a dream.
  'dream-planet': (p) => {
    p.arc(88, 37, 34).thin();
    for (const [dy, sag] of [[-23, 2], [-14, 3], [-5, 3.6], [15, 4], [24, 2.6]]) { const w = Math.sqrt(34 * 34 - dy * dy) * 0.95; p.line([88 - w, 37 + dy], [88, 37 + dy + sag], [88 + w, 37 + dy]); }
    p.thin(false).arc(88, 38, 66, 11, 178, 362).arc(88, 38, 66, 11, 2, 56).arc(88, 38, 66, 11, 124, 178).thin().arc(88, 38, 56, 8.6, 180, 360).arc(88, 38, 60, 9.6, 184, 356).thin(false);
    p.line([10, 76], [18, 71], [31, 69], [44, 71], [51, 76], [44, 84], [38, 95], [32, 99], [26, 92], [17, 84], [10, 76]).line([29, 70], [28.6, 62], [30, 55]).line([32, 70], [31.4, 62], [31, 55]);
    crown(p, 30, 54, 12);
    p.line([116, 86], [124, 81], [136, 80], [148, 83], [152, 88], [144, 94], [137, 101], [130, 97], [122, 92], [116, 86]).grass(128, 81, 3, 6).grass(142, 82, 3, 6);
    // It rises out of the pool.
    p.line([72, 101], [74, 93], [71, 84], [66, 79]).line([84, 101], [82, 93], [85, 84], [91, 79]).thin().line([76, 101], [77, 92], [75, 84]).line([80, 101], [79, 91], [82, 83]);
    for (const [x, y] of [[73, 78], [80, 76], [86, 79], [77, 80], [69, 75], [90, 75]]) p.dot(x, y, 0.8);
    for (const [x, y, a] of [[10, 40, 60], [18, 22, 100], [148, 66, 40], [60, 88, 120], [104, 90, 70]]) p.leaf(x, y, a, 4.6, 2.2, false);
    return p.thin(false);
  },
  'dream-sea': (p) => {
    p.thin().line([2, 6], [18, 9], [36, 5], [56, 9], [78, 5], [100, 9], [122, 5], [140, 9], [158, 6]).line([14, 13], [30, 15], [46, 12]).line([104, 14], [120, 12], [136, 15]).thin(false);
    whale(p.at(34, 12, 0.62)).at();
    crown(p, 27, 82, 23); crown(p, 128, 86, 27); crown(p, 80, 92, 14);
    p.line([25, 85], [26, 93], [23, 101]).line([29, 85], [29, 93], [32, 101]).line([126, 90], [126, 96], [123, 101]).line([130, 90], [130, 96], [133, 101]).line([79, 94], [79, 101]).line([82, 94], [82, 101]);
    for (const [x, y] of [[14, 40], [22, 45], [12, 50], [24, 36], [30, 51], [136, 42], [144, 48], [138, 54]]) p.leaf(x, y, x > 100 ? 170 : 8, 6, 3.4, false).edge([x + (x > 100 ? 0.4 : -0.4), y], [x + (x > 100 ? 2.6 : -2.6), y - 1.8]);
    p.thin();
    for (const [x, y, r] of [[52, 72, 1.6], [55, 65, 1.1], [51, 59, 0.8], [104, 66, 1.4], [107, 60, 1], [98, 72, 0.8]]) p.arc(x, y, r);
    return p.thin(false);
  },
  'dream-small': (p) => {
    mound(p, 104, 66, 36, -1);
    // Its foot is on the left, and the notch at the other end.
    p.loop([14, 79], [26, 72], [42, 64], [60, 58], [76, 56], [83, 61], [80, 67], [88, 68], [91, 74], [82, 82], [64, 87], [44, 87], [26, 84]).thin();
    for (const [a, b, c, d] of [[40, 69, 68, 60], [44, 74, 78, 66], [44, 79, 84, 73], [40, 82.6, 72, 82]]) p.line([20, 79], [a, b], [c, d]);
    p.line([16, 82], [30, 89], [48, 92], [66, 91]).line([2, 80], [10, 79]).line([96, 76], [124, 75], [158, 78]).thin(false);
    for (const [x, a, l, w] of [[6, 80, 76, 6], [17, 98, 52, 5], [130, 98, 40, 5], [152, 100, 58, 5.4], [112, 84, 22, 4], [98, 100, 14, 3], [74, 84, 11, 2.6], [40, 98, 10, 2.4]]) p.leaf(x, 101, a, l, w);
    p.line([142, 101], [143, 72], [139, 46], [141, 31]);
    return p.blossom(141, 24, 11, 5, 0.62).grass(26, 101, 3, 9).grass(122, 101, 3, 12);
  },
  whirlet: (p) => {
    const one = (x: number, y: number, k: number) => {
      const q = (u: number, v: number): P => [x + u * k, y + v * k], l = (...points: P[]) => p.line(...points.map(([u, v]) => q(u, v)));
      // Head and body, from the side.
      l([-20, -2], [-24, -4], [-25, -8], [-21, -13], [-14, -13], [-8, -10], [2, -9], [12, -5], [16, -2]); l([-20, -2], [-12, 1], [0, 3], [10, 1], [16, -2]);
      p.arc(...q(-18.6, -7.6), 2.7 * k).dot(...q(-19, -7.8), 1.2 * k);
      l([-15, -13], [-12, -20], [-5, -24]); l([-13.4, -12.6], [-8, -17], [-5, -24]); l([-12.4, -12], [-6, -14], [-1, -18]);
      l([-6, -9], [-10, -22], [-4, -37], [8, -44], [13, -34], [10, -20], [3, -9]); l([4, -8], [10, -19], [20, -24], [24, -17], [17, -8], [9, -5]);
      l([-5, 1], [-8, 9], [-3, 18], [6, 20], [7, 11], [2, 2]);
      p.thin(); l([-3, -11], [-3, -24], [6, -40]); l([0, -10], [4, -24], [9, -36]); l([6, -8], [14, -16], [20, -20]); l([-2, 3], [-1, 10], [3, 17]);
      for (const [u, v] of [[-10, -3], [-4, -4], [2, -4], [-7, -7], [8, -2]]) p.edge(q(u - 1.4, v - 0.8), q(u, v + 0.6), q(u + 1.6, v));
      p.thin(false);
      for (const [i, [a, b, c, d]] of [[-7, -13, -2, -15], [-3, -5, 5, -3], [0, 3, 9, 8], [4, 11, 13, 19], [8, 17, 21, 29]].entries()) l([16, -2], [28, a * 0.7 + 2], [42, b * 0.7 + 6], [56, c * 0.8 - (i % 2) * 4], [72, d * 0.7 + 2], [82 - i * 3, d * 0.9 - 4]);
    };
    one(46, 54, 0.98);
    p.thin(); one(116, 20, 0.36); p.thin(false);
    return p.thin().rings(46, 92, 14, 3).rings(118, 86, 9, 2).line([4, 80], [24, 78]).line([134, 78], [156, 80]).thin(false);
  },
  thrum: (p) => {
    const q = (u: number, v: number): P => [66 + u, 54 + v], ring: P[] = [];
    for (let i = 0; i <= 38; i++) { const a = ((34 + i * (292 / 38)) * Math.PI) / 180, r = i % 2 ? 1.09 : 0.97; ring.push(q(Math.cos(a) * 31 * r, -Math.sin(a) * 25 * r)); }
    p.edge(...ring);
    // A round face, two large eyes, and feelers with a light at the end.
    p.line(q(26, -14), q(35, -13), q(42, -5), q(42, 5), q(36, 13), q(26, 14)).arc(...q(33, -3), 4.4).dot(...q(34.4, -3.6), 2).arc(...q(41.6, -2), 1.8, 3.6, -90, 90);
    p.line(q(33, -12), q(38, -24), q(48, -27)).line(q(39, -9), q(47, -18), q(56, -18)).dot(...q(49.6, -27), 1.9).dot(...q(57.6, -18), 1.9);
    p.line(q(38, 6), q(41, 7.4), q(43, 5.4));
    p.line(q(4, -23), q(-10, -38), q(-28, -50), q(-34, -44), q(-22, -30), q(-4, -23)).line(q(12, -22), q(12, -40), q(4, -56), q(-4, -52), q(-1, -36), q(6, -23)).line(q(-6, -22), q(-22, -27), q(-36, -25), q(-32, -19), q(-14, -19));
    p.line(q(2, 25), q(5, 31), q(2, 35)).line(q(12, 22), q(16, 29), q(14, 33)).line(q(-8, 25), q(-6, 32), q(-10, 35));
    p.thin().line(q(4, -25), q(-12, -36), q(-28, -46)).line(q(9, -24), q(8, -40), q(1, -52)).line(q(-10, -21), q(-24, -23));
    for (const u of [-18, -6, 7, 19]) for (let i = 0; i < 9; i++) { const v = -19 + i * 4.7, w = Math.cos((v / 25) * 1.35); p.edge(q(u * (0.75 + 0.35 * w) + 2.4, v), q(u * (0.75 + 0.35 * w) - 2, v + 1.6), q(u * (0.75 + 0.35 * w) + 2, v + 3)); }
    p.thin(false);
    p.line([132, 98], [130, 84], [122, 72]).line([132, 90], [140, 80], [146, 78]).line([116, 72], [114, 80], [118, 86], [122, 82], [126, 87], [130, 80], [128, 72], [122, 68], [116, 72]).line([142, 78], [140, 85], [144, 89], [147, 86], [151, 89], [153, 83], [150, 77], [146, 75], [142, 78]);
    return p.thin().line([96, 40], [106, 34], [104, 26]).line([102, 46], [114, 42], [116, 34]).thin(false).grass(120, 98, 3, 8).grass(24, 96, 4, 9).grass(46, 98, 3, 6);
  },
  keeper: (p) => {
    p.line([4, 88], [30, 84], [60, 86], [92, 84], [124, 86], [156, 84]);
    const one = (x: number, foot: number, high: number, bend: number, k: number, face: 1 | -1, open: number) => {
      const at = (t: number, s: number): P => [x + bend * t * t + s * (3.6 - 1.4 * t) * k, foot - high * t], [hx, hy] = at(1, 0), q = (u: number, v: number): P => [hx + face * u * k, hy + v * k];
      for (const s of [-1, 1]) p.line(at(0, s * 1.1), at(0.3, s), at(0.6, s), at(0.96, s * 0.9));
      p.line(q(-5, 0), q(-5.6, -5), q(-2, -9.4), q(3, -9.4), q(6, -6), q(12, -3.6), q(12.4, -1.8), q(6, -0.4), q(2, 1.6));
      p.arc(...q(2.4, -5.4), 2.3 * k).dot(...q(2.9, -5.5), 1.1 * k);
      for (let i = 0; i < 6; i++) { const a = ((face > 0 ? 100 : 80) + face * (i * 15 * open + (1 - open) * 62)) * (Math.PI / 180), r = (12 + (i % 2) * 2) * k, [cx, cy] = q(-1.4, -9); p.edge([cx, cy], [cx + Math.cos(a) * r * 0.7, cy - Math.sin(a) * r * 0.7]); p.leaf(cx + Math.cos(a) * r * 0.62, cy - Math.sin(a) * r * 0.62, (a * 180) / Math.PI, r * 0.5, 2.6 * k, false); }
      p.thin(); for (const t of [0.2, 0.34, 0.48, 0.62, 0.76]) p.line(at(t, -0.96), at(t - 0.03, 0), at(t, 0.96));
      p.thin(false).line([x - 11 * k, foot + 2], [x - 7 * k, foot - 3 * k], [x - 4 * k, foot]).line([x + 11 * k, foot + 2], [x + 7 * k, foot - 3 * k], [x + 4 * k, foot]).arc(x, foot + 1.4, 11 * k, 3 * k, 180, 360);
    };
    one(52, 86, 56, 8, 1.15, 1, 1); one(88, 88, 38, -4, 1, 1, 0.4); one(120, 86, 46, -10, 1.05, -1, 0.75); one(24, 88, 20, 2, 0.85, 1, 0.2);
    p.thin();
    for (const [x, y] of [[92, 22], [110, 12], [136, 20], [20, 26], [76, 10]]) { p.fan(x, y, 80, 5.4, 110, 4); p.edge([x, y], [x - 0.8, y + 5]); }
    return p.thin(false).grass(10, 90, 4, 16).grass(146, 89, 5, 20).grass(70, 93, 3, 8).grass(104, 94, 3, 7);
  },
  frostwing: (p) => {
    for (const s of [-1, 1]) {
      const l = (...points: P[]) => p.line(...points.map(([u, v]): P => [80 + s * u, v]));
      l([3, 28], [16, 16], [36, 9], [58, 9], [71, 14], [66, 26], [56, 36], [40, 44], [20, 46], [4, 42]);
      l([5, 43], [18, 48], [31, 55], [30, 66], [22, 74], [22, 84], [28, 92], [33, 97], [25, 97], [17, 88], [14, 76], [8, 62], [4, 50]);
      p.arc(80 + s * 43, 24, 6, 5).arc(80 + s * 20, 60, 4.4, 4).dot(80 + s * 43, 24, 2).dot(80 + s * 20, 60, 1.6);
      l([2, 23], [7, 16], [14, 12]);
      p.thin();
      for (let i = 1; i < 7; i++) { const t = i / 7, x = 2 + 12 * t, y = 23 - 11 * t ** 0.8; p.edge([80 + s * x, y], [80 + s * (x + 3.4), y + 2.4]); p.edge([80 + s * x, y], [80 + s * (x - 2.2), y - 3.4]); }
      l([4, 30], [24, 20], [62, 14]); l([4, 33], [28, 28], [60, 28]); l([5, 37], [24, 37], [48, 37]); l([5, 46], [14, 54], [24, 68]);
      // Ice flowers between the ribs.
      for (const [x, y, a, r] of [[22, 25, 20, 6], [31, 18, 25, 6], [55, 19, 15, 6], [30, 33, 0, 6], [52, 31, 10, 5], [14, 42, -10, 5], [12, 56, -60, 5], [19, 79, -80, 5]]) for (const d of [-38, 0, 38]) { const b = ((a + d) * Math.PI) / 180; p.edge([80 + s * x, y], [80 + s * (x + Math.cos(b) * r), y - Math.sin(b) * r]); }
      p.thin(false);
    }
    p.line([76, 26], [75, 36], [77, 50], [80, 58], [83, 50], [85, 36], [84, 26]).arc(80, 23, 4.2, 3.6).dot(78, 22.4, 0.9).dot(82, 22.4, 0.9).thin();
    for (let i = 0; i < 7; i++) p.edge([77 - (i % 2) * 0.4, 28 + i * 3.6], [80, 30 + i * 3.6], [83 + (i % 2) * 0.4, 28 + i * 3.6]);
    for (const [x, y, r] of [[10, 44, 4], [150, 50, 4.4], [122, 82, 3.6], [38, 84, 3.6], [6, 10, 3]]) for (const a of [0, 60, 120]) { const c = Math.cos((a * Math.PI) / 180) * r, q = Math.sin((a * Math.PI) / 180) * r; p.edge([x - c, y - q], [x + c, y + q]); }
    return p.thin(false);
  },
};

/** Sketches that there are, for tests. */
export const SKETCHED: readonly string[] = Object.keys(DRAW);

/** The sketch of a page as an SVG image. It takes the colour of the text around it. */
export const sketch = (name: string): string => {
  const pen = new Pen();
  DRAW[name]?.(pen);
  return `<svg class="sketch" viewBox="0 0 160 100" aria-hidden="true"><path class="fine" d="${pen.fine}"/><path d="${pen.bold}"/></svg>`;
};
