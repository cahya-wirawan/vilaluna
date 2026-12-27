// What fingers on the screen mean. It knows nothing about the page, so that tools/test-handheld.ts can play with it.
import { CONFIG } from '../config.ts';

const F = CONFIG.fingers;

export interface Spot { x: number; y: number }
interface Finger extends Spot {
  id: number;
  /** Where it came down, and when, in seconds. */
  from: Spot; began: number;
  /** new: it may still become anything. hand: it stays on something. stick: it walks. look: it turns the view. idle: it has done what it came for. */
  does: 'new' | 'hand' | 'stick' | 'look' | 'idle';
}
export interface Stick { /** Where its middle is, and where the finger is, at most at its edge. */ base: Spot; knob: Spot; x: number; y: number; brisk: boolean }

/**
 * One side of the screen walks, the other one looks around. A short tap anywhere touches what is there, and a finger that
 * stays keeps the hand on it. Two fingers that look zoom, in photo mode.
 */
export class Fingers {
  stick: Stick | null = null;
  /** Pixels that the view has been dragged since the last frame. */
  readonly drag = { x: 0, y: 0 };
  /** How much further apart two fingers are than in the last frame: 1 is the same. */
  pinch = 1;
  /** A finger that stays on something. */
  hand: Spot | null = null;
  onTap: (at: Spot) => void = () => {};
  /** A finger has come to stay. */
  onHand: (at: Spot) => void = () => {};
  /** Those who walk with the right thumb. */
  mirrored = false;
  size = { width: 1, height: 1 };
  private readonly all = new Map<number, Finger>();

  get count(): number { return this.all.size; }

  down(id: number, x: number, y: number, now: number): void {
    this.all.set(id, { id, x, y, from: { x, y }, began: now, does: 'new' });
  }

  move(id: number, x: number, y: number): void {
    const f = this.all.get(id);
    if (!f) return;
    const was = { x: f.x, y: f.y }, apart = this.apart();
    f.x = x;
    f.y = y;
    const gone = Math.hypot(x - f.from.x, y - f.from.y);
    // A finger that stays may tremble a little. One that goes on wants something else.
    if (f.does === 'hand' && gone > F.slop * F.tremble) { this.hand = null; f.does = 'look'; return; }
    if (f.does === 'new' && gone > F.slop) {
      f.does = !this.stick && this.walks(f.from) ? 'stick' : 'look';
      if (f.does === 'stick') this.stick = { base: { ...f.from }, knob: { ...f.from }, x: 0, y: 0, brisk: false };
      // The way that it took to be understood does not count, or the view would jump.
      else return;
    }
    if (f.does === 'hand') this.hand = { x, y };
    else if (f.does === 'stick') this.push(f);
    else if (f.does === 'look') {
      if (apart) { const now = this.apart()!; this.pinch *= now / apart; } else { this.drag.x += x - was.x; this.drag.y += y - was.y; }
    }
  }

  up(id: number): void {
    const f = this.all.get(id);
    if (!f) return;
    this.all.delete(id);
    if (f.does === 'stick') this.stick = null;
    else if (f.does === 'hand') this.hand = null;
    else if (f.does === 'new') this.onTap({ x: f.x, y: f.y });
  }

  /** The browser has taken a finger away, for a gesture of its own. That was no tap. */
  lost(id: number): void {
    const f = this.all.get(id);
    if (f?.does === 'new') f.does = 'idle';
    this.up(id);
  }

  /** Once per frame. `now`: seconds. */
  update(now: number): void {
    if (this.hand) return;
    for (const f of this.all.values()) {
      if (f.does !== 'new' || now - f.began < F.stays) continue;
      f.does = 'hand';
      this.hand = { x: f.x, y: f.y };
      this.onHand(this.hand);
      return;
    }
  }

  /** What was dragged has been used. */
  endFrame(): void {
    this.drag.x = this.drag.y = 0;
    this.pinch = 1;
  }

  clear(): void {
    this.all.clear();
    this.stick = this.hand = null;
    this.endFrame();
  }

  /** Whether a finger that comes down here can walk. Up there is sky, which one rather looks at. */
  private walks({ x, y }: Spot): boolean {
    const across = this.mirrored ? 1 - x / this.size.width : x / this.size.width;
    return across < F.stick.wide && y / this.size.height > F.stick.top;
  }

  private push(f: Finger): void {
    const s = this.stick!, R = F.stick.radius;
    let dx = f.x - s.base.x, dy = f.y - s.base.y, l = Math.hypot(dx, dy);
    // Whoever pushes on takes the stick along, so that turning back works at once.
    const most = R * F.stick.leash;
    if (l > most) { const k = (l - most) / l; s.base.x += dx * k; s.base.y += dy * k; dx -= dx * k; dy -= dy * k; l = most; }
    const share = Math.min(1, Math.max(0, (l / R - F.stick.dead) / (1 - F.stick.dead))), k = l > 0 ? share / l : 0;
    s.x = dx * k;
    s.y = -dy * k;
    s.brisk = l > R * F.stick.brisk;
    const held = l > 0 ? Math.min(1, R / l) : 0;
    s.knob = { x: s.base.x + dx * held, y: s.base.y + dy * held };
  }

  /** How far apart the two fingers are that look around, or null if there are not two. */
  private apart(): number | null {
    const two = [...this.all.values()].filter((f) => f.does === 'look');
    return two.length === 2 ? Math.max(1, Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y)) : null;
  }
}
