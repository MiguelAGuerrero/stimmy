// Playing sounds: Web Audio, one source node per play, so the playhead can be
// read from the audio clock and marks follow what is heard, not the frame
// rate. Each play is a voice. Played with `overlap` (a pad, a loop), a sound
// plays again over itself, each voice to its end; otherwise playing it again
// starts it again, the old voices fading out under the new. Voices are
// pooled: at most VOICES_PER_SOUND of one sound and VOICES in all, the oldest
// fading out to make room. Stopping fades out over a few milliseconds, so it
// does not click. A voice plays a part of its buffer (a trimmed sound's part,
// or a selection being heard). A sound set to loop plays its part round and
// round, without a seam, until stopped. Every voice and the reverb go out
// through the master bus and its limiter (master.ts).

import { createBench, createTravel, GLIDE, rateOf, STRAIGHT, type Bench, type Bend, type Travel } from "./bend.ts";
import { newAudio, silence, takeEarly } from "./early.ts";
import { masterOf } from "./master.ts";

export interface Playing {
  readonly id: string;
  /** Seconds into the sound (the file's), from the audio clock: within `start` to `end`. */
  position(): number;
  /** The part it plays, in the sound's seconds. */
  readonly start: number;
  readonly end: number;
  /** Where in the sound this play started, in seconds. */
  readonly from: number;
  /** Whether it plays round and round: `position` then wraps from `end` to `start`. */
  readonly loop: boolean;
  /** Seconds into its part, from `start`: counting on past the part's length while it loops. */
  travelled(): number;
  /** The speed it was started at, before any bend: 1, as recorded; ½, half as fast (and an octave lower, as tape). */
  readonly rate: number;
  /** The audio it plays, in the sound's seconds. */
  readonly buffer: AudioBuffer;
  /** How loud it was started, 0 to 1 and a little over: an echo's is less each time. */
  readonly strength: number;
}
/** A part of a sound, in its seconds. */
export interface Span {
  readonly start: number;
  readonly end: number;
}

/**
 * Where a voice sounds: `wet` (0 to 1) of it goes to the shared reverb as well
 * as straight out, and `cutoff` (hertz) takes its top off, both before the
 * split. An echo sounds further away the further it is (web/sources/fx.ts).
 */
export interface Space {
  readonly wet: number;
  readonly cutoff: number;
}

export interface Player {
  /**
   * Make the audio ready to sound. Call it at once in a touch or click, before
   * anything is awaited: iOS starts audio only inside the gesture itself.
   */
  unlock(): void;
  /** The audio itself, readied as `unlock` does: for sounds made live (the synthesizer). */
  audio(): AudioContext;
  /**
   * The audio if a gesture has made it, without making or waking it: for what
   * sounds every frame (the scene's voices), which must not ask for audio
   * outside a gesture, where a browser refuses it.
   */
  current(): AudioContext | undefined;
  /** Decode a file into audio, refusing what the browser cannot read. */
  decode(bytes: Blob): Promise<AudioBuffer>;
  /**
   * Play `part` of `buffer` as `id`, from `from` seconds (its start, unless
   * said) to its end: a new voice. With `overlap`, over any voices of `id`
   * already playing; without, they fade out under it. `ended` is told when
   * this voice ends by itself. With `loop`, it plays from the part's start
   * again each time it reaches its end, and ends only when stopped. `strength`
   * is its loudness: 0 to 1, times the sound's own gain (Even out), up to LOUDEST; `rate` its speed (½, half as fast, lower as tape);
   * `space`, how far away it sounds (dry and close unless said).
   */
  play(id: string, buffer: AudioBuffer, part: Span, ended: () => void, from?: number, overlap?: boolean, loop?: boolean, strength?: number, rate?: number, space?: Space): Playing;
  /** Stop every voice of `id`, fading over `fade` seconds (a few milliseconds unless said). */
  stop(id: string, fade?: number): void;
  /** The newest voice of `id`, if any plays: its playhead is the one shown. */
  playing(id: string): Playing | undefined;
  /** Every voice of `id` playing, oldest first. */
  voices(id: string): readonly Playing[];
  /** Bend every sound, those that play and those to come, until told otherwise (bend.ts): called each frame. */
  bend(to: Bend): void;
  /** How far they are bent now. */
  readonly bent: Bend;
  /** Hold every sound where it is (the transport's pause), or let them go on. */
  hold(on: boolean): void;
  /** While held, let the sounds play on for `seconds` and hold them again: the transport's Step. */
  nudge(seconds: number): void;
}

/** The most a voice's strength may be: a strength of 1 lifted by Even out's largest gain, 12 dB. */
export const LOUDEST = 4;
/** The fade on stopping, in seconds. */
const FADE = 0.02;
/** The fade of a sound played again over itself, in seconds: the old play fades under the new, not cut. */
const RETRIGGER_FADE = 0.15;
/** At most this many voices of one sound at once: the oldest fades out to make room. */
export const VOICES_PER_SOUND = 6;
/** At most this many voices in all, so a busy loop cannot pile up sound without end. */
export const VOICES = 24;
/** Milliseconds audio asked to start in a gesture has to start, before the next gesture makes it anew. */
const ASKED_FOR = 400;
/** Milliseconds between two gestures over which running audio whose clock has not moved at all is taken as stuck. */
const STALLED_FOR = 400;

export function createPlayer(): Player {
  let context: AudioContext | undefined;
  /** Whether the transport holds the sound: a page shown again stays quiet. */
  let held = false;
  /** The transport's Steps: seconds of sound asked for while held and not yet played, and whether one is playing. */
  let owed = 0;
  let nudging = false;
  /** When a gesture last asked the stopped audio to start again, if it has not started since. */
  let asked: number | undefined;
  /**
   * The audio clock as a gesture last saw it running: if the next gesture,
   * a while later, finds it running and not moved, it is stuck (below).
   */
  let clock: { ctx: AudioContext; time: number; wall: number } | undefined;
  /** Whether the page's own listeners are in place: once, whatever audio they serve. */
  let listening = false;
  // Created on first use, which is always a touch or a click: browsers start
  // audio only from one. The touch that opened the scene may have made it already (early.ts).
  let early = takeEarly();
  const audio = () => {
    if (context === undefined) {
      const made = early ?? newAudio();
      early = undefined;
      context = made;
      made.addEventListener("statechange", () => {
        if (made.state === "running") asked = undefined;
        // Just started or stopped: its clock is seen afresh.
        clock = undefined;
      });
      if (!listening) {
        listening = true;
        // A hidden page draws no frames, so its marks would all fire at once on
        // return: the sound waits with the page.
        document.addEventListener("visibilitychange", () => {
          if (context === undefined) return;
          clock = undefined;
          if (document.hidden) void context.suspend();
          else if (!held) void context.resume();
        });
        // iOS lets audio start only as a finger lifts (touchend, pointerup) or on
        // a click or key, never as it touches down. A pad plays on touch-down, so
        // a pad pressed first after startup made the audio here, still off: its
        // sound waited, silent and never ending. Every such moment switches the
        // audio on if it is off, so that sound plays as the finger lifts.
        for (const type of ["touchend", "pointerup", "click", "keydown"]) document.addEventListener(type, wake, { capture: true, passive: true });
      }
    }
    if (context.state !== "running" && !document.hidden && !held) void context.resume();
    return context;
  };
  let bent: Bend = STRAIGHT;
  /** What every voice, and their reverb, goes through on its way to the master. */
  let bench: { ctx: AudioContext; made: Bench } | undefined;
  const benchOf = (ctx: AudioContext): AudioNode => {
    if (bench?.ctx !== ctx) {
      bench = { ctx, made: createBench(ctx, masterOf(ctx)) };
      bench.made.set(bent);
    }
    return bench.made.input;
  };
  /** The shared reverb, made with the audio: one convolver every wet voice sends to. */
  let reverb: { ctx: AudioContext; input: AudioNode } | undefined;
  const reverbOf = (ctx: AudioContext): AudioNode => {
    if (reverb?.ctx !== ctx) {
      const convolver = ctx.createConvolver();
      const channels = impulse(ctx.sampleRate);
      const buffer = ctx.createBuffer(channels.length, channels[0]!.length, ctx.sampleRate);
      channels.forEach((samples, c) => buffer.getChannelData(c).set(samples));
      convolver.buffer = buffer;
      convolver.connect(benchOf(ctx));
      reverb = { ctx, input: convolver };
    }
    return reverb.input;
  };
  /**
   * Switch the audio on inside a gesture, if it is off and the transport does
   * not hold it. On an iPhone, audio another app or the system took (a call,
   * Siri, a screen recording) can stay stopped, or "interrupted", however
   * often it is asked to start: then sounds played on it waited forever,
   * silent and never ending (the owner's bug, step 71). Audio that a gesture
   * asked to start and that has not by the next gesture, or that is
   * interrupted, is made anew there, and what was playing plays on from where
   * it was. An iPhone can also leave audio saying it is running while its
   * clock stands still (after a file is picked, the owner's report, step
   * 135): every sound "played" silent, its playhead stuck at its start. Audio
   * found running by a gesture, with its clock where the last gesture saw it
   * a while before, is made anew in the same way.
   */
  const wake = () => {
    if (context === undefined || document.hidden || held) return;
    if (context.state === "running") {
      const now = performance.now();
      const stalled = clock?.ctx === context && context.currentTime === clock.time && now - clock.wall > STALLED_FOR;
      if (stalled) return renew();
      clock = { ctx: context, time: context.currentTime, wall: now };
      return;
    }
    const stuck = (context.state as string) === "interrupted" || (asked !== undefined && performance.now() - asked > ASKED_FOR);
    if (stuck) return renew();
    asked = performance.now();
    void context.resume();
    silence(context);
  };
  /** Make the audio anew, in a gesture, and play what was playing on from where it was. */
  const renew = () => {
    const old = context!;
    const playing = voices.map((entry) => ({ ...entry, at: entry.playing.position() }));
    for (const entry of playing) entry.node.onended = null;
    voices.length = 0;
    context = undefined;
    asked = undefined;
    clock = undefined;
    void old.close().catch(() => undefined);
    silence(audio());
    // Every voice plays on, as many as there were.
    for (const entry of playing) if (entry.playing.loop || entry.at < entry.part.end) start(entry.id, entry.buffer, entry.part, entry.ended, entry.at, true, entry.playing.loop, entry.gain.gain.value, entry.playing.rate, entry.space);
  };
  interface Entry { id: string; node: AudioBufferSourceNode; gain: GainNode; playing: Playing; buffer: AudioBuffer; part: Span; ended: () => void; travel: Travel; space?: Space }
  /** Every voice playing, oldest first. */
  const voices: Entry[] = [];

  /** Fade one voice out and forget it: it will not tell that it ended. */
  const silenceVoice = (entry: Entry, fade: number) => {
    const at = voices.indexOf(entry);
    if (at >= 0) voices.splice(at, 1);
    const t = audio().currentTime;
    entry.gain.gain.setValueAtTime(entry.gain.gain.value, t);
    entry.gain.gain.linearRampToValueAtTime(0, t + fade);
    entry.node.onended = null;
    entry.node.stop(t + fade);
  };
  const stop = (id: string, fade = FADE) => {
    for (const entry of voices.filter((v) => v.id === id)) silenceVoice(entry, fade);
  };

  function start(id: string, buffer: AudioBuffer, part: Span, ended: () => void, from = part.start, overlap = false, loop = false, strength = 1, rate = 1, space?: Space): Playing {
    const { start: first, end: last } = part;
    const length = last - first;
    from = Math.min(Math.max(from, first), last);
    if (!overlap) stop(id, RETRIGGER_FADE);
    // The pool: the oldest voice of this sound, then the oldest of all, fades out to make room.
    const own = voices.filter((v) => v.id === id);
    for (let i = 0; i <= own.length - VOICES_PER_SOUND; i++) silenceVoice(own[i]!, RETRIGGER_FADE);
    while (voices.length >= VOICES) silenceVoice(voices[0]!, RETRIGGER_FADE);
    const ctx = audio();
    const node = ctx.createBufferSource();
    // A loop goes round its whole buffer, never between set points: iOS Safari
    // played a source with loopStart and loopEnd set as silence (the owner's
    // report, step 91). A part of the buffer loops a buffer of that part alone.
    const whole = first <= 1e-6 && last >= buffer.duration - 1e-3;
    node.buffer = loop && !whole ? sliced(buffer, first, last) : buffer;
    node.playbackRate.value = rate * rateOf(bent.pitch);
    const gain = ctx.createGain();
    gain.gain.value = Math.min(LOUDEST, Math.max(0, strength));
    if (space === undefined || (space.wet <= 0 && space.cutoff >= ctx.sampleRate / 2)) node.connect(gain).connect(benchOf(ctx));
    else {
      // Darker first, then out both ways: straight, a little quieter the wetter it is, and to the reverb.
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.value = Math.min(space.cutoff, ctx.sampleRate / 2);
      tone.Q.value = 0.5;
      node.connect(tone).connect(gain);
      const dry = ctx.createGain();
      dry.gain.value = 1 - space.wet / 2;
      gain.connect(dry).connect(benchOf(ctx));
      const send = ctx.createGain();
      send.gain.value = space.wet;
      gain.connect(send).connect(reverbOf(ctx));
    }
    const begun = ctx.currentTime;
    if (loop) {
      node.loop = true;
      node.start(begun, whole ? from : from - first);
    } else node.start(begun, from, Math.max(0, last - from));
    // Seconds of the sound heard, at its speed. (A source's duration, given above, is already in the sound's own seconds.)
    const travel = createTravel(from - first, begun, rate * rateOf(bent.pitch));
    const travelled = () => travel.gone(ctx.currentTime);
    const playing: Playing = {
      id, start: first, end: last, from, loop, travelled, rate, buffer, strength,
      position: () => first + (loop && length > 0 ? travelled() % length : Math.min(travelled(), length)),
    };
    const entry: Entry = { id, node, gain, playing, buffer, part, ended, travel, ...(space === undefined ? {} : { space }) };
    node.onended = () => {
      const at = voices.indexOf(entry);
      if (at < 0) return;
      voices.splice(at, 1);
      ended();
    };
    voices.push(entry);
    return playing;
  }

  if (early !== undefined) audio();
  return {
    audio: () => {
      const ctx = audio();
      wake();
      return ctx;
    },
    unlock: () => {
      audio();
      wake();
    },
    current: () => context,
    get bent() {
      return bent;
    },
    bend(to) {
      if (to.pitch === bent.pitch && to.bright === bent.bright && to.rough === bent.rough) return;
      bent = to;
      if (context === undefined) return;
      const now = context.currentTime;
      if (bench?.ctx === context) bench.made.set(bent);
      for (const { node, travel, playing } of voices) {
        const rate = playing.rate * rateOf(bent.pitch);
        if (rate === travel.rate) continue;
        node.playbackRate.cancelScheduledValues(now);
        node.playbackRate.setValueAtTime(travel.turn(rate, now, GLIDE), now);
        node.playbackRate.linearRampToValueAtTime(rate, now + GLIDE);
      }
    },
    async decode(bytes) {
      return audio().decodeAudioData(await bytes.arrayBuffer());
    },
    play: start,
    stop,
    playing: (id) => voices.filter((v) => v.id === id).at(-1)?.playing,
    voices: (id) => voices.filter((v) => v.id === id).map((v) => v.playing),
    nudge(seconds) {
      if (!held || context === undefined || voices.length === 0 || document.hidden) return;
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
/** The reverb's length, in seconds, and how fast it dies (its level falls by e every 1/REVERB_DECAY seconds). */
export const REVERB_SECONDS = 1.8;
export const REVERB_DECAY = 3.2;

/**
 * The reverb's impulse: a room heard as noise that dies away, two channels
 * that differ so it sounds wide, after a short gap before the room answers.
 * The noise comes from a fixed seed, so the room is the same every time.
 */
export function impulse(sampleRate: number, seconds = REVERB_SECONDS, decay = REVERB_DECAY): Float32Array[] {
  const length = Math.max(1, Math.round(sampleRate * seconds));
  const gap = Math.round(sampleRate * 0.012);
  let seed = 0x2545f491;
  const noise = () => {
    // xorshift32: the same noise on every run.
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) / 0xffffffff) * 2 - 1;
  };
  return [0, 1].map(() => {
    const samples = new Float32Array(length);
    for (let i = gap; i < length; i++) {
      const t = (i - gap) / sampleRate;
      // Dies away, and a little faster at the very end, so it ends in silence rather than a cut.
      samples[i] = noise() * Math.exp(-decay * t) * Math.min(1, (length - i) / (sampleRate * 0.1));
    }
    return samples;
  });
}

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

/** `buffer` from `start` to `end` seconds, as a buffer of its own: a part to loop. */
export function sliced(buffer: AudioBuffer, start: number, end: number): AudioBuffer {
  const a = Math.max(0, Math.min(buffer.length, Math.round(start * buffer.sampleRate)));
  const b = Math.max(a + 1, Math.min(buffer.length, Math.round(end * buffer.sampleRate)));
  const out = new AudioBuffer({ length: b - a, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
  for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).subarray(a, b), c);
  return out;
}

/** `buffer`'s first `seconds`, as a buffer of its own, so a long file's rest is not kept. */
export function trimmed(buffer: AudioBuffer, seconds: number): AudioBuffer {
  const length = Math.min(buffer.length, Math.round(seconds * buffer.sampleRate));
  if (length >= buffer.length) return buffer;
  const out = new AudioBuffer({ length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
  for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).subarray(0, length), c);
  return out;
}
