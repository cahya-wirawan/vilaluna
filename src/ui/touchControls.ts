import type { Action } from '../core/settings.ts';
import type { Input } from '../player/input.ts';
import { el } from './dom.ts';
import { icon, type Icon } from './icons.ts';

/** What the buttons have to know about the game. */
export interface Around {
  /** Nothing else is open, and nobody shows the way. photo: time stands still, and the camera moves. */
  mode: 'play' | 'photo' | 'away';
  /** Deep water lies ahead, or the player is in it. */
  water: 'none' | 'deep' | 'under';
  sitting: boolean;
  /** The player has a lamp flower, and has it in hand. */
  lamp: boolean; lampOut: boolean;
  /** The player has a parasol leaf, and sails below it. */
  leaf: boolean; flying: boolean;
  /** A plant of the player's own is within reach. */
  own: boolean;
  held: boolean; raining: boolean;
  /** The light of the first day waits for this button. */
  asked: 'hum' | 'sit' | null;
}

/** The buttons for those who play with their fingers, and the ring below the thumb that walks. */
export class TouchControls {
  readonly element = el('div', 'touch');
  onMenu: () => void = () => {};
  private readonly input: Input;
  private readonly ring = el('div', 'stick', '<i></i>');
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private was = '';
  /** The buttons for time and rain are open. */
  private sky = false;

  constructor(input: Input) {
    this.input = input;
    const thumb = el('div', 'thumb'), corner = el('div', 'corner'), sky = el('div', 'heaven'), fly = el('div', 'fly');
    this.element.setAttribute('aria-label', 'Controls');
    this.element.setAttribute('role', 'group');
    thumb.append(this.key('hum', 'Hum'), this.key('sit', 'Sit'), this.key('lamp', 'Lamp'), this.key('give', 'Give'), this.key('glide', 'Leaf'));
    corner.append(this.button('sky', 'Sky', () => { this.sky = !this.sky; }), this.key('photo', 'Photo'), this.key('journal', 'Journal'), this.button('menu', 'Menu', () => this.onMenu()));
    sky.append(this.key('timeBack', 'Earlier', 'earlier'), this.key('hold', 'Hold', 'hold'), this.key('timeAhead', 'Later', 'later'), this.key('rain', 'Rain'));
    fly.append(this.lift('up', 'Up', 1), this.lift('down', 'Down', -1));
    this.element.append(this.ring, thumb, corner, sky, fly);
  }

  /** Runs every frame. */
  update(a: Around): void {
    const { stick } = this.input.fingers;
    this.ring.classList.toggle('on', stick !== null);
    if (stick) {
      this.ring.style.translate = `${stick.base.x.toFixed(1)}px ${stick.base.y.toFixed(1)}px`;
      (this.ring.firstElementChild as HTMLElement).style.translate = `${(stick.knob.x - stick.base.x).toFixed(1)}px ${(stick.knob.y - stick.base.y).toFixed(1)}px`;
      this.ring.classList.toggle('brisk', stick.brisk);
    }
    const now = JSON.stringify([a, this.sky]);
    if (now === this.was) return;
    this.was = now;
    if (a.mode !== 'play') this.sky = false;
    this.element.dataset.mode = a.mode;
    this.element.inert = a.mode === 'away';
    this.element.classList.toggle('sky-open', this.sky);
    const show = (name: string, on: boolean) => { this.buttons.get(name)!.hidden = !on; }, lit = (name: string, on: boolean) => { this.buttons.get(name)!.setAttribute('aria-pressed', String(on)); };
    // In the air there is nothing to sit on.
    show('sit', !a.flying);
    show('lamp', a.lamp);
    show('give', a.own && !a.flying);
    show('glide', a.leaf && a.water !== 'under');
    this.name('glide', a.flying ? 'Down' : 'Leaf', a.flying ? 'down' : 'glide');
    lit('lamp', a.lampOut);
    lit('sit', a.sitting);
    lit('hold', a.held);
    lit('rain', a.raining);
    for (const name of ['hum', 'sit'] as const) this.buttons.get(name)!.classList.toggle('asked', a.asked === name);
    this.buttons.get('sky')!.setAttribute('aria-expanded', String(this.sky));
    if (a.water === 'under') this.name('sit', 'Rise', 'rise');
    else if (a.water === 'deep') this.name('sit', 'Dive', 'dive');
    else this.name('sit', a.sitting ? 'Get up' : 'Sit', 'sit');
  }

  private name(name: string, label: string, sign: Icon): void {
    const b = this.buttons.get(name)!, span = b.querySelector('span')!;
    if (span.textContent === label) return;
    b.innerHTML = `${icon(sign)}<span></span>`;
    b.querySelector('span')!.textContent = label;
  }

  /** A button for as long as a finger is on it. `up`: the finger has left. */
  private button(name: string, label: string, down: () => void, up: () => void = () => {}, sign: Icon = name as Icon): HTMLButtonElement {
    const b = el('button', `control to-${name}`, `${icon(sign)}<span>${label}</span>`);
    b.type = 'button';
    let finger: number | null = null;
    const leave = (e: PointerEvent) => { if (e.pointerId !== finger) return; finger = null; b.classList.remove('down'); up(); };
    b.addEventListener('pointerdown', (e) => {
      if (finger !== null) return;
      finger = e.pointerId;
      b.classList.add('down');
      try { b.setPointerCapture(e.pointerId); } catch { /* it has left already */ }
      down();
    });
    b.addEventListener('pointerup', leave);
    b.addEventListener('pointercancel', leave);
    b.addEventListener('lostpointercapture', leave);
    // Otherwise a click follows, and it would hit whatever has opened below the finger meanwhile.
    b.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    // Keys and screen readers click, without a finger.
    b.addEventListener('click', (e) => { if (e.detail === 0) { down(); up(); } });
    this.buttons.set(name, b);
    return b;
  }

  private key(action: Action, label: string, sign: Icon = action as Icon): HTMLButtonElement {
    return this.button(action, label, () => this.input.press(action, true), () => this.input.press(action, false), sign);
  }

  private lift(sign: 'up' | 'down', label: string, rise: number): HTMLButtonElement {
    return this.button(sign, label, () => this.input.fly(rise), () => this.input.fly(0));
  }
}
