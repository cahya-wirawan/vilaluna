// Postcards from the canyon, without a browser: node tools/test-postcard.ts
//  1. A link holds the whole view, is short, and comes back as it was sent.
//  2. Whatever has been changed, cut or made up is recognised, and does no harm. Gifts and postcards don't get mixed up.
//  3. Whoever steps into the picture stands where its sender stood, or at the start if nobody can walk there.
//  4. The hour, the season and the weather of a friend are only lent: in the next morning the canyon goes on with its own, and nothing jumps.
//  5. On any screen, the frame shows what the friend's picture showed.
//  6. The words on the card fit the moment.
import { CONFIG } from '../src/config.ts';
import { encode, openLink } from '../src/gift/letter.ts';
import { cardLink, decodeCard, encodeCard, footing, LentDay, momentOf, openCard, skyOf, type CardLevel, type CardSky, type Footing, type Postcard } from '../src/gift/postcard.ts';
import { ON_FOOT, Paths } from '../src/wildlife/paths.ts';
import type { GardenMap } from '../src/rendering/gardenMap.ts';
import { frameOn } from '../src/gift/visiting.ts';
import { bridgeFoot, obstaclesOf } from '../src/world/colliders.ts';
import { crownRests, crownRoot } from '../src/world/crownPlan.ts';
import { DayClock } from '../src/world/day.ts';
import { Garden } from '../src/world/garden.ts';
import { onRim } from '../src/world/rimPlan.ts';
import { SEASONS, Seasons } from '../src/world/seasons.ts';
import { Weather } from '../src/world/weather.ts';
import { WONDERS, Wonders } from '../src/world/wonders.ts';
import { garden, land, physics, plan, rocks } from './testWorld.ts';

const P = CONFIG.postcard, PAGE = 'https://example.org/forest/', dt = 1 / 30;
let failed = 0, seed = 5;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); if (!ok) failed++; };
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, between = ([a, b]: readonly number[]) => a + (b - a) * rnd(), one = <T>(all: readonly T[]): T => all[Math.floor(rnd() * all.length)];
const SKIES: readonly CardSky[] = ['clear', 'rain', 'mist', 'wind', 'storm'], LEVELS: readonly CardLevel[] = ['land', 'aloft', 'below'];
const some = (): Postcard => {
  const eye = { x: between(P.room.x), y: between(P.room.y), z: between(P.room.z) }, off = () => between([-14, 14]);
  return { eye, yaw: between([-9, 9]), pitch: between([-1.5, 1.5]), roll: between([-0.52, 0.52]), fov: between(CONFIG.photo.fov), shape: between([0.42, 2.6]), light: between([-2, 2]), blur: between([0, 4]), focus: rnd() < 0.3 ? null : between([0.6, 90]), hour: between([0, 23.98]), season: one(SEASONS), sky: one(SKIES), wonder: one([null, ...WONDERS]), feet: { x: eye.x + off(), y: eye.y + off(), z: eye.z + off() }, level: one(LEVELS) };
};
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// ------------------------------------------------------------ 1. there and back
{
  const worst = { eye: 0, look: 0, roll: 0, fov: 0, shape: 0, hour: 0, feet: 0, focus: 0 };
  let wrong = 0, longest = 0;
  for (let i = 0; i < 5000; i++) {
    const a = some(), link = cardLink(a, `${PAGE}?quality=low#old`), o = openCard(link);
    longest = Math.max(longest, link.length - PAGE.length);
    if (!o || !('card' in o) || !link.startsWith(`${PAGE}#card=`)) { wrong++; continue; }
    const b = o.card;
    if (a.season !== b.season || a.sky !== b.sky || a.wonder !== b.wonder || a.level !== b.level || (a.focus === null) !== (b.focus === null)) wrong++;
    worst.eye = Math.max(worst.eye, far(a.eye, b.eye)); worst.look = Math.max(worst.look, turn(a.yaw, b.yaw), Math.abs(a.pitch - b.pitch)); worst.roll = Math.max(worst.roll, Math.abs(a.roll - b.roll));
    worst.fov = Math.max(worst.fov, Math.abs(a.fov - b.fov)); worst.shape = Math.max(worst.shape, Math.abs(Math.log(a.shape / b.shape))); worst.hour = Math.max(worst.hour, Math.abs(a.hour - b.hour)); worst.feet = Math.max(worst.feet, far(a.feet, b.feet));
    if (a.focus !== null && b.focus !== null) worst.focus = Math.max(worst.focus, Math.abs(Math.log(a.focus / b.focus)));
  }
  check(wrong === 0, `5000 postcards arrive as they were sent (${wrong} do not)`);
  check(longest <= 50, `a card adds ${longest} letters to the address`);
  check(worst.eye < 0.03 && worst.look < 0.001, `the camera stands within ${(worst.eye * 100).toFixed(1)} cm, and looks within ${((worst.look * 180) / Math.PI).toFixed(3)} degrees`);
  check(worst.roll < 0.005 && worst.fov < 0.2 && worst.hour < 0.01 && worst.feet < 0.1 && worst.focus < 0.03 && worst.shape < 0.035, `tilt, zoom, shape, hour, place and sharpness are as good: ${((worst.roll * 180) / Math.PI).toFixed(2)}°, ${worst.fov.toFixed(2)}°, ${(worst.shape * 100).toFixed(1)} %, ${(worst.hour * 60).toFixed(1)} min, ${(worst.feet * 100).toFixed(0)} cm, ${(worst.focus * 100).toFixed(1)} %`);
  const level = openCard(cardLink({ ...some(), roll: 0, light: 0, blur: 1 }, PAGE));
  check(level !== null && 'card' in level && level.card.roll === 0 && level.card.light === 0 && Math.abs(level.card.blur - 1) < 1e-9, 'a straight picture stays exactly straight, and as bright as it was');
  const card = some(), again = decodeCard(encodeCard(card));
  check('card' in again && encodeCard(again.card) === encodeCard(card), 'a card that is sent on stays the same card');
  // Links that are out there have to open in later versions as well. This one was made by version 1.17.0.
  const known: Postcard = { eye: { x: 1, y: 30.5, z: 39.5 }, yaw: 0.16, pitch: -0.08, roll: 0, fov: 62, shape: 16 / 9, light: 0, blur: 1, focus: null, hour: 19.2, season: 'green', sky: 'rain', wonder: null, feet: { x: 1, y: 28.9, z: 39.5 }, level: 'land' };
  check(encodeCard(known) === '5gcw0pt461m7j3s562ga036c21zvjqzyqh5', 'the code for a certain view has not changed, so links that are out there go on working');
}

// ------------------------------------------------------------ 2. damaged
{
  const letters = '0123456789abcdefghjkmnpqrstvwxyz';
  let tried = 0, through = 0;
  const attack = (text: string, was: string) => { if (text === was) return; tried++; if ('card' in decodeCard(text)) through++; };
  for (let i = 0; i < 40; i++) {
    const code = encodeCard(some());
    for (let k = 0; k < code.length; k++) for (const c of letters) attack(code.slice(0, k) + c + code.slice(k + 1), code);
    for (let k = 0; k < code.length; k++) { attack(code.slice(0, k), code); attack(code.slice(k), code); attack(code.slice(0, k) + code.slice(k + 1), code); attack(code.slice(0, k) + code[k] + code.slice(k), code); }
  }
  for (let i = 0; i < 20000; i++) attack(Array.from({ length: 1 + Math.floor(rnd() * 60) }, () => letters[Math.floor(rnd() * 32)]).join(''), '');
  check(through === 0, `${tried} damaged or invented codes, and ${through} of them open`);
  for (const text of ['', '<script>', '%00', '🌿', 'x'.repeat(5000), '../../etc']) attack(text, '');
  check(through === 0, 'neither does anything that is no code at all');
  const code = encodeCard(some()), opens = (text: string) => { const o = openCard(text); return o !== null && 'card' in o; };
  check([`${PAGE}#card=${code}.`, `${PAGE}#card=${code})`, `${PAGE}#card=${code.toUpperCase()}`, `${PAGE}#a=1&card=${code}`, `${PAGE}#card=${code}&b=2`, `${PAGE}#card=${code.replace(/0/g, 'O').replace(/1/g, 'l')}`].every(opens), 'a link may have a full stop, a bracket or capital letters around it');
  const gift = encode({ kind: 'bell0', own: 0.4, hue: 0.2, melody: [] }), mixed = [openCard(`${PAGE}#card=${gift}`), openLink(`${PAGE}#gift=${code}`)];
  check(openCard(`${PAGE}#gift=${gift}`) === null && openLink(`${PAGE}#card=${code}`) === null && mixed.every((m) => m !== null && 'why' in m), 'a gift is no postcard, and a postcard no gift');
  const all = Array.from({ length: 3000 }, () => { const o = decodeCard(encodeCard({ ...some(), eye: { x: between([-1e4, 1e4]), y: NaN, z: 1e9 }, hour: between([-50, 90]), fov: 1000, focus: 0 })); return 'card' in o ? o.card : null; });
  check(all.every((c) => c && c.eye.x >= P.room.x[0] && c.eye.x <= P.room.x[1] && Number.isFinite(c.eye.y) && c.hour >= 0 && c.hour < 24 && c.fov <= CONFIG.photo.fov[1]), 'values that make no sense end up at the edge of what there is');
}

// ------------------------------------------------------------ 3. where one stands
{
  const paths = new Paths(land, [...obstaclesOf(plan, rocks), ...bridgeFoot(garden, (x, z) => land.height(x, z))], ON_FOOT), root = crownRoot(plan), { rim } = CONFIG;
  const sky = new Garden(garden, land, physics, { aloft: { value: 0 } } as unknown as GardenMap), crown = (at: { x: number; y: number; z: number }) => crownRests.some((r) => Math.hypot(root.x + r.x - at.x, root.y + r.y - at.y, root.z + r.z - at.z) < 2);
  const on: Footing = { free: (x, z) => paths.free(x, z), nearest: (p, home, reach) => paths.nearest(p, home, reach), ground: (x, z, from, aloft) => physics.groundHeight(x, z, from, aloft), open: (at, level) => (level === 'below' ? sky.below(at) : crown(at) || (sky.aloft(at) && !onRim(at))) };
  const stands = (feet: Postcard['feet'], level: CardLevel) => { const f = footing({ feet, level }, on); return f && { ...f, y: physics.groundHeight(f.x, f.z, f.from, f.aloft)! }; };
  const { spawn } = CONFIG.world, start = stands({ x: spawn.x, y: land.height(spawn.x, spawn.z), z: spawn.z }, 'land');
  check(start !== null && start.there && Math.hypot(start.x - spawn.x, start.z - spawn.z) < 0.01 && Math.abs(start.y - land.height(spawn.x, spawn.z)) < 0.2, 'on the land one stands exactly there');
  let close = 0, none = 0, least = 0, off = 0;
  for (let i = 0; i < 400; i++) { const x = between([-50, 60]), z = between([-60, 50]), f = stands({ x, y: land.height(x, z), z }, 'land'); if (!f) { none++; continue; } const d = Math.hypot(f.x - x, f.z - z); if (f.there) close = Math.max(close, d); else off = Math.max(off, d); if (!paths.free(f.x, f.z)) least++; }
  check(close <= P.aside + 0.01 && least === 0 && none === 0, `from 400 places on the terraces one stands on free ground, at most ${close.toFixed(1)} m away, or up to ${off.toFixed(1)} m for those in deep water and in a wall`);
  let lakes = 0, lost = 0, farthest = 0, slowest = 0;
  for (let x = -60; x <= 130; x += 7) for (let z = -200; z <= -84; z += 7) {
    if (Math.abs(land.height(x, z) - CONFIG.world.fen.water + 8) > 7.4) continue;
    const t = performance.now(), shore = stands({ x, y: 0, z }, 'land');
    slowest = Math.max(slowest, performance.now() - t);
    lakes++;
    if (!shore || !paths.free(shore.x, shore.z)) { lost++; continue; }
    farthest = Math.max(farthest, Math.hypot(shore.x - x, shore.z - z));
  }
  check(lakes > 20 && lost === 0, `from ${lakes} places out in the lake there is always a shore, at most ${farthest.toFixed(0)} m away, found within ${slowest.toFixed(0)} ms`);
  const rest = { x: root.x + crownRests[0].x, y: root.y + crownRests[0].y, z: root.z + crownRests[0].z }, up = stands(rest, 'aloft');
  check(up !== null && up.there && Math.abs(up.y - rest.y) < 1, `half way up the great tree one stands on the way, not on top of it or below it (${up?.y.toFixed(1)} of ${rest.y.toFixed(1)} m)`);
  const g = { x: garden.x, y: garden.level, z: garden.z }, inGarden = stands(g, 'aloft');
  check(inGarden !== null && inGarden.there && Math.abs(inGarden.y - garden.level) < P.step, 'in the garden one stands in the garden');
  const [{ x, z }] = CONFIG.world.cave.halls, floor = physics.groundHeight(x, z, 9, false)!, hall = stands({ x, y: floor, z }, 'below');
  check(hall !== null && hall.there && Math.abs(hall.y - floor) < 0.1 && land.height(x, z) > floor + 5, 'in the cave one stands in the cave, and not on the hill above it');
  const made = [stands({ x: 0, y: 70, z: 30 }, 'aloft'), stands({ x: rim.x, y: rim.level, z: rim.z }, 'aloft'), stands({ x: 3, y: 2, z: 30 }, 'below')];
  check(made.every((f) => f !== null && !f.there && !f.aloft && Math.abs(f.y - land.height(f.x, f.z)) < 0.5), 'nobody ends up in the air, in the ground or where no way leads yet: it is the land below then');
  check(stands({ x: 199, y: 0, z: 99 }, 'land') === null, 'nor outside of the canyon');
}

// ------------------------------------------------------------ 4. a day that is lent
{
  const world = (hour: number, day = 0) => { const clock = new DayClock(hour); clock.day = day; const seasons = new Seasons(), weather = new Weather(), wonders = new Wonders(clock), lent = new LentDay({ clock, seasons, weather, wonders }); seasons.settle(hour, day); weather.update(0, hour, day); return { clock, seasons, weather, wonders, lent }; };
  type W = ReturnType<typeof world>;
  const step = (w: W) => { w.clock.advance(dt); w.seasons.update(dt, w.clock.hour, w.clock.day, w.weather.rain); w.weather.update(dt, w.clock.hour, w.clock.day); w.wonders.update(); w.lent.update(); };
  const card = (c: Partial<Postcard>): Postcard => ({ ...some(), season: 'green', sky: 'clear', wonder: null, ...c });
  const a = world(9.6);
  a.lent.lend(card({ hour: 19, season: 'buds', sky: 'rain' }));
  check(Math.abs(a.clock.hour - 19) < 1e-9 && a.seasons.now === 'buds' && a.seasons.share.buds === 1 && a.weather.rain === 1 && a.weather.wet === 1, 'hour, season and rain are there at once');
  for (let t = 0; t < 120; t += dt) step(a);
  check(a.clock.hour === 19 && a.weather.rain === 1, 'while somebody looks at the card, nothing changes');
  a.lent.begin('natural');
  for (let t = 0; t < 20; t += dt) step(a);
  check(!a.clock.held && a.clock.hour > 19.4 && a.weather.rain === 1, 'once they step into it, time goes on, and it is still raining');
  let jump = 0, lasted = 0;
  for (let t = 0; t < 720; t += dt) { const was = { ...a.seasons.share }, low = a.wonders.low; step(a); jump = Math.max(jump, Math.abs(was.buds - a.seasons.share.buds), Math.abs(low - a.wonders.low)); if (a.lent.active) lasted = t; }
  const hours = 19.67 + (lasted / 60) * 2;
  check(!a.lent.active && Math.abs(hours - 24 - P.morning) < 0.2, `it lasts until the next morning (${(hours - 24).toFixed(1)} h)`);
  check(a.seasons.now === 'green' && a.seasons.only === null && a.wonders.only === null && jump < 0.02, `then the own season comes back softly (at most ${(jump * 100).toFixed(2)} % in a frame)`);
  const early = world(12);
  early.lent.lend(card({ hour: 2 })); early.lent.begin('natural');
  let t2 = 0; while (early.lent.active && t2 < 900) { step(early); t2 += dt; }
  check(Math.abs(early.clock.hour - P.morning) < 0.1 && early.clock.day === 0, 'a card from after midnight lasts until the same morning');
  const held = world(8); held.clock.held = true;
  held.lent.lend(card({ hour: 15 })); held.lent.lend(card({ hour: 16 })); held.lent.begin('natural');
  check(held.clock.held, 'whoever holds the time goes on holding it, also after two cards in a row');
  for (const [sky, hour] of [['mist', 15], ['wind', 7], ['storm', 23]] as const) {
    const w = world(hour); w.lent.lend(card({ hour, sky })); for (let t = 0; t < 2; t += dt) step(w);
    const there = skyOf(w.weather) === sky; w.lent.begin('natural'); let most = 0; for (let t = 0; t < 200; t += dt) { const was = { mist: w.weather.mist, wind: w.weather.wind, storm: w.weather.storm }; step(w); most = Math.max(most, Math.abs(was.mist - w.weather.mist), Math.abs(was.wind - w.weather.wind), Math.abs(was.storm - w.weather.storm)); }
    check(there && most < 0.02, `${sky} is there at any hour, and leaves slowly`);
  }
  const shower = world(11); shower.lent.lend(card({ hour: 11, sky: 'rain' })); shower.lent.begin('dry'); for (let t = 0; t < 60; t += dt) step(shower);
  check(shower.weather.rain === 0, 'whoever has chosen dry weather gets it back');
  for (const wonder of WONDERS) {
    const hour = { eclipse: 12, stars: 23.5, bloom: 24 - 0.2 }[wonder], w = world(10); w.lent.lend(card({ hour, wonder }));
    const now = w.wonders.now; w.lent.begin('natural'); let worst = 0; for (let t = 0; t < 1000; t += dt) { const low = w.wonders.low, dark = w.wonders.dark, shower = w.wonders.shower, bloom = w.wonders.bloom; step(w); worst = Math.max(worst, w.clock.hour > 6 && w.clock.hour < 18.5 ? Math.abs(low - w.wonders.low) : 0, Math.abs(dark - w.wonders.dark), Math.abs(shower - w.wonders.shower), Math.abs(bloom - w.wonders.bloom)); }
    check(now === wonder && worst < 0.03 && w.wonders.only === null, `${wonder}: a friend sees it too, and it ends as it should (at most ${(worst * 100).toFixed(1)} % in a frame)`);
  }
}

// ------------------------------------------------------------ 5. the picture on the screen
{
  const half = (deg: number) => Math.tan((deg * Math.PI) / 360), SCREENS = [[1920, 1080], [1280, 720], [2560, 1080], [844, 390], [390, 844], [820, 1180], [667, 375], [320, 568]];
  let off = 0, out = 0, widest = 0, cut = 0, least = 1e9;
  for (const [width, height] of SCREENS) for (const fov of [18, 40, 62, 75, 90]) for (const shape of [0.46, 0.75, 1, 1.5, 16 / 9, 2.2]) {
    const f = frameOn({ fov, shape }, { width, height });
    off = Math.max(off, Math.abs(half(f.fov) * (f.height / height) - half(fov)));
    if (f.width > width || f.height > height) out++;
    widest = Math.max(widest, f.fov);
    if (f.width < f.height * shape - 1) cut++;
    least = Math.min(least, f.width / width, f.height / height);
  }
  check(off < 1e-9 && out === 0, `on ${SCREENS.length} screens, a frame shows from top to bottom exactly what the picture showed, and fits onto the screen`);
  const wide = frameOn({ fov: 62, shape: 16 / 9 }, { width: 1920, height: 1080 }), phone = frameOn({ fov: 62, shape: 16 / 9 }, { width: 390, height: 844 });
  check(Math.abs(wide.width / wide.height - 16 / 9) < 0.01 && wide.height > 800, `a wide picture on a wide screen: ${wide.width.toFixed(0)} x ${wide.height.toFixed(0)} of 1920 x 1080`);
  check(phone.height > 300, `the same on an upright phone: ${phone.width.toFixed(0)} x ${phone.height.toFixed(0)} of 390 x 844, it loses its sides`);
  check(widest <= Math.max(CONFIG.postcard.frame.widest, 0) + 20, `the camera never needs more than ${widest.toFixed(0)} degrees (${cut} of 240 pictures lose something at the sides)`);
}

// ------------------------------------------------------------ 6. words
{
  const at = (hour: number, o: Partial<Postcard> = {}) => momentOf({ hour, sky: 'clear', season: 'green', wonder: null, ...o });
  check(at(19) === 'at dusk' && at(2) === 'at night' && at(23.9) === 'at night' && at(8, { sky: 'mist', season: 'buds' }) === 'in the morning, in the mist', 'the card says when it was');
  const clock = new DayClock(0), NAMES: Record<string, string> = { night: 'at night', dawn: 'at dawn', morning: 'in the morning', midday: 'at midday', afternoon: 'in the afternoon', dusk: 'at dusk' };
  let odd = 0; for (let h = 0; h < 24; h += 0.1) { clock.set(h); if (at(h) !== NAMES[clock.name]) odd++; }
  check(odd === 0, 'and calls the hours by the same names as the clock');
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
