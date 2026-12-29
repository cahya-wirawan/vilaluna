import { Vector4 } from 'three/webgpu';
import { uniform } from 'three/tsl';

/** What a dream does to the picture. Set once for each frame by the world. */
export const dream = {
  /** 0 awake, 1 in a dream. */
  share: uniform(0),
  /** The eyelids of somebody who falls asleep: 0 open, 1 closed. */
  lids: uniform(0),
  /** Seconds for all that falls: water, and petals. In a dream they run backwards, and everything rises. */
  falls: uniform(0),
  /** A hand on the planet: where, in radii of its globe, when, and how strongly. */
  rung: uniform(new Vector4(0, 0, -1e3, 0)),
};
