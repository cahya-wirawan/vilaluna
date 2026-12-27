// The last page about those who lived here before: a small map of the canyon with every one of their lamp flowers that is awake, in
// the colour of its light. As long as all of them sleep, and nobody has found one to carry, there is only a bud on it.
import { Pen, type P } from '../core/pen.ts';
import { CONFIG } from '../config.ts';
import type { Lamps } from '../world/lamps.ts';
import { boundaryOutline, watercourse } from '../world/terrainShape.ts';
import type { Page } from './pages.ts';

const W = CONFIG.world, NAME = 'their-lamps';

export const LAMP_PAGE: Page = {
  name: NAME, chapter: 'carvings', title: 'Lamp flowers',
  text: 'They never built a lamp. Each of them carried a flower that glows at night, and planted others along the ways that they used to walk. The first ones may have grown from the seeds of light in which they had come.',
  hint: 'Near the place where your visits begin, a flower hangs its head and keeps its petals closed. It is not waiting for the sun. Nobody has said a word to it for a very long time.',
};

/** What the page needs to know. */
export type LampView = Pick<Lamps, 'old' | 'burning' | 'whole'> & { hand: Pick<Lamps['hand'], 'own' | 'goal'> };

/** From the canyon to the paper: north is up, and the visits begin at the lower edge. */
const SCALE = 0.315, put = (x: number, z: number): P => [62 + (x + 104) * SCALE, 5 + (z + 204) * SCALE];

/** Short pieces of a line, joined to long ones. */
const joined = (pieces: readonly (readonly [number, number, number, number])[]): P[][] => {
  const key = (x: number, z: number) => `${Math.round(x * 100)} ${Math.round(z * 100)}`, ends = new Map<string, number[]>(), left = new Set(pieces.keys()), lines: P[][] = [];
  pieces.forEach(([ax, az, bx, bz], i) => { for (const k of [key(ax, az), key(bx, bz)]) ends.set(k, [...(ends.get(k) ?? []), i]); });
  /** On from the end of a line, as far as it goes. */
  const follow = (line: P[]): P[] => {
    for (;;) {
      const [x, z] = line[line.length - 1], k = key(x, z), next = ends.get(k)?.find((i) => left.has(i));
      if (next === undefined) return line;
      left.delete(next);
      const [ax, az, bx, bz] = pieces[next];
      line.push(key(ax, az) === k ? [bx, bz] : [ax, az]);
    }
  };
  for (const [i, [ax, az, bx, bz]] of pieces.entries()) {
    if (!left.delete(i)) continue;
    const ahead = follow([[ax, az], [bx, bz]]), back = follow([[ax, az]]);
    lines.push([...back.slice(1).reverse(), ...ahead]);
  }
  return lines;
};

/** Every few points of a line, and its last one. */
const few = (line: readonly P[], step: number): P[] => line.filter((_, i) => i % step === 0 || i === line.length - 1);

/** The canyon as somebody would draw it who has walked around in it. It never changes. */
let canyon: Pen | undefined;
const map = (): Pen => {
  if (canyon) return canyon;
  const p = canyon = new Pen();
  for (const line of joined(boundaryOutline(4))) if (line.length > 12) p.line(...few(line, 3).map(([x, z]) => put(x, z)));
  p.thin();
  for (const stream of watercourse().streams) p.line(...few(stream.map((s): P => [s.x, s.z]), 9).map(([x, z]) => put(x, z)));
  for (const { x, z, rx, rz } of W.pools) p.arc(...put(x, z), Math.max(0.8, rx * SCALE), Math.max(0.6, rz * SCALE));
  return p;
};

/** One of the flowers on its bent stalk, open or still a bud. `x, y`: its foot. */
const flower = (p: Pen, x: number, y: number, k: number, open: boolean): Pen => {
  p.at(x, y, k).line([0, 0], [-1.6, -24], [1.4, -43], [9, -51.5], [17, -50], [20, -44])
    .line([-0.6, -2], [-7, -9], [-14, -9.4], [-20, -4]).line([-20, -4], [-12, -5], [-6, -3.6], [-0.6, -1]).line([0, -3], [6, -12], [12, -14], [18, -11]).line([18, -11], [11, -9.6], [5, -6], [0.4, -1]);
  // The green tips above it, and the petals.
  p.line([14.6, -39.4], [16.4, -43], [20, -44.6], [23.6, -43], [25.4, -39.4]);
  if (open) p.line([14.8, -41], [12.8, -36], [11.6, -31], [7.4, -26.4]).line([7.4, -26.4], [12, -26.6], [15.4, -29.6]).line([15.4, -29.6], [16.6, -25.4], [20, -22.4], [23.4, -25.4], [24.6, -29.6]).line([24.6, -29.6], [28, -26.6], [32.6, -26.4]).line([32.6, -26.4], [28.4, -31], [27.2, -36], [25.2, -41])
    .thin().line([15.4, -29.6], [16.4, -35], [17.6, -40]).line([24.6, -29.6], [23.6, -35], [22.4, -40]).line([20, -24.4], [20, -38]);
  else p.line([14.8, -41], [14, -35], [15, -28], [18.6, -22.6]).line([25.2, -41], [26, -35], [25, -28], [21.4, -22.6]).line([18.6, -22.6], [20, -25], [21.4, -22.6]).thin().line([20, -25], [18.4, -32], [18.6, -40]).line([20, -25], [21.8, -32], [21.6, -40]);
  return p.thin(false).at();
};

const hex = (c: { getHexString(): string }) => `#${c.getHexString()}`, one = (v: number) => String(Math.round(v * 10) / 10);
const svg = (kind: string, before: string, p: Pen, after: string) => `<svg class="sketch${kind}" viewBox="0 0 160 100" aria-hidden="true">${before}<path class="fine" d="${p.fine}"/><path d="${p.bold}"/>${after}</svg>`;

export class LampPage {
  private readonly lamps: LampView;
  private readonly drawn = new Map<string, string>();

  constructor(lamps: LampView) { this.lamps = lamps; }

  holds(name: string): boolean { return name === NAME; }

  /** Somebody has woken one of them, or carries one. */
  get done(): boolean { return this.lamps.hand.own || this.lamps.burning > 0; }

  get words(): string { return this.done ? LAMP_PAGE.text : LAMP_PAGE.hint; }

  get advice(): string {
    const { hand, whole } = this.lamps;
    if (!this.done) return 'This page fills by itself, one flower after the other.';
    if (whole) return 'All of them are awake.';
    return hand.own ? 'Some of them are still asleep. A voice wakes them, or a light that you bring.' : 'Some of them are still asleep, and wait for a voice too.';
  }

  sketch(): string {
    const { hand, old } = this.lamps, lit = old.filter((l) => l.lit), key = `${hand.own ? hex(hand.goal) : ''}|${lit.map((l) => `${l.name}${hex(l.goal)}`).join()}`;
    let drawing = this.drawn.get(key);
    if (drawing) return drawing;
    if (!this.done) drawing = svg('', '', flower(new Pen(), 66, 90, 1.45, false).thin().line([30, 92], [52, 90.4], [74, 91.4]).line([92, 91], [112, 90], [134, 91.6]).thin(false).grass(50, 91, 4, 13).grass(84, 91, 3, 10).grass(110, 91, 4, 8), '');
    else {
      const spots = lit.map((l) => { const [x, y] = put(l.x, l.z).map(one); return `<g class="burning" style="--own: ${hex(l.goal)}"><circle class="halo" cx="${x}" cy="${y}" r="6.4"/><circle cx="${x}" cy="${y}" r="2.3"/></g>`; }).join('');
      // The flower at the side wears the colour of the one that the visitor carries.
      const own = hand.own ? `<g class="burning" style="--own: ${hex(hand.goal)}"><circle class="halo" cx="38.6" cy="63.7" r="17"/><path d="M33.5 55.8L31.5 60.7L30.4 65.6L26.3 70.1L30.8 69.9L34.1 67.0L35.3 71.1L38.6 74.0L41.9 71.1L43.1 67.0L46.4 69.9L50.9 70.1L46.8 65.6L45.7 60.7L43.7 55.8L38.6 53.9Z"/></g>` : '';
      const p = new Pen(), m = map();
      flower(p, 19, 96, 0.98, true);
      p.bold += m.bold;
      p.fine += m.fine;
      drawing = svg(' lights', own, p, spots);
    }
    this.drawn.clear(); // the colours can become many
    this.drawn.set(key, drawing);
    return drawing;
  }
}
