import { DoubleSide } from 'three/webgpu';
import { cameraPosition, Discard, dot, float, Fn, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { SIGN } from '../wildlife/signs.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, towardsEye, type Float } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const C = CONFIG.guests.colours;

/** Prints, down, silk, pearls, straw and leaves: everything that guests leave in a garden. */
export const createSignMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.name = 'signs';
  const vNormal = passed('vec3', 'vSignNormal'), vPart = passed('vec4', 'vSignPart'), vChance = passed('float', 'vSignChance');
  m.positionNode = Fn(() => {
    // aMore: chance, and how much it swings.
    const more = attr('aMore', 'vec4').toVar(), n = attr('normal', 'vec3'), p = positionGeometry.toVar(), gust = wind.gust(positionWorld.xz).toVar(), id = more.x.mul(37);
    p.addAssign(vec3(sin(time.mul(1.1).add(id)), 0, sin(time.mul(0.9).add(id.mul(1.7)))).mul(more.y).mul(gust.mul(0.012).add(0.004)));
    vNormal.assign(n); vPart.assign(attr('aPart', 'vec4')); vChance.assign(more.x);
    normalLocal.assign(n);
    return p;
  })();

  const outFilm = property('vec3', 'signFilm'), outGlow = property('vec3', 'signGlow'), outRough = property('float', 'signRough');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, across = vPart.z, shade = vPart.w, chance = vChance, is = (n: number) => only(kind, n).toVar();
    const print = is(SIGN.print), slime = is(SIGN.slime), down = is(SIGN.down), dust = is(SIGN.dust), silk = is(SIGN.silk), pearl = is(SIGN.pearl), straw = is(SIGN.straw), leaf = is(SIGN.leaf), petal = is(SIGN.petal), dark = is(SIGN.dark), bare = is(SIGN.bare);
    const seen = positionWorld.sub(cameraPosition).normalize().toVar(), edge = dot(vNormal.normalize(), seen).abs().oneMinus().toVar(), grain = texture(noise, positionWorld.xz.mul(2.7).add(positionWorld.y)).toVar();
    const silver = colour(C.silver), pale = colour(C.down), cream = colour(C.silk), hay = colour(C.straw), green = colour(C.leaf), rose = colour(C.petal), mint = colour(C.glow), warm = colour(C.warm), soil = colour(C.soil);
    // Every piece of dust has the colour of the wing it has fallen from.
    const wing = mix(mix(warm, rose, smoothstep(0.2, 0.5, chance)), mint, smoothstep(0.6, 0.85, chance)).toVar(), shimmer = sin(edge.mul(9).add(along.mul(14)).add(chance.mul(6))).mul(0.5).add(0.5).toVar();
    const rib = smoothstep(0.16, 0.03, across.abs()), veins = sin(along.mul(48).sub(across.abs().mul(9))).mul(0.5).add(0.5), foliage = mix(green.mul(0.75), green.mul(1.25), chance).mul(rib.mul(0.35).add(1)).mul(veins.mul(0.14).add(0.88)).mul(grain.b.mul(0.4).add(0.8)).toVar();
    const glass = mix(mint, warm, smoothstep(0.7, 0.8, chance)).toVar(), blossom = mix(rose, vec3(1, 0.93, 0.86), smoothstep(0.35, 1, along)).toVar(), wound = sin(along.mul(70).add(across.mul(12.566))).mul(0.5).add(0.5).toVar();
    // Where the ground is bare it frays out into the moss, and a trail has gaps where it has dried.
    const ragged = texture(noise, positionWorld.xz.mul(5.3)).toVar();
    Discard(bare.mul(along.mul(1.15).add(ragged.r.sub(0.5).mul(1.3))).add(slime.mul(ragged.g.mul(-1.6).add(1.2).add(across.abs().mul(0.25)))).greaterThan(0.8));
    const base = soil.mul(print).add(colour(C.bare).mul(ragged.b.mul(0.7).add(0.6)).mul(bare)).add(silver.mul(slime).mul(0.5)).add(mix(pale.mul(0.8), pale, along).mul(chance.mul(0.2).add(0.86)).mul(down)).add(wing.mul(dust).mul(shimmer.mul(0.3).add(0.75))).add(cream.mul(silk).mul(wound.mul(0.18).add(0.84)))
      .add(glass.mul(pearl).mul(0.35)).add(mix(hay.mul(0.7), hay, chance).mul(straw)).add(foliage.mul(leaf)).add(blossom.mul(petal)).add(vec3(0.012, 0.016, 0.012).mul(dark)).toVar();
    outFilm.assign(foliage.mul(leaf).mul(0.9).add(blossom.mul(petal)).add(cream.mul(silk).mul(0.7)).add(glass.mul(pearl)).add(pale.mul(down).mul(0.35)).add(wing.mul(dust).mul(0.8)));
    // At night most of it glimmers a little, and slowly.
    const night = atmosphere.stars.toVar(), breath = sin(time.mul(0.7).add(chance.mul(29))).mul(0.2).add(0.8).toVar(), deep = edge.oneMinus().max(0).pow(2).toVar(), rimmed = smoothstep(1, 0.55, across.abs());
    outGlow.assign(mint.mul(print).mul(smoothstep(1, 0.2, along)).mul(night).mul(0.16));
    outGlow.addAssign(mix(mint, silver, 0.4).mul(slime).mul(rimmed).mul(night.mul(0.28).add(atmosphere.brightness.mul(edge.pow(3)).mul(0.35))).mul(grain.g.mul(0.9).add(0.4)));
    outGlow.addAssign(wing.mul(dust).mul(night.mul(0.3).mul(breath).add(shimmer.pow(4).mul(atmosphere.brightness).mul(0.25))));
    outGlow.addAssign(mix(warm, cream, 0.35).mul(silk).mul(deep.mul(0.8).add(0.2)).mul(wound.mul(0.3).add(0.7)).mul(breath).mul(night.mul(0.75).add(0.02)));
    outGlow.addAssign(glass.mul(pearl).mul(deep.mul(1.1).add(0.18)).mul(breath).mul(night.mul(0.85).add(atmosphere.brightness.mul(0.3))));
    outGlow.addAssign(blossom.mul(petal).mul(night).mul(0.12).add(pale.mul(down).mul(along).mul(night).mul(0.05)));
    outGlow.addAssign(base.mul(waves.around(positionWorld.xz)).mul(CONFIG.waves.ground).mul(0.7));
    outRough.assign(mix(mix(float(0.86), float(0.6), wetness), float(0.12), slime.add(pearl).min(1)));
    return vec4(base.mul(shade), 1);
  })();
  const thin = step(0.5, vPart.x).mul(only(vPart.x, SIGN.pearl).oneMinus()).mul(only(vPart.x, SIGN.silk).oneMinus()).mul(only(vPart.x, SIGN.dark).oneMinus());
  m.normalNode = towardsEye(vNormal, thin as unknown as Float);
  m.roughnessNode = outRough;
  m.aoNode = vPart.w;
  m.emissiveNode = outGlow;
  m.transmission = lightThrough(outFilm, 0.9, 0.7, 0.12);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
