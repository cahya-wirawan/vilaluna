// The field journal to look at: a large leaf that opens along its midrib. On its left half are the pages of a chapter, on the
// right one of them. By day it is a green leaf, after dark the drawings on it make their own light. Most chapters are filled with
// pictures, one with what the carved stones have shown, and the last one with the song of the forest.
import { hands } from '../core/hands.ts';
import { keyOf } from '../core/settings.ts';
import { el } from '../ui/dom.ts';
import type { Journal, Kept } from './journal.ts';
import { CHAPTERS, PAGES, type Chapter, type Page } from './pages.ts';
import { sketch } from './sketches.ts';
import { STONE_PAGES } from './carvingBook.ts';
import { LAMP_PAGE } from './lampPage.ts';
import { LEAF_PAGE } from './leafPage.ts';
import { SCORE_PAGE } from './scorePage.ts';
import { SONG_PAGES, type OwnPages, type Playable } from './songbook.ts';

/** More pages than this stand closer together on their sheet. */
const ROOMY = 9;
const EVERY = [...STONE_PAGES, ...PAGES, LAMP_PAGE, SCORE_PAGE, LEAF_PAGE, ...SONG_PAGES], ALL: readonly Page[] = CHAPTERS.flatMap((c) => EVERY.filter((p) => p.chapter === c.name));

/** The leaf, on 1000 by 640: its scalloped edge, and a vein to every notch in it. Between the midrib and the edge the veins fade, so that nothing runs through the words. */
const LEAF = (() => {
  const LOBES = 11, n = (v: number) => v.toFixed(1), soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.31;
  // The right half from the tip at the top to the stem, a little narrower toward the stem.
  const plain = Array.from({ length: 721 }, (_, i): [number, number] => { const a = (0.5 - i / 720) * Math.PI, y = 320 - 312 * soft(Math.sin(a)); return [488 * soft(Math.cos(a)) * (1 - 0.035 * (y / 640) ** 2), y]; });
  const way = [0];
  for (let i = 1; i < plain.length; i++) way.push(way[i - 1] + Math.hypot(plain[i][0] - plain[i - 1][0], plain[i][1] - plain[i - 1][1]));
  /** Even scallops all along it, with a notch between two of them. */
  const edge = plain.map(([x, y], i): [number, number] => {
    const [p, q] = [plain[Math.max(0, i - 1)], plain[Math.min(720, i + 1)]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, out = 8 * Math.abs(Math.sin((way[i] / way[720]) * LOBES * Math.PI)) ** 0.7 - 2;
    return [Math.max(0, x + ((q[1] - p[1]) / l) * out), y - ((q[0] - p[0]) / l) * out];
  });
  const side = (s: number) => edge.map(([x, y]) => `${n(500 + s * x)} ${n(y)}`), notch = Array.from({ length: LOBES - 1 }, (_, i) => edge[way.findIndex((w) => w >= (way[720] * (i + 1)) / LOBES)]);
  const veins = notch.map(([x, y], i) => { const from = 70 + (i / (LOBES - 2)) * 530; return [-1, 1].map((s) => `M500 ${n(from)}Q${n(500 + s * x * 0.45)} ${n(from - 20 + (y - from) * 0.3)} ${n(500 + s * x)} ${n(y)}`).join(''); }).join('');
  return `<svg class="blade" viewBox="0 0 1000 640" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="vein-fade" gradientUnits="userSpaceOnUse" x1="0" x2="1000">${([[0, 1], [0.02, 0.9], [0.065, 0], [0.44, 0], [0.485, 0.9], [0.515, 0.9], [0.56, 0], [0.935, 0], [0.98, 0.9], [1, 1]]).map(([o, v]) => `<stop offset="${o}" stop-color="#fff" stop-opacity="${v}"/>`).join('')}</linearGradient>
    <mask id="vein-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="640"><rect width="1000" height="640" fill="url(#vein-fade)"/></mask></defs>
    <path class="outline" d="M${side(1).join('L')}L${side(-1).reverse().join('L')}Z"/>
    <g mask="url(#vein-mask)"><path class="veins" d="${veins}"/></g><path class="rib" d="M500 2C498.6 200 498 420 498 640L502 640C502 420 501.4 200 500 2Z"/></svg>
    <svg class="stem" viewBox="0 0 60 80" aria-hidden="true"><path d="M30 0C30 28 24 46 40 74"/></svg>`;
})();

export class Book {
  readonly element = el('section', 'journal');
  /** The reader has had enough. */
  onClose: () => void = () => {};
  private readonly journal: Journal;
  /** The title of an empty page is there already if the reader knows what it is about. */
  private readonly known: (page: string) => boolean;
  /** Chapters that fill in their own way. */
  private readonly own: readonly OwnPages[];
  private readonly tabs = el('div', 'tabs');
  private readonly plates = el('div', 'plates');
  private readonly page = el('article', 'page');
  /** Plays the piece of the page, or lets it end. */
  private listen: HTMLButtonElement | null = null;
  private playing = false;
  private at: Page = PAGES[0];
  /** Someone else turns the pages: the guide. Then it takes no keys. */
  private quiet = false;
  /** Buttons of the gamepad that are down. */
  private down = new Set<number>();

  constructor(journal: Journal, known: (page: string) => boolean, ...own: readonly OwnPages[]) {
    this.journal = journal;
    this.known = known;
    this.own = own;
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-label', 'Field journal');
    const leaf = el('div', 'leaf', LEAF), contents = el('div', 'contents'), title = el('h2');
    title.textContent = 'Field journal';
    this.tabs.setAttribute('role', 'tablist');
    // Where the journal is one long column, the way out has to be at its top as well.
    const out = el('button', 'quiet out');
    out.type = 'button';
    out.textContent = 'Close';
    out.addEventListener('click', () => this.onClose());
    contents.append(out, title, this.tabs, this.plates);
    leaf.append(contents, this.page);
    this.element.append(leaf);
    for (const c of CHAPTERS) {
      const tab = el('button', 'tab');
      tab.type = 'button';
      tab.textContent = c.title;
      tab.dataset.chapter = c.name;
      tab.setAttribute('role', 'tab');
      tab.addEventListener('click', () => this.turn(ALL.find((p) => p.chapter === c.name)!));
      this.tabs.append(tab);
    }
    this.element.addEventListener('pointerdown', (e) => { if (e.target === this.element) this.onClose(); });
    addEventListener('keydown', (e) => {
      if (!this.isOpen || this.quiet || e.metaKey || e.ctrlKey || e.altKey) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -this.columns, ArrowDown: this.columns }[e.code];
      if (e.code === 'Escape') this.onClose();
      else if (step) this.step(step);
      else return;
      e.preventDefault();
    });
    journal.onChange = () => { if (this.isOpen) this.draw(); };
  }

  get isOpen(): boolean { return !this.element.hidden; }

  /** How many pages stand side by side. The style sheet decides it by the width of the window. */
  private get columns(): number { return Math.max(2, getComputedStyle(this.plates).gridTemplateColumns.split(' ').length); }

  /** How many pages of each chapter are filled, and how many there are. The page about the leaf that they colour does not count. */
  get filled(): Record<Chapter, [number, number]> {
    const out = Object.fromEntries(CHAPTERS.map((c) => [c.name, [0, 0]])) as unknown as Record<Chapter, [number, number]>;
    for (const p of ALL) {
      if (p === LEAF_PAGE) continue;
      const count = out[p.chapter];
      count[1]++;
      if (this.ownerOf(p)?.done(p.name) ?? this.journal.has(p.name)) count[0]++;
    }
    return out;
  }

  /** `night`: by the light that it is read in. `at`: the page to begin with. */
  open(night: boolean, at?: string, quiet = false): void {
    this.quiet = quiet;
    this.at = ALL.find((p) => p.name === at) ?? this.at;
    this.element.classList.toggle('night', night);
    this.element.hidden = false;
    this.down = new Set(Array.from({ length: 17 }, (_, i) => i)); // what is pressed now has opened it
    this.draw();
    this.focus();
  }

  close(): void {
    this.sing(false);
    this.element.hidden = true;
    this.page.replaceChildren();
    this.plates.replaceChildren();
  }

  /** The light may change while it lies open. */
  light(night: boolean): void {
    this.element.classList.toggle('night', night);
  }

  /** Listens to a gamepad: the direction pad turns the pages, A plays a piece of the song, B and View close it. Runs every frame. */
  update(dt: number): void {
    if (!this.isOpen) return;
    for (const o of this.own) if (o.music?.update(dt)) this.sing(false);
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) return;
    const press = (n: number): boolean => { const on = pad.buttons[n]?.pressed ?? false, fresh = on && !this.down.has(n); if (on) this.down.add(n); else this.down.delete(n); return fresh; };
    for (const [n, step] of [[14, -1], [15, 1], [12, -this.columns], [13, this.columns]]) if (press(n)) this.step(step);
    if (press(0)) this.listen?.click();
    const [b, view] = [press(1), press(8)];
    if (b || view) this.onClose();
  }

  /** On by some pages, also into the next chapter. */
  step(by: number): void {
    const chapter = ALL.filter((p) => p.chapter === this.at.chapter), row = chapter.indexOf(this.at) + by;
    // Up and down stay on the sheet. Left and right leaf through all of it.
    const to = Math.abs(by) > 1 ? chapter[row] : ALL[ALL.indexOf(this.at) + by];
    if (to) this.turn(to);
  }

  private turn(to: Page): void {
    const same = to.chapter === this.at.chapter;
    this.sing(false);
    this.at = to;
    if (same) this.show(); else this.draw();
    this.focus();
  }

  private focus(): void {
    if (!this.quiet) this.plates.querySelector<HTMLElement>('.now')?.focus({ preventScroll: true });
  }

  private ownerOf(p: Page): OwnPages | undefined { return this.own.find((o) => o.holds(p.name)); }

  private titled(p: Page): boolean { return this.ownerOf(p)?.titled(p.name) ?? (this.journal.has(p.name) || this.known(p.name)); }

  private sketch(p: Page): string { return this.ownerOf(p)?.sketch(p.name) ?? sketch(p.name); }

  /** Plays the piece on this page while its notes light up, or stops. */
  sing(on: boolean): void {
    for (const o of this.own) o.music?.stop();
    if (on) this.ownerOf(this.at)?.music?.play(this.at.name);
    else if (!this.playing) return;
    this.playing = on;
    // What lights up when is only known now.
    const sheet = this.page.querySelector('.sheet');
    if (on && sheet && !this.journal.get(this.at.name)) sheet.innerHTML = this.sketch(this.at);
    sheet?.classList.toggle('sounding', on);
    if (this.listen) this.listen.textContent = on ? 'Stop' : 'Listen';
  }

  /** The sheet with all pages of a chapter. */
  private draw(): void {
    const { chapter } = this.at;
    this.element.dataset.chapter = chapter satisfies Chapter;
    for (const tab of this.tabs.children as HTMLCollectionOf<HTMLElement>) tab.setAttribute('aria-selected', String(tab.dataset.chapter === chapter));
    const pages = ALL.filter((p) => p.chapter === chapter);
    this.plates.classList.toggle('many', pages.length > ROOMY);
    this.plates.replaceChildren(...pages.map((p) => {
      const plate = el('button', 'plate'), kept = this.journal.get(p.name), owner = this.ownerOf(p);
      plate.type = 'button';
      plate.dataset.page = p.name;
      plate.setAttribute('aria-label', kept || owner?.done(p.name) ? p.title : this.titled(p) ? `${p.title}. Still ${owner?.still ?? 'empty'}` : 'An empty page');
      const sheet = el('span', 'sheet', kept ? '' : this.sketch(p)), name = el('span', 'name');
      if (kept) sheet.append(this.picture(kept));
      name.textContent = this.titled(p) ? p.title : '';
      plate.append(sheet, name);
      plate.addEventListener('click', () => { this.turn(p); this.page.scrollIntoView({ block: getComputedStyle(this.page.parentElement!).display === 'block' ? 'start' : 'nearest' }); });
      return plate;
    }));
    this.show();
  }

  private picture(kept: Kept): HTMLImageElement {
    const img = el('img');
    img.src = kept.url;
    img.alt = '';
    img.draggable = false;
    return img;
  }

  /** The page on the right. */
  private show(): void {
    const { at } = this, owner = this.ownerOf(at), music: Playable | undefined = owner?.music, kept = this.journal.get(at.name), words = (tag: 'h3' | 'p', text: string, name = '') => { const e = el(tag, name); e.textContent = text; return e; };
    for (const plate of this.plates.children as HTMLCollectionOf<HTMLElement>) {
      const now = plate.dataset.page === at.name;
      plate.classList.toggle('now', now);
      plate.tabIndex = now ? 0 : -1;
      if (now) plate.setAttribute('aria-current', 'page'); else plate.removeAttribute('aria-current');
    }
    const plate = el('div', 'sheet large', kept ? '' : this.sketch(at)), rows: HTMLElement[] = [plate], close = el('button', 'quiet close');
    if (kept) plate.append(this.picture(kept));
    if (this.titled(at)) rows.push(words('h3', at.title));
    if (kept) rows.push(words('p', at.text), words('p', `${kept.time.charAt(0).toUpperCase()}${kept.time.slice(1)} ${kept.where}, ${new Date(kept.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`, 'when'));
    else rows.push(words('p', owner ? owner.words(at) : at.hint), words('p', owner ? owner.advice(at.name) : this.advice(), 'when'));
    close.type = 'button';
    close.textContent = 'Close';
    close.addEventListener('click', () => this.onClose());
    const foot = el('div', 'foot');
    if (kept) {
      const save = el('button', 'quiet');
      save.type = 'button';
      save.textContent = 'Save picture';
      save.addEventListener('click', () => { const a = document.createElement('a'); a.href = kept.url; a.download = `vilaluna-${at.name.replace(/^at-/, '')}.jpg`; a.click(); });
      foot.append(save);
    }
    this.listen = null;
    if (music?.sounds(at.name)) {
      if (music.audible) {
        const listen = this.listen = el('button', 'quiet');
        listen.type = 'button';
        listen.textContent = 'Listen';
        listen.addEventListener('click', () => this.sing(!this.playing));
        foot.append(listen);
      } else rows.push(words('p', 'Once you are in the canyon, you can listen to it here.', 'when'));
    }
    foot.append(close);
    this.page.replaceChildren(...rows, foot);
  }

  /** How an empty page gets its picture, with the keys that the player has chosen. */
  private advice(): string {
    if (hands.touch) return 'Photo stops the time. Once you have it in the picture, choose Keep in journal.';
    const photo = keyOf('photo'), keep = keyOf('journal');
    return `${photo ? `${photo} opens photo mode.` : 'Open photo mode.'} Once you have it in the picture, ${keep ? `${keep} keeps it here` : 'choose Keep in journal'}.`;
  }
}
