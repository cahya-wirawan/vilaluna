import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { handheld } from '../core/device.ts';
import { hands } from '../core/hands.ts';
import { keyName, settings } from '../core/settings.ts';
import { el, slider, toggle } from '../ui/dom.ts';

const P = CONFIG.photo;
const SAVE = () => (hands.touch ? 'Save' : 'Save PNG');
/** Long edge of a large picture. A phone has no room for the largest. */
export const edge = handheld ? P.handEdge : P.longEdge;
interface Hooks { zoom(v: number): void; tilt(v: number): void; light(v: number): void; blur(v: number): void; focus(v: number | null): void; time(v: number): void; large(v: boolean): void; save(): void; keep(): void; send(): void; close(): void }

const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const metres = (v: number) => (v < 10 ? `${v.toFixed(1)} m` : `${Math.round(v)} m`);

/** The small panel of photo mode. H folds it away. */
export class PhotoPanel {
  private readonly element = el('aside', 'photo');
  private readonly hooks: Hooks;
  private zoom: { set(v: number): void } | null = null;
  private button: HTMLButtonElement | null = null;
  /** What the journal says about the picture. */
  private readonly found = el('p', 'found');
  private readonly keep = el('button');

  constructor(root: HTMLElement, hooks: Hooks) {
    this.hooks = hooks;
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'Photo mode');
    this.found.setAttribute('role', 'status');
    this.keep.type = 'button';
    this.keep.addEventListener('click', () => hooks.keep());
    root.append(this.element);
  }

  /** `hour`: null where the time can't be turned. `send`: the picture can become a postcard. */
  open(o: { zoom: number; hour: number | null; large: boolean; send: boolean }): void {
    const h = this.hooks, title = el('h2'), rows: HTMLElement[] = [], zoom = slider({ label: 'Zoom', min: P.fov[0], max: P.fov[1], step: 0.5, value: o.zoom, show: (v) => `${Math.round(v)}°`, onInput: h.zoom });
    title.textContent = 'Photo';
    this.zoom = zoom;
    rows.push(zoom.row, slider({ label: 'Tilt', min: -30, max: 30, step: 0.5, value: 0, show: (v) => `${v}°`, onInput: h.tilt }).row, slider({ label: 'Light', min: -2, max: 2, step: 0.05, value: 0, show: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`, onInput: h.light }).row);
    if (quality.focusBlur) {
      // Distances feel even on the slider when they are spaced by their logarithm.
      let auto = true, distance = 6;
      const range = [Math.log(0.6), Math.log(90)], focus = slider({ label: 'Focus', min: range[0], max: range[1], step: 0.01, value: Math.log(distance), show: (v) => (auto ? 'Auto' : metres(Math.exp(v))), onInput: (v) => { distance = Math.exp(v); auto = false; box.querySelector('input')!.checked = false; h.focus(distance); focus.set(v); } });
      const box = toggle('Focus on the middle', true, (on) => { auto = on; h.focus(on ? null : distance); focus.set(Math.log(distance)); });
      rows.push(focus.row, box, slider({ label: 'Blur', min: 0, max: 4, step: 0.05, value: 1, show: (v) => v.toFixed(1), onInput: h.blur }).row);
    }
    if (o.hour !== null) rows.push(slider({ label: 'Time of day', min: 0, max: 23.95, step: 0.05, value: o.hour, show: clock, onInput: h.time }).row);
    rows.push(toggle(`Large picture (${edge} pixels)`, o.large, h.large));
    const save = el('button', 'quiet'), send = el('button', 'quiet send'), back = el('button', 'quiet back'), actions = el('div', 'actions'), help = el('p');
    save.type = send.type = back.type = 'button';
    save.textContent = SAVE();
    send.textContent = 'Postcard';
    send.hidden = !o.send;
    back.textContent = 'Back';
    save.addEventListener('click', h.save);
    send.addEventListener('click', h.send);
    back.addEventListener('click', h.close);
    actions.append(this.keep, save, send, back);
    // On a small screen the picture comes first, and what can be set waits behind a button.
    const more = el('button', 'quiet more');
    more.type = 'button';
    const open = (on: boolean) => { this.element.classList.toggle('open', on); more.textContent = on ? 'Less' : 'Adjust'; more.setAttribute('aria-expanded', String(on)); };
    more.addEventListener('click', () => open(!this.element.classList.contains('open')));
    open(false);
    if (hands.touch) back.before(more);
    this.about('', 'Keep in journal', false);
    const [key] = settings.values.keys.journal;
    help.textContent = hands.touch ? 'Drag to look, two fingers zoom, the left thumb moves the camera. A tap hides the buttons.' : `Drag to look, scroll to zoom. Walking keys move the camera, Q and E lower and raise it. ${key ? `${keyName(key)} keeps the picture in the journal, ` : ''}Enter saves it as a file, H hides this panel.`;
    this.button = save;
    this.element.replaceChildren(title, ...rows, this.found, actions, help);
    this.element.classList.remove('folded');
    this.element.hidden = false;
  }

  close(): void {
    this.element.hidden = true;
    this.element.replaceChildren();
  }

  /** `what`: what the picture shows. `fresh`: there is no picture of it yet. */
  about(what: string, label: string, can: boolean, fresh = false): void {
    if (this.found.textContent !== what) this.found.textContent = what;
    if (this.keep.textContent !== label) this.keep.textContent = label;
    this.found.classList.toggle('fresh', fresh);
    this.keep.disabled = !can;
  }

  setZoom(v: number): void {
    this.zoom?.set(v);
  }

  /** Hides it, or shows it again. */
  fold(on = !this.element.classList.contains('folded')): void {
    this.element.classList.toggle('folded', on);
  }

  busy(on: boolean): void {
    if (!this.button) return;
    this.button.disabled = on;
    this.button.textContent = on ? 'Saving' : SAVE();
  }
}
