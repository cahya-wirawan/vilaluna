// Where the great planet stands in the sky, and what of it lies in a given direction. It never moves: this moon always shows it the same side.
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { direction } from '../rendering/atmosphere.ts';

const P = CONFIG.sky.planet, RAD = Math.PI / 180;

/** The middle of the globe, and two directions across it: along the rings, and up from them. `size`: its radius on a plane at distance 1. */
export const planetFrame = (() => {
  const centre = direction(P.azimuthDeg, P.elevationDeg), roll = P.ringRollDeg * RAD;
  const right = new Vector3().crossVectors(centre, new Vector3(0, 1, 0)).normalize(), up = new Vector3().crossVectors(right, centre).normalize();
  return {
    centre, size: Math.tan(P.radiusDeg * RAD),
    along: right.clone().multiplyScalar(Math.cos(roll)).addScaledVector(up, Math.sin(roll)),
    above: up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(right, -Math.sin(roll)),
  };
})();

/** How far from the middle of the planet a direction leads, in radii of the globe: across the globe, and in the plane of its rings. */
export const onPlanet = (dir: Vector3): { globe: number; ring: number } => {
  const { centre, along, above, size } = planetFrame, ahead = dir.dot(centre);
  if (ahead < 0.3) return { globe: Infinity, ring: Infinity };
  const x = dir.dot(along) / ahead / size, y = dir.dot(above) / ahead / size;
  return { globe: Math.hypot(x, y), ring: Math.hypot(x, y / P.ringOpening) };
};
