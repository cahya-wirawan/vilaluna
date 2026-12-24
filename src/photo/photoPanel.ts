import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { el, slider, toggle } from '../ui/dom.ts';

const P = CONFIG.photo;
interface Hooks { zoom(v: number): void; tilt(v: number): void; light(v: number): void; blur(v: number): void; focus(v: number | null): void; time(v: number): void; large(v: boolean): void; save(): void; close(): void }

const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const metres = (v: number) => (v < 10 ? `${v.toFixed(1)} m` : `${Math.round(v)} m`);

/** The small panel of photo mode. H folds it away. */
export class PhotoPanel {
  private readonly element = el('aside', 'photo');
  private readonly hooks: Hooks;
  private zoom: { set(v: number): void } | null = null;
  private button: HTMLButtonElement | null = null;

  constructor(root: HTMLElement, hooks: Hooks) {
    this.hooks = hooks;
    this.element.hidden = true;
    this.element.setAttribute('aria-label', 'Photo mode');
    root.append(this.element);
  }

  open(o: { zoom: number; hour: number; large: boolean }): void {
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
    rows.push(slider({ label: 'Time of day', min: 0, max: 23.95, step: 0.05, value: o.hour, show: clock, onInput: h.time }).row, toggle(`Large picture (${P.longEdge} pixels wide)`, o.large, h.large));
    const save = el('button'), back = el('button', 'quiet'), actions = el('div', 'actions'), help = el('p');
    save.type = back.type = 'button';
    save.textContent = 'Save PNG';
    back.textContent = 'Back';
    save.addEventListener('click', h.save);
    back.addEventListener('click', h.close);
    actions.append(save, back);
    help.textContent = 'Drag to look, scroll to zoom. Walking keys move the camera, Q and E lower and raise it. Enter saves, H hides this panel.';
    this.button = save;
    this.element.replaceChildren(title, ...rows, actions, help);
    this.element.classList.remove('folded');
    this.element.hidden = false;
  }

  close(): void {
    this.element.hidden = true;
    this.element.replaceChildren();
  }

  setZoom(v: number): void {
    this.zoom?.set(v);
  }

  fold(): void {
    this.element.classList.toggle('folded');
  }

  busy(on: boolean): void {
    if (!this.button) return;
    this.button.disabled = on;
    this.button.textContent = on ? 'Saving' : 'Save PNG';
  }
}
