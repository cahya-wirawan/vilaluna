// The weather, without a browser: node tools/test-weather.ts
//  1. What each day brings, and that rare days and first visits are left alone.
//  2. A few weeks of it, played through: nothing jumps, showers wait, a bow follows every shower, a hum opens the mist.
//  3. The storm far away: its light is slow, its thunder comes later, and nobody hears it in the cave.
//  4. The wind with the seeds: how strong it gets, and that its seeds pass close to the visitor.
//  5. Snails that come out in the wet, and that nobody sees them come or go.
import { Color } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { createNoiseTexture } from '../src/rendering/noiseTexture.ts';
import { Wind } from '../src/rendering/wind.ts';
import { worldTime } from '../src/rendering/worldTime.ts';
import type { Visitor } from '../src/wildlife/calm.ts';
import { RainSnails } from '../src/wildlife/rainSnails.ts';
import type { Snail } from '../src/wildlife/snails.ts';
import { DayClock } from '../src/world/day.ts';
import { FarStorm, glowOf, GLOWS, type Glow } from '../src/world/farStorm.ts';
import { random } from '../src/world/noise.ts';
import { SeedWind } from '../src/world/seedWind.ts';
import { obstaclesOf } from '../src/world/colliders.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import { brings, isMode, isSight, isSky, Weather, type Sight, type Sky } from '../src/world/weather.ts';
import { wonderOn } from '../src/world/wonders.ts';
import { land, plan, rocks } from './testWorld.ts';

let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const W = CONFIG.weather, HOUR = (CONFIG.day.minutes * 60) / 24, SKIES: readonly Sky[] = ['mist', 'wind', 'storm'];

{ // 1. The calendar
  const N = 6000, first = W.first.length;
  let uneven = 0, both = 0, rare = 0, none = 0, longest = 0;
  for (let s = first; s < N; s += 3) for (const k of SKIES) if ([0, 1, 2].filter((i) => brings(s + i, k)).length !== 1) uneven++;
  for (let d = first; d < N; d++) {
    if (brings(d, 'mist') && brings(d, 'wind')) both++;
    // A dark noon has no wind or mist before it, and a night of stars or open flowers no storm.
    const w = wonderOn(d);
    if (w === 'eclipse' ? brings(d, 'mist') || brings(d, 'wind') : w !== null && brings(d, 'storm')) rare++;
    none = SKIES.some((k) => brings(d, k)) ? 0 : none + 1;
    longest = Math.max(longest, none);
  }
  check(uneven === 0, 'each of the three comes once in three days');
  check(both < N * 0.04, `mist in the morning and wind in the afternoon of the same day: ${both} of ${N} days`);
  check(rare === 0, 'none of them comes on a rare day or night that it would spoil');
  check(longest <= 4, `never more than ${longest} days without any`);
  const early = W.first.map((_, d) => SKIES.filter((k) => brings(d, k)));
  check(!early[0].includes('mist') && SKIES.every((k) => early.some((e) => e.includes(k))), `the first ${first} days show all three, and the very first morning is clear`);
  check(early.every((e, d) => { const w = wonderOn(d); return w === 'eclipse' ? !e.includes('mist') && !e.includes('wind') : w === null || !e.includes('storm'); }), 'and leave the rare days alone as well');
  check(!brings(-1, 'mist') && isSky('wind') && !isSky('rain') && isSight('rainbow') && !isSight('dry') && isMode('storm') && !isMode('snow') && !isMode(null), 'nothing before the first day, and no unknown kinds');
}

{ // 2. Forty days, a tenth of a second at a time
  const c = new DayClock(CONFIG.day.startHour), w = new Weather(), dt = 0.1, begun = new Map<Sight, number>();
  let jump = 0, together = 0, showers = 0, bows = 0, wasRaining = false, wasBow = false, unasked = 0, off = 0, lonely = 0, since = Infinity, start = '';
  w.onBegin = (k) => begun.set(k, (begun.get(k) ?? 0) + 1);
  const was = { mist: 0, wind: 0, storm: 0, lift: 0, rain: 0, wet: 0, bow: 0 };
  w.update(dt, c.hour, c.day);
  start = `${w.mist} ${w.wind} ${w.storm} ${w.rain}`;
  for (const k of Object.keys(was) as (keyof typeof was)[]) was[k] = w[k];
  for (let t = 0; t < 40 * 24 * HOUR; t += dt) {
    c.shift(dt / HOUR);
    w.update(dt, c.hour, c.day);
    for (const k of Object.keys(was) as (keyof typeof was)[]) { jump = Math.max(jump, Math.abs(w[k] - was[k])); was[k] = w[k]; }
    if (w.rain > 0.1 && Math.max(w.mist, w.wind, w.storm) > 0.3) together += dt;
    const raining = w.rain > 0.5, bow = w.bow > 0.6;
    since = raining ? 0 : since + dt;
    if (raining && !wasRaining) showers++;
    if (bow && !wasBow) { bows++; if (since > 40) lonely++; }
    wasRaining = raining; wasBow = bow;
    // Nothing of it at hours that are not its own.
    const h = c.hour;
    if ((w.mist > 0.01 && h > 12 && h < 24) || (w.wind > 0.01 && (h < 12.5 || h > 18.3)) || (w.storm > 0.01 && h > 3.5 && h < 20)) unasked++;
    if (![w.mist, w.wind, w.storm, w.lift, w.rain, w.wet, w.bow, w.parted].every((v) => v >= 0 && v <= 1)) off++;
  }
  check(start === '0 0 0 0', 'the first visit begins in clear air');
  check(jump < 0.035 && off === 0, `nothing jumps: at most ${(jump * 100).toFixed(1)} percent in a tenth of a second`);
  check(together < 60, `rain meets the other weather for ${together.toFixed(0)} s in forty days`);
  check(unasked === 0, 'each keeps to its own hours');
  check(showers > 25 && Math.abs(bows - showers) <= 2 && lonely === 0, `${showers} showers, and a bow after each: ${bows}`);
  check(SKIES.every((k) => (begun.get(k) ?? 0) >= 11 && begun.get(k)! <= 15), `in forty days: ${[...begun].map(([k, n]) => `${k} ${n}`).join(', ')}`);
}
{ // Somebody turns the time as fast as it goes, ahead and back
  const c = new DayClock(3), w = new Weather(), dt = 1 / 60;
  w.only = 'mist';
  w.update(dt, c.hour, c.day);
  let jump = 0, last = w.mist, most = 0;
  for (let i = 0; i < 60 * 40; i++) { c.shift((i < 1200 ? 1 : -1) * CONFIG.day.scrubSpeed * dt); w.update(dt, c.hour, c.day); jump = Math.max(jump, Math.abs(w.mist - last)); last = w.mist; most = Math.max(most, last); }
  check(jump <= dt / W.mist.seconds + 1e-9 && most > 0.2, `with the time turned at full speed, mist still takes ${W.mist.seconds} s to come and go`);
  w.settle();
  w.update(dt, 7, 1);
  check(w.mist === 1 && w.lift === 0, 'but after a jump to another hour it is simply there');
}
{ // A hum
  const w = new Weather(), dt = 1 / 60, P = W.mist.part;
  w.mode = 'mist';
  w.update(dt, 8, 0);
  const run = (seconds: number) => { let jump = 0, last = w.parted; for (let t = 0; t < seconds; t += dt) { w.update(dt, 8, 0); jump = Math.max(jump, Math.abs(w.parted - last)); last = w.parted; } return jump; };
  const before = w.parted;
  w.part();
  const a = run(P.open + 0.1), open = w.parted, b = run(P.stay - 1), still = w.parted, d = run(P.close * 0.6), closing = w.parted;
  w.part();
  const e = run(0.05), joined = Math.abs(w.parted - closing), f = run(P.open), again = w.parted, g = run(P.stay + P.close + 1);
  check(before === 0 && open > 0.99 && still > 0.99 && closing > 0.05 && closing < 0.9 && again > 0.99 && w.parted === 0, 'it opens the mist for a while, and a second one opens it again from where it is');
  check(Math.max(a, b, d, e, f, g) < 0.02 && joined < 0.05, `without a jump: at most ${(Math.max(a, b, d, e, f, g) * 100).toFixed(1)} percent in a frame`);
}
{ // Rain that is asked for, and always the same weather
  const w = new Weather();
  w.set(true);
  w.update(0.1, 14, 0);
  check(w.rain > 0.98 && w.wind === 1 && w.bow === 0, 'rain that somebody calls comes on a windy afternoon too, and has no bow yet');
  w.toggle();
  let bow = 0;
  for (let t = 0; t < 30; t += 0.1) { w.update(0.1, 14, 0); bow = Math.max(bow, w.bow); }
  check(bow > 0.95 && w.wet > 0.5, 'when it is sent away, the bow comes out over wet ground');
  for (const mode of ['dry', 'rain'] as const) { const v = new Weather(); v.mode = mode; for (let t = 0; t < 3 * 24 * HOUR; t += 0.5) { v.update(0.5, (6 + t / HOUR) % 24, Math.floor((6 + t / HOUR) / 24)); if (v.mist + v.wind + v.storm + v.bow > 0 || (mode === 'dry') !== (v.rain === 0)) { check(false, `always ${mode}, and nothing else`); break; } } }
  const s = new Weather();
  s.mode = 'storm';
  s.update(0.1, 12, 0);
  const noon = s.storm;
  s.settle(); s.update(0.1, 23, 0);
  check(noon === 0 && s.storm === 1, 'a storm that is always wanted still waits for the night');
}

{ // 3. The storm
  const S = W.storm, rnd = random(7), storm = new FarStorm(rnd), dt = 1 / 60, heard: { g: Glow; at: number }[] = [], shown = new Map<Glow, number>();
  let answers = 0, fastest = 0, last = 0, most = 0, brightest = 0, dark = 0, turns = 0, way = 1, extreme = 0, aside = 0, now = 0;
  storm.onThunder = (g) => heard.push({ g, at: now });
  storm.onAnswer = () => { answers++; };
  for (; now < 1200; now += dt) {
    storm.update(dt, 1, 0.7, false);
    for (const g of storm.glows) if (!shown.has(g)) { shown.set(g, now); if (Math.abs(Math.atan2(Math.sin(Math.atan2(-g.x, -g.z) - 0.7), Math.cos(Math.atan2(-g.x, -g.z) - 0.7))) < 0.9) aside++; if (g.y < 0.03 || g.y > 0.25) throw new Error('a light outside the clouds'); }
    fastest = Math.max(fastest, Math.abs(storm.light - last) / dt); most = Math.max(most, storm.glows.length); brightest = Math.max(brightest, storm.light);
    if (storm.light < 0.02) dark += dt;
    // Up and down again by more than a tenth is one swelling.
    if (way * (storm.light - extreme) > 0) extreme = storm.light; else if (Math.abs(storm.light - extreme) > 0.1) { way = -way; extreme = storm.light; turns++; }
    last = storm.light;
  }
  const each = shown.size, minute = (turns / 2 / 1200) * 60;
  check(fastest < 1.7 && brightest <= 2.1, `the fastest change of its light is ${fastest.toFixed(2)} per second, so no light swells in less than ${(1 / fastest).toFixed(1)} s`);
  check(minute < 12 && dark > 300, `it swells ${minute.toFixed(1)} times a minute, and rests for ${((dark / 1200) * 100).toFixed(0)} percent of the time`);
  check(most <= GLOWS && aside > each * 0.6, `${each} lights in twenty minutes, at most ${most} at once, ${((aside / each) * 100).toFixed(0)} percent of them where one looks`);
  const late = heard.map(({ g, at }) => at - shown.get(g)!);
  check(heard.length >= each - 2 && Math.min(...late) > 3 && Math.max(...late) < 7, `each has its thunder, ${Math.min(...late).toFixed(1)} to ${Math.max(...late).toFixed(1)} s later`);
  check(Math.abs(answers - heard.length / S.answer) <= 1, `and the forest answers ${answers} of them`);
  const quiet = new FarStorm(random(3));
  let loud = 0;
  quiet.onThunder = quiet.onAnswer = () => { loud++; };
  for (let t = 0; t < 120; t += dt) quiet.update(dt, 1, 0, true);
  check(loud === 0, 'nobody hears it in the cave or under water');
  for (let t = 0; t < 30; t += dt) quiet.update(dt, 0, 0, false);
  check(quiet.glows.length === 0 && quiet.light === 0, 'after the storm the lights are gone');
  const still = { age: 0, swell: 1, fade: 3, strength: 1, again: 2.2, more: 0.5 } as Glow;
  check(glowOf(still) === 0 && glowOf({ ...still, age: 4 }) === 0 && glowOf({ ...still, age: 1 }) > 0.8, 'every light begins and ends with nothing');
}

{ // 4. The wind with the seeds
  const wind = new Wind(createNoiseTexture()), d = wind.direction.value, dt = 1 / 30;
  const measure = (blow: number) => { let sum = 0, top = 0, jump = 0, n = 0; const was: number[] = []; for (let i = 0; i < 30 * 60; i++) { worldTime.value += dt; wind.update(dt, blow); for (let k = 0; k < 12; k++) { const g = wind.gustAt(k * 9, k * 4), v = g; sum += v; n++; top = Math.max(top, v); if (was[k] !== undefined) jump = Math.max(jump, Math.abs(v - was[k])); was[k] = v; } } return { mean: sum / n, top, jump }; };
  const calm = measure(0), windy = measure(1);
  check(windy.mean > calm.mean * 1.4 && windy.top < 1.8, `it blows ${(windy.mean / calm.mean).toFixed(1)} times as hard as on other days, ${windy.top.toFixed(1)} at most`);
  check(windy.jump < 0.12, `and rolls instead of jerking: at most ${windy.jump.toFixed(2)} in a thirtieth of a second`);
  const before = wind.gustAt(30, 12);
  wind.update(0, 1);
  check(wind.gustAt(30, 12) === before, 'it stands still while a picture is taken');

  // Its seeds, on their way past somebody who stands there and looks around.
  const out: { x: number; y: number; z: number; kind: string }[] = [], feet = { x: 0, y: 2, z: 0, yaw: 0 };
  const seeds = new SeedWind({ seeds: { release: (at: { x: number; y: number; z: number }, _: number, o: { kind?: string | null }) => { out.push({ ...at, kind: o.kind! }); } } as never, seedAt: () => 'bell0', colourAt: () => new Color(), ground: () => 2 }, [{ kind: 'globe0', from: { x: 0, y: 0, z: 0 } }, { kind: 'reed0', from: { x: 0, y: 0, z: 0 } }], random(5));
  for (let t = 0; t < 300; t += dt) { feet.yaw = t * 0.1; seeds.update(dt, 1, feet, d, false); }
  const upwind = out.filter((s) => -(s.x * d.x + s.z * d.y) > 0).length / out.length, near = out.filter((s) => Math.abs(s.x * d.y - s.z * d.x) < 2.5).length / out.length, foreign = out.filter((s) => s.kind !== 'bell0').length / out.length;
  check(out.length > 300 * W.wind.seeds.rate * 0.8 && out.length < 300 * W.wind.seeds.rate * 1.3 && seeds.total === out.length, `${(out.length / 300).toFixed(1)} seeds per second`);
  check(upwind > 0.9 && near > 0.4 && out.every((s) => s.y > 2.4 && s.y < 5), `${(upwind * 100).toFixed(0)} percent set out upwind, and ${(near * 100).toFixed(0)} percent pass within reach`);
  check(foreign > 0.3 && foreign < 0.5, `${(foreign * 100).toFixed(0)} percent come from somewhere else in the canyon`);
  const had = out.length;
  for (let t = 0; t < 60; t += dt) { seeds.update(dt, 1, feet, d, true); seeds.update(dt, 0.05, feet, d, false); }
  check(out.length === had, 'none in the cave, and none in still air');
}

{ // 5. Snails after rain
  const course = watercourse(), level = (x: number, z: number) => course.surface(x, z)?.y ?? -Infinity, all = new Set<Snail>(), snails = new RainSnails({ land, level, obstacles: obstaclesOf(plan, rocks) }, { welcome: (s) => { all.add(s as Snail); }, leave: (s) => { all.delete(s as Snail); } });
  const visitor: Visitor = { x: 4.6, y: land.height(4.6, 24.2), z: 24.2, eye: 1.6, yaw: 0, speed: 0, calm: 0, alarm: 0, sitting: false, level: 'land' }, dt = 0.1;
  const seen = (s: { x: number; z: number }) => { const dx = s.x - visitor.x, dz = s.z - visitor.z, away = Math.hypot(dx, dz); return away < CONFIG.wildlife.snails.rain.hidden && (dx * -Math.sin(visitor.yaw) + dz * -Math.cos(visitor.yaw)) / away > Math.cos(1.05); };
  let caught = 0, came = 0, went = 0, most = 0, wall = 0, wet = 0;
  const run = (seconds: number, amount: number, walk = true) => { for (let t = 0; t < seconds; t += dt) {
    if (walk) { visitor.yaw += 0.03; visitor.x = 4.6 + 6 * Math.sin(t * 0.05); visitor.y = land.height(visitor.x, visitor.z); }
    const was = new Set(all);
    snails.update(dt, visitor, amount);
    for (const s of all) if (!was.has(s)) { came++; if (seen(s)) caught++; if (!s.ground.free(s.x, s.z)) wall++; if (level(s.x, s.z) > land.height(s.x, s.z) + 0.05) wet++; }
    for (const s of was) if (!all.has(s)) { went++; if (seen(s)) caught++; }
    most = Math.max(most, all.size);
  } };
  run(20, 0.1);
  check(all.size === 0, 'on dry ground none of them comes out');
  run(120, 1);
  check(most === CONFIG.wildlife.snails.rain.count && all.size >= most - 2, `in the wet up to ${most} come out where somebody walks`);
  check(wall === 0 && wet === 0, 'on free ground, and not in the water');
  run(90, 0);
  check(all.size === 0 && came === went, `once it is dry they are gone again: ${came} came, ${went} went`);
  check(caught === 0, 'and nobody has seen one come or go');
  visitor.level = 'aloft';
  run(30, 1);
  check(all.size === 0, 'none for somebody who is up in the garden');
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
