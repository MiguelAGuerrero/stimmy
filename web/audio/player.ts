// Playing sounds: Web Audio, one source node per play, so the playhead can be
// read from the audio clock and marks follow what is heard, not the frame
// rate. One sound plays at a time per id; playing it again starts it again.
// Stopping fades out over a few milliseconds, so it does not click.

export interface Playing {
  readonly id: string;
  /** Seconds into the sound, from the audio clock. */
  position(): number;
  readonly length: number;
  /** Where in the sound this play started, in seconds. */
  readonly from: number;
}

export interface Player {
  /**
   * Make the audio ready to sound. Call it at once in a touch or click, before
   * anything is awaited: iOS starts audio only inside the gesture itself.
   */
  unlock(): void;
  /** Decode a file into audio, refusing what the browser cannot read. */
  decode(bytes: Blob): Promise<AudioBuffer>;
  /** Play `buffer` as `id` from `from` seconds to `length`, stopping that id if it was playing. */
  play(id: string, buffer: AudioBuffer, length: number, ended: () => void, from?: number): Playing;
  stop(id: string): void;
  playing(id: string): Playing | undefined;
  /** Hold every sound where it is (the transport's pause), or let them go on. */
  hold(on: boolean): void;
  /** While held, let the sounds play on for `seconds` and hold them again: the transport's Step. */
  nudge(seconds: number): void;
}

/** The fade on stopping, in seconds. */
const FADE = 0.02;

export function createPlayer(): Player {
  let context: AudioContext | undefined;
  /** Whether the transport holds the sound: a page shown again stays quiet. */
  let held = false;
  /** The transport's Steps: seconds of sound asked for while held and not yet played, and whether one is playing. */
  let owed = 0;
  let nudging = false;
  // Created on first use, which is always a touch or a click: browsers start
  // audio only from one. On an iPhone, "playback" plays through the silent switch.
  const audio = () => {
    if (context === undefined) {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session !== undefined) session.type = "playback";
      context = new AudioContext();
      // A hidden page draws no frames, so its marks would all fire at once on
      // return: the sound waits with the page.
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) void context!.suspend();
        else if (!held) void context!.resume();
      });
      // iOS lets audio start only as a finger lifts (touchend, pointerup) or on
      // a click or key, never as it touches down. A pad plays on touch-down, so
      // a pad pressed first after startup made the audio here, still off: its
      // sound waited, silent and never ending. Every such moment switches the
      // audio on if it is off, so that sound plays as the finger lifts.
      for (const type of ["touchend", "pointerup", "click", "keydown"]) document.addEventListener(type, wake, { capture: true, passive: true });
    }
    if (context.state !== "running" && !document.hidden && !held) void context.resume();
    return context;
  };
  /**
   * Switch the audio on inside a gesture, if it is off and the transport does
   * not hold it. Older iOS also wants something played in the gesture itself:
   * one silent sample.
   */
  const wake = () => {
    if (context === undefined || context.state === "running" || document.hidden || held) return;
    void context.resume();
    const silence = context.createBufferSource();
    silence.buffer = context.createBuffer(1, 1, context.sampleRate);
    silence.connect(context.destination);
    silence.start();
  };
  const now = new Map<string, { node: AudioBufferSourceNode; gain: GainNode; playing: Playing }>();

  const stop = (id: string) => {
    const found = now.get(id);
    if (found === undefined) return;
    now.delete(id);
    const t = audio().currentTime;
    found.gain.gain.setValueAtTime(found.gain.gain.value, t);
    found.gain.gain.linearRampToValueAtTime(0, t + FADE);
    found.node.onended = null;
    found.node.stop(t + FADE);
  };

  return {
    unlock: () => void audio(),
    async decode(bytes) {
      return audio().decodeAudioData(await bytes.arrayBuffer());
    },
    play(id, buffer, length, ended, from = 0) {
      stop(id);
      const ctx = audio();
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      const gain = ctx.createGain();
      node.connect(gain).connect(ctx.destination);
      const start = ctx.currentTime;
      node.start(start, from, Math.max(0, length - from));
      const playing: Playing = { id, length, from, position: () => Math.min(from + ctx.currentTime - start, length) };
      node.onended = () => {
        if (now.get(id)?.node !== node) return;
        now.delete(id);
        ended();
      };
      now.set(id, { node, gain, playing });
      return playing;
    },
    stop,
    playing: (id) => now.get(id)?.playing,
    nudge(seconds) {
      if (!held || context === undefined || now.size === 0 || document.hidden) return;
      const ctx = context;
      // Resuming and suspending take a moment each, so a nudge overshoots: what
      // was played beyond what was asked is owed back, and later steps wait it out.
      owed += seconds;
      if (nudging) return;
      const run = () => {
        if (!held || owed <= 0.002) {
          nudging = false;
          return;
        }
        nudging = true;
        const start = ctx.currentTime;
        void ctx.resume().then(() => window.setTimeout(() => {
          if (!held) {
            nudging = false;
            return;
          }
          void ctx.suspend().then(() => {
            owed -= ctx.currentTime - start;
            run();
          });
        }, owed * 1000));
      };
      run();
    },
    hold(on) {
      // Let go, nothing is owed; held again (the transport tells on every Step), what is owed stands.
      if (!on) owed = 0;
      held = on;
      if (context === undefined) return;
      if (on) void context.suspend();
      else if (!document.hidden) void context.resume();
    },
  };
}

/** The mono mix of `buffer`'s first `length` seconds, for analysis. */
export function monoSamples(buffer: AudioBuffer, length: number): Float32Array {
  const count = Math.min(buffer.length, Math.round(length * buffer.sampleRate));
  const out = new Float32Array(count);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < count; i++) out[i]! += data[i]! / buffer.numberOfChannels;
  }
  return out;
}

/** The waveform summary: the loudest sample of each of `count` stretches, from 0 to 1. */
export function peaksOf(samples: Float32Array, count = 600): number[] {
  const peaks: number[] = [];
  const size = Math.max(1, Math.ceil(samples.length / count));
  let loudest = 0;
  for (let at = 0; at < samples.length; at += size) {
    let top = 0;
    for (let i = at; i < Math.min(at + size, samples.length); i++) top = Math.max(top, Math.abs(samples[i]!));
    peaks.push(top);
    loudest = Math.max(loudest, top);
  }
  return loudest === 0 ? peaks : peaks.map((p) => +(p / loudest).toFixed(3));
}

/** `buffer`'s first `seconds`, as a buffer of its own, so a long file's rest is not kept. */
export function trimmed(buffer: AudioBuffer, seconds: number): AudioBuffer {
  const length = Math.min(buffer.length, Math.round(seconds * buffer.sampleRate));
  if (length >= buffer.length) return buffer;
  const out = new AudioBuffer({ length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
  for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).subarray(0, length), c);
  return out;
}
