// Tests the leaf that somebody grows for themselves at the top of the great fan tree: where its seed lies and how it behaves, the bare
// stalk, hum and night, and what the journal paints onto it.
// Usage: npm run test:leaf
import { CONFIG } from '../src/config.ts';
import { paintGround, paintLayers, PAINTS, paintReach, fieldOf, type Shares } from '../src/journal/leafPaint.ts';
import { LEAF_PAGE, LeafPage, SAMPLE, sharesOf } from '../src/journal/leafPage.ts';
import { STONE_PAGES } from '../src/journal/carvingBook.ts';
import { LAMP_PAGE } from '../src/journal/lampPage.ts';
import { CHAPTERS, PAGES } from '../src/journal/pages.ts';
import { SCORE_PAGE } from '../src/journal/scorePage.ts';
import { SONG_PAGES } from '../src/journal/songbook.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { Sailkins } from '../src/wildlife/sailkins.ts';
import { Crown, type Bed } from '../src/world/crown.ts';
import { crownParasols, parasolTip } from '../src/world/crownPlan.ts';
import { LeafSeed, newSprout, recallSprout, type KeptSprout } from '../src/world/leafSeed.ts';
import type { PlantRow } from '../src/world/plantField.ts';
import { land, physics, plan } from './testWorld.ts';

const O = CONFIG.ownLeaf, T = CONFIG.crown.top, DT = 1 / 30;
let failed = 0;
const check = (what: string, ok: boolean, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${detail ? `  (${detail})` : ''}`); };
type Place = { x: number; y: number; z: number };
const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), ground = (x: number, z: number) => land.height(x, z);
const at = CONFIG.world.heroTree, foot = { x: at.x, y: ground(at.x, at.z), z: at.z };

/** The crown, a seed, and somebody who can be put anywhere. Everything that is reported goes into `said`. */
const stage = (kept: KeptSprout = newSprout(), own = false, away = 0) => {
  const rows: PlantRow[] = [], bed: Bed = { add: (r) => { rows.push(r); }, grow: () => {} }, crown = new Crown(foot, bed), seed = new LeafSeed(crown, bed, ground), said: string[] = [];
  seed.onAnswer = () => said.push('answer'); seed.onShy = () => said.push('shy'); seed.onTake = (_a, called) => said.push(called ? 'called' : 'take'); seed.onEmpty = () => said.push('empty');
  seed.onShine = () => said.push('shine'); seed.onOver = () => said.push('over'); seed.onSow = () => said.push('sow'); seed.onWake = () => said.push('wake'); seed.onOpen = (_a, i) => said.push(`open${i}`);
  seed.restore(kept, own, away);
  const v: Visitor = { x: 0, y: ground(0, 30), z: 30, eye: 1.65, yaw: 0, speed: 0, calm: 0.5, alarm: 0, sitting: false, level: 'land' }, time = { hour: 10, hidden: false, wide: 1.1 };
  const put = (x: number, z: number, level: Visitor['level'] = 'land', y = ground(x, z)) => { Object.assign(v, { x, y, z, level }); };
  return {
    rows, crown, seed, said, v, time, put, landing: () => put(foot.x + T.x, foot.z + T.z, 'aloft', foot.y + T.y),
    run: (seconds: number, each?: (t: number) => void) => { for (let t = 0; t < seconds; t += DT) { each?.(t); seed.update(DT, v, time); crown.update(DT, null); } },
    count: (what: string) => said.filter((s) => s === what).length,
  };
};
const aim = (from: Place, to: Place): Place => { const d = far(from, to); return { x: (to.x - from.x) / d, y: (to.y - from.y) / d, z: (to.z - from.z) / d }; };

// ---------------------------------------------------------------- where the seed lies
{
  check('every spot lies on the heath, and is free', O.at.every(({ x, z }) => ground(x, z) > foot.y && plan.plants.every((p) => p[9] === undefined || Math.hypot(Number(p[0]) - x, Number(p[2]) - z) > 0.9)));
  const top = { x: foot.x + T.x, y: foot.y + T.y + 1.65, z: foot.z + T.z };
  const hidden = O.at.filter(({ x, z }) => { const p = { x, y: ground(x, z) + O.high + 0.1, z }, d = far(top, p), hit = physics.distance(top, aim(top, p), d + 5); return hit !== null && hit < d - 1.2; });
  check('and can be seen from the landing', hidden.length === 0, `${O.at.map(({ x, z }) => Math.round(Math.hypot(x - top.x, z - top.z))).join(', ')} m away`);
  check('from each of them it has somewhere to go', O.at.every((a, i) => O.at.some((b, j) => i !== j && Math.hypot(a.x - b.x, a.z - b.z) > 6)));
}

// ---------------------------------------------------------------- how the leaves stand
{
  const s = stage(), { crown } = s, mine = crown.parasols[crown.own], others = crown.parasols.filter((p) => p !== mine);
  check('at first three leaves are rolled up, and one stalk is bare', others.length === 3 && others.every((p) => p.row.sky < 0.01 && p.row.scale > p.size * 0.99) && mine.row.stretch === 0 && mine.row.scale > mine.size * 0.99);
  const tip = parasolTip(crownParasols[crown.own]);
  check('the stalk is where one looks for it', far(s.seed.tip, { x: foot.x + tip.x, y: foot.y + tip.y, z: foot.z + tip.z }) < 0.01 && Math.hypot(tip.x - T.x, tip.z - T.z) < T.radius + 0.1 && tip.y - T.y > 2.4 && tip.y - T.y < 3.1, `${(tip.y - T.y).toFixed(2)} m high`);
  const eye = { x: foot.x + T.x, y: foot.y + T.y + 1.65, z: foot.z + T.z }, hit = crown.find(eye, aim(eye, { ...others[0], y: eye.y }), 80);
  check('a hand finds a leaf that is rolled up, and cannot take it', hit?.index === 0 && hit.rolled);
  check('and the bare stalk', s.seed.find(eye, aim(eye, { ...s.seed.foot, y: eye.y }), 80)?.part === 'bare' && s.seed.find(eye, aim(eye, s.seed.tip), 80)?.part === 'bare');
  const own = stage(newSprout(), true);
  check('whoever has a leaf already finds all of them open', own.seed.open && own.crown.parasols.every((p) => p.row.sky === 1 && p.row.stretch === 1) && own.crown.parasols[own.crown.own].row.hue > 1 && own.seed.light() === null);
  own.crown.take(0);
  check('one that was taken grows again as a bud, and then unrolls', own.crown.parasols[0].row.sky < 0.01);
  own.run(CONFIG.crown.parasols.regrows * 0.7); const bud = own.crown.parasols[0].rolled; own.run(CONFIG.crown.parasols.regrows * 0.3 + 1);
  check('which takes about a minute', bud === 1 && own.crown.parasols[0].rolled === 0 && own.crown.parasols[0].grown === 1);
}

// ---------------------------------------------------------------- the way of the seed
{
  const s = stage();
  s.run(4);
  check('it hangs above the heath, and glows', Math.hypot(s.seed.at.x - O.at[0].x, s.seed.at.z - O.at[0].z) < 0.01 && Math.abs(s.seed.at.y - ground(O.at[0].x, O.at[0].z) - O.high) < 0.01 && s.seed.light()!.bright > 0.99);
  check('nobody has noticed anything yet', s.said.length === 0);
  s.landing(); s.run(1);
  check('on the landing one sees what is missing', s.said.join() === 'empty' && s.seed.state.seen);
  s.run(O.hint.after); s.run(O.hint.again + 1);
  check('the seed shows itself after a while, and again later', s.count('shine') === 2);
  check('a hum from up there is answered', s.seed.hum(s.v) && s.count('answer') === 1 && s.seed.flare === 1);
  // Somebody who has not seen it has to come closer.
  const b = stage(); b.put(40, 20);
  check('those who know nothing of it hear nothing', !b.seed.hum(b.v));
  b.put(75, 22);
  check('unless they are close', b.seed.hum(b.v) && b.count('answer') === 1);
  // A hand takes it.
  const [p] = O.at, eye = { x: p.x, y: ground(p.x, p.z + 2) + 1.65, z: p.z + 2 };
  b.put(p.x, p.z + 2); b.run(0.2);
  const hit = b.seed.find(eye, aim(eye, b.seed.at), 80);
  check('a hand finds it', hit?.part === 'seed', hit ? `${hit.far.toFixed(1)} m` : 'none');
  check('but not from far away', b.seed.find({ ...eye, z: eye.z + 4 }, aim({ ...eye, z: eye.z + 4 }, b.seed.at), 80) === null);
  b.seed.take();
  check('and takes it along', b.seed.stage === 'along' && b.count('take') === 1);
  // It comes to those who hum.
  const c = stage(); c.put(p.x - 5, p.z + 4); c.run(0.2);
  c.seed.hum(c.v); c.run(2.5);
  check('a hum brings it to the hand', c.seed.stage === 'along' && c.count('called') === 1 && far(c.seed.at, { ...c.v, y: c.v.y + 1.5 }) < 2.4, `${far(c.seed.at, { ...c.v, y: c.v.y + 1.5 }).toFixed(1)} m away`);
}
{
  // Somebody runs at it, from wherever it is to wherever it goes.
  const s = stage();
  let low = Infinity, hops = 0;
  for (let k = 0; k < 6; k++) {
    const from = { ...s.seed.at };
    s.put(from.x - 8, from.z); s.v.speed = 3.5;
    s.run(2.3, (t) => { if (!s.seed.flies) s.put(from.x - 8 + t * 3.5, from.z); low = Math.min(low, s.seed.at.y - ground(s.seed.at.x, s.seed.at.z)); });
    s.v.speed = 0; s.run(3, () => { low = Math.min(low, s.seed.at.y - ground(s.seed.at.x, s.seed.at.z)); });
    if (far(from, s.seed.at) > 5) hops++;
  }
  check('it flees from those who run, and gets used to them', hops === O.shy.times && s.count('shy') === O.shy.times && s.seed.stage === 'lost', `${hops} times`);
  check('always above the ground', low > O.high * 0.5, `${low.toFixed(2)} m`);
  const q = stage(); q.v.speed = 2; q.put(O.at[0].x + 1, O.at[0].z); q.run(3);
  check('those who walk may come close', q.count('shy') === 0);
}

// ---------------------------------------------------------------- up the tree, and the night
{
  const s = stage();
  s.put(O.at[0].x, O.at[0].z + 1.5); s.run(0.2); s.seed.take(); s.run(1);
  let most = 0;
  s.run(20, (t) => { s.put(O.at[0].x - t * 2, O.at[0].z + 3 * Math.sin(t)); s.v.yaw = Math.PI / 2 + Math.cos(t); most = Math.max(most, far(s.seed.at, { ...s.v, y: s.v.y + s.v.eye })); });
  check('it stays beside whoever walks', most < 3.2, `at most ${most.toFixed(1)} m away`);
  for (const wide of [0.46, 1.1, 2.3]) { s.time.wide = wide; s.v.yaw = 0; s.run(3); const dx = s.seed.at.x - s.v.x, dz = s.v.z - s.seed.at.z; check(`and in sight where the screen is ${wide < 1 ? 'narrow' : wide > 2 ? 'very wide' : 'usual'}`, dz > 1 && Math.abs(dx / dz) < wide * 0.75 && Math.abs(dx / dz) > 0.2, `${(dx / dz / wide * 100).toFixed(0)}% of the way to the edge`); }
  s.time.wide = 1.1;
  s.time.hidden = true; s.run(1); check('nobody sees it while they dive or dream', s.seed.light() === null && s.rows.at(-1)!.scale < 0.001); s.time.hidden = false;
  check('it cannot be set down anywhere else', s.seed.find({ ...s.v, y: s.v.y + 1.65 }, { x: 0, y: -1, z: 0 }, 2) === null);
  s.landing(); s.run(4);
  const eye = { ...s.v, y: s.v.y + 1.65 };
  check('above the bare stalk it waits', s.count('over') === 1 && far(s.seed.at, { ...s.seed.tip, y: s.seed.tip.y + O.over }) < 0.3 && s.seed.find(eye, aim(eye, s.seed.tip), 80)?.part === 'graft');
  check('on the stalk it rolls itself up', s.seed.sow() && !s.seed.sow());
  s.run(4);
  const mine = s.crown.parasols[s.crown.own];
  check('a small bud', Math.abs(mine.leaf - O.shoot) < 0.01 && mine.row.sky < 0.01 && s.seed.light()!.y > s.seed.tip.y && s.rows.at(-1)!.scale < 0.001);
  s.time.hour = 23; s.run(20); s.time.hour = 8; s.run(3);
  check('which does not grow by itself', s.seed.stage === 'sown' && Math.abs(mine.leaf - O.shoot) < 0.01);
  s.put(foot.x + 5, foot.z + 5); check('nor for a voice at the foot of the tree', !s.seed.hum(s.v));
  s.landing(); check('but for one beside it', s.seed.hum(s.v) && s.seed.stage === 'woken' && s.count('wake') === 1);
  s.run(40); check('it grows, and stays rolled up through the day', Math.abs(mine.leaf - O.full) < 0.01 && mine.rolled === 1 && s.seed.stage === 'woken');
  s.time.hour = 22; s.run(20); s.time.hour = 3; s.run(20);
  check('and through the night', s.seed.stage === 'woken' && mine.rolled === 1 && s.seed.state.night);
  s.time.hour = 5.5; s.run(1.5);
  const order = () => s.said.filter((x) => x.startsWith('open')).join(' ');
  check('in the morning it opens first', order() === `open${s.crown.own}` && mine.row.hue > 1, order());
  s.run(14);
  check('and then the others, one after the other', order() === `open${s.crown.own} open0 open1 open2` && s.crown.parasols.every((p) => p.rolled === 0 && p.leaf === 1 && p.row.sky === 1), order());
  const hit = s.crown.find(eye, aim(eye, { ...s.crown.parasols[s.crown.own], y: eye.y }), 80);
  check('now a hand can take it', s.seed.find(eye, aim(eye, s.seed.tip), 80) === null && hit?.index === s.crown.own && !hit.rolled);
}
{
  const woken = (waited: number, away = 0, night = false) => stage({ ...newSprout(), stage: 'woken', waited, night, seen: true }, false, away);
  const held = woken(0); held.run(O.patience - 5); const before = held.seed.stage; held.run(8);
  check('where the time is held it opens as well, a little later', before === 'woken' && held.seed.open);
  const back = woken(0, 86400); back.run(O.lets - 1); const first = back.seed.open; back.run(2);
  check('whoever comes back the next day finds it open', !first && back.seed.open && back.count(`open${back.crown.own}`) === 1);
  const quick = stage({ ...newSprout(), stage: 'sown', seen: true }); quick.landing(); quick.run(O.lets); quick.seed.hum(quick.v); quick.time.hour = 23; quick.run(1); quick.time.hour = 6; quick.run(10);
  const q = quick.crown.parasols[quick.crown.own];
  check('whoever turns the time ahead at once does not wait for a small bud', quick.seed.open && q.leaf === 1 && q.rolled === 0);
  const soon = woken(30, 60); soon.run(O.lets + 2);
  check('whoever comes back at once does not', !soon.seed.open && soon.seed.state.waited >= 90);
}

// ---------------------------------------------------------------- what is kept
{
  const all: KeptSprout[] = [newSprout(), { stage: 'lost', spot: 2, shied: 1, night: false, waited: 0, seen: true }, { stage: 'along', spot: 1, shied: 3, night: false, waited: 0, seen: false }, { stage: 'sown', spot: 0, shied: 0, night: false, waited: 0, seen: true }, { stage: 'woken', spot: 0, shied: 0, night: true, waited: 120, seen: true }, { stage: 'open', spot: 0, shied: 0, night: true, waited: 200, seen: true }];
  check('every stage survives being kept', all.every((k) => JSON.stringify(recallSprout(JSON.parse(JSON.stringify(k)))) === JSON.stringify(k)));
  const odd: unknown[] = [null, undefined, 7, 'open', [], { stage: 'mine' }, { stage: 'lost', spot: 99, shied: -4, waited: 1e99, night: 'yes', seen: 1 }, { spot: 1.7, waited: NaN }];
  check('nonsense begins anew', odd.every((k) => { const r = recallSprout(k); return r.stage === 'lost' && r.spot >= 0 && r.spot < O.at.length && Number.isInteger(r.spot) && r.shied >= 0 && r.waited >= 0 && r.waited <= O.patience && !r.night && !r.seen; }));
  const s = stage(all[1]); s.run(1);
  check('it lies where it was', Math.hypot(s.seed.at.x - O.at[2].x, s.seed.at.z - O.at[2].z) < 0.01);
  const a = stage(all[2]); a.put(20, 30); a.run(1);
  check('and is with those who had it', far(a.seed.at, { ...a.v, y: a.v.y + 1.6 }) < 3);
  a.seed.restore(newSprout(), false); a.run(1);
  check('a forest that forgets has it on the heath again', a.seed.stage === 'lost' && Math.hypot(a.seed.at.x - O.at[0].x, a.seed.at.z - O.at[0].z) < 0.01 && a.crown.parasols[a.crown.own].row.hue < 1);
}

// ---------------------------------------------------------------- the one that shows the way
{
  const floor = (p: Place) => ground(p.x, p.z), sails = new Sailkins(foot, floor), v: Visitor = { x: foot.x + T.x, y: foot.y + T.y, z: foot.z + T.z, eye: 1.65, yaw: 0, speed: 0, calm: 0.9, alarm: 0, sitting: false, level: 'aloft' }, [p] = O.at, goal = { x: p.x, y: ground(p.x, p.z) + O.high, z: p.z };
  for (let t = 0; t < 3; t += DT) sails.update(DT, v);
  check('a sailkin flies out to the seed', sails.scout(goal) && !sails.scout(goal));
  const who = sails.all.find((a) => a.mood === 'scout')!;
  let near = 0, t = 0, low = Infinity, arrived = 0;
  for (; t < 90 && who.mood !== 'sit'; t += DT) { sails.update(DT, v); const d = Math.hypot(who.x - goal.x, who.z - goal.z); if (d < 9) { near += DT; arrived ||= t; } low = Math.min(low, who.y - ground(who.x, who.z)); }
  check('circles above it', near > CONFIG.wildlife.sailkins.scouts.seconds * 0.8, `there after ${arrived.toFixed(0)} s, for ${near.toFixed(0)} s`);
  check('and comes back to the tree', who.mood === 'sit' && t < 75, `${t.toFixed(0)} s`);
  check('without touching the ground', low > 0.8, `${low.toFixed(1)} m`);
}

// ---------------------------------------------------------------- the colours
{
  const shares = (v: number): Shares => Object.fromEntries(CHAPTERS.map((c) => [c.name, v])), numbers = (d: string) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const), all = paintLayers(shares(1));
  check('there is a field for each chapter, and one at the notch', CHAPTERS.length === 16 && new Set(CHAPTERS.map((_, i) => fieldOf(i))).size === 16 && !CHAPTERS.some((_, i) => fieldOf(i) === 8) && paintGround.length === 17);
  check('each has colours of its own', new Set(Object.values(PAINTS).map((p) => p.join())).size === 16);
  check('an empty journal paints nothing', paintLayers(shares(0)).length === 0 && paintLayers({}).length === 0 && paintLayers({ animals: NaN }).length === 0);
  const broken = all.filter(({ d }) => !d.startsWith('M') || /NaN|undefined|Infinity/.test(d)).length;
  check('all shapes are drawn', broken === 0 && all.every((l) => l.alpha > 0 && l.alpha <= 1 && (l.fill || l.fade || l.line)), `${all.length} strokes`);
  check('nothing is painted beyond the rim', all.every(({ d }) => numbers(d).every(([x, y]) => Math.hypot(x, y) < 99)));
  // Each pattern stays between its two ribs.
  const over = CHAPTERS.filter((c, i) => { const mid = ((2 * fieldOf(i) + 1) * Math.PI) / 17; return paintLayers({ [c.name]: 1 }).some(({ d }) => numbers(d).some(([x, y]) => { const r = Math.hypot(x, y), a = Math.atan2(x, y) - mid; return r > 14 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * r > r * (Math.PI / 17) * 1.06 + 0.7; })); }).map((c) => c.name);
  check('and each pattern stays within its field', over.length === 0, over.join());
  let last = 0;
  check('colour grows with every page', Array.from({ length: 9 }, (_, i) => paintReach((i + 1) / 9)).every((r) => { const ok = r > last; last = r; return ok; }) && last > 90 && paintReach(0) === 0);
  const parts = CHAPTERS.map((c) => [0.3, 0.6, 1].map((v) => paintLayers({ [c.name]: v }).reduce((n, l) => n + l.d.length, 0)));
  check('and so does each pattern', parts.every(([a, b, c]) => a < b && b < c));
  check('the notch turns to gold last of all', all.length > CHAPTERS.reduce((n, c) => n + paintLayers({ [c.name]: 1 }).length, 0) && paintLayers({ ...shares(1), lake: 0.8 }).length < all.length);
}

// ---------------------------------------------------------------- its page in the journal
{
  const w = { own: false, stage: 'lost' as KeptSprout['stage'], seen: false, pages: SAMPLE }, page = new LeafPage({ own: () => w.own, sprout: () => w, pages: () => w.pages }), fits = (svg: string) => [...svg.replace(/<g transform[\s\S]*<\/g>/, '').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].slice(1).every((m) => { const [x, y] = [Number(m[1]), Number(m[2])]; return x > -4 && x < 164 && y > -4 && y < 104; });
  const stages = (['lost', 'along', 'sown', 'woken', 'open'] as const).map((s) => { w.stage = s; return [page.sketch(), page.advice()]; });
  check('before they have a leaf, the page tells them how far it is', !page.done() && !page.titled() && page.words(LEAF_PAGE) === LEAF_PAGE.hint && new Set(stages.map((s) => s[1])).size === 5 && new Set(stages.slice(0, 4).map((s) => s[0])).size === 4 && stages.every((s) => fits(s[0])));
  w.stage = 'lost'; const unknown = page.advice(); w.seen = true;
  check('and where to look, once they know what is missing', page.advice() !== unknown);
  w.own = true;
  check('afterwards it shows their leaf', page.done() && page.titled() && page.words(LEAF_PAGE) === LEAF_PAGE.text && page.sketch().includes('painted') && page.sketch().length < 120_000, `${(page.sketch().length / 1024).toFixed(0)} KB`);
  check('with what it still misses', /^[A-Z][a-z]+ of its sixteen patterns are whole\. “[A-Z][a-z]+” only misses (one more page|(two|three) more pages)\.$/.test(page.advice()), page.advice());
  w.pages = Object.fromEntries(CHAPTERS.map((c) => [c.name, [1, 1]])) as unknown as typeof SAMPLE;
  check('or that nothing is missing', page.advice().startsWith('All sixteen') && page.sketch().length < 200_000, `${(page.sketch().length / 1024).toFixed(0)} KB`);
  const count = (chapter: string) => [...PAGES, ...STONE_PAGES, LAMP_PAGE, SCORE_PAGE, ...SONG_PAGES].filter((p) => p.chapter === chapter).length, wrong = CHAPTERS.filter((c) => SAMPLE[c.name][0] > SAMPLE[c.name][1] || SAMPLE[c.name][1] !== count(c.name));
  check('the sample of the guide has as many pages as the journal', wrong.length === 0, wrong.map((c) => `${c.name} ${count(c.name)}`).join());
  check('and its shares are shares', Object.values(sharesOf(SAMPLE)).every((v) => v! >= 0 && v! <= 1));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
