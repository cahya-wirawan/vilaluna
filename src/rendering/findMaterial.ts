import { DoubleSide } from 'three/webgpu';
import { cameraPosition, cos, Discard, dot, float, Fn, If, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { BED, FIND } from '../world/findShapes.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, towardsEye, type Float, type Vec3 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { hill } from './shared.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const C = CONFIG.finds.colours, TAU = Math.PI * 2;

/** What is going on at the place that is drawn: how far it is open and awake, for how many seconds it has been, and where it is in its slow round. */
export const createFindState = () => ({ open: uniform(1), stir: uniform(0), age: uniform(0), turn: uniform(0) });
export type FindState = ReturnType<typeof createFindState>;

/** Everything in the hidden places. */
export const createFindMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading, { open, stir, age, turn }: FindState): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.name = 'finds';
  const vNormal = passed('vec3', 'vFindNormal'), vPart = passed('vec4', 'vFindPart'), vMore = passed('vec4', 'vFindMore'), vRest = passed('vec3', 'vFindRest');
  const breath = sin(turn).mul(0.5).add(0.5), awake = smoothstep(0, 1, stir);
  m.positionNode = Fn(() => {
    const part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), base = attr('aBase', 'vec4').toVar(), n = attr('normal', 'vec3').toVar(), kind = part.x, chance = more.x;
    const grown = smoothstep(base.w, base.w.add(0.35), open).toVar(), p = mix(base.xyz, positionGeometry, grown).toVar(), is = (k: number) => only(kind, k).greaterThan(0.5);
    // Moss that is pushed aside flies a little way.
    If(is(FIND.crumb), () => { p.y.addAssign(sin(grown.mul(Math.PI)).mul(chance.mul(0.3).add(0.16))); });
    // The flower: from the bud to the open flower, the outer petals first.
    If(more.w.lessThan(-0.5), () => {
      const wide = smoothstep(chance.mul(0.12), chance.mul(0.12).add(0.88), awake).toVar(), bud = base.xyz.toVar();
      p.assign(mix(bud, positionGeometry, wide).mul(smoothstep(0.1, 1, open)));
      n.assign(mix(vec3(bud.x, 0.02, bud.z).normalize(), n, wide).normalize());
    });
    If(is(FIND.wing), () => {
      // Where on a wing this is: out from the body, along it, and on which side. Wings of a sleeper are folded up and open a little with its breath.
      const out = more.y, on = more.z, side = part.z, up = smoothstep(chance.mul(0.45), chance.mul(0.45).add(0.5), awake).toVar(), id = chance.mul(61).toVar();
      const rest = sin(time.mul(0.8).add(id)).mul(0.09).add(1.2), beat = sin(time.mul(chance.mul(2).add(8.5)).add(id).sub(on.mul(6))).mul(0.62).add(0.28), flap = mix(rest, beat, up).toVar();
      const way = step(0.5, sin(id).mul(0.5).add(0.5)).mul(2).sub(1), round = time.mul(chance.mul(0.3).add(0.55)).mul(way).add(id).toVar(), wide = up.mul(sin(id.mul(3)).mul(0.35).add(0.85)).toVar();
      const centre = vec3(cos(round).mul(wide), up.mul(sin(id.mul(5)).mul(0.5).add(1.05)).add(sin(time.mul(1.3).add(id)).mul(0.14).mul(up)), sin(round).mul(wide));
      // It looks where it flies.
      const yaw = mix(base.w, round.add(way.mul(-Math.PI / 2)).add(Math.PI / 2), up).toVar(), c = cos(yaw).toVar(), s = sin(yaw).toVar();
      const x = out.mul(cos(flap)).mul(side).add(out.mul(side.abs().oneMinus())).toVar(), y = out.mul(sin(flap)).mul(side.abs()).toVar(), nx = sin(flap).mul(side).negate().toVar(), ny = cos(flap).toVar(), size = smoothstep(0.35, 0.8, open);
      p.assign(base.xyz.mul(mix(vec3(1), vec3(0.4, 1, 0.4), up)).add(centre).add(vec3(x.mul(c).add(on.mul(s)), y, on.mul(c).sub(x.mul(s))).mul(size)));
      n.assign(vec3(nx.mul(c), ny, nx.mul(s).negate()));
    });
    If(is(FIND.amber), () => {
      // Awake, it lifts out of the ground and turns, and the splinters around it follow a little.
      const c = cos(turn), s = sin(turn), lift = awake.mul(mix(chance.mul(0.14).add(0.03), float(0.24), more.y)).mul(sin(time.mul(1.1).add(chance.mul(17))).mul(0.12).add(1));
      p.assign(vec3(p.x.mul(c).add(p.z.mul(s)), p.y.add(lift), p.z.mul(c).sub(p.x.mul(s))));
      n.assign(vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s))));
    });
    If(is(FIND.speck), () => {
      const t = time.mul(chance.mul(0.04).add(0.075)).add(chance.mul(7.3)).fract().toVar(), id = chance.mul(91), wide = t.mul(0.32);
      p.assign(base.xyz.add(positionGeometry.sub(base.xyz).mul(sin(t.mul(Math.PI)).mul(awake)).mul(sin(time.mul(1.4).add(id)).mul(0.25).add(1))));
      p.addAssign(vec3(sin(id.add(t.mul(5))).mul(wide), t.mul(more.y), cos(id.add(t.mul(4))).mul(wide)));
    });
    // The ground rises with its breath, and everything on it.
    p.y.addAssign(more.w.max(0).mul(breath).mul(CONFIG.finds.breath.metres).mul(mix(float(0.7), float(1.25), awake)));
    const thin = only(kind, FIND.blade).add(only(kind, FIND.crumb)).add(only(kind, FIND.straw)).add(only(kind, FIND.down)).mul(0.6).add(only(kind, FIND.leaf).mul(0.35)).add(only(kind, FIND.cap).mul(0.12)).add(more.w.lessThan(-0.5).select(float(0.4), float(0)));
    p.xz.addAssign(wind.direction.mul(wind.gust(positionWorld.xz).mul(0.02).add(sin(time.mul(1.7).add(chance.mul(23)).add(positionGeometry.x.mul(3))).mul(0.006))).mul(part.y).mul(thin));
    vNormal.assign(n); vPart.assign(part); vMore.assign(more); vRest.assign(positionGeometry);
    normalLocal.assign(n);
    return p;
  })();

  const outFilm = property('vec3', 'findFilm'), outGlow = property('vec3', 'findGlow'), outRough = property('float', 'findRough'), outNormal = property('vec3', 'findNormal');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, across = vPart.z, shade = vPart.w, chance = vMore.x, is = (k: number) => only(kind, k).greaterThan(0.5);
    const at = positionWorld.xz.toVar(), rough = texture(noise, at.mul(4.3)).toVar(), grain = texture(noise, at.mul(1.3).add(positionWorld.y)).toVar(), night = atmosphere.stars.toVar(), slow = sin(time.mul(0.7).add(chance.mul(29))).mul(0.2).add(0.8).toVar();
    const seen = positionWorld.sub(cameraPosition).normalize().toVar(), n = vNormal.normalize().toVar(), edge = dot(n, seen).abs().oneMinus().toVar();
    const green = colour(C.moss), deep = colour(C.deep), mint = colour(C.mint), warm = colour(C.wing), rose = colour(C.rose), amber = colour(C.amber), cream = colour(C.down);
    const base = vec3(0).toVar(), film = vec3(0).toVar(), glow = vec3(0).toVar(), dull = float(0.86).toVar();
    outNormal.assign(n);
    const moss = mix(deep, green, smoothstep(0.2, 0.75, rough.g.mul(0.45).add(grain.r.mul(0.35)).add(texture(noise, at.mul(13)).b.mul(0.2)))).toVar();
    // A ring of light that runs outward from the middle when something wakes up. `r`: metres from the middle.
    const ring = (r: Float, speed: number, wide: number) => hill(r.sub(age.mul(speed)).div(wide)).mul(stir);

    If(is(FIND.soil), () => {
      const look = across, wall = vMore.z, mud = only(look, BED.mud), glass = only(look, BED.glass), soft = only(look, BED.moss);
      // It frays out into the moss around it.
      Discard(along.mul(1.12).add(rough.r.sub(0.5).mul(1.1)).greaterThan(0.86).and(wall.lessThan(0.5)));
      const earth = mix(colour(C.soil), colour(C.mud), mud).mul(rough.b.mul(0.8).add(grain.g.mul(0.5)).add(0.35)).toVar();
      base.assign(mix(earth, moss.mul(0.85), soft.add(smoothstep(0.55, 0.9, along).mul(0.5)).min(1)));
      dull.assign(mix(float(0.9), float(0.42), mud.mul(smoothstep(0.35, 0.7, rough.g))));
      // Around the star the ground has melted once. Light still sits in its cracks.
      const crack = hill(texture(noise, at.mul(2.1)).r.sub(0.5).div(0.035)).mul(glass).mul(smoothstep(0.95, 0.15, along)).toVar();
      base.assign(mix(base, base.mul(0.45), glass.mul(smoothstep(0.9, 0.2, along))));
      glow.addAssign(amber.mul(crack).mul(awake.mul(1.3).add(night.mul(0.5)).add(0.06)).mul(slow));
      glow.addAssign(mix(mint, green, 0.4).mul(soft).mul(ring(vMore.y, 0.16, 0.09)).mul(night.mul(0.07).add(0.02)));
    });
    If(is(FIND.mound), () => {
      base.assign(moss.mul(breath.mul(0.16).add(0.86)));
      // Veins below the moss light up with every breath.
      const vein = hill(texture(noise, vRest.xz.mul(0.62)).g.sub(0.5).div(0.03)).mul(smoothstep(0.98, 0.3, along)).toVar();
      Discard(along.mul(1.1).add(rough.r.sub(0.5).mul(0.7)).greaterThan(0.98));
      glow.assign(mint.mul(vein).mul(breath.mul(0.75).add(0.25)).mul(night.mul(0.22).add(awake.mul(night.mul(0.3).add(0.06)))));
    });
    If(is(FIND.crumb).or(is(FIND.blade)), () => {
      const c = mix(deep, green.mul(1.25), along.mul(0.7).add(chance.mul(0.35))).mul(rough.b.mul(0.4).add(0.75)).toVar();
      base.assign(c); film.assign(c.mul(vec3(1.4, 1.3, 0.6)).mul(along.mul(0.7).add(0.2)));
      glow.assign(mint.mul(c).mul(along).mul(night).mul(breath.mul(0.3).add(0.1)).mul(vMore.w.max(0).add(0.15)));
    });
    If(is(FIND.straw), () => { const c = mix(colour(C.straw).mul(0.6), colour(C.straw), chance.mul(2.2)).mul(rough.g.mul(0.4).add(0.75)); base.assign(c); film.assign(c.mul(0.6)); glow.assign(warm.mul(awake).mul(night.mul(0.25).add(0.04)).mul(along)); });
    If(is(FIND.down), () => { const c = mix(mix(cream, green, 0.55), mix(cream, green, 0.12), along).mul(chance.mul(0.3).add(0.5)); base.assign(c); film.assign(c.mul(0.4)); glow.assign(warm.mul(along).mul(night.mul(0.07).add(awake.mul(night.mul(0.3).add(0.1)))).mul(slow)); });
    If(is(FIND.wing), () => {
      const hue = mix(mix(warm, rose, smoothstep(0.3, 0.42, chance)), mint, smoothstep(0.62, 0.74, chance)).toVar(), rib = sin(along.mul(26)).mul(0.1).add(0.9).mul(smoothstep(0, 0.45, along).mul(0.55).add(0.45)).mul(hill(along.sub(0.74).div(0.07)).mul(0.5).oneMinus()), body = step(across.abs(), 0.5).toVar();
      base.assign(mix(mix(hue, vec3(1), smoothstep(0.8, 1, along).mul(0.35)).mul(rib).mul(0.85), vec3(0.07, 0.05, 0.04), body));
      film.assign(hue.mul(body.oneMinus()).mul(0.9));
      glow.assign(hue.mul(mix(along.mul(0.8).add(0.2), float(1.2), body)).mul(night.mul(0.34).add(awake.mul(night.mul(0.5).add(0.1)))).mul(slow));
      dull.assign(0.5);
    });
    If(is(FIND.amber), () => {
      const inside = edge.oneMinus().max(0).pow(1.6).toVar(), cloud = texture(noise, vRest.xz.mul(5).add(vRest.y.mul(4))).r;
      base.assign(amber.mul(vec3(0.75, 0.5, 0.35)).mul(cloud.mul(0.5).add(0.55)));
      film.assign(amber.mul(1.2));
      glow.assign(mix(amber, vec3(1, 0.86, 0.55), inside.mul(0.55).mul(awake.mul(0.6).add(0.4))).mul(inside.mul(0.9).add(0.15)).mul(cloud.mul(1.1).add(0.3)).mul(dot(n, vec3(0.4, 0.75, -0.5)).mul(0.4).add(0.6)).mul(night.mul(0.4).add(0.12).add(awake.mul(0.42))).mul(slow));
      dull.assign(0.12);
    });
    If(is(FIND.stem), () => {
      base.assign(mix(colour(C.wood), green, vMore.z).mul(rough.g.mul(0.5).add(0.6)));
      glow.assign(mint.mul(ring(vMore.y, 0.16, 0.09)).mul(0.25).mul(vMore.z.oneMinus()).mul(night.mul(0.8).add(0.2)));
    });
    If(is(FIND.cap), () => {
      const lantern = vMore.z, rib = sin(across.mul(TAU * 9)).mul(0.1).add(0.92), c = mix(mix(green.mul(0.9), green.mul(1.4), chance), mix(warm, rose, chance).mul(0.6), lantern).mul(rib).mul(along.mul(0.35).add(0.7)).toVar();
      base.assign(c); film.assign(c.mul(1.1));
      // Light runs from tree to tree, as it does through the large forest.
      const w = ring(vMore.y, 0.16, 0.09).toVar();
      glow.assign(mix(mint, warm, lantern.max(step(0.75, chance))).mul(along.mul(0.8).add(0.25)).mul(night.mul(0.2).mul(slow).add(w.mul(night.mul(0.9).add(0.22)))));
      dull.assign(0.6);
    });
    If(is(FIND.lamp), () => {
      // Lanterns of the small forest, stamens of the flower, and the pores of the ground.
      const flower = step(0.5, vMore.z).mul(step(vMore.z, 1.5)), pore = step(1.5, vMore.z), hue = mix(mix(warm, mint, step(0.5, chance)), mix(colour(C.throat), mint, pore), flower.add(pore)).toVar();
      base.assign(mix(hue.mul(0.55), mix(vec3(0.02, 0.03, 0.02), green.mul(0.8), smoothstep(0.1, 0.6, along)), pore));
      const w = ring(vMore.y, 0.16, 0.09).mul(flower.add(pore).oneMinus());
      glow.assign(hue.mul(mix(night.mul(0.75).mul(slow).add(w.mul(1.1)).add(0.05).add(flower.mul(awake).mul(night.mul(0.6).add(0.25))), smoothstep(0.75, 0, along).mul(breath.mul(0.85).add(0.15)).mul(night.mul(0.6).add(awake.mul(0.7)).add(0.12)), pore)));
      dull.assign(0.4);
    });
    If(is(FIND.leaf), () => {
      const rib = hill(across.div(0.12)), veins = sin(along.mul(30).sub(across.abs().mul(8))).mul(0.1).add(0.9), c = mix(deep.mul(1.2), green.mul(1.2), chance).mul(veins).mul(rib.mul(0.4).add(0.95)).toVar();
      base.assign(c); film.assign(c.mul(1.1));
      glow.assign(mint.mul(rib.mul(0.3).add(hill(across.abs().sub(1).div(0.1)).mul(0.25))).mul(night.mul(0.35)).mul(slow));
      dull.assign(0.55);
    });
    If(is(FIND.petal), () => {
      const throat = smoothstep(0.55, 0, along).toVar(), veins = sin(across.mul(15)).mul(0.07).add(0.93), c = mix(colour(C.petal), colour(C.throat), throat).mul(veins).toVar();
      base.assign(c.mul(0.85)); film.assign(c.mul(0.9));
      glow.assign(mix(colour(C.petal), colour(C.throat), throat).mul(throat.mul(0.7).add(0.2)).mul(night.mul(awake.mul(0.6).add(0.12)).add(awake.mul(0.06))));
      dull.assign(0.5);
    });
    If(is(FIND.water), () => {
      // Rings run through it when somebody hums or touches it, and at night small lights drift in it.
      const r = vMore.y, big = across, wave = sin(r.mul(27).sub(time.mul(5))).mul(awake).mul(big.mul(0.5).add(0.5)).toVar(), lean = cos(r.mul(27).sub(time.mul(5))).mul(awake).mul(0.05), away = vRest.xz.div(r.max(0.02));
      const swell = texture(noise, at.mul(0.9).add(vec2(time.mul(0.02), time.mul(0.013)))).toVar();
      outNormal.assign(n.add(vec3(away.x.mul(lean).add(swell.r.sub(0.5).mul(0.05)), 0, away.y.mul(lean).add(swell.g.sub(0.5).mul(0.05)))).normalize());
      base.assign(colour(C.water).mul(0.55)); dull.assign(0.05);
      // The sky lies in it, more of it the flatter one looks.
      const flat = cameraPosition.sub(positionWorld).normalize().y.clamp(0, 1).oneMinus(), sky = atmosphere.middle.mul(atmosphere.brightness).mul(flat.pow(2).mul(0.75).add(0.12)).mul(swell.r.mul(0.5).add(0.75));
      const spark = smoothstep(0.52, 0.8, texture(noise, at.mul(2.1).add(vec2(time.mul(0.011), time.mul(-0.008)))).r), rim = smoothstep(0.7, 1, along);
      glow.assign(mint.mul(spark.mul(0.8).add(rim.mul(0.16)).add(wave.max(0).pow(3).mul(0.14)).add(0.03)).mul(night.mul(0.32).add(awake.mul(night.mul(0.06).add(0.05))).add(0.01)).add(sky));
    });
    If(is(FIND.speck), () => { const hue = mix(warm, mint, step(0.45, chance)); base.assign(hue.mul(0.5)); glow.assign(hue.mul(night.mul(0.42).add(0.3)).mul(slow)); });

    // What lies in the deeper part of a hollow gets less light.
    outFilm.assign(film);
    outGlow.assign(glow.add(base.mul(waves.around(at)).mul(CONFIG.waves.ground).mul(0.7)));
    outRough.assign(mix(dull, dull.mul(0.62), wetness).clamp(0.04, 1));
    return vec4(base.mul(shade), 1);
  })();
  const kindOf = vPart.x, solid = only(kindOf, FIND.soil).add(only(kindOf, FIND.mound)).add(only(kindOf, FIND.amber)).add(only(kindOf, FIND.stem)).add(only(kindOf, FIND.water)).add(only(kindOf, FIND.lamp));
  m.normalNode = towardsEye(outNormal as unknown as Vec3, solid.oneMinus() as unknown as Float);
  m.roughnessNode = outRough;
  m.aoNode = vPart.w;
  m.emissiveNode = outGlow;
  m.transmission = lightThrough(outFilm, 0.9, 0.7, 0.12);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
