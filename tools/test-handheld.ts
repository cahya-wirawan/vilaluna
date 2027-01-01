// Headless check of what makes the game work on phones and tablets: node tools/test-handheld.ts
//  1. What fingers mean: walk, look, tap, stay, zoom, and all of it at once.
//  2. The picture gets smaller when that helps, and goes back when it doesn't.
//  3. The guide has words for fingers wherever it speaks of keys.
//  4. The lightest picture is the lightest in everything.
//  5. A page that somebody leaves gives all of its graphics memory back.
import { readFileSync } from 'node:fs';
import { CONFIG } from '../src/config.ts';
import { begin } from '../src/core/quality.ts';
import { DynamicResolution } from '../src/core/resolution.ts';
import type { StatsSample } from '../src/core/stats.ts';
import { TOUCH_WORDS } from '../src/guide/touchWords.ts';
import { Fingers, type Spot } from '../src/player/fingers.ts';
import { Holdings, writeTogether } from '../src/rendering/holdings.ts';

let failures = 0;
const report = (ok: boolean, text: string) => { if (!ok) failures++; console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); };
const F = CONFIG.fingers;

console.log('\ngraphics memory');
{
  let held = 0, ended = 0;
  const device = { createBuffer: (size: number) => { held += size; let left = size; return { destroy: () => { held -= left; left = 0; } }; }, destroy: () => { ended++; } }, holdings = new Holdings(device);
  const buffers = [5, 7, 11, 13].map((size) => device.createBuffer(size));
  report(held === 36 && holdings.count === 4, 'the page knows what it has asked for');
  buffers[1].destroy();
  report(held === 29 && holdings.count === 3, 'and what it has already given back');
  holdings.release();
  report(held === 0 && holdings.count === 0 && ended === 1, 'when it is left, nothing stays behind');
  holdings.release();
  report(held === 0 && ended === 1, 'and leaving twice does no harm');
  const written: string[] = [], backend = { updateBinding: (b: { updateRanges: { start: number; count: number }[] }) => { written.push(b.updateRanges.map((r) => `${r.start}+${r.count}`).join(' ')); } };
  writeTogether(backend);
  backend.updateBinding({ updateRanges: [{ start: 4, count: 3 }, { start: 8, count: 3 }, { start: 20, count: 16 }] });
  backend.updateBinding({ updateRanges: [{ start: 8, count: 3 }] });
  backend.updateBinding({ updateRanges: [] });
  report(written.join(' | ') === '4+32 | 8+3 | ', 'values that change together are sent together, and nothing else is');
}

console.log('\nfingers');
{
  const make = (mirrored = false) => { const f = new Fingers(), taps: Spot[] = [], stays: Spot[] = []; f.size = { width: 800, height: 400 }; f.mirrored = mirrored; f.onTap = (at) => taps.push(at); f.onHand = (at) => stays.push(at); return { f, taps, stays }; };
  /** A finger that moves in small steps. */
  const slide = (f: Fingers, id: number, from: Spot, dx: number, dy: number, steps = 20) => { for (let i = 1; i <= steps; i++) f.move(id, from.x + (dx * i) / steps, from.y + (dy * i) / steps); };
  const LEFT = { x: 150, y: 280 }, RIGHT = { x: 600, y: 200 };
  {
    const { f, taps, stays } = make();
    f.down(1, RIGHT.x, RIGHT.y, 0); f.update(0.1); f.move(1, RIGHT.x + 4, RIGHT.y - 3); f.up(1); f.update(0.5);
    report(taps.length === 1 && stays.length === 0 && f.drag.x === 0, 'a short tap that trembles a little is a tap, and does not turn the view');
    f.down(1, LEFT.x, LEFT.y, 1); f.up(1);
    report(taps.length === 2 && !f.stick, 'a tap on the side that walks is a tap as well');
    f.down(1, RIGHT.x, RIGHT.y, 2); f.lost(1);
    report(taps.length === 2 && f.count === 0, 'a finger that the browser takes away was no tap');
  }
  {
    const { f, taps } = make();
    f.down(1, LEFT.x, LEFT.y, 0); slide(f, 1, LEFT, 0, -F.stick.radius);
    report(f.stick !== null && f.stick.y > 0.98 && Math.abs(f.stick.x) < 1e-6 && !f.stick.brisk, 'up is ahead, at full pace at the edge of the ring');
    slide(f, 1, { x: LEFT.x, y: LEFT.y - F.stick.radius }, 0, -F.stick.radius * 0.7);
    report(f.stick!.brisk && f.stick!.y <= 1, 'pushed further, it walks faster');
    slide(f, 1, { x: LEFT.x, y: LEFT.y - F.stick.radius * 1.7 }, 0, -200);
    const { base } = f.stick!, away = base.y - (LEFT.y - F.stick.radius * 1.7 - 200);
    report(Math.abs(away - F.stick.radius * F.stick.leash) < 0.01, 'the ring follows a thumb that goes on');
    f.move(1, base.x, base.y + F.stick.radius);
    report(f.stick!.y < -0.98, 'so that turning back works at once');
    f.move(1, f.stick!.base.x + F.stick.radius * F.stick.dead * 0.9, f.stick!.base.y);
    report(f.stick!.x === 0 && f.stick!.y === 0, 'close to its middle, one stands still');
    f.up(1);
    report(f.stick === null && taps.length === 0, 'the ring goes with the thumb');
  }
  {
    const { f } = make();
    let most = 0;
    for (let i = 0; i < 3000; i++) { if (i % 60 === 0) { f.clear(); f.down(1, LEFT.x, LEFT.y, 0); } f.move(1, LEFT.x + (Math.random() - 0.5) * 500, LEFT.y + (Math.random() - 0.5) * 500); if (f.stick) { most = Math.max(most, Math.hypot(f.stick.x, f.stick.y), Math.hypot(f.stick.knob.x - f.stick.base.x, f.stick.knob.y - f.stick.base.y) / F.stick.radius); } }
    report(most <= 1 + 1e-9, 'whatever the thumb does, nobody walks faster than at full pace, and the knob stays in its ring');
  }
  {
    const { f, stays } = make();
    f.down(1, RIGHT.x, RIGHT.y, 0); slide(f, 1, RIGHT, 60, -30);
    report(f.drag.x > 60 - F.slop * 2.2 && f.drag.x <= 60 && f.drag.y < 0, `dragging turns the view by nearly all of the way (${f.drag.x.toFixed(0)} of 60 pixels)`);
    f.endFrame(); f.update(3);
    report(f.drag.x === 0 && stays.length === 0 && !f.hand, 'a finger that looks around does not touch anything when it rests');
    f.up(1);
    f.down(2, LEFT.x, F.stick.top * 400 - 20, 4); slide(f, 2, { x: LEFT.x, y: F.stick.top * 400 - 20 }, 40, 0);
    report(!f.stick && f.drag.x > 20, 'in the sky, the left thumb looks around too');
  }
  {
    const { f, taps, stays } = make();
    f.down(1, RIGHT.x, RIGHT.y, 0); f.update(F.stays - 0.05);
    report(stays.length === 0, 'a hand takes a moment to stay');
    f.update(F.stays + 0.05); f.move(1, RIGHT.x + F.slop * 1.5, RIGHT.y);
    report(stays.length === 1 && f.hand !== null && f.hand.x > RIGHT.x && f.drag.x === 0, 'then it touches for as long as it is there, and may tremble');
    f.up(1);
    report(f.hand === null && taps.length === 0, 'and lets go without a tap');
    f.down(1, RIGHT.x, RIGHT.y, 5); f.update(6); slide(f, 1, RIGHT, 90, 0);
    report(f.hand === null && f.drag.x > 40, 'one that moves on wants to look around');
  }
  {
    const { f, taps } = make();
    f.down(1, LEFT.x, LEFT.y, 0); slide(f, 1, LEFT, 0, -40); f.down(2, RIGHT.x, RIGHT.y, 0.2); slide(f, 2, RIGHT, -50, 0); f.down(3, RIGHT.x - 60, RIGHT.y + 40, 0.4); f.up(3);
    report(f.stick !== null && f.stick.y > 0.5 && f.drag.x < -30 && taps.length === 1, 'walking, looking and tapping go together');
    f.down(4, LEFT.x + 40, LEFT.y, 0.6); slide(f, 4, { x: LEFT.x + 40, y: LEFT.y }, 30, 0); f.up(1);
    report(f.stick === null, 'there is only one stick, and it belongs to the finger that began it');
  }
  {
    const { f } = make(), A = { x: 500, y: 200 }, B = { x: 560, y: 200 };
    f.down(1, A.x, A.y, 0); f.down(2, B.x, B.y, 0); for (let i = 1; i <= 20; i++) { f.move(1, A.x - i * 2, A.y); f.move(2, B.x + i * 2, B.y); }
    report(f.pinch > 1.3, `two fingers that move apart zoom in (${f.pinch.toFixed(2)})`);
    const wide = f.pinch; slide(f, 1, { x: A.x - 40, y: A.y }, 60, 0);
    report(f.pinch < wide, 'and out again');
    f.endFrame();
    report(f.pinch === 1, 'once per frame');
  }
  {
    const { f } = make(true);
    f.down(1, 650, 280, 0); slide(f, 1, { x: 650, y: 280 }, 0, -40);
    report(f.stick !== null, 'left-handed: the right side walks');
    f.down(2, 150, 280, 0); slide(f, 2, { x: 150, y: 280 }, 40, 0);
    report(f.drag.x > 20, 'and the left side looks');
  }
}

console.log('\nthe size of the picture');
{
  const D = CONFIG.dynamicResolution, sample = (fps: number, gpuMs: number | null = null) => ({ fps, low: fps, gpuMs, cpuMs: 5, drawCalls: 1, triangles: 1 }) as StatsSample;
  /** Plays for so many seconds. `speed`: frames per second at this scale. Returns the scales it had. */
  const play = (r: DynamicResolution, seconds: number, speed: (scale: number) => number) => { const had: number[] = []; for (let t = 0; t < seconds; t += 0.5) { r.update(sample(speed(r.scale)), 0.5); had.push(r.scale); } return had; };
  const many = new DynamicResolution(), a = play(many, 40, (s) => Math.min(60, 40 / s ** 2));
  report(many.scale < 0.95 && many.scale > D.minScale, `where pixels hold the frames up, fewer of them help (${many.scale.toFixed(1)})`);
  report(Math.min(...a) >= D.minScale - 1e-9, 'it never gets smaller than allowed');
  const saver = new DynamicResolution(), b = play(saver, 60, () => 30), low = b.filter((s) => s < 0.99).length / 2;
  report(saver.scale > 0.99 && low < 9, `a phone that saves its battery at 30 frames gets its sharp picture back (after ${low} s)`);
  const c = play(saver, 600, () => 30), less = c.filter((s) => s < 0.99).length / 2;
  report(less < 45, `and is seldom bothered again (${less} s of the next 600)`);
  const slow = new DynamicResolution(); play(slow, 60, (s) => 22 / s);
  report(slow.scale <= D.minScale + 1e-9, 'where it helps, but not enough, the small picture stays');
  const fast = new DynamicResolution(); play(fast, 60, () => 60);
  report(fast.scale === 1, 'nothing happens while all is well');
}

console.log('\nwords for fingers');
{
  const tour = readFileSync(new URL('../src/guide/tour.ts', import.meta.url), 'utf8'), said = [...tour.matchAll(/say(?:\(|: )'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
  const about = (s: string) => /\bkeys?\b|\bclick|\bmouse\b|\bpress\b|PNG|this one as well|this one turns/i.test(s), missing = said.filter((s) => about(s) && !(s in TOUCH_WORDS) && !/gamepad/i.test(s)), stray = Object.keys(TOUCH_WORDS).filter((s) => !said.includes(s)), still = Object.values(TOUCH_WORDS).filter((s) => /\bkeys?\b|\bclick|\bmouse\b|\bpress\b/i.test(s));
  report(said.length > 100, `the guide says ${said.length} sentences`);
  report(missing.length === 0, `each one about keys has a version for fingers${missing.length ? `: ${missing.join(' | ')}` : ''}`);
  report(stray.length === 0, `each version belongs to a sentence that is still said${stray.length ? `: ${stray.join(' | ')}` : ''}`);
  report(still.length === 0, `none of them speaks of keys${still.length ? `: ${still.join(' | ')}` : ''}`);
}

console.log('\nthe lightest picture');
{
  const { light, low } = CONFIG.quality.presets, more = (['maxPixels', 'shadowMapSize', 'shadowCascades', 'shadowDistance', 'anisotropy', 'lodScale', 'occlusionSamples', 'mistSteps', 'bloomScale', 'moths', 'rainDrops', 'triangles', 'leaves', 'skyLight', 'carving'] as const).filter((k) => light[k] > low[k]);
  report(more.length === 0 && light.skipMips >= low.skipMips && !light.msaa && !light.refraction && light.reflection === 0, `it asks for less than Low, or the same, in everything${more.length ? `: not in ${more.join(', ')}` : ''}`);
}

console.log('\na level that is too much for a device');
{
  const visit = (left: string | null, heavy: string | null, wanted: 'light' | 'low' | 'medium' = 'low') => begin(wanted, left, heavy), same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  report(same(visit(null, null), { name: 'low', fellBack: false, heavy: null }), 'nothing is remembered where nothing has happened');
  const once = visit('low', null), again = visit(null, once.heavy), twice = visit('low', again.heavy), later = visit(null, twice.heavy);
  report(once.name === 'light' && once.fellBack && again.name === 'low' && !again.fellBack, 'after one visit that ended too early, a lighter picture comes once');
  report(twice.name === 'light' && later.name === 'light' && !later.fellBack && visit(null, later.heavy).name === 'light', 'after the second one it stays, and is not mentioned each time');
  report(visit(null, 'low 2').name === 'light', 'an error about memory is enough by itself');
  report(visit(null, 'low 2', 'medium').name === 'medium' && visit(null, 'medium 2').name === 'low', 'it only counts for the level that failed');
  report(visit('light', null).name === 'light' && visit('light', null).heavy === null && visit('light', null, 'light').name === 'light', 'there is nothing below the lightest one');
  report(['', 'low', 'low x', 'low -3', 'low NaN', '{}', 'low 1e9 2'].every((h) => ['low', 'light'].includes(visit(null, h).name)) && visit(null, 'low x').name === 'low', 'broken notes do no harm');
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
