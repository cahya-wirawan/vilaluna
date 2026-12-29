// The dreams without graphics: falling asleep and waking up, what one dreams, what lies there in the morning, how one drifts
// through the real canyon, and what the animals of the deep do in the sky.
import { CONFIG } from '../src/config.ts';
import { Drifting } from '../src/player/drifting.ts';
import { Glints } from '../src/wildlife/glints.ts';
import { Lanterns } from '../src/wildlife/lanterns.ts';
import { Moonwhale } from '../src/wildlife/moonwhale.ts';
import { SEA_WAY, SeaDream } from '../src/wildlife/seaDream.ts';
import { DREAMS, Dreams, isDream, KEEPSAKES, type Dream } from '../src/world/dreams.ts';
import { KEEPSAKE_SHAPES, PETAL, petal, STUFF, type Shape } from '../src/world/dreamShapes.ts';
import type { Bearing } from '../src/wildlife/skyway.ts';
import { CharacterBody } from '../src/world/physics.ts';
import { watercourse } from '../src/world/terrainShape.ts';
import { land, physics } from './testWorld.ts';

let failed = 0;
const check = (what: string, ok: boolean, detail = '') => { console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${detail && ` (${detail})`}`); if (!ok) failed++; };
type Place = { x: number; y: number; z: number };
const D = CONFIG.dreams, S = D.sleep, M = D.moves, DT = 1 / 60, RAD = Math.PI / 180, gap = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const night = { sitting: true, far: 3, night: true };

// ---------------------------------------------------------------- falling asleep, and waking up
{
  const d = new Dreams(), told: string[] = [];
  let shut = -1, back = -1;
  d.onDrowsy = () => told.push('drowsy');
  d.onBegin = (w) => { told.push(`begin ${w}`); shut = d.lids; };
  d.onEnd = (w, soft) => { told.push(`end ${w} ${soft}`); back = d.lids; };
  let t = 0, asleep = 0, jump = 0, was = 0, nods = 0, down = false, most = 0;
  const seen: string[] = [];
  for (; t < 220; t += DT) {
    d.update(DT, night);
    if (seen.at(-1) !== d.stage) seen.push(d.stage);
    if (d.stage === 'drowsy') { most = Math.max(most, d.lids); if (!down && d.lids > 0.15) { down = true; nods++; } if (d.lids < 0.05) down = false; }
    if (d.stage === 'dreams' && !asleep) asleep = t;
    jump = Math.max(jump, Math.abs(d.lids - was)); was = d.lids;
  }
  check('somebody who sits still among them falls asleep, dreams, and wakes up', seen.join() === 'awake,drowsy,sinks,dreams,rises,awake' && told.join() === 'drowsy,begin planet,end planet true', told.join(', '));
  check('it takes a while', asleep > S.after + S.drowsy && asleep < S.after + S.drowsy + 5, `${asleep.toFixed(0)} s`);
  check('the lids sink a few times before they close, and never jump', nods === S.nods && most < 0.9 && jump < 0.03, `${nods} times, up to ${most.toFixed(2)}`);
  check('nobody sees how they get there and back', shut > 0.999 && back > 0.999);
  check('the next dream needs another evening', seen.length === 6 && d.lids === 0);
  for (t = 0; t < 6; t += DT) d.update(DT, { ...night, sitting: false });
  for (t = 0; t < 45 && d.stage !== 'dreams'; t += DT) d.update(DT, night);
  check('whoever gets up and sits down again may sleep again', d.stage === 'dreams');
}
{
  const never = (who: Partial<typeof night>) => { const d = new Dreams(); for (let t = 0; t < 90; t += 0.1) d.update(0.1, { ...night, ...who }); return d.stage === 'awake'; };
  check('not on one\'s feet, not far from them, and not by day', never({ sitting: false }) && never({ far: S.within + 1 }) && never({ far: Infinity }) && never({ night: false }));
  // Getting up, at every moment until the dream is over.
  let jump = 0, bad = 0;
  for (let k = 1; k < 60; k++) {
    const d = new Dreams();
    let was = 0, began = 0, ended = 0;
    d.onBegin = () => began++;
    d.onEnd = () => ended++;
    for (let t = 0; t < S.after + 26; t += DT) {
      const up = t > S.after - 1 + k * 0.33;
      if (up && d.stage === 'dreams') d.wake();
      d.update(DT, { ...night, sitting: !up || d.away });
      jump = Math.max(jump, Math.abs(d.lids - was)); was = d.lids;
    }
    if (began !== ended || d.stage !== 'awake' || d.lids > 0.001) bad++;
  }
  check('one can get up at any moment, and the eyes open softly', bad === 0 && jump < 0.045, `at most ${(jump * 60).toFixed(1)} per second`);
  const d = new Dreams(); d.sleep(); const held = d.time; for (let i = 0; i < 1000; i++) d.update(0, night);
  check('a dream waits while time stands still', d.stage === 'dreams' && d.time === held);
  d.abort(); check('and can be taken back at once', d.stage === 'awake' && d.lids === 0 && !d.away && d.look === null);
}

// ---------------------------------------------------------------- what they dream, and what stays of it
const sleepFor = (d: Dreams, seconds: number): Dream => { d.sleep(); for (let t = 0; t < seconds; t += 0.05) d.update(0.05, night); d.wake(); for (let t = 0; t < 3; t += 0.05) d.update(0.05, night); return d.dream; };
{
  const d = new Dreams();
  check('without a deed they dream of the planet', d.next() === 'planet');
  d.live('sea'); check('after a dive, of the sea', d.next() === 'sea');
  d.live('small'); check('after a flight below a leaf, of being small', d.next() === 'small');
  d.live('sea'); d.live('sea'); check('the latest counts, and nothing counts twice', d.next() === 'sea' && d.day.join() === 'sea,small');
  check('a dream that was too short leaves nothing', sleepFor(d, D.keepsakes.counts - 1) === 'sea' && !d.leaves);
  check('but it comes back', d.next() === 'sea' && sleepFor(d, D.keepsakes.counts + 1) === 'sea' && d.leaves);
  const found: string[] = [], at = { x: 1, y: 2, z: 3 }, eye = { x: 1, y: 2.9, z: 4 }, see = (to: Place) => { const l = gap(to, eye); return { x: (to.x - eye.x) / l, y: (to.y - eye.y) / l, z: (to.z - eye.z) / l }; };
  d.onFound = (k) => found.push(k.dream);
  check('nothing to pick up where nothing lies', d.take() === null && d.find(eye, see(at), 99) === null);
  d.lay(at);
  check('what lies there can be found by looking at it', (d.find(eye, see({ ...at, y: 2.07 }), 99) ?? 0) > 1.2 && d.find(eye, { x: 0, y: 0, z: 1 }, 99) === null && d.find({ ...eye, z: 9 }, { x: 0, y: -0.14, z: -0.99 }, 99) === null);
  check('but not through a wall', d.find(eye, see({ ...at, y: 2.07 }), 0.4) === null);
  check('and is kept', d.take()?.dream === 'sea' && d.known.has('sea') && found.join() === 'sea' && d.lies === null && d.gone !== null && d.day.join() === 'small');
  for (let t = 0; t < D.keepsakes.rises + 0.2; t += 0.1) d.update(0.1, { ...night, sitting: false });
  check('it rises, and is gone', d.gone === null);
  d.live('sea'); check('what they have not dreamt yet comes first', d.next() === 'small');
  sleepFor(d, 30); d.lay(at); d.take(); d.day = []; sleepFor(d, 30); check('then all three are known', d.next() === 'planet' && !d.whole && (d.lay(at), d.take(), d.whole));
  sleepFor(d, 30); check('and leave nothing twice', !d.leaves);
  d.live('sea'); check('from then on the day decides', d.next() === 'sea' && sleepFor(d, 30) === 'sea' && d.next() === 'planet');
  d.only = 'small'; check('the guided walk can ask for one', d.next() === 'small');
}
{
  const d = new Dreams(), odd: unknown[] = [null, undefined, 3, 'sea', [], {}, { known: 'sea' }, { known: [1, null, 'x', {}], day: 7 }, { known: { length: 2, 0: 'sea' } }];
  check('broken data does no harm', odd.every((o) => { d.restore(o); return d.known.size === 0 && d.day.length === 0 && d.next() === 'planet'; }));
  d.restore({ known: ['sea', 'sea', 'whale'], day: ['small', 'planet', 'nowhere'] }); const once = JSON.stringify(d.kept), e = new Dreams(); e.restore(JSON.parse(once));
  check('what was saved comes back', once === '{"known":["sea"],"day":["small"]}' && JSON.stringify(e.kept) === once, once);
  check('all of them have names', DREAMS.every((k) => isDream(k) && KEEPSAKES[k].length > 8) && !isDream('nightmare') && !isDream(null));
}

// ---------------------------------------------------------------- drifting through the real canyon
const water = (at: Place) => watercourse().surface(at.x, at.z)?.y ?? -Infinity, eyes = CONFIG.player.eyeHeight;
const drifter = (dream: Dream, at?: Place) => {
  const body = new CharacterBody(physics), d = new Drifting(body, physics), [x, y, z] = D[dream].from;
  d.toward = { x: -0.19, y: 0.4, z: -0.89 };
  d.water = water;
  d.begin(dream, at ?? { x, y: y - eyes, z });
  return { body, d };
};
for (const dream of ['planet', 'sea'] as const) {
  const { body, d } = drifter(dream), [, , , yaw, pitch] = D[dream].from;
  let slow = 0, least = 99, gone = 0, was = { ...body.position };
  for (let t = 0; t < D[dream].seconds; t += 1 / 30) {
    d.update(1 / 30, { yaw: yaw * RAD, pitch: pitch * RAD, steps: 0 });
    const p = body.position;
    gone += gap(p, was); was = { ...p };
    if (t > 10 && d.speed < D[dream].pace * 0.4) slow += 1 / 30;
    if (t > 1) for (let a = 0; a < 6; a++) least = Math.min(least, physics.distance({ x: p.x, y: p.y + eyes, z: p.z }, { x: Math.cos(a * 1.047), y: 0, z: Math.sin(a * 1.047) }, 9, body.collider) ?? 9);
  }
  check(`${dream}: whoever just looks ahead drifts on until the end`, slow < 6 && least > 0.5 && gone > D[dream].pace * D[dream].seconds * 0.6, `${gone.toFixed(0)} m, held up for ${slow.toFixed(1)} s, never closer than ${least.toFixed(1)} m`);
  if (dream === 'planet') check('and the planet comes near', d.near > 0.95);
}
{
  // Everybody looks around as they like.
  let seed = 7, low = 99, high = -99, out = 0, fast = 0, lost = 0, lowest = '';
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, { middle, half } = M.room;
  for (let run = 0; run < 10; run++) {
    const dream = run % 2 ? 'sea' : 'planet', { body, d } = drifter(dream);
    let yaw = rnd() * 6.28, pitch = 0, to = yaw, tip = 0;
    for (let t = 0; t < 95; t += 1 / 30) {
      if (rnd() < 0.006) { to = yaw + (rnd() - 0.5) * 4; tip = (rnd() - 0.5) * 2.6; }
      yaw += (to - yaw) * 0.03; pitch += (tip - pitch) * 0.03;
      d.voice = run > 6;
      d.update(1 / 30, { yaw, pitch, steps: 0 });
      const p = body.position, ground = Math.max(physics.groundHeight(p.x, p.z, p.y + 0.5, true, false) ?? land.height(p.x, p.z), water(p));
      if (t > 6 && p.y - ground < low) { low = p.y - ground; lowest = `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`; }
      high = Math.max(high, p.y); fast = Math.max(fast, d.speed);
      out = Math.max(out, Math.hypot((p.x - middle[0]) / half[0], (p.z - middle[1]) / half[1]));
      if (![p.x, p.y, p.z, d.near].every(Number.isFinite)) lost++;
    }
  }
  check('wherever they look, they stay in the canyon and above the ground', low > 0.3 && high < M.high + 7 && out < 1.25 && lost === 0, `${low.toFixed(1)} m above it, up to ${high.toFixed(0)} m, ${out.toFixed(2)} of the room, lowest at ${lowest}`);
  check('and never drift fast', fast < 3.4, `${fast.toFixed(1)} m/s`);
}
{
  const { body, d } = drifter('planet');
  let steps = 0;
  d.onStep = () => steps++;
  for (let t = 0; t < M.deaf - 0.1; t += DT) d.update(DT, { yaw: 0, pitch: 0, steps: 1 });
  const early = steps; for (let t = 0; t < 1; t += DT) d.update(DT, { yaw: 0, pitch: 0, steps: 0.1 });
  const brushed = steps; d.update(DT, { yaw: 0, pitch: 0, steps: 1 });
  check('a real step wakes them, but not the key they still held', early === 0 && brushed === 0 && steps === 1);
  for (let t = 0; t < 12; t += DT) d.update(DT, { yaw: 0, pitch: 0, steps: 0 });
  d.waits = true; const time = d.time; for (let t = 0; t < 6; t += DT) d.update(DT, { yaw: 0, pitch: 0, steps: 1 }); const at = { ...body.position };
  for (let t = 0; t < 3; t += DT) d.update(DT, { yaw: 0, pitch: 0, steps: 1 });
  check('while they read something, the dream waits', d.time === time && gap(at, body.position) < 0.01 && steps === 1);
  const far = (plain: boolean) => { const { body, d } = drifter('planet'), from = { ...body.position }; d.plain = plain; let sway = 0, y = from.y; for (let t = 0; t < 30; t += DT) { d.update(DT, { yaw: 0, pitch: 0, steps: 0 }); sway = Math.max(sway, Math.abs(body.position.y - y) / DT); y = body.position.y; } return { gone: gap(from, body.position), sway }; }, usual = far(false), plain = far(true);
  check('with reduced motion they drift slowly, and don\'t sway', plain.gone < usual.gone * 0.45 && plain.sway < 0.02 && usual.sway > 0.05, `${plain.gone.toFixed(0)} m instead of ${usual.gone.toFixed(0)} m`);
}
{
  // On the petal, across the terrace of the grazers and beyond.
  let low = 99, high = -99, stuck = 0, runs = 0, jump = 0;
  for (let k = 0; k < 12; k++) {
    const x = 11, z = 11, y = physics.groundHeight(x, z, 20)!, { body, d } = drifter('small', { x, y: y + M.small.above, z }), yaw = k * 0.52, from = { ...body.position };
    let was = body.position.y;
    for (let t = 0; t < 40; t += DT) {
      d.update(DT, { yaw, pitch: k % 3 === 2 ? 0.8 : -0.1, steps: 0 });
      const p = body.position, ground = physics.groundHeight(p.x, p.z, p.y + 0.5, true, false);
      if (ground !== null) { low = Math.min(low, p.y - ground); if (k % 3 !== 2) high = Math.max(high, p.y - Math.max(ground, water(p))); }
      jump = Math.max(jump, Math.abs(p.y - was)); was = p.y;
    }
    runs++; if (Math.hypot(body.position.x - from.x, body.position.z - from.z) < 5) stuck++;
  }
  check('the petal keeps above the ground, and close to it', low > -0.05 && high < 12, `${low.toFixed(2)} m to ${high.toFixed(1)} m`);
  check('and hardly ever comes to a stop', stuck <= 3 && jump < 0.03, `${runs - stuck} of ${runs} ways are open`);
}

// ---------------------------------------------------------------- the animals of the deep in the sky
{
  const glints = new Glints(), lanterns = new Lanterns(), whale = new Moonwhale(), sea = new SeaDream(glints, lanterns, whale), { way } = sea;
  let least = 99, where = 0;
  for (let s = 0; s < way.length; s += 2) { const b = way.at(s, {} as Bearing); for (let i = 0; i < 26; i++) { const y = 1 - (2 * i + 1) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996, h = physics.distance({ x: b.x, y: b.y, z: b.z }, { x: Math.cos(a) * r, y, z: Math.sin(a) * r }, 9) ?? 9; if (h < least) { least = h; where = s; } } }
  check('there is room for the moonwhale all the way', least > 3.4 && SEA_WAY.every(([, y]) => y < D.sea.level - 10), `${least.toFixed(1)} m at ${where} of ${way.length.toFixed(0)} m`);

  const state = () => JSON.stringify([whale.x, whale.y, whale.z, whale.yaw, whale.size, [...glints.at], [...glints.size], lanterns.all.map((l) => l.r)]), hung = () => lanterns.all.map(({ x, y, z }) => ({ x, y, z }));
  for (let t = 0; t < 5; t += DT) { const who = { x: 0, y: 0, z: 900, still: 0, speed: 0 }; lanterns.update(DT, who); }
  const before = state(), places = hung(), { body, d } = drifter('sea'), who = () => ({ x: body.position.x, y: body.position.y + eyes, z: body.position.z, yaw: -6 * RAD, speed: d.speed });
  sea.begin(who());
  let near = 99, far = 0, leap = 0, shoal = 0, n = 0, inside = 0, was = { x: whale.x, y: whale.y, z: whale.z }, seen = 0;
  for (let t = 0; t < 95; t += 1 / 30) {
    d.update(1 / 30, { yaw: -6 * RAD, pitch: -4 * RAD, steps: 0 });
    const w = who(); sea.update(1 / 30, w);
    const gaps = [...whale.balls()].map((b) => gap(b, w) - b.r), touch = Math.min(...gaps);
    if (t > 25) { near = Math.min(near, touch); far = Math.max(far, touch); }
    if (touch < 5) seen++;
    leap = Math.max(leap, gap(was, whale) * 30); was = { x: whale.x, y: whale.y, z: whale.z };
    for (let i = 0; i < glints.count; i += 7) { shoal += gap({ x: glints.at[i * 3], y: glints.at[i * 3 + 1], z: glints.at[i * 3 + 2] }, w); n++; }
    for (const b of whale.balls()) if (b.y < land.height(b.x, b.z)) inside++;
  }
  check('it swims beside whoever dreams, within reach but never into them', near > 0.4 && far < 12, `${near.toFixed(1)} to ${far.toFixed(1)} m, ${(seen / 30).toFixed(0)} s closer than 5 m`);
  check('as calmly as it does everything', leap < 3.6 && inside === 0, `${leap.toFixed(1)} m/s at most`);
  check('the shoal stays around them', shoal / n < 11, `${(shoal / n).toFixed(1)} m away`);
  let tight = 99;
  for (const l of lanterns.all) for (let a = 0; a < 8; a++) tight = Math.min(tight, physics.distance(l, { x: Math.cos(a * 0.785), y: 0, z: Math.sin(a * 0.785) }, 9) ?? 9);
  check('the lanterns hang in open water', tight > 1.2 && lanterns.all.every((l) => l.y > land.height(l.x, l.z) + 3 && l.y < D.sea.level), `${lanterns.all.length} of them, ${tight.toFixed(1)} m to the next rock`);
  sea.hear(who()); sea.end();
  check('afterwards everybody is back where they were', state() === before && !sea.active);
  // They go on along their rounds, which have not stood still.
  lanterns.update(DT, { x: 0, y: 0, z: 900, still: 0, speed: 0 });
  check('the lanterns on their own rounds', hung().every((l, i) => gap(l, places[i]) < 4), `${Math.max(...hung().map((l, i) => gap(l, places[i]))).toFixed(1)} m further on`);
  sea.end(); check('and stays there', state() === before);
}

// ---------------------------------------------------------------- the things themselves
{
  const box = (s: Shape) => [0, 1, 2].map((k) => { const v = s.position.filter((_, i) => i % 3 === k); return [Math.min(...v), Math.max(...v)]; });
  const sound = (s: Shape) => {
    const v = (i: number) => s.position.slice(i * 3, i * 3 + 3);
    let against = 0;
    for (let i = 0; i < s.index.length; i += 3) { const [a, b, c] = [v(s.index[i]), v(s.index[i + 1]), v(s.index[i + 2])], e = b.map((x, k) => x - a[k]), f = c.map((x, k) => x - a[k]), w = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], m = s.normal.slice(s.index[i + 1] * 3, s.index[i + 1] * 3 + 3); if (w[0] * m[0] + w[1] * m[1] + w[2] * m[2] < -1e-9) against++; }
    return [...s.position, ...s.normal, ...s.part].every(Number.isFinite) && s.index.every((i) => i < s.position.length / 3) && s.part.length / 4 === s.position.length / 3 && against < s.index.length / 3 / 40;
  };
  for (const d of DREAMS) { const s = KEEPSAKE_SHAPES[d](), b = box(s), most = Math.max(...b.map(([lo, hi]) => hi - lo)); check(`${KEEPSAKES[d].toLowerCase()} fits into a hand and stands on the ground`, sound(s) && most > 0.06 && most < 0.26 && b[1][0] > -0.035 && b[1][0] < 0.03 && s.index.length / 3 < 3500, `${(most * 100).toFixed(0)} cm, ${s.index.length / 3} triangles`); }
  const p = petal(), [x, y, z] = box(p);
  check('the petal is a hollow one, with room for somebody very small', sound(p) && x[1] - x[0] > PETAL.wide * 1.7 && z[1] - z[0] > PETAL.long * 1.7 && y[1] > 0.04 && y[0] > -0.03 && p.part.every((v, i) => i % 4 !== 0 || v === STUFF.petal), `${((z[1] - z[0]) * 100).toFixed(0)} × ${((x[1] - x[0]) * 100).toFixed(0)} cm`);
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
