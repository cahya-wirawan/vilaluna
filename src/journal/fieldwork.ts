// In photo mode: looks at what is in the picture, says so, and puts the picture on its page.
import { Vector3, type PerspectiveCamera, type WebGPURenderer } from 'three/webgpu';
import type { Collider } from '@dimforge/rapier3d-compat';
import { CONFIG } from '../config.ts';
import type { PhotoMode } from '../photo/photoMode.ts';
import type { World } from '../world/world.ts';
import type { Journal, Kept } from './journal.ts';
import { onArch } from '../world/archPlan.ts';
import { onRim } from '../world/rimPlan.ts';
import { onIsle } from '../world/places.ts';
import { pageOf } from './pages.ts';
import { choose, see, type Seen, type View } from './sight.ts';
import { Subjects } from './subjects.ts';

const J = CONFIG.journal;

/** Which part of the canyon a place belongs to, in words. */
export const whereabouts = ({ cave, deep, garden, land, crown, onRock }: Pick<World, 'cave' | 'deep' | 'garden' | 'land' | 'crown' | 'onRock'>, at: { x: number; y: number; z: number }): string => {
  const ground = land.height(at.x, at.z);
  return cave.inside ? 'in the cave of echoes' : deep.inside ? 'below the Lowfen' : garden.within(at) ? 'in the garden in the sky' : crown.holds(at) ? 'up in the great fan tree' : onRock(at) ? (onIsle(at) ? 'on the island above the clouds' : onArch(at) ? 'on the great arch' : 'on a rock in the sky') : onRim(at) ? 'high up on the canyon wall' : at.y > ground + 18 ? 'high above the canyon' : ground < -7 ? 'in the Lowfen' : ground > 27.8 && at.x > 77 ? 'on the Windmoor' : 'on the terraces';
};

export class Fieldwork {
  /** A picture is on its page now. `lasting`: also for the next visit. */
  onKept: (kept: Kept, lasting: boolean) => void = () => {};
  private readonly world: World;
  private readonly renderer: WebGPURenderer;
  private readonly camera: PerspectiveCamera;
  private readonly photo: PhotoMode;
  private readonly journal: Journal;
  private readonly body: { collider: Collider };
  private readonly subjects: Subjects;
  private readonly axes = [new Vector3(), new Vector3(), new Vector3()] as const;
  private wait = 0;
  /** What the picture is about, and whether the visitor has asked once to replace the one that is there. */
  private page: string | null = null;
  private sure = false;
  private busy = false;

  constructor(o: { world: World; renderer: WebGPURenderer; camera: PerspectiveCamera; photo: PhotoMode; journal: Journal; body: { collider: Collider } }) {
    this.world = o.world; this.renderer = o.renderer; this.camera = o.camera; this.photo = o.photo; this.journal = o.journal; this.body = o.body;
    this.subjects = new Subjects(o.world);
  }

  /** Photo mode has opened. From now on nothing moves, so it is enough to ask for the moths once. */
  open(): void {
    this.wait = 0.1;
    this.page = null;
    this.sure = false;
    this.subjects.moths = null;
    void this.world.wildlife.moths.whereabouts(this.renderer).then((all) => { this.subjects.moths = all; }, () => { /* then the journal does without them */ });
  }

  update(dt: number): void {
    if ((this.wait -= dt) > 0 || this.busy) return;
    this.wait = J.every;
    this.look();
  }

  /** What the camera sees now. */
  get seen(): Seen {
    const { camera } = this, [right, up, back] = this.axes, high = Math.tan((camera.fov * Math.PI) / 360);
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(right, up, back);
    const eye = camera.position, view: View = { eye, right, up, ahead: back.negate(), high, wide: high * camera.aspect };
    return see(view, this.subjects.now(eye), (from, towards, reach) => this.world.physics.distance(from, towards, reach, this.body.collider));
  }

  private look(): void {
    const { found, small } = this.seen, page = choose(found, (p) => this.journal.has(p))?.page ?? null;
    if (page !== this.page) { this.page = page; this.sure = false; }
    this.tell(small);
  }

  private tell(small: string | null = null): void {
    const { panel } = this.photo, { page } = this, name = (p: string) => pageOf(p)!.title;
    if (page && this.journal.has(page)) panel.about(`${name(page)}. It has a picture in the journal already.`, this.sure ? 'Yes, replace it' : 'Replace picture', true);
    else if (page) panel.about(`${name(page)}. A new page for the journal.`, 'Keep in journal', true, true);
    else panel.about(small ? `${this.journal.has(small) ? name(small) : 'Something new'}, but too small in the picture. Zoom in, or go closer.` : 'Bring an animal, a plant or a place to the middle of the picture.', 'Keep in journal', false);
  }

  /** The visitor wants to keep this picture. */
  async keep(): Promise<void> {
    if (this.busy) return;
    this.look();
    const { page, world } = this;
    // What it has to say now is on the panel, also if that was hidden.
    if (!page) return this.photo.panel.fold(false);
    if (this.journal.has(page) && !this.sure) { this.sure = true; this.photo.panel.fold(false); return this.tell(); }
    this.busy = true;
    const { clock } = world, picture = await this.photo.snap(J.longEdge, J.quality);
    if (picture) {
      const lasting = await this.journal.keep({ page, ...picture, at: Date.now(), hour: clock.hour, time: clock.name, where: world.dreams.look ? 'in a dream' : whereabouts(world, this.camera.position) }), kept = this.journal.get(page);
      if (kept) this.onKept(kept, lasting);
    }
    this.busy = false;
    this.sure = false;
    this.wait = 0;
  }
}
