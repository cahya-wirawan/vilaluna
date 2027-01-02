// What becomes of a seed: which plant it carries, how fast that grows, and where it would. Plain sums, so that they can be tested.
import { CONFIG } from '../config.ts';
import type { ForestPlan, Plant } from './forestPlan.ts';
import { recallMelody, type Melody } from './melody.ts';

const P = CONFIG.planting;
type Kind = ForestPlan['kinds'][number];

/** What makes a plant this very one, wherever its seed ends up. */
export interface Trait {
  /** 0..1, its own number, as for every plant. */
  own: number;
  hue: number;
  /** A tune that somebody has hummed to it. */
  melody?: Melody;
  /** A friend has sent it. */
  gift?: boolean;
}
/** Something the player has planted. `kind` is the name of the plant, `age` in seconds. */
export interface Sown extends Trait { kind: string; x: number; y: number; z: number; yaw: number; age: number }
/** A seed of a certain plant. */
export interface Heirloom { kind: string; trait: Trait }

/** Whether it would be a pity to lose the seed of this plant. */
export const dear = (trait: Trait | null | undefined): trait is Trait => Boolean(trait && (trait.gift || trait.melody?.length));

/** The plants that grow from the seeds of others. The hero tree, the elder of the fen and the old tree of the moor have seeds of their smaller kin. */
const HEIRS: Record<string, string> = { hero: 'tree2', oldtree: 'blossom1', elder: 'lantern0', lantern: 'lantern0', sail: 'sail0', globe: 'globe0', cushion: 'cushion0', rush: 'rush0', lily: 'lily0' };
/** The kind that a seed of this plant carries, or null if it has none. `name` with or without the number of its variant. */
export const heir = (name: string, own = 0): string | null => {
  const species = name.replace(/\d+$/, '');
  if (HEIRS[species]) return HEIRS[species];
  // Those of the lake have seeds of the slender ones.
  if (species === 'tree') return /\d$/.test(name) ? `tree${Number(name.slice(4)) % 5}` : `tree${Math.floor(own * 5) % 5}`;
  if (species === 'blossom' && /\d$/.test(name)) return name;
  return species === 'fern' || species === 'reed' || species === 'blossom' ? `${species}${own < 0.5 ? 0 : 1}` : species === 'bell' ? 'bell0' : null;
};

/** This one grows on a single rock in the sky. Neither the wind nor an animal brings its seed. */
export const SCARCE: readonly string[] = ['lily0'];

/** What people would call it. */
export const NAMES: Record<string, string> = { tree: 'a fan tree', blossom: 'a blossom tree', lantern: 'a lantern tree', sail: 'a sail tree', globe: 'a drift-globe', bell: 'a bell flower', fern: 'a fern', reed: 'a reed', cushion: 'cushion moss', rush: 'a bead rush', lily: 'a cloud lily' };
export const nameOf = (kind: string): string => NAMES[kind.replace(/\d+$/, '')] ?? 'a plant';

/** Share of its full height at an age in seconds: a sprout within moments, then ever more slowly. */
export const grown = (age: number, tree: boolean): number => {
  const first = P.sprout[tree ? 'tree' : 'small'], up = Math.min(1, Math.max(0, age / P.sproutSeconds)), on = Math.min(1, Math.max(0, (age - P.sproutSeconds) / (P.minutes[tree ? 'tree' : 'small'] * 60)));
  return first * (1 - (1 - up) ** 3) + (1 - first) * (1 - (1 - on) ** 2.2);
};
/** Seconds until a plant is fully grown. */
export const fullAge = (tree: boolean): number => P.sproutSeconds + P.minutes[tree ? 'tree' : 'small'] * 60;

/** Scale of the grown plant. Planted trees stay slender, so that a grove of them still lets the light through. */
export const fullScale = ({ height, trunk }: Kind, own: number): number => (trunk > 0 ? (P.treeHeight * (0.88 + 0.3 * own)) / height : 0.9 + 0.35 * own);

/** Why nothing can be planted at a place. */
export type Refusal = 'full' | 'steep' | 'bare' | 'close' | 'taken';
export const REFUSALS: Record<Refusal, string> = { full: 'no room for more', steep: 'too steep for roots', bare: 'too bare here', close: 'a tree needs more room', taken: 'something grows here' };

/** What the ground at a place is like. `keep`: places where no tree may stand in the way, or nothing at all. */
export interface Soil { fertility: number; slope: number; keep: readonly { x: number; z: number; r: number; all?: boolean }[] }

/** Whether a seed would grow at a place, and if not, why. `near`: all plants around it. */
export const refusal = (kind: Kind, at: { x: number; y: number; z: number }, soil: Soil, near: readonly Plant[], sown: readonly { tree: boolean }[]): Refusal | null => {
  const tree = kind.trunk > 0;
  if (sown.length >= P.most || (tree && sown.filter((s) => s.tree).length >= P.trees)) return 'full';
  if (soil.slope > P.slope) return 'steep';
  if (soil.fertility < P.soil) return 'bare';
  const kept = soil.keep.find((k) => (tree || k.all) && Math.hypot(k.x - at.x, k.z - at.z) < k.r);
  if (kept?.all) return 'taken';
  for (const p of near) {
    if (Math.abs(p.y - at.y) > 5) continue;
    const d = Math.hypot(p.x - at.x, p.z - at.z), trunk = p.trunk > 0;
    if (tree && trunk && d < P.room.tree + p.trunk) return 'close';
    if (d < (trunk ? p.trunk + 0.5 : P.room.small)) return 'taken';
  }
  return kept ? 'close' : null;
};

const number = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const extras = (v: Partial<Trait>): Pick<Trait, 'melody' | 'gift'> => { const melody = recallMelody(v.melody); return { ...(melody.length && { melody }), ...(v.gift === true && { gift: true }) }; };
/** Takes over what is sound in a stored trait, or null if there is none. */
export const recallTrait = (v: unknown): Trait | null => {
  const t = v as Partial<Trait> | null | undefined;
  return number(t?.own, 0, 1) && number(t?.hue, 0, 1) ? { own: t.own, hue: t.hue, ...extras(t) } : null;
};
/** Whether a kind of plant can grow from a seed at all. */
export const sowable = (name: string): boolean => heir(name) === name || /^(tree|fern|reed|blossom)\d$/.test(name);
/** Takes over what is sound in a stored list, and ignores the rest. `away`: seconds that have passed since it was stored. */
export const recall = (list: unknown, kinds: readonly Kind[], away: number): Sown[] => {
  if (!Array.isArray(list)) return [];
  const M = CONFIG.world.map, kept: Sown[] = [], since = Math.max(0, Number.isFinite(away) ? away : 0);
  let trees = 0;
  for (const s of list as Partial<Sown>[]) {
    const kind = kinds.find((k) => k.name === s?.kind);
    if (!kind || !sowable(kind.name)) continue;
    if (!number(s.x, M.x - M.half, M.x + M.half) || !number(s.z, M.z - M.half, M.z + M.half) || !number(s.y, -40, 80)) continue;
    if (kept.length >= P.most || (kind.trunk > 0 && ++trees > P.trees)) continue;
    kept.push({ kind: kind.name, x: s.x, y: s.y, z: s.z, yaw: number(s.yaw, -10, 10) ? s.yaw : 0, hue: number(s.hue, 0, 1) ? s.hue : 0.4, own: number(s.own, 0, 1) ? s.own : 0.5, age: (number(s.age, 0, 1e9) ? s.age : 0) + since, ...extras(s) });
  }
  return kept;
};
