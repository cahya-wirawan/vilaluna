// While the guide walks, the player's own forest is set aside: what they have planted, who trusts them, which places they
// have found. Afterwards everything is as it was, and a little older.
import { CONFIG } from '../config.ts';
import { settings } from '../core/settings.ts';
import type { Keepsake } from '../core/keepsake.ts';
import type { Journal } from '../journal/journal.ts';
import type { Gifts } from '../gift/gifts.ts';
import { recall, type Sown, type Trait } from '../world/growth.ts';
import { onIsle } from '../world/places.ts';
import { LAND } from './ways.ts';
import type { ForestSong } from '../world/forestSong.ts';
import type { Tune } from '../world/stoneCircle.ts';
import type { Guests } from '../world/guests.ts';
import type { Dream, Keepsake as Left } from '../world/dreams.ts';
import type { Lamps } from '../world/lamps.ts';
import { dayOver, type KeptDay } from '../world/firstDay.ts';
import { newSprout, type KeptSprout } from '../world/leafSeed.ts';
import type { KeptPipes } from '../world/windPipes.ts';
import type { Seasons } from '../world/seasons.ts';
import type { Weather } from '../world/weather.ts';
import type { Wonders } from '../world/wonders.ts';
import type { KeptChildhood, Worn } from '../wildlife/childhood.ts';
import type { Game } from './guide.ts';

interface Aside {
  at: number; sown: Sown[]; guests: Guests['kept']; seed: string | null; trait: Trait | null; gifts: Gifts['kept']; trust: number; visits: number; worn: Worn[]; grown: KeptChildhood; found: string[]; shown: string[]; tune: Tune | null; song: ForestSong['kept']; carved: string[]; way: boolean; lamps: Lamps['all']; leaf: boolean; sprout: KeptSprout; rocks: string[]; year: string[]; season: Seasons['only'];
  hour: number; day: number; only: Wonders['only']; sky: Weather['only']; held: boolean; rain: number; wet: number; stats: boolean; lessons: () => void;
  dreams: { known: Dream[]; day: Dream[] }; left: Left | null; lilies: string[]; music: number; pipes: KeptPipes; first: KeptDay;
  feet: { x: number; y: number; z: number }; look: { yaw: number; pitch: number }; aloft: boolean; /** Height of the eyes of someone who was in the water. */ dived: number | null;
}

export class Shelter {
  private readonly game: Game;
  private readonly keepsake: Keepsake;
  private readonly journal: Journal;
  private aside: Aside | null = null;

  constructor(game: Game, keepsake: Keepsake, journal: Journal) {
    this.game = game;
    this.keepsake = keepsake;
    this.journal = journal;
  }

  /** Begins with a forest that knows nobody. */
  open(): void {
    if (this.aside) return;
    const { world, touching, ui, player, riding, singing, gifts, giving } = this.game, { planting, guests, places, finds, cave, clock, weather, garden, wonders, carved, rim, lamps } = world, { young, herd, cradle } = world.wildlife;
    giving.cancel();
    // Whoever sleeps is back where they fell asleep.
    this.game.dreaming.abort();
    this.keepsake.write();
    this.keepsake.paused = true;
    this.journal.lend();
    this.aside = {
      at: performance.now(), sown: [...planting.sown, ...touching.rooting], guests: guests.kept, seed: touching.carried, trait: touching.trait, gifts: gifts.kept, trust: young.trust, visits: young.visits, worn: young.worn.splice(0), grown: cradle.kept, found: [...places.found], shown: [...finds.known], tune: cave.song.tune, song: singing.song.kept, carved: [...carved.known], way: rim.state !== 'asleep', lamps: lamps.all, leaf: player.gliding.own, sprout: world.leafSeed.state, rocks: [...world.skyRocks.known], year: [...world.yearTree.known], season: world.seasons.only,
      dreams: world.dreams.kept, left: world.dreams.lies, lilies: world.lilies.known, music: world.gardenSong.heard, pipes: world.pipes.kept, first: world.firstDay.kept,
      hour: clock.hour, day: clock.day, only: wonders.only, sky: weather.only, held: clock.held, rain: weather.rain, wet: weather.wet, stats: ui.showsStats, lessons: ui.keepLessons(),
      feet: { ...player.body.position }, look: player.look, aloft: garden.aloft(player.body.position), dived: player.diving.state === 'under' ? player.diving.eye : null,
    };
    // Whoever is in the air comes back to the garden.
    if (riding.active) { const { x, z } = CONFIG.ride.home; Object.assign(this.aside, { feet: { x, y: garden.height(x, z), z }, aloft: true }); }
    // And whoever sails there goes on from the landing on the great tree.
    else if (player.gliding.active) { const { crown } = world, { top } = CONFIG.crown; Object.assign(this.aside, { feet: { x: crown.foot.x + top.x, y: crown.foot.y + top.y, z: crown.foot.z + top.z }, aloft: true }); }
    // Whoever sits on the wandering leaf stands at the nearest shore afterwards.
    if (this.game.boating.active) {
      const { boat } = world, at = boat.lake.shore(boat.x, boat.z, boat.yaw), { spawn } = CONFIG.world;
      Object.assign(this.aside, { feet: at ?? { x: spawn.x, y: 80, z: spawn.z } });
      this.game.boating.abort();
    }
    world.boat.reset();
    player.gliding.abort();
    player.gliding.own = false;
    // The leaves at the top are open, except in the chapter about them.
    world.leafSeed.restore(newSprout(), true);
    world.firstDay.restore(dayOver());
    planting.clear();
    gifts.clear();
    guests.restore(null);
    touching.empty();
    places.found.clear();
    cave.song.tune = null;
    singing.restore(null);
    finds.restore([]);
    // What the guide passes by is not what the player has seen.
    carved.restore([]);
    carved.lent = true;
    rim.close();
    lamps.restore(null);
    world.skyRocks.restore([]);
    world.lilies.restore([]);
    world.yearTree.restore([]);
    world.dreams.restore(null);
    world.gardenSong.restore(0);
    world.pipes.restore(null);
    young.visits = cradle.shown = 0;
    cradle.restore({ dawns: 0, bud: null, little: null });
    young.renew(0, herd.all[0]);
    // The guide shows rare days and the weather in chapters of their own, and at no other time.
    wonders.only = weather.only = 'none';
    // And it walks in the time of deep green, except for the chapter about the seasons.
    world.seasons.only = 'green';
    world.seasons.settle(clock.hour, clock.day, weather.rain);
    world.wildlife.migrants.settle();
  }

  /** `back`: also to the place and the hour at which the walk began. `toured`: they have seen all of it. */
  close(back: boolean, toured = false): void {
    const { aside: a } = this;
    if (!a) return;
    this.aside = null;
    const { world, touching, riding, singing, player, ui, gifts } = this.game, { planting, guests, places, finds, cave, clock, weather, wonders, carved, rim, lamps } = world, { young, herd, cradle } = world.wildlife;
    const away = (performance.now() - a.at) / 1000;
    planting.clear();
    for (const sown of recall(a.sown, planting.kinds, away)) planting.plant(sown);
    guests.restore(a.guests, away);
    gifts.restore(a.gifts);
    if (a.seed) touching.carry(a.seed, undefined, a.trait);
    else touching.empty();
    places.found.clear();
    for (const name of a.found) places.found.add(name);
    cave.song.tune = a.tune;
    singing.restore(a.song);
    singing.song.asleep = false;
    finds.restore(a.shown);
    carved.restore(a.carved);
    carved.lent = false;
    rim.close();
    if (a.way) rim.open();
    lamps.restore(a.lamps);
    world.skyRocks.restore(a.rocks);
    world.lilies.restore(a.lilies);
    // Whoever walks on alone from the leaf stays on it.
    if (back || !this.game.boating.active) { this.game.boating.abort(); world.boat.reset(); }
    world.yearTree.restore(a.year);
    world.dreams.restore(a.dreams);
    world.gardenSong.restore(a.music);
    world.pipes.restore(a.pipes);
    world.dreams.only = null;
    world.dreams.lies = a.left;
    world.seasons.only = a.season;
    world.seasons.settle(a.hour, a.day, a.rain);
    world.wildlife.migrants.settle();
    // Whoever walks on alone from the air still gets down softly.
    player.gliding.own = a.leaf;
    // And from the island over the clouds only a leaf leads back.
    if (!back && !a.leaf && onIsle(player.body.position)) player.place(LAND.edge.x, LAND.edge.z, -88, -4);
    world.leafSeed.restore(a.sprout, a.leaf, away);
    // Whoever has seen everything doesn't have to be shown the first steps.
    world.firstDay.restore(toured ? dayOver() : a.first);
    young.visits = a.visits;
    for (const w of a.worn) w.age += away;
    young.worn.splice(0, Infinity, ...a.worn);
    cradle.shown = a.shown.length;
    cradle.restore(a.grown);
    young.renew(a.trust, herd.all[0]);
    clock.held = a.held;
    clock.day = a.day;
    wonders.only = a.only;
    weather.only = a.sky;
    ui.toggleStats(a.stats);
    a.lessons();
    if (back) {
      riding.abort();
      player.stillness.rest();
      clock.set(a.hour);
      weather.set(a.rain > 0.5);
      weather.wet = a.wet;
      const yaw = (a.look.yaw * 180) / Math.PI, pitch = (a.look.pitch * 180) / Math.PI;
      if (a.dived !== null) player.plunge(a.feet.x, a.dived, a.feet.z, yaw, pitch);
      else player.place(a.feet.x, a.feet.z, yaw, pitch, a.aloft, a.feet.y + 1.6);
    }
    weather.mode = settings.values.weather;
    this.journal.giveBack();
    this.keepsake.paused = false;
    this.keepsake.write();
  }
}
