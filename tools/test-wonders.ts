// Rare days and nights, without a browser: node tools/test-wonders.ts
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { DayClock, eclipsed, emptyLight, lightAt, sunAt } from '../src/world/day.ts';
import { onPlanet } from '../src/world/planet.ts';
import { isWonder, wonderOn, Wonders, type Wonder } from '../src/world/wonders.ts';

let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const W = CONFIG.wonders, deg = 180 / Math.PI, HOUR = (CONFIG.day.minutes * 60) / 24, STEP = 0.1 / HOUR; // hours in a tenth of a second

{ // The calendar
  const days = Array.from({ length: 6000 }, (_, d) => wonderOn(d)), at = days.flatMap((k, d) => (k ? [{ k, d }] : []));
  let gapLeast = 99, gapMost = 0, twice = 0, uneven = 0;
  for (let i = 1; i < at.length; i++) { const gap = at[i].d - at[i - 1].d; gapLeast = Math.min(gapLeast, gap); gapMost = Math.max(gapMost, gap); if (at[i].k === at[i - 1].k) twice++; }
  for (let r = 0; r < 1000; r++) if (new Set(days.slice(r * 6, r * 6 + 6).filter(Boolean)).size !== 3 || days.slice(r * 6, r * 6 + 6).filter(Boolean).length !== 3) uneven++;
  check(uneven === 0, 'each of the three comes once in six days');
  check(gapLeast >= 1 && gapMost <= 3 && twice === 0, `${gapLeast} to ${gapMost} days from one to the next, and never the same one twice in a row`);
  const starts = new Map<string, number>();
  for (let r = 1; r < 1000; r++) { const k = days.slice(r * 6, r * 6 + 6).filter(Boolean).join(); starts.set(k, (starts.get(k) ?? 0) + 1); }
  check(starts.size === 6 && Math.min(...starts.values()) > 80, `all ${starts.size} orders of them come up, the rarest ${Math.min(...starts.values())} times in 1000`);
  check(wonderOn(-1) === null && isWonder('stars') && !isWonder('rain') && !isWonder(null), 'nothing before the first day, and no unknown kinds');
}
{ // Days are counted both ways
  const c = new DayClock(9.6);
  for (let i = 0; i < 500; i++) c.shift(0.37);
  const far = c.day * 24 + c.hour;
  for (let i = 0; i < 500; i++) c.shift(-0.37);
  check(Math.abs(far - 9.6 - 185) < 1e-6 && c.day === 0 && Math.abs(c.hour - 9.6) < 1e-6, 'turning the time ahead and back counts the same days');
}
/** Runs from one hour of a day on, and gives every tenth of a second to `look`. */
const run = (w: Wonders, c: DayClock, hours: number, look: () => void) => { for (let h = 0; h < hours; h += STEP) { c.shift(STEP); w.update(); look(); } };
const clockAt = (day: number, hour: number) => { const c = new DayClock(hour); c.day = day; return c; };

{ // The day of an eclipse, with the nights before and after it
  const day = W.first.indexOf('eclipse'), c = clockAt(day - 1, 15), w = new Wonders(c), p = new Vector3(), was = new Vector3(), light = emptyLight(), last = emptyLight();
  sunAt(c.hour, was, w.low); eclipsed(lightAt(c.hour, last), w.sunlight, w.dark);
  let fastest = 0, highest = -90, hidden = 0, dark = 0, noon = 0, jump = 0, name = '', wrong = 0, begun = 0, ended = 0, litBehind = 0, dimmed = 0, midnightGap = 0;
  w.onBegin = (k) => { if (k === 'eclipse') begun++; else wrong++; };
  w.onEnd = () => { ended++; };
  run(w, c, 48, () => {
    sunAt(c.hour, p, w.low);
    fastest = Math.max(fastest, (p.angleTo(was) * deg) / 0.1);
    if (c.hour < 0.01 || c.hour > 23.99) midnightGap = Math.max(midnightGap, p.angleTo(was) * deg);
    was.copy(p);
    if (w.low > 0 && w.low < 1) highest = Math.max(highest, Math.asin(p.y) * deg);
    const { globe } = onPlanet(p);
    if (c.day === day && globe < 1 && c.hour > 6 && c.hour < 19) { hidden += 0.1; if (globe < 0.93 && w.sunlight > 0) litBehind++; }
    if (w.dark > 0.99) dark += 0.1;
    if (w.dark > 0.99) noon = Math.max(noon, Math.abs(c.hour - 12.5));
    if ((c.day !== day || c.hour < 9.5 || c.hour > 14.5) && (w.dark > 0 || w.sunlight < 1)) wrong++;
    if (w.dark === 0 && w.sunlight < 1) dimmed++;
    eclipsed(lightAt(c.hour, light), w.sunlight, w.dark);
    for (const n of ['brightness', 'power', 'exposure', 'mist', 'stars', 'waves', 'ambient'] as const) { const j = Math.abs(light[n] - last[n]); if (j > jump) { jump = j; name = `${n} at ${c.hour.toFixed(2)}`; } last[n] = light[n]; }
  });
  check(hidden > 50 && hidden < 65 && dark > 40, `the sun is behind the globe for ${hidden.toFixed(0)} s, and ${dark.toFixed(0)} s of that are fully dark`);
  check(noon < 1.2 && litBehind === 0, 'that happens around the middle of the day, and no light comes through the globe');
  check(highest < -4 && fastest < 1.2 && midnightGap < 0.12, `it changes its path while it is at least ${(-highest).toFixed(0)} degrees below the horizon, and never moves faster than ${fastest.toFixed(2)} degrees per second`);
  check(jump < 0.036, `the largest change of the light in 0.1 s: ${jump.toFixed(4)} (${name})`);
  check(wrong === 0 && begun === 1 && ended === 1, 'it begins and ends once, and touches no other hour or day');
  check(w.low < 1e-9, 'a day later the sun is back on its usual path');
}
{ // A usual day is as it was
  const c = clockAt(1, 0), w = new Wonders(c), p = new Vector3(), q = new Vector3(), a = emptyLight(), b = emptyLight();
  let off = 0;
  run(w, c, 21, () => { off = Math.max(off, sunAt(c.hour, p, w.low).distanceTo(sunAt(c.hour, q)), Math.abs(eclipsed(lightAt(c.hour, a), w.sunlight, w.dark).power - lightAt(c.hour, b).power), a.stars - b.stars, w.dark); });
  check(off < 1e-9, 'nothing changes on a usual day');
}
{ // Nights
  for (const kind of ['stars', 'bloom'] as const) {
    const c = clockAt(W.first.indexOf(kind), 12), w = new Wonders(c), told: string[] = [];
    let seconds = 0, most = 0, step = 0, last = 0, others = 0;
    w.onBegin = (k) => { told.push(k); };
    w.onEnd = (k) => { told.push(`end ${k}`); };
    run(w, c, 24, () => { const v = kind === 'stars' ? w.shower : w.bloom; step = Math.max(step, Math.abs(v - last)); last = v; most = Math.max(most, v); if (v > 0.5) seconds += 0.1; if ((kind === 'stars' ? w.bloom : w.shower) > 0 || w.dark > 0) others++; });
    check(most > 0.999 && last === 0 && others === 0 && told.join() === `${kind},end ${kind}`, `${kind}: ${seconds.toFixed(0)} s of one night, and nothing else at the same time`);
    check(step < 0.02, `${kind}: comes and goes slowly, at most ${(step * 1000).toFixed(0)} % in a second`);
  }
}
{ // Rain keeps away
  const hours = (kind: Wonder) => { const c = clockAt(W.first.indexOf(kind), 6), w = new Wonders(c); let bad = 0, fair = 0; run(w, c, 24, () => { if (w.fair) fair++; else if (w.dark > 0 || w.shower > 0 || w.bloom > 0) bad++; }); return { bad, hours: fair * STEP }; };
  const all = (['eclipse', 'stars', 'bloom'] as const).map(hours);
  check(all.every((h) => h.bad === 0 && h.hours < 10), `no natural rain while one goes on (${all.map((h) => h.hours.toFixed(1)).join(', ')} hours)`);
}
{ // The next visit
  const next = (day: number, hour: number) => new Wonders(clockAt(day, hour)).next, e = W.first.indexOf('eclipse'), s = W.first.indexOf('stars');
  check(next(e, 11) === e && next(e, 15) === e + 1 && next(s, 20) === s && next(s, 23.5) === s + 1 && next(s + 1, 2) === s + 1 && next(1, 10) === 2 && next(2, 3) === 2, 'the next visit begins with the next morning, but what one has missed comes again');
  const w = new Wonders(clockAt(1, 22)); w.only = 'stars'; w.update(); const on = w.shower; w.only = 'none'; w.update();
  check(on > 0 && w.shower === 0 && w.on(W.first.indexOf('eclipse')) === null, 'one of them can be called, or all of them kept away');
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
