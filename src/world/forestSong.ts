// The song of the forest: who sings when, which notes the player has found, and what comes of it. Every singer waits for
// someone who sits still, sings its piece, and then listens. There are no wrong notes: the voice leans toward the one that comes
// next, and more so the longer somebody searches. Knows nothing of graphics or sound, so that it can be tested by itself.
import { CONFIG } from '../config.ts';

const S = CONFIG.song, NOTES = 8;

export type Singer = 'grazers' | 'stones' | 'striders' | 'ray' | 'cave';
/** A piece of the song, at a certain speed. Times in seconds from its first note. */
export interface Piece { readonly singer: Singer; /** Its place in the song. */ readonly at: number; readonly notes: readonly number[]; readonly starts: readonly number[]; readonly lasts: readonly number[]; readonly seconds: number }
/** quiet: nothing is going on. sings: a singer has begun. listens: its notes hang in the air. joins: they have been found, and it answers. all: everybody sings. */
export type Stage = 'quiet' | 'sings' | 'listens' | 'joins' | 'all';
/** new: a singer sings to someone. again: once more, because they are quiet. answer: together with them. tree: the great tree recalls a piece. echo: its singer answers from far away. all: everybody sings. */
export type Why = 'new' | 'again' | 'answer' | 'tree' | 'echo' | 'all';

/** What the song has to know about the player, in every frame. */
export interface Moment {
  /** How still they sit, 0..1. */
  still: number;
  /** Singers that they can hear, and whether each is free to sing. */
  near: ReadonlyMap<Singer, boolean>;
  /** They are below the great tree, and it is night. */
  tree: boolean;
  night: boolean;
  /** Degrees that they look up. */
  up: number;
  humming: boolean;
}

export const pieceAt = (at: number, beat = S.pieces[at].beat): Piece => {
  const { singer, notes, beats } = S.pieces[at], starts: number[] = [];
  let time = 0;
  for (const b of beats) { starts.push(time); time += b * beat; }
  return { singer: singer as Singer, at, notes, starts, lasts: beats.map((b) => b * beat), seconds: time };
};
export const SINGERS: readonly Singer[] = S.pieces.map((p) => p.singer as Singer);
export const pieceOf = (singer: Singer): Piece => pieceAt(SINGERS.indexOf(singer));

/** Degrees that one looks up to hum a note, for someone who looks straight ahead when it begins. */
export const heightOf = (note: number): number => S.middleDeg + (note - (NOTES - 1) / 2 - 1) * S.noteDeg;

export class ForestSong {
  /** Somebody begins to sing. The first note comes after `lead` seconds. */
  onSing: (piece: Piece, why: Why, lead: number) => void = () => {};
  /** They have come to a note. */
  onNote: (piece: Piece, index: number, why: Why) => void = () => {};
  /** The player has found a note. */
  onFound: (piece: Piece, index: number) => void = () => {};
  /** The player has heard a piece to its end. */
  onHeard: (piece: Piece, first: boolean) => void = () => {};
  /** The player has sung it back. */
  onShared: (piece: Piece, first: boolean) => void = () => {};
  /** The whole song has been sung, and everybody begins to sing it together. */
  onWhole: (first: boolean) => void = () => {};
  /** It is over, or nobody listens any more. */
  onEnd: () => void = () => {};
  /** Someone is below the tree at night, but does not know the whole song. */
  onTree: (missing: number) => void = () => {};
  readonly heard = new Set<Singer>();
  readonly shared = new Set<Singer>();
  /** How often the whole song has been sung. */
  whole = 0;
  /** Nobody sings, as while the guide shows other things. */
  asleep = false;
  stage: Stage = 'quiet';
  piece: Piece | null = null;
  /** How many of its notes the player has found. */
  found = 0;
  /** Degrees that all notes hang higher, because the player looked up when it began, or lower. */
  level = 0;
  /** The note that the player hums, or null while the song has nothing to do with it. */
  note: number | null = null;
  private why: Why = 'new';
  private lead = 0;
  private time = 0;
  /** The next note of whoever sings. */
  private next = 0;
  /** While the whole song is being sung: which piece comes now. It is kept when somebody stops in between. */
  private part = -1;
  private quietFor = 0;
  private awayFor = 0;
  private searched = 0;
  private held = 0;
  private repeats = 0;
  private told = -1;
  private readonly rests = new Map<Singer | 'tree', number>();

  /** The player knows all of it. */
  get complete(): boolean { return this.shared.size === SINGERS.length; }
  /** The whole song is being sung, piece by piece. */
  get atTree(): boolean { return this.part >= 0 && this.stage !== 'quiet'; }
  /** The note that is needed next, or null. */
  get wanted(): number | null {
    const { stage, piece } = this;
    return !piece || stage === 'all' ? null : stage === 'listens' ? piece.notes[this.found] : piece.notes[Math.max(0, this.next - 1)];
  }

  /** The player begins to hum. True if the song goes on, so that nobody else answers. */
  hum(m: Moment): boolean {
    if (this.stage !== 'quiet' || this.asleep) return this.stage !== 'quiet';
    if (this.tree(m)) return true;
    // Whoever has heard a piece and hums to its singer hears it once more.
    for (const [singer, free] of m.near) if (free && this.heard.has(singer) && !this.shared.has(singer)) { this.aim(m); this.start(pieceOf(singer), 'new'); return true; }
    return false;
  }

  /** The notes will hang where the player looks. */
  private aim({ up }: Moment): void {
    const [least, most] = S.levelDeg;
    this.level = Math.abs(up) < least ? 0 : Math.min(most, Math.max(-most, up));
  }

  /** Begins below the tree, if everything is known. */
  private tree(m: Moment): boolean {
    if (!m.tree || !m.night || !this.complete || (this.rests.get('tree') ?? 0) > 0) return false;
    this.aim(m);
    this.recall(Math.max(0, this.part));
    return true;
  }

  private recall(part: number): void {
    this.part = part;
    this.start(pieceAt(part, S.tree.beat), 'tree', 0.5);
  }

  private start(piece: Piece, why: Why, lead = S.lead): void {
    if (why !== 'tree') this.part = -1;
    if (why !== 'again') this.repeats = 0;
    this.sing(piece, why, lead);
    this.stage = 'sings';
    this.found = 0;
    this.awayFor = this.searched = 0;
  }

  private sing(piece: Piece, why: Why, lead: number): void {
    Object.assign(this, { piece, why, lead, time: 0, next: 0 });
    this.onSing(piece, why, lead);
  }

  /** Lets everything go. `rest`: seconds until this singer begins again. */
  private end(rest: number, who: Singer | 'tree' | undefined = this.part >= 0 ? 'tree' : this.piece?.singer): void {
    if (who) this.rests.set(who, rest);
    this.stage = 'quiet';
    this.piece = this.note = null;
    this.onEnd();
  }

  /** As if the first pieces had been sung to the tree already. It goes on from there. */
  resume(part: number): void { this.part = part; }

  /** Stops at once. */
  stop(): void {
    this.part = -1;
    if (this.stage !== 'quiet') this.end(0);
    this.rests.clear();
  }

  update(dt: number, m: Moment): void {
    if (this.asleep) { if (this.stage !== 'quiet') this.stop(); return; }
    for (const [who, left] of this.rests) if (left > 0) this.rests.set(who, left - dt);
    if (this.stage === 'quiet') { this.note = null; if (m.still >= S.still) this.invite(m); return; }
    this.time += dt;
    this.listen(dt, m);
    const { piece } = this;
    if (!piece) return;
    // Whoever walks away does not have to say so.
    this.awayFor = this.stage === 'all' || (this.part >= 0 ? m.tree : m.near.has(piece.singer)) ? 0 : this.awayFor + dt;
    if (this.awayFor > S.leaves) return this.end(S.rest.new);
    if (this.stage === 'listens') return this.wait(dt, m, piece);
    while (this.next < piece.notes.length && this.time >= this.lead + piece.starts[this.next]) this.onNote(piece, this.next++, this.why);
    // While the canyon still echoes, the tree already recalls the next piece.
    if (this.time < (this.why === 'echo' && this.part + 1 < SINGERS.length ? S.tree.pause : this.lead + piece.seconds)) return;
    if (this.stage === 'sings') {
      this.stage = 'listens';
      this.quietFor = 0;
      if (this.part >= 0) return;
      const first = !this.heard.has(piece.singer);
      this.heard.add(piece.singer);
      this.onHeard(piece, first);
    } else if (this.stage === 'joins') {
      if (this.part < 0) {
        const first = !this.shared.has(piece.singer);
        this.shared.add(piece.singer);
        this.end(S.rest.known);
        this.onShared(piece, first);
      } else if (this.part + 1 < SINGERS.length) this.recall(this.part + 1);
      else {
        this.stage = 'all';
        this.part = 0;
        this.onWhole(this.whole++ === 0);
        this.sing(pieceAt(0, S.tree.all), 'all', 1.6);
      }
    } else if (this.part + 1 < SINGERS.length) this.sing(pieceAt(++this.part, S.tree.all), 'all', 0);
    else { this.end(S.tree.rest); this.part = -1; }
  }

  /** Somebody sits still. Whoever is close and has not been heard yet sings first. */
  private invite(m: Moment): void {
    if (this.tree(m)) return;
    const free = [...m.near].filter(([who, ready]) => ready && (this.rests.get(who) ?? 0) <= 0).map(([who]) => who), one = free.find((s) => !this.shared.has(s)) ?? free[0];
    if (one) { this.aim(m); return this.start(pieceOf(one), 'new'); }
    const missing = SINGERS.length - this.shared.size;
    if (!m.tree || !m.night || !missing || this.told === missing) return;
    this.told = missing;
    this.onTree(missing);
  }

  /** The notes hang in the air. */
  private wait(dt: number, m: Moment, piece: Piece): void {
    this.quietFor = m.humming ? 0 : this.quietFor + dt;
    if (this.note === piece.notes[this.found] && this.held >= S.hold) {
      this.onFound(piece, this.found++);
      this.searched = this.held = 0;
      if (this.found < piece.notes.length) return;
      this.stage = 'joins';
      if (this.part >= 0) this.sing(pieceAt(this.part, S.tree.echo), 'echo', 0.35);
      else this.sing(piece, 'answer', S.breath + S.lead);
      return;
    }
    if (this.quietFor < S.patience) return;
    // They may have forgotten it, or they just like to sit here.
    if (this.part < 0 && !this.shared.has(piece.singer) && m.still >= S.still && m.near.get(piece.singer) && this.repeats++ < S.repeats) { this.aim(m); return this.start(piece, 'again'); }
    this.end(this.part >= 0 ? S.rest.new : this.shared.has(piece.singer) ? S.rest.known : S.rest.new);
  }

  /** Which note the player hums. It is the one that they look at, or the one that is needed if that is not far away. */
  private listen(dt: number, m: Moment): void {
    if (!m.humming || this.stage === 'all') { this.note = null; this.held = 0; return; }
    const { wanted, note } = this, up = m.up - this.level, off = (n: number) => Math.abs(up - heightOf(n)) / S.noteDeg, searching = this.stage === 'listens';
    if (searching) this.searched += dt;
    let now = note;
    if (wanted !== null && off(wanted) < S.lean + (searching ? S.leanGrows * this.searched ** 2 : 0)) now = wanted;
    // It holds on to a note until the look has clearly left it.
    else if (note === null || note === wanted || off(note) > 0.62) now = Math.min(NOTES - 1, Math.max(0, Math.round((up - heightOf(0)) / S.noteDeg)));
    this.held = now === note ? this.held + dt : 0;
    this.note = now;
  }

  /** What to keep for the next visit. */
  get kept(): { heard: Singer[]; shared: Singer[]; whole: number } { return { heard: [...this.heard], shared: [...this.shared], whole: this.whole }; }

  /** Takes over what was kept, as far as it is sound. Anything else is as if nothing had ever been heard. */
  restore(kept: unknown): void {
    const k = (kept ?? {}) as { heard?: unknown; shared?: unknown; whole?: unknown }, known = (v: unknown) => (Array.isArray(v) ? SINGERS.filter((s) => v.includes(s)) : []);
    this.stop();
    this.heard.clear();
    this.shared.clear();
    for (const s of known(k.shared)) { this.shared.add(s); this.heard.add(s); }
    for (const s of known(k.heard)) this.heard.add(s);
    this.whole = this.complete && Number.isInteger(k.whole) && Number(k.whole) > 0 ? Math.min(1e6, Number(k.whole)) : 0;
    this.told = -1;
  }
}
