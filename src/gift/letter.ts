// How a gift fits into a link: the plant, its shape and its tune as a short row of letters and digits, with a number at the end by
// which a damaged one is recognised. Nothing in it says who has sent it. Plain sums, so that they can be tested.
import { CONFIG } from '../config.ts';
import type { Melody, Note } from '../world/melody.ts';

const T = CONFIG.gift.tune;

export interface Gift { /** Name of the plant. */ kind: string; /** 0..1, its own number, from which its size and shape follow. */ own: number; hue: number; melody: Melody }
/** What a link holds, or why it can't be opened. */
export type Opened = { gift: Gift; code: string } | { why: 'broken' | 'newer' };

/** Their place in this list goes into the link. New ones belong at the end, or older links would bring another plant. */
export const KINDS = ['tree0', 'tree1', 'tree2', 'tree3', 'tree4', 'lantern0', 'sail0', 'globe0', 'bell0', 'fern0', 'fern1', 'reed0', 'reed1', 'cushion0', 'rush0', 'lily0'] as const;

/** Digits and small letters that nobody mixes up, and that every mail and chat program leaves alone. */
const LETTERS = '0123456789abcdefghjkmnpqrstvwxyz', VERSION = 1, CHECK = 4;
/** Bits for the version, the plant, its own number, its hue and the number of notes. Then for each note: step, length and rest. */
const HEAD = [3, 5, 8, 8, 5] as const, NOTE = [4, 5, 4] as const;
const sum = (bits: readonly number[]) => bits.reduce((a, b) => a + b, 0), lettersFor = (notes: number) => Math.ceil((sum(HEAD) + notes * sum(NOTE)) / 5);

/** The number at the end. It changes with every letter before it. */
const checkOf = (letters: string): string => {
  let h = 0x811c9dc5;
  for (const c of letters) h = Math.imul(h ^ (LETTERS.indexOf(c) + 1), 0x01000193) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h = (h ^ (h >>> 12)) >>> 0;
  return Array.from({ length: CHECK }, (_, i) => LETTERS[(h >>> (i * 5)) & 31]).join('');
};

export const encode = ({ kind, own, hue, melody }: Gift): string => {
  const bits: number[] = [], put = (value: number, size: number) => { for (let i = size - 1; i >= 0; i--) bits.push((value >> i) & 1); }, share = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  const notes = melody.slice(0, T.notes);
  [VERSION, Math.max(0, (KINDS as readonly string[]).indexOf(kind)), share(own), share(hue), notes.length].forEach((v, i) => put(v, HEAD[i]));
  for (const n of notes) [n.step - T.steps[0], n.long - 1, n.rest].forEach((v, i) => put(v, NOTE[i]));
  while (bits.length % 5) bits.push(0);
  let letters = '';
  for (let i = 0; i < bits.length; i += 5) letters += LETTERS[parseInt(bits.slice(i, i + 5).join(''), 2)];
  return letters + checkOf(letters);
};

/** Reads what `encode` has written. Whatever else it is given, it says so and does no harm. */
export const decode = (text: string): Opened => {
  // People read these aloud and type them. Capital letters are fine, and so are the ones that look like digits.
  const code = text.toLowerCase().replace(/o/g, '0').replace(/[il]/g, '1'), letters = code.slice(0, -CHECK), broken: Opened = { why: 'broken' };
  if (code.length < lettersFor(0) + CHECK || code.length > 200 || [...code].some((c) => !LETTERS.includes(c)) || checkOf(letters) !== code.slice(-CHECK)) return broken;
  const bits = [...letters].map((c) => LETTERS.indexOf(c).toString(2).padStart(5, '0')).join('');
  let at = 0;
  const take = (size: number) => { const v = parseInt(bits.slice(at, at + size), 2); at += size; return v; };
  if (take(HEAD[0]) !== VERSION) return { why: 'newer' };
  const kind = KINDS[take(HEAD[1])] as string | undefined, own = take(HEAD[2]) / 255, hue = take(HEAD[3]) / 255, count = take(HEAD[4]);
  if (!kind || count > T.notes || letters.length !== lettersFor(count)) return broken;
  const melody: Note[] = Array.from({ length: count }, () => ({ step: take(NOTE[0]) + T.steps[0], long: take(NOTE[1]) + 1, rest: take(NOTE[2]) }));
  return { gift: { kind, own, hue, melody }, code };
};

/** `page`: address of the game. What follows the # stays in the browser, and no server gets to see it. */
export const linkOf = (gift: Gift, page: string): string => `${page.replace(/[?#].*$/, '')}#gift=${encode(gift)}`;
/** The gift in an address, or null if it holds none. */
export const openLink = (address: string): Opened | null => {
  const [, code] = address.match(/#(?:.*&)?gift=([^&\s]*)/i) ?? [];
  // Full stops, brackets and quotation marks from the sentence around it can stick to the end of a link.
  return code === undefined ? null : decode(code.replace(/[^0-9a-z]+$/i, ''));
};
