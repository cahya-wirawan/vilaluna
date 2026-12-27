import { CONFIG, type QualityName, type QualityPreset } from '../config.ts';
import { storageKey } from './storage.ts';

const KEY = storageKey('quality');
const isName = (v: string | null): v is QualityName => v === 'low' || v === 'medium' || v === 'high';

const params = new URLSearchParams(globalThis.location?.search ?? '');

const number = (name: string): number | undefined => {
  const v = parseFloat(params.get(name) ?? '');
  return Number.isFinite(v) ? v : undefined;
};

/** URL switches, mostly for testing: ?quality=low|medium|high  ?webgl  ?bench  ?stats  ?time=0..24  ?hold  ?rain  ?tour or ?tour=<chapter> (starts the guided walk)  ?fresh (forgets nothing, but neither reads nor writes what was planted)  ?wonder=eclipse|stars|bloom (every day is that rare one)  ?weather=mist|wind|storm (always that, while the hour allows it)  ?stone=arrival|mist|rain|tree|song|deep|farewell (begins at that carved stone, just before it shows its picture)  ?lamp (one has a lamp from the start) */
export const flags = {
  webgl: params.has('webgl'),
  bench: params.has('bench'),
  stats: params.has('stats'),
  time: number('time'),
  hold: params.has('hold'),
  rain: params.has('rain'),
  fresh: params.has('fresh'),
  /** The guided walk begins by itself, at the chapter of this name if there is one. */
  tour: params.get('tour'),
  /** Every day, or every night, is this rare one. */
  wonder: params.get('wonder'),
  /** Every day, or every night, brings this: mist, wind or storm. */
  weather: params.get('weather'),
  /** The game begins in front of this carved stone. */
  stone: params.get('stone'),
  /** The player has a lamp of their own from the start. */
  lamp: params.has('lamp'),
  tag: params.get('tag') ?? '',
};

const stored = (): string | null => {
  try { return localStorage.getItem(KEY); } catch { return null; }
};

const fromUrl = params.get('quality');
const saved = stored();
export const qualityName: QualityName = isName(fromUrl) ? fromUrl : isName(saved) ? saved : CONFIG.quality.default;
export const quality: QualityPreset = CONFIG.quality.presets[qualityName];

/** MSAA and shadow layout are fixed when the renderer starts, so a new preset restarts the page. The time of day comes along. */
export const changeQuality = (name: QualityName, clock: { hour: number; held: boolean }): void => {
  if (name === qualityName) return;
  try { localStorage.setItem(KEY, name); } catch { /* private mode: the URL still carries it */ }
  const url = new URL(location.href);
  url.searchParams.set('quality', name);
  url.searchParams.set('time', clock.hour.toFixed(2));
  if (clock.held) url.searchParams.set('hold', '');
  else url.searchParams.delete('hold');
  location.replace(url);
};
