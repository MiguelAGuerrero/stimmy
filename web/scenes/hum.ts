// Hum: the circle with a voice (docs/sound-component-plan.md). Its sound is a
// component like its disc, moved by the same parameters and behaviours, so
// the picture and the sound are two renderings of one state rather than one
// feeding the other:
//
//   breathing   the disc swells and the hum swells with it
//   a tap       the disc grows and glows; the hum gets louder and brighter,
//               and a chime is plucked an octave above it
//   a hold      the disc shrinks and trembles; the hum drops, darkens and wobbles
//   a drag      the hum is led too: higher to the right, brighter further up
//   excitement  a bar of four beats: the hue swings, and the pitch swings with it
//
// And the hum is seen: the petals round it reach out as far as it is loud.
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
  racks: {
    ...CIRCLE.racks,
    // A tap: louder, brighter and up a tone.
    pulse: { ...CIRCLE.racks.pulse, moves: [...CIRCLE.racks.pulse.moves, { to: "voice.level", scale: 0.5 }, { to: "voice.bright", scale: 4000 }, { to: "voice.note", scale: 2 }] },
    // A hold: down a fifth, darker, with a wobble.
    squeeze: {
      ...CIRCLE.racks.squeeze,
      moves: [...CIRCLE.racks.squeeze.moves, { to: "voice.note", scale: -7 }, { to: "voice.bright", scale: -450 }, { to: "voice.wobble", scale: 0.5 }, { to: "chime.note", scale: -7 }, { to: "chime.bright", scale: -1500 }],
    },
    // The breath moves the hum's loudness with the disc's size.
    breathing: { ...CIRCLE.racks.breathing, moves: [...CIRCLE.racks.breathing.moves, { to: "voice.level", scale: 0.15 }] },
    // Excited, the pitch swings with the hue: 60 degrees of hue to 3 semitones.
    excitement: { ...CIRCLE.racks.excitement, moves: [...CIRCLE.racks.excitement.moves, { to: "voice.note", scale: 0.05 }, { to: "chime.note", scale: 0.05 }] },
    // Led, up to a fifth either way, and brighter toward the top.
    lead: { ...CIRCLE.racks.lead, moves: [...CIRCLE.racks.lead.moves, { to: "voice.note", from: "across", scale: 14 }, { to: "chime.note", from: "across", scale: 14 }, { to: "voice.bright", from: "up", scale: 3000 }] },
    // How loud it is, the petals show.
    sounds: { behaviour: "follows", on: "voice", in: { value: "voice.level" }, moves: [{ to: "corona › petal (each).scale", scale: 0.2 }] },
  },
} as const;

export const HUM = {
  inputs: DEFAULT_INPUTS,
  entities: {
    circle: { definition: HUMMING_CIRCLE, racks: Object.keys(HUMMING_CIRCLE.racks), position: { x: 0, y: 0 } },
  },
} as const satisfies SceneDefinition;
