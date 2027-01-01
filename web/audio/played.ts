// Sounding the voices that are played by touch (web/sources/voice.ts): every
// `voice` component with something in its `plays` (src/scene/entity.ts), on a
// sound of the person's, imported or made, or on a tone of its own.
//
// Steps are made a little ahead (AHEAD) and started on the audio clock, from a
// timer rather than the frame, so a roll keeps time however the page draws;
// the touch itself sounds at once. The voice's own properties are heard live:
// loudness and brightness glide on what sounds already, its pitch, tempo,
// place and length are read as each step is made.
//
// In a scene with a harmony (web/sources/harmony.ts) each step is made at the
// note of the chord of the moment nearest its own.
//
// What plays a tune goes by the scene's beat (src/scene/beat.ts), carried on by
// this clock, so notes are as even as a drum; and the scene's, which frames
// carry on, is put right by it, so what is seen and what is heard stay together.
//
// The shape moves by the same steps: `given` is how loud what sounds now is,
// and how high, for the page to give the entity as inputs. Before a first
// touch lets the browser make sound, steps run silently on the page's clock,
// so the shape moves all the same.

import { createPerformer, joinedOf, placeOf, slotAlone, UNBENT, voiceStep, type Ground, type Performer, type Play, type Shaped, type Slot, type Touch, type VoiceStep } from "../sources/voice.ts";
import { findPhases } from "../sources/phases.ts";
import { fitParts, partsFrom, type SoundPart, type Stretch } from "../sources/parts.ts";
import { volumeCurve } from "../sources/analyse.ts";
import { findHits } from "../sources/hits.ts";
import type { Part } from "../sources/trim.ts";
import { masterOf } from "./master.ts";
import { sendsFrom, type Sends } from "./space.ts";
import { playStep, sourceOf, type Source } from "./sequence.ts";
import { hertz } from "./synth.ts";
import type { Heard } from "../sources/on-sound.ts";
import { HELD, isPlain, levelled, PHASES, timbreSoon, withLoop, type Plain } from "./timbres.ts";
import type { Beat } from "../../src/scene/index.ts";
import { soundOfNumber, type Sound } from "../../src/library/index.ts";
import { fadeInto, LEAST_FADE } from "../sources/blend.ts";
import { createMeasures, dressed, ease, enters, isHit, leaving, startsAt, type Dress, type Measures, pitched } from "../sources/blended.ts";
import { amplitude, decibels } from "../sources/loudness.ts";
import { tuned, type Chord } from "../sources/harmony.ts";

/** A sound as a voice plays it. */
export interface VoiceSound {
  readonly buffer: AudioBuffer;
  readonly part: Part;
  readonly parts?: readonly SoundPart[];
  /** How much louder or quieter Even out makes it. */
  readonly gain: number;
}
/** A sound to be had: `key` is another once the sound was changed. */
export interface VoiceSounds {
  (id: string): { readonly key: object; readonly load: () => Promise<VoiceSound> } | undefined;
}

/** A sound ready to play: its audio, and what its steps read of it. */
export interface Loaded {
  readonly source: Source;
  readonly ground: Ground;
  readonly gain: number;
}

const measuredOf = new WeakMap<Loaded, { readonly period: number; readonly measures: Measures }>();
/** The moments of a voice on `loaded`, measured as they are asked for (web/sources/blended.ts). */
export function measuresOf(loaded: Loaded, period: number): Measures {
  let it = measuredOf.get(loaded);
  if (it?.period !== period) {
    const { forwards } = loaded.source;
    it = { period, measures: createMeasures({ channel: forwards.getChannelData(0), rate: forwards.sampleRate, ground: loaded.ground, gain: loaded.gain, period }) };
    measuredOf.set(loaded, it);
  }
  return it.measures;
}

/** The most a sound is taken to be late by, in seconds: past what a wireless speaker is. */
const MOST_LATE = 0.3;
/** Seconds after it is made that what is made now is heard: a tap in time with it is that much behind the scene's beat. */
export const heardLate = (ctx: AudioContext | undefined): number => (ctx?.state === "running" ? Math.min(MOST_LATE, ctx.outputLatency || ctx.baseLatency || 0) : 0);

/** A voice as it is now. */
export interface VoiceNow {
  readonly key: string;
  readonly play: Play;
  /** Its properties, by name. */
  readonly own: Readonly<Record<string, number>>;
  /** Whether it may play what it does at rest, or only when touched. */
  readonly rests: boolean;
  /** The one part of what it plays to be heard, while it is tried by itself. */
  readonly alone?: Slot;
}

export interface PlayedVoices {
  /** Every voice there is to be heard, each frame. One that is not among them any more falls silent. */
  sync(voices: readonly VoiceNow[]): void;
  /** From the next sync on, all of it this loud, 0 to 1, though all goes on (`SceneVoices.loud`). */
  loud(to: number): void;
  /** Who touches a voice, each engine step, by owner: a new one plays it again, none lets it go; and the one part it is to play, if not all (`VoiceNow.alone`). */
  touch(key: string, owners: ReadonlyMap<string, Touch>, alone?: Slot): void;
  /** Sound a stretch of a voice's sound once, as it is, and nothing else of that voice. */
  hear(key: string, stretch: Stretch): void;
  /** Sound one note of a voice, in semitones from its own, whatever else of it plays. */
  note(key: string, semitones: number): void;
  /** How loud what it sounds now is, 0 to 1, and how high, -1 to 1 for two octaves either way. */
  given(key: string): { readonly level: number; readonly pitch: number };
  /** Which of the person's sounds it plays now, and where in it: the step last begun. */
  reading(key: string): (Heard & { readonly sound: string }) | undefined;
  /** The steps of a voice that sounded in the last few seconds, and the time they are told by, for its picture. */
  trace(key: string): { readonly steps: readonly VoiceStep[]; readonly now: number };
  /** What a voice's sound is, once it is ready; a plain wave's at once. */
  loaded(sound: string | undefined, wave?: number): Loaded | undefined;
  readonly active: boolean;
}

/** Seconds ahead of the clock steps are made: what bends them is heard at most this late. */
const AHEAD = 0.05;
/** Milliseconds between two looks at what is due. */
const EVERY = 15;
/** As many steps as may sound together, in all: beyond them a step is not made. */
const MOST_SOUNDING = 40;
/** Seconds a voice's picture goes back. */
const TRACED = 4;
const GLIDE = 0.02;
/** The key a sound plays at as it is, as a sampler's root: the `note` a voice starts with. */
export const ROOT = 57;
/** Seconds a note heard by itself lasts, and the least a voice is turned up to while it is tried: one a state brings in is otherwise silent. */
const [ONE_NOTE, TRIED] = [0.5, 0.6];
/** The loudest a voice is, so that two leave room. */
const LOUDEST = 0.8;

/** Seconds the scene's beat may be off the sound's before it is put right at once, and how much of less is made up a frame. */
const [OFF, LEANS] = [0.1, 0.2];
/** Seconds without a frame after which the page was not looked at: the sound then goes by the scene. */
const AWAY = 1;

const clamp = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min);

// ---- A tone of its own ------------------------------------------------------------

const TONE_RATE = 44100;
/** Seconds a tap waits for sound to be allowed, at most: later than that, it is not what was played. */
const EARLY = 1;
/** Seconds until a sound that could not be read is tried again. */
const AGAIN = 2;
const TONE = PHASES;
const partialsOf = (wave: Plain): (readonly [n: number, high: number])[] =>
  // Only so many overtones, so that none is out of tune when it is played higher.
  Array.from({ length: wave === "sine" ? 1 : 20 }, (_, k) => k + 1).flatMap((n): [number, number][] => {
    if (wave === "sawtooth") return [[n, 0.5 / n]];
    if (n % 2 === 0) return [];
    return [[n, wave === "square" ? 0.8 / n : wave === "triangle" ? (n % 4 === 1 ? 0.9 : -0.9) / (n * n) : 1]];
  });
/** Samples in which ROOT goes round whole: eleven times. */
const ROUND = TONE_RATE / 20;
/** A plain wave held: a second of it, whose end runs into its start. Noise has longer, not to be heard to come again. */
export function toneHeld(wave: Plain): Float32Array<ArrayBuffer> {
  if (wave !== "noise") {
    const partials = partialsOf(wave);
    const round = Float32Array.from({ length: ROUND }, (_, i) => partials.reduce((sum, [n, high]) => sum + high * Math.sin((2 * Math.PI * 11 * n * i) / ROUND), 0));
    return levelled(Float32Array.from({ length: TONE_RATE }, (_, i) => round[i % ROUND]!), HELD);
  }
  let seed = 11111;
  return levelled(Float32Array.from({ length: 3 * TONE_RATE }, () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 1073741824 - 1), HELD);
}
/** A tone with the parts a sound has: it swells, strikes and rings away, at ROOT. */
export function toneSamples(wave: Plain): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(TONE.end * TONE_RATE));
  const step = (2 * Math.PI * hertz(ROOT)) / TONE_RATE;
  // Each overtone's sine from its last two, so nothing is worked out twice: a tone is made as a scene comes, and is not to be waited for.
  const sines = partialsOf(wave).map(([n, high]) => ({ high, turn: 2 * Math.cos(step * n), now: 0, last: -Math.sin(step * n) }));
  let seed = 22222;
  for (let i = 0; i < out.length; i++) {
    const t = i / TONE_RATE;
    const loud = t < TONE.attack ? 0.5 * (t / TONE.attack) ** 2 : Math.min(1, (t - TONE.attack) / 0.004) * (0.25 + 0.75 * Math.exp(-(t - TONE.attack) * 9)) * Math.exp(-(t - TONE.attack) * 1.6) * Math.min(1, (TONE.end - t) / 0.1);
    let v = 0;
    if (wave === "noise") {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      v = seed / 1073741824 - 1;
    } else for (const sine of sines) {
      v += sine.high * sine.now;
      const next = sine.turn * sine.now - sine.last;
      sine.last = sine.now;
      sine.now = next;
    }
    out[i] = v * loud * 0.8;
  }
  return out;
}

const PEAKS = 500;
/** What steps read of a sound: where its parts are, and how loud it is at each moment. */
export function groundOf(channels: readonly Float32Array[], rate: number, part: Part, parts?: readonly SoundPart[]): Ground {
  const length = channels[0]?.length ?? 0;
  const mono = channels.length === 1 ? channels[0]! : Float32Array.from({ length }, (_, i) => channels.reduce((sum, data) => sum + data[i]!, 0) / channels.length);
  const size = Math.max(1, Math.ceil(length / PEAKS));
  const peaks: number[] = [];
  for (let at = 0; at < length; at += size) {
    let top = 0;
    for (let i = at; i < Math.min(at + size, length); i++) top = Math.max(top, Math.abs(mono[i]!));
    peaks.push(top);
  }
  const loudest = Math.max(...peaks, 1e-6);
  const found = parts === undefined ? partsFrom(findPhases(volumeCurve(mono, rate), part, findHits(mono, rate)), part) : fitParts(parts, part);
  // How long a cycle lasts in each part that has a pitch, worked out when first asked.
  const cycles = new Map<string, number | undefined>();
  const cycleIn = (start: number, end: number, key: string) => {
    if (!cycles.has(key)) {
      const note = pitched(mono.subarray(Math.max(0, Math.round(start * rate)), Math.min(length, Math.round(end * rate))), rate)?.note;
      cycles.set(key, note === undefined ? undefined : 1 / (220 * 2 ** (note / 12)));
    }
    return cycles.get(key);
  };
  return {
    part,
    end: length / rate,
    parts: found,
    cycle: (t) => {
      const within = found.find((it) => t >= it.start && t < it.end);
      return within === undefined ? cycleIn(part.start, part.end, "") : cycleIn(within.start, within.end, within.id);
    },
    peak: (t) => (peaks[clamp(Math.floor((t * rate) / size), 0, peaks.length - 1)] ?? 0) / loudest,
  };
}

/** The sound with its hit and its tail laid together after its end, where they are apart in it: read as one, whatever is between them. The turn is softened just enough not to click. */
export function laidTogether(channels: readonly Float32Array[], rate: number, ground: Ground): readonly Float32Array[] {
  const joined = joinedOf(ground);
  if (joined === undefined) return channels;
  return channels.map((data) => {
    const cut = ({ start, end }: Part) => {
      const out = data.slice(Math.round(start * rate), Math.round(end * rate));
      const soft = Math.min(Math.round(0.002 * rate), out.length >> 1);
      for (let i = 0; i < soft; i++) for (const k of [i, out.length - 1 - i]) out[k]! *= i / soft;
      return out;
    };
    const [hit, tail] = [cut(joined.hit), cut(joined.tail)];
    const out = new Float32Array(data.length + hit.length + tail.length);
    out.set(data);
    out.set(hit, data.length);
    out.set(tail, data.length + hit.length);
    return out;
  });
}

const wanting: Ground = { part: { start: 0, end: 1 }, end: 1, parts: partsFrom({ attack: 0, release: 0.1 }, { start: 0, end: 1 }), peak: () => 1 };

/** One step on the audio clock: until when, and its own gain, to end it sooner. */
interface Note {
  readonly node: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly into: GainNode;
  readonly ends: number;
}
/** End a note over `over` seconds: stopped, not only turned down, so that nothing unheard goes on being played. */
function cut({ node, gain }: Note, t: number, over: number): void {
  gain.gain.setValueAtTime(1, t);
  gain.gain.linearRampToValueAtTime(0, t + over);
  node.stop(t + over);
}

/** A sound as it is read: what of it is ready, and when it could not be read, to try again. */
interface Reading {
  readonly key: object;
  loaded?: Loaded;
  failed?: number;
}

/** Seconds back that what is heard now is told from. */
const HEARD = 0.2;
interface Ears {
  readonly from: GainNode;
  listen(now: number): void;
  /** The loudest it was, in dB. */
  loud(now: number): number;
}
/** What goes to `into`, listened to on its way. */
function earsOn(ctx: AudioContext, into: AudioNode): Ears {
  const from = ctx.createGain();
  from.connect(into);
  const [low, high] = [ctx.createBiquadFilter(), ctx.createBiquadFilter()];
  low.type = "highpass";
  low.frequency.value = 38;
  high.type = "highshelf";
  high.frequency.value = 1700;
  high.gain.value = 4;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  from.connect(low).connect(high).connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  const was: { readonly at: number; readonly level: number }[] = [];
  return {
    from,
    listen(now) {
      analyser.getFloatTimeDomainData(data);
      was.push({ at: now, level: Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length) });
      while (was[0]!.at < now - HEARD) was.shift();
    },
    loud: (now) => decibels(Math.max(0, ...was.filter(({ at }) => at >= now - HEARD).map(({ level }) => level))),
  };
}

interface Voice {
  readonly performer: Performer;
  /** What its blend does to each moment, for what it plays as `of`. */
  dress?: { readonly of: string; readonly on: Loaded; readonly period: number; readonly by: Readonly<Record<Slot, Dress>>; readonly measures: Measures };
  now: VoiceNow;
  owners: Set<string>;
  /** The last of its own sounds it had. */
  tone?: Loaded;
  /** How far each moment has read round its sound's loop, at the speeds it was really played at, in seconds. */
  readonly rounds: Map<string, number>;
  /** What it plays, to tell a change by. */
  written: string;
  /** Its nodes, on the audio they were made on. */
  nodes?: { readonly ctx: AudioContext; readonly filter: BiquadFilterNode; readonly out: GainNode; readonly slots: Map<VoiceStep["slot"], GainNode>; readonly wobble: OscillatorNode; readonly depth: GainNode; readonly sends: Sends; /** What fades as it still plays, by slot, and all that sounds under what came after it. */ readonly left: Map<VoiceStep["slot"], GainNode>; readonly under: Set<GainNode>; /** How loud it has been over the last moments, as ears hear it, where its moments are blended. */ ears?: Ears; /** What each of its settings was last set to. */ readonly set: Map<AudioParam, number> };
  steps: VoiceStep[];
  /** Until when a note of it is heard by itself (`note`). */
  noted?: number;
  /** The last touch that landed before sound was allowed, or its sound was read, and when, on the page's clock. */
  early?: { readonly at: number; readonly touch: Touch };
  /** That touch, sound now allowed, until it is known whether it has lifted. */
  owed?: Touch;
  level: number;
  /** How high what it last sounded was. */
  pitch: number;
  read: number;
}

/** What its properties do to every step. */
function shapedBy(own: Readonly<Record<string, number>>): Shaped {
  return { loudness: 1, brightness: 1, reverse: 0, pitch: (own.note ?? ROOT) - ROOT, tempo: clamp(own.tempo ?? 1, 0.1, 8), length: clamp(own.length ?? 1, 0.05, 8), place: clamp(own.place ?? 0, -1, 1) };
}

/** The scene's harmony now: its key and the chord sounding. */
export interface Tuning {
  readonly key: number;
  readonly chord: Chord;
}
/** `step` at the note of the chord nearest its own: a sound is at ROOT as it is. */
export function tunedStep<S extends Pick<VoiceStep, "semitones" | "rate">>(step: S, { key, chord }: Tuning): S {
  const semitones = tuned(ROOT + step.semitones, key, chord) - ROOT;
  return semitones === step.semitones ? step : { ...step, semitones, rate: step.rate * 2 ** ((semitones - step.semitones) / 12) };
}

export function createPlayedVoices(current: () => AudioContext | undefined, sounds: VoiceSounds, period: () => number, tuning: () => Tuning | undefined = () => undefined, beats?: Beat): PlayedVoices {
  const voices = new Map<string, Voice>();
  let timer: ReturnType<typeof setInterval> | undefined;
  /** What sounds or is about to, oldest first. */
  let sounding: Note[] = [];
  /** Which clock steps are on: the audio's while it runs, else the page's. */
  let on: AudioContext | undefined;
  const clock = () => {
    const ctx = current();
    const running = ctx?.state === "running" ? ctx : undefined;
    if (running !== on) {
      // Steps made for one clock mean nothing on another: whoever still touches plays again on it.
      on = running;
      for (const voice of voices.values()) {
        const [missed, held] = [voice.early, voice.owners.size > 0];
        silent(voice);
        delete voice.early;
        // A phone lets a page sound only as the finger lifts: the tap that let it is heard then.
        if (running === undefined || missed === undefined || performance.now() / 1000 - missed.at > EARLY) continue;
        // The lift itself may not have been told yet: the next step says whether it is held still, and so played afresh.
        if (held) voice.owed = missed.touch;
        else late(voice, running.currentTime, missed.touch);
      }
    }
    return running === undefined ? performance.now() / 1000 : running.currentTime;
  };

  /** The beat from when it was last begun, by the clock steps are on. */
  let told: { readonly on: AudioContext | undefined; readonly at: number; readonly t: number; readonly period: number; readonly sets: number; seen: number } | undefined;
  const beatAt = (t: number) => (told === undefined ? t / period() : told.at + (t - told.t) / told.period);
  const keepBeat = (t: number) => {
    if (beats === undefined) return;
    const { at, period: long, sets } = beats;
    if (told === undefined || told.on !== on || told.sets !== sets || t - told.seen > AWAY) told = { on, at, t, period: long, sets, seen: t };
    // Another tempo, from here on.
    else if (told.period !== long) told = { ...told, at: beatAt(t), t, period: long };
    told.seen = t;
    const off = beatAt(t) - at;
    beats.at += Math.abs(off) * long > OFF ? off : off * LEANS;
  };

  /** A tap heard late: down and up at once. */
  const late = (voice: Voice, t: number, touch: Touch) => {
    voice.performer.down(t, touch);
    voice.performer.lift(t);
  };

  const tones = new Map<Sound, Loaded>();
  const kept = new Map<string, Reading>();
  const loadedOf = (sound: string | undefined, wave = 1): Loaded | undefined => {
    if (sound === undefined) {
      const which = soundOfNumber(wave);
      let tone = tones.get(which);
      if (tone === undefined) {
        const its = isPlain(which) ? withLoop(toneSamples(which), toneHeld(which)) : timbreSoon(which, () => ready(undefined, which));
        if (its === undefined) return undefined;
        const buffer = new AudioBuffer({ length: its.whole.length, numberOfChannels: 1, sampleRate: TONE_RATE });
        buffer.copyToChannel(its.whole, 0);
        const ground = groundOf([its.whole], TONE_RATE, { start: 0, end: TONE.end }, partsFrom(TONE, { start: 0, end: TONE.end }));
        tones.set(which, (tone = { source: sourceOf(buffer), gain: 0.7, ground: { ...ground, loop: its.loop } }));
      }
      return tone;
    }
    const found = sounds(sound);
    if (found === undefined) {
      kept.delete(sound);
      return undefined;
    }
    let it = kept.get(sound);
    if (it?.key !== found.key || (it.failed !== undefined && performance.now() / 1000 - it.failed > AGAIN)) {
      // Until it is read as it is now, it plays as it was.
      const fresh: Reading = { key: found.key, ...(it?.loaded === undefined ? {} : { loaded: it.loaded }) };
      kept.set(sound, (it = fresh));
      found.load().then(({ buffer, part, parts, gain }) => {
        const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
        const ground = groundOf(channels, buffer.sampleRate, part, parts);
        const laid = laidTogether(channels, buffer.sampleRate, ground);
        let heard = buffer;
        if (laid !== channels) {
          heard = new AudioBuffer({ length: laid[0]!.length, numberOfChannels: laid.length, sampleRate: buffer.sampleRate });
          laid.forEach((data, c) => heard.copyToChannel(data as Float32Array<ArrayBuffer>, c));
        }
        fresh.loaded = { source: sourceOf(heard), gain, ground };
        ready(sound);
      }).catch(() => (fresh.failed = performance.now() / 1000));
    }
    return it.loaded;
  };

  /** A sound was read, or one of a voice's own was made: a voice touched while it waited is heard now, unless that is too long ago. */
  const ready = (sound: string | undefined, tone?: Sound) => {
    const page = performance.now() / 1000;
    for (const voice of voices.values()) {
      const { early } = voice;
      if (voice.now.play.sound !== sound || (sound === undefined && soundOfNumber(voice.now.own.wave) !== tone) || early === undefined || on === undefined) continue;
      delete voice.early;
      if (voice.owners.size === 0 && page - early.at > EARLY) continue;
      voice.performer.down(on.currentTime, early.touch);
      if (voice.owners.size === 0) voice.performer.lift(on.currentTime);
    }
    wake();
  };
  /** What a voice sounds now; while another of its own sounds is made, the last it had. */
  const loadedFor = (voice: Pick<Voice, "now" | "tone">): Loaded | undefined => {
    const { play, own } = voice.now;
    const it = loadedOf(play.sound, own.wave);
    if (play.sound !== undefined) return it;
    if (it !== undefined) voice.tone = it;
    return voice.tone;
  };

  const nodesOf = (voice: Voice, ctx: AudioContext) => {
    if (voice.nodes?.ctx === ctx) return voice.nodes;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    const out = ctx.createGain();
    filter.connect(out).connect(masterOf(ctx));
    const wobble = ctx.createOscillator();
    const depth = ctx.createGain();
    depth.gain.value = 0;
    wobble.connect(depth);
    wobble.start();
    voice.nodes = { ctx, filter, out, slots: new Map(), wobble, depth, sends: sendsFrom(out), left: new Map(), under: new Set(), set: new Map() };
    heard(voice, 0);
    return voice.nodes;
  };
  /** Its loudness, brightness and wobble, on what sounds already. */
  let loudness = 1;
  const heard = (voice: Voice, glide = GLIDE) => {
    const { nodes, now: { own } } = voice;
    if (nodes === undefined || nodes.ctx.state === "closed") return;
    const bright = own.bright ?? 12000;
    // Only when it changes: set every frame, each would leave the audio thousands of changes to go through.
    const set = (param: AudioParam, value: number) => {
      if (nodes.set.get(param) === value) return;
      nodes.set.set(param, value);
      if (glide === 0) param.value = value;
      else param.setTargetAtTime(value, nodes.ctx.currentTime, glide);
    };
    const tried = voice.now.alone !== undefined || (voice.noted !== undefined && nodes.ctx.currentTime < voice.noted);
    set(nodes.out.gain, clamp(Math.max(own.level ?? 0, tried ? TRIED : 0), 0, 1) * LOUDEST * loudness);
    // At its brightest it takes nothing off: the sound as it is.
    set(nodes.filter.frequency, bright >= 11900 ? Math.min(20000, nodes.ctx.sampleRate / 2) : clamp(bright, 20, 20000));
    set(nodes.filter.Q, clamp(own.edge ?? 1, 0.0001, 30));
    set(nodes.depth.gain, clamp(own.wobble ?? 0, 0, 12) * 100);
    set(nodes.wobble.frequency, clamp(own.rate ?? 5, 0.01, 50));
    const room = voice.now.play.blend?.room ?? 0;
    nodes.sends.set(room > (own.space ?? 0) ? { ...own, space: room } : own, glide);
  };
  /** What brings the moments of a blended voice together, worked out before it is touched. */
  const dress = (voice: Voice): Voice["dress"] => {
    const { play } = voice.now;
    const loaded = play.blend === undefined ? undefined : loadedFor(voice);
    if (loaded === undefined) return void delete voice.dress;
    const [of, beat] = [JSON.stringify([play.slots, play.bends, play.blend]), period()];
    if (voice.dress?.of !== of || voice.dress.on !== loaded || voice.dress.period !== beat) {
      const measures = measuresOf(loaded, beat);
      voice.dress = { of, on: loaded, period: beat, measures, by: dressed(play, play.blend, measures) };
    }
    return voice.dress;
  };
  /** Where the steps of `slot` go in: through what its blend does to it, coming in at the loudness it meets. */
  const wayIn = (voice: Voice, slot: VoiceStep["slot"], at: number): GainNode => {
    const nodes = voice.nodes!;
    const into = on!.createGain();
    const { blend, slots } = voice.now.play;
    const its = blend === undefined || slot === "part" ? undefined : dress(voice);
    if (blend === undefined || slot === "part" || its === undefined) {
      into.connect(nodes.filter);
      return into;
    }
    nodes.ears ??= earsOn(on!, nodes.filter);
    const { gain, shelf } = its.by[slot];
    const level = on!.createGain();
    const tone = on!.createBiquadFilter();
    tone.type = "highshelf";
    tone.frequency.value = 2000;
    tone.gain.value = shelf;
    into.connect(tone).connect(level).connect(nodes.ears.from);
    const over = fadeInto(slot, blend);
    // A first touch, or one tapped again, is struck as hard as ever: only what follows another moment comes in under it.
    const meets = slot === "go" || (slot === "hold" ? slots.touch !== undefined || slots.rest !== undefined : slot === "touch" && nodes.left.has("rest"));
    const measured = its.measures(slot, voice.now.play);
    const off = !meets || over <= LEAST_FADE || measured === undefined ? 0 : enters(slot, nodes.ears.loud(on!.currentTime), startsAt(measured) + gain, isHit(measured));
    level.gain.setValueAtTime(amplitude(gain + off), at);
    if (off !== 0) for (let k = 1; k <= 8; k++) level.gain.linearRampToValueAtTime(amplitude(gain + off * (1 - ease(k / 8))), at + (over * k) / 8);
    return into;
  };
  /** A moment that gives way goes on under the next (`Hush.under`): to ring out there, or playing as it fades. */
  const goUnder = (voice: Voice, slot: Slot, over: number, share: number) => {
    const nodes = voice.nodes;
    const group = nodes?.slots.get(slot);
    if (nodes === undefined || group === undefined) return;
    nodes.slots.delete(slot);
    nodes.under.add(group);
    const t = nodes.ctx.currentTime;
    group.gain.setValueAtTime(1, t);
    let ends = t + over;
    if (share > 0) {
      group.gain.linearRampToValueAtTime(share, t + over);
      for (const note of sounding) if (note.into === group) ends = Math.max(ends, note.ends);
    } else {
      for (let k = 1; k <= 8; k++) group.gain.linearRampToValueAtTime(leaving(k / 8), t + (over * k) / 8);
      nodes.left.set(slot, group);
    }
    setTimeout(() => {
      group.disconnect();
      nodes.under.delete(group);
      if (nodes.left.get(slot) === group) nodes.left.delete(slot);
      for (const note of sounding) if (note.into === group) note.node.stop();
      sounding = sounding.filter((note) => note.into !== group);
    }, (ends - t) * 1000 + 80);
  };
  const hush = (voice: Voice, slot: VoiceStep["slot"], over: number) => {
    const nodes = voice.nodes;
    const group = nodes?.slots.get(slot);
    if (nodes === undefined || group === undefined) return;
    nodes.slots.delete(slot);
    const t = nodes.ctx.currentTime;
    group.gain.setValueAtTime(1, t);
    group.gain.linearRampToValueAtTime(0, t + over);
    setTimeout(() => group.disconnect(), over * 1000 + 80);
    for (const note of sounding) if (note.into === group) cut(note, t, over);
    sounding = sounding.filter((note) => note.into !== group);
    // What was still to come, or is cut short, is not told of.
    voice.steps = voice.steps.filter((step) => step.slot !== slot || step.at <= t).map((step) => (step.slot === slot && step.at + step.lasts > t + over ? { ...step, lasts: Math.max(0.01, t + over - step.at) } : step));
  };
  const silent = (voice: Voice) => {
    voice.performer.reset();
    voice.owners = new Set();
    for (const { slot, over } of voice.performer.pump(0, -1).hush) hush(voice, slot, over);
    hush(voice, "part", 0.03);
    // And what still sounded under it.
    const nodes = voice.nodes;
    if (nodes !== undefined) for (const group of nodes.under) for (const note of sounding) if (note.into === group) cut(note, nodes.ctx.currentTime, 0.03);
    if (nodes !== undefined) sounding = sounding.filter((note) => !nodes.under.has(note.into));
    nodes?.under.clear();
    nodes?.left.clear();
    voice.performer.reset();
    voice.steps = [];
  };
  const ended = (voice: Voice) => {
    silent(voice);
    const nodes = voice.nodes;
    if (nodes === undefined || nodes.ctx.state === "closed") return;
    nodes.wobble.stop();
    setTimeout(() => {
      nodes.out.disconnect();
      nodes.sends.disconnect();
    }, 200);
  };

  /** Steps of a voice put on the audio clock; before there is one, only told of. */
  const sound = (voice: Voice, loaded: Loaded, steps: readonly VoiceStep[]) => {
    voice.steps.push(...steps);
    if (on === undefined) return;
    const nodes = nodesOf(voice, on);
    for (const step of steps) {
      // The oldest makes room: what is played now is always heard.
      sounding = sounding.filter((note) => note.ends > on!.currentTime);
      if (sounding.length >= MOST_SOUNDING) cut(sounding.shift()!, on.currentTime, 0.03);
      const at = Math.max(step.at, on.currentTime + 0.002);
      let into = step.leaving === undefined ? nodes.slots.get(step.slot) : nodes.left.get(step.slot);
      if (into === undefined) {
        // It has faded already.
        if (step.leaving !== undefined) continue;
        into = wayIn(voice, step.slot, at);
        nodes.slots.set(step.slot, into);
      }
      const gain = on.createGain();
      gain.connect(into);
      let to: AudioNode = gain;
      if (step.brightness < 0.98) {
        const dark = on.createBiquadFilter();
        dark.type = "lowpass";
        dark.frequency.value = 260 * 70 ** step.brightness;
        dark.connect(gain);
        to = dark;
      }
      const node = playStep(on, to, loaded.source, { ...step, strength: step.strength * loaded.gain }, at);
      // Not every browser bends a sound that plays: there it does not wobble.
      if (node.detune !== undefined) nodes.depth.connect(node.detune);
      sounding.push({ node, gain, into, ends: at + step.lasts });
      node.addEventListener("ended", () => {
        to.disconnect();
        gain.disconnect();
      });
    }
  };
  const pump = () => {
    const t = clock();
    for (const voice of voices.values()) {
      const made = voice.performer.pump(t, AHEAD);
      const hushes = made.hush;
      // In a scene with a harmony, every step is a note of the chord sounding as it is made.
      const tune = made.steps.length === 0 ? undefined : tuning();
      // Brought to the held one's key by its blend, before the chord has its say.
      const its = made.steps.length === 0 ? undefined : dress(voice);
      const keyed = its === undefined ? made.steps : made.steps.map((step) => {
        const by = step.slot === "part" ? 0 : its.by[step.slot].pitch;
        return by === 0 ? step : { ...step, semitones: step.semitones + by, rate: step.rate * 2 ** (by / 12) };
      });
      const steps = tune === undefined ? keyed : keyed.map((step) => tunedStep(step, tune));
      if (on !== undefined) voice.nodes?.ears?.listen(on.currentTime);
      for (const { slot, over, under } of hushes) {
        if (under === undefined) {
          hush(voice, slot, over);
          continue;
        }
        goUnder(voice, slot, over, under);
        // It reads on from where it was, whatever plays in its place.
        voice.rounds.set(`${slot} leaving`, voice.rounds.get(slot) ?? 0);
      }
      if (steps.length === 0) continue;
      const loaded = loadedFor(voice);
      // Its sound still being read, or gone: nothing to hear, and nothing to move by.
      if (loaded === undefined) continue;
      const { loop } = loaded.ground;
      sound(voice, loaded, loop === undefined ? steps : steps.map((step) => {
        if (step.loops === undefined) return step;
        // Its key and the chord have changed how fast it is read: each step goes on from where the last one really was.
        const which = `${step.slot}${step.leaving === true ? " leaving" : ""}`;
        const read = step.index === 0 ? 0 : voice.rounds.get(which) ?? 0;
        voice.rounds.set(which, (read + step.gap * step.rate) % loop.long);
        return { ...step, from: loop.start + read };
      }));
    }
    if (![...voices.values()].some((voice) => voice.performer.busy)) {
      clearInterval(timer);
      timer = undefined;
    }
  };
  const wake = () => {
    if (timer === undefined && [...voices.values()].some((voice) => voice.performer.busy)) timer = setInterval(pump, EVERY);
  };

  return {
    loud(to) {
      loudness = to;
    },
    sync(all) {
      const t = clock();
      // Held, or with nobody to play, the scene keeps its own.
      if (all.length === 0) told = undefined;
      else keepBeat(t);
      const seen = new Set<string>();
      for (const now of all) {
        seen.add(now.key);
        let voice = voices.get(now.key);
        // The sound itself is read as each step is, so only what it plays starts it over.
        const written = JSON.stringify([now.play.slots, now.play.sound]);
        if (voice === undefined) {
          const made: Voice = {
            now, written, owners: new Set(), rounds: new Map(), steps: [], level: 0, pitch: 0, read: t,
            performer: createPerformer({ play: () => (made.now.alone === undefined ? made.now.play : slotAlone(made.now.play, made.now.alone)), ground: () => loadedFor(made)?.ground ?? wanting, period, own: () => shapedBy(made.now.own), beat: beatAt }),
          };
          voices.set(now.key, (voice = made));
          // Read before it is first touched, so that touch is heard.
          loadedOf(now.play.sound, now.own.wave);
        }
        voice.now = now;
        if (written !== voice.written) {
          voice.written = written;
          silent(voice);
          loadedOf(now.play.sound, now.own.wave);
        }
        voice.performer.resting(now.rests, t);
        heard(voice);
        dress(voice);
        while (voice.steps.length > 0 && voice.steps[0]!.at < t - TRACED) voice.steps.shift();
      }
      for (const [key, voice] of voices) {
        if (seen.has(key)) continue;
        ended(voice);
        voices.delete(key);
      }
      for (const id of kept.keys()) if (![...voices.values()].some((voice) => voice.now.play.sound === id)) kept.delete(id);
      wake();
    },
    touch(key, owners, alone) {
      const voice = voices.get(key);
      if (voice === undefined) return;
      const { owed } = voice;
      delete voice.owed;
      if (owners.size === 0 && voice.owners.size === 0) {
        if (owed === undefined) return;
        late(voice, clock(), owed);
        pump();
        return wake();
      }
      // Known before the touch lands, not at the next frame.
      const { alone: _was, ...now } = voice.now;
      voice.now = alone === undefined ? now : { ...now, alone };
      const t = clock();
      const latest = [...owners.entries()];
      const fresh = latest.find(([owner]) => !voice.owners.has(owner));
      if (fresh !== undefined && (on === undefined || loadedFor(voice) === undefined)) voice.early = { at: performance.now() / 1000, touch: fresh[1] };
      if (fresh !== undefined) hush(voice, "part", 0.03);
      if (fresh !== undefined) voice.performer.down(t, fresh[1]);
      else if (latest.length > 0) voice.performer.move(latest.at(-1)![1]);
      else voice.performer.lift(t);
      voice.owners = new Set(owners.keys());
      // Heard at once, not at the timer's next look.
      if (fresh !== undefined) pump();
      wake();
    },
    hear(key, stretch) {
      const voice = voices.get(key);
      const loaded = voice === undefined ? undefined : loadedFor(voice);
      const t = clock();
      if (voice === undefined || loaded === undefined) return;
      const { owners } = voice;
      silent(voice);
      voice.owners = owners;
      sound(voice, loaded, [voiceStep("part", { how: "Once", spot: stretch.role, part: stretch.id }, 0, t, UNBENT, UNBENT, { ...loaded.ground, parts: stretch.role === "all" ? [] : [{ ...stretch, role: stretch.role }] }, period())]);
    },
    note(key, semitones) {
      const voice = voices.get(key);
      const loaded = voice === undefined ? undefined : loadedFor(voice);
      const t = clock();
      if (voice === undefined || loaded === undefined) return;
      hush(voice, "part", 0.03);
      voice.noted = t + 2 * ONE_NOTE;
      if (on !== undefined) nodesOf(voice, on);
      heard(voice, 0.002);
      const step = voiceStep("part", { how: "Once", spot: "hit" }, 0, t, UNBENT, { ...UNBENT, pitch: (voice.now.own.note ?? ROOT) - ROOT + semitones }, loaded.ground, period());
      sound(voice, loaded, [{ ...step, lasts: Math.min(step.lasts, ONE_NOTE), fades: ONE_NOTE / 2 }]);
    },
    given(key) {
      const voice = voices.get(key);
      if (voice === undefined) return { level: 0, pitch: 0 };
      const raw = clock();
      const t = raw - (on?.outputLatency || 0);
      const ground = loadedFor(voice)?.ground ?? wanting;
      let level = 0;
      let pitch = 0;
      for (const step of voice.steps) {
        if (t < step.at || t >= step.at + Math.max(0.03, step.lasts)) continue;
        const now = Math.min(1, step.strength * (step.grain ? 1.2 : 1)) * (0.3 + 0.7 * ground.peak(placeOf(ground, step.from + (t - step.at) * step.rate)));
        if (now >= level) [level, pitch] = [now, clamp(step.semitones / 24, -1, 1)];
      }
      // It rises with the sound and falls back softly, so a short step is seen.
      const fall = Math.exp(-clamp(raw - voice.read, 0, 0.1) / 0.09);
      voice.read = raw;
      voice.level = Math.max(level, voice.level * fall);
      // While it falls back it is still as high as it was: what follows a tune does not drop as each note ends.
      if (level > 0) voice.pitch = pitch;
      if (voice.level < 0.002) voice.level = voice.pitch = 0;
      return { level: voice.level * (voice.now.own.level ?? 0) ** 0.5, pitch: voice.pitch };
    },
    reading(key) {
      const voice = voices.get(key);
      const sound = voice?.now.play.sound;
      if (voice === undefined || sound === undefined) return undefined;
      const ground = loadedFor(voice)?.ground ?? wanting;
      const t = clock() - (on?.outputLatency || 0);
      const step = voice.steps.filter((it) => t >= it.at && t < it.at + it.lasts && !it.leaving).at(-1);
      if (step === undefined) return undefined;
      const from = placeOf(ground, step.from);
      return { sound, from, at: placeOf(ground, step.from + (t - step.at) * step.rate), to: Math.max(from, placeOf(ground, step.from + step.lasts * step.rate)), step: true };
    },
    trace: (key) => ({ steps: voices.get(key)?.steps ?? [], now: clock() }),
    loaded: loadedOf,
    get active() {
      return [...voices.values()].some((voice) => voice.performer.busy || voice.level > 0 || voice.steps.length > 0);
    },
  };
}

