import { CONFIG } from '../config.ts';
import { flags } from '../core/flags.ts';
import { hands } from '../core/hands.ts';
import { settings, type Action } from '../core/settings.ts';
import { Fingers, type Spot } from './fingers.ts';

/** Standard gamepad buttons for actions that happen once per press. */
const PAD_BUTTONS: [Action, number][] = [['hold', 12], ['sit', 1], ['photo', 3], ['touch', 2], ['journal', 8], ['give', 13], ['lamp', 5], ['glide', 11]];

/** What the mouse buttons do, while the game has the mouse. */
const MOUSE_BUTTONS: Partial<Record<number, Action>> = { 0: 'touch', 2: 'hum' };

/** Someone else holds the controls: the guided walk. Its wishes, in the same terms as those of keys, mouse and sticks. */
export interface Pilot {
  /** Radians to turn in this frame. */
  yaw: number; pitch: number;
  x: number; y: number; lift: number;
  /** Keys that it holds down. */
  readonly held: ReadonlySet<Action>;
  /** The visitor has pressed a key. True if that meant something to the guide. */
  key(code: string, action: Action | undefined, on: EventTarget | null): boolean;
  /** The visitor has moved a stick, or pressed a button of the gamepad. */
  pad(what: 'walk' | 'pause' | 'back' | 'next'): void;
}

/** Whether this pointer is a finger, or something that behaves like one. */
const isFinger = (e: PointerEvent): boolean => e.pointerType !== 'mouse' || flags.touch;

/** Keyboard, mouse, gamepad and fingers, merged into one state. Key bindings and sensitivity come from the settings. */
export class Input {
  /** Look change since the last frame, in radians. */
  yaw = 0;
  pitch = 0;
  /** Movement wish: x right, y forward, length 0..1. */
  x = 0;
  y = 0;
  brisk = false;
  /** The player hums, for as long as this is true. */
  hum = false;
  /** The touch key is down. Some things take a hand that stays. */
  touch = false;
  /** The key for sitting down is held. Under water it lets one rise. */
  sit = false;
  /** Gamepad triggers, or buttons on the screen: down -1, up 1. Photo mode flies with them. */
  lift = 0;
  /** Two fingers move apart: more than 1. Photo mode zooms with them. */
  zoom = 1;
  /** Moves the time of day: -1 back, 1 ahead. */
  time = 0;
  active = false;
  /** Set while the guide walks. */
  pilot: Pilot | null = null;
  onLockChange: (locked: boolean) => void = () => {};
  /** A finger has touched the screen here, from -1 to 1 across and up. `stays`: it has come to rest there, and goes on touching. */
  onPoint: (at: Spot, stays: boolean) => void = () => {};
  readonly fingers = new Fingers();
  /** What the buttons on the screen say about flying up and down. */
  private rise = 0;

  private readonly canvas: HTMLCanvasElement;
  private readonly down = new Set<string>();
  /** What the mouse buttons that are down stand for. */
  private readonly clicked = new Set<Action>();
  private readonly pressed = new Map<string, Action>();
  private readonly listeners = new Map<Action, () => void>();
  private dragging = false;
  private skipMove = 0;
  private readonly padWas = new Map<Action, boolean>();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    settings.watch((s) => {
      this.pressed.clear();
      for (const [action, codes] of Object.entries(s.keys)) for (const code of codes) this.pressed.set(code, action as Action);
    });

    this.listenToFingers();
    addEventListener('keydown', (e) => {
      const action = this.pressed.get(e.code);
      if (action) hands.use(flags.touch);
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (this.pilot) { if (!e.repeat && this.pilot.key(e.code, action, e.target)) e.preventDefault(); return; }
      if (!action) return;
      // While a menu is open, arrow keys belong to its controls.
      if ((this.active && (e.code.startsWith('Arrow') || e.code === 'Space')) || e.code === 'F3') e.preventDefault();
      if (!e.repeat) this.listeners.get(action)?.();
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => { this.release(); this.dragging = false; });
    document.addEventListener('pointerlockchange', () => {
      this.skipMove = 2; // browsers can report one large jump right after locking
      if (!this.locked) this.release();
      this.onLockChange(this.locked);
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active || this.pilot || isFinger(e)) return;
      if (e.pointerType === 'mouse' && !this.locked) void this.lock();
      this.dragging = true;
    });
    addEventListener('pointerup', () => { this.dragging = false; });
    // While the game has the mouse, its buttons do what their keys do. The click that gives it the mouse does nothing else.
    let menu = false;
    addEventListener('mousedown', (e) => {
      const action = MOUSE_BUTTONS[e.button];
      menu = false;
      if (!action || !this.active || this.pilot || !this.locked) return;
      menu = e.button === 2;
      this.listeners.get(action)?.();
      this.clicked.add(action);
    });
    addEventListener('mouseup', (e) => { const action = MOUSE_BUTTONS[e.button]; if (action) this.clicked.delete(action); });
    // A right click would open the menu of the browser. On Windows that comes when the button is let go, and by then the game may have given the mouse back.
    addEventListener('contextmenu', (e) => {
      if (menu || (this.active && !this.pilot)) e.preventDefault();
      menu = false;
    });
    addEventListener('pointermove', (e) => {
      if (!this.active || isFinger(e) || !(this.locked || this.dragging)) return;
      if (this.skipMove > 0) { this.skipMove--; return; }
      const k = CONFIG.input.mouseRadians * settings.values.mouse;
      this.yaw -= e.movementX * k;
      this.pitch -= e.movementY * k * (settings.values.invertY ? -1 : 1);
    });
  }

  private listenToFingers(): void {
    const { canvas, fingers } = this, share = ({ x, y }: Spot): Spot => ({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 });
    fingers.onTap = (at) => this.onPoint(share(at), false);
    fingers.onHand = (at) => this.onPoint(share(at), true);
    addEventListener('pointerdown', (e) => hands.use(isFinger(e)), true);
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active || this.pilot || !isFinger(e)) return;
      fingers.size = { width: innerWidth, height: innerHeight };
      fingers.down(e.pointerId, e.clientX, e.clientY, performance.now() / 1000);
      // It stays with the canyon, also when it slides over a button.
      try { canvas.setPointerCapture(e.pointerId); } catch { /* it has left already */ }
    });
    addEventListener('pointermove', (e) => { if (isFinger(e)) fingers.move(e.pointerId, e.clientX, e.clientY); });
    addEventListener('pointerup', (e) => { if (isFinger(e)) fingers.up(e.pointerId); });
    addEventListener('pointercancel', (e) => fingers.lost(e.pointerId));
    // Otherwise Safari goes back a page when a thumb comes in from the edge, or enlarges the page after two quick taps.
    canvas.addEventListener('touchstart', (e) => { if (this.active && e.cancelable) e.preventDefault(); }, { passive: false });
    addEventListener('gesturestart', (e) => e.preventDefault());
  }

  /** A button on the screen goes down, or up again. It does what the key of the same name does. */
  press(action: Action, on: boolean): void {
    if (!on) return void this.clicked.delete(action);
    if (this.pilot) return;
    this.listeners.get(action)?.();
    this.clicked.add(action);
  }

  /** Buttons on the screen: up 1, down -1, or 0. */
  fly(rise: number): void { this.rise = rise; }

  /** Where a finger rests, from -1 to 1 across and up, or null. */
  get aim(): Spot | null {
    const { hand } = this.fingers;
    return hand && { x: (hand.x / innerWidth) * 2 - 1, y: 1 - (hand.y / innerHeight) * 2 };
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  /** False when the browser refuses. Dragging with the mouse still turns the view then. Fingers need no such thing. */
  async lock(): Promise<boolean> {
    if (hands.touch) return false;
    try {
      await this.canvas.requestPointerLock();
      return true;
    } catch {
      return false;
    }
  }

  on(action: Action, run: () => void): void {
    this.listeners.set(action, run);
  }

  /** Does what one press of a key does. */
  act(action: Action): void {
    this.listeners.get(action)?.();
  }

  private held(action: Action): boolean {
    return this.clicked.has(action) || settings.values.keys[action].some((c) => this.down.has(c));
  }

  /** Nothing is pressed any more. */
  private release(): void {
    this.down.clear();
    this.clicked.clear();
    this.fingers.clear();
    this.rise = 0;
  }

  poll(dt: number): void {
    const I = CONFIG.input;
    if (this.pilot) return this.follow(this.pilot);
    this.x = Number(this.held('right')) - Number(this.held('left'));
    this.y = Number(this.held('forward')) - Number(this.held('back'));
    this.brisk = this.held('brisk');
    this.hum = this.held('hum');
    this.touch = this.held('touch');
    this.sit = this.held('sit');
    this.lift = this.rise;
    this.time = Number(this.held('timeAhead')) - Number(this.held('timeBack'));

    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    if (pad) {
      const stick = (a: number, b: number): [number, number] => {
        const x = pad.axes[a] ?? 0, y = pad.axes[b] ?? 0, l = Math.hypot(x, y);
        if (l < I.stickDeadzone) return [0, 0];
        const k = Math.min(1, (l - I.stickDeadzone) / (1 - I.stickDeadzone)) / l;
        return [x * k, y * k];
      };
      const [mx, my] = stick(0, 1), [lx, ly] = stick(2, 3);
      this.x += mx;
      this.y -= my;
      const turn = I.stickRadians * settings.values.gamepad * dt;
      this.yaw -= lx * Math.abs(lx) * turn;
      this.pitch -= ly * Math.abs(ly) * turn * (settings.values.invertY ? -0.75 : 0.75);
      this.brisk ||= Boolean(pad.buttons[10]?.pressed || pad.buttons[4]?.pressed);
      this.hum ||= pad.buttons[0]?.pressed ?? false;
      this.touch ||= pad.buttons[2]?.pressed ?? false;
      this.sit ||= pad.buttons[1]?.pressed ?? false;
      this.lift += (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
      if (hands.touch && (mx || my || lx || ly || pad.buttons.some((b) => b.pressed))) hands.use(false);
      // Direction pad: up holds the time, left and right move it.
      this.time += Number(pad.buttons[15]?.pressed ?? false) - Number(pad.buttons[14]?.pressed ?? false);
      for (const [action, button] of PAD_BUTTONS) {
        const on = pad.buttons[button]?.pressed ?? false;
        if (on && !this.padWas.get(action) && this.active) this.listeners.get(action)?.();
        this.padWas.set(action, on);
      }
    }
    this.feel();
    const l = Math.hypot(this.x, this.y);
    if (l > 1) { this.x /= l; this.y /= l; }
    if (!this.active) { this.fingers.clear(); this.x = this.y = this.yaw = this.pitch = this.time = this.lift = 0; this.hum = this.touch = this.sit = false; }
  }

  /** Adds what the fingers do. */
  private feel(): void {
    const { fingers } = this, k = (CONFIG.fingers.turn / Math.max(1, Math.min(innerWidth, innerHeight, CONFIG.fingers.wide))) * settings.values.mouse;
    fingers.mirrored = settings.values.mirrored;
    fingers.update(performance.now() / 1000);
    this.yaw -= fingers.drag.x * k;
    this.pitch -= fingers.drag.y * k * (settings.values.invertY ? -1 : 1);
    this.zoom = fingers.pinch;
    this.touch ||= fingers.hand !== null;
    if (!fingers.stick) return;
    this.x += fingers.stick.x;
    this.y += fingers.stick.y;
    this.brisk ||= fingers.stick.brisk;
  }

  /** Takes over what the guide wishes. The visitor's own gamepad can still end or steer the walk. */
  private follow(pilot: Pilot): void {
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard'), { held } = pilot;
    if (pad) {
      const down = (n: number) => pad.buttons[n]?.pressed ?? false, press = (n: number, as: Action, run: () => void) => { const on = down(n); if (on && !this.padWas.get(as)) run(); this.padWas.set(as, on); };
      press(14, 'timeBack', () => pilot.pad('back'));
      press(15, 'timeAhead', () => pilot.pad('next'));
      press(1, 'sit', () => pilot.pad('pause'));
      if (Math.hypot(pad.axes[0] ?? 0, pad.axes[1] ?? 0) > 0.6) pilot.pad('walk');
      if (this.pilot !== pilot) return;
    }
    Object.assign(this, { x: pilot.x, y: pilot.y, yaw: pilot.yaw, pitch: pilot.pitch, lift: pilot.lift, brisk: held.has('brisk'), hum: held.has('hum'), touch: held.has('touch'), sit: held.has('sit'), time: Number(held.has('timeAhead')) - Number(held.has('timeBack')) });
  }

  endFrame(): void {
    this.yaw = this.pitch = 0;
    this.fingers.endFrame();
  }
}
