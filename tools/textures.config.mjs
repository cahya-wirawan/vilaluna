// Every downloaded texture is declared here. tools/fetch-textures.mjs resolves the real file URLs
// through Poly Haven's public API (nothing is hard-coded or guessed) and writes ASSETS.md.
// The order of `layers` is the layer index inside the packed texture arrays.
export const RESOLUTION = '2k';

export const layers = [
  { key: 'soil',   id: 'brown_mud_leaves_01' },
  { key: 'moss',   id: 'forrest_ground_01' },
  { key: 'gravel', id: 'rocks_ground_02' },
  { key: 'rock',   id: 'mossy_rock' },
  { key: 'cliff',  id: 'cliff_side' },
  { key: 'bark',   id: 'bark_willow' },
];
