// Kaleidoscope: eleven petals scattered round a small circle, and an effect on
// the whole picture that makes a mandala of them (docs/effects-plan.md). The
// scene holds twelve shapes and a glow; everything else is the
// finished picture, folded. The effect is on the scene's root, an entity
// with nothing to see, which hears what the person does anywhere.
//
//   a tap     energy: the picture draws nearer, and the petals swell
//   a hold    heat: the kaleidoscope turns, sweeping its wedge over the petals
//   build-up  it turns by itself
//
// Relationships tried: a look made by the picture, not by copies; one
// gesture reaching both the shapes and what is done to them.

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, PLAYED, PLAYED_PARAMETERS, turning } from "./build.ts";

const PETALS = {
  components: {
    heart: { kind: "disc", properties: { radius: { rest: 20 }, ...colour("fill", 0.9, 0.05, 270) } },
    glow: { kind: "glow", parent: "heart", anchor: "edge", properties: { strength: { rest: 0.3 }, spread: { rest: 9 }, ...colour("fill", 0.7, 0.14, 275) } },
  },
  repeats: {
    // Each petal on an arm of its own, spaced round so any wedge finds one, near and far by turns, swaying one after another.
    leaf: {
      count: 11,
      components: {
        arm: { kind: "disc", properties: { radius: { rest: 0 } } },
        leaf: { kind: "form", parent: "arm", properties: { points: { rest: 2 }, pinch: { rest: 0.7 }, round: { rest: 0.7 }, alpha: { rest: 0.92 }, radius: { rest: 36 }, x: { rest: 58 }, ...colour("fill", 0.8, 0.14, 175) } },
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
        { from: "energy", to: "leaf.radius", scale: 12 },
        { from: "spin", to: "leaf.angle", scale: 1 },
        { from: "@index", to: "leaf.fill.h", scale: -17 },
      ],
    },
  },
  properties: {},
  nodes: {
    ...turning("drift", 0.07),
    ...turning("clock", 0.03),
    spin: { op: "multiply", a: "clock", b: 360 },
  },
  links: [{ from: "energy", to: "heart.radius", scale: 6 }],
  feeds: PLAYED,
  exposes: { properties: [], events: {}, parameters: PLAYED_PARAMETERS },
} as const satisfies EntityDefinition;

const WHOLE = {
  effects: {
    mirror: { kind: "kaleidoscope", properties: { folds: { rest: 6 } } },
  },
  properties: {},
  nodes: {
    // Turns a second: a slow drift, faster the longer a hold is held.
    held: { op: "multiply", a: "heat", b: 0.14 },
    hurry: { op: "multiply", a: "build", b: 0.1 },
    pushed: { op: "add", a: "held", b: "hurry" },
    pace: { op: "add", a: "pushed", b: 0.006 },
    ...turning("wheel", "pace"),
    turns: { op: "multiply", a: "wheel", b: 360 },
  },
  links: [
    { from: "turns", to: "mirror.angle", scale: 1 },
    { from: "energy", to: "mirror.zoom", scale: 0.3 },
  ],
  feeds: PLAYED,
  exposes: { properties: [], events: {}, parameters: PLAYED_PARAMETERS },
} as const satisfies EntityDefinition;

export const KALEIDOSCOPE = {
  inputs: DEFAULT_INPUTS,
  root: "scene",
  entities: {
    petals: { definition: PETALS, racks: [], position: { x: 0, y: 0 } },
    scene: { definition: WHOLE, racks: [], position: { x: 0, y: 0 }, label: "whole scene" },
  },
} as const satisfies SceneDefinition;
