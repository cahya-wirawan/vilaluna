// How a gift fits into a link: the plant, its shape and its tune as a short row of letters and digits, see code.ts. Nothing in it says who has
// sent it.
import { CONFIG } from '../config.ts';
import type { Melody, Note } from '../world/melody.ts';
import { codeIn, lettersFor, linkTo, pack, unpack, type Flaw } from './code.ts';

const T = CONFIG.gift.tune;

export interface Gift { /** Name of the plant. */ kind: string; /** 0..1, its own number, from which its size and shape follow. */ own: number; hue: number; melody: Melody }
/** What a link holds, or why it can't be opened. */
export type Opened = { gift: Gift; code: string } | Flaw;

/** Their place in this list goes into the link. New ones belong at the end, or older links would bring another plant. */
export const KINDS = ['tree0', 'tree1', 'tree2', 'tree3', 'tree4', 'lantern0', 'sail0', 'globe0', 'bell0', 'fern0', 'fern1', 'reed0', 'reed1', 'cushion0', 'rush0', 'lily0', 'blossom0', 'blossom1'] as const;

const VERSION = 1;
/** Bits for the version, the plant, its own number, its hue and the number of notes. Then for each note: step, length and rest. */
const HEAD = [3, 5, 8, 8, 5] as const, NOTE = [4, 5, 4] as const;
const sum = (bits: readonly number[]) => bits.reduce((a, b) => a + b, 0), lettersOf = (notes: number) => lettersFor(sum(HEAD) + notes * sum(NOTE));

export const encode = ({ kind, own, hue, melody }: Gift): string => {
  const share = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255), notes = melody.slice(0, T.notes), head = [VERSION, Math.max(0, (KINDS as readonly string[]).indexOf(kind)), share(own), share(hue), notes.length];
  return pack([...head.map((v, i) => [v, HEAD[i]] as const), ...notes.flatMap((n) => [n.step - T.steps[0], n.long - 1, n.rest].map((v, i) => [v, NOTE[i]] as const))]);
};

/** Reads what `encode` has written. Whatever else it is given, it says so and does no harm. */
export const decode = (text: string): Opened => {
  const packed = unpack(text, lettersOf(0));
  if (!packed) return { why: 'broken' };
  const { code, letters, take } = packed;
  if (take(HEAD[0]) !== VERSION) return { why: 'newer' };
  const kind = KINDS[take(HEAD[1])] as string | undefined, own = take(HEAD[2]) / 255, hue = take(HEAD[3]) / 255, count = take(HEAD[4]);
  if (!kind || count > T.notes || letters !== lettersOf(count)) return { why: 'broken' };
  const melody: Note[] = Array.from({ length: count }, () => ({ step: take(NOTE[0]) + T.steps[0], long: take(NOTE[1]) + 1, rest: take(NOTE[2]) }));
  return { gift: { kind, own, hue, melody }, code };
};

/** `page`: address of the game. */
export const linkOf = (gift: Gift, page: string): string => linkTo(page, 'gift', encode(gift));
/** The gift in an address, or null if it holds none. */
export const openLink = (address: string): Opened | null => {
  const code = codeIn(address, 'gift');
  return code === null ? null : decode(code);
};
