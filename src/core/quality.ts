import { CONFIG, type QualityName, type QualityPreset } from '../config.ts';
import { handheld, phone } from './device.ts';
import { params } from './flags.ts';
import { storageKey } from './storage.ts';

const KEY = storageKey('quality');
const isName = (v: string | null): v is QualityName => v === 'light' || v === 'low' || v === 'medium' || v === 'high';

const stored = (): string | null => {
  try { return localStorage.getItem(KEY); } catch { return null; }
};

const fromUrl = params.get('quality');
const saved = stored();
/** What suits this device, for someone who has not chosen yet. */
export const suited: QualityName = phone ? 'light' : handheld ? 'low' : CONFIG.quality.default;

/**
 * A phone that runs out of memory closes the page without a word. So a note is left before the canyon is built, and taken
 * away once it has run for a while. If it is still there the next time, the lightest level has a better chance.
 */
const TRYING = storageKey('trying');
/** The level that was too much for this device, and how sure that is, such as "low 2". */
const HEAVY = storageKey('heavy');
/** One visit that ended without a word may be chance: somebody locks the phone while it loads. Two are not, and neither is an error about memory. */
const SURE = 2;
const swap = (key: string, text: string | null): string | null => {
  try {
    const was = localStorage.getItem(key);
    if (text === null) localStorage.removeItem(key); else localStorage.setItem(key, text);
    return was;
  } catch { return null; }
};

/** The level to begin with. `left`: the note of a visit that ended before it had begun. `heavy`: what has been too much so far, which comes back with this visit added. */
export const begin = (wanted: QualityName, left: string | null, heavy: string | null): { name: QualityName; fellBack: boolean; heavy: string | null } => {
  if (wanted === 'light') return { name: wanted, fellBack: false, heavy };
  const [name, times] = (heavy ?? '').split(' '), doubts = (name === wanted && Number(times) > 0 ? Number(times) : 0) + (left === wanted ? 1 : 0);
  return { name: left !== null || doubts >= SURE ? 'light' : wanted, fellBack: left !== null, heavy: doubts > 0 ? `${wanted} ${Math.min(doubts, SURE)}` : null };
};
const wanted: QualityName = isName(fromUrl) ? fromUrl : isName(saved) ? saved : suited;
const first = handheld ? begin(wanted, swap(TRYING, null), swap(HEAVY, null)) : { name: wanted, fellBack: false, heavy: null };
if (first.heavy) swap(HEAVY, first.heavy);
/** The last visit ended before it had begun, with a level that is heavier than the lightest one. */
export const fellBack = first.fellBack;
export const qualityName: QualityName = first.name;
export const trying = (on: boolean): void => { if (handheld) swap(TRYING, on ? qualityName : null); };
/** The canyon has been there for a while, so its level is not too much for this device after all. */
export const settled = (): void => {
  trying(false);
  if (handheld && qualityName === wanted) swap(HEAVY, null);
};
let gaveUp = false;
/** The canyon could not be built, or the graphics have gone. If that was within the first seconds, the note stays, and the next try is a lighter one. `sure`: the browser itself has said that it was too much. */
export const giveUp = (sure = false): void => {
  gaveUp = true;
  if (sure && handheld && qualityName !== 'light') swap(HEAVY, `${qualityName} ${SURE}`);
};
if (handheld) addEventListener('pagehide', () => { if (!gaveUp) trying(false); }); // someone who leaves in time has not been thrown out
export const quality: QualityPreset = CONFIG.quality.presets[qualityName];

/** MSAA and shadow layout are fixed when the renderer starts, so a new preset restarts the page. The time of day comes along. */
export const changeQuality = (name: QualityName, clock: { hour: number; held: boolean }): void => {
  if (name === qualityName) return;
  try { localStorage.setItem(KEY, name); } catch { /* private mode: the URL still carries it */ }
  swap(HEAVY, null); // whoever asks for it may try it again
  const url = new URL(location.href);
  url.searchParams.set('quality', name);
  url.searchParams.set('time', clock.hour.toFixed(2));
  if (clock.held) url.searchParams.set('hold', '');
  else url.searchParams.delete('hold');
  location.replace(url);
};
