// The card of the guided walk: what is being shown, the keys that do it, and how to steer the walk.
import { hands } from '../core/hands.ts';
import { keyName, settings, type Action } from '../core/settings.ts';
import { el } from './dom.ts';

/** A key to show: one of the game's, or something that is not a key. */
export type Cap = Action | 'mouse' | 'escape';
const OTHERS: Record<string, string> = { mouse: 'Mouse', escape: 'Esc' };
/** What the same is called with fingers. What is not here has no button on the screen, or is part of another one. */
const TOUCH: Partial<Record<Cap, string>> = {
  mouse: 'Right thumb', escape: 'Menu', forward: 'Left thumb', brisk: 'Push further', touch: 'Tap', hum: 'Hum', sit: 'Sit', photo: 'Photo', journal: 'Journal', lamp: 'Lamp', glide: 'Leaf', give: 'Give', rain: 'Rain', hold: 'Hold', timeBack: 'Earlier', timeAhead: 'Later',
};

export class GuidePanel {
  readonly element = el('aside', 'guide');
  onBack: () => void = () => {};
  onNext: () => void = () => {};
  onPause: () => void = () => {};
  /** The visitor walks on without the guide. */
  onTake: () => void = () => {};
  onChapter: (index: number) => void = () => {};
  private readonly title = el('h2');
  private readonly count = el('span');
  private readonly said = el('p', 'said');
  private readonly caps = el('div', 'caps');
  private readonly way = el('div', 'way');
  private readonly pause = el('button', 'quiet');
  private readonly back = el('button', 'quiet');
  private readonly next = el('button', 'quiet');
  private readonly hint = el('p', 'hint');
  private readonly keys = new Map<Cap, HTMLElement>();
  /** How to steer the walk is said in its first chapter, and whenever it pauses. */
  private first = true;
  /** Keys that were pressed for a moment stay lit a little longer, to be seen: when each of them goes out. */
  private readonly lit = new Map<Cap, number>();

  constructor() {
    const head = el('header'), steer = el('div', 'steer'), take = el('button', 'quiet take');
    this.element.setAttribute('aria-label', 'Guided walk');
    this.element.hidden = true;
    this.said.setAttribute('aria-live', 'polite');
    this.back.textContent = 'Back';
    this.next.textContent = 'Next';
    this.pause.textContent = 'Pause';
    take.textContent = 'Walk on yourself';
    const press = (button: HTMLButtonElement, run: () => void) => {
      button.type = 'button';
      // After a click, the keyboard belongs to the walk again.
      button.addEventListener('click', (e) => { if (e.detail) button.blur(); run(); });
    };
    press(this.back, () => this.onBack());
    press(this.pause, () => this.onPause());
    press(this.next, () => this.onNext());
    press(take, () => this.onTake());
    head.append(this.title, this.count);
    steer.append(this.back, this.pause, this.next, take);
    this.element.append(head, this.said, this.caps, this.way, steer, this.hint);
  }

  /** `titles`: one for every chapter. */
  prepare(titles: readonly string[]): void {
    this.way.replaceChildren(...titles.map((title, i) => {
      const b = el('button', '', '<i></i>');
      b.type = 'button';
      b.title = title;
      b.setAttribute('aria-label', `${i + 1}: ${title}`);
      b.addEventListener('click', (e) => { if (e.detail) b.blur(); this.onChapter(i); });
      return b;
    }));
  }

  show(on: boolean): void {
    this.element.hidden = !on;
    if (!on) return;
    const keys = settings.values.keys, first = (a: Action) => (keys[a][0] ? keyName(keys[a][0]) : '');
    this.hint.textContent = hands.touch ? 'Back and Next change the chapter. The thin line leads to any of them.' : `Left and Right arrow: chapters. Space: pause. ${[first('forward'), first('left'), first('back'), first('right')].filter(Boolean).join(' ')}: walk on yourself. Esc: end.`;
  }

  chapter(index: number, title: string): void {
    const all = [...this.way.children];
    this.title.textContent = title;
    this.count.textContent = `${index + 1} of ${all.length}`;
    this.first = index === 0;
    this.hint.hidden = !this.first;
    this.back.disabled = index === 0;
    all.forEach((b, i) => { b.classList.toggle('now', i === index); b.classList.toggle('seen', i < index); if (i === index) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    this.say('', []);
  }

  paused(on: boolean): void {
    this.pause.textContent = on ? 'Go on' : 'Pause';
    this.hint.hidden = !on && !this.first;
  }

  say(text: string, caps: readonly Cap[]): void {
    this.said.textContent = text;
    this.said.classList.remove('new');
    void this.said.offsetWidth; // start the animation again
    this.said.classList.add('new');
    this.keys.clear();
    this.lit.clear();
    for (const cap of caps) {
      if (hands.touch && !TOUCH[cap]) continue;
      const code = cap in OTHERS ? null : settings.values.keys[cap as Action][0], key = el('kbd');
      key.textContent = (hands.touch ? TOUCH[cap] : OTHERS[cap]) ?? (code ? keyName(code) : 'no key');
      this.keys.set(cap, key);
    }
    this.caps.replaceChildren(...this.keys.values());
  }

  /** Lights up the keys that are down just now. */
  press(down: ReadonlySet<Cap>, now: number): void {
    for (const cap of down) this.lit.set(cap, now + 0.3);
    for (const [cap, key] of this.keys) key.classList.toggle('on', (this.lit.get(cap) ?? -1) > now);
  }
}
