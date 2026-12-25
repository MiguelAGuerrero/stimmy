// Playing a sequence's steps (web/sources/sequence.ts): each a stretch of the
// sound, at a speed, forwards or backwards, with a fade at each end so it
// does not click. Live on the audio clock as it is edited, and offline into a
// clip of its own (`bakeSequence`), as the synthesizer bakes a phrase.

import type { Step } from "../sources/sequence.ts";
import { BAKE_RATE, ceilingScale, foldTail } from "./synth.ts";

/** A sound to read steps from: its audio, and the same reversed, which Web Audio cannot play itself. */
export interface Source {
  readonly forwards: AudioBuffer;
  readonly backwards: AudioBuffer;
}

export function sourceOf(buffer: AudioBuffer): Source {
  let backwards: AudioBuffer | undefined;
  return {
    forwards: buffer,
    // As large again, so made only once something plays backwards.
    get backwards() {
      if (backwards === undefined) {
        backwards = new AudioBuffer({ length: buffer.length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
        for (let c = 0; c < buffer.numberOfChannels; c++) backwards.copyToChannel(buffer.getChannelData(c).slice().reverse(), c);
      }
      return backwards;
    },
  };
}

const FADE_IN = 0.0015;
const FADE_OUT = 0.014;
/** Where a step runs on from the one before, or into the next, there is hardly a fade: the two are one sound. */
const JOIN = 0.0001;
/** Grains overlap, so each is a little quieter. */
const GRAIN_GAIN = 0.55;

/** Put one step on the audio clock at `at`. What it returns is what plays, already started. */
export function playStep(ctx: BaseAudioContext, out: AudioNode, source: Source, step: Step, at: number): AudioBufferSourceNode {
  const { lasts, rate, grain } = step;
  const node = ctx.createBufferSource();
  node.buffer = step.reversed ? source.backwards : source.forwards;
  node.playbackRate.value = rate;
  const peak = step.strength * (grain ? GRAIN_GAIN : 1);
  const rise = grain ? lasts / 2 : step.joins ? JOIN : FADE_IN;
  const fall = grain ? lasts / 2 : step.joined ? JOIN : Math.min(step.fades ?? FADE_OUT, step.fades === undefined ? lasts / 3 : lasts * 0.8);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + rise);
  if (!grain) gain.gain.setValueAtTime(peak, Math.max(at + rise, at + lasts - fall));
  gain.gain.linearRampToValueAtTime(0, at + lasts);
  node.connect(gain).connect(out);
  if (step.round !== undefined && !step.reversed) {
    // Round from one upward crossing of zero to another, so the turn is not a click.
    const data = source.forwards.getChannelData(0);
    const crossing = (t: number) => {
      const from = Math.round(t * source.forwards.sampleRate);
      for (let i = Math.max(1, from); i < Math.min(data.length, from + Math.round(0.02 * source.forwards.sampleRate)); i++) if (data[i - 1]! <= 0 && data[i]! > 0) return i / source.forwards.sampleRate;
      return t;
    };
    const [back, end] = [crossing(step.round[0]), crossing(step.round[1] - 0.02)];
    if (end - back > 0.02) {
      node.loop = true;
      node.loopStart = back;
      node.loopEnd = end;
    }
  }
  const read = lasts * rate;
  node.start(at, Math.max(0, step.reversed ? source.forwards.duration - step.from - read : step.from));
  node.stop(at + lasts + 0.01);
  node.onended = () => gain.disconnect();
  return node;
}

/** The steps baked into a clip `length` seconds long, offline, no louder than the ceiling. As a loop, what rings past its end is folded onto its start. */
export async function bakeSequence(buffer: AudioBuffer, steps: readonly Step[], length: number, loop = false): Promise<AudioBuffer> {
  const end = Math.max(length, ...steps.map((step) => step.at + step.lasts)) + 0.02;
  const ctx = new OfflineAudioContext(buffer.numberOfChannels, Math.ceil(end * BAKE_RATE), BAKE_RATE);
  const source = sourceOf(buffer);
  for (const step of steps) playStep(ctx, ctx.destination, source, step, step.at);
  let baked = await ctx.startRendering();
  const channelsOf = (it: AudioBuffer) => Array.from({ length: it.numberOfChannels }, (_, c) => it.getChannelData(c));
  if (loop) {
    const keep = Math.max(1, Math.round(length * BAKE_RATE));
    const folded = foldTail(channelsOf(baked), keep);
    baked = new AudioBuffer({ length: keep, numberOfChannels: folded.length, sampleRate: BAKE_RATE });
    folded.forEach((data, c) => baked.copyToChannel(data as Float32Array<ArrayBuffer>, c));
  }
  const channels = channelsOf(baked);
  const scale = ceilingScale(channels);
  if (scale < 1) for (const data of channels) for (let i = 0; i < data.length; i++) data[i]! *= scale;
  return baked;
}
