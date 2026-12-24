// Kaleidoscope: eleven petals and a handful of slivers scattered round a small
// circle, and an effect on the whole picture that makes a mandala of them
// (docs/effects-plan.md); then bloom, so what is folded shines. All but some
// forty shapes is the finished picture, folded. The effect is on the scene's root, an entity
// with nothing to see, which hears what the person does anywhere.
//
//   a tap     the picture draws nearer, and the petals swell
//   a hold    the kaleidoscope turns, sweeping its wedge over the petals
//   a drag    its middle is led over them, so all of it flows
//   build-up  it turns by itself
//
// Relationships tried: a look made by the picture, not by copies; one
// gesture reaching both the shapes and what is done to them.

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, HELD, played, TAPPED, turning, turnsBy } from "./build.ts";

const PETALS = {
  components: {
    heart: { kind: "disc", properties: { radius: { rest: 20 }, ...colour("fill", 0.9, 0.05, 270) } },
    glow: { kind: "glow", parent: "heart", anchor: "edge", properties: { strength: { rest: 0.3 }, spread: { rest: 9 }, ...colour("fill", 0.7, 0.14, 275) } },
    voice: played(BEHAVIOURS.Sparkle!, undefined, { level: 0.5, note: 69, wave: 1, bright: 6500 }),
  },
  arrangements: {
    // Bright slivers, tumbling: glass among the petals.
    slivers: {
      count: 26,
      steps: [{ use: "seeds", knobs: { spread: 34 } }],
      each: { sliver: { kind: "polygon", properties: { sides: "3 + i % 2", radius: "3 + 6 * hash", stretch: 0.45, angle: "360 * hash", "fill.l": 0.9, "fill.c": 0.13, "fill.h": "360 * hash(i + 9)" } } },
    },
  },
  repeats: {
    // Each petal on an arm of its own, spaced round so any wedge finds one, near and far by turns, swaying one after another.
    leaf: {
      count: 11,
      components: {
        arm: { kind: "disc", properties: { radius: { rest: 0 } } },
        leaf: { kind: "form", parent: "arm", properties: { points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, alpha: { rest: 0.92 }, radius: { rest: 36 }, x: { rest: 58 }, ...colour("fill", 0.74, 0.15, 175) } },
        // Lighter within, and a vein of dark at its middle: more for the folds to make of it.
        inner: { kind: "form", parent: "leaf", properties: { points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, radius: { rest: 24 }, ...colour("fill", 0.88, 0.12, 200) } },
        vein: { kind: "form", parent: "leaf", properties: { points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, radius: { rest: 13 }, stretch: { rest: 0.55 }, ...colour("fill", 0.42, 0.16, 300) } },
      },
      nodes: {
        fan: { op: "multiply", a: "@share", b: 360 },
        late: { op: "multiply", a: "@index", b: 0.37 },
        at: { op: "add", a: "drift", b: "late" },
        sways: { op: "wave", x: "at", shape: "sine" },
      },
      links: [
        { from: "fan", to: "arm.angle", scale: 1 },
        { from: "sways", to: "arm.angle", scale: 26 },
        { from: "sways", to: "leaf.x", scale: 96 },
        { from: "sways", to: "leaf.radius", scale: 14 },
        { from: "flare.amount", to: "leaf.radius", scale: 12 },
        { from: "spin", to: "leaf.angle", scale: 1 },
        { from: "@index", to: "leaf.fill.h", scale: -17 },
        { from: "sways", to: "inner.radius", scale: 9 },
        { from: "@index", to: "inner.fill.h", scale: -17 },
        { from: "@index", to: "vein.fill.h", scale: -17 },
      ],
    },
  },
  properties: {},
  nodes: {
    ...turning("drift", 0.07),
    ...turning("clock", 0.03),
    spin: { op: "multiply", a: "clock", b: 360 },
  },
  links: [],
  racks: {
    flare: { ...TAPPED, on: "heart", moves: [{ to: "heart.radius", scale: 6 }, { to: "slivers › sliver (each).scale", scale: 1.2 }] },
    tumbles: { behaviour: "spins", on: "slivers (path)", in: { speed: 0.02 }, moves: [{ to: "slivers › sliver (each).angle", scale: 360 }, { to: "slivers (path).angle", scale: -360 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

const WHOLE = {
  effects: {
    mirror: { kind: "kaleidoscope", properties: { folds: { rest: 6 } } },
    shine: { kind: "bloom", properties: { amount: { rest: 0.22 }, spread: { rest: 0.5 }, threshold: { rest: 0.35 } } },
  },
  properties: {},
  nodes: {},
  links: [],
  racks: {
    zoom: { ...TAPPED, on: "mirror", moves: [{ to: "mirror.zoom", scale: 0.3 }, { to: "shine.amount", scale: 0.35 }] },
    push: { ...HELD, on: "mirror", moves: [{ to: "shine.amount", scale: 0.25 }] },
    turn: turnsBy("mirror", "push"),
    led: { behaviour: "followsFinger", on: "mirror", in: { finger: "drag", x: "dragAcross", y: "dragUp" }, knobs: { quick: 6, bounce: 0.1 }, moves: [{ to: "mirror.x", from: "across", scale: 90 }, { to: "mirror.y", from: "up", scale: -90 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const KALEIDOSCOPE = {
  inputs: DEFAULT_INPUTS,
  root: "scene",
  entities: {
    petals: { definition: PETALS, racks: Object.keys(PETALS.racks), position: { x: 0, y: 0 } },
    scene: { definition: WHOLE, racks: Object.keys(WHOLE.racks), position: { x: 0, y: 0 }, label: "whole scene" },
  },
} as const satisfies SceneDefinition;
