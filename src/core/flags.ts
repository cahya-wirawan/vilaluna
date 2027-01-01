export const params = new URLSearchParams(globalThis.location?.search ?? '');

const number = (name: string): number | undefined => {
  const v = parseFloat(params.get(name) ?? '');
  return Number.isFinite(v) ? v : undefined;
};

/** URL switches, mostly for testing: ?quality=low|medium|high  ?webgl  ?bench  ?stats  ?time=0..24  ?hold  ?rain  ?tour or ?tour=<chapter> (starts the guided walk)  ?fresh (forgets nothing, but neither reads nor writes what was planted)  ?first (the same, and the small light comes to meet one as on the first visit)  ?wonder=eclipse|stars|bloom (every day is that rare one)  ?weather=mist|wind|storm (always that, while the hour allows it)  ?season=green|seeds|frost|buds (it is always that one)  ?stone=arrival|mist|rain|tree|song|deep|farewell (begins at that carved stone, just before it shows its picture)  ?lamp (one has a lamp from the start)  ?leaf (the same for a parasol leaf; ?leaf=top begins on the landing in the crown of the great fan tree)  ?dream=planet|sea|small (begins at night beside the sleeping grazers, and falls into that dream at once)  ?young=half|grown|bud|little (one is friends with a young grazer that is this old; nothing of it is saved)  ?music (begins beside a grown garden that is ready to play; nothing of it is saved)  ?touch (as on a phone, with the mouse as a finger) */
export const flags = {
  webgl: params.has('webgl'),
  /** Keep the original terrain material blending for comparisons or troubleshooting. */
  plainTerrain: params.has('plainterrain'),
  /** Keep original glass bark for testing or troubleshooting. */
  plainBark: params.has('plainbark'),
  /** Keep original natural rock and cliff shading. */
  plainRock: params.has('plainrock'),
  plainWater: params.has('plainwater'),
  plainWildlife: params.has('plainwildlife'),
  plainSkin: params.has('plainskin'),
  bench: params.has('bench'),
  stats: params.has('stats'),
  time: number('time'),
  hold: params.has('hold'),
  rain: params.has('rain'),
  /** Neither reads nor writes what is saved. An older young grazer would otherwise take the place of the real one. */
  fresh: params.has('fresh') || params.has('first') || params.has('young') || params.has('music'),
  /** The light that meets newcomers comes again, whatever they have seen already. */
  first: params.has('first'),
  /** The guided walk begins by itself, at the chapter of this name if there is one. */
  tour: params.get('tour'),
  /** Every day, or every night, is this rare one. */
  wonder: params.get('wonder'),
  /** Every day, or every night, brings this: mist, wind or storm. */
  weather: params.get('weather'),
  /** It is always this season: green, seeds, frost or buds. */
  season: params.get('season'),
  /** The young grazer is a friend already, and this old: half, grown, bud (grown, and the great bud stands in the meadow) or little (and there is a next one). */
  young: params.get('young'),
  /** The game begins in front of this carved stone. */
  stone: params.get('stone'),
  /** The player has a lamp of their own from the start. */
  lamp: params.has('lamp'),
  /** The player has a parasol leaf from the start. top: and stands on the landing where they grow. empty: stands there without one. seed: stands beside the seed that is missing there. */
  leaf: params.get('leaf'),
  /** The game begins at night beside the sleeping grazers, and this dream comes at once: planet, sea or small. */
  dream: params.get('dream'),
  /** The game begins beside a grown garden that plays when somebody hums. */
  music: params.has('music'),
  /** As on a phone or a tablet, with the mouse as a finger. */
  touch: params.has('touch'),
  tag: params.get('tag') ?? '',
};
