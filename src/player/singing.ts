// Brings the song of the forest to life: looks who is close enough to hear, lets them sing, and shows what the player has found
// of it. What happens when is decided in world/forestSong.ts.
import { Color } from 'three/webgpu';
import type { Tone } from '../audio/voice.ts';
import type { Soundscape } from '../audio/soundscape.ts';
import { CONFIG } from '../config.ts';
import { settings } from '../core/settings.ts';
import { lightRings } from '../rendering/lightRings.ts';
import { BREATH, type Choir } from '../journal/songbook.ts';
import { ForestSong, pieceAt, pieceOf, SINGERS, type Moment, type Piece, type Singer, type Why } from '../world/forestSong.ts';
import type { World } from '../world/world.ts';
import type { Player } from './player.ts';
import type { Riding } from './riding.ts';

const S = CONFIG.song, W = S.within, DEG = 180 / Math.PI, { heroTree, stones, cave: { halls: [hall] } } = CONFIG.world;
type Place = { x: number; y: number; z: number };

const KNOW: Record<Singer, string> = { grazers: 'The grazers know', stones: 'The stones know', striders: 'The mist-striders know', ray: 'The great sky ray knows', cave: 'The crystals know' };
/** What the player reads after they have sung their first piece, the second one, and so on. */
const SHARED = ['Now you know it too. Someone else in the canyon must know the rest', 'Another piece of the old song', 'The song is growing', 'Only one piece of the song is still missing', 'This is all of it. The great fan tree would like to hear it, at night'];

export class Singing implements Choir {
  readonly song = new ForestSong();
  /** A line for the player, and how long it stays. */
  onSay: (text: string, seconds: number) => void = () => {};
  /** Somebody is being shown something else. Then a piece that they hear in passing stays new to them, and its words wait for another time. */
  busy: () => boolean = () => false;
  /** Something has happened that should not be lost. */
  onKeep: () => void = () => {};
  private readonly world: World;
  private readonly player: Player;
  private readonly riding: Riding;
  private readonly sound: Soundscape;
  private readonly near = new Map<Singer, boolean>();
  private readonly moment: Moment = { still: 0, near: this.near, tree: false, night: false, up: 0, humming: false };
  /** Where the voice of whoever sings comes from. */
  private mouth: () => Place = () => this.player.body.position;
  /** Lets everybody who sings for the journal fall silent. */
  private readonly quiet: (() => void)[] = [];
  /** Seconds since the whole song has been sung. */
  private since = Infinity;

  constructor(o: { world: World; player: Player; riding: Riding; sound: Soundscape }) {
    this.world = o.world; this.player = o.player; this.riding = o.riding; this.sound = o.sound;
    const { song } = this;
    song.onSing = (piece, why, lead) => this.sing(piece, why, lead);
    song.onNote = (piece, i, why) => this.reach(piece, i, why);
    song.onFound = (piece, i) => this.find(piece, i);
    song.onHeard = (piece, first) => {
      if (!first) return;
      if (this.busy()) return void song.heard.delete(piece.singer);
      this.onSay(song.heard.size === 1 ? `${KNOW[piece.singer]} a piece of an old song. Hum, and follow the lights with your eyes` : `${KNOW[piece.singer]} another piece of the song. Hum it with them`, 8);
      this.onKeep();
    };
    song.onShared = (piece, first) => {
      if (this.world.dark > 0.5) lightRings.begin(this.mouth(), new Color(S.pieces[piece.at].colour), 18, 0.7);
      if (!first) return;
      this.onSay(SHARED[song.shared.size - 1], song.complete ? 8 : 6);
      this.onKeep();
    };
    song.onTree = (missing) => this.onSay(missing === SINGERS.length ? 'The great tree is listening. It seems to wait for a song' : 'The great tree knows this song. It waits for the rest of it', 6);
    song.onWhole = (first) => {
      this.since = 0;
      this.world.wakeTree(this.world.heroTree);
      if (first) this.onSay('The whole canyon sings with you', 7);
      this.onKeep();
    };
    song.onEnd = () => {
      if (this.since < S.bloom.opens + 9 && song.whole === 1) this.onSay('From now on, the great tree wears your song at night', 8);
      this.world.songLights.fade();
      this.sound.hush(false);
    };
    this.sound.known = () => SINGERS.filter((s) => song.shared.has(s)).map(pieceOf);
  }

  /** Takes over what was kept from an earlier visit. */
  restore(kept: unknown): void {
    this.since = Infinity;
    this.world.serenade = 0;
    this.song.restore(kept);
    this.world.songLights.fade();
    this.world.songLights.wear(this.song.whole ? SINGERS.length : 0);
  }

  /** As if the player knew all of the song, and had sung the first pieces of it to the great tree. For the guide. */
  rehearse(sung: number): void {
    this.restore({ heard: [...SINGERS], shared: [...SINGERS] });
    this.song.resume(sung);
    this.world.songLights.wear(sung);
  }

  /** Somebody else who listens says which note it is, or null. `up`: how high the player looks, in degrees. */
  lent: (up: number) => number | null = () => null;

  /** What the player hums: a note of the song, or as high as they look. */
  get tone(): Tone {
    const { note } = this.song, step = this.lent(this.moment.up);
    if (step !== null) return { step };
    return note === null ? { up: this.moment.up } : { note };
  }

  /** The player begins to hum. True if they sing the song of the forest, so that nobody else answers. */
  begin(): boolean {
    this.look(true);
    const open = this.song.hum(this.moment);
    if (open) this.song.update(0, this.moment);
    return open;
  }

  // ------------------------------------------------------------ what happens

  private sing(piece: Piece, why: Why, lead: number): void {
    const { world: { songLights, waves, stones, cave }, sound, player } = this, { singer } = piece;
    sound.hush(true);
    if (why === 'new' || why === 'again') {
      songLights.show(piece, player.look.yaw, this.song.level);
      if (singer === 'stones') this.mouth = () => ({ x: CONFIG.world.stones.x, y: stones.spots[0].y + 1.4, z: CONFIG.world.stones.z });
      else if (singer === 'cave') this.mouth = () => ({ x: hall.x, y: cave.plan.voices[0].y + 2.5, z: hall.z });
      this.perform(piece, lead, false);
    } else if (why === 'answer') {
      this.perform(piece, lead, true);
      songLights.fly(this.mouth);
    } else if (why === 'tree') {
      songLights.show(piece, player.look.yaw, this.song.level);
      this.mouth = () => ({ x: heroTree.x, y: this.world.heroTree.y + 8, z: heroTree.z });
      if (piece.at === 0 && !this.song.whole) this.onSay('Sing it to the tree, piece by piece, and follow the lights', 7);
    } else {
      // From where they live, but close enough to be heard. The canyon carries it.
      sound.sing(singer, piece, lead, () => this.afar(singer), why === 'echo' ? 0.8 : 1);
      if (why === 'echo') return songLights.climb();
      const last = piece.at === SINGERS.length - 1;
      sound.chord(lead + piece.seconds * (last ? 1.9 : 1.12), (piece.at + 1) / SINGERS.length, last);
      const colour = new Color(S.pieces[piece.at].colour);
      if (piece.at % 2 === 0 && piece.at) waves.begin(heroTree, colour, 1);
      lightRings.begin({ x: heroTree.x, y: this.world.heroTree.y, z: heroTree.z }, colour, 42, 0.9);
    }
  }

  /** The singers lift their heads and sing. `together`: all of them that are there, and the young one with the grazers. */
  private perform(piece: Piece, lead: number, together: boolean): void {
    const { world: { wildlife: { herd, newcomers: { striders }, great, visitor } }, sound } = this, seconds = lead + piece.seconds;
    if (piece.singer === 'grazers') {
      const one = herd.singer(visitor), at = (g: typeof one) => () => ({ x: g.pose.at[8].x, y: g.pose.at[8].y, z: g.pose.at[8].z });
      herd.recite(one, seconds, together);
      this.mouth = at(one);
      sound.sing('grazers', piece, lead, this.mouth);
      if (!together) return;
      for (const g of herd.all) if (g !== one && g.humming) sound.sing('grazers', piece, lead + 0.12, at(g), 0.7);
      if (herd.young) sound.sing('young', piece, lead + 0.05, at(herd.young));
    } else if (piece.singer === 'striders') {
      const one = striders.singer(visitor);
      striders.recite(one, seconds, together);
      this.mouth = () => one.pose.head;
      sound.sing('striders', piece, lead, this.mouth);
      if (together) striders.all.filter((s) => s !== one).forEach((s, i) => sound.sing('striders', piece, lead + 0.1 + i * 0.13, () => s.pose.head, 0.6));
    } else if (piece.singer === 'ray') {
      great.call('song', seconds, true);
      this.mouth = () => great;
      sound.sing('ray', piece, lead, this.mouth, great.ridden ? CONFIG.ride.voice.song : 1);
    }
  }

  /** The singer has come to a note. Stones, crystals and the tree sound now, and the others are on their way. */
  private reach(piece: Piece, i: number, why: Why): void {
    const { world: { songLights, stones, cave }, sound } = this, note = piece.notes[i];
    if (why === 'echo') return;
    if (why === 'tree' || why === 'all') sound.string(note, this.mouth(), why === 'all' ? 0.9 : 0.7);
    else if (piece.singer === 'stones') stones.sing(note);
    else if (piece.singer === 'cave') cave.song.part(note);
    if (why === 'all') songLights.flare(piece.at * 4 + i);
    else if (why !== 'answer') songLights.light(i);
  }

  private find(piece: Piece, i: number): void {
    const { world: { songLights, stones, cave }, sound, song } = this, note = piece.notes[i];
    songLights.fill(i);
    if (!song.atTree && piece.singer === 'stones') stones.sing(note);
    else if (!song.atTree && piece.singer === 'cave') cave.song.part(note);
    else sound.found(note, this.mouth());
  }

  /** Where the voice of somebody far away comes from. */
  private afar(singer: Singer): Place {
    const { world: { wildlife: { herd, great } }, player } = this, eye = player.body.position, home = CONFIG.wildlife.striders.home;
    const at: { x: number; z: number } = singer === 'grazers' ? herd.all[0] : singer === 'stones' ? stones : singer === 'striders' ? home : singer === 'ray' ? great : hall;
    const dx = at.x - eye.x, dz = at.z - eye.z, d = Math.hypot(dx, dz) || 1, far = Math.min(d, 13);
    return { x: eye.x + (dx / d) * far, y: eye.y + (singer === 'ray' ? 14 : singer === 'cave' ? -4 : 3), z: eye.z + (dz / d) * far };
  }

  // ------------------------------------------------------------ the journal

  get audible(): boolean { return this.sound.running; }

  /** Pieces for somebody who reads about them, as if the singers stood in front of the player. */
  recite(parts: readonly number[]): number {
    const { sound, song, player, quiet } = this;
    if (!sound.running) return 0;
    if (song.stage !== 'quiet') song.stop();
    sound.hush(true);
    let lead = BREATH;
    for (const at of parts) {
      const piece = pieceAt(at, parts.length > 1 ? S.tree.all : undefined);
      quiet.push(sound.sing(piece.singer, piece, lead, () => { const { x, y, z } = player.body.position, { yaw } = player.look; return { x: x - Math.sin(yaw) * 5, y: y + 1.6, z: z - Math.cos(yaw) * 5 }; }));
      lead += piece.seconds;
    }
    return lead + 0.4;
  }

  hush(cut: boolean): void {
    if (cut) for (const stop of this.quiet) stop();
    this.quiet.length = 0;
    this.sound.hush(false);
  }

  // ------------------------------------------------------------ every frame

  /** Looks who is there. Whoever sings already is heard from a little further away. */
  private look(humming: boolean, here = true): void {
    const { world: { wildlife: { herd, newcomers: { striders }, great, visitor }, stones: circle, cave, night }, player, riding, near, moment, song } = this, { x, z } = player.body.position, { level } = visitor, now = song.stage === 'quiet' ? null : song.piece?.singer;
    const within = (who: Singer, far: number) => far < W[who] * (who === now ? 1.4 : 1), away = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z);
    near.clear();
    if (level === 'land' && !riding.active) {
      const grazer = herd.singer(visitor), strider = striders.singer(visitor);
      if (within('stones', away(stones))) near.set('stones', !circle.round.singing);
      if (within('grazers', away(grazer))) near.set('grazers', grazer.atEase);
      if (within('striders', away(strider))) near.set('striders', strider.atEase);
    }
    if (cave.deep && within('cave', away(hall))) near.set('cave', !cave.song.singing);
    if (great.ridden) near.set('ray', riding.state === 'air' && great.flown > 30 && great.left > 150);
    else if (level === 'aloft' && great.waiting && within('ray', away(great))) near.set('ray', true);
    moment.still = !here ? 0 : riding.state === 'air' ? 1 : player.stillness.value;
    moment.tree = (level === 'land' || this.world.crown.holds(player.body.position)) && !riding.active && away(heroTree) < W.tree * (song.atTree ? 1.4 : 1);
    moment.night = night > 0.5;
    moment.up = player.look.pitch * DEG;
    moment.humming = humming;
  }

  /** `here`: the player is in the canyon with their thoughts, and not in a menu or in the journal. */
  update(dt: number, humming: boolean, eye: Place, here: boolean): void {
    const { song, sound, world, player, riding } = this, B = S.bloom, calm = settings.values.reducedMotion;
    this.look(humming, here);
    song.update(dt, this.moment);
    if (humming) sound.lean(this.tone);
    world.songLights.update(dt, {
      eye, yaw: player.look.yaw, turned: riding.state === 'air' && !calm ? world.wildlife.great.turned : 0, wanted: song.stage === 'listens' ? song.found : -1, note: song.note, level: song.level, night: world.night, calm,
    });
    this.since += dt;
    // The guide goes on to something else.
    if (song.asleep) { this.since = Infinity; world.serenade = Math.max(0, world.serenade - dt * 2); return; }
    const t = this.since;
    world.serenade = t < B.opens + B.stays + B.closes ? Math.min(1, t / B.opens, (B.opens + B.stays + B.closes - t) / B.closes, world.night) : 0;
  }
}
