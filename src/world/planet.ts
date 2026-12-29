// Where the great planet stands in the sky, and what of it lies in a given direction. It never moves: this moon always shows it the
// same side. Only in dreams it comes near.
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { direction } from '../rendering/atmosphere.ts';

const P = CONFIG.sky.planet, RAD = Math.PI / 180;

/** The middle of the globe, and two directions across it: along the rings, and up from them. `size`: its radius on a plane at distance 1. */
export const planetFrame = { centre: new Vector3(), along: new Vector3(), above: new Vector3(), size: 1 };

/** Puts it at a place in the sky. `radiusDeg`: how large it looks from here. The shaders share these vectors, so nothing else has to be told. */
export const placePlanet = (azimuthDeg: number, elevationDeg: number, radiusDeg: number): void => {
  const { centre, along, above } = planetFrame, roll = P.ringRollDeg * RAD;
  centre.copy(direction(azimuthDeg, elevationDeg));
  const right = new Vector3().crossVectors(centre, new Vector3(0, 1, 0)).normalize(), up = new Vector3().crossVectors(right, centre).normalize();
  along.copy(right).multiplyScalar(Math.cos(roll)).addScaledVector(up, Math.sin(roll));
  above.copy(up).multiplyScalar(Math.cos(roll)).addScaledVector(right, -Math.sin(roll));
  planetFrame.size = Math.tan(radiusDeg * RAD);
};
placePlanet(P.azimuthDeg, P.elevationDeg, P.radiusDeg);

/** How far from the middle of the planet a direction leads, in radii of the globe: across the globe, and in the plane of its rings. */
export const onPlanet = (dir: Vector3): { globe: number; ring: number } => {
  const { centre, along, above, size } = planetFrame, ahead = dir.dot(centre);
  if (ahead < 0.3) return { globe: Infinity, ring: Infinity };
  const x = dir.dot(along) / ahead / size, y = dir.dot(above) / ahead / size;
  return { globe: Math.hypot(x, y), ring: Math.hypot(x, y / P.ringOpening) };
};
