// The field journal, without a browser: node tools/test-journal.ts
import { readFileSync } from 'node:fs';
import { CONFIG } from '../src/config.ts';
import { CHAPTERS, pageOf, PAGES, PLANT_PAGES } from '../src/journal/pages.ts';
import { CarvingBook, STONE_PAGES } from '../src/journal/carvingBook.ts';
import { LAMP_PAGE } from '../src/journal/lampPage.ts';
import { choose, see, type Cast, type Scenery, type Subject, type View } from '../src/journal/sight.ts';
import { sketch, SKETCHED } from '../src/journal/sketches.ts';
import { sound } from '../src/journal/store.ts';
import { STORY, type CarvingName } from '../src/world/carvings.ts';
import { crownRoot } from '../src/world/crownPlan.ts';
import { FIND_TITLES, FINDS } from '../src/world/finds.ts';
import { placesOf } from '../src/world/places.ts';
import { raftSpots } from '../src/world/rafts.ts';
import { DREAMS } from '../src/world/dreams.ts';
import { SEASONS } from '../src/world/seasons.ts';
import { freshLamps, garden, physics, plan } from './testWorld.ts';

let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const J = CONFIG.journal, RAD = Math.PI / 180;

{ // Pages
  const names = PAGES.map((p) => p.name), titles = new Set(PAGES.map((p) => p.title));
  check(new Set(names).size === names.length && titles.size === names.length, `${names.length} pages, each with a name and a title of its own`);
  check(names.every((n) => SKETCHED.includes(n)) && SKETCHED.every((n) => names.includes(n)), 'every page has a sketch, and no sketch is left over');
  check(PAGES.every((p) => p.text.length > 60 && p.text.length < 260 && p.hint.length > 20 && p.hint.length < 190), 'the texts are neither too short nor too long for a page');
  check(PAGES.every((p) => !`${p.text}${p.hint}`.match(/[—·]|\s-\s|\s\s|[a-z]$/)), 'and end with a full stop');
  const given = PAGES.filter((p) => p.hint.toLowerCase().includes(p.title.toLowerCase().replace(/^the /, ''))).map((p) => p.name);
  check(given.length === 0, `no hint gives the title away${given.length ? `: ${given.join()}` : ''}`);
  check(CHAPTERS.every((c) => PAGES.filter((p) => p.chapter === c.name).length <= 12) && PAGES.every((p, i) => i === 0 || p.chapter === PAGES[i - 1].chapter || PAGES.findIndex((q) => q.chapter === p.chapter) === i), 'every chapter fits on a sheet of twelve, and its pages stand together');
}
{ // The canyon and the journal know the same things
  const species = new Set(plan.kinds.map((k) => k.name.replace(/\d+$/, ''))), missing = [...species].filter((s) => !(s in PLANT_PAGES));
  check(missing.length === 0, `each of the ${species.size} species has a page, or is left out on purpose${missing.length ? `: ${missing.join()} is neither` : ''}`);
  check(Object.entries(PLANT_PAGES).every(([s, p]) => species.has(s) && (p === null || pageOf(p) !== undefined)), 'and there is no page for a plant that does not exist');
  const places = placesOf(garden, raftSpots(), { x: 0, z: 0 }, { tree: crownRoot(plan), onRock: () => false });
  check(places.every((p) => pageOf(`at-${p.name}`)?.title === p.title) && PAGES.filter((p) => p.name.startsWith('at-')).length === places.length && PAGES.every((p) => !p.name.startsWith('at-') || p.chapter === (['at-deep', 'at-blue'].includes(p.name) ? 'deep' : p.name === 'at-rim' ? 'carvings' : ['at-crown', 'at-tree'].includes(p.name) ? 'crown' : p.name === 'at-rock' ? 'rocks' : p.name === 'at-year' ? 'seasons' : 'places')), `all ${places.length} places have a page with the same title`);
  check(FINDS.every((f) => pageOf(`find-${f}`)?.title === FIND_TITLES[f]) && PAGES.filter((p) => p.chapter === 'secrets').length === FINDS.length, `and so has each of the ${FINDS.length} things that only the young grazer knows`);
  check(SEASONS.every((s) => pageOf(`year-${s}`)?.chapter === 'seasons') && ['whirlet', 'thrum', 'keeper', 'frostwing'].every((w) => pageOf(w)?.chapter === 'seasons'), 'each season has a page for its animal and one for what its tree carries');
  check(DREAMS.every((d) => pageOf(`dream-${d}`)?.chapter === 'dreams') && PAGES.filter((p) => p.chapter === 'dreams').length === DREAMS.length, 'and each dream has one, where whatever was photographed in it goes');
  check(['eclipse', 'stars', 'bloom'].every((w) => pageOf(w)?.chapter === 'sky'), 'so have the rare days and nights');
}
{ // Sketches
  const bad = PAGES.filter((p) => { const s = sketch(p.name); return s.includes('NaN') || s.includes('undefined') || s.length < 700; }).map((p) => p.name), size = PAGES.reduce((sum, p) => sum + sketch(p.name).length, 0);
  check(bad.length === 0, `all of them can be drawn, ${(size / 1024).toFixed(0)} KB of lines${bad.length ? `. Not: ${bad.join()}` : ''}`);
  const out = PAGES.filter((p) => { const n = [...sketch(p.name).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].slice(1).map((m) => [Number(m[1]), Number(m[2])]); return n.filter(([x, y]) => x < -4 || x > 164 || y < -4 || y > 104).length > n.length * 0.02; }).map((p) => p.name);
  check(out.length === 0, `and stay on their paper${out.length ? `. Not: ${out.join()}` : ''}`);
}
{ // The chapter that fills by looking at stones
  const known = new Set<CarvingName>(), lamps = freshLamps(), book = new CarvingBook(known, lamps), blank = STONE_PAGES.map((p) => book.sketch(p.name)), marks = (s: string) => [...s.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].slice(1).map((m) => [Number(m[1]), Number(m[2])]);
  check(STONE_PAGES.map((p) => p.name).join() === STORY.map((n) => `stone-${n}`).join() && STONE_PAGES.length + PAGES.filter((p) => p.chapter === 'carvings').length + 1 <= 9, 'each carved stone has a page, in the order of the story, and there is room for the place that they lead to, and for the lamps');
  check(STONE_PAGES.every((p) => p.text.length > 60 && p.text.length < 260 && p.hint.length > 20 && p.hint.length < 190 && !`${p.text}${p.hint}`.match(/[—·]|\s-\s|\s\s|[a-z]$/) && !p.hint.toLowerCase().includes(p.title.toLowerCase())), 'their texts are neither too short nor too long either, and no hint gives a title away');
  check(STONE_PAGES.every((p) => book.words(p) === p.hint && !book.titled(p.name) && !book.done(p.name)) && new Set(blank).size === 7, 'before they are seen there are only hints, and seven different stones without a picture');
  known.add('mist');
  check(book.words(STONE_PAGES[1]) === STONE_PAGES[1].text && book.titled('stone-mist') && !book.titled('stone-rain') && book.advice('stone-mist') !== book.advice('stone-rain') && book.sketch('stone-mist') !== blank[1] && book.sketch('stone-rain') === blank[2], 'one that has been seen shows its picture, the others still don\'t');
  for (const n of STORY) known.add(n);
  const drawn = STONE_PAGES.map((p) => book.sketch(p.name)), all = [...blank, ...drawn];
  check(all.every((s) => !s.includes('NaN') && !s.includes('undefined') && s.length > 700 && s.length < 40_000 && marks(s).every(([x, y]) => x > -4 && x < 164 && y > -4 && y < 104)), `all of them can be drawn and stay on their paper, ${(drawn.join('').length / 1024).toFixed(0)} KB`);
}

{ // The page about their lamps
  const lamps = freshLamps(), book = new CarvingBook(new Set(), lamps), { name, title, text, hint } = LAMP_PAGE, draw = () => book.sketch(name), blank = draw(), spots = (s: string) => [...s.matchAll(/cx="(-?[\d.]+)" cy="(-?[\d.]+)" r="2\.3"/g)].map((m) => [Number(m[1]), Number(m[2])]);
  check(text.length > 60 && text.length < 260 && hint.length > 20 && hint.length < 220 && !`${text}${hint}`.match(/[—·]|\s-\s|\s\s|[a-z]$/) && !hint.toLowerCase().includes('lamp'), 'the page about the lamp flowers has a text, and a hint that does not say what it is');
  check(book.holds(name) && !book.titled(name) && book.words(LAMP_PAGE) === hint && !blank.includes('burning') && [...STONE_PAGES, ...PAGES].every((p) => p.name !== name && p.title !== title), 'as long as all of them sleep there is a bud on it, without a light');
  lamps.of('start').lit = true;
  const one = draw();
  lamps.of('heath').lit = true;
  lamps.of('heath').goal.set('#6cffcf');
  const two = draw(), [first, second] = spots(two);
  check(book.titled(name) && book.words(LAMP_PAGE) === text && spots(one).length === 1 && spots(two).length === 2 && two.includes('#6cffcf') && !one.includes('#6cffcf'), 'every one that is awake is on the map, in its colour');
  check(second[0] > first[0] + 20 && second[1] < first[1], `the map is not mirrored: the one on the heath is to the right, and a little farther ahead (${second.join()} from ${first.join()})`);
  lamps.hand.restore(true, true, '#ff8ad0');
  const own = draw(), advice = book.advice(name);
  for (const l of lamps.old) l.lit = true;
  const all = draw();
  check(own.includes('#ff8ad0') && !two.includes('#ff8ad0') && spots(all).length === 9 && spots(all).every(([x, y]) => x > 58 && x < 156 && y > 3 && y < 97) && book.advice(name) !== advice, 'the one in the hand is beside it, and in the end there are nine');
  check([blank, one, all].every((s) => !s.includes('NaN') && !s.includes('undefined') && s.length > 700 && s.length < 40_000), `all of it can be drawn, ${(all.length / 1024).toFixed(0)} KB`);
}

/** A camera that looks from a place at another one. */
const camera = (eye: { x: number; y: number; z: number }, at: { x: number; y: number; z: number }, fov = 60, aspect = 16 / 9): View => {
  const d = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z), ahead = { x: (at.x - eye.x) / d, y: (at.y - eye.y) / d, z: (at.z - eye.z) / d }, flat = Math.hypot(ahead.x, ahead.z), right = { x: -ahead.z / flat, y: 0, z: ahead.x / flat };
  const up = { x: right.y * ahead.z - right.z * ahead.y, y: right.z * ahead.x - right.x * ahead.z, z: right.x * ahead.y - right.y * ahead.x }, high = Math.tan((fov / 2) * RAD);
  return { eye, ahead, right, up, high, wide: high * aspect };
};
const open: Cast = () => null, only = (...subjects: Subject[]): Scenery => ({ subjects, aloft: [], around: [] }), eye = { x: 0, y: 1.6, z: 0 }, ahead = { x: 0, y: 1.6, z: -10 };
const pages = (v: View, s: Scenery, cast = open) => see(v, s, cast).found.map((f) => f.page).join();

{ // What a picture is about
  const thing = (page: string, x: number, z: number, r: number, least = 0.2, weight = 1): Subject => ({ page, at: { x, y: 1.6, z }, r, least, weight }), v = camera(eye, ahead);
  check(pages(v, only(thing('grazer', 0, -8, 1.5))) === 'grazer', 'something large in the middle is seen');
  check(pages(v, only(thing('grazer', 0, 8, 1.5))) === '' && pages(v, only(thing('grazer', 14, -8, 1.5))) === '' && pages(v, only(thing('grazer', 7.5, -8, 1))) === '', 'not behind the camera, nor beside the picture, nor at its edge');
  const far = see(v, only(thing('fish', 0, -12, 0.5)), open), farther = see(v, only(thing('fish', 0, -40, 0.5)), open);
  check(far.found.length === 0 && far.small === 'fish' && farther.small === null, 'something small is only mentioned, and something tiny not at all');
  check(pages(camera(eye, ahead, 20), only(thing('fish', 0, -12, 0.5))) === 'fish', 'zooming in is enough');
  check(pages(camera(eye, ahead, 60, 0.6), only(thing('grazer', 0, -8, 1.5))) === 'grazer', 'upright pictures work as well');
  const wall: Cast = (_, to, reach) => (reach > 5 ? 5 / Math.max(0.01, -to.z) : null);
  check(pages(v, only(thing('grazer', 0, -8, 1.5)), wall) === '' && see(v, only(thing('fish', 0, -12, 0.5)), wall).small === null, 'nothing is seen through a wall');
  check(pages(v, only(thing('grazer', 0, -8, 1.5)), () => 6.3) === 'grazer', 'its own surface does not hide it');
  let asked = 0;
  see(v, only(...Array.from({ length: 300 }, (_, i) => thing('fern', (i % 20) * 0.2 - 2, -6 - i * 0.01, 1))), () => { asked++; return 0.5; });
  // Once for those that are large enough, and once for those that are too small.
  check(asked <= J.tries * 2, `behind a wall it asks for ${asked} of 300 ferns, not for all`);
  check(pages(v, only(thing('fern', 0.5, -4, 0.8, 0.2, J.weight.plant), thing('grazer', 1, -7, 1.5, 0.2, J.weight.animal))).startsWith('grazer'), 'an animal counts more than the fern in front of it');
  check(pages(camera({ x: 0, y: 1.6, z: 6 }, { x: 0, y: 9, z: 0 }, 75), only({ page: 'at-tree', at: { x: 0, y: 14, z: 0 }, r: 12, least: 0.6 })) === 'at-tree', 'a great tree may reach out of the picture');
}
{ // The sky, and what is all around
  const planet = { page: 'planet', towards: { x: 0, y: Math.sin(15 * RAD), z: -Math.cos(15 * RAD) }, r: 12.5 * RAD, least: J.least.planet }, sky: Scenery = { subjects: [], aloft: [planet], around: [{ page: 'rain', weight: 0.45 }] };
  check(pages(camera(eye, { x: 0, y: 3.5, z: -10 }), sky) === 'planet,rain' && pages(camera(eye, { x: 0, y: 1.6, z: 10 }), sky) === 'rain', 'the planet has to be in the picture, the rain is everywhere');
  check(pages(camera(eye, { x: 0, y: 3.5, z: -10 }), sky, () => 40) === 'rain', 'rock hides the planet');
}
{ // Which page gets the picture
  const found = [{ page: 'fern', score: 0.9 }, { page: 'reed', score: 0.5 }, { page: 'bell', score: 0.1 }], has = (...p: string[]) => (page: string) => p.includes(page);
  check(choose(found, has())?.page === 'fern' && choose(found, has('fern'))?.page === 'reed' && choose(found, has('fern', 'reed', 'bell'))?.page === 'fern' && choose([], has()) === null, 'the best new page, and the best of all if none is new');
  check(choose(found, has('fern', 'reed'))?.page === 'fern', 'something faint in a corner is no reason to leave the subject');
}
{ // What comes out of storage
  const row = { page: 'fish', picture: new ArrayBuffer(8), width: 1280, height: 720, at: 1e12, hour: 9.5, time: 'morning', where: 'on the terraces' };
  check(sound(row)?.page === 'fish' && sound(row)?.picture.type === 'image/jpeg', 'a sound entry is taken over');
  const broken: unknown[] = [null, 3, 'fish', {}, { ...row, page: 'dragon' }, { ...row, page: 7 }, { ...row, picture: 'x' }, { ...row, picture: new ArrayBuffer(0) }, { ...row, width: 0 }, { ...row, height: Infinity }, { ...row, at: 'now' }, { ...row, hour: 25 }];
  check(broken.every((r) => sound(r) === null), `${broken.length} broken ones are left out`);
  check(sound({ ...row, where: 5, time: 'x'.repeat(500) })?.where === '' && sound({ ...row, time: 'x'.repeat(500) })!.time.length === 60, 'words that are missing or too long do no harm');
}
{ // In the real canyon: plants and places can be photographed from somewhere on the ground
  const cast: Cast = (a, b, reach) => physics.distance(a, b, reach), subject = (page: string, x: number, y: number, z: number, height: number, radius: number, tree: boolean, least: number): Subject => ({ page, at: { x, y: y + height * (tree ? 0.6 : 0.5), z }, r: Math.max(height / 2, radius * 0.8), least });
  const least = J.least as Readonly<Record<string, number>>, hard: string[] = [];
  for (const [species, page] of Object.entries(PLANT_PAGES)) {
    if (!page) continue;
    // Those on the towers far out in the clouds are only there to be looked at.
    const all = plan.plants.filter((p) => plan.kinds[p[9]].name.replace(/\d+$/, '') === species && p[0] < 240), need = least[page] ?? least[species], step = Math.max(1, Math.floor(all.length / 24));
    let seen = 0, tried = 0;
    for (let i = 0; i < all.length; i += step) {
      const p = all[i], k = plan.kinds[p[9]], s = subject(page, p[0], p[1], p[2], k.height * p[4], k.radius * p[4], k.trunk > 0, need), d = Math.max(1.2, s.r / (need * 1.4 * Math.tan(31 * RAD)));
      tried++;
      if (Array.from({ length: 12 }, (_, a) => ({ x: s.at.x + Math.sin(a * 0.5236) * d, z: s.at.z + Math.cos(a * 0.5236) * d })).some(({ x, z }) => { const floor = physics.groundHeight(x, z); return floor !== null && see(camera({ x, y: floor + 1.6, z }, s.at, 62), only(s), cast).found.length > 0; })) seen++;
    }
    if (seen < tried * 0.8) hard.push(`${species} ${seen} of ${tried}`);
  }
  check(hard.length === 0, `nearly every plant can be photographed by someone who stands beside it${hard.length ? `. Not: ${hard.join(', ')}` : ''}`);
}
{ // The leaf that everything is written on
  const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'), rules = read('ui/style.css').match(/^[^\s@/}][^{]*(?=\{)/gm) ?? [];
  const parts = [...new Set([...read('journal/book.ts').matchAll(/class="([\w-]+)"/g)].map((m) => m[1]))], taken = parts.filter((c) => rules.some((r) => r.split(',').some((s) => new RegExp(`^\\.${c}(?![\\w-])`).test(s.trim()))));
  check(parts.length > 4 && taken.length === 0, `nothing else in the interface has the name of one of the ${parts.length} parts of its leaf${taken.length ? `: ${taken.join(', ')}` : ''}`);
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
