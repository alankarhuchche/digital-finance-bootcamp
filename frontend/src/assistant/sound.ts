// sound.ts
// The page assistant's short sounds, synthesised so there is nothing to download.
// They only ever follow the reader's own click or question. Browsers block sound before a click
// anyway, and a page that makes noise by itself is one people close.

import { readPrefs } from './prefs.ts';

export type Cue = 'open' | 'answer' | 'unsure' | 'leave' | 'return';

/** A quick rise, an optional hold, then an even decay. Starting or stopping at full level would click. */
function envelope(ctx: BaseAudioContext, at: number, length: number, level: number, hold = 0.006): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.006);
  gain.gain.setValueAtTime(level, at + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(ctx.destination);
  return gain;
}

function tone(ctx: BaseAudioContext, at: number, hz: number, toHz: number, length: number, shape: GainNode, type: OscillatorType = 'sine'): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, at);
  osc.frequency.exponentialRampToValueAtTime(toHz, at + length);
  osc.connect(shape);
  osc.start(at);
  osc.stop(at + length);
}

/** The robot's voice: each note holds and bends, as a spoken syllable does. */
const voice = (ctx: BaseAudioContext, at: number, hz: number, toHz: number, length: number): void =>
  tone(ctx, at, hz, toHz, length, envelope(ctx, at, length, 0.1, length * 0.6), 'triangle');

const strike = (ctx: BaseAudioContext, at: number, hz: number, toHz: number, length: number, level: number): void =>
  tone(ctx, at, hz, toHz, length, envelope(ctx, at, length, level));

/** One wheel over a rail joint: a low knock, and a tick that small speakers can reproduce. */
function knock(ctx: BaseAudioContext, at: number, level: number): void {
  strike(ctx, at, 230, 95, 0.06, level);
  const noise = ctx.createBufferSource();
  noise.buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.04), ctx.sampleRate);
  noise.buffer.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1700;
  band.Q.value = 1.5;
  noise.connect(band).connect(envelope(ctx, at, 0.04, level));
  noise.start(at);
}

/** Schedules a cue from `t` seconds on the context's clock. The wheels keep time with the robot's move in style.css. */
export function schedule(ctx: BaseAudioContext, cue: Cue, t: number): void {
  const hello = (at: number) => { voice(ctx, at, 560, 660, 0.12); voice(ctx, at + 0.1, 830, 990, 0.2); };
  switch (cue) {
    case 'open':
      return hello(t);
    case 'answer':
      // A counter bell: a struck note with two inharmonic partials that die away first.
      strike(ctx, t, 1568, 1568, 0.9, 0.07);
      strike(ctx, t, 4328, 4328, 0.35, 0.016);
      strike(ctx, t, 8467, 8467, 0.12, 0.006);
      return;
    case 'unsure':
      voice(ctx, t, 640, 590, 0.14);
      voice(ctx, t + 0.15, 560, 450, 0.22);
      return;
    case 'leave':
      voice(ctx, t, 990, 830, 0.12);
      voice(ctx, t + 0.1, 660, 500, 0.18);
      [[0.26, 0.2], [0.35, 0.17], [0.52, 0.14], [0.59, 0.11], [0.72, 0.08], [0.77, 0.05]].forEach(([at, level]) => knock(ctx, t + at, level));
      return;
    case 'return':
      [[0, 0.05], [0.05, 0.08], [0.17, 0.11], [0.24, 0.14], [0.41, 0.17], [0.5, 0.2]].forEach(([at, level]) => knock(ctx, t + at, level));
      return hello(t + 0.68);
  }
}

let context: AudioContext | null = null;
let rest: ReturnType<typeof setTimeout> | undefined;

export function play(cue: Cue): void {
  if (readPrefs().muted) return;
  try {
    const ctx = (context ??= new AudioContext());
    clearTimeout(rest);
    void ctx.resume().then(() => schedule(ctx, cue, ctx.currentTime + 0.02), () => {});
    // An idle context keeps the audio device awake, so let it go once the cue has finished.
    rest = setTimeout(() => void ctx.suspend(), 1500);
  } catch {
    // No audio here. Every cue has a visible equivalent.
  }
}
