// A postcard as people see it: the card with the link, for those who send it, and the picture in its frame, for those who have got one.
import { momentOf, type Postcard } from '../gift/postcard.ts';
import { frameOn } from '../gift/visiting.ts';
import { el } from './dom.ts';
import { CopyButton, local } from './link.ts';

/** For the loading screen and the welcome screen. */
export const CARD_NEWS = {
  coming: 'A friend has sent you a postcard. The canyon is on its way.',
  broken: 'This link to a postcard is damaged or not complete. Ask your friend to send it once more.',
  newer: 'This postcard comes from a newer version of Vilaluna. Close all its tabs and open the link again.',
} as const;

const button = (text: string, style: string, run: () => void): HTMLButtonElement => { const b = el('button', style); b.type = 'button'; b.textContent = text; b.addEventListener('click', run); return b; };

/** Lies over photo mode: the picture, what it says, and the link to send. */
export class PostcardSheet {
  readonly element = el('aside', 'postcard');
  onClose: () => void = () => {};
  private readonly picture = el('img');
  private readonly title = el('h2');
  private readonly link = el('input');
  private readonly copy = new CopyButton(this.link);

  constructor() {
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'A postcard');
    this.picture.alt = 'Your picture';
    const said = el('p'), small = el('p', 'small'), row = el('div', 'actions'), share = button('Share', 'quiet', () => void navigator.share?.({ title: 'Vilaluna', text: 'A postcard from a canyon on a moon far from here.', url: this.link.value }).catch(() => {}));
    said.textContent = 'Whoever opens this link stands where you are now, at this hour and in this weather.';
    small.textContent = local ? 'The game runs on your own computer, so this link only works here. A link from the page on the internet works everywhere.' : 'The link holds the place, the hour and the weather, and nothing about you. What you have planted stays in your own forest.';
    this.link.setAttribute('aria-label', 'Link to your postcard');
    share.hidden = typeof navigator.share !== 'function';
    row.append(this.copy.element, share, button('Done', 'quiet done', () => this.onClose()));
    this.element.append(this.picture, this.title, said, this.link, row, small);
    addEventListener('keydown', (e) => { if (!this.isOpen || e.code !== 'Escape') return; e.stopImmediatePropagation(); this.onClose(); });
  }

  get isOpen(): boolean { return !this.element.hidden; }

  /** `picture`: what the camera sees, or null if the browser can't make a copy of it. */
  show(card: Postcard, link: string, picture: Blob | null): void {
    const words = momentOf(card);
    this.title.textContent = `${words[0].toUpperCase()}${words.slice(1)}`;
    this.link.value = link;
    this.picture.hidden = !picture;
    if (picture) this.picture.src = URL.createObjectURL(picture);
    this.element.hidden = false;
    this.copy.reset();
    this.copy.element.focus({ preventScroll: true });
  }

  hide(): void {
    if (!this.isOpen) return;
    this.element.hidden = true;
    URL.revokeObjectURL(this.picture.src);
    this.picture.removeAttribute('src');
  }
}

/** The picture of a friend, as large as the screen allows, with the living canyon behind it. */
export class PictureFrame {
  readonly element = el('section', 'visit');
  onStep: () => void = () => {};
  /** They would rather be in their own canyon. */
  onAway: () => void = () => {};
  private readonly print = el('div', 'print');
  private readonly words = el('p');
  private readonly enter = button('Step into the picture', 'step', () => this.onStep());
  private card: Postcard | null = null;

  constructor() {
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'A postcard from a friend');
    const strip = el('div', 'strip'), row = el('div', 'actions');
    row.append(this.enter, button('Put it away', 'quiet', () => this.onAway()));
    strip.append(this.words, row);
    this.print.append(strip);
    this.print.addEventListener('click', (e) => { if (e.target === this.print) this.onStep(); });
    this.element.append(this.print);
    addEventListener('resize', () => this.fit());
    addEventListener('keydown', (e) => { if (!this.card || e.code !== 'Escape') return; e.stopImmediatePropagation(); this.onAway(); });
  }

  show(card: Postcard): void {
    this.card = card;
    this.words.textContent = `A friend stood here ${momentOf(card)}.`;
    this.element.classList.remove('going');
    this.element.hidden = false;
    this.fit();
    this.enter.focus({ preventScroll: true });
  }

  /** The frame opens, and the canyon is all around. */
  open(): void {
    this.card = null;
    this.element.classList.add('going');
    setTimeout(() => { if (!this.card) this.element.hidden = true; }, 1300);
  }

  hide(): void {
    this.card = null;
    this.element.hidden = true;
  }

  private fit(): void {
    if (!this.card) return;
    const { width, height } = frameOn(this.card, { width: innerWidth, height: innerHeight });
    this.print.style.width = `${width.toFixed(1)}px`;
    this.print.style.height = `${height.toFixed(1)}px`;
  }
}
