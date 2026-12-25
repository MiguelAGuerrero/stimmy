// Inputs and signals (docs/signals-plan.md).
//
// An input is defined once, with the scene: its shape, which says what values
// it takes, and optionally its shaping, which every listener gets alike. A
// signal is an input given a value, with or without a selector:
//
//   no selector   broadcast: every entity that listens to the input hears it
//   `to`          aimed: only the entities named, if they listen. A touch's
//                 selector is worked out for it, from what the finger is on
//
// So aiming and broadcasting are one rule: deliver to the entities that listen
// to the input and that the selector picks, where no selector picks everyone.
// Where several signals give one input to one entity, they merge by its shape.
//
// Nothing here names an input: which inputs exist is data. An entity may
// listen to an input the scene does not define; it is private, merged as a
// level, and unshaped.

import type { Patch } from "../core/index.ts";
import type { BarInput } from "./bars.ts";
import type { BeatInput } from "./beat.ts";
import type { PresetUse } from "./entity.ts";

/**
 * What values an input takes, and when:
 *
 *   moment     its strength (0 to 1) for one step, else 0: a drum hit
 *   span       its strength (0 to 1) while on, else 0. Its end is the release
 *   level      0 to 1, moving: a controller
 *   direction  -1 to 1, springing back to 0 when let go: pitch bend
 */
export type Shape = "moment" | "span" | "level" | "direction";

export const SHAPES: readonly Shape[] = ["moment", "span", "level", "direction"];

/** An input, defined once for the scene. */
export interface InputDefinition {
  readonly shape: Shape;
  /** What a person calls it ("beat"), if not its name. */
  readonly label?: string;
  /** What it is for, in a few words. */
  readonly meaning?: string;
  /**
   * How every listener gets it: a response preset from the registry, whose
   * input is the raw signal, named `SIGNAL` in its settings
   * (`{ preset: "adsr", trigger: "signal", attack: ..., release: ... }`).
   * None: the raw value. A moment is on for one step, so its envelope is
   * started by the signal and not stopped by it:
   * `trigger: { on: "signal", off: 0 }`, with `sustain: 0`.
   */
  readonly shaping?: PresetUse;
  /** Heard by every entity that listens, whichever one a signal is aimed at: a touch on one thing is a touch on the scene. */
  readonly anywhere?: boolean;
  /** Given by the scene itself: what it tells of its beat (beat.ts). */
  readonly beat?: BeatInput;
  /** Given by the scene itself too: what it tells of the bar that was played (bars.ts). */
  readonly bar?: BarInput;
}

export type InputDefinitions = Readonly<Record<string, InputDefinition>>;

/** The name a shaping's settings give the raw signal. */
export const SIGNAL = "signal";

/** What a sound was like as something in it landed: which sound, and how loud, high and rough, 0 to 1. The sound itself stays where it is played. */
export interface SoundHeard {
  readonly of: string;
  readonly loud: number;
  readonly high: number;
  readonly rough: number;
}

/** An input given a value this step, broadcast or aimed. */
export interface Signal {
  readonly input: string;
  readonly value: number;
  /** The entities it is for; none: every entity that listens to the input. */
  readonly to?: readonly string[];
  /** Whose it is (a finger, a key), so that two at once travel apart through a group's copies (src/scene/reach.ts). */
  readonly by?: string;
  /** Where it landed, from the middle of the entity it is aimed at. */
  readonly place?: { readonly x: number; readonly y: number };
  /** The sound it lands in, where it is a sound's. What nobody asks of it, nobody hears. */
  readonly sound?: SoundHeard;
  /** The entities it is not merged for, though their copies hear it: another's of the same input is the one they hear, or none this step (web/landings.ts). */
  readonly aside?: readonly string[];
}

/** Values by entity and input, as signals aimed at each entity: what a touch, a key or a slider gives. */
export function aimed(byEntity: Readonly<Record<string, Readonly<Record<string, number>>>>): Signal[] {
  const signals: Signal[] = [];
  for (const [name, inputs] of Object.entries(byEntity)) {
    for (const [input, value] of Object.entries(inputs)) signals.push({ input, value, to: [name] });
  }
  return signals;
}

/** The range a shape's values keep to. */
export function rangeOfShape(shape: Shape): { readonly min: number; readonly max: number } {
  return shape === "direction" ? { min: -1, max: 1 } : { min: 0, max: 1 };
}

/** Two values of one input, merged by its shape: the larger, or for a direction the larger lean. */
export function mergeBy(shape: Shape | undefined, a: number | undefined, b: number): number {
  if (a === undefined) return b;
  if (shape === "direction") return Math.abs(b) > Math.abs(a) ? b : a;
  return Math.max(a, b);
}

/** Whether `signal` is for the entity `name`: it is aimed at it, at none, or is of an input heard anywhere. */
export function reaches(signal: Signal, name: string, inputs: InputDefinitions = {}): boolean {
  return signal.to === undefined || signal.to.includes(name) || heardAnywhere(signal.input, inputs);
}
/** Whether every entity that listens hears `input`, whichever one it is aimed at. */
export const heardAnywhere = (input: string, inputs: InputDefinitions): boolean => Object.hasOwn(inputs, input) && inputs[input]!.anywhere === true;

/** The shaping of an input as a patch of its own: the raw signal in, `value` out. */
export function shapingPatch(
  definition: InputDefinition,
  build: (definitions: Readonly<Record<string, PresetUse>>) => Patch["nodes"],
): Patch | undefined {
  if (definition.shaping === undefined) return undefined;
  const range = rangeOfShape(definition.shape);
  return {
    properties: { value: { rest: definition.shape === "direction" ? 0 : range.min, range } },
    nodes: build({ shaped: definition.shaping }),
    links: [{ from: "shaped", to: "value", scale: 1 }],
  };
}
