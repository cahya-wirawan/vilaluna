import { Color, Quaternion, Vector3, Vector4, type Node } from 'three/webgpu';
import { cross, dot, exp, float, Fn, fwidth, If, mix, smoothstep, uniform, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { direction, type Atmosphere, type Vec3 } from './atmosphere.ts';
import { each, sharedArray, sharedCount, upTo } from './shared.ts';

type Float = Node<'float'>;
type Vec4 = Node<'vec4'>;
const S = CONFIG.wonders.stars, RAD = Math.PI / 180, MOST = 6;
const source = direction(S.from.azimuthDeg, S.from.elevationDeg);

/** One of them. `from` is where it lights up, `axis` what it turns around, `arc` how far it goes in radians. */
interface Star { from: Vector3; axis: Vector3; arc: number; seconds: number; tail: number; fade: number; age: number; bright: number; great: boolean }

/**
 * Slow shooting stars. They are drawn in the sky itself: a bright head that moves on a great circle, and a tail that is left
 * behind and fades. The sky is part of the mirror image, so pools show them too. All seem to come from one place, as they do
 * when a moon passes through the dust of a comet.
 */
export class FallingStars {
  /** One lights up at this direction in the sky. */
  onFall: (at: Vector3, to: Vector3, seconds: number, great: boolean) => void = () => {};
  /** How many there have been. */
  total = 0;
  private readonly atmosphere: Atmosphere;
  private readonly all: (Star | null)[] = Array(MOST).fill(null);
  /** Direction of the head and its light; direction back along the tail and its length; light of the tail, and how far it has spread. */
  private readonly heads = Array.from({ length: MOST }, () => new Vector4());
  private readonly tails = Array.from({ length: MOST }, () => new Vector4());
  private readonly looks = Array.from({ length: MOST }, () => new Vector4());
  private readonly nodes = { head: sharedArray(this.heads, 'vec4'), tail: sharedArray(this.tails, 'vec4'), look: sharedArray(this.looks, 'vec4') };
  private readonly count = sharedCount();
  private readonly turn = new Quaternion();
  private readonly back = new Vector3();
  private wait = 1.5;

  constructor(atmosphere: Atmosphere) {
    this.atmosphere = atmosphere;
  }

  /** Lets one fall. `yaw`: where someone looks who should see it. */
  begin(yaw: number, great = this.total % S.great.every === S.great.every - 1, random = Math.random): void {
    const free = this.all.indexOf(null);
    if (free < 0) return;
    const between = ([a, b]: readonly number[]) => a + (b - a) * random(), more = great ? S.great.longer : 1;
    // It passes a place in the view, on the line that leads there from where all of them come from.
    const aside = (random() * 2 - 1) * S.asideDeg, middle = direction(-yaw / RAD + aside, between(S.heightDeg));
    const axis = new Vector3().crossVectors(source, middle).normalize(), away = source.angleTo(middle), arc = Math.min(between(S.arcDeg) * more * RAD, away * 1.5);
    const from = source.clone().applyAxisAngle(axis, Math.max(0.06, away - arc * 0.55));
    const star: Star = { from, axis, arc, seconds: between(S.seconds) * more, tail: S.tailDeg * more * RAD, fade: S.fade * more, age: 0, bright: (0.6 + 0.5 * random()) * (great ? S.great.brighter : 1), great };
    this.all[free] = star;
    this.total++;
    this.onFall(from, from.clone().applyAxisAngle(axis, arc), star.seconds, great);
  }

  /** `share`: how thickly they fall, 0..1. */
  update(dt: number, share: number, yaw: number): void {
    if (share > 0.02 && (this.wait -= dt * share) < 0) {
      this.wait = S.every[0] + (S.every[1] - S.every[0]) * Math.random();
      this.begin(yaw);
    }
    this.all.forEach((s, i) => {
      const head = this.heads[i], tail = this.tails[i], look = this.looks[i];
      if (!s) return void look.set(0, 0, 0, 0);
      s.age += dt;
      const on = Math.min(1, s.age / s.seconds), over = Math.max(0, s.age - s.seconds), left = Math.max(0, 1 - over / s.fade);
      if (left <= 0) { this.all[i] = null; return void look.set(0, 0, 0, 0); }
      // It slows down a little toward its end. Then the head goes out, and the tail stays for a while.
      const gone = s.arc * (on * 1.25 - on * on * 0.25), burn = Math.min(1, s.age / 0.5) * (1 - Math.min(1, Math.max(0, on - 0.8) / 0.2) ** 2);
      const at = this.back.copy(s.from).applyQuaternion(this.turn.setFromAxisAngle(s.axis, gone));
      head.set(at.x, at.y, at.z, s.bright * burn);
      const to = at.cross(s.axis); // back the way it came
      tail.set(to.x, to.y, to.z, Math.max(0.004, Math.min(gone, s.tail)));
      look.set(s.bright * Math.min(1, s.age / 0.7) * left * left, 1 + over * 0.7, 0, 0);
    });
    this.count.value = upTo(this.all, (s) => s !== null);
  }

  /** Directions of those that can be seen at this moment. */
  get visible(): Vector3[] {
    return this.heads.filter((_, i) => this.looks[i].x > 0.25).map((h) => new Vector3(h.x, h.y, h.z));
  }

  /** What they add to the sky in a direction. */
  node(dir: Vec3): Vec3 {
    const A = this.atmosphere, [near, middle, far] = S.colours.map((hex) => uniform(new Color(hex)) as unknown as Vec3);
    return Fn(() => {
      // The size of a pixel, asked for before anything branches. A tail thinner than that would break into dots.
      const sum = vec3(0).toVar(), pixel = fwidth(dir).length().mul(0.55).toVar();
      each(this.count, (i) => {
        const head = (this.nodes.head.element(i) as unknown as Vec4).toVar(), back = (this.nodes.tail.element(i) as unknown as Vec4).toVar(), look = (this.nodes.look.element(i) as unknown as Vec4).toVar();
        const side = dot(dir, cross(head.xyz, back.xyz)).abs().toVar(), ahead = dot(dir, head.xyz).toVar();
        If(side.lessThan(0.06).and(ahead.greaterThan(0.5)), () => {
          const along = (dot(dir, back.xyz) as Float).atan(ahead).toVar(), x = along.div(back.w).toVar(), wide = float(S.width).mul(look.y).mul(x.clamp(0, 1).mul(-0.55).add(1)).toVar(), seen = wide.max(pixel).toVar();
          const line = exp(side.div(seen).pow(2).negate()).mul(wide.div(seen)).add(exp(side.div(wide.mul(-5))).mul(0.07));
          const trail = line.mul(smoothstep(-0.002, 0.004, along)).mul(x.oneMinus().max(0).pow(1.7)).mul(look.x);
          const spot = along.mul(along).add(side.mul(side)).toVar(), size = float(S.width * 1.7).max(pixel).toVar(), light = exp(spot.div(size.mul(size)).negate()).mul(1.9).add(exp(spot.sqrt().div(-0.011)).mul(0.16)).mul(head.w);
          sum.addAssign(mix(mix(near, middle, smoothstep(0.05, 0.4, x)), far, smoothstep(0.35, 0.95, x)).mul(trail).add(mix(vec3(1), near, 0.35).mul(light)));
        });
      });
      return sum.mul(S.glow).mul(A.stars).mul(smoothstep(0.015, 0.12, dir.y)).mul(A.overcast.mul(0.85).oneMinus());
    })();
  }
}
