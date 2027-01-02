// Everything that can be photographed for the journal, from the world as it is at this moment.
import type { Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { archAt } from '../world/archPlan.ts';
import { quality } from '../core/quality.ts';
import { Company } from '../wildlife/company.ts';
import { reachOf } from '../wildlife/signs.ts';
import { bellHeart } from '../world/deepPlan.ts';
import { glowOf } from '../world/farStorm.ts';
import { BLOOM } from '../world/leafBoatShape.ts';
import { onIsle } from '../world/places.ts';
import { onRim } from '../world/rimPlan.ts';
import type { World } from '../world/world.ts';
import { PLANT_PAGES } from './pages.ts';
import type { Around, Aloft, Scenery, Subject } from './sight.ts';

/** The page of each nest. */
const NESTS = { moths: 'cocoons', snail: 'pearls', tumbler: 'bowl', bloomtail: 'leafhouse' } as const;
const L = CONFIG.journal.least, W = CONFIG.journal.weight, RAD = Math.PI / 180;

/** Things that don't move and are never gone: places, and the plants of the canyon. Planted ones are added as they are. */
const placesIn = (world: World): Subject[] => {
  const { garden, stones } = world, { plan } = garden, tarn = CONFIG.world.pools.find((p) => p.name === 'tarn')!, foot = world.water.foot, circle = CONFIG.world.stones, isle = world.isle, middle = plan.path[Math.floor(plan.path.length / 2)], ends = [plan.path[0], plan.path.at(-1)!];
  const arch = archAt(0.5), { spots } = stones, level = spots.reduce((sum, s) => sum + s.y + s.height / 2, 0) / spots.length, weight = W.place;
  return [
    { page: 'at-bridge', at: { x: middle[0], y: middle[1], z: middle[2] }, r: Math.hypot(ends[0][0] - ends[1][0], ends[0][2] - ends[1][2]) * 0.3, least: L.bridge, weight },
    { page: 'at-garden', at: { x: plan.x, y: plan.level - 3, z: plan.z }, r: plan.radius, least: L.garden, weight },
    { page: 'at-foot', at: { x: foot.x, y: foot.y + 3, z: foot.z }, r: 4, least: L.foot, weight },
    { page: 'at-arch', at: { x: arch.x, y: arch.y - 5, z: arch.z }, r: 17, least: L.arch, weight },
    { page: 'at-stones', at: { x: circle.x, y: level, z: circle.z }, r: circle.radius, least: L.stones, weight },
    { page: 'at-tarn', at: { x: tarn.x, y: tarn.level, z: tarn.z }, r: Math.min(tarn.rx, tarn.rz), least: L.tarn, weight },
    // Any two of the hollow rocks beside each other are the edge.
    ...world.pipeSpots.slice(1).map((s, i) => ({ page: 'at-edge', at: { x: (s.x + world.pipeSpots[i].x) / 2, y: s.y + 1, z: (s.z + world.pipeSpots[i].z) / 2 }, r: 4.5, least: L.edge, weight })),
    { page: 'at-isle', at: { x: isle.x, y: isle.y + 4, z: isle.z }, r: 11, least: L.isle, weight },
  ];
};

export class Subjects {
  private readonly world: World;
  private readonly places: Subject[];
  /** Where each moth is: x, y, z and something else. They fly on the graphics chip, and it takes a moment to ask there. */
  moths: Float32Array | null = null;

  constructor(world: World) {
    this.world = world;
    this.places = placesIn(world);
  }

  /** In the water below the fen. */
  private below(eye: Vector3): Scenery {
    const { glints, lanterns, whale, plan } = this.world.deep, blue = CONFIG.world.deep.rooms.find((r) => r.name === 'blue')!, subjects: Subject[] = [];
    const add = (page: 'whale' | 'drifter' | 'glint' | 'waterbell' | 'anemone' | 'shelf' | 'weed', x: number, y: number, z: number, r: number, weight: number) => { subjects.push({ page, at: { x, y, z }, r, least: L[page], weight }); };
    add('whale', whale.x, whale.y, whale.z, CONFIG.deep.whale.length / 2, W.animal * 1.15);
    for (const l of lanterns.all) add('drifter', l.x, l.y - l.r * 0.5, l.z, l.r * 1.3, W.animal);
    for (let i = 0; i < glints.count; i++) add('glint', glints.at[i * 3], glints.at[i * 3 + 1], glints.at[i * 3 + 2], glints.size[i], W.animal * 0.9);
    // All of them together are as good a subject as a single one.
    subjects.push({ page: 'glint', at: glints.middle, r: 1.2, least: 0.16, weight: W.animal });
    const near = (x: number, z: number) => Math.hypot(x - eye.x, z - eye.z) < 14;
    for (const b of plan.bells) if (near(b[0], b[2])) { const h = bellHeart(b); add('waterbell', h.x, h.y, h.z, b[4] * 1.6, W.plant); }
    for (const [x, y, z, , , , h] of plan.anemones) if (near(x, z)) add('anemone', x, y + h * 0.6, z, h * 0.8, W.plant);
    for (const [x, y, z, , , r] of plan.fans) if (near(x, z)) add('shelf', x, y, z, r, W.plant * 0.9);
    for (const [x, y, z, h] of plan.weeds) if (near(x, z)) add('weed', x, y + h / 2, z, h / 2, W.plant * 0.8);
    const wide = Math.hypot((eye.x - blue.x) / blue.rx, (eye.z - blue.z) / blue.rz) < 1.05;
    return { subjects, aloft: [], around: [{ page: wide ? 'at-blue' : 'at-deep', weight: 0.4 }] };
  }

  /** `eye`: where the camera is. */
  now(eye: Vector3): Scenery {
    const { world } = this, { wildlife, wonders, cave, weather, atmosphere, falling, garden } = world, { herd, young, shoal, newcomers, great } = wildlife;
    // Whatever a dream shows, a picture of it is one of the dream.
    if (world.dreams.look) return { subjects: [], aloft: [], around: [{ page: `dream-${world.dreams.look}`, weight: 1 }] };
    if (cave.inside) return { subjects: [], aloft: [], around: [{ page: 'at-cave', weight: 1 }] };
    if (world.deep.inside) return this.below(eye);
    const subjects: Subject[] = [...this.places], aloft: Aloft[] = [], around: Around[] = [], weight = W.animal;
    const add = (page: string, at: { x: number; y: number; z: number }, up: number, r: number, least: number, w = weight) => { subjects.push({ page, at: { x: at.x, y: at.y + up, z: at.z }, r, least, weight: w }); };
    for (const g of herd.all) add('grazer', g.pose.at[0], 0, 1.5 * g.size, L.grazer);
    add(young.grownUp ? 'grown' : 'young', young.pose.at[0], 0, 1.4 * young.size, L.young, weight * 1.15);
    // Somebody who has met the first one only when it was grown finds a young grazer again.
    const { little, rhythm } = herd, { cradle } = wildlife;
    if (little?.here) for (const page of ['little', 'young']) add(page, little.pose.at[0], 0, 1.4 * little.size, L.little, weight * (page === 'little' ? 1.3 : 1.1));
    if (cradle.state !== 'none') add('bud', cradle.at, cradle.open > 0.5 ? 0.4 : 1.05 * cradle.size, 1.05 * cradle.size, L.bud, W.sign);
    // What they are doing says more than who they are.
    const asleep = herd.all.every((g) => g.habit === 'asleep');
    if (asleep && rhythm?.vigil && rhythm.nest === rhythm.vigil) add('vigil', cradle.at, 0.8, 4.2, L.vigil, W.habit * 1.1);
    else if (asleep) add('asleep', { x: (herd.all[0].x + herd.all[1].x) / 2, y: (herd.all[0].y + herd.all[1].y) / 2, z: (herd.all[0].z + herd.all[1].z) / 2 }, 0.8, 2.1, L.asleep, W.habit);
    for (const g of herd.everyone) if (g.habit && g.habit !== 'asleep') add(g.habit, g.pose.at[0], 0, 1.5 * g.size, L[g.habit], W.habit);
    for (const f of shoal.all) add('fish', f, 0, f.length * 0.5, L.fish);
    for (const s of newcomers.striders.all) add('strider', s.pose.at[0], 0, 1.1 * s.size, L.strider);
    for (const s of newcomers.striders.all) if (s.tucked) add('tucked', s.pose.at[0], 0, 1.1 * s.size, L.tucked, W.habit);
    for (const s of newcomers.snails.all) add('snail', s, 0.3 * s.size, 0.55 * s.size, L.snail);
    for (const t of newcomers.tumblers.all) add('tumbler', t, 0.6 * t.size, 0.75 * t.size, L.tumbler);
    for (const r of newcomers.rays.all) add('ray', r, 0, 0.5 * r.span, L.ray);
    add('great', great, 0, 0.5 * great.span, L.great);
    for (const c of wildlife.cloudwings.all) add('cloudwing', c, c.landed ? 0.7 * c.size : 0, (c.landed ? 0.75 : 1.3) * c.size, L.cloudwing);
    const { sailkins, noddlings } = wildlife.treetop;
    for (const s of sailkins.all) add('sailkin', s, 0, 0.5 * s.size, L.sailkin);
    for (const n of noddlings.all) add('noddling', n, 0.45 * n.size, 0.55 * n.size, L.noddling);
    for (const p of world.crown.parasols) if (p.grown > 0.8 && p.rolled < 0.35) add('parasol', p, 1.4 * p.size, 1.4 * p.size, L.parasol, W.tree);
    const { migrants } = wildlife, { yearTree } = world;
    for (const w of migrants.whirlets.all) if (w.here > 0.9) add('whirlet', w, 0, 0.6 * w.size, L.whirlet);
    for (const t of migrants.thrums.all) if (t.here > 0.9) add('thrum', t, 0, 0.5 * t.size, L.thrum);
    for (const k of migrants.keepers.all) if (k.rise > 0.45) add('keeper', { x: k.x + k.head.x * 0.5, y: k.y, z: k.z + k.head.z * 0.5 }, k.size * 0.6 * k.rise, 0.5 * k.size, L.keeper);
    if (migrants.frostwing.here > 0.9) add('frostwing', migrants.frostwing, 0, 0.8 * migrants.frostwing.size, L.frostwing);
    // From far away it is a place, and from close by what it carries.
    add('at-year', yearTree, 1.6, 1.6, L.hill, W.place);
    if (world.seasons.share[yearTree.season] > 0.7) add(`year-${yearTree.season}`, yearTree, 1.7, 1.6, L.year, W.secret);
    const { bloomtail, signs } = wildlife.company.lodgers;
    if (bloomtail.present) add('bloomtail', bloomtail, 0.4 * bloomtail.size, 0.55 * bloomtail.size, L.bloomtail, weight * 1.15);
    for (const s of signs) { const page = s.nest ? NESTS[s.guest] : 'trace'; add(page, Company.middle(s), 0, reachOf(s), L[page], W.sign); }
    // A garden that plays: the light, and everybody around the oldest plant.
    const { gardenSong: song } = world, light = song.playing ? song.light(0) : null;
    if (light) add('plays', light, 0, 1.3, L.plays, W.rare * 1.15);
    if (light && song.bed) add('plays', song.bed.heart, Math.min(1.3, song.bed.heart.height * 0.6), 2, L.plays, W.rare * 1.15);
    const { moths } = this, all = moths ? Math.min(quality.moths, moths.length / 4) : 0;
    for (let i = 0; i < all; i++) add('moth', { x: moths![i * 4], y: moths![i * 4 + 1], z: moths![i * 4 + 2] }, 0, CONFIG.wildlife.moths.span * 0.5, L.moth);
    const i = wildlife.moths.sitter * 4, { at } = wildlife.noseMoth;
    if (i >= 0 && i < all * 4 && Math.hypot(moths![i] - at.x, moths![i + 1] - at.y, moths![i + 2] - at.z) < 0.2) add('nose', at, 0, 0.4, L.nose, W.secret);
    // What is still hidden can't be in a picture. What is awake may be larger than what lies there asleep.
    for (const f of world.finds.all) if (world.finds.known.has(f.name)) add(`find-${f.name}`, f, CONFIG.finds.high[f.name] * (f.name === 'flower' ? 1 : 0.5) + (f.name === 'moths' ? 0.5 * f.stir : 0), f.name === 'flower' ? 0.3 : f.r * 0.8, L.secret, W.secret);
    for (const s of world.skyRocks.all) if (s.name !== 'lily' && Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z) < 45) add(`rock-${s.name}`, s, CONFIG.skyRocks.high[s.name] * 0.7, CONFIG.skyRocks.size[s.name], L.rock, W.secret);
    // Whoever sits on the leaf has only the front of it before them.
    const { boat, lilies } = world, level = CONFIG.world.fen.water, aboard = Math.hypot(boat.x - eye.x, boat.z - eye.z) < 0.9 && eye.y < level + 2.2, front = aboard ? boat.at(1) : boat;
    add('wanderleaf', { x: front.x, y: level + 0.2, z: front.z }, 0, aboard ? 0.7 : 1.4, L.leaf, W.plant * 1.1);
    if (lilies.whole) { const [side, up, back] = BLOOM.at, at = boat.at(-back, side); add('sevenpetals', { x: at.x, y: level + up, z: at.z }, 0, 0.2, L.petals, W.secret); }
    for (const l of lilies.all) if (l.open > 0.3 && Math.hypot(l.x - eye.x, l.z - eye.z) < 14) add('ripplelily', { x: l.x + l.dx, y: level + 0.15, z: l.z + l.dz }, 0, l.size, L.lily, W.plant * 1.2);
    // Plants that are far away can't fill enough of a picture, also when it is zoomed in.
    for (const list of [world.trees, world.plants]) for (const p of list) {
      const page = PLANT_PAGES[p.species];
      if (!page || Math.hypot(p.x - eye.x, p.z - eye.z) > (p.kind === 'tree' ? 130 : 22)) continue;
      const place = page.startsWith('at-'), r = Math.max(p.height / 2, p.radius * 0.8);
      add(page, p, p.height * (p.kind === 'tree' ? 0.6 : 0.5), r, place ? L[p.species as 'hero' | 'elder' | 'raft'] : L[page as 'fern'], place ? W.place : p.kind === 'tree' ? W.tree : W.plant);
      if (p.kind !== 'tree' && wonders.bloom > 0.5) add('bloom', p, p.height * 0.5, r, 0.05, W.rare);
    }
    const feet = { x: eye.x, y: eye.y - 1, z: eye.z }, high = world.places.all.find((p) => p.name === 'crown')!;
    if (onIsle(feet)) around.push({ page: 'at-isle', weight: 0.5 });
    else if (world.onRock(feet)) around.push({ page: 'at-rock', weight: 0.5 });
    else if (garden.within(feet)) around.push({ page: 'at-garden', weight: 0.4 });
    if (Math.hypot(high.x - eye.x, high.z - eye.z) < high.r && high.holds!(feet)) around.push({ page: 'at-crown', weight: 0.5 });
    // The ledge is only a piece of the wall for those who can't get there.
    if (onRim(feet)) around.push({ page: 'at-rim', weight: 0.6 });
    else if (world.rim.state === 'there') add('at-rim', { x: CONFIG.rim.x, y: CONFIG.rim.level, z: CONFIG.rim.z - 2 }, -1, 6, L.rim, W.place);
    if (weather.rain > 0.4) around.push({ page: 'rain', weight: 0.45 });
    if (weather.mist * (1 - weather.parted) > 0.45) around.push({ page: 'mist', weight: 0.5 });
    if (weather.wind > 0.5) around.push({ page: 'wind', weight: 0.4 });
    // The bow stands in the air, also in front of a wall that is some way off.
    if (weather.bow > 0.4) for (let i = -2; i <= 2; i++) aloft.push({ page: 'rainbow', towards: atmosphere.onBow(i * 24), r: 0.2, least: 0, weight: W.rare, before: CONFIG.weather.bow.before });
    for (const g of world.farStorm.glows) if (glowOf(g) > 0.25) aloft.push({ page: 'storm', towards: g, r: Math.max(0.2, g.wide), least: 0, weight: W.rare });
    const hidden = wonders.dark > 0.6;
    // The planet covers the sun then, and whoever turns the other way still sees what it does to the canyon.
    if (hidden) around.push({ page: 'eclipse', weight: 0.6 });
    if (atmosphere.overcast.value < 0.5) aloft.push({ page: hidden ? 'eclipse' : 'planet', towards: atmosphere.planetDirection.value, r: CONFIG.sky.planet.radiusDeg * RAD, least: L.planet, weight: hidden ? W.rare : W.planet });
    if (world.night > 0.5) for (const towards of falling.visible) aloft.push({ page: 'stars', towards, r: 0.25, least: 0, weight: W.rare });
    return { subjects, aloft, around };
  }
}
