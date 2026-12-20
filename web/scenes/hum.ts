// Hum: the circle with a voice (docs/sound-component-plan.md). Its sound is a
// component like its disc, moved by the same parameters and behaviours, so
// the picture and the sound are two renderings of one state rather than one
// feeding the other:
//
//   breathing   the disc swells and the hum swells with it
//   a tap       energy: the disc grows and glows; the hum gets louder and brighter,
//               and a chime is plucked an octave above it
//   a hold      heat: the disc shrinks and trembles; the hum drops, darkens and wobbles
//   excitement  a bar of four beats: the hue swings, and the pitch swings with it
//
// Plain data: the circle's definition, with a voice added to its components,
// links and behaviours.

import type { SceneDefinition } from "../../src/scene/index.ts";
import { CIRCLE } from "../entities/circle.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";

const HUMMING_CIRCLE = {
  ...CIRCLE,
  components: {
    ...CIRCLE.components,
    // A warm sawtooth hum on D4, heard as soon as the scene opens (after the
    // first touch, which browsers ask for): high and rich enough for a phone's
    // speaker, filtered soft at rest. Nested in the disc, so the disc's
    // behaviours (breathing, excitement) may move it too.
    voice: {
      kind: "voice",
      parent: "disc",
      properties: {
        level: { rest: 0.5 },
        note: { rest: 62 },
        bright: { rest: 900 },
        wave: { rest: 3 },
      },
    },
    // A chime an octave above the hum, silent until struck: each tap plucks
    // it, at whatever pitch the circle's state gives it then (a hold lowers
    // it with the hum, excitement swings it).
    chime: {
      kind: "voice",
      parent: "disc",
      strikes: ["hit"],
      properties: {
        level: { rest: 0 },
        note: { rest: 74 },
        wave: { rest: 1 },
        bright: { rest: 3200 },
        strike: { rest: 0.75 },
        ring: { rest: 1.4 },
      },
    },
  },
  links: [
    ...CIRCLE.links,
    // Energy: louder and brighter, as the disc grows and glows.
    { from: "energy", to: "voice.level", scale: 0.5 },
    { from: "energy", to: "voice.bright", scale: 4000 },
    { from: "energy", to: "voice.note", scale: 2 },
    // Heat: lower, darker and wobbling, as the disc shrinks and trembles.
    { from: "heat", to: "voice.note", scale: -7 },
    { from: "heat", to: "voice.bright", scale: -450 },
    { from: "heat", to: "voice.wobble", scale: 0.5 },
    // The chime follows the hum down as the circle tenses, and darkens.
    { from: "heat", to: "chime.note", scale: -7 },
    { from: "heat", to: "chime.bright", scale: -1500 },
  ],
  racks: {
    ...CIRCLE.racks,
    // The breath moves the hum's loudness with the disc's size.
    breathing: { ...CIRCLE.racks.breathing, moves: [...CIRCLE.racks.breathing.moves, { to: "voice.level", scale: 0.15 }] },
    // Excited, the pitch swings with the hue: 60 degrees of hue to 3 semitones.
    excitement: { ...CIRCLE.racks.excitement, moves: [...CIRCLE.racks.excitement.moves, { to: "voice.note", scale: 0.05 }, { to: "chime.note", scale: 0.05 }] },
  },
} as const;

export const HUM = {
  inputs: DEFAULT_INPUTS,
  entities: {
    circle: { definition: HUMMING_CIRCLE, racks: ["breathing", "redness", "shake", "excitement"], position: { x: 0, y: 0 } },
  },
} as const satisfies SceneDefinition;
