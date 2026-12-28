import { Color, Vector3, type Node } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { SEASONS, type Seasons } from '../world/seasons.ts';

const L = CONFIG.seasons.look;
type Vec3 = Node<'vec3'>;
/** Colours of each season, ready to be mixed. */
const tones = (hexes: Record<(typeof SEASONS)[number], string>) => SEASONS.map((s) => new Color(hexes[s]));
const LEAF = { emerald: tones(L.emerald), green: tones(L.green), lime: tones(L.lime), petal: tones(L.petal), heart: tones(L.heart) }, PLUME = new Color(CONFIG.forest.grass.plume), RIME = new Color(L.rime), SEEDY = new Color(L.plume);

/**
 * What the seasons do to the picture. Nearly all of it is worked out here, once for each frame, and only mixed into colours that
 * the shaders use anyway.
 */
export const season = {
  /** The green of leaves, and the rim and the heart of blossoms. */
  emerald: uniform(new Color()), green: uniform(new Color()), lime: uniform(new Color()), petal: uniform(new Color()), heart: uniform(new Color()),
  /** Multiplies moss, grass and clover, and the skins of the big soft plants. */
  verdure: new Vector3(1, 1, 1),
  tint: uniform(new Vector3(1, 1, 1)),
  /** Which leaves have turned into blossoms: those whose number is above this. */
  blossoms: uniform(0.96),
  /** Which small plants wear the accent from root to tip. */
  accent: uniform(1 - CONFIG.forest.leaf.accentShare),
  /** How many small flowers and mushrooms stand in the grass. */
  flowers: uniform(1), caps: uniform(0),
  /** The tips of the grass: their colour, and how much of it shows away from the moor. */
  plume: uniform(new Color(CONFIG.forest.grass.plume)), plumes: uniform(0),
  /** How far down a blade that colour reaches, and how much taller every fourth tuft is while it is in seed. */
  tipsFrom: uniform(0.45), taller: uniform(0),
  /** Frost on everything that lies open to the sky, thin ice at the shores, and its colour. */
  rime: uniform(0), ice: uniform(0), white: uniform(RIME) as unknown as Vec3,
  /** Strength of the aurora. */
  aurora: uniform(1),

  update({ share, rime, ice }: Seasons): void {
    const sum = (of: Record<(typeof SEASONS)[number], number>) => SEASONS.reduce((t, s) => t + of[s] * share[s], 0);
    for (const name of ['emerald', 'green', 'lime', 'petal', 'heart'] as const) {
      const c = this[name].value.setRGB(0, 0, 0);
      SEASONS.forEach((s, i) => { const from = LEAF[name][i]; c.r += from.r * share[s]; c.g += from.g * share[s]; c.b += from.b * share[s]; });
    }
    this.verdure.set(0, 0, 0);
    for (const s of SEASONS) { const [r, g, b] = L.verdure[s]; this.verdure.x += r * share[s]; this.verdure.y += g * share[s]; this.verdure.z += b * share[s]; }
    this.tint.value.copy(this.verdure);
    this.blossoms.value = 1 - sum(L.blossoms);
    this.accent.value = 1 - CONFIG.forest.leaf.accentShare * sum(L.accent);
    this.flowers.value = sum(L.flowers);
    this.caps.value = share.seeds;
    this.plume.value.copy(PLUME).lerp(SEEDY, share.seeds).lerp(RIME, rime);
    this.plumes.value = Math.max(L.plumes * share.seeds, L.tips * rime);
    this.tipsFrom.value = 0.45 - 0.35 * rime - 0.1 * share.seeds;
    this.taller.value = L.taller * share.seeds;
    this.rime.value = rime;
    this.ice.value = ice;
    this.aurora.value = sum(L.aurora);
  },
};
