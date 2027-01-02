// What the guide shows, chapter by chapter. Each one begins at a place of its own, so that a visitor can jump to any of them.
// `check` notes whether what was shown has really happened; tests read these notes.
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { archAt } from '../world/archPlan.ts';
import { SINGERS } from '../world/forestSong.ts';
import { heir } from '../world/growth.ts';
import type { Bearing } from '../wildlife/skyway.ts';
import type { Guest } from '../world/guests.ts';
import type { Plant } from '../world/forestPlan.ts';
import { sampleGarden } from '../world/gardenScore.ts';
import { Company } from '../wildlife/company.ts';
import { doorOf } from '../wildlife/signs.ts';
import type { Spot } from '../wildlife/paths.ts';
import { openLink } from '../gift/letter.ts';
import type { Act, Chapter, Guide } from './guide.ts';
import { bellHeart } from '../world/deepPlan.ts';
import type { Course } from '../world/lake.ts';
import { BLOOM } from '../world/leafBoatShape.ts';
import { newSprout } from '../world/leafSeed.ts';
import type { SkyName } from '../world/skyPlan.ts';
import { bridgeWay, CAVE_BACK, CAVE_WAY, climb, CLOUD_FLIGHT, CRYSTALS, DEEP, FLIGHT, LAND, PADS, PLACES } from './ways.ts';
import { distanceTo, wrapAngle } from './steps.ts';

type Place = { x: number; y: number; z: number };
const RAD = Math.PI / 180;

// ---------------------------------------------------------------- what the chapters share

const feet = (g: Guide): Place => g.game.player.body.position;
/** A direction seen from where the visitor looks now, in degrees: to the left and up. */
const aside = (g: Guide, left: number, up = 0) => { const { yaw } = g.game.player.look; return { yaw: yaw + left * RAD, pitch: up * RAD }; };
/** The planet with its ring. */
const planet = (g: Guide) => { const d = g.game.world.atmosphere.planetDirection.value; return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(d.y) * 0.8 }; };
/** The part of a plant that a hand would touch. */
const heart = (p: Plant): Place => ({ x: p.x, y: p.y + p.height * (p.kind === 'bell' ? 0.85 : 0.5), z: p.z });
/** The closest plant of a kind around a place. */
const closest = (g: Guide, at: Spot, fits: (p: Plant) => boolean): Plant | null => g.game.world.plants.filter(fits).sort((a, b) => distanceTo(a, at) - distanceTo(b, at))[0] ?? null;
/** Where a hand would lie on a trunk, seen from here. */
const bark = (g: Guide, tree: Plant): Place => { const f = feet(g), d = distanceTo(f, tree) || 1; return { x: tree.x + ((f.x - tree.x) / d) * tree.trunk * 0.8, y: f.y + 1.35, z: tree.z + ((f.z - tree.z) / d) * tree.trunk * 0.8 }; };
const treeOf = (g: Guide, x: number, z: number): Plant => g.game.world.trees.slice().sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];

/** Ground close by that a hand would reach, and not a plant or a stone on the way. */
const ground = (g: Guide): Place | null => {
  const { world, camera, touching } = g.game, f = feet(g), { yaw } = g.game.player.look, spots: { at: Place; turn: number }[] = [];
  for (let i = -8; i <= 8; i++) for (const d of [1.3, 1.6, 1.9]) {
    const a = yaw + i * 0.35, at = { x: f.x - Math.sin(a) * d, y: 0, z: f.z - Math.cos(a) * d };
    at.y = world.garden.ground({ ...at, y: f.y + 0.4 });
    if (Math.abs(at.y - f.y) > 0.6) continue;
    const c = camera.position, l = g.away(at), ahead = { x: (at.x - c.x) / l, y: (at.y - c.y) / l, z: (at.z - c.z) / l }, solid = world.physics.distance(c, ahead, l + 0.5, g.game.player.body.collider) ?? l;
    if (solid < l - 0.12) continue;
    const reach = touching.find(c, ahead, solid);
    // A little away from plants, because the look sways.
    if (reach?.kind === 'ground' || (reach?.kind === 'soil' && !reach.why)) spots.push({ at, turn: Math.abs(i) + (world.plantsNear(at, 0.9).length ? 4 : 0) });
  }
  return spots.sort((a, b) => a.turn - b.turn)[0]?.at ?? null;
};
/** Green ground a few steps away, in plain sight, for a seed that is thrown. */
const clearing = (g: Guide): Place | null => {
  const { world, camera, touching } = g.game, c = camera.position, f = feet(g), { yaw } = g.game.player.look, kind = touching.carried;
  for (const i of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) for (const d of [4.6, 5.4, 3.9]) {
    const a = yaw + i * 0.3, x = f.x - Math.sin(a) * d, z = f.z - Math.cos(a) * d, at = { x, y: world.garden.ground({ x, y: f.y + 0.4, z }), z };
    const l = g.away(at), ahead = { x: (at.x - c.x) / l, y: (at.y - c.y) / l, z: (at.z - c.z) / l }, solid = world.physics.distance(c, ahead, l + 1, g.game.player.body.collider) ?? l;
    if (kind && Math.abs(solid - l) < 0.4 && !touching.find(c, ahead, solid) && !world.planting.refuse(kind, at) && !world.plantsNear(at, 0.9).length) return at;
  }
  return null;
};
/** A place beside a trunk, between its roots, from where a hand reaches it. The one closest to the visitor. */
const beside = (g: Guide, tree: Plant): Spot | null => {
  const { world, touching, player } = g.game, f = feet(g), own = player.body.collider, spots: Spot[] = [];
  for (let i = 0; i < 24; i++) for (let d = tree.trunk + 0.7; d < tree.trunk + 3.2; d += 0.25) {
    const a = (i / 24) * Math.PI * 2, x = tree.x + Math.sin(a) * d, z = tree.z + Math.cos(a) * d, y = world.garden.ground({ x, y: f.y + 0.4, z });
    // Nothing overhead, and no root underfoot.
    if (Math.abs(y - f.y) > 2.5 || Math.abs((world.physics.distance({ x, y: y + 2.4, z }, { x: 0, y: -1, z: 0 }, 3, own) ?? 0) - 2.4) > 0.1) continue;
    const eye = { x, y: y + CONFIG.player.eyeHeight, z }, at = { x: tree.x + Math.sin(a) * tree.trunk * 0.8, y: y + 1.35, z: tree.z + Math.cos(a) * tree.trunk * 0.8 }, l = Math.hypot(at.x - x, at.y - eye.y, at.z - z);
    const ahead = { x: (at.x - x) / l, y: (at.y - eye.y) / l, z: (at.z - z) / l }, reach = touching.find(eye, ahead, world.physics.distance(eye, ahead, 80, own) ?? 80);
    if (reach && 'plant' in reach && reach.plant === tree) spots.push({ x, z });
  }
  return spots.sort((a, b) => distanceTo(a, f) - distanceTo(b, f))[0] ?? null;
};
/** Goes up to a tree. Its roots spread wide, so this ends as soon as the ring lights up. */
function* upTo(g: Guide, tree: Plant, kind: 'tree' | 'lantern'): Act {
  const look = () => bark(g, tree);
  if (!g.plain) { yield* g.walk([tree], { look, pace: 0.8, until: () => g.game.touching.reach?.kind === kind }); return; }
  const at = beside(g, tree);
  if (at) yield* g.walk([at], { look });
}

/** Catches a seed that drifts by. They move, so it takes whichever is easiest just now. `none`: what to do when all of them are gone. */
function* catchSeed(g: Guide, none: () => Act): Act {
  const { touching, camera, world: { seeds } } = g.game, ahead = new Vector3();
  let one: ReturnType<typeof seeds.easiest> = null;
  const easiest = () => (one = seeds.easiest(camera.position, camera.getWorldDirection(ahead), 2.4, one));
  for (let i = 0; i < 6 && !touching.carried; i++) {
    if (easiest()) yield* g.touch('seed', easiest, { limit: 3.5, only: true });
    else yield* none();
  }
}

/** Somewhere to walk to, about so many metres away, where no animal stands in the way. */
const openWay = (g: Guide, metres: number): Spot | null => {
  const { wildlife, land } = g.game.world, f = feet(g), { yaw } = g.game.player.look, ways: { to: Spot; worth: number }[] = [];
  const others = [...wildlife.herd.all.map((a) => ({ a, room: 2.6 })), { a: wildlife.young, room: 1.2 }];
  for (let i = 0; i < 24; i++) for (const d of [metres, metres * 0.75]) {
    const a = (i / 24) * Math.PI * 2, dx = -Math.sin(a), dz = -Math.cos(a), to = { x: f.x + dx * d, z: f.z + dz * d };
    if (!wildlife.onFoot.free(to.x, to.z) || !wildlife.onFoot.clear(f, to)) continue;
    const tight = others.reduce((sum, o) => { const x = o.a.x - f.x, z = o.a.z - f.z, along = Math.min(d, Math.max(0, x * dx + z * dz)); return sum + Math.max(0, o.room - Math.hypot(x - dx * along, z - dz * along)); }, 0);
    ways.push({ to, worth: d * 0.3 - tight * 4 - Math.abs(land.height(to.x, to.z) - f.y) * 0.5 - Math.abs(wrapAngle(a - yaw)) * 0.4 });
  }
  return ways.sort((a, b) => b.worth - a.worth)[0]?.to ?? null;
};

// ---------------------------------------------------------------- the terraces

function* arrival(g: Guide): Act {
  const { spawn, heroTree } = CONFIG.world;
  yield* g.scene({ x: spawn.x, z: spawn.z, yaw: spawn.yawDeg, pitch: spawn.pitchDeg, hour: 8.2 });
  yield* g.say('Welcome to Vilaluna, a quiet canyon on a moon far from here. This walk goes to every place in it. You can take over whenever you like.');
  yield* g.wait(1.5);
  g.look(planet(g));
  yield* g.say('The mouse looks around.', 'mouse');
  const { yaw } = g.game.player.look;
  yield* g.aim(aside(g, 48, 3), 0.1);
  const left = g.game.player.look.yaw;
  yield* g.aim(aside(g, -78, 6), 0.1);
  g.check('look around', left - yaw > 0.6 && left - g.game.player.look.yaw > 1);
  yield* g.say('These keys walk. There is no hurry here, and nothing to win.', 'forward', 'left', 'back', 'right');
  const crown = { x: heroTree.x, y: feet(g).y + 1, z: heroTree.z }, from = { ...feet(g) };
  yield* g.aim(crown, 0.1);
  yield* g.to(LAND.overlook, { look: crown });
  yield* g.say('Hold this one as well to walk faster.', 'brisk', 'forward');
  yield* g.to(LAND.clearing, { brisk: true });
  g.check('walk to the great tree', distanceTo(feet(g), from) > 8);
}

function* greatTree(g: Guide): Act {
  const { heroTree } = CONFIG.world, tree = treeOf(g, heroTree.x, heroTree.z);
  yield* g.scene({ follows: true, ...LAND.clearing, yaw: -40, hour: 8.8 });
  g.look({ x: tree.x, y: feet(g).y + 9, z: tree.z });
  yield* g.say('The great fan tree. Its leaves are clear as glass, and nearly everything that lives here gathers around it.');
  yield* g.wait(3);
  yield* g.aim(bark(g, tree), 0.1);
  yield* upTo(g, tree, 'tree');
  yield* g.say('A ring appears when something is close enough to touch. This key touches it, and so does a left click.', 'touch');
  yield* g.touch('tree', bark(g, tree));
  yield* g.wait(0.7);
  yield* g.say('Light climbs from your hand up into the crown.');
  yield* g.aim({ x: tree.x, y: feet(g).y + 13, z: tree.z }, 0.05);
  yield* g.wait(1.6);
  const fern = closest(g, feet(g), (p) => p.species === 'fern' && Math.abs(p.y - feet(g).y) < 1.2);
  if (fern) {
    yield* g.say('Ferns fold up when you touch them, and when you walk past.', 'touch');
    yield* g.approach(fern, 1.4);
    yield* g.touch('fern', heart(fern));
    yield* g.wait(1.6);
  }
  yield* g.say('Even the ground answers.', 'touch');
  if (!ground(g)) yield* g.to(LAND.clearing);
  const at = ground(g);
  if (at) yield* g.touch('ground', at, { limit: 3 });
  yield* g.wait(1.4);
}

function* aSeed(g: Guide): Act {
  const { world, touching, player } = g.game, { planting, clock } = world;
  yield* g.scene({ follows: true, ...LAND.flowers, yaw: 20, hour: 9.4, ready: () => planting.clear() });
  const flower = closest(g, LAND.flowers, (p) => p.species === 'bell');
  if (!flower) return;
  yield* g.say('A bell flower sings when it is touched, and lets go of its seeds.', 'touch');
  yield* g.approach(flower, 1.45);
  yield* g.touch('flower', heart(flower));
  yield* g.wait(1.1);
  yield* g.say('Look at a seed that drifts by and catch it, with the same key.', 'touch');
  yield* catchSeed(g, function* () { yield* g.touch('flower', heart(flower)); yield* g.wait(1); });
  g.check('catch a seed', touching.carried !== null);
  if (!touching.carried) touching.carry(heir('bell')!);
  yield* g.wait(1);
  yield* g.say('It glows in your hand. Look at green ground and press the key again to plant it.', 'touch');
  let place = ground(g);
  for (const way of [{ x: -1.5, z: 27.5 }, { x: 3, z: 29 }]) if (!place) { yield* g.to(way); place = ground(g); }
  if (place) yield* g.touch('soil', place, { which: (r) => r.kind === 'soil' && !r.why });
  yield* g.until(() => planting.count > 0, 3);
  const [sown] = planting.sown;
  if (!g.check('plant a seed', planting.count === 1) || !sown) return;
  yield* g.say('A sprout. It keeps growing, also while you are away.');
  yield* g.aim({ x: sown.x, y: sown.y + 0.3, z: sown.z }, 0.05);
  yield* g.wait(5);
  yield* g.say('Hold this key to turn the time ahead, and you can watch it grow.', 'timeAhead');
  const hour = clock.hour;
  yield* g.wait(1);
  yield* g.hold('timeAhead', 6.2);
  g.check('turn the time ahead', Math.abs(clock.hour - hour) > 6);
  yield* g.wait(1.4);
  yield* g.say('And this one turns the time back. Your plant stays as it is.', 'timeBack');
  yield* g.wait(1);
  yield* g.hold('timeBack', 5.6);
  const own = planting.sown[0], mine = own && world.plants.find((p) => planting.owns(p));
  g.check('the plant has grown', (own?.age ?? 0) > 250);
  yield* g.say('Keep the key down on a plant of your own, and it folds back into its seed.', 'touch');
  if (mine) {
    const back = g.count('back');
    yield* g.touch(['flower', 'sapling', 'fern', 'globe'], () => heart(mine), { hold: 2, which: (r) => 'plant' in r && planting.owns(r.plant) });
    g.check('take the plant back', g.count('back') > back && planting.count === 0);
  }
  yield* g.wait(1.2);
  yield* g.say('You can also throw it. Look at green ground further away, and press the key.', 'touch');
  const there = clearing(g);
  yield* g.aim(there ?? { yaw: player.look.yaw, pitch: -0.2 }, 0.05);
  yield* g.until(() => touching.reach === null, 3);
  yield* g.tap('touch');
  g.check('throw the seed', touching.carried === null);
  if (there) g.check('it takes root where it lands', yield* g.until(() => planting.count > 0, 5));
  yield* g.wait(2.6);
}

function* nightfall(g: Guide): Act {
  const { world } = g.game, { clock, waves } = world, { heroTree } = CONFIG.world;
  yield* g.scene({ ...LAND.lookout, yaw: 4, pitch: -3, hour: 17.4 });
  yield* g.say('A day lasts twelve minutes here. Turn the time ahead, and the evening comes at once.', 'timeAhead');
  yield* g.wait(2.6);
  yield* g.hold('timeAhead', 4, () => clock.hour > 21.6 || clock.hour < 12);
  yield* g.wait(0.6);
  yield* g.say('This key holds the time where it is.', 'hold');
  yield* g.wait(0.8);
  yield* g.tap('hold');
  g.check('hold the time', clock.held);
  yield* g.say('At night the forest makes its own light. It runs in waves from tree to tree, and every region has its own colours.');
  waves.begin(treeOf(g, heroTree.x, heroTree.z), undefined, 1);
  g.look({ x: heroTree.x, y: feet(g).y + 3, z: heroTree.z });
  yield* g.wait(4.5);
  yield* g.move({ ...LAND.moss, yaw: 50 });
  g.look({ x: heroTree.x - 9, y: feet(g).y + 1.5, z: heroTree.z });
  yield* g.to(LAND.bells, { pace: 0.8 });
  yield* g.say('Hold this key to hum, or the right mouse button. Flowers open, the trees answer, and animals listen.', 'hum');
  const flower = closest(g, feet(g), (p) => p.species === 'bell');
  if (flower) yield* g.aim(heart(flower), 0.08);
  const hums = g.count('hum');
  yield* g.hold('hum', 3);
  g.check('hum', g.count('hum') > hums);
  yield* g.wait(1.4);
  g.look({ x: heroTree.x, y: feet(g).y + 7, z: heroTree.z });
  yield* g.wait(3.2);
  yield* g.say('Your steps stay behind in the moss, and glow for a while.');
  const way: Spot[] = [{ ...feet(g) }];
  yield* g.to(LAND.clearing, { pace: 0.9 });
  yield* g.aim({ x: (feet(g).x + way[0].x) / 2, y: feet(g).y - 0.2, z: (feet(g).z + way[0].z) / 2 }, 0.06);
  yield* g.wait(3);
  yield* g.say('Once more, and the time moves on.', 'hold');
  yield* g.wait(0.6);
  yield* g.tap('hold');
  g.check('let the time go on', !clock.held);
  yield* g.wait(1);
}

function* stillness(g: Guide): Act {
  const { player, photo, book, journal, camera, ui } = g.game, [pool] = CONFIG.world.pools, middle = { x: pool.x - 2, y: pool.level + 0.6, z: pool.z + 4 };
  yield* g.scene({ ...LAND.shore, yaw: 200, hour: 15.6 });
  yield* g.say('Three falls feed the warm pool. The thinnest one comes from a garden high above.');
  yield* g.to(LAND.pool, { look: { x: PLACES.foot.x, y: pool.level + 7, z: PLACES.foot.z } });
  yield* g.wait(1);
  yield* g.say('Touch the water, and ribbon fish come to see who it is.', 'touch');
  const f = feet(g), d = distanceTo(f, middle), at = { x: f.x + ((middle.x - f.x) / d) * 1.9, y: pool.level, z: f.z + ((middle.z - f.z) / d) * 1.9 };
  yield* g.touch('water', at);
  yield* g.wait(1.5);
  yield* g.say('This key sits you down. The longer you are still, the closer everything comes.', 'sit');
  g.look({ ...middle, y: pool.level + 0.1 });
  yield* g.wait(1);
  yield* g.tap('sit');
  g.check('sit down', player.stillness.sitting);
  yield* g.wait(9);
  yield* g.say('Photo mode stops everything but you.', 'photo');
  yield* g.wait(1);
  yield* g.tap('photo');
  if (!g.check('photo mode', photo.active)) return;
  yield* g.wait(1);
  yield* g.say('Move the camera with the walking keys, zoom, tilt it, and choose what is sharp.', 'forward', 'left', 'back', 'right');
  const from = { ...camera.position };
  g.look({ x: PLACES.foot.x + 3, y: pool.level + 3, z: PLACES.foot.z });
  for (const end = 2.2, start = performance.now(); (performance.now() - start) / 1000 < end;) { g.lift = 0.8; g.x = 0.6; yield; }
  g.check('move the camera', Math.hypot(camera.position.x - from.x, camera.position.y - from.y, camera.position.z - from.z) > 0.5);
  yield* g.slide('Zoom', 38, 2.2);
  yield* g.slide('Tilt', 7, 1.2);
  yield* g.slide('Blur', 2.4, 1.2);
  g.look({ x: PLACES.foot.x + 0.6, y: pool.level + 3, z: PLACES.foot.z });
  yield* g.slide('Tilt', 0, 1);
  g.check('zoom', camera.fov < 45);
  yield* g.say('It knows what it sees. This key keeps the picture in your field journal, on a page of its own.', 'journal');
  yield* g.wait(1.4);
  yield* g.tap('journal');
  g.check('a picture in the journal', yield* g.until(() => journal.has('at-foot'), 4));
  yield* g.wait(1);
  yield* g.say('Save PNG would put it into your downloads, and Postcard would make a link of it: whoever opens that stands right here. The guide leaves both to you.');
  yield* g.silence();
  yield* g.tap('photo');
  g.check('leave photo mode', !photo.active);
  ui.guide.press(new Set(), 0);
  yield* g.say('While you walk, the same key opens the journal. Animals, plants, places and rare days have a page each, and the empty ones give you a hint.', 'journal');
  yield* g.wait(1);
  yield* g.tap('journal');
  g.check('open the journal', book.isOpen);
  yield* g.wait(3);
  for (let i = 0; i < 3 && book.isOpen; i++) { book.step(i < 2 ? 1 : 3); yield* g.wait(1.3); }
  yield* g.silence();
  yield* g.tap('journal');
  g.check('close the journal', !book.isOpen);
  yield* g.say('Any step stands you up again.', 'forward');
  yield* g.wait(1.2);
  yield* g.to(LAND.foot, { pace: 0.8 });
  g.check('stand up', !player.stillness.sitting);
  g.check('see where the spring comes down', yield* g.found('foot'));
}

function* youngGrazer(g: Guide): Act {
  const { world } = g.game, { wildlife } = world, { young, herd } = wildlife, [mother] = herd.all;
  const head = (): Place => { const at = young.pose.at[7]; return { x: at.x, y: at.y, z: at.z }; };
  const near = () => distanceTo(feet(g), young);
  yield* g.scene(() => {
    // Trust takes a few quiet minutes. The guide begins shortly before the end of them.
    young.renew(0.62, mother);
    const paths = wildlife.onFoot, spots: (Spot & { cost: number })[] = [];
    for (let i = 0; i < 24; i++) for (const d of [11, 13]) {
      const a = (i / 24) * Math.PI * 2, x = young.x + Math.sin(a) * d, z = young.z + Math.cos(a) * d;
      if (paths.free(x, z) && paths.clear({ x, z }, young)) spots.push({ x, z, cost: Math.abs(world.land.height(x, z) - young.y) + d * 0.05 });
    }
    const { x, z } = spots.sort((a, b) => a.cost - b.cost)[0] ?? paths.nearest({ x: young.x, z: young.z + 9 }, young, 8) ?? LAND.clearing;
    return { x, z, yaw: Math.atan2(x - young.x, z - young.z) / RAD, hour: 9.2 };
  });
  g.look(() => ({ x: mother.x, y: mother.y + 1.4, z: mother.z }));
  yield* g.say('Two moss-backed grazers live on the terraces, and a young one. They don\'t like haste.');
  yield* g.wait(2);
  yield* g.approach(young, 8.6, { pace: 0.6, look: head });
  yield* g.say('So sit down and be still. After a while, the young one comes to have a look.', 'sit');
  yield* g.wait(1);
  yield* g.tap('sit');
  g.look(head);
  g.check('the young grazer comes', yield* g.until(() => near() < 3.6, 34));
  yield* g.say('Hum to it, and it answers.', 'hum');
  yield* g.wait(0.6);
  yield* g.hold('hum', 1.6);
  yield* g.until(() => young.humming, 3);
  yield* g.wait(2.2);
  yield* g.until(() => near() < 3.1, 8);
  yield* g.say('Hold out a hand. With each quiet moment it trusts you more. That takes some minutes, and the guide has skipped most of them.', 'touch');
  yield* g.touch('animal', head);
  yield* g.until(() => young.friend, 12);
  g.check('the young grazer is a friend', young.friend);
  yield* g.wait(2.6);
  yield* g.say('Now it walks with you, lies down beside you when you rest, and comes when you hum.', 'forward', 'sit', 'hum');
  // A walk, away from the grown ones. On the way the young one remembers something worth seeing.
  yield* g.to(openWay(g, 8) ?? LAND.clearing, { pace: 0.42, near: 0.6 });
  g.look(head);
  yield* g.wait(2.4);
  young.hurry();
  for (let i = 0; i < 4 && young.doing !== 'lead'; i++) yield* g.to(openWay(g, 7) ?? LAND.clearing, { pace: 0.42, near: 0.6, until: () => young.doing === 'lead' });
  // It only goes ahead of someone who walks, and with reduced motion nobody is seen walking.
  if (!g.plain) g.check('it shows the way', young.doing === 'lead');
  yield* g.say('Sometimes it goes ahead, to show you a place that you have not found yet. It waits when you fall behind.');
  yield* g.trail(() => young, 13, 2.6);
}

/** What only the young one knows, and what one can give it. */
function* aSecret(g: Guide): Act {
  const { world, touching } = g.game, { wildlife, finds, planting } = world, { young, herd } = wildlife, find = finds.of('moths')!, F = CONFIG.wildlife.grazers.young.flowers;
  const back = (): Place => { const at = young.pose.at[0]; return { x: at.x, y: at.y + 0.25 * young.size, z: at.z }; };
  yield* g.scene(() => {
    const paths = wildlife.onFoot, far = g.plain ? 4.4 : 10, spots: (Spot & { a: number })[] = [];
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, s = { x: find.x + Math.sin(a) * far, z: find.z + Math.cos(a) * far, a }; if (paths.free(s.x, s.z) && paths.clear(s, find)) spots.push(s); }
    // With the light behind the visitor.
    const { x, z, a } = spots.sort((p, q) => Math.abs(wrapAngle(p.a - 0.6)) - Math.abs(wrapAngle(q.a - 0.6)))[0] ?? { x: find.x, z: find.z + far, a: 0 };
    return { x, z, yaw: a / RAD, pitch: -14, hour: 16.1, ready: () => {
      touching.empty();
      finds.restore([]);
      young.renew(0.9, herd.all[0]);
      young.worn.length = 0;
      const at = paths.nearest({ x: x - Math.sin(a - 0.7) * 2.6, z: z - Math.cos(a - 0.7) * 2.6 }, find, 5) ?? { x, z };
      young.walker.place(at.x, at.z, a);
      young.reveal('moths');
    } };
  });
  g.look(back);
  yield* g.say('To a friend it also shows what nobody else knows. Some things lie below the moss.');
  yield* g.trail(() => young, 8, 3.2);
  g.look(() => ({ x: find.x, y: find.y + 0.35, z: find.z }));
  g.check('the young grazer shows a secret', yield* g.until(() => finds.known.has('moths'), 24));
  yield* g.approach(find, 2.4, { pace: 0.7, look: { x: find.x, y: find.y + 0.6, z: find.z } });
  yield* g.wait(3);
  yield* g.say('From now on it is yours. Hum beside it, or lay a hand on it, and it wakes.', 'hum', 'touch');
  yield* g.until(() => find.stir < 0.4, 12);
  yield* g.hold('hum', 1.4);
  g.check('a hum wakes it', yield* g.until(() => find.stir > 0.7, 4));
  yield* g.wait(2);
  touching.carry(planting.kinds.some((k) => k.name === 'bell0') ? 'bell0' : planting.kinds[0].name);
  yield* g.say('The young one also likes seeds. Put one into its moss, and it flowers there.', 'touch');
  // It doesn't stand still for that.
  for (let i = 0; i < 5 && !young.worn.length; i++) {
    yield* g.approach(young, 1.5, { pace: 0.6, look: back });
    g.look(back);
    if (yield* g.until(() => touching.adorns, 2.5)) { yield* g.wait(0.4); if (touching.adorns) yield* g.tap('touch'); }
  }
  g.check('it carries a flower', young.worn.length === 1);
  g.look(() => { const at = back(); return { ...at, y: at.y + 0.1 }; });
  // It takes some minutes. The guide has seconds.
  const grows = (dt: number) => { for (const w of young.worn) w.age += (dt / 4) * F.minutes * 60; };
  yield* g.wait(1.5, grows);
  yield* g.approach(young, 2, { pace: 0.7, look: back });
  yield* g.wait(2.5, grows);
  yield* g.say('It grows up, too. Whenever you come back, it is a little larger and a little greener.');
  yield* g.wait(1.5);
}

/** A night with all three of them. */
function* familyAsleep(g: Guide): Act {
  const { world } = g.game, { wildlife, clock } = world, { young, herd } = wildlife, [bold, mother] = herd.all, rhythm = herd.rhythm!;
  const head = (): Place => { const at = young.pose.at[7]; return { x: at.x, y: at.y, z: at.z }; };
  const all = (): Place => ({ x: (bold.x + mother.x) / 2, y: bold.y + 0.7, z: (bold.z + mother.z) / 2 });
  let seat: Spot = LAND.clearing;
  yield* g.scene(() => {
    young.renew(0.9, mother);
    rhythm.settle({ hour: 22.6, rain: 0 }, { x: 1e3, z: 1e3 });
    // From the front, a little aside, over open ground.
    const paths = wildlife.onFoot, at = all(), spots: { from: Spot; seat: Spot; cost: number }[] = [];
    for (let i = -8; i <= 8; i++) for (const far of [11, 9.5, 8]) {
      const a = bold.walker.yaw + i * 0.16, on = (d: number): Spot => ({ x: at.x - Math.sin(a) * d, z: at.z - Math.cos(a) * d }), from = on(far), seat = on(4.7);
      if (paths.free(from.x, from.z) && paths.free(seat.x, seat.z) && paths.clear(from, seat)) spots.push({ from, seat, cost: Math.abs(Math.abs(i * 0.16) - 0.5) + (11 - far) * 0.15 });
    }
    const best = spots.sort((a, b) => a.cost - b.cost)[0], from = best?.from ?? paths.nearest({ x: at.x, z: at.z + 9 }, at, 8) ?? LAND.clearing;
    seat = best?.seat ?? from;
    return { x: from.x, z: from.z, yaw: Math.atan2(from.x - at.x, from.z - at.z) / RAD, hour: 22.6 };
  });
  g.look(all);
  yield* g.say('In the evening all three go back to the same tree, and sleep close together.');
  yield* g.wait(1.5);
  yield* g.to(seat, { pace: 0.5, look: all });
  g.check('the family sleeps', rhythm.quiet);
  yield* g.say('Sit down with them. A friend is not alone for long.', 'sit');
  yield* g.wait(0.6);
  yield* g.tap('sit');
  g.look(head);
  g.check('the young grazer lies down beside you', yield* g.until(() => distanceTo(feet(g), young) < 3.4 && young.low > 0.3 && young.walker.speed < 0.05, 30));
  yield* g.wait(3);
  yield* g.say('Turn the time ahead to the first light, and they wake, one after the other.', 'timeAhead');
  yield* g.wait(1);
  yield* g.hold('timeAhead', 8, () => clock.hour > 5.15 && clock.hour < 12);
  g.look(() => ({ x: bold.x, y: bold.y + 1.2, z: bold.z }));
  g.check('they get up and stretch', yield* g.until(() => bold.mood === 'rise' && bold.low < 0.1, 20));
  yield* g.say('Then they walk down to the water to drink. When it rains, they wait under the leaves.');
  yield* g.wait(3);
}

/** One of the dreams, for a little while. */
function* aDream(g: Guide): Act {
  const { world, dreaming, player } = g.game, { dreams, wildlife: { herd } } = world, [bold, mother] = herd.all, { drifting } = player;
  const all = (): Place => ({ x: (bold.x + mother.x) / 2, y: bold.y + 0.8, z: (bold.z + mother.z) / 2 });
  // They would lie down somewhere else if somebody stood there already.
  const settle = () => herd.rhythm!.settle({ hour: 22.6, rain: 0 }, { x: 1e3, z: 1e3 });
  yield* g.scene(() => {
    settle();
    const at = all(), paths = world.wildlife.onFoot, a = bold.walker.yaw, spots = Array.from({ length: 30 }, (_, i) => { const b = a + (i % 2 ? 1 : -1) * i * 0.1, d = 3.6 + (i % 3) * 0.4; return { x: at.x - Math.sin(b) * d, z: at.z - Math.cos(b) * d }; }), seat = spots.find((s) => paths.free(s.x, s.z)) ?? paths.nearest(at, at, 6) ?? LAND.clearing;
    return { x: seat.x, z: seat.z, yaw: Math.atan2(seat.x - at.x, seat.z - at.z) / RAD, hour: 22.6, ready: settle };
  });
  g.look(all);
  yield* g.say('Sit still beside them for long enough, and your own eyes grow heavy as well.', 'sit');
  yield* g.wait(0.6);
  yield* g.tap('sit');
  yield* g.wait(2.5);
  dreams.only = 'planet';
  dreams.tire();
  g.check('falls asleep beside the grazers', yield* g.until(() => dreams.stage === 'dreams', 22));
  // It is already on its way.
  drifting.near = 0.34;
  g.look(() => { const { x, y, z } = drifting.toward; return { yaw: Math.atan2(-x, -z) - 0.05, pitch: Math.asin(y) * 0.62 }; });
  yield* g.wait(3);
  yield* g.say('In a dream you drift where you look. Here the water falls upwards, and the planet comes to visit.');
  yield* g.wait(4.5);
  const { toward } = drifting;
  g.look({ yaw: Math.atan2(-toward.x, -toward.z), pitch: Math.asin(toward.y) * 0.9 });
  yield* g.silence();
  yield* g.until(() => dreaming.reach?.kind === 'planet', 6);
  yield* g.say('Lay a hand on it.', 'touch');
  yield* g.wait(0.7);
  const before = drifting.time;
  yield* g.tap('touch');
  g.check('the planet rings', dreaming.reach?.kind === 'planet' && drifting.time >= before);
  yield* g.wait(3.5);
  yield* g.say('What you dream comes from your day, so not every night is like this one. Any step wakes you.', 'forward');
  yield* g.wait(3);
  for (const end = drifting.time + 4; dreams.stage === 'dreams' && drifting.time < end;) { g.y = 0.8; yield; }
  g.look(null);
  g.check('a step ends it, and it is morning', (yield* g.until(() => dreams.stage === 'awake', 6)) && world.clock.hour > 6 && world.clock.hour < 8);
  yield* g.wait(2.6);
  const { lies } = dreams;
  g.check('something lies there', lies !== null);
  if (lies) {
    const there: Place = { x: lies.x, y: lies.y + 0.07, z: lies.z };
    yield* g.say('And sometimes, something small lies beside you.');
    yield* g.touch('keepsake', there);
    g.look({ ...there, y: there.y + CONFIG.dreams.keepsakes.lifts * 0.6 });
  }
  yield* g.wait(4.5);
}

// ---------------------------------------------------------------- up the great tree, and down again

function* intoCrown(g: Guide): Act {
  const { world } = g.game, { noddlings } = world.wildlife.treetop, { crown, garden } = world, way = climb(crown.foot), at = (i: number, up: number): Place => ({ x: noddlings.all[i].x, y: noddlings.all[i].y + up, z: noddlings.all[i].z }), { rests, top } = CONFIG.crown;
  /** On the way itself, and not on the part of it that lies higher up. */
  const onto = (height: number) => ({ onto: { aloft: true, from: crown.foot.y + height + 1.2 } });
  let rung = 0;
  const { onStep } = crown;
  crown.onStep = (...step) => { rung++; onStep(...step); };
  try {
    yield* g.scene({ x: way.start.x, z: way.start.z, yaw: 150, pitch: 6, hour: 9.1 });
    yield* g.say('Young branches of the great fan tree wind around each other, all the way up into its crown. They are strong enough for you.');
    yield* g.wait(1);
    yield* g.walk(way.low, onto(rests[0].y));
    if (!g.plain) g.check(`leaves ring below the feet (${rung})`, rung > 12);
    yield* g.say('Their leaves ring when you step on them, and the notes go up with you.');
    yield* g.wait(1.6);
    // The rest of the way looks much the same.
    const [a, b] = way.middle;
    yield* g.move({ ...a, yaw: Math.atan2(a.x - b.x, a.z - b.z) / RAD, pitch: 2, ...onto(rests[1].y).onto });
    yield* g.walk([...way.middle, way.seat], onto(rests[1].y));
    g.look(at(2, 0.18));
    yield* g.say('Noddlings live halfway up. All day long they lean on each other, and sleep.');
    yield* g.wait(2.4);
    yield* g.say('Hum, and they answer one after the other.', 'hum');
    yield* g.wait(0.5);
    yield* g.hold('hum', 1.3);
    g.check('the noddlings answer', yield* g.until(() => noddlings.all.every((n) => n.awake > 0), 5));
    yield* g.wait(3.2);
    const [c, d] = way.high;
    yield* g.move({ ...c, yaw: Math.atan2(c.x - d.x, c.z - d.z) / RAD, pitch: 4, ...onto(top.y).onto });
    yield* g.walk(way.high, onto(top.y));
    g.check('reach the landing', garden.aloft(feet(g)) && (yield* g.found('crown')));
    yield* g.aim({ yaw: 8 * RAD, pitch: -8 * RAD }, 0.1);
    yield* g.say('Above the last leaf there is a landing. You can see the whole canyon from here.');
    yield* g.aim({ yaw: 62 * RAD, pitch: -10 * RAD }, 0.1);
    yield* g.wait(2);
  } finally { crown.onStep = onStep; }
}

/** The seed of such a leaf, its stalk, a voice and a night. */
function* ownLeaf(g: Guide): Act {
  const { world } = g.game, { leafSeed, crown, clock } = world, { top } = CONFIG.crown, high = crown.foot.y + top.y;
  const at = (up = 0) => (): Place => ({ x: leafSeed.at.x, y: leafSeed.at.y + up, z: leafSeed.at.z }), bud = (): Place => ({ x: leafSeed.tip.x, y: leafSeed.tip.y + 0.5 * crown.parasols[crown.own].leaf, z: leafSeed.tip.z });
  try {
    leafSeed.restore({ ...newSprout(), seen: true }, false);
    const { x, z } = leafSeed.at;
    yield* g.scene({ x: x - 4.5, z: z + 5.5, yaw: -40, pitch: -4, hour: 20.1 });
    g.look(at(0.15));
    yield* g.say('The great leaves at the top of the fan tree are rolled up at first, and one stalk is bare. The wind has carried its seed out to the heath.');
    yield* g.wait(2);
    yield* g.say('By night one sees it from afar. Hum, and it comes to you.', 'hum');
    yield* g.hold('hum', 1.4);
    g.check('the seed comes', yield* g.until(() => leafSeed.stage === 'along', 4));
    yield* g.wait(1.8);
    yield* g.scene({ x: crown.foot.x + top.x - 0.35, z: crown.foot.z + top.z + 0.2, yaw: 0, pitch: 22, aloft: true, from: high + 1, hour: 20.4 });
    leafSeed.take();
    g.look(at(0.1));
    yield* g.until(() => leafSeed.stage === 'along' && Math.hypot(leafSeed.at.x - leafSeed.tip.x, leafSeed.at.y - leafSeed.tip.y, leafSeed.at.z - leafSeed.tip.z) < 0.35, 5);
    yield* g.say('Up here it knows where it belongs. A hand sets it on its stalk.', 'touch');
    yield* g.touch('graft', leafSeed.tip, { limit: 4 });
    g.check('the seed is on its stalk', yield* g.until(() => leafSeed.stage === 'sown', 1));
    if (leafSeed.stage === 'along') leafSeed.sow();
    g.look(bud);
    yield* g.wait(1.4);
    yield* g.say('What is so small needs a voice, and then a night.', 'hum');
    yield* g.hold('hum', 1.6);
    g.check('the bud grows', yield* g.until(() => leafSeed.stage === 'woken', 3));
    yield* g.wait(3.5);
    yield* g.hold('timeAhead', 12, () => clock.hour > 5.4 && clock.hour < 12);
    g.check('in the morning it opens', yield* g.until(() => leafSeed.open, 4));
    yield* g.until(() => crown.parasols[crown.own].rolled < 0.45, 5);
    yield* g.say('In the morning it opens, and the others open with it. But this one is yours.');
    yield* g.wait(3.4);
    g.look(() => ({ x: leafSeed.tip.x - 0.3, y: leafSeed.tip.y, z: leafSeed.tip.z + 0.6 }));
    yield* g.say('Whatever you find in the canyon gives it colour. Each chapter of your journal paints one of its fields.');
    yield* g.wait(4);
  } finally { leafSeed.restore(newSprout(), true); }
}

function* aLeaf(g: Guide): Act {
  const { world, player } = g.game, { gliding } = player, { crown } = world, { sailkins } = world.wildlife.treetop, { top } = CONFIG.crown;
  yield* g.scene({ follows: true, x: crown.foot.x + top.x, z: crown.foot.z + top.z + 0.2, yaw: 20, aloft: true, from: crown.foot.y + top.y + 1, hour: 9.4 });
  gliding.own = false;
  const leaf = [crown.own, 2, 1, 0].map((i) => crown.parasols[i]).find((p) => p.grown > 0.7) ?? crown.parasols[2];
  yield* g.say('The leaves up here pull at their stalks. Take yours by the hand.', 'touch');
  yield* g.touch('parasol', { x: leaf.x, y: leaf.y + 1.3 * leaf.size, z: leaf.z }, { limit: 4 });
  g.check('take a parasol leaf', gliding.own);
  gliding.own = true;
  yield* g.wait(1.2);
  yield* g.aim(() => ({ yaw: Math.atan2(feet(g).x - FLIGHT.down[0].x, feet(g).z - FLIGHT.down[0].z), pitch: -0.1 }), 0.1);
  yield* g.say('This key opens it, from here and from anywhere high up.', 'glide');
  yield* g.silence();
  yield* g.tap('glide');
  if (!g.check('the leaf carries', yield* g.until(() => gliding.state === 'air', 3))) return;
  const { down, round, home, end } = FLIGHT, low = down.length, high = low + round.length;
  let from = 0, risen = 0, company = false;
  yield* g.fly([...down, ...round, ...home], [
    { from: 0, say: 'It flies where you look, and it never lets you fall.', caps: ['mouse'] },
    { from: low, say: 'The air above the pools is warm, and carries you up. Close to the ground, your voice does that too.', caps: ['hum'] },
    { from: low + 2, say: 'Those are sailkins, from the crown. They like company in the air.' },
    { from: high + 1, say: 'The same key brings you down, softly, wherever you are.', caps: ['glide'] },
  ], (i) => {
    if (i === low) from = feet(g).y;
    if (i === high) risen = feet(g).y - from;
    company ||= sailkins.all.some((s) => s.mood === 'join' && s.open > 0.5);
  });
  g.check('sailkins fly along', company);
  g.check(`the air over the pool carries it up (${risen.toFixed(1)} m)`, risen > 4);
  g.look(() => ({ yaw: Math.atan2(feet(g).x - end.x, feet(g).z - end.z), pitch: end.pitch }));
  yield* g.until(() => !gliding.active || distanceTo(feet(g), end) < 9, 15);
  if (gliding.active && !gliding.coming) yield* g.tap('glide');
  g.check('land softly', yield* g.until(() => gliding.state === 'ground', 14));
  yield* g.aim(aside(g, 0, 4), 0.1);
  yield* g.wait(1.5);
}

// ---------------------------------------------------------------- where no way leads to

function* skyRocks(g: Guide): Act {
  const { world, player } = g.game, { gliding } = player, { skyRocks: rocks } = world, R = CONFIG.skyRocks, { heroTree } = CONFIG.world;
  /** In front of one of them, `far` from its middle, on the side that lies `side` degrees from where it looks to. */
  const before = (name: SkyName, far: number, side: number) => { const s = rocks.of(name), a = side * RAD; return { x: s.x + Math.sin(a) * far, z: s.z + Math.cos(a) * far, yaw: side, aloft: true, from: s.y + 2.6 }; };
  const harp = rocks.of('harp'), tree = rocks.of('sleepers'), vent = rocks.of('vent'), string = rocks.harp.strings[6], high = (s: Place, up: number): Place => ({ x: s.x, y: s.y + up, z: s.z });
  yield* g.scene({ ...before('harp', 4.6, 14), pitch: 3, hour: 10.2 });
  g.look(high(harp, R.high.harp));
  yield* g.say('No way leads to the other floating rocks, but a leaf does. There are eight of them, and each keeps something of its own.');
  yield* g.wait(1.6);
  yield* g.walk([{ x: harp.x + (string.foot[0] + string.top[0]) / 2 + 0.3, z: harp.z + 1.5 }], { look: high(harp, R.high.harp) });
  yield* g.say('This one is a harp. The wind plays it, and so can you.', 'touch');
  yield* g.touch('sky', { x: harp.x + (string.foot[0] + string.top[0]) / 2, y: harp.y + (string.foot[1] + string.top[1]) / 2, z: harp.z }, { which: (r) => r.kind === 'sky' && r.sky.secret.name === 'harp' });
  g.check('the string swings', harp.parts.some((swing) => swing > 0.3));
  yield* g.wait(1.4);
  yield* g.say('Hum, and all of its strings answer.', 'hum');
  yield* g.wait(0.4);
  yield* g.hold('hum', 1.4);
  g.check('all strings answer', yield* g.until(() => harp.parts.filter((swing) => swing > 0.12).length >= R.harp.strings - 2, 4));
  yield* g.wait(1.6);
  yield* g.scene({ ...before('sleepers', 4.4, 30), pitch: 8, hour: 10.6 });
  g.look(high(tree, R.high.sleepers + 0.3));
  yield* g.say('The leaves of this small tree are asleep. A hum wakes them.', 'hum');
  yield* g.wait(1);
  yield* g.hold('hum', 1.4);
  g.check('the leaves take off', yield* g.until(() => tree.stir > 0.9, 4));
  g.look(high(tree, R.high.sleepers + 1));
  yield* g.wait(4.4);
  yield* g.scene({ ...before('vent', 2.6, 140), pitch: -10, hour: 11 });
  gliding.own = true;
  g.look(high(vent, 0.2));
  yield* g.say('And this one breathes. Stand on it with your leaf, and hum.', 'hum');
  yield* g.wait(1);
  yield* g.walk([{ x: vent.x + 0.15, z: vent.z - 0.1 }]);
  g.look({ yaw: Math.atan2(vent.x - heroTree.x, vent.z - heroTree.z), pitch: -0.05 });
  yield* g.wait(0.6);
  yield* g.hold('hum', 1.2);
  if (!g.check('its breath carries', yield* g.until(() => gliding.active, 6))) return;
  yield* g.until(() => feet(g).y > vent.y + 9, 8);
  g.check(`far up above the rock (${(feet(g).y - vent.y).toFixed(0)} m)`, feet(g).y > vent.y + 9);
  yield* g.say('What the others keep, you can find out for yourself. At night, a pale light stands on those that you don\'t know yet.');
  g.look({ yaw: Math.atan2(vent.x - heroTree.x, vent.z - heroTree.z), pitch: -0.16 });
  yield* g.wait(4);
}

// ---------------------------------------------------------------- up to the garden, and into the air

function* rain(g: Guide): Act {
  const { weather } = g.game.world;
  yield* g.scene({ ...LAND.stream, yaw: 70, hour: 16 });
  yield* g.say('This key calls a soft rain, or sends it away. It also comes by itself.', 'rain');
  yield* g.wait(1.6);
  yield* g.tap('rain');
  yield* g.wait(1.5);
  yield* g.to(LAND.brook, { pace: 0.7 });
  yield* g.say('The ground turns dark and shiny, mist rises, and drops ring on the water.');
  yield* g.wait(5);
  g.check('it rains', weather.rain > 0.5);
  yield* g.to(LAND.root, { pace: 0.85 });
  yield* g.say('And now it may stop.', 'rain');
  yield* g.wait(0.8);
  yield* g.tap('rain');
  // It takes the clouds a few seconds to let the sun through.
  g.look(() => { const d = g.game.world.atmosphere.onBow(0); return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(d.y) - 0.12 }; });
  g.check('a rainbow', yield* g.until(() => weather.bow > 0.6, 16));
  yield* g.say('When a shower ends, turn your back to the light: there is the rainbow. And on the wet ground, the snails come out.');
  yield* g.wait(3);
}

function* skies(g: Guide): Act {
  const { world } = g.game, { weather, farStorm, seedWind } = world, { heroTree } = CONFIG.world;
  yield* g.scene({ ...LAND.lookout, yaw: -4, pitch: -2, hour: 7.3, sky: 'mist' });
  yield* g.say('Some mornings bring mist. It fills the canyon, and lifts before noon.');
  yield* g.wait(3.5);
  yield* g.scene({ ...LAND.clearing, yaw: -30, pitch: 0, hour: 8.1, sky: 'mist' });
  g.check('mist', weather.mist > 0.8);
  yield* g.say('Hum, and it draws back from you for a while.', 'hum');
  yield* g.wait(0.6);
  yield* g.hold('hum', 2.4);
  g.check('the mist draws back', yield* g.until(() => weather.parted > 0.95, 4));
  yield* g.wait(2.5);
  yield* g.scene({ ...LAND.heath, yaw: -60, pitch: 0, hour: 14.8, sky: 'wind' });
  const before = seedWind.total;
  yield* g.say('Some afternoons bring a warm wind. It carries seeds from all over the canyon, and you can catch them.', 'touch');
  yield* g.wait(3);
  yield* catchSeed(g, () => g.wait(0.8));
  g.check('the wind brings seeds', seedWind.total > before + 5);
  g.check('catch one of them', g.game.touching.carried !== null);
  yield* g.wait(1.5);
  yield* g.scene({ ...LAND.lookout, yaw: 6, pitch: 4, hour: 22.8, sky: 'storm' });
  yield* g.say('And on some nights there is a storm, far beyond the walls. It never comes closer.');
  g.check('light in the clouds', yield* g.until(() => farStorm.light > 0.3, 12));
  yield* g.wait(1);
  yield* g.say('The thunder takes a while to get here. When it has passed, the trees answer with light of their own.');
  const answered = world.waves.count;
  g.check('the trees answer', yield* g.until(() => world.waves.count > answered, 24));
  g.look({ x: heroTree.x, y: feet(g).y + 2, z: heroTree.z });
  yield* g.wait(4);
}

/** The young one gets taller, and one morning it isn't the youngest any more. */
function* growingUp(g: Guide): Act {
  const { world } = g.game, { wildlife } = world, { young, herd, cradle } = wildlife, [mother] = herd.all, little = herd.little!, grown = { dawns: Math.ceil(2 / CONFIG.wildlife.grazers.young.older.dawn), bud: { days: 1.1, place: 0, seen: true }, little: null };
  const head = (): Place => { const at = young.pose.at[7]; return { x: at.x, y: at.y, z: at.z }; };
  yield* g.scene(() => {
    const paths = wildlife.onFoot, spots: (Spot & { cost: number })[] = [], beside = { x: (young.x + mother.x) / 2, z: (young.z + mother.z) / 2 };
    for (let i = 0; i < 24; i++) for (const d of [7, 8.5]) {
      const a = (i / 24) * Math.PI * 2, x = beside.x + Math.sin(a) * d, z = beside.z + Math.cos(a) * d;
      if (paths.free(x, z) && paths.clear({ x, z }, beside)) spots.push({ x, z, cost: Math.abs(world.land.height(x, z) - young.y) + d * 0.05 });
    }
    const { x, z } = spots.sort((a, b) => a.cost - b.cost)[0] ?? paths.nearest({ x: beside.x, z: beside.z + 8 }, beside, 8) ?? LAND.clearing;
    return { x, z, yaw: Math.atan2(x - beside.x, z - beside.z) / RAD, hour: 9.6, season: 'buds', grown, ready: () => young.renew(1, mother) };
  });
  g.look(head);
  yield* g.say('The young one doesn\'t stay small. With every visit and every morning its legs get longer, and its voice gets deeper.');
  g.check('it has grown up', young.grownUp && young.size > 0.75);
  yield* g.wait(3);
  // The end of a night in the meadow, with nobody between the visitor and the bud.
  const turn = 0.9, from = (d: number): Spot => ({ x: cradle.at.x + Math.sin(turn) * d, z: cradle.at.z + Math.cos(turn) * d }), heart = (): Place => ({ x: cradle.at.x, y: cradle.at.y + 1.05, z: cradle.at.z });
  yield* g.scene(() => ({ ...from(9.5), yaw: turn / RAD, pitch: -6, hour: 4.45, season: 'buds', grown: { ...grown, bud: { ...grown.bud, days: CONFIG.bud.days } }, ready: () => cradle.gather(4.45, from(CONFIG.bud.wide + 4)) }));
  g.look(heart);
  yield* g.say('In the time of blossoms, a great bud comes up in the meadow. On its last night, all of them lie around it.');
  yield* g.wait(1);
  yield* g.to(from(2.9), { pace: 0.55, look: heart });
  yield* g.touch('bud', heart);
  g.check('something in it answers', yield* g.until(() => cradle.stir > 0.4, 3));
  yield* g.silence();
  g.check('it opens at first light', yield* g.until(() => cradle.state === 'opens', 30));
  yield* g.until(() => cradle.open > 0.7, 14);
  g.look(() => (little.here ? { x: little.x, y: little.y + 0.3 + 0.35 * (1 - little.low), z: little.z } : heart()));
  yield* g.wait(2);
  yield* g.say('And then somebody is there who wasn\'t there before.');
  g.check('the little one stands', yield* g.until(() => little.awakening === null, 24));
  yield* g.wait(3.5);
  yield* g.say('It keeps close to the one that you know. Now that one has somebody to look after.');
  yield* g.wait(2.5);
}

function* fourSeasons(g: Guide): Act {
  const { world } = g.game, { yearTree, seasons } = world, { migrants } = world.wildlife, pool = CONFIG.world.pools.find((p) => p.name === CONFIG.wildlife.migrants.whirlets.pool)!;
  const crown = { x: yearTree.x + 0.3, y: yearTree.y + 1.75, z: yearTree.z };
  yield* g.scene({ ...LAND.rise, yaw: 53, pitch: 4, hour: 9.4 });
  g.look(crown);
  yield* g.say('Four seasons pass through the canyon, and each of them stays for a few days. The little tree on this hill always knows which one it is.');
  yield* g.to(LAND.hill, { look: crown, pace: 0.85 });
  yield* g.approach(yearTree, 2.5, { pace: 0.7, look: crown });
  yield* g.found('year');
  yield* g.silence();
  yield* g.touch('year', crown);
  g.check('it is full of drops', yearTree.known.has('green') && yearTree.stir > 0);
  yield* g.say('In the time of deep green, it is full of drops of light.');
  yield* g.wait(3.5);
  const { all } = migrants.keepers, here = all.filter((k) => Math.hypot(k.x - LAND.keepers.x, k.z - LAND.keepers.z) < 9), heads = { x: 0, y: 0, z: 0 };
  for (const k of here) { heads.x += k.x / here.length; heads.y += (k.y + 0.45) / here.length; heads.z += k.z / here.length; }
  yield* g.scene({ ...LAND.keepers, yaw: Math.atan2(LAND.keepers.x - heads.x, LAND.keepers.z - heads.z) / RAD, pitch: -12, hour: 15.4, season: 'seeds' });
  g.look(heads);
  yield* g.say('Then seeds fly, and mushrooms glow in the grass. Somebody shy lives in the moss here. Stand still for a moment.');
  g.check('the seedkeepers stand up', yield* g.until(() => here.filter((k) => k.rise > 0.7).length >= 3, 14));
  yield* g.wait(3.5);
  yield* g.scene({ ...LAND.lookout, yaw: -8, pitch: -5, hour: 6.9, season: 'frost' });
  g.check('frost in the morning', seasons.rime > 0.6);
  yield* g.say('After that it gets quiet. Cold mornings leave frost on the leaves, and thin ice on still water.');
  yield* g.wait(3.5);
  yield* g.scene({ ...LAND.pool, yaw: Math.atan2(LAND.pool.x - pool.x, LAND.pool.z - pool.z) / RAD, pitch: 2, hour: 10.2, season: 'buds' });
  // All of them, wherever most of them are.
  const { all: flock } = migrants.whirlets, dance = () => ({ x: pool.x + flock.reduce((s, w) => s + (w.x - pool.x) / flock.length / 2, 0), y: flock.reduce((s, w) => s + (w.y - 0.5) / flock.length, 0), z: pool.z + flock.reduce((s, w) => s + (w.z - pool.z) / flock.length / 2, 0) });
  g.look(dance);
  yield* g.say('And one morning everything is in blossom, and whirlets dance over the great pool.');
  g.check('whirlets over the pool', migrants.whirlets.all.some((w) => w.here > 0.9 && g.away(w) < 16));
  yield* g.wait(3.5);
  yield* g.scene({ ...LAND.hill, yaw: 45, pitch: 6, hour: 17.2, season: 'buds' });
  yield* g.approach(yearTree, 2.5, { pace: 0.7, look: crown });
  yield* g.touch('year', crown);
  g.check('it is in blossom', yearTree.known.has('buds'));
  yield* g.say('Nobody has to wait for the one they like best. In the settings, you can keep it for as long as you want.');
  yield* g.silence();
  yield* g.wait(2);
}

function* bridge(g: Guide): Act {
  const { world } = g.game, path = world.garden.plan.path, way = bridgeWay(path), at = (i: number): Spot => ({ x: path[i][0], z: path[i][2] });
  yield* g.scene({ follows: true, ...LAND.root, yaw: 0, hour: 16.9 });
  g.look({ x: world.garden.plan.x, y: world.garden.plan.level + 1, z: world.garden.plan.z });
  yield* g.say('Living roots have grown into a bridge. It leads to a garden on a floating rock.');
  yield* g.wait(2);
  yield* g.walk(way.slice(0, 5), { onto: { aloft: true } });
  yield* g.say('Touch the railing, and a chord runs up along the roots.', 'touch');
  const i = path.findIndex(([x, , z]) => distanceTo({ x, z }, feet(g)) < 0.7), [x, y, z, sx, sz] = path[Math.max(0, i) + 2], half = world.garden.plan.width / 2;
  yield* g.touch('root', { x: x + sx * half, y: y + 0.87, z: z + sz * half });
  yield* g.wait(0.8);
  g.look({ x: at(70).x, y: path[70][1] + 0.6, z: at(70).z });
  yield* g.wait(1.4);
  yield* g.walk(way.slice(5), { onto: { aloft: true } });
  g.check('walk up into the garden', (yield* g.found('garden')) && world.garden.aloft(feet(g)));
}

function* garden(g: Guide): Act {
  const { world } = g.game, { great } = world.wildlife, { pool, level, x, z } = world.garden.plan, { home } = CONFIG.ride;
  yield* g.scene({ follows: true, x: -40.3, z: -2.6, yaw: -20, aloft: true, hour: 17.8 });
  yield* g.say('The garden in the sky, with a spring of its own.');
  yield* g.walk([{ x: -39.6, z: -5 }, { x: -38, z: -7.1 }]);
  yield* g.say('Touch the spring, and light pours over the edge with the water, into the pool far below.', 'touch');
  yield* g.touch('spring', { x: pool.x - 0.7, y: level, z: pool.z + 0.2 });
  yield* g.wait(2.4);
  // If it has just flown past, the visitor would wait for most of a minute. It takes a short cut while nobody can see it.
  const seen = (p: Place) => { const e = g.game.camera.position, look = g.game.player.look, yaw = Math.atan2(e.x - p.x, e.z - p.z); return Math.abs(Math.atan2(Math.sin(yaw - look.yaw), Math.cos(yaw - look.yaw))) < 1; };
  const gate = great.ways.circle.at(great.ways.circle.knot(CONFIG.ride.come.from) - 60, {} as Bearing);
  if (great.mood === 'circle' && !seen(great) && !seen(gate)) great.restart(60);
  yield* g.say('Something large circles out there: a great sky ray. It notices those who sit still in the garden, or hum.', 'hum', 'sit');
  yield* g.walk([{ x: x + 1.2, z: z - 1.5 }, { x: home.x, z: home.z }], { look: () => great });
  yield* g.wait(1);
  for (let i = 0; i < 3 && great.mood === 'circle'; i++) {
    yield* g.hold('hum', 2.6);
    yield* g.until(() => great.mood !== 'circle', 16);
  }
  yield* g.say('It flies in wide circles, so this takes a moment. Then it comes to the edge, and waits.');
  g.check('the sky ray comes', yield* g.until(() => great.waiting, 45));
  yield* g.wait(1);
}

function* ride(g: Guide): Act {
  const { world, riding } = g.game, { great } = world.wildlife, { home } = CONFIG.ride, along = (left: number, up: number) => () => ({ yaw: great.yaw + left * RAD, pitch: up * RAD });
  yield* g.scene({ follows: true, x: home.x, z: home.z, yaw: home.yaw, aloft: true, hour: 19.4, ready: () => great.restart('edge') });
  yield* g.say('Close to it, the same key climbs on.', 'touch');
  yield* g.touch('ride', () => great, { limit: 8 });
  if (!g.check('climb onto the sky ray', yield* g.until(() => riding.state === 'air', 9))) return;
  // Once it flies, the view turns along with it. The guide only looks to the sides.
  g.look(null);
  yield* g.say('You don\'t steer. It knows the way around the whole canyon, and you look wherever you like.', 'mouse');
  yield* g.wait(6);
  if (!g.plain) g.look(along(38, -14));
  yield* g.wait(6);
  if (!g.plain) g.look(along(-34, -16));
  yield* g.wait(5);
  if (!g.plain) g.look(along(0, -12));
  yield* g.say('Hum, and it sings back.', 'hum');
  yield* g.hold('hum', 2);
  g.check('the sky ray answers', yield* g.until(() => great.voice > 0.3, 6));
  yield* g.wait(5);
  yield* g.say('At night the land lights up below you: every wave you see started under its wings.');
  if (!g.plain) g.look(along(28, -20));
  yield* g.wait(9);
  if (!g.plain) g.look(along(-24, -12));
  // Past the Lowfen, and under the hanging roots of the great rock.
  yield* g.until(() => great.x < -50 && great.z > -110 && great.z < -84, 60);
  if (!g.plain) g.look(along(0, 6));
  yield* g.wait(5);
  yield* g.say('The whole round takes three minutes. Press this key twice to get off sooner, at the nearest landing.', 'touch');
  if (!g.plain) g.look(along(0, -6));
  yield* g.silence();
  yield* g.tap('touch');
  yield* g.wait(0.9);
  yield* g.tap('touch');
  g.check('get off', riding.state === 'ground');
  g.look(null);
  yield* g.wait(2);
}

// ---------------------------------------------------------------- the lands beyond

function* lowfen(g: Guide): Act {
  const { world } = g.game, { newcomers } = world.wildlife, { elder } = CONFIG.world.fen, tree = treeOf(g, elder.x, elder.z);
  yield* g.scene({ ...LAND.fen, yaw: 100, hour: 20.05 });
  yield* g.say('The Lowfen, a still lake at the foot of the falls. Its lantern trees are all of one family.');
  g.look({ x: tree.x, y: feet(g).y + 6, z: tree.z });
  yield* g.wait(2.5);
  yield* g.aim(bark(g, tree), 0.1);
  yield* upTo(g, tree, 'lantern');
  yield* g.say('Touch the oldest one, and it wakes the others, one after the other.', 'touch');
  yield* g.touch('lantern', bark(g, tree));
  yield* g.wait(1);
  // Out from under its cap, to see how the light goes round.
  yield* g.to(LAND.view, { look: { x: LAND.view.x - 8, y: feet(g).y + 3.5, z: LAND.view.z - 30 } });
  yield* g.wait(2);
  const { all } = newcomers.striders, strider = () => { const s = all.slice().sort((a, b) => distanceTo(a, feet(g)) - distanceTo(b, feet(g)))[0]; return { x: s.x, y: s.y + 2.2, z: s.z }; };
  yield* g.say('Mist-striders wade along the shores. They sleep here too, with one leg drawn up. Hum, and one of them calls back.', 'hum');
  yield* g.to(LAND.striders, { pace: 0.9 });
  yield* g.aim(strider, 0.12);
  yield* g.hold('hum', 2.4);
  g.check('a strider calls back', yield* g.until(() => all.some((s) => s.mood === 'call'), 6));
  yield* g.wait(3.4);
  yield* g.say('Great pads lie across the deep water. Each one carries you, and has its own note.', 'forward');
  yield* g.to(PADS[0]);
  yield* g.walk(PADS, { pace: 0.85 });
  g.check('cross the pond on the pads', (yield* g.found('pads')) && distanceTo(feet(g), PADS[PADS.length - 1]) < 1.5);
  const snails = newcomers.snails.all.filter((s) => Math.abs(s.y - feet(g).y) < 1.6).sort((a, b) => distanceTo(a, feet(g)) - distanceTo(b, feet(g))), [snail] = snails;
  if (snail) {
    yield* g.say('Lamp snails graze on everything that is damp. They don\'t mind a careful hand.', 'touch');
    yield* g.approach(snail, 1.5, { pace: 0.7 });
    yield* g.touch('animal', () => ({ x: snail.x, y: snail.y + 0.12, z: snail.z }));
    yield* g.wait(1.8);
  }
  const bow = archAt(0.5);
  g.look({ x: bow.x, y: bow.y - 7, z: bow.z });
  yield* g.say('Above the lake, a bow of stone reaches from one tower to another. Trees grow on its back, where only the wind comes by.');
  yield* g.silence();
}

function* leafBoat(g: Guide): Act {
  const { world, boating, player } = g.game, { boat, lilies } = world, { home } = CONFIG.boat, [first] = lilies.groups;
  let course: Course | null = null;
  yield* g.scene({ x: home.x + 3, z: home.z + 1, yaw: 108, pitch: -14, hour: 20.4, ready: () => { boat.reset(); lilies.restore([]); course = boat.lake.course(first); } });
  yield* g.say('One of the great leaves has come loose from its stalk. Look at it, and step on.', 'touch');
  yield* g.touch('boat', () => ({ ...boat.at(-0.4), y: boat.floor }));
  if (!g.check('step onto the leaf', yield* g.until(() => boating.state === 'aboard', 6))) return;
  /** Along the lake to the first of the lilies. It goes where the visitor looks, so the guide only looks ahead. */
  const ahead = () => { const p = (course && boat.lake.ahead(course, boat.x, boat.z, 5)) ?? first; return { yaw: Math.atan2(boat.x - p.x, boat.z - p.z), pitch: -0.13 }; };
  const sail = (seconds: number, there: () => boolean = () => false, hurry = 1) => g.until(() => { g.y = hurry; return there(); }, seconds);
  g.look(ahead);
  yield* g.say('It goes where you look. This key makes it hurry.', 'forward');
  yield* sail(8);
  yield* g.say('Its waves reach into quiet corners of the lake that no path leads to. Something sleeps there until it feels them.');
  yield* sail(40, () => distanceTo(boat, first) < 7.5);
  g.check('the leaf wakes the ripple lilies', yield* sail(16, () => first.known, 0));
  g.look(() => ({ x: first.x, y: CONFIG.world.fen.water + 0.1, z: first.z }));
  yield* g.wait(2.2);
  yield* g.say('They have been awake together, and will open every evening from now on. One petal of its blossom keeps their colour.');
  g.look(() => { const [side, up, back] = BLOOM.at; return { ...boat.at(-back, side), y: CONFIG.world.fen.water + up }; });
  yield* g.wait(3.5);
  g.look(null);
  yield* g.say('Be still, and it finds its own way. Hum beside the water, and it comes to you from wherever it is.', 'sit', 'hum');
  yield* g.tap('sit');
  g.check('the leaf finds its own way', yield* g.until(() => player.stillness.sitting && (Math.abs(boat.pace) > 0.3 || Math.abs(boat.spin) > 0.1), 8));
  yield* g.silence();
  yield* g.wait(1);
}

function* windmoor(g: Guide): Act {
  const { world } = g.game, { newcomers } = world.wildlife, { hill } = CONFIG.world.heath, top = { x: hill.x, y: CONFIG.world.heath.level + hill.height + 8, z: hill.z };
  yield* g.scene({ ...LAND.pass, yaw: -37, pitch: -2, hour: 16.6 });
  yield* g.say('The Windmoor, a green valley high above the canyon. It has a lake of its own, and a very old tree.');
  yield* g.wait(1);
  yield* g.aim(top, 0.05);
  yield* g.wait(2.5);
  yield* g.say('Sky rays glide over it, and sail trees lean into the wind.');
  g.look(() => { const r = newcomers.rays.all.slice().sort((a, b) => distanceTo(a, feet(g)) - distanceTo(b, feet(g)))[0]; return { x: r.x, y: r.y, z: r.z }; });
  yield* g.wait(5);
  const sail = treeOf(g, 91.9, 31.8);
  yield* g.approach(sail, sail.trunk + 1.3);
  yield* g.say('Touch a sail tree to call a gust. The drift-globes in its way let go of their seeds.', 'touch');
  yield* g.touch('sail', bark(g, sail));
  const globe = closest(g, feet(g), (p) => p.species === 'globe');
  if (globe) {
    g.look({ x: globe.x, y: globe.y + globe.height + 0.6, z: globe.z });
    yield* g.wait(4);
    yield* g.approach(globe, 2.1);
    yield* g.say('You can also touch them yourself.', 'touch');
    yield* g.touch('globe', heart(globe));
    yield* g.wait(0.5);
    yield* g.aim({ x: globe.x, y: globe.y + globe.height + 2.6, z: globe.z }, 0.1);
    yield* g.wait(2);
  }
  const level = CONFIG.world.pools.find((p) => p.name === 'tarn')!.level;
  yield* g.move({ ...LAND.tarn, yaw: 20, pitch: -6 });
  g.look({ x: PLACES.tarn.x, y: level + 0.6, z: PLACES.tarn.z });
  yield* g.say('Springs rise below the old tree and fall into the lake. What runs over goes on, down into the Lowfen.');
  g.check('see the lake', yield* g.found('tarn'));
  yield* g.wait(2);
  yield* g.aim(top, 0.05);
  yield* g.wait(2.5);
  const nearest = () => newcomers.tumblers.all.slice().sort((a, b) => distanceTo(a, feet(g)) - distanceTo(b, feet(g)))[0];
  yield* g.say('Tumblers live here too. When they are startled, they curl up and roll away.');
  yield* g.approach(nearest(), 5, { pace: 0.8, near: 0.6 });
  // The first one may have done just that.
  const tumbler = nearest();
  g.look(() => ({ x: tumbler.x, y: tumbler.y + 0.25, z: tumbler.z }));
  yield* g.wait(3.5);
  g.check('meet a tumbler', distanceTo(tumbler, feet(g)) < 14);
}

function* theEdge(g: Guide): Act {
  const { world } = g.game, { pipes } = world, { cloudwings } = world.wildlife, last = 3, rock = pipes.spots[last], { mouth } = rock;
  yield* g.scene({ ...LAND.edge, yaw: -92, pitch: -5, hour: 18.1, ready: () => { pipes.restore({ notes: pipes.spots.map((_, i) => (i === last ? -1 : (i * 2 + 1) % CONFIG.pipes.song.notes)), heard: 0 }); } });
  yield* g.say('Here the land stops, and a sea of clouds begins. The wind climbs up from it, through seven hollow rocks.');
  yield* g.wait(1.5);
  yield* g.approach(rock, 2.1, { look: mouth });
  yield* g.say('A hand lets one of them sing, and it keeps its note. From then on the wind plays it.', 'touch');
  yield* g.touch('pipe', mouth, { which: (r) => r.kind === 'pipe' && r.index === last });
  const first = pipes.notes[last];
  g.check('the rock has a note', first >= 0);
  yield* g.wait(1);
  yield* g.say('Hum beside it, and it takes over your note: a high one when you look up, a low one when you look down.', 'hum');
  yield* g.aim(aside(g, 0, 17), 0.06);
  yield* g.hold('hum', 1.3);
  g.check(`it takes over another note (${first}, ${pipes.notes[last]})`, pipes.notes[last] > first || pipes.notes[last] === CONFIG.pipes.song.notes - 1);
  const along = { x: pipes.spots[1].x, y: pipes.spots[1].y + 1.4, z: pipes.spots[1].z };
  yield* g.walk([LAND.edge], { look: along, pace: 0.7 });
  yield* g.say('Once all seven are awake, the wind runs along the edge and plays them together.');
  g.check('the whole edge plays', yield* g.until(() => pipes.playing, 7));
  yield* g.wait(3);
  g.look({ yaw: -92 * RAD, pitch: -3 * RAD });
  yield* g.wait(3);
  yield* g.say('Cloudwings live out there, and never come to land. Only for somebody who is calm.', 'sit');
  yield* g.tap('sit');
  cloudwings.invite();
  const comes = yield* g.until(() => cloudwings.guest !== null, 14), who = cloudwings.guest;
  if (who) g.look(() => ({ x: who.x, y: who.y + 0.8, z: who.z }));
  g.check('a cloudwing comes down to the edge', comes && (yield* g.until(() => cloudwings.guest?.landed === true, 16)));
  yield* g.wait(3);
  yield* g.say('This one wanted to know who lets the rocks sing.');
  yield* g.wait(5);
}

function* overClouds(g: Guide): Act {
  const { gliding } = g.game.player, { out, isle, end } = CLOUD_FLIGHT, { hill } = CONFIG.world.heath;
  yield* g.scene({ ...LAND.edge, yaw: -60, pitch: 0, hour: 7.6 });
  gliding.own = true;
  yield* g.say('With your leaf you don\'t have to stop here. The wind climbs up the cliffs, and takes you with it.', 'glide');
  yield* g.silence();
  yield* g.tap('glide');
  if (!g.check('the wind at the edge carries', yield* g.until(() => gliding.state === 'air', 3))) return;
  let high = -Infinity, low = Infinity;
  yield* g.fly([...out, ...isle], [
    { from: 1, say: 'You can\'t fall into the clouds. They carry you, and far out the wind turns you back.' },
    { from: 3, say: 'And over there, something is in bloom.' },
  ], () => { high = Math.max(high, feet(g).y); low = Math.min(low, feet(g).y); });
  g.check(`far out above the clouds (${low.toFixed(0)} to ${high.toFixed(0)} m)`, high > 36 && low > CONFIG.world.vale.clouds + 6);
  g.look(() => ({ yaw: Math.atan2(feet(g).x - end.x, feet(g).z - end.z), pitch: end.pitch }));
  yield* g.until(() => !gliding.active || (!gliding.out && distanceTo(feet(g), end) < 9), 14);
  if (gliding.active && !gliding.coming) yield* g.tap('glide');
  g.check('land on the island', (yield* g.until(() => gliding.state === 'ground', 12)) && (yield* g.found('isle')));
  yield* g.aim({ x: hill.x, y: feet(g).y + 2, z: hill.z }, 0.08);
  yield* g.say('An island with a meadow and three trees. From here you see all of the Windmoor, and the same wind brings you home.');
  yield* g.wait(3);
}

function* stones(g: Guide): Act {
  const { world } = g.game, { round, spots } = world.stones, S = CONFIG.world.stones, { cave } = world;
  yield* g.scene({ ...LAND.stones, yaw: 0, hour: 19.6, ready: () => { round.awake.fill(0); } });
  yield* g.say('The singing stones stand in a circle, and each of them has one note.');
  yield* g.to({ x: S.x, z: S.z });
  yield* g.say('Hum to them, and they sing an old song.', 'hum');
  yield* g.aim({ x: spots[6].x, y: spots[6].y + 1, z: spots[6].z }, 0.1);
  yield* g.hold('hum', 2);
  g.check('the stones sing', round.recital);
  yield* g.wait(1);
  if (!g.plain) for (const i of [7, 0, 2]) { yield* g.aim({ x: spots[i].x, y: spots[i].y + 1.1, z: spots[i].z }, 0.1); yield* g.wait(2.2); }
  yield* g.until(() => !round.recital, 16);
  g.check('the cave learns the old song', cave.song.tune !== null);
  yield* g.say('Or make your own. Touch a stone to wake it, and it sings whenever the light comes round.', 'touch');
  for (const i of [1, 3, 4, 6]) {
    const s = spots[i], d = distanceTo(s, S);
    yield* g.walk([{ x: S.x + ((s.x - S.x) / d) * (d - 1.9), z: S.z + ((s.z - S.z) / d) * (d - 1.9) }], { look: { x: s.x, y: s.y + 1.1, z: s.z }, near: 0.4 });
    yield* g.touch('stone', { x: s.x, y: s.y + 1.1, z: s.z }, { which: (r) => r.kind === 'stone' && r.index === i });
  }
  yield* g.walk([{ x: S.x, z: S.z }], { look: planet(g) });
  yield* g.say('Any few of them make a melody. The last one is remembered, in a place that few people find.');
  g.check('a melody of one\'s own', yield* g.until(() => cave.song.tune !== null && cave.song.tune !== CONFIG.cave.song.old, 12));
  yield* g.wait(3);
}

function* hiddenCave(g: Guide): Act {
  const { world } = g.game, { cave } = world, { voices } = cave.plan, hall = CONFIG.world.cave.halls[0];
  const crystal = (i: number): Place => { const v = voices[i], k = v.length * 0.5; return { x: v.x + v.ax * k, y: v.y + v.ay * k, z: v.z + v.az * k }; };
  yield* g.scene({ ...LAND.fall, yaw: 118, hour: 19.8, ready: () => { cave.song.tune ??= CONFIG.cave.song.old; } });
  yield* g.say('Look closely at the nearest fall. There is a way in behind the water.');
  yield* g.wait(2.5);
  yield* g.walk(CAVE_WAY, { onto: { from: 9 } });
  g.check('find the cave', yield* g.found('cave'));
  yield* g.say('The cave of echoes lies below the great tree. Its roots come through the ceiling.');
  yield* g.aim({ x: hall.x + 2, y: 10, z: hall.z + 2 }, 0.1);
  yield* g.wait(2.6);
  yield* g.say('Touch a crystal, or a few of them. When you stop, the cave plays it back to you.', 'touch');
  const by = ({ x, z }: Spot) => voices.map((v, i) => ({ i, d: Math.hypot(v.x - x, v.z - z) })).sort((a, b) => a.d - b.d)[0].i;
  // Two that stand on this side of the hall. The first one gets a small rhythm, which comes back from the walls.
  for (const [i, beats] of [[by(CRYSTALS[0]), [0.75, 0.6]], [by(CRYSTALS[1]), []]] as [number, number[]][]) {
    const c = crystal(i), f = feet(g), d = distanceTo(f, c), near = 1.75;
    yield* g.walk([{ x: c.x + ((f.x - c.x) / d) * near, z: c.z + ((f.z - c.z) / d) * near }]);
    const before = g.count('crystal');
    if (!(yield* g.touch('crystal', c, { which: (r) => r.kind === 'crystal' && r.index === i }))) continue;
    for (const beat of beats) { yield* g.wait(beat - 0.14); yield* g.tap('touch'); }
    if (!beats.length) { yield* g.wait(1.2); continue; }
    g.check('play a rhythm', g.count('crystal') - before === 1 + beats.length);
    g.check('the cave echoes', yield* g.until(() => cave.song.singing, 3.4));
    yield* g.wait(2.2);
  }
  yield* g.walk(CAVE_BACK, { look: { x: hall.x + 5, y: 7.4, z: hall.z + 3 } });
  yield* g.say('Hum, and they sing the melody of the stones.', 'hum');
  yield* g.hold('hum', 2.4);
  yield* g.until(() => cave.lively > 0.25, 26);
  yield* g.say('Then the whole cave wakes, and the light climbs through the roots into the great tree.');
  g.look({ x: hall.x + 3, y: 11, z: hall.z + 1 });
  g.check('the cave wakes', yield* g.until(() => cave.lively > 0.5, 6));
  yield* g.wait(4.5);
}

/** Hums, and follows the lights of a piece with the eyes until all of them are found. */
function* singBack(g: Guide): Act<boolean> {
  const { singing: { song }, world: { songLights } } = g.game;
  if (!(yield* g.until(() => song.stage === 'listens', 12))) return false;
  g.look(() => songLights.towards(song.found));
  yield* g.wait(0.5);
  for (let i = 0; i < 2 && song.stage === 'listens'; i++) { yield* g.hold('hum', 7.5, () => song.stage !== 'listens'); yield* g.wait(0.8); }
  return song.stage !== 'listens';
}

function* oldSong(g: Guide): Act {
  const { world, singing } = g.game, { song } = singing, S = CONFIG.world.stones, { round, spots } = world.stones, { heroTree } = CONFIG.world;
  const middle = { x: S.x, y: spots[0].y + 1.6, z: S.z }, crown = { x: heroTree.x, y: world.heroTree.y + 9, z: heroTree.z };
  yield* g.scene({ x: S.x, z: S.z + 2, yaw: 12, pitch: 1, hour: 19.7, ready: () => { round.awake.fill(0); singing.restore(null); song.asleep = false; } });
  yield* g.say('An old song lives in the canyon, and five who live here know a piece of it. Sit down with them, and wait.', 'sit');
  yield* g.tap('sit');
  g.check('the stones begin to sing', yield* g.until(() => song.stage === 'sings', 12));
  yield* g.say('Their notes hang in the air. Look up and down while you hum, and your voice follows your eyes from light to light.', 'hum', 'mouse');
  g.check('sing it back', yield* singBack(g));
  g.look({ x: spots[1].x, y: middle.y, z: spots[1].z });
  yield* g.say('No note is wrong. Your voice finds the way, and then they sing it with you.');
  g.check('know a piece of the song', yield* g.until(() => song.shared.has('stones'), 14));
  yield* g.scene({ x: 1.2, z: 29.8, yaw: -31, pitch: 3, hour: 22.1, ready: () => singing.rehearse(3) });
  yield* g.say('The great fan tree wants to hear all five pieces, one after the other, at night. These are the last two.', 'sit', 'hum');
  yield* g.tap('sit');
  yield* singBack(g);
  yield* g.until(() => song.piece?.at === SINGERS.length - 1, 4);
  g.check('sing to the tree', yield* singBack(g));
  g.look(crown);
  g.check('the whole canyon sings', yield* g.until(() => song.stage === 'all', 12));
  yield* g.say('Then the whole canyon sings it with you, and all flowers open.');
  yield* g.wait(10);
  yield* g.say('From now on, the tree wears the song every night. Your journal writes it down, and can play it to you.', 'journal');
  g.check('the song goes to its end', yield* g.until(() => song.stage === 'quiet', 20));
  yield* g.wait(1.5);
}

// ---------------------------------------------------------------- the rest

/** Three kinds of guests like it here, and it is small enough to see from one place. */
const GARDEN: readonly (readonly [kind: string, x: number, z: number])[] = [['bell0', 6, 27], ['bell0', 6.8, 27.5], ['bell0', 5.4, 27.8], ['globe0', 9, 25], ['globe0', 10.4, 26], ['globe0', 9.6, 23.6], ['fern0', 4, 26], ['cushion0', 4.6, 24.8], ['rush0', 7.5, 29]];

function* guestsInGarden(g: Guide): Act {
  const { world, touching } = g.game, { planting, guests } = world, { lodgers } = world.wildlife.company, { bloomtail } = lodgers, middle = { x: 6.4, y: world.land.height(6.4, 26.6) + 0.4, z: 26.6 };
  const sign = (guest: Guest) => (): Place | null => { const s = lodgers.signs.find((s) => s.guest === guest); return s ? Company.middle(s) : null; };
  yield* g.scene({ ...LAND.moss, yaw: -20, pitch: -12, hour: 9.6, ready: () => {
    planting.clear();
    planting.lay(GARDEN, (x, z) => world.land.height(x, z));
    guests.restore(null, 86400);
  } });
  g.look(middle);
  yield* g.say('Plant a few of a kind close together, or many different ones, and somebody notices.');
  yield* g.wait(1.5);
  const print = sign('bloomtail')();
  g.check('somebody has left a trace', print !== null && lodgers.signs.length === 3 && !lodgers.signs.some((s) => s.nest));
  if (print) yield* g.approach(print, 1.5, { pace: 0.7 });
  g.look(sign('bloomtail'));
  yield* g.say('At first there is only a trace. These are small footprints, and somebody has tasted a leaf.');
  yield* g.wait(2.5);
  yield* g.say('Once you have found it, they come back, and stay a little longer each time. But never while you look, and often while you\'re away.');
  yield* g.wait(1);
  yield* g.scene(() => {
    guests.restore(Object.fromEntries(Object.entries(guests.kept).map(([guest, s]) => [guest, { ...s, stage: s.home ? 3 : 0, met: true, since: 0 }])));
    // In front of the house, where one can see the door.
    const home = guests.all.bloomtail.home ?? middle, door = doorOf(home), front = Math.atan2(door.x - home.x, door.z - home.z), paths = world.wildlife.onFoot, spots: (Spot & { cost: number })[] = [];
    for (let i = -7; i <= 7; i++) for (const d of [2.6, 3.2]) { const a = front + i * 0.4, x = home.x + Math.sin(a) * d, z = home.z + Math.cos(a) * d; if (paths.free(x, z)) spots.push({ x, z, cost: Math.abs(i) + d + (world.plantsNear({ x: (x + home.x) / 2, z: (z + home.z) / 2 }, 0.8).length ? 3 : 0) }); }
    const at = spots.sort((a, b) => a.cost - b.cost)[0] ?? LAND.moss;
    return { x: at.x, z: at.z, yaw: Math.atan2(at.x - home.x, at.z - home.z) / RAD, pitch: -18, hour: 16.2 };
  });
  g.look(sign('bloomtail'));
  yield* g.say('One day they build a nest. What you plant decides who comes, and this one lives nowhere else.');
  yield* g.wait(1.5);
  g.look(sign('moths'));
  yield* g.wait(2.2);
  g.look(sign('tumbler'));
  yield* g.wait(2.2);
  g.check('three nests', lodgers.signs.filter((s) => s.nest).length === 3 && bloomtail.settled);
  yield* g.say('Sit down, and it comes to you. It might even bring you something.', 'sit');
  g.look(() => ({ x: bloomtail.x, y: bloomtail.y + 0.25, z: bloomtail.z }));
  yield* g.wait(0.6);
  if (!g.game.player.stillness.sitting) yield* g.tap('sit');
  g.check('it brings something', yield* g.until(() => bloomtail.mood === 'give', 34));
  g.check('it comes close', distanceTo(feet(g), bloomtail) < 2);
  yield* g.wait(1.4);
  yield* g.say('A seed of something that doesn\'t grow in this garden yet.', 'touch');
  yield* catchSeed(g, () => g.wait(0.8));
  g.check('catch the seed', touching.carried !== null);
  yield* g.wait(2);
}

/** A garden that plays. A place for one more plant is still free in it, and the seed for it is in the visitor's hand. */
function* gardenMusic(g: Guide): Act {
  const { world, touching } = g.game, { planting, guests, gardenSong: song, land } = world, { x, z } = CONFIG.gardenSong.sample, middle = { x, y: land.height(x, z) + 0.7, z };
  const from = (deg: number, r: number): Place => { const at = { x: x + Math.sin(deg * RAD) * r, z: z - Math.cos(deg * RAD) * r }; return { ...at, y: land.height(at.x, at.z) }; };
  yield* g.scene({ x: x - 2.3, z: z + 6.2, yaw: -20, pitch: -12, hour: 19.1, ready: () => {
    planting.clear();
    planting.lay(sampleGarden(), (x, z) => land.height(x, z));
    guests.restore(null, 86400);
    guests.restore(Object.fromEntries(Object.entries(guests.kept).map(([guest, s]) => [guest, { ...s, stage: s.home ? 3 : 0, met: true, since: 0 }])));
    touching.carry('bell0');
  } });
  const before = planting.count, free = from(208, 5.3);
  g.look(from(194, 4.4));
  yield* g.say('Somebody has planted a garden, and you have one more seed. Hold it over the ground, and listen.');
  yield* g.wait(2.2);
  g.look(free);
  yield* g.say('Every place has a note of its own. Where you plant something decides what it will sing, and when.', 'touch');
  yield* g.wait(2.2);
  yield* g.touch('soil', free, { which: (r) => r.kind === 'soil' && !r.why });
  g.check('plant a seed between the others', yield* g.until(() => planting.count > before, 3));
  g.look(middle);
  yield* g.wait(3.6);
  yield* g.say('Now they only wait for somebody to begin.', 'hum');
  yield* g.silence();
  yield* g.hold('hum', 1.5);
  g.check('the garden begins to play', yield* g.until(() => song.playing, 6));
  // The eyes follow the light a little, and stay with the garden.
  const along = () => { const l = song.light(); return l ? { x: x + (l.x - x) * 0.35, y: middle.y + (l.y - middle.y) * 0.5, z: z + (l.z - z) * 0.35 } : middle; };
  g.look(along);
  yield* g.say('A light goes from one to the next, and wherever it comes by, somebody sings.');
  yield* g.walk([from(222, 7.4), from(246, 7.6), from(262, 7.6)], { pace: 0.3, look: along });
  yield* g.say('Nobody else has this piece, for nobody else has this garden. And after dark it plays another one.');
  yield* g.walk([from(280, 7.6), from(300, 7.6)], { pace: 0.3, look: along });
  // For those who stand still it goes on, and without walking the guide stands still all the time.
  const last = () => song.stage === 'closes' || !song.playing;
  if (g.plain) yield* g.until(last, 16);
  else g.check('it comes to its last chord by itself', yield* g.until(last, 24));
  yield* g.wait(1.5);
  yield* g.say('Once you have heard your own, it is in your journal, as a sheet of music that grows.');
  yield* g.wait(3);
}

/** One of the carved stones. That there are more of them is all that the guide says about it. */
function* oldStone(g: Guide): Act {
  const { weather, carved } = g.game.world, stone = carved.of('rain');
  yield* g.scene({ ...LAND.slab, yaw: Math.atan2(LAND.slab.x - stone.x, LAND.slab.z - stone.z) / RAD, pitch: -4, hour: 15.4, ready: () => { weather.wet = 0.12; } });
  g.look({ x: stone.x, y: stone.y + stone.mid, z: stone.z });
  yield* g.say('A stone like many others, one would think. But somebody lived here before you.');
  yield* g.walk([LAND.carving], { pace: 0.7, look: { x: stone.x, y: stone.y + stone.mid, z: stone.z } });
  yield* g.say('They have left a few pictures, and each of them waits for its own moment. This one waits for rain.', 'rain');
  yield* g.wait(0.8);
  yield* g.tap('rain');
  g.check('the picture shows', yield* g.until(() => stone.shown > 0.95, 26));
  yield* g.wait(3);
  yield* g.say('What you have seen stays in your journal. The other stones wait for something else, and nobody will tell you where they are.');
  yield* g.wait(3);
}

/** One of the old lamp flowers, and what one can do with one of one's own. The guide only lends it. */
function* oldLamp(g: Guide): Act {
  const { lamps } = g.game.world, { hand } = lamps, lamp = lamps.of('start'), glow = () => lamp.heart;
  yield* g.scene({ ...LAND.dusk, yaw: Math.atan2(LAND.dusk.x - lamp.x, LAND.dusk.z - lamp.z) / RAD, pitch: 2, hour: 22.3, ready: () => lamps.restore(null) });
  g.look(glow);
  yield* g.say('Those who lived here before never built a lamp. They had flowers that glow at night. This one has been asleep for a very long time.');
  yield* g.walk([LAND.lamp], { pace: 0.7, look: glow });
  yield* g.say('It has not forgotten what a voice is.', 'hum');
  yield* g.silence();
  yield* g.hold('hum', 1.6);
  g.check('a lamp flower wakes', lamp.lit);
  yield* g.wait(2.6);
  yield* g.say('It opens. From now on it glows every night, and one can see it from far away.');
  yield* g.wait(1.6);
  hand.restore(true, false, null);
  yield* g.say('One day you may find one that you can carry. Until then, take mine.', 'lamp');
  yield* g.wait(0.9);
  yield* g.tap('lamp');
  g.check('a lamp flower in the hand', yield* g.until(() => hand.raised > 0.9, 2));
  const flower = closest(g, lamp, (p) => p.species === 'bell');
  if (flower) {
    yield* g.say('Touch something that glows, and it takes on that colour.', 'touch');
    yield* g.approach(heart(flower), 1.3, { pace: 0.7 });
    const dips = g.count('lamp-dips');
    yield* g.touch('flower', heart(flower));
    g.check('it takes a colour', g.count('lamp-dips') > dips);
    yield* g.wait(2.2);
  }
  yield* g.say('And when you meet another one, you can trade: your colour for its colour.', 'touch');
  yield* g.walk([LAND.lamp], { pace: 0.7, look: glow });
  yield* g.silence();
  const before = lamp.goal.getHex();
  yield* g.touch('lamp', glow);
  g.check('two colours change places', lamp.goal.getHex() !== before);
  yield* g.wait(3.4);
  yield* g.say('More of them stand in the canyon. Who knows how long they have been waiting.');
  yield* g.wait(2);
}

function* rareDays(g: Guide): Act {
  const { world, touching } = g.game, { wonders, falling, planting, guests } = world, { heroTree } = CONFIG.world;
  yield* g.scene({ ...LAND.lookout, yaw: 10, pitch: 3, hour: 11.15, rare: 'eclipse', ready: () => { planting.clear(); guests.restore(null); } });
  g.look(planet(g));
  yield* g.say('Some days are rare, and nothing announces them. On this one, the sun goes behind the planet.');
  g.check('the sun goes behind the planet', yield* g.until(() => wonders.dark > 0.98, 16));
  yield* g.wait(1.5);
  yield* g.say('It is night at noon, and the forest begins to glow.');
  yield* g.wait(1.5);
  g.look({ x: heroTree.x, y: feet(g).y + 2, z: heroTree.z });
  yield* g.wait(3.5);
  yield* g.scene({ ...LAND.tarn, yaw: 36, pitch: 9, hour: 22.9, rare: 'stars' });
  const before = falling.total;
  yield* g.say('On some nights stars fall, slowly enough to follow each of them. Still water shows them once more.');
  yield* g.wait(9);
  g.check('stars fall', falling.total > before + 2);
  yield* g.scene({ ...LAND.moss, yaw: 50, hour: 20.6, rare: 'bloom' });
  yield* g.say('And once in a while, every flower opens on the same night. The ones around the great tree are the first.', 'timeAhead');
  yield* g.to(LAND.bells, { pace: 0.8 });
  const flower = closest(g, feet(g), (p) => p.species === 'bell');
  if (flower) yield* g.aim(heart(flower), 0.08);
  yield* g.hold('timeAhead', 4, () => wonders.bloom >= 1);
  g.check('every flower opens', wonders.bloom >= 1);
  yield* g.wait(3);
  yield* g.say('Then the air is full of seeds, and you can catch any of them.', 'touch');
  yield* g.aim(aside(g, 35, 4), 0.1);
  yield* g.wait(3);
  yield* catchSeed(g, () => g.wait(0.8));
  g.check('catch one of its seeds', touching.carried !== null);
  yield* g.wait(1);
  yield* g.say('Nobody knows which one comes next.');
  yield* g.aim(planet(g), 0.1);
  yield* g.wait(2.5);
}

function* yours(g: Guide): Act {
  const { ui, world } = g.game, { spawn } = CONFIG.world;
  yield* g.scene({ x: spawn.x, z: spawn.z, yaw: 6, pitch: 0, hour: 5.1 });
  g.look(planet(g));
  yield* g.say('Settings are on the welcome screen, which this key opens. They have volumes, comfort, picture quality, and all keys, which you can change.', 'escape');
  yield* g.wait(1);
  ui.settings.open();
  (document.activeElement as HTMLElement | null)?.blur();
  const panel = ui.settings.element, room = panel.scrollHeight - panel.clientHeight;
  yield* g.wait(2);
  for (let k = 0; k < 1; k += 1 / 420) { if (panel.hidden) break; panel.scrollTop = room * k * k * (3 - 2 * k); yield; }
  g.check('open the settings', !panel.hidden && panel.scrollTop > room * 0.9);
  yield* g.wait(1);
  ui.settings.close();
  yield* g.say('Statistics, for those who like numbers. The number keys choose the picture quality, and load the canyon again.', 'stats', 'qualityLow', 'qualityMedium', 'qualityHigh');
  yield* g.wait(1);
  const shown = ui.showsStats;
  yield* g.tap('stats');
  g.check('statistics', ui.showsStats !== shown);
  yield* g.silence();
  if (ui.showsStats !== shown) yield* g.tap('stats');
  yield* g.say('A gamepad works as well: the sticks walk and look, A hums, X touches, B sits, Y takes a picture, a press on the right stick opens the leaf, and down on the cross gives a seed away.');
  yield* g.wait(3);
  yield* g.say('What you plant, who lives there, who trusts you, and what you have found is kept in this browser. It will be there when you come back.');
  // There are two places that nobody is led to.
  const open = world.places.all.filter((p) => p.name !== 'rim' && p.name !== 'rock');
  if (g.whole) g.check(`all places seen: ${world.places.found.size} of ${open.length}`, open.every((p) => world.places.found.has(p.name)));
  yield* g.wait(3);
  yield* g.say('That was nearly all of it. The rest is for you to find. The canyon is yours now.');
  yield* g.silence();
  yield* g.wait(1.5);
}

// ---------------------------------------------------------------- below the fen

function* singingDeep(g: Guide): Act {
  const { world, player, camera } = g.game, { deep } = world, { whale, glints, plan, plants } = deep, { diving } = player, eye = camera.position;
  yield* g.scene({ x: DEEP.shore.x, z: DEEP.shore.z, yaw: Math.atan2(DEEP.shore.x - DEEP.pond.x, DEEP.shore.z - DEEP.pond.z) / RAD, pitch: -8, hour: 10.4 });
  g.check('stand below the great arch', yield* g.found('arch'));
  yield* g.say('In two places, the lake of the Lowfen goes down much further than it looks. The water carries whoever walks in, so nobody falls.');
  yield* g.walk([DEEP.pond], { near: 0.5 });
  g.look({ x: -15.6, y: -13.4, z: -135.4 });
  yield* g.say('Where it is deep, the key for sitting takes you under.', 'sit');
  yield* g.wait(1.2);
  yield* g.tap('sit');
  g.check('slip under', yield* g.until(() => diving.state === 'under', 3));
  yield* g.say('Nobody counts your breath down here. You swim where you look, and the same key lets you rise.', 'forward', 'sit');
  yield* g.swim(DEEP.well);
  yield* g.say('Small fish make way for a swimmer. Around someone who hangs still, they turn in a ring.');
  g.look(() => (g.away(glints.middle) > 0.8 ? glints.middle : null));
  yield* g.wait(g.plain ? 3 : 5.5);
  yield* g.silence();
  yield* g.swim(DEEP.hall);
  yield* g.say('This is the hall below the elder. Water carries a voice far. Hum, and the bells answer.', 'hum');
  g.look({ x: -11.5, y: -24.2, z: -116 });
  yield* g.wait(1);
  const before = plants.states.filter((s) => s.x > 0).length, asked = g.count('hum');
  yield* g.hold('hum', 1.8);
  g.check('hum in the deep', g.count('hum') > asked);
  g.check('the bells answer', yield* g.until(() => plants.states.filter((s) => s.x > 0).length > before || before === plan.voices, 5));
  yield* g.wait(1.6);
  const bells = plan.bells.map((b) => ({ ...bellHeart(b), r: b[4], b })).filter((b) => b.r > 0.12), bell = bells.sort((a, b) => g.away(a) - g.away(b))[0];
  yield* g.say('Each of them rings when you touch it. Some know the notes of the old songs.', 'touch');
  { const d = Math.hypot(eye.x - bell.x, eye.z - bell.z) || 1; yield* g.swim([{ x: bell.x + ((eye.x - bell.x) / d) * 1.5, y: bell.y + 0.5, z: bell.z + ((eye.z - bell.z) / d) * 1.5 }], { look: bell, near: 0.5 }); }
  yield* g.touch('waterbell', bell);
  yield* g.wait(1.4);
  yield* g.silence();
  yield* g.swim(DEEP.blue);
  yield* g.found('blue');
  yield* g.say('Behind the hall there is only water. Somebody lives out there. Hum to it, and then be still.', 'hum');
  g.look(() => whale);
  yield* g.wait(0.6);
  yield* g.hold('hum', 1.6);
  g.check('the moonwhale answers', yield* g.until(() => whale.song.since < whale.song.lasts, 6));
  yield* g.say('The moonwhale. It answers those who hum, and comes to look at those who are quiet.');
  const near = yield* g.until(() => whale.mood === 'stay' || Math.min(...[...whale.balls()].map((b) => g.away(b) - b.r)) < 3.6, 34);
  g.check('it comes close', near);
  yield* g.wait(1.5);
  // It has turned its side to the visitor. A few strokes are enough.
  const flank = () => [...whale.balls()].slice(1, 4).sort((a, b) => g.away(a) - g.away(b))[0];
  yield* g.say('It doesn\'t mind a hand.', 'touch');
  g.look(flank);
  { const f = flank(), d = g.away(f), k = Math.max(0, d - f.r - 1.7) / d; if (k > 0) yield* g.swim([{ x: eye.x + (f.x - eye.x) * k, y: eye.y + (f.y - eye.y) * k, z: eye.z + (f.z - eye.z) * k }], { look: flank, near: 0.3, pace: 0.55, until: () => { const b = flank(); return g.away(b) - b.r < 1.8; } }); }
  yield* g.touch('whale', flank);
  g.look(() => whale.along(0.42));
  yield* g.silence();
  yield* g.wait(4.5);
}

/** Hums a few notes to a plant: how far up it looks for each of them, in degrees, and how long it holds it. */
const LITTLE_TUNE: readonly (readonly [up: number, seconds: number])[] = [[-8, 0.8], [6, 0.6], [15, 0.6], [-2, 1.2]];

function* aGift(g: Guide): Act {
  const { world, touching, gifts, giving, ui } = g.game, { planting, clock, seeds, land } = world, { spawn } = CONFIG.world;
  yield* g.scene(() => {
    gifts.clear();
    planting.clear();
    // On the rise where visits begin, on the first spot where nothing else grows.
    for (let i = 0; i < 60 && !planting.count; i++) {
      const r = 0.3 * Math.sqrt(i), x = 1.6 + Math.sin(i * 2.4) * r, z = 37.2 + Math.cos(i * 2.4) * r, at = { x, y: land.height(x, z), z };
      if (!planting.refuse('bell0', at)) planting.plant({ kind: 'bell0', ...at, y: at.y - 0.01, yaw: 1, hue: 0.3, own: 0.62, age: 1e5 });
    }
    const [at = { x: 1.6, z: 37.2 }] = planting.sown;
    return { x: at.x - 0.5, z: at.z + 2.3, yaw: -12, pitch: -10, hour: 17.4 };
  });
  const mine = world.plants.find((p) => planting.owns(p));
  if (!g.check('a plant of one\'s own', mine !== undefined) || !mine) return;
  const up = (deg: number) => ({ yaw: Math.atan2(g.game.camera.position.x - mine.x, g.game.camera.position.z - mine.z), pitch: deg * RAD });
  g.look(heart(mine));
  yield* g.say('What you have planted can travel to a friend. Stand beside it, and press this key.', 'give');
  yield* g.approach(mine, 1.6, { pace: 0.7, look: heart(mine) });
  yield* g.aim(heart(mine), 0.08);
  yield* g.silence();
  yield* g.tap('give');
  g.check('the plant listens', giving.listens);
  yield* g.say('Hum a little tune to it. Look up for higher notes, and down for lower ones.', 'hum', 'mouse');
  yield* g.wait(2.2);
  for (const [deg, seconds] of LITTLE_TUNE) {
    yield* g.aim(up(deg), 0.05, 2);
    yield* g.hold('hum', seconds);
    yield* g.wait(0.25);
  }
  g.look(heart(mine));
  g.check('it sings the tune back', yield* g.until(() => giving.stage === 'repeats', 6));
  yield* g.say('Then be quiet for a moment. It sings the tune back to you, and won\'t forget it.');
  g.check('the link is ready', yield* g.until(() => giving.stage === 'ready', 18));
  // The keyboard still belongs to the walk.
  (document.activeElement as HTMLElement | null)?.blur();
  const link = openLink(ui.gift.address), sent = link && 'gift' in link ? link : null;
  g.check(`the link holds the plant and its tune: ${sent?.gift.melody.map((n) => `${n.step} for ${n.long}, ${n.rest}`).join('; ')}`, sent?.gift.kind === 'bell0' && sent.gift.melody.length >= 3);
  yield* g.say('Now its seed is in this link. Send it to a friend, by mail or in a message. Your own plant stays with you.');
  yield* g.wait(1.5);
  yield* g.silence();
  if (giving.busy) yield* g.tap('give');
  g.check('put the link away', !giving.busy);
  if (!sent) return;
  yield* g.scene({ x: spawn.x, z: spawn.z, yaw: spawn.yawDeg, pitch: -4, hour: 19.2, ready: () => { gifts.clear(); planting.clear(); gifts.receive(sent); } });
  const gift = () => seeds.lying.find((s) => s.dear) ?? null;
  g.check('a seed waits', gift() !== null);
  g.look(gift);
  yield* g.say('This is what your friend finds, a few steps from where they begin. It already hums your tune.');
  g.check('the seed hums', yield* g.until(() => gifts.singing, 6));
  yield* g.wait(1.5);
  const at = gift();
  if (at) yield* g.approach(at, 1.5, { pace: 0.7, look: gift });
  yield* g.say('They catch it, and plant it wherever they like.', 'touch');
  yield* g.touch('seed', gift, { only: true });
  g.check('catch the gift', touching.trait?.gift === true);
  yield* g.wait(1.3);
  let place = ground(g);
  for (const way of [{ x: 1.4, z: 38.6 }, { x: 0.2, z: 38 }]) if (!place) { yield* g.to(way); place = ground(g); }
  if (place) yield* g.touch('soil', place, { which: (r) => r.kind === 'soil' && !r.why });
  yield* g.until(() => planting.count > 0, 3);
  const [sown] = planting.sown;
  if (!g.check('plant the gift', sown?.gift === true && (sown.melody?.length ?? 0) >= 3) || !sown) return;
  yield* g.aim({ x: sown.x, y: sown.y + 0.4, z: sown.z }, 0.05);
  yield* g.wait(0.8);
  yield* g.say('Out of it grows your plant, in your colours.', 'timeAhead');
  // Deep into the night, but not until the morning.
  const hour = clock.hour, turned = () => (clock.hour - hour + 24) % 24;
  yield* g.hold('timeAhead', 7, () => turned() > 7.2);
  g.check(`it grows: ${turned().toFixed(1)} hours`, turned() > 7 && world.night > 0.5 && planting.singers.length === 1);
  yield* g.say('And at night, when somebody is near, it hums the tune that you have given it.');
  g.check('it hums at night', yield* g.until(() => gifts.singing, 12));
  yield* g.silence();
  yield* g.wait(3.5);
}

export const TOUR: readonly Chapter[] = [
  { name: 'arrival', title: 'Arrival', seconds: 32, run: arrival },
  { name: 'tree', title: 'The great fan tree', seconds: 34, run: greatTree },
  { name: 'seed', title: 'A seed', seconds: 49, run: aSeed },
  { name: 'night', title: 'Nightfall', seconds: 41, run: nightfall },
  { name: 'still', title: 'Stillness, and a picture', seconds: 66, run: stillness },
  { name: 'young', title: 'The young grazer', seconds: 60, run: youngGrazer },
  { name: 'secret', title: 'What only it knows', seconds: 45, run: aSecret },
  { name: 'family', title: 'The family asleep', seconds: 55, run: familyAsleep },
  { name: 'growing', title: 'Growing up', seconds: 75, run: growingUp },
  { name: 'dream', title: 'A dream', seconds: 45, run: aDream },
  { name: 'crown', title: 'Up into the crown', seconds: 44, run: intoCrown },
  { name: 'sprout', title: 'A leaf of your own', seconds: 44, run: ownLeaf },
  { name: 'leaf', title: 'A leaf that flies', seconds: 53, run: aLeaf },
  { name: 'rocks', title: 'Where nobody walks', seconds: 39, run: skyRocks },
  { name: 'rain', title: 'Rain', seconds: 34, run: rain },
  { name: 'bridge', title: 'The bridge of roots', seconds: 33, run: bridge },
  { name: 'garden', title: 'The garden in the sky', seconds: 56, run: garden },
  { name: 'ride', title: 'The great sky ray', seconds: 76, run: ride },
  { name: 'fen', title: 'The Lowfen at night', seconds: 67, run: lowfen },
  { name: 'sail', title: 'The wandering leaf', seconds: 57, run: leafBoat },
  { name: 'deep', title: 'The singing deep', seconds: 98, run: singingDeep },
  { name: 'moor', title: 'The Windmoor', seconds: 44, run: windmoor },
  { name: 'edge', title: 'The edge above the clouds', seconds: 48, run: theEdge },
  { name: 'clouds', title: 'Out over the clouds', seconds: 36, run: overClouds },
  { name: 'stones', title: 'The singing stones', seconds: 38, run: stones },
  { name: 'cave', title: 'The cave of echoes', seconds: 71, run: hiddenCave },
  { name: 'song', title: 'The song of the forest', seconds: 72, run: oldSong },
  { name: 'guests', title: 'Guests', seconds: 34, run: guestsInGarden },
  { name: 'music', title: 'A garden that plays', seconds: 62, run: gardenMusic },
  { name: 'gift', title: 'A gift for a friend', seconds: 60, run: aGift },
  { name: 'weather', title: 'Mist, wind and a storm', seconds: 39, run: skies },
  { name: 'seasons', title: 'Four seasons', seconds: 43, run: fourSeasons },
  { name: 'carving', title: 'An old stone', seconds: 36, run: oldStone },
  { name: 'lamp', title: 'The lamp flower', seconds: 54, run: oldLamp },
  { name: 'rare', title: 'Rare days', seconds: 51, run: rareDays },
  { name: 'yours', title: 'Make it yours', seconds: 41, run: yours },
];
