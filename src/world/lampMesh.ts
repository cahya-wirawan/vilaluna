// The old lamp flowers and the one to carry, as one sees them, and the light that they cast.
import { Color, Group, Mesh, Sphere, Vector3, type BufferGeometry, type DataTexture, type Frustum, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Atmosphere } from '../rendering/atmosphere.ts';
import { Glows } from '../rendering/glows.ts';
import { lampLight } from '../rendering/lampLight.ts';
import { createLampMaterial, lampStates } from '../rendering/lampMaterial.ts';
import { reflectIn } from '../rendering/reflection.ts';
import { castIn } from '../rendering/sun.ts';
import { staticGeometry } from './geometry.ts';
import { HAND } from './handLamp.ts';
import type { Lamps } from './lamps.ts';
import { addLamp, lightOf, Skin, tipOf, type LampForm } from './lampShape.ts';
import { random } from './noise.ts';
import type { Rim } from './rim.ts';

const L = CONFIG.lamps, smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** What the air and the time of day do to them. */
export interface LampAir { /** How dark it is where the visitor is, 0..1. */ dark: number; night: number; now: number; wind: number; /** How much mist or rain is in the air, 0..1. */ thick: number; hidden: boolean; /** Light from something else in the meadow. */ also?: { at: Vector3; colour: Color; strength: number; reach: number } }

export class LampMesh {
  readonly group = new Group();
  readonly hand: Mesh;
  private readonly lamps: Lamps;
  private readonly rim: Rim;
  private readonly small: { x: number; y: number; z: number }[];
  private readonly old: Mesh;
  private readonly stars: Glows;
  private readonly oldStates;
  private readonly handStates;
  private readonly ball = new Sphere();
  private readonly heart = new Vector3();
  private readonly amber = new Color(L.colour);
  private readonly phase: number[];

  constructor(lamps: Lamps, rim: Rim, noise: DataTexture, atmosphere: Atmosphere) {
    this.lamps = lamps;
    this.rim = rim;
    this.small = rim.lamps.map((l) => lightOf(l));
    this.group.name = 'lamps';
    this.oldStates = lampStates(lamps.old.length);
    this.handStates = lampStates(1);
    lamps.old.forEach((l, i) => { const t = tipOf(l); this.oldStates.tips[i].set(t.x, t.y, t.z, 0); });
    const t = tipOf(HAND);
    this.handStates.tips[0].set(t.x, t.y, t.z, 0);
    const put = (geometry: BufferGeometry, old: boolean) => {
      const mesh = new Mesh(geometry, createLampMaterial(old ? this.oldStates : this.handStates, noise, old));
      mesh.name = old ? 'old_lamps' : 'hand_lamp';
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      return mesh;
    };
    this.old = put(shapes(lamps.old, { rows: 34, around: 7, facets: 20, leaves: 'old' }), true);
    castIn(this.old, [0], true);
    reflectIn(this.old);
    this.hand = put(shapes([HAND], { rows: 44, around: 10, facets: 40, leaves: 'hand' }), false);
    this.stars = new Glows('lamp_stars', lamps.old.length, false, atmosphere);
    this.group.add(this.old, this.stars.mesh);
    const rnd = random(CONFIG.world.seed + 98);
    this.phase = lamps.old.map(() => rnd() * 6.283);
  }

  update(camera: PerspectiveCamera, frustum: Frustum, mirror: Frustum | null, air: LampAir): void {
    const { lamps, rim, ball, stars, oldStates } = this, { hand } = lamps, eye = camera.position, [near, gone] = L.light.fades, seen = (at: { x: number; y: number; z: number }, r: number) => { ball.center.set(at.x, at.y, at.z); ball.radius = r; return frustum.intersectsSphere(ball) || !!mirror?.intersectsSphere(ball); };
    let any = false;
    lampLight.begin();
    stars.begin();
    if (!air.hidden) {
      const { also } = air;
      if (also && also.strength > 0 && seen(also.at, also.reach)) lampLight.add(also.at, also.colour, also.strength * (1 - smooth(near, gone, eye.distanceTo(also.at))), also.reach, eye.distanceTo(also.at));
      lamps.old.forEach((l, i) => {
        const far = eye.distanceTo(this.heart.set(l.heart.x, l.heart.y, l.heart.z)), bright = lamps.shine(l, air.night, air.now), c = l.colour, sway = 0.035 * air.wind;
        oldStates.looks[i].set(c.r, c.g, c.b, bright);
        oldStates.sways[i].set(Math.sin(air.now * 0.83 + this.phase[i]) * sway, 0, Math.sin(air.now * 0.67 + this.phase[i] * 2) * sway, lamps.open(l));
        any ||= far < 130 && seen(l.heart, 4);
        if (bright <= 0) return;
        if (far < gone && seen(l.heart, L.light.reach)) lampLight.add(l.heart, c, L.light.strength * bright * (1 - smooth(near, gone, far)), L.light.reach, far);
        // Too far away for its bell to be more than a dot: a point of light, which the mist can hide.
        const star = smooth(L.star.from[0], L.star.from[1], far) * smooth(0.05, 0.6, air.night) * Math.min(1, bright) * (1 - 0.85 * air.thick * smooth(30, 140, far));
        if (star > 0.004 && seen(l.heart, 2)) stars.add(l.heart, star, L.star.size + L.star.grows * far, 1, L.star.bright, c);
      });
      rim.light.forEach((v, i) => {
        const at = this.small[i], far = eye.distanceTo(this.heart.set(at.x, at.y, at.z));
        if (v > 0.004 && far < gone && seen(at, L.ledge.reach)) lampLight.add(at, this.amber, L.ledge.strength * v * (L.byDay + (1 - L.byDay) * air.night) * (1 - smooth(near, gone, far)), L.ledge.reach, far);
      });
    }
    this.old.visible = any;
    // The one to carry goes everywhere.
    const bright = hand.shine(hand.own ? air.dark : air.night), c = hand.colour, [state] = this.handStates.looks, far = eye.distanceTo(hand.heart);
    this.hand.visible = hand.seen && (hand.own || (!air.hidden && far < 60)) && seen(hand.heart, 1.6);
    this.hand.matrix.copy(hand.matrix);
    this.hand.matrixWorld.copy(hand.matrix);
    this.handStates.sways[0].set(hand.sway.x, 0, hand.sway.z, hand.open);
    state.set(c.r, c.g, c.b, bright);
    if (hand.seen && bright > 0 && far < gone && seen(hand.heart, L.hand.light.reach) && (hand.own || !air.hidden)) lampLight.add(hand.heart, c, L.hand.light.strength * bright, L.hand.light.reach, hand.own ? 0 : far);
    stars.end();
    lampLight.end();
  }
}

const shapes = (list: readonly LampForm[], o: Parameters<typeof addLamp>[3]): BufferGeometry => {
  const skin = new Skin();
  list.forEach((l, i) => addLamp(skin, l, i, o));
  return staticGeometry({ position: [skin.position, 3], normal: [skin.normal, 3], aSign: [skin.sign, 4] }, skin.index);
};
