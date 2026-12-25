// The colours of the night. Every region has a family of its own, and plants, moss, water and lights in the air all
// take theirs from here, so that a place glows in shades that belong together.
import { Color, type Node } from 'three/webgpu';
import { cos, float, Fn, fract, If, mix, positionWorld, sin, smoothstep, step, uniform, varying, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { inFen, onMoor } from './regions.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Float = Node<'float'>;
type Family = [Vec3, Vec3, Vec3];
const N = CONFIG.night, C = N.colours;
/** In radians per second. */
const BREATH = { quick: (Math.PI * 2) / N.breathSeconds[0], slow: (Math.PI * 2) / N.breathSeconds[1] };
const family = (list: string[]) => list.map((hex) => uniform(new Color(hex))) as unknown as Family;
const terraces = family(C.terraces), fen = family(C.fen), moor = family(C.moor), aloft = family(C.aloft);

/** 0..1: which of the three colours of its region something takes. Neighbours are alike, but never quite the same. */
export const shadeOf = (xz: Vec2, individual: Float): Float =>
  sin(xz.x.mul(0.11).add(xz.y.mul(0.07))).mul(cos(xz.y.mul(0.09).sub(xz.x.mul(0.05)))).mul(0.32).add(0.5).add(individual.sub(0.5).mul(0.62)).clamp(0, 1) as unknown as Float;

const among = ([a, b, c]: Family, t: Float): Vec3 => mix(mix(a, b, smoothstep(0.2, 0.45, t)), c, smoothstep(0.55, 0.8, t)) as unknown as Vec3;

/** The colour of light at a place. `y` is the height of the ground there, `t` comes from `shadeOf`. */
export const nightHue = (x: Float, y: Float, t: Float): Vec3 => Fn(() => {
  const heath = onMoor(x, y).toVar(), up = smoothstep(26.5, 30, y).mul(heath.oneMinus()).mul(step(x, 84)).toVar(), low = inFen(y).toVar(), rest = up.oneMinus().mul(heath.oneMinus()).toVar(), out = vec3(0).toVar();
  // Nearly every place belongs to one region only, so three of the four are skipped.
  for (const [colours, share] of [[terraces, rest.mul(low.oneMinus())], [fen, rest.mul(low)], [moor, heath.mul(up.oneMinus())], [aloft, up]] as [Family, Float][]) {
    const part = share.toVar();
    If(part.greaterThan(0.002), () => { out.addAssign(among(colours, t).mul(part)); });
  }
  return out;
})() as unknown as Vec3;

/**
 * The same colours for wide surfaces, up to the second one of a family (`t` below 0.5). What a region looks like changes slowly,
 * so it is worked out at the corners of the mesh, and each pixel only mixes two colours.
 */
export const nightGround = (): ((t: Float) => Vec3) => {
  const a = varying(nightHue(positionWorld.x, positionWorld.y, float(0))) as unknown as Vec3, b = varying(nightHue(positionWorld.x, positionWorld.y, float(0.5))) as unknown as Vec3;
  return (t) => mix(a, b, smoothstep(0.2, 0.45, t)) as unknown as Vec3;
};

// The same sums for the CPU, which paints the light that trees throw on the ground.
const colours = Object.fromEntries(Object.entries(C).map(([k, list]) => [k, list.map((hex) => new Color(hex))])) as Record<keyof typeof C, Color[]>;
const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const shadeAt = (x: number, z: number, individual: number): number => clamp(Math.sin(x * 0.11 + z * 0.07) * Math.cos(z * 0.09 - x * 0.05) * 0.32 + 0.5 + (individual - 0.5) * 0.62);
export const nightColour = (x: number, y: number, t: number): Color => {
  const from = colours[y < -7 ? 'fen' : y > 27.8 ? (x > 77 ? 'moor' : 'aloft') : 'terraces'];
  return from[0].clone().lerp(from[1], smooth(0.2, 0.45, t)).lerp(from[2], smooth(0.55, 0.8, t));
};

/** Slow breathing of a light, 0.35..1. Every plant has its own rhythm. */
export const breathe = (time: Float, individual: Float): Float =>
  sin(time.mul(fract(individual.mul(7.7)).mul(BREATH.quick - BREATH.slow).add(BREATH.slow)).add(individual.mul(40))).mul(0.32).add(0.68) as unknown as Float;
