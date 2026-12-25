// A sound bent while it plays (docs/heard-plan.md): its pitch, by its speed, as
// tape; how bright it is; and how rough. A scene says how far, in a component
// of the kind `bend` whose properties move like any other's, so what moves the
// picture may bend the sound with it.
//
//   bendOf(scene, heard)     how far the scene bends them now: STRAIGHT where nothing does
//   createTravel(...)        how far into a sound a voice is whose speed changes
//   createBench(ctx, out)    what every one of them goes through, for brightness and roughness
//   heardBent(heard, bend)   what a sound is like, bent: what the ear says of it as recorded, moved
//
// At rest the sound is as it was, with nothing in its way.

import { componentKind, exposedInto, type Scene } from "../../src/scene/index.ts";
import type { Heard } from "../sources/ear.ts";

export interface Bend {
  /** Semitones, up or down. */
  readonly pitch: number;
  /** -1 (dark) to 1 (bright). */
  readonly bright: number;
  /** -1 (smoother than it was) to 1 (harsh). */
  readonly rough: number;
}
export const STRAIGHT: Bend = { pitch: 0, bright: 0, rough: 0 };
export const rateOf = (pitch: number) => 2 ** (pitch / 12);

/** How long a change takes to be heard, in seconds: a few frames, so it slides rather than steps. */
export const GLIDE = 0.04;

/** Where a scene's sounds are bent, and how far: every `bend` in it that `heard` says yes to, added up. */
export function bendOf(scene: Scene, heard: (entity: string, component?: string) => boolean): Bend {
  let sum: Bend = STRAIGHT;
  for (const [name, { definition }] of Object.entries(scene.entities)) {
    for (const component of bendsIn(definition.components, scene)) {
      if (!heard(name, component)) continue;
      const values = exposedInto(scene, name, {});
      const more = (key: keyof Bend) => sum[key] + (values[`${component}.${key}`] ?? 0);
      sum = { pitch: Math.min(24, Math.max(-24, more("pitch"))), bright: within(more("bright")), rough: within(more("rough")) };
    }
  }
  return sum;
}
const within = (v: number) => Math.min(1, Math.max(-1, v));
type Components = Scene["entities"][string]["definition"]["components"];
const found = new WeakMap<object, readonly string[]>();
const bendsIn = (components: Components, scene: Scene): readonly string[] => {
  if (components === undefined) return [];
  let names = found.get(components);
  if (names === undefined) found.set(components, (names = Object.entries(components).filter(([, use]) => componentKind(use, scene.registry).bends === true).map(([name]) => name)));
  return names;
};

/** How far a voice has gone, in the sound's seconds, at a time on the audio's clock: `gone` at `at`, going at `rate`, which `turn` slides to another. */
export interface Travel {
  gone(now: number): number;
  /** From `now`, slide to `rate` over `over` seconds; gives the rate it slides from. */
  turn(rate: number, now: number, over: number): number;
  /** The rate it goes to. */
  readonly rate: number;
}
export function createTravel(gone: number, at: number, rate: number): Travel {
  let [from, over] = [rate, 0];
  /** The rate `t` seconds after the last turn. */
  const rateAfter = (t: number) => (t >= over ? rate : from + ((rate - from) * t) / over);
  const goneAfter = (t: number) => {
    const sliding = Math.min(Math.max(t, 0), over);
    return gone + (sliding * (from + rateAfter(sliding))) / 2 + (t - sliding) * rate;
  };
  return {
    gone: (now) => goneAfter(now - at),
    turn(to, now, seconds) {
      [gone, from] = [goneAfter(now - at), rateAfter(now - at)];
      [at, over, rate] = [now, seconds, to];
      return from;
    },
    get rate() {
      return rate;
    },
  };
}

/** The highest a filter is set, in hertz: past what is heard. */
const OPEN = 20000;
/** Octaves the top comes down by, as dark and as smooth as it goes. */
const DARKER = 5.5;
const SMOOTHER = 3;
/** How much is added to the top, in decibels, and above what, in hertz: as bright as it goes. */
const BRIGHTER = 11;
const TOP = 1800;
/** How much of all of it, for that top to have room. */
const ROOM = 0.35;
/** How hard it is driven, as rough as it goes, and how fast it then beats: near fifty a second is what an ear calls rough. */
const DRIVE = 14;
const BEATS = 47;

/** What it is driven through: squarer, and as loud as it was near its loudest. */
const curveOf = (): Float32Array<ArrayBuffer> => Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * DRIVE) * 0.42);

export interface Bench {
  /** Where the sounds go in. */
  readonly input: AudioNode;
  set(bend: Bend): void;
}
/** Every sound on its way to `out`: straight there until it is first bent. */
export function createBench(ctx: BaseAudioContext, out: AudioNode): Bench {
  const input = ctx.createGain();
  const straight = ctx.createGain();
  input.connect(straight).connect(out);
  let bent: { readonly set: (bend: Bend) => void } | undefined;
  const slide = (param: AudioParam, to: number) => param.setTargetAtTime(to, ctx.currentTime, GLIDE / 2);
  const make = () => {
    const dark = ctx.createBiquadFilter();
    dark.type = "lowpass";
    dark.frequency.value = Math.min(OPEN, ctx.sampleRate / 2);
    const top = ctx.createBiquadFilter();
    top.type = "highshelf";
    top.frequency.value = TOP;
    const clean = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.curve = curveOf();
    // As one pole of a wave is louder than the other, driving it leaves a steady push: taken off.
    const level = ctx.createBiquadFilter();
    level.type = "highpass";
    level.frequency.value = 25;
    const driven = ctx.createGain();
    driven.gain.value = 0;
    const beaten = ctx.createGain();
    const beat = ctx.createOscillator();
    beat.frequency.value = BEATS;
    const depth = ctx.createGain();
    depth.gain.value = 0;
    beat.connect(depth).connect(beaten.gain);
    beat.start();
    const through = ctx.createGain();
    through.gain.value = 0;
    // Driven first and filtered after, so that dark and rough is a growl and not a hiss.
    input.connect(clean).connect(dark);
    input.connect(shaper).connect(level).connect(driven).connect(dark);
    dark.connect(top).connect(beaten).connect(through).connect(out);
    return {
      set(bend: Bend) {
        const [rough, smooth] = [Math.max(0, bend.rough), Math.max(0, -bend.rough)];
        const on = bend.bright !== 0 || bend.rough !== 0;
        slide(straight.gain, on ? 0 : 1);
        slide(through.gain, on ? 1 : 0);
        slide(dark.frequency, Math.min(ctx.sampleRate / 2, OPEN * 2 ** (-DARKER * Math.max(0, -bend.bright) - SMOOTHER * smooth)));
        slide(top.gain, BRIGHTER * Math.max(0, bend.bright));
        slide(clean.gain, 1 - rough);
        slide(driven.gain, rough);
        slide(depth.gain, 0.45 * rough);
        slide(beaten.gain, (1 - 0.3 * rough) * (1 - ROOM * Math.max(0, bend.bright)));
      },
    };
  };
  return {
    input,
    set(bend) {
      if (bent === undefined && bend.bright === 0 && bend.rough === 0) return;
      (bent ??= make()).set(bend);
    },
  };
}

/** What a sound is like, bent, as near as can be told without listening: pitch as an ear spaces it (`high` is 0 to 1 over a hundred times in hertz), how much its top is worth as measured on a saw, a chord and noise, and its roughness as an ear has it, which the spectrum alone does not show. */
export function heardBent(heard: Heard, bend: Bend): Heard {
  if (heard.loud === 0) return heard;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const pitch = (bend.pitch / 12) * (Math.log(2) / Math.log(100));
  const rough = Math.max(0, bend.rough);
  return { ...heard, high: clamp(heard.high + pitch + 0.15 * bend.bright), rough: clamp(heard.rough + 0.4 * rough * (1 - heard.rough) + 0.2 * Math.min(0, bend.rough)) };
}
