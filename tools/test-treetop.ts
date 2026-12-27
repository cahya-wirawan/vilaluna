// The animals in the crown of the great fan tree, without graphics: sailkins sail from branch to branch and beside people who fly, and
// noddlings sleep in a row and sing a round.
import { CONFIG } from '../src/config.ts';
import { Gliding } from '../src/player/gliding.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { Noddlings } from '../src/wildlife/noddlings.ts';
import { Sailkins } from '../src/wildlife/sailkins.ts';
import { crownFree, crownRoost, crownRoot, onCrown } from '../src/world/crownPlan.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { land, physics, plan } from './testWorld.ts';

let failed = 0;
const check = (what: string, ok: boolean, detail = '') => { console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${detail && ` (${detail})`}`); if (!ok) failed++; };
type Place = { x: number; y: number; z: number };
const DT = 1 / 60, foot = crownRoot(plan), T = CONFIG.crown.top, top = { x: foot.x + T.x, y: foot.y + T.y, z: foot.z + T.z }, K = CONFIG.wildlife.sailkins, N = CONFIG.wildlife.noddlings, gap = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const floor = (at: Place) => Math.max(land.height(at.x, at.z), physics.groundHeight(at.x, at.z, at.y + 2.5, true) ?? -99);
const visitor = (o: Partial<Visitor> = {}): Visitor => ({ x: 0, y: 0, z: 900, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land', ...o });

// ---------------------------------------------------------------- sailkins among themselves
{
  const s = new Sailkins(foot, floor), nobody = visitor(), was = s.all.map((a) => ({ x: a.x, y: a.y, z: a.z })), from = s.all.map((a) => a.perch), moved = new Set<number>();
  check('there are more branches than sailkins', s.perches.length > s.all.length + 3, `${s.perches.length} for ${s.all.length}`);
  check('all of them are high up in the crown', s.perches.every((p) => p.y - land.height(p.x, p.z) > 4.5), `lowest ${Math.min(...s.perches.map((p) => p.y - land.height(p.x, p.z))).toFixed(1)} m`);
  check('none is where people walk', s.perches.every((p) => s.perches.every((o) => o === p || gap(p, o) > 1.2)));
  let jump = 0, near = 99, fast = 0, low = 99, bad = 0, twice = 0;
  for (let t = 0; t < 240; t += DT) {
    s.update(DT, nobody);
    s.all.forEach((a, i) => {
      jump = Math.max(jump, gap(a, was[i])); fast = Math.max(fast, a.pace); Object.assign(was[i], { x: a.x, y: a.y, z: a.z });
      low = Math.min(low, a.y - land.height(a.x, a.z));
      if (![a.x, a.y, a.z, a.turn.x, a.turn.w, a.open, a.look.yaw, a.lids, a.glow].every(Number.isFinite)) bad++;
      if (a.perch !== from[i]) moved.add(i);
      for (let k = 0; k < i; k++) { near = Math.min(near, gap(a, s.all[k])); if (a.perch === s.all[k].perch) twice++; }
    });
  }
  check('every one of them moves about', moved.size === s.all.length && bad === 0, `${moved.size} of ${s.all.length}`);
  check('they sail smoothly', jump < 0.2 && fast < 11, `${(jump * 100).toFixed(0)} cm in one step at most, ${fast.toFixed(1)} m/s`);
  check('no two share a branch', twice === 0 && near > 0.25, `${near.toFixed(2)} m apart at least`);
  check('they stay in the tree', low > 3.5 && s.all.every((a) => Math.hypot(a.x - foot.x, a.z - foot.z) < 20), `never lower than ${low.toFixed(1)} m`);
}
// ---------------------------------------------------------------- people on the way
{
  const s = new Sailkins(foot, floor), a = s.all.find((q) => q.mood === 'sit')!, p = a.perch, by = visitor({ x: p.x - p.ox * 0.9, y: p.y, z: p.z - p.oz * 0.9, level: 'aloft', calm: 0.9 });
  let stayed = true;
  for (let t = 0; t < 8; t += DT) { s.update(DT, by); if (a.perch !== p) stayed = false; }
  const calls: string[] = [];
  a.onSound = (w) => calls.push(w);
  check('one that is sat with stays, and may be touched', stayed && a.touched(by) && calls.includes('purr'));
  let glow = 0, rate = 0, last = a.glow;
  for (let t = 0; t < 9; t += DT) { s.update(DT, by); glow = Math.max(glow, a.glow); rate = Math.max(rate, Math.abs(a.glow - last) / DT); last = a.glow; }
  check('it glows softly, and never flickers', glow > 0.6 && rate < 1.8 && a.glow < 0.5, `up to ${glow.toFixed(2)}, ${rate.toFixed(1)} per second`);
  s.hear(by);
  check('it answers a hum', calls.includes('chirp'));
  const rush = visitor({ ...by, calm: 0, speed: 2.5, alarm: 0.6 }), here = a.perch;
  for (let t = 0; t < 12 && a.perch === here; t += DT) s.update(DT, rush);
  check('it makes room for somebody in a hurry', a.perch !== here && !a.touched(rush));
}
// ---------------------------------------------------------------- company in the air
{
  const s = new Sailkins(foot, floor), body = new CharacterBody(physics), g = new Gliding(body, physics), who = visitor({ level: 'aloft' });
  let joined = 0, close = 0, all = 0, least = 99, most = 0, jump = 0, homeAt = 0, under = -99, rolls = 0;
  s.onJoin = () => { joined++; };
  s.all.forEach((a) => { a.onSound = (w) => { if (w === 'trill') rolls++; }; });
  g.own = true;
  body.teleport(top.x, top.z, true);
  const step = (yaw: number, pitch: number, hum: boolean) => {
    if (g.active) g.update(DT, { y: 0, yaw, pitch, speed: 1 }); else body.move(0, 0, DT);
    g.voice = hum;
    Object.assign(who, body.position, { yaw, flies: g.active, level: g.active || onCrown(foot, body.position) ? 'aloft' : 'land' });
    const was = s.all.map((a) => ({ x: a.x, y: a.y, z: a.z }));
    s.update(DT, who.level === 'aloft' ? who : visitor());
    s.all.forEach((a, i) => { jump = Math.max(jump, gap(a, was[i])); if (a.mood === 'join' || a.mood === 'home') under = Math.max(under, land.height(a.x, a.z) - a.y); });
  };
  for (let t = 0; t < 2; t += DT) step(0, 0, false);
  check('nobody joins those who only stand there', joined === 0 && s.beside.length === 0);
  g.launch(0.4);
  let t = 0, hummed = false;
  for (; t < 34 && g.active; t += DT) {
    step(0.4 + Math.sin(t / 6) * 0.7, 0.12, t > 1 && t < 5);
    if (t > 15 && !hummed) { hummed = true; rolls = 0; s.hear(who); }
    const eye = { x: body.position.x, y: body.position.y + 1.6, z: body.position.z };
    if (t > 9 && t < 26) for (const a of s.beside) { const d = gap(a, eye); all++; if (d < 10) close++; most = Math.max(most, d); }
    if (t > 3) for (const a of s.beside) least = Math.min(least, gap(a, eye));
  }
  check('three of them join somebody who sails off', joined === 1 && all > 0 && Math.round(all / (17 / DT)) === K.joins.most, `${(all / (17 / DT)).toFixed(1)} on average`);
  check('and keep close', close / all > 0.9 && most < 16, `${((100 * close) / all).toFixed(0)} % within 10 m, ${most.toFixed(1)} m at most`);
  check('but never fly into their face', least > 1.1, `${least.toFixed(2)} m`);
  check('a hum makes them roll over', rolls === K.joins.most, `${rolls}`);
  let left = 0;
  for (const end = t + 130; t < end; t += DT) {
    if (t > 50 && g.state === 'air' && !g.coming) g.turnDown();
    step(0.4, 0, false);
    if (!left && s.beside.length < K.joins.most) left = t;
    if (left && !homeAt && !s.beside.length && s.all.every((a) => a.mood === 'sit' || a.mood === 'glide')) homeAt = t - left;
  }
  check('they go home when the flight is over', homeAt > 0 && homeAt < 75 && new Set(s.all.map((a) => a.perch)).size === s.all.length, `after ${homeAt.toFixed(0)} s`);
  check('without a jump, and not through the ground', jump < 0.32 && under < 0, `${(jump * 100).toFixed(0)} cm in one step at most, ${(-under).toFixed(1)} m above it at least`);
}
// ---------------------------------------------------------------- noddlings
{
  const n = new Noddlings(foot), notes: { i: number; t: number; step: number }[] = [], who = visitor({ x: foot.x + crownRoost[3].x + crownRoost[3].sx * 1.6, y: foot.y + crownRoost[3].y - 0.9, z: foot.z + crownRoost[3].z + crownRoost[3].sz * 1.6, level: 'aloft', calm: 0.7 });
  let t = 0, rate = 0;
  n.all.forEach((a, i) => { a.onSound = (w, step) => { if (w === 'note') notes.push({ i, t, step }); }; });
  const run = (seconds: number, v: Visitor, night: number) => { for (const end = t + seconds; t < end; t += DT) { const was = n.all.map((a) => a.glow); n.update(DT, v, night); n.all.forEach((a, i) => { rate = Math.max(rate, Math.abs(a.glow - was[i]) / DT); }); } };
  check('they sit side by side on their bough', n.all.every((a, i) => !i || (gap(a, n.all[i - 1]) > 0.26 && gap(a, n.all[i - 1]) < 0.42)), n.all.slice(1).map((a, i) => gap(a, n.all[i]).toFixed(2)).join(' '));
  check('no twigs grow through them', n.all.every((a) => crownFree(a.x - foot.x, a.y - foot.y + 0.2, a.z - foot.z)));
  run(20, visitor(), 0);
  check('by day they sleep', n.all.every((a) => a.asleep) && notes.length === 0);
  run(6, who, 0);
  check('one of them keeps an eye on a visitor', n.all.filter((a) => a.lids < 0.6).length === 1);
  check('they hear a hum', n.hear(who) && !n.hear(visitor()));
  run(5, who, 0);
  const first = notes.slice(0, 6), way = first.map((q) => q.i).join('');
  check('and answer one after the other', way === '012345' || way === '543210', `${way}, ${first.map((q) => (q.t - first[0].t).toFixed(1)).join(' ')}`);
  check('at the end they sing together', notes.length === 12 && Math.max(...notes.slice(6).map((q) => q.t)) - Math.min(...notes.slice(6).map((q) => q.t)) < 0.05);
  check('all of them are awake now', n.all.every((a) => a.lids < 0.5 || a.awake > 0));
  run(16, visitor(), 0);
  check('and fall asleep again', n.all.every((a) => a.asleep));
  notes.length = 0;
  n.hear(who); run(5, who, 0);
  check('the next round goes the other way', notes.slice(0, 6).map((q) => q.i).join('') === [...way].reverse().join(''));
  run(14, visitor(), 0);
  notes.length = 0;
  run(170, visitor(), 1);
  check('at night they sing now and then', notes.length >= 24 && notes.length <= 60, `${notes.length / 12} rounds in 170 s`);
  check('their light swells and sinks slowly', rate < 1.8, `${rate.toFixed(1)} per second`);
  check('a quiet hand makes one purr, and the row stirs', n.all[2].touched(who) && !n.all[2].touched({ ...who, calm: 0 }));
  run(2, who, 0);
  check('nobody falls off', n.all.every((a) => Math.abs(a.lean) < 0.6 && Number.isFinite(a.stretch)));
  check('they are in reach of the resting place', crownRoost.every((s) => gap({ x: foot.x + s.x, y: foot.y + s.y, z: foot.z + s.z }, { x: foot.x + s.x + s.sx * (CONFIG.crown.roost.inward - CONFIG.crown.half + 0.3), y: foot.y + s.y + 0.6, z: foot.z + s.z + s.sz * (CONFIG.crown.roost.inward - CONFIG.crown.half + 0.3) }) < 2.2), `${N.near} m`);
}
console.log(failed ? `\n${failed} checks failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
