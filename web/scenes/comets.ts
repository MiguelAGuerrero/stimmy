// Comets: seven small lights circling, and two effects on the whole picture
// (docs/effects-plan.md): trails, then bloom, so the trails shine too. Every
// streak is the finished picture remembered. A shoal of sparks goes the other
// way inside them, and far stars twinkle behind.
//
//   a tap     the trails are thrown out from the middle, and the light flares
//   a hold    the trails lengthen, and the lights hurry
//   a drag    all of them are led, their streaks bending after the finger
//   build-up  the lights draw in
//   left alone  a note now and then over a low drone, the middle lit by each
//
// It has a harmony (web/sources/harmony.ts): what it plays goes to the chord
// of the moment, and the lights' colours go round a little with it. Its
// voices sound in the scene's room, and its notes are repeated (web/audio/space.ts).

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS, HARMONY } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, HELD, LED, MUSES, played, soundOf, TAPPED, turning } from "./build.ts";

const COMETS_ROUND = 7;
const LIGHTS = {
  components: {
    // A faint middle for what circles it.
    core: { kind: "glow", properties: { spread: { rest: 44 }, strength: { rest: 0.2 }, ...colour("fill", 0.75, 0.13, 290) } },
    voice: played({ slots: { ...BEHAVIOURS.Echo!.slots, rest: MUSES }, bends: BEHAVIOURS.Echo!.bends }, undefined, { level: 0.5, note: 57, wave: 2, bright: 3400, space: 0.7, echo: 0.6 }),
    // Under it all, low and soft, coming and going.
    drone: { kind: "voice", properties: { level: { rest: 0.12 }, note: { rest: 45 }, wave: { rest: 1 }, bright: { rest: 520 }, wobble: { rest: 0.06 }, rate: { rest: 0.3 }, space: { rest: 0.8 } } },
  },
  arrangements: {
    stars: {
      count: 40,
      steps: [{ use: "seeds", knobs: { spread: 34 } }, { use: "twinkle", knobs: { amount: 0.5, period: 3 } }],
      each: { star: { kind: "form", properties: { radius: "1 + 1.6 * hash", "fill.l": 0.8, "fill.c": 0.05, "fill.h": "200 + 120 * hash(i + 4)", alpha: 0.4 } } },
    },
    shoal: {
      count: 12,
      steps: [{ use: "ring", knobs: { radius: 34 } }, { use: "orbit", knobs: { radius: 13, period: 2.6, ripple: 5 } }],
      each: { spark: { kind: "disc", properties: { radius: "1.6 + 1.6 * hash", "fill.l": 0.92, "fill.c": 0.1, "fill.h": "270 + 80 * hash" } } },
    },
  },
  repeats: {
    // Each on an arm of its own, a little further out and in and out by turns, so their paths cross.
    comet: {
      count: COMETS_ROUND,
      components: {
        arm: { kind: "pivot" },
        light: { kind: "disc", parent: "arm", properties: { radius: { rest: 7 }, x: { rest: 95 }, ...colour("fill", 0.85, 0.13, 40) } },
      },
      nodes: {
        fan: { op: "multiply", a: "@share", b: 360 },
        late: { op: "multiply", a: "@share", b: 3 },
        at: { op: "add", a: "sway", b: "late" },
        sways: { op: "wave", x: "at", shape: "sine" },
      },
      links: [
        { from: "fan", to: "arm.angle", scale: 1 },
        { from: "spin", to: "arm.angle", scale: 1 },
        { from: "sways", to: "light.x", scale: 55 },
        { from: "mod", to: "light.x", scale: -40 },
        { from: "flare.amount", to: "light.radius", scale: 4 },
        { from: "@index", to: "light.fill.h", scale: 45 },
        { from: "harmony", to: "light.fill.h", scale: 38 },
      ],
    },
  },
  properties: {},
  nodes: {
    hurry: { op: "multiply", a: "chase.amount", b: 0.2 },
    pace: { op: "add", a: "hurry", b: 0.12 },
    ...turning("round", "pace"),
    ...turning("sway", 0.17),
    spin: { op: "multiply", a: "round", b: 360 },
  },
  links: [],
  racks: {
    flare: { ...TAPPED, on: "comet 1 light", moves: [{ to: "core.strength", scale: 0.45 }, { to: "shoal (path).scale", scale: 0.7 }] },
    chase: { ...HELD, on: "comet 1 light", moves: [{ to: "shoal (path).scale", scale: -0.5 }, { to: "core.spread", scale: 40 }] },
    sung: { behaviour: "follows", on: "core", in: { value: soundOf("voice") }, moves: [{ to: "core.strength", scale: 0.3 }, { to: "core.spread", scale: 14 }] },
    tints: { behaviour: "follows", on: "core", in: { value: "harmony" }, moves: [{ to: "core.fill.h", scale: 38 }] },
    swells: { behaviour: "breathes", on: "core", knobs: { period: 13 }, moves: [{ to: "drone.level", scale: 0.12 }, { to: "drone.bright", scale: 260 }] },
    counter: { behaviour: "spins", on: "shoal (path)", in: { speed: 0.16 }, moves: [{ to: "shoal (path).angle", scale: -360 }] },
    led: { ...LED, on: "core", knobs: { quick: 7, bounce: 0.3 }, moves: ["core", "shoal (path)", ...Array.from({ length: COMETS_ROUND }, (_, i) => `comet ${i + 1} arm`)].flatMap((to) => [{ to: `${to}.x`, from: "across", scale: 220 }, { to: `${to}.y`, from: "up", scale: -220 }]) },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

const WHOLE = {
  effects: {
    trails: { kind: "trails", properties: { length: { rest: 0.35 } } },
    bloom: { kind: "bloom" },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    throw: { ...TAPPED, on: "trails", moves: [{ to: "trails.drift", scale: 1 }, { to: "bloom.amount", scale: 0.6 }] },
    lengthen: { ...HELD, on: "trails", moves: [{ to: "trails.length", scale: 1.2 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const COMETS = {
  inputs: { ...DEFAULT_INPUTS, ...HARMONY },
  root: "scene",
  entities: {
    lights: { definition: LIGHTS, racks: Object.keys(LIGHTS.racks), position: { x: 0, y: 0 } },
    scene: { definition: WHOLE, racks: Object.keys(WHOLE.racks), position: { x: 0, y: 0 }, label: "whole scene" },
  },
} as const satisfies SceneDefinition;
