import { storageKey } from './storage.ts';
import { CONFIG } from '../config.ts';
import { isMode, type WeatherMode } from '../world/weather.ts';
import { isSeasonMode, type SeasonMode } from '../world/seasons.ts';

const KEY = storageKey('settings');
export type Action = keyof typeof CONFIG.input.keys;

export interface Settings {
  volume: { master: number; music: number; nature: number; animals: number };
  /** Multiplies the walking speed. */
  speed: number;
  mouse: number;
  gamepad: number;
  invertY: boolean;
  /** On a touch screen: walk with the right thumb, and find the buttons on the left. */
  mirrored: boolean;
  fov: number;
  reducedMotion: boolean;
  headBob: boolean;
  dynamicResolution: boolean;
  weather: WeatherMode;
  season: SeasonMode;
  keys: Record<Action, string[]>;
}

const defaults = (): Settings => ({
  volume: { ...CONFIG.audio.volume },
  speed: CONFIG.input.speedScale, mouse: CONFIG.input.mouseSensitivity, gamepad: CONFIG.input.gamepadSensitivity, invertY: false, mirrored: false, fov: CONFIG.camera.fov,
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, headBob: false,
  dynamicResolution: CONFIG.dynamicResolution.enabled, weather: 'natural', season: 'natural',
  keys: structuredClone(CONFIG.input.keys) as Record<Action, string[]>,
});

const between = (v: unknown, lo: number, hi: number, otherwise: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : otherwise);

/** Takes over what is sound in a stored copy, and ignores the rest. */
const merge = (saved: Partial<Settings>): Settings => {
  const s = defaults(), flag = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  for (const k of ['master', 'music', 'nature', 'animals'] as const) s.volume[k] = between(saved.volume?.[k], 0, 1, s.volume[k]);
  s.speed = between(saved.speed, 0.5, 1.5, s.speed);
  s.mouse = between(saved.mouse, 0.2, 3, s.mouse);
  s.gamepad = between(saved.gamepad, 0.2, 3, s.gamepad);
  s.fov = between(saved.fov, 50, 85, s.fov);
  s.invertY = flag(saved.invertY, s.invertY);
  s.mirrored = flag(saved.mirrored, s.mirrored);
  s.reducedMotion = flag(saved.reducedMotion, s.reducedMotion);
  s.headBob = flag(saved.headBob, s.headBob);
  s.dynamicResolution = flag(saved.dynamicResolution, s.dynamicResolution);
  if (isMode(saved.weather)) s.weather = saved.weather;
  if (isSeasonMode(saved.season)) s.season = saved.season;
  // A key that the game has only got lately must not take one that the player has given to something else.
  const taken = new Set(Object.values(saved.keys ?? {}).flat());
  for (const a of Object.keys(s.keys) as Action[]) { const k = saved.keys?.[a]; s.keys[a] = Array.isArray(k) ? k.filter((c) => typeof c === 'string').slice(0, 2) : s.keys[a].filter((c) => !taken.has(c)); }
  return s;
};

const load = (): Settings => {
  try { return merge(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>); } catch { return defaults(); }
};

/** What the player has chosen. Kept in this browser only. */
class SettingsStore {
  values = load();
  private readonly listeners: ((s: Settings) => void)[] = [];

  /** Runs now, and after every change. */
  watch(run: (s: Settings) => void): void {
    this.listeners.push(run);
    run(this.values);
  }

  change(edit: (s: Settings) => void): void {
    edit(this.values);
    try { localStorage.setItem(KEY, JSON.stringify(this.values)); } catch { /* private mode: they last until the page closes */ }
    for (const run of this.listeners) run(this.values);
  }

  /** Gives an action a new key, and takes that key away from any other action. */
  bind(action: Action, code: string): void {
    this.change((s) => {
      for (const a of Object.keys(s.keys) as Action[]) if (a !== action) s.keys[a] = s.keys[a].filter((c) => c !== code);
      s.keys[action] = [code, ...s.keys[action].filter((c) => c !== code).slice(1)];
    });
  }

  reset(): void {
    this.change((s) => Object.assign(s, defaults()));
  }
}

export const settings = new SettingsStore();

const NAMES: Record<string, string> = {
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
};
let layout: { get(code: string): string | undefined } | null = null;
// Chrome and Edge can tell what is printed on the key; elsewhere the US name has to do.
void (navigator as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap().then((m) => { layout = m; }).catch(() => {});

/** What a key is called on the keyboard. */
export const keyName = (code: string): string => {
  const printed = layout?.get(code);
  if (printed && printed.trim() && !NAMES[code]?.includes(' ')) return printed.toUpperCase();
  return NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
};

/** What is written on the first key of an action, or null if the player has given it none. */
export const keyOf = (action: Action): string | null => { const [code] = settings.values.keys[action]; return code ? keyName(code) : null; };
