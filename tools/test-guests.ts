// Who comes to live in a garden, without a browser: node tools/test-guests.ts [--part k/n]
//  1. The rules: which plants bring whom, how long it takes, and that nothing ever changes before the player's eyes.
//  2. Traces and nests as shapes.
//  3. The guests on the real land and in the garden on the floating rock.
//  4. The bloomtail: whom it runs from, whom it comes to, and how it gets into its house.
import { Vector2 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { Calm, type Visitor } from '../src/wildlife/calm.ts';
import { Lodgers, storeyAloft, type Storey } from '../src/wildlife/company.ts';
import type { Bloomtail, BloomtailSound } from '../src/wildlife/bloomtail.ts';
import { layOut, doorOf, reachOf, SIGN, type Sign } from '../src/wildlife/signs.ts';
import { Snail, type Snails } from '../src/wildlife/snails.ts';
import type { Tumbler, Tumblers } from '../src/wildlife/tumblers.ts';
import type { Newcomers } from '../src/wildlife/newcomers.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import { Garden } from '../src/world/garden.ts';
import { GUESTS, Guests, homeFor, type Guest, type Home, type Standing, type Stay, type Terrain, type Viewer } from '../src/world/guests.ts';
import { random } from '../src/world/noise.ts';
import { standing } from '../src/world/carvedStones.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import { garden as gardenPlan, land, physics, plan, rocks } from './testWorld.ts';

const G = CONFIG.guests, B = CONFIG.wildlife.bloomtail, DT = 1 / 60;
const [part, parts] = (process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '1/1').split('/').map(Number);
let failed = 0, section = 0, rnd = random(7);
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const mine = () => { rnd = random(section * 131 + 7); return section++ % parts === part - 1; };
/** Milliseconds that this thread has worked. Whatever runs beside it does not count. */
const worked = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const plant = (species: string, x: number, z: number, o: Partial<Standing> = {}): Standing => ({ species, x, y: 0, z, share: 1, height: 1, aloft: false, ...o });
/** Level ground, with water where x is greater than 10. */
const flat: Terrain = { ground: (at) => at.y > 20 ? 30 : 0, wet: (at) => at.x > 10, room: () => 2 };
const some = (species: string, n: number, x = 0, z = 0, gap = 0.9, o: Partial<Standing> = {}) => Array.from({ length: n }, (_, i) => plant(species, x + i * gap, z + (i % 2) * 0.4, o));
const MIX = ['bell', 'fern', 'cushion', 'globe', 'tree', 'lantern'];
const mixed = (n: number, x = 0, z = 0, o: Partial<Standing> = {}) => Array.from({ length: n }, (_, i) => plant(MIX[i], x + Math.sin(i * 1.3) * 2.4, z + Math.cos(i * 1.3) * 2.4, o));

if (mine()) {
  // ------------------------------------------------------------ which plants bring whom
  const comes = (guest: Guest, plants: Standing[], terrain = flat) => homeFor(guest, plants, terrain) !== null, who = (plants: Standing[]) => GUESTS.filter((g) => comes(g, plants)).join();
  check(who(some('bell', 3)) === 'moths' && who(some('bell', 2)) === '' && who(some('bell', 3, 0, 0, 2.4)) === 'moths' && who(some('bell', 3, 0, 0, 5)) === '', 'three bell flowers close together bring moths, two or scattered ones nobody');
  check(who(some('reed', 3, 7)) === 'snail' && who([...some('reed', 2, 7), ...some('rush', 1, 7.4, 1)]) === 'snail' && who(some('reed', 3, 0)) === '', 'reeds and rushes bring a lamp snail, but only beside water');
  check(who(some('globe', 3, 0, 0, 1.6)) === 'tumbler' && who(some('globe', 2)) === '', 'three drift-globes bring a tumbler');
  check(who(mixed(5)) === 'bloomtail' && who(mixed(4)) === '' && who([...mixed(4), ...some('fern', 2, 1)]) === '', 'five different plants bring the bloomtail. More of the same do not count');
  check(who([]) === '' && who(some('bell', 3, 0, 0, 0.9, { share: G.grown - 0.05 })) === '' && who(some('bell', 3, 0, 0, 0.9, { share: G.grown })) === 'moths', 'seedlings do not count yet');
  check(!comes('moths', [...some('bell', 2), ...some('bell', 2, 0.5, 0.5, 0.9, { aloft: true, y: 30 })]) && comes('moths', some('bell', 3, 0, 0, 0.9, { aloft: true, y: 30 })) && homeFor('moths', some('bell', 3, 0, 0, 0.9, { aloft: true, y: 30 }), flat)!.aloft, 'plants on the floating rock and plants below it are two gardens');
  check(comes('bloomtail', [...mixed(5), ...some('bell', 3), ...some('globe', 3, 2, 2)]) && who([...mixed(5), ...some('bell', 3), ...some('globe', 3, 2, 2)]) === 'moths,tumbler,bloomtail', 'one garden can have room for several of them');
  // Homes: beside a plant, on dry level ground, not inside anything.
  let bad = 0, wet = 0, tight = 0;
  for (let i = 0; i < 300; i++) {
    const plants = Array.from({ length: 12 }, () => plant(['reed', 'rush', 'globe', 'bell', 'fern', 'cushion', 'tree'][Math.floor(rnd() * 7)], 4 + rnd() * 9, rnd() * 9)), room = (at: { x: number; z: number }) => Math.min(2, ...plants.map((p) => apart(p, at))), at: Terrain = { ground: (p) => Math.sin(p.x * 0.8) * 0.5, wet: (p) => p.x > 10, room };
    for (const g of ['snail', 'tumbler', 'bloomtail'] as const) { const h = homeFor(g, plants, at); if (!h) continue; if (Math.min(...plants.map((p) => apart(p, h))) > 1.35 || Math.abs(h.y - at.ground(h)) > 1e-6) bad++; if (h.x > 10.05) wet++; if (room(h) < 0.25) tight++; }
  }
  check(bad === 0 && wet === 0 && tight === 0, `homes are beside a plant, dry, and not in the middle of something (${bad} far off, ${wet} wet, ${tight} too tight)`);
}

/** Somebody who stands at a place and looks at another one. */
const viewer = (x: number, z: number, tx: number, tz: number, y = 1.6): Viewer => { const l = Math.hypot(tx - x, tz - z, 0.2 - y) || 1; return { x, y, z, ahead: { x: (tx - x) / l, y: (0.2 - y) / l, z: (tz - z) / l } }; };
const gone = viewer(200, 200, 300, 300);
/** Time passes for the guests. Every call of update is a quarter of a second for the player. */
const live = (g: Guests, minutes: number, v: Viewer, faster = 1) => { for (let t = 0; t < minutes * 60; t += 0.25 * faster) g.update(0.25, 0.25 * faster, v); };
const meetIt = (g: Guests, who: Guest) => { const h = g.all[who].home!; live(g, 0.05, viewer(h.x + 1.6, h.z + 1, h.x, h.z)); };

if (mine()) {
  // ------------------------------------------------------------ how they settle in
  let plants = some('bell', 4);
  const g = new Guests(flat, () => plants), changes: string[] = [], met: string[] = [];
  g.onChange = (who, s) => { changes.push(`${who}${s.stage}`); };
  g.onMeet = (who, stage) => { met.push(`${who}${stage}`); };
  live(g, G.minutes.trace - 0.2, gone);
  check(changes.length === 0, `nobody before ${G.minutes.trace} minutes`);
  live(g, 0.4, gone);
  check(g.all.moths.stage === 1 && changes.join() === 'moths1' && !g.all.moths.met, 'then there is a trace');
  live(g, 120, gone, 4);
  check(g.all.moths.stage === 1, 'and nothing more until somebody has seen it, even after two hours');
  meetIt(g, 'moths');
  check(met.join() === 'moths1' && g.all.moths.met, 'whoever stands there and looks at it discovers it');
  live(g, 30, viewer(3, 6, 0.5, 0), 2);
  check(g.all.moths.stage === 1, 'while they stay and look, nobody comes');
  live(g, 0.1, gone);
  check(g.all.moths.stage === 2 && g.here.join() === 'moths', 'as soon as they have gone, somebody does');
  meetIt(g, 'moths');
  live(g, G.minutes.nest - 0.3, gone); const early = g.all.moths.stage as number;
  live(g, 0.6, gone);
  check(early === 2 && g.all.moths.stage === 3 && g.all.moths.home !== null, `a nest ${G.minutes.nest} minutes after that`);
  meetIt(g, 'moths');
  live(g, 200, gone, 10);
  check(g.all.moths.stage === 3 && changes.join() === 'moths1,moths2,moths3' && met.join() === 'moths1,moths2,moths3', 'and there they stay. Each step happens once, and is discovered once');
  // Somebody takes one plant back, then so many that they do not like it any longer.
  plants = plants.slice(0, 3); live(g, 3, gone);
  check(g.all.moths.stage === 3, 'one plant less, and they still like it');
  plants = plants.slice(0, 2); live(g, G.patience / 60 / 2, gone); const patient = g.all.moths.stage as number;
  live(g, 2, viewer(3, 6, 0.5, 0)); const watched = g.all.moths.stage as number;
  live(g, 0.1, gone);
  check(patient === 3 && watched === 3 && (g.all.moths.stage as number) === 0 && g.all.moths.home === null, 'two plants less, and they leave, but not at once, and not while anyone looks');
  plants = some('bell', 3, 40); live(g, G.minutes.trace + 0.2, gone);
  check(g.all.moths.stage === 1 && g.all.moths.home!.x >= 40, 'a new garden somewhere else begins with a trace again');

  // A visitor whose plants go moves to others, if there are any.
  let two = [...some('globe', 3), ...some('globe', 4, -60)];
  const h = new Guests(flat, () => two);
  live(h, G.minutes.trace + 0.2, gone); const first = h.all.tumbler.home!.x < -50 ? -60 : 0;
  meetIt(h, 'tumbler'); live(h, G.minutes.visit + 0.2, gone); meetIt(h, 'tumbler'); live(h, G.minutes.nest + 0.2, gone);
  two = first ? two.slice(0, 3) : two.slice(3); const nest = h.all.tumbler.stage as number;
  live(h, 1, gone);
  check(nest === 3 && h.all.tumbler.stage === 2 && Math.abs(h.all.tumbler.home!.x - (first ? 0 : -60)) < 8, 'someone who loses their plants moves in beside others, and builds again later');
}

if (mine()) {
  // ------------------------------------------------------------ between two visits
  const plants = [...some('bell', 3), ...some('globe', 3, 4, 3)], fresh = () => new Guests(flat, () => plants), day = 86400, g = fresh();
  check(g.restore(undefined, day).length === 0 || GUESTS.every((w) => g.all[w].stage <= 1), 'without a memory nobody lives here yet');
  live(g, G.minutes.trace + 0.2, gone); meetIt(g, 'moths');
  const kept = JSON.parse(JSON.stringify(g.kept)) as unknown, again = fresh(), news = again.restore(kept, day);
  check(news.join() === 'moths' && again.all.moths.stage === 2 && again.all.tumbler.stage === 1, `a day later whoever was discovered has taken one step, and only one. The others wait: ${JSON.stringify(GUESTS.map((w) => again.all[w].stage))}`);
  const later = fresh(); later.restore(JSON.parse(JSON.stringify(again.kept)), day * 30);
  check(later.all.moths.stage === 2, 'a month later still the same, because nobody has seen them yet');
  check(fresh().restore(kept, 5).length === 0, 'five seconds later nothing is new');
  const told: string[] = [], quiet = fresh(); quiet.onChange = (who, s) => { told.push(`${who}${s.stage}`); }; quiet.restore(kept, 5);
  const idle = new Guests(flat, () => []); idle.restore({}, day * 30);
  check(GUESTS.every((w) => idle.all[w].since === 0), 'time without a garden does not count');
  check(told.length === GUESTS.length && told.includes('moths1') && told.includes('snail0'), 'everybody hears where things stand after a return');
  const bare = new Guests(flat, () => []); bare.restore(kept, 5);
  check(GUESTS.every((w) => bare.all[w].stage === 0 && bare.all[w].home === null), 'if the plants are gone, so are the guests');
  const home = { x: 0, y: 0, z: 0, aloft: false }, damaged: unknown[] = [null, 5, 'x', [], { moths: null }, { moths: 7 }, { moths: { stage: 9, since: 0, met: true, home } }, { moths: { stage: 2, since: 0, met: true, home: null } }, { moths: { stage: 2, since: 0, met: true, home: { x: 'a', y: 0, z: 0 } } }, { moths: { stage: 2, home: { x: NaN, y: 0, z: 0 } } }, { dragon: { stage: 3, home } }];
  check(damaged.every((d) => { const f = fresh(); f.restore(d, 5); return GUESTS.every((w) => f.all[w].stage <= 1 && Number.isFinite(f.all[w].since)); }), `${damaged.length} damaged memories do no harm`);
  const odd = fresh(); odd.restore({ moths: { stage: 1, since: 'long', met: 'yes', home } }, NaN);
  check(odd.all.moths.stage === 1 && odd.all.moths.since === 0 && !odd.all.moths.met, 'what is sound in them is kept');
  const back = fresh(); back.restore(kept, -500);
  check(back.all.moths.since >= 0 && back.all.moths.stage === 1, 'a clock that was turned back does no harm');
}

if (mine()) {
  // ------------------------------------------------------------ never before anyone's eyes
  let seen = 0, changes = 0, slow = 0;
  for (let run = 0; run < 24; run++) {
    let plants: Standing[] = [], v = gone;
    const g = new Guests(flat, () => plants), places: Partial<Record<Guest, Home | null>> = {};
    g.onChange = (who, s) => {
      changes++;
      for (const at of [places[who], s.home]) if (at) { const d = Math.hypot(at.x - v.x, at.y - v.y, at.z - v.z), cos = ((at.x - v.x) * v.ahead.x + (at.y - v.y) * v.ahead.y + (at.z - v.z) * v.ahead.z) / d; if (d < G.close || (d < G.sight && cos > 0.5)) seen++; }
      places[who] = s.home && { ...s.home };
    };
    let x = 0, z = 0, yaw = 0;
    for (let t = 0; t < 3600; t += 0.5) {
      if (rnd() < 0.01) plants = [...plants, plant(['bell', 'globe', 'reed', 'fern', 'cushion', 'tree', 'sail'][Math.floor(rnd() * 7)], rnd() * 11, rnd() * 11)].slice(-40);
      if (rnd() < 0.004) plants = plants.filter(() => rnd() > 0.3);
      if (rnd() < 0.02) { x = rnd() * 60 - 25; z = rnd() * 60 - 25; }
      yaw += (rnd() - 0.5) * 0.6;
      v = { x, y: 1.6, z, ahead: { x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) } };
      const before = worked(); g.update(0.5, rnd() < 0.05 ? 20 : 0.5, v); slow = Math.max(slow, worked() - before);
    }
  }
  check(changes > 100 && seen === 0, `24 hours in 24 gardens that come and go: ${changes} changes, ${seen} of them in view`);
  check(slow < 8, `it never holds up a frame (${slow.toFixed(2)} ms at most)`);
}

if (mine()) {
  // ------------------------------------------------------------ traces and nests
  const slope = (x: number, z: number) => 5 + Math.sin(x * 0.7) * 0.4 + z * 0.12, make = (guest: Guest, nest: boolean, x: number, z: number): Sign => ({ guest, nest, at: { x, y: slope(x, z), z } });
  let broken = 0, wide = 0, low = 0, most = 0;
  const sizes: string[] = [];
  for (const guest of GUESTS) for (const nest of [false, true]) {
    let triangles = 0;
    for (let i = 0; i < 12; i++) {
      const s = make(guest, nest, i * 7.3 - 40, i * -5.1 + 20), S = layOut([s], [s.at.x, s.at.y, s.at.z], () => slope), geometry = S.geometry(), p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
      triangles = Math.max(triangles, geometry.index!.count / 3);
      for (let k = 0; k < p.count; k++) {
        const v = [p.getX(k), p.getY(k), p.getZ(k)], l = Math.hypot(n.getX(k), n.getY(k), n.getZ(k));
        if (!v.every(Number.isFinite) || Math.abs(l - 1) > 0.02) broken++;
        if (Math.hypot(v[0], v[2]) > reachOf(s) * 1.75) wide++;
        if (v[1] + s.at.y < slope(v[0] + s.at.x, v[2] + s.at.z) - 0.04) low++;
      }
    }
    most += nest ? triangles : 0;
    sizes.push(`${guest} ${nest ? 'nest' : 'trace'} ${triangles}`);
  }
  check(broken === 0, `all shapes are sound: ${sizes.join(', ')} triangles`);
  check(wide === 0 && low === 0, `they stay where they belong, and on the ground (${wide} too far out, ${low} below it)`);
  check(most < 9000, `all four nests together have ${most} triangles`);
  const one = make('bloomtail', true, 3, 4), same = () => Array.from(layOut([one], [0, 0, 0], () => slope).geometry().getAttribute('position').array as Float32Array).join();
  check(same() === same(), 'a nest looks the same every time one comes back to it');
  // The door is where the animal takes it to be.
  let shut = 0;
  for (let i = 0; i < 40; i++) {
    const s = make('bloomtail', true, i * 3.7 - 60, i * 2.9 - 30), g = layOut([s], [s.at.x, s.at.y, s.at.z], () => slope).geometry(), p = g.getAttribute('position'), a = g.getAttribute('aPart'), d = doorOf(s.at), way = Math.atan2(d.z - s.at.z, d.x - s.at.x);
    for (let k = 0; k < p.count; k++) if (a.getX(k) === SIGN.leaf && p.getY(k) + s.at.y - slope(p.getX(k) + s.at.x, p.getZ(k) + s.at.z) < 0.12 && Math.abs(Math.atan2(Math.sin(Math.atan2(p.getZ(k), p.getX(k)) - way), Math.cos(Math.atan2(p.getZ(k), p.getX(k)) - way))) < 0.16) { shut++; break; }
  }
  check(shut === 0, `the door of a leaf house is open, and where the bloomtail looks for it (${shut} of 40 shut)`);
}

// ---------------------------------------------------------------- the real canyon
const water = (x: number, z: number) => watercourse().surface(x, z)?.y ?? -Infinity, obstacles = [...obstaclesOf(plan, rocks), ...standing((x, z) => land.height(x, z))];
const garden = new Garden(gardenPlan, land, physics, undefined as never), below: Storey = { ground: land, level: water, obstacles }, above = storeyAloft(garden, plan.kinds, () => -Infinity);
const breeze = { direction: { value: new Vector2(0.8, 0.6) }, gustAt: () => 0.1 };
const nobody = (): Visitor => ({ x: 400, y: 0, z: 400, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' });
/** The guests with everything they need, and what they have joined. */
const company = (plants: () => readonly Standing[] = () => []) => {
  const snails: Snail[] = [], tumblers: Tumbler[] = [], haunts: unknown[] = [];
  const newcomers = { snails: { all: snails } as unknown as Snails, tumblers: { all: tumblers } as unknown as Tumblers, welcome: (w: Snail | Tumbler) => { if (w instanceof Snail) snails.push(w); else tumblers.push(w); }, leave: (w: Snail | Tumbler) => { const all: (Snail | Tumbler)[] = w instanceof Snail ? snails : tumblers, i = all.indexOf(w); if (i < 0) throw new Error('nobody to leave'); all.splice(i, 1); } };
  const lodgers = new Lodgers({ newcomers: newcomers as unknown as Newcomers, moths: { hosted: null, settle: (h: unknown) => { haunts.push(h); } } as never, breeze, land: below, aloft: above, plants });
  return { lodgers, snails, tumblers, haunts };
};
const stay = (stage: 0 | 1 | 2 | 3, home: Home | null): Stay => ({ stage, home, since: 0, met: true });
/** Level, dry and open ground for a garden. */
const spotsOn = (storey: Storey, n: number, aloft: boolean): Home[] => {
  const out: Home[] = [], { ground, level, obstacles: o } = storey, c = aloft ? gardenPlan : { x: 0, z: 10 }, reach = aloft ? gardenPlan.radius - 3 : 60;
  for (let i = 0; i < 6000 && out.length < n; i++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()) * reach, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, y = ground.height(x, z), e = 0.5;
    if (Math.abs(ground.height(x + e, z) - y) > 0.25 || Math.abs(ground.height(x, z + e) - y) > 0.25 || level(x, z) > y - 0.1 || ground.fertility(x, z) < 0.4 || o.some((t) => apart(t, { x, z }) < t.r + 2.8) || out.some((h) => apart(h, { x, z }) < 6)) continue;
    out.push({ x, y, z, aloft });
  }
  return out;
};

for (const aloft of [false, true]) if (mine()) {
  // ------------------------------------------------------------ everybody at home
  const storey = aloft ? above : below, homes = spotsOn(storey, aloft ? 3 : 8, aloft), where = aloft ? 'on the floating rock' : 'on the land';
  let off = 0, wet = 0, far = 0, stuck = 0, wall = 0, bad = 0, moved = 0, slept = 0, rest = 0, seconds = 0;
  const moods = new Set<string>(), sounds = new Set<string>();
  for (const home of homes) {
    const plants = mixed(6, home.x, home.z, { aloft }).map((p) => ({ ...p, y: storey.ground.height(p.x, p.z) })), { lodgers, snails, tumblers } = company(() => plants), at = (dx: number, dz: number): Home => ({ x: home.x + dx, y: storey.ground.height(home.x + dx, home.z + dz), z: home.z + dz, aloft });
    lodgers.settle('bloomtail', stay(3, home)); lodgers.settle('snail', stay(3, at(1.4, 0.6))); lodgers.settle('tumbler', stay(3, at(-1.5, -1)));
    const { bloomtail: b } = lodgers, crowd: { x: number; y: number; z: number }[] = [b, ...snails, ...tumblers], from = crowd.map((c) => ({ ...c })), v = nobody(), door = b.den!.door, inside = () => apart(b, home) < 0.3;
    b.onSound = (s) => sounds.add(s);
    let was = inside(), still = 0, last = { x: b.x, z: b.z };
    for (let t = 0; t < 270; t += DT) {
      seconds += DT;
      const night = t > 170 ? 1 : 0;
      lodgers.update(DT, v, v, night);
      for (const s of snails) s.update(DT, v, night);
      for (const u of tumblers) u.update(DT, v, tumblers, 0);
      moods.add(b.mood);
      const now = inside();
      if (now && !was && apart(b, door) > 1.02) wall++; // through the wall
      was = now;
      if (now && b.mood === 'nap') slept += DT;
      if (b.mood === 'go' && apart(b, last) < 1e-5) still += DT; else still = 0;
      if (still > 3) { stuck++; still = 0; }
      last = { x: b.x, z: b.z };
      if (Math.round(t / DT) % 30) continue;
      crowd.forEach((c, i) => {
        const roam = [G.roam.bloomtail, G.roam.snail, G.roam.tumbler][i], h = [home, at(1.4, 0.6), at(-1.5, -1)][i];
        if (![c.x, c.y, c.z].every(Number.isFinite)) bad++;
        if (Math.abs(c.y - storey.ground.height(c.x, c.z)) > (i === 2 ? 0.5 : 0.3)) off++;
        if (storey.level(c.x, c.z) > storey.ground.height(c.x, c.z) + 0.12) wet++;
        if (apart(c, h) > roam + 0.8) far++;
      });
    }
    crowd.forEach((c, i) => { if (apart(c, from[i]) > 0.15) moved++; });
    if (tumblers[0] && apart(tumblers[0], at(-1.5, -1)) < 0.35) rest++;
  }
  check(homes.length >= (aloft ? 2 : 6) && bad === 0 && off === 0, `${homes.length} gardens ${where}, ${(seconds / 60).toFixed(0)} minutes: all guests keep their feet on the ground (${off} times not)`);
  check(wet === 0 && far === 0, `none of them walks into deep water, or away (${wet} and ${far} times)`);
  check(stuck === 0 && moved >= homes.length * 2, `nobody gets stuck (${stuck}), and they do walk about (${moved} of ${homes.length * 3})`);
  check(wall === 0 && slept > 5, `the bloomtail enters its house by the door only (${wall} times not), and sleeps in there: ${slept.toFixed(0)} s`);
  check(rest >= homes.length - 1, `at night the tumbler lies in its bowl (${rest} of ${homes.length})`);
  check(['look', 'go', 'smell', 'nap'].every((m) => moods.has(m)) && !moods.has('hide'), `left alone it does ${[...moods].join(', ')}`);
}

if (mine()) {
  // ------------------------------------------------------------ they come, move, and leave
  const [a, b] = spotsOn(below, 2, false), [c] = spotsOn(above, 1, true), { lodgers: l, snails, tumblers, haunts } = company();
  let told = 0;
  l.onSigns = () => { told++; };
  l.settle('snail', stay(1, a)); check(snails.length === 0 && l.signs.length === 1 && !l.signs[0].nest && l.find('snail') === null && told === 1, 'a trace, but nobody there');
  l.settle('snail', stay(2, a)); const [s] = snails; check(snails.length === 1 && l.signs.length === 0 && l.snail === s && l.find('snail') === s, 'a visitor, and the trace is gone');
  l.settle('snail', stay(3, a)); check(snails.length === 1 && snails[0] === s && l.signs.length === 1 && l.signs[0].nest, 'a nest, and it is still the same animal');
  l.settle('snail', stay(2, c)); check(snails.length === 1 && snails[0] !== s && snails[0].aloft && apart(snails[0], c) < 3 && l.signs.length === 0, 'it moves to the garden on the floating rock');
  l.settle('tumbler', stay(3, b)); l.settle('moths', stay(2, b)); l.settle('bloomtail', stay(3, b));
  check(tumblers.length === 1 && tumblers[0].den !== null && l.bloomtail.present && l.bloomtail.den !== null && l.signs.length === 2 && haunts.at(-1) !== null, 'four guests at once');
  l.settle('bloomtail', stay(3, b)); check(l.signs.length === 2, 'hearing the same thing twice changes nothing');
  const trunk = { x: b.x + 2, z: b.z + 2, r: 0.4 }; l.block(trunk, false, false); l.block(trunk, false, true); l.block(trunk, true, false); l.block(trunk, true, true);
  for (const g of GUESTS) l.settle(g, stay(0, null));
  check(snails.length === 0 && tumblers.length === 0 && !l.bloomtail.present && l.signs.length === 0 && haunts.at(-1) === null && GUESTS.every((g) => l.find(g) === null), 'and all of them can leave');
  l.update(DT, nobody(), nobody(), 0); l.hear(nobody(), nobody());
  check(true, 'an empty garden is no trouble');
}

/** One bloomtail and somebody who visits it. */
const meeting = (home: Home, stage: 2 | 3) => {
  const plants = mixed(6, home.x, home.z).map((p) => ({ ...p, y: land.height(p.x, p.z) })), { lodgers } = company(() => plants), v = nobody(), calm = new Calm(), b = lodgers.bloomtail, heard: BloomtailSound[] = [], gifts: { x: number; y: number; z: number }[] = [];
  lodgers.settle('bloomtail', stay(stage, home));
  b.onSound = (s) => heard.push(s); b.onGift = (at) => gifts.push(at);
  const run = (seconds: number, each?: (b: Bloomtail) => void | false) => { for (let t = 0; t < seconds; t += DT) { calm.update(DT, v.speed, v.sitting); v.calm = calm.value; v.alarm = calm.alarm; lodgers.update(DT, v, v, 0); if (each?.(b) === false) return t; } return seconds; };
  const stand = (dx: number, dz: number, o: Partial<Visitor> = {}) => { v.x = b.x + dx; v.z = b.z + dz; v.y = land.height(v.x, v.z); v.speed = 0; v.sitting = false; Object.assign(v, o); };
  return { b, v, calm, heard, gifts, run, stand, lodgers };
};

if (mine()) {
  // ------------------------------------------------------------ the bloomtail and people
  const homes = spotsOn(below, 6, false), n = homes.length;
  let hid = 0, flower = 0, farther = 0, back = 0, came = 0, shy = 0, gave = 0, purred = 0, startled = 0, answered = 0, near = Infinity, once = 0;
  for (const home of homes) {
    { // Someone runs towards it.
      const m = meeting(home, 2); m.run(3);
      m.stand(6, 0); m.v.speed = 4.6; const start = { x: m.b.x, z: m.b.z };
      m.run(1.6, (b) => { m.v.x += (b.x - m.v.x) / apart(b, m.v) * 3 * DT; m.v.z += (b.z - m.v.z) / apart(b, m.v) * 3 * DT; });
      m.v.speed = 0; m.run(3);
      if (m.b.mood === 'hide') hid++;
      if (m.b.disguised && m.b.bloom.value > 0.8) flower++;
      if (apart(m.b, start) > 0.8 || m.b.disguised) farther++;
      m.v.x += 40; m.run(B.hideSeconds[1] + 4); if (m.b.mood !== 'hide') back++;
    }
    { // Someone sits down and waits, first as a stranger, and later beside its nest.
      const m = meeting(home, 2); m.run(2); m.stand(4.5, 2, { sitting: true }); let closest = Infinity;
      m.run(75, (b) => { closest = Math.min(closest, apart(b, m.v)); }); if (closest < B.visitDistance[1] + 0.6) shy++; if (m.gifts.length) once++;
      const f = meeting(home, 3); f.run(2); f.stand(4.5, 2, { sitting: true }); closest = Infinity;
      f.run(75, (b) => { closest = Math.min(closest, apart(b, f.v)); near = Math.min(near, apart(b, f.v)); }); if (closest < B.visitDistance[0] + 0.6) came++;
      if (f.gifts.length === 1 && apart(f.gifts[0], f.b) < 1 && f.heard.includes('give')) gave++;
    }
    { // A hand.
      const m = meeting(home, 3); m.run(1); m.b.x = home.x + 1.6; m.b.z = home.z; m.stand(1, 0, { sitting: true }); m.calm.value = 1; m.calm.alarm = 0; m.v.calm = 1; m.v.alarm = 0;
      if (m.b.touched(m.v)) { m.run(2); if (m.b.mood === 'purr' && m.b.glow > 0.5 && m.heard.includes('purr')) purred++; }
      m.v.calm = 0; m.v.alarm = 1; if (!m.b.touched(m.v) && (m.b.mood as string) === 'hide') startled++;
    }
    { const m = meeting(home, 2); m.run(1); m.stand(8, 0); m.lodgers.hear(m.v, m.v); m.run(1.5); if (m.heard.includes('answer') && m.b.rear.value > 0.4) answered++; }
  }
  check(hid === n && flower === n && farther === n, `someone who runs at it sees it run, and then a flower more than before (${hid}, ${flower}, ${farther} of ${n})`);
  check(back === n, `when they have gone it gets up again (${back} of ${n})`);
  check(shy >= n - 1 && came >= n - 1, `it comes to someone who sits still, closer once it lives here (${shy} and ${came} of ${n}), and never closer than ${near.toFixed(2)} m`);
  check(near > 0.45, 'and does not walk through anyone');
  check(gave >= n - 1 && once === 0, `from its nest it brings a seed, once in a while and not before (${gave} of ${n})`);
  check(purred === n && startled === n, `a quiet hand makes it purr, a hasty one makes it hide (${purred} and ${startled} of ${n})`);
  check(answered === n, `it sits up and answers a hum (${answered} of ${n})`);
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
