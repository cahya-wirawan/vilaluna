import { Color, type CompressedArrayTexture, type MeshStandardNodeMaterial, type DataTexture, type Node } from 'three/webgpu';
import {
  attribute, cameraPosition, cameraViewMatrix, dFdx, dFdy, dot, float, Fn, If, int, max, mix, normalWorldGeometry, output, positionWorld,
  property, sin, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4, select,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import { flags } from '../core/flags.ts';
import { qualityName } from '../core/quality.ts';
import type { Atmosphere } from './atmosphere.ts';
import type { CaveLight } from './caveLight.ts';
import type { Underwater } from './underwater.ts';
import { LAYERS, type GroundTextures, type Layer } from './groundTextures.ts';
import type { Drift } from './drift.ts';
import { flowering } from './flowering.ts';
import type { GardenMap } from './gardenMap.ts';
import { lightRings } from './lightRings.ts';
import type { LightWaves } from './lightWaves.ts';
import { mapUv } from './mapUv.ts';
import { nightGround, shadeOf } from './night.ts';
import { drifts, DRIFTS, inFen, inValley, onMoor, regional } from './regions.ts';
import { season } from './season.ts';
import { SoftMaterial } from './translucent.ts';
import { worldTime } from './worldTime.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Float = Node<'float'>;
const G = CONFIG.ground;

/** What a pixel of the ground has become. All of it can still be changed. */
export interface GroundPixel { colour: Vec3; normal: Vec3; roughness: Float; light: Vec3; range: Float }

/** Shared by every ground material, so rain can wet the whole world at once. */
export const wetness = uniform(G.wetness);

export interface GroundShading {
  atmosphere: Atmosphere;
  waves: LightWaves;
  maps: GroundTextures;
  noise: DataTexture;
  field: DataTexture;
  garden: GardenMap;
}

/**
 * Terrain and boulders. Scans are projected from world space, so there are no UVs and no seams:
 * soil, moss and gravel from above, cliff rock from the sides. Layers meet by height, so moss
 * fills the gaps between stones instead of fading over them.
 *
 * 'island' is for floating rocks. Their masks mean sky, bushes, moisture and wood, and `drift` moves the small ones.
 * 'cave' is for the hidden cave. Its second mask says how open a place is, and `lamps` light it instead of the sun.
 * 'deep' is for the rock below the ponds of the fen, lit by `water`. Its masks mean sky, openness, growth and sand.
 *
 * `bare`: where nothing grows on the rock, 0..1, and time has worn it smooth. `finish` changes a pixel after all else is done.
 */
export const createGroundMaterial = ({ atmosphere, waves, maps, noise, field, garden }: GroundShading, kind: 'terrain' | 'rock' | 'island' | 'cave' | 'deep', { drift, lamps, water, bare, finish, naturalRock = false }: { naturalRock?: boolean; drift?: Pick<Drift, 'position' | 'rest' | 'restNormal' | 'turn'>; lamps?: CaveLight; water?: Underwater; bare?: Float; finish?: (pixel: GroundPixel) => void } = {}): MeshStandardNodeMaterial => {
  const material = new SoftMaterial({ metalness: 0 });
  material.name = kind;
  const island = kind === 'island', cave = kind === 'cave', deep = kind === 'deep';
  // Leave Light and unopted special landmark materials on their original shader.
  const detail = kind === 'terrain' && qualityName !== 'light' && !flags.plainTerrain, D = G.detail;
  const rockDetail = (kind === 'terrain' || naturalRock) && qualityName !== 'light' && !flags.plainRock, R = G.rockDetail;
  if (drift) material.positionNode = drift.position();

  // Sampling inside a branch needs explicit gradients, so each projection carries its own.
  interface Projection { uv: Vec2; dx: Vec2; dy: Vec2 }
  const scaled = (p: Projection, k: number): Projection => ({ uv: p.uv.mul(k), dx: p.dx.mul(k), dy: p.dy.mul(k) });
  const sample = (map: CompressedArrayTexture, layer: Layer, p: Projection) =>
    texture(map, p.uv).depth(int(LAYERS.indexOf(layer))).grad(p.dx, p.dy) as unknown as Node<'vec4'>;
  const albedoOf = (layer: Layer, p: Projection) => sample(maps.albedoHeight, layer, p);
  const surfaceOf = (layer: Layer, p: Projection) => sample(maps.surface, layer, p);
  const tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
  const luminance = (c: Vec3) => dot(c, vec3(0.2126, 0.7152, 0.0722));

  // Three evaluates the colour slot first, so it does all the work once and leaves the rest here.
  const outLeafLight = property('vec3', 'groundLeafLight');
  const outNormal = property('vec3', 'groundNormal'), outRoughness = property('float', 'groundRoughness'), outOcclusion = property('float', 'groundOcclusion'), outShine = property('float', 'groundShine');

  const night = nightGround(), verdure = (cave || deep ? vec3(1) : atmosphere.verdure) as unknown as Vec3;
  material.colorNode = Fn(() => {
    const p = drift?.rest ?? positionWorld, n = (drift?.restNormal ?? normalWorldGeometry).normalize().toVar();
    const masks = varying(attribute('color', 'vec4')) as unknown as Node<'vec4'>;
    const sky = kind === 'rock' ? masks.r.mul(varying(attribute('aSky', 'float')) as unknown as Float) : masks.r;
    const crust = kind !== 'terrain' ? float(0) : masks.g, damp = kind === 'rock' ? float(0.25) : cave || deep ? float(0.6) : masks.b, worn = cave ? float(0.92) : deep ? masks.a : kind !== 'terrain' ? float(0) : masks.a;
    const leafage = island ? smoothstep(0.3, 0.7, masks.g).toVar() : float(0), wood = island ? masks.a : float(0);
    const lawn = island ? garden.floor(p).mul(wood.oneMinus()).mul(leafage.oneMinus()).toVar() : float(0); // the floor of the garden aloft
    // The other rocks have thick, fresh moss on top, for those who land there.
    const crest = island ? lawn.max(smoothstep(0.35, 0.7, n.y).mul(leafage).mul(wood.oneMinus())).toVar() : float(0);

    const wide = texture(noise, p.xz.div(71)).toVar();
    const mid = texture(noise, p.xz.div(19).add(wide.rg.mul(0.4))).toVar();
    const range = positionWorld.sub(cameraPosition).length().toVar();
    const near = smoothstep(12, 46, range).oneMinus().toVar();
    const contact = detail ? float(0).toVar() : null;
    const runoff = rockDetail ? float(0).toVar() : null;
    // The valley of the lake has cooler stone.
    const vale = cave || deep ? null : inValley(p.z as unknown as Float).toVar();

    const stepX = dFdx(p).toVar(), stepY = dFdy(p).toVar();

    const moor = onMoor(p.x, p.y).toVar(), mossAmount = smoothstep(0.36, 0.62, wide.r.mul(0.5).add(mid.g.mul(0.3)).add(damp.mul(0.2)).add(G.mossCover).add(moor.mul(0.14)))
      .mul(worn.oneMinus().mul(0.85).add(0.15)).mul(crust.oneMinus()).max(leafage).max(lawn.mul(0.95)).max(wood.mul(n.y.max(0).mul(0.45).add(0.5))).mul(cave ? 0.3 : 1).toVar();
    if (deep) mossAmount.assign(smoothstep(0.34, 0.62, masks.b.add(mid.g.sub(0.5).mul(0.7))).mul(worn.oneMinus().mul(0.9).add(0.1)));
    if (bare) mossAmount.mulAssign(bare.oneMinus());
    const gravelAmount = max(worn, smoothstep(0.6, 0.8, mid.b).mul(0.35)).mul(crust.mul(0.5).oneMinus()).toVar();

    // Slope decides rock or ground. Most pixels are clearly one or the other and skip half the work.
    const lean = n.y.add(mid.a.sub(0.5).mul(0.12)).sub(kind === 'rock' ? mossAmount.mul(0.24) : float(0)).toVar();
    const [steep, flat] = kind === 'rock' ? [0.7, 0.9] : [0.62, 0.8];
    const relief = 0.22; // how much rock height shifts the border between the two
    const colour = vec3(0).toVar(), surface = vec4(0.5, 0.5, 0.8, 1).toVar(), bend = vec3(0).toVar(), rocky = float(0).toVar(), clings = float(0).toVar(), soft = float(0).toVar();

    If(lean.lessThan(flat + relief / 2), () => {
      // Rock faces, projected from the two sides. World up stays up, so strata stay level.
      const layer: Layer = kind === 'rock' ? 'rock' : 'cliff', s = 1 / G.scale[layer];
      const side = n.xz.abs().pow(vec2(4)).toVar();
      const alongX = side.x.div(side.x.add(side.y).max(1e-4)).toVar();
      const y = p.y.negate().add(mid.g.sub(0.5).mul(0.35)).toVar();
      const fromX = scaled({ uv: vec2(p.z, y), dx: vec2(stepX.z, stepX.y.negate()), dy: vec2(stepY.z, stepY.y.negate()) }, s);
      const fromZ = scaled({ uv: vec2(p.x.add(2.1), y.add(1)), dx: vec2(stepX.x, stepX.y.negate()), dy: vec2(stepY.x, stepY.y.negate()) }, s);
      const farShare = smoothstep(14, 95, range).mul(0.72).add(smoothstep(0.35, 0.65, mid.r).mul(0.22)).toVar();
      const k = 1 / G.cliffFarScale;
      const albedo = mix(
        mix(albedoOf(layer, fromZ), albedoOf(layer, fromX), alongX),
        mix(albedoOf(layer, scaled(fromZ, k)), albedoOf(layer, scaled(fromX, k)), alongX), farShare).toVar();
      // Boulders are round, and from the sides the scan would be drawn out into streaks on top of them. There they are seen from above.
      const over = kind === 'rock' ? smoothstep(0.5, 0.74, n.y.abs()).toVar() : null, fromTop = scaled({ uv: p.xz, dx: stepX.xz, dy: stepY.xz }, s);
      if (over) albedo.assign(mix(albedo, albedoOf(layer, fromTop), over));
      const nX = surfaceOf(layer, fromX).toVar(), nZ = surfaceOf(layer, fromZ).toVar(), nTop = over ? surfaceOf(layer, fromTop).toVar() : null;
      const bX = nX.xy.mul(2).sub(1), bZ = nZ.xy.mul(2).sub(1);

      // Broad mineral bands through the canyon. The scan supplies light and dark, the palette most of the colour.
      const bandY = p.y.add(wide.r.mul(7)).add(mid.r.mul(1.4)), bandStep = vec2(0);
      const bands = texture(noise, vec2(0.21, bandY.div(37))).grad(bandStep, bandStep).r.mul(0.6)
        .add(texture(noise, vec2(0.63, bandY.div(9.5))).grad(bandStep, bandStep).g.mul(0.4)).toVar();
      const dark = vale ? mix(tint(G.cliffUmber), tint(G.valley.umber), vale) : tint(G.cliffUmber), middle = vale ? mix(tint(G.cliffStone), tint(G.valley.stone), vale).toVar() : tint(G.cliffStone), pale = vale ? mix(tint(G.cliffCream), tint(G.valley.cream), vale) : tint(G.cliffCream);
      const palette = mix(mix(dark, middle, smoothstep(0.3, 0.52, bands)), pale, smoothstep(0.54, 0.74, bands));
      const grey = rockDetail ? near.mul(-R.colourRetention).add(0.78) : float(0.78), base = mix(albedo.rgb, vec3(luminance(albedo.rgb)), vale ? mix(grey, float(0.96), vale) : grey);
      colour.assign(base.mul(kind === 'rock' ? mix(middle, vec3(1), vale ? vale.mul(-0.2).add(0.45) : 0.45).mul(1.15) : palette.mul(3.1)));
      if (island) colour.assign(mix(colour, vec3(luminance(albedo.rgb)).mul(tint(G.rootWood)).mul(3.4), wood));
      if (deep) colour.assign(vec3(luminance(albedo.rgb)).mul(tint(CONFIG.deep.rock)).mul(2.6));
      surface.assign(mix(nZ, nX, alongX));
      if (over && nTop) surface.assign(mix(surface, nTop, over));

      // Moss clings to the stone: on ledges, and in long streaks where water runs down.
      const flip = step(0.5, alongX), m = G.scale[layer] / G.scale.moss;
      const face = scaled({ uv: mix(fromZ.uv, fromX.uv, flip), dx: mix(fromZ.dx, fromX.dx, flip), dy: mix(fromZ.dy, fromX.dy, flip) }, m);
      const drip = { uv: vec2(mix(p.x, p.z, flip).div(13), p.y.div(58)), dx: vec2(mix(stepX.x, stepX.z, flip).div(13), stepX.y.div(58)), dy: vec2(mix(stepY.x, stepY.z, flip).div(13), stepY.y.div(58)) };
      // Walls of the deep are round. There a hard change from one side to the other would show as a straight edge.
      const drips = (h: 'x' | 'z') => (texture(noise, vec2(p[h].div(13), p.y.div(58))).grad(vec2(stepX[h].div(13), stepX.y.div(58)), vec2(stepY[h].div(13), stepY.y.div(58))) as unknown as Node<'vec4'>).b;
      const streak = (deep || rockDetail) ? mix(drips('x'), drips('z'), alongX).toVar() : (texture(noise, drip.uv).grad(drip.dx, drip.dy) as unknown as Node<'vec4'>).b;
      const moss = ((deep || rockDetail) ? mix(albedoOf('moss', scaled(fromZ, m)), albedoOf('moss', scaled(fromX, m)), alongX) : over ? mix(albedoOf('moss', face), albedoOf('moss', scaled(fromTop, m)), over) : albedoOf('moss', face)).toVar();
      if (rockDetail && over) moss.assign(mix(moss, albedoOf('moss', scaled(fromTop, m)), over));
      const cling = smoothstep(0.56, 0.68, (vale ? vale.mul(G.valley.moss) : float(0)).add(streak.mul(0.42)).add(wide.g.mul(0.26)).add(mid.r.mul(0.2)).add(n.y.max(0).mul(0.34)).add(wood.mul(n.y.mul(0.3).add(0.12))).add(moss.a.sub(albedo.a).mul(0.16))).mul(deep ? mossAmount.mul(0.95) : bare ? bare.oneMinus().mul(G.cliffMoss) : G.cliffMoss).max(leafage).toVar();
      const leafy = mix(tint(deep ? CONFIG.deep.moss[0] : G.mossDeep), tint(deep ? CONFIG.deep.moss[1] : G.mossFresh), smoothstep(0.4, 0.66, mid.g.mul(0.5).add(streak.mul(0.5)).add(leafage.mul(0.1)))).mul(verdure);
      const recess = rockDetail ? smoothstep(0.24, 0.62, albedo.a).oneMinus().mul(surface.w.oneMinus().mul(0.5).add(0.5)).toVar() : null;
      if (recess && runoff) {
        // Mineral staining, erosion and pale lichen use the scans already in memory.
        const stain = smoothstep(0.54, 0.78, streak).mul(near).mul(cling.oneMinus()).mul(R.mineralShare);
        colour.assign(mix(colour, colour.mul(vec3(...R.mineralTint)), stain));
        const lichen = smoothstep(0.58, 0.78, moss.a).mul(smoothstep(0.44, 0.72, mid.b)).mul(cling.oneMinus()).mul(near).mul(R.lichenShare);
        colour.assign(mix(colour, vec3(luminance(colour)).mul(vec3(1.16, 1.22, 0.96)), lichen));
        colour.mulAssign(recess.mul(near).mul(R.recessDark).oneMinus());
        runoff.assign(smoothstep(0.45, 0.78, streak).mul(0.55).add(recess.mul(0.45)));
      }
      colour.assign(mix(colour, leafy.mul(luminance(moss.rgb)).mul(2.3), cling));
      surface.z.assign(mix(surface.z, 0.86, cling));
      clings.assign(cling.mul(smoothstep(0.5, 0.8, streak)));
      soft.assign(cling);
      bend.assign(mix(vec3(bZ.x, bZ.y, 0), vec3(0, bX.y, bX.x), alongX));
      if (over && nTop) bend.assign(mix(bend, vec3(nTop.x.mul(2).sub(1), 0, nTop.y.mul(-2).add(1)), over));
      bend.mulAssign(farShare.oneMinus().mul(G.normalStrength.cliff));
      if (recess) bend.mulAssign(near.mul(recess.mul(R.reliefBoost)).add(1).mul(near.mul(cling).mul(R.mossReliefReduction).oneMinus()));
      rocky.assign(smoothstep(steep, flat, lean.sub(albedo.a.sub(0.5).mul(relief))).oneMinus());
    });

    If(rocky.lessThan(0.99), () => {
      // Ground, projected from above. A larger, turned copy breaks up the tiling with distance.
      const above: Projection = { uv: p.xz, dx: stepX.xz, dy: stepY.xz };
      const turn = (v: Vec2) => vec2(v.x.mul(0.8).sub(v.y.mul(0.6)), v.x.mul(0.6).add(v.y.mul(0.8)));
      const turned: Projection = { uv: turn(above.uv), dx: turn(above.dx), dy: turn(above.dy) };
      const colourOf = (l: Layer, a: Node<'vec4'>) => {
        const far = albedoOf(l, scaled(turned, 1 / (G.scale[l] * G.farScale))).rgb.toVar(), light = luminance(far).toVar();
        return mix(a.rgb.mul(far.div(light.max(0.02)).mul(light.mul(2).add(0.45)).clamp(0.4, 1.8)), a.rgb, near.mul(0.55).add(0.2));
      };

      const sampled = (metres: number, shift: number) => texture(noise, p.xz.div(metres).add(shift)).grad(above.dx.div(metres), above.dy.div(metres)) as unknown as Node<'vec4'>;
      const soil = albedoOf('soil', scaled(above, 1 / G.scale.soil)).toVar();
      const heights = vec3(soil.a.mul(0.5).add(0.32), 0, 0).toVar();
      const mossColour = vec3(0).toVar(), mossSurface = vec4(0).toVar(), gravelColour = vec3(0).toVar(), gravelSurface = vec4(0).toVar();
      If(mossAmount.greaterThan(0.02), () => {
        const uv = scaled(above, 1 / G.scale.moss), a = albedoOf('moss', uv).toVar(), rgb = colourOf('moss', a).toVar();
        const light = smoothstep(0.46, 0.68, wide.g.mul(0.6).add(mid.r.mul(0.4))).max(wood.mul(0.65)).max(crest.sub(lawn).mul(0.6)).toVar(), hue = regional(mix(tint(G.mossDeep), tint(G.mossFresh), light), light, inFen(p.y).max(crest.max(wood).mul(0.42)), moor);
        mossColour.assign(mix(rgb, hue.mul(luminance(rgb)).mul(2.6), crest.max(wood).mul(0.2).add(0.72)).mul(crest.sub(lawn).mul(G.crest - 1).add(1)).mul(verdure));
        // Further away than grass is drawn, the ground takes on its colour, and the light and dark of its clumps.
        if (kind === 'terrain' || island) {
          const meadow = smoothstep(G.meadow.from[0], G.meadow.from[1], range).mul(smoothstep(0.35, 0.8, mossAmount)).mul(wood.oneMinus()).toVar();
          If(meadow.greaterThan(0.01), () => {
            const tufts = sampled(2.3, 0.4).g.mul(0.6).add(sampled(0.7, 0.13).b.mul(0.4)).toVar(), clump = sampled(CONFIG.forest.grass.clumps, 0).b;
            mossColour.assign(mix(mossColour, hue.mul(tint(G.meadow.tint)).mul(verdure).mul(smoothstep(0.3, 0.7, tufts).mul(0.8).add(0.45)).mul(smoothstep(0.3, 0.7, clump).mul(0.45).add(0.75)).mul(smoothstep(0.3, 0.7, mid.r).mul(0.35).add(0.82)).mul(G.meadow.bright), meadow.mul(G.meadow.share)));
            // So do the drifts of tall flowers on the moor, where they are too far away to be drawn.
            if (kind === 'terrain') If(moor.greaterThan(0.02), () => {
              // Bent, so that the eye finds no rows in it from above.
              const bent = sampled(...DRIFTS.fine).rg.toVar(), strewn = (metres: number, bend: number) => texture(noise, p.xz.div(metres).add(bent.mul(bend))).grad(above.dx.div(metres), above.dy.div(metres)) as unknown as Node<'vec4'>;
              const F = CONFIG.forest.meadow, [blue, violet, rose, white] = F.spires.colours.map(tint), d = drifts(sampled(...DRIFTS.broad), sampled(...DRIFTS.fine)).toVar(), tone = smoothstep(0.42, 0.56, d.w).toVar();
              const spires = mix(mix(blue, violet, smoothstep(0.43, 0.48, d.w)), rose, smoothstep(0.5, 0.56, d.w)), lilies = mix(tint(F.lilies.colours[0]), white, tone), dots = smoothstep(0.52, 0.66, strewn(3.1, 1.9).r.mul(0.45).add(strewn(0.83, 3.7).g.mul(0.55)));
              const share = moor.mul(smoothstep(F.spires.to * 0.55, F.spires.to, range)).mul(smoothstep(0.35, 0.8, mossAmount)).mul(season.flowers.clamp(0, 1)).mul(G.meadow.flowers).mul(dots).toVar();
              mossColour.assign(mix(mossColour, lilies.mul(0.9), d.y.mul(share)));
              mossColour.assign(mix(mossColour, spires.mul(0.9), d.x.mul(share)));
            });
          });
        }
        mossSurface.assign(surfaceOf('moss', uv));
        heights.y.assign(a.a.mul(0.45).mul(smoothstep(0.02, 0.2, mossAmount)).add(mossAmount.mul(1.05)));
      });
      If(gravelAmount.greaterThan(0.02), () => {
        // The scan has a few bright stones that give repeats away, so patches of it are turned and resized.
        const uv = scaled(above, 1 / G.scale.gravel), other = scaled(turned, 1 / (G.scale.gravel * 1.7));
        const patch = smoothstep(0.42, 0.58, mid.g.mul(0.7).add(mid.a.mul(0.3))).toVar();
        const a = mix(albedoOf('gravel', uv), albedoOf('gravel', other), patch).toVar();
        const stones = smoothstep(0.24, 0.5, luminance(a.rgb)).mul(0.55).oneMinus(); // calm the brightest ones
        // Under water the ground between the stones is fine, pale sand.
        gravelColour.assign(deep ? mix(vec3(luminance(a.rgb)), vec3(0.42), 0.62).mul(tint(CONFIG.deep.sand)).mul(1.5) : colourOf('gravel', a).mul(tint(G.gravelTint)).mul(stones));
        if (detail) {
          // Rotate the second scan's tangent-space normal back with its UVs (turn above).
          // The old shader flattened this copy; matching the colour and normal blend reveals gravel relief again.
          const rotated = surfaceOf('gravel', other).toVar(), n = rotated.xy.sub(0.5);
          const corrected = vec2(n.x.mul(0.8).sub(n.y.mul(0.6)), n.x.mul(0.6).add(n.y.mul(0.8))).add(0.5).clamp(0, 1);
          gravelSurface.assign(mix(surfaceOf('gravel', uv), vec4(mix(vec2(0.5), corrected, near), rotated.zw), patch.mul(near.mul(0.3).add(0.7))));
        } else gravelSurface.assign(mix(surfaceOf('gravel', uv), vec4(0.5, 0.5, surfaceOf('gravel', other).zw), patch.mul(0.7)));
        heights.z.assign(a.a.mul(0.6).mul(smoothstep(0.02, 0.2, gravelAmount)).add(gravelAmount.mul(0.95)));
      });

      // Height blending: whichever layer stands tallest wins, with a soft contact zone.
      const window = detail ? mix(float(D.blendWindow), float(D.nearWindow), near).toVar() : float(D.blendWindow);
      const w = heights.sub(max(heights.x, max(heights.y, heights.z)).sub(window)).max(0).toVar();
      // A narrower, softly curved contact zone near the visitor. The old blend returns in the distance.
      // A layer whose height never won gets no weight, even if its texture was not sampled.
      if (detail) w.mulAssign(mix(vec3(1), w.div(window).clamp(0, 1), near.mul(D.edgeCurve)));
      w.divAssign(w.x.add(w.y).add(w.z).max(1e-4));
      const soilColour = colourOf('soil', soil).mul(tint(G.soilTint)).mul(1.15);
      const mixedGround = soilColour.mul(w.x).add(mossColour.mul(w.y)).add(gravelColour.mul(w.z));
      const ground = detail ? mixedGround.toVar() : mixedGround;
      if (contact) {
        // Bounded contact shading: zero on a pure layer, strongest where two or three meet.
        contact.assign(w.x.mul(w.y).add(w.y.mul(w.z)).add(w.z.mul(w.x)).mul(3).mul(near).clamp(0, 1));
        ground.mulAssign(contact.mul(D.contactDark).oneMinus());
        contact.mulAssign(rocky.oneMinus()); // no contact shading on the cliff-only part
      }
      const groundSurface = surfaceOf('soil', scaled(above, 1 / G.scale.soil)).mul(w.x).add(mossSurface.mul(w.y)).add(gravelSurface.mul(w.z)).toVar();
      const groundBend = vec3(groundSurface.x.mul(2).sub(1), 0, groundSurface.y.mul(-2).add(1)).mul(G.normalStrength.ground);
      colour.assign(mix(ground, colour, rocky));
      surface.assign(mix(groundSurface, surface, rocky));
      bend.assign(mix(groundBend, bend, rocky));
      soft.assign(mix(w.y, soft, rocky));
    });

    // Warm mineral crust around the pools and stream beds.
    const crusted = crust.mul(smoothstep(0.2, 0.7, crust.add(mid.a.sub(0.5).mul(0.7)))).toVar();
    colour.assign(mix(colour, tint(G.mineral).mul(luminance(colour).mul(0.7).add(0.42)), crusted.mul(0.82)));

    // Frost lies on all that looks up to the sky, thickest on moss, and in patches.
    if (!cave && !deep) {
      const frost = season.rime.mul(smoothstep(0.3, 0.86, n.y)).mul(soft.mul(0.62).add(0.38)).mul(smoothstep(0.36, 0.66, mid.a.mul(0.6).add(wide.g.mul(0.4))).mul(0.65).add(0.35)).mul(smoothstep(0.1, 0.5, luminance(colour).mul(6)).mul(0.5).add(0.5)).mul(sky.mul(0.7).add(0.3));
      colour.assign(mix(colour, colour.mul(0.9).add(season.white.mul(luminance(colour).mul(1.3).add(0.17))), frost.mul(0.8)));
    }

    // Damp ground is darker and smoother. Rain adds to the same term.
    const wet = max(damp.mul(0.38), wetness).mul(rocky.mul(0.35).oneMinus()).toVar();
    if (contact) {
      // Reuse the scan's occlusion as a proxy for microscopic recesses. Moisture settles there first.
      // A dry surface stays dry; flat/convex surfaces retain more of their dry texture.
      const recess = surface.w.oneMinus().mul(D.recessAo).add(contact.mul(D.recessContact)).clamp(0, 1);
      wet.mulAssign(mix(float(1), mix(float(D.wetDry), float(D.wetRecess), recess), near.mul(rocky.oneMinus())));
      wet.assign(wet.clamp(0, 1));
    }
    if (runoff) {
      wet.mulAssign(mix(float(1), mix(float(R.wetDry), float(R.wetRecess), runoff), near.mul(rocky)));
      wet.assign(wet.clamp(0, 1));
    }
    colour.mulAssign(wet.mul(0.42).oneMinus());
    const roughness = mix(surface.z, surface.z.mul(0.45), wet).sub(crusted.mul(0.12)).clamp(0.12, 1);

    // Between the leaves of a bush it is dark.
    if (island) colour.mulAssign(leafage.mul(G.bushShade).oneMinus());
    const bent = n.add(bend).normalize();
    outNormal.assign(drift ? drift.turn(bent) : bent);
    outRoughness.assign(roughness);
    outShine.assign(mix(float(1), float(G.mossShine), soft.mul(wetness.max(atmosphere.stars).oneMinus())));
    // Trees shade the ground below them from the open sky. The map covers all land within reach.
    const shade = island || cave || deep ? float(0) : texture(field, mapUv(p.xz)).a.mul(smoothstep(0.2, 0.7, n.y));
    // Rock of the deep: near the seam it is lit like the bed of the pond, further down only by what the water lets through.
    const above = deep ? smoothstep(CONFIG.world.deep.seam - 2.6, CONFIG.world.deep.seam, p.y).toVar() : float(1);
    outOcclusion.assign(surface.w.mul(sky).mul(shade.mul(0.36).oneMinus()).mul(above));
    if (contact) outOcclusion.mulAssign(contact.mul(D.contactAo).oneMinus());
    // Sunlight filtered by the crowns brings green into the shade below them.
    outLeafLight.assign(colour.mul(tint(G.leafLightColour)).mul(shade.mul(G.leafLight).mul(atmosphere.daylight)));
    // At night, light from the crowns falls on whatever faces up. Floating rocks catch it from below.
    const seen = mix(colour, vec3(luminance(colour)), deep ? 0.12 : 0.4).toVar(); // green moss would swallow all blue and rose
    // In the cave only its own lamps count. They fade out toward the fall, where the cliff begins.
    if (lamps) outLeafLight.addAssign(lamps.at(positionWorld, bent, cameraPosition.sub(positionWorld).div(range.max(1e-3)), seen, roughness.oneMinus().mul(CONFIG.cave.gloss)).mul(masks.g.mul(masks.g).mul(surface.w)).mul(smoothstep(CONFIG.world.cave.seam, CONFIG.world.cave.seam + 3, p.z)));
    else if (water) outLeafLight.addAssign(water.light(positionWorld, bent, cameraPosition.sub(positionWorld).div(range.max(1e-3)), seen, roughness.oneMinus().mul(CONFIG.deep.gloss), masks.r).mul(masks.g.mul(0.75).add(0.25)).mul(surface.w).mul(above.oneMinus()));
    else outLeafLight.addAssign(seen.mul(waves.around(p.xz)).mul(island ? mix(n.y.mul(-0.4).add(0.4), n.y.mul(0.5).add(0.5), lawn.max(wood)) : n.y.mul(0.5).add(0.5)).mul(surface.w).mul(CONFIG.waves.ground));
    // After dark, threads of light run through the moss, with small sparks along them. Slow pulses travel from place to place.
    // Which size of the noise fits is worked out once. Reads with gradients would find it out again each time, slowly.
    const pixel = max(stepX.dot(stepX), stepY.dot(stepY)).max(1e-9).log2().mul(0.5).add(Math.log2(noise.image.width) - 0.4).toVar();
    // The pattern lies on floors and ceilings from above, and on walls from the side they face, or it would be drawn out into stripes. An uneven border hides where one ends.
    const border = mid.a.sub(0.5).mul(0.3).toVar(), laid = select(n.y.abs().add(border).greaterThan(0.64), p.xz, select(n.x.abs().add(border).greaterThan(n.z.abs()), vec2(p.z, p.y.add(7.3)), vec2(p.x.add(3.7), p.y))).toVar();
    const threads = (metres: number, shift: number) => texture(noise, laid.div(metres).add(shift)).level(pixel.sub(Math.log2(metres)).max(0)) as unknown as Node<'vec4'>;
    // A ring of light runs along fine threads, and only brushes what lies between them.
    If(lightRings.count.greaterThan(0), () => {
      const net = threads(2.2, 0.21).toVar(), dust = threads(0.8, 0.6).a.toVar(), lines = smoothstep(0.68, 0.88, net.b).mul(dust.mul(1.6).add(0.3)).add(smoothstep(0.66, 0.85, dust).mul(0.55));
      outLeafLight.addAssign(lightRings.at(positionWorld).mul(mix(lines.mul(1.7).add(luminance(colour).mul(2.2).add(0.05).min(0.4)).mul(smoothstep(0.1, 0.75, n.y).mul(0.75).add(0.25)), lines.mul(0.45).add(0.4), wood)).mul(surface.w.mul(surface.w)).mul(CONFIG.rings.ground));
    });
    const grown = mix(mossAmount.mul(leafage.mul(0.8).oneMinus()), clings.mul(CONFIG.night.cliff / CONFIG.night.moss), rocky).mul(crusted.oneMinus()).toVar();
    if (!cave && !deep) If(atmosphere.stars.greaterThan(0.01).and(grown.greaterThan(0.03)), () => {
      const net = threads(3.1, 0).toVar(), dust = threads(0.95, 0.37).a.toVar(), pulse = sin(worldTime.mul(0.5).sub(wide.r.mul(34)).sub(net.r.mul(9))).mul(0.42).add(0.58);
      const colony = smoothstep(0.5, 0.66, mid.g.mul(0.6).add(wide.b.mul(0.4))).mul(0.9).add(0.1), veins = smoothstep(0.765, 0.9, net.b).mul(dust.mul(1.9).add(0.05)).mul(0.85).add(smoothstep(0.72, 0.86, dust).mul(smoothstep(0.45, 0.7, net.g).mul(1.5).add(0.12))).mul(pulse).mul(colony);
      // The ground keeps to the first two colours of its region. The third is for flowers and lamps.
      outLeafLight.addAssign(night(shadeOf(p.xz, mid.a).mul(0.5)).mul(veins).mul(surface.w.mul(surface.w).mul(1.2)).mul(grown).mul(atmosphere.stars).mul(flowering.amount.mul(CONFIG.wonders.bloom.moss).add(1)).mul(CONFIG.night.moss));
    });
    if (island) {
      const spots = texture(noise, p.xz.div(3.1).add(p.y.mul(0.13)));
      outLeafLight.addAssign(tint(G.rootGlowColour).mul(smoothstep(0.56, 0.8, spots.r.mul(0.5).add(mid.g.mul(0.2)).add(surface.w.mul(0.3)))).mul(luminance(colour).mul(3).min(1)).mul(wood).mul(n.y.max(0)).mul(atmosphere.daylight.oneMinus()).mul(G.rootGlow));
    }
    if (kind === 'terrain') If(p.x.greaterThan(G.snow.from), () => {
      // In patches that are large enough to be seen from the heath. Finer ones would only flicker there.
      const fields = texture(noise, p.xz.add(p.y.mul(0.6)).div(290)).level(float(1));
      const lies = smoothstep(G.snow.heights[0], G.snow.heights[1], p.y.add(fields.g.sub(0.5).mul(52)).add(wide.g.sub(0.5).mul(10))).mul(smoothstep(0.2, 0.56, n.y.add(fields.a.sub(0.5).mul(0.34))));
      colour.assign(mix(colour, tint(G.snow.colour), lies));
    });
    finish?.({ colour, normal: outNormal as unknown as Vec3, roughness: outRoughness as unknown as Float, light: outLeafLight as unknown as Vec3, range });
    return vec4(colour, 1);
  })();
  material.normalNode = cameraViewMatrix.mul(vec4(outNormal, 0)).xyz.normalize();
  material.roughnessNode = outRoughness;
  material.shine = outShine;
  material.aoNode = outOcclusion;
  material.emissiveNode = outLeafLight;
  if (cave || deep) {
    material.fog = false; // no mist from the canyon gets in here
    // Seen from far away, its entrance lies in the mist like everything around it, or it would show through a bank of it.
    if (cave) material.outputNode = mix(output, atmosphere.fogNode(), smoothstep(30, 70, positionWorld.sub(cameraPosition).length()).mul(atmosphere.enclosed.oneMinus()));
    const sky = varying(attribute('color', 'vec4')) as unknown as Node<'vec4'>;
    const lit = deep ? smoothstep(CONFIG.world.deep.seam - 2.6, CONFIG.world.deep.seam, positionWorld.y) : smoothstep(0.03, 0.2, sky.r);
    material.receivedShadowNode = ((shadow: Float) => shadow.mul(lit)) as never; // and no sun, once the forest is no longer drawn
  }
  return material;
};
