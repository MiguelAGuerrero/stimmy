// Whales: two of them in the dark, a mother and her calf, who sing back what
// they hear (docs/voices-case-studies.md). Each has two voices: the one a touch
// leads, and the one that answers. An answer is what the other sang two seconds
// ago, as loud and as high, an octave off, and an answer is itself heard: a
// call goes back and forth between them, softer each time.
//
//   a tap       a short call, and the other's answer
//   a hold      a long one; dragged up and down it slides, with no steps, and
//               the answer slides the same way after it
//   answered    they draw together, and the water lights up round them
//   left alone  the mother calls now and then

import { soundNumber } from "../../src/library/index.ts";
import type { ArrangementRoot, ComponentUse, EntityDefinition, RackDefinition } from "../../src/scene/index.ts";
import type { Behaviour } from "../sources/voice.ts";
import { after, chartBy, colour, looks, MUSES, played, soundOf } from "./build.ts";
import { backdrop, everywhere, ridge, sceneOf } from "./pictured.ts";

/** Seconds after it is sung that a call is answered: as long as a link looks back. */
const LATER = 2;
/** How much of an answer is answered in turn. */
const AGAIN = 0.62;

const CALLS: Behaviour = {
  slots: { rest: MUSES, touch: { how: "Once", spot: "hit" }, hold: { how: "Sustain", spot: "release" }, go: { how: "Once", spot: "release" } },
  bends: { up: [{ to: "pitch", amount: 0.5 }], across: [{ to: "brightness", amount: 0.4 }], held: [{ to: "pitch", amount: -0.08 }] },
};
const ANSWERS: Behaviour = { slots: { rest: { how: "Sustain", spot: "release" } }, bends: {} };

interface Whale {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly hue: number;
  readonly note: number;
  /** Which way it faces: 1 right. */
  readonly faces: 1 | -1;
}
const WHALES = {
  mother: { x: -42, y: 62, size: 1.25, hue: 245, note: 45, faces: 1 },
  calf: { x: 88, y: -92, size: 0.66, hue: 215, note: 57, faces: -1 },
} as const satisfies Record<string, Whale>;
const other = { mother: "calf", calf: "mother" } as const;

const components: Record<string, ComponentUse> = {
  reach: everywhere,
  deep: backdrop(0.13, 0.07, 255),
  above: { kind: "glow", properties: { spread: { rest: 150 }, stretch: { rest: 5 }, strength: { rest: 0.5 }, y: { rest: -430 }, ...colour("fill", 0.6, 0.12, 215) } },
  below: { kind: "glow", properties: { spread: { rest: 150 }, stretch: { rest: 5 }, strength: { rest: 0.12 }, y: { rest: 300 }, ...colour("fill", 0.4, 0.13, 290) } },
};
const racks: Record<string, RackDefinition> = {};
const rings: Record<string, ArrangementRoot> = {};
const parts: string[] = [];
for (const name of ["calf", "mother"] as const) {
  const { x, y, size, hue, note, faces } = WHALES[name];
  const of = (what: string) => `${name} ${what}`;
  const at = (dx: number, dy: number) => ({ x: { rest: faces * dx }, y: { rest: dy } });
  const petal = (radius: number, wide: number, turn: number) => ({ radius: { rest: radius }, points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, stretch: { rest: wide }, angle: { rest: faces * turn } });
  Object.assign(components, {
    [name]: { kind: "pivot", properties: { x: { rest: x }, y: { rest: y }, scale: { rest: size }, angle: { rest: faces * -5 } } },
    [of("aura")]: { kind: "glow", parent: name, properties: { radius: { rest: 40 }, spread: { rest: 46 }, stretch: { rest: 1.7 }, strength: { rest: 0.05 }, ...colour("fill", 0.75, 0.13, hue - 40) } },
    // Everything behind its middle goes with the tail's beat.
    [of("tail")]: { kind: "pivot", parent: name, properties: at(-62, -6) },
    [of("fluke")]: { kind: "form", parent: of("tail"), properties: { ...petal(26, 0.75, -62), ...at(-44, -14), ...colour("fill", 0.33, 0.075, hue) } },
    [of("fluke 2")]: { kind: "form", parent: of("tail"), properties: { ...petal(24, 0.75, -122), ...at(-43, 8), ...colour("fill", 0.28, 0.07, hue) } },
    [of("stem")]: { kind: "form", parent: of("tail"), properties: { ...petal(58, 0.62, 90), ...at(10, 0), ...colour("fill", 0.38, 0.08, hue) } },
    [of("far fin")]: { kind: "form", parent: name, properties: { ...petal(26, 0.6, 28), ...at(20, 34), ...colour("fill", 0.25, 0.06, hue) } },
    [of("body")]: { kind: "form", parent: name, properties: { radius: { rest: 82 }, points: { rest: 2 }, pinch: { rest: 1.25 }, round: { rest: 1.25 }, stretch: { rest: 0.68 }, angle: { rest: 90 }, ...colour("fill", 0.42, 0.085, hue) } },
    [of("belly")]: { kind: "disc", parent: of("body"), clip: "inside", properties: { radius: { rest: 72 }, stretch: { rest: 0.55 }, tall: { rest: 1.25 }, x: { rest: 40 }, y: { rest: faces * -18 }, ...colour("fill", 0.76, 0.035, hue - 20) } },
    [of("light")]: { kind: "glow", parent: of("body"), clip: "inside", properties: { spread: { rest: 32 }, tall: { rest: 2 }, strength: { rest: 0.3 }, x: { rest: -46 }, ...colour("fill", 0.7, 0.11, hue - 30) } },
    [of("fin")]: { kind: "form", parent: name, properties: { ...petal(31, 0.62, 48), ...at(12, 38), ...colour("fill", 0.35, 0.08, hue) } },
    [of("eye")]: { kind: "disc", parent: name, properties: { radius: { rest: 3.6 }, ...at(54, 3), ...colour("fill", 0.12, 0.03, hue) } },
    [of("glint")]: { kind: "disc", parent: of("eye"), properties: { radius: { rest: 1.2 }, x: { rest: faces * 1.2 }, y: { rest: -1.2 }, ...colour("fill", 0.97, 0.02, 220) } },
    [of("calls")]: played(CALLS, name, { level: 0.75, note, wave: soundNumber("hum"), bright: 3000, space: 0.95, echo: 0.3, wobble: 0.15, rate: 3.4, tempo: 0.4 }),
    // Its note is A3 and what it hears, over or under it: how high a voice is, is told from there.
    [of("answers")]: played(ANSWERS, name, { level: 0, note: name === "calf" ? 69 : 45, wave: soundNumber("hum"), bright: 2400, space: 1, echo: 0.3, wobble: 0.2, rate: 4 }),
  } satisfies Record<string, ComponentUse>);
  parts.push(of("sings"), of("answer rings"), ...["aura", "far fin", "stem", "fluke 2", "fluke", "body", "belly", "light", "fin", "eye", "glint"].map(of));
  // What it hears of the other, and when.
  const heard = other[name];
  for (const [voice, by] of [[`${heard} calls`, 0.8], [`${heard} answers`, AGAIN]] as const) {
    racks[`${of("hears")} ${voice}`] = { behaviour: "follows", on: name, in: { value: soundOf(voice) }, moves: [{ to: `${of("answers")}.level`, scale: by, ago: LATER }] };
    racks[`${of("follows")} ${voice}`] = { behaviour: "follows", on: name, in: { value: `pitch of voice ${voice}` }, moves: [{ to: `${of("answers")}.note`, scale: 24, ago: LATER }] };
  }
  for (const [voice, ring] of [["calls", "sings"], ["answers", "answer rings"]] as const) {
    racks[`${of(voice)}, seen`] = {
      behaviour: "follows", on: name, in: { value: soundOf(of(voice)) },
      moves: [{ to: `${of("aura")}.strength`, scale: 0.45 }, { to: `${of("aura")}.spread`, scale: 24 }, { to: `${name}.scale`, scale: 0.08 * size }, { to: `${of("light")}.strength`, scale: 0.5 }, { to: `${of(ring)} (path).rate`, scale: 3.2 }],
    };
    racks[`${of(voice)}, leaning`] = { behaviour: "eases", on: name, in: { to: `pitch of voice ${of(voice)}` }, knobs: { time: 0.25 }, moves: [{ to: `${name}.angle`, scale: -20 * faces }, { to: `${name}.y`, scale: -22 }] };
    // The song itself, going out from it: each ring as high as what was sung as it left.
    rings[of(ring)] = {
      parent: name,
      count: 12,
      emits: { life: 2.6, rate: 0 },
      steps: [],
      each: { ring: { kind: "ring", properties: { radius: "40 + 190 * t", tall: 0.72, width: "3 * (1 - t) + 0.5", alpha: "0.5 * min(1, t * 6) * (1 - t) ^ 1.5", "fill.l": 0.82, "fill.c": 0.11, "fill.h": ring === "sings" ? hue - 45 : 330 } } },
    };
  }
  racks[of("swims")] = { behaviour: "breathes", on: of("tail"), knobs: { period: name === "calf" ? 3.1 : 5.3 }, moves: [{ to: `${of("tail")}.angle`, scale: 11 }, { to: `${name}.y`, scale: 7 }, { to: `${of("fin")}.angle`, scale: 16 * faces }, { to: `${of("far fin")}.angle`, scale: -10 * faces }] };
  racks[of("drifts")] = { behaviour: "breathes", on: name, knobs: { period: name === "calf" ? 13 : 19 }, moves: [{ to: `${name}.x`, scale: 9 }] };
}

const SEA: EntityDefinition = {
  components,
  order: ["reach", "deep", "above", "rays", "below", "far floor", "snow", ...parts, "floor", "kelp", "sparks"],
  arrangements: {
    ...rings,
    rays: {
      count: 7,
      path: { y: -330 },
      steps: [{ set: { x: "130 * (i - 3) + 22 * sin(time * 0.13 + i)", angle: "-7 * (i - 3) + 3 * sin(time * 0.17 + 2 * i)" } }],
      each: { ray: { kind: "free", properties: { radius: 42, corners: 4, tall: 20, stretch: "0.5 + 0.7 * hash", alpha: "0.025 + 0.05 * wave(time * 0.07 + hash)", "fill.l": 0.85, "fill.c": 0.08, "fill.h": 205 } } },
    },
    "far floor": ridge(3, 235, 50, 0.13, 0.05, 262),
    floor: ridge(8, 285, 40, 0.09, 0.04, 268),
    kelp: {
      count: 16,
      path: { y: 262 },
      steps: [{ set: { side: "2 * (i % 2) - 1", x: "side * (118 + 34 * floor(i / 2) + 18 * hash)", angle: "8 * sin(time * 0.5 + i)" } }],
      each: { blade: { kind: "form", properties: { radius: "44 + 40 * hash(i + 3)", points: 2, pinch: 0.7, round: 0.7, stretch: 0.22, y: -34, "fill.l": 0.2, "fill.c": 0.06, "fill.h": "175 + 40 * hash" } } },
    },
    // What is always coming down, and shines as they sing together.
    snow: {
      count: 60,
      steps: [{ set: { x: "(900 * hash(i + 1) + 5 * time) % 900 - 450", y: "(640 * hash(i + 60) + (5 + 6 * hash(i + 7)) * time) % 640 - 320" } }],
      each: { flake: { kind: "glow", properties: { radius: 0.5, spread: "1.5 + 2 * hash", strength: "0.25 + 0.4 * wave(time * 0.2 + hash(i + 5))", "fill.l": 0.85, "fill.c": 0.07, "fill.h": "190 + 60 * hash" } } },
    },
    sparks: {
      count: 46,
      emits: { life: 5, rate: 0 },
      steps: [{ set: { x: "360 * (hash(throw * 7 + 1) - 0.5) + 16 * sin(age * 0.8 + throw)", y: "330 * (hash(throw * 7 + 2) - 0.45) - 13 * age" } }],
      each: { spark: { kind: "glow", properties: { radius: 1, spread: "4 + 5 * hash(throw * 7 + 3)", strength: "0.8 * wave(t)", "fill.l": 0.85, "fill.c": 0.15, "fill.h": "170 + 160 * hash(throw * 7 + 4)" } } },
    },
  },
  properties: {},
  nodes: {},
  charts: {
    "": chartBy({
      apart: { at: [0, 0], comes: 6, goes: [{ to: "together", when: (["calf", "mother"] as const).map((name) => ({ read: soundOf(`${name} answers`), test: ">", at: 0.2 })) }] },
      together: { at: [260, 0], comes: 4, goes: [{ to: "apart", when: [after(16), ...(["calf", "mother"] as const).map((name) => ({ read: soundOf(`${name} answers`), test: "<", at: 0.05 }) as const)], all: true }] },
    }),
  },
  links: [],
  racks: {
    ...racks,
    nears: looks("", "together", "mother", [{ to: "calf.x", scale: -66 }, { to: "calf.y", scale: 44 }, { to: "mother.x", scale: 16 }, { to: "mother.y", scale: 18 }, { to: "sparks (path).rate", scale: 8 }, { to: "below.strength", scale: 0.3 }, { to: "above.fill.h", scale: 40 }, { to: "snow › flake (each).spread", scale: 1.5 }]),
  },
  exposes: { properties: [], events: {} },
};
export const WHALES_SCENE = sceneOf("sea", SEA);
