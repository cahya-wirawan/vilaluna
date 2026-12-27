import type { DataTexture, MeshStandardNodeMaterial, Vector4 } from 'three/webgpu';
import { float, int, mix, positionWorld, sin, smoothstep, step, texture, varying, vec2, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import { SETTINGS, type CarvedSpot } from '../world/carvedStones.ts';
import type { CaveLight } from './caveLight.ts';
import { attr, colour as tint, type Float, type Vec4 } from './creatureNodes.ts';
import { createGroundMaterial, type GroundShading } from './groundMaterial.ts';
import { nightHue } from './night.ts';
import { sharedArray } from './shared.ts';
import type { Underwater } from './underwater.ts';
import { worldTime } from './worldTime.ts';

const C = CONFIG.carved;

/**
 * Mossy rock with one side that is worn smooth, and lines cut into it. As long as nothing wakes them they are as good as gone.
 * Rain leaves the lines pale while the rock around them turns dark, mist hangs in them as dew, and a voice fills them with light.
 * So does a falling star, the low sun with gold, the song of the crystals in the cave, and what drifts in the deep.
 *
 * `states`, `spots`: all of them, wherever they stand. `lamps` or `water`: for those that stand in the cave or in the deep.
 */
export const createCarvedMaterial = (shading: GroundShading, map: DataTexture, states: Vector4[], spots: readonly CarvedSpot[], { lamps, water }: { lamps?: CaveLight; water?: Underwater } = {}): MeshStandardNodeMaterial => {
  const place = lamps ? 'cave' : water ? 'deep' : 'open', here = (name: CarvedSpot['name']) => place === (SETTINGS[name] === 'cave' ? 'cave' : SETTINGS[name] === 'deep' ? 'deep' : 'open');
  const at = varying(attr('aCarve', 'vec4')) as unknown as Vec4, list = sharedArray(states, 'vec4'), { noise, atmosphere } = shading, count = spots.length;
  const is = (name: CarvedSpot['name']): Float => { const i = spots.findIndex((s) => s.name === name); return step(float(i - 0.5), at.z).mul(step(at.z, float(i + 0.5))) as Float; };
  const m = createGroundMaterial(shading, lamps ? 'cave' : water ? 'deep' : 'rock', {
    lamps, water,
    bare: at.w.mul(0.92) as Float,
    finish: ({ colour, normal, roughness, light, range }) => {
      const state = (list.element(int(at.z.add(0.5))) as unknown as Vec4).toVar(), face = at.w.toVar(), px = 1.6 / quality.carving;
      const u = at.x.mul(count).fract(), grain = texture(noise, vec2(u, at.y).mul(1.3).add(at.z.mul(0.31))).toVar(), fine = texture(noise, vec2(u, at.y).mul(7)).toVar(), chip = texture(noise, vec2(u, at.y).mul(2.6).add(0.4)).toVar();
      // A hand has cut these lines, and time has gnawed at them: they waver, and are now wider and now narrower.
      const hand = chip.xy.sub(0.5).mul(0.011).toVar(), ragged = fine.a.sub(0.5).mul(0.13).add(chip.b.sub(0.5).mul(0.1)).toVar(), read = (du: number, dv: number) => texture(map, vec2(at.x.add(hand.x.add(du * px).div(count)), at.y.add(hand.y).add(dv * px))) as unknown as Vec4;
      const line = read(0, 0).toVar(), depth = (r: Float): Float => smoothstep(0.4, 0.63, r.add(ragged)) as Float, shown = state.x, uneven = grain.r.sub(0.5);
      // How far each picture has come at this point. Only those that stand here take part.
      const parts = new Map<CarvedSpot['name'], Float>(), come = float(0).toVar(), part = (name: CarvedSpot['name'], far: () => unknown) => { if (here(name)) { const v = is(name).mul(far() as Float).mul(step(0.001, shown)).clamp(0, 1).toVar(); parts.set(name, v as Float); come.addAssign(v); } };
      const lead = state.y.mul(1.06).sub(line.g).toVar();
      part('rain', () => smoothstep(0, 0.3, shown.mul(1.55).sub(at.y).add(uneven.mul(0.5)).sub(0.12)));
      part('mist', () => smoothstep(0, 0.45, shown.mul(1.75).sub(at.y.oneMinus()).add(uneven.mul(0.9)).sub(0.2)));
      part('song', () => smoothstep(0, 0.012, lead).mul(shown));
      part('arrival', () => smoothstep(0, 0.4, shown.mul(1.6).sub(grain.b.mul(1.5)).add(0.15)));
      part('farewell', () => smoothstep(0, 0.25, shown.mul(1.5).sub(u).add(uneven.mul(0.4)).sub(0.12)));
      part('tree', () => smoothstep(0, 0.35, shown.mul(1.65).sub(at.y.oneMinus()).add(uneven.mul(0.7)).sub(0.16)));
      part('deep', () => smoothstep(0, 0.45, shown.mul(1.7).sub(grain.g.mul(0.9)).sub(fine.g.mul(0.35)).add(0.1)));
      const cut = depth(line.r).mul(face).toVar(), hard = smoothstep(0.45, 0.56, line.r.add(ragged)).mul(face).toVar(), core = smoothstep(0.5, 0.64, line.r.add(ragged.mul(0.5))).toVar(), worn = smoothstep(0.3, 0.62, grain.g.mul(0.6).add(fine.a.mul(0.4))).toVar();
      // The youngest of them has not lost as much as the others.
      const least = here('farewell') ? mix(float(C.relief.hidden), float(C.relief.last), is('farewell')) : float(C.relief.hidden);
      const relief = mix(mix(least, float(C.relief.known), state.z).mul(worn), float(C.relief.shown), come).mul(face).mul(smoothstep(34, 14, range)).toVar();
      // The lines are real grooves: their sides catch the light.
      const du = depth(read(1, 0).r).sub(depth(read(-1, 0).r)).toVar(), dv = depth(read(0, 1).r).sub(depth(read(0, -1).r)).toVar(), n = normal.toVar(), across = vec3(n.z, 0, n.x.negate()).normalize();
      normal.assign(n.add(across.mul(du).sub(vec3(0, 1, 0).mul(dv)).mul(relief.mul(1.7))).normalize());
      // Light from the sky does not get below the upper edge of a groove, and lies on the lower one.
      const lip = dv.mul(relief).mul(0.95).oneMinus().clamp(0.22, 1.5).toVar();
      const pecked = line.a.mul(smoothstep(0.35, 0.6, fine.a.mul(0.65).add(fine.b.mul(0.35)))).mul(cut.oneMinus()).mul(face).toVar(), shine = line.b.toVar();
      colour.mulAssign(cut.mul(relief).mul(0.42).oneMinus());
      const { rain, mist, song, arrival, farewell, tree, deep } = Object.fromEntries(parts) as Partial<Record<CarvedSpot['name'], Float>>;
      const wet = (rain ?? float(0)).toVar();
      if (rain) colour.mulAssign(wet.mul(face).mul(0.4).oneMinus());
      colour.assign(mix(colour, colour.mul(1.5).add(tint(C.colours.lime).mul(0.035)), pecked.mul(come)));
      if (rain) {
        // The rock is dark with water, but lime stays pale in the lines.
        colour.assign(mix(colour, mix(tint(C.colours.lime), tint(C.colours.ochre), shine).mul(fine.r.mul(0.7).add(core.mul(0.3)).add(0.18)), hard.mul(wet).mul(worn.mul(0.5).add(0.42))));
        roughness.assign(mix(roughness, float(0.8), hard.mul(wet)));
        light.addAssign(tint(C.colours.ochre).mul(hard.mul(shine).mul(wet).mul(C.glow.ochre)));
      }
      colour.mulAssign(mix(float(1), lip, face));
      // Something that lives in the lines doesn't look like a lamp: it is brighter here, darker there, and slowly on the move.
      const alive = (pace: number) => smoothstep(0.25, 0.75, fine.r.mul(0.55).add(chip.g.mul(0.45))).mul(1.5).add(0.12).mul(mix(float(1), lip, 0.6)).mul(sin(worldTime.mul(pace).sub(line.g.mul(40))).mul(0.22).add(0.78)).mul(core.mul(0.65).add(0.35)), halo = smoothstep(0.05, 0.5, line.r).mul(face).toVar();
      if (mist) {
        // Dew gathers in the lines, and where the people carry their lights it seems to burn.
        const damp = mist.toVar(), bead = smoothstep(0.62, 0.8, fine.a), day = atmosphere.stars.oneMinus();
        colour.mulAssign(damp.mul(face).mul(0.22).oneMinus());
        light.addAssign(tint(C.colours.dew).mul(hard.mul(shine.oneMinus()).mul(bead.mul(1.7).add(core.mul(0.4)).add(0.16)).add(pecked.mul(0.06))).mul(damp).mul(C.glow.dew).mul(day.mul(0.6).add(0.4)));
        const lantern = sin(worldTime.mul(0.9).add(line.g.mul(70))).mul(0.14).add(0.86);
        light.addAssign(tint(C.colours.lantern).mul(hard.mul(shine).add(smoothstep(0.02, 0.5, line.r).mul(shine).mul(0.16))).mul(damp).mul(lantern).mul(C.glow.lantern));
      }
      if (song) {
        // A voice: light runs along the lines in the order in which they were cut.
        const head = smoothstep(0.075, 0, lead).mul(step(state.y, 0.999)), hue = nightHue(positionWorld.x, positionWorld.y, float(0.2));
        light.addAssign(mix(mix(hue, vec3(1), 0.12), tint(C.colours.lantern), shine).mul(hard.mul(alive(0.7)).add(halo.mul(0.1))).mul(song).mul(head.mul(1.5).add(shine.mul(0.8)).add(0.55)).mul(C.glow.song));
        light.addAssign(hue.mul(pecked).mul(song).mul(0.1));
      }
      if (arrival) {
        // Starlight: cold and fine, with a few grains that sparkle slowly. The seeds from the sky burn in it.
        const grains = smoothstep(0.6, 0.78, fine.a).mul(sin(worldTime.mul(0.8).add(fine.b.mul(50))).mul(0.4).add(0.6));
        light.addAssign(mix(tint(C.colours.star), tint(C.colours.lantern), shine.mul(0.75)).mul(hard.mul(grains.mul(1.5).add(core.mul(0.5)).add(0.12).add(shine.mul(0.7))).add(halo.mul(shine.mul(0.2).add(0.07)))).mul(arrival).mul(C.glow.star));
        light.addAssign(tint(C.colours.star).mul(pecked).mul(arrival).mul(0.06));
      }
      if (farewell) {
        // The low sun gets into the lines from one side, and gilds them.
        const gold = tint(C.colours.gold);
        colour.assign(mix(colour, gold.mul(fine.r.mul(0.5).add(0.5)), hard.mul(farewell).mul(0.8)));
        roughness.assign(mix(roughness, float(0.36), hard.mul(farewell)));
        light.addAssign(gold.mul(hard.mul(alive(0.35)).mul(shine.mul(1.2).add(0.6)).add(halo.mul(0.07)).add(pecked.mul(0.05))).mul(farewell).mul(C.glow.gold));
      }
      if (tree) {
        // The colours of the crystals climb out of the ground, as sap does in a root.
        const shift = at.y.mul(1.1).add(u.mul(0.55)).add(grain.a.sub(0.5).mul(0.5)).sub(worldTime.mul(0.02)).toVar(), tone = (k: number) => sin(shift.mul(6.283).add(k)).mul(0.5).add(0.5), hues = CONFIG.cave.colours;
        const hue = mix(mix(tint(hues[2]), tint(hues[3]), tone(0)), mix(tint(hues[1]), tint(hues[6]), tone(2.6)), smoothstep(0.35, 0.65, tone(4.4))).toVar(), wave = sin(at.y.mul(16).add(worldTime.mul(1.1))).mul(0.3).add(0.8);
        light.addAssign(mix(hue, tint(C.colours.lantern), shine).mul(hard.mul(alive(0.6)).mul(wave).mul(shine.mul(0.8).add(0.7)).add(halo.mul(0.09)).add(pecked.mul(0.08))).mul(tree).mul(C.glow.crystals));
      }
      if (deep) {
        // Small living lights drift in and settle along the lines, bead by bead.
        const drift = texture(noise, vec2(u, at.y).mul(5.3).add(vec2(sin(worldTime.mul(0.11)).mul(0.02), worldTime.mul(0.006)))).toVar(), beads = smoothstep(0.56, 0.76, drift.a), dust = smoothstep(0.7, 0.86, drift.a).mul(smoothstep(0, 0.42, line.r)).mul(face);
        light.addAssign(mix(tint(C.colours.plankton), tint(C.colours.lantern), shine.mul(0.8)).mul(hard.mul(beads.mul(1.5).add(core.mul(0.35)).add(0.16).add(shine.mul(0.6))).add(dust.mul(0.22)).add(halo.mul(0.05)).add(pecked.mul(0.05))).mul(deep).mul(C.glow.plankton));
      }
    },
  });
  m.name = 'carved';
  return m;
};
