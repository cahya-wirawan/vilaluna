import type { QualityName } from '../config.ts';
import { handheld } from '../core/device.ts';
import { hands } from '../core/hands.ts';
import { qualityName } from '../core/quality.ts';
import { keyName, settings, type Action } from '../core/settings.ts';
import type { WeatherMode } from '../world/weather.ts';
import type { SeasonMode } from '../world/seasons.ts';
import { choice, el, slider, toggle } from './dom.ts';

const ACTIONS: [Action, string][] = [
  ['forward', 'Walk forward'], ['back', 'Walk back'], ['left', 'Step left'], ['right', 'Step right'], ['brisk', 'Walk faster'], ['sit', 'Sit and be still'], ['hum', 'Hum, like a right click'], ['touch', 'Touch, like a left click'],
  ['glide', 'Open your leaf, or set down'], ['lamp', 'Lamp flower in hand, or away'], ['give', 'Give a seed to a friend'], ['photo', 'Photo mode'], ['journal', 'Field journal'], ['hold', 'Hold this time'], ['timeBack', 'Turn time back'], ['timeAhead', 'Turn time ahead'], ['rain', 'Start or stop rain'], ['stats', 'Statistics'],
];

/** Sound, comfort, picture and keys. Every change applies at once and is remembered. */
export class SettingsPanel {
  readonly element = el('section', 'settings');
  onQuality: (name: QualityName) => void = () => {};
  onClose: () => void = () => {};
  /** What the forest remembers of the player, in words, or null if there is nothing yet. */
  remembers: () => string | null = () => null;
  onForget: () => void = () => {};
  /** Numbers in the corner. There is no key for them on a touch screen. */
  statistics: { on: () => boolean; show: (on: boolean) => void } | null = null;
  /** The player has asked once to forget everything. */
  private sure = false;
  /** The action that waits for a key. */
  private waiting: Action | null = null;

  constructor() {
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Settings');
    this.element.hidden = true;
    addEventListener('keydown', (e) => {
      if (this.element.hidden) return;
      if (this.waiting) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const action = this.waiting;
        this.waiting = null;
        if (e.code !== 'Escape') settings.bind(action, e.code);
        this.draw();
        this.element.querySelector<HTMLElement>(`[data-action="${action}"]`)?.focus();
      } else if (e.code === 'Escape') this.onClose();
    }, true);
  }

  open(): void {
    this.draw();
    this.element.hidden = false;
    this.element.scrollTop = 0;
    this.element.querySelector<HTMLElement>('.close')?.focus({ preventScroll: true });
  }

  close(): void {
    this.waiting = null;
    this.sure = false;
    this.element.hidden = true;
  }

  private draw(): void {
    const s = settings.values, scroll = this.element.scrollTop, part = (title: string, ...rows: HTMLElement[]) => { const p = el('div', 'part'), h = el('h3'); h.textContent = title; p.append(h, ...rows); return p; };
    const head = el('header'), title = el('h2'), close = el('button', 'quiet close');
    title.textContent = 'Settings';
    close.textContent = 'Done';
    close.type = 'button';
    close.addEventListener('click', () => this.onClose());
    head.append(title, close);

    const volume = (key: keyof typeof s.volume, label: string) => slider({ label, min: 0, max: 1, step: 0.01, value: s.volume[key], onInput: (v) => settings.change((x) => { x.volume[key] = v; }) }).row;
    const scale = (key: 'speed' | 'mouse' | 'gamepad', label: string, min: number, max: number) => slider({ label, min, max, step: 0.05, value: s[key], onInput: (v) => settings.change((x) => { x[key] = v; }) }).row;

    const keys = el('div', 'keys');
    for (const [action, label] of ACTIONS) {
      const name = el('span'), button = el('button', 'key'), codes = s.keys[action];
      name.textContent = label;
      button.type = 'button';
      button.dataset.action = action;
      button.textContent = this.waiting === action ? 'Press a key' : codes.length ? codes.map(keyName).join(' or ') : 'None';
      button.setAttribute('aria-label', `${label}: ${button.textContent}. Change`);
      button.classList.toggle('waiting', this.waiting === action);
      button.addEventListener('click', () => { this.waiting = action; this.draw(); this.element.querySelector<HTMLElement>(`[data-action="${action}"]`)?.focus(); });
      const row = el('div');
      row.append(name, button);
      keys.append(row);
    }
    const reset = el('button', 'quiet');
    reset.type = 'button';
    reset.textContent = 'Reset all settings';
    reset.addEventListener('click', () => { settings.reset(); this.draw(); });

    const memory = this.remembers(), kept = el('p', 'kept'), forget = el('button', 'quiet');
    kept.textContent = memory ? `${memory} This browser keeps it for your next visit.` : 'What you plant, who trusts you and the pictures in your journal are kept in this browser for your next visit.';
    forget.type = 'button';
    forget.disabled = !memory;
    forget.textContent = this.sure ? 'Yes, forget all of it' : 'Forget all of it';
    forget.addEventListener('click', () => {
      if (this.sure) this.onForget();
      this.sure = !this.sure;
      this.draw();
      this.element.querySelector<HTMLElement>('.memory button')?.focus({ preventScroll: true });
    });
    const forest = part('Your forest', kept, forget);
    forest.classList.add('memory');

    this.element.replaceChildren(
      head,
      part('Sound', volume('master', 'Everything'), volume('music', 'Music'), volume('nature', 'Water, wind and rain'), volume('animals', 'Animals')),
      part('Comfort',
        toggle('Reduced motion', s.reducedMotion, (v) => settings.change((x) => { x.reducedMotion = v; }), 'Calmer wind, and the view never zooms by itself'),
        toggle('Head bob', s.headBob, (v) => settings.change((x) => { x.headBob = v; }), 'A slight sway while you walk'),
        scale('speed', 'Walking speed', 0.5, 1.5), scale('mouse', hands.touch ? 'Looking around' : 'Mouse sensitivity', 0.2, 3), scale('gamepad', 'Gamepad sensitivity', 0.2, 3),
        ...(hands.touch ? [toggle('Walk with the right thumb', s.mirrored, (v) => settings.change((x) => { x.mirrored = v; }), 'The buttons move to the left')] : []),
        toggle('Invert vertical look', s.invertY, (v) => settings.change((x) => { x.invertY = v; })),
        slider({ label: 'Field of view', min: 50, max: 85, step: 1, value: s.fov, show: (v) => `${v}°`, onInput: (v) => settings.change((x) => { x.fov = v; }) }).row),
      part('Picture and weather',
        choice('Quality', [...(handheld || qualityName === 'light' ? [['light', 'Light']] as const : []), ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] as const, qualityName, (v) => this.onQuality(v)),
        toggle('Dynamic resolution', s.dynamicResolution, (v) => settings.change((x) => { x.dynamicResolution = v; }), 'Draws fewer pixels when frames run late'),
        ...(hands.touch && this.statistics ? [toggle('Statistics', this.statistics.on(), this.statistics.show, 'Frames per second, and what the picture is made of')] : []),
        choice<WeatherMode>('Weather', [['natural', 'As it comes'], ['dry', 'Always clear'], ['rain', 'Always rain'], ['mist', 'Always misty'], ['wind', 'A warm wind'], ['storm', 'A far storm at night']] as const, s.weather, (v) => settings.change((x) => { x.weather = v; })),
        choice<SeasonMode>('Season', [['natural', 'As it comes'], ['green', 'Always deep green'], ['seeds', 'Always the time of seeds'], ['frost', 'Always frost'], ['buds', 'Always in bud']] as const, s.season, (v) => settings.change((x) => { x.season = v; }))),
      forest,
      ...(hands.touch ? [] : [part('Keys', keys)]),
      reset,
    );
    this.element.scrollTop = scroll;
  }
}
