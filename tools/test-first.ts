// The light that meets those who have never been here, without a browser: node tools/test-first.ts
//  1. Somebody who follows it learns one thing after the other, and ends up on the landing of the great fan tree.
//  2. It always keeps ahead of them, where they can see it, and never goes through the ground or a trunk.
//  3. Whoever knows something already isn't shown it again, wherever they have learnt it.
//  4. Whoever doesn't follow is fetched once, and then left alone. It waits at the top, and flies home from there.
//  5. It always says what it waits for, until that is done. Nobody stands before it and has to guess.
//  6. What is kept goes on where it was. Older forests never see it, and made-up data does no harm.
import { CONFIG } from '../src/config.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { ON_FOOT, Paths } from '../src/wildlife/paths.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import { crownParasols, crownRoot, crownWay, parasolTip } from '../src/world/crownPlan.ts';
import { dayOver, FirstDay, LESSONS, newDay, recallDay, type KeptDay } from '../src/world/firstDay.ts';
import { touchable } from '../src/world/forestPlan.ts';
import { garden, land, physics, plan, rocks } from './testWorld.ts';

const F = CONFIG.firstDay, { spawn } = CONFIG.world, dt = 1 / 30;
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); if (!ok) failed++; };
type Place = { x: number; y: number; z: number };
const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const trunks = obstaclesOf(plan, rocks), paths = new Paths(land, [...trunks, ...bridgeFoot(garden, (x, z) => land.height(x, z))], ON_FOOT), foot = crownRoot(plan);
const top = parasolTip(crownParasols[0]), tip = { x: foot.x + top.x, y: foot.y + top.y + 0.3, z: foot.z + top.z }, heath = { ...CONFIG.ownLeaf.at[0], y: land.height(CONFIG.ownLeaf.at[0].x, CONFIG.ownLeaf.at[0].z) + 0.6 };
const bells = touchable(plan).filter((p) => p.species === 'bell').map((p) => ({ x: p.x, y: p.y + p.height * 0.86, z: p.z })), off = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const up = crownWay.filter((_, i) => i % 3 === 0 || i === crownWay.length - 1).map((p) => ({ x: foot.x + p.x, y: foot.y + p.y, z: foot.z + p.z }));
let missing = true;
const make = (kept: KeptDay = newDay()) => {
  const day = new FirstDay({ height: (x, z) => land.height(x, z), free: (x, z) => paths.free(x, z), nearest: (p, h, r) => paths.nearest(p, h, r), clear: (a, b) => paths.clear(a, b), search: (a, b, l) => paths.search(a, b, l, 300), bells: (at, within) => bells.filter((b) => off(b, at) < within).sort((a, b) => off(a, at) - off(b, at)), soil: (at) => paths.free(at.x, at.z), up, tip, seed: () => (missing ? heath : null) });
  day.restore(kept);
  return day;
};
/** Somebody who is there. They look at the light, and walk where the land allows it. */
class Someone {
  v: Visitor = { x: spawn.x, y: land.height(spawn.x, spawn.z), z: spawn.z, eye: 1.6, yaw: (spawn.yawDeg * Math.PI) / 180, speed: 0, sitting: false, level: 'land', flies: false, calm: 0, alarm: 0 } as Visitor;
  time = 0; said: string[] = []; carries: string | null = null; hidden = false; visited = false; seeds = false; view = 0.5;
  readonly day: FirstDay;
  /** The worst that has been seen of it. */
  under = 0; inside = 0; walked = 0;
  /** Seconds for which it has led them over the land, and for how many of those a hill stood before it. Grass is this high. */
  led = 0; hills = 0;
  get unseen(): boolean { const { v, day: { at } } = this, e = v.y + v.eye; for (let k = 1; k < 24; k++) { const t = k / 24, x = v.x + (at.x - v.x) * t, z = v.z + (at.z - v.z) * t; if (land.height(x, z) + 0.3 > e + (at.y - e) * t) return true; } return false; }
  constructor(day: FirstDay) {
    this.day = day;
    day.onMeet = () => this.said.push('meet'); day.onRest = (l) => this.said.push(`rest ${l}`); day.onLearnt = (l, _, here) => this.said.push(`learnt ${l}${here ? '' : ' elsewhere'}`); day.onLead = (l) => this.said.push(`lead ${l}`);
    day.onBeckon = () => this.said.push('beckon'); day.onWait = () => this.said.push('wait'); day.onLeave = () => this.said.push('leave'); day.onHome = () => this.said.push('home');
  }
  step(): void {
    const { v, day } = this;
    this.time += dt;
    day.update(dt, v, { hidden: this.hidden, carries: this.carries, seeds: this.seeds, visited: this.visited, view: this.view });
    if (day.shown < 0.5 || day.doing !== 'leads') return;
    if (v.level === 'land') { this.led += dt; if (this.unseen) this.hills += dt; }
    this.under = Math.max(this.under, land.height(day.at.x, day.at.z) + 0.25 - day.at.y);
    if (day.at.y < land.height(day.at.x, day.at.z) + 2.5) for (const o of trunks) if (day.at.y < (o.top ?? Infinity)) this.inside = Math.max(this.inside, o.r - 0.3 - off(o, day.at));
  }
  /** Toward the light, one step at a time, round what is in the way. */
  follow(speed = CONFIG.player.walkSpeed, close = 2.6): void {
    const { v, day } = this;
    v.sitting = false;
    this.step();
    const d = off(v, day.at);
    v.yaw = Math.atan2(v.x - day.at.x, v.z - day.at.z);
    if (day.shown < 0.3 || d < close) { v.speed = 0; return; }
    const high = v.level === 'aloft' || (day.next === 'up' && off(v, up[0]) < 1.2);
    if (high) { // up the tree, step by step
      let i = 0; for (let k = 1; k < up.length; k++) if (far(up[k], v) < far(up[i], v)) i = k;
      const to = up[Math.min(up.length - 1, i + 1)], l = far(to, v);
      if (i >= up.length - 2) { v.speed = 0; return; }
      const s = Math.min(1, (speed * dt) / l); v.x += (to.x - v.x) * s; v.y += (to.y - v.y) * s; v.z += (to.z - v.z) * s; v.level = 'aloft'; v.speed = speed; this.walked += l * s; return;
    }
    if (!this.route.length || off(this.goal, day.at) > 1.5) { const to = paths.free(day.at.x, day.at.z) ? day.at : paths.nearest(day.at, v, 4) ?? day.at; this.goal = { ...day.at }; this.route = paths.route(v, to, 120) ?? [{ x: to.x, z: to.z }]; }
    const to = this.route[0], l = off(to, v), s = Math.min(1, (speed * dt) / (l || 1));
    v.x += (to.x - v.x) * s; v.z += (to.z - v.z) * s; v.y = land.height(v.x, v.z); v.speed = speed; this.walked += l * s;
    if (l < 0.15) this.route.shift();
  }
  private route: { x: number; z: number }[] = [];
  private goal: Place = { x: 1e3, y: 0, z: 0 };
  until(ok: () => boolean, seconds: number, run: () => void = () => this.step()): boolean { for (const end = this.time + seconds; this.time < end;) { if (ok()) return true; run(); } return ok(); }
}

// ------------------------------------------------------------ 1. and 2. whoever follows
{
  const day = make(), s = new Someone(day), { v } = s, here = () => off(v, day.at);
  check(s.until(() => s.said.includes('meet'), 15), `it is there after ${s.time.toFixed(1)} s, ${far(day.at, { x: v.x, y: v.y + v.eye, z: v.z }).toFixed(1)} m in front of their eyes`);
  check(s.until(() => s.said.includes('rest still'), 15), `it rests ${here().toFixed(1)} m away from them, ${(day.at.y - land.height(day.at.x, day.at.z)).toFixed(2)} m above the ground, after ${s.time.toFixed(0)} s`);
  check(s.until(() => false, 20) === false && day.next === 'still' && day.doing === 'rests' && !day.lure, 'it waits as long as they like');
  s.until(() => here() < 2.8, 10, () => s.follow());
  v.sitting = true;
  check(s.until(() => day.lure !== null, 4), 'somebody sits down, and a moth is called');
  s.until(() => false, 6); s.visited = true;
  const sat = s.time;
  check(s.until(() => s.said.includes('learnt still'), F.still.most), `the moth is there, and that was the first thing (${(s.time - sat).toFixed(0)} s later)`);
  s.until(() => false, 15);
  check(day.doing === 'rests' && !s.said.some((t) => t.startsWith('lead')), 'nobody is asked to get up');
  const before = s.walked, t0 = s.time;
  check(s.until(() => s.said.includes('rest hum'), 90, () => s.follow()), `it leads ${(s.walked - before).toFixed(0)} m down to the flowers, in ${(s.time - t0).toFixed(0)} s`);
  check(bells.filter((b) => off(b, day.at) < F.flowers.around).length >= F.flowers.least - 1 && here() < 7, `${bells.filter((b) => off(b, day.at) < F.flowers.around + 1).length} flowers stand around it, ${here().toFixed(1)} m from them`);
  day.greet(); day.learn('hum');
  check(s.said.at(-1) === 'learnt hum' && s.until(() => s.said.includes('rest seed'), 20, () => s.follow()), 'they hum, and it goes to a flower that gives them a seed');
  check(day.find({ ...v, y: v.y + v.eye }, { x: (day.at.x - v.x) / here(), y: 0, z: (day.at.z - v.z) / here() }, 50) === null, 'there it is not in the way of their hand');
  s.carries = 'bell0'; s.until(() => false, 3);
  check(day.doing === 'rests' && here() < 4.5 && Math.abs(day.at.y - land.height(day.at.x, day.at.z) - 0.55) < 0.35, `with the seed in their hand it shows them ground, ${here().toFixed(1)} m in front of them`);
  s.carries = null; day.learn('seed');
  const t1 = s.time, w1 = s.walked;
  check(s.until(() => s.said.includes('rest up'), 160, () => s.follow()), `they plant it, and it leads them up into the great fan tree: ${(s.walked - w1).toFixed(0)} m in ${(s.time - t1).toFixed(0)} s`);
  check(far(day.at, tip) < 1 && v.y > foot.y + 23, 'it hangs above the bare stalk, and they stand on the landing');
  check(s.until(() => s.said.includes('home'), 40) && day.over && s.said.filter((t) => t === 'wait').length === 0, `then it flies home. The first day has taken ${(s.time / 60).toFixed(1)} minutes`);
  check(s.said.filter((t) => t === 'beckon').length <= 2, `it has called ${s.said.filter((t) => t === 'beckon').length} times`);
  check(s.under < 0.05 && s.inside < 0.05, `never in the ground (${Math.max(0, s.under).toFixed(2)} m) and never in a trunk (${s.inside.toFixed(2)} m)`);
  s.until(() => false, 30); check(day.shown === 0 && s.said.at(-1) === 'home', 'and never comes again');
  check(s.hills / s.led < 0.03, `a hill stands before it for ${s.hills.toFixed(1)} of the ${s.led.toFixed(0)} s in which it leads them over the land`);
  // Whoever stays where they are, and only looks after it.
  let hidden = 0; const starts = 24;
  for (let i = 0; i < starts; i++) { const day = make({ state: 'leads', learnt: ['still'], called: 0 }), s = new Someone(day), a = (i * Math.PI) / 12; if (i) { s.v.x += Math.sin(a) * (4 + (i % 4) * 5); s.v.z += Math.cos(a) * (4 + (i % 3) * 5); s.v.y = land.height(s.v.x, s.v.z); } s.until(() => day.doing === 'leads', 30); s.until(() => false, 4); if (day.doing === 'leads' && s.unseen) hidden++; }
  check(hidden === 0, `whoever only looks after it still sees it: hidden ${hidden} of ${starts} times`);
}

// ------------------------------------------------------------ where they look
{
  const aside = (v: Visitor, at: { x: number; z: number }) => { const a = Math.atan2(v.x - at.x, v.z - at.z) - v.yaw; return (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180) / Math.PI; };
  let worst = 0, flowers = 0;
  for (let i = 0; i < 24; i++) {
    const day = make(), s = new Someone(day); s.v.yaw = (i * Math.PI) / 12; if (i % 2) Object.assign(s.v, { x: 6, z: 14, y: land.height(6, 14) });
    s.until(() => s.said.includes('rest still'), 30); worst = Math.max(worst, aside(s.v, day.at)); if (bells.some((b) => off(b, day.at) < 0.6)) flowers++;
  }
  check(worst < 20, `wherever they look at first, it rests before their eyes (at most ${worst.toFixed(0)}° aside, ${flowers} of 24 times on a flower), also on an upright phone`);
  const day = make(), s = new Someone(day), { v } = s; s.until(() => s.said.includes('rest still'), 30); day.learn('still'); s.until(() => day.doing === 'leads', 20); s.until(() => false, 5);
  v.yaw = Math.atan2(v.x - day.at.x, v.z - day.at.z) + 2; const stood = { ...day.at };
  check(s.until(() => s.said.includes('beckon'), 12) && s.until(() => aside(v, day.at) < 8 && off(v, day.at) < 3.2, 3), 'they look the other way: it calls, and comes round in front of them');
  check(s.until(() => day.doing === 'leads', 5) && off(stood, day.at) < 1, 'and from there it flies back to the way');
  // Nobody is asked to follow what they can't see.
  for (const [name, view] of [['a computer', 0.85], ['an upright phone', 0.36]] as const) {
    let blind = 0, longest = 0, wrong = 0, looks = 0;
    for (let i = 0; i < 24; i++) {
      const day = make(), s = new Someone(day), { v } = s; s.view = view; v.yaw = (i * Math.PI) / 12;
      s.until(() => day.wish === 'sit', 30); day.learn('still');
      s.until(() => day.doing === 'leads', 20); blind = 0;
      s.until(() => false, 6, () => {
        s.step(); const a = Math.atan2(v.x - day.at.x, v.z - day.at.z) - v.yaw, turn = Math.atan2(Math.sin(a), Math.cos(a)), sees = Math.abs(turn) <= view;
        blind = day.wish === 'follow' && !sees ? blind + dt : 0; longest = Math.max(longest, blind);
        if (day.wish === 'look') { looks++; if (sees || (Math.abs(turn) < 2.6 && day.side.left !== turn > 0) || (day.side.behind && Math.abs(turn) < 1.9)) wrong++; }
      });
    }
    check(longest < F.hints.look + 0.3 && wrong === 0 && looks > 0, `on ${name}, those who don't turn their heads are told where it is, after ${longest.toFixed(1)} s at most`);
  }
  check(s.until(() => s.said.includes('rest hum'), 90, () => s.follow()), 'so they can follow it after all');
}

// ------------------------------------------------------------ 3. learnt elsewhere
{
  const day = make(), s = new Someone(day);
  s.until(() => s.said.includes('rest still'), 30);
  day.learn('hum');
  check(s.said.at(-1) === 'learnt hum elsewhere' && day.next === 'still', 'somebody hums too early: it has heard that, and goes on waiting');
  s.v.sitting = true; s.until(() => s.said.includes('learnt still'), 40);
  check(s.until(() => s.said.includes('lead seed'), 30, () => s.follow()) && !s.said.includes('lead hum'), 'so after that it goes straight to the seed, also without a moth');
  day.learn('seed');
  check(s.until(() => s.said.includes('lead up'), 20, () => s.follow()), 'they plant one on the way: now only the tree is left');
  // On a bend of the way up it is close by, although there is some way left to it. It flies on all the same.
  let still = 0, longest = 0;
  s.until(() => s.said.includes('rest up'), 200, () => { const was = s.walked; s.follow(undefined, 3); still = s.walked === was && day.doing === 'leads' ? still + dt : 0; longest = Math.max(longest, still); });
  check(s.said.includes('rest up') && longest < 6, `whoever walks right up to it every time gets to the top as well, and never stands for longer than ${longest.toFixed(1)} s`);
  const quick = make(), q = new Someone(quick); quick.learn('hum'); quick.learn('seed');
  q.v.sitting = true; q.v.x += 20; q.v.z = 20; q.v.y = land.height(q.v.x, q.v.z);
  check(q.until(() => q.said.includes('learnt still'), 60), 'whoever sits down somewhere else is joined by it');
  const fen = make(), f = new Someone(fen); Object.assign(f.v, { x: 4.2, z: -118.5 }); f.v.y = land.height(4.2, -118.5);
  f.until(() => f.said.includes('rest still'), 30); f.v.sitting = true; f.until(() => f.said.includes('learnt still'), 40);
  check(f.until(() => f.said.includes('rest hum'), 120, () => f.follow()), `whoever begins in the Lowfen, after a postcard, finds flowers there too: ${f.walked.toFixed(0)} m`);
}

// ------------------------------------------------------------ 4. whoever goes their own way
{
  const day = make(), s = new Someone(day), { v } = s;
  s.until(() => s.said.includes('rest still'), 30);
  Object.assign(v, { x: -26, z: -17 }); v.y = land.height(v.x, v.z);
  const t = s.time; s.until(() => day.kept.called === 1, 60);
  check(day.kept.called === 1, `somebody has gone away: after ${(s.time - t).toFixed(0)} s it comes after them`);
  s.until(() => s.said.filter((t) => t === 'rest still').length > 1, 30);
  check(off(v, day.at) < 8 && s.said.filter((t) => t === 'meet').length === 1, `it is beside them again (${off(v, day.at).toFixed(1)} m), without many words`);
  Object.assign(v, { x: 30, z: 20 }); v.y = land.height(v.x, v.z);
  check(s.until(() => s.said.includes('wait'), 60), 'they go on alone once more, and it leaves them in peace');
  s.until(() => false, 15); const n = s.said.length, at = { ...day.at };
  check(off(at, tip) < 1 && Math.abs(at.y - tip.y - F.star) < 1 && day.shown > 0.9, 'it waits above the top of the great fan tree, where one can see it');
  for (let i = 0; i < 20; i++) { Object.assign(v, { x: -50 + i * 5, z: 30 - i * 3 }); v.y = land.height(v.x, v.z); v.sitting = i % 5 === 0; s.until(() => false, 12); }
  day.learn('hum'); day.learn('still');
  check(s.said.length === n && day.kept.state === 'waits', 'four minutes later it has not called a single time');
  s.hidden = true; s.until(() => false, 3); check(day.shown === 0, 'whoever dives, flies or dreams doesn\'t see it'); s.hidden = false;
  v.sitting = false; v.level = 'aloft'; Object.assign(v, up.at(-1)!);
  s.until(() => false, 5); check(far(day.at, tip) < 1.2, 'it comes down to the stalk when somebody is up there');
  check(s.until(() => s.said.includes('home'), 40) && day.over, 'whoever comes up later sees it fly home');
  const ride = make(), r = new Someone(ride); r.until(() => r.said.includes('rest still'), 30); r.hidden = true; r.until(() => false, 60);
  check(ride.kept.state === 'leads' && ride.shown === 0, 'nobody is called while they fly'); r.hidden = false;
  check(r.until(() => r.said.filter((t) => t === 'rest still').length > 1, 30), 'it is there again when they are back');
  missing = false; const late = make({ state: 'waits', learnt: [], called: 1 }), l = new Someone(late); l.until(() => false, 2); l.v.level = 'aloft'; Object.assign(l.v, up.at(-1)!);
  check(l.until(() => l.said.includes('home'), 40), 'if somebody has taken the seed already, it rises into the sky'); missing = true;
}

// ------------------------------------------------------------ 5. what it waits for
{
  const day = make(), s = new Someone(day), { v } = s;
  /** The longest time beside them without a word about what comes next, while there is something to do. */
  let mute = 0, longest = 0; const heard: string[] = [];
  const look = (run: () => void = () => s.step()) => () => { run(); mute = day.doing === 'rests' && day.next && !day.wish ? mute + dt : 0; longest = Math.max(longest, mute); if (day.wish && heard.at(-1) !== day.wish) heard.push(day.wish); };
  const follow = look(() => s.follow()), stand = look();
  s.until(() => s.said.includes('rest still'), 30, stand); s.until(() => day.wish !== null, 2, stand);
  let gone = 0; s.until(() => false, 90, () => { stand(); if (day.wish !== 'sit') gone++; });
  check(gone === 0 && day.glow < 0.01, 'it asks them to sit down, and that is still said after a minute and a half');
  v.sitting = true; stand(); const at = day.wish; let last = day.glow, falls = 0; const grew: number[] = [];
  s.until(() => false, F.still.most - 2, () => { stand(); if (day.glow < last - 1e-6) falls++; last = day.glow; grew.push(day.glow); });
  check(at === 'rest' && day.wish === 'rest' && falls === 0 && grew[150] > 0.25 && last > 0.85, `as soon as they sit it asks them to stay, and grows brighter all the time: ${grew[150].toFixed(2)} after 5 s, ${last.toFixed(2)} after ${F.still.most - 2} s`);
  v.sitting = false; s.until(() => false, 1.5, stand); check(day.wish === 'sit' && day.glow < last * 0.3, 'they get up too early: it asks once more');
  v.sitting = true; s.until(() => s.said.includes('learnt still'), 40, stand); check(day.wish === null, 'they have done it, and nothing more is asked');
  s.until(() => false, F.hints.rise - 1, stand); const soon = day.wish; s.until(() => false, 3, stand);
  check(soon === null && day.wish === 'rise' && day.glow < 0.05, `only ${F.hints.rise} s later it says that they may get up`);
  s.until(() => day.doing === 'leads', 20, follow); s.until(() => day.wish !== null, 2, stand); check(day.wish === 'follow', 'it leads, and asks them to follow');
  s.until(() => s.said.includes('rest hum'), 120, () => { follow(); }); s.until(() => day.wish === 'hum', 4, follow);
  const before = heard.join(); day.learn('hum'); s.until(() => s.said.includes('rest seed'), 30, follow); s.until(() => day.wish === 'touch', 4, follow);
  const close = { ...v }, d = Math.hypot(v.x - day.at.x, v.z - day.at.z); v.x += ((v.x - day.at.x) / d) * 2.5; v.z += ((v.z - day.at.z) / d) * 2.5; stand(); const apart = day.wish; Object.assign(v, close); s.until(() => false, 1, stand);
  check(apart === 'follow' && day.wish === 'touch', `from ${(d + 2.5).toFixed(1)} m away no hand reaches the flower, and it asks them to come closer first`);
  s.seeds = true; s.until(() => false, 0.3, stand); const early = day.wish; s.until(() => false, 1, stand); const catches = day.wish; s.seeds = false; s.until(() => false, 0.4, stand); const drifts = day.wish; s.until(() => false, 1, stand);
  check(before.endsWith('follow,hum') && early === 'catch' && catches === 'catch' && drifts === 'catch' && day.wish === 'touch', 'hum, touch a flower, catch a seed: one after the other, and again if all seeds have blown away');
  s.seeds = true; s.until(() => false, 1, stand); s.carries = 'bell0'; s.until(() => false, 3, stand); check(day.wish === 'plant', 'with a seed in their hand it asks them to plant it');
  const here = { ...v }; v.x += 14; s.until(() => false, 1, stand); const off = day.wish; Object.assign(v, here); s.until(() => false, 1, stand); check(off === null && day.wish === 'plant', 'whoever looks around somewhere else is left in peace, and finds the words again');
  s.hidden = true; s.until(() => false, 1, stand); check(day.wish === null, 'in the air, under water and in a dream nothing is asked'); s.hidden = false;
  s.carries = null; s.seeds = false; day.learn('seed'); s.until(() => day.doing === 'leads', 20, stand);
  let said = 0, time = 0; s.until(() => s.said.includes('rest up'), 200, () => { follow(); time += dt; if (day.wish === 'follow') said += dt; });
  check(said / time < 0.35, `on the long way up nothing is said for most of the time (${Math.round((said / time) * 100)} %)`);
  s.until(() => s.said.includes('home'), 40, stand); check(day.wish === null && longest < F.hints.rise + F.glad + F.hints.steady + 0.5, `never silent for longer than ${longest.toFixed(1)} s while it waits, and nothing is left at the end`);
  // Whoever stops on the way is told after a moment. Whoever waits for it at the tree is not.
  const slow = make({ state: 'leads', learnt: ['still'], called: 0 }), l = new Someone(slow); l.until(() => slow.doing === 'leads', 30); l.until(() => slow.wish === null, 30, () => l.follow());
  check(slow.wish === null && l.until(() => slow.wish === 'follow', F.hints.idle + 1.5), 'whoever stops on the way reads once more what to do'); l.v.sitting = true; l.until(() => false, 2); check(slow.wish === null, 'but not if they have sat down');
  const top = make({ state: 'waits', learnt: [], called: 1 }), w = new Someone(top); w.until(() => false, 20); w.v.sitting = true; w.until(() => false, 20); check(top.wish === null && top.glow === 0, 'the light above the great tree asks for nothing');
}

// ------------------------------------------------------------ 6. what is kept
{
  const back = (v: unknown) => recallDay(JSON.parse(JSON.stringify(v)));
  check(back(newDay()).state === 'leads' && back({ state: 'leads', learnt: ['still', 'hum'], called: 1 }).learnt.length === 2, 'it is kept as it was');
  const day = make(back({ state: 'leads', learnt: ['still'], called: 0 })), s = new Someone(day);
  check(s.until(() => s.said.includes('lead hum'), 30) && s.said[0] === 'meet', 'on the next visit it goes on with what comes next');
  check([null, undefined, 5, 'x', [], {}, { state: 'x' }, { learnt: 7 }].every((v) => recallDay(v).state === 'over'), 'older forests and made-up data: no light');
  const odd = recallDay({ state: 'leads', learnt: ['up', 'up', 'x', 4, 'hum'], called: -4 }); check(odd.learnt.join() === 'hum,up' && odd.called === 1, 'only what there is counts');
  const over = make(dayOver()), o = new Someone(over); o.until(() => false, 60); check(o.said.length === 0 && over.shown === 0 && over.lure === null && over.haunt === null, 'whoever has been here before sees nothing of it');
  // They forget everything while it is on its way home, and begin anew.
  const anew = make({ state: 'waits', learnt: ['still'], called: 1 }), a = new Someone(anew); Object.assign(a.v, up.at(-1)!, { level: 'aloft' }); a.until(() => a.said.includes('leave'), 40); a.until(() => false, 2);
  anew.restore(newDay()); Object.assign(a.v, { x: spawn.x, y: land.height(spawn.x, spawn.z), z: spawn.z, level: 'land' }); const k = a.said.length;
  check(k > 0 && a.until(() => a.said.slice(k).includes('rest still'), 30) && !a.said.includes('home'), 'whoever forgets everything is met once more, even if it was just flying home');
  Object.assign(a.v, { x: -26, z: -17 }); a.v.y = land.height(-26, -17); check(a.until(() => anew.kept.called === 1, 40), 'and it looks after them as on the first day');
  check(LESSONS.length === 4 && physics !== null, 'four things are enough');
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
