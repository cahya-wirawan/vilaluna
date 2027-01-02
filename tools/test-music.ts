// A garden that plays, without graphics and sound: node tools/test-music.ts
//  1. Which plants play together, and who is the heart of a garden.
//  2. The piece: the same from everywhere, and a new plant changes nothing about what the others sing.
//  3. It begins when somebody hums beside it, comes to an end by itself, and goes on for those who stay and are still.
//  4. The light is at each plant when it sounds.
//  5. Tunes, guests, and gardens that are very full.
//  6. Somebody plants, takes out or walks away while it plays.
//  7. What is kept for the next visit.
//  8. The notes: every chord that it stands on, in every light of the day.
//  9. Its page in the journal.
import { Harmony } from '../src/audio/harmony.ts';
import { CONFIG } from '../src/config.ts';
import { PAGES } from '../src/journal/pages.ts';
import { SCORE_PAGE, ScorePage } from '../src/journal/scorePage.ts';
import type { Plant } from '../src/world/forestPlan.ts';
import { bedsOf, between, crownOf, plays, rankOf, readingOf, slotOf, sounds, turnOf, walkOf, type Bed, type Member } from '../src/world/gardenScore.ts';
import { GardenSong, type Listener, type Round, type Sounding } from '../src/world/gardenSong.ts';
import type { Guest } from '../src/world/guests.ts';
import type { Melody } from '../src/world/melody.ts';
import { random } from '../src/world/noise.ts';

const G = CONFIG.gardenSong, dt = 1 / 60;
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); if (!ok) failed++; };

const KINDS = ['tree', 'blossom', 'lantern', 'sail', 'globe', 'bell', 'fern', 'reed', 'cushion', 'rush', 'lily'];
let count = 0;
const plant = (x: number, z: number, o: { species?: string; y?: number; share?: number; aloft?: boolean; melody?: Melody; height?: number } = {}): Member => {
  const species = o.species ?? KINDS[count % KINDS.length], height = o.height ?? 0.8, y = o.y ?? 0;
  return { plant: { species, x, y, z, height, trunk: 0 } as unknown as Plant, species, own: (count++ * 0.37) % 1, x, y, z, height, share: o.share ?? 1, aloft: o.aloft ?? false, melody: o.melody };
};
/** A garden around a place: so many plants, scattered as somebody would plant them. */
const garden = (n: number, x: number, z: number, seed = 1): Member[] => {
  const rnd = random(seed), all = [plant(x, z)];
  while (all.length < n) {
    const a = rnd() * Math.PI * 2, r = 1 + rnd() * (G.within - 1.3), p = { x: x + Math.sin(a) * r, z: z - Math.cos(a) * r };
    if (all.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 0.45)) all.push(plant(p.x, p.z));
  }
  return all;
};

/** Somebody beside a garden. `log`: what has sounded, and when. */
class Visitor {
  readonly who: Listener & { x: number; y: number; z: number; still: number; humming: boolean } = { x: 0, y: 0, z: 2, still: 0, humming: false };
  readonly notes: (Sounding & { at: number })[] = [];
  readonly rounds: (Round & { at: number })[] = [];
  readonly log: { at: number; what: string }[] = [];
  readonly song: GardenSong;
  plants: Member[];
  time = 0;
  constructor(plants: Member[], guests: Guest[] = []) {
    this.plants = plants;
    const s = this.song = new GardenSong(() => this.plants, () => guests), note = (what: string, lead = 0) => void this.log.push({ at: this.time + lead, what });
    s.onBegin = () => note('begin');
    s.onRound = (r, lead) => { note(`round ${r.index}`, lead); this.rounds.push({ ...r, at: this.time + lead }); };
    s.onNote = (n, lead) => void this.notes.push({ ...n, at: this.time + lead });
    s.onGuest = (g, ranks, lead) => note(`guest ${g} ${ranks.join(',')}`, lead);
    s.onTune = (m, lead) => note(`tune ${m.own}`, lead);
    s.onClose = () => note('close');
    s.onEnd = (whole) => note(`end ${whole}`);
  }
  step(each: () => void = () => {}): void { this.time += dt; this.song.update(dt, this.who); each(); }
  wait(seconds: number, until: () => boolean = () => false, each?: () => void): number { const from = this.time; while (this.time - from < seconds && !until()) this.step(each); return this.time - from; }
  hum(seconds = 1.2): boolean { const heard = this.song.hum(this.who); this.who.humming = true; this.wait(seconds); this.who.humming = false; return heard; }
  get over(): boolean { return !this.song.active; }
  has(what: string): number { return this.log.filter((l) => l.what.startsWith(what)).length; }
}

// ---------------------------------------------------------------- 1. gardens
{
  check(bedsOf([]).length === 0 && bedsOf([plant(0, 0), plant(1, 0)]).length === 0, 'two plants are no garden yet');
  const three = [plant(0, 0), plant(1.5, 0), plant(0, 2)], [bed] = bedsOf(three);
  check(bed.heart === three[0] && bed.all.length === 3, 'three are one, and the oldest is its heart');
  const more = [...three, plant(-3, 1), plant(5, 1)];
  check(bedsOf(more)[0].heart === three[0], 'whatever is planted later, the heart stays');
  const far = [...garden(6, 0, 0, 3), ...garden(6, 40, 0, 4)], two = bedsOf(far);
  check(two.length === 2 && two.every((b) => b.all.length === 6) && two[0].heart === far[0] && two[1].heart === far[6], 'two places with plants are two gardens');
  const line = Array.from({ length: 30 }, (_, i) => plant(i * 1.1, 0)), beds = bedsOf(line), inside = beds.flatMap((b) => b.all);
  check(new Set(inside).size === inside.length && inside.length === line.length, 'a long row is several gardens, and everybody belongs to one of them');
  check(beds.every((b) => b.all.every((p) => Math.hypot(p.x - b.heart.x, p.z - b.heart.z) <= G.within)), 'nobody is further from the heart than they can be');
  check(bedsOf([plant(0, 0), plant(1, 0, { y: 9 }), plant(0, 1)]).length === 0 && bedsOf([plant(0, 0), plant(1, 0, { aloft: true }), plant(0, 1)]).length === 0, 'plants high above, or on a floating rock, belong to another garden');
  const small = [plant(0, 0, { share: 0.1 }), plant(1, 0, { share: 0.1 }), plant(0, 1, { share: 0.5 })];
  check(!plays(bedsOf(small)[0]) && plays(bedsOf([small[0], plant(1, 0, { share: 0.4 }), small[2]])[0]), 'sprouts have no voice yet, young plants do');
  let worst = '';
  for (let s = 0; s < 60; s++) {
    const rnd = random(s + 10), all = Array.from({ length: 64 }, () => plant(rnd() * 46, rnd() * 46)), found = bedsOf(all);
    const members = found.flatMap((b) => b.all);
    if (new Set(members).size !== members.length || found.some((b) => b.all.length < G.least || b.all[0] !== b.heart)) worst = `seed ${s}`;
  }
  check(!worst, `any 64 plants: every garden has enough of them, and nobody plays in two ${worst}`);
}

// ---------------------------------------------------------------- 2. the piece
{
  check(slotOf({ x: 0, z: 0 }, { x: 0, z: -3 }) === 0 && slotOf({ x: 0, z: 0 }, { x: 3, z: 0 }) === G.beats / 4 && slotOf({ x: 0, z: 0 }, { x: -3, z: 0 }) === (G.beats * 3) / 4, 'the way around begins in the north and goes east, as the sun does');
  const ranks = Array.from({ length: 40 }, (_, i) => rankOf({ x: 0, z: 0 }, { x: (i / 39) * G.within, z: 0 }));
  check(ranks[0] === 0 && ranks.at(-1) === G.notes - 1 && ranks.every((r, i) => !i || r >= ranks[i - 1]), `the further from the heart, the higher: ${G.notes} notes`);
  const all = garden(9, 4, -7, 5), [bed] = bedsOf(all), pieces = Array.from({ length: G.beats }, (_, from) => walkOf(bed, from));
  const turned = (from: number) => { const { stops, beats } = pieces[from], k = stops.findIndex((s) => s.slot === pieces[0].stops[0].slot); return stops.map((_, i) => { const s = stops[(k + i) % stops.length]; return `${(s.at - stops[k].at + beats) % beats}:${s.voices.map((v) => v.rank).join('/')}`; }).join(' '); };
  check(pieces.every((p, i) => p.beats === pieces[0].beats && turned(i) === turned(0)), 'it is the same piece from wherever somebody listens');
  check(pieces.every((p) => p.stops.every((s, i) => s.at === 0 ? i === 0 : s.at > p.stops[i - 1].at) && p.stops.at(-1)!.at < p.beats), 'one plant comes after the other');
  const grown = [...all, plant(4 + 2.2, -7 + 3.1)], after = walkOf(bedsOf(grown)[0]), before = pieces[0], told = (w: typeof before) => w.stops.flatMap((s) => s.voices).filter((v) => v.member !== grown.at(-1)).map((v) => `${v.member.own}:${v.rank}:${v.slot}`);
  check(told(after).join() === told(before).join(), 'a new plant changes neither the notes of the others nor their order');
  const sizes = Array.from({ length: 40 }, (_, i) => walkOf(bedsOf(garden(3 + i, 0, 0, i + 1))[0]).beats * G.beat);
  check(Math.min(...sizes) >= 4 && Math.max(...sizes) <= G.beats * G.beat + 0.01, `a round takes ${Math.min(...sizes).toFixed(1)} to ${Math.max(...sizes).toFixed(1)} s, with 3 plants or with 42`);
  const row = [plant(0, 0), ...Array.from({ length: 7 }, (_, i) => plant(0, -0.9 * (i + 1)))], [stop] = walkOf(bedsOf(row)[0]).stops, heard = new Set<Member>();
  for (let r = 0; r < 4; r++) { const now = turnOf(stop, r); if (now.length > G.together) heard.clear(); now.forEach((v) => heard.add(v.member)); }
  check(heard.size === 7, `seven in the same direction take turns, never more than ${G.together} at once`);
  const [prev, next] = between(before, slotOf(bed.heart, before.stops[2].voices[0].member));
  check(prev === before.stops[1] && next === before.stops[3], 'between whom a place lies');
}

// ---------------------------------------------------------------- 3. beginning and end
{
  const v = new Visitor(garden(7, 0, 0, 8));
  v.who.z = 30;
  check(!v.hum() && v.over, 'far away from it nothing happens');
  v.who.z = 2;
  check(v.hum(2) && v.song.stage === 'listens' && !v.notes.length, 'it listens as long as somebody hums');
  const wait = v.wait(10, () => v.notes.length > 0);
  check(wait > G.breath && wait < 4, `then a light gathers, and ${wait.toFixed(1)} s later the first plant sounds`);
  const length = v.wait(180, () => v.over);
  check(length > G.seconds && length < 60 && v.has('end true') === 1 && v.song.heard === 1, `for somebody who walks about, it is over after ${length.toFixed(0)} s`);
  check(v.rounds.length >= G.rounds && v.rounds.every((r, i) => !i || Math.abs(r.at - v.rounds[i - 1].at - v.rounds[i - 1].seconds) < 1e-3), 'one round follows the other without a gap');
  const late = v.notes.filter((n) => n.why === 'own').map((n) => { const r = v.rounds.findLast((q) => q.at <= n.at + 1e-6)!, beat = (n.at - r.at) / G.beat; return Math.abs(beat / G.strum - Math.round(beat / G.strum)); });
  check(Math.max(...late) < 0.01, 'every note is on the beat');
  const sung = new Set(v.notes.filter((n) => n.why === 'own').map((n) => n.member)), last = v.notes.filter((n) => n.why === 'last');
  check(sung.size === 6 && last.length === 6 && v.notes.some((n) => n.why === 'answer') && v.notes.filter((n) => n.why === 'heart').length > v.rounds.length, 'every plant has sounded, and in the end all of them together');
  check(v.wait(20, () => v.song.active) > 19, 'then it is quiet');

  const still = new Visitor(garden(7, 0, 0, 8));
  still.hum();
  still.who.still = 1;
  check(still.wait(180, () => still.over) > 179 && still.rounds.length > 15, 'for somebody who is still, it goes on');
  still.who.still = 0;
  const rest = still.wait(60, () => still.over);
  check(rest < 25, `and when they get up, it ends ${rest.toFixed(0)} s later`);

  const again = new Visitor(garden(7, 0, 0, 8));
  again.hum();
  again.wait(G.seconds);
  const rounds = again.rounds.length;
  check(again.song.hum(again.who), 'whoever hums along is answered by nobody else');
  again.wait(60, () => again.over);
  check(again.rounds.length > v.rounds.length - 0 && again.rounds.length > rounds, 'and hears another round');
}

// ---------------------------------------------------------------- 4. the light
{
  const v = new Visitor(garden(9, 3, 3, 12)), off: number[] = [], jumps: number[] = [];
  v.who.x = 3; v.who.z = 5;
  v.hum();
  let seen = 0, before: { x: number; y: number; z: number } | null = null;
  const due: (Sounding & { at: number })[] = [];
  v.wait(120, () => v.over, () => {
    for (; seen < v.notes.length; seen++) if (v.notes[seen].why === 'own') due.push(v.notes[seen]);
    const at = v.song.light();
    if (at && before) jumps.push(Math.hypot(at.x - before.x, at.y - before.y, at.z - before.z) / dt);
    before = at;
    while (due.length && due[0].at <= v.time + 1e-9) {
      const n = due.shift()!, { stops } = v.rounds.findLast((r) => r.at <= n.at + 1e-6)!.walk, stop = stops.find((s) => s.voices.some((w) => w.member === n.member))!, voices = turnOf(stop, v.rounds.findLast((r) => r.at <= n.at + 1e-6)!.index);
      // Two in the same direction: the light is between them, and the second one follows at once.
      if (at && voices.length === 1) { const c = crownOf(n.member, v.plants[0]); off.push(Math.hypot(c.x - at.x, c.z - at.z)); }
    }
  });
  check(off.length > 8 && Math.max(...off) < 0.25, `it is beside every plant that sounds (at most ${(Math.max(...off) * 100).toFixed(0)} cm away)`);
  check(jumps.length > 1000 && Math.max(...jumps) < 16, `and never jumps: at most ${Math.max(...jumps).toFixed(1)} m/s`);
  check(v.song.light() === null, 'in the end it is gone');
}

// ---------------------------------------------------------------- 5. tunes, guests, and very full gardens
{
  const melody: Melody = [{ step: 0, long: 2, rest: 0 }, { step: 2, long: 2, rest: 1 }, { step: 4, long: 3, rest: 0 }];
  const all = [...garden(6, 0, 0, 20), plant(1.9, 1.6, { melody }), plant(-2.3, -1.2, { melody })], v = new Visitor(all, ['bloomtail', 'snail', 'tumbler', 'moths']);
  v.hum();
  v.who.still = 1;
  v.wait(90);
  const tunes = v.log.filter((l) => l.what.startsWith('tune')), who = new Set(tunes.map((t) => t.what));
  check(tunes.length >= 3 && who.size === 2 && v.rounds.every((r) => (r.singer !== null) === (r.index % 2 === 1)), 'plants that know a tune sing it, one after the other, every second round');
  const own = (odd: boolean) => v.notes.filter((n) => n.why === 'own' && (v.rounds.findLast((r) => r.at <= n.at + 1e-6)!.index % 2 === 1) === odd && n.at > v.rounds[1].at).map((n) => n.loud);
  check(Math.max(...own(true)) < Math.min(...own(false)), 'meanwhile the others are softer');
  check(['bloomtail', 'snail', 'tumbler', 'moths'].every((g) => v.has(`guest ${g}`) > 0) && v.log.findIndex((l) => l.what.startsWith('guest')) > v.log.findIndex((l) => l.what === 'round 1'), 'the guests join in from the second round on');
  const first = v.rounds[2].walk.stops.slice(0, 3).map((s) => turnOf(s, 2)[0].rank).join(',');
  check(v.log.some((l) => l.what === `guest bloomtail ${first}`), 'the bloomtail whistles what the first three plants have played');

  const full = new Visitor(garden(64, 0, 0, 31));
  full.hum();
  full.wait(90, () => full.over);
  const within = full.notes.map((n) => full.notes.filter((m) => m.at >= n.at && m.at < n.at + 1).length);
  check(full.has('end true') === 1 && Math.max(...within) <= 30, `64 plants in one garden: at most ${Math.max(...within)} notes in one second`);
  const loudest = Math.max(...full.notes.filter((n) => n.why === 'own').map((n) => n.loud)), few = Math.max(...v.notes.filter((n) => n.why === 'own').map((n) => n.loud));
  check(loudest < few * 0.7, 'and each of them is softer than in a small one');
  check(new Set(full.notes.filter((n) => n.why === 'last').map((n) => n.member)).size === 63, 'in the end, all of them have a voice');
}

// ---------------------------------------------------------------- 6. things change
{
  const all = garden(7, 0, 0, 8), v = new Visitor(all), fresh = plant(1.1, -5.2);
  v.hum(); v.who.still = 1;
  v.wait(12);
  v.plants = [...all, fresh];
  v.wait(30);
  check(v.notes.some((n) => n.member === fresh), 'what is planted while it plays joins in with the next round');
  v.plants = all.filter((p) => p !== all[3]);
  const gone = v.time;
  v.wait(40);
  check(!v.notes.some((n) => n.member === all[3] && n.at > gone + v.rounds[0].seconds + 1) && v.song.active, 'what is taken out falls silent, and the others go on');
  v.plants = all.slice(1);
  v.wait(20, () => v.over);
  check(v.over && v.has('end false') === 1, 'without its heart it ends');

  const away = new Visitor(all);
  away.hum(); away.wait(8);
  away.who.x = 40;
  away.step();
  check(away.over && away.has('end false') === 1 && away.song.heard === 0, 'whoever walks far away leaves it, and nothing is counted');
  away.who.x = 0;
  away.hum(); away.wait(8);
  const notes = away.notes.length;
  away.song.stop();
  away.wait(5);
  check(away.notes.length === notes && away.song.light() === null, 'it can be stopped at once');
  const lag = new Visitor(all);
  lag.hum(); lag.wait(5);
  lag.song.update(4, lag.who);
  lag.wait(60, () => lag.over);
  check(lag.has('end true') === 1, 'a long pause between two pictures breaks nothing');
}

// ---------------------------------------------------------------- 7. what is kept
{
  const song = new GardenSong(() => []);
  const taken = (v: unknown) => { song.restore(v); return song.heard; };
  check(taken(3) === 3 && taken(undefined) === 0 && taken('7') === 0 && taken(-2) === 0 && taken(1.5) === 0 && taken(NaN) === 0 && taken({}) === 0 && taken(1e12) === 1e6, 'how often it was heard, and nothing that makes no sense');
}

// ---------------------------------------------------------------- 8. the notes
{
  const h = new Harmony(), semis = (f: number) => Math.round(12 * Math.log2(f / h.root)), names: string[] = [];
  let clean = true, low = true, rises = true;
  for (const hour of [1, 6, 12, 18.5, 22]) {
    h.advance(hour);
    names.push(h.mode.name);
    const ladder = Array.from({ length: G.notes + G.answers.higher }, (_, i) => semis(h.pitch(h.rung(i))));
    if (ladder.some((s, i) => i && s <= ladder[i - 1])) rises = false;
    // No two notes of the ladder that could sound together are a semitone apart.
    for (const a of ladder) for (const b of ladder) if ((a - b + 120) % 12 === 1) clean = false;
    for (let g = 0; g < G.grounds; g++) {
      const bass = h.mode.grounds[g], root = semis(h.pitch(bass)), fifth = semis(h.pitch(bass + 4));
      if (fifth - root !== 7) low = false;
    }
  }
  check(new Set(names).size === 4 && rises, 'the ladder goes up in every light of the day');
  check(clean, 'none of its notes is a semitone away from another');
  check(low, 'every chord that a round stands on has a clean fifth');
}

// ---------------------------------------------------------------- 9. the journal
{
  const told: string[] = [], all = garden(11, 40, -20, 5), w: { heard: number; shown: Bed | null; audible: boolean } = { heard: 0, shown: bedsOf(all)[0], audible: true };
  const page = new ScorePage({ get heard() { return w.heard; }, get shown() { return w.shown; }, get audible() { return w.audible; }, hue: () => '#80ffcc', recite: (bed) => { told.push('play'); return readingOf(bed); }, hush: (cut) => void told.push(cut ? 'cut' : 'done') }, () => 'H');
  const fits = (s: string) => !/NaN|undefined/.test(s) && [...s.matchAll(/(-?[\d.]+) (-?[\d.]+)(?=[CLM"\s]|$)/g)].slice(1).every((m) => Number(m[1]) > -4 && Number(m[1]) < 164 && Number(m[2]) > -4 && Number(m[2]) < 104);
  const { text, hint, title } = SCORE_PAGE;
  check(text.length > 60 && text.length < 290 && hint.length > 20 && hint.length < 240 && !`${text}${hint}`.match(/[—·]|\s-\s|\s\s|[a-z]$/) && page.holds('score') && !page.holds('plays') && PAGES.filter((p) => p.chapter === SCORE_PAGE.chapter).length < 9 && PAGES.every((p) => p.title !== title && p.name !== 'score'), 'the page has its words, and room in its chapter');
  check(!page.titled() && !page.sounds() && page.words(SCORE_PAGE) === hint && !page.sketch().includes('tone') && fits(page.sketch()) && page.advice().startsWith('H hums'), 'before anybody has heard it there is a hint, and nothing to listen to');
  w.heard = 1;
  const bed = w.shown!, singers = bed.all.filter((m) => sounds(m, bed.heart)).length, tones = (s: string) => s.split('class="tone').length - 1;
  check(page.titled() && page.sounds() && page.words(SCORE_PAGE) === text && tones(page.sketch()) === singers && fits(page.sketch()) && page.advice().startsWith('Eleven plants play'), `afterwards it shows each of the ${singers} plants that play`);
  check(KINDS.every((species) => { w.shown = bedsOf([plant(0, 0, { species }), plant(2, 0, { species }), plant(0, 2, { species })])[0]; return fits(page.sketch()) && page.sketch().length > 900; }), 'every kind of plant can be drawn from above');
  w.shown = bedsOf(garden(60, 0, 0, 9))[0];
  check(fits(page.sketch()) && page.sketch().length < 60_000, `and so can a very full garden, in ${(page.sketch().length / 1024).toFixed(0)} KB`);
  w.shown = bed;
  page.play();
  const { seconds, notes } = readingOf(bed), lit = page.sketch().split('sounding 1.3s').length - 1;
  check(lit === notes.length && seconds > 12 && seconds < 40, `while it plays for ${seconds.toFixed(0)} s, a plant lights up for each of the ${lit} notes`);
  let ends = 0;
  for (let t = 0; t < seconds + 3; t += 0.5) if (page.update(0.5)) ends++;
  page.play(); page.update(1); page.stop(); page.stop();
  check(told.join() === 'play,done,play,cut' && ends === 1, 'it knows when it is over, and is quiet when the page is turned');
  w.shown = null;
  check(!page.sounds() && tones(page.sketch()) === 0 && fits(page.sketch()) && page.advice().startsWith('Nothing plays'), 'without a garden the page is empty again, and says so');
}

console.log(failed ? `${failed} checks failed` : 'A garden that plays: all checks passed');
process.exitCode = failed ? 1 : 0;
