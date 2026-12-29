// Shapes for the dreams: the petal that carries somebody very small, and what lies beside them in the morning. Pure functions.
import type { Dream } from './dreams.ts';

export interface Shape { position: number[]; normal: number[]; /** What it is, two places on it, and one more number. */ part: number[]; index: number[] }
/** What the shader paints: the first number of `part`. */
export const STUFF = { globe: 0, ring: 1, shell: 2, cup: 3, dew: 4, petal: 5 } as const;

const TURN = Math.PI * 2, empty = (): Shape => ({ position: [], normal: [], part: [], index: [] });

/** A skin of `rows` × `cols` fields. The normals follow from the shape. */
const skin = (s: Shape, kind: number, rows: number, cols: number, at: (u: number, v: number) => [number, number, number], more = 0, flip = false): void => {
  const base = s.position.length / 3, d = 1e-3, sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const u = r / rows, v = c / cols, p = at(u, v), a = sub(at(Math.min(1, u + d), v), at(Math.max(0, u - d), v)), b = sub(at(u, v + d), at(u, v - d));
    let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    n = l > 1e-12 ? n.map((x) => (flip ? -x : x) / l) : [0, u < 0.5 ? -1 : 1, 0];
    s.position.push(...p); s.normal.push(...n); s.part.push(kind, u, v, more);
    if (r && c) { const e = base + r * (cols + 1) + c, f = e - cols - 1; s.index.push(...(flip ? [f - 1, f, e - 1, f, e, e - 1] : [f - 1, e - 1, f, f, e - 1, e])); }
  }
};

/** Half the length of the petal, and half its width. */
export const PETAL = { long: 0.36, wide: 0.3 };
/** Its tip lies at -z. It is hollow like a boat, so nobody falls out. */
export const petal = (): Shape => {
  const s = empty();
  // From the middle to the rim, so that the outline is round everywhere.
  skin(s, STUFF.petal, 14, 112, (u, v) => {
    const a = v * TURN, c = Math.cos(a), n = Math.sin(a), turn = Math.atan2(n, c), notch = 1 - 0.055 * Math.exp(-((turn / 0.2) ** 2)), slim = 1 - 0.34 * Math.max(0, -c) ** 1.6;
    const x = n * u * slim * notch, t = -c * u * notch, wave = (0.006 * Math.sin(a * 5 + 1) + 0.005 * Math.sin(a * 11) + 0.0025 * Math.sin(a * 23 + 2)) * u ** 3;
    return [x * PETAL.wide, 0.1 * x * x + 0.1 * Math.max(0, -t) ** 2.2 + 0.075 * Math.max(0, t) ** 2.6 + wave, t * PETAL.long];
  }, 0, true);
  // The shader wants to know how far along and how far across it is.
  for (let i = 0; i < s.position.length / 3; i++) { if (i < 113) s.normal.splice(i * 3, 3, 0, 1, 0); s.part[i * 4 + 1] = 0.5 + s.position[i * 3 + 2] / PETAL.long / 2; s.part[i * 4 + 3] = s.part[i * 4 + 2]; s.part[i * 4 + 2] = 0.5 + s.position[i * 3] / PETAL.wide / 2; }
  return s;
};

/** A globe with a ring, as large as a plum. */
const planet = (): Shape => {
  const s = empty(), R = 0.052, tilt = 0.42, c = Math.cos(tilt), n = Math.sin(tilt), lean = ([x, y, z]: number[]): [number, number, number] => [x * c - y * n, x * n + y * c + R * 1.2, z];
  skin(s, STUFF.globe, 16, 26, (u, v) => { const a = v * TURN, b = (u - 0.5) * Math.PI * 0.9999; return lean([Math.cos(b) * Math.cos(a) * R, Math.sin(b) * R * 0.95, Math.cos(b) * Math.sin(a) * R]); }, 0, true);
  skin(s, STUFF.ring, 3, 56, (u, v) => { const a = v * TURN, r = R * (1.36 + 0.78 * u); return lean([Math.cos(a) * r, 0, Math.sin(a) * r]); });
  return s;
};

/** A shell that winds around itself. It lies on its side. */
const shell = (): Shape => {
  const s = empty(), TURNS = 2.7, GROWS = 2.5, R = 0.094, lean = 0.62, c = Math.cos(lean), n = Math.sin(lean);
  skin(s, STUFF.shell, 84, 16, (u, v) => {
    const k = R * GROWS ** (-(1 - u) * TURNS), a = u * TURNS * TURN + 0.5, b = v * TURN, mouth = 1 + 0.16 * Math.max(0, (u - 0.93) / 0.07) ** 2, rib = 1 + 0.028 * Math.sin(u * TURNS * TURN * 5.5) * Math.min(1, u * 1.6), tube = k * 0.42 * mouth * rib;
    const out = k * 0.6 + Math.cos(b) * tube, x = Math.cos(a) * out, y = Math.sin(a) * out, z = Math.sin(b) * tube * 1.22;
    return [x, y * c - z * n + 0.066, y * n + z * c];
  });
  return s;
};

/** A cup for somebody very small, cut from a bud, with a drop of dew in it. */
const cup = (): Shape => {
  const s = empty(), wave = (v: number, h: number) => 1 + 0.07 * h * h * Math.cos(v * TURN * 6), wall = (h: number) => 0.011 + 0.043 * Math.sin(Math.min(1, h * 1.05) * 1.45) ** 0.85;
  const at = (h: number, v: number, thick: number): [number, number, number] => { const r = (wall(h) - thick) * wave(v, h), a = v * TURN; return [Math.cos(a) * r, 0.016 + 0.068 * h + 0.004 * h * h * Math.cos(v * TURN * 6), Math.sin(a) * r]; };
  skin(s, STUFF.cup, 12, 36, (u, v) => at(u, v, 0), 0, true);
  skin(s, STUFF.cup, 9, 36, (u, v) => at(0.3 + 0.7 * u, v, 0.0045), 1);
  // Its foot, and a handle that is the stalk it hung from.
  skin(s, STUFF.cup, 4, 24, (u, v) => { const a = v * TURN, r = 0.026 - 0.016 * Math.sin(u * Math.PI * 0.5); return [Math.cos(a) * r, u * 0.019, Math.sin(a) * r]; }, 2, true);
  skin(s, STUFF.cup, 18, 8, (u, v) => { const a = -0.5 + u * 3.3, b = v * TURN, r = 0.0042 * (1.25 - 0.5 * u), R = 0.0235, x = 0.046 + Math.sin(a) * R, y = 0.043 + Math.cos(a) * R; return [x + Math.sin(a) * Math.cos(b) * r, y + Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r]; }, 2, true);
  skin(s, STUFF.dew, 7, 26, (u, v) => { const a = v * TURN, b = u * Math.PI * 0.5, r = Math.cos(b) * 0.0425; return [Math.cos(a) * r, 0.058 + Math.sin(b) * 0.011, Math.sin(a) * r]; }, 0, true);
  return s;
};

export const KEEPSAKE_SHAPES: Record<Dream, () => Shape> = { planet, sea: shell, small: cup };
