// The lamp flowers of those who lived here before, without a browser: node tools/test-lamps.ts
import { Color, Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { ON_FOOT, Paths } from '../src/wildlife/paths.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { carvedSpots } from '../src/world/carvedStones.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import { alike, asLight, type Grip } from '../src/world/handLamp.ts';
import { addLamp, Skin, tipOf } from '../src/world/lampShape.ts';
import { isLamp, LAMPS, upright } from '../src/world/lamps.ts';
import { onRim, rimHeight } from '../src/world/rimPlan.ts';
import { roaming, watercourse } from '../src/world/terrainShape.ts';
import { freshLamps, garden, land, physics, plan, rocks } from './testWorld.ts';

const L = CONFIG.lamps, H = L.hand, DT = 1 / 60, height = (x: number, z: number) => land.height(x, z);
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const guest = (x: number, z: number, level: Visitor['level'] = 'land'): Visitor => ({ x, y: height(x, z), z, level }) as Visitor;

{ // The flower
  for (const leaves of [undefined, 'old', 'ledge', 'hand'] as const) {
    const skin = new Skin(), form = { x: 3, y: 1, z: -2, high: 1.4, lean: 1.1, bow: L.bow, bell: L.bell, thick: L.thick };
    addLamp(skin, form, 0, { leaves });
    const n = skin.position.length / 3, tip = tipOf(form), bell = Array.from({ length: n }, (_, i) => i).filter((i) => skin.sign[i * 4 + 1] === 1), far = Math.max(...bell.map((i) => Math.hypot(skin.position[i * 3] - tip.x, skin.position[i * 3 + 2] - tip.z)));
    check([...skin.position, ...skin.normal].every(Number.isFinite) && skin.index.every((i) => i < n) && skin.normal.length === n * 3 && skin.sign.length === n * 4, `${leaves ?? 'no'} leaves: the flower is whole, ${skin.index.length / 3} triangles`);
    check(far > 0.2 * L.bell && far < 0.3 * L.bell && bell.every((i) => skin.position[i * 3 + 1] <= tip.y && skin.position[i * 3 + 1] > tip.y - 0.44 * L.bell), `${leaves ?? 'no'} leaves: its petals hang around the tip of its stalk, ${(far * 200).toFixed(0)} cm across`);
  }
}
{ // Where the old ones stand
  const { old } = freshLamps(), paths = new Paths(land, [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, height), ...upright(height)], ON_FOOT), water = watercourse(), R = CONFIG.rim, ledge: { x: number; y: number; z: number }[] = [];
  for (let x = -7; x <= 7; x++) for (let z = -6.5; z <= 0; z += 0.8) { const p = { x: R.x + x, y: rimHeight(R.x + x, R.z + z), z: R.z + z }; if (onRim(p)) ledge.push({ ...p, y: p.y + CONFIG.player.eyeHeight }); }
  check(old.length === 9 && LAMPS.every(isLamp) && !isLamp('nobody') && !isLamp(3), 'nine of them, each with a name');
  for (const l of old) {
    const near = Array.from({ length: 16 }, (_, i) => ({ x: l.x + Math.sin((i / 16) * 6.283) * 1.7, z: l.z + Math.cos((i / 16) * 6.283) * 1.7 })).filter((p) => paths.free(p.x, p.z) && Math.abs(height(p.x, p.z) - l.y) < 0.9).sort((a, b) => Math.hypot(a.x - l.heart.x, a.z - l.heart.z) - Math.hypot(b.x - l.heart.x, b.z - l.heart.z)), pool = water.surface(l.x, l.z);
    check(Math.abs(l.y - height(l.x, l.z)) < 0.01 && roaming(l.x, l.z) > 1.5 && (!pool || pool.y < l.y) && near.length >= 3, `${l.name}: stands on dry ground, and one can walk up to it from ${near.length} of 16 sides`);
    // Someone who stands there finds it with their hand, at the stalk and at the flower.
    const from = near[0], e = { x: from.x, y: height(from.x, from.z) + CONFIG.player.eyeHeight, z: from.z }, look = (at: { x: number; y: number; z: number }) => { const d = Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z); return { x: (at.x - e.x) / d, y: (at.y - e.y) / d, z: (at.z - e.z) / d }; }, lamps = freshLamps();
    check(lamps.find(e, look(l.heart), 80)?.lamp.name === l.name && lamps.find(e, look(l.stem[6]), 80)?.lamp.name === l.name && !lamps.find(e, look({ x: 2 * e.x - l.x, y: e.y, z: 2 * e.z - l.z }), 80), `${l.name}: a hand finds it, and only when one looks at it`);
    const places = ledge.filter((eye) => { const d = Math.hypot(l.heart.x - eye.x, l.heart.y - eye.y, l.heart.z - eye.z); return physics.distance(eye, { x: (l.heart.x - eye.x) / d, y: (l.heart.y - eye.y) / d, z: (l.heart.z - eye.z) / d }, d - 3) === null; }).length / ledge.length; // its own stalk does not hide it
    check(places > 0.25, `${l.name}: seen from ${(places * 100).toFixed(0)} % of the ledge, with nothing solid between`);
  }
  const apart = Math.min(...old.flatMap((a) => old.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
  check(apart > 2 * L.hears, `no voice wakes two of them at once (${apart.toFixed(0)} m apart at least)`);
}
{ // Waking
  const lamps = freshLamps(), l = lamps.of('start'), woke: string[] = [], answers: string[] = [], runs: [string, number][] = [];
  let now = 0;
  lamps.onWake = (q) => woke.push(q.name);
  lamps.onAnswer = (q) => answers.push(q.name);
  lamps.onRun = (q, i) => { runs.push([q.name, now]); if (i !== runs.length - 1) failed++; };
  const live = (seconds: number) => { for (let t = 0; t < seconds; t += DT) { now += DT; lamps.update(DT); } };
  lamps.hear(guest(l.x + L.hears + 0.5, l.z));
  lamps.hear(guest(l.x + 1, l.z, 'aloft'));
  live(2);
  check(!woke.length && lamps.burning === 0 && lamps.open(l) === 0 && lamps.shine(l, 1, 0) === 0, 'asleep they are closed and dark, and a voice from too far away does not wake them');
  lamps.hear(guest(l.x + 3, l.z));
  live(L.wakes * 0.4);
  const half = lamps.open(l);
  live(L.wakes);
  check(woke.join() === 'start' && half > 0.05 && half < 0.8 && lamps.open(l) === 1, `a voice close by does: it opens slowly (${half.toFixed(2)} after ${(L.wakes * 0.4).toFixed(1)} s), and then it is open`);
  check(lamps.shine(l, 1, 0) > 0.85 && lamps.shine(l, 0, 0) < 0.1, `it glows at night (${lamps.shine(l, 1, 0).toFixed(2)}), and hardly by day (${lamps.shine(l, 0, 0).toFixed(2)})`);
  lamps.hear(guest(l.x + 3, l.z));
  let most = 0, last = lamps.shine(l, 1, now);
  for (let t = 0; t < 8; t += DT) { now += DT; lamps.update(DT); const v = lamps.shine(l, 1, now); most = Math.max(most, Math.abs(v - last) / DT); last = v; }
  check(woke.length === 1 && answers.join() === 'start' && lamps.burning === 1, 'one that is awake answers, and does not wake twice');
  check(most < 1.6 || L.flares < 1, `its light changes slowly (${most.toFixed(2)} of its brightness per second at most, after the first moment)`);
  for (const q of lamps.old) lamps.hear(guest(q.x + 1, q.z));
  live(60);
  const times = runs.map((r) => r[1]);
  check(lamps.whole && runs.length === 9 && new Set(runs.map((r) => r[0])).size === 9 && runs[0][0] === 'start' && times.every((t, i) => i === 0 || t > times[i - 1]) && times[8] - times[0] < 40, `once all of them are awake, light runs from one to the next, in ${(times[8] - times[0]).toFixed(0)} s: ${runs.map((r) => r[0]).join(', ')}`);
}
{ // Touching
  const lamps = freshLamps(), l = lamps.of('pool'), { hand } = lamps, amber = new Color(L.colour), blue = new Color('#5fe0ff');
  check(lamps.touch(l) === 'cold' && !l.lit, 'an empty hand does not wake one');
  hand.restore(true, true, '#5fe0ff');
  check(lamps.touch(l) === 'lights' && l.lit && alike(l.goal, blue), 'one\'s own light does, and it opens in that colour');
  check(lamps.touch(l) === 'answers' && alike(hand.goal, blue), 'two with the same colour have nothing to trade');
  hand.dip(amber);
  check(lamps.touch(l) === 'trades' && alike(l.goal, amber) && alike(hand.goal, blue), 'two colours change places');
  hand.out = false;
  check(lamps.touch(l) === 'answers' && alike(l.goal, amber), 'with the flower put away it only answers');
  check(!hand.dip(hand.goal.clone()) && hand.dip(new Color('#ff8ad0')), 'the same colour again is nothing new');
  const deep = asLight(new Color(0.002, 0.01, 0.001)), pale = asLight(new Color(3, 3, 3));
  check(Math.max(deep.r, deep.g, deep.b) > 0.99 && Math.min(deep.r, deep.g, deep.b) >= L.white && Math.max(pale.r, pale.g, pale.b) < 1.01, 'every colour that it takes is bright enough to see by, and none is too deep');
}
{ // What lasts
  const lamps = freshLamps(), { hand } = lamps;
  hand.restore(true, true, '#6cffcf');
  lamps.touch(lamps.of('bay'));
  lamps.hear(guest(lamps.of('left').x, lamps.of('left').z));
  const kept = JSON.parse(JSON.stringify(lamps.all)), again = freshLamps();
  again.restore(kept);
  check(JSON.stringify(again.all) === JSON.stringify(lamps.all) && again.burning === 2 && again.open(again.of('bay')) === 1 && again.hand.raised === 1, 'everything is as it was on the next visit');
  for (const wrong of [null, { own: true, out: true, colour: 'red; }', lit: 'all' }, { own: false, out: true, colour: 7, lit: { start: '<b>', nobody: '#ffffff', far: 3 } }, { own: false, out: false, colour: null, lit: null }]) {
    again.restore(wrong as never);
    if (again.burning !== 0 || !alike(again.hand.goal, new Color(L.colour)) || (again.hand.out && !again.hand.own)) check(false, `damaged data does no harm: ${JSON.stringify(wrong)}`);
  }
  check(again.burning === 0 && !again.hand.own && !again.hand.out, 'damaged data does no harm, and nothing can be out that nobody has');
}
{ // The one that waits
  const { hand } = freshLamps(), stone = carvedSpots(height).find((s) => s.name === 'farewell')!, foot = new Vector3(0, H.sunk, 0).applyMatrix4(hand.matrix), ground = physics.groundHeight(foot.x, foot.z, CONFIG.rim.level + 2) ?? -99;
  const front = { x: stone.x + Math.sin(stone.yaw + 0.5) * 2.6, z: stone.z + Math.cos(stone.yaw + 0.5) * 2.6 }, eye = { x: front.x, y: height(front.x, front.z) + CONFIG.player.eyeHeight, z: front.z }, d = hand.heart.distanceTo(new Vector3(eye.x, eye.y, eye.z));
  check(onRim({ ...foot }) && Math.abs(foot.y - ground) < 0.12 && Math.hypot(foot.x - stone.x, foot.z - stone.z) < 2.2, `it leans beside the last stone, on the ledge (${((foot.y - ground) * 100).toFixed(0)} cm from its ground)`);
  check(hand.find(eye, { x: (hand.heart.x - eye.x) / d, y: (hand.heart.y - eye.y) / d, z: (hand.heart.z - eye.z) / d }) !== null || d > L.reach, `someone in front of the stone can take it (${d.toFixed(1)} m)`);
  for (let i = 0; i < 300; i++) hand.burn(DT);
  const asleep = hand.shine(1), closed = hand.open;
  hand.ready = true;
  for (let i = 0; i < 600; i++) hand.burn(DT);
  check(asleep === 0 && closed === 0 && hand.shine(1) > 0.35 && hand.open > 0.95, `it opens and glows only once the whole story is known (${hand.shine(1).toFixed(2)})`);
  hand.take();
  check(hand.own && hand.out && hand.find(eye, { x: 0, y: 0, z: 1 }) === null, 'and then it is gone from there');
}
{ // In the hand
  const wide = Math.tan((CONFIG.camera.fov * Math.PI) / 360) * (16 / 9), grip = (o: Partial<Grip> = {}): Grip => ({ eye: { x: 0, y: 30, z: 0 }, yaw: 0, pitch: 0, speed: 0, solid: 40, calm: false, wide, ...o }), make = () => { const { hand } = freshLamps(); hand.restore(true, true, null); return hand; };
  /** Where its flower is in the view: from -1 to 1 across it, and metres ahead. */
  const seen = (hand: ReturnType<typeof make>, g: Grip) => { const v = hand.heart.clone().sub(new Vector3(g.eye.x, g.eye.y, g.eye.z)).applyAxisAngle(new Vector3(0, 1, 0), -g.yaw).applyAxisAngle(new Vector3(1, 0, 0), -g.pitch); return { x: v.x / -v.z / g.wide, ahead: -v.z }; };
  const rest = (o: Partial<Grip>) => { const hand = make(), g = grip(o); for (let i = 0; i < 90; i++) hand.hold(DT, g); return { ...seen(hand, g), hand }; };
  const plain = rest({}), narrow = rest({ wide: wide * 0.32 }), up = rest({ pitch: 0.8 }), down = rest({ pitch: -1 }), turned = rest({ yaw: 2.2 });
  check([plain, narrow, up, down, turned].every((s) => s.x > 0.2 && s.x < 0.85 && s.ahead > 0.3), `its flower stays in view, on the right side: ${[plain, narrow, up, down, turned].map((s) => s.x.toFixed(2)).join(', ')} for looking ahead, on a narrow screen, up, down and around`);
  check(rest({ solid: 0.5 }).ahead < 0.6, 'close to a wall it is drawn in');
  const swings = (calm: boolean) => { const hand = make(); let most = 0; for (let i = 0; i < 600; i++) { hand.hold(DT, grip({ calm, yaw: i < 200 ? i * 0.02 : 4, speed: i < 400 ? 1.6 : 0, eye: { x: 0, y: 30, z: -Math.min(400, i) * 0.027 } })); if (i > 5) most = Math.max(most, Math.hypot(hand.sway.x, hand.sway.z)); } return { most, end: Math.hypot(hand.sway.x, hand.sway.z) }; };
  const free = swings(false), calm = swings(true);
  check(free.most > 0.03 && free.most <= H.swing.most * 1.5 && free.end < 0.03 && calm.most === 0, `it swings while one walks (${free.most.toFixed(2)}), comes to rest (${free.end.toFixed(3)}), and hangs still with reduced motion`);
  const hand = make(), g = grip();
  hand.hold(DT, g);
  hand.out = false;
  let steps = 0;
  while (hand.raised > 0 && steps < 600) { hand.hold(DT, g); steps++; }
  check(Math.abs(steps * DT - H.seconds) < 0.05 && !hand.seen, `it is put away in ${(steps * DT).toFixed(2)} s, and then there is nothing to see of it`);
  hand.out = true;
  for (let i = 0; i < 90; i++) hand.hold(DT, g);
  hand.stand({ x: 5, y: 12, z: 6 }, 0, H.beside);
  const foot = new Vector3(0, H.sunk, 0).applyMatrix4(hand.matrix);
  check(foot.distanceTo(new Vector3(5 + H.beside, 12, 6)) < 0.01 && hand.heart.y > 12.5, 'for a picture it stands in the ground, beside whoever takes it');
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
