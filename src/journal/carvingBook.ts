// The chapter of the journal about those who lived here before. Its pages fill by themselves: a stone that nobody has seen at the
// right moment is blank, with a hint of what it waits for. Afterwards the page shows its picture, as if somebody had laid paper
// over the stone and rubbed it with a piece of coal.
import { Pen, type P } from '../core/pen.ts';
import { carving, CARVING_TITLES, STORY, type CarvingName } from '../world/carvings.ts';
import { LampPage, type LampView } from './lampPage.ts';
import type { Page } from './pages.ts';
import type { OwnPages } from './songbook.ts';

const page = (name: CarvingName, text: string, hint: string): Page => ({ name: `stone-${name}`, chapter: 'carvings', title: CARVING_TITLES[name], text, hint });
/** In the order of the story. */
export const STONE_PAGES: readonly Page[] = [
  page('arrival', 'They came down from the sky, each in a seed of light. One has just opened, and the people in it look around. Somebody with moss on their back is there already, and stays where they are.', 'Not far from where your visits begin, a flat stone leans back, as if it were looking up. Keep it company on a clear night, until something falls.'),
  page('mist', 'A mist-strider goes ahead, and they follow with their glowing flowers, the smallest at the end. It knew every way through the ponds. They had nothing to give for it but a little light.', 'In the Lowfen stands a stone that nobody would look at twice. Go to see it when you can hardly see it.'),
  page('rain', 'It rains, and there is room below a single leaf for everybody: a large one with a meadow on its back, a small one, and two in cloaks. Nobody seems to mind that it goes on for a while.', 'On the terraces, a broad gray stone looks like any other. Dry stones keep things to themselves.'),
  page('tree', 'They plant something that is hardly taller than they are. In the rock below, its roots have found the crystals already. Go outside and look what has become of it.', 'Behind the falling water, a smooth stone listens to the crystals. One voice is not enough for it. It would like to hear several.'),
  page('song', 'One of them sings, and the great tree answers with all its lights. So this is how the song began. The others still know their pieces of it, long after the first voice has gone.', 'Out on the heath, far from the ring, a tall stone stands by itself. It has waited a long time for a voice.'),
  page('deep', 'Down there lived somebody who had never seen the sky. So they swam down, and brought a light along. It must have liked that: a small moon still shines behind each of its eyes.', 'Below the roots of the elder, where rain never falls, somebody has put up a stone. Small lights come to it, but only while nothing moves.'),
  page('farewell', 'They ride away on the great ray, and they don\'t look sad. Their lights have come down again and stayed with whatever grows here. Think of them when it gets dark, and everything begins to glow.', 'The last one stands higher than any path leads. When you know the other six, look up at the sky above the place where your visits begin.'),
];

/** When a picture can be seen again. */
const AGAIN: Readonly<Record<CarvingName, string>> = {
  arrival: 'Its lines light up again whenever a star falls.', mist: 'It comes back on every misty morning.', rain: 'It comes back whenever the stone is wet.', tree: 'It comes back when the crystals sing.',
  song: 'It comes back when somebody hums beside it.', deep: 'It comes back to those who sit down with it.', farewell: 'It comes back on every clear evening.',
};

const nameOf = (page: string): CarvingName => page.slice(6) as CarvingName;

/** The outline of a stone that stands in the middle of the page. No two are alike. */
const slab = (p: Pen, i: number, wide = 47, top = 7, foot = 95): Pen => {
  const w = wide - ((i * 5) % 7), s = [3, -4, 5, -2, 6, -5, 2][i % 7], h = (k: number) => foot - (foot - top) * k;
  p.loop([80 - w, h(0)], [80 - w * 1.02, h(0.3)], [80 - w * 0.95 + s * 0.4, h(0.64)], [80 - w * 0.72 + s, h(0.9)], [80 - w * 0.3 + s, h(1)], [80 + w * 0.34 + s, h(0.985)], [80 + w * 0.76 + s * 0.8, h(0.87)], [80 + w * 0.96, h(0.6)], [80 + w * 1.03, h(0.28)], [80 + w * 0.99, h(0)], [80 + w * 0.4, h(-0.022)], [80 - w * 0.4, h(-0.018)]);
  return p;
};

/** A stone with nothing on it, and what it waits for. */
const blank = (name: CarvingName, i: number): Pen => {
  const p = new Pen(), across = (y: number, a: number, b: number, k: number) => p.line(...Array.from({ length: 11 }, (_, j): P => [a + ((b - a) * j) / 10, y + Math.sin(j * 1.35 + k) * 1.7]));
  p.at(40 * 0.28 + 11, 21, 0.72);
  slab(p, i).thin();
  // Cracks, and lichen.
  const q = (x: number, y: number): P => [i % 2 ? 160 - x : x, y + ((i * 7) % 9) - 4];
  p.line(q(52, 86), q(57, 76), q(54, 66)).line(q(57, 76), q(63, 72)).line(q(107, 26), q(103, 34), q(105, 42));
  for (const [x, y, r] of [[101, 72, 5], [108, 65, 2.6], [67, 30, 4], [60, 36, 2.2]]) { const [u, v] = q(x, y); p.arc(u, v, r, r * 0.78, 30 + i * 40, 290 + i * 40).arc(u, v, r * 0.5, r * 0.36, 160 + i * 40, 350 + i * 40); }
  p.at().thin(false).line([6, 92], [26, 90], [46, 91.4]).line([113, 91], [134, 89.6], [155, 91.6]);
  switch (name) {
    case 'arrival': {
      for (const [x, y, l] of [[34, 8, 22], [64, 4, 13], [136, 10, 26], [118, 5, 11], [152, 34, 14]]) p.line([x, y], [x - l * 0.45, y + l * 0.36], [x - l, y + l * 0.86]).dot(x - l, y + l * 0.86, 0.9);
      p.thin();
      for (const [x, y] of [[14, 14], [46, 9], [92, 9], [106, 15], [146, 8], [20, 46], [140, 50], [30, 64]]) p.edge([x - 1.6, y], [x + 1.6, y]).edge([x, y - 1.6], [x, y + 1.6]);
      return p.thin(false).grass(22, 91, 4, 9).grass(142, 91, 3, 8);
    }
    case 'mist':
      for (const [y, a, b, k] of [[40, 8, 74, 0], [52, 60, 152, 1.4], [63, 4, 98, 2.6], [74, 46, 156, 0.7], [83, 10, 112, 3.4]]) across(y, a, b, k);
      p.thin();
      for (const [y, a, b, k] of [[45, 28, 104, 2], [57, 16, 60, 0.4], [69, 84, 146, 1.2], [79, 24, 84, 3]]) across(y, a, b, k);
      return p.thin(false).line([26, 90], [25, 70], [27, 54]).line([132, 90], [134, 72], [132, 58]).dot(27, 52, 1.6).dot(132, 56, 1.6);
    case 'rain':
      p.thin();
      for (let k = 0; k < 34; k++) { const x = 8 + ((k * 61.8) % 146), y = 4 + ((k * 37.3) % 68), l = 6 + (k % 3) * 2; if (x < 46 || x > 116 || y < 18) p.edge([x + l * 0.16, y], [x - l * 0.16, y + l]); }
      return p.rings(26, 95, 8, 2).rings(136, 95, 7, 2).thin(false).dot(58, 44, 1).dot(94, 52, 1).dot(76, 38, 1).line([58, 46], [57.4, 54], [58, 61]).line([94, 54], [94.6, 61], [94, 68]).line([76, 40], [75.6, 47], [76.2, 52]);
    case 'tree':
      for (const [x, h, w, k] of [[20, 44, 10, -7], [34, 26, 8, 4], [128, 34, 9, -5], [142, 50, 11, 6]]) p.edge([x - w / 2, 91], [x - w / 2 + k * 0.8, 91 - h * 0.84], [x + k, 91 - h], [x + w / 2 + k * 0.8, 91 - h * 0.8], [x + w / 2, 91]).edge([x + k, 91 - h], [x + k * 0.7 + 0.6, 91 - h * 0.72], [x + 0.8, 91]);
      p.thin();
      for (const [x, y, a] of [[13, 47, 180], [148, 41, 0], [38, 64, 60], [123, 57, 120]]) for (const r of [6, 10.5]) p.arc(x, y, r, r, a - 34, a + 34);
      return p.line([10, 8], [40, 14], [80, 8], [122, 13], [152, 7]).thin(false).line([48, 12], [50, 22], [49, 30]).line([112, 12], [110, 20], [111, 27]);
    case 'song':
      p.thin();
      for (const r of [10, 18, 26, 34]) p.arc(18, 60, r, r, -33, 33);
      p.thin(false).loop([12, 91], [13, 76], [16, 68], [21, 68], [24, 76], [25, 91]).arc(18.6, 61, 5);
      for (const [x, y] of [[126, 80], [136, 66], [146, 78]]) p.line([x, 91], [x + 1.4, (91 + y) / 2], [x, y]).thin().blossom(x, y - 4, 5, 8).thin(false);
      return p;
    case 'deep':
      across(8, 6, 154, 0.5); p.thin(); across(13, 22, 138, 2); p.thin(false);
      for (const [x, h, k] of [[14, 52, 1], [24, 38, -1], [136, 44, 1], [146, 60, -1]]) p.line([x - 1.6, 91], [x + 4 * k, 91 - h * 0.35], [x - 3 * k, 91 - h * 0.7], [x + 3 * k, 91 - h]).line([x + 1.8, 91], [x + 7 * k, 91 - h * 0.35], [x, 91 - h * 0.7], [x + 3 * k, 91 - h]);
      p.thin();
      for (const [x, y, r] of [[38, 30, 1.5], [41, 38, 2.2], [36, 45, 1.2], [120, 26, 1.8], [124, 35, 1.2], [118, 42, 2.4], [66, 47, 1.2], [90, 56, 1.4], [78, 66, 1.1], [98, 40, 1.3], [60, 62, 1.5]]) p.arc(x, y, r);
      return p.thin(false);
    case 'farewell': {
      p.arc(138, 66, 11, 11, -14, 194).line([116, 72], [138, 69.4], [158, 71]).thin();
      for (const a of [8, 34, 60, 86, 112, 138, 164]) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); p.edge([138 + c * 14.5, 66 - s * 14.5], [138 + c * 20, 66 - s * 20]); }
      p.line([117, 78], [136, 76], [156, 77.4]).thin(false);
      // One of the lamps up there.
      p.line([24, 91], [23, 66], [26, 52], [33, 46], [38, 51]).line([31.6, 63], [33, 55], [38, 51.4], [43, 55], [44.4, 63], [31.6, 63]).dot(38, 67, 1.5);
      return p.line([8, 97], [24, 99], [50, 97.6]).line([108, 98], [130, 99.4], [152, 97]);
    }
  }
};

const round = (v: number) => String(Math.round(v * 10) / 10);

/** The picture of a stone on paper. Its lines keep their two weights, and those that shine have a colour. */
const rubbing = (name: CarvingName, i: number): string => {
  const { strokes, areas } = carving(name), edge = slab(new Pen(), i, 55, 1.5, 97), k = 0.86, d = (points: readonly P[]) => `M${points.map(([x, y]) => `${round(80 + (x - 50) * k)} ${round(50.5 + (y - 50) * k)}`).join('L')}`;
  const widest = Math.max(...strokes.map((s) => s.wide)), lines = (light: boolean, fine: boolean) => strokes.filter((s) => s.light === light && s.wide < widest * 0.9 === fine).map((s) => d(s.points)).join('');
  return `<svg class="sketch rubbing" viewBox="0 0 160 100" aria-hidden="true"><path class="stone" d="${edge.bold}"/><path class="area" d="${areas.map((a) => `${d(a)}Z`).join('')}"/><path class="fine" d="${lines(false, true)}"/><path d="${lines(false, false)}"/><path class="fine light" d="${lines(true, true)}"/><path class="light" d="${lines(true, false)}"/></svg>`;
};

/** `known`: the stones that somebody has seen. The last page of the chapter is about the flowers that they carried. */
export class CarvingBook implements OwnPages {
  readonly still = 'to be seen';
  private readonly known: ReadonlySet<CarvingName>;
  private readonly lamps: LampPage;
  private readonly drawn = new Map<string, string>();

  constructor(known: ReadonlySet<CarvingName>, lamps: LampView) { this.known = known; this.lamps = new LampPage(lamps); }

  holds(name: string): boolean { return name.startsWith('stone-') || this.lamps.holds(name); }

  /** Nothing is said about a stone before somebody has seen its picture. */
  titled(name: string): boolean { return this.done(name); }

  done(name: string): boolean { return this.lamps.holds(name) ? this.lamps.done : this.known.has(nameOf(name)); }

  sketch(name: string): string {
    if (this.lamps.holds(name)) return this.lamps.sketch();
    const own = nameOf(name), i = STORY.indexOf(own), key = `${name}${this.done(name)}`;
    let svg = this.drawn.get(key);
    if (!svg) {
      if (this.done(name)) svg = rubbing(own, i);
      else { const pen = blank(own, i); svg = `<svg class="sketch" viewBox="0 0 160 100" aria-hidden="true"><path class="fine" d="${pen.fine}"/><path d="${pen.bold}"/></svg>`; }
      this.drawn.set(key, svg);
    }
    return svg;
  }

  words(p: Page): string { return this.lamps.holds(p.name) ? this.lamps.words : this.done(p.name) ? p.text : p.hint; }

  advice(name: string): string { return this.lamps.holds(name) ? this.lamps.advice : this.done(name) ? AGAIN[nameOf(name)] : 'This page fills by itself. You only have to be there at the right moment.'; }
}
