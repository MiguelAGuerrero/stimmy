// Playing a scene's voices: every `voice` component (src/library/components.ts)
// of every entity, as a sound that plays while its entity is in the scene,
// shaped each frame by its properties as the drawing shapes a disc by its
// radius (docs/sound-component-plan.md). What moves the entity moves its
// sound: a shrink that lowers the pitch, a mood that brightens it, are links
// and racks like any other, so the sound and the picture are two renderings
// of one state.
//
// A voice is an oscillator (or looped noise) through a low-pass filter and a
// gain, its pitch wobbled by a slow oscillator. Each frame every value glides
// to its target over a few milliseconds, so a property that steps does not
// click. An entity hidden in the editor, or gone, falls silent. The sound is
// held with the transport's pause, as every sound is: the player suspends the
// audio (web/audio/player.ts). As much of it as its `space` and `echo` say
// sounds in the scene's room and is repeated (web/audio/space.ts).
//
// `heard` is pure: what a voice's properties mean in hertz and gain. The rest
// needs Web Audio.

import { componentKind, exposedInto, type EntityDefinition, type Scene, type SceneEvent } from "../../src/scene/index.ts";
import { hertz, WAVES, type Wave } from "./synth.ts";
import { masterOf } from "./master.ts";
import { sendsFrom, sendsOf, spaceOf, type Sends } from "./space.ts";

/** What a voice sounds like, in Web Audio's terms. */
export interface Heard {
  readonly frequency: number;
  /** 0 to MAX_GAIN. */
  readonly gain: number;
  readonly cutoff: number;
  readonly q: number;
  readonly wave: Wave;
  /** The wobble's depth, in cents. */
  readonly wobble: number;
  readonly rate: number;
  /** A struck note's peak gain, 0 to MAX_STRIKE, and the seconds it takes to fade. */
  readonly strike: number;
  readonly ring: number;
}

/** The loudest one voice is: several together stay well under full scale. */
export const MAX_GAIN = 0.3;
/** The loudest one struck note is, at full strength. */
export const MAX_STRIKE = 0.3;
/** At most this many voices sound at once; any more in a scene stay silent. */
export const MAX_VOICES = 8;
/** At most this many struck notes ring at once, and this many of one voice: the oldest makes room (docs/architecture-audit.md, finding 11). */
export const MAX_PLUCKS = 16;
export const MAX_PLUCKS_EACH = 4;
/** Two strikes of one voice closer than this are one: a ripple through copies strikes each once, not a voice twice in a step. */
export const PLUCK_APART = 0.008;
/** Seconds a stolen pluck takes to fade, so it does not click. */
const STEAL_FADE = 0.012;
/** Milliseconds a strike waits for sound to be allowed, at most: later than that, it is not what was played. */
const EARLY = 1000;

/** Seconds a value takes to glide most of the way to a new one. */
export const GLIDE = 0.03;

const clamp = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min);

/** What a voice's own properties (level, note, bright, edge, wobble, rate, wave) sound like. */
export function heard(own: Readonly<Record<string, number>>): Heard {
  return {
    frequency: hertz(clamp(own.note ?? 57, 0, 127)),
    gain: clamp(own.level ?? 0, 0, 1) ** 2 * MAX_GAIN,
    cutoff: clamp(own.bright ?? 1200, 20, 20000),
    q: clamp(own.edge ?? 1, 0.0001, 30),
    wave: WAVES[Math.round(clamp(own.wave ?? 1, 0, WAVES.length - 1))]!,
    wobble: clamp(own.wobble ?? 0, 0, 12) * 100,
    rate: clamp(own.rate ?? 5, 0.01, 50),
    strike: clamp(own.strike ?? 0.8, 0, 1) ** 2 * MAX_STRIKE,
    ring: clamp(own.ring ?? 0.6, 0.02, 10),
  };
}

/** The voice components of a definition that sound by themselves, by name: one played by touch is web/audio/played.ts's. */
export function voicesOf(definition: EntityDefinition, scene: Scene): string[] {
  return Object.entries(definition.components ?? {}).filter(([, use]) => componentKind(use, scene.registry).heard === true && use.plays === undefined).map(([name]) => name);
}

export interface SceneVoices {
  /** Bring every voice up to date with the scene. An entity `shown` says no to is silent. */
  sync(scene: Scene, shown?: (entity: string) => boolean): void;
  /** How many voices sounded at the last sync. */
  readonly count: number;
  /** Whether the scene has voices the browser will not yet let sound: it waits for a first touch. */
  readonly waiting: boolean;
  /**
   * An event happened: pluck every voice of its entity that it strikes, at
   * the voice's pitch and brightness now, as loud as the event's `strength`
   * if it carries one. Not if the entity is not `heard`.
   */
  strike(scene: Scene, event: SceneEvent, heard?: (entity: string) => boolean): void;
  /** Fall silent, and strike nothing, until told otherwise; `at once` for a touch that is to be heard. */
  hush(hushed: boolean, atOnce?: boolean): void;
}

interface Playing {
  readonly osc: OscillatorNode;
  readonly noise: AudioBufferSourceNode;
  readonly tone: GainNode;
  readonly hiss: GainNode;
  readonly filter: BiquadFilterNode;
  readonly out: GainNode;
  readonly lfo: OscillatorNode;
  readonly depth: GainNode;
  readonly sends: Sends;
  wave: Wave;
  frame: number;
}

/**
 * Voices played on the audio `current` gives, once a gesture has made it: a
 * browser lets audio start only in a touch, a click or a key, so until then
 * the scene's voices wait (`waiting`), and the page unlocks the audio on the
 * next touch. If the player makes the audio anew (web/audio/player.ts,
 * renew), the voices follow it.
 */
export function createVoices(current: () => AudioContext | undefined): SceneVoices {
  let ctx: AudioContext | undefined;
  let master: GainNode | undefined;
  let noiseBuffer: AudioBuffer | undefined;
  const playing = new Map<string, Playing>();
  const definitions = new WeakMap<EntityDefinition, string[]>();
  /** Each entity's values, kept and written over each frame. */
  const kept = new Map<string, Record<string, number>>();
  const own: Record<string, number> = {};
  let frame = 0;
  let count = 0;
  /** Whether the last sync found voices to play, sounding or not. */
  let wanted = false;
  let hushed = false;

  const make = (c: AudioContext): Playing => {
    const osc = c.createOscillator();
    const noise = c.createBufferSource();
    noise.buffer = noiseBuffer!;
    noise.loop = true;
    const tone = c.createGain();
    const hiss = c.createGain();
    hiss.gain.value = 0;
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    const out = c.createGain();
    out.gain.value = 0;
    const lfo = c.createOscillator();
    const depth = c.createGain();
    depth.gain.value = 0;
    lfo.connect(depth).connect(osc.detune);
    osc.connect(tone).connect(filter);
    noise.connect(hiss).connect(filter);
    filter.connect(out).connect(master!);
    osc.start();
    noise.start();
    lfo.start();
    return { osc, noise, tone, hiss, filter, out, lfo, depth, sends: sendsFrom(out), wave: "sine", frame };
  };
  const end = (voice: Playing) => {
    if (ctx === undefined || ctx.state === "closed") return;
    const now = ctx.currentTime;
    voice.out.gain.setTargetAtTime(0, now, GLIDE);
    for (const node of [voice.osc, voice.noise, voice.lfo]) node.stop(now + GLIDE * 8);
    voice.osc.onended = () => {
      voice.out.disconnect();
      voice.sends.disconnect();
    };
  };
  const shape = (voice: Playing, h: Heard, now: number, own: Readonly<Record<string, number>>) => {
    voice.sends.set(own, GLIDE);
    voice.osc.frequency.setTargetAtTime(h.frequency, now, GLIDE);
    voice.filter.frequency.setTargetAtTime(h.cutoff, now, GLIDE);
    voice.filter.Q.setTargetAtTime(h.q, now, GLIDE);
    // What it sends to the room goes from here, not from the master.
    voice.out.gain.setTargetAtTime(hushed ? 0 : h.gain, now, GLIDE);
    voice.depth.gain.setTargetAtTime(h.wobble, now, GLIDE);
    voice.lfo.frequency.setTargetAtTime(h.rate, now, GLIDE);
    if (h.wave !== voice.wave) {
      voice.wave = h.wave;
      const noisy = h.wave === "noise";
      if (!noisy) voice.osc.type = h.wave;
      voice.tone.gain.setTargetAtTime(noisy ? 0 : 1, now, GLIDE);
      voice.hiss.gain.setTargetAtTime(noisy ? 1 : 0, now, GLIDE);
    }
  };

  /** The plucks ringing, oldest first: which voice (entity and component), when each started, and how to stop it. */
  const ringing: { key: string; at: number; ends: number; env: GainNode; source: AudioScheduledSourceNode }[] = [];
  const steal = (k: number, now: number) => {
    const [old] = ringing.splice(k, 1);
    old!.env.gain.cancelScheduledValues(now);
    old!.env.gain.setTargetAtTime(0, now, STEAL_FADE / 3);
    try {
      old!.source.stop(now + STEAL_FADE);
    } catch {
      // Already stopped.
    }
  };
  /** Pluck one note: the voice's wave through its own filter, from a quick attack to silence over its ring. At most MAX_PLUCKS_EACH of `key` and MAX_PLUCKS in all, the oldest stolen. */
  const pluck = (key: string, h: Heard, strength: number, own: Readonly<Record<string, number>>) => {
    const c = ctx!;
    const at = c.currentTime;
    for (let k = ringing.length - 1; k >= 0; k--) if (ringing[k]!.ends <= at) ringing.splice(k, 1);
    let mine = 0;
    let together = 0;
    for (const one of ringing) {
      if (at - one.at < PLUCK_APART) together++;
      if (one.key !== key) continue;
      if (at - one.at < PLUCK_APART) return;
      mine++;
    }
    // As many as can ring already started together (a ripple through many copies): the rest are not made at all.
    if (together >= MAX_PLUCKS) return;
    if (mine >= MAX_PLUCKS_EACH) steal(ringing.findIndex((one) => one.key === key), at);
    if (ringing.length >= MAX_PLUCKS) steal(0, at);
    const source: AudioScheduledSourceNode = h.wave === "noise" ? c.createBufferSource() : c.createOscillator();
    // By its wave, not by its class: a session's audio is another page's, with classes of its own.
    if (h.wave !== "noise") {
      (source as OscillatorNode).type = h.wave;
      (source as OscillatorNode).frequency.value = h.frequency;
    } else (source as AudioBufferSourceNode).buffer = noiseBuffer!;
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = h.cutoff;
    filter.Q.value = h.q;
    const env = c.createGain();
    const peak = h.strike * clamp(strength, 0, 1);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(peak, at + 0.005);
    // To a thousandth over `ring`: a time constant a sixth of it.
    env.gain.setTargetAtTime(0, at + 0.005, h.ring / 6.9);
    source.connect(filter).connect(env).connect(master!);
    // A struck note is in the room as it is struck: it does not move while it rings.
    const sends = sendsOf(own);
    const far: GainNode[] = [];
    for (const which of ["room", "echo"] as const) {
      if (sends[which] === 0) continue;
      const send = c.createGain();
      send.gain.value = sends[which];
      env.connect(send).connect(spaceOf(c)[which]);
      far.push(send);
    }
    source.start(at);
    const ends = at + 0.005 + h.ring * 1.2;
    source.stop(ends);
    source.onended = () => {
      env.disconnect();
      for (const send of far) send.disconnect();
    };
    ringing.push({ key, at, ends, env, source });
  };
  /** The last strikes made before sound was allowed, by entity and event, and when, on the page's clock. */
  const early = new Map<string, { readonly at: number; readonly event: SceneEvent }>();
  const strikes = new WeakMap<EntityDefinition, Map<string, string[]>>();
  /** For each event name, the voices of `definition` it strikes. */
  const struckBy = (definition: EntityDefinition, scene: Scene): Map<string, string[]> => {
    let map = strikes.get(definition);
    if (map === undefined) {
      map = new Map();
      for (const name of voicesOf(definition, scene)) {
        for (const event of definition.components![name]!.strikes ?? []) map.set(event, [...(map.get(event) ?? []), name]);
      }
      strikes.set(definition, map);
    }
    return map;
  };

  const voices: SceneVoices = {
    hush(now, atOnce = false) {
      if (now === hushed) return;
      hushed = now;
      if (ctx === undefined || ctx.state === "closed") return;
      master!.gain.cancelScheduledValues(ctx.currentTime);
      master!.gain.setTargetAtTime(now ? 0 : 1, ctx.currentTime, atOnce ? 0.005 : 0.15);
    },
    strike(scene, event, heardBy = () => true) {
      if (hushed || event.instance !== undefined || !heardBy(event.entity)) return;
      if (ctx === undefined || ctx.state !== "running" || master === undefined) {
        early.set(`${event.entity}\u0000${event.name}`, { at: performance.now(), event });
        return;
      }
      const live = scene.entities[event.entity];
      if (live === undefined) return;
      const struck = struckBy(live.definition, scene).get(event.name);
      if (struck === undefined) return;
      let values = kept.get(event.entity);
      if (values === undefined) kept.set(event.entity, (values = {}));
      exposedInto(scene, event.entity, values);
      const strength = event.values.strength ?? 1;
      for (const component of struck) {
        const prefix = `${component}.`;
        const its: Record<string, number> = {};
        for (const full in values) if (full.startsWith(prefix)) its[full.slice(prefix.length)] = values[full]!;
        pluck(`${event.entity}\u0000${component}`, heard(its), strength, its);
      }
    },
    get count() {
      return count;
    },
    get waiting() {
      return wanted && (ctx === undefined || ctx.state !== "running");
    },
    sync(scene, shown = () => true) {
      frame++;
      count = 0;
      wanted = false;
      const now = current();
      if (now !== ctx) {
        // Made, or made anew: start again on it; the old voices went with the old audio.
        playing.clear();
        ringing.length = 0;
        ctx = now;
        if (ctx !== undefined) {
          master = ctx.createGain();
          if (hushed) master.gain.value = 0;
          master.connect(masterOf(ctx));
          noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
          // Fixed noise, not random: the same hiss every time (a simple LCG).
          const samples = noiseBuffer.getChannelData(0);
          let seed = 22222;
          for (let i = 0; i < samples.length; i++) {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            samples[i] = seed / 1073741824 - 1;
          }
        }
      }
      // A phone lets a page sound only as the finger lifts: the tap that let it is heard then.
      if (early.size > 0 && ctx?.state === "running") {
        const missed = [...early.values()];
        early.clear();
        for (const { at, event } of missed) if (performance.now() - at <= EARLY) voices.strike(scene, event, shown);
      }
      for (const name in scene.entities) {
        const live = scene.entities[name]!;
        let names = definitions.get(live.definition);
        if (names === undefined) definitions.set(live.definition, (names = voicesOf(live.definition, scene)));
        if (names.length === 0 || !shown(name)) continue;
        wanted = true;
        if (ctx === undefined || ctx.state === "closed") continue;
        let values = kept.get(name);
        if (values === undefined) kept.set(name, (values = {}));
        exposedInto(scene, name, values);
        const at = ctx.currentTime;
        for (const component of names) {
          if (count >= MAX_VOICES) break;
          const key = `${name}\u0000${component}`;
          let voice = playing.get(key);
          if (voice === undefined) playing.set(key, (voice = make(ctx)));
          voice.frame = frame;
          const prefix = `${component}.`;
          for (const property in own) delete own[property];
          for (const full in values) if (full.startsWith(prefix)) own[full.slice(prefix.length)] = values[full]!;
          shape(voice, heard(own), at, own);
          count++;
        }
      }
      // Whatever was not heard this frame (gone, hidden, over the limit) fades out.
      for (const [key, voice] of playing) {
        if (voice.frame === frame) continue;
        end(voice);
        playing.delete(key);
      }
    },
  };
  return voices;
}
