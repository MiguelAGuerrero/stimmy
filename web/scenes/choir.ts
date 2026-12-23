// Choir: six shapes, each with a voice of its own (docs/voices-plan.md). One
// sound, a plain tone, and six behaviours: what a shape does with a tap, a hold
// and a drag is the only thing that tells it from its neighbour, and its note,
// six of one pentatonic scale, so any of them sound well together. Each shape
// moves by what it is sounding, never by the touch itself: what is seen is
// what is heard.
//
//   flower    a pluck                 star      a tap, then a sparkle while held
//   blob      a bounce as it is let go   squircle  a tremble while held
//   drop      winds up while held, and strikes when let go
//   heart     an echo
//
// On any of them, a drag across goes up and down the scale.

import type { ComponentUse, EntityDefinition, RackDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { FORMS } from "../../src/library/index.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, played } from "./build.ts";

interface Singer {
  readonly form: string;
  readonly at: readonly [number, number];
  readonly size: number;
  readonly hue: number;
  readonly sings: string;
  /** A MIDI note: 57 is A3. */
  readonly note: number;
  readonly wave: number;
  /** Degrees. */
  readonly turn?: number;
}
const SINGERS: Readonly<Record<string, Singer>> = {
  flower: { form: "flower", at: [-122, -84], size: 47, hue: 350, sings: "Pluck", note: 57, wave: 1 },
  star: { form: "star", at: [2, -92], size: 58, hue: 85, sings: "Sparkle", note: 72, wave: 0 },
  blob: { form: "blob", at: [124, -80], size: 48, hue: 155, sings: "Bounce", note: 60, wave: 1, turn: 180 },
  squircle: { form: "squircle", at: [-120, 78], size: 44, hue: 225, sings: "Tremble", note: 64, wave: 1 },
  drop: { form: "drop", at: [0, 84], size: 56, hue: 265, sings: "Wind up", note: 55, wave: 3 },
  heart: { form: "circle", at: [122, 80], size: 43, hue: 25, sings: "Echo", note: 67, wave: 0 },
};

const components: Record<string, ComponentUse> = {};
const racks: Record<string, RackDefinition> = {};
Object.entries(SINGERS).forEach(([name, { form, at: [x, y], size, hue, sings, note, wave, turn = 0 }], i) => {
  const { points, pinch, round } = FORMS[form]!;
  components[name] = { kind: "form", properties: { x: { rest: x }, y: { rest: y }, radius: { rest: size }, angle: { rest: turn }, points: { rest: points }, pinch: { rest: pinch }, round: { rest: round }, ...colour("fill", 0.78, 0.13, hue) } };
  components[`${name} glow`] = { kind: "glow", parent: name, properties: { radius: { rest: size * 0.2 }, spread: { rest: size * 0.75 }, strength: { rest: 0.12 }, ...colour("fill", 0.8, 0.14, hue) } };
  components[`${name} voice`] = played(BEHAVIOURS[sings]!, name, { level: 0.75, note, wave, bright: wave === 3 ? 2600 : 9000 });
  // What it sounds is what it does: as loud, larger and brighter; as high, it leans.
  racks[`${name} sings`] = { behaviour: "follows", on: name, in: { value: `level of voice ${name} voice` }, moves: [{ to: `${name}.scale`, scale: 0.28 }, { to: `${name} glow.strength`, scale: 0.8 }, { to: `${name}.fill.l`, scale: 0.1 }] };
  racks[`${name} leans`] = { behaviour: "follows", on: name, in: { value: `pitch of voice ${name} voice` }, moves: [{ to: `${name}.angle`, scale: 40 }] };
  // At rest they float, no two together.
  racks[`${name} floats`] = { behaviour: "breathes", on: name, knobs: { period: 5 + i * 0.7 }, moves: [{ to: `${name}.y`, scale: i % 2 === 0 ? 9 : -9 }] };
});

// Each one's light is behind it.
const order = Object.keys(SINGERS).flatMap((name) => [`${name} glow`, name]);

const SINGING = { components, order, properties: {}, nodes: {}, links: [], racks, exposes: { properties: [], events: {} } } as const satisfies EntityDefinition;

export const CHOIR = {
  inputs: DEFAULT_INPUTS,
  entities: { choir: { definition: SINGING, racks: Object.keys(racks), position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
