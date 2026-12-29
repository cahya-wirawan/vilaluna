import { Color, Matrix3, Matrix4, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { direction } from '../rendering/atmosphere.ts';
import { DREAMS, type Dream } from './dreams.ts';
import { planetFrame } from './planet.ts';

const D = CONFIG.day, E = CONFIG.wonders.eclipse;

/** Everything about the light that changes with the hour. */
export interface DayLight {
  zenith: Color; middle: Color; horizon: Color; glow: Color; lamp: Color;
  brightness: number; power: number; ambient: number; exposure: number; mist: number; stars: number; waves: number; planetGlow: number;
}

const COLOURS = ['zenith', 'middle', 'horizon', 'glow', 'lamp'] as const;
const NUMBERS = ['brightness', 'power', 'ambient', 'exposure', 'mist', 'stars', 'waves', 'planetGlow'] as const;
const entry = (k: typeof E.light) => ({ ...Object.fromEntries(COLOURS.map((c) => [c, new Color(k[c])])), ...Object.fromEntries(NUMBERS.map((n) => [n, k[n]])) }) as unknown as DayLight;
/** The light of each dream. */
const dreamt = Object.fromEntries(DREAMS.map((d) => [d, entry(CONFIG.dreams[d].light)])) as Record<Dream, DayLight>;
const keys = D.keys.map((k) => ({ hour: k.hour, ...entry(k) })), shade = entry(E.light);

/** Hours at which the table has an entry. The sky light is baked once for each. */
export const keyHours = keys.map((k) => k.hour);

const wrap = (hour: number) => ((hour % 24) + 24) % 24;

/** The two table entries around an hour, and how far it has moved from the first to the second. */
export const between = (hour: number): { from: number; to: number; share: number } => {
  const h = wrap(hour);
  let to = keys.findIndex((k) => k.hour > h);
  if (to < 0) to = 0;
  const from = (to + keys.length - 1) % keys.length, start = keys[from].hour, length = wrap(keys[to].hour - start);
  return { from, to, share: wrap(h - start) / length };
};

/** Mixes the two nearest entries of the table. */
export const lightAt = (hour: number, out: DayLight): DayLight => {
  const { from, to, share } = between(hour), a = keys[from], b = keys[to];
  for (const c of COLOURS) out[c].lerpColors(a[c], b[c], share);
  for (const n of NUMBERS) out[n] = a[n] + (b[n] - a[n]) * share;
  // The lamp changes from the sun to the planet and back while it is dark, so the switch is never seen.
  const gap = Math.min(...D.lampChange.map((c) => Math.abs(wrap(hour - c + 12) - 12))), t = Math.min(1, gap / D.lampFade);
  out.power *= t * t * (3 - 2 * t);
  return out;
};

/** The light of a dream. */
export const lightOf = (dream: Dream, out: DayLight): DayLight => {
  for (const c of COLOURS) out[c].copy(dreamt[dream][c]);
  for (const n of NUMBERS) out[n] = dreamt[dream][n];
  return out;
};

export const emptyLight = (): DayLight => ({
  zenith: new Color(), middle: new Color(), horizon: new Color(), glow: new Color(), lamp: new Color(),
  brightness: 0, power: 0, ambient: 0, exposure: 1, mist: 1, stars: 0, waves: 0, planetGlow: 0,
});

/** True while the sun is the lamp. Otherwise light and shadows come from the planet. */
export const sunIsLamp = (hour: number): boolean => wrap(hour) > D.lampChange[0] && wrap(hour) < D.lampChange[1];

/** A circle over the sky through three points: where the sun rises, where it stands at its highest, and where it sets. */
const circle = (rise: Vector3, noon: Vector3, set: Vector3) => {
  const pole = new Vector3().crossVectors(noon.clone().sub(rise), set.clone().sub(rise)).normalize(), centre = pole.clone().multiplyScalar(pole.dot(rise));
  const angleOf = (p: Vector3) => {
    const x = noon.clone().sub(centre), y = new Vector3().crossVectors(pole, x), q = p.clone().sub(centre);
    return Math.atan2(q.dot(y), q.dot(x));
  };
  const first = angleOf(rise), last = angleOf(set), full = Math.PI * 2 * Math.sign(last - first);
  /** How far the sky has turned since noon, in radians. */
  const angle = (hour: number): number => {
    const h = wrap(hour), { sunrise, sunset } = D;
    if (h >= sunrise && h <= sunset) return first + (last - first) * (h - sunrise) / (sunset - sunrise);
    return last + (first + full - last) * wrap(h - sunset) / (24 - (sunset - sunrise));
  };
  return { pole, angle, at: (hour: number, out: Vector3): Vector3 => out.copy(noon).sub(centre).applyAxisAngle(pole, angle(hour)).add(centre).normalize() };
};
const usual = circle(direction(D.sun.riseAzimuthDeg, 0), direction(D.sun.noonAzimuthDeg, D.sun.noonElevationDeg), direction(D.sun.setAzimuthDeg, 0));
/** The path on the day of an eclipse. In the middle of it lies the planet. */
const behind = circle(direction(E.sun.riseAzimuthDeg, 0), planetFrame.centre.clone(), direction(E.sun.setAzimuthDeg, 0));
const aim = new Vector3(), axis = new Vector3();

/** Where the sun is. `low`: 0 on its usual path, 1 on the one that leads behind the planet. */
export const sunAt = (hour: number, out: Vector3, low = 0): Vector3 => {
  if (low >= 1) return behind.at(hour, out);
  usual.at(hour, out);
  if (low <= 0) return out;
  behind.at(hour, aim);
  axis.crossVectors(out, aim).normalize();
  return out.applyAxisAngle(axis, out.angleTo(aim) * low).normalize();
};

/** What is left of the light when the planet stands before the sun. `sunlight`: what still gets past it. `dark`: how dark the sky has become. */
export const eclipsed = (light: DayLight, sunlight: number, dark: number): DayLight => {
  const power = light.power * sunlight + shade.power * dark;
  for (const c of COLOURS) light[c].lerp(shade[c], dark);
  for (const n of NUMBERS) light[n] += (shade[n] - light[n]) * dark;
  light.power = power;
  return light;
};

const turn = new Matrix4();
/** Turns a direction in the sky back into the frame of the stars. */
export const starFrame = (hour: number, out: Matrix3): Matrix3 => out.setFromMatrix4(turn.makeRotationAxis(usual.pole, -usual.angle(hour)));

/** The time of day. It runs by itself, can be moved, and can be held. */
export class DayClock {
  hour: number;
  /** Midnights that have passed. Turning the time back past midnight takes one away. */
  day = 0;
  held = false;

  constructor(hour = D.startHour) {
    this.hour = wrap(hour);
  }

  advance(dt: number): void {
    if (!this.held) this.shift((dt * 24) / (D.minutes * 60));
  }

  shift(hours: number): void {
    const to = this.hour + hours;
    this.day += Math.floor(to / 24);
    this.hour = wrap(to);
  }

  set(hour: number): void {
    this.hour = wrap(hour);
  }

  get name(): string {
    const h = this.hour;
    return h < 4.6 ? 'night' : h < 6.6 ? 'dawn' : h < 10.5 ? 'morning' : h < 14.5 ? 'midday' : h < 17.6 ? 'afternoon' : h < 20.3 ? 'dusk' : 'night';
  }
}
