// Short rows of letters and digits for links: numbers of a few bits each, one after the other, with a sum at the end by which a damaged
// row is recognised. Gifts and postcards use it. Plain sums, so that they can be tested.

/** Digits and small letters that nobody mixes up, and that every mail and chat program leaves alone. */
const LETTERS = '0123456789abcdefghjkmnpqrstvwxyz', CHECK = 4;

/** Why a link can't be opened. */
export type Flaw = { why: 'broken' | 'newer' };

/** How many letters hold so many bits, without the sum at the end. */
export const lettersFor = (bits: number): number => Math.ceil(bits / 5);

/** The sum at the end. It changes with every letter before it. */
const checkOf = (letters: string): string => {
  let h = 0x811c9dc5;
  for (const c of letters) h = Math.imul(h ^ (LETTERS.indexOf(c) + 1), 0x01000193) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h = (h ^ (h >>> 12)) >>> 0;
  return Array.from({ length: CHECK }, (_, i) => LETTERS[(h >>> (i * 5)) & 31]).join('');
};

/** Each number with its size in bits. */
export const pack = (fields: readonly (readonly [value: number, size: number])[]): string => {
  const bits = fields.flatMap(([value, size]) => Array.from({ length: size }, (_, i) => (value >> (size - 1 - i)) & 1));
  while (bits.length % 5) bits.push(0);
  let letters = '';
  for (let i = 0; i < bits.length; i += 5) letters += LETTERS[parseInt(bits.slice(i, i + 5).join(''), 2)];
  return letters + checkOf(letters);
};

/** What `pack` has written, number by number. `letters`: how many there are without the sum. */
export interface Packed { code: string; letters: number; take(size: number): number }

/** Null for whatever `pack` has not written. `least`: the fewest letters that make sense, without the sum. */
export const unpack = (text: string, least: number): Packed | null => {
  // People read these aloud and type them. Capital letters are fine, and so are the ones that look like digits.
  const code = text.toLowerCase().replace(/o/g, '0').replace(/[il]/g, '1'), letters = code.slice(0, -CHECK);
  if (code.length < least + CHECK || code.length > 200 || [...code].some((c) => !LETTERS.includes(c)) || checkOf(letters) !== code.slice(-CHECK)) return null;
  const bits = [...letters].map((c) => LETTERS.indexOf(c).toString(2).padStart(5, '0')).join('');
  let at = 0;
  return { code, letters: letters.length, take: (size) => { const v = parseInt(bits.slice(at, at + size), 2); at += size; return v; } };
};

/** `page`: address of the game. What follows the # stays in the browser, and no server gets to see it. */
export const linkTo = (page: string, name: string, code: string): string => `${page.replace(/[?#].*$/, '')}#${name}=${code}`;
/** The code of this name in an address, or null if there is none. */
export const codeIn = (address: string, name: string): string | null => {
  const [, code] = address.match(new RegExp(`#(?:.*&)?${name}=([^&\\s]*)`, 'i')) ?? [];
  // Full stops, brackets and quotation marks from the sentence around it can stick to the end of a link.
  return code === undefined ? null : code.replace(/[^0-9a-z]+$/i, '');
};
