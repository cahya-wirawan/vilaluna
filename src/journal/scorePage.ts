// A page of the journal that writes itself: what the player's garden plays. It shows the garden from above, and that is all there is
// to read, for the ground is its sheet of music. While somebody listens to it, each plant lights up as it sounds.
import { Pen, type P } from '../core/pen.ts';
import { CONFIG } from '../config.ts';
import { sounds, walkOf, type Bed, type Member, type Reading } from '../world/gardenScore.ts';
import type { Page } from './pages.ts';
import type { OwnPages, Playable } from './songbook.ts';

const G = CONFIG.gardenSong, NAME = 'score';
export const SCORE_PAGE: Page = {
  name: NAME, chapter: 'guests', title: 'What your garden plays',
  text: 'Seen from above, with the oldest plant in the middle. A light goes around it the way the sun does, and wherever it comes by, somebody sings. Those close to the middle have low voices, those at the edge high ones. After dark it is another song, though nobody has moved.',
  hint: 'One plant stands quietly in the grass. But where several have been planted a few steps from each other, something goes through their leaves now and then, as if each of them waited for somebody else to begin.',
};

/** What the page needs to know. */
export interface Orchestra {
  /** How often the player has heard a garden to the end. */
  readonly heard: number;
  /** The garden that it is about now, or null if there is none. */
  readonly shown: Bed | null;
  /** The light of a plant, as a colour for CSS. */
  hue(member: Member): string;
  /** Sound has begun. Before that, nothing can be heard. */
  readonly audible: boolean;
  recite(bed: Bed): Reading;
  hush(cut: boolean): void;
}

/** The middle of the page, and how far the edge of a garden is from it. */
const X = 80, Y = 50, R = 43;
const round = (x: number, y: number, r: number, bumps: number, deep: number, turn = 0): P[] => Array.from({ length: bumps * 2 }, (_, i) => { const a = turn + (i / bumps) * Math.PI, k = i % 2 ? 1 - deep : 1; return [x + Math.sin(a) * r * k, y - Math.cos(a) * r * k]; });

/** A plant as a bird would see it. The first stroke goes around it. */
const fromAbove = (species: string, x: number, y: number, own: number): Pen => {
  const p = new Pen(), a = own * Math.PI * 2, ray = (r0: number, r1: number, i: number, of: number): [P, P] => { const b = a + (i / of) * Math.PI * 2; return [[x + Math.sin(b) * r0, y - Math.cos(b) * r0], [x + Math.sin(b) * r1, y - Math.cos(b) * r1]]; };
  const rays = (n: number, r0: number, r1: number) => { for (let i = 0; i < n; i++) p.edge(...ray(r0, r1, i, n)); }, dots = (n: number, at: number, r: number) => { for (let i = 0; i < n; i++) p.dot(...ray(0, at, i, n)[1], r); };
  if (species === 'tree') { p.loop(...round(x, y, 6.4, 7, 0.13, a)).thin(); for (let i = 0; i < 7; i++) { const [q, s] = ray(2, 5, i, 7); p.line(q, [(q[0] + s[0]) / 2 + 0.5, (q[1] + s[1]) / 2], s); } p.dot(x, y, 1.1); }
  else if (species === 'blossom') { p.loop(...round(x, y, 6, 5, 0.3, a)).thin().dot(x, y, 1); dots(5, 3.6, 0.8); rays(5, 1.6, 2.6); }
  else if (species === 'lantern') { p.loop(...round(x, y, 6, 9, 0.07, a)).thin().dot(x, y, 1); rays(9, 1.6, 5.1); }
  else if (species === 'sail') { for (let i = 0; i < 3; i++) p.leaf(x, y, own * 360 + i * 120, 6.6, 2.7); }
  else if (species === 'globe') { p.loop(...round(x, y, 4, 8, 0.03, a)).thin(); dots(6, 2.3, 0.6); p.dot(x, y, 0.6); }
  else if (species === 'bell') { p.loop(...round(x, y, 4, 5, 0.34, a)).thin().dot(x, y, 0.9); }
  else if (species === 'fern') { p.loop(...round(x, y, 4.6, 8, 0.5, a)).thin(); rays(8, 0.8, 3.6); }
  else if (species === 'reed') { p.loop(...round(x, y, 2.4, 6, 0.1, a)).thin(); rays(5, 2.4, 4.8); }
  else if (species === 'cushion') { p.loop(...round(x, y, 4.3, 5, 0.06, a)).thin(); dots(5, 2.5, 0.55); p.dot(x, y, 0.55); }
  else if (species === 'rush') { for (let i = 0; i < 3; i++) p.dot(...ray(0, 1.9, i, 3)[1], 1.6); p.thin(); rays(3, 3.7, 4.8); }
  else { p.loop(...round(x, y, 4.4, 6, 0.44, a)).thin().dot(x, y, 1); rays(6, 1.5, 3); }
  return p;
};

const svg = (p: Pen, after = '') => `<svg class="sketch song garden" viewBox="0 0 160 100" aria-hidden="true"><path class="fine" d="${p.fine}"/><path d="${p.bold}"/>${after}</svg>`;
const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

export class ScorePage implements OwnPages, Playable {
  readonly still = 'to be heard';
  readonly music: Playable = this;
  private readonly orchestra: Orchestra;
  private readonly key: (what: 'hum') => string | null;
  private left = 0;
  /** When each plant sounds, in seconds, as the page shows it. */
  private times = new Map<Member['plant'], number[]>();

  constructor(orchestra: Orchestra, key: (what: 'hum') => string | null) { this.orchestra = orchestra; this.key = key; }

  holds(name: string): boolean { return name === NAME; }
  titled(): boolean { return this.orchestra.heard > 0; }
  done(): boolean { return this.orchestra.heard > 0; }
  words(p: Page): string { return this.done() ? p.text : p.hint; }

  advice(): string {
    const { heard, shown } = this.orchestra, hum = this.key('hum');
    if (!heard) return `${hum ? `${hum} hums` : 'Hum beside them'}. After that, leave the word to them.`;
    if (!shown) return 'Nothing plays at the moment. Three plants of your own, close together, are enough.';
    const n = shown.all.filter((p) => sounds(p, shown.heart)).length, many = `${NUMBERS[n] ?? n}`;
    return `${many[0].toUpperCase()}${many.slice(1)} plants play in it.${heard > 1 ? ` You have heard it ${heard === 2 ? 'twice' : `${heard} times`}.` : ''}`;
  }

  sketch(): string {
    const { heard, shown } = this.orchestra, p = new Pen().thin();
    // Three rings, as if drawn by hand: how high somebody sings there.
    for (const [i, k] of [0.34, 0.67, 1].entries()) p.line(...Array.from({ length: 25 }, (_, j): P => { const a = 0.35 + i * 1.22 + j * 0.257, r = R * k * (1 + 0.012 * Math.sin(a * 2 + i) - 0.0011 * j); return [X + Math.cos(a) * r, Y - Math.sin(a) * r]; }));
    if (!heard || !shown) {
      p.thin(false);
      // Something has been planted here, and nobody knows yet what it is.
      for (const [x, y] of heard ? [] : [[X, Y], [X + 19, Y - 12], [X - 24, Y - 17], [X - 11, Y + 24], [X + 30, Y + 18]] as P[]) p.line([x, y + 3], [x - 0.3, y], [x, y - 2]).line([x, y - 1], [x - 2.2, y - 3.6], [x - 4, y - 3.4], [x - 2.6, y - 1.6], [x, y - 1]).line([x, y - 1.4], [x + 2, y - 4.4], [x + 3.8, y - 4.4], [x + 2.6, y - 2.2], [x, y - 1.4]);
      return svg(p);
    }
    const { heart, all } = shown, put = (m: Member): P => [X + ((m.x - heart.x) / G.within) * (R - 2), Y + ((m.z - heart.z) / G.within) * (R - 2)], walk = walkOf(shown), parts: string[] = [];
    // The way of the light, from plant to plant.
    if (walk.stops.length > 2 && walk.stops.length < 17) p.loop(...walk.stops.map((s) => put(s.voices[0].member)));
    const fine = all.length <= 30;
    for (const m of all) {
      if (!sounds(m, heart)) { const [x, y] = put(m); p.dot(x, y, 0.8); continue; }
      const glyph = fromAbove(m.species, ...put(m), m.own), play = (this.times.get(m.plant) ?? []).map((at) => `sounding 1.3s ease-out ${at.toFixed(2)}s`).join(',') || 'none';
      parts.push(`<g class="tone sung${m === heart ? ' heart' : ''}" style="--own:${this.orchestra.hue(m)};--play:${play}"><path d="${glyph.bold}"/>${fine ? `<path class="fine" d="${glyph.fine}"/>` : ''}</g>`);
    }
    return svg(p, parts.join(''));
  }

  // ------------------------------------------------------------ to listen to

  sounds(): boolean { return this.done() && this.orchestra.shown !== null; }
  get audible(): boolean { return this.orchestra.audible; }

  play(): void {
    const { shown } = this.orchestra;
    this.stop();
    if (!shown) return;
    const { seconds, notes } = this.orchestra.recite(shown);
    this.left = seconds;
    this.times = new Map();
    for (const n of notes) this.times.set(n.member.plant, [...(this.times.get(n.member.plant) ?? []), n.at + 0.1]);
  }

  update(dt: number): boolean {
    if (this.left <= 0 || (this.left -= dt) > 0) return false;
    this.orchestra.hush(false);
    return true;
  }

  stop(): void {
    if (this.left > 0) this.orchestra.hush(true);
    this.left = 0;
  }
}
