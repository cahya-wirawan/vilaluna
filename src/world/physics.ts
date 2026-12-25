// Collision world. Has no browser or Three.js dependency, so tools/test-walk.ts runs the same code in Node.
import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config.ts';
import { boundaryOutline } from './terrainShape.ts';

/** Kinds of solid things, as bits. Some questions leave out what floats above the land, or walls that nobody sees. */
const LAND = 1, ALOFT = 2, UNSEEN = 4, EDGE = 8, ALL = 0xffff;
const belongs = (kind: number) => (kind << 16) | ALL, asks = (kinds: number) => (ALL << 16) | kinds;

export interface Post { grow(radius: number): void; remove(): void }
export interface CollisionMesh { positions: Float32Array; indices: Uint32Array }

export class Physics {
  readonly world: RAPIER.World;

  private constructor(world: RAPIER.World) {
    this.world = world;
  }

  static async create(): Promise<Physics> {
    await RAPIER.init();
    return new Physics(new RAPIER.World({ x: 0, y: -CONFIG.player.gravity, z: 0 }));
  }

  /** `aloft`: ground above other ground, on a floating rock or a bridge. */
  addTerrain(mesh: CollisionMesh, aloft = false): void {
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(mesh.positions, mesh.indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(belongs(aloft ? ALOFT : LAND)));
  }

  /** An upright, invisible wall from one point to another. It lies to the right of the way from the first to the second, or to the left. */
  addWall(ax: number, az: number, bx: number, bz: number, low: number, high: number, right: boolean): void {
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx), thick = 0.2, side = right ? 1 : -1;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(length / 2 + 0.08, (high - low) / 2, thick)
      .setTranslation((ax + bx) / 2 - (dz / length) * thick * side, (low + high) / 2, (az + bz) / 2 + (dx / length) * thick * side)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
      .setCollisionGroups(belongs(UNSEEN)));
  }

  addConvex(points: Float32Array): void {
    const desc = RAPIER.ColliderDesc.convexHull(points);
    if (desc) this.world.createCollider(desc);
  }

  /** A rounded post or root between two points. */
  addCapsule(ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius: number, aloft = false): void {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1e-3;
    // Shortest turn from +Y to the axis.
    const w = 1 + dy / l, q = w < 1e-4 ? { x: 1, y: 0, z: 0, w: 0 } : { x: dz / l, y: 0, z: -dx / l, w }, n = Math.hypot(q.x, q.y, q.z, q.w);
    this.world.createCollider(RAPIER.ColliderDesc.capsule(l / 2, radius)
      .setTranslation((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)
      .setRotation({ x: q.x / n, y: q.y / n, z: q.z / n, w: q.w / n })
      .setCollisionGroups(belongs(aloft ? ALOFT : LAND)));
  }

  /** Tall invisible walls along the edge of the walkable area. Nobody can fall into the canyon. */
  addBoundary(): void {
    for (const [ax, az, bx, bz] of boundaryOutline()) {
      const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
      const thickness = 0.6;
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(length / 2 + 0.3, 60, thickness)
          .setTranslation((ax + bx) / 2 + (dz / length) * thickness, 30, (az + bz) / 2 - (dx / length) * thickness)
          .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
          .setCollisionGroups(belongs(EDGE)),
      );
    }
  }

  /** The trunk of a tree that the player has planted. It can grow, and it can go away again. */
  addPost(x: number, y: number, z: number, radius: number, aloft: boolean): Post {
    const collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(1.5, radius).setTranslation(x, y + 1.5, z).setCollisionGroups(belongs(aloft ? ALOFT : LAND)));
    this.commit();
    return { grow: (r) => { collider.setRadius(r); this.commit(); }, remove: () => { this.world.removeCollider(collider, false); this.commit(); } };
  }

  /** Makes newly added static colliders visible to queries. */
  commit(): void {
    this.world.step();
  }

  /** Distance to the first solid thing along a ray, or null. Sees through the walls that only keep people from falling. */
  distance(from: { x: number; y: number; z: number }, towards: { x: number; y: number; z: number }, reach: number, ignore?: RAPIER.Collider): number | null {
    return this.world.castRay(new RAPIER.Ray(from, towards), reach, true, undefined, asks(ALL & ~UNSEEN & ~EDGE), ignore)?.timeOfImpact ?? null;
  }

  /** The first solid thing along a ray and which way its surface faces, or null. Goes through the same walls as `distance`. */
  hit(from: { x: number; y: number; z: number }, towards: { x: number; y: number; z: number }, reach: number, ignore?: RAPIER.Collider): { distance: number; normal: { x: number; y: number; z: number } } | null {
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(from, towards), reach, true, undefined, asks(ALL & ~UNSEEN & ~EDGE), ignore);
    return hit && { distance: hit.timeOfImpact, normal: hit.normal };
  }

  /** Highest surface below `from`, or null. `aloft`: gardens and bridges above the land count too. */
  groundHeight(x: number, z: number, from = 80, aloft = false): number | null {
    const hit = this.world.castRay(new RAPIER.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), 200, true, undefined, asks(ALL & ~UNSEEN & ~(aloft ? 0 : ALOFT)));
    return hit ? from - hit.timeOfImpact : null;
  }
}

/** The player's capsule: smooth acceleration, slopes, small steps, gravity, and a gentle rescue. */
export class CharacterBody {
  readonly position = { x: 0, y: 0, z: 0 }; // feet
  readonly velocity = { x: 0, y: 0, z: 0 };
  grounded = false;
  /** Round things that move about, such as animals. The body slides around them. */
  soft: Iterable<{ x: number; z: number; r: number }> = [];
  /** Counts rescues, so the interface can soften the jump with a fade. */
  rescues = 0;

  readonly collider: RAPIER.Collider;
  private readonly physics: Physics;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly half: number;
  private readonly walkable = Math.cos((CONFIG.player.maxSlopeDeg * Math.PI) / 180);
  private readonly hit = new RAPIER.CharacterCollision();
  private readonly safe = { x: 0, y: 0, z: 0 };

  constructor(physics: Physics) {
    const p = CONFIG.player, rad = Math.PI / 180;
    this.physics = physics;
    this.half = p.height / 2;
    this.collider = physics.world.createCollider(RAPIER.ColliderDesc.capsule(this.half - p.radius, p.radius));
    const c = (this.controller = physics.world.createCharacterController(0.02));
    c.setUp({ x: 0, y: 1, z: 0 });
    c.setMaxSlopeClimbAngle(p.maxSlopeDeg * rad);
    c.setMinSlopeSlideAngle(p.slideSlopeDeg * rad);
    c.enableAutostep(p.stepHeight, 0.2, false);
    c.enableSnapToGround(p.groundSnap);
    c.setApplyImpulsesToDynamicBodies(false);
  }

  /** `from`: height to look down from, for places that lie below others. */
  teleport(x: number, z: number, aloft = false, from = 80): void {
    const y = (this.physics.groundHeight(x, z, from, aloft) ?? 20) + 0.05;
    this.place(x, y, z);
    Object.assign(this.safe, this.position);
  }

  /** Something carries it through the air. */
  carry(x: number, y: number, z: number): void {
    this.place(x, y, z);
    this.grounded = false;
  }

  private place(x: number, y: number, z: number): void {
    Object.assign(this.position, { x, y, z });
    Object.assign(this.velocity, { x: 0, y: 0, z: 0 });
    this.collider.setTranslation({ x, y: y + this.half, z });
  }

  /** `wishX`, `wishZ`: wanted horizontal velocity in m/s. */
  move(wishX: number, wishZ: number, dt: number): void {
    const p = CONFIG.player, v = this.velocity, blend = 1 - Math.exp(-dt / p.acceleration);
    v.x += (wishX - v.x) * blend;
    v.z += (wishZ - v.z) * blend;
    v.y = this.grounded ? 0 : Math.max(-p.maxFallSpeed, v.y - p.gravity * dt);

    // Moving bodies are kept out of the physics world, which never changes. A gentle push does the rest.
    let px = 0, pz = 0;
    for (const o of this.soft) {
      const dx = this.position.x - o.x, dz = this.position.z - o.z, d = Math.hypot(dx, dz) || 1e-3, deep = o.r + p.radius - d;
      if (deep <= 0) continue;
      const nx = dx / d, nz = dz / d, into = v.x * nx + v.z * nz, out = Math.min(deep, 1.6 * dt);
      if (into < 0) { v.x -= into * nx; v.z -= into * nz; }
      px += nx * out; pz += nz * out;
    }
    this.controller.computeColliderMovement(this.collider, { x: v.x * dt + px, y: v.y * dt, z: v.z * dt + pz });
    const m = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();
    this.position.x += m.x;
    this.position.y += m.y;
    this.position.z += m.z;
    this.collider.setTranslation({ x: this.position.x, y: this.position.y + this.half, z: this.position.z });

    // Walls stop the part of the motion that points into them. Walkable ground never does, or
    // small creases between ground triangles would bring the player to a halt.
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const n = this.controller.computedCollision(i, this.hit)?.normal1;
      if (!n || n.y > this.walkable) continue;
      const l = Math.hypot(n.x, n.z);
      if (l < 1e-3) continue;
      const into = (v.x * n.x + v.z * n.z) / l;
      if (into < 0) { v.x -= (into * n.x) / l; v.z -= (into * n.z) / l; }
    }
    if (this.position.y < p.rescueBelow || !Number.isFinite(this.position.y)) {
      this.rescues++;
      this.place(this.safe.x, this.safe.y + 0.1, this.safe.z);
    } else if (this.grounded && Math.hypot(this.position.x - this.safe.x, this.position.z - this.safe.z) > 3) {
      Object.assign(this.safe, this.position);
    }
  }
}
