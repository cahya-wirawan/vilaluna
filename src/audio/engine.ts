import { CONFIG } from '../config.ts';

const A = CONFIG.audio;
export type Bus = 'music' | 'nature' | 'animals' | 'voice' | 'cave' | 'deep';
export type Place = { x: number; y: number; z: number };

/** Noises and echoes take a moment to make, so a second desk uses the ones of the first. */
let kept: { sampleRate: number; noise: Record<'white' | 'pink' | 'brown', AudioBuffer>; canyon: AudioBuffer; cavern: AudioBuffer } | null = null;

/** The mixing desk: six buses, a shared canyon echo, another one for the cave, and a limiter at the end. All sound is made here, nothing is loaded. */
export class Engine {
  readonly ctx: BaseAudioContext;
  readonly noise: Record<'white' | 'pink' | 'brown', AudioBuffer>;
  readonly bus: Record<Bus, GainNode>;
  private readonly fader: Record<Bus, GainNode>;
  private readonly master: GainNode;
  private readonly hush: GainNode;
  private readonly shelf: BiquadFilterNode;
  private readonly veil: BiquadFilterNode;
  private readonly echo: GainNode;
  /** The hidden cave: a long, dense echo of its own, and a door that shuts the outside out. */
  private readonly cave: { echo: GainNode; door: BiquadFilterNode; outside: GainNode; music: GainNode };
  /** What water takes away from music and voices. */
  private readonly water: { music: BiquadFilterNode; voice: BiquadFilterNode };
  /** 0 outside, 1 deep in the cave or below the surface. */
  private indoors = 0;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const { sampleRate } = ctx;
    if (kept?.sampleRate !== sampleRate) kept = { sampleRate, noise: { white: loop(ctx, 'white', 5), pink: loop(ctx, 'pink', 7), brown: loop(ctx, 'brown', 9) }, canyon: canyon(ctx, A.echo.seconds), cavern: cavern(ctx, A.cave.seconds) };
    this.noise = kept.noise;
    const gain = (v: number) => new GainNode(ctx, { gain: v });
    this.master = gain(1);
    this.hush = gain(1);
    this.shelf = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 190, gain: 0 });
    this.veil = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 19000, Q: 0.3 });
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 9, ratio: 8, attack: 0.004, release: 0.3 });
    this.shelf.connect(this.hush).connect(this.master).connect(limiter).connect(ctx.destination);

    this.echo = gain(A.echo.level);
    const input = gain(1), hall = new ConvolverNode(ctx, { buffer: kept.canyon });
    input.connect(hall).connect(this.echo).connect(this.shelf);
    const rock = gain(1), dome = new ConvolverNode(ctx, { buffer: kept.cavern });
    this.cave = { echo: gain(0), door: new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 19000, Q: 0.3 }), outside: gain(1), music: gain(1) };
    rock.connect(dome).connect(this.cave.echo).connect(this.shelf);
    this.cave.door.connect(this.cave.outside).connect(this.veil);
    const open = () => new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 19000, Q: 0.3 });
    this.water = { music: open(), voice: open() };
    this.cave.music.connect(this.water.music).connect(this.shelf);
    this.water.voice.connect(this.shelf);
    const make = (name: Bus, send: number, through: AudioNode) => {
      const fader = gain(1), bus = gain(1), away = gain(send);
      bus.connect(fader).connect(through);
      fader.connect(away).connect(input);
      if (name === 'voice' || name === 'cave' || name === 'deep') fader.connect(gain(name === 'voice' ? 0.75 : 0.9)).connect(rock);
      return [name, bus, fader] as const;
    };
    this.veil.connect(this.shelf);
    const all = [make('music', 0.5, this.cave.music), make('nature', 0.07, this.cave.door), make('animals', 0.34, this.cave.door), make('voice', 0.6, this.water.voice), make('cave', 0, this.shelf), make('deep', 0, this.shelf)];
    this.bus = Object.fromEntries(all.map(([n, b]) => [n, b])) as Record<Bus, GainNode>;
    this.fader = Object.fromEntries(all.map(([n, , f]) => [n, f])) as Record<Bus, GainNode>;
  }

  get now(): number {
    return this.ctx.currentTime;
  }

  /** Moves a control smoothly toward a value. */
  to(param: AudioParam, value: number, seconds = 0.15): void {
    param.setTargetAtTime(value, this.now, seconds);
  }

  /** Volumes from the settings, 0..1. Loudness feels even along the slider when it is squared. */
  volume(v: { master: number; music: number; nature: number; animals: number }): void {
    this.to(this.master.gain, v.master * v.master * A.loudness, 0.05);
    this.to(this.fader.music.gain, v.music * v.music, 0.05);
    this.to(this.fader.nature.gain, v.nature * v.nature, 0.05);
    this.to(this.fader.animals.gain, v.animals * v.animals, 0.05);
    this.to(this.fader.cave.gain, v.nature * v.nature, 0.05);
    this.to(this.fader.deep.gain, v.animals * v.animals, 0.05);
  }

  /** A new desk takes over from one that fell silent, and comes up slowly. */
  rise(behind: boolean): void {
    this.hush.gain.value = 0;
    this.to(this.hush.gain, behind ? A.menuLevel : 1, A.pulse.rise);
  }

  /** Softer behind menus. */
  duck(on: boolean): void {
    this.to(this.hush.gain, on ? A.menuLevel : 1, 0.5);
  }

  /** Stillness: highs recede, the ground grows, and the canyon answers from further away. `mist` takes a little of the highs too. */
  deepen(still: number, mist = 0): void {
    const M = A.weather.mist;
    this.to(this.shelf.gain, still * A.still.bassDb, 0.4);
    this.to(this.veil.frequency, 19000 * Math.min((A.still.highs / 19000) ** still, (M.highs / 19000) ** mist), 0.4);
    this.to(this.echo.gain, A.echo.level * (1 + still * A.still.echo + mist * M.echo) * (1 - this.indoors), 0.4);
  }

  /**
   * In the cave the canyon falls silent behind the rock, and every sound rings on for seconds. `share`: 0 outside, 1 deep inside.
   * Below the surface of a pool everything from above gets soft and dull, all at once. `under`: 1 there. `far`: how far down, 0..1.
   */
  enclose(share: number, under = 0, far = 0): void {
    const C = A.cave, W = A.deep, quick = under || this.indoors === 1 ? 0.09 : 0.4, dull = (to: number, k: number) => 19000 * (to / 19000) ** k;
    this.indoors = Math.max(share, under);
    this.to(this.cave.echo.gain, Math.max(C.echo * share, under * (W.echo[0] + (W.echo[1] - W.echo[0]) * far)), 0.5);
    this.to(this.cave.door.frequency, Math.min(dull(420, share), dull(W.highs.outside, under)), quick);
    this.to(this.cave.outside.gain, (1 + (C.outside - 1) * share) * (1 + (W.outside * (1 - 0.75 * far) - 1) * under), quick);
    this.to(this.cave.music.gain, (1 + (C.music - 1) * share) * (1 + (W.music - 1) * under), 0.9);
    this.to(this.water.music.frequency, dull(W.highs.music, under), quick);
    this.to(this.water.voice.frequency, dull(W.highs.voice, under), quick);
  }

  listen(at: Place, ahead: Place): void {
    const l = this.ctx.listener;
    if (l.positionX) {
      const t = this.now + 0.06;
      for (const [p, v] of [[l.positionX, at.x], [l.positionY, at.y], [l.positionZ, at.z], [l.forwardX, ahead.x], [l.forwardY, ahead.y], [l.forwardZ, ahead.z]] as const) p.linearRampToValueAtTime(v, t);
    } else {
      // Older browsers.
      l.setPosition(at.x, at.y, at.z);
      l.setOrientation(ahead.x, ahead.y, ahead.z, 0, 1, 0);
    }
  }

  /** A looping noise. Each caller starts somewhere else in the loop, so they never sound alike. */
  hiss(kind: 'white' | 'pink' | 'brown', rate = 1): AudioBufferSourceNode {
    const s = new AudioBufferSourceNode(this.ctx, { buffer: this.noise[kind], loop: true, playbackRate: rate });
    s.start(0, Math.random() * this.noise[kind].duration);
    return s;
  }

  filter(type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode {
    return new BiquadFilterNode(this.ctx, { type, frequency, Q: q });
  }

  gain(value: number): GainNode {
    return new GainNode(this.ctx, { gain: value });
  }

  /** A sound with a place in the world. `near`: the distance at which it is at full level. */
  place(at: Place, near: number, fall = 1, close = false): PannerNode {
    return new PannerNode(this.ctx, { panningModel: close ? 'HRTF' : 'equalpower', distanceModel: 'inverse', refDistance: near, rolloffFactor: fall, maxDistance: 400, positionX: at.x, positionY: at.y, positionZ: at.z });
  }

  move(p: PannerNode, at: Place, seconds = 0.08): void {
    this.to(p.positionX, at.x, seconds); this.to(p.positionY, at.y, seconds); this.to(p.positionZ, at.z, seconds);
  }

  /** Rise and fall for one note. Returns a gain that is silent again at `t + attack + decay`. */
  envelope(t: number, peak: number, attack: number, decay: number, curve = 0.32): GainNode {
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + attack, decay * curve);
    return g;
  }

  /** An oscillator for one note. When it ends, `chain` is taken apart. */
  tone(type: OscillatorType, frequency: number, t: number, seconds: number, chain: AudioNode[] = []): OscillatorNode {
    const o = new OscillatorNode(this.ctx, { type, frequency });
    o.start(t);
    o.stop(t + seconds);
    if (chain.length) o.onended = () => chain.forEach((n) => n.disconnect());
    return o;
  }

  /** A short piece of noise. */
  burst(kind: 'white' | 'pink' | 'brown', t: number, seconds: number, chain: AudioNode[] = []): AudioBufferSourceNode {
    const s = new AudioBufferSourceNode(this.ctx, { buffer: this.noise[kind] });
    s.start(t, Math.random() * (this.noise[kind].duration - seconds - 0.1), seconds);
    if (chain.length) s.onended = () => chain.forEach((n) => n.disconnect());
    return s;
  }
}

const loop = (ctx: BaseAudioContext, kind: 'white' | 'pink' | 'brown', seconds: number): AudioBuffer => {
  const n = Math.floor(ctx.sampleRate * seconds), blend = Math.floor(ctx.sampleRate * 0.4), raw = new Float32Array(n + blend);
  let a = 0, b = 0, c = 0, brown = 0;
  for (let i = 0; i < raw.length; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') raw[i] = w * 0.5;
    else if (kind === 'pink') { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; raw[i] = (a + b + c + w * 0.1848) * 0.13; }
    else { brown = (brown + 0.02 * w) / 1.02; raw[i] = brown * 3.2; }
  }
  // The end fades into what comes before the start, so the loop has no seam.
  const buffer = new AudioBuffer({ length: n, sampleRate: ctx.sampleRate, numberOfChannels: 1 }), out = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) out[i] = raw[i + blend];
  for (let i = 0; i < blend; i++) { const t = i / blend, o = n - blend + i; out[o] = out[o] * Math.cos(t * Math.PI / 2) + raw[i] * Math.sin(t * Math.PI / 2); }
  return buffer;
};

/** Echo of a hall in the rock: dense from the start, smooth and long, and a little darker toward its end. */
const cavern = (ctx: BaseAudioContext, seconds: number): AudioBuffer => {
  const n = Math.floor(ctx.sampleRate * seconds), buffer = new AudioBuffer({ length: n, sampleRate: ctx.sampleRate, numberOfChannels: 2 });
  for (let ch = 0; ch < 2; ch++) {
    const d = buffer.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, s = i / ctx.sampleRate;
      low += ((Math.random() * 2 - 1) - low) * (0.5 * Math.exp(-t * 3) + 0.1);
      d[i] = low * Math.exp(-t * 5.4) * Math.min(1, s / 0.012) * 0.8;
    }
    for (let k = 0; k < 9; k++) {
      const o = Math.floor((0.017 + 0.019 * k ** 1.15 + ch * 0.004) * ctx.sampleRate), level = 0.55 * 0.82 ** k * (k % 2 ? -1 : 1);
      for (let i = 0; i < 60; i++) d[o + i] += level * Math.exp(-i / 14) * (Math.random() * 2 - 1);
    }
  }
  return buffer;
};

/** Echo of a wide rock canyon: a few late reflections in a long tail that grows darker. */
const canyon = (ctx: BaseAudioContext, seconds: number): AudioBuffer => {
  const n = Math.floor(ctx.sampleRate * seconds), buffer = new AudioBuffer({ length: n, sampleRate: ctx.sampleRate, numberOfChannels: 2 });
  for (let ch = 0; ch < 2; ch++) {
    const d = buffer.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, s = i / ctx.sampleRate, open = 0.62 * Math.exp(-t * 4.2) + 0.05;
      low += ((Math.random() * 2 - 1) - low) * open;
      d[i] = low * Math.exp(-t * 6.2) * Math.min(1, s / 0.03);
    }
    for (const [at, level] of [[0.061, 0.5], [0.113, 0.38], [0.187, 0.34], [0.271, 0.26], [0.402, 0.18]]) {
      const o = Math.floor((at + ch * 0.009) * ctx.sampleRate);
      for (let i = 0; i < 90; i++) d[o + i] += level * Math.exp(-i / 22) * (Math.random() * 2 - 1);
    }
  }
  return buffer;
};
