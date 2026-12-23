// Pebble: a small creature, and one state machine for its mood. What a touch
// does depends on the mood it lands in: a tap wakes it, startles it or makes it
// dance, and the same hold that soothes it when it is afraid sends it to sleep
// when it is calm. The machine (`mood`) only says where it is; each mood has
// one motion that says how it looks (`whileIn`), so moods blend as it changes.
//
//   asleep     a tap: stirring. Another while it stirs wakes it; else it sleeps on
//   awake      looks at the finger. Three quick taps startle it; four steady
//              ones, and it dances; held, it is soothed; left alone, it is drowsy
//   startled   shrinks, then wary, until it is held, or left five seconds
//   soothed    for as long as it is held: let go, it is content; held on, asleep
//   dancing    in time, until the beat stops

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, played, TAPPED, whileIn } from "./build.ts";

/** Its body's colour, and that of all that is cut out of it. */
const SKIN = [0.8, 0.09, 200] as const;
const EYE = 30;
const eye = (side: 1 | -1) => ({ kind: "disc", parent: "body", properties: { radius: { rest: 15 }, x: { rest: side * EYE }, y: { rest: -12 }, ...colour("fill", 0.98, 0.01, 200) } }) as const;
const pupil = (of: string) => ({ kind: "disc", parent: of, clip: "inside", properties: { radius: { rest: 8 }, ...colour("fill", 0.22, 0.04, 260) } }) as const;
const cheek = (side: 1 | -1) => ({ kind: "disc", parent: "body", properties: { radius: { rest: 13 }, tall: { rest: 0.7 }, x: { rest: side * 52 }, y: { rest: 12 }, opacity: { rest: 0.25 }, ...colour("fill", 0.75, 0.15, 15) } }) as const;
const ear = (side: 1 | -1) => ({ kind: "form", parent: "body", properties: { radius: { rest: 34 }, points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, stretch: { rest: 0.7 }, x: { rest: side * 48 }, y: { rest: -74 }, angle: { rest: side * 24 }, ...colour("fill", 0.7, 0.1, 205) } }) as const;
const both = (part: string, scale: number) => [{ to: `left ${part}`, scale }, { to: `right ${part}`, scale }];
const apart = (part: string, scale: number) => [{ to: `left ${part}`, scale: -scale }, { to: `right ${part}`, scale }];
/** All that is of its skin, toward a hue. */
const skin = (by: number) => ["body", "lip", "left ear", "right ear"].map((part) => ({ to: `${part}.fill.h`, scale: by }));
const inMood = (mood: string, time: number, moves: Parameters<typeof whileIn>[4]) => whileIn("mood", mood, "body", time, moves);

const CREATURE = {
  components: {
    shade: { kind: "disc", properties: { radius: { rest: 88 }, tall: { rest: 0.16 }, y: { rest: 104 }, ...colour("fill", 0.17, 0.03, 265) } },
    body: { kind: "form", properties: { radius: { rest: 92 }, points: { rest: 4 }, pinch: { rest: 3 }, round: { rest: 3 }, angle: { rest: 0 }, y: { rest: 14 }, ...colour("fill", ...SKIN) } },
    aura: { kind: "glow", parent: "body", properties: { radius: { rest: 62 }, spread: { rest: 48 }, strength: { rest: 0.12 }, ...colour("fill", 0.75, 0.12, 210) } },
    "left ear": ear(-1),
    "right ear": ear(1),
    "left eye": eye(-1),
    "right eye": eye(1),
    "left pupil": pupil("left eye"),
    "right pupil": pupil("right eye"),
    "left cheek": cheek(-1),
    "right cheek": cheek(1),
    // A smile is a dark disc with a lip of its skin over it: above, it smiles; below, it frowns.
    mouth: { kind: "disc", parent: "body", properties: { radius: { rest: 13 }, y: { rest: 16 }, ...colour("fill", 0.28, 0.06, 20) } },
    lip: { kind: "disc", parent: "mouth", properties: { radius: { rest: 14.5 }, y: { rest: -5 }, ...colour("fill", ...SKIN) } },
    voice: played({ slots: { touch: { how: "Once", spot: "attack" }, rest: { how: "Breathe", spot: "release" }, hold: { how: "Freeze", spot: "release" } }, bends: {} }, undefined, { level: 0.25, note: 60, wave: 1, bright: 1600 }),
  },
  order: ["shade", "aura", "left ear", "right ear", "body", "left cheek", "right cheek", "left eye", "right eye", "mouth", "lip"],
  properties: {},
  nodes: {
    // What it is told.
    landed: { preset: "gate", input: "hit" },
    taps: { op: "history", when: "landed.on", size: 4 },
    quick: { preset: "countWithin", from: "taps", size: 3, seconds: 0.75 },
    flurry: { op: "compare", a: "quick", test: ">=", b: 3 },
    beat: { preset: "steadyBeat", from: "taps" },
    steady: { op: "multiply", a: "landed.on", b: "beat" },
    held: { preset: "gate", input: "note", threshold: 0.05 },
    loose: { op: "compare", a: "held", test: "==", b: 0 },
    holding: { op: "age", reset: "loose", limit: 9 },
    long: { op: "compare", a: "holding", test: ">=", b: 0.5 },
    lulled: { op: "compare", a: "holding", test: ">=", b: 4.5 },
    any: { op: "add", a: "hit", b: "note" },
    alone: { op: "age", reset: "any", limit: 30 },
    left: { op: "compare", a: "alone", test: ">=", b: 8 },
    offBeat: { op: "age", reset: "steady", limit: 9 },
    lost: { op: "compare", a: "offBeat", test: ">=", b: 1.8 },
    // Where it is. A state with a time goes on by itself once it is done.
    mood: {
      initial: "asleep",
      states: {
        asleep: { phase: { phase: "hold", value: 0 }, on: { "landed.on": "stirring" } },
        stirring: { phase: { phase: "ramp", to: 0, duration: 1.8, curve: "linear" }, on: { "landed.on": "awake", long: "asleep", done: "asleep" } },
        awake: { phase: { phase: "hold", value: 0 }, on: { flurry: "startled", steady: "dancing", long: "soothed", left: "drowsy" } },
        drowsy: { phase: { phase: "ramp", to: 0, duration: 5, curve: "linear" }, on: { "landed.on": "awake", done: "asleep" } },
        startled: { phase: { phase: "ramp", to: 0, duration: 1.4, curve: "linear" }, on: { done: "wary" } },
        wary: { phase: { phase: "ramp", to: 0, duration: 5, curve: "linear" }, on: { flurry: "startled", long: "soothed", done: "awake" } },
        soothed: { phase: { phase: "hold", value: 0 }, on: { lulled: "asleep", loose: "content" } },
        content: { phase: { phase: "ramp", to: 0, duration: 4, curve: "linear" }, on: { flurry: "startled", steady: "dancing", long: "soothed", done: "awake" } },
        dancing: { phase: { phase: "hold", value: 0 }, on: { flurry: "startled", long: "soothed", lost: "content" } },
      },
    },
  },
  links: [],
  racks: {
    // The same in every mood.
    breathing: { behaviour: "breathes", on: "body", knobs: { period: 4.5 }, moves: [{ to: "body.tall", scale: 0.05 }, { to: "body.stretch", scale: -0.025 }] },
    touched: { ...TAPPED, on: "body", knobs: { rise: 0.06, fall: 0.35 }, moves: [{ to: "body.stretch", scale: 0.1 }, { to: "body.tall", scale: -0.12 }, ...apart("ear.angle", 10)] },
    looksAcross: { behaviour: "eases", on: "body", in: { to: "dragAcross" }, knobs: { time: 0.08 }, moves: [...both("pupil.x", 7), { to: "body.x", scale: 12 }, { to: "body.angle", scale: 5 }] },
    looksUp: { behaviour: "eases", on: "body", in: { to: "dragUp" }, knobs: { time: 0.08 }, moves: [...both("pupil.y", -7), { to: "body.y", scale: -8 }] },
    // How each mood looks.
    asleep: inMood("asleep", 0.5, [...both("eye.tall", -0.92), { to: "body.tall", scale: -0.16 }, { to: "body.stretch", scale: 0.1 }, { to: "body.y", scale: 12 }, ...apart("ear.angle", 50), ...skin(55), { to: "aura.strength", scale: -0.08 }, { to: "aura.fill.h", scale: 60 }, { to: "mouth.radius", scale: -5 }, { to: "voice.note", scale: -17 }, { to: "voice.bright", scale: -1100 }]),
    stirring: inMood("stirring", 0.2, [{ to: "left eye.tall", scale: -0.92 }, { to: "right eye.tall", scale: -0.5 }, { to: "body.tall", scale: -0.08 }, { to: "right ear.angle", scale: 8 }, { to: "left ear.angle", scale: -45 }, ...skin(40), { to: "lip.y", scale: 5 }]),
    drowsy: inMood("drowsy", 1.2, [...both("eye.tall", -0.62), ...apart("ear.angle", 32), ...skin(28), { to: "body.y", scale: 6 }, { to: "mouth.radius", scale: -4 }, { to: "voice.note", scale: -10 }]),
    startled: inMood("startled", 0.05, [{ to: "body.scale", scale: -0.26 }, { to: "body.y", scale: -14 }, ...both("eye.radius", 9), ...both("pupil.radius", -4), ...apart("ear.angle", -26), ...both("ear.tall", 0.3), ...skin(-120), { to: "aura.fill.h", scale: -160 }, { to: "aura.strength", scale: 0.4 }, { to: "lip.opacity", scale: -1 }, { to: "mouth.radius", scale: -4 }, { to: "voice.note", scale: 17 }, { to: "voice.bright", scale: 4000 }, { to: "voice.level", scale: 0.3 }]),
    wary: inMood("wary", 0.35, [{ to: "body.scale", scale: -0.14 }, ...both("eye.radius", 4), ...both("pupil.radius", -2), ...apart("ear.angle", 40), ...skin(-60), { to: "aura.fill.h", scale: -100 }, { to: "lip.y", scale: 10 }, { to: "voice.note", scale: 5 }]),
    soothed: inMood("soothed", 0.7, [...both("eye.tall", -0.86), ...both("cheek.opacity", 0.6), ...apart("ear.angle", 24), { to: "body.stretch", scale: 0.08 }, ...skin(-150), { to: "aura.fill.h", scale: -160 }, { to: "aura.strength", scale: 0.35 }, { to: "aura.spread", scale: 40 }, { to: "lip.y", scale: -3 }, { to: "voice.note", scale: -12 }, { to: "voice.level", scale: 0.3 }]),
    content: inMood("content", 0.5, [...both("eye.tall", -0.3), ...both("cheek.opacity", 0.5), ...skin(-90), { to: "mouth.radius", scale: 4 }, { to: "lip.y", scale: -3 }, { to: "aura.strength", scale: 0.2 }, { to: "aura.fill.h", scale: -120 }]),
    dancing: inMood("dancing", 0.25, [...both("cheek.opacity", 0.5), ...skin(130), { to: "aura.fill.h", scale: 120 }, { to: "aura.strength", scale: 0.35 }, { to: "mouth.radius", scale: 7 }, { to: "lip.y", scale: -5 }, { to: "voice.note", scale: 7 }, { to: "voice.bright", scale: 2500 }]),
    // Its steps: a swing in the time it is tapped, which knows the beat for itself.
    steps: { behaviour: "swing", on: "body", in: { beat: "hit" }, knobs: { depth: 1, lapse: 1.8, settle: 0.4 }, moves: [{ to: "body.angle", scale: 14 }, { to: "body.x", scale: 26 }, ...both("ear.angle", -22)] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const PEBBLE = {
  inputs: DEFAULT_INPUTS,
  entities: { pebble: { definition: CREATURE, racks: Object.keys(CREATURE.racks), position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
