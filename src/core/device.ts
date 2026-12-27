import { flags } from './flags.ts';

const media = (query: string): boolean => globalThis.matchMedia?.(query).matches ?? false;

/** A phone or a tablet: fingers are what people mostly point with. A laptop with a touch screen is none, for it has a mouse as well. */
export const handheld = !flags.bench && (flags.touch || media('(pointer: coarse)'));
/** Small enough to be held in one hand. */
export const phone = handheld && Math.min(globalThis.screen?.width ?? 0, globalThis.screen?.height ?? 0) < 600;
