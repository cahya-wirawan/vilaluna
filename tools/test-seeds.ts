// Catches seeds and throws them, in the real landscape but without a browser: node tools/test-seeds.ts
//  1. A caught seed floats into the hand in a curve, also while the player walks and turns.
//  2. A thrown seed flies to where one looks, comes down, and takes root on good ground.
//  3. Anywhere else it lies still, and can be picked up again. On water it floats.
//  4. It doesn't fly through trunks and walls, and it falls all the way from the garden to the land.
//  5. The young grazer carries it in its moss, if it is a friend and the seed is not a dear one.
import { Color, PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { Touching } from '../src/player/touching.ts';
import { Seeds } from '../src/rendering/seeds.ts';
import type { Plant } from '../src/world/forestPlan.ts';
import { Garden } from '../src/world/garden.ts';
import { heir, refusal, type Sown } from '../src/world/growth.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import { Finds } from '../src/world/finds.ts';
import type { World } from '../src/world/world.ts';
import { Herd } from '../src/wildlife/grazers.ts';
import type { Touchable } from '../src/wildlife/newcomers.ts';
import { EVERYWHERE, Paths } from '../src/wildlife/paths.ts';
import type { YoungGrazer } from '../src/wildlife/youngGrazer.ts';
import { freshLamps, garden as gardenPlan, land, physics, plan, trees } from './testWorld.ts';

type Place = { x: number; y: number; z: number };
const P = CONFIG.planting, F = P.flight, DT = 1 / 60, EYE = CONFIG.player.eyeHeight, RAD = Math.PI / 180, BELL = heir('bell')!;
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
Math.random = rnd;

// As much of the world as a thrown seed meets.
const garden = new Garden(gardenPlan, land, physics, null as never), camera = new PerspectiveCamera(62, 16 / 9, 0.1, 100), sown: Sown[] = [];
const plants: Plant[] = plan.plants.map((p) => { const k = plan.kinds[p[9]], tree = k.trunk > 0; return { x: p[0], y: p[1], z: p[2], kind: tree ? 'tree' : 'fern', species: k.name.replace(/\d+$/, ''), individual: 0.5, height: k.height * p[4], radius: k.radius * p[4], trunk: k.name === 'hero' ? 3 : k.trunk * p[4] }; });
const level = (x: number, z: number) => watercourse().surface(x, z)?.y ?? -Infinity;
const slope = (at: Place, e: number) => { const h = (dx: number, dz: number) => garden.ground({ x: at.x + dx, y: at.y + 0.3, z: at.z + dz }); return Math.hypot(h(e, 0) - h(-e, 0), h(0, e) - h(0, -e)) / (2 * e); };
const seeds = new Seeds({} as never);
let splashes = 0;
/** The young grazer, right before the hand. */
let animal: { who: Touchable; distance: number } | null = null;
const world = {
  physics, garden, seeds, night: 0, dark: 0, submerged: null as number | null, deep: { inside: false },
  water: { levelAt: level, splash: () => { splashes++; } },
  floor: { touch: () => {} }, hueAt: () => new Color(1, 1, 1),
  planting: {
    refuse: (name: string, at: Place) => { const kind = plan.kinds.find((k) => k.name === name)!; return refusal(kind, at, { fertility: garden.aloft({ ...at, y: at.y + 0.1 }) ? 0 : land.fertility(at.x, at.z), slope: slope(at, kind.trunk > 0 ? 0.5 : 0.3), keep: [] }, plants.filter((p) => Math.abs(p.x - at.x) < 6 && Math.abs(p.z - at.z) < 6), []); },
    plant: (s: Sown) => { sown.push(s); }, owns: () => false,
  },
  plantsNear: () => [], stones: { at: () => -1 }, trees: [], cave: { inside: false }, finds: new Finds((x, z) => land.height(x, z)), skyRocks: { find: () => null }, pipes: { find: () => null }, yearTree: { find: () => null }, dreams: { find: () => null }, lilies: { find: () => null, wave: () => {} },
  wildlife: { hit: () => animal, touch: () => true, young: null as never as YoungGrazer, cradle: { find: () => null } }, lamps: freshLamps(), rim: { reachLamp: () => null }, leafSeed: { find: () => null }, firstDay: { find: () => null }, crown: { find: () => null, shareAt: () => 0 },
};
const touching = new Touching(world as unknown as World, undefined);
const air = { height: (x: number, z: number) => land.height(x, z), gust: () => 0.5, direction: { x: 0.8, y: 0.6 }, strength: 1 };
const news: { what: string; why?: string }[] = [];
touching.onSeed = (_, what, why) => news.push({ what, why });

const stand = (feet: Place, yaw: number, pitch: number) => { camera.position.set(feet.x, feet.y + EYE, feet.z); camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld(); };
const ahead = () => { const e = camera.matrixWorld.elements; return { x: -e[8], y: -e[9], z: -e[10] }; };
const solid = () => physics.distance(camera.position, ahead(), 80) ?? 80;
const tick = () => { seeds.update(DT, 0, air, camera); touching.update(DT, camera.position, ahead(), solid(), false); touching.fly(DT); };
const inAir = () => (touching as unknown as { thrown: { seed: Place }[] }).thrown;

interface Throw { what: string; why?: string; from: Place; to: Place; aim: number; seconds: number; leap: number; top: number; path: Place[] }
/** Stands somewhere, looks somewhere, and throws a seed. Null where something is within reach of a hand. */
const toss = (feet: Place, yaw: number, pitch: number, kind = BELL): Throw | null => {
  touching.empty();
  stand(feet, yaw, pitch);
  touching.carry(kind);
  for (let i = 0; i < 12; i++) tick();
  if (touching.reach) return null;
  const to = { ...camera.position }, d = solid(), a = ahead(), hand = { ...seeds.held };
  news.length = 0; sown.length = 0;
  touching.press();
  const flying = inAir()[0];
  if (!flying) return null;
  const it = flying.seed, path: Place[] = [{ ...hand }], out: Throw = { what: 'nothing', from: hand, to: it, aim: d < F.reach ? 0 : -1, seconds: 0, leap: 0, top: -99, path };
  for (; out.seconds < F.longest + 1 && inAir().length; out.seconds += DT) { tick(); const l = path.at(-1)!; out.leap = Math.max(out.leap, Math.hypot(it.x - l.x, it.y - l.y, it.z - l.z)); out.top = Math.max(out.top, it.y); path.push({ x: it.x, y: it.y, z: it.z }); }
  for (let i = 0; i < 60; i++) tick();
  const last = news.at(-1);
  Object.assign(out, { what: last?.what, why: last?.why, to: path.at(-1) });
  if (d < F.reach) out.aim = Math.hypot(to.x + a.x * d - out.to.x, to.y + a.y * d - out.to.y, to.z + a.z * d - out.to.z);
  return out;
};

{
  // ---------------------------------------------------------- into the hand
  for (const [what, speed, turn] of [['standing still', 0, 0], ['walking on', 1.6, 0], ['turning round', 0, 1.2]] as const) {
    let feet = { x: 0, y: 0, z: 0 }, yaw = 0, fastest = 0, arrived = 0, high = 0, leap = 0;
    stand(feet, yaw, -0.1);
    const from = { x: 0.2, y: EYE + 0.1, z: -2.2 }, last = { ...from };
    seeds.carry(BELL, false, from);
    for (let t = DT; t < 2; t += DT) {
      feet = { ...feet, z: feet.z - speed * DT }; yaw += turn * DT;
      stand(feet, yaw, -0.1);
      seeds.update(DT, 0, air, camera);
      const h = seeds.held, m = camera.matrixWorld.elements, own = [0, 1, 2].map((i) => (h.x - m[12]) * m[i * 4] + (h.y - m[13]) * m[i * 4 + 1] + (h.z - m[14]) * m[i * 4 + 2]), d = Math.hypot(h.x - last.x, h.y - last.y, h.z - last.z);
      leap = Math.max(leap, d); fastest = Math.max(fastest, d / DT); high = Math.max(high, h.y);
      if (!arrived && Math.hypot(own[0] - 0.3, own[1] + 0.2, own[2] + 0.66) < 0.12) arrived = t;
      Object.assign(last, { x: h.x, y: h.y, z: h.z });
    }
    check(arrived > 0.5 && arrived < 1.2 && fastest < 5.5, `caught while ${what}: it floats into the hand in ${arrived.toFixed(2)} s, at ${fastest.toFixed(1)} m/s at most`);
    if (!speed && !turn) check(high > from.y + 0.02, `and swings up a little on the way (${((high - from.y) * 100).toFixed(0)} cm)`);
  }
  touching.empty();
}
{
  // ---------------------------------------------------------- all over the land
  const all: Throw[] = [], level0: Throw[] = [], starts: Place[] = [], areas = [[0, 0, 60], [0, -140, 60], [125, 0, 60]];
  while (starts.length < 330) { const [ax, az, r] = areas[starts.length % 3], x = ax + (rnd() - 0.5) * 2 * r, z = az + (rnd() - 0.5) * 2 * r, y = land.height(x, z); if (land.fertility(x, z) > 0.3 && slope({ x, y, z }, 0.5) < 0.4 && y > level(x, z) && !trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1.2) && Math.abs((physics.groundHeight(x, z, y + 2) ?? 99) - y) < 0.2) starts.push({ x, y, z }); }
  for (const at of starts) {
    const yaw = rnd() * 6.283, down = toss(at, yaw, -(12 + rnd() * 16) * RAD), flat = toss(at, yaw + 1, rnd() * 35 * RAD);
    if (down) all.push(down);
    if (flat) level0.push(flat);
  }
  const both = [...all, ...level0], middle = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1], count = (list: Throw[], f: (t: Throw) => boolean) => list.filter(f).length, share = (n: number, of: number) => `${((n / of) * 100).toFixed(0)} %`;
  // Beyond the rim of the land there is nothing but the deep canyon.
  const over = both.filter((t) => t.what === 'thrown' && physics.groundHeight(t.to.x, t.to.z, 80, true) === null), here = both.filter((t) => !over.includes(t));
  const down = count(here, (t) => t.what === 'planted' || t.what === 'lies'), rooted = count(all, (t) => t.what === 'planted'), near = all.filter((t) => t.aim >= 0), reasons = new Map<string, number>();
  for (const t of both) if (t.what === 'lies') reasons.set(t.why!, (reasons.get(t.why!) ?? 0) + 1);
  check(both.length > 400 && down === here.length && over.length < both.length * 0.02, `${both.length} seeds thrown: all of them come down, but for ${over.length} over the rim into the canyon`);
  check(count(near, (t) => t.aim < 0.9) > near.length * 0.9, `${share(count(near, (t) => t.aim < 0.9), near.length)} of ${near.length} come down where one looks (${middle(near.map((t) => t.aim)).toFixed(2)} m beside it)`);
  check(rooted > all.length * 0.6, `thrown at green country, ${share(rooted, all.length)} take root; of all, ${[...reasons].map(([k, n]) => `${n} ${k}`).join(', ')}`);
  const flown = (t: Throw) => Math.hypot(t.to.x - t.from.x, t.to.z - t.from.z);
  const flat = level0.filter((t) => !over.includes(t));
  check(flat.every((t) => (flown(t) < F.reach + 3 || t.from.y - t.to.y > 3) && t.seconds < 10), `thrown level or upwards they come down too, ${middle(level0.map(flown)).toFixed(1)} m away after ${middle(level0.map((t) => t.seconds)).toFixed(1)} s, ${Math.max(...flat.map((t) => t.seconds)).toFixed(1)} s at most`);
  check(both.every((t) => t.leap < (F.fastest + 8) * DT), `they never jump (${Math.max(...both.map((t) => t.leap / DT)).toFixed(1)} m/s at most)`);
  check(here.every((t) => { const under = physics.hit(t.to, { x: 0, y: -1, z: 0 }, 5); return t.why === 'water' || (under !== null && under.distance < 0.16); }), 'and lie on the ground, neither in it nor above it');
  let through = 0;
  for (const t of both) for (const p of t.path) if (trees.some((q) => q.r < 2 && Math.hypot(q.x - p.x, q.z - p.z) < q.r * 0.6 && p.y < land.height(q.x, q.z) + 2)) { through++; break; }
  check(through === 0, `none flies through a trunk (${through})`);
}
{
  // ---------------------------------------------------------- against a trunk
  let foot = 0, tries = 0;
  for (const t of trees.filter((q) => q.r < 1.2).slice(0, 60)) {
    const y = land.height(t.x, t.z), a = rnd() * 6.283, feet = { x: t.x + Math.sin(a) * 5, y: 0, z: t.z + Math.cos(a) * 5 };
    feet.y = land.height(feet.x, feet.z);
    if (Math.abs(feet.y - y) > 0.8 || feet.y < level(feet.x, feet.z)) continue;
    const it = toss(feet, a, Math.atan2(y + 1.2 - feet.y - EYE, 5));
    if (!it) continue;
    tries++;
    if (Math.hypot(it.to.x - t.x, it.to.z - t.z) < t.r + 1.6 && it.to.y < y + 1) foot++;
  }
  check(tries > 12 && foot > tries * 0.8, `thrown against a trunk it slips down to the foot (${foot} of ${tries})`);
}
{
  // ---------------------------------------------------------- where nothing grows
  let bare: Throw | null = null;
  for (let i = 0; i < 4000 && bare?.why !== 'bare'; i++) { const x = (rnd() - 0.5) * 100, z = (rnd() - 0.5) * 100, y = land.height(x, z); if (land.fertility(x, z) < 0.05 && slope({ x, y, z }, 0.6) < 0.2 && y > level(x, z) + 0.2 && Math.abs((physics.groundHeight(x, z, y + 2) ?? 99) - y) < 0.1) bare = toss({ x, y, z }, rnd() * 6.283, -18 * RAD); }
  check(bare?.what === 'lies' && bare.why === 'bare', 'on bare ground it stays where it is');
  const { x, y, z } = bare!.to;
  for (let t = 0; t < F.lies - 6; t += DT) seeds.update(DT, 0, air, camera);
  const eye = { x, y: y + EYE, z: z + 1 }, l = Math.hypot(EYE, 1), found = seeds.near(eye, { x: 0, y: -EYE / l, z: -1 / l }, P.reach);
  check(found !== null && Math.hypot(found.x - x, found.y - y, found.z - z) < 1e-9 && found.kind === BELL, `the wind leaves it alone, and ${F.lies - 5} s later it can still be picked up`);
  for (let t = 0; t < 8; t += DT) seeds.update(DT, 0, air, camera);
  check(!seeds.near(eye, { x: 0, y: -EYE / l, z: -1 / l }, P.reach), 'later it is gone');

  let wet: Throw | null = null;
  for (let i = 0; i < 4000 && wet?.why !== 'water'; i++) { const px = -30 + rnd() * 40, pz = -30 + rnd() * 40, py = land.height(px, pz); if (py > level(px, pz) && slope({ x: px, y: py, z: pz }, 0.6) < 0.3) for (const a of [0, 1.57, 3.14, 4.71]) if (level(px - Math.sin(a) * 5, pz - Math.cos(a) * 5) > -90 && wet?.why !== 'water') wet = toss({ x: px, y: py, z: pz }, a, -17 * RAD); }
  check(wet?.why === 'water' && splashes > 0 && Math.abs(wet.to.y - F.radius - level(wet.to.x, wet.to.z)) < 0.02, 'on water it floats');
}
{
  // ---------------------------------------------------------- under water
  touching.empty();
  stand({ x: 4, y: 0, z: 24 }, 0, 0.2);
  touching.carry(BELL);
  world.submerged = camera.position.y + 40;
  for (let i = 0; i < 60; i++) tick();
  news.length = 0;
  touching.press();
  check(news.length === 1 && news[0].what === 'kept' && touching.carried === BELL && !inAir().length, 'under water it stays in the hand');
  world.submerged = null;
}
{
  // ---------------------------------------------------------- from the garden in the sky
  let falls = 0, longest = 0, tries = 0;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283, r = gardenPlan.radius - 3, x = gardenPlan.x + Math.sin(a) * r, z = gardenPlan.z + Math.cos(a) * r, y = garden.height(x, z), it = toss({ x, y, z }, a + Math.PI, 0.1);
    if (!it) continue;
    tries++;
    if ((it.what === 'planted' || it.what === 'lies') && it.to.y < y - 6) falls++;
    longest = Math.max(longest, it.seconds);
  }
  check(tries > 8 && falls >= tries / 2, `thrown over the edge of the garden, ${falls} of ${tries} fall down to the land, for ${longest.toFixed(1)} s at most`);
}
{
  // ---------------------------------------------------------- into the moss of the young grazer
  const young = world.wildlife.young = new Herd(land, new Paths(land, []), new Paths(land, [], EVERYWHERE)).young!, most = CONFIG.wildlife.grazers.young.flowers.most, touchIt = () => { for (let i = 0; i < 60; i++) tick(); news.length = 0; touching.press(); };
  touching.empty();
  stand({ x: 4, y: land.height(4, 24), z: 24 }, 0, -0.3);
  animal = { who: { touched: () => true, young: true }, distance: 1.2 };
  touching.carry(BELL);
  touchIt();
  check(!touching.adorns && touching.carried === BELL && young.worn.length === 0 && !news.length, 'a seed stays in the hand that touches a young grazer that is no friend yet');
  young.trust = 0.9;
  touchIt();
  check(touching.carried === null && young.worn.length === 1 && young.worn[0].kind === BELL && /^#[0-9a-f]{6}$/.test(young.worn[0].colour) && news[0]?.what === 'worn', 'a friend carries it in its moss');
  touching.carry(BELL, undefined, { own: 0.3, hue: 0.2, gift: true });
  touchIt();
  check(!touching.adorns && touching.carried === BELL && young.worn.length === 1, 'the seed of a friend is not given away by accident');
  touching.empty();
  while (young.worn.length < most) young.wear(BELL, '#ffffff');
  touching.carry(BELL);
  touchIt();
  check(touching.carried === BELL && young.worn.length === most && news[0]?.what === 'full', 'if there is no more room, it stays in the hand');
  animal = { who: { touched: () => true }, distance: 1.2 };
  touchIt();
  check(!touching.adorns && touching.carried === BELL, 'other animals get no seeds');
  animal = null;
  world.lamps.hand.restore(true, true, '#5fe0ff');
  const place = { x: -2, y: land.height(-2, 26), z: 26 }, thrown = [0, 1, 2, 3, 4, 5].map((i) => toss(place, i, -0.25)).filter((t) => t !== null);
  check(thrown.length > 2 && thrown.every((t) => t.leap < (F.fastest + 8) * DT) && world.lamps.hand.out && world.lamps.hand.goal.getHexString() === '5fe0ff', `a seed can be thrown with a lamp flower in the other hand (${thrown.length} times)`);
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
