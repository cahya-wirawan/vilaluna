import { fibres, wildlifeDetail } from './surfaceGrain.ts';
import { Color, DoubleSide, type Node, type TextureNode } from 'three/webgpu';
import {
  attribute, cameraPosition, cameraViewMatrix, cos, cross, dot, float, Fn, fwidth, hash, int, ivec2, mix, normalLocal, normalView, output, positionGeometry, positionViewDirection,
  positionWorld, property, sin, smoothstep, step, uint, uniform, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const M = CONFIG.wildlife.moths, PI_INVERSE = 1 / Math.PI;
const colour = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
const passed = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(type: T, name: string) => varyingProperty(type, name) as unknown as Node<T> & { assign(v: unknown): void };

/**
 * Six wings of stained glass: dark lead lines, panes of clear colour, and a small rose window in the
 * middle of each wing. Place and speed come from the textures that Moths writes every frame.
 */
export const createMothMaterial = ({ atmosphere, waves }: AnimalShading, state: { place: TextureNode; flight: TextureNode; width: number }): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'moth';
  const vNormal = passed('vec3', 'vMothNormal'), vWing = passed('vec4', 'vMothWing'), vLook = passed('vec4', 'vMothLook');

  m.positionNode = Fn(() => {
    const me = int(attribute('iWho', 'float') as unknown as Node<'float'>).toVar(), at = ivec2(me.mod(int(state.width)), me.div(int(state.width)));
    const place = (state.place as unknown as { load(uv: unknown): Vec4 }).load(at).toVar(), flight = (state.flight as unknown as { load(uv: unknown): Vec4 }).load(at).toVar();
    const r1 = hash(uint(me).add(uint(17))).toVar(), r2 = hash(uint(me).add(uint(4401))).toVar(), wing = attribute('aWing', 'vec4') as unknown as Vec4; // along 0..1, across -1..1, pair (-1: body), side
    const isWing = step(-0.5, wing.z).toVar(), size = r2.mul(r2).mul(0.7).add(0.72).mul(M.span).mul(smoothstep(M.farthest, M.farthest * 0.7, place.xyz.sub(cameraPosition).length())).toVar();

    // Wings beat one pair after the other. Tips lag behind the shoulders, so each wing bends like a leaf.
    const beat = place.w.sub(wing.z.mul(0.75)).sub(wing.x.mul(0.85)).toVar(), effort = flight.w.toVar();
    const angle = sin(beat).mul(mix(float(0.12), float(0.95), effort)).add(mix(float(0.3), float(0.18), effort)).add(wing.z.mul(-0.07)).mul(isWing).toVar();
    const out = positionGeometry.x.abs().toVar(), side = wing.w;
    const local = vec3(side.mul(out.mul(cos(angle))), out.mul(sin(angle)).add(positionGeometry.y), positionGeometry.z).toVar();
    const flat = attribute('normal', 'vec3') as unknown as Vec3, n0 = mix(flat, vec3(side.mul(sin(angle)).negate(), cos(angle), 0), isWing).toVar();

    // Head first along the flight, body hanging a little, leaning into turns.
    const way = vec3(flight.x, flight.y.mul(0.45), flight.z).add(vec3(sin(r1.mul(6.28)), 0, cos(r1.mul(6.28))).mul(0.12)).normalize().toVar();
    const lean = sin(time.mul(0.9).add(r1.mul(40))).mul(0.3).toVar(), right = cross(way, vec3(0, 1, 0)).normalize().toVar(), up = cross(right, way).toVar();
    const r = right.mul(cos(lean)).add(up.mul(sin(lean))).toVar(), u = cross(r, way).toVar(), tip = float(0.42).sub(effort.mul(0.12));
    const f = way.mul(cos(tip)).add(u.mul(sin(tip))).toVar(), top = cross(r, f).toVar();
    const turn = (v: Vec3) => r.mul(v.x).add(top.mul(v.y)).sub(f.mul(v.z));
    const n = turn(n0).normalize().toVar();
    vNormal.assign(n);
    vWing.assign(wing);
    vLook.assign(vec4(r1, r2, positionGeometry.z, effort));
    normalLocal.assign(n.mul(step(0, dot(n, atmosphere.lampDirection)).mul(2).sub(1)));
    // The body bobs against the beat of the wings.
    return place.xyz.add(turn(local).mul(size)).add(vec3(0, sin(place.w.add(2.4)).mul(0.05).mul(effort).mul(size), 0));
  })();

  const outPane = property('vec3', 'mothPane'), outGlow = property('vec3', 'mothGlow'), outRough = property('float', 'mothRough');
  m.colorNode = Fn(() => {
    const along = vWing.x, across = vWing.y, pair = vWing.z, r1 = vLook.x, r2 = vLook.y;
    const isWing = step(-0.5, pair).toVar(), k = pair.add(1).max(0).toVar();
    // Panes: ribs run from shoulder to rim, short bars cross them like bricks.
    const lane = across.mul(0.5).add(0.5).mul(4.6).add(sin(along.mul(5).add(k)).mul(0.16)).toVar(), column = lane.floor().toVar(), inLane = lane.fract().toVar();
    const bar = along.mul(5.2).add(column.mul(0.37)).add(k.mul(0.21)).toVar(), row = bar.floor().toVar(), inBar = bar.fract().toVar();
    const pick = hash(uint(column.add(9)).mul(uint(131)).add(uint(row.add(3)).mul(uint(17))).add(uint(k).mul(uint(911)))).toVar();
    const rose = vec2(along.sub(0.6).mul(2.4), across.mul(0.62).sub(0.04)).toVar(), circle = rose.length().toVar(), petals = sin(rose.y.atan(rose.x).mul(8)).toVar();
    const inRose = step(circle, 0.4).toVar(), core = step(circle, 0.15).toVar();

    // Three glasses per moth, from a warm, a cool or a rosy window.
    const window = r1.mul(2.999).floor().toVar(), warm = step(window, 0.5), rosy = step(1.5, window), cool = warm.oneMinus().mul(rosy.oneMinus());
    const mixed = (a: Vec3, b: Vec3, c: Vec3) => a.mul(warm).add(b.mul(cool)).add(c.mul(rosy)).toVar();
    const one = mixed(colour(M.amber), colour(M.teal), colour(M.coral)), two = mixed(colour(M.coral), colour(M.blue), colour(M.violet)), three = mixed(colour(M.pearl), colour(M.amber), colour(M.pearl));
    const pane = mix(mix(one, two, step(0.42, pick)), three, step(0.8, pick)).mul(pick.mul(5.3).fract().mul(0.4).add(0.75)).toVar();
    pane.assign(mix(pane, mix(two, three, step(0, petals)), inRose));
    pane.assign(mix(pane, one.mul(1.2), core));

    // Lead. Far away the lines are thinner than a pixel, so they fade into the glass.
    const line = (d: Float, w: number) => { const soft = fwidth(d).add(1e-4).toVar(); return smoothstep(float(w).add(soft), float(w).sub(soft.mul(0.3)), d).mul(float(w * 2.4).div(soft).clamp(0, 1)); };
    const lead = line(inLane.min(inLane.oneMinus()), 0.065).max(line(inBar.min(inBar.oneMinus()), 0.06)).mul(inRose.oneMinus()).toVar();
    lead.assign(lead.max(line(circle.sub(0.4).abs(), 0.035)).max(line(circle.sub(0.15).abs(), 0.03)).max(line(petals.abs(), 0.2).mul(inRose).mul(core.oneMinus()).mul(0.8)));
    const rim = smoothstep(0.88, 0.95, across.abs()).max(smoothstep(0.93, 0.97, along)).toVar();
    lead.assign(lead.max(rim).mul(isWing));

    // Body: dark velvet with pale bands.
    const velvet = mix(vec3(0.035, 0.022, 0.03), colour(M.pearl).mul(0.55), smoothstep(0.25, 0.6, sin(vLook.z.mul(70))).mul(0.6)).toVar();
    if (wildlifeDetail) {
      // Fine scales soften the pane without breaking the stained-glass motif.
      pane.mulAssign(fibres(across.mul(185), along.mul(64)).mul(lead.oneMinus()).mul(0.09).add(1));
    }
    outPane.assign(pane.mul(lead.mul(0.94).oneMinus()).mul(isWing));
    outRough.assign(mix(float(0.75), mix(float(0.22), float(0.6), lead), isWing));
    // Sky seen through the glass, and at night a light of its own that answers the trees.
    const through = positionWorld.sub(cameraPosition).normalize(), night = atmosphere.stars.mul(M.nightGlow).mul(sin(time.mul(1.1).add(r2.mul(31))).mul(0.3).add(0.7));
    outGlow.assign(outPane.mul(atmosphere.radiance(vec3(through.x, through.y.abs().add(0.05), through.z).normalize()).mul(0.75).add(night).add(waves.around(positionWorld.xz).mul(1.4))));
    return vec4(mix(velvet, mix(pane.mul(0.3), vec3(0.018, 0.013, 0.015), lead), isWing), 1);
  })();
  const toEye = cameraPosition.sub(positionWorld), face = vNormal.normalize();
  m.normalNode = cameraViewMatrix.mul(vec4(face.mul(step(0, dot(face, toEye)).mul(2).sub(1)), 0)).xyz.normalize();
  m.roughnessNode = outRough;
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.08));
  m.transmission = ({ lightDirection, lightColor }) => {
    const behind = dot(normalView, lightDirection).negate().max(0), glare = dot(positionViewDirection, lightDirection).negate().max(0).pow(5);
    return lightColor.mul(outPane).mul(behind.mul(1.5).add(glare.mul(2)).add(0.18)).mul(PI_INVERSE);
  };
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
