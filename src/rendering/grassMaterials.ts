// Grass, clover and small flowers around the player. They live on endless grids: the shader works out each plant from its world
// cell, so they never pop or slide, and nothing is stored or uploaded for them.
import { DoubleSide, type Node } from 'three/webgpu';
import {
  cameraPosition, cameraViewMatrix, cos, dot, float, Fn, hash, If, instanceIndex, int, mix, normalLocal, positionGeometry, positionViewDirection,
  positionWorld, sin, smoothstep, step, texture, uint, vec2, vec3, vec4,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import { flowering } from './flowering.ts';
import { wetness } from './groundMaterial.ts';
import { humField } from './humField.ts';
import { lightRings } from './lightRings.ts';
import { mapUv } from './mapUv.ts';
import { breathe, nightHue, shadeOf } from './night.ts';
import { attr, colour, passed, within, type PlantShading } from './plantMaterials.ts';
import { DRIFTS, drifts, inFen, onMoor, regional } from './regions.ts';
import { season } from './season.ts';
import { hill } from './shared.ts';
import { touchField } from './touchField.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';
import { vegetationTexture } from './vegetationTextures.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const G = CONFIG.ground, F = CONFIG.forest.grass, M = CONFIG.forest.meadow, PI_INVERSE = 1 / Math.PI;

/** A square of cells ahead of the camera. Plants grow between `from` and `to` metres around it. */
export interface Ring { side: number; spacing: number; from: number; to: number; centre: Vec2; /** Keeps two rings from putting their plants in the same places. */ seed: number; /** Draws only plants between these distances and nothing in between two sizes, where another ring with the same seed draws the others. */ share?: readonly [number, number] }

/** One cell: where its plant stands, four random numbers, and what the ground is like there. For vertex shaders. */
const cellOf = ({ noise, field, garden }: PlantShading, o: Ring) => {
  const index = int(instanceIndex), cell = vec2(float(index.mod(int(o.side))), float(index.div(int(o.side)))).sub(o.side / 2).add(o.centre).toVar();
  const seed = uint(cell.x.add(4096)).mul(uint(8192)).add(uint(cell.y.add(4096))).add(uint(o.seed * 7919)).toVar();
  const random = vec4(hash(seed), hash(seed.add(uint(77777777))), hash(seed.add(uint(133333333))), hash(seed.add(uint(211111111)))).toVar();
  const xz = cell.add(random.xy).mul(o.spacing).toVar();
  const ground = garden.lawn(texture(field, mapUv(xz)).level(int(0)) as unknown as Vec4, xz).toVar() as unknown as Vec4, moor = onMoor(xz.x, ground.r).toVar(), fen = inFen(ground.r).toVar();
  const lawn = step(garden.level - 2, ground.r).mul(garden.aloft).toVar(); // in the garden aloft it grows thick everywhere
  // The same noise that paints moss on the ground decides where plants grow, and their hue.
  const wide = texture(noise, xz.div(71)).level(int(0)).toVar(), mid = texture(noise, xz.div(19).add(wide.rg.mul(0.4))).level(int(0)).toVar();
  const moss = smoothstep(0.36, 0.6, wide.r.mul(0.5).add(mid.g.mul(0.3)).add(ground.b.mul(0.2)).add(G.mossCover).add(moor.mul(0.2)));
  const fertile = ground.g.mul(moss.max(lawn).mul(0.96).add(0.04)).toVar();
  // Every plant has a distance of its own at which it ends, so that a ring has no edge that one could see.
  const range = xz.sub(cameraPosition.xz).length().mul(random.w.mul(0.3).add(1)).toVar();
  const fade = smoothstep(o.to * 0.78, o.to, range).oneMinus().mul(o.from > 0 ? smoothstep(o.from * 0.78, o.from, range) : float(1)).mul(o.share ? step(o.share[0], range).mul(step(o.share[1], range).oneMinus()) : float(1)).toVar();
  return { xz, random, ground, moor, fen, lawn, wide, mid, fertile, fade };
};
type Cell = ReturnType<typeof cellOf>;
/** Where the flowers of the Windmoor stand, for vertex shaders. */
const driftsAt = (noise: PlantShading['noise'], xz: Vec2): Vec4 => { const look = ([metres, shift]: readonly [number, number]) => texture(noise, xz.div(metres).add(shift)).level(int(0)) as unknown as Vec4; return drifts(look(DRIFTS.broad), look(DRIFTS.fine)); };

/** The green of moss, grass and clover at a place. */
const greenOf = ({ atmosphere }: PlantShading, { wide, mid, fen, lawn, moor }: Cell): Vec3 => {
  const light = smoothstep(0.46, 0.68, wide.g.mul(0.6).add(mid.r.mul(0.4))).toVar();
  return regional(mix(colour(G.mossDeep), colour(G.mossFresh), light) as unknown as Vec3, light as unknown as Float, fen.max(lawn.mul(0.45)) as unknown as Float, moor as unknown as Float).mul(atmosphere.verdure) as unknown as Vec3;
};

/** Light that falls on small plants from around them: waves, rings, a hum that passes, and steps. */
const lightOn = ({ atmosphere, waves }: PlantShading, { xz, ground }: Cell, stepped: Float): Vec3 =>
  waves.around(xz, 0).add(lightRings.at(vec3(xz.x, ground.r, xz.y)).mul(CONFIG.rings.ground))
    .add(colour(CONFIG.hum.colour).mul(humField.passing(xz)).mul(atmosphere.stars.mul(0.7).add(0.3)).mul(CONFIG.hum.ring))
    .add(colour(CONFIG.floor.print.colour).mul(stepped.mul(waves.amount))) as unknown as Vec3;

/** Tufts of curved blades. Outer rings have fewer of them, which are wider by `broad`. */
export const createGrassMaterial = (shading: PlantShading, o: Ring & { broad: number }): TranslucentMaterial => {
  const { atmosphere, wind, noise } = shading, m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'grass';
  // Only the nearest ring needs micro-detail; distant blades keep the cheap original shading.
  const detail = o.broad === 1 ? vegetationTexture('grass') : undefined;
  const vNormal = passed('vec3', 'vGrassNormal'), vAcross = passed('vec3', 'vGrassAcross'), vLook = passed('vec4', 'vGrassLook'), vTint = passed('vec3', 'vGrassTint'), vNight = passed('vec3', 'vGrassNight'), vTip = passed('vec3', 'vGrassTip'), vBlade = passed('vec2', 'vGrassBlade');

  m.positionNode = Fn(() => {
    const cell = cellOf(shading, o), { xz, random, ground, moor, fen, lawn, mid, fertile, fade } = cell, r1 = random.x, r2 = random.y, r3 = random.z, r4 = random.w;
    // It grows in clumps, thick and tall in one place, low and thin beside it.
    const clump = smoothstep(0.32, 0.7, texture(noise, xz.div(F.clumps)).level(int(0)).b).toVar(), lush = clump.max(moor.mul(0.6)).toVar();
    const grow = step(r3.mul(0.92).add(0.04), fertile.mul(lush.mul(0.4).add(0.75))).mul(fade).mul(fertile.mul(0.5).add(0.5)).mul(touchField.free(xz)).toVar();
    const out = vec3(xz.x, ground.r.sub(1), xz.y).toVar(); // where nothing grows, all corners meet in one point
    If(grow.greaterThan(0.001), () => {
      const blade = attr('aBlade', 'vec4'), own = positionGeometry.y; // x sideways, y height 0..1, z outward, w angle; a number of its own
      const touch = touchField.at(xz).toVar(), bent = touch.xy.length().min(1).toVar();
      const a = blade.w.add(r4.mul(6.283)), dir = vec2(cos(a), sin(a)).toVar();
      const tall = mix(0.55, 1.35, r2.mul(r4).add(mid.r.mul(0.4))).mul(lush.mul(0.75).add(0.62)).mul(F.height).mul(mix(mix(1, F.fen, fen), F.moor, moor)).mul(grow).mul(smoothstep(0.7, 0.8, r2).mul(moor.oneMinus()).mul(season.taller).add(1)).toVar();
      const up = blade.y, reach = blade.z.mul(moor.mul(0.7).oneMinus()).add(up.mul(up).mul(mix(0.62, 0.34, moor.max(fen.mul(0.6)))).mul(own.mul(0.9).add(0.5))).mul(tall).toVar();
      const gust = wind.gust(xz).toVar(), push = gust.mul(0.62).add(sin(time.mul(2.3).add(r1.mul(6.283)).add(xz.x)).mul(0.07).mul(wind.strength)).mul(up.mul(up)).mul(tall);
      const across = vec2(dir.y.negate(), dir.x).toVar();
      const flat = dir.mul(reach).add(across.mul(blade.x.mul(o.broad).mul(grow).mul(mix(1, 0.62, moor.max(fen.mul(0.7)))))).add(wind.direction.mul(push).mul(bent.oneMinus())).add(touch.xy.mul(up.mul(tall)).mul(0.95));

      const n = vec3(dir.x.mul(0.45), 1, dir.y.mul(0.45)).normalize();
      vNormal.assign(n);
      vAcross.assign(vec3(across.x, 0, across.y));
      vBlade.assign(vec2(positionGeometry.x, own));
      // On the moor the plumes catch the light as a gust bends them, so waves run through the grass.
      // While the grass is in seed it wears them everywhere, and frost settles on the same tips.
      vLook.assign(vec4(up, ground.a, r1, moor.mul(gust.mul(0.75).add(0.35)).max(season.plumes.mul(r2.mul(0.8).add(0.3)).min(1))));
      vNight.assign(lightOn(shading, cell, touch.w as unknown as Float));
      // In the wind with the seeds, the pale undersides of the blades show where a wave bends them.
      vTint.assign(greenOf(shading, cell).mul(gust.mul(wind.blow).mul(CONFIG.weather.wind.wave.sheen).add(1)));
      // At night some tufts carry a light in their tips. On the moor a gust wakes more of them. They come and go softly: a light that
      // is simply switched on and off looks like flicker once a whole meadow does it. On the night of the flowers most of them do.
      const holds = r1.mul(7.13).fract().sub(mix(0.8, 0.62, fen.max(lawn))).toVar(), open = flowering.open(xz, r3 as unknown as Float).toVar(), more = CONFIG.wonders.bloom, awake = step(0, holds).max(smoothstep(0, 0.4, holds.add(gust.mul(0.55))).mul(moor)).max(smoothstep(0, 0.1, holds.add(open.mul(more.tips))).mul(open)).mul(breathe(time as unknown as Float, r3 as unknown as Float)).mul(open.mul(more.tipGlow).add(1));
      vTip.assign(nightHue(xz.x as unknown as Float, ground.r, shadeOf(xz, r4 as unknown as Float)).mul(awake).mul(atmosphere.stars).mul(moor.mul(1 - CONFIG.night.moorGrass).oneMinus()).mul(CONFIG.night.grass));
      normalLocal.assign(n);
      out.assign(vec3(xz.x.add(flat.x), ground.r.sub(0.02).add(up.mul(tall).mul(up.mul(0.22).oneMinus()).mul(bent.mul(0.76).oneMinus())).sub(push.mul(bent.oneMinus()).mul(0.35)), xz.y.add(flat.y)));
    });
    return out;
  })();

  // A blade is folded along its midrib: one half faces the light a little more, and the rib itself is paler.
  const height = within(vLook.x as unknown as Float), side = vBlade.x.clamp(-1, 1), own = within(vBlade.y as unknown as Float), near = o.broad > 1 ? 0.5 : 1;
  const rib = hill(side.div(0.16) as unknown as Float).mul(0.3 * near).mul(height.oneMinus().mul(0.7).add(0.3)), fold = smoothstep(-0.12, 0.12, side).sub(0.5).mul(0.26 * near).add(1);
  const leafy = mix(vTint, vec3(0.2, 0.4, 0.13).mul(atmosphere.verdure), 0.22).mul(mix(vec3(0.8, 0.98, 1.06), vec3(1.2, 1.06, 0.78), own));
  const blade = leafy.mul(height.mul(0.92).add(0.4)).mul(vLook.z.mul(0.4).add(0.84)).mul(fold).add(leafy.add(vec3(0.05, 0.08, 0.03)).mul(rib)).add(vec3(0.09, 0.13, 0.035).mul(atmosphere.verdure).mul(height.pow(3)));
  const grain = detail ? texture(detail, vec2(side.mul(0.5).add(0.5), height)) : undefined;
  const surface = grain ? blade.mul(grain.r.mul(0.8).add(0.6)).mul(grain.a.mul(0.25).add(0.77)) : blade;
  const slope = grain ? side.mul(0.5 * near).add(grain.b.sub(0.5).mul(0.25)) : side.mul(0.5 * near);
  m.colorNode = vec4(mix(surface, season.plume as unknown as Vec3, smoothstep(season.tipsFrom, 1, vLook.x).mul(vLook.w).mul(0.8)), 1);
  m.normalNode = cameraViewMatrix.mul(vec4(vNormal.add(vAcross.mul(slope)).normalize(), 0)).xyz.normalize();
  m.roughnessNode = mix(grain ? grain.g.mul(0.65).add(0.24) : float(0.7), float(0.35), wetness);
  m.glint = mix(float(G.mossShine * 2.6), float(1), wetness.max(atmosphere.stars)) as unknown as Float;
  m.aoNode = height.mul(0.55).add(0.45).mul(vLook.y.mul(0.36).oneMinus());
  m.emissiveNode = vTint.mul(colour(G.leafLightColour)).mul(vLook.y.mul(height.mul(0.7).add(0.3)).mul(G.leafLight * 0.7).mul(atmosphere.daylight))
    .add(mix(vTint, vec3(dot(vTint, vec3(0.3, 0.6, 0.1))), 0.35).mul(vNight).mul(height.mul(1.1).add(0.3)).mul(CONFIG.waves.ground)).add(vTip.mul(smoothstep(0.12, 0.85, vLook.x)));
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = ({ lightDirection, lightColor }) => {
    const glare = dot(positionViewDirection, lightDirection).negate().max(0).pow(4);
    return lightColor.mul(vTint).mul(vec3(1.1, 1.45, 0.6)).mul(height).mul(glare.mul(1.1).add(0.24)).mul(PI_INVERSE);
  };
  return m;
};

/**
 * Clover that covers the ground in patches, small flowers that stand together in drifts, or mushrooms in rings. The geometry comes from
 * grass.ts. Spires and lilies are the tall flowers of the Windmoor. `position` is a corner around the end of the stalk, `aBit` says how far up the stalk it sits (x), how far out in its
 * leaf (y), whether it belongs to a petal (z), and which leaf it is (w).
 */
export const createMeadowMaterial = (shading: PlantShading, o: Ring, kind: 'clover' | 'flower' | 'cap' | 'spire' | 'lily'): TranslucentMaterial => {
  const { atmosphere, wind, noise } = shading, m = new TranslucentMaterial({ metalness: 0, side: DoubleSide }), flower = kind !== 'clover', cap = kind === 'cap', spire = kind === 'spire', grand = spire || kind === 'lily';
  m.name = kind;
  const detail = vegetationTexture('meadow'), vSurface = passed('vec2', 'vMeadowSurface');
  const vNormal = passed('vec3', 'vMeadowNormal'), vTint = passed('vec3', 'vMeadowTint'), vNight = passed('vec3', 'vMeadowNight'), vLook = passed('vec4', 'vMeadowLook');
  const P = cap ? M.caps : spire ? M.spires : grand ? M.lilies : flower ? M.flowers : M.clover;

  m.positionNode = Fn(() => {
    const cell = cellOf(shading, o), { xz, random, ground, moor, fen, fertile, fade } = cell;
    const drifts4 = flower && !cap ? driftsAt(noise, xz as unknown as Vec2).toVar() : null;
    const drift = texture(noise, xz.div(P.patches).add(cap ? 0.83 : flower ? 0.31 : 0.67)).level(int(0)).toVar(), [low, high] = P.where;
    // Mushrooms stand along the lines of the same height in the noise, and those close up to rings.
    const thick = cap ? hill(drift.g.sub((low + high) / 2).div((high - low) / 2) as unknown as Float) : smoothstep(flower ? season.flowers.sub(1).max(0).mul(-0.045).add(low) : low, high, drift.g), here = thick.mul(P.most).add(P.least).mul(cap ? season.caps : flower ? season.flowers : 1).add(flower && !cap ? season.flowers.sub(1).max(0).mul(0.11) : 0).toVar();
    if (grand) here.assign(moor.mul(spire ? drifts4!.x : drifts4!.y).mul(P.most).mul(season.flowers.clamp(0.25, 1.2)));
    else if (kind === 'flower') here.assign(here.max(moor.mul(drifts4!.z).mul(0.95).mul(season.flowers.min(1))));
    const grow = (flower ? smoothstep(0, 0.05, here.sub(random.z)) : step(random.z, here)).mul(smoothstep(0.12, 0.45, fertile)).mul(fade).mul(flower ? 1 : moor.mul(0.8).oneMinus()).mul(touchField.free(xz)).toVar(), out = vec3(xz.x, ground.r.sub(1), xz.y).toVar();
    If(grow.greaterThan(0.001), () => {
      const bit = attr('aBit', 'vec4'), touch = touchField.at(xz).toVar(), bent = touch.xy.length().min(1).toVar(), own = random.w;
      const a = own.mul(6.283), c = cos(a).toVar(), s = sin(a).toVar(), turn = (v: Vec3) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
      const open = flowering.open(xz, random.z as unknown as Float).mul(flower ? 0.4 : 0.15);
      const size = mix(P.size[0], P.size[1], random.x).mul(grow).mul(open.add(1)).mul(flower && !cap ? season.flowers.clamp(1, 1.45) : 1), tall = mix(P.height[0], P.height[1], own).mul(mix(mix(1, P.fen, fen), P.moor, moor)).mul(grow).toVar();
      const gust = wind.gust(xz).toVar(), push = gust.mul(cap ? 0.04 : flower ? 0.24 : 0.5).add(sin(time.mul(flower ? 1.1 : 1.9).add(own.mul(6.283)).add(xz.x)).mul(cap ? 0.01 : 0.05).mul(wind.strength)).mul(bit.x.mul(bit.x)).mul(tall);
      const lean = wind.direction.mul(push).add(touch.xy.mul(bit.x.mul(tall)).mul(0.9)).toVar();
      const n = turn(attr('normal', 'vec3')).normalize().toVar();
      vNormal.assign(n);
      const tone = texture(noise, xz.div(29)).level(int(0)).b.add(own.sub(0.5).mul(0.24)).toVar(), petals = P.colours.map(colour);
      const own4 = grand ? drifts4!.w.add(own.sub(0.5).mul(0.15)).toVar() : tone, petal = grand ? petals.slice(1).reduce((mixed, c, i) => mix(mixed, c, smoothstep([0.44, 0.52, 0.6][i] - 0.012, [0.44, 0.52, 0.6][i] + 0.012, own4)) as unknown as Vec3, petals[0]) : mix(mix(petals[0], petals[1], smoothstep(0.42, 0.5, tone)), petals[2], smoothstep(0.56, 0.62, tone));
      vTint.assign(mix(greenOf(shading, cell).mul(flower ? 0.9 : 1.5).add(flower ? vec3(0) : vec3(0.03, 0.06, 0.012).mul(atmosphere.verdure)), petal, bit.z));
      if (!cap) vTint.assign(mix(vTint, season.white, season.rime.mul(bit.y).mul(own.mul(0.5).add(0.3))));
      vLook.assign(vec4(bit.y, ground.a, bit.z, own));
      if (detail) vSurface.assign(attr('aSurface', 'vec2'));
      const glow = nightHue(xz.x as unknown as Float, ground.r, shadeOf(xz, own as unknown as Float)).mul(breathe(time as unknown as Float, random.z as unknown as Float)).mul(atmosphere.stars).mul(bit.z).mul(open.mul(2).add(1)).mul(grand ? gust.mul(1.5).add(0.35) : 1).mul(P.glow);
      vNight.assign(lightOn(shading, cell, touch.w as unknown as Float).mul(vTint).mul(CONFIG.waves.ground).mul(1.2).add(glow));
      normalLocal.assign(n);
      out.assign(vec3(xz.x, ground.r.sub(0.01).add(bit.x.mul(tall).mul(bent.mul(0.72).oneMinus())), xz.y).add(turn(positionGeometry).mul(size)).add(vec3(lean.x, push.mul(-0.3), lean.y)));
    });
    return out;
  })();

  const far = within(vLook.x as unknown as Float), petal = within(vLook.z as unknown as Float), own = within(vLook.w as unknown as Float);
  // Clover wears a pale band, and is darker where its leaves meet. Flowers have a warm heart.
  const green = vTint.mul(far.mul(0.55).add(0.6)).mul(own.mul(0.3).add(0.85)).add(flower ? vec3(0) : vTint.add(vec3(0.05, 0.07, 0.04)).mul(hill(far.sub(0.52).div(0.12) as unknown as Float).mul(0.5)));
  // A mushroom is deep in colour on top and nearly white at its rim, its gills and its stalk.
  const bright = cap ? mix(vTint.mul(0.85), vec3(0.93, 0.95, 0.9), smoothstep(0.62, 1.02, far).mul(0.75).max(smoothstep(0.44, 0.42, far))) : spire ? mix(vTint.mul(0.62), mix(vTint, vec3(1), 0.16), far) : mix(colour(grand ? M.lilies.heart : M.heart), vTint.mul(far.mul(0.25).add(0.75)), smoothstep(grand ? 0.1 : 0.2, grand ? 0.42 : 0.36, far));
  const grain = detail ? texture(detail, vSurface.clamp(0, 1)) : undefined;
  const base = flower ? mix(green, bright, petal) : green;
  const variation = grain ? mix(float(1), grain.r.mul(0.85).add(0.58).mul(grain.a.mul(0.2).add(0.82)), flower ? float(0.45) : float(0.85)) : float(1);
  m.colorNode = vec4(grain ? base.mul(variation) : base, 1);
  m.normalNode = cameraViewMatrix.mul(vec4(vNormal.normalize(), 0)).xyz.normalize();
  m.roughnessNode = mix(grain ? grain.g.mul(0.55).add(0.36) : float(0.65), float(0.35), wetness);
  m.glint = mix(float(G.mossShine * 2.6), float(1), wetness.max(atmosphere.stars)) as unknown as Float;
  m.aoNode = mix(float(0.75), float(1), petal).mul(vLook.y.mul(0.36).oneMinus());
  m.emissiveNode = vTint.mul(colour(G.leafLightColour)).mul(vLook.y.mul(G.leafLight * 0.6).mul(atmosphere.daylight)).add(vNight.mul(cap ? far.pow(3).mul(1.1).add(0.12) : far.mul(0.8).add(0.2)));
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = ({ lightDirection, lightColor }) => {
    const glare = dot(positionViewDirection, lightDirection).negate().max(0).pow(4);
    return lightColor.mul(vTint).mul(glare.mul(0.9).add(flower ? 0.3 : 0.18)).mul(PI_INVERSE);
  };
  return m;
};
