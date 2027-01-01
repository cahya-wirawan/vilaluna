// A garden as a piece of music. What the player has planted close together plays together, and the ground is its sheet. In the middle
// stands the oldest plant, the heart. A light goes around it with the sun: how far around a plant stands decides when it sounds, and
// how far from the heart decides how high. What kind of plant it is decides with which voice. Plain sums, so that they can be tested.
import { CONFIG } from '../config.ts';
import type { Plant } from './forestPlan.ts';
import type { Melody } from './melody.ts';

const G = CONFIG.gardenSong, B = G.beats;
type Place = { readonly x: number; readonly y: number; readonly z: number };
type Flat = { readonly x: number; readonly z: number };

/** One that the player has planted. `share`: how much of its full size it has. */
export interface Member extends Place {
  readonly plant: Plant; readonly species: string; /** Its own number, 0 to 1. */ readonly own: number;
  readonly height: number; readonly share: number; readonly aloft: boolean; readonly melody?: Melody;
}
/** Plants that play together. The heart is the first of them. */
export interface Bed { readonly heart: Member; readonly all: readonly Member[] }
/** One of them in the piece. `rank`: how high it sounds, from 0. `slot`: where on the way around it stands. */
export interface Voice { readonly member: Member; readonly rank: number; readonly slot: number }
/** The light comes by here, so many beats after the round has begun. */
export interface Stop { readonly slot: number; readonly at: number; readonly voices: readonly Voice[] }
/** One round. `beats`: until the next one begins. */
export interface Walk { readonly heart: Member; readonly stops: readonly Stop[]; readonly beats: number }

export const apart = (a: Flat, b: Flat): number => Math.hypot(a.x - b.x, a.z - b.z);
const close = (p: Member, heart: Member): boolean => p.aloft === heart.aloft && Math.abs(p.y - heart.y) < G.level && apart(p, heart) < G.within;
/** It is large enough to be heard. The heart always is. */
export const sounds = (p: Member, heart: Member): boolean => p === heart || p.share >= G.grown;

/** Which plants play together. `plants`: the oldest first. One that is added later never becomes the heart of a garden that is there already. */
export const bedsOf = (plants: readonly Member[]): Bed[] => {
  const hearts: Member[] = [];
  for (const p of plants) if (!hearts.some((h) => close(p, h))) hearts.push(p);
  for (;;) {
    // Everybody belongs to the nearest heart.
    const beds = hearts.map((heart) => ({ heart, all: [heart] }));
    for (const p of plants) {
      if (hearts.includes(p)) continue;
      const near = beds.filter((b) => close(p, b.heart)).sort((a, b) => apart(p, a.heart) - apart(p, b.heart))[0];
      near?.all.push(p);
    }
    // One that stands almost alone is no garden, and gives its neighbours to the next one.
    const lonely = beds.filter((b) => b.all.length < G.least).sort((a, b) => a.all.length - b.all.length)[0];
    if (!lonely) return beds;
    hearts.splice(hearts.indexOf(lonely.heart), 1);
  }
};

/** Enough of them are large enough. */
export const plays = ({ heart, all }: Bed): boolean => all.filter((p) => sounds(p, heart)).length >= G.least;

/** Where on the way around the heart a place lies. 0 is north, and it goes on to the east. */
export const slotOf = (heart: Flat, at: Flat): number => ((Math.round((Math.atan2(at.x - heart.x, heart.z - at.z) / (Math.PI * 2)) * B) % B) + B) % B;
/** How high somebody sounds who stands there. */
export const rankOf = (heart: Flat, at: Flat): number => Math.min(G.notes - 1, Math.floor((apart(heart, at) / G.within) * G.notes));
/** How many steps lie between two places on the way around, whichever way is shorter. */
const around = (a: number, b: number): number => { const d = Math.abs(a - b) % B; return Math.min(d, B - d); };

/** One round of a garden. `from`: where somebody stands who listens. It begins with whoever is closest to them, but it is the same piece from everywhere. */
export const walkOf = ({ heart, all }: Bed, from = 0): Walk => {
  const groups = new Map<number, Voice[]>();
  for (const member of all) {
    if (member === heart || !sounds(member, heart)) continue;
    const slot = slotOf(heart, member), voice = { member, slot, rank: rankOf(heart, member) };
    groups.set(slot, [...(groups.get(slot) ?? []), voice]);
  }
  const used = [...groups.keys()].sort((a, b) => a - b), n = used.length;
  if (!n) return { heart, stops: [], beats: G.few };
  const first = used.reduce((best, s, i) => (around(s, from) < around(used[best], from) ? i : best), 0), most = Math.max(G.rest, Math.ceil(G.few / n));
  let at = 0;
  const stops = used.map((_, i): Stop => {
    const slot = used[(first + i) % n], next = used[(first + i + 1) % n], now = at;
    // Where nothing grows, the light hurries on.
    at += Math.min(most, (next - slot + B) % B || B);
    return { slot, at: now, voices: groups.get(slot)!.sort((a, b) => a.rank - b.rank || a.member.own - b.member.own) };
  });
  return { heart, stops, beats: at };
};

/** Who of a stop sounds in this round. Where many stand in the same direction, they take turns. */
export const turnOf = ({ voices }: Stop, round: number): readonly Voice[] => {
  const turns = Math.ceil(voices.length / G.together), i = (round % turns) * G.together;
  return voices.slice(i, i + G.together);
};

/** Around a place where something could be planted: the stop before it, the place itself, and the stop after it. */
export const between = (walk: Walk, slot: number): [Stop | null, Stop | null] => {
  const others = walk.stops.filter((s) => s.slot !== slot);
  if (!others.length) return [null, null];
  const ahead = (s: Stop) => (s.slot - slot + B) % B, sorted = [...others].sort((a, b) => ahead(a) - ahead(b));
  return [sorted.at(-1)!, sorted[0]];
};

/** Where the light waits above a plant, or beside a trunk. `from`: where it comes from. */
export const crownOf = (p: Member, from: Flat): { x: number; y: number; z: number } => {
  const { trunk, height } = p.plant, d = apart(p, from), out = trunk > 0 ? trunk + G.light.beside : 0, [x, z] = d > 0.01 ? [(from.x - p.x) / d, (from.z - p.z) / d] : [0, 1];
  return { x: p.x + x * out, y: p.y + Math.min(G.light.highest, height * 0.9) + G.light.above, z: p.z + z * out };
};

/** The garden that the guide shows, as places on the ground. */
export const sampleGarden = (): [kind: string, x: number, z: number][] => {
  const { x, z, heart, plants } = G.sample;
  return [[heart, x, z], ...plants.map(([kind, deg, r]): [string, number, number] => [kind, x + Math.sin((deg * Math.PI) / 180) * r, z - Math.cos((deg * Math.PI) / 180) * r])];
};

/** Something to play to somebody who reads about a garden. `at`: seconds from the beginning. */
export interface Reading {
  readonly seconds: number;
  readonly notes: readonly { readonly member: Member; readonly rank: number; readonly why: 'own' | 'heart' | 'last'; readonly at: number; readonly loud: number }[];
  readonly grounds: readonly { readonly ground: number; readonly at: number; readonly seconds: number }[];
}
/** Two rounds of it, and the last chord. */
export const readingOf = (bed: Bed): Reading => {
  const walk = walkOf(bed), round = walk.beats * G.beat, notes: Reading['notes'][number][] = [], grounds: Reading['grounds'][number][] = [], end = round * 2;
  for (const i of [0, 1]) {
    grounds.push({ ground: i, at: round * i, seconds: round });
    notes.push({ member: bed.heart, rank: i, why: 'heart', at: round * i, loud: 0.9 });
    for (const s of walk.stops) turnOf(s, i).forEach((v, k) => notes.push({ member: v.member, rank: v.rank, why: 'own', at: round * i + (s.at + k * G.strum) * G.beat, loud: G.loud.first }));
  }
  const others = bed.all.filter((p) => p !== bed.heart && sounds(p, bed.heart)).sort((a, b) => apart(a, bed.heart) - apart(b, bed.heart));
  notes.push({ member: bed.heart, rank: 0, why: 'heart', at: end, loud: 0.9 });
  others.forEach((member, i) => notes.push({ member, rank: rankOf(bed.heart, member), why: 'last', at: end + 0.25 + (i / Math.max(1, others.length - 1)) * G.spread * 0.7, loud: 0.8 / Math.sqrt(Math.max(1, others.length / 6)) }));
  return { seconds: end + 4.2, notes, grounds };
};
