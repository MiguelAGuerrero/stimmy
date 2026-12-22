// Comets: seven small lights circling, and two effects on the whole picture
// (docs/effects-plan.md): trails, then bloom, so the trails shine too. The
// scene holds seven discs; every streak is the finished picture remembered.
//
//   a tap     energy: the trails are thrown out from the middle, and the light flares
//   a hold    heat: the trails lengthen, and the lights hurry
//   build-up  the lights draw in

import type { EntityDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, PLAYED, PLAYED_PARAMETERS, turning } from "./build.ts";

const LIGHTS = {
  components: {},
  repeats: {
    // Each on an arm of its own, a little further out and in and out by turns, so their paths cross.
    comet: {
      count: 7,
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
        { from: "build", to: "light.x", scale: -40 },
        { from: "energy", to: "light.radius", scale: 4 },
        { from: "@index", to: "light.fill.h", scale: 45 },
      ],
    },
  },
  properties: {},
  nodes: {
    hurry: { op: "multiply", a: "heat", b: 0.2 },
    pace: { op: "add", a: "hurry", b: 0.12 },
    ...turning("round", "pace"),
    ...turning("sway", 0.17),
    spin: { op: "multiply", a: "round", b: 360 },
  },
  links: [],
  feeds: PLAYED,
  exposes: { properties: [], events: {}, parameters: PLAYED_PARAMETERS },
} as const satisfies EntityDefinition;

const WHOLE = {
  effects: {
    trails: { kind: "trails", properties: { length: { rest: 0.35 } } },
    bloom: { kind: "bloom" },
  },
  properties: {},
  nodes: {},
  links: [
    { from: "heat", to: "trails.length", scale: 1.2 },
    { from: "energy", to: "trails.drift", scale: 1 },
    { from: "energy", to: "bloom.amount", scale: 0.6 },
  ],
  feeds: PLAYED,
  exposes: { properties: [], events: {}, parameters: PLAYED_PARAMETERS },
} as const satisfies EntityDefinition;

export const COMETS = {
  inputs: DEFAULT_INPUTS,
  root: "scene",
  entities: {
    lights: { definition: LIGHTS, racks: [], position: { x: 0, y: 0 } },
    scene: { definition: WHOLE, racks: [], position: { x: 0, y: 0 }, label: "whole scene" },
  },
} as const satisfies SceneDefinition;
