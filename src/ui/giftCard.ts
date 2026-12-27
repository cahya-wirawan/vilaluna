// The card for a gift: asks for a tune, draws it while it is hummed, and shows the link once it is ready. The same lines tell
// someone who has followed a link what has become of it.
import { hands } from '../core/hands.ts';
import { keyName, settings, type Action } from '../core/settings.ts';
import type { Parcel } from '../gift/giving.ts';
import type { Arrival } from '../gift/gifts.ts';
import { CONFIG } from '../config.ts';
import { startsOf, type Melody } from '../world/melody.ts';
import { el } from './dom.ts';

const T = CONFIG.gift.tune, SVG = 'http://www.w3.org/2000/svg';

/** For the loading screen and the welcome screen. */
export const ARRIVALS: Record<Arrival, string> = {
  new: 'A friend has sent you a seed. It waits for you a few steps from where you begin.',
  waiting: 'The seed from your friend is still waiting for you, a few steps from where you begin.',
  known: 'You already have this seed from your friend.',
  full: `${CONFIG.gift.waits.most} seeds from friends are waiting here already. Plant one of them, then open this link again.`,
  broken: 'This link to a gift is damaged or not complete. Ask your friend to send it once more. Nothing in your forest has changed.',
  newer: 'This gift comes from a newer version of Vilaluna. Close all its tabs and open the link again.',
};

/** Whether a link would only work on this computer. */
const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);

export class GiftCard {
  readonly element = el('aside', 'gift-card');
  onAgain: () => void = () => {};
  onRepeat: () => void = () => {};
  onClose: () => void = () => {};
  private readonly title = el('h2');
  private readonly said = el('p', 'said');
  private readonly score = document.createElementNS(SVG, 'svg');
  private readonly keys = el('p', 'keys-line');
  private readonly parcel = el('div', 'parcel');
  private readonly link = el('input');
  private readonly copy = el('button', 'copy');
  private readonly share = el('button', 'quiet');
  private readonly repeat = el('button', 'quiet');
  private readonly small = el('p', 'small');
  private copied = 0;
  /** With fingers there is no key for it: the plant shall keep the tune that it knows, or has just heard. */
  onEnough: () => void = () => {};
  private readonly enough = el('button', 'quiet enough');

  constructor() {
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'A gift for a friend');
    this.said.setAttribute('aria-live', 'polite');
    this.score.setAttribute('class', 'score');
    this.score.setAttribute('viewBox', '0 0 300 54');
    this.score.setAttribute('aria-hidden', 'true');
    Object.assign(this.link, { type: 'text', readOnly: true, spellcheck: false });
    this.link.setAttribute('aria-label', 'Link to your gift');
    this.link.addEventListener('focus', () => this.link.select());
    const again = el('button', 'quiet'), done = el('button', 'quiet done'), press = (b: HTMLButtonElement, text: string, run: () => void) => { b.type = 'button'; b.textContent = text; b.addEventListener('click', run); };
    press(this.copy, 'Copy the link', () => void this.toClipboard());
    press(this.share, 'Share', () => void navigator.share?.({ title: 'Vilaluna', text: 'I have a seed for you, from my forest.', url: this.link.value }).catch(() => {}));
    press(this.repeat, 'Hear it again', () => this.onRepeat());
    press(again, 'Hum another tune', () => this.onAgain());
    press(done, 'Done', () => this.onClose());
    this.share.hidden = typeof navigator.share !== 'function';
    const row = el('div', 'actions'), more = el('div', 'actions');
    row.append(this.copy, this.share);
    more.append(this.repeat, again, done);
    this.parcel.append(this.link, row, more, this.small);
    press(this.enough, '', () => this.onEnough());
    this.element.append(this.title, this.said, this.score, this.keys, this.enough, this.parcel);
  }

  /** The address that is shown now. */
  get address(): string { return this.link.value; }

  show({ stage, name, melody, knew, link }: Parcel): void {
    const ready = stage === 'ready', was = this.element.dataset.stage, first = (a: Action) => { const [code] = settings.values.keys[a]; return code ? keyName(code) : 'no key'; };
    this.element.hidden = stage === 'off';
    this.element.dataset.stage = stage;
    if (stage === 'off') return;
    this.title.textContent = ready ? `The seed of ${name}` : 'A gift for a friend';
    this.draw(melody, stage === 'repeats');
    if (stage === was) return;
    this.said.textContent = stage === 'asks' ? 'Hum a little tune to your plant, and it will remember. Look up or down for higher and lower notes.'
      : stage === 'hears' ? 'It listens. Take your time between the notes, and stop when your tune is over.'
        : stage === 'repeats' ? 'This is how it remembers.'
          : melody.length ? 'Send this link to a friend. The seed will wait for them in their own forest, and what grows from it sings your tune at night.' : 'Send this link to a friend. The seed will wait for them in their own forest.';
    this.enough.hidden = !hands.touch || (stage !== 'asks' && stage !== 'hears');
    this.enough.textContent = stage === 'hears' ? 'That was all of it' : knew ? 'Keep the tune that it knows' : 'Give it without a tune';
    this.keys.replaceChildren(...(hands.touch ? (stage === 'asks' ? [['Hum', 'hold the button to hum']] : []) : stage === 'asks' ? [settings.values.keys.hum.length ? [first('hum'), 'or right click: hold to hum'] : ['Right click', 'hold to hum'], [first('give'), knew ? 'keep the tune that it knows' : 'give it without a tune']] : stage === 'hears' ? [[first('give'), 'that was all of it']] : [])
      .map(([key, what]) => { const s = el('span'), k = el('kbd'); k.textContent = key; s.append(k, what); return s; }));
    this.parcel.hidden = !ready;
    if (!ready) return;
    this.link.value = link;
    this.repeat.hidden = !melody.length;
    this.small.textContent = local ? 'The game runs on your own computer, so this link only works here. A link from the page on the internet works everywhere.' : 'The link holds the plant and its tune, and nothing about you.';
    this.label('Copy the link');
    this.copy.focus({ preventScroll: true });
  }

  private label(text: string): void { clearTimeout(this.copied); this.copy.textContent = text; }

  private async toClipboard(): Promise<void> {
    try { await navigator.clipboard.writeText(this.link.value); } catch {
      // Some browsers refuse. The link is selected then, and the usual keys copy it.
      this.link.focus();
      this.label('Press Ctrl C or Cmd C');
      return;
    }
    this.label('Copied');
    this.copied = window.setTimeout(() => this.label('Copy the link'), 2600);
  }

  /** Notes as small leaves along the time: higher ones further up, longer ones longer. `sounding`: each lights up when it is heard. */
  private draw(melody: Melody, sounding: boolean): void {
    const starts = startsOf(melody), all = Math.max(24, ...melody.map((n, i) => starts[i] / T.beat + n.long)), x = (beats: number) => 8 + (beats / all) * 284, steps = melody.map((n) => n.step), middle = (Math.min(...steps) + Math.max(...steps)) / 2, wide = Math.max(6, Math.max(...steps) - Math.min(...steps));
    this.score.classList.toggle('sounding', sounding);
    this.score.replaceChildren(...melody.map((n, i) => {
      const from = x(starts[i] / T.beat), to = Math.max(from + 7, x(starts[i] / T.beat + n.long) - 2), y = 27 - ((n.step - middle) / wide) * 38, m = from + (to - from) * 0.4, p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', `M${from.toFixed(1)} ${y.toFixed(1)}Q${m.toFixed(1)} ${(y - 7).toFixed(1)} ${to.toFixed(1)} ${y.toFixed(1)}Q${m.toFixed(1)} ${(y + 7).toFixed(1)} ${from.toFixed(1)} ${y.toFixed(1)}Z`);
      p.style.setProperty('--at', `${(starts[i] + 0.05).toFixed(2)}s`);
      p.style.setProperty('--lasts', `${(n.long * T.beat + 0.5).toFixed(2)}s`);
      return p;
    }));
    this.score.toggleAttribute('hidden', !melody.length);
  }
}
