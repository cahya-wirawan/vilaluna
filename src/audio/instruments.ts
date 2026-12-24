import type { Engine } from './engine.ts';

/** Struck glass: a pure tone with a bright moment at the start. */
export const bell = (e: Engine, out: AudioNode, f: number, t: number, level: number, seconds = 3.2, bright = 1, after: AudioNode[] = []): void => {
  const amp = e.envelope(t, level, 0.006, seconds), index = e.envelope(t, f * 1.7 * bright, 0.002, 0.45), over = e.envelope(t, level * 0.22, 0.004, seconds * 0.45);
  const mod = e.tone('sine', f * 3.004, t, seconds * 1.4), carrier = e.tone('sine', f, t, seconds * 1.6, [amp, index, over, ...after]), high = e.tone('sine', f * 2.003, t, seconds * 1.4);
  mod.connect(index).connect(carrier.frequency);
  carrier.connect(amp).connect(out);
  high.connect(over).connect(out);
};

/** A stone that rings: like a bowl of bronze that a soft hammer meets. It swells a little, and two tones side by side make it waver. */
export const bowl = (e: Engine, out: AudioNode, f: number, t: number, level: number, seconds = 4.5): void => {
  const amp = e.gain(0), knock = e.envelope(t, level * 0.5, 0.003, 0.09), over = e.envelope(t, level * 0.3, 0.02, seconds * 0.42), high = e.envelope(t, level * 0.1, 0.006, seconds * 0.2);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level * 0.7, t + 0.012);
  amp.gain.linearRampToValueAtTime(level * 0.8, t + 0.16);
  amp.gain.setTargetAtTime(0, t + 0.2, seconds * 0.26);
  const a = e.tone('sine', f, t, seconds * 1.6, [amp, knock, over, high, out]), b = e.tone('sine', f * 1.0045, t, seconds * 1.6), second = e.tone('sine', f * 2.71, t, seconds), third = e.tone('sine', f * 5.15, t, seconds * 0.6), wood = e.filter('bandpass', Math.min(2400, f * 3.2), 2.5);
  a.connect(amp); b.connect(amp);
  second.connect(over).connect(out);
  third.connect(high).connect(out);
  e.burst('pink', t, 0.12).connect(wood).connect(knock).connect(out);
  amp.connect(out);
};

/** A singing crystal: a wet finger on the rim of a glass, after a light tap. Two tones that drift apart make it shimmer. */
export const crystal = (e: Engine, out: AudioNode, f: number, t: number, level: number, seconds = 4.2, tap = 1): void => {
  const amp = e.gain(0), over = e.envelope(t, level * 0.2, 0.05, seconds * 0.5), ping = e.envelope(t, level * 0.34 * tap, 0.002, 0.5);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level * 0.75, t + 0.05);
  amp.gain.linearRampToValueAtTime(level, t + 0.32);
  amp.gain.setTargetAtTime(0, t + 0.36, seconds * 0.27);
  const a = e.tone('sine', f, t, seconds * 1.6, [amp, over, ping, out]), b = e.tone('sine', f * 1.0032, t, seconds * 1.6), second = e.tone('sine', f * 2.006, t, seconds * 1.2), glass = e.tone('sine', f * 4.21, t, 1.4);
  a.connect(amp); b.connect(amp);
  second.connect(over).connect(out);
  glass.connect(ping).connect(out);
  amp.connect(out);
};

/** A soft plucked string, for the great tree. */
export const harp = (e: Engine, out: AudioNode, f: number, t: number, level: number, seconds = 2.6): void => {
  const amp = e.envelope(t, level, 0.008, seconds), tone = e.filter('lowpass', Math.min(9000, f * 7), 0.8);
  tone.frequency.setValueAtTime(Math.min(9000, f * 7), t);
  tone.frequency.setTargetAtTime(f * 1.4, t, 0.28);
  const a = e.tone('triangle', f, t, seconds * 1.6, [amp, tone]), b = e.tone('sawtooth', f * 1.0015, t, seconds * 1.6), quiet = e.gain(0.22);
  a.connect(tone); b.connect(quiet).connect(tone);
  tone.connect(amp).connect(out);
};

/** A long breath across a hollow reed, for high and open places. */
export const reed = (e: Engine, out: AudioNode, f: number, t: number, level: number, seconds = 5): void => {
  const amp = e.gain(0), air = e.filter('bandpass', f * 1.01, 14), breath = e.gain(1.5);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + seconds * 0.3);
  amp.gain.setTargetAtTime(0, t + seconds * 0.55, seconds * 0.14);
  const o = e.tone('triangle', f, t, seconds * 1.5, [amp, air, breath]), wave = e.tone('sine', 4.6, t, seconds * 1.5), depth = e.gain(0);
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(f * 0.006, t + seconds * 0.6);
  wave.connect(depth).connect(o.frequency);
  o.connect(amp);
  e.burst('white', t, Math.min(4.5, seconds * 1.2)).connect(air).connect(breath).connect(amp);
  amp.connect(out);
};

/** One long note of a chord: three slightly different oscillators behind a slowly opening filter. */
export const pad = (e: Engine, out: AudioNode, f: number, t: number, level: number, seconds: number, bright: number): void => {
  const rise = seconds * 0.34, fall = seconds * 0.3, end = t + seconds + fall * 3, amp = e.gain(0), tone = e.filter('lowpass', 300, 0.4);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + rise);
  amp.gain.setTargetAtTime(0, t + seconds * 0.8, fall * 0.6);
  tone.frequency.setValueAtTime(220 + 200 * bright, t);
  tone.frequency.linearRampToValueAtTime(420 + 1100 * bright, t + seconds * 0.55);
  tone.frequency.linearRampToValueAtTime(260, end);
  const spread = [-0.55, 0.05, 0.55], detune = [-6, 1.5, 7], kinds: OscillatorType[] = ['triangle', 'sawtooth', 'triangle'], chain: AudioNode[] = [amp, tone];
  kinds.forEach((kind, i) => {
    const o = e.tone(kind, f, t, end - t, i === 1 ? chain : []), g = e.gain(kind === 'sawtooth' ? 0.2 : 0.42), pan = new StereoPannerNode(e.ctx, { pan: spread[i] });
    o.detune.value = detune[i];
    chain.push(g, pan);
    o.connect(g).connect(pan).connect(tone);
  });
  tone.connect(amp).connect(out);
};
