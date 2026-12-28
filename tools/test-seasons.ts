// The four seasons without graphics: the calendar, the tree of the year, and the animals that come for one season only.
import { CONFIG } from '../src/config.ts';
import { crownsOf } from '../src/wildlife/bark.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { MIGRANT_EYES, migrantSculpture, type Migrant } from '../src/wildlife/migrantShapes.ts';
import { MigrantLife } from '../src/wildlife/migrants.ts';
import { ON_FOOT, Paths } from '../src/wildlife/paths.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import { upright } from '../src/world/lamps.ts';
import { isSeason, isSeasonMode, SEASON_NAMES, seasonAfter, seasonOn, Seasons, SEASONS, type Season } from '../src/world/seasons.ts';
import { growYearTree } from '../src/world/yearShape.ts';
import { YearTree } from '../src/world/yearTree.ts';
import { roaming, watercourse } from '../src/world/terrainShape.ts';
import { garden, land, physics, plan, rocks } from './testWorld.ts';

let failed = 0;
const check = (what: string, ok: boolean, detail = '') => { console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${detail && ` (${detail})`}`); if (!ok) failed++; };
type Place = { x: number; y: number; z: number };
const DT = 1 / 60, S = CONFIG.seasons, T = S.tree, M = CONFIG.wildlife.migrants, height = (x: number, z: number) => land.height(x, z), gap = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const visitor = (o: Partial<Visitor> = {}): Visitor => ({ x: 0, y: 0, z: 900, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land', ...o });
const sum = (s: Seasons) => SEASONS.reduce((n, k) => n + s.share[k], 0);

// ---------------------------------------------------------------- the calendar
{
  check('a new forest begins in the time of deep green', seasonOn(0) === 'green');
  check('each season lasts its days, and the year comes around', Array.from({ length: 4 * S.days }, (_, d) => seasonOn(d)).every((s, d) => s === SEASONS[Math.floor(d / S.days)]) && seasonOn(4 * S.days) === 'green');
  check('somebody can turn the year ahead', seasonOn(0, 1) === seasonAfter('green') && seasonOn(0, 3) === 'buds' && seasonOn(S.days * 2, 2) === 'green');
  check('all of them have names', SEASONS.every((s) => SEASON_NAMES[s].length > 5) && new Set(Object.values(SEASON_NAMES)).size === 4);
  check('nobody can sneak in another one', !isSeason('summer') && !isSeason(3) && !isSeasonMode('') && isSeasonMode('natural') && SEASONS.every(isSeasonMode));

  // Two years in steps of one frame of a fast clock.
  const s = new Seasons(), turns: Season[] = [], was = { ...s.share };
  s.onTurn = (n) => turns.push(n);
  let jump = 0, off = 0, bad = 0, rimed = 0, warm = 0, iced = 0;
  const day = CONFIG.day.minutes * 60, dt = 0.1;
  for (let t = 0; t < 8 * S.days * day; t += dt) {
    const d = t / day, hour = (d % 1) * 24;
    s.update(dt, hour, Math.floor(d));
    off = Math.max(off, Math.abs(sum(s) - 1));
    for (const k of SEASONS) { jump = Math.max(jump, Math.abs(s.share[k] - was[k])); was[k] = s.share[k]; if (s.share[k] < -1e-6 || s.share[k] > 1 + 1e-6) bad++; }
    if (s.share.frost > 0.99) { if (Math.abs(hour - 5) < 0.5) { rimed = Math.max(rimed, s.rime); iced = Math.max(iced, s.ice); } if (Math.abs(hour - 15) < 0.5) warm = Math.max(warm, s.rime); }
    else if (s.share.frost < 0.01 && s.rime > 0.02) bad++;
  }
  check('all shares together are always one', off < 1e-6 && bad === 0, `off by ${off.toExponential(1)}`);
  check('one turns into the next without a jump', jump < 0.02, `${(jump * 100).toFixed(2)} % in a tenth of a second`);
  check('they follow each other', turns.length === 7 && turns.every((n, i) => n === SEASONS[(i + 1) % 4]), turns.join(', '));
  check('frost comes at night, and most of it is gone in the afternoon', rimed > 0.95 && iced > 0.9 && warm < 0.25, `${rimed.toFixed(2)} before sunrise, ${warm.toFixed(2)} in the afternoon`);

  // Turning time or choosing another one glides as well.
  s.settle(12, 0); s.mode = 'frost';
  const first = { ...s.share }; s.update(DT, 12, 0);
  check('choosing another one does not jump', Math.abs(s.share.frost - first.frost) < 0.01 && s.share.frost > 0);
  for (let t = 0; t < S.seconds + 1; t += DT) s.update(DT, 12, 0);
  check('but it is there soon', s.share.frost > 0.999 && s.now === 'frost', `after ${S.seconds} s`);
  s.mode = 'natural'; s.only = 'buds'; s.settle(12, 0);
  check('the guided walk can hold one', s.share.buds === 1 && s.now === 'buds');
  s.only = null; s.settle(12, 0); s.turn(); s.settle(12, 0);
  check('turning the year on leads to the next one', s.now === 'seeds');
  s.only = 'frost'; s.settle(4, 0, 0); const cold = s.rime; s.settle(4, 0, 1);
  check('rain washes the frost away', cold > 0.9 && s.rime < cold * 0.5);
}

// ---------------------------------------------------------------- the tree of the year
const tree = growYearTree(height), [tx, tz] = T.at, ty = height(tx, tz);
{
  const { position: p, index, ranges, items } = tree;
  check('its shape is sound', Array.from(p).every(Number.isFinite) && Array.from(tree.normal).every(Number.isFinite) && Array.from(index).every((i) => i < p.length / 3));
  check('it stays within its budget', ranges[0].count / 3 < 32e3 && ranges[1].count / 3 < 10e3, `${(ranges[0].count / 3e3).toFixed(1)}k and ${(ranges[1].count / 3e3).toFixed(1)}k triangles`);
  check('something hangs in it in every season', SEASONS.every((s) => items[s].length >= 6), SEASONS.map((s) => `${s} ${items[s].length}`).join(', '));
  check('what hangs there is in the crown, and off the ground', SEASONS.every((s) => items[s].every(([x, y, z]) => y > 0.4 && y < T.high + 0.5 && Math.hypot(x, z) < T.wide + 1.6)));
  const near = plan.plants.filter((q) => Math.hypot(q[0] - tx, q[2] - tz) < T.keep);
  check('nothing else grows where it stands', near.length === 0, `${near.length} plants`);
  check('people bump into its trunk', physics.groundHeight(tx, tz, ty + 1.5, true) !== null);

  // Somebody walks there from where everybody begins.
  const paths = new Paths(land, [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, height), ...upright(height)], ON_FOOT), { spawn } = CONFIG.world, way = paths.route(spawn, { x: tx - 1.2, z: tz + 1.2 }, 260);
  check('you can walk there from the start', way !== null && way.length > 1, way ? `${way.reduce((n, q, i) => n + (i ? Math.hypot(q.x - way[i - 1].x, q.z - way[i - 1].z) : 0), 0).toFixed(0)} m` : 'no way');
}
{
  const make = () => new YearTree(ty, tree.items), nobody = visitor(), run = (t: YearTree, seconds: number, season: Season, who = nobody, gust = 0) => { for (let k = 0; k < seconds; k += DT) t.update(DT, who, season, gust); };
  const t = make(), found: Season[] = [], why: string[] = [], notes: number[] = [];
  let turned = 0;
  t.onFound = (s) => found.push(s); t.onAnswer = (_s, w) => why.push(w); t.onNote = (_s, i, _at, loud) => { if (loud === 1) notes.push(i); }; t.onTurn = () => turned++;
  for (const s of SEASONS) {
    notes.length = 0; run(t, 1, s); t.touch(); run(t, T.round[s] + 1, s);
    check(`a hand wakes all that hangs there (${s})`, notes.length === tree.items[s].length && new Set(notes).size === notes.length && t.stir === 1, `${notes.length}`);
    if (s !== 'buds') { t.touch(); run(t, 1, s); check(`and it does not turn the year too early (${s})`, turned === 0 && !t.ready); }
    run(t, T.awake + T.sleeps + 1, s);
    check(`it falls asleep again (${s})`, t.stir === 0);
  }
  check('each season is found once', found.length === 4 && new Set(found).size === 4 && t.whole);
  t.touch(); check('the first hand of somebody who knows it all only wakes it', turned === 0);
  run(t, T.turnAfter + 0.2, 'buds'); check('then it is ready', t.ready);
  t.touch(); check('and another one turns the year', turned === 1 && !t.ready);

  const h = make(); why.length = 0; h.onAnswer = (_s, w) => why.push(w);
  h.hear(visitor({ x: tx + T.hears + 1, z: tz, y: ty })); h.hear(visitor({ x: tx + 3, z: tz, y: ty, level: 'aloft' }));
  check('it does not hear people far away', why.length === 0);
  h.hear(visitor({ x: tx + 3, z: tz, y: ty })); check('it answers a hum', why.join() === 'hum');
  const c = make(); why.length = 0; c.onAnswer = (_s, w) => why.push(w);
  run(c, T.company.seconds + 1, 'frost', visitor({ x: tx + 2, z: tz, y: ty, calm: 1 })); check('and quiet company', why.join() === 'company');
  const r = make(); r.restore(['seeds', 'summer', 'seeds', 'buds']); check('only true seasons are remembered', r.known.size === 2 && !r.whole);
  const eye = { x: tx - 2.2, y: ty + 1.6, z: tz };
  check('a hand finds it on a look at it, and not beside it', t.find(eye, { x: 1, y: -0.2, z: 0 }, 99) !== null && t.find(eye, { x: -1, y: 0, z: 0 }, 99) === null && t.find({ ...eye, x: tx - 8 }, { x: 1, y: 0, z: 0 }, 99) === null);
}

// ---------------------------------------------------------------- those who come for one season
const paths = new Paths(land, [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, height), ...upright(height)], ON_FOOT), water = watercourse(), level = (x: number, z: number) => water.surface(x, z)?.y ?? -Infinity, obstacles = [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, height), ...upright(height)], crowns = crownsOf(plan);
const life = () => new MigrantLife({ land, level, plan, obstacles, crowns, breeze: { gustAt: () => 0.3, direction: { value: { x: 0.8, y: 0.6 } } } });
const only = (s: Season) => ({ green: 0, seeds: 0, frost: 0, buds: 0, [s]: 1 }), NIGHT = 1, NOON = 0;
{
  for (const who of ['whirlet', 'thrum', 'keeper', 'frostwing'] as Migrant[]) {
    const [near, far] = [migrantSculpture(who, 0), migrantSculpture(who, 1)], all = [near, far].every((s) => [s.position, s.normal, s.part, s.more].every((l) => l.every(Number.isFinite)) && s.index.every((i) => i < s.position.length / 3));
    check(`a ${who} has a sound shape`, all && near.triangles < 2400 && far.triangles < 450 && MIGRANT_EYES[who].radius > 0.02, `${near.triangles} and ${far.triangles} triangles`);
  }
  const l = life();
  for (const s of SEASONS) { l.shares = only(s); const n = l.all.length; check(`somebody comes in the time of ${s}`, n > 0, `${n}`); }
}

/** Runs one kind for a while, and measures how it moves. */
const watch = <A extends Place & { turn: { x: number; y: number; z: number; w: number } }>(l: MigrantLife, all: readonly A[], seconds: number, night: number, who: (t: number) => Visitor, each?: (a: A, i: number, t: number) => void, rain = 0) => {
  const was = all.map((a) => ({ x: a.x, y: a.y, z: a.z, q: { x: a.turn.x, y: a.turn.y, z: a.turn.z, w: a.turn.w } })), m = { jump: 0, spin: 0, bad: 0, low: Infinity };
  for (let t = 0; t < seconds; t += DT) {
    l.live(DT, who(t), night, rain);
    all.forEach((a, i) => {
      const w = was[i], q = a.turn, dot = Math.min(1, Math.abs(q.x * w.q.x + q.y * w.q.y + q.z * w.q.z + q.w * w.q.w));
      if (t > 0) { m.jump = Math.max(m.jump, gap(a, w)); m.spin = Math.max(m.spin, 2 * Math.acos(dot)); } m.low = Math.min(m.low, a.y - Math.max(height(a.x, a.z), level(a.x, a.z)));
      if (![a.x, a.y, a.z, q.x, q.w].every(Number.isFinite)) m.bad++;
      w.x = a.x; w.y = a.y; w.z = a.z; w.q = { x: q.x, y: q.y, z: q.z, w: q.w };
      each?.(a, i, t);
    });
  }
  return m;
};
const said = (m: { jump: number; spin: number; low: number }) => `${(m.jump * 100).toFixed(1)} cm and ${((m.spin * 180) / Math.PI).toFixed(1)}° in one step, ${m.low.toFixed(2)} m above the ground`;
const pool = CONFIG.world.pools.find((p) => p.name === M.whirlets.pool)!, nobody = visitor();
{
  const l = life(), { all } = l.whirlets; l.shares = only('buds');
  check('all whirlets have a place to sleep', all.length === M.whirlets.count, `${all.length}`);
  let out = 0, hit = 0;
  const day = watch(l, all, 90, NOON, () => nobody, (w, _i, t) => { if (t > 5) { out = Math.max(out, Math.hypot(w.x - pool.x, w.z - pool.z)); if (obstacles.some((o) => Math.hypot(o.x - w.x, o.z - w.z) < o.r - 0.1 && w.y < ((o as { top?: number }).top ?? 1e3))) hit++; } });
  check('whirlets fly smoothly over their pool', day.bad === 0 && day.jump < 0.13 && day.spin < 0.2 && day.low > 0.2 && out < 14, `${said(day)}, ${out.toFixed(1)} m from its middle`);
  check('and not through trunks or stones', hit === 0, `${hit}`);
  const calm = visitor({ x: pool.x + 4, z: pool.z + 12.5, y: height(pool.x + 4, pool.z + 12.5), calm: 1 });
  watch(l, all, 8, NOON, () => calm); let close = 0, touch = 9;
  watch(l, all, 6, NOON, () => calm, (w) => { const d = Math.hypot(w.x - calm.x, w.z - calm.z); touch = Math.min(touch, gap(w, { ...calm, y: calm.y + 1.6 })); if (d < 3) close++; });
  check('they wind themselves around somebody who is calm', close / (6 / DT) > all.length * 0.7 && touch > 0.35, `${(close / (6 / DT)).toFixed(1)} of ${all.length}, never closer than ${touch.toFixed(2)} m`);
  const loud = visitor({ ...calm, calm: 0.2 }); watch(l, all, 10, NOON, () => loud); l.hear(loud);
  let tall = 0; const g = watch(l, all, 8, NOON, () => loud, (_w, i, t) => { if (t > 6 && i === 0) { const c = { x: loud.x - Math.sin(loud.yaw) * 3, z: loud.z - Math.cos(loud.yaw) * 3 }; tall = Math.max(tall, all.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < 2).length); } });
  check('a hum gathers all of them', tall > all.length * 0.8 && g.jump < 0.15, `${tall} of ${all.length}`);
  const n = watch(l, all, 40, NIGHT, () => nobody);
  check('at night they sleep on the water', all.every((w) => w.rest > 0.95 && w.lids > 0.9 && Math.abs(w.y - pool.level) < 0.1 && Math.hypot(w.x - w.seat.x, w.z - w.seat.z) < 0.4) && n.jump < 0.13, `${all.filter((w) => w.asleep).length} of ${all.length}`);
  l.shares = only('green'); watch(l, all, M.whirlets.comes + 1, NOON, () => nobody);
  check('they leave when their season is over', all.every((w) => w.here === 0) && !l.all.includes(all[0]));
}
{
  const l = life(), { all } = l.thrums; l.shares = only('green');
  check('people get to the animals of all seasons', [pool, ...all.map((t) => t.home.bed), ...l.keepers.all].every((p) => roaming(p.x, p.z) > 1));
  check('there are enough flowers for the thrums', all.length === M.thrums.homes.length * M.thrums.each, `${all.length}`);
  const seen = all.map(() => new Set<string>()); let through = 0;
  const day = watch(l, all, 120, NOON, () => nobody, (a, i) => { if (a.state === 'hover') seen[i].add(a.home.flowers.reduce((b, f) => (Math.hypot(f.x - a.x, f.z - a.z) < Math.hypot(b.x - a.x, b.z - a.z) ? f : b)).x.toFixed(2)); if (obstacles.some((o) => Math.hypot(o.x - a.x, o.z - a.z) < o.r && a.y < ((o as { top?: number }).top ?? 1e3))) through++; });
  check('thrums fly smoothly from flower to flower', day.bad === 0 && day.jump < 0.06 && day.spin < 0.15 && day.low > 0.25 && seen.every((s) => s.size >= 3), `${said(day)}, ${Math.min(...seen.map((s) => s.size))} flowers at least`);
  check('and not through trunks or stones', through === 0, `${through}`);
  const a = all[0], v = visitor({ x: a.x + 3, z: a.z, calm: 0.9 }); v.y = height(v.x, v.z); v.yaw = Math.PI / 2;
  let near = 9; watch(l, all, 14, NOON, () => v, (t) => { near = Math.min(near, gap(t, { ...v, y: v.y + 1.6 })); });
  check('one comes to look at somebody who is calm, and keeps its distance', near < 1.7 && near > 0.7, `${near.toFixed(2)} m`);
  let answers = 0; l.thrums.onSound = (_w, what) => { if (what === 'answer') answers++; }; l.hear(v); watch(l, all, 5, NOON, () => v);
  check('they answer a hum', answers >= 2, `${answers}`);
  const night = watch(l, all, 45, NIGHT, () => nobody);
  check('at night they sleep in the moss', all.every((t) => t.sits > 0.95 && t.lids > 0.9 && t.beats < 0.05 && Math.hypot(t.x - t.home.bed.x, t.z - t.home.bed.z) < 0.2) && night.jump < 0.06, `${all.filter((t) => t.sits > 0.95).length} of ${all.length}`);
  watch(l, all, 12, NOON, () => nobody); watch(l, all, 45, NOON, () => nobody, undefined, 1);
  check('and in the rain', all.every((t) => t.sits > 0.9), `${all.filter((t) => t.sits > 0.9).length} of ${all.length}`);
}
{
  const l = life(), { all } = l.keepers, K = M.keepers; l.shares = only('seeds');
  check('all seedkeepers have a hole', all.length === K.colonies.length * K.each && all.every((k) => level(k.x, k.z) < k.y && obstacles.every((o) => Math.hypot(o.x - k.x, o.z - k.z) > o.r)), `${all.length}`);
  check('no plant grows through them', all.every((k) => plan.plants.every((p) => Math.hypot(p[0] - k.x, p[2] - k.z) > 0.35)));
  const [cx, cz] = K.colonies[0], mine = all.filter((k) => k.colony === 0), at = (d: number, o: Partial<Visitor> = {}) => visitor({ x: cx + d, z: cz, y: height(cx + d, cz), ...o });
  let quick = 0; const was = all.map((k) => k.rise), ran = (seconds: number, who: Visitor, night = NOON) => { for (let t = 0; t < seconds; t += DT) { l.live(DT, who, night, 0); all.forEach((k, i) => { quick = Math.max(quick, Math.abs(k.rise - was[i])); was[i] = k.rise; }); } };
  ran(8, at(5, { calm: 0.7 })); check('they stand up', mine.every((k) => k.rise > 0.8), `${mine.map((k) => k.rise.toFixed(2)).join(' ')}`);
  ran(0.8, at(6, { alarm: 0.9, speed: 4 })); check('and are gone when somebody runs', mine.every((k) => k.rise < 0.1), `${mine.map((k) => k.rise.toFixed(2)).join(' ')}`);
  let first = 0; for (let t = 0; t < 14 && !first; t += DT) { l.live(DT, at(6, { calm: 0.6 }), NOON, 0); if (mine.some((k) => k.rise > 0.6)) first = t; }
  all.forEach((k, i) => { was[i] = k.rise; });
  const some = mine.filter((k) => k.rise > 0.6).length; ran(10, at(6, { calm: 0.6 }));
  check('one of them looks out first, and then the others', first > 1.5 && some < mine.length && mine.every((k) => k.rise > 0.8), `after ${first.toFixed(1)} s`);
  let given = 0; l.keepers.onGive = () => { given++; return true; };
  const quiet = at(1.6, { calm: 1 }); ran(3, quiet); const k = mine[0]; k.touched(quiet); k.touched(quiet); mine[1].touched(quiet);
  check('they give one seed, and not one after the other', given === 1, `${given}`);
  ran(K.gives + 1, quiet); k.touched(quiet); check('later they have another one', given === 2);
  check('they give nothing to somebody in a hurry', k.touched(at(1.6, { calm: 0, alarm: 0.5 })) === false && given === 2);
  let sang = 0; l.keepers.onSound = (_w, what) => { if (what === 'note') sang++; }; ran(12, quiet); l.hear(quiet); ran(4, quiet); check('a hum goes through them like a wave', sang === mine.length, `${sang}`);
  ran(20, nobody, NIGHT); check('at night they sleep with their heads down', mine.every((q) => q.rise > 0.3 && q.rise < 0.7 && q.lids > 0.9 && q.look.nod < -0.5));
  check('they never jump', quick < 0.12, `${(quick * 100).toFixed(1)} % of their height in one step`);
  l.shares = only('green'); ran(8, nobody); check('they leave when their season is over', all.every((q) => q.here === 0 && q.rise < 0));
}
{
  const l = life(), f = l.frostwing, F = M.frostwing, rocks3 = CONFIG.world.islands.rocks; l.shares = only('frost');
  watch(l, [f], 5, NOON, () => nobody); check('the frostwing does not come by day', f.here === 0);
  const near = (a: Place) => rocks3.reduce((m, r) => (a.y > r.bottom - 1.5 && a.y < r.bottom + r.height + 1.5 ? Math.min(m, Math.hypot(a.x - r.x, a.z - r.z) - r.radius) : m), Infinity), inside = (a: Place) => crowns.some((c) => Math.hypot(a.x - c.x, a.z - c.z) < c.r * 0.8 && a.y < c.top - 0.5);
  // Everywhere people go at night.
  let through = 0, stone = Infinity, landed = 0, tried = 0, under = 0, worst = '', most = { jump: 0, spin: 0, low: Infinity, bad: 0 };
  const spots: [number, number][] = [[1, 39.5], [6, 30], [-17, 5], [12, -8], [36, -38], [66, 62], [44, 36], [-46, 38], [-30, -40], [16, -48]];
  for (const [x, z] of spots) {
    const w = life(), a = w.frostwing, v = visitor({ x, z, y: height(x, z), calm: 0.6 }); w.shares = only('frost');
    let on = false; a.onLand = () => { on = true; };
    const see = (p: Place) => { if (a.here < 1) return; if (inside(p)) through++; stone = Math.min(stone, near(p)); };
    const one = watch(w, [a], 40, NIGHT, () => v, see); w.hear(v); const two = watch(w, [a], 25, NIGHT, () => ({ ...v, calm: 1, sitting: true }), see);
    tried++; if (on) { landed++; const d = Math.hypot(a.x - v.x, a.z - v.z); if (d < 1.8 || d > 6 || a.y - height(a.x, a.z) > 0.5) under++; } else worst += ` ${x},${z}`;
    for (const m of [one, two]) most = { jump: Math.max(most.jump, m.jump), spin: Math.max(most.spin, m.spin), low: Math.min(most.low, m.low), bad: most.bad + m.bad };
  }
  // It never comes down without landing, wherever somebody stands. Two walks across the terraces.
  let calls = 0, comes = 0, lands = 0, stuck = '';
  for (const [x, z] of [[-20, 32], [-12, 30], [-6, 34], [2, 34], [6, 34], [9, 26], [12, 40], [18, 46], [24, 30], [-26, 44], [4, 14], [-4, 8], [16, 6], [26, -4], [30, 14], [-36, 46], [40, 24], [8, 50]]) {
    if (!paths.free(x, z)) continue;
    const w = life(), a = w.frostwing, v = visitor({ x, z, y: height(x, z), calm: 1, sitting: true }); w.shares = only('frost');
    let came = false, on = false; a.onLand = () => { on = true; };
    watch(w, [a], F.comes + 4, NIGHT, () => ({ ...v, calm: 0.6 })); w.hear(v); watch(w, [a], 26, NIGHT, () => v, () => { came ||= a.state === 'come'; });
    calls++; if (came) comes++; if (on) lands++; if (came && !on) stuck += ` ${x},${z}`;
  }
  check('when it comes down, it lands', comes === lands && comes > calls * 0.7, `${calls} calls, comes ${comes}, lands ${lands}${stuck && `, not at${stuck}`}`);
  check('it glides without a jerk', most.bad === 0 && most.jump < 0.14 && most.spin < 0.06, said(most));
  check('over the trees, and not through them', through < 30, `${through} frames in a crown`);
  check('and not through floating rocks', stone > F.size, `${stone.toFixed(1)} m`);
  check('it comes down to those who hum', landed >= tried - 2 && under === 0, `${landed} of ${tried}${worst && `, not at${worst}`}`);
  const v = visitor({ x: 1, z: 39.5, y: height(1, 39.5), calm: 1, sitting: true }); let down = 0; f.onLand = () => { down++; };
  watch(l, [f], 60, NIGHT, () => v); check('and by itself to those who sit still', down === 1);
  watch(l, [f], 3, NIGHT, () => ({ ...v, alarm: 1, speed: 4 })); check('it leaves when somebody rushes about', (f.state as string) !== 'sit');
  watch(l, [f], F.comes + 3, NOON, () => v); check('and in the morning', f.here === 0);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
