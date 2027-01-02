import { Color, PerspectiveCamera, Timer, Vector2, Vector3 } from 'three/webgpu';
import { Soundscape } from './audio/soundscape.ts';
import { CONFIG } from './config.ts';
import { createBench } from './core/bench.ts';
import { handheld } from './core/device.ts';
import { flags } from './core/flags.ts';
import { byHand, hands } from './core/hands.ts';
import { changeQuality, fellBack, giveUp, qualityName, settled as stays, trying } from './core/quality.ts';
import { claimForest, Keepsake } from './core/keepsake.ts';
import { DynamicResolution } from './core/resolution.ts';
import { fillScreen, stayAwake } from './core/screen.ts';
import { keyName, keyOf, settings } from './core/settings.ts';
import { Stats, type StatsSample } from './core/stats.ts';
import { thrift } from './core/thrift.ts';
import { Gifts, type Arrival } from './gift/gifts.ts';
import { Giving } from './gift/giving.ts';
import { openLink } from './gift/letter.ts';
import { cardLink, footing, LentDay, openCard, skyOf, type OpenedCard, type Postcard } from './gift/postcard.ts';
import { Visiting } from './gift/visiting.ts';
import { Guide } from './guide/guide.ts';
import { Shelter } from './guide/shelter.ts';
import { TOUR } from './guide/tour.ts';
import { Book } from './journal/book.ts';
import { CarvingBook } from './journal/carvingBook.ts';
import { LeafPage, SAMPLE, sharesOf } from './journal/leafPage.ts';
import { ScorePage } from './journal/scorePage.ts';
import { Songbook } from './journal/songbook.ts';
import { Fieldwork } from './journal/fieldwork.ts';
import { Journal } from './journal/journal.ts';
import { CHAPTERS, pageOf } from './journal/pages.ts';
import { Store } from './journal/store.ts';
import { PhotoMode } from './photo/photoMode.ts';
import { Conducting } from './player/conducting.ts';
import { Humming } from './player/humming.ts';
import { Dreaming } from './player/dreaming.ts';
import { Lantern } from './player/lantern.ts';
import { Input } from './player/input.ts';
import { Boating } from './player/boating.ts';
import { Player } from './player/player.ts';
import { Riding } from './player/riding.ts';
import { Singing } from './player/singing.ts';
import { Swimming } from './player/swimming.ts';
import { Touching } from './player/touching.ts';
import { humField } from './rendering/humField.ts';
import { paintLeaf } from './rendering/leafPaint.ts';
import { lightRings } from './rendering/lightRings.ts';
import { Post } from './rendering/post.ts';
import { createRenderer, drawOnce, NoGraphics } from './rendering/renderer.ts';
import { ARRIVALS } from './ui/giftCard.ts';
import { Interface } from './ui/interface.ts';
import { CARD_NEWS } from './ui/postcard.ts';
import { TouchControls } from './ui/touchControls.ts';
import { ageOf, isVisit, recallChildhood, recallWorn, stageOf, type Stage } from './wildlife/childhood.ts';
import type { Presence } from './wildlife/wildlife.ts';
import { cloudAirAt } from './world/cloudAir.ts';
import { CARVING_TITLES, isCarving, STORY } from './world/carvings.ts';
import { SETTINGS } from './world/carvedStones.ts';
import { alike } from './world/handLamp.ts';
import { heir, nameOf, NAMES, SCARCE, recall, recallTrait, REFUSALS } from './world/growth.ts';
import { sampleGarden } from './world/gardenScore.ts';
import type { Guest } from './world/guests.ts';
import { World } from './world/world.ts';
import { dayOver, newDay, recallDay, type Wish } from './world/firstDay.ts';
import { newSprout, recallSprout } from './world/leafSeed.ts';
import { isWonder, type Wonder } from './world/wonders.ts';
import { DREAMS, isDream, KEEPSAKES } from './world/dreams.ts';
import { recallTune } from './world/caveSong.ts';
import { isSight, isSky, type Sight } from './world/weather.ts';
import { isSeason, seasonAfter, type Season } from './world/seasons.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const root = document.querySelector<HTMLElement>('#ui')!;
const ui = new Interface(root);

/** Someone has followed a link to a gift. It waits here until the forest is there. */
let link = flags.bench ? null : openLink(location.href);
if (link) ui.arrival('why' in link ? ARRIVALS[link.why] : 'A friend has sent you a seed. The canyon is on its way.');
/** The same for a postcard. */
const sent = flags.bench ? null : openCard(location.href);
if (sent) ui.arrival(CARD_NEWS['why' in sent ? sent.why : 'coming']);

const start = async (): Promise<void> => {
  if (handheld) await ui.small(link && 'gift' in link ? 'a seed' : sent && 'card' in sent ? 'a postcard' : null);
  trying(true);
  if (!flags.bench && !flags.fresh) claimForest();
  const slow = setTimeout(() => ui.waiting(), CONFIG.startup.graphicsPatience * 1000);
  const { renderer, backend, release } = await createRenderer(canvas).finally(() => clearTimeout(slow));
  // Safari keeps a page that was left, for the way back. On a phone, its graphics and those of the next page don't fit side by side.
  if (handheld) {
    addEventListener('pagehide', release);
    addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  }
  ui.waiting(false);
  const world = await World.load(renderer, import.meta.env.BASE_URL, flags.time, (share) => ui.progress(share * 0.9));
  const camera = new PerspectiveCamera(CONFIG.camera.fov, innerWidth / innerHeight, CONFIG.camera.near, CONFIG.camera.far);
  const player = new Player(world.physics, camera, (at) => world.water.levelAt(at.x, at.z, at.y)), input = new Input(canvas), touching = new Touching(world, player.body.collider), { great } = world.wildlife, riding = new Riding(player, great, world.garden), { planting, guests, places, finds, cave, stones, wonders, weather, seasons, yearTree, carved, rim, lamps, skyRocks, leafSeed, firstDay } = world, { young, company, cradle } = world.wildlife, lantern = new Lantern(world, player, camera);
  // What was planted on earlier visits has gone on growing. It has to be there before the first frame, for it takes shaders too.
  const keepsake = new Keepsake(flags.bench || flags.fresh, () => ({ at: Date.now(), sown: [...planting.sown, ...touching.rooting], guests: guests.kept, seed: touching.carried, trait: touching.trait, gifts: gifts.kept, young: { trust: young.trust, visits: young.visits, worn: young.worn, grown: cradle.kept }, found: [...places.found], shown: [...finds.known], tune: cave.song.tune, song: singing.song.kept, days: { next: wonders.next, seen: [...wonders.seen, ...world.weather.seen, ...seasons.seen], turned: seasons.turned }, carved: { seen: [...carved.known], way: rim.state !== 'asleep' }, lamps: lamps.all, leaf: player.gliding.own, sprout: leafSeed.state, rocks: [...skyRocks.known], lilies: world.lilies.known, year: [...yearTree.known], dreams: world.dreams.kept, music: world.gardenSong.heard, pipes: world.pipes.kept, first: world.firstDay.kept })), sound = new Soundscape(world, settings.values.volume), singing = new Singing({ world, player, riding, sound }), gifts = new Gifts(world, sound), giving = new Giving(world, gifts, location.origin + location.pathname), conducting = new Conducting({ world, player, sound });
  planting.restore(recall(keepsake.first.sown, planting.kinds, keepsake.away));
  /** Those who have come, or have built a nest, while nobody was there. */
  let news = guests.restore(keepsake.first.guests, keepsake.away);
  young.trust = keepsake.first.young.trust;
  finds.restore(keepsake.first.shown);
  skyRocks.restore(keepsake.first.rocks);
  world.lilies.restore(keepsake.first.lilies);
  yearTree.restore(keepsake.first.year);
  world.dreams.restore(keepsake.first.dreams);
  world.gardenSong.restore(keepsake.first.music);
  world.pipes.restore(keepsake.first.pipes);
  // Whoever has made friends before this was counted has been back at least once.
  young.visits = keepsake.first.young.visits ?? (young.friend ? 1 : 0);
  young.worn.push(...recallWorn(keepsake.first.young.worn, keepsake.away, (kind) => planting.kinds.some((k) => k.name === kind)));
  /** It has grown while nobody was there. */
  const visit = young.friend && isVisit(keepsake.away), was = ageOf(young.visits, finds.known.size, recallChildhood(keepsake.first.young.grown, false).dawns);
  if (visit) young.visits++;
  cradle.shown = finds.known.size;
  if (young.friend) cradle.restore(recallChildhood(keepsake.first.young.grown, visit));
  else young.grow(0);
  // The bud is ready to open at the next dawn, whatever the hour is now.
  const AGES: Record<string, { dawns: number; bud?: number; little?: number }> = { half: { dawns: 4 }, grown: { dawns: 9 }, bud: { dawns: 9, bud: CONFIG.bud.days + 0.02 - ((CONFIG.bud.dawn - world.clock.hour + 24) % 24) / 24 }, little: { dawns: 14, little: 2 } }, age = flags.young === null ? undefined : AGES[flags.young];
  if (age) {
    young.trust = 1;
    young.visits = 8;
    cradle.restore({ dawns: age.dawns, bud: age.bud === undefined ? null : { days: age.bud, place: 0, seen: false }, little: age.little ?? null });
  }
  const STAGES: Record<Stage, string> = { child: 'The young grazer has grown again', half: 'The young grazer has long legs by now, and its voice is changing', grown: 'The young grazer has grown up. It has a voice among the others now, and knows its own ways' };
  let grew: string | null = !visit ? null : young.stage !== stageOf(was) ? STAGES[young.stage] : was >= 1 ? null : young.visits === 1 ? 'The young grazer has grown a little. Moss begins to cover its back' : STAGES.child;
  /** Somebody has been born, and the player has not met them yet. */
  let born = false;
  for (const name of keepsake.first.found) places.found.add(name);
  cave.song.tune = recallTune(keepsake.first.tune);
  singing.restore(keepsake.first.song);
  world.clock.day = keepsake.first.days.next;
  for (const kind of keepsake.first.days.seen) if (isWonder(kind)) wonders.seen.add(kind); else if (isSight(kind)) weather.seen.add(kind); else if (isSeason(kind)) seasons.seen.add(kind);
  seasons.turned = keepsake.first.days.turned;
  seasons.mode = settings.values.season;
  seasons.only = isSeason(flags.season) ? flags.season : flags.bench ? 'green' : null;
  wonders.only = isWonder(flags.wonder) ? flags.wonder : flags.bench ? 'none' : null;
  if (keepsake.first.seed && planting.kinds.some((k) => k.name === keepsake.first.seed)) touching.carry(keepsake.first.seed, undefined, recallTrait(keepsake.first.trait));
  gifts.restore(keepsake.first.gifts);
  carved.restore(keepsake.first.carved.seen);
  if (keepsake.first.carved.way) rim.open();
  lamps.restore(keepsake.first.lamps);
  const { gliding } = player;
  gliding.own = keepsake.first.leaf || (flags.leaf !== null && flags.leaf !== 'seed' && flags.leaf !== 'empty');
  // Whoever has a leaf already finds all the others open.
  leafSeed.restore(recallSprout(keepsake.first.sprout), gliding.own || flags.bench, keepsake.away);
  // Those who have never been here are met by a small light.
  firstDay.restore(flags.bench || (flags.fresh && !flags.first) ? dayOver() : recallDay(keepsake.first.first));
  gliding.warm = (at) => world.rising(at);
  gliding.sea = cloudAirAt;
  gliding.closed = () => rim.state !== 'there';
  if (flags.music) {
    const { x, z } = CONFIG.gardenSong.sample;
    planting.lay(sampleGarden(), (x, z) => world.land.height(x, z));
    guests.restore(null, 86400);
    guests.restore(Object.fromEntries(Object.entries(guests.kept).map(([guest, s]) => [guest, { ...s, stage: s.home ? 3 : 0, met: true, since: 0 }])));
    player.place(x - 3.4, z + 6.2, -28, -6);
  }
  if (flags.leaf === 'seed') { const { x, z } = leafSeed.at; player.place(x - 1.2, z + 4.6, -15, -4); }
  if (flags.leaf === 'top' || flags.leaf === 'empty') { const { foot } = world.crown, { top } = CONFIG.crown; player.place(foot.x + top.x - 0.6, foot.z + top.z + 0.5, 205, 2, true); }
  if (flags.lamp && !lamps.hand.own) lamps.hand.restore(true, true, null);
  const stats = new Stats(renderer), resolution = new DynamicResolution(), timer = new Timer(), size = new Vector2();
  timer.connect(document);
  world.clock.held = flags.hold || flags.bench;
  if (flags.bench) resolution.enabled = false;

  const resize = () => {
    renderer.setPixelRatio(resolution.pixelRatio(innerWidth, innerHeight));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    world.sun.resize(camera);
  };
  addEventListener('resize', resize);
  resize();
  // A phone may take the graphics away while another app is in front. What grows here is kept, so starting again is all it needs.
  renderer.onDeviceLost = (info) => { console.warn('graphics lost', info); giveUp(); keepsake.write(); void renderer.setAnimationLoop(null); ui.lost(); };

  const post = new Post(renderer, world.scene, camera, world), ahead = new Vector3();
  /** What gives way a little instead of standing in the way: animals, and the leaf that floats on the lake. */
  const around = function* () { yield* world.wildlife.bodies(); yield* world.boat.bodies(); };
  player.body.soft = { [Symbol.iterator]: () => (world.garden.apart(player.body.position) ? world.skyRocks.bodies(player.body.position)[Symbol.iterator]() : around()) };
  player.body.afloat = { [Symbol.iterator]: () => (world.deep.inside || dreams.look === 'sea' ? world.deep.whale.balls() : [][Symbol.iterator]()) };
  const { dreams, boat, lilies } = world, dreaming = new Dreaming(world, player), boating = new Boating(player, boat);
  touching.boating = boating;
  /** Somebody who dreams still sits where they fell asleep, as far as anybody else in the canyon can tell. */
  const presence = (): Presence => (dreaming.presence ?? { ...player.body.position, eye: player.eyes.height, yaw: player.eyes.yaw, speed: player.speed, sitting: player.stillness.sitting, level: riding.active ? 'aloft' : boating.active ? 'land' : world.garden.below(player.body.position) ? 'below' : gliding.active || world.garden.aloft(player.body.position) ? 'aloft' : 'land', flies: riding.active || gliding.active, lamp: lantern.shows });
  // A postcard from a friend. They stand where it was taken, in the weather of that hour, and see what their friend has seen.
  const lent = new LentDay({ clock: world.clock, seasons, weather, wonders }), visiting = new Visiting(camera), screen = () => ({ width: innerWidth, height: innerHeight });
  /** Where they were before, and whether they stand now where their friend stood. */
  let before = { ...player.body.position, yaw: 0, pitch: 0, aloft: false }, beside = true;
  const unpack = (card: Postcard): void => {
    const { yaw, pitch } = player.look, { garden } = world, at = player.body.position;
    if (!visiting.active) before = { ...at, yaw, pitch, aloft: garden.aloft(at) };
    lent.lend(card);
    world.wildlife.migrants.settle();
    const spot = footing(card, {
      free: (x, z) => world.wildlife.onFoot.free(x, z), nearest: (p, home, reach) => world.wildlife.onFoot.nearest(p, home, reach), ground: (x, z, from, aloft) => world.physics.groundHeight(x, z, from, aloft),
      open: (at, level) => (level === 'below' ? garden.below(at) : garden.within(at) || (garden.aloft(at) && (world.onRock(at) ? gliding.own : !rim.holds(at) || rim.state === 'there'))),
    });
    beside = spot?.there ?? false;
    const down = beside ? card.pitch : Math.max(-0.35, Math.min(0.35, card.pitch));
    if (spot) player.place(spot.x, spot.z, (card.yaw * 180) / Math.PI, (down * 180) / Math.PI, spot.aloft, spot.from);
    else player.home();
    visiting.show(card);
    visiting.update(0, camera.fov, screen());
    world.exposure = visiting.light;
  };
  if (sent && 'card' in sent) unpack(sent.card);
  world.update(camera, presence());
  const hideAgain = world.showAll();
  await post.compile();
  ui.progress(0.95);
  // Shadows, the pool mirror and the effects are only compiled when a frame is drawn. Safari stands still meanwhile, for seconds
  // on a first visit, so draw the first frames while the loading screen is still up.
  for (let i = 0; i < 3; i++) {
    if (i === 1) hideAgain();
    if (i > 0) world.update(camera, presence(), 1 / 60);
    await drawOnce(renderer, () => { world.reflect(); post.render(); });
  }
  ui.progress(1);

  const info = () => {
    renderer.getDrawingBufferSize(size);
    return { backend, quality: qualityName, width: size.x, height: size.y, scale: resolution.scale };
  };
  const bench = flags.bench
    ? createBench({
        stats, player, canvas, root, tag: flags.tag, info,
        countView: () => {
          world.sun.pause(true);
          renderer.info.reset();
          post.render();
          world.sun.pause(false);
          const { triangles, drawCalls } = renderer.info.render;
          return { triangles, drawCalls };
        },
      })
    : null;

  const samples: StatsSample[] = []; // for development tools only
  const { clock } = world, still = player.stillness, humming = new Humming();
  const photo = new PhotoMode({ camera, world, canvas, root, body: player.body });
  // The field journal: pictures from photo mode, each on a page of its own. What the player has found already has a title there.
  const journal = new Journal(new Store(flags.bench || flags.fresh)), fieldwork = new Fieldwork({ world, renderer, camera, photo, journal, body: player.body });
  const book = new Book(journal, (page) => (page.startsWith('at-') ? places.found.has(page.slice(3)) : page.startsWith('dream-') ? DREAMS.some((d) => page === `dream-${d}` && dreams.known.has(d)) : page.startsWith('rock-') ? skyRocks.all.some((s) => page === `rock-${s.name}` && skyRocks.known.has(s.name)) : page.startsWith('find-') ? finds.all.some((f) => page === `find-${f.name}` && finds.known.has(f.name)) : page === 'plays' ? conducting.heard > 0 : page === 'rain' || (isWonder(page) && wonders.seen.has(page)) || (isSight(page) && weather.seen.has(page))), new CarvingBook(carved.known, lamps), new ScorePage(conducting, keyOf), new LeafPage({ own: () => player.gliding.own, sprout: () => leafSeed.state, pages: () => (guide.active ? SAMPLE : book.filled) }), new Songbook(singing, keyOf));
  root.append(book.element);
  void journal.load();
  /** Seconds that the canyon has been there without trouble. */
  let settled = 0;
  /** Hours of the night that somebody has just slept through. */
  let slept = 0;
  /** How still they are. In a dream nobody sits. */
  const calm = () => (dreaming.active ? 0 : still.value);
  let sinceStats = 0, hurry = 0, rescues = 0, fov = camera.fov, exporting = false, solid = 80;
  /** menu: the welcome screen is open. photo: time stands still and the camera is free. book: the journal is open. gift: the link to a gift is on the screen. card: a postcard from a friend is. */
  let mode: 'menu' | 'play' | 'photo' | 'book' | 'gift' | 'card' = 'menu', entered = false;

  /** What begins only once somebody is there to see it. */
  let arrive = () => {};
  const enter = async () => {
    mode = 'play';
    entered = true;
    input.active = true;
    ui.hideWelcome();
    sound.start();
    sound.menu(false);
    arrive();
    if (hands.touch) fillScreen();
    await input.lock();
  };
  const openMenu = (returning: boolean) => {
    giving.cancel();
    mode = 'menu';
    input.active = false;
    ui.showWelcome(returning);
    sound.menu(true);
  };
  ui.onEnter = () => void enter();
  input.onLockChange = (locked) => { if (!locked && mode === 'play' && !guide.active) openMenu(true); };

  const playing = (run: () => void) => () => { if (mode === 'play') run(); };
  /** The same for what nobody can do in their sleep. */
  const waking = (run: () => void) => playing(() => { if (!dreaming.active) run(); });
  // Buttons for fingers, and what a finger points at.
  const controls = new TouchControls(input), through = new Vector3();
  root.prepend(controls.element);
  controls.onMenu = () => { if (mode === 'photo') leavePhoto(); else if (mode === 'play') openMenu(true); };
  /** The direction from the eyes through this point of the screen, from -1 to 1 across and up. */
  const along = (x: number, y: number): Vector3 => through.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize().clone();
  const pointAt = (at: { x: number; y: number }) => {
    const a = CONFIG.fingers.around / Math.tan((camera.fov * Math.PI) / 360), b = a / camera.aspect;
    touching.point(camera.position, [[0, 0], [0, a], [0, -a], [b, 0], [-b, 0]].map(([x, y]) => along(at.x + x, at.y + y)), (ahead) => world.physics.distance(camera.position, ahead, 80, player.body.collider) ?? 80);
  };
  input.onPoint = (at) => {
    if (mode === 'photo') return photo.resting ? undefined : photo.panel.fold();
    if (mode !== 'play') return;
    if (riding.active) return stepOff();
    if (dreaming.active) return dreaming.touch(camera.position, along(at.x, at.y));
    pointAt(at);
    const { reach } = touching;
    if (reach?.kind === 'soil' && reach.why) ui.note(`${REFUSALS[reach.why][0].toUpperCase()}${REFUSALS[reach.why].slice(1)}`, 3);
    touching.press();
  };
  input.on('stats', () => ui.toggleStats());
  // In deep water the same key takes one below the surface. In there it lets one rise, see player.ts.
  input.on('sit', playing(() => { if (dreaming.active) dreams.wake(); else if (boating.active) { if (boating.state === 'aboard') still.toggle(); } else if (!riding.active && !gliding.active && !player.diving.active && !player.slip()) still.toggle(); }));
  input.on('hold', waking(() => {
    clock.held = !clock.held;
    ui.note(clock.held ? `Holding this time: ${clock.name}` : 'Time moves on');
  }));
  input.on('rain', waking(() => {
    const on = weather.toggle();
    if (!guide.active) settings.change((v) => { v.weather = 'natural'; });
    ui.note(on ? 'Clouds are drawing in' : 'The rain moves on');
  }));
  const leavePhoto = () => (ui.postcard.isOpen ? ui.postcard.onClose() : photo.close());
  input.on('photo', () => {
    if (mode === 'photo') return leavePhoto();
    if (mode !== 'play') return;
    giving.cancel();
    mode = 'photo';
    ui.photo(true);
    if (!gliding.active) lantern.putDown();
    photo.open();
    fieldwork.open();
    document.exitPointerLock();
  });
  photo.onClose = () => {
    mode = 'play';
    ui.photo(false);
    fov = 0; // zoomed in photo mode, so set it again
    if (!guide.active) void input.lock();
  };
  photo.onSaved = (file) => ui.note(file ? `Saved ${file}` : 'The picture could not be saved. Try the smaller size', 4);

  photo.onKeep = () => void fieldwork.keep();
  // The picture as a postcard. Whoever is in the air or in the water could not be followed, so a friend stands on the ground below.
  photo.onSend = () => {
    if (photo.resting || photo.size) return;
    photo.resting = true;
    const feet = { ...player.body.position }, off = riding.active || gliding.active || boating.active || player.diving.active, card: Postcard = {
      ...photo.view, hour: clock.hour, season: seasons.now, sky: skyOf(weather), wonder: wonders.now, feet, level: off ? 'land' : world.garden.below(feet) ? 'below' : world.garden.aloft(feet) ? 'aloft' : 'land',
    };
    void photo.snap(CONFIG.postcard.picture, 0.88).then((shot) => { if (photo.active) ui.postcard.show(card, cardLink(card, location.href), shot?.picture ?? null); });
  };
  ui.postcard.onClose = () => { ui.postcard.hide(); photo.resting = false; };
  fieldwork.onKept = (kept, lasting) => {
    last = kept.page;
    ui.kept(pageOf(kept.page)!.title, kept.url);
    if (!lasting) ui.note('This browser has no room for it. It stays until you close the page', 6);
  };
  // The journal lies over the canyon, which goes on meanwhile. It can be read from the welcome screen too.
  let last: string | undefined;
  const read = () => { ui.clearKept(); book.open(world.night > 0.5, last, guide.active); last = undefined; };
  input.on('journal', () => {
    if (book.isOpen) return book.onClose();
    if (mode === 'photo') return void (photo.resting || fieldwork.keep());
    if (mode !== 'play') return;
    giving.cancel();
    mode = 'book';
    input.active = false;
    read();
    document.exitPointerLock();
  });
  ui.onJournal = () => { ui.covered(true); read(); };
  book.onClose = () => {
    book.close();
    if (mode !== 'book') return ui.covered(false);
    mode = 'play';
    input.active = true;
    (document.activeElement as HTMLElement | null)?.blur();
    if (!guide.active) void input.lock();
  };

  // A seed for a friend. The player hums a tune to a plant of their own, and gets a link.
  gifts.others = () => singing.song.stage !== 'quiet' || conducting.song.active;
  let awake = false;
  giving.onChange = (parcel) => {
    ui.gift.show(parcel);
    const { stage } = parcel;
    if (stage === 'asks') conducting.stop();
    // The singers of the canyon don't begin a song of their own meanwhile, and the music makes room.
    if (stage === 'asks' && !giving.busy) { awake = !singing.song.asleep; singing.song.asleep = true; ui.touched('give'); }
    sound.hush(giving.listens || gifts.singing);
    giving.busy = stage !== 'off';
    if (stage === 'ready' && mode === 'play') {
      mode = 'gift';
      input.active = false;
      document.exitPointerLock();
    } else if (stage !== 'ready' && mode === 'gift') {
      mode = 'play';
      input.active = true;
      (document.activeElement as HTMLElement | null)?.blur();
      if (!guide.active) void input.lock();
    }
    if (stage === 'off' && awake) { awake = false; singing.song.asleep = false; }
  };
  giving.onKeep = () => keepsake.write();
  singing.lent = (up) => giving.follow(up);
  giving.onSay = (text, seconds) => { if (!guide.active) ui.note(text, seconds); };
  ui.gift.onEnough = () => input.act('give');
  ui.gift.onAgain = () => giving.again();
  ui.gift.onRepeat = () => giving.repeat();
  ui.gift.onClose = () => giving.cancel();
  addEventListener('keydown', (e) => { if (mode === 'gift' && e.code === 'Escape' && !guide.active) giving.cancel(); });
  input.on('give', () => { if ((mode === 'play' && !dreaming.active && !riding.active && !player.diving.active && !gliding.active) || mode === 'gift') giving.press(camera.position, camera.getWorldDirection(ahead)); });

  /** Opens a link. Only once the gift is kept does it leave the address line, so that nothing is lost if the page is loaded again. */
  const receive = (): Arrival | null => {
    if (!link) return null;
    const arrival = gifts.receive(link);
    link = null;
    ui.arrival(ARRIVALS[arrival]);
    if (flags.fresh) return arrival;
    keepsake.write();
    if (arrival !== 'full' && arrival !== 'newer') history.replaceState(null, '', location.pathname + location.search);
    return arrival;
  };
  receive();
  // A postcard is on the screen. Behind it the canyon is as their friend has seen it, and it waits for them.
  const showCard = (card: Postcard): void => {
    mode = 'card';
    input.active = false;
    ui.hideWelcome();
    ui.visit.show(card);
    sound.menu(true);
  };
  /** Seconds until the canyon may speak again, so that they can read how to walk. */
  let unread = 0;
  /** It has been looked at, so it leaves the address line. */
  const putCardAway = () => { ui.arrival(''); if (!flags.fresh) history.replaceState(null, '', location.pathname + location.search); };
  ui.visit.onStep = () => {
    if (visiting.state !== 'shows') return;
    putCardAway();
    sound.start();
    sound.menu(false);
    if (hands.touch) fillScreen();
    void input.lock();
    lent.begin(settings.values.weather);
    ui.visit.open();
    const { x, y, z } = player.body.position;
    visiting.step({ x, y: y + CONFIG.player.eyeHeight, z }, settings.values.reducedMotion);
  };
  visiting.onFade = () => ui.blink();
  visiting.onArrive = () => {
    fov = 0; // the camera had the angle of the picture
    world.exposure = 1;
    mode = 'play';
    input.active = true;
    const first = !entered;
    entered = true;
    arrive();
    unread = beside && !first ? 0 : 7;
    if (!beside) ui.note('Your friend was where no path leads. This is the ground closest to it', 6);
    else if (first) ui.note(byHand('The left thumb walks, the right one looks around. The menu shows everything else', `${walkKeys()} to walk, the mouse to look around. Esc shows everything else`), 6);
  };
  ui.visit.onAway = () => {
    putCardAway();
    ui.blink();
    ui.visit.hide();
    visiting.leave();
    lent.giveBack(settings.values.weather);
    world.wildlife.migrants.settle();
    world.exposure = 1;
    fov = 0;
    player.place(before.x, before.z, (before.yaw * 180) / Math.PI, (before.pitch * 180) / Math.PI, before.aloft, before.y + 1.6);
    openMenu(entered);
  };
  /** Somebody opens one while they are here already. */
  const openLate = (card: OpenedCard): void => {
    if ('why' in card) { if (mode === 'play') ui.note(CARD_NEWS[card.why], 7); else ui.arrival(CARD_NEWS[card.why]); return; }
    giving.cancel();
    if (ui.postcard.isOpen) ui.postcard.onClose();
    if (mode === 'photo') photo.close();
    if (book.isOpen) book.onClose();
    dreaming.abort();
    riding.abort();
    boating.abort();
    still.rest();
    ui.blink();
    unpack(card.card);
    showCard(card.card);
    document.exitPointerLock();
  };
  // The link was opened in a tab where the forest is there already.
  addEventListener('hashchange', () => {
    link = openLink(location.href);
    const late = openCard(location.href);
    if (!link && !late) return;
    if (guide.active) guide.end(); // it gives the forest back first
    if (late) setTimeout(() => openLate(late), 300);
    if (link) setTimeout(() => {
      const arrival = receive();
      if (arrival && mode === 'play') ui.note(arrival === 'new' ? 'A seed from a friend has arrived where your visits begin' : ARRIVALS[arrival], 7);
    }, 1500);
  });
  keepsake.onAway = () => {
    if (guide.active) guide.end();
    giving.cancel();
    mode = 'menu';
    input.active = false;
    ui.elsewhere();
    sound.menu(true);
    document.exitPointerLock();
    if (handheld) release(); // both tabs share one memory
  };

  // A hum opens the flowers around, each with a note of its own. At night the trees join in. Someone who sings the song of the
  // forest is not interrupted: everybody listens then.
  let hums = 0;
  /** They hum just for themselves, and whatever takes over their note listens. */
  let voiced = false;
  humming.onBegin = () => {
    if (giving.listens) {
      sound.hum(true, singing.tone);
      guide.touched('hum');
      return giving.hum();
    }
    if (dreaming.active) {
      sound.hum(true, singing.tone);
      return dreaming.hum(camera.position, camera.getWorldDirection(ahead));
    }
    const at = { ...player.body.position }, H = CONFIG.hum, circle = CONFIG.world.stones, hushed = singing.begin() || conducting.hum(at);
    sound.hum(true, singing.tone);
    guide.touched('hum');
    if (!hushed && !guide.active && ++hums === 2) ui.note('Look up or down while you hum, and your voice follows', 5);
    leafSeed.hum(world.wildlife.visitor);
    if (world.deep.inside) return world.deep.answers.hum({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, hushed);
    if (world.garden.below(at)) return cave.hum(at, hushed);
    if (firstDay.shown > 0.5 && Math.hypot(firstDay.at.x - at.x, firstDay.at.z - at.z) < 12) { firstDay.greet(); sound.spark('greets', firstDay.at); }
    firstDay.learn('hum');
    humField.begin(at.x, at.z);
    if (!hushed && Math.hypot(at.x - circle.x, at.z - circle.z) < circle.radius + 5) stones.round.hum(CONFIG.cave.song.old);
    if (!hushed) world.flowersNear(at, H.reach * 0.85).slice(0, 7).forEach((f, i) => sound.flower(f, 0.35 + humField.delay(at, f) + i * 0.09, i));
    if (world.night > 0.5) {
      world.waves.begin(at, undefined, 0.85);
      lightRings.begin(at, world.colourAt(at, 0.1), CONFIG.rings.hum.reach, CONFIG.rings.hum.strength);
    }
    world.wildlife.listen(hushed);
    finds.hear(world.wildlife.visitor);
    skyRocks.hear(world.wildlife.visitor);
    yearTree.hear(world.wildlife.visitor);
    carved.hear(world.wildlife.visitor);
    rim.hear(at);
    lamps.hear(world.wildlife.visitor);
    voiced = !hushed;
    if (!hushed) callLeaf(at);
    // Mist draws back from a voice.
    weather.part();
  };
  humming.onEnd = () => { voiced = false; sound.hum(false); };
  // The guide has words of its own for it.
  singing.onSay = (text, seconds) => aside(text, seconds);
  singing.busy = () => shownAround() && !guide.active;
  singing.onKeep = () => keepsake.write();
  // In the water, stillness comes by itself when nobody moves.
  // The light of the first day says itself how long to stay.
  still.onChange = (sitting) => ui.still(sitting, player.diving.active || firstDay.wish === 'sit' ? null : boating.active ? 'Be still. The leaf finds its own way' : undefined);
  const swimming = new Swimming(world, player, sound, () => ui.blink());
  swimming.onSay = (text, seconds) => { if (mode === 'play' && !guide.active) ui.note(text, seconds); };
  /** A plant of a garden has just answered a hand with its own note. */
  let sung = false;
  touching.onSound = (kind, at, size) => {
    if (!sung) sound.touch(kind, at, size);
    sung = false;
    if (kind === 'sky' || kind === 'year' || kind === 'bud' || kind === 'pipe') return guide.touched(kind); // each of them has words of its own, see below
    if (kind !== 'handlamp' || lamps.hand.own) ui.touched(kind); // too early is not learned
    guide.touched(kind);
    if (kind === 'sprout') keepsake.write();
  };
  // A plant that knows a tune hums it when it is touched, at any hour.
  touching.onOwn = (plant) => { sung = !giving.busy && conducting.sample(plant); if (!giving.busy && !gifts.others()) setTimeout(() => { if (planting.owns(plant) && !giving.busy) gifts.play(plant); }, 900); };
  touching.onAstray = (what) => gifts.await(what);
  touching.onSeed = (kind, what, why) => {
    const { trait } = touching;
    if (what === 'caught' && trait?.gift) { ui.note(`The seed of ${nameOf(kind)}, from a friend. Plant it in green ground, or throw it there`, 5); ui.arrival(''); }
    else if (what === 'caught') ui.note(`The seed of ${nameOf(kind)}. Plant it in green ground, or throw it there`, 4.5);
    else if (what === 'lies' && why) ui.note(why === 'water' ? 'The seed floats on the water' : `${REFUSALS[why][0].toUpperCase()}${REFUSALS[why].slice(1)}. You can pick the seed up again`, 4);
    else if (what === 'full') return ui.note('There is no more room in its moss', 4);
    else if (what === 'worn') { ui.touched('moss'); ui.note(young.worn.length === 1 ? 'It will flower on its back, and go wherever it goes' : 'One more flower for its back', 5); }
    else if (what === 'kept') return ui.note('It would only drift about down here. Keep it for ground under the sky', 4.5);
    else if (what === 'planted' && touching.rooting.at(-1)?.gift) ui.note(touching.rooting.at(-1)?.melody ? 'It will grow, and at night it hums the tune that your friend has given it' : 'It will grow, also while you are away', 6);
    else if (what === 'planted' && planting.count === 0) ui.note('It will grow, also while you are away', 4.5);
    const sown = what === 'planted' && touching.rooting.at(-1);
    if (sown) { conducting.planted(sown.kind, sown); firstDay.learn('seed'); }
    keepsake.write();
  };
  touching.onAnswer = (kind, at, share) => sound.answer(kind, at, share);
  touching.onShy = () => ui.note('It would rather keep its distance. Be still for a moment');
  input.on('touch', playing(() => (riding.active ? stepOff() : dreaming.active ? dreaming.touch(camera.position, camera.getWorldDirection(ahead)) : touching.press())));

  // The stones of the Windmoor and the crystals of the hidden cave know the same songs.
  stones.round.onTune = (tune) => {
    const { x, z } = player.body.position, first = !cave.song.tune;
    if (Math.hypot(x - CONFIG.world.stones.x, z - CONFIG.world.stones.z) > CONFIG.answers.stones.hears * 0.5) return;
    cave.song.tune = tune;
    keepsake.write();
    if (first && !places.found.has('cave')) ui.note('Such a song would echo beautifully behind falling water', 6);
    else if (first) ui.note('The crystals in the cave would like this song', 5);
  };
  let waited = false;
  cave.song.onWaiting = () => { if (!waited) ui.note('The crystals answer. They seem to wait for a song', 5); waited = true; };
  cave.onAwake = () => {
    sound.swell();
    // The song climbs up through the roots, into the great tree above.
    const { heroTree } = CONFIG.world, tree = world.trees.find((t) => t.species === 'hero' || Math.hypot(t.x - heroTree.x, t.z - heroTree.z) < 1);
    if (tree) world.wakeTree(tree);
    if (mode === 'play') ui.note('The cave remembers the song of the stones', 5);
  };

  // The great sky ray. It never asks for anything, so the notes only say what it does.
  let offered = 0, asked = -1e9, up = 0;
  const touchKey = () => { const [key] = settings.values.keys.touch; return byHand('Tap', key ? `Press ${keyName(key)} or click` : 'Click'); };
  const stepOff = () => {
    if (riding.state !== 'air') return;
    // A double click is one wish, not two.
    const since = performance.now() - asked;
    if (since < CONFIG.touch.rest * 1000) return;
    if (since < 4000) return riding.leave();
    asked = performance.now();
    ui.note(`${touchKey()} once more to get off here`, 4);
  };
  touching.offers = (eye, look) => !gliding.active && riding.offers(eye, look);
  touching.onRide = () => { if (riding.board()) great.call('touch', 3); };
  riding.onFade = () => ui.blink();
  riding.onState = (state) => {
    if (state === 'air') ui.note('Look around as you like. It will bring you back here', 6);
    if (state === 'ground') { asked = -1e9; offered = 9; }
  };
  great.onMood = (mood) => {
    const here = mode === 'play' && !riding.active && world.wildlife.visitor.level === 'aloft';
    if (here && mood === 'come') ui.note('The great sky ray is coming to the edge', 5);
    if (here && mood === 'wait' && !great.ridden) ui.note('It waits for you at the edge', 5);
  };
  great.onHeard = () => { if (mode === 'play') { offered = 1; ui.note('A great sky ray has noticed you, out over the canyon', 5); } };
  // The parasol leaf. One grows on top of the great fan tree, and whoever has taken it keeps it.
  const NOTHING_YET = {
    lost: 'You have nothing that could carry you. At the very top of the great fan tree, something large is still rolled up',
    known: 'You have nothing that could carry you. The leaf that is missing at the top of the great fan tree lies out on the heath, and shines at night',
    along: 'The small leaf pulls with all its might, but you are too heavy for it. It wants to go to the top of the great fan tree',
    sown: 'Your leaf has only just been planted, up in the great fan tree. It waits for somebody to hum',
    woken: 'Your leaf is still rolled up. It needs one night', open: 'Your leaf has opened, at the top of the great fan tree. It waits for you there',
  };
  /** The keys that they walk with, as they have set them. */
  const walkKeys = () => (['forward', 'left', 'back', 'right'] as const).map((a) => keyOf(a) ?? '').filter(Boolean).join(' ');
  const leafKey = () => byHand('The leaf button', keyOf('glide') ?? 'A key of your choice in the settings');
  const sail = () => {
    if (gliding.active) return gliding.turnDown();
    if (!gliding.own) return void (guide.active || ui.note(NOTHING_YET[leafSeed.stage === 'lost' && leafSeed.state.seen ? 'known' : leafSeed.stage], 6));
    if (riding.active || player.diving.active || giving.busy || (boating.active && boating.state !== 'aboard')) return;
    if (cave.inside || world.deep.inside || (world.physics.distance(camera.position, { x: 0, y: 1, z: 0 }, 2.4, player.body.collider) ?? 9) < 2.4) return ui.note('There is no room for the leaf here', 3);
    boating.abort();
    gliding.launch(player.eyes.yaw);
  };
  input.on('glide', waking(sail));
  touching.onParasol = (index) => {
    if (gliding.own) return sail();
    gliding.own = true;
    world.crown.take(index);
    sound.leaf('taken', camera.position);
    lightRings.begin(player.body.position, world.colourAt(player.body.position, 0.2), 2.4, 0.5);
    guide.touched('parasol');
    keepsake.write();
    if (!guide.active) ui.note(`It is yours now, and light as air. ${leafKey()} opens it`, 7);
  };
  // Until then it has to be grown. Its seed lies out on the heath, and the leaves at the top wait for it.
  const say = (text: string, seconds = 6) => { if (mode === 'play' && !guide.active) ui.note(text, seconds); };
  /** From far away a sound comes from that direction, close enough to be heard. */
  const toward = (at: { x: number; y: number; z: number }, near = 9) => { const { x, y, z } = camera.position, d = Math.hypot(at.x - x, at.y - y, at.z - z), k = Math.min(1, near / (d || 1)); return { x: x + (at.x - x) * k, y: y + (at.y - y) * k, z: z + (at.z - z) * k }; };
  const gleam = (at: { x: number; y: number; z: number }, reach: number, strength: number) => lightRings.begin(at, new Color(CONFIG.ownLeaf.light.colour), reach, strength * (0.4 + 0.6 * world.dark));
  leafSeed.onEmpty = () => show('Three leaves are rolled up here, as tight as buds. A fourth stalk is bare. The wind has taken its leaf', 7);
  leafSeed.onShine = (at, times) => {
    sound.leaf('star', toward(at, 14));
    if (times % 2) world.wildlife.treetop.sailkins.scout(at);
    say(times === 1 ? 'The wind blows from here out over the heath. Something small is shining there' : 'There it is again, out on the heath: a small light', 6);
  };
  leafSeed.onAnswer = (at, near) => {
    sound.leaf('star', toward(at));
    if (leafSeed.stage === 'lost') teach('answers', near > 0.7 ? 'Something answers you, quite close' : 'Something small answers you, out on the heath', 5, 0.6);
  };
  leafSeed.onShy = (at, times) => {
    sound.leaf('shy', at);
    say(times === 1 ? 'Whoever runs only brings wind along, and it is off again' : 'It flies up again. Come slowly, or hum, and let it come to you', 5);
  };
  leafSeed.onTake = (at, called) => {
    sound.leaf('found', at);
    gleam(player.body.position, 2.6, 0.6);
    guide.touched('leafseed');
    keepsake.write();
    say(`${called ? 'It has come to you: a' : 'A'} seed that hangs from a leaf of its own. It pulls ${leafSeed.state.seen ? 'back toward the great fan tree, where a stalk is bare' : 'upward, and toward the great fan tree'}`, 7);
  };
  leafSeed.onOver = (at) => { sound.leaf('star', at); say('It hangs quite still above the bare stalk. This is where it belongs', 5); };
  leafSeed.onSow = (at) => {
    sound.leaf('sown', at);
    gleam(at, 2.4, 0.7);
    guide.touched('graft');
    keepsake.write();
    say('It has rolled itself up, and holds on. What is so small grows best for those who hum to it', 7);
  };
  leafSeed.onWake = (at) => {
    sound.leaf('shoot', at);
    gleam(at, 3.2, 0.8);
    guide.touched('shoot');
    keepsake.write();
    say('It has heard you, and it grows. Give it one night. In the morning it will open', 7);
  };
  leafSeed.onOpen = (at, index) => {
    const near = Math.hypot(at.x - camera.position.x, at.y - camera.position.y, at.z - camera.position.z) < 12;
    if (near || index === world.crown.own) sound.leaf('unfolds', toward(at, 12));
    if (near) gleam(at, 2.6, 0.7);
    if (index !== world.crown.own) return;
    guide.touched('unfolds');
    keepsake.write();
    say(near ? 'Your leaf has opened, and now the others follow' : 'At the top of the great fan tree, your leaf has opened', 7);
  };
  touching.onLeafSeed = (what, at) => {
    if (what === 'leafseed') return leafSeed.take();
    if (what === 'graft') return void leafSeed.sow();
    sound.leaf('rustles', at);
    const { stage } = leafSeed;
    if (what === 'bare') say('A bare stalk. What belongs on it has gone with the wind', 4);
    else if (what === 'shoot') say(stage === 'sown' ? 'Small, and rolled up tight. It waits for a voice' : 'It is growing. One can feel it. It needs one night', 4);
    else if (gliding.own) say('It is still young. In a moment it will unroll', 3);
    else say(stage === 'sown' || stage === 'woken' ? 'Rolled up as tight as a bud. It waits for the small one' : 'Rolled up as tight as a bud. Nobody can open it, and it seems to wait for something', 5);
  };
  // The light of the first day. It shows one thing after the other, with as few words as it can.
  const sparkles = (at: { x: number; y: number; z: number }, reach: number) => lightRings.begin(at, new Color(CONFIG.firstDay.light.colour), reach, 0.3 + 0.4 * world.dark);
  const handKey = () => { const key = keyOf('touch'); return key ? `${key} or click` : 'Click'; }, walkKey = () => keyOf('forward') ?? 'Walk';
  /** What it waits for: the words for fingers, those for keys, and the key. They stay on the screen until it is done. */
  const WISHES: Record<Wish, () => [touch: string, words: string, key?: string]> = {
    sit: () => ['Sit down beside the light: tap Sit', 'Sit down beside the light', keyOf('sit') ?? 'A key of your choice in the settings'],
    rest: () => ['Stay seated for a while, and watch the light', 'Stay seated for a while, and watch the light'],
    rise: () => ['Whenever you like, tap Get up', 'Get up whenever you like', walkKey()],
    look: () => { const where = `The light is ${firstDay.side.behind ? 'behind you' : firstDay.side.left ? 'on your left' : 'on your right'}`; return [`${where}: turn with your right thumb`, where, 'Turn with the mouse']; },
    follow: () => [`Follow the light${firstDay.next === 'up' ? ', up into the great tree' : ''}: push your left thumb ahead`, `Follow the light${firstDay.next === 'up' ? ', up into the great tree' : ''}`, walkKey()],
    hum: () => ['Hum to the flowers: keep your thumb on Hum', 'Hum to the flowers', `Hold ${keyOf('hum') ?? 'the right mouse button'}`],
    touch: () => ['Tap the flower below the light', 'Touch the flower below the light', handKey()],
    catch: () => ['Seeds! Tap one of them to catch it', 'Seeds! Look at one of them, and catch it', handKey()],
    plant: () => ['Plant your seed: tap the green ground', 'Plant your seed: look at the green ground', handKey()],
  };
  const askFor = (wish: Wish | null) => { if (!wish) return ui.wish(); const [touch, words, key] = WISHES[wish](); ui.wish(byHand(touch, words), hands.touch ? '' : key, wish === 'look' ? (firstDay.side.left ? 'left' : 'right') : null); };
  /** One thing at a time. Everything else can be told later. */
  const shownAround = () => firstDay.kept.state === 'leads' && firstDay.doing !== 'away';
  /** The words of the light stay until they have been read. What others have to say on their own account waits that long. */
  let taken = 0;
  const show = (text: string, seconds = 6) => { say(text, seconds); if (mode === 'play') taken = performance.now() + seconds * 1000; };
  const aside = (text: string, seconds: number): void => {
    const wait = taken - performance.now();
    if (wait > 0) setTimeout(() => aside(text, seconds), wait + 300); else say(text, seconds);
  };
  firstDay.onRise = (at) => sound.spark('comes', toward(at));
  firstDay.onMeet = () => show('A small light has come to meet you. It wants to show you something', 5);
  firstDay.onRest = (_, at) => sound.spark('rests', at);
  firstDay.onLearnt = (lesson, at, here) => {
    keepsake.write();
    if (!here) return;
    sound.spark('glad', at);
    sparkles(at, 2.2);
    if (lesson === 'still') show('The longer you are still, the closer everything comes', 6);
    if (lesson === 'hum') show('They answer, each with a note of its own. Most of what lives here does', 6);
  };
  firstDay.onLead = (lesson, at) => { sound.spark('leads', at); if (lesson === 'up') show('Now it wants to go up into the great fan tree', 6); };
  firstDay.onBeckon = (at) => sound.spark('calls', toward(at));
  firstDay.onWait = (at) => { sound.spark('leads', toward(at)); keepsake.write(); show('The small light flies ahead, to the top of the great fan tree. It has time', 6); };
  firstDay.onLeave = (at) => { sound.spark('leaves', at); sparkles(at, 3); };
  firstDay.onHome = (at) => {
    sound.spark('home', toward(at, 14));
    leafSeed.flare = 1;
    keepsake.write();
    show(`It has flown home, to what shines out there on the heath. From here on the canyon is yours. ${byHand('The menu', 'Esc')} shows everything that you can do`, 9);
  };
  touching.onSpark = (at) => { sound.spark('greets', at); sparkles(at, 1.4); };
  /** The journal colours the leaf: each chapter one field. Looked at every now and then, since pages fill in many ways. */
  let painted = -1, whole: Set<string> | null = null;
  const colourLeaf = (dt: number) => {
    if ((painted -= dt) > 0) return;
    painted = 1.5;
    const pages = guide.active ? SAMPLE : book.filled;
    if (gliding.own || leafSeed.open || guide.active) paintLeaf(sharesOf(pages));
    if (guide.active) return;
    const now = new Set<string>(CHAPTERS.filter((c) => pages[c.name][0] >= pages[c.name][1]).map((c) => c.name)), fresh = whole && CHAPTERS.find((c) => now.has(c.name) && !whole!.has(c.name));
    whole = now;
    if (!fresh || !gliding.own) return;
    sound.leaf('painted', camera.position);
    say(now.size === CHAPTERS.length ? 'Your journal is full. All patterns on your leaf are whole, and its notch has turned to gold' : `Nothing is missing in “${fresh.title}” any more. Its pattern on your leaf is whole`, 7);
  };
  gliding.onState = (state, fell) => {
    const at = { ...player.body.position };
    guide.touched(`glide-${state}`);
    if (state === 'off' || fell) {
      sound.leaf('opens', camera.position);
      lightRings.begin(at, world.colourAt(at, 0.2), 3, 0.5 * (0.35 + 0.65 * world.dark));
      if (fell) teach('fell', 'The leaf has opened by itself. Nobody falls here', 5, 0.5);
      else teach('glide', `It flies where you look. Hum, and your voice carries you up. ${leafKey()} brings you down`, 8, 0.8);
    } else if (state === 'ground') {
      sound.leaf('lands', at);
      if (world.water.depthAt(at) > 0.05) world.water.splash(at.x, at.z, 1.6);
      else lightRings.begin(at, world.colourAt(at, 0.6), 1.8, 0.4 * (0.35 + 0.65 * world.dark));
    }
  };
  let blown = -Infinity;
  gliding.onOut = (why) => {
    if (why === 'down') return ui.note('There are only clouds below you. Fly back to land, or to the island', 4);
    // Once in a while is enough for those who try it again and again.
    if (performance.now() - blown < 25000) return;
    blown = performance.now();
    ui.note('Further out the wind blows you back. Turn around', 5);
  };
  // The wandering leaf. It goes where they look, and its waves wake the ripple lilies in quiet corners of the lake.
  const aheadKey = () => { const [key] = settings.values.keys.forward; return byHand('Push the left thumb ahead to hurry it', key ? `Hold ${keyName(key)} to hurry it` : 'Walk ahead to hurry it'); };
  const callLeaf = (at: { x: number; y: number; z: number }) => {
    lilies.hum(at);
    if (boating.active) {
      world.stirLeaf();
      // Whoever hums above one of the wells is heard far below.
      if (!boating.deep(boat.at(0))) return;
      world.deep.answers.hum({ x: boat.x, y: CONFIG.world.fen.water - 3, z: boat.z }, false);
      sound.boat('deep', { x: boat.x, y: CONFIG.world.fen.water - 9, z: boat.z });
      for (const [i, reach] of [5, 9, 13].entries()) setTimeout(() => lightRings.begin({ x: boat.x, y: CONFIG.world.fen.water, z: boat.z }, new Color(CONFIG.boat.look.light), reach, 0.4 * (0.35 + 0.65 * world.dark)), 1800 + i * 1500);
      return teach('boat-deep', 'Something answers, from far below', 5, 2);
    }
    if (at.y > CONFIG.world.fen.water + 5 || gliding.active || riding.active) return;
    const was = boat.state, said = boat.call(at);
    if (said === 'here') { sound.boat('here', { x: boat.x, y: at.y, z: boat.z }); world.stirLeaf(); }
    if (said !== 'comes' || was === 'comes') return;
    sound.boat('comes', { x: boat.x, y: at.y, z: boat.z });
    teach('boat-comes', 'Something sets out across the water. It has heard you', 6, 1);
  };
  touching.onBoat = (what, at, shore) => {
    if (what === 'boat') return void boating.board();
    if (what === 'ashore') return void boating.leave(shore);
    boating.abort();
    ui.blink();
    player.plunge(at.x, CONFIG.world.fen.water - 0.75, at.z, (player.look.yaw * 180) / Math.PI, Math.max(-60, (player.look.pitch * 180) / Math.PI));
    world.water.burst(at.x, CONFIG.world.fen.water, at.z, 0.8);
    sound.through({ ...at }, true);
  };
  boating.onFade = () => ui.blink();
  boating.onState = (state) => {
    const at = { x: boat.x, y: CONFIG.world.fen.water, z: boat.z };
    guide.touched(`boat-${state}`);
    if (state === 'on') { sound.boat('on', at); world.stirLeaf(); world.water.splash(boat.x, boat.z, 1.5); lightRings.begin(at, new Color(CONFIG.boat.look.light), 5, 0.4 * (0.35 + 0.65 * world.dark)); }
    if (state === 'off') { sound.boat('off', at); world.water.splash(boat.x, boat.z, 1.1); }
    if (state !== 'aboard') return;
    teach('boat', `It goes where you look. ${aheadKey()}, or hum`, 7, 0.4);
    teach('boat-still', 'Be still, and it finds its own way', 6, 26);
    if (lilies.asleep.length === lilies.groups.length) teach('boat-lilies', 'Its waves reach into every quiet corner of the lake', 6, 48);
  };
  boat.onShore = (hard) => { sound.boat('shore', { x: boat.x, y: CONFIG.world.fen.water, z: boat.z }, hard); world.water.splash(boat.at(1.4).x, boat.at(1.4).z, 0.5 + 0.6 * hard); };
  lilies.onOpen = (lily, step, group) => {
    const at = { x: lily.x, y: CONFIG.world.fen.water, z: lily.z };
    if (Math.hypot(lily.x - camera.position.x, lily.z - camera.position.z) > 45) return;
    sound.lily(at, step, group.index);
    world.water.splash(lily.x, lily.z, 0.9);
    lightRings.begin(at, new Color(CONFIG.boat.lilies.hues[group.index]), 1.8, 0.3 * (0.35 + 0.65 * world.dark));
  };
  const bloom = (group: { x: number; z: number; index: number }, again: boolean) => {
    const at = { x: group.x, y: CONFIG.world.fen.water, z: group.z }, own = new Color(CONFIG.boat.lilies.hues[group.index]);
    sound.lilies(at, lilies.whole && !again, again);
    for (const [i, reach] of [4, 9].entries()) setTimeout(() => lightRings.begin(at, own, reach, (again ? 0.3 : 0.55) * (0.35 + 0.65 * world.dark)), 700 + i * 600);
    if (world.night > 0.5) world.waves.begin(at, own, again ? 0.5 : 0.8);
  };
  lilies.onAgain = (group) => bloom(group, true);
  lilies.onFound = (group) => {
    bloom(group, false);
    guide.touched('lilies');
    if (guide.active) return;
    keepsake.write();
    if (mode !== 'play') return;
    last = 'ripplelily';
    if (lilies.whole) ui.note('Every ripple lily on the lake is awake. The leaf knows you now, and comes to you by itself wherever you walk along the water', 9);
    else if (lilies.known.length === 1) { ui.note('Ripple lilies. From now on they open every evening', 5); teach('petal', 'One petal on the blossom of the leaf has taken their colour', 6, 7); }
    else ui.note(lilies.asleep.length === 1 ? 'Only one petal of the blossom is still pale' : 'One more petal of the blossom has its colour', 5);
  };
  // The player's garden plays for those who hum beside it. Nobody else sings meanwhile, and the music makes room.
  let lullaby = false;
  conducting.onPlay = (on) => {
    if (on && !lullaby && !singing.song.asleep) lullaby = singing.song.asleep = true;
    if (!on && lullaby) lullaby = singing.song.asleep = false;
    sound.hush(on || singing.song.stage !== 'quiet' || giving.listens || gifts.singing);
  };
  const PLAYS = {
    waits: 'Your plants stand close together here, as if they were waiting for a voice', voices: 'Each of your plants has a voice of its own',
    kept: 'No other garden plays this piece. Your journal has written it down', fits: 'Your garden has one more voice',
  };
  conducting.onSay = (what, after) => teach(`garden-${what}`, PLAYS[what], what === 'kept' ? 7 : 5.5, after);
  conducting.onHeard = (first) => {
    guide.touched('garden');
    if (guide.active) return;
    keepsake.write();
    if (first) last = 'score';
  };
  // Rare days and nights. Nothing announces them. The first time, a line says what is going on once it has begun.
  const RARE: Record<Wonder, string> = { eclipse: 'The planet hides the sun. For the forest it is night', stars: 'Stars are falling. Look up', bloom: 'Tonight every flower opens' };
  wonders.onBegin = (kind) => { if (kind === 'eclipse') sound.eclipse(false); };
  wonders.onEnd = (kind) => { if (kind === 'eclipse') sound.eclipse(true); };
  /** The same for the weather, which comes much more often. */
  const SKY: Record<Sight, string> = { mist: 'Mist fills the canyon. Hum, and it draws back from you', wind: 'A warm wind brings seeds from all over the canyon', storm: 'Far away there is a storm. Here it stays dry', rainbow: 'The rain has left a rainbow behind' };
  /** And for the seasons. Each of them is announced as it comes, for that is rare enough. */
  const YEAR: Record<Season, string> = { green: 'The time of deep green has come', seeds: 'The time of seeds has come. After dark, look into the grass', frost: 'The time of frost has come. Its mornings are white', buds: 'The time of buds has come. The whole canyon is in blossom' };
  let turning: Season | null = null;
  seasons.onTurn = (now) => { turning = now; };
  weather.onBegin = (what) => { if (what === 'rainbow' && world.night < 0.5 && !cave.inside && !world.deep.inside) sound.rainbow(); };
  // Its thunder takes a while to get here. Now and then the forest answers it with light.
  world.farStorm.onThunder = (from) => { sound.thunder(from, from.strength); world.wildlife.rumble(from); };
  world.farStorm.onAnswer = (from) => {
    const { x, z } = player.body.position, far = CONFIG.weather.storm.from;
    if (world.night > 0.5) world.waves.begin({ x: x + from.x * far, z: z + from.z * far }, undefined, 0.7);
  };
  /** Not while a menu is open or a picture is taken, and not to someone in the cave or in the deep, who can't see any of it. */
  const tell = () => {
    if (shownAround() || guide.active || mode !== 'play' || cave.inside || world.deep.inside) return;
    if (wonders.now && !wonders.seen.has(wonders.now)) { ui.note(RARE[wonders.now], 5); wonders.seen.add(wonders.now); }
    else if (turning ?? !seasons.seen.has(seasons.now)) {
      // Everybody begins in the deep green, and has no need to hear about it.
      if (turning || seasons.now !== 'green') ui.note(YEAR[seasons.now], 5);
      seasons.seen.add(seasons.now);
      turning = null;
    } else if (weather.now && !weather.seen.has(weather.now)) { ui.note(SKY[weather.now], 5); weather.seen.add(weather.now); }
    else return;
    keepsake.write();
  };
  world.falling.onFall = (from, to, seconds, great) => {
    const { x, y, z } = camera.position, at = (d: Vector3) => ({ x: x + d.x * 30, y: y + d.y * 30, z: z + d.z * 30 }); // far enough to stay up there, whoever walks below
    sound.star(at(from), at(to), seconds, great);
    if (great && world.night > 0.5) world.waves.begin(CONFIG.world.heroTree, undefined, 1);
  };
  /** At night, the canyon lights up below those who fly over it. */
  const below = { rings: 0, waves: 0 };
  const wakeBelow = (dt: number) => {
    const W = CONFIG.ride.wake;
    if (riding.state !== 'air' || world.night < 0.3) return;
    const { x, z } = great.ahead(W.ahead), at = { x, y: Math.max(world.land.height(x, z), world.water.levelAt(x, z, 0)), z };
    if ((below.rings += great.speed * dt) > W.every) { below.rings = 0; lightRings.begin(at, world.colourAt(at, (great.flown * 0.0137) % 1), W.reach, W.strength * world.night); }
    if ((below.waves += great.speed * dt) > W.waves) { below.waves = 0; world.waves.begin(at, undefined, 0.8); }
  };
  /** Once per visit, someone who looks around in the garden hears about the ray. */
  const mention = (dt: number) => {
    if (offered || mode !== 'play' || great.mood !== 'circle' || !world.garden.within(player.body.position)) return;
    if ((up += dt) < 9) return;
    offered = 1;
    ui.note('A great sky ray circles out there. Sit down and be still, or hum to it', 7);
  };

  // Friendship with the young grazer, and what it knows about the canyon.
  young.onNews = (what) => {
    // Not in the middle of a song. It can say so another time.
    if (what === 'curious' && (singing.song.stage !== 'quiet' || shownAround())) return false;
    if (what === 'curious' && young.trust < 0.3 && mode === 'play' && !guide.active) ui.note('The young grazer is curious. Stay still, and hum to it', 5);
    if (what === 'friend') { ui.note('The young grazer trusts you. It will walk with you, and come when you hum', 7); keepsake.write(); }
    if (what === 'lead') { if (guide.active) { if (mode === 'play') ui.note('It wants to show you something', 4.5); } else aside('It wants to show you something', 4.5); }
  };
  // What only the young grazer knows. It says so with a title, and the first time also what to do there.
  finds.onFound = (find) => {
    if (mode === 'play') ui.note(find.title, 5);
    if (finds.known.size === 1 && !guide.active) setTimeout(() => { if (mode === 'play') ui.note('It is yours now. It wakes when you hum beside it, or lay a hand on it', 6); }, 7000);
    keepsake.write();
  };
  // Pictures of somebody who lived here before. The first one says so, the others only have a title.
  carved.onShow = (stone) => { if (Math.hypot(stone.x - player.body.position.x, stone.z - player.body.position.z) < 30) sound.carving(stone, false); };
  carved.onSeen = (stone) => {
    sound.carving(stone, true);
    if (stone.name === 'farewell') rim.feast();
    keepsake.write();
    if (mode !== 'play' || guide.active) return;
    last = `stone-${stone.name}`;
    ui.note(CARVING_TITLES[stone.name], 5);
    const later = (text: string) => setTimeout(() => { if (mode === 'play' && !guide.active) ui.note(text, 7); }, 6500);
    if (carved.whole) later('That was their whole story. A light burns up here for each of its pictures');
    else if (carved.left === 0 && rim.state === 'asleep') later('High above the place where your visits begin, something has begun to stir');
    else if (carved.known.size === 1) later('Somebody lived here before you. The stone keeps this for the right moment');
  };
  // The way up to the ledge on the canyon wall. Nobody has to look for a door: its stones hover up there all the time.
  rim.onComes = () => {
    sound.way('comes', rim.steps[0]);
    keepsake.write();
    if (mode === 'play' && !guide.active) ui.note('The stones in the sky are coming down', 5);
  };
  rim.onLands = (step, i) => { sound.way('lands', step, i); lightRings.begin(step, world.colourAt(step, 0.2), 1.6, 0.4); };
  rim.onStep = (step, i) => sound.way('step', step, i);
  rim.onLamp = (lamp, i) => { sound.way('lamp', lamp, i); lightRings.begin({ ...lamp, y: CONFIG.rim.level + 0.1 }, new Color(CONFIG.rim.lamps.colour), 3.2, 0.5); };
  rim.onLift = (y) => player.body.stand(y);
  // Lamp flowers. The old ones in the canyon wait for a voice, and the one to carry leans beside the last stone.
  const lampKey = () => byHand('The lamp button', keyOf('lamp') ?? 'A key of your choice in the settings'), learned = new Set<string>();
  /** Says something once per visit. */
  const teach = (what: string, text: string, seconds = 6, after = 0, anyway = false) => {
    if (learned.has(what) || guide.active || (shownAround() && !anyway)) return;
    learned.add(what);
    setTimeout(() => { if (mode === 'play' && !guide.active) ui.note(text, seconds, anyway); }, after * 1000);
  };
  const warm = (at: { x: number; y: number; z: number }, colour: Color, reach: number, strength: number) => lightRings.begin(at, colour, reach, strength * (0.35 + 0.65 * world.dark));
  lamps.onWake = (lamp) => {
    const own = lamp.goal.getHex() !== new Color(CONFIG.lamps.colour).getHex();
    sound.lamp(own ? 'lights' : 'wakes', lamp.heart);
    warm({ ...lamp.heart, y: lamp.y + 0.1 }, lamp.goal, 7, 0.55);
    keepsake.write();
    if (lamps.whole) { if (mode === 'play' && !guide.active) ui.note('Every lamp flower in the canyon is awake again', 6); }
    else if (lamps.burning === 1) teach('woken', own ? 'It has opened in your colour, and will glow every night from now on' : 'It had been asleep for a long time. Your voice has woken it, and it will glow every night from now on', 7);
    else if (rim.state === 'there') teach('seen', 'From the ledge on the canyon wall you could see at night which lamp flowers are awake', 7, 1);
  };
  lamps.onAnswer = (lamp) => sound.lamp('answers', lamp.heart);
  lamps.onRun = (lamp, i) => { sound.lamp('runs', lamp.heart, i); warm({ ...lamp.heart, y: lamp.y + 0.1 }, lamp.goal, 9, 0.6); };
  touching.onLamp = (what, at) => {
    const { hand } = lamps;
    if (what === 'trades' || what === 'dips' || what === 'taken') { sound.lamp(what, at); keepsake.write(); }
    if (what === 'cold' || what === 'early') sound.lamp('cold', at);
    if (what === 'lights') ui.touched('lamp-dark');
    if (what === 'trades') ui.touched('lamp-lit');
    guide.touched(`lamp-${what}`);
    if (what === 'cold') teach('cold', 'A flower with its petals closed. It has been asleep for a long time. Perhaps it waits for a voice', 5);
    if (what === 'early' && mode === 'play') ui.note('It is still asleep. Perhaps somebody has to know their whole story first', 5);
    if (what === 'trades') teach('trades', 'Each of you has the colour of the other now', 4.5);
    if (what === 'dips') teach('dips', 'Your lamp flower takes its colour', 4.5);
    if (what !== 'taken' || guide.active) return;
    warm(hand.heart, hand.colour, 5, 0.6);
    if (mode === 'play') ui.note(`It is yours now. ${lampKey()} puts it away, or takes it out again`, 7);
    teach('own', 'Touch something that glows in the dark, and your lamp flower takes its colour', 7, 9);
    teach('others', 'More lamp flowers still stand in the canyon. They have been asleep for a long time', 7, 20);
  };
  input.on('lamp', waking(() => lantern.toggle()));
  lantern.onSwitch = (out) => { sound.lamp(out ? 'out' : 'away', camera.position); guide.touched('lamp'); keepsake.write(); };
  lantern.onNone = () => { if (!guide.active) ui.note(carved.whole ? 'A lamp flower still leans beside the last stone, up on the ledge' : 'You have no light of your own yet', 4); };
  /** Someone who knows the whole story, but has not taken the flower: once per visit, a line says that there is one. */
  let beckons = 0;
  const beckon = (dt: number) => {
    if (beckons < 0 || lamps.hand.own || !carved.whole || mode !== 'play' || guide.active || (beckons += dt) < 15) return;
    beckons = -1;
    ui.note(rim.holds(player.body.position) ? 'A lamp flower leans beside the stone, and has begun to glow' : 'Up on the ledge, beside the last stone, something has begun to glow', 7);
  };
  // The floating rocks that no way leads to. Each of them keeps something, and says so with a title.
  skyRocks.onFound = (secret) => {
    sound.skyRock(secret);
    if (guide.active) return;
    keepsake.write();
    if (mode !== 'play') return;
    last = `rock-${secret.name}`;
    ui.note(secret.title, 5);
    if (skyRocks.whole) teach('rocks', 'Now you know what all eight floating rocks keep. At night, a light goes from one to the next', 8, 6.5);
    else if (skyRocks.known.size === 1) teach('rock', 'Each of the eight floating rocks keeps something of its own. At night, a pale light stands on those that you don\'t know yet', 8, 6.5);
    else if (secret.name === 'lily') teach('lily', 'They grow nowhere else. A seed from up here would feel at home in green ground below', 7, 6.5);
  };
  skyRocks.onAnswer = (secret, why) => {
    const { name } = secret, own = new Color(CONFIG.skyRocks.own[name]);
    sound.skyRock(secret, why);
    if (name !== 'pool' && why !== 'sit' && why !== 'rain') lightRings.begin({ x: secret.x, y: secret.y + 0.1, z: secret.z }, own, name === 'lily' ? 6 : 4, 0.45 * (0.35 + 0.65 * world.dark));
    if (name === 'nest') world.wildlife.treetop.nestlings.hear(world.wildlife.visitor);
    // Whoever stirs the stars down there moves one up there as well.
    if (name === 'pool' && world.night > 0.5) setTimeout(() => world.falling.begin(player.eyes.yaw), 2600);
    if (name === 'seat' && why === 'sit') teach('sea', 'The clouds are rising', 4.5, 1);
    if (name === 'vent' && why !== 'rain' && gliding.own) teach('vent', 'Its breath is strong enough to carry you', 5, 0.4);
  };
  skyRocks.onCarry = () => { if (gliding.own && !gliding.active && !riding.active && (mode === 'play')) gliding.launch(player.eyes.yaw); };
  // The hollow rocks at the edge of the Windmoor. Each keeps its note, and once all are awake, the wind plays the whole edge.
  const { pipes } = world, { cloudwings } = world.wildlife, noteHue = (i: number) => new Color(CONFIG.pipes.colours[Math.max(0, pipes.notes[i])]);
  pipes.onNote = (i, begins, why) => {
    const { x, y, z } = pipes.spots[i];
    sound.pipe(i, begins, why);
    ui.touched(begins ? 'pipe' : 'pipe-awake');
    warm({ x, y: y + 0.1, z }, noteHue(i), begins ? 9 : 4.5, begins ? 0.8 : 0.4);
    if (guide.active) return;
    if (begins) keepsake.write();
    if (!begins || mode !== 'play') return;
    const left = pipes.spots.length - pipes.known;
    if (pipes.known === 1) teach('pipe', byHand('The wind sings in it now. Tap it again for another note, or hum beside it and look up or down', `The wind sings in it now. Touch it again for another note, or hum beside it and look up or down`), 9, 1.2);
    else if (pipes.known === 2) teach('pipes', 'Seven of these rocks stand along the edge, and each of them waits for a note', 7, 1.2);
    else if (left > 0 && left < 3) ui.note(left === 1 ? 'Only one of the seven still sleeps' : 'Two of the seven still sleep', 5);
    else if (!left) ui.note('All seven are awake. Stay a moment, and listen', 7);
  };
  pipes.onPlay = () => { sound.hush(true); sound.edgePlays(CONFIG.pipes.song.seconds); };
  pipes.onWave = (i) => {
    const { mouth } = pipes.spots[i], { out, reach, strength } = CONFIG.pipes.song.ring;
    sound.pipe(i, false, 'wave');
    warm({ x: mouth.x, y: mouth.y - 0.8, z: mouth.z }, noteHue(i), 7, 0.45);
    lightRings.begin({ x: mouth.x + out, y: CONFIG.world.vale.clouds + 6, z: mouth.z }, noteHue(i), reach, strength);
  };
  const musicReturns = () => sound.hush(singing.song.stage !== 'quiet' || giving.listens || gifts.singing);
  pipes.onStop = () => { musicReturns(); sound.edgeStops(); };
  pipes.onEnd = (first) => {
    musicReturns();
    cloudwings.invite();
    if (guide.active) return;
    keepsake.write();
    if (first && mode === 'play') ui.note('They will go on singing, whenever the wind blows. Somebody out there has heard it', 8);
  };
  cloudwings.onLand = () => { if (mode === 'play' && !guide.active) teach('cloudwing', 'Something white has come down to the edge. Stay calm, and it stays as well', 7, 0.6); };
  touching.onSky = ({ name, x, y, z }) => {
    ui.touched(`sky-${name}`);
    guide.touched(`sky-${name}`);
    if (name !== 'seat') return;
    // They sit down on the moss, with its back behind them.
    ui.blink();
    player.place(x, z + 0.12, CONFIG.skyRocks.sea.yaw, CONFIG.skyRocks.sea.pitch, true, y + 1.5);
    still.set(true);
  };
  // The small tree on the hill by the bridge has another face in each season. Whoever has seen all of them may turn the year.
  const FACES: Record<Season, string> = { green: 'It is full of drops of light', seeds: 'Its pods open, one after the other', frost: 'It is hung with ice', buds: 'It is in blossom, down to the last twig' };
  yearTree.onFound = (season) => {
    if (guide.active) return;
    keepsake.write();
    if (mode !== 'play') return;
    ui.note(FACES[season], 5);
    if (yearTree.whole) teach('year-whole', 'You have seen all four of its faces. Lay a hand on it once more while it is awake, and the year turns', 9, 6.5);
    else if (yearTree.known.size === 1) teach('year', 'This little tree carries something else in each season', 6, 6.5);
  };
  yearTree.onAnswer = (season, why) => {
    const { x, y, z } = yearTree, own = new Color({ green: '#8dffd0', seeds: '#ffb45e', frost: '#cfeeff', buds: '#f07fb4' }[season]);
    sound.yearTree(yearTree, season, why);
    lightRings.begin({ x, y: y + 0.1, z }, own, 5, 0.42 * (0.35 + 0.65 * world.dark));
    if (world.night > 0.5 && why !== 'company') world.waves.begin({ x, z }, own, 0.6);
  };
  yearTree.onNote = (season, i, at, loud) => {
    sound.yearNote(season, i, at, loud);
    if (loud < 1) return;
    if (season === 'green') lightRings.begin({ x: at.x, y: world.land.height(at.x, at.z) + 0.05, z: at.z }, new Color('#8dffd0'), 1.3, 0.22 * (0.35 + 0.65 * world.dark));
    // Every other pod lets a seed go that can be caught.
    if (season === 'seeds') world.sow(at, i % 2 === 0);
  };
  // The great bud. Nobody says what it is: whoever is there on its last night will see.
  const within = (metres: number) => world.wildlife.visitor.level === 'land' && Math.hypot(cradle.at.x - player.body.position.x, cradle.at.z - player.body.position.z) < metres;
  const glow = (reach: number, strength: number) => lightRings.begin({ x: cradle.at.x, y: cradle.at.y + 0.1, z: cradle.at.z }, new Color(cradle.colour), reach, strength * (0.35 + 0.65 * world.dark));
  cradle.onStage = (stage) => { if (!guide.active) { grew = STAGES[stage]; keepsake.write(); } };
  cradle.onSprout = () => { sound.bud(cradle.at, 'sprouts'); if (!guide.active) keepsake.write(); };
  cradle.onSeen = () => {
    if (guide.active) return;
    keepsake.write();
    if (mode === 'play') ui.note('A great bud. It is warm, and something in it moves', 6);
  };
  cradle.onBeat = () => { if (within(26)) sound.bud(cradle.at, 'beat', cradle.ripe); };
  cradle.onAnswer = (why) => { sound.bud(cradle.at, why); glow(3.4, 0.4); };
  cradle.onVigil = () => { if (mode === 'play' && !guide.active && within(60)) ui.note('They have all come to the great bud tonight, and lie around it', 7); };
  cradle.onOpen = () => {
    sound.bud(cradle.at, 'opens', CONFIG.bud.opens);
    for (const [i, reach] of [5, 11, 22].entries()) setTimeout(() => glow(reach, 0.55), i * 1600);
    world.waves.begin({ x: cradle.at.x, z: cradle.at.z }, new Color(cradle.colour), 0.9);
    if (guide.active) return;
    born = true;
    keepsake.write();
    if (mode === 'play' && within(45)) ui.note('The great bud opens', 5);
  };
  cradle.onFeet = () => {
    if (guide.active) return;
    keepsake.write();
    if (mode !== 'play' || !within(40)) return;
    born = false;
    ui.note('Its first steps. It stays close to the one that you know', 7);
  };
  yearTree.onTurn = () => {
    const { x, y, z } = yearTree, next = seasonAfter(seasons.now), own = new Color({ green: '#8dffd0', seeds: '#ffb45e', frost: '#cfeeff', buds: '#f07fb4' }[next]);
    if (seasons.only) seasons.only = next;
    else if (settings.values.season !== 'natural') settings.change((v) => { v.season = next; });
    else seasons.turn();
    sound.yearTurns(yearTree, next);
    for (const [i, reach] of [7, 16, 30].entries()) setTimeout(() => lightRings.begin({ x, y: y + 0.1, z }, own, reach, 0.6), i * 700);
    world.waves.begin({ x, z }, own, 1);
    keepsake.write();
  };
  // Whoever sits still beside the sleeping grazers at night falls asleep there. What they dream comes from their day.
  dreams.onDrowsy = () => { sound.slumber('drowsy'); teach('drowsy', 'It is warm beside them, and they breathe slowly. Your eyes grow heavy', 6); };
  let speaks = 0, lulled = false;
  const speakAgain = (after: number) => { clearTimeout(speaks); speaks = window.setTimeout(() => { if (!dreaming.active) ui.hush(false); }, after * 1000); };
  dreaming.onBegin = () => {
    conducting.stop();
    lantern.putDown();
    ui.reach(null);
    clearTimeout(speaks);
    ui.hush(true);
    sound.hush(true);
    // Nobody sings to somebody who sleeps.
    lulled = !singing.song.asleep;
    singing.song.asleep = true;
    sound.slumber('begin');
    if (guide.active) return;
    if (!learned.has('asleep')) setTimeout(() => { if (dreaming.active) ui.note('You drift where you look. Any step wakes you', 5, true); }, 4200);
    learned.add('asleep');
  };
  dreaming.onLeave = () => {
    if (lulled) singing.song.asleep = false;
    sound.hush(false);
    speakAgain(1);
  };
  dreaming.onEnd = (dream, soft, hours) => {
    slept = hours;
    // First they only look around. Everything else that might be said has time.
    speakAgain(dreams.lies || soft ? 12 : 2.5);
    sound.slumber('wake', soft);
    keepsake.write();
    if (dreams.lies) teach(`left-${dream}`, 'Something small lies beside you. It was not there last night', 7, 4, true);
    else if (dreams.known.has(dream) && soft) {
      // They know this dream already. A seed has come out of it, of whatever grows somewhere here.
      const at = dreaming.beside(presence());
      world.seeds.lay({ ...at, y: at.y + 0.07 }, world.anywhere[Math.floor(Math.random() * world.anywhere.length)], world.hueAt(at, 0.4), CONFIG.wildlife.bloomtail.gift.waits);
      teach('left-seed', 'A seed lies beside you. You must have dreamt of it', 6, 4, true);
    }
  };
  dreaming.onTouch = (kind, at) => {
    ui.touched(kind);
    guide.touched(kind);
    if (kind === 'planet') sound.planet(at, humming.active);
    else sound.touch(kind, at, 0);
  };
  dreams.onFound = (kept) => {
    sound.keepsake(kept.dream, kept);
    lightRings.begin({ x: kept.x, y: kept.y + 0.05, z: kept.z }, new Color(CONFIG.dreams.keepsakes.colours.glow), 3, 0.35 * (0.35 + 0.65 * world.dark));
    ui.touched('keepsake');
    if (guide.active) return;
    keepsake.write();
    if (mode !== 'play') return;
    last = `dream-${kept.dream}`;
    speakAgain(16);
    ui.note(KEEPSAKES[kept.dream], 5, true);
    if (dreams.whole) teach('dreams-whole', 'You have kept something from each of the three dreams. Now they come as they like', 7, 6.5, true);
    else teach('dreams', 'What you dream comes from your day. Do something you have never done here, and sleep among them again', 8, 6.5, true);
  };
  // What somebody has lived through by day comes back at night.
  const wasUnder = player.diving.onState, wasFlying = gliding.onState;
  player.diving.onState = (state) => { if (state === 'under' && !guide.active) dreams.live('sea'); wasUnder(state); };
  gliding.onState = (state, fell) => { if (state === 'ground' && !guide.active) dreams.live('small'); wasFlying(state, fell); };
  // Animals that come for one season only.
  const { migrants } = world.wildlife, MEETS: Record<string, string> = {
    whirlet: 'Whirlets dance over the pool. They only come while everything is in bud', thrum: 'A thrum hovers from flower to flower. It hums, and it likes to be answered',
    keeper: 'Slender heads rise out of the moss. Move slowly', frostwing: 'Something very large and very quiet flies above you',
  };
  migrants.onMeet = (who) => teach(`migrant-${who}`, MEETS[who], 5.5);
  migrants.keepers.onGive = (k) => {
    const at = { x: k.x + k.head.x, y: k.y + k.size, z: k.z + k.head.z };
    if (!touching.receive(world.anywhere[Math.floor(Math.random() * world.anywhere.length)], at)) { teach('keeper-full', 'It would like to give you a seed, but your hand is full', 5); return false; }
    lightRings.begin(at, new Color('#ffc46a'), 2, 0.3 * (0.35 + 0.65 * world.dark));
    return true;
  };
  migrants.frostwing.onLand = () => { const { x, y, z } = migrants.frostwing; lightRings.begin({ x, y, z }, new Color('#a5e8ff'), 5, 0.4); teach('frostwing-lands', 'It has come down to you. It stays as long as you are quiet', 6); };
  migrants.frostwing.onTouch = () => { const { x, y, z } = migrants.frostwing; lightRings.begin({ x, y, z }, new Color('#a5e8ff'), 12, 0.7); world.waves.begin({ x, z }, new Color('#a5e8ff'), 0.9); };
  world.wildlife.treetop.nestlings.onCome = () => teach('nestlings', 'Three young sailkins look at you from the edge of their nest', 5);
  let shut = false;
  finds.onAnswer = (find, why) => {
    const at = { x: find.x, y: find.y + 0.05, z: find.z }, dark = world.night > 0.5, own = world.colourAt(at, 0.4);
    sound.find(find, why);
    if (find.name === 'flower' && why === 'shut') { if (!shut && mode === 'play') ui.note('It stays closed. Perhaps it waits for both of you', 5); shut = true; return; }
    if (why === 'shy') return;
    lightRings.begin(at, own, find.name === 'breath' ? 5 : 2.4, 0.4);
    // By night some of them reach further than one would think.
    if (find.name === 'star' && dark && why !== 'open') world.falling.begin(player.eyes.yaw);
    if ((find.name === 'grove' || find.name === 'flower') && dark) world.waves.begin(at, undefined, 0.7);
    if (find.name === 'flower') for (let i = 0; i < 7; i++) world.seeds.release({ ...at, y: at.y + 0.5 }, 1, { kind: 'bell0', colour: world.hueAt(at, (i * 0.37) % 1), rising: true });
    if (why === 'sit') world.wildlife.herd.remember();
  };
  // Guests in the player's own garden. Each of them is introduced once somebody has seen what there is to see.
  const MET: Record<Guest, readonly [trace: string, visit: string, nest: string]> = {
    moths: ['Glittering dust below your bell flowers. Somebody has been here', 'Moths have moved in above your bell flowers', 'Cocoons, right beside your bell flowers. The moths mean to stay'],
    snail: ['A silver trail winds around your reeds. Somebody has been here', 'A lamp snail has moved in beside your reeds', 'Small glass pearls. The lamp snail means to stay'],
    tumbler: ['Tufts of down below your drift-globes. Somebody has been here', 'A tumbler has moved in below your drift-globes', 'A nest of straw and down. The tumbler means to stay'],
    bloomtail: ['Small footprints, and a leaf with bites in it. You don\'t know anyone who does that', 'One of your flowers has legs', 'A small house of leaves. It lives here now'],
  };
  guests.onMeet = (guest, stage) => {
    aside(MET[guest][stage - 1], 6);
    news = [];
    keepsake.write();
  };
  company.lodgers.bloomtail.onGift = (at) => {
    // Something that does not grow here yet, if there is any such thing.
    const all = Object.keys(NAMES).map((n) => heir(n, Math.random())!).filter((k) => !SCARCE.includes(k)), grown = new Set(planting.standing.map((p) => p.species)), fresh = all.filter((k) => !grown.has(k.replace(/\d+$/, ''))), list = fresh.length ? fresh : all;
    world.seeds.lay({ ...at, y: world.garden.ground(at) + 0.07 }, list[Math.floor(Math.random() * list.length)], world.hueAt(at, 0.2), CONFIG.wildlife.bloomtail.gift.waits);
    lightRings.begin(at, world.hueAt(at, 0.2), 0.8, 0.35);
    if (mode === 'play' && !guide.active) ui.note('It has brought you a seed', 4);
  };
  /** Someone who comes back hears that there is something new, but not what. */
  let returned = 0;
  const greet = (dt: number) => {
    if (!news.length || mode !== 'play' || guide.active || (returned += dt) < 5) return;
    news = [];
    ui.note('While you were away, somebody has been where your plants grow', 6);
  };
  /** Someone who comes back sees that their friend has grown, once it stands before them. */
  const marvel = () => {
    const { x, z } = player.body.position;
    if (mode !== 'play' || guide.active) return;
    const { little } = world.wildlife.herd;
    if (born && little!.here && little!.awakening === null && Math.hypot(little!.x - x, little!.z - z) < 11) { born = false; ui.note('There is a little one now, and the young grazer looks after it', 7); return; }
    if (!grew || Math.hypot(young.x - x, young.z - z) > 7 || !(young.doing === 'follow' || young.doing === 'home')) return;
    ui.note(grew, 6);
    grew = null;
  };
  /** Once per visit, someone who comes in hears that a seed is waiting. */
  let announced = 0;
  const announce = (dt: number) => {
    if (announced < 0 || !gifts.waiting || mode !== 'play' || guide.active || (announced += dt) < 2.5) return;
    announced = -1;
    ui.note(gifts.waiting === 1 ? 'A seed from a friend is waiting, a few steps ahead' : `${gifts.waiting} seeds from friends are waiting, a few steps ahead`, 6);
  };
  places.onFound = (place) => { if (guide.active) { if (mode === 'play') ui.note(place.title, 4); } else aside(place.title, 4); };
  ui.settings.remembers = () => {
    const n = planting.count, GUEST: Record<Guest, string> = { moths: 'moths', snail: 'a lamp snail', tumbler: 'a tumbler', bloomtail: 'a bloomtail' }, here = guests.here.map((g) => GUEST[g]), { shared, heard } = singing.song;
    const said = [
      n && `${n === 1 ? 'One plant grows' : `${n} plants grow`} here that you have planted.`,
      here.length && `Beside ${n === 1 ? 'it' : 'them'} ${here.length > 1 || here[0] === 'moths' ? 'live' : 'lives'} ${here.length > 1 ? `${here.slice(0, -1).join(', ')} and ${here.at(-1)}` : here[0]}.`,
      young.friend ? `The young grazer is your friend${young.grownUp ? ', and has grown up' : ''}.${world.wildlife.herd.little!.here ? ' A little one walks beside it.' : ''}${finds.known.size ? ` It has shown you ${finds.known.size === finds.all.length ? 'everything it knows' : finds.known.size === 1 ? 'one of its secrets' : `${finds.known.size} of its secrets`}.` : ''}${young.worn.length ? ` It carries ${young.worn.length === 1 ? 'a flower' : `${young.worn.length} flowers`} from you.` : ''}` : young.trust > 0.12 && 'The young grazer has begun to trust you.',
      shared.size === 5 ? 'You can sing the whole song of the forest.' : shared.size && `You can sing ${shared.size} of the 5 pieces of the old song.`,
      gifts.waiting && `${gifts.waiting === 1 ? 'A seed from a friend waits' : `${gifts.waiting} seeds from friends wait`} to be planted.`,
      carved.known.size && (carved.whole ? 'You know the whole story of those who lived here before you.' : `You have seen ${carved.known.size === 1 ? 'one picture' : `${carved.known.size} pictures`} of those who lived here before you.`),
      lamps.hand.own && 'You carry a lamp flower.',
      gliding.own ? 'You have a parasol leaf that carries you through the air.' : leafSeed.stage === 'along' ? 'The seed of a parasol leaf is with you.' : (leafSeed.stage === 'sown' || leafSeed.stage === 'woken') && 'A leaf of your own grows at the top of the great fan tree.',
      lilies.known.length && (lilies.whole ? 'Every ripple lily on the lake is awake, and the wandering leaf knows you.' : `You have woken ${lilies.known.length === 1 ? 'one group' : `${lilies.known.length} groups`} of ripple lilies.`),
      skyRocks.known.size && (skyRocks.whole ? 'You know what all eight floating rocks keep.' : `You know what ${skyRocks.known.size === 1 ? 'one of the floating rocks keeps' : `${skyRocks.known.size} of the floating rocks keep`}.`),
      yearTree.known.size && (yearTree.whole ? 'You know the tree of the year in all four seasons.' : `You have woken the tree of the year in ${yearTree.known.size === 1 ? 'one season' : `${yearTree.known.size} seasons`}.`),
      dreams.known.size && (dreams.whole ? 'You have dreamt all three dreams of this place, and kept something of each.' : `You have kept something from ${dreams.known.size === 1 ? 'a dream' : 'two dreams'}.`),
      lamps.burning && (lamps.whole ? 'All of the old lamp flowers are awake.' : `${lamps.burning === 1 ? 'One of the old lamp flowers is' : `${lamps.burning} of the old lamp flowers are`} awake.`),
      world.gardenSong.heard && 'You have heard your garden play.',
      world.pipes.known && (world.pipes.full ? 'The wind sings in all the hollow rocks at the edge of the Windmoor.' : `The wind sings in ${world.pipes.known === 1 ? 'one' : world.pipes.known} of the hollow rocks at the edge of the Windmoor.`),
      journal.count && `Your journal holds ${journal.count === 1 ? 'one picture' : `${journal.count} pictures`}.`,
    ].filter(Boolean).join(' ');
    return said || (heard.size ? 'The canyon knows what you have found and heard.' : touching.carried || places.found.size || cave.song.tune ? 'The canyon knows which places you have found.' : firstDay.over || firstDay.kept.learnt.length ? 'The canyon knows that you have been here.' : null);
  };
  ui.settings.onForget = () => {
    planting.clear();
    gifts.clear();
    ui.arrival('');
    guests.restore(null);
    news = [];
    touching.empty();
    young.trust = young.visits = 0;
    young.worn.length = 0;
    grew = null;
    born = false;
    finds.restore([]);
    cradle.shown = 0;
    cradle.restore({ dawns: 0, bud: null, little: null });
    places.found.clear();
    cave.song.tune = null;
    singing.restore(null);
    wonders.seen.clear();
    weather.seen.clear();
    seasons.seen.clear();
    seasons.turned = 0;
    carved.restore([]);
    // The stones go back up into the sky. Whoever is up there then stands where all visits begin.
    // And without a leaf there is no way down from the floating rocks.
    if (rim.holds(player.body.position) || world.onRock(player.body.position)) player.home();
    rim.close();
    lamps.restore(null);
    skyRocks.restore([]);
    if (boating.active) { boating.abort(); player.home(); }
    lilies.restore([]);
    boat.reset(true);
    yearTree.restore([]);
    dreams.restore(null);
    world.gardenSong.restore(0);
    world.pipes.restore(null);
    learned.clear();
    // Whoever is in the air gets down first.
    if (gliding.active) player.home();
    gliding.own = false;
    leafSeed.restore(newSprout(), false);
    firstDay.restore(newDay());
    ui.newcomer = true;
    whole = null;
    beckons = 0;
    keepsake.write();
    void journal.clear();
  };

  // The guided walk. It borrows the canyon, and gives it back as it was.
  const game = { world, camera, player, input, touching, riding, boating, singing, photo, book, journal, ui, gifts, giving, dreaming }, guide = new Guide(game, TOUR), shelter = new Shelter(game, keepsake, journal);
  let told = { waited, offered, up };
  const showAround = (from = 0) => {
    told = { waited, offered, up };
    mode = 'play';
    input.active = true;
    waited = false;
    offered = 1; // the guide says it
    ui.hideWelcome();
    sound.start();
    sound.menu(false);
    shelter.open();
    guide.start(from);
  };
  guide.onEnd = (back) => {
    ({ waited, offered, up } = told);
    asked = -1e9;
    shelter.close(back, guide.whole && guide.chapter >= TOUR.length - 2);
    ui.newcomer = firstDay.next === 'still' && !firstDay.over;
    if (back) openMenu(entered);
    else entered = true;
  };
  guide.onTake = () => void input.lock();
  ui.minutes = Math.round(TOUR.reduce((sum, c) => sum + c.seconds, 0) / 60);
  ui.onGuide = () => showAround();

  ui.onHold = (on) => { clock.held = on; };
  ui.onTime = (hour) => clock.set(hour);
  ui.settings.statistics = { on: () => ui.showsStats, show: (on) => ui.toggleStats(on) };
  ui.settings.onQuality = (name) => changeQuality(name, clock);
  ui.showTime(clock);
  input.on('qualityLow', () => changeQuality('low', clock));
  input.on('qualityMedium', () => changeQuality('medium', clock));
  input.on('qualityHigh', () => changeQuality('high', clock));
  settings.watch((v) => {
    sound.volume(v.volume);
    if (!lent.waits) weather.mode = flags.rain ? 'rain' : isSky(flags.weather) ? flags.weather : flags.bench ? 'dry' : v.weather;
    // Whoever chooses a season of their own no longer wants the one from the postcard.
    if (seasons.mode !== v.season && !lent.waits) lent.end();
    seasons.mode = v.season;
    world.wind.usual = CONFIG.forest.wind.strength * (v.reducedMotion ? 0.4 : 1);
    if (!flags.bench) resolution.enabled = v.dynamicResolution;
    if (!v.dynamicResolution && resolution.scale < 1) { resolution.scale = 1; resize(); }
  });
  if (flags.rain) weather.rain = weather.wet = 1;
  // Beside the grazers at night, with eyes that are already closing.
  if (isDream(flags.dream)) {
    dreams.only = flags.dream;
    if (flags.time === undefined) clock.set(22.5);
    world.wildlife.herd.rhythm?.settle({ hour: clock.hour, rain: 0 }, player.body.position);
    const [a, b] = world.wildlife.herd.all, yaw = a.walker.yaw, x = (a.x + b.x) / 2 + Math.sin(yaw) * 3.4, z = (a.z + b.z) / 2 + Math.cos(yaw) * 3.4;
    player.place(x, z, (yaw * 180) / Math.PI, -6);
    arrive = () => { arrive = () => {}; still.set(true); setTimeout(() => dreams.sleep(), 1500); };
  }
  // In front of a carved stone, just before its moment comes.
  if (isCarving(flags.stone)) {
    const s = carved.of(flags.stone), a = s.yaw + 0.12, setting = SETTINGS[s.name], far = setting === 'land' ? 4.6 : 4.1, x = s.x + Math.sin(a) * far, z = s.z + Math.cos(a) * far, yaw = (a * 180) / Math.PI;
    if (setting === 'deep') player.plunge(x, s.y + 1.5, z, yaw, -4);
    else player.place(x, z, yaw, -3, setting === 'rim', setting === 'cave' ? s.y + 2.6 : undefined);
    if (setting === 'rim') { carved.restore(STORY.slice(0, -1)); rim.open(); }
    if (flags.time === undefined) clock.set({ rain: 11, mist: 6, song: 21.5, arrival: 22, tree: 12, deep: 12, farewell: 16.6 }[s.name]);
    weather.only = wonders.only = 'none';
    weather.settle();
    // A little damp already, so that nobody waits for long.
    if (s.name === 'rain') weather.wet = 0.12;
    arrive = () => { arrive = () => {}; if (s.name === 'rain') weather.toggle(); if (s.name === 'mist') weather.only = 'mist'; };
  }
  if (flags.stats) ui.toggleStats(true);
  if (fellBack) ui.note('The last visit ended too early, so this one has a lighter picture. You can change it in the settings', 8);
  ui.newcomer = firstDay.next === 'still' && !firstDay.over;
  if (bench) ui.hideWelcome();
  else if (sent && 'card' in sent) showCard(sent.card);
  else ui.showWelcome(false);
  if (!bench && flags.tour !== null) {
    showAround(Math.max(0, TOUR.findIndex((c) => c.name === flags.tour)));
    // Browsers only let sound begin after a key or a click.
    for (const kind of ['pointerdown', 'keydown'] as const) addEventListener(kind, () => sound.start(), { once: true });
  }

  renderer.setAnimationLoop((now: number) => {
    timer.update(now);
    // After a pause or a hidden tab, carry on gently instead of jumping ahead.
    const real = Math.min(timer.getDelta(), 0.05), dt = photo.active ? 0 : real;
    stats.begin(now);
    guide.update(real);
    input.poll(real);
    if (book.isOpen) { book.update(real); book.light(world.night > 0.5); }
    if (photo.active) { photo.update(input, real); fieldwork.update(real); }
    else {
      great.update(dt, world.wildlife.visitor);
      riding.update(dt);
      boat.voice = humming.active;
      boat.plain = settings.values.reducedMotion;
      world.sail(dt, boating.state === 'aboard' && !dreaming.active ? { y: input.y, yaw: player.eyes.yaw, still: still.sitting, speed: settings.values.speed } : null, presence().level === 'land' ? player.body.position : null);
      if (gliding.active && gliding.time > 1.5 && boating.catches(player.body.position)) { gliding.abort(); boating.board(); }
      boating.update(dt);
      if (!dreaming.active && (unread -= dt) < 0) { mention(dt); greet(dt); announce(dt); marvel(); beckon(dt); tell(); }
      wakeBelow(dt);
      player.wade = world.water.depthAt(player.body.position);
      gliding.voice = humming.active;
      gliding.plain = settings.values.reducedMotion;
      dreaming.update(dt, presence(), mode === 'play' && !giving.busy && !humming.active && !['joins', 'all'].includes(singing.song.stage) && (!guide.active || dreams.only !== null), mode !== 'play');
      player.drifting.voice = humming.active;
      player.drifting.plain = settings.values.reducedMotion;
      player.update(input, dt);
      gliding.unfold(dt);
      if (gliding.active && !humming.active && gliding.time > 4 && world.rising(player.body.position) > 1) teach('warm', gliding.out ? 'The wind climbs up the cliffs here, and carries you far out over the clouds' : world.weather.wind > 0.5 ? 'The wind carries you today' : 'The air rises here, and carries you up', 5);
      humming.nimble = giving.listens;
      humming.update(dt, input.hum);
      if (voiced && humming.active) world.pipes.hum(player.body.position, (player.look.pitch * 180) / Math.PI);
      swimming.update(dt, humming.active, camera.position, camera.getWorldDirection(ahead));
      singing.update(dt, humming.active, camera.position, mode === 'play');
      giving.update(dt, humming.active, player.body.position);
      conducting.update(dt, humming.active, mode === 'play' && !guide.active && !dreaming.active && !giving.busy && !gifts.singing && singing.song.stage === 'quiet');
      gifts.update(dt, camera.position, mode === 'play' && !dreaming.active && !giving.busy && !gifts.others());
      if (input.time && !dreaming.active) clock.shift(input.time * CONFIG.day.scrubSpeed * dt);
      // Whoever turns the time ahead sees their plants grow.
      hurry = ((dreaming.active ? 0 : Math.max(0, input.time) * CONFIG.day.scrubSpeed * dt) + slept) / 24 * CONFIG.day.minutes * 60;
      slept = 0;
      // Upright, the same height would show very little to the left and right.
      const want = settings.values.fov + CONFIG.fingers.upright * Math.min(1, Math.max(0, 1 - camera.aspect) / 0.5) - (settings.values.reducedMotion ? 0 : CONFIG.stillness.narrow * calm());
      if (Math.abs(want - fov) > 0.01) {
        camera.fov = fov = want;
        camera.updateProjectionMatrix();
      }
      lent.update();
      if (visiting.active) {
        visiting.update(real, want, screen());
        world.exposure = visiting.light;
      }
    }
    input.endFrame();
    if (player.body.rescues !== rescues) { rescues = player.body.rescues; ui.blink(); }

    const size = photo.size;
    if (size && !exporting) {
      exporting = true;
      renderer.setPixelRatio(1);
      renderer.setSize(size.width, size.height, false);
    } else if (!size && exporting) {
      exporting = false;
      resize();
    }
    if (!photo.active) lantern.update(dt, humming.active, solid, riding.active || gliding.active);
    const wide = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    if (mode === 'play' && unread < 0 && !guide.active) firstDay.update(dt, world.wildlife.visitor, { hidden: riding.active || gliding.active || dreaming.active || player.diving.active || boating.active, carries: touching.carried, seeds: firstDay.next === 'seed' && world.seeds.easiest(camera.position, ahead, CONFIG.planting.reach + 0.5) !== null, visited: world.wildlife.visited, view: Math.atan(wide) });
    askFor(mode === 'play' && !guide.active ? firstDay.wish : null);
    if (mode === 'play') leafSeed.update(dt, world.wildlife.visitor, { hour: clock.hour, hidden: riding.active || dreaming.active || player.diving.active, wide });
    colourLeaf(real);
    if (!photo.active) world.leaf.update(dt, { eye: camera.position, open: gliding.open, yaw: gliding.yaw, lean: gliding.lean, speed: gliding.speed, wide });
    post.stillness.value = photo.active ? 0 : calm();
    post.blur.value = photo.active ? photo.blur : visiting.active ? visiting.blur : dreams.look === 'small' ? 0.4 : 1;
    post.held.value = !photo.active && lamps.hand.own && lamps.hand.raised > 0 ? CONFIG.lamps.hand.sharp : 0;
    world.update(camera, presence(), dt, hurry);
    hurry = 0;
    camera.getWorldDirection(ahead);
    solid = world.physics.distance(camera.position, ahead, 80, player.body.collider) ?? 80;
    if (dreaming.active) dreaming.reach = photo.active || dreams.stage !== 'dreams' ? null : dreaming.find(camera.position, ahead);
    else if (!photo.active && !riding.active) {
      const { aim } = input, there = aim && along(aim.x, aim.y);
      touching.update(dt, camera.position, there ?? ahead, there ? world.physics.distance(camera.position, there, 80, player.body.collider) ?? 80 : solid, input.touch);
    }
    touching.fly(dt);
    const reach = riding.active || dreaming.active ? null : touching.reach;
    conducting.aim(dt, mode === 'play' && reach?.kind === 'soil' && !reach.why ? touching.carried : null, reach?.at ?? null);
    if (mode === 'play' && dreaming.reach) ui.reach(dreaming.reach.kind);
    else if (mode !== 'play' || giving.busy || !reach || reach.kind === 'ground') ui.reach(null);
    else if (reach.kind === 'soil') ui.reach('soil', reach.why ? REFUSALS[reach.why] : '');
    else if (touching.adorns) ui.reach('moss');
    else if (reach.kind === 'lamp') ui.reach(!lamps.hand.out ? 'lamp' : reach.lamp.lit ? (alike(reach.lamp.goal, lamps.hand.goal) ? 'lamp' : 'lamp-lit') : 'lamp-dark');
    else if (reach.kind === 'handlamp' && !lamps.hand.ready) ui.reach('lamp');
    else if (reach.kind === 'sky') ui.reach(`sky-${reach.sky.secret.name}`);
    else if (reach.kind === 'year') ui.reach(reach.ready ? 'year-turn' : 'year');
    else if (reach.kind === 'pipe') ui.reach(world.pipes.notes[reach.index] < 0 ? 'pipe' : 'pipe-awake');
    else ui.reach(reach.kind === 'parasol' && gliding.own ? 'aboard' : 'plant' in reach && !touching.carried && planting.owns(reach.plant) ? 'own' : reach.kind);
    if (hands.touch) controls.update({
      mode: guide.active || (mode !== 'play' && mode !== 'photo') ? 'away' : mode, water: player.diving.active ? 'under' : player.diving.offers ? 'deep' : 'none', sitting: still.sitting, lamp: lamps.hand.own && !dreaming.active, lampOut: lamps.hand.out, leaf: gliding.own && !dreaming.active, flying: gliding.active,
      own: Boolean(reach && 'plant' in reach && !touching.carried && planting.owns(reach.plant)) && !giving.busy, held: clock.held, raining: weather.rain > 0.25,
      asked: guide.active ? null : firstDay.wish === 'hum' ? 'hum' : firstDay.wish === 'sit' || firstDay.wish === 'rise' ? 'sit' : null,
    });
    stayAwake(mode !== 'menu' || guide.active);
    post.update((photo.active ? photo.focus : visiting.focus) || Math.min(solid, world.wildlife.distance(camera.position, ahead), world.deep.distance(camera.position, ahead)), real);
    sound.update({ eye: camera.position, ahead, feet: player.body.position, still: still.value, speed: photo.active ? 0 : player.speed, wade: player.wade, brisk: input.brisk, flight: photo.active ? 0 : riding.active ? great.speed / CONFIG.ride.gentle.speed : (gliding.speed / CONFIG.glide.quick) * CONFIG.glide.voices.air }, real);
    world.reflect();
    post.render();
    photo.drawn();
    stats.end();

    if (bench) return bench.frame(now);
    if (settled < 12 && (settled += real) >= 12) stays();
    thrift.drawn(renderer.info.render.drawCalls);
    thrift.update(real, () => world.triangles(camera));
    keepsake.update(real);
    sinceStats += real;
    if (sinceStats >= CONFIG.hud.refreshSeconds) {
      const sample = stats.take();
      if (import.meta.env.DEV) samples.push(sample);
      if (!photo.active && !exporting && resolution.update(sample, sinceStats)) resize();
      ui.updateStats(sample, { ...info(), time: clock });
      ui.showTime(clock);
      sinceStats = 0;
    }
  });

  if (import.meta.env.DEV) Object.assign(window, { vilaluna: { world, post, player, input, camera, renderer, resolution, CONFIG, samples, sound, photo, settings, touching, riding, boating, boat, lilies, dreaming, singing, conducting, lent, visiting, planting, gifts, giving, keepsake, thrift, guide, journal, fieldwork, book } });
};

start().catch((error: unknown) => {
  console.error(error);
  const why = error instanceof Error ? error.message : String(error);
  // iOS ends the graphics of a page that takes too much memory. Safari then says "GPUDevice.createBuffer: Unable to create buffer".
  if (handheld && /GPU|buffer|texture|memory|allocat/i.test(why)) {
    giveUp(true);
    return ui.tooMuch(why, qualityName !== 'light');
  }
  ui.problem(error instanceof NoGraphics
    ? 'The graphics of this browser did not start.\n\nPlease quit the browser completely and open it again; closing the tab is not enough. If that does not help, check that hardware acceleration is on and that the browser is up to date.'
    : `Vilaluna could not start.\n${why}`);
});
