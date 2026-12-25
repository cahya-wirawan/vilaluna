// Weather, harmony, humming and stored settings, without a browser: node tools/test-mood.ts
import { CONFIG } from '../src/config.ts';
import { Harmony } from '../src/audio/harmony.ts';
import { Humming } from '../src/player/humming.ts';
import { Weather } from '../src/world/weather.ts';

let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'fail'}  ${text}`); if (!ok) failed++; };
const DT = 1 / 30;

{ // Six hours of weather
  const w = new Weather();
  let rainy = 0, showers = 0, was = false, inside = true, jump = 0, before = 0, wetWhileDry = 0;
  for (let t = 0; t < 6 * 3600; t += DT) {
    w.update(DT);
    inside &&= w.rain >= 0 && w.rain <= 1 && w.wet >= 0 && w.wet <= 1;
    jump = Math.max(jump, Math.abs(w.rain - before)); before = w.rain;
    if (w.rain > 0.5) rainy += DT;
    if (w.rain > 0.5 !== was) { was = !was; if (was) showers++; }
    if (w.rain < 0.01 && w.wet > 0.3) wetWhileDry += DT;
  }
  const share = rainy / (6 * 3600);
  check(inside && jump < DT / CONFIG.rain.fadeSeconds + 1e-6, 'rain and wetness stay within 0 and 1, and never jump');
  check(share > 0.12 && share < 0.4 && showers > 20, `${showers} showers in six hours, ${(share * 100).toFixed(0)}% of the time`);
  check(wetWhileDry / showers > 60, `the ground stays wet for ${(wetWhileDry / showers).toFixed(0)} s after a shower`);
  w.mode = 'dry'; for (let t = 0; t < 300; t += DT) w.update(DT);
  check(w.rain === 0 && w.wet === 0, 'always dry means dry');
  check(w.toggle() && (w.update(1), w.rain > 0) && !w.toggle(), 'a key starts a shower and ends it again');
}
{ // Every note belongs to the scale of the hour
  const h = new Harmony(), names = new Set<string>();
  let foreign = 0, wrongWay = 0, far = 0;
  for (let hour = 0; hour < 24; hour += 0.1) {
    h.advance(hour); names.add(h.mode.name);
    for (let step = -9; step < 30; step++) {
      const semis = Math.round(Math.log2(h.pitch(step) / h.root) * 12), inOctave = ((semis % 12) + 12) % 12;
      if (!h.mode.steps.includes(inOctave)) foreign++;
      if (h.pitch(step + 1) <= h.pitch(step)) wrongWay++;
    }
    for (let step = -7; step < 22; step++) if (Math.abs(h.settle(step) - step) > 4) far++;
  }
  check(foreign === 0 && wrongWay === 0, `${names.size} moods (${[...names].join(', ')}), and no note outside their scales`);
  check(far === 0, 'a chord tone is always close by');
}
{ // One breath at a time
  const h = new Humming(), log: [string, number][] = [];
  let t = 0;
  h.onBegin = () => log.push(['begin', t]); h.onEnd = () => log.push(['end', t]);
  const run = (seconds: number, key: boolean) => { for (const until = t + seconds; t < until; t += DT) h.update(DT, key); };
  run(0.1, true); run(2, false);
  check(log.length === 2 && Math.abs(log[1][1] - 0.8) < 0.1, `a tap gives a whole note (${(log[1][1] - log[0][1]).toFixed(1)} s)`);
  run(9, true);
  check(log.length === 4 && Math.abs(log[3][1] - log[2][1] - CONFIG.hum.longest) < 0.1, 'holding the key gives one long breath, not two');
  run(1, false); run(1, true);
  check(log.length === 5, 'after letting go, the next one can begin');
}
{ // Damaged settings never break the start. These were kept under the first name of the game.
  const store = new Map<string, string>([['virelune.forest', 'old'], ['vilaluna.forest', 'new'], ['virelune.settings', JSON.stringify({ volume: { master: 7, music: 'loud' }, speed: null, fov: 200, headBob: 'yes', weather: 'snow', keys: { hum: ['KeyG', 5], sit: 'KeyX' } })]]);
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }, matchMedia: () => ({ matches: false }) });
  const { settings } = await import('../src/core/settings.ts'), v = settings.values;
  check(v.volume.master === 1 && v.volume.music === CONFIG.audio.volume.music && v.speed === 1 && v.fov === 85 && !v.headBob && v.weather === 'natural' && v.keys.hum.join() === 'KeyG' && v.keys.sit.join() === CONFIG.input.keys.sit.join(), 'damaged settings are repaired');
  const { storageKey } = await import('../src/core/storage.ts');
  check(store.has('vilaluna.settings') && !store.has('virelune.settings') && storageKey('forest') === 'vilaluna.forest' && store.get('vilaluna.forest') === 'new' && !store.has('virelune.forest'), 'what was kept under the old name moves to the new one, and never over something newer');
  settings.bind('sit', 'KeyW');
  check(settings.values.keys.sit[0] === 'KeyW' && !settings.values.keys.forward.includes('KeyW') && settings.values.keys.forward.length === 1, 'a key belongs to one action only');
  settings.reset();
  check(settings.values.keys.forward.join() === CONFIG.input.keys.forward.join() && JSON.parse(store.get('vilaluna.settings')!).speed === 1, 'reset brings everything back');
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
