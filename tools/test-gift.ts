// Seeds that travel to a friend, without a browser: node tools/test-gift.ts
//  1. A link holds the whole gift, and is short.
//  2. Whatever has been changed, cut or made up is recognised, and does no harm.
//  3. The plant hears a tune as it was hummed, also with slides and pauses.
//  4. A saved forest takes over what is sound, and nothing else. Forests from before stay as they were.
//  5. A gift is never lost: not when it is thrown onto stone, not when it is taken back, and not between two visits.
import { Color, PerspectiveCamera } from 'three/webgpu';
import type { Soundscape } from '../src/audio/soundscape.ts';
import { CONFIG } from '../src/config.ts';
import { Gifts } from '../src/gift/gifts.ts';
import { decode, encode, KINDS, linkOf, openLink, type Gift } from '../src/gift/letter.ts';
import { Humming } from '../src/player/humming.ts';
import { Touching } from '../src/player/touching.ts';
import { Seeds } from '../src/rendering/seeds.ts';
import { dear, heir, NAMES, recall, recallTrait, sowable, type Sown, type Trait } from '../src/world/growth.ts';
import { Finds } from '../src/world/finds.ts';
import { Garden } from '../src/world/garden.ts';
import { Ear, noteAt, recallMelody, secondsOf, startsOf, type Melody, type Note } from '../src/world/melody.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import type { World } from '../src/world/world.ts';
import { freshLamps, garden as gardenPlan, land, physics, plan } from './testWorld.ts';

const T = CONFIG.gift.tune, PAGE = 'https://example.org/forest/';
let failed = 0, seed = 11;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, upTo = (n: number) => Math.floor(rnd() * n);
Math.random = rnd;
const tune = (n: number): Note[] => Array.from({ length: n }, () => ({ step: T.steps[0] + upTo(T.steps[1] - T.steps[0] + 1), long: 1 + upTo(T.long), rest: upTo(T.rest + 1) }));
const some = (): Gift => ({ kind: KINDS[upTo(KINDS.length)], own: upTo(256) / 255, hue: upTo(256) / 255, melody: tune(upTo(T.notes + 1)) });
/** The order of the fields doesn't matter. */
const plainly = (v: unknown): unknown => (Array.isArray(v) ? v.map(plainly) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plainly(x)])) : v);
const same = (a: unknown, b: unknown) => JSON.stringify(plainly(a)) === JSON.stringify(plainly(b));
const fine = (g: Gift) => (KINDS as readonly string[]).includes(g.kind) && g.own >= 0 && g.own <= 1 && g.hue >= 0 && g.hue <= 1 && recallMelody(g.melody).length === g.melody.length;

// ------------------------------------------------------------ 1. there and back
{
  const heirs = [...new Set(Object.keys(NAMES).flatMap((n) => Array.from({ length: 20 }, (_, i) => heir(n, i / 20)!)))];
  check(heirs.every((k) => (KINDS as readonly string[]).includes(k)) && KINDS.every((k) => sowable(k) && plan.kinds.some((p) => p.name === k)), `every plant that has seeds can travel: ${heirs.length} kinds`);
  let longest = 0, wrong = 0;
  for (let i = 0; i < 4000; i++) {
    const gift = some(), link = linkOf(gift, `${PAGE}?quality=low#old`), opened = openLink(link);
    longest = Math.max(longest, link.length - PAGE.length);
    if (!opened || !('gift' in opened) || !same(opened.gift, gift) || !link.startsWith(`${PAGE}#gift=`)) wrong++;
  }
  check(wrong === 0, `4000 gifts arrive as they were sent (${wrong} do not)`);
  check(longest <= 62, `the longest one adds ${longest} letters to the address`);
  const gift = some(), code = encode(gift), read = (text: string) => { const o = openLink(text); return o !== null && 'gift' in o && same(o.gift, gift); };
  check([`${PAGE}#gift=${code}.`, `${PAGE}#gift=${code})`, `${PAGE}#gift=${code}">`, `${PAGE}#gift=${code.toUpperCase()}`, `${PAGE}#a=1&gift=${code}`, `${PAGE}#gift=${code}&b=2`, `${PAGE}#gift=${code.replace(/0/g, 'O').replace(/1/g, 'l')}`].every(read), 'also with a full stop or a bracket at its end, in capital letters, and typed from paper');
  check(openLink(PAGE) === null && openLink(`${PAGE}#`) === null && openLink(`${PAGE}?gift=${code}`) === null, 'an address without a gift holds none');
}

// ------------------------------------------------------------ 2. damaged
{
  const letters = '0123456789abcdefghjkmnpqrstvwxyz';
  let tried = 0, through = 0;
  const attack = (text: string, was: string) => { if (text === was) return; tried++; const o = decode(text); if ('gift' in o) through++; };
  for (let i = 0; i < 40; i++) {
    const code = encode(some());
    for (let k = 0; k < code.length; k++) for (const c of letters) attack(code.slice(0, k) + c + code.slice(k + 1), code);
    for (let k = 0; k < code.length; k++) { attack(code.slice(0, k), code); attack(code.slice(k), code); attack(code.slice(0, k) + code.slice(k + 1), code); attack(code.slice(0, k) + code[k] + code.slice(k), code); if (code[k] !== code[k + 1]) attack(code.slice(0, k) + (code[k + 1] ?? '') + code[k] + code.slice(k + 2), code); }
  }
  check(through === 0, `one letter wrong, missing, doubled or swapped: ${tried} links, ${through} get through`);
  let made = 0, unsound = 0;
  for (let i = 0; i < 300000; i++) { const o = decode(Array.from({ length: 11 + upTo(45) }, () => letters[upTo(32)]).join('')); if ('gift' in o) { made++; if (!fine(o.gift)) unsound++; } }
  check(made <= 2 && unsound === 0, `300000 made up codes: ${made} open by chance, ${unsound} of them unsound`);
  const odd = ['', '%00', '../../x', '<img src=x>', '😀'.repeat(20), 'a'.repeat(1e5), '__proto__', 'null', '-1', '1e9'];
  check(odd.every((t) => { const o = openLink(`${PAGE}#gift=${t}`); return o === null || 'why' in o; }), 'and nonsense is only called damaged');
}

// ------------------------------------------------------------ 3. listening
{
  /** Hums a tune: step, seconds. Null is silence. */
  const hum = (parts: [number | null, number][], fps = 60): Ear => { const ear = new Ear(); for (const [step, s] of parts) for (let i = 0; i < Math.round(s * fps); i++) ear.hear(step, 1 / fps); return ear; };
  const steps = (m: Melody) => m.map((n) => n.step).join(' ');
  const plain = hum([[null, 3], [0, 1], [null, 0.75], [4, 0.5], [2, 1.5], [null, 1]]).melody;
  check(same(plain, [{ step: 0, long: 8, rest: 6 }, { step: 4, long: 4, rest: 0 }, { step: 2, long: 12, rest: 0 }]), `three notes, one pause: ${JSON.stringify(plain)}`);
  check(same(plain, hum([[null, 3], [0, 1], [null, 0.75], [4, 0.5], [2, 1.5], [null, 1]], 24).melody), 'the same at 24 frames per second');
  check(steps(hum([[0, 1], [1, 0.05], [2, 0.08], [4, 1]]).melody) === '0 4', 'a slide from one note to another leaves out those in between');
  check(steps(hum([[0, 0.6], [1, 0.08], [0, 0.6]]).melody) === '0', 'and a short waver is no note at all');
  check(secondsOf(plain) === 3.75 && same(startsOf(plain), [0, 1.75, 2.25]), 'it knows how long the tune takes, and when each note begins');
  const quiet = hum([[null, 60]]), mid = hum([[0, 1], [null, T.ends - 0.2]]), over = hum([[0, 1], [null, T.ends + 0.1]]), endless = hum(Array.from({ length: 80 }, (_, i): [number, number] => [i % 5, 0.3]));
  check(!quiet.begun && !quiet.done && quiet.melody.length === 0 && !mid.done && over.done, 'it waits for the first note as long as it takes, and notices when the tune is over');
  check(endless.done && endless.melody.length <= T.notes, `someone who never stops gets ${endless.melody.length} notes`);
  // With keys and eyes: the key is down for so many seconds, up for so many, and the eyes look so many degrees up.
  const play = (parts: [down: number, up: number, look: number][], nimble = true): Ear => {
    const ear = new Ear(), throat = new Humming(), dt = 1 / 60; let note: number | null = null;
    throat.nimble = nimble;
    const frame = (wish: boolean, look: number) => { throat.update(dt, wish); note = throat.active ? noteAt(look, note) : null; ear.hear(note, dt); };
    for (const [down, up, look] of parts) { for (let t = 0; t < down - 1e-6; t += dt) frame(true, look); for (let t = 0; t < up - 1e-6; t += dt) frame(false, look); }
    return ear;
  };
  const { voice: V } = CONFIG.gift, deg = (i: number) => (i - (V.notes.length - 1) / 2) * V.deg;
  const quick = play([[0.2, 0.15, 0], [0.2, 0.15, 0], [0.2, 0.15, 12], [0.2, 0.15, 12], [0.2, 0.15, 18], [0.2, 0.15, 18], [0.7, 0.3, 12]]).melody;
  check(quick.length === 7 && new Set([0, 1].map((i) => quick[i].step)).size === 1 && quick[2].step === quick[6].step && quick[4].step > quick[2].step && quick[2].step > quick[0].step, `seven quick notes are seven notes, and the same look is the same note: ${steps(quick)}`);
  check(quick.slice(0, 6).every((n) => n.long <= 2) && quick[6].long >= 5, `short ones stay short: ${quick.map((n) => n.long * T.beat).join(', ')} s`);
  check(V.notes.every((n, i) => noteAt(deg(i)) === n && n >= T.steps[0] && n <= T.steps[1] && (i === 0 || n > V.notes[i - 1])) && noteAt(-90) === V.notes[0] && noteAt(90) === V.notes.at(-1), `${V.notes.length} notes between ${deg(0)} and ${deg(V.notes.length - 1)} degrees, all of which fit into a link`);
  let flips = 0, now: number | null = null;
  for (let i = 0; i < 600; i++) { const next = noteAt(V.deg * (0.5 + 0.12 * Math.sin(i * 0.7)), now); if (now !== null && next !== now) flips++; now = next; }
  check(flips === 0, 'an unsteady look between two notes stays on one of them');
  let off = 0, odd = 0;
  for (let i = 0; i < 400; i++) {
    const parts: [number | null, number][] = []; let last: number | null = null;
    for (let k = 0; k < 24; k++) { let s: number | null = rnd() < 0.25 ? null : upTo(20) - 6; if (s === last) s = null; if (s === last) continue; parts.push([s, 0.02 + rnd() * 1.4]); last = s; }
    const ear = hum(parts, 30 + upTo(60)), m = ear.melody;
    if (recallMelody(m).length !== m.length) odd++;
    const o = openLink(linkOf({ kind: 'bell0', own: 0, hue: 0, melody: m }, PAGE));
    if (!o || !('gift' in o) || !same(o.gift.melody, m)) off++;
  }
  check(odd === 0 && off === 0, `400 wild tunes all fit into a link (${odd + off} do not)`);
}

// ------------------------------------------------------------ 4. what is kept
{
  const base = { x: 1, y: 11, z: 30, yaw: 1, hue: 0.3, own: 0.5, age: 100 }, melody = tune(5), back = (s: object) => recall([{ kind: 'bell0', ...base, ...s }], plan.kinds, 0)[0];
  check(same(back({ melody, gift: true }), { kind: 'bell0', ...base, melody, gift: true }), 'a plant keeps its tune, and that it came from a friend');
  check(same(back({}), { kind: 'bell0', ...base }), 'a plant from before is what it was');
  const bad: unknown[] = ['x', 7, null, {}, [{ step: 99, long: 1, rest: 0 }], [{ step: 0, long: 0, rest: 0 }], [{ step: 0.5, long: 1, rest: 0 }], [null], tune(T.notes + 1), [{ step: '0', long: 1, rest: 0 }]];
  check(bad.every((m) => same(back({ melody: m, gift: 'yes' }), { kind: 'bell0', ...base })), 'a damaged tune is left out, and the plant stays');
  check(recallTrait({ own: 0.4, hue: 0.2, melody, gift: true, more: 1 }) !== null && [null, undefined, 1, 'a', {}, { own: 2, hue: 0 }, { own: NaN, hue: 0.1 }].every((t) => recallTrait(t) === null), 'the same goes for the seed in the hand');
  check(dear({ own: 0, hue: 0, gift: true }) && dear({ own: 0, hue: 0, melody }) && !dear({ own: 0, hue: 0 }) && !dear({ own: 0, hue: 0, melody: [] }) && !dear(null), 'only gifts and plants with a tune need special care');
}

// ------------------------------------------------------------ 5. never lost
{
  const garden = new Garden(gardenPlan, land, physics, null as never), camera = new PerspectiveCamera(62, 16 / 9, 0.1, 100), planted: Sown[] = [], sung: number[] = [];
  const make = () => {
    const seeds = new Seeds({} as never), world = {
      physics, garden, seeds, land, night: 0, dark: 0, submerged: null, deep: { inside: false }, water: { levelAt: (x: number, z: number) => watercourse().surface(x, z)?.y ?? -Infinity, splash: () => {} },
      floor: { touch: () => {} }, hueAt: () => new Color(1, 1, 1), plantsNear: () => [], stones: { at: () => -1 }, trees: [], cave: { inside: false }, finds: new Finds((x, z) => land.height(x, z)), skyRocks: { find: () => null }, pipes: { find: () => null }, yearTree: { find: () => null }, dreams: { find: () => null }, lilies: { find: () => null, wave: () => {} }, wildlife: { cradle: { find: () => null }, hit: () => null }, lamps: freshLamps(), rim: { reachLamp: () => null }, crown: { find: () => null }, leafSeed: { find: () => null }, firstDay: { find: () => null },
      planting: { kinds: plan.kinds, singers: [], refuse: (_: string, at: { x: number; z: number }) => (land.fertility(at.x, at.z) < CONFIG.planting.soil ? 'bare' : null), plant: (s: Sown) => { planted.push(s); }, owns: () => false },
    } as unknown as World;
    const sound = { hush: () => {}, recall: (m: Melody) => { sung.push(m.length); return () => {}; } } as unknown as Soundscape, touching = new Touching(world, undefined), gifts = new Gifts(world, sound);
    touching.onAstray = (what) => gifts.await(what);
    return { seeds, touching, gifts, world };
  };
  const air = { height: (x: number, z: number) => land.height(x, z), gust: () => 0.5, direction: { x: 0.8, y: 0.6 }, strength: 1 }, W = CONFIG.gift.waits;
  const { seeds, touching, gifts } = make();
  const look = (at: { x: number; y: number; z: number }) => { camera.lookAt(at.x, at.y, at.z); camera.updateMatrixWorld(); };
  const run = (seconds: number, step = 1 / 30) => { for (let t = 0; t < seconds; t += step) { seeds.update(step, 0, air, camera); const e = camera.matrixWorld.elements, ahead = { x: -e[8], y: -e[9], z: -e[10] }; touching.update(step, camera.position, ahead, physics.distance(camera.position, ahead, 80) ?? 80, false); touching.fly(step); gifts.update(step, camera.position, true); } };
  const all = Array.from({ length: W.most }, () => ({ ...some(), melody: tune(4) })), open = (g: Gift) => gifts.receive(openLink(linkOf(g, PAGE))!);
  check(open(all[0]) === 'new' && gifts.waiting === 1, 'a gift arrives');
  check(open(all[0]) === 'waiting' && gifts.waiting === 1, 'and the same link does not bring it twice');
  const before = JSON.stringify(gifts.kept);
  check(gifts.receive(decode('nonsense')) === 'broken' && gifts.receive({ gift: { ...all[1], kind: 'hero' }, code: 'x' }) === 'broken' && JSON.stringify(gifts.kept) === before, 'a damaged link changes nothing');
  check(all.slice(1).every((g) => open(g) === 'new') && gifts.waiting === W.most && open(some()) === 'full' && gifts.waiting === W.most, `${W.most} can wait side by side, and there is no room for another`);
  const spots = seeds.lying.filter((s) => s.dear).map((s) => ({ ...s })), apart = Math.min(...spots.flatMap((a, i) => spots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z)))), spawn = CONFIG.world.spawn, far = Math.max(...spots.map((s) => Math.hypot(s.x - spawn.x, s.z - spawn.z))), 
    steep = Math.max(...spots.flatMap((s) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => Math.abs(land.height(s.x + Math.cos(i * 0.785) * 0.9, s.z + Math.sin(i * 0.785) * 0.9) - land.height(spawn.x, spawn.z)))));
  check(apart > 0.8 && far < 6 && steep < 1, `they float at least ${apart.toFixed(2)} m from each other, within ${far.toFixed(1)} m of the starting point, on ground that is level to ${steep.toFixed(2)} m around all of them`);
  run(600);
  check(gifts.waiting === W.most, 'after ten minutes all of them are still there');

  // Catch the first one, throw it onto bare rock, and go away.
  const first = seeds.lying.find((s) => s.dear)!, trait = first.dear!.trait as Trait, ground = land.height(first.x, first.z);
  camera.position.set(first.x, ground + CONFIG.player.eyeHeight, first.z + 1.7);
  look(first);
  run(0.5);
  check(touching.reach?.kind === 'seed', 'it is within reach of a hand');
  sung.length = 0;
  touching.press();
  check(touching.carried === first.dear!.kind && same(touching.trait, trait) && gifts.waiting >= W.most - 1, 'and it stays the seed of this one plant in the hand');
  run(1);
  check(gifts.waiting === W.most - 1 && gifts.kept.waiting.length === W.most - 1, 'where it no longer waits');
  let bare = { x: 0, z: 0, y: 0 };
  search: for (let x = -30; x < 30; x += 0.7) for (let z = 0; z < 40; z += 0.7) {
    const h = land.height(x, z), flat = Math.max(...[[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].map(([dx, dz]) => Math.abs(land.height(x + dx, z + dz) - h))) < 0.12;
    if (flat && land.fertility(x, z) < CONFIG.planting.soil * 0.4 && (watercourse().surface(x, z)?.y ?? -99) < h - 0.2 && Math.abs((physics.groundHeight(x, z) ?? 0) - h) < 0.05) { bare = { x, y: h, z }; break search; }
  }
  camera.position.set(bare.x, bare.y + 1.6, bare.z + 2.2);
  look(bare);
  run(0.5);
  touching.press();
  run(3);
  check(touching.carried === null && gifts.kept.waiting.length === W.most && planted.length === 0, 'thrown onto bare ground, it lies there and is not forgotten');
  // The page closes, and opens again.
  const next = make();
  next.gifts.restore(JSON.parse(JSON.stringify(gifts.kept)));
  check(next.gifts.waiting === W.most && next.seeds.heirlooms.some((h) => same(h.trait, trait)), 'on the next visit it waits with the others');
  check(next.gifts.receive(openLink(linkOf(all[3], PAGE))!) === 'waiting', 'and old links are still known');
  run(CONFIG.planting.flight.lies + 5);
  check(gifts.waiting === W.most && seeds.heirlooms.some((h) => same(h.trait, trait)), 'if nobody picks it up, it returns to the others by itself');

  // Plant it.
  touching.carry(first.dear!.kind, undefined, trait);
  camera.position.set(spawn.x, land.height(spawn.x, spawn.z) + 1.6, spawn.z);
  let green = false;
  for (let a = 0; a < 6.3 && !green; a += 0.3) for (const d of [1.3, 1.6, 2]) { const x = spawn.x + Math.sin(a) * d, z = spawn.z + Math.cos(a) * d; if (green) break; look({ x, y: land.height(x, z), z }); run(0.12); green = touching.reach?.kind === 'soil' && !touching.reach.why; }
  touching.press();
  check(green && touching.rooting.length === 1 && planted.length === 0, 'for a moment it is neither in the hand nor planted, but still known');
  run(1);
  const [grown] = planted;
  check(planted.length === 1 && touching.rooting.length === 0 && grown.own === trait.own && grown.hue === trait.hue && grown.gift === true && same(grown.melody, trait.melody), 'then it grows into the plant of the friend, with its tune');
  gifts.restore({ waiting: [{ kind: 'hero', trait }, { kind: 'bell0', trait: { own: 5 } }, null, 7, { kind: 'bell0', trait: { own: 0.5, hue: 0.5, gift: true } }], known: [1, null, 'abc'] });
  check(gifts.waiting === 1 && same(gifts.kept.known, ['abc']), 'from a damaged list, only what is sound comes back');
  gifts.restore(undefined);
  check(gifts.waiting === 0 && seeds.heirlooms.length === 0, 'and a forest from before has none');
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
