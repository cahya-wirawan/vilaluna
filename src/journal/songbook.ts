// The chapter of the journal about the song of the forest. Its pages are written as the notes hang in the air: on a vine, as
// high as one has to look to hum them. What the player has only heard is still a bud, what they have sung is open.
import { CONFIG } from '../config.ts';
import { pieceAt, SINGERS, type ForestSong, type Singer } from '../world/forestSong.ts';
import type { Page } from './pages.ts';
import { Pen, type P } from '../core/pen.ts';

const page = (singer: Singer | 'whole', title: string, text: string, hint: string): Page => ({ name: `song-${singer}`, chapter: 'song', title, text, hint });
/** In the order in which the pieces are sung. */
export const SONG_PAGES: readonly Page[] = [
  page('grazers', 'What the grazers sing', 'A low, round sound from somewhere below the moss. Whoever begins lifts their head first. The young one knows it too, only much higher.', 'Something hums to itself on the terraces, under a meadow of moss. Sit down close to it, and be still.'),
  page('stones', 'What the stones sing', 'Nobody has touched them. When someone sits quietly in their ring, one of them begins, another takes over, and the last note stays longer than it should.', 'On the high heath, a ring of tall neighbours is waiting for someone to sit down between them.'),
  page('striders', 'What the striders sing', 'It sounds like breath over a hollow reed, and carries far across the water. The others answer from wherever they happen to stand.', 'In the wetland somebody calls over the water, but only for people who have stopped moving.'),
  page('ray', 'What the great ray sings', 'So deep that you feel it before you hear it. It sings while it waits at the edge of the garden, and to those it carries.', 'At the edge of the garden in the sky, the wind sometimes seems to have a voice. Sit there until it comes closer.'),
  page('cave', 'What the crystals sing', 'Clear and slow, and from all sides of the hall at once. Then the echo sings it again, and nobody can say which of them was first.', 'Behind the falling water it is never quite silent. Sit down in the middle of the hall, where it is dark.'),
  page('whole', 'The song of the forest', 'Five voices, and each of them knew only its own part. Since you sang all of it to the great tree, the notes hang in its branches at night, the low ones low and the high ones high.', 'Five can sing a piece of something that is older than all of them. Put together, it belongs below the great fan tree, at night.'),
];

const partOf = (name: string): number => SINGERS.indexOf(name.slice(5) as Singer);

const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five'];

/** An open flower with five round petals. */
const flower = (x: number, y: number, r: number): P[] => Array.from({ length: 5 }, (_, i) => ([[-23, 0.98], [0, 1.06], [23, 0.98], [36, 0.6]] as const).map(([turn, k]): P => { const a = ((i * 72 + turn - 90) * Math.PI) / 180; return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k]; })).flat();

/** A vine across the page, and notes that hang from it. `parts`: which pieces, and what the player knows of each. */
const notation = (parts: { at: number; state: 'no' | 'heard' | 'sung' }[]): string => {
  const whole = parts.length > 1, vine = new Pen(), starts: string[] = [], left = whole ? 10 : 27, wide = (whole ? 142 : 108) / parts.length, r0 = whole ? 1.9 : 4.4;
  const top = (x: number) => 15 + 2.6 * Math.sin(x * 0.055 + 0.6), high = (note: number) => 91 - note * 7.6;
  vine.line(...Array.from({ length: 11 }, (_, i): P => [3 + i * 15.4, top(3 + i * 15.4)]));
  for (const [x, a] of whole ? [[24, 118], [76, 66], [133, 112]] : [[14, 128], [52, 74], [101, 108], [148, 60]]) vine.fan(x, top(x), a, 8.5, 110, 2);
  let time = 0;
  parts.forEach(({ at, state }, n) => {
    const piece = pieceAt(at, whole ? CONFIG.song.tree.all : undefined), { notes, lasts } = piece, x0 = left + n * wide, spots = notes.map((note, i): P => [x0 + (piece.starts[i] / piece.starts.at(-1)!) * wide * (whole ? 0.76 : 1), high(note)]);
    vine.thin();
    spots.forEach(([x, y], i) => {
      const r = r0 * (0.72 + 0.28 * Math.min(2, lasts[i] / lasts[1]));
      if (state === 'no') { const l = 5 + ((i * 7 + n * 3) % 5) * 1.6; vine.line([x, top(x)], [x - 0.8, top(x) + l * 0.6], [x + 0.5, top(x) + l]); return; }
      vine.line([x, top(x)], [x - 0.7, (top(x) + y) / 2], [x, y - r]);
      const bud = new Pen();
      if (state === 'sung') { bud.loop(...flower(x, y, r * 1.35)).thin().arc(x, y, r * 0.3); if (!whole) for (let k = 0; k < 5; k++) { const a = ((k * 72 - 90) * Math.PI) / 180; bud.edge([x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5], [x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 1.02]); } }
      else bud.loop([x, y - r * 1.1], [x + r * 0.78, y + r * 0.1], [x, y + r], [x - r * 0.78, y + r * 0.1]).thin().line([x - r * 0.6, y - r * 0.3], [x, y + r * 0.3], [x + r * 0.6, y - r * 0.3]);
      starts.push(`<g class="tone ${state}" style="--own:${CONFIG.song.pieces[at].colour};--at:${(time + piece.starts[i]).toFixed(2)}s;--lasts:${(lasts[i] + 0.5).toFixed(2)}s"><path d="${bud.bold}"/><path class="fine" d="${bud.fine}"/></g>`);
      // The way from one note to the next, as the beads show it in the air.
      const next = spots[i + 1];
      if (next && !whole) for (const k of [0.3, 0.5, 0.7]) { const e = k * k * (3 - 2 * k); vine.dot(x + (next[0] - x) * k, y + (next[1] - y) * e, 0.55); }
    });
    vine.thin(false);
    time += piece.seconds;
  });
  return `<svg class="sketch song${whole ? ' whole' : ''}" viewBox="0 0 160 100" aria-hidden="true"><path class="fine" d="${vine.fine}"/><path d="${vine.bold}"/>${starts.join('')}</svg>`;
};

/** Pages that fill in another way than with pictures from photo mode. */
export interface OwnPages {
  /** This page is one of them. */
  holds(name: string): boolean;
  /** Its title may be read. */
  titled(name: string): boolean;
  /** The player has done what the page is about. */
  done(name: string): boolean;
  /** What stands on it now, as an SVG image. */
  sketch(name: string): string;
  words(p: Page): string;
  /** What there is to do, or what has been done. */
  advice(name: string): string;
  /** What is left to do as long as it is empty, for screen readers. */
  readonly still: string;
  /** They can be listened to. */
  readonly music?: Playable;
}

export interface Playable {
  /** There is something to listen to on this page. */
  sounds(name: string): boolean;
  /** Sound has begun. Before that, nothing can be heard. */
  readonly audible: boolean;
  play(name: string): void;
  /** Runs while the book is open. True if it has just come to the end. */
  update(dt: number): boolean;
  stop(): void;
}

/** What the songbook needs from the game. */
export interface Choir {
  readonly song: ForestSong;
  /** Sound has begun. Before that, nothing can be heard. */
  readonly audible: boolean;
  /** Sings these pieces of the song, one after the other. Returns the seconds that it takes, with the breath before the first note. */
  recite(parts: readonly number[]): number;
  /** That is enough. `cut`: also what still sounds. */
  hush(cut: boolean): void;
}
/** Seconds between the button and the first note. */
export const BREATH = 0.35;

export class Songbook implements OwnPages, Playable {
  readonly still = 'to be sung';
  readonly music: Playable = this;
  private readonly choir: Choir;
  /** What is written on the key for something, if there is one. */
  private readonly key: (what: 'sit' | 'hum') => string | null;
  /** Seconds that whatever is being played goes on for. */
  private left = 0;

  constructor(choir: Choir, key: (what: 'sit' | 'hum') => string | null) { this.choir = choir; this.key = key; }

  holds(name: string): boolean { return name.startsWith('song-'); }

  private state(part: number): 'no' | 'heard' | 'sung' {
    const { song } = this.choir, who = SINGERS[part];
    return song.shared.has(who) ? 'sung' : song.heard.has(who) ? 'heard' : 'no';
  }

  /** The page has a title once the player has heard what it is about. */
  titled(name: string): boolean { const part = partOf(name); return part < 0 ? this.choir.song.heard.size > 0 : this.state(part) !== 'no'; }

  /** The player has done what the page is about. */
  done(name: string): boolean { const part = partOf(name); return part < 0 ? this.choir.song.whole > 0 : this.state(part) === 'sung'; }

  sketch(name: string): string {
    const part = partOf(name);
    return notation((part < 0 ? SINGERS.map((_, at) => at) : [part]).map((at) => ({ at, state: this.state(at) })));
  }

  words(p: Page): string { return this.done(p.name) || (partOf(p.name) >= 0 && this.titled(p.name)) ? p.text : p.hint; }

  /** What there is to do, or what has been done. */
  advice(name: string): string {
    const { song } = this.choir, part = partOf(name), sit = this.key('sit'), hum = this.key('hum'), n = song.shared.size;
    if (part < 0) return song.whole > 1 ? `You have sung it ${song.whole === 2 ? 'twice' : `${song.whole} times`}.` : song.whole ? 'You have sung it once. On any other night, the tree would like to hear it again.' : song.complete ? `You know all of it. Go to the tree when it is dark, and sit down${sit ? ` with ${sit}` : ''}.` : n ? `You can sing ${NUMBERS[n]} of its five pieces.` : 'You can sing none of its five pieces yet.';
    const state = this.state(part);
    if (state === 'sung') return 'You know it by heart.';
    if (state === 'heard') return `You have heard it. Sit down with them again, ${hum ? `hold ${hum}` : 'hum'}, and follow the lights with your eyes.`;
    return sit ? `${sit} sits down. After that, only wait.` : 'Sit down. After that, only wait.';
  }

  sounds(name: string): boolean { const part = partOf(name); return part < 0 ? this.choir.song.whole > 0 : this.state(part) !== 'no'; }

  get audible(): boolean { return this.choir.audible; }

  play(name: string): void {
    const part = partOf(name);
    this.stop();
    this.left = this.choir.recite(part < 0 ? SINGERS.map((_, at) => at) : [part]);
  }

  update(dt: number): boolean {
    if (this.left <= 0) return false;
    this.left -= dt;
    if (this.left > 0) return false;
    this.choir.hush(false);
    return true;
  }

  stop(): void {
    if (this.left > 0) this.choir.hush(true);
    this.left = 0;
  }
}
