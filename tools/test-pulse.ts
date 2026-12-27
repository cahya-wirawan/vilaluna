// The sound of a phone breaks in several ways when another app comes to the front. Each of them is played here with a sound that breaks on purpose.
import { CONFIG } from '../src/config.ts';
import { Pulse, type Heart } from '../src/audio/pulse.ts';

let failures = 0;
const report = (ok: boolean, text: string) => { if (!ok) failures++; console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); };
const P = CONFIG.audio.pulse;

/** `frozen`: says that it runs, but its clock stands. `cure`: being stopped for a moment helps. `deaf`: never answers, and does nothing. */
class Fake implements Heart {
  state = 'suspended';
  currentTime = 0;
  frozen = false;
  cure = false;
  deaf = false;
  closed = false;
  readonly calls: string[] = [];
  resume(): Promise<void> { this.calls.push('resume'); if (this.deaf) return new Promise(() => {}); if (this.closed) return Promise.reject(new Error('closed')); this.state = 'running'; return Promise.resolve(); }
  suspend(): Promise<void> { this.calls.push('suspend'); if (this.deaf) return new Promise(() => {}); this.state = 'suspended'; if (this.cure) this.frozen = false; return Promise.resolve(); }
  close(): Promise<void> { this.closed = true; this.state = 'closed'; return Promise.resolve(); }
  pass(dt: number): void { if (this.state === 'running' && !this.frozen) this.currentTime += dt; }
}

/** A visit. `next` prepares each new sound before it starts. */
class Visit {
  hearts: Fake[] = [];
  now = 100;
  readonly pulse: Pulse;
  constructor(afresh: boolean, next: (f: Fake) => void = () => {}) {
    const begin = () => { const f = new Fake(); if (this.hearts.length) void this.heart.close(); this.hearts.push(f); next(f); void f.resume(); };
    begin();
    this.pulse = new Pulse(() => this.heart, begin, afresh);
  }
  get heart(): Fake { return this.hearts.at(-1)!; }
  run(seconds: number): void { for (let t = 0; t < seconds; t += 1 / 60) { this.now += 1 / 60; this.heart.pass(1 / 60); this.pulse.tick(this.now); } }
  /** Whether the clock moves now. */
  sounds(): boolean { const was = this.heart.currentTime; this.run(0.2); return this.heart.currentTime > was; }
  away(seconds: number, back: (f: Fake) => void = () => {}): void { this.pulse.leave(); this.now += seconds; back(this.heart); this.pulse.back(); }
}

console.log('\nwithout trouble');
{
  const v = new Visit(true);
  v.run(60); for (let i = 0; i < 20; i++) { v.pulse.touch(); v.run(1); }
  report(v.hearts.length === 1 && v.heart.calls.join() === 'resume', 'a sound that runs is left alone, however often the screen is touched');
}
console.log('\nanother app, and back');
{
  const v = new Visit(false); v.run(3); v.pulse.leave(); report(v.heart.state === 'suspended', 'it stops while somebody is away');
  v.run(5); report(v.heart.calls.length === 2, 'and nobody tries to wake it meanwhile'); v.pulse.touch(); report(v.hearts.length === 1 && v.heart.state === 'suspended', 'not even with a touch that comes too late');
  v.pulse.back(); report(v.sounds() && v.hearts.length === 1, 'on a computer, it goes on by itself, with the same sound'); v.pulse.touch(); report(v.hearts.length === 1, 'and a click changes nothing');
}
{
  const v = new Visit(true); v.run(3); v.away(20); report(v.sounds(), 'on a phone, too, it is tried at once'); v.pulse.touch(); report(v.hearts.length === 2 && v.hearts[0].closed, 'the first touch builds a new one and closes the old one'); report(v.sounds(), 'and it can be heard');
  v.pulse.touch(); v.pulse.touch(); v.run(5); v.pulse.touch(); report(v.hearts.length === 2, 'later touches leave it alone');
  v.away(5); v.away(5); v.pulse.touch(); report(v.hearts.length === 3, 'who leaves twice gets one new sound');
}
console.log('\nit says that it runs, but its clock stands still');
{
  const v = new Visit(false); v.run(2); v.away(9, (f) => { f.frozen = true; f.cure = false; f.state = 'running'; }); v.heart.frozen = true; v.heart.cure = true;
  v.run(P.patience + P.pause + 0.3); report(v.sounds() && v.hearts.length === 1, `stopping it for a moment brings it back within ${(P.patience + P.pause + 0.3).toFixed(1)} s, without a touch`);
}
{
  const v = new Visit(false); v.run(2); v.heart.frozen = true; v.run(6); const stops = v.heart.calls.filter((c) => c === 'suspend').length;
  report(stops === P.shakes, `if that does not help, it is tried ${stops} times and no more`); report(!v.sounds(), 'then it stays silent'); v.pulse.touch(); report(v.hearts.length === 2 && v.sounds(), 'until the next touch, which builds a new one');
}
{
  const v = new Visit(false); v.run(2); v.heart.frozen = v.heart.deaf = true; v.run(4); v.pulse.touch(); report(v.sounds(), 'the same if the browser never answers');
}
console.log('\na call takes the sound away while the page stays');
{
  const v = new Visit(true); v.run(2); v.heart.state = 'interrupted'; v.run(P.patience + 0.2); report(v.sounds(), 'it is asked to go on, again and again');
  v.heart.state = 'interrupted'; v.heart.deaf = true; v.run(P.broken + 0.5); v.pulse.touch(); report(v.hearts.length === 2 && v.sounds(), 'and if it does not, the next touch builds a new one');
}
{
  const v = new Visit(true); v.run(2); v.heart.state = 'suspended'; v.pulse.touch(); report(v.heart.state === 'running' && v.hearts.length === 1, 'a touch wakes a sound that sleeps at once');
}
console.log('\na computer without any sound');
{
  const v = new Visit(false, (f) => { f.frozen = true; }); let most = 0; for (let i = 0; i < 600; i++) { const n = v.hearts.length; v.run(0.5); v.pulse.touch(); most += v.hearts.length - n; }
  report(most <= 8, `600 clicks in 5 minutes build it ${most} times, not each time`);
  v.hearts.at(-1)!.frozen = false; v.run(1); v.heart.frozen = true; v.run(P.broken * 2 + 1); const n = v.hearts.length; v.pulse.touch(); report(v.hearts.length === n + 1, 'once it could be heard, the patience is back');
}
console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
