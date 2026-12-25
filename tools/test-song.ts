// The song of the forest without graphics and sound: node tools/test-song.ts
//  1. The five pieces: notes that everybody has, and none twice in a row, so that each can be told from the last.
//  2. Somebody sits down, listens and sings a piece back. Everybody else is left alone.
//  3. There are no wrong notes: whoever does not find the next one is helped, and nobody is told off.
//  4. The great tree hears the whole song, at night, from those who know it.
//  5. What is kept for the next visit.
//  6. The chapter of the journal: its pages, what they show of what the player knows, and that they can be listened to.
import { CONFIG } from '../src/config.ts';
import { PAGES } from '../src/journal/pages.ts';
import { SONG_PAGES, Songbook } from '../src/journal/songbook.ts';
import { ForestSong, heightOf, pieceAt, pieceOf, SINGERS, type Moment, type Singer } from '../src/world/forestSong.ts';
import { random } from '../src/world/noise.ts';

const S = CONFIG.song, dt = 1 / 60;
let failed = 0;
const check = (ok: boolean, text: string) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${text}`); if (!ok) failed++; };

/** Somebody with eyes, a voice and a place. `log`: what has happened, and when. */
class Visitor {
  readonly song = new ForestSong();
  readonly near = new Map<Singer, boolean>();
  readonly m: Moment = { still: 0, near: this.near, tree: false, night: false, up: 0, humming: false };
  readonly log: { at: number; what: string }[] = [];
  time = 0;
  constructor() {
    const { song, log } = this, note = (what: string) => void log.push({ at: this.time, what });
    song.onSing = (p, why) => note(`sing ${p.singer} ${why}`);
    song.onNote = (p, i, why) => note(`note ${p.singer} ${i} ${why}`);
    song.onFound = (p, i) => note(`found ${p.singer} ${i}`);
    song.onHeard = (p, first) => note(`heard ${p.singer} ${first}`);
    song.onShared = (p, first) => note(`shared ${p.singer} ${first}`);
    song.onWhole = (first) => note(`whole ${first}`);
    song.onEnd = () => note('end');
    song.onTree = (missing) => note(`tree ${missing}`);
  }
  step(): void { this.time += dt; this.song.update(dt, this.m); }
  wait(seconds: number, until: () => boolean = () => false): number { const from = this.time; while (this.time - from < seconds && !until()) this.step(); return this.time - from; }
  voice(on: boolean): void { if (on && !this.m.humming) this.song.hum(this.m); this.m.humming = on; }
  /** Follows the lights with their eyes, as fast as a calm person does, one breath after the other. */
  follow(degPerSecond = 26, limit = 40): number {
    const from = this.time;
    let breath = 0;
    while (this.time - from < limit && this.song.stage === 'listens') {
      const goal = heightOf(this.song.wanted!) + this.song.level, d = goal - this.m.up;
      this.m.up += Math.sign(d) * Math.min(Math.abs(d), degPerSecond * dt);
      breath += dt;
      if (breath > CONFIG.hum.longest) { this.voice(false); if (breath > CONFIG.hum.longest + CONFIG.hum.rest) breath = 0; } else this.voice(true);
      this.step();
    }
    this.voice(false);
    return this.time - from;
  }
  count(what: string): number { return this.log.filter((l) => l.what.startsWith(what)).length; }
  sitBy(singer: Singer): void { this.near.clear(); this.near.set(singer, true); this.m.still = 1; }
  leave(): void { this.near.clear(); this.m.still = 0; this.m.tree = false; }
  /** Learns a piece from beginning to end. */
  learn(singer: Singer): void { this.sitBy(singer); this.wait(20, () => this.song.stage === 'listens'); this.follow(); this.wait(20, () => this.song.stage === 'quiet'); this.leave(); this.wait(1); }
}

// ---------------------------------------------------------------- 1. the pieces
{
  const pieces = SINGERS.map(pieceOf), all = pieces.flatMap((p) => p.notes), old = CONFIG.cave.song.old.filter((n) => n !== null);
  check(pieces.length === 5 && new Set(SINGERS).size === 5, `five singers: ${SINGERS.join(', ')}`);
  check(all.every((n) => Number.isInteger(n) && n >= 0 && n < CONFIG.world.stones.count) && pieces.every((p, i) => p.notes.length === S.pieces[i].beats.length), 'every note is one that the stones and the crystals have');
  check(all.every((n, i) => i === 0 || n !== all[i - 1]), 'no note comes twice in a row, also not from one piece to the next');
  check(new Set(pieces.map((p) => p.notes.join())).size === 5, 'every piece is different');
  check(pieceOf('stones').notes.every((n, i) => n === old[i]), 'the stones know the beginning of their old song');
  check(all.at(-1) === 3, 'the song ends on its keynote');
  check(pieces.every((p) => p.seconds > 4 && p.seconds < 8.5), `each takes ${pieces.map((p) => p.seconds.toFixed(1)).join(', ')} s`);
  const high = all.map(heightOf);
  check(Math.max(...high) < 24 && Math.min(...high) > -22, `one looks between ${Math.min(...high)}° and ${Math.max(...high)}° for it, which is all in view at once`);
  check(pieceAt(2, 0.3).seconds < pieceAt(2).seconds, 'the same piece can be sung faster');
}

// ---------------------------------------------------------------- 2. listening, and singing it back
{
  const v = new Visitor();
  v.near.set('grazers', true);
  v.wait(60);
  check(v.log.length === 0, 'nobody sings to someone who does not sit down');
  v.voice(true); v.wait(3); v.voice(false);
  check(v.log.length === 0 && v.song.note === null, 'a hum of one\'s own stays one\'s own');
  v.near.clear(); v.m.still = 1; v.wait(60);
  check(v.log.length === 0, 'and nobody sings where nobody is');
}
for (const singer of SINGERS) {
  const v = new Visitor(), p = pieceOf(singer);
  v.sitBy(singer);
  v.wait(20, () => v.song.stage === 'listens');
  const notes = v.log.filter((l) => l.what.startsWith('note')), right = notes.length === p.notes.length && notes.every((n, i) => Math.abs(n.at - S.lead - p.starts[i] - dt) < 0.04), heard = v.song.heard.has(singer) && !v.song.shared.has(singer);
  const took = v.follow();
  v.wait(20, () => v.song.stage === 'quiet');
  check(right && heard && v.count('found') === p.notes.length && v.song.shared.has(singer) && v.count(`shared ${singer} true`) === 1 && v.count(`sing ${singer} answer`) === 1, `${singer}: heard, sung back in ${took.toFixed(1)} s, and answered`);
}
{
  // Each note alone, with a short hum for each.
  const v = new Visitor();
  v.sitBy('ray'); v.wait(20, () => v.song.stage === 'listens');
  let hums = 0;
  while (v.song.stage === 'listens' && hums < 12) { v.m.up = heightOf(v.song.wanted!); v.voice(true); v.wait(0.8); v.voice(false); v.wait(CONFIG.hum.rest); hums++; }
  check(hums === pieceOf('ray').notes.length, `short hums do as well, one for each note (${hums})`);
}
{
  const v = new Visitor();
  v.sitBy('grazers'); v.near.set('stones', true); v.wait(1);
  v.song.shared.add('grazers');
  const w = new Visitor();
  w.song.shared.add('grazers'); w.sitBy('grazers'); w.near.set('stones', true); w.wait(1);
  check(w.log[0]?.what === 'sing stones new', 'of two singers, the one that is still unknown begins');
  const x = new Visitor();
  x.near.set('grazers', false); x.m.still = 1; x.wait(30);
  check(x.log.length === 0, 'someone who is busy is not asked');
}
{
  // Walking away, and coming back to somebody whose piece one has heard.
  const v = new Visitor();
  v.sitBy('striders'); v.wait(20, () => v.song.stage === 'listens');
  v.leave();
  const after = v.wait(30, () => v.song.stage === 'quiet');
  check(Math.abs(after - S.leaves) < 0.1 && v.log.at(-1)!.what === 'end', `the lights go out ${after.toFixed(0)} s after somebody has walked away`);
  v.wait(5); v.near.set('striders', true); v.log.length = 0;
  v.voice(true); v.wait(0.5); v.voice(false);
  check(v.log[0]?.what === 'sing striders new', 'whoever comes back and hums hears it once more, also without sitting down');
}
{
  const v = new Visitor();
  v.sitBy('cave');
  v.wait(200);
  check(v.count('sing cave again') >= 2 && v.count('sing cave new') >= 2, 'to someone who only listens, a singer repeats its piece and then rests for a while');
  const times = v.log.filter((l) => l.what.startsWith('sing')).map((l) => l.at), gaps = times.slice(1).map((t, i) => t - times[i]);
  check(Math.min(...gaps) > S.patience + pieceOf('cave').seconds, `never more often than every ${Math.min(...gaps).toFixed(0)} s`);
  const w = new Visitor(); w.song.shared.add('cave'); w.sitBy('cave'); w.wait(200);
  check(w.count('sing') === 2 && w.count('sing cave again') === 0, 'someone who knows it is left in peace');
}

// ---------------------------------------------------------------- 3. no wrong notes
{
  let longest = 0;
  for (const singer of SINGERS) for (const up of [-30, -12, 0, 12, 30]) {
    const v = new Visitor();
    v.sitBy(singer); v.wait(20, () => v.song.stage === 'listens');
    const from = v.time;
    let breath = 0;
    v.m.up = up;
    while (v.song.stage === 'listens' && v.time - from < 90) { breath = (breath + dt) % (CONFIG.hum.longest + CONFIG.hum.rest); v.voice(breath < CONFIG.hum.longest); v.step(); }
    if (v.song.stage !== 'joins') { longest = Infinity; break; }
    longest = Math.max(longest, v.time - from);
  }
  check(longest < 26, `someone who hums and never looks up or down finds every piece too, within ${longest.toFixed(0)} s`);
}
{
  const rnd = random(9), v = new Visitor();
  v.sitBy('stones'); v.wait(20, () => v.song.stage === 'listens');
  // The eyes wander over all of it. That must neither undo anything nor complete it in no time.
  let least = Infinity, was = 0, back = false;
  for (let k = 0; k < 20; k++) {
    const w = new Visitor(); w.sitBy('stones'); w.wait(20, () => w.song.stage === 'listens');
    const from = w.time; let goal = 0, wait = 0; was = 0;
    while (w.song.stage === 'listens' && w.time - from < 60) { if ((wait -= dt) < 0) { goal = heightOf(Math.floor(rnd() * 8)); wait = 0.3 + rnd() * 0.5; } w.m.up += (goal - w.m.up) * 0.12; w.voice(true); w.step(); if (w.song.found < was) back = true; was = w.song.found; }
    least = Math.min(least, w.time - from);
  }
  check(!back && least > 1.2, `other notes in between do no harm. The fastest of 20 who only try around needs ${least.toFixed(1)} s`);
}
{
  // A look that trembles between two notes must not make the voice tremble.
  const v = new Visitor();
  v.sitBy('ray'); v.wait(20, () => v.song.stage === 'listens');
  let changes = 0, was: number | null = null;
  const border = (heightOf(2) + heightOf(3)) / 2;
  v.voice(true);
  for (let i = 0; i < 120; i++) { v.m.up = border + 0.8 * Math.sin(i * 0.9); v.step(); if (v.song.note !== was) changes++; was = v.song.note; }
  check(changes <= 3, `a trembling look does not make the voice tremble (${changes - 1} changes in 2 s)`);
  const seen: number[] = [];
  const w = new Visitor(); w.sitBy('cave'); w.wait(2);
  w.m.up = -40; w.voice(true); w.wait(0.2);
  for (; w.m.up < 40; w.m.up += 0.4) { w.step(); if (w.song.note !== null && w.song.note !== seen.at(-1)) seen.push(w.song.note); }
  check(seen.length === 8 && seen.every((n, i) => n === i), `looking up from the ground to the sky sings all eight notes: ${seen.join(' ')}`);
}

{
  const v = new Visitor(), level = (up: number) => { v.song.stop(); v.m.up = up; v.sitBy('ray'); v.wait(5, () => v.song.stage === 'sings'); return v.song.level; }, [least, most] = S.levelDeg;
  check(level(0) === 0 && level(least - 1) === 0 && level(-14) === -14 && level(60) === most && level(-70) === -most, 'the notes hang where somebody looks when it begins, as from the back of the ray, but never straight up or down');
  level(-14); v.wait(20, () => v.song.stage === 'listens');
  const seconds = v.follow();
  check(v.song.stage === 'joins' && seconds < 9, `and there they are found as quickly (${seconds.toFixed(1)} s)`);
}
// ---------------------------------------------------------------- 4. the great tree
{
  const v = new Visitor();
  v.m.tree = v.m.night = true; v.m.still = 1;
  v.wait(20);
  check(v.count('tree 5') === 1 && v.log.length === 1, 'the tree lets someone who knows nothing yet feel that it waits, and only once');
  v.leave();
  for (const s of SINGERS) v.learn(s);
  check(v.song.complete && v.count('shared') === 5, 'all five pieces, one after the other');
  v.log.length = 0;
  v.m.tree = true; v.m.night = false; v.m.still = 1; v.wait(20);
  check(v.log.length === 0, 'by day the tree sleeps');
  v.m.night = true;
  const from = v.time;
  let stopped = false;
  for (let i = 0; i < 40 && v.song.whole === 0; i++) {
    v.wait(12, () => v.song.stage === 'listens' || v.song.stage === 'all');
    if (v.song.stage === 'listens' && v.song.piece!.at === 2 && !stopped) {
      // Somebody runs out of ideas in the middle, and begins again a little later.
      stopped = true;
      v.wait(60, () => v.song.stage === 'quiet');
      v.wait(S.rest.new + 1, () => v.song.stage !== 'quiet');
      check(v.log.at(-1)!.what === 'sing striders tree', 'whoever stops in the middle goes on where they have stopped');
      continue;
    }
    v.follow();
  }
  const sung = v.time - from;
  check(v.count('whole true') === 1 && SINGERS.every((s) => v.count(`sing ${s} echo`) === 1), `the tree hears the whole song, and each singer answers from where it is (${sung.toFixed(0)} s with a long pause)`);
  const at = v.log.length;
  v.wait(60, () => v.song.stage === 'quiet');
  const order = v.log.slice(at - 1).filter((l) => l.what.startsWith('sing')).map((l) => l.what.split(' ')[1]), notes = v.log.filter((l) => / all$/.test(l.what) && l.what.startsWith('note'));
  check(order.join() === SINGERS.join() && notes.length === SINGERS.reduce((n, s) => n + pieceOf(s).notes.length, 0), `then everybody sings all ${notes.length} notes of it, in ${(notes.at(-1)!.at - notes[0].at).toFixed(0)} s`);
  const steps = notes.slice(1).map((n, i) => n.at - notes[i].at);
  check(Math.min(...steps) > 0.5 && Math.max(...steps) < 2.2, `evenly, also from one piece to the next (${Math.min(...steps).toFixed(2)} to ${Math.max(...steps).toFixed(2)} s from note to note)`);
  v.wait(30);
  check(v.song.stage === 'quiet' && v.song.whole === 1, 'after that it is quiet for a while');
  v.wait(S.tree.rest, () => v.song.atTree);
  check(v.song.atTree, 'and later the same night it can be sung again');
}
{
  const v = new Visitor();
  for (const s of SINGERS) { v.song.heard.add(s); v.song.shared.add(s); }
  v.m.tree = v.m.night = true; v.m.still = 1; v.near.set('grazers', true); v.wait(1);
  check(v.log[0].what === 'sing grazers tree' && v.song.atTree, 'below the tree at night, the whole song comes first');
  v.song.asleep = true; v.step();
  check(v.song.stage === 'quiet' && v.log.at(-1)!.what === 'end', 'while the guide shows other things, nobody sings');
  v.song.asleep = false; v.song.resume(3); v.log.length = 0; v.wait(2, () => v.song.atTree);
  for (let i = 0; i < 2; i++) { v.wait(12, () => v.song.stage === 'listens'); v.follow(); }
  v.wait(20, () => v.song.stage === 'all');
  check(v.log[0].what === 'sing ray tree' && v.song.stage === 'all' && v.count('sing grazers tree') === 0, 'the guide sings only the last two pieces to the tree, and hears all of them');
}

// ---------------------------------------------------------------- 5. for the next visit
{
  const v = new Visitor(), w = new Visitor();
  v.learn('cave'); v.sitBy('ray'); v.wait(20, () => v.song.stage === 'listens');
  w.song.restore(JSON.parse(JSON.stringify(v.song.kept)));
  check([...w.song.heard].sort().join() === 'cave,ray' && [...w.song.shared].join() === 'cave' && w.song.whole === 0, 'what one has heard and sung is still there on the next visit');
  let sound = true;
  for (const bad of [null, undefined, 7, 'x', [], { heard: 3, shared: 'cave' }, { shared: ['nobody', 4, null], heard: [{}], whole: 'yes' }, { whole: 5 }, { shared: ['cave'], whole: 3 }]) {
    w.song.restore(bad);
    if (w.song.whole !== 0 || [...w.song.heard].some((s) => !SINGERS.includes(s))) sound = false;
  }
  check(sound, 'a damaged memory is as good as none');
  w.song.restore({ shared: [...SINGERS], whole: 2 });
  check(w.song.complete && w.song.whole === 2 && w.song.heard.size === 5, 'someone who has sung the whole song stays someone who has');
}

// ---------------------------------------------------------------- 6. the journal
{
  const song = new ForestSong(), told: string[] = [], choir = { song, audible: true, recite: (parts: readonly number[]) => { told.push(`play ${parts.join('')}`); return 4; }, hush: (cut: boolean) => void told.push(cut ? 'cut' : 'done') }, book = new Songbook(choir, (what) => what[0].toUpperCase()), names = SONG_PAGES.map((p) => p.name);
  check(names.length === SINGERS.length + 1 && SINGERS.every((s, i) => names[i] === `song-${s}`) && names.every((n) => book.holds(n)) && !PAGES.some((p) => book.holds(p.name) || p.chapter === 'song'), 'the journal has a page for each piece in the order of the song, and one for all of it');
  check(SONG_PAGES.every((p) => p.text.length > 60 && p.text.length < 260 && p.hint.length > 20 && p.hint.length < 190 && !`${p.text}${p.hint}`.match(/[—·]|\s-\s|\s\s|[a-z]$/)), 'their texts fit on a page, and end with a full stop');
  const marks = (n: string, what: string) => book.sketch(n).split(`class="tone ${what}"`).length - 1, state = () => SONG_PAGES.map((p) => `${marks(p.name, 'heard')}${marks(p.name, 'sung')}${book.titled(p.name) ? 't' : ''}${book.sounds(p.name) ? 's' : ''}`).join(' ');
  check(state() === '00 00 00 00 00 00' && SONG_PAGES.every((p) => book.words(p) === p.hint), 'at first there are only vines without notes, and hints');
  song.heard.add('stones'); song.heard.add('cave'); song.shared.add('stones');
  check(state() === '00 04ts 00 00 40ts 44t', 'a piece that was heard hangs there in buds, and one that was sung in flowers. The whole song shows both');
  check(book.advice('song-whole').includes('one of its five') && book.advice('song-stones') !== book.advice('song-cave') && book.advice('song-ray') !== book.advice('song-cave'), 'each page says what there is to do next');
  for (const s of SINGERS) { song.heard.add(s); song.shared.add(s); }
  check(!book.sounds('song-whole') && book.advice('song-whole').includes('all of it'), 'whoever knows all pieces is sent to the great tree');
  song.whole = 1;
  check(state() === '04ts 04ts 04ts 04ts 04ts 020ts' && book.words(SONG_PAGES[5]) === SONG_PAGES[5].text, 'and once it has been sung, all twenty notes are open');
  const drawn = SONG_PAGES.map((p) => book.sketch(p.name)), out = drawn.flatMap((s) => [...s.matchAll(/(-?[\d.]+) (-?[\d.]+)(?=[CLM"\s]|$)/g)].slice(1).map((m) => [Number(m[1]), Number(m[2])])).filter(([x, y]) => !(x > -4 && x < 164 && y > -4 && y < 104));
  check(drawn.every((s) => !s.includes('NaN') && !s.includes('undefined')) && out.length === 0, 'all of it can be drawn, and stays on its paper');
  book.play('song-ray'); book.update(1); book.play('song-whole'); let ends = 0; for (let i = 0; i < 6; i++) if (book.update(1)) ends++; book.stop();
  check(told.join() === 'play 3,cut,play 01234,done' && ends === 1, 'it plays one piece or all of them, never two things at once, and knows when it is over');
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
