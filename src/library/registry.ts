// The library's names: what an entity definition can write as `{ preset: ... }`,
// `{ phase: ... }` or `{ rack: ... }`, with the settings each accepts.
// Each entry passes its settings on to the function of the same name; the
// settings are named after that function's parameters.
//
// Settings are plain data, so they are only as well typed as JSON: a wrong
// kind of value is caught when the patch compiles, not here. An unknown name
// or setting is refused by the scene module.

import { SENSES } from "./senses.ts";
import type { Curve, Envelope, Ref, Shape } from "../core/index.ts";
import { buildPhase, type Drives, type PhaseUse, type Registry } from "../scene/index.ts";
import { breathing } from "./racks/index.ts";
import { ACCUMULATES, BEAT_CURVE, BREATHES, CHARGES, DRIFTS, DRIVES, DRAWS, EASES, FLIES_OFF, FOLLOWS, FOLLOWS_FINGER, GOES_TO_TOUCH, HOLD_MEMORY, LEADS, LOOKS_AT_FINGER, PULSE, RAMP, SPINS, STATE, SWELL, SWING, TAP_MEMORY, TINT, TREMBLE } from "./expressions/index.ts";
import { COMPONENTS, PLACE, SENDS } from "./components.ts";
import { EFFECTS, FILTER_ENTRIES, FILTERS } from "./effects.ts";
import { ENTRIES } from "./entries.ts";
import { layOut } from "./flex.ts";
import { adsr, countWithin, cycle, gate, hold, limitRate, oscillator, ramp, steadyBeat, transition, wobble } from "./presets/index.ts";

type Edges = { readonly on: Ref; readonly off: Ref };

const ref = (value: unknown) => value as Ref;
const number = (value: unknown) => value as number;
const optional = <T>(value: unknown) => value as T | undefined;

export const LIBRARY: Registry = {
  layOut,
  presets: {
    // Generators.
    oscillator: {
      kind: "generator",
      label: "repeats",
      settings: ["low", "high", "period", "shape"],
      build: (id, s) => oscillator(id, { low: ref(s.low), high: ref(s.high), period: number(s.period), shape: optional<Shape>(s.shape) }),
    },
    cycle: { kind: "generator", label: "on and off", settings: ["on", "off"], build: (id, s) => cycle(id, { on: ref(s.on), off: ref(s.off) }) },
    // Detectors.
    gate: { kind: "detector", label: "crosses a line", settings: ["input", "threshold"], build: (id, s) => gate(id, ref(s.input), optional<number>(s.threshold)) },
    countWithin: {
      kind: "detector",
      label: "quick taps add up",
      settings: ["from", "size", "seconds"],
      build: (id, s) => countWithin(id, s.from as string, number(s.size), number(s.seconds)),
    },
    steadyBeat: {
      kind: "detector",
      label: "evenly spaced",
      settings: ["from", "tolerance", "fastest", "slowest"],
      build: (id, s) =>
        steadyBeat(id, s.from as string, {
          tolerance: optional<number>(s.tolerance),
          fastest: optional<number>(s.fastest),
          slowest: optional<number>(s.slowest),
        }),
    },
    // Responses.
    transition: {
      kind: "response",
      label: "eases",
      settings: ["input", "duration", "curve"],
      build: (id, s) => transition(id, ref(s.input), number(s.duration), s.curve as Curve),
    },
    limitRate: {
      kind: "response",
      label: "smooths",
      settings: ["x", "rate", "initial"],
      build: (id, s) => limitRate(id, ref(s.x), number(s.rate), optional<number>(s.initial)),
    },
    adsr: {
      kind: "response",
      label: "rises and falls",
      // The envelope's own fields, plus `sustainPhase`: a phase that replaces
      // the plain hold at the sustain level, such as a wobble.
      settings: ["trigger", "threshold", "attack", "decay", "sustain", "release", "sustainPhase"],
      build: (id, s, registry) => {
        const { trigger, sustainPhase, ...envelope } = s;
        const sustain = sustainPhase === undefined ? undefined : buildPhase(sustainPhase as PhaseUse, registry);
        return adsr(id, trigger as Ref | Edges, envelope as unknown as Envelope, { sustain });
      },
    },
  },
  phases: {
    hold: { label: "holds", settings: ["value"], build: (s) => hold(ref(s.value)) },
    ramp: {
      label: "moves",
      settings: ["to", "duration", "curve", "from"],
      build: (s) => ramp(ref(s.to), { duration: number(s.duration), curve: s.curve as Curve }, s.from === undefined ? undefined : ref(s.from)),
    },
    wobble: {
      label: "wobbles",
      settings: ["value", "depth", "period", "shape"],
      build: (s) => wobble(ref(s.value), ref(s.depth), ref(s.period), optional<Shape>(s.shape)),
    },
  },
  racks: {
    breathing: {
      kind: "generator",
      label: "breathing",
      settings: ["id", "period", "drives"],
      build: (s) => breathing(s.id as string, { period: optional<number>(s.period), drives: s.drives as Drives }),
    },
  },
  // In the order an editor offers them.
  expressions: { spins: SPINS, breathes: BREATHES, tremble: TREMBLE, pulse: PULSE, swell: SWELL, followsFinger: FOLLOWS_FINGER, looksAtFinger: LOOKS_AT_FINGER, goesToTouch: GOES_TO_TOUCH, fliesOff: FLIES_OFF, drifts: DRIFTS, charges: CHARGES, leads: LEADS, drives: DRIVES, swing: SWING, tint: TINT, accumulates: ACCUMULATES, eases: EASES, ramp: RAMP, follows: FOLLOWS, beatCurve: BEAT_CURVE, draws: DRAWS, ...TAP_MEMORY, ...HOLD_MEMORY, state: STATE },
  components: { ...COMPONENTS, ...FILTERS },
  effects: EFFECTS,
  entries: { ...ENTRIES, ...FILTER_ENTRIES },
  place: PLACE,
  sends: SENDS,
  senses: SENSES,
};
