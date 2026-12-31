// Headless checks of the wandering leaf and the ripple lilies: node tools/test-boat.ts
//  1. The map of the lake agrees with the collision world, and the leaf gets to everything it should.
//  2. It sails where somebody looks, at every frame rate, and never through a shore, a rock or a trunk, whatever they do.
//  3. By itself it finds every group of lilies and goes around the lake, and it gets on when somebody hums.
//  4. A hum calls it from anywhere. It never appears where somebody could see that.
//  5. Lilies open one after the other, a whole group at once stays awake, and all of that can be kept.
//  6. With the real player: stepping on, sitting, and stepping ashore, with eyes that move smoothly.
import { CONFIG } from '../src/config.ts';
import type { Input } from '../src/player/input.ts';
import { archAt } from '../src/world/archPlan.ts';
import { mouthDepth } from '../src/world/deepShape.ts';
import { Lake } from '../src/world/lake.ts';
import { LeafBoat, type Helm } from '../src/world/leafBoat.ts';
import { RippleLilies } from '../src/world/rippleLilies.ts';
import { land, physics, plan, trees } from './testWorld.ts';
import { PerspectiveCamera } from 'three/webgpu';

Object.assign(globalThis, { localStorage: { getItem: () => null, setItem: () => {} }, matchMedia: () => ({ matches: false }) });
const { Player } = await import('../src/player/player.ts'), { Boating } = await import('../src/player/boating.ts'), { settings } = await import('../src/core/settings.ts');

const B = CONFIG.boat, WATER = CONFIG.world.fen.water, deg = 180 / Math.PI;
const [part, parts] = (process.argv[process.argv.indexOf('--part') + 1]?.match(/^\d+\/\d+$/)?.[0] ?? '1/1').split('/').map(Number);
let failures = 0, turn = 0;
const mine = () => turn++ % parts === part - 1;
const report = (ok: boolean, text: string) => { if (!ok) failures++; console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); };
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const began = performance.now(), lake = new Lake(land, physics), took = performance.now() - began;
const helm = (o: Partial<Helm> = {}): Helm => ({ y: 0, yaw: 0, still: false, speed: 1, ...o });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** What touches the leaf: the ground, a rock or a trunk where its hull is. `slack`: metres that a rim may lie on a shore. */
const touches = (boat: LeafBoat, slack = 0.3): string | null => {
  for (const [ahead, r] of B.hull) for (let k = 0; k < 8; k++) {
    const p = boat.at(ahead), a = (k / 8) * Math.PI * 2, x = p.x + Math.cos(a) * (r - slack), z = p.z + Math.sin(a) * (r - slack);
    if (land.height(x, z) > WATER + 0.02) return `land at ${x.toFixed(1)} ${z.toFixed(1)}`;
    if (physics.distance({ x, y: WATER + 1.5, z }, { x: 0, y: -1, z: 0 }, 1.5) !== null) return `something solid at ${x.toFixed(1)} ${z.toFixed(1)}`;
  }
  return null;
};

if (mine()) {
  report(took < 900, `the map of the lake is read in ${took.toFixed(0)} ms`);
  let wrong = 0, count = 0, area = 0;
  const rnd = random(5), { x: [x0, x1], z: [z0, z1] } = B.lake;
  for (let x = x0 + 0.5; x < x1; x++) for (let z = z0 + 0.5; z < z1; z++) if (lake.reaches(x, z)) area++;
  for (let i = 0; i < 60000; i++) {
    const x = x0 + 2 + rnd() * (x1 - x0 - 4), z = z0 + 2 + rnd() * (z1 - z0 - 4), room = lake.clearance(x, z);
    if (room < 1) continue;
    count++;
    // Within the room that it promises, there is water and nothing else.
    for (let k = 0; k < 6; k++) {
      const a = rnd() * 6.283, r = Math.max(0, room - 0.4) * Math.sqrt(rnd()), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (land.height(px, pz) > WATER - 0.08 || physics.distance({ x: px, y: WATER + 1.5, z: pz }, { x: 0, y: -1, z: 0 }, 1.5) !== null) { wrong++; break; }
    }
  }
  report(wrong < count * 0.004, `${count} places have the room that the map says (${wrong} don't)`);
  report(area > 9000, `the leaf gets to ${area} m² of the lake`);
  const far = (x: number, z: number) => lake.home.far(x, z), below = Array.from({ length: 21 }, (_, i) => archAt(0.2 + i * 0.03)).filter((a) => lake.reaches(a.x, a.z) && lake.clearance(a.x, a.z) > 1.4);
  report(below.length > 3, `it passes below the great arch, ${Math.min(...below.map((a) => far(a.x, a.z))).toFixed(0)} m from where it lies`);
  for (const [name, x, z] of [['east', 57, -120], ['north', 33, -160], ['west', -70, -120], ['south-west', -81, -198], ['heath', 120, -125]] as const) report(far(x, z) < 400, `it gets to the ${name} of the lake (${far(x, z).toFixed(0)} m)`);
  const wells = CONFIG.world.deep.mouths.filter((m) => lake.nearest(m.x, m.z, m.r));
  report(wells.length >= 2, `it floats over ${wells.length} of the ${CONFIG.world.deep.mouths.length} wells`);
  const boat = new LeafBoat(lake);
  report(!touches(boat, 0.1), `where it lies at first, there is nothing in its way (${touches(boat, 0.1) ?? `${lake.clearance(boat.x, boat.z).toFixed(1)} m of room`})`);
  const s = lake.shore(boat.x, boat.z, -Math.PI / 2);
  report(!!s?.dry, `from the ramp of the terraces one gets there with dry feet (${s && Math.hypot(s.x - boat.x, s.z - boat.z).toFixed(1)} m)`);
}

if (mine()) {
  // The same trip at three frame rates.
  const ends = [30, 60, 144].map((fps) => {
    const boat = new LeafBoat(lake);
    boat.board();
    for (let i = 0; i < 26 * fps; i++) boat.update(1 / fps, helm({ y: 0.6, yaw: 1.25 }), null);
    return boat;
  });
  report(Math.hypot(ends[0].x - ends[2].x, ends[0].z - ends[2].z) < 0.6, `26 s of sailing end at the same place with 30, 60 and 144 frames per second (${ends.map((b) => `${b.x.toFixed(1)} ${b.z.toFixed(1)}`).join(', ')})`);
  const boat = new LeafBoat(lake);
  boat.board();
  const pace = (seconds: number, h: Partial<Helm>, voice = false) => { boat.voice = voice; for (let i = 0; i < seconds * 60; i++) boat.update(1 / 60, helm({ yaw: boat.yaw, ...h }), null); return boat.pace; };
  Object.assign(boat, { x: 10, z: -84, yaw: 1.35 });
  const drifts = pace(6, {}), quick = pace(6, { y: 1 }), hums = pace(5, {}, true), back = pace(9, { y: -1 });
  report(Math.abs(drifts - B.speed.drifts) < 0.1 && quick > 1.4 && hums > drifts + 0.3 && back < -0.2, `it drifts at ${drifts.toFixed(2)} m/s, ${quick.toFixed(2)} for those in a hurry, ${hums.toFixed(2)} with a hum, and ${back.toFixed(2)} backwards`);
  // It turns to where they look, but not if they only look around or back.
  const turned = (off: number, pace = B.speed.drifts) => { Object.assign(boat, { x: -30, z: -84, yaw: 0, pace, spin: 0 }); for (let i = 0; i < 120; i++) boat.update(1 / 60, helm({ yaw: off }), null); return boat.yaw * deg; };
  report(turned(0.1) === 0 && Math.abs(turned(2.6)) < 1 && turned(1) > 12 && turned(-1) < -12, `two seconds after a look: ${[0.1, 2.6, 1, -1].map((a) => `${(a * deg).toFixed(0)}° turns it by ${turned(a).toFixed(0)}°`).join(', ')}`);
  report(turned(2.6, 0) > 25, `but from a standstill also when they look back (${turned(2.6, 0).toFixed(0)}°)`);
  const nose = new LeafBoat(lake);
  Object.assign(nose, { yaw: -Math.PI / 2 });
  nose.board();
  for (let i = 0; i < 60 * 22; i++) nose.update(1 / 60, helm({ y: 1, yaw: Math.PI / 2 }), null);
  report(nose.x < B.home.x - 8, `with its tip at the shore it turns and leaves (${(B.home.x - nose.x).toFixed(0)} m in 22 s)`);
  // Whatever somebody does, it stays on the water.
  let bad: string | null = null, jumps = 0, most = 0, stops = 0, way = 0, spin = 0;
  const rnd = random(11), seen = new Set<string>();
  for (let trip = 0; trip < 14; trip++) {
    const b = new LeafBoat(lake), start = lake.nearest(-90 + rnd() * 210, -200 + rnd() * 120, 40);
    if (!start) continue;
    Object.assign(b, start, { yaw: rnd() * 6.283 });
    b.board();
    b.onShore = () => stops++;
    let yaw = b.yaw, y = 1, left = 0;
    for (let i = 0; i < 45 * 150; i++) {
      if ((left -= 1 / 45) < 0) { left = 2 + rnd() * 9; yaw = b.yaw + (rnd() - 0.5) * 3.4; y = rnd() < 0.16 ? -1 : rnd() < 0.75 ? 1 : 0; b.voice = rnd() < 0.4; }
      const { x, z, yaw: was } = b;
      b.update(1 / 45, helm({ y, yaw, speed: 1.6 }), null);
      const step = Math.hypot(b.x - x, b.z - z);
      way += step;
      most = Math.max(most, step * 45);
      spin = Math.max(spin, Math.abs(wrap(b.yaw - was)) * 45);
      if (step > 0.13) jumps++;
      if (i % 9 === 0) { bad ??= touches(b); seen.add(`${Math.round(b.x / 4)} ${Math.round(b.z / 4)}`); }
    }
  }
  report(!bad, `${way.toFixed(0)} m of careless sailing over ${seen.size * 16} m², ${stops} times to a shore and never into it${bad ? `: ${bad}` : ''}`);
  report(jumps === 0 && most < 5.2 && spin < 2.2, `it never jumps (at most ${most.toFixed(1)} m/s and ${(spin * deg).toFixed(0)}° per second beside a shore)`);
  // Something large wades through the ford. The leaf goes around it.
  const c = new LeafBoat(lake), beast = { x: -2, z: -84, r: 1.4 };
  Object.assign(c, { x: 5, z: -84.4, yaw: Math.PI / 2 });
  c.others = () => [beast];
  c.board();
  let near = 9;
  for (let i = 0; i < 900; i++) { c.update(1 / 60, helm({ y: 1, yaw: Math.PI / 2 }), null); near = Math.min(near, Math.hypot(c.x - beast.x, c.z - beast.z)); }
  report(near > 1.9, `it does not run into an animal in the water (${near.toFixed(1)} m)`);
}

if (mine()) {
  const lilies = new RippleLilies((x, z) => lake.clearance(x, z)), boat = new LeafBoat(lake), order: string[] = [];
  let bad: string | null = null, time = 0, slow = 0;
  lilies.onFound = (g) => order.push(`${g.name} after ${(time / 60).toFixed(1)} min`);
  boat.wanted = () => lilies.asleep;
  boat.board();
  for (; time < 60 * 40 && !lilies.whole; time += 1 / 30) {
    boat.update(1 / 30, helm({ still: true, yaw: boat.yaw }), null);
    lilies.update(1 / 30, 0, boat);
    slow = Math.max(slow, Math.abs(boat.spin));
    if (Math.round(time * 30) % 15 === 0) bad ??= touches(boat);
  }
  report(lilies.whole && !bad, `somebody who only sits still sees every group of lilies: ${order.join(', ')}${bad ? `, but ${bad}` : ''}`);
  report(slow < B.alone.turn + 0.01, `and is turned by at most ${(slow * deg).toFixed(0)}° per second`);
  const places = new Set<number>();
  for (let t = 0; t < 60 * 55; t += 1 / 30) {
    boat.update(1 / 30, helm({ still: true, yaw: boat.yaw }), null);
    B.tour.forEach(([x, z], i) => { if (Math.hypot(boat.x - x, boat.z - z) < 4) places.add(i); });
    if (Math.round(t * 30) % 30 === 0) bad ??= touches(boat);
  }
  report(places.size === B.tour.length && !bad, `after that it goes around the lake (${places.size} of ${B.tour.length} places)`);
}

if (mine()) {
  // Somebody stands at a shore and hums. They look at the water.
  const rnd = random(3), waits: number[] = [];
  let none = 0, popped = 0, unreached = 0, bad: string | null = null, count = 0;
  for (let i = 0; count < 60 && i < 9000; i++) {
    const x = -100 + rnd() * 230, z = -205 + rnd() * 135, y = land.height(x, z);
    if (y < WATER + 0.05 || y > WATER + 1.2 || !lake.nearest(x, z, 5)) continue;
    count++;
    const boat = new LeafBoat(lake), to = lake.nearest(x, z, B.call.hears)!, yaw = Math.atan2(x - to.x, z - to.z);
    boat.seen = (px, pz) => { const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz); return d < 75 && (d < 4 || (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d > Math.cos(0.95)); };
    const start = { x: boat.x, z: boat.z, seen: boat.seen(boat.x, boat.z) }, said = boat.call({ x, z });
    if (said === 'none') { none++; continue; }
    if (Math.hypot(boat.x - start.x, boat.z - start.z) > 0.1 && (start.seen || boat.seen(boat.x, boat.z))) popped++;
    let t = 0;
    for (; t < 150 && boat.state === 'comes'; t += 1 / 30) { boat.update(1 / 30, null, { x, z }); if (Math.round(t * 30) % 10 === 0) bad ??= touches(boat); }
    waits.push(t);
    if (Math.hypot(boat.x - x, boat.z - z) > B.call.hears + 0.6 || boat.state !== 'rests') unreached++;
  }
  waits.sort((a, b) => a - b);
  report(none === 0 && unreached === 0 && !bad, `from ${count} shores it comes when somebody hums (${none} times it can't, ${unreached} times it doesn't arrive${bad ? `, ${bad}` : ''})`);
  report(popped === 0, 'nobody sees it appear out of nowhere');
  report(waits[Math.floor(waits.length * 0.5)] < 30, `it takes ${waits[Math.floor(waits.length * 0.5)].toFixed(0)} s to get there, and ${waits.at(-1)!.toFixed(0)} s at most`);
  const far = new LeafBoat(lake), away = { x: 40, z: 20 };
  report(far.call(away) === 'none', 'up on the terraces nobody can call it');
  // Left somewhere, it is back at its place when nobody is there to see it.
  Object.assign(far, { x: -60, z: -120, moored: false });
  far.seen = () => false;
  for (let t = 0; t < 40; t += 0.1) far.update(0.1, null, away);
  report(Math.hypot(far.x - B.home.x, far.z - B.home.z) < 0.5, 'nobody has to look for it: it goes back to where it was');
  const friend = new LeafBoat(lake), walker = { x: -9, z: -148 };
  friend.faithful = true; friend.moored = false; friend.seen = () => false;
  for (let t = 0; t < 90; t += 1 / 30) friend.update(1 / 30, null, walker);
  report(Math.hypot(friend.x - walker.x, friend.z - walker.z) < 12, `once it knows somebody, it comes by itself (${Math.hypot(friend.x - walker.x, friend.z - walker.z).toFixed(1)} m away)`);
}

if (mine()) {
  const lilies = new RippleLilies((x, z) => lake.clearance(x, z)), { groups } = lilies;
  for (const g of groups) {
    const deep = g.all.every((l) => WATER - land.height(l.x, l.z) > 0.12), apart = Math.min(...g.all.flatMap((a, i) => g.all.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z) - a.size - b.size))), way = lake.home.far(g.x, g.z), tree = Math.min(...trees.map((t) => Math.hypot(t.x - g.x, t.z - g.z) - t.r));
    report(g.all.length === B.lilies.groups[g.index].count && deep && apart > -0.02 && way < 400 && tree > 1, `${g.name}: ${g.all.length} lilies on the water, ${way.toFixed(0)} m by boat, none on top of another`);
  }
  const notes: number[] = [], found: string[] = [], again: string[] = [];
  lilies.onOpen = (_, step) => notes.push(step);
  lilies.onFound = (g) => found.push(g.name);
  lilies.onAgain = (g) => again.push(g.name);
  const run = (seconds: number, night = 0) => { for (let t = 0; t < seconds; t += 1 / 60) lilies.update(1 / 60, night, null); };
  const [g] = groups, one = g.all[0];
  lilies.wave(one, 0.1);
  run(5);
  report(notes.length === 1 && one.open > 0.9 && g.all[1].open < 0.1 && !found.length, 'a hand opens the one that it touches, and no other');
  run(B.lilies.stays + 12);
  report(one.open < 0.12, 'it closes again after a while');
  notes.length = 0;
  lilies.hum(g);
  run(6);
  report(notes.length === g.all.length && notes.every((n, i) => n === i) && found.join() === g.name, `a hum opens all ${g.all.length}, each with a higher note, and the group is found`);
  run(B.lilies.stays + 15, 1);
  report(g.all.every((l) => l.open > 0.75), 'from then on they are open at night');
  lilies.hum(g);
  run(6);
  report(found.length === 1 && again.length === 1, 'it is found only once, but they answer again');
  const kept = lilies.known, other = new RippleLilies((x, z) => lake.clearance(x, z));
  other.restore(JSON.parse(JSON.stringify(kept)));
  report(other.known.join() === kept.join() && !other.whole, 'what has been found can be kept');
  other.restore({ falls: true });
  other.restore([7, null, 'nothing', '__proto__']);
  report(other.known.length === 0, 'nonsense in what was kept does no harm');
  // The leaf pushes aside what floats in its way, and it comes back.
  const boat = { x: one.x + 0.2, z: one.z, yaw: 0.4, pace: 0.7 };
  for (let t = 0; t < 2; t += 1 / 60) other.update(1 / 60, 0, boat);
  const o = other.all[0], aside = Math.hypot(o.dx, o.dz);
  for (let t = 0; t < 14; t += 1 / 60) other.update(1 / 60, 0, null);
  report(aside > 0.5 && Math.hypot(o.dx, o.dz) < 0.02, `a lily makes way for the leaf (${aside.toFixed(1)} m) and comes back`);
}

for (const plain of [false, true]) if (mine()) {
  settings.values.reducedMotion = plain;
  const camera = new PerspectiveCamera(), player = new Player(physics, camera, () => WATER), boat = new LeafBoat(lake), boating = new Boating(player, boat), rnd = random(plain ? 21 : 9);
  const input = { x: 0, y: 0, yaw: 0, pitch: 0, lift: 0, brisk: false, sit: false } as unknown as Input, dt = 1 / 60, states: string[] = [];
  boating.onState = (s) => states.push(s);
  let fades = 0, quick = 0, level = 0;
  boating.onFade = () => fades++;
  const last = camera.position.clone(), frame = () => {
    const was = states.length;
    boat.update(dt, boating.state === 'aboard' ? { y: input.y, yaw: player.eyes.yaw, still: player.stillness.sitting, speed: 1 } : null, player.body.position);
    boating.update(dt);
    player.update(input, dt);
    if (boating.active && states.length === was) quick = Math.max(quick, camera.position.distanceTo(last) / dt);
    level = Math.max(level, Math.abs(camera.rotation.z));
    last.copy(camera.position);
  };
  const s = lake.shore(boat.x, boat.z, -Math.PI / 2)!;
  player.place(s.x, s.z, Math.atan2(s.x - boat.x, s.z - boat.z) * deg, -28);
  for (let i = 0; i < 30; i++) frame();
  const look = () => ({ x: -Math.sin(player.look.yaw) * Math.cos(player.look.pitch), y: Math.sin(player.look.pitch), z: -Math.cos(player.look.yaw) * Math.cos(player.look.pitch) }), name = plain ? 'with reduced motion' : 'with the real player';
  report(boating.offers(camera.position, look()), `${name}: the leaf is within reach from the shore`);
  player.face(player.look.yaw + 2.5, 0.2);
  report(!boating.offers(camera.position, look()), `${name}: but not for those who look somewhere else`);
  player.face(player.look.yaw - 2.5, -0.4);
  boating.board();
  for (let i = 0; i < 160; i++) frame();
  report(boating.state === 'aboard' && Math.abs(camera.position.y - WATER - B.seat.up) < 0.08, `${name}: they sit ${(camera.position.y - WATER).toFixed(2)} m above the water`);
  let trips = 0, stuck = 0, wet = 0;
  for (let t = 0; t < 5; t++) {
    let way = 0;
    // First away from the shore, then anywhere.
    const out = lake.away(boat.x, boat.z), open = Math.atan2(-out.x, -out.z);
    for (let k = 0; k < 9; k++) { player.face(k < 2 ? open : boat.yaw + (rnd() - 0.5) * 2, -0.15); input.y = rnd() < 0.7 ? 1 : 0; for (let i = 0; i < 240; i++) { frame(); way += Math.abs(boat.pace) * dt; } }
    input.y = 0;
    if (way > 8) trips++;
    // To the nearest shore, and off. Where only rock rises from the water, on to the next one.
    let off = false, other = 0;
    for (let i = 0; i < 60 * 400 && !off; i++) {
      const n = lake.away(boat.x, boat.z);
      if (i % 2600 === 1299) other = 1400;
      if (other-- <= 0) player.face(Math.atan2(n.x, n.z), -0.45); else if (other % 350 === 0) player.face(boat.yaw + (other === 1050 ? 2 : rnd() - 0.5), -0.45);
      frame();
      const solid = physics.distance(camera.position, look(), 80, player.body.collider) ?? 80, to = i % 6 ? null : boating.ashore(camera.position, look(), solid);
      if (to) off = boating.leave(to);
    }
    if (!off) { stuck++; continue; }
    for (let i = 0; i < 150; i++) frame();
    const p = player.body.position, ground = physics.groundHeight(p.x, p.z, p.y + 1, false, false) ?? -99;
    if (boating.active || Math.abs(p.y - ground) > 0.2 || WATER - p.y > B.lake.shore.wet + 0.05) wet++;
    if (!boating.board()) stuck++;
    for (let i = 0; i < 150; i++) frame();
  }
  report(trips === 5 && !stuck && !wet, `${name}: five trips, and each time they step ashore onto good ground (${trips} got anywhere, ${stuck} times not, ${wet} times badly)`);
  report(quick < 4.4 && level === 0, `${name}: the eyes never move faster than ${quick.toFixed(1)} m/s, and the view stays level`);
  report(plain ? fades > 5 : fades === 0, `${name}: ${plain ? 'the view fades instead of travelling' : 'the view never fades'} (${fades})`);
  // Still: the leaf finds its way, and the view goes along with it unless they asked for less motion.
  player.stillness.set(true);
  player.face(boat.yaw, 0);
  const { yaw } = player.look, at = { x: boat.x, z: boat.z };
  boat.wanted = () => [];
  for (let i = 0; i < 60 * 40; i++) frame();
  report(Math.hypot(boat.x - at.x, boat.z - at.z) > 6 && player.stillness.sitting && (plain ? player.look.yaw === yaw : Math.abs(wrap(player.look.yaw - boat.yaw)) < 0.25), `${name}: while they are still, it finds its own way (${Math.hypot(boat.x - at.x, boat.z - at.z).toFixed(0)} m)`);
  boating.abort();
  report(!player.seat && boat.state === 'rests', `${name}: it can end at any moment`);
  settings.values.reducedMotion = false;
}

if (mine()) {
  // It floats, and gives way a little, but nobody walks through it.
  const walker = new Player(physics, new PerspectiveCamera(), () => WATER), lies = new LeafBoat(lake), s = lake.shore(lies.x, lies.z, -Math.PI / 2)!, ahead = { x: 0, y: 1, yaw: 0, pitch: 0, lift: 0, brisk: false, sit: false } as unknown as Input;
  walker.body.soft = { [Symbol.iterator]: () => lies.bodies()[Symbol.iterator]() };
  walker.place(s.x, s.z, Math.atan2(s.x - lies.x, s.z - lies.z) * deg, 0);
  let least = Infinity;
  for (let i = 0; i < 360; i++) { walker.update(ahead, 1 / 60); const p = walker.body.position; least = Math.min(least, Math.hypot(p.x - lies.x, p.z - lies.z)); }
  report(least > 1 && least < 2.4, `somebody who walks into it comes no closer than ${least.toFixed(2)} m to its middle`);
  // Above a well the water is deep enough to dive from the leaf.
  const player = new Player(physics, new PerspectiveCamera(), () => WATER), boat = new LeafBoat(lake), boating = new Boating(player, boat), deep = CONFIG.world.deep.mouths.filter((m) => lake.reaches(m.x, m.z));
  boat.board();
  boating.state = 'aboard';
  report(deep.length > 0 && deep.every((m) => boating.deep({ x: m.x, z: m.z }) && mouthDepth(m.x, m.z) > 2), `they can slip into ${deep.length} of the wells from it`);
  report(!boating.deep({ x: 0, z: -84 }), 'and nowhere else');
  const names = new Set(plan.kinds.map((k) => k.name));
  report(names.has('pads0') || [...names].some((n) => n.startsWith('pad')), 'the forest has its floating leaves');
}

console.log(failures ? `${failures} FAILED` : 'all fine');
process.exit(failures ? 1 : 0);
