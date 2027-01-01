// What the journal paints onto somebody's own parasol leaf. Between its ribs there are seventeen fields: one for each chapter, and one at
// the notch. A field fills with colour from the heart outward, as the pages of its chapter fill. Its pattern grows with it.
// Pure shapes, so that the leaf in the forest, the drawing in the journal and the tests share them.
import { Pen, type P } from '../core/pen.ts';
import { CHAPTERS, type Chapter } from './pages.ts';

/** How much of each chapter is filled, 0..1. */
export type Shares = Partial<Record<Chapter, number>>;
/** One stroke or spot of colour, as SVG path data. The heart of the leaf is at 0, its rim at 100. `fade`: two colours, one near the heart and one near the rim. */
export interface PaintLayer { d: string; fill?: string; fade?: readonly [string, string]; line?: string; wide?: number; alpha: number }

const FIELDS = 17, NOTCH = 8, HALF = Math.PI / FIELDS;
/** Where colour begins and ends. */
export const PAINT_FROM = 9, PAINT_TO = 93;
const FROM = PAINT_FROM, TO = PAINT_TO;
/** Two colours for each chapter: near the heart, and near the rim. */
export const PAINTS: Readonly<Record<Chapter, readonly [string, string]>> = {
  animals: ['#ff6a3c', '#ffc46e'], habits: ['#7a5cff', '#c3a8ff'], family: ['#ff9a1f', '#ffe07a'], plants: ['#16b866', '#a8f7b4'],
  guests: ['#ff4f93', '#ffb0d2'], places: ['#2493ff', '#a4dcff'], lake: ['#0fb3b8', '#98f5ea'], deep: ['#2450f0', '#86a8ff'],
  crown: ['#7ccf22', '#e0ff8a'], rocks: ['#a06bff', '#e6c8ff'], sky: ['#3f3ad6', '#ff9fe0'], seasons: ['#ff74bd', '#fff0c8'],
  dreams: ['#b03cff', '#ff9ef2'], secrets: ['#ffc21a', '#fff29a'], carvings: ['#ff7a35', '#ffd3a0'], song: ['#1fc4ff', '#c6f6ff'],
};
const GOLD = ['#ffb21f', '#fff3b0'] as const;

const channel = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
const blend = (a: string, b: string, t: number): string => `#${[0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;

/** Half the width of a field at a distance from the heart. */
const wide = (r: number) => r * Math.tan(HALF) * 0.86;
/** In all patterns below, a field stands upright: its rim is at the top, at -y. */
const up = (r: number, side = 0): P => [side * wide(r), -r];

/** Turns upright path data into a field of the leaf. */
const turned = (d: string, field: number): string => {
  const a = (2 * field + 1) * HALF, s = Math.sin(a), c = -Math.cos(a), n = (v: number) => String(Math.round(v * 10) / 10);
  return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x: string, y: string) => `${n(Number(x) * c - Number(y) * s)} ${n(Number(x) * s + Number(y) * c)}`);
};

/** A tongue of colour from the heart to `r`. */
const tongue = (r: number, slim: number, wobble: number): string => {
  const side = (s: number): P[] => [[FROM, 0.5], [FROM + (r - FROM) * 0.34, 0.92], [FROM + (r - FROM) * 0.68, 1], [FROM + (r - FROM) * 0.92, 0.66]].map(([at, k], i) => up(at, s * k * slim * (1 + 0.05 * Math.sin(wobble * 2.1 + i * 1.7 + s))));
  return new Pen().loop(...side(-1), up(r), ...side(1).reverse()).bold;
};

/** Part of a pattern: how far from the heart it is, and how it is drawn. `q`: with the broad pen. `f`: filled. */
interface Mark { r: number; draw(q: Pen, f: Pen): void }
const marks = (rs: readonly number[], draw: (r: number, q: Pen, f: Pen, i: number) => void): Mark[] => rs.map((r, i) => ({ r, draw: (q, f) => draw(r, q, f, i) }));
const every = (from: number, step: number, to = 90): number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

const PATTERNS: Readonly<Record<Chapter, readonly Mark[]>> = {
  // The eyes on the wings of a moth.
  animals: marks([33, 53, 77], (r, q, f) => { const k = wide(r) * 0.62; q.arc(0, -r, k, k * 1.15); f.arc(0, -r, k * 0.48, k * 0.55); q.arc(0, -r, k * 1.35, k * 1.6, 40, 140); }),
  // Somebody has closed their eyes.
  habits: marks([30, 45, 62, 81], (r, q) => { const k = wide(r) * 0.66; q.arc(0, -r - k * 0.3, k, k * 0.62, 200, 340); for (const a of [220, 245, 270, 295, 320]) { const c = Math.cos((a * Math.PI) / 180), s = -Math.sin((a * Math.PI) / 180); q.edge([c * k, -r - k * 0.3 + s * k * 0.62], [c * k * 1.28, -r - k * 0.3 + s * k * 1.05]); } }),
  // Two large ones and a small one, close together.
  family: marks([32, 52, 76], (r, _q, f) => { const k = wide(r) * 0.4; f.arc(-k * 0.95, -r - k * 0.5, k * 0.86, k); f.arc(k * 0.95, -r - k * 0.2, k * 0.74, k * 0.86); f.arc(0, -r + k * 1.15, k * 0.46, k * 0.5); }),
  plants: marks(every(25, 5.2, 86), (r, q) => { const k = wide(r + 4) * (r > 78 ? 0.62 : 1); q.edge([0, -r + 5.3], [0, -r]).thin(); for (const s of [-1, 1]) q.leaf(0, -r, 90 - s * 52, k * 0.98, k * 0.3, false); q.thin(false); }),
  // Small feet, one before the other.
  guests: marks(every(25, 8.2, 88), (r, q, _f, i) => { const x = (i % 2 ? 1 : -1) * wide(r) * 0.4, k = wide(r) * 0.3 + 0.7; for (const a of [-0.55, 0, 0.55]) q.edge([x, -r + k * 0.7], [x + Math.sin(a) * k * 1.5, -r + k * 0.7 - Math.cos(a) * k * 1.7]); }),
  // The lines of a map, from terrace to terrace.
  places: marks(every(22, 5.5, 86), (r, q, _f, i) => { const k = r > 80 ? 0.6 : 0.84, a = i * 0.55, h = 1 + r * 0.02; q.thin(i % 3 > 0).line(up(r - h, -k), up(r + h * Math.sin(a), -k * 0.5), up(r + h * 1.4 * Math.sin(a + 1.2), 0), up(r + h * Math.sin(a + 2.6), k * 0.5), up(r - h * 0.6, k)).thin(false); }),
  lake: marks(every(24, 6, 86), (r, q, _f, i) => { const k = wide(r) * 0.44; for (const s of i % 2 ? [-1, 1] : [-2, 0, 2]) if (Math.abs(s * k) + k * 0.9 < wide(r) * (r > 80 ? 0.8 : 1.05)) q.arc(s * k, -r, k * 0.92, k * 0.7, 20, 160); }),
  deep: marks([22, 29, 36, 43, 50, 57, 65, 74, 84], (r, q, f, i) => { const k = wide(r) * [0.3, 0.2, 0.38, 0.16, 0.34, 0.22, 0.4, 0.2, 0.32][i], x = wide(r) * [0.2, -0.45, 0.3, 0.6, -0.4, 0.42, -0.25, 0.55, 0][i]; q.arc(x, -r, k); f.arc(x - k * 0.35, -r - k * 0.35, k * 0.22); }),
  // Leaf over leaf, as on the way up.
  crown: marks(every(23, 7.6, 84), (r, q, _f, i) => { const k = wide(r) * 0.46, h = 3 + r * 0.07; for (const s of i % 2 ? [-1, 1] : [0]) { q.line([s * k - k * 0.86, -r + h * 0.5], [s * k - k * 0.7, -r - h * 0.3], [s * k, -r - h]); q.line([s * k + k * 0.86, -r + h * 0.5], [s * k + k * 0.7, -r - h * 0.3], [s * k, -r - h]); q.thin().edge([s * k, -r + h * 0.5], [s * k, -r - h * 0.5]).thin(false); } }),
  // Stones that hang in the air, with their roots.
  rocks: marks([29, 45, 63, 82], (r, q, f, i) => { const k = wide(r) * [0.62, 0.5, 0.66, 0.56][i], x = wide(r) * [0.06, -0.26, 0.14, -0.16][i]; f.loop([x - k, -r], [x - k * 0.55, -r - k * 0.3], [x + k * 0.1, -r - k * 0.38], [x + k * 0.7, -r - k * 0.24], [x + k, -r + k * 0.04], [x + k * 0.5, -r + k * 0.34], [x + k * 0.05, -r + k * 0.72], [x - k * 0.45, -r + k * 0.36]); q.thin(); for (const [s, l] of [[-0.62, 1.15], [-0.2, 1.7], [0.3, 1.45], [0.68, 0.95]]) q.line([x + s * k, -r + k * 0.2], [x + s * k * 0.94, -r + k * l * 0.7], [x + s * k * 1.08, -r + k * l]); q.thin(false); }),
  // Stars, and the crescent of a moon.
  sky: [...marks([24, 32, 40, 48, 57, 66, 74], (r, _q, f, i) => { const k = wide(r) * [0.4, 0.28, 0.44, 0.24, 0.42, 0.26, 0.34][i] + 0.4, x = wide(r) * [0, 0.5, -0.4, 0.5, 0.15, -0.6, 0.55][i]; f.edge([x, -r - k], [x + k * 0.22, -r - k * 0.22], [x + k, -r], [x + k * 0.22, -r + k * 0.22], [x, -r + k], [x - k * 0.22, -r + k * 0.22], [x - k, -r], [x - k * 0.22, -r - k * 0.22], [x, -r - k]); }), ...marks([84], (r, _q, f) => { const k = wide(r) * 0.5; f.line([k * 0.35, -r - k], [-k * 0.75, -r - k * 0.55], [-k * 0.75, -r + k * 0.55], [k * 0.35, -r + k], [-k * 0.1, -r + k * 0.5], [-k * 0.1, -r - k * 0.5], [k * 0.35, -r - k]); })],
  // A bud, a blossom, a leaf and a star of frost.
  seasons: [
    ...marks([29], (r, q, f) => { const k = wide(r) * 0.5; f.loop([0, -r - k * 1.5], [k * 0.7, -r], [0, -r + k * 0.8], [-k * 0.7, -r]); q.edge([0, -r + k * 0.8], [0, -r + k * 1.9]); }),
    ...marks([45], (r, q) => { q.blossom(0, -r, wide(r) * 0.62, 6); }),
    ...marks([64], (r, q) => { const k = wide(r) * 0.72; q.leaf(0, -r + k * 0.9, 90, k * 1.9, k).edge([0, -r + k * 0.9], [0, -r + k * 1.4]); }),
    ...marks([84], (r, q) => { const k = wide(r) * 0.52; q.thin(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, c = Math.sin(a), s = -Math.cos(a), t = (l: number, off: number): P => [c * k * l - s * k * off, -r + s * k * l + c * k * off]; q.edge([0, -r], t(1, 0)).edge(t(0.9, 0.24), t(0.62, 0), t(0.9, -0.24)); } q.thin(false); }),
  ],
  dreams: marks([31, 51, 76], (r, q, _f, i) => { const k = wide(r) * 0.74, s = i % 2 ? -1 : 1; q.line(...Array.from({ length: 15 }, (_, j): P => { const a = j * 0.82 + i, l = (k * (j + 0.6)) / 14.6; return [s * Math.cos(a) * l, -r + Math.sin(a) * l]; })); }),
  // Small blossoms that one has to look for.
  secrets: marks([26, 37, 48, 60, 72, 85], (r, q, f, i) => { const k = wide(r) * (i % 2 ? 0.34 : 0.44) + 0.5, x = wide(r) * [0, 0.34, -0.34, 0.3, -0.36, 0.1][i]; q.blossom(x, -r, k, 5); f.dot(x, -r, k * 0.24); }),
  // Scratched with something hard, a long time ago.
  carvings: marks(every(24, 7, 88), (r, q, _f, i) => { const k = wide(r) * 0.72; if (i % 3 === 2) for (const s of [-0.7, -0.23, 0.23, 0.7]) q.edge([s * k, -r - 1.7], [s * k * 1.05, -r + 1.9]); else q.edge([-k, -r + 2], [0, -r - 1.9], [k, -r + 2]); }),
  // A vine that is also a melody.
  song: marks(every(24, 4, 88), (r, q, f, i) => {
    const at = (t: number): P => up(t, 0.42 * Math.sin((t - 20) * 0.36)), [x, y] = at(r), s = Math.cos((r - 20) * 0.36) > 0 ? 1 : -1, k = wide(r) * 0.15 + 0.7;
    q.line(at(r - 4), at(r - 2.7), at(r - 1.3), at(r));
    // A note on a short stalk, or a leaf, by turns.
    if (i % 2) f.arc(x - s * k * 2.1, y - k * 1.2, k * 1.1, k * 0.85); else return;
    q.thin().line([x, y], [x - s * k, y - k * 0.4], [x - s * k * 1.7, y - k * 1.1]).thin(false);
  }),
};

const clamp = (v: number | undefined) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v!)) : 0);
/** How far from the heart a field is coloured. */
export const paintReach = (share: number): number => (share > 0 ? FROM + 9 + (TO - FROM - 9) * clamp(share) ** 0.85 : 0);
/** Which field belongs to a chapter. They go around from the notch and back to it. */
export const fieldOf = (chapter: number): number => (NOTCH + 1 + chapter) % FIELDS;

/** Everything that is painted onto a leaf, from the bottom to the top. */
export const paintLayers = (shares: Shares): PaintLayer[] => {
  const out: PaintLayer[] = [], full = CHAPTERS.every((c) => clamp(shares[c.name]) >= 1);
  const field = (at: number, reach: number, fade: readonly [string, string], pattern: readonly Mark[], done: boolean) => {
    const [inner, outer] = fade;
    // Several washes of colour, each a little slimmer and shorter than the one below it.
    for (const [slim, short, alpha] of [[1.05, 1, 0.34], [0.98, 0.985, 0.5], [0.89, 0.965, 0.7], [0.62, 0.8, 0.3]]) out.push({ d: turned(tongue(FROM + (reach - FROM) * short, slim, at + slim * 9), at), fade, alpha });
    // At its end it runs out in fine points along the veins.
    const grow = (reach - FROM) / (TO - FROM), last = blend(inner, outer, grow ** 1.2);
    let points = '';
    for (let j = 0; j < 7; j++) { const s = (j - 3) / 3.3, tip = Math.min(97, reach * (1.045 - 0.12 * s * s) + 3.2 * Math.sin(at * 3.7 + j * 2.3) * (0.4 + 0.6 * grow)), base = reach * 0.6, k = 0.13; points += new Pen().loop(up(base, s * 0.8 - k), up((base + tip) / 2, s * 0.9 - k), up(tip, s * 0.86), up((base + tip) / 2, s * 0.9 + k), up(base, s * 0.8 + k)).bold; }
    out.push({ d: turned(points, at), fill: last, alpha: 0.42 });
    const q = new Pen(), f = new Pen(), pale = blend(outer, '#ffffff', 0.62);
    for (const m of pattern) if (m.r <= reach - 4) m.draw(q, f);
    if (q.bold) out.push({ d: turned(q.bold, at), line: pale, wide: 0.95, alpha: 0.95 });
    if (q.fine) out.push({ d: turned(q.fine, at), line: pale, wide: 0.55, alpha: 0.9 });
    if (f.bold) out.push({ d: turned(f.bold, at), fill: pale, alpha: 0.95 });
    // A drop of light at the rim: nothing is missing here.
    if (done) out.push({ d: turned(new Pen().dot(0, -95.5, 2.1).bold, at), fill: pale, alpha: 1 });
  };
  CHAPTERS.forEach(({ name }, i) => { const share = clamp(shares[name]); if (share > 0) field(fieldOf(i), paintReach(share), PAINTS[name], PATTERNS[name], share >= 1); });
  // The notch turns to gold last of all. The leaf is shorter there.
  if (full) field(NOTCH, 66, GOLD, marks(every(20, 9, 60), (r, q, f) => { const k = wide(r) * 0.5; q.arc(0, -r, k * 1.5, k * 1.2, 20, 160); f.dot(0, -r, k * 0.34); }), false);
  return out;
};

/** A breath of its two colours over every field, hardly to be seen. */
export const paintGround: readonly PaintLayer[] = Array.from({ length: FIELDS }, (_, at) => {
  const i = (at - NOTCH - 1 + FIELDS) % FIELDS, [a, b] = [at / FIELDS, (at + 1) / FIELDS].map((u) => [Math.sin(u * 2 * Math.PI) * 130, Math.cos(u * 2 * Math.PI) * 130].map((v) => v.toFixed(1)).join(' '));
  return { d: `M0 0L${a}L${b}Z`, fade: i < CHAPTERS.length ? PAINTS[CHAPTERS[i].name] : GOLD, alpha: 0.035 };
});
