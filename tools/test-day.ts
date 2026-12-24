// Checks the day cycle without a browser: length, hold, the sun's path, and that nothing jumps.
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../src/config.ts';
import { between, DayClock, emptyLight, keyHours, lightAt, sunAt, sunIsLamp } from '../src/world/day.ts';

let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const D = CONFIG.day, deg = 180 / Math.PI;

check(keyHours.every((h, i) => h >= 0 && h < 24 && (i === 0 || h > keyHours[i - 1])), `${keyHours.length} table entries in order`);

const clock = new DayClock(5);
let seconds = 0, turned = 0, last = clock.hour;
while (turned < 24) { clock.advance(1 / 60); turned += (clock.hour - last + 24) % 24; last = clock.hour; seconds += 1 / 60; }
check(Math.abs(seconds - D.minutes * 60) < 1, `one day takes ${(seconds / 60).toFixed(2)} minutes`);
clock.held = true;
const before = clock.hour;
for (let i = 0; i < 600; i++) clock.advance(1 / 60);
check(clock.hour === before, 'holding stops the clock');
clock.shift(-30);
check(clock.hour >= 0 && clock.hour < 24, 'moving time backwards past midnight stays in range');

const p = new Vector3(), elevation = (h: number) => Math.asin(sunAt(h, p).y) * deg;
check(Math.abs(elevation(D.sunrise)) < 0.1 && Math.abs(elevation(D.sunset)) < 0.1, 'the sun meets the horizon at sunrise and sunset');
check(Math.abs(Math.max(...Array.from({ length: 240 }, (_, i) => elevation(i / 10))) - D.sun.noonElevationDeg) < 0.5, `highest at ${D.sun.noonElevationDeg} degrees`);
check(elevation(0) < -20, `deep below the horizon at midnight (${elevation(0).toFixed(0)} degrees)`);

// Walk through the day in steps of one tenth of a second.
const step = (24 / (D.minutes * 60)) * 0.1, a = emptyLight(), b = emptyLight(), q = new Vector3();
let worst = 0, worstName = '', swing = 0, atSwitch = 0;
for (let h = 0; h < 24; h += step) {
  lightAt(h, a); lightAt(h + step, b);
  for (const n of ['brightness', 'power', 'exposure', 'mist', 'stars', 'waves'] as const) { const j = Math.abs(a[n] - b[n]); if (j > worst) { worst = j; worstName = `${n} at ${h.toFixed(1)}`; } }
  swing = Math.max(swing, sunAt(h, p).angleTo(sunAt(h + step, q)) * deg);
  if (sunIsLamp(h) !== sunIsLamp(h + step)) atSwitch = Math.max(atSwitch, a.power, b.power);
}
check(worst < 0.012, `largest change in 0.1 s: ${worst.toFixed(4)} (${worstName})`);
check(swing < 0.1, `the sun moves at most ${(swing * 10).toFixed(2)} degrees per second`);
check(atSwitch < 0.001, `the lamp is dark when it changes from sun to planet (${atSwitch.toExponential(1)})`);
const m = between(23.99), n = between(0.01);
check(m.to === n.from && m.share > 0.99, 'midnight joins up');

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
