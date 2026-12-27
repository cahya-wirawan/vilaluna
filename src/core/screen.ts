// What a phone does by itself, and shouldn't while somebody is in the canyon.
import { handheld, phone } from './device.ts';

let wanted = false, lock: WakeLockSentinel | null = null;

const ask = async (): Promise<void> => {
  if (!wanted || lock || document.hidden || !navigator.wakeLock) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
    if (!wanted) void lock.release();
  } catch { lock = null; /* the battery is low, or the browser does not want to */ }
};

/** Whoever sits still for a while doesn't want the screen to go dark. */
export const stayAwake = (on: boolean): void => {
  if (!handheld || on === wanted) return;
  wanted = on;
  if (on) void ask(); else void lock?.release().catch(() => {});
};
if (handheld) document.addEventListener('visibilitychange', () => void ask());

/** The bars of the browser take a good part of a small screen. Must run inside a tap. The iPhone has no such thing for pages; there the icon on the home screen helps. */
export const fillScreen = (): void => {
  if (phone && document.fullscreenEnabled && !document.fullscreenElement) void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
};
