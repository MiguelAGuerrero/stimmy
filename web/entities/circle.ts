// The circle: one entity, written as plain data and nothing else. It holds no
// code: presets, phases and racks are named with their settings, and the
// scene module builds them (`instantiate` in src/scene/entity.ts, with the
// library's registry, LIBRARY).
//
//   components  what it is made of: a disc, and a ring around it as a halo;
//               each gives it properties ("disc.radius") the renderer draws
//   parameters  what it reacts to: energy, heat, size and beat (in exposes)
//   nodes       a gate on its beat, announced as "hit"
//   links       how much each parameter and node moves each property
//   feeds       by default, what gives its parameters from the scene's
//               inputs: a tap pulses its energy, a hold builds its heat
//   racks       its behaviours, from the library, added to the disc:
//               breathing, redness, shake and excitement (its mood)
//   exposes     its surface: all the rest of the scene may use
//
// Its mood is not readable from outside; entering and leaving excitement are
// announced as events.
//
// The colours are numbers in OKLCH. Its rest is a soft blue (l 0.812, c 0.086,
// h 258.2). Redness mixes it toward pure red (#ff0000), whatever
// else has moved it: l 0.628, c 0.258, and hue 29.2 written as 389.2, so it
// turns the short way, through purple. The numbers are hexToOklch("#ff0000")
// from web/render/colour.ts, checked by a test.

import type { EntityDefinition } from "../../src/scene/index.ts";

export const CIRCLE = {
  // What it is made of (src/library/components.ts): each component's kind
  // says what properties it has, with their types, rests and ranges; only
  // what differs is written here.
  components: {
    // A filled circle. Its fill rests a soft blue.
    disc: {
      kind: "disc",
      properties: {
        // CSS pixels.
        radius: { rest: 80, range: { min: 20, max: 160 } },
      },
    },
    // Its glow: nested in the disc and anchored at its edge, it lightens the
    // disc and fades outward from the edge, however the disc grows.
    glow: {
      kind: "glow",
      parent: "disc",
      anchor: "edge",
      properties: {
        // The rate limit stands in for a safety rule: no link can make it flash.
        strength: { rest: 0, range: { min: 0, max: 1 }, maxRate: 4 },
      },
    },
    // A faint outline just outside the disc, seen only when it is lively.
    // Nested in the disc and anchored at its edge: it moves with the disc,
    // and its radius is how far beyond the disc's edge it is.
    halo: {
      kind: "ring",
      parent: "disc",
      anchor: "edge",
      properties: {
        // 24 px beyond the disc's edge, however the disc grows.
        radius: { rest: 24, range: { min: 0, max: 1000 } },
        alpha: { rest: 0, range: { min: 0, max: 0.6 }, maxRate: 4 },
      },
    },
  },
  properties: {},
  nodes: {
    // A beat it was given, announced as "hit".
    beatGate: { preset: "gate", input: "beat" },
  },
  // What each parameter looks like.
  links: [
    { from: "energy", to: "disc.radius", scale: 40 },
    { from: "energy", to: "glow.strength", scale: 1 },
    { from: "heat", to: "disc.radius", scale: -40 },
    { from: "heat", to: "glow.strength", scale: 0.9 },
    { from: "size", to: "disc.radius", scale: 20 },
    // The halo shows with energy.
    { from: "energy", to: "halo.alpha", scale: 0.6 },
  ],
  // What feeds its parameters by default, from the scene's inputs: placed
  // with it, and replaceable by the scene (docs/expressions-plan.md).
  feeds: {
    about: "a tap pulses its energy, as hard as the tap; the amount slider adds to it; a hold builds its heat",
    // One simple expression per input: the richness comes from how the
    // inputs are played (their timing and intensity), not from here.
    nodes: {
      hitGate: { preset: "gate", input: "hit" },
      // A tap: a quick rise and fall, as high as the tap is hard.
      pulse: { expression: "pulse", in: { beat: "hitGate.on", height: "hit" } },
      // The amount slider adds to it.
      lively: { op: "add", a: "pulse.amount", b: "expression" },
      // A hold: heat builds slowly, and on release springs back past calm.
      swell: { expression: "swell", in: { hold: "note" } },
      struck: { op: "multiply", a: "hit", b: 1 },
    },
    gives: { energy: "lively", heat: "swell.amount", beat: "struck" },
  },
  // Its behaviours: library behaviours (src/library/expressions) added to
  // the disc, each with what drives it and what it moves, the disc or what
  // hangs off it. Assigned and removed as racks.
  racks: {
    // A mapping (docs/mappings-plan.md): a build-up, from the slider or any
    // sound that marks one, sets the disc's size and colour at once: from
    // its rest at 0 to 135 px and red at 1, eased over 0.1 s. Breathing and
    // the rest act on top of it.
    rise: {
      map: "mod",
      shape: "level",
      mode: "set",
      glide: 0.1,
      targets: [
        { to: "disc.radius", from: 80, at: 135 },
        { to: "disc.fill.l", from: 0.812, at: 0.66 },
        { to: "disc.fill.c", from: 0.086, at: 0.2 },
        { to: "disc.fill.h", from: 258.2, at: 385 },
      ],
    },
    // One slow cycle every 4.5 seconds: the circle swells 6.4 px and glows a little.
    breathing: {
      behaviour: "breathes",
      on: "disc",
      knobs: { period: 4.5 },
      moves: [{ to: "disc.radius", scale: 6.4 }, { to: "glow.strength", scale: 0.12 }],
    },
    // Red while the disc, as drawn, is bigger than 115 px: every colour eases
    // toward red over 0.3 s, and back.
    redness: {
      behaviour: "tint",
      on: "disc",
      in: { value: "disc.radius" },
      knobs: { line: 115, duration: 0.3, curve: "easeInOut" },
      moves: [
          { to: "disc.fill.l", blend: "mix", toward: 0.6279553606145516 },
          { to: "disc.fill.c", blend: "mix", toward: 0.2576833077361567 },
          { to: "disc.fill.h", blend: "mix", toward: 389.2338851923426 },
          { to: "glow.fill.l", blend: "mix", toward: 0.6279553606145516 },
          { to: "glow.fill.c", blend: "mix", toward: 0.2576833077361567 },
          { to: "glow.fill.h", blend: "mix", toward: 389.2338851923426 },
          { to: "halo.fill.l", blend: "mix", toward: 0.6279553606145516 },
          { to: "halo.fill.c", blend: "mix", toward: 0.2576833077361567 },
          { to: "halo.fill.h", blend: "mix", toward: 389.2338851923426 },
      ],
    },
    // Heat makes it tremble: a quick shake, from nothing when calm to 2 px
    // either way when fully tense.
    shake: {
      behaviour: "tremble",
      on: "disc",
      in: { by: "heat" },
      knobs: { period: 0.16 },
      moves: [{ to: "disc.radius", scale: 4 }],
    },
    // Its mood. A detection is a beat that completes four evenly spaced
    // beats (a bar of 4/4). Then the hue swings 60 degrees either way, one
    // full swing every two beats, until 3 s pass without one; then it settles.
    excitement: {
      behaviour: "swing",
      on: "disc",
      in: { beat: "beat" },
      knobs: { depth: 60, lapse: 3, settle: 0.4 },
      moves: [{ to: "disc.fill.h" }, { to: "glow.fill.h" }, { to: "halo.fill.h" }],
      events: {
        // A beat that completes a steady bar of four, carrying the tempo.
        beat: { when: "excitement.detected", carry: { tempo: "excitement.tempo" } },
        // A beat while excited, carrying the radius and the colour (l, c, h).
        "excited hit": { when: "excitement.excitedBeat", carry: { from: "disc.radius", l: "disc.fill.l", c: "disc.fill.c", h: "disc.fill.h" } },
        // It has just become excited, carrying the tempo.
        excited: { when: "excitement.excited", carry: { tempo: "excitement.tempo" } },
        // It has just begun to settle back.
        calming: { when: "excitement.calming" },
      },
    },
  },
  exposes: {
    // Properties of its own besides its components' (which it exposes all of).
    properties: [],
    // A hit landed, carrying the circle's radius at that moment.
    events: { hit: { when: "beatGate.on", carry: { from: "disc.radius" } } },
    // The named values it reacts to. Its feeds give them from the scene's
    // inputs; a slider or a route can give them too.
    parameters: {
      energy: { min: 0, max: 1, about: "how lively it is: it swells and glows" },
      heat: { min: -1, max: 1, about: "how tense it is: it shrinks, trembles and glows; below 0 it springs out" },
      size: { min: -1, max: 1, about: "how big it sits" },
      beat: { min: 0, max: 1, about: "a beat landed: counted for its mood" },
    },
  },
} as const satisfies EntityDefinition;

/** The racks the circle can have, by name. */
export type CircleRack = keyof typeof CIRCLE.racks;
