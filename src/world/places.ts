// Places worth finding. The young grazer knows them all and likes to show them to a friend.
import { CONFIG } from '../config.ts';
import type { Spot } from '../wildlife/paths.ts';
import { crownWay } from './crownPlan.ts';
import type { GardenPlan } from './garden.ts';
import type { Raft } from './rafts.ts';

export interface Place extends Spot { /** For the notes that the game keeps. */ name: string; title: string; r: number; /** Up on the floating rock or on the rim, or down in the cave or the water. Otherwise it is on the land. */ level: Level; /** Where a grazer would lead a friend, if it can't get there itself. */ near?: Spot; /** Where a circle around it doesn't say enough. */ holds?: (at: Feet) => boolean }
export type Level = 'land' | 'aloft' | 'below';
type Feet = Spot & { y: number };
/** `tree`: the foot of the great fan tree. `onRock`: whether somebody stands on one of the floating rocks that no way leads to. */
export interface Heights { tree: Feet; onRock: (at: Feet) => boolean }

export const placesOf = (garden: GardenPlan, rafts: readonly Raft[], foot: Spot, { tree, onRock }: Heights): Place[] => {
  const { stones, fen, heroTree, pools, cave, deep } = CONFIG.world, { rim } = CONFIG, [hall] = cave.halls, room = (name: string) => deep.rooms.find((r) => r.name === name)!, sunken = room('hall'), blue = room('blue'), pool = (name: string) => pools.find((p) => p.name === name)!, [bx, , bz] = garden.path[0], tarn = pool('tarn');
  // Where the way up into the crown begins, a little before the first leaf.
  const { top } = CONFIG.crown, [first, next] = [crownWay[0], crownWay[8]], back = 2 / Math.hypot(next.x - first.x, next.z - first.z);
  return [
    { name: 'tree', title: 'The great fan tree', x: heroTree.x, z: heroTree.z, r: 11, level: 'land' },
    { name: 'bridge', title: 'The bridge of roots', x: bx, z: bz, r: 5, level: 'land' },
    { name: 'garden', title: 'The garden in the sky', x: garden.x, z: garden.z, r: garden.radius - 2, level: 'aloft' },
    { name: 'foot', title: 'Where the spring comes down', x: foot.x, z: foot.z, r: 9, level: 'land' },
    { name: 'elder', title: 'The elder of the Lowfen', x: fen.elder.x, z: fen.elder.z, r: 13, level: 'land' },
    { name: 'arch', title: 'The great arch', x: fen.shade[0], z: fen.shade[1], r: 9, level: 'land' },
    { name: 'pads', title: 'The great pads', x: rafts[0].x, z: rafts[0].z, r: 7, level: 'land' },
    { name: 'stones', title: 'The singing stones', x: stones.x, z: stones.z, r: stones.radius + 6, level: 'land' },
    { name: 'cave', title: 'The cave of echoes', x: hall.x, z: hall.z, r: hall.rx + 1.5, level: 'below', near: cave.outside },
    { name: 'deep', title: 'The singing deep', x: sunken.x, z: sunken.z, r: sunken.rx + 1, level: 'below', near: deep.outside },
    { name: 'blue', title: 'The wide blue', x: blue.x, z: blue.z, r: blue.rx - 3, level: 'below' },
    { name: 'year', title: 'The tree of the year', x: CONFIG.seasons.tree.at[0], z: CONFIG.seasons.tree.at[1], r: 4.5, level: 'land' },
    { name: 'tarn', title: 'The tarn on the Windmoor', x: tarn.x, z: tarn.z, r: 11, level: 'land' },
    { name: 'crown', title: 'Above the leaves', x: tree.x + top.x, z: tree.z + top.z, r: top.radius + 0.4, level: 'aloft', near: { x: tree.x + first.x + (first.x - next.x) * back, z: tree.z + first.z + (first.z - next.z) * back }, holds: ({ y }) => y > tree.y + top.y - 0.5 },
    { name: 'rock', title: 'Where nobody walks', x: 0, z: 0, r: Infinity, level: 'aloft', holds: onRock },
    { name: 'rim', title: 'Where they looked back', x: rim.x, z: rim.z, r: rim.halfZ - 0.5, level: 'aloft' },
  ];
};

/** Which of them the player has seen. */
export class Places {
  readonly all: readonly Place[];
  readonly found = new Set<string>();
  /** The player gets there for the first time. */
  onFound: (place: Place) => void = () => {};
  private wait = 0;

  constructor(all: readonly Place[]) {
    this.all = all;
  }

  /** Those that a grazer could still show. */
  get left(): Place[] {
    return this.all.filter((p) => (p.level === 'land' || p.near) && !this.found.has(p.name)).map((p) => (p.near ? { ...p, ...p.near } : p));
  }

  update(dt: number, at: Feet & { level: Level }): void {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.5;
    for (const p of this.all) if (p.level === at.level && !this.found.has(p.name) && Math.hypot(p.x - at.x, p.z - at.z) < p.r && (p.holds?.(at) ?? true)) { this.found.add(p.name); this.onFound(p); }
  }
}
