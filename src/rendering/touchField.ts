import { DataTexture, LinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType, Vector2, Vector3, type Node } from 'three/webgpu';
import { float, Fn, If, smoothstep, texture, uniform, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;

const F = CONFIG.floor, N = F.mapSize, CELL = F.wide / N, HALF = F.wide / 2;
/** Folding runs past 1, and what lies above holds a plant closed for a while. */
const FOLD_TOP = 1 + F.foldStay / F.foldOpen;
const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * What the ground remembers of the feet and hands that touched it. A small map lies around the
 * player and wraps at its edges, so a place keeps its texel while the player walks: four numbers per
 * texel say which way the grass was pushed, how far plants fold, and how much light a print lends.
 */
class TouchField {
  private readonly state = new Float32Array(N * N * 4);
  private readonly bytes = new Uint8Array(N * N * 4);
  private readonly map: DataTexture;
  private readonly centre = uniform(new Vector2(1e6, 1e6));
  private readonly active = uniform(0);
  /** A round place where no grass grows, because something has been laid open there: x, z and how wide. */
  readonly clearing = uniform(new Vector3(0, 0, 0));
  private column = 1e6;
  private row = 1e6;
  private busy = false;

  constructor() {
    this.bytes.fill(0);
    for (let i = 0; i < N * N; i++) this.bytes[i * 4] = this.bytes[i * 4 + 1] = 128;
    this.map = new DataTexture(this.bytes, N, N, RGBAFormat, UnsignedByteType);
    this.map.magFilter = this.map.minFilter = LinearFilter;
    this.map.wrapS = this.map.wrapT = RepeatWrapping;
    this.map.needsUpdate = true;
  }

  /** Runs `each` for every texel within `radius` of a place that the map covers. */
  private around(x: number, z: number, radius: number, each: (at: number, dx: number, dz: number, d: number) => void): void {
    for (let j = Math.floor((z - radius) / CELL); j <= (z + radius) / CELL; j++) {
      if (Math.abs(j - this.row) >= N / 2) continue;
      for (let i = Math.floor((x - radius) / CELL); i <= (x + radius) / CELL; i++) {
        if (Math.abs(i - this.column) >= N / 2) continue;
        const dx = (i + 0.5) * CELL - x, dz = (j + 0.5) * CELL - z, d = Math.hypot(dx, dz);
        if (d < radius) each((((j % N) + N) % N * N + ((i % N) + N) % N) * 4, dx, dz, d);
      }
    }
    this.busy = true;
  }

  /** A foot in the grass. `vx`, `vz`: the way it moves; grass bends aside and forward. */
  press(x: number, z: number, vx: number, vz: number, dt: number, radius: number = F.press): void {
    const s = this.state, soon = 1 - Math.exp(-dt / 0.09), pace = Math.min(1, Math.hypot(vx, vz)) / (Math.hypot(vx, vz) || 1);
    this.around(x, z, radius, (k, dx, dz, d) => {
      const w = smooth(clamp(1.35 * (1 - d / radius))), now = Math.hypot(s[k], s[k + 1]);
      if (w <= now) return;
      let px = dx / (d + 0.05) + vx * pace * 0.55, pz = dz / (d + 0.05) + vz * pace * 0.55;
      const l = Math.hypot(px, pz) || 1;
      px *= w / l; pz *= w / l;
      s[k] += (px - s[k]) * soon;
      s[k + 1] += (pz - s[k + 1]) * soon;
    });
  }

  /** Something warm is close: plants fold up. */
  fold(x: number, z: number, dt: number, radius: number = F.fold): void {
    const s = this.state, step = dt / F.foldSeconds;
    this.around(x, z, radius, (k, _dx, _dz, d) => {
      const w = clamp(2.1 * (1 - d / radius)) * FOLD_TOP;
      if (w > s[k + 2]) s[k + 2] = Math.min(w, s[k + 2] + step);
    });
  }

  /** Light left behind by a print or a hand. */
  light(x: number, z: number, radius: number, strength: number): void {
    const s = this.state;
    this.around(x, z, radius, (k, _dx, _dz, d) => { s[k + 3] = Math.max(s[k + 3], strength * smooth(1 - d / radius)); });
  }

  /** Follows the player, lets everything recover, and hands the map to the shaders. */
  update(x: number, z: number, dt: number): void {
    this.follow(Math.floor(x / CELL), Math.floor(z / CELL));
    this.centre.value.set(x, z);
    if (!this.busy) return;
    const { state: s, bytes: b } = this, rise = dt / F.rise, open = dt / F.foldOpen, fade = dt / (F.print.seconds * 0.8);
    let left = false;
    for (let k = 0; k < s.length; k += 4) {
      const p = Math.abs(s[k]) + Math.abs(s[k + 1]);
      if (p === 0 && s[k + 2] === 0 && s[k + 3] === 0) {
        b[k] = b[k + 1] = 128; b[k + 2] = b[k + 3] = 0;
        continue;
      }
      left = true;
      let shown = 0;
      if (p > 0) {
        const l = Math.hypot(s[k], s[k + 1]), less = Math.max(0, l - rise);
        s[k] *= less / l; s[k + 1] *= less / l;
        shown = less > 0 ? smooth(less) / less : 0; // slow at both ends
      }
      s[k + 2] = Math.max(0, s[k + 2] - open);
      s[k + 3] = Math.max(0, s[k + 3] - fade);
      b[k] = 128 + Math.round(s[k] * shown * 127);
      b[k + 1] = 128 + Math.round(s[k + 1] * shown * 127);
      b[k + 2] = Math.round(smooth(Math.min(1, s[k + 2])) * 255);
      b[k + 3] = Math.round(Math.min(1, s[k + 3]) * 255);
    }
    this.busy = left;
    this.active.value = left ? 1 : 0;
    this.map.needsUpdate = true;
  }

  /** Clears the rows and columns that have come into reach, which still hold what lay on the far side. */
  private follow(column: number, row: number): void {
    const dc = column - this.column, dr = row - this.row, s = this.state;
    this.column = column;
    this.row = row;
    if (!dc && !dr) return;
    if (Math.abs(dc) >= N || Math.abs(dr) >= N) { s.fill(0); return; }
    const wrap = (i: number) => ((i % N) + N) % N;
    for (let n = 0; n < Math.abs(dc); n++) {
      const i = wrap(dc > 0 ? column + N / 2 - 1 - n : column - N / 2 + n);
      for (let j = 0; j < N; j++) s.fill(0, (j * N + i) * 4, (j * N + i) * 4 + 4);
    }
    for (let n = 0; n < Math.abs(dr); n++) {
      const j = wrap(dr > 0 ? row + N / 2 - 1 - n : row - N / 2 + n);
      s.fill(0, j * N * 4, (j + 1) * N * 4);
    }
  }

  /** For vertex shaders: push along x and z, folding, and light. All zero away from the player, and where `matters` is 0. */
  at(xz: Vec2, matters: Float = float(1)): Vec4 {
    return Fn(() => {
      const out = vec4(0).toVar();
      If(this.active.mul(matters).greaterThan(0.5), () => {
        const off = xz.sub(this.centre).abs().toVar(), near = smoothstep(HALF - 0.4, HALF - 2, off.x.max(off.y)).toVar();
        If(near.greaterThan(0), () => {
          const t = (texture(this.map, xz.div(F.wide)) as unknown as { level(n: Node<'float'>): Vec4 }).level(float(0)).toVar();
          out.assign(vec4(t.xy.mul(255 / 127).sub(128 / 127), t.zw).mul(near));
        });
      });
      return out;
    })() as unknown as Vec4;
  }

  /** 1 where grass may grow, 0 within the clearing. */
  free(xz: Vec2): Float {
    const { clearing: c } = this;
    return smoothstep(c.z.mul(0.9), c.z.mul(1.14).add(0.001), xz.sub(c.xy).length());
  }

  /** Draws a small plant together, up and away from the player. Wood and leaves both use it, so they stay attached. */
  gather(rest: Vec3, root: Vec3, height: Float, fold: Float): Vec3 {
    const out = rest.xz.sub(root.xz), lift = rest.y.sub(root.y).abs().div(height).min(1), away = root.xz.sub(this.centre);
    const lean = away.div(away.length().add(0.25)).mul(lift.mul(lift).mul(F.lean).mul(fold));
    return rest.add(vec3(lean.x.sub(out.x.mul(fold).mul(0.4)), out.length().mul(fold).mul(0.34), lean.y.sub(out.y.mul(fold).mul(0.4))));
  }
}

export const touchField = new TouchField();
