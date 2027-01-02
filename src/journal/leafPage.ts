// The page about somebody's own parasol leaf. It shows the leaf as it looks from below, with all the colours that the journal has given
// it so far. Until they have one, there are three buds on the page, and a bare stalk between them.
import { Pen, type P } from '../core/pen.ts';
import type { SproutStage } from '../world/leafSeed.ts';
import { PAINT_FROM, PAINT_TO, paintLayers, type Shares } from './leafPaint.ts';
import { CHAPTERS, type Chapter, type Page } from './pages.ts';
import type { OwnPages } from './songbook.ts';

const NAME = 'ownleaf';
export const LEAF_PAGE: Page = {
  name: NAME, chapter: 'crown', title: 'Your leaf',
  text: 'It carries you through the air, and it knows what you have seen. Each field between its ribs belongs to a chapter of this journal, and fills with colour from the heart outward. Where no page is missing, the pattern is whole, and a drop of light hangs at the rim.',
  hint: 'At the very top of the great fan tree three leaves are rolled up as tight as buds, and a fourth stalk is bare. What belongs there has gone with the wind.',
};

/** What the page needs to know. */
export interface LeafView {
  /** They have a leaf that carries them. */
  own(): boolean;
  sprout(): { readonly stage: SproutStage; readonly seen: boolean };
  /** How many pages of each chapter there are, and how many of them are filled. */
  pages(): Readonly<Record<Chapter, readonly [filled: number, all: number]>>;
}

/** A journal in which somebody has collected for a while. The guide shows a leaf with its colours. */
export const SAMPLE: ReturnType<LeafView['pages']> = {
  animals: [10, 10], habits: [4, 6], family: [2, 4], plants: [11, 11], guests: [4, 8], places: [8, 11], lake: [2, 3], deep: [5, 9],
  crown: [6, 6], rocks: [6, 9], sky: [7, 9], seasons: [4, 9], dreams: [3, 3], secrets: [4, 7], carvings: [6, 9], song: [6, 6],
};

/** How much of each chapter is filled, 0..1. */
export const sharesOf = (pages: ReturnType<LeafView['pages']>): Shares => Object.fromEntries(Object.entries(pages).map(([name, [filled, all]]) => [name, all ? filled / all : 0]));

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'];
const TURN = Math.PI * 2, n = (v: number) => String(Math.round(v * 10) / 10);

/** The leaf itself: its rim with the notch, and its ribs. The heart is at 0, the rim at 100. */
const BLADE = (() => {
  const rim = (u: number): P => { const a = u * TURN, off = Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)) / 0.16, r = 100 * (1 + 0.035 * Math.cos(a * 17) + 0.03 * Math.sin(a * 2 + 1) - 0.3 * Math.exp(-off * off)); return [Math.sin(a) * r, Math.cos(a) * r]; };
  const p = new Pen().loop(...Array.from({ length: 102 }, (_, i) => rim(i / 102))).thin();
  for (let i = 0; i < 17; i++) { const [x, y] = rim(i / 17); p.line([x * 0.07, y * 0.07], [x * 0.5 - y * 0.012, y * 0.5 + x * 0.012], [x * 0.97, y * 0.97]); }
  return p;
})();

/** Seen from below, with the notch toward the reader. */
const painted = (shares: Shares): string => {
  const fades = new Map<string, string>(), shapes = paintLayers(shares).map(({ d, fill, fade, line, wide, alpha }) => {
    if (fade && !fades.has(fade.join())) fades.set(fade.join(), `leaf-${fade[0].slice(1)}`);
    return `<path d="${d}" opacity="${alpha}" ${line ? `stroke="${line}" stroke-width="${wide}"` : `stroke="none" fill="${fade ? `url(#${fades.get(fade.join())})` : fill}"`}/>`;
  }).join('');
  const defs = [...fades].map(([key, id]) => { const [a, b] = key.split(','); return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${PAINT_TO}" fx="0" fy="0"><stop offset="${n(PAINT_FROM / PAINT_TO)}" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`; }).join('');
  return `<svg class="sketch painted" viewBox="0 0 160 100" aria-hidden="true"><defs>${defs}</defs><g transform="translate(80 49) scale(0.46 -0.46)"><path class="blade" d="${BLADE.bold}"/>${shapes}<path class="ribs" d="${BLADE.fine}"/><circle class="heart" r="4.5"/></g></svg>`;
};

/** Three leaves that are rolled up, the bare stalk between them, and far away what is missing there. */
const waiting = (stage: SproutStage): string => {
  // `leaf`: how large the bud is for its stalk.
  const p = new Pen(), bud = (x: number, y: number, k: number, lean: number, leaf = 1) => {
    p.at(x, y, k).line([0, 0], [lean * 0.2, -16], [lean * 0.7, -32], [lean, -44]);
    if (leaf <= 0) { p.dot(lean, -45.4, 1.5).at(); return; }
    p.at(x + lean * k, y - 44 * k, k * leaf).loop([-0.6, 0], [-5, -9], [-5.4, -19], [-1, -33], [1.6, -38], [3.4, -31], [5.2, -19], [4.4, -8], [0.8, 0]);
    p.thin().line([-4.4, -7], [1, -13], [5, -21]).line([-5.4, -16], [-0.6, -22], [3.8, -30]).line([-3.4, -26], [0, -30], [2, -36]).thin(false).at();
  };
  bud(30, 92, 0.95, -3); bud(56, 90, 1.06, 2); bud(124, 91, 0.98, 3);
  bud(90, 91, 1, -1, stage === 'sown' ? 0.3 : stage === 'woken' ? 0.84 : 0);
  p.line([10, 93], [34, 91], [62, 92.4], [92, 91.2], [120, 92], [150, 90.6]);
  if (stage === 'sown' || stage === 'woken') return svg(p);
  // A small leaf with its seed, which the wind has carried away, or brings back.
  const [x, y, k] = stage === 'lost' ? [101, 15, 0.52] : [89, 22, 0.62];
  p.at(x, y, k).line([0, 22], [0.8, 10], [0, 0]).line([-15, 2], [-9, -5], [0, -7], [9, -5], [15, 2]).line([-15, 2], [-10, 0.4], [-5, 2.6], [0, 0.6], [5, 2.6], [10, 0.4], [15, 2]).dot(0, 24, 2.4).thin().line([0, -6], [-8, 0.4]).line([0, -6], [0, 0]).line([0, -6], [8, 0.4]).at();
  if (stage === 'lost') p.line([84, 41], [91, 36], [93, 29]).line([92, 45], [101, 41], [105, 33]).line([78, 32], [84, 28], [86, 21]);
  return svg(p);
};
const svg = (p: Pen) => `<svg class="sketch" viewBox="0 0 160 100" aria-hidden="true"><path class="fine" d="${p.fine}"/><path d="${p.bold}"/></svg>`;

export class LeafPage implements OwnPages {
  readonly still = 'to be grown';
  private readonly view: LeafView;
  /** The last drawing, and what it was about. It is needed twice, and takes a moment. */
  private last: readonly [key: string, drawing: string] = ['', ''];

  constructor(view: LeafView) { this.view = view; }

  holds(name: string): boolean { return name === NAME; }
  titled(): boolean { return this.view.own(); }
  done(): boolean { return this.view.own(); }
  words(p: Page): string { return this.done() ? p.text : p.hint; }

  advice(): string {
    if (!this.done()) {
      const { stage, seen } = this.view.sprout();
      if (stage === 'lost') return seen ? 'It is out there on the heath, as small as a hand. At night it shines.' : 'The way up begins at the foot of the tree.';
      return { along: 'The seed is with you, and pulls upward.', sown: 'The seed is back on its stalk. Now it waits for a voice.', woken: 'It has heard you, and grows. It opens in the morning, after one night.', open: 'Your leaf has opened up there, and the others with it.' }[stage];
    }
    const pages = this.view.pages(), whole = CHAPTERS.filter((c) => pages[c.name][0] >= pages[c.name][1]), left = CHAPTERS.filter((c) => !whole.includes(c)).map((c) => ({ c, misses: pages[c.name][1] - pages[c.name][0] })).sort((a, b) => a.misses - b.misses)[0];
    if (!left) return 'All sixteen patterns are whole, and the notch has turned to gold.';
    const { c, misses } = left;
    return `${NUMBERS[whole.length]} of its sixteen patterns ${whole.length === 1 ? 'is' : 'are'} whole. ${misses <= 3 ? `“${c.title}” only misses ${misses === 1 ? 'one more page' : `${misses === 2 ? 'two' : 'three'} more pages`}.` : 'Every page that you fill gives it more colour.'}`;
  }

  sketch(): string {
    const shares = this.done() ? sharesOf(this.view.pages()) : null, key = shares ? JSON.stringify(shares) : this.view.sprout().stage;
    if (this.last[0] !== key) this.last = [key, shares ? painted(shares) : waiting(this.view.sprout().stage)];
    return this.last[1];
  }
}
