import { fibres, skinDetail } from './surfaceGrain.ts';
import { DoubleSide, type Node } from 'three/webgpu';
import {
  atan, cameraPosition, cameraViewMatrix, cos, dot, float, Fn, fwidth, If, mix, normalLocal, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, vec3, vec4,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import { wetness } from './groundMaterial.ts';
import { flowering } from './flowering.ts';
import { hull } from './hull.ts';
import { humField } from './humField.ts';
import { breathe, nightHue, shadeOf } from './night.ts';
import { attr, colour, instance, lit, passed, standsClear, thin, within, woken, type PlantShading } from './plantMaterials.ts';
import { noteLight } from './plantNote.ts';
import { paintMap } from './leafPaint.ts';
import { season } from './season.ts';
import { touchField } from './touchField.ts';
import { touchLight } from './touchLight.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

type Float = Node<'float'>;
type Vec3 = Node<'vec3'>;
const K = CONFIG.forest.skin, { paint: PAINT, bud: BUD } = CONFIG.ownLeaf;
/** Where the ribs of a parasol leaf meet, as it has been grown in tools/membranes.ts. */
const HEART = vec3(0.1, 2.77, 0.16);

/**
 * A parasol leaf on its way from a bud to an open leaf. Its ribs bend upward from the heart to the rim, and while it is still rolled up it
 * is folded and wound like the bud of a bindweed. `roll`: 1 it is a bud, 0 it is open.
 */
const furl = (at: Vec3, n: Vec3, roll: Float): { at: Vec3; n: Vec3 } => {
  const from = at.sub(HEART).toVar(), r = from.xz.length().max(1e-4).toVar(), v = r.div(PAINT.radius).toVar(), a = atan(from.x, from.z.add(1e-5)).toVar(), tight = roll.mul(roll).toVar();
  // The heart rises first, and the rim follows, so that halfway it is a funnel. Each rib is part of a circle.
  const heart = smoothstep(0, 0.75, roll).mul(BUD.heart).toVar(), more = smoothstep(0.25, 1, roll).mul(BUD.rim).sub(heart).mul(v).toVar(), middle = heart.add(more.mul(0.5)).toVar(), half = more.mul(0.5), long = r.mul(half.mul(half).div(6).oneMinus());
  const fold = a.mul(BUD.folds).toVar(), out = long.mul(cos(middle)).max(tight.mul(0.012)).mul(cos(fold).mul(tight).mul(BUD.deep).add(1)).toVar(), b = a.add(v.mul(tight).mul(BUD.wound)).toVar();
  const ray = vec3(sin(a), 0, cos(a)).toVar(), side = vec3(cos(a), 0, sin(a).negate()), steep = heart.add(more).toVar();
  const nr = dot(n, ray).toVar(), ns = dot(n, side).sub(sin(fold).mul(sin(steep)).mul(tight).mul(BUD.deep * BUD.folds)).toVar(), up = nr.mul(sin(steep)).add(n.y.mul(cos(steep)));
  const turned = vec3(sin(b), 0, cos(b)).toVar();
  return {
    at: HEART.add(turned.mul(out)).add(vec3(0, long.mul(sin(middle)).add(from.y.mul(roll.oneMinus())), 0)) as unknown as Vec3,
    n: turned.mul(nr.mul(cos(steep)).sub(n.y.mul(sin(steep)))).add(vec3(cos(b), 0, sin(b).negate()).mul(ns)).add(vec3(0, up, 0)) as unknown as Vec3,
  };
};

/**
 * Plants made of thin skins: lantern-caps, moon pads, rushes, sail trees, drift-globes and cushions.
 * Stems and skins share one mesh and this one material. The mesh says how thin each part is, where
 * its veins run, how much light of its own it holds, and how the wind moves it.
 * `parasol`: for the leaves that carry people through the air. They can be rolled up, which `sky` tells, and painted, if `hue` is above 1.
 * `stretch` says how large the leaf on the stalk is.
 */
export const createSkinMaterial = ({ atmosphere, wind, waves }: PlantShading, parasol = false): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = parasol ? 'parasol' : 'skin';
  const vNormal = passed('vec3', 'vSkinNormal'), vTint = passed('vec4', 'vSkinTint'), vVein = passed('vec4', 'vSkinVein'), vLook = passed('vec4', 'vSkinLook'), vInner = passed('vec3', 'vSkinInner'), vOuter = passed('vec3', 'vSkinOuter'), vPaint = passed('vec3', 'vSkinPaint');

  m.positionNode = Fn(() => {
    const it = instance(), sway = attr('aSway', 'vec4').toVar(), small = (parasol ? float(0) : step(it.height, 4.2)).toVar(), afloat = step(0.5, sway.w).toVar();
    const touched = woken(it).mul(small).toVar(), fold = touchField.at(it.place.xz, small).z.mul(touched.min(1).oneMinus()).mul(afloat.oneMinus());
    const shape = (positionGeometry as unknown as Vec3).toVar(), facing = attr('normal', 'vec3').toVar(), roll = it.sky.oneMinus().mul(parasol ? 1 : 0);
    if (parasol) {
      vPaint.assign(vec3(shape.xz.sub(HEART.xz).div(PAINT.reach * 2).add(0.5), step(1, it.hue)));
      If(roll.greaterThan(0.002).and(attr('aVein', 'vec4').z.greaterThan(0.9)), () => { const bud = furl(shape, facing, roll); const at = bud.at.toVar(); facing.assign(bud.n); shape.assign(at); });
      // A stalk may be bare, or carry a small leaf. All the rest of it is as large as ever.
      shape.assign(mix(shape, HEART.add(shape.sub(HEART).mul(it.form.y)), step(0.9, attr('aVein', 'vec4').z)));
    }
    const rest = (parasol ? it.turn(vec3(shape.x.add(shape.y.mul(it.more.z)), shape.yz).mul(it.scale)).add(it.place.xyz) : touchField.gather(it.rest(shape), it.place.xyz, it.height, fold)).toVar(), gust = wind.gust(rest.xz).toVar(), n = it.turn(facing).normalize().toVar();
    const moved = wind.sway({ rest, root: it.place.xyz, height: it.height, flex: sway.x, phase: sway.y, individual: it.individual, gust }).toVar();
    // Skins fill like sails when a gust arrives, and shiver a little all the time.
    const beat = sin(time.mul(2.3).add(sway.y.mul(17)).add(it.individual.mul(31)).add(rest.x.add(rest.z).mul(1.4)));
    const fill = sway.z.mul(gust.mul(0.8).add(beat.mul(gust.mul(0.22).add(0.07)))).mul(K.billow).mul(it.scale).mul(wind.strength).mul(roll.oneMinus());
    moved.addAssign(vec3(wind.direction.x, 0.18, wind.direction.y).mul(fill));
    // Pads rock on the water, and sink a little under whatever passes over them.
    const weight = touchField.at(rest.xz, afloat).xy.length().min(1), rock = sin(time.mul(0.9).add(rest.x.mul(1.1)).add(rest.z.mul(0.8)).add(sway.y.mul(6))).mul(0.008);
    moved.y.addAssign(rock.sub(weight.mul(K.dip)).sub(hull.below(rest.xz).mul(K.under)).mul(sway.w));
    // A hum or a hand makes small plants swell.
    const open = humField.open(it.place.xz, it.individual).max(flowering.open(it.place.xz, it.individual)).mul(small).max(touched);
    moved.addAssign(rest.sub(it.place.xyz).mul(open.mul(0.07)));

    // Someone has touched a lantern-cap: the whole of it swings, and what hangs from it swings further.
    const lift = moved.y.sub(it.place.y).div(it.height).max(0), way = it.individual.mul(6.283);
    moved.addAssign(vec3(cos(way), 0, sin(way)).mul(touchLight.swing(it.place.xz)).mul(small.oneMinus()).mul(lift.mul(lift).add(sway.x.mul(0.8))).mul(CONFIG.answers.lanterns.swing).mul(it.scale));

    // Blossoms of cloud lilies float on their threads, and rise when somebody hums.
    const light = sway.w.mul(2.5).mul(step(sway.w, 0.45)).toVar(), hover = sin(time.mul(0.62).add(it.individual.mul(31)).add(sway.y.mul(6))).mul(0.045).add(open.min(1.2).mul(K.floats));
    moved.y.addAssign(light.mul(hover).mul(it.scale));

    vNormal.assign(n);
    const tint = attr('aTint', 'vec4').toVar(), warm = mix(vec3(0.82, 0.98, 1.12), vec3(1.16, 1.03, 0.78), parasol ? it.hue.fract() : it.hue);
    vTint.assign(vec4(tint.xyz.mul(tint.xyz).mul(warm).mul(it.individual.mul(0.3).add(0.86)), tint.w));
    vVein.assign(attr('aVein', 'vec4'));
    vLook.assign(vec4(parasol ? float(1) : it.sky, it.individual, sway.y, open.max(touchLight.awake(it.place.xz).max(noteLight(it.rung)).mul(small.oneMinus()))));
    // Two colours of the region in every plant: one in its heart and veins, the next one at its rim and in all that hangs from it.
    const shade = shadeOf(it.place.xz, it.individual).toVar(), wake = breathe(time, it.individual).toVar();
    vInner.assign(nightHue(it.place.x, it.place.y, shade).mul(wake));
    vOuter.assign(nightHue(it.place.x, it.place.y, shade.add(0.36).fract()).mul(wake));
    normalLocal.assign(n.mul(step(0, dot(n, atmosphere.lampDirection)).mul(2).sub(1)));
    return moved;
  })();

  const outNormal = property('vec3', 'skinNormalOut'), outThrough = property('vec3', 'skinThrough'), outNight = property('vec3', 'skinNight'), outRough = property('float', 'skinRough'), outMask = property('vec3', 'skinMask');
  m.colorNode = Fn(() => {
    const base = within(vTint.xyz as Vec3, 1.4).toVar(), glow = within(vTint.w as Float).toVar(), edge = within(vVein.x as Float).toVar(), matt = step(1.05, vVein.z).toVar(), skin = vVein.z.sub(matt).clamp(0, 1).toVar(), toEye = cameraPosition.sub(positionWorld).toVar(), range = toEye.length().toVar();
    // Veins fork halfway to the rim. They fade out where they would be thinner than a pixel.
    const fade = (w: Float) => smoothstep(0.5, 0.16, w);
    const r = vVein.y.toVar(), w = fwidth(r).toVar(), line = (p: Float, wide: number) => smoothstep(float(wide).add(w), float(wide * 0.35), p.fract().sub(0.5).abs().sub(0.5).abs());
    const main = line(r, 0.07).mul(fade(w)), fork = line(r.add(0.5).add(edge.sub(0.5).mul(0.22)), 0.045).mul(smoothstep(0.38, 0.6, edge)).mul(fade(w.mul(1.6)));
    const vein = main.max(fork.mul(0.75)).mul(skin).toVar();
    const cells = sin(r.mul(25)).mul(sin(edge.mul(46).add(r.mul(3)))).mul(smoothstep(5, 14, range).oneMinus()).mul(skin).mul(0.07);
    const body = base.mul(cells.add(1)).mul(mix(vec3(1), season.tint as unknown as Vec3, skin)).toVar();
    // What somebody has found colours their leaf. The light falls through it as through a church window.
    const paint = (parasol ? texture(paintMap, vPaint.xy) : vec4(0)).toVar(), painted = paint.w.mul(vPaint.z).mul(skin).toVar();
    if (parasol) body.assign(mix(body, paint.xyz.mul(cells.add(1)), painted.mul(PAINT.covers)));
    body.assign(mix(body, season.white, season.rime.mul(smoothstep(0.6, 1, edge)).mul(skin).mul(vLook.x).mul(0.6)));
    if (skinDetail) {
      const micro = fibres(r.mul(63), edge.mul(45)).mul(skin).mul(smoothstep(4, 16, range).oneMinus());
      body.mulAssign(micro.mul(0.12).add(1));
    }
    // Green turns the light green that falls through it. Paint leaves it as it is.
    const through = parasol ? mix(colour(K.through), vec3(0.6, 0.57, 0.6), painted) : colour(K.through);
    outThrough.assign(mix(body, body.mul(through).mul(2.4), 0.75).mul(skin).mul(vein.mul(0.55).oneMinus()));
    // At night the veins and the rim carry the light.
    const pulse = sin(time.mul(0.7).add(vLook.y.mul(40)).add(vLook.z.mul(9)).sub(edge.mul(2.4))).mul(0.28).add(0.72);
    const hue = mix(vInner, vOuter, smoothstep(0.45, 1, edge)).toVar(), stars = atmosphere.stars;
    if (parasol) hue.assign(mix(hue, paint.xyz.mul(1.25), painted));
    // Lamps are nearly white in the middle. Skins glow in clear colour, brightest along the veins and at the rim.
    const lamp = glow.mul(glow).mul(pulse), sheen = skin.mul(vein.mul(0.8).add(edge.pow(3).mul(0.55)).add(0.16)).add(parasol ? painted.mul(PAINT.night) : float(0));
    outNight.assign(mix(hue, colour(K.glow), smoothstep(0.75, 1, glow).mul(0.5)).mul(lamp).mul(stars.mul(K.nightGlow)).add(hue.mul(sheen).mul(pulse).mul(stars.mul(CONFIG.night.skin * 0.3))).add(base.mul(glow.mul(0.16)).mul(stars.oneMinus())));
    outNight.addAssign(hue.mul(vLook.w.max(0)).mul(sheen.mul(1.2).add(lamp.mul(0.8))).mul(stars.mul(0.55).add(0.45)).mul(CONFIG.answers.pads.glow));
    outMask.assign(mix(vec3(1), base.mul(2.4), 0.4).mul(vein.mul(1.8).add(edge.mul(edge).mul(0.7)).add(glow.mul(0.9)).add(0.12)));
    const n = vNormal.normalize().toVar();
    outNormal.assign(n.mul(step(0, dot(n, toEye)).mul(2).sub(1)));
    outRough.assign(mix(float(0.66), float(0.48), skin).add(matt.mul(0.36)).sub(wetness.mul(0.25)));
    if (skinDetail) outRough.assign(outRough.add(cells.mul(0.4)).clamp(0.12, 1));
    return vec4(mix(body, body.mul(1.35).add(vec3(0.05, 0.07, 0.03)), vein.mul(0.6)).mul(stars.mul(CONFIG.night.skinShade).oneMinus()), 1);
  })();
  m.normalNode = cameraViewMatrix.mul(vec4(outNormal, 0)).xyz.normalize();
  m.roughnessNode = outRough;
  m.aoNode = vVein.w.mul(vLook.x.mul(0.75).add(0.25));
  m.emissiveNode = outNight.add(lit(waves, atmosphere.stars as unknown as Float).mul(outMask).mul(CONFIG.waves.leaf));
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.14));
  m.transmission = thin(outThrough, K.translucency);
  m.outputNode = standsClear;
  return m;
};
