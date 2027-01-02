// The mathematical shape of the canyon. The bake tool turns it into meshes; the game uses it for
// boundaries and placement. All shape numbers come from CONFIG.world.
import { CONFIG } from '../config.ts';
import { fbm2, hash1, noise2, noise3 } from './noise.ts';
import { Watercourse, type PoolPoint } from './watercourse.ts';

const W = CONFIG.world;
const S = W.seed;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Total height of all terraces, i.e. the level of the highest one. */
export const TOP_LEVEL = W.terraces.reduce((sum, t) => sum + t.drop, 0);

/** All steps down the canyon: those between the terraces, and the last one into the Lowfen. */
export const CLIFFS = [...W.terraces, { edge: W.frontRim, drop: W.fen.drop, wrap: 0, ramps: W.fen.ramps }];
const FEN = CLIFFS.length - 1;

/** z of step `i` at a given point, including the amphitheatre wrap and natural wobble. */
export const terraceEdge = (i: number, x: number, z: number): number => {
  if (i === FEN) return z + rimDistance(x, z);
  const t = W.terraces[i];
  const side = Math.min(1.3, Math.abs(x) / W.halfWidth);
  const wobble = 6.8 * noise2(x / 31, z / 70 + i * 9.1, S + i) + 2.1 * noise2(x / 9.5, z / 16 + i * 5.3, S + 40 + i);
  return t.edge - t.wrap * Math.pow(side, 2.4) + wobble;
};

/** Metres to the middle of the nearest ramp through step `i`. */
export const rampAside = (i: number, x: number, z: number): number => {
  const bend = 1.6 * noise2(z / 11, i * 3.7, S + 60);
  return Math.min(...CLIFFS[i].ramps.map((rx) => Math.abs(x + bend - rx)));
};

/** 0..1, how much a point belongs to a walkable ramp through step `i`. */
export const rampMask = (i: number, x: number, z: number): number => 1 - smooth(W.rampHalfWidth, W.rampHalfWidth + 2.6, rampAside(i, x, z));

/** Half the length of the ramps through step `i`. Taller steps get longer ramps. */
export const rampHalfLength = (i: number): number => CLIFFS[i].drop * W.rampLength;

/** 0..1 anywhere on a ramp. Ramps stay smooth and free of ledges, so every terrace is walkable. */
export const onRamp = (x: number, z: number): number => {
  let ramp = passMask(x, z);
  for (let i = 0; i < CLIFFS.length; i++) {
    const m = rampMask(i, x, z);
    if (m > 0) ramp = Math.max(ramp, m * smooth(rampHalfLength(i) + 6, rampHalfLength(i), Math.abs(z - terraceEdge(i, x, z))));
  }
  return ramp;
};

const terraceLevel = (x: number, z: number): number => {
  let h = 0;
  for (let i = 0; i < W.terraces.length; i++) {
    const m = rampMask(i, x, z);
    const half = lerp(W.cliffHalfWidth, rampHalfLength(i), m);
    const d = z - terraceEdge(i, x, z);
    h += W.terraces[i].drop * smooth(-half, half, d);
    // Talus: soil and rubble banked against the foot of each cliff.
    if (d < 0) h += (1 - m) * 0.8 * Math.exp(d / 2.2) * (0.6 + 0.8 * noise2(x / 5, z / 5, S + 70));
  }
  return h;
};

/** Canyon centre line. It bends left beyond the rim so distant walls close the view. */
const canyonCentre = (z: number): number => {
  const t = Math.max(0, W.frontRim - z);
  return -110 * (1 - Math.cos(Math.min(t, 640) / 210));
};

/** Signed distance outside the canyon sides and back wall. Negative inside. */
export const wallDistance = (x: number, z: number): number => {
  const t = Math.max(0, W.frontRim - z);
  const half = W.halfWidth + 16 * smooth(0, 160, t);
  const wobble = 6.5 * noise2(x / 36, z / 36, S + 80) + 2.2 * noise2(x / 11, z / 11, S + 81);
  const dx = Math.abs(x - canyonCentre(z)) - half;
  const dz = z - W.backWall;
  const R = 24;
  const ax = Math.max(dx + R, 0), az = Math.max(dz + R, 0);
  const d = ax > 0 && az > 0 ? Math.hypot(ax, az) - R : Math.max(dx, dz), bay = Math.hypot(x - W.fen.bay.x, z - W.fen.bay.z) - W.fen.bay.radius;
  return Math.min(d, bay) + wobble;
};

/** Distance past the front rim. Positive over the fen and the canyon behind it. */
export const rimDistance = (x: number, z: number): number =>
  W.frontRim - z + 6 * noise2(x / 26, 4.2, S + 90) + 1.8 * noise2(x / 8, 8.4, S + 91);

/** Distance past the far rim of the fen, where the canyon drops away. */
export const farRimDistance = (x: number, z: number): number =>
  W.fen.farRim - z + 7 * noise2(x / 24, 7.7, S + 92) + 1.8 * noise2(x / 8, 3.1, S + 93);

// ---------------------------------------------------------------- the Lowfen

const wayDistance = (x: number, z: number): number => {
  let best = 1e9;
  for (const way of W.fen.causeways) for (let i = 0; i + 1 < way.length; i++) {
    const [ax, az] = way[i], ex = way[i + 1][0] - ax, ez = way[i + 1][1] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return best;
};

/** True where the ground of the fen lies low enough for water to stand. Heights decide the rest. */
export const inFen = (x: number, z: number): boolean => rimDistance(x, z) > 1 && farRimDistance(x, z) < -1.5 && wallDistance(x, z) < 1.5;

/** Distance to the nearest dry way through the fen. */
export const causewayDistance = (x: number, z: number): number => wayDistance(x + 2.4 * noise2(x / 13, z / 13, S + 210), z + 2.4 * noise2(x / 13, z / 13, S + 211));

/** The larger of two distances, with a soft seam `k` metres wide. */
const join = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };

/** How far a place in the fen lies from the shore of the lake, in metres: above 0 on land, below 0 in the water. */
export const shoreDistance = (x: number, z: number): number => {
  const F = W.fen, E = F.elder, bend = F.wander * (0.75 * noise2(x / 17, z / 17, S + 212) + 0.35 * noise2(x / 6.5, z / 6.5, S + 213));
  // The ways, wide in some places and narrow in others.
  let d = 4.5 + 3 * noise2(x / 21, z / 21, S + 216) - wayDistance(x, z);
  for (const [ix, iz, r] of F.isles) { const far = Math.hypot(x - ix, z - iz); if (far < r + 14) d = join(d, r - far, 3); }
  d = join(d, E.radius - 0.8 - Math.hypot(x - E.x, z - E.z), 3);
  // A meadow below the falls, and a strip of land along some of the cliffs. Elsewhere they rise straight out of the lake.
  d = join(d, 5.5 + 4.5 * noise2(x / 19, 3.1, S + 217) - rimDistance(x, z), 4);
  d = join(d, 3.5 + 7 * noise2(x / 23, z / 23, S + 218) + wallDistance(x, z), 4);
  d = join(d, 3.5 + farRimDistance(x, z), 4);
  return d + bend;
};

/** 0..1, how much a place belongs to a ford, where a floating leaf can cross one of the ways. */
export const fordAt = (x: number, z: number): number => {
  const F = W.fen.fords;
  let best = 1e9;
  for (const [ax, az, bx, bz] of F.at) {
    if (Math.abs(x - (ax + bx) / 2) > 14 || Math.abs(z - (az + bz) / 2) > 14) continue;
    const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return best > 6 ? 0 : 1 - smooth(F.half, F.half + F.side, best + 0.55 * noise2(x / 2.7, z / 2.7, S + 228));
};

/** How much lower the ground lies in a ford than the way beside it. The bakes scatter plants as if there were none, so that a new ford leaves the forest as it was. */
export const fordCut = (x: number, z: number): number => { const k = fordAt(x, z); return k > 0 ? k * Math.max(0, fenLand(x, z) + W.fen.fords.deep) : 0; };

/** A lake with a shallow shelf along its shores, and land that rises gently from it. */
const fenGround = (x: number, z: number): number => W.fen.water + fenLand(x, z) - fordCut(x, z);

/** The same without fords, in metres above the water. */
const fenLand = (x: number, z: number): number => {
  const F = W.fen, d = shoreDistance(x, z);
  let h = d < 0
    ? -F.shallow * smooth(0, -2.6, d) - (F.deep - F.shallow) * smooth(-2.2, -F.shelf, d) + 0.1 * noise2(x / 5, z / 5, S + 214) * smooth(0, -1.5, d)
    : 0.46 * smooth(0, 3.4, d) + 0.55 * smooth(3, 9, d) * (0.5 + noise2(x / 11, z / 11, S + 215)) + 0.09 * noise2(x / 3.4, z / 3.4, S + 219) * smooth(0.4, 2, d);
  // Feet have kept the ways level.
  h = lerp(h, Math.max(h, 0.42) * 0.4 + 0.27, Math.exp(-((causewayDistance(x, z) / 1.7) ** 2)));
  // Higher and drier toward the cliffs and the far rim.
  if (d > 0) h += smooth(0, 3, d) * (0.7 * smooth(8, 1, rimDistance(x, z)) + 0.6 * smooth(-7, -1, wallDistance(x, z)) + 0.6 * smooth(-7, -2, farRimDistance(x, z)));
  return h;
};

// ---------------------------------------------------------------- the Windmoor

const M = W.heath;

/** Signed distance to the edge of the heath. Negative inside. */
export const heathDistance = (x: number, z: number): number => {
  const dx = Math.abs(x - M.x) - M.halfX + M.round, dz = Math.abs(z - M.z) - M.halfZ + M.round;
  const d = Math.min(Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(0, Math.max(dx, dz)) - M.round, Math.hypot(x - M.bow.x, z - M.bow.z) - M.bow.radius);
  return d + 4.6 * noise2(x / 27, z / 27, S + 220) + 1.5 * noise2(x / 8, z / 8, S + 221);
};

const MERES = W.pools.filter((p) => p.name === 'tarn' || p.name === 'mere');
/** 0..1, how much a place belongs to the hill of the old tree. */
const onHill = (x: number, z: number): number => {
  const H = M.hill, dx = x - H.x, dz = z - H.z, r = Math.hypot(dx, dz) || 1, steep = smooth(0.05, 0.6, (dx * H.face[0] + dz * H.face[1]) / r);
  return smooth(lerp(H.slope, 1.1, steep), 0, r - H.radius + 2.4 * noise2(x / 8, z / 8, S + 229));
};

const heathLevel = (x: number, z: number): number => {
  const k = M.knoll, path = M.dale.path;
  let near = 1e9, along = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const [ax, az] = path[i], ex = path[i + 1][0] - ax, ez = path[i + 1][1] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1);
    const d = Math.hypot(x - ax - ex * t, z - az - ez * t);
    if (d < near) { near = d; along = (i + t) / (path.length - 1); }
  }
  let open = M.level + M.roll * fbm2(x / 38, z / 38, 2, S + 222) + 0.5 * fbm2(x / 9, z / 9, 2, S + 223) + 0.04 * noise2(x / 1.3, z / 1.3, S + 224)
    + k.height * Math.exp(-(((x - k.x) ** 2 + (z - k.z) ** 2) / k.radius ** 2));
  open = lerp(open, lerp(M.dale.from, M.dale.to, along) + 0.12 * noise2(x / 4, z / 4, S + 227), Math.exp(-((near / M.dale.width) ** 2)));
  for (const p of MERES) open = lerp(open, p.level + 0.22 + 0.16 * noise2(x / 5, z / 5, S + 230), smooth(1.45, 0.85, Math.hypot((x - p.x) / (p.rx + M.shore), (z - p.z) / (p.rz + M.shore))));
  return open + M.hill.height * onHill(x, z);
};

const V = W.vale;
/** How far a place lies beyond the edge of the Windmoor, over the valley of clouds, in metres. Below 0 on the land around it. */
export const valeDistance = (x: number, z: number): number => {
  if (x < 140) return -99;
  const [nx, nz, nk] = V.north, [sx, sz, sk] = V.south, bend = 5 * noise2(x / 30, z / 30, S + 231) + 1.6 * noise2(x / 9, z / 9, S + 232) + 22 * noise2(x / 75, z / 75, S + 238) * smooth(190, 250, x);
  return Math.min(heathDistance(x, z) - 1.1, (z - nz - nk * (x - nx)) / Math.hypot(1, nk) + bend, (sz + sk * (x - sx) - z) / Math.hypot(1, sk) + bend);
};
/** The land ends in cliffs above the valley of clouds. Far behind it there are mountains. */
const cutVale = (x: number, z: number, h: number): number => {
  const v = valeDistance(x, z);
  if (v < -13) return h;
  const top = heathLevel(x, z) + 0.6;
  h = lerp(lerp(h, Math.min(h, top), smooth(-13, -3, v)), top, smooth(-3, 1, v));
  if (v > -2) h += smooth(18, 42, v) * V.hills * fbm2(x / 40, z / 40, 3, S + 233) - steps(V.steps, v, 0.9, x, z, 3);
  const P = V.peaks, far = smooth(P.from, P.to, x + 50 * noise2(x / 90, z / 90, S + 234));
  if (far > 0) {
    const wx = x + 46 * noise2(x / 130, z / 130, S + 239), wz = z + 46 * noise2(x / 130 + 7, z / 130, S + 240), ridge = (size: number, n: number) => clamp(1 - Math.abs(1.7 * noise2(wx / size, wz / size, S + n)), 0, 1);
    h = lerp(h, P.base + P.high * (ridge(230, 235) ** 1.5 * (0.6 + 0.24 * ridge(105, 236) + 0.16 * ridge(52, 241)) + 0.07 * fbm2(x / 46, z / 46, 3, S + 237)), far);
  }
  return h;
};

/** How much the layers of rock may bite into the land at a place, 0..1. People stand right at the edge above the clouds, so it is whole, and the layers begin below it. */
export const lipCalm = (x: number, y: number, z: number): number => (valeDistance(x, z) > -5 ? 0.12 + 0.88 * smooth(0.5, 4.2, heathLevel(x, z) + 0.6 - y) : 1);

/** 0..1, the pass between the highest terrace and the heath. */
const passMask = (x: number, z: number): number => {
  const P = M.pass, bend = P.z + 2.2 * noise2(x / 14, 5.5, S + 225);
  return (1 - smooth(P.halfWidth, P.halfWidth + 2.8, Math.abs(z - bend))) * smooth(P.from - 6, P.from, x) * smooth(P.to + 7, P.to + 1, x);
};

/** Raises the land to the right of the terraces to the heath: in steps where it borders on the canyon, and with low cliffs behind it. */
const raiseHeath = (x: number, z: number, h: number, level: number): number => {
  if (x < 52 || x > 260 || z < -130 || z > 150) return h;
  const d = heathDistance(x, z), wall = wallDistance(x, z);
  if (d > 70 || (wall < 0 && passMask(x, z) === 0)) return h;
  const top = heathLevel(x, z);
  if (d <= 0) h = top;
  else if (wall > 0) {
    const wander = 0.06 * noise2(x / 9, z / 9, S + 226), u = wall / (wall + d) + wander;
    const stepped = lerp(level, top, 0.36 * smooth(0.07, 0.12, u) + 0.32 * smooth(0.44, 0.49, u) + 0.32 * smooth(0.86, 0.92, u));
    const behind = lerp(top, lerp(top + 8, h, smooth(24, 70, d + 40 * wander)), 0.35 * smooth(0.6, 1.8, d + 3 * wander) + 0.65 * smooth(7, 8.6, d + 12 * wander));
    h = lerp(behind, stepped, smooth(34, 22, wall) * smooth(84, 74, z) * smooth(70, 50, d));
  }
  const pass = passMask(x, z);
  if (pass > 0) {
    const from = terraceLevel(M.pass.from - 2, z), t = smooth(M.pass.from, M.pass.to, x);
    h = lerp(h, lerp(Math.min(from, level), top, t), pass);
  }
  return h;
};

/** How far inside the open, walkable land a point lies, in metres. Negative outside. */
export const roaming = (x: number, z: number): number => {
  const canyon = Math.min(2.2 - wallDistance(x, z), -1.6 - farRimDistance(x, z)), P = M.pass;
  const pass = x > P.from - 4 && x < P.to + 4 ? P.halfWidth + 1.2 - Math.abs(z - P.z - 2.2 * noise2(x / 14, 5.5, S + 225)) : -9;
  return Math.max(canyon, -1.3 - heathDistance(x, z), pass);
};

const wallScale = (x: number, z: number): number => {
  const side = lerp(W.wallScale.left, W.wallScale.right, smooth(-30, 30, x - canyonCentre(z)));
  return lerp(side, W.wallScale.back, smooth(38, 66, z) * smooth(70, 25, Math.abs(x)));
};

/** Stacked cliffs. Each step wanders on its own, so ledges widen, pinch out and merge. */
const steps = (list: { at: number; rise?: number; drop?: number }[], d: number, half: number, x: number, z: number, wander: number): number => {
  let sum = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const shift = i === 0 ? 0 : wander * (noise2(x / 23, z / 23, S + 200 + i * 3) + 0.4 * noise2(x / 9, z / 9, S + 201 + i * 3));
    sum += (s.rise ?? s.drop ?? 0) * smooth(s.at + shift - half, s.at + shift + half, d);
  }
  return sum;
};

const CANYON_DEPTH = W.fen.drop + W.canyonSteps.reduce((sum, s) => sum + s.drop, 0);

/** Pools and streams, worked out once from the ground without them. */
let course: Watercourse | null = null;
export const watercourse = (): Watercourse => (course ??= new Watercourse(landHeight, inFen));
export const poolAt = (x: number, z: number): PoolPoint => watercourse().poolAt(x, z);
/** Distance to the nearest stream centre line. */
export const streamDistance = (x: number, z: number): number => watercourse().streamDistance(x, z);

/** Height of the canyon surface before strata are cut into the cliffs. */
export const baseHeight = (x: number, z: number): number => watercourse().carve(x, z, landHeight(x, z));

/** The same surface, without pools and stream beds. */
const landHeight = (x: number, z: number): number => {
  const hero = Math.hypot(x - W.heroTree.x, z - W.heroTree.z);
  const calm = smooth(W.heroTree.radius * 0.6, W.heroTree.radius * 1.6, hero);

  let level = terraceLevel(x, z);
  level += calm * (1 - 0.88 * onRamp(x, z)) * (1.15 * fbm2(x / 19, z / 19, 3, S + 120) + 0.34 * fbm2(x / 5.5, z / 5.5, 2, S + 122) + 0.05 * noise2(x / 1.3, z / 1.3, S + 121));
  level += W.heroTree.mound * Math.exp(-((hero / W.heroTree.radius) ** 2));

  const L = W.lookout;
  level += L.height * Math.exp(-(((x - L.x) ** 2 + (z - L.z) ** 2) / L.radius ** 2)) * smooth(-0.6, 0.6, z - terraceEdge(0, x, z));

  const wall = wallDistance(x, z);
  const rim = rimDistance(x, z);

  let ground = level;
  if (rim > -W.fen.drop * W.rampLength - 1) {
    const ramp = rampMask(FEN, x, z), half = lerp(W.cliffHalfWidth + 0.3, rampHalfLength(FEN), ramp), far = farRimDistance(x, z);
    ground = lerp(level - W.fen.drop * smooth(-half, half, rim), fenGround(x, z), smooth(half - 0.5, half + 5, rim));
    if (rim > 0) ground += (1 - ramp) * 0.9 * Math.exp(-rim / 2.4) * (0.6 + 0.8 * noise2(x / 5, z / 5, S + 71));
    if (far > -2) {
      ground -= steps(W.canyonSteps, far, 0.9, x, z, 5);
      ground += smooth(20, 45, far) * 4 * fbm2(x / 38, z / 38, 3, S + 130);
    }
  }

  // Walls rise in steps from the terrace level, and continue down into the canyon beyond the rim.
  let side = level - CANYON_DEPTH + steps([{ at: -21, rise: 24 }, { at: -9, rise: 14 }, { at: -1.5, rise: CANYON_DEPTH - 38 }], wall, 0.9, x, z, 4.5);
  if (wall > 0) {
    side += wallScale(x, z) * steps(W.wallSteps, wall, 0.8, x, z, 5.5);
    side += 1.6 * fbm2(x / 14, z / 14, 3, S + 140) * smooth(2, 8, wall);
    // Distant mesas standing above the plateau.
    side += smooth(130, 210, wall) * 95 * smooth(0.12, 0.2, fbm2(x / 250, z / 250, 2, S + 150));
    side += smooth(130, 210, wall) * 45 * smooth(0.2, 0.26, fbm2(x / 170, z / 170, 2, S + 151));
  }
  let h = cutVale(x, z, raiseHeath(x, z, Math.max(ground, side), level));

  for (const s of W.spires) {
    if (s.canyon) { h = Math.max(h, towerHeight(s, x, z)); continue; }
    const r = Math.hypot(x - s.x, z - s.z) + s.r * 0.35 * noise2(x / (s.r * 1.3), z / (s.r * 1.3), S + 160);
    if (r > s.r * 4 + 12) continue;
    h = Math.max(h, level + s.top - 0.12 * Math.min(r, s.r) - Math.max(0, r - s.r) * 6);
  }
  return h;
};

type Spire = (typeof W.spires)[number];
/** Radius of a tower at a share of its height, compared to `r`: a wide foot, a slight waist, and a round head. */
const towerRadius = (s: number): number => (1 + 0.42 * (1 - s) ** 5 - 0.12 * Math.sin(Math.PI * clamp(s * 1.25, 0, 1))) * (1 - s ** 7) ** 0.62;
/** How far a place lies from the axis of a tower, compared to its radius. Rain has drawn furrows down its sides. */
const towerReach = (s: Spire, x: number, z: number): number => {
  const dx = x - s.x, dz = z - s.z, off = Math.hypot(dx, dz), l = off || 1, own = s.x * 0.37 + s.z * 0.11;
  const furrow = 1 - Math.abs(noise2((dx / l) * 2.3 + own, (dz / l) * 2.3, S + 161)) * 2, wide = noise2((dx / l) * 0.8 + own, (dz / l) * 0.8, S + 162);
  return (off / s.r) * (1 - 0.1 * furrow - 0.24 * wide) + 0.1 * noise2(x / 4.6, z / 4.6, S + 160);
};
const towerHeight = (s: Spire, x: number, z: number): number => {
  if (Math.abs(x - s.x) > s.r * 2.2 || Math.abs(z - s.z) > s.r * 2.2) return -1e9;
  const foot = s.x > 200 ? W.vale.clouds - 42 : farRimDistance(x, z) > 0 ? -CANYON_DEPTH - 4 : W.fen.water - 3, reach = towerReach(s, x, z);
  if (reach > towerRadius(0)) return -1e9;
  let lo = 0, hi = 1;
  for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (towerRadius(mid) > reach) lo = mid; else hi = mid; }
  return foot + (s.top - foot) * lo;
};
/** How much a place belongs to one of these towers, 0..1. */
export const onTower = (x: number, z: number): number => {
  let on = 0;
  for (const s of W.spires) if (s.canyon && Math.abs(x - s.x) < s.r * 2.2 && Math.abs(z - s.z) < s.r * 2.2) on = Math.max(on, smooth(1.7, 1.35, towerReach(s, x, z)));
  return on;
};

/**
 * How far cliff rock sticks out (positive) or is undercut (negative) at a point, in metres.
 * Hard and soft layers, vertical buttresses and blocky fractures. `tower`: 1 for the slim towers, which rain has cut from top to
 * bottom, so that their layers show less.
 */
export const strata = (x: number, y: number, z: number, scale: number, tower = 0): number => {
  const tilt = y + 0.9 * noise2(x / 34, z / 34, S + 170) + 0.12 * noise2(x / 4, z / 4, S + 171);
  const l = tilt / (1.05 * scale) + 0.9 * noise2(tilt / 5, 1.7, S + 172);
  const k = Math.floor(l), f = l - k;
  const layer = lerp(hash1(k, S), hash1(k + 1, S), smooth(0.8, 1, f)) - 0.45;
  const buttress = 0.5 - Math.abs(noise2(x / (6.5 * scale), z / (6.5 * scale), S + 173)) * 1.6;
  const block = Math.round(noise3(x / (2.4 * scale), y / (1.5 * scale), z / (2.4 * scale), S + 174) * 3) / 3;
  const rough = noise3(x / 0.9, y / 0.7, z / 0.9, S + 175);
  const rib = tower > 0 ? 0.55 * (0.5 - Math.abs(noise3(x / 2.1, y / 11, z / 2.1, S + 176)) * 2.2) : 0;
  return scale * ((1.15 - 0.6 * tower) * layer + 0.7 * buttress + (0.6 - 0.2 * tower) * block) + tower * rib + 0.09 * rough;
};

/** Size of strata by distance outside the walkable area: big walls have big layers. */
export const strataScale = (x: number, z: number): number =>
  1 + 0.9 * Math.max(smooth(4, 26, wallDistance(x, z)) * smooth(-2, 6, heathDistance(x, z)), smooth(4, 26, farRimDistance(x, z)));

/** The edge of the walkable land, for the invisible safety walls: short pieces, each with the open side on its left. */
export const boundaryOutline = (cell = 1.6): [ax: number, az: number, bx: number, bz: number][] => {
  const { x, z, half } = W.map, n = Math.ceil((half * 2) / cell), value = new Float32Array((n + 1) * (n + 1)), pieces: [number, number, number, number][] = [];
  for (let k = 0; k <= n; k++) for (let i = 0; i <= n; i++) value[k * (n + 1) + i] = roaming(x - half + i * cell, z - half + k * cell);
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const corner = [value[k * (n + 1) + i], value[k * (n + 1) + i + 1], value[(k + 1) * (n + 1) + i + 1], value[(k + 1) * (n + 1) + i]];
    const ins: [number, number][] = [], outs: [number, number][] = [];
    for (let e = 0; e < 4; e++) {
      const a = corner[e], b = corner[(e + 1) % 4];
      if (a > 0 === b > 0) continue;
      const t = a / (a - b), [px, pz] = [[t, 0], [1, t], [1 - t, 1], [0, 1 - t]][e];
      (a > 0 ? outs : ins).push([x - half + (i + px) * cell, z - half + (k + pz) * cell]);
    }
    outs.forEach((p, q) => { const o = ins[q]; if (o) pieces.push([...p, ...o]); });
  }
  return pieces;
};
