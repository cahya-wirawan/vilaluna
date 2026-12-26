import { Color, DoubleSide, Vector3, type DataTexture, type Node } from 'three/webgpu';
import {
  attribute, cameraPosition, cameraViewMatrix, cos, cross, dot, exp, float, Fn, If, instanceIndex, int, mix, normalLocal, normalView, output,
  positionGeometry, positionViewDirection, positionWorld, property, screenUV, sin, smoothstep, step, texture, uniform, uint, uv, varying, varyingProperty, vec2, vec3, vec4, viewportSharedTexture, hash,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { Atmosphere } from './atmosphere.ts';
import { quality } from '../core/quality.ts';
import type { GardenMap } from './gardenMap.ts';
import { wetness } from './groundMaterial.ts';
import { LAYERS, type GroundTextures } from './groundTextures.ts';
import { flowering } from './flowering.ts';
import { humField } from './humField.ts';
import { lightRings } from './lightRings.ts';
import type { LightWaves } from './lightWaves.ts';
import { mapUv } from './mapUv.ts';
import { breathe, nightHue, shadeOf } from './night.ts';
import { inFen, onMoor, regional } from './regions.ts';
import { touchField } from './touchField.ts';
import { touchLight } from './touchLight.ts';
import { TranslucentMaterial } from './translucent.ts';
import type { Wind } from './wind.ts';
import { worldTime as time } from './worldTime.ts';
import { hill } from './shared.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;

const F = CONFIG.forest;
/** The rim of a leaf, as the shader counts it from the stalk. The outlines in plantField.ts end here. */
const LEAF_RIM = 1.09;
const PI_INVERSE = 1 / Math.PI;
export const colour = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
export const attr = <T extends 'vec2' | 'vec3' | 'vec4'>(name: string, type: T) => attribute(name, type) as unknown as Node<T>;
/**
 * Smooth edges are sampled at the middle of a pixel, even where that lies outside a leaf seen nearly edge-on. Whatever is handed
 * from the corners to the pixels then runs far past its range, and `rim³` turns into a white spark that lasts one frame. So
 * everything that light depends on is held within what the corners can really say.
 */
export const within = <T extends Float | Vec3>(v: T, most = 1): T => (v as unknown as Float).clamp(0, most) as unknown as T;

export const passed = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(type: T, name: string) => varyingProperty(type, name) as unknown as Node<T> & { assign(v: unknown): void };

export interface PlantShading {
  atmosphere: Atmosphere;
  wind: Wind;
  noise: DataTexture;
  maps: GroundTextures;
  field: DataTexture;
  waves: LightWaves;
  garden: GardenMap;
}

/** Where the leaves are heading: two trackers follow the sun at different speeds, and every leaf mixes its own. */
export const leafLight = {
  quick: uniform(new Vector3(0, 1, 0)),
  slow: uniform(new Vector3(0, 1, 0)),
  /** 1 by day. At night leaves relax to the way they grew. */
  amount: uniform(1),
  update(sun: Vector3, seconds: number): void {
    const [a, b] = F.leafTurnSeconds;
    this.quick.value.lerp(sun, 1 - Math.exp(-seconds / a)).normalize();
    this.slow.value.lerp(sun, 1 - Math.exp(-seconds / b)).normalize();
    this.amount.value = Math.min(1, Math.max(0, (sun.y + 0.05) / 0.2));
  },
};

/** Unpacks the per-plant data written by PlantField, and turns local vectors into world ones. */
export const instance = () => {
  const place = attr('iPlace', 'vec4').toVar(), form = attr('iForm', 'vec4').toVar(), more = attr('iMore', 'vec4').toVar();
  const c = cos(place.w).toVar(), s = sin(place.w).toVar();
  const turn = (v: Vec3) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
  const rest = (local: Vec3) => turn(vec3(local.x.add(local.y.mul(more.z)), local.y.mul(form.y), local.z).mul(form.x)).add(place.xyz);
  return { place, form, more, turn, rest, height: more.x, individual: more.y, scale: form.x, hue: form.z, sky: form.w };
};

/** Night light inside a plant, worked out per vertex. A varying of its own keeps it out of the shadow passes. */
export const lit = (waves: LightWaves, stars: Float): Vec3 => varying(Fn(() => {
  const it = instance(), at = it.rest(positionGeometry).toVar(), along = at.sub(it.place.xyz).length().toVar(), tall = step(4.2, it.height).toVar();
  const sung = humField.open(it.place.xz, it.individual).mul(tall.oneMinus()).mul(stars.mul(0.8).add(0.2)).mul(CONFIG.hum.glow);
  const stepped = touchField.at(it.place.xz, tall.oneMinus()).w.mul(waves.amount);
  return waves.within(it.place.xz, along, it.individual).mul(mix(CONFIG.waves.undergrowth, 1, tall)).add(colour(CONFIG.hum.colour).mul(sung)).add(colour(CONFIG.floor.print.colour).mul(stepped))
    .add(touchLight.tree(it.place.xz, along, at, waves, mix(colour(CONFIG.touch.sap), nightHue(it.place.x, it.place.y, shadeOf(it.place.xz, it.individual)).mul(1.5), inFen(it.place.y).max(onMoor(it.place.x, it.place.y)))).mul(tall)).add(touchLight.flower(it.place.xz).mul(tall.oneMinus()).mul(stars.mul(0.85).add(0.15)))
    .add(lightRings.at(at).mul(CONFIG.rings.plants));
})()) as unknown as Vec3;

/** The light a plant makes by itself after dark. The wood of the hero tree is left out: it has its amber sap. `share`: how much this part of it glows. */
export const ownLight = (stars: Float, share: () => Float, wood = false): Vec3 => varying(Fn(() => {
  const out = vec3(0).toVar();
  If(stars.greaterThan(0.01), () => {
    const it = instance(), great = step(15, it.height).mul(inFen(it.place.y).oneMinus());
    const hue = nightHue(it.place.x, it.place.y, shadeOf(it.place.xz, it.individual));
    out.assign((wood ? hue.mul(great.oneMinus()) : hue).mul(breathe(time, it.individual)).mul(share()).mul(stars));
  });
  return out;
})()) as unknown as Vec3;

/** Emerald to green to lime along the plant's own hue. The accent is only for the few at the very end. */
const palette = (hue: Float) => mix(mix(mix(colour(F.leaf.emerald), colour(F.leaf.green), smoothstep(0, 0.34, hue)), colour(F.leaf.lime), smoothstep(0.3, 0.72, hue)), colour(F.leaf.accent), smoothstep(0.8, 0.9, hue));

/** Plants leave a zero in the picture's unused alpha, so water behind them doesn't bend them into its own refraction. */
export const standsClear = vec4(output.rgb, 0);

/** Light through a thin leaf: soft from behind, with a brighter glow when looking toward the sun. */
export const thin = (tint: Vec3, amount: number) => ({ lightDirection, lightColor }: { lightDirection: Vec3; lightColor: Vec3 }) => {
  const behind = dot(normalView, lightDirection).negate().max(0);
  const glare = dot(positionViewDirection, lightDirection).negate().max(0).pow(6);
  return lightColor.mul(tint).mul(behind.mul(0.8).add(glare.mul(behind.mul(1.6).add(0.12)))).mul(amount * PI_INVERSE);
};

// ---------------------------------------------------------------- leaves

/** Every leaf in the world. Geometry holds only anchors and fan coordinates; the shader builds the leaf. */
export const createLeafMaterial = ({ atmosphere, wind, waves }: PlantShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'leaf';
  const vNormal = passed('vec3', 'vLeafNormal'), vSide = passed('vec3', 'vLeafSide'), vFan = passed('vec2', 'vLeafFan'), vLook = passed('vec4', 'vLeafLook');

  m.positionNode = Fn(() => {
    const it = instance(), stemAo = attr('aStem', 'vec4'), leaf = attr('aLeaf', 'vec4').toVar(), fan = attr('aFan', 'vec2').toVar();
    const random = leaf.y, small = step(it.height, 4.2).toVar(), touched = touchLight.open(it.place.xz).mul(small).toVar(), fold = touchField.at(it.place.xz, small).z.mul(touched.min(1).oneMinus()).toVar(), rest = touchField.gather(it.rest(positionGeometry), it.place.xyz, it.height, fold).toVar();
    const gust = wind.gust(rest.xz).toVar();
    const anchor = wind.sway({ rest, root: it.place.xyz, height: it.height, flex: leaf.z, phase: leaf.w, individual: it.individual, gust });

    // Turn toward the light, each leaf at its own pace and by its own amount.
    const light = mix(leafLight.quick, leafLight.slow, random);
    const eager = random.mul(7.31).fract().mul(0.55).add(0.45).mul(F.leafTurn).mul(leafLight.amount);
    const face = mix(it.turn(attr('normal', 'vec3')), light, eager).normalize().toVar();
    const stem = it.turn(stemAo.xyz).toVar();
    stem.assign(stem.sub(face.mul(dot(stem, face))).normalize());
    // A hum opens small plants: petals fold back like an opening hand, leaves lift and spread. On one rare night all of them do.
    // Someone brushing past makes them fold: each leaf lifts and closes like a fan.
    const open = humField.open(it.place.xz, it.individual).max(flowering.open(it.place.xz, it.individual)).mul(small).mul(fold.oneMinus()).max(touched).toVar(), petal = step(0.96, random).toVar(), lift = open.mul(mix(0.26, 1.05, petal)).add(fold.mul(1.05)).toVar();
    const lifted = stem.mul(cos(lift)).add(face.mul(sin(lift))).toVar();
    face.assign(face.mul(cos(lift)).sub(stem.mul(sin(lift))));
    stem.assign(lifted);
    const across = cross(stem, face).toVar();

    const a = wind.flutter(random, gust).toVar();
    const tilted = face.mul(cos(a)).add(across.mul(sin(a))).toVar();
    across.assign(cross(stem, tilted));

    // A shallow shell: edges lift, the outer rim droops.
    const cup = fan.x.mul(fan.x).mul(0.55).sub(fan.y.mul(fan.y).mul(0.2));
    const slopeX = fan.x.mul(1.1), slopeY = fan.y.mul(-0.4);
    const n = tilted.sub(across.mul(slopeX)).sub(stem.mul(slopeY)).normalize().toVar();
    const size = leaf.x.mul(it.scale).mul(open.mul(mix(0.1, 0.42, petal)).add(1)), shut = fold.mul(0.74).oneMinus();

    vNormal.assign(n);
    vSide.assign(across);
    vFan.assign(fan);
    const rare = step(1 - F.leaf.accentShare, it.individual).mul(small);
    vLook.assign(vec4(mix(it.hue, 1, rare), random, stemAo.w, it.sky));
    // Shadow lookups are nudged along this normal, so it always faces the sun.
    normalLocal.assign(n.mul(step(0, dot(n, atmosphere.lampDirection)).mul(2).sub(1)));
    return anchor.add(across.mul(fan.x.mul(shut)).add(stem.mul(fan.y)).add(tilted.mul(cup)).mul(size));
  })();

  const outNormal = property('vec3', 'leafNormalOut'), outThrough = property('vec3', 'leafThrough'), outNight = property('vec3', 'leafNight'), outRim = property('float', 'leafRim');
  m.colorNode = Fn(() => {
    const hue0 = vLook.x, random = vLook.y, fan = vFan;
    const toEye = cameraPosition.sub(positionWorld).toVar(), range = toEye.length().toVar();
    const fine = smoothstep(4, 15, range).oneMinus();
    const q = fan.sub(vec2(0, 0.16)), spread = within(q.length().div(0.82) as Float, LEAF_RIM).toVar();
    // Pleats run from the stalk to the rim, like the ribs of a folding fan.
    const angle = q.x.div(q.y.abs().add(q.length()).max(0.02)); // half-angle tangent, cheaper than atan
    const pleat = sin(angle.mul(46)).toVar();

    const petal = step(0.96, random).toVar();
    const jitter = random.mul(3.7).fract().sub(0.5);
    const hue = hue0.add(jitter.mul(0.22)).add(spread.mul(0.1)).clamp(0, 1);
    const base = palette(hue).toVar();
    base.assign(mix(base, mix(vec3(0.95, 0.8, 0.68), colour(F.leaf.accent), smoothstep(0.35, 1, spread).mul(0.75)), petal));
    const shade = spread.mul(0.55).add(0.62).mul(random.mul(0.35).add(0.82));
    const rib = pleat.mul(fine).mul(0.13).add(1);
    const rim = smoothstep(0.86, 1, spread).mul(0.35);
    const albedo = mix(base.mul(shade).mul(rib), vec3(0.74, 0.88, 0.5), rim.mul(0.5));

    // Glow through the blade: fresher than the surface colour, darker along the ribs.
    outThrough.assign(mix(base, base.mul(colour(F.leaf.through)).mul(2.1), 0.7).mul(spread.mul(0.5).add(0.7)).mul(rib.mul(1.6).sub(0.6)));

    // Light of the waves runs along the ribs and gathers at the rim. Blossoms hold more of it.
    outNight.assign(mix(vec3(1), base.mul(2.4), 0.45).mul(spread.mul(spread).mul(0.8).add(0.12)).mul(rib.mul(3).sub(2).max(0.15)).mul(random.mul(5.3).fract().mul(0.8).add(0.6)).mul(petal.mul(2).add(1)));

    // Its own light sits in the ribs and at the rim, and leaves the blade between them dark.
    outRim.assign(spread.pow(3).mul(1.1).add(pleat.mul(0.5).add(0.5).pow(4).mul(fine).mul(spread.oneMinus().max(0).mul(0.9).add(0.25))).add(petal.mul(0.8)).add(0.05));

    const n = vNormal.normalize().add(vSide.mul(cos(angle.mul(46)).mul(fine).mul(0.22))).toVar();
    outNormal.assign(n.mul(step(0, dot(n, toEye)).mul(2).sub(1)).normalize());
    return vec4(albedo, 1);
  })();
  m.normalNode = cameraViewMatrix.mul(vec4(outNormal, 0)).xyz.normalize();
  m.roughnessNode = mix(float(0.52), float(0.2), wetness);
  m.aoNode = vLook.z.mul(vLook.w.mul(0.75).add(0.25));
  // Some leaves of every plant hold a light of their own, a few of them much more than the rest.
  const own = ownLight(atmosphere.stars as unknown as Float, () => {
    const leaf = attr('aLeaf', 'vec4'), small = step(attr('iMore', 'vec4').x, 4.2);
    const usual = smoothstep(0.45, 1, leaf.y.mul(9.17).fract()).mul(1.25).add(small.mul(0.35)).add(0.06).mul(mix(CONFIG.night.leaf, CONFIG.night.undergrowth, small));
    // On the night of the flowers all leaves shine more, and the petals most of all.
    const B = CONFIG.wonders.bloom, open = flowering.open(attr('iPlace', 'vec4').xz, attr('iMore', 'vec4').y);
    return usual.mul(open.mul(B.leaves).add(1)).add(open.mul(step(0.96, leaf.y)).mul(B.petals)) as unknown as Float;
  });
  m.emissiveNode = lit(waves, atmosphere.stars as unknown as Float).mul(outNight).mul(CONFIG.waves.leaf).add(own.mul(outRim));
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.12));
  m.transmission = thin(outThrough, F.leaf.translucency);
  m.outputNode = standsClear;
  return m;
};

// ---------------------------------------------------------------- bark

/**
 * Glass bark. The scan gives ridges and cracks; below them lies a second, deeper layer where sap
 * rises. It shifts with the viewing angle, which is what makes the surface read as clear.
 */
export const createBarkMaterial = ({ atmosphere, wind, maps, waves }: PlantShading, refraction = quality.refraction): TranslucentMaterial => {
  const B = F.bark, m = new TranslucentMaterial({ metalness: 0 });
  m.name = 'bark';
  const vNormal = passed('vec3', 'vBarkNormal'), vAlong = passed('vec3', 'vBarkAlong'), vWood = passed('vec4', 'vBarkWood'), vLook = passed('vec4', 'vBarkLook');

  m.positionNode = Fn(() => {
    const it = instance(), along = attr('aAlong', 'vec4'), wood = attr('aWood', 'vec3'), sway = attr('aSway', 'vec2');
    const small = step(it.height, 4.2), fold = touchField.at(it.place.xz, small).z.mul(touchLight.open(it.place.xz).min(1).oneMinus());
    const rest = touchField.gather(it.rest(positionGeometry), it.place.xyz, it.height, fold).toVar(), gust = wind.gust(rest.xz).toVar();
    const n = it.turn(attr('normal', 'vec3')).normalize().toVar();
    vNormal.assign(n);
    vAlong.assign(it.turn(along.xyz));
    vWood.assign(vec4(wood.x, wood.y.mul(it.scale), wood.z.div(it.scale), along.w));
    vLook.assign(vec4(it.hue, it.individual, it.sky, positionGeometry.y.div(it.height)));
    normalLocal.assign(n);
    return wind.sway({ rest, root: it.place.xyz, height: it.height, flex: sway.x, phase: sway.y, individual: it.individual, gust });
  })();

  const outNormal = property('vec3', 'barkNormalOut'), outRough = property('float', 'barkRough'), outGlow = property('vec3', 'barkGlow'), outSap = property('vec3', 'barkSap'), outAo = property('float', 'barkAo');
  const layer = int(LAYERS.indexOf('bark')), own = ownLight(atmosphere.stars as unknown as Float, () => float(CONFIG.night.sap), true), night = lit(waves, atmosphere.stars as unknown as Float).add(own);

  m.colorNode = Fn(() => {
    const flow = vWood.x, radius = vWood.y, density = vWood.z;
    const n = vNormal.normalize().toVar(), t = vAlong.normalize().toVar(), b = cross(n, t).normalize().toVar();
    const toEye = cameraPosition.sub(positionWorld).toVar(), range = toEye.length().toVar(), v = toEye.div(range).toVar();
    const facing = dot(v, n).max(0.02).toVar();

    const at = uv();
    const scan = texture(maps.albedoHeight, at).depth(layer).toVar() as unknown as Vec4;
    const surface = texture(maps.surface, at).depth(layer).toVar() as unknown as Vec4;
    const relief = smoothstep(0.004, 0.03, radius).toVar(); // twigs are plain glass
    const crack = smoothstep(0.3, 0.72, scan.a).oneMinus().mul(relief).toVar();

    // Look past the surface. Threads of sap lie at three depths and slide against the bark, and
    // against each other, as the view moves. Beads of brighter sap travel up along them.
    const slide = vec2(dot(v, b), dot(v, t)).div(facing.max(0.3)).mul(float(B.sapDepth).min(radius.mul(0.55))).toVar();
    const clock = time.mul(B.sapSpeed).toVar(), width = radius.mul(0.16).clamp(0.0025, 0.017).toVar();
    const sap = float(0).toVar(), halo = float(0).toVar();
    for (let k = 0; k < 3; k++) {
      const depth = 0.4 + k * 0.7, y = flow.sub(slide.y.mul(depth)).toVar();
      const path = sin(y.mul(0.62).add(k * 2.1)).mul(0.13).add(sin(y.mul(1.9).add(k * 4.3)).mul(0.045)).add(k / 3);
      const away = at.x.sub(slide.x.mul(density).mul(depth)).sub(path).add(0.5).fract().sub(0.5).abs().div(density).toVar();
      const bead = sin(y.mul(1.7 - k * 0.3).sub(clock.mul((1.7 - k * 0.3) * (1 + k * 0.35))).add(vLook.y.mul(20)).add(k * 1.7)).mul(0.5).add(0.5).pow(7).toVar();
      const w = width.mul(bead.mul(0.9).add(0.75 + k * 0.25));
      sap.addAssign(hill(away.div(w)).mul(bead.mul(1.6).add(0.5)).mul(1 - k * 0.2));
      halo.addAssign(exp(away.div(w).mul(-0.24)).mul(bead.mul(0.75).add(0.16)));
    }
    const sapColour = mix(colour(B.sapDeep), colour(B.sap), smoothstep(0.05, 0.9, sap)).toVar();

    // Clear glass: the scene behind, bent by the surface and tinted by the thickness it crosses.
    const bump = surface.xy.mul(2).sub(1).mul(relief).toVar();
    const bent = n.add(b.mul(bump.x.mul(0.3))).add(t.mul(bump.y.mul(0.3))).normalize().toVar();
    const thick = radius.mul(facing.mul(1.7).add(0.35)).add(smoothstep(0.02, 0.12, radius).mul(0.2)).toVar();
    const tint = exp(vec3(...B.absorption).mul(thick).negate()).toVar();
    // Strong enough to flip the picture left to right, as a glass rod does. Half as much would smear it into bands.
    const shift = cameraViewMatrix.mul(vec4(bent, 0)).xy.mul(vec2(-1, 1)).mul(radius.add(0.05).div(range).clamp(0, 0.24));
    const behind = refraction
      ? (viewportSharedTexture(screenUV.add(shift).clamp(0.002, 0.998)).rgb as unknown as Vec3)
      : atmosphere.radiance(vec3(v.x.negate().sub(bent.x.mul(0.7)), v.y.negate().add(0.2).max(0.03), v.z.negate().sub(bent.z.mul(0.7))).normalize()).mul(0.75);
    const edge = facing.oneMinus().max(0).pow(4).toVar();
    const lens = behind.mul(tint).mul(edge.mul(0.85).oneMinus()).mul(crack.mul(0.12).add(0.88));

    const open = vWood.w.mul(vLook.z.mul(0.8).add(0.2)).toVar();
    const inside = vWood.w.mul(facing.mul(0.5).add(0.5));
    const glass = colour(B.glass), ridge = colour(B.ridge);
    outSap.assign(glass.mul(tint.mul(0.7).add(0.3)).mul(0.34).add(sapColour.mul(sap.mul(2.4).add(halo.mul(0.62)))).mul(inside));
    outGlow.assign(lens.mul(B.clarity).add(sapColour.mul(sap.add(halo.mul(0.3))).mul(inside).mul(B.innerGlow)));
    // The waves rise in the sap first, and a little in the glass around it.
    outGlow.addAssign(night.mul(sap.mul(1.5).add(halo.mul(0.85)).add(0.16)).mul(facing.mul(0.6).add(0.4)).mul(CONFIG.waves.bark));
    outAo.assign(surface.w.mul(0.6).add(0.4).mul(open));

    const bend = bump.mul(smoothstep(6, 34, range).oneMinus().mul(0.85).add(0.25));
    outNormal.assign(n.add(b.mul(bend.x)).add(t.mul(bend.y)).normalize());
    outRough.assign(mix(float(0.14), surface.z.mul(0.42), relief.mul(0.5)).add(crack.mul(0.14)).add(smoothstep(8, 50, range).mul(0.16)).sub(wetness.mul(0.1)).clamp(0.12, 0.9));
    // Only a thin frost on the ridges scatters light at the surface.
    const grey = dot(scan.rgb, vec3(0.3, 0.59, 0.11));
    return vec4(ridge.mul(grey.mul(1.2).add(0.05)).mul(crack.oneMinus().mul(relief).mul(0.85).add(0.2)), 1);
  })();
  m.normalNode = cameraViewMatrix.mul(vec4(outNormal, 0)).xyz.normalize();
  m.roughnessNode = outRough;
  m.emissiveNode = outGlow;
  m.aoNode = outAo;
  m.outputNode = standsClear;
  // A glass limb doesn't shade itself: look for blockers beyond its own thickness.
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(vWood.y.mul(2.1).add(0.04)));
  m.transmission = ({ lightDirection, lightColor }) => {
    const facing = dot(normalView, lightDirection);
    const inside = facing.mul(0.5).add(0.5).pow(2).mul(0.55); // sunlight entering near the viewer's side
    const across = facing.negate().max(0).pow(2).mul(1.5); // glass gathers light on the side away from the sun
    const glare = dot(positionViewDirection, lightDirection.add(normalView.mul(0.35)).normalize()).negate().max(0).pow(4).mul(1.7);
    return lightColor.mul(outSap).mul(inside.add(across).add(glare)).mul(B.translucency * PI_INVERSE);
  };
  return m;
};

// ---------------------------------------------------------------- grass

/**
 * Soft tufts around the player. They live on an endless grid: the shader derives each tuft from its
 * world cell, so they never pop or slide, and nothing is stored or uploaded per tuft.
 */
export const createGrassMaterial = ({ atmosphere, wind, noise, field, waves, garden }: PlantShading, o: { side: number; spacing: number; from: number; to: number; centre: Node<'vec2'> }): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'grass';
  const G = CONFIG.ground, vNormal = passed('vec3', 'vGrassNormal'), vLook = passed('vec4', 'vGrassLook'), vTint = passed('vec3', 'vGrassTint'), vNight = passed('vec3', 'vGrassNight'), vTip = passed('vec3', 'vGrassTip');

  m.positionNode = Fn(() => {
    const index = int(instanceIndex), cell = vec2(float(index.mod(int(o.side))), float(index.div(int(o.side)))).sub(o.side / 2).add(o.centre).toVar();
    const seed = uint(cell.x.add(4096)).mul(uint(8192)).add(uint(cell.y.add(4096))).toVar();
    const r1 = hash(seed), r2 = hash(seed.add(uint(77777777))), r3 = hash(seed.add(uint(133333333))), r4 = hash(seed.add(uint(211111111)));
    const xz = cell.add(vec2(r1, r2)).mul(o.spacing).toVar();
    const ground = garden.lawn(texture(field, mapUv(xz)).level(int(0)) as unknown as Vec4, xz).toVar() as unknown as Vec4, moor = onMoor(xz.x, ground.r).toVar(), fen = inFen(ground.r).toVar();
    const lawn = step(garden.level - 2, ground.r).mul(garden.aloft).toVar(); // in the garden aloft it grows thick everywhere

    // The same noise that paints moss on the ground decides where tufts grow, and their hue.
    const wide = texture(noise, xz.div(71)).level(int(0)).toVar(), mid = texture(noise, xz.div(19).add(wide.rg.mul(0.4))).level(int(0)).toVar();
    const moss = smoothstep(0.36, 0.6, wide.r.mul(0.5).add(mid.g.mul(0.3)).add(ground.b.mul(0.2)).add(G.mossCover).add(moor.mul(0.2)));
    const fertile = ground.g.mul(moss.max(lawn).mul(0.96).add(0.04)).toVar();
    const range = xz.sub(cameraPosition.xz).length().toVar();
    const fade = smoothstep(o.to * 0.72, o.to, range).oneMinus().mul(o.from > 0 ? smoothstep(o.from * 0.8, o.from, range) : float(1));
    const grow = step(r3.mul(0.92).add(0.04), fertile).mul(fade).mul(fertile.mul(0.5).add(0.5)).toVar();

    const blade = attr('aBlade', 'vec4'); // x sideways, y height 0..1, z outward, w blade angle
    const touch = touchField.at(xz).toVar(), bent = touch.xy.length().min(1).toVar();
    const a = blade.w.add(r4.mul(6.283)), dir = vec2(cos(a), sin(a)).toVar();
    const tall = mix(0.55, 1.35, r2.mul(r4).add(mid.r.mul(0.4))).mul(F.grass.height).mul(mix(mix(1, F.grass.fen, fen), F.grass.moor, moor)).mul(grow).toVar();
    const up = blade.y, out = blade.z.mul(moor.mul(0.7).oneMinus()).add(up.mul(up).mul(mix(0.62, 0.34, moor.max(fen.mul(0.6))))).mul(tall).toVar();
    const gust = wind.gust(xz), push = gust.mul(0.62).add(sin(time.mul(2.3).add(r1.mul(6.283)).add(xz.x)).mul(0.07).mul(wind.strength)).mul(up.mul(up)).mul(tall);
    const flat = dir.mul(out).add(vec2(dir.y.negate(), dir.x).mul(blade.x.mul(grow).mul(mix(1, 0.62, moor.max(fen.mul(0.7)))))).add(wind.direction.mul(push).mul(bent.oneMinus())).add(touch.xy.mul(up.mul(tall)).mul(0.95));

    const n = vec3(dir.x.mul(0.45), 1, dir.y.mul(0.45)).normalize();
    vNormal.assign(n);
    // On the moor the plumes catch the light as a gust bends them, so waves run through the grass.
    vLook.assign(vec4(up, ground.a, r1, moor.mul(gust.mul(0.75).add(0.35))));
    vNight.assign(waves.around(xz, 0).add(lightRings.at(vec3(xz.x, ground.r, xz.y)).mul(CONFIG.rings.ground)).add(colour(CONFIG.hum.colour).mul(humField.passing(xz)).mul(atmosphere.stars.mul(0.7).add(0.3)).mul(CONFIG.hum.ring)).add(colour(CONFIG.floor.print.colour).mul(touch.w.mul(waves.amount))));
    const light = smoothstep(0.46, 0.68, wide.g.mul(0.6).add(mid.r.mul(0.4))).toVar();
    vTint.assign(regional(mix(colour(G.mossDeep), colour(G.mossFresh), light), light, fen.max(lawn.mul(0.45)), moor));
    // At night some tufts carry a light in their tips. On the moor a gust wakes more of them. They come and go softly: a light that
    // is simply switched on and off looks like flicker once a whole meadow does it. On the night of the flowers most of them do.
    const own = r1.mul(7.13).fract().sub(mix(0.8, 0.62, fen.max(lawn))).toVar(), open = flowering.open(xz, r3).toVar(), more = CONFIG.wonders.bloom, awake = step(0, own).max(smoothstep(0, 0.4, own.add(gust.mul(0.55))).mul(moor)).max(smoothstep(0, 0.1, own.add(open.mul(more.tips))).mul(open)).mul(breathe(time, r3)).mul(open.mul(more.tipGlow).add(1));
    vTip.assign(nightHue(xz.x, ground.r, shadeOf(xz, r4)).mul(awake).mul(atmosphere.stars).mul(CONFIG.night.grass));
    normalLocal.assign(n);
    return vec3(xz.x.add(flat.x), ground.r.sub(0.02).add(up.mul(tall).mul(up.mul(0.22).oneMinus()).mul(bent.mul(0.76).oneMinus())).sub(push.mul(bent.oneMinus()).mul(0.35)), xz.y.add(flat.y));
  })();

  const leafy = mix(vTint, vec3(0.2, 0.4, 0.13), 0.22), height = within(vLook.x as Float);
  const blade = leafy.mul(height.mul(0.92).add(0.42)).mul(vLook.z.mul(0.5).add(0.8)).add(vec3(0.06, 0.1, 0.03).mul(height.pow(3)));
  m.colorNode = vec4(mix(blade, colour(F.grass.plume), smoothstep(0.45, 1, vLook.x).mul(vLook.w).mul(0.8)), 1);
  m.normalNode = cameraViewMatrix.mul(vec4(vNormal.normalize(), 0)).xyz.normalize();
  m.roughnessNode = mix(float(0.75), float(0.35), wetness);
  m.aoNode = height.mul(0.5).add(0.5).mul(vLook.y.mul(0.36).oneMinus());
  m.emissiveNode = vTint.mul(colour(G.leafLightColour)).mul(vLook.y.mul(height.mul(0.7).add(0.3)).mul(G.leafLight * 0.7).mul(atmosphere.daylight))
    .add(mix(vTint, vec3(dot(vTint, vec3(0.3, 0.6, 0.1))), 0.35).mul(vNight).mul(height.mul(1.1).add(0.3)).mul(CONFIG.waves.ground)).add(vTip.mul(smoothstep(0.35, 1, vLook.x)));
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = ({ lightDirection, lightColor }) => {
    const glare = dot(positionViewDirection, lightDirection).negate().max(0).pow(4);
    return lightColor.mul(vTint).mul(vec3(1.1, 1.45, 0.6)).mul(height).mul(glare.mul(0.9).add(0.16)).mul(PI_INVERSE);
  };
  return m;
};

