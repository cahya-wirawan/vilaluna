import { BufferAttribute, BufferGeometry, Mesh, Vector4, type Color } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { GroundShading } from '../rendering/groundMaterial.ts';
import { lightRings } from '../rendering/lightRings.ts';
import { nightColour } from '../rendering/night.ts';
import { createStoneMaterial } from '../rendering/stoneMaterial.ts';
import { castIn } from '../rendering/sun.ts';
import { worldTime } from '../rendering/worldTime.ts';
import { RANKS, STONE_ROWS, STONE_SIDES, StoneRound, stonePoint, type StoneSpot } from './stoneCircle.ts';

const A = CONFIG.answers.stones;

/** The stones as people see them. All of them share one mesh. */
export class SingingStones {
  readonly mesh: Mesh;
  readonly round = new StoneRound();
  readonly spots: readonly StoneSpot[];
  /** A stone sings: where, which step of the scale, whether a hand has just woken it, and which note it is if this is a song. */
  onSing: (at: { x: number; y: number; z: number }, step: number, first: boolean, note: number | null) => void = () => {};
  /** How awake each stone is (0..1), when it last sang, when the light last came by, and its shade. */
  private readonly states: Vector4[];
  private readonly colours: Color[];

  constructor(spots: readonly StoneSpot[], shading: GroundShading) {
    this.spots = spots;
    const shade = (i: number) => (i * 0.618) % 1;
    this.states = spots.map((_, i) => new Vector4(0, -1e3, -1e3, shade(i)));
    this.colours = spots.map((s, i) => nightColour(s.x, s.y, shade(i)));
    this.mesh = new Mesh(build(spots), createStoneMaterial(shading, this.states));
    this.mesh.name = 'stones';
    this.mesh.matrixAutoUpdate = false;
    this.mesh.receiveShadow = true;
    castIn(this.mesh, [0, 1, 2], true);
    this.round.onPass = (i) => { this.states[i].z = worldTime.value; };
    this.round.onSing = (i, first) => this.ring(i, first, this.round.recital);
  }

  /** The stone with this note sings it, as part of a song. */
  sing(note: number): void {
    const i = RANKS.indexOf(note);
    if (i < 0) return;
    this.states[i].z = worldTime.value;
    this.ring(i, false, true);
  }

  private ring(i: number, first: boolean, song: boolean): void {
    const s = this.spots[i], at = { x: s.x, y: s.y + s.height * 0.6, z: s.z };
    this.states[i].y = worldTime.value;
    lightRings.begin({ ...at, y: s.y + 0.2 }, this.colours[i], A.ring.reach, A.ring.strength * (first ? 1.5 : 1));
    this.onSing(at, s.step, first, song ? RANKS[i] : null);
  }

  /** The stone at a place on its surface, or -1. */
  at(p: { x: number; y: number; z: number }): number {
    return this.spots.findIndex((s) => p.y > s.y - 0.2 && p.y < s.y + s.height + 0.2 && Math.hypot(p.x - s.x, p.z - s.z) < 0.62);
  }

  update(dt: number): void {
    this.round.update(dt);
    this.states.forEach((s, i) => { s.x += ((this.round.awake[i] > 0 ? 1 : 0) - s.x) * (1 - Math.exp(-dt / 0.7)); });
  }
}

const build = (spots: readonly StoneSpot[]): BufferGeometry => {
  const position: number[] = [], colour: number[] = [], sky: number[] = [], stone: number[] = [], index: number[] = [];
  spots.forEach((s, i) => {
    const base = position.length / 3;
    for (let r = 0; r <= STONE_ROWS; r++) for (let k = 0; k <= STONE_SIDES; k++) {
      const u = k / STONE_SIDES, p = stonePoint(s, i, u, r / STONE_ROWS), up = p[1] - s.y;
      position.push(...p);
      colour.push(1, 0, 0, 0);
      sky.push(Math.min(1, 0.55 + up * 0.5));
      stone.push(u, up, i, s.height);
      if (r && k) { const e = base + r * (STONE_SIDES + 1) + k, f = e - STONE_SIDES - 1; index.push(f - 1, e - 1, f, f, e - 1, e); }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colour), 4));
  g.setAttribute('aSky', new BufferAttribute(new Float32Array(sky), 1));
  g.setAttribute('aStone', new BufferAttribute(new Float32Array(stone), 4));
  g.setIndex(index);
  g.computeVertexNormals();
  // Close the seam where the surface meets itself.
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i += STONE_SIDES + 1) {
    const a = i, b = i + STONE_SIDES, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
};
