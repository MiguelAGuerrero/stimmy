// The circle: one entity, written as plain data and nothing else. It holds no
// code: presets, phases and racks are named with their settings, and the
// scene module builds them (`instantiate` in src/scene/entity.ts, with the
// library's registry, LIBRARY).
//
//   properties  what the renderer draws it with
//   parameters  what it reacts to: energy, heat, size and beat (in exposes)
//   nodes       what it does with them: its tremble, and red when big
//   links       how much each parameter and node moves each property
//   feeds       by default, what gives its parameters from the scene's
//               inputs: a tap pulses its energy, a hold builds its heat
//   racks  what can be assigned to it: breathing, from the library, and
//               excitement, its own mood
//   exposes     its surface: all the rest of the scene may use
//
// Its mood is not readable from outside; entering and leaving excitement are
// announced as events.
//
// The colours are numbers in OKLCH. Its rest is a soft blue (l 0.812, c 0.086,
// h 258.2). The redness links move it to pure red (#ff0000) with the hue
// turning the short way, through purple: the numbers are
// colourChange(blue, red) from web/render/colour.ts, checked by a test.

import type { EntityDefinition } from "../../src/scene/index.ts";

export const CIRCLE = {
  // Drawn as a disc: a filled circle with a halo of glow (web/render/shapes.ts).
  shape: "disc",
  properties: {
    // CSS pixels.
    radius: { rest: 80, range: { min: 20, max: 160 } },
    // The rate limit stands in for a safety rule: no link can make it flash.
    glow: { rest: 0, range: { min: 0, max: 1 }, maxRate: 4 },
    // The fill colour in OKLCH, one property per channel. Hue has no range: it
    // goes round a circle, and the renderer reads it that way.
    "fill.l": { rest: 0.812, range: { min: 0, max: 1 } },
    "fill.c": { rest: 0.086, range: { min: 0, max: 0.37 } },
    "fill.h": { rest: 258.2 },
  },
  nodes: {
    // A beat it was given: counted for its mood, and announced as "hit".
    beatGate: { preset: "gate", input: "beat" },
    hits: { op: "history", when: "beatGate.on", size: 4 },
    // Heat makes it tremble: a quick shake, from nothing when calm to 2 px
    // either way when fully tense. The shake's clock rests while it is calm.
    "shake.calm": { op: "compare", a: "heat", test: "<=", b: 0 },
    "shake.clock": { op: "age", reset: "shake.calm" },
    "shake.cycles": { op: "divide", a: "shake.clock", b: 0.16 },
    "shake.wave": { op: "wave", x: "shake.cycles", shape: "sine" },
    "shake.centred": { op: "add", a: "shake.wave", b: -0.5 },
    "shake.tense": { op: "clamp", x: "heat", min: 0, max: 1 },
    shake: { op: "multiply", a: "shake.centred", b: "shake.tense" },
    // Big while the radius, as drawn, is above 115 px. It reads the radius
    // property itself, after its range.
    big: { op: "compare", a: "radius", test: ">", b: 115 },
    // Fades in and out over 0.3 seconds, and drives every colour channel.
    redness: { preset: "transition", input: "big", duration: 0.3, curve: "easeInOut" },
  },
  // What each parameter looks like.
  links: [
    { from: "energy", to: "radius", scale: 40 },
    { from: "energy", to: "glow", scale: 1 },
    { from: "heat", to: "radius", scale: -40 },
    { from: "heat", to: "glow", scale: 0.9 },
    { from: "shake", to: "radius", scale: 4 },
    { from: "size", to: "radius", scale: 20 },
    { from: "redness", to: "fill.l", scale: -0.18404463938544846 },
    { from: "redness", to: "fill.c", scale: 0.17168330773615673 },
    { from: "redness", to: "fill.h", scale: 131.0338851923426 },
  ],
  // What feeds its parameters by default, from the scene's inputs: placed
  // with it, and replaceable by the scene (docs/expressions-plan.md).
  feeds: {
    about: "a tap pulses its energy, a hold builds its heat, a beat is counted",
    nodes: {
      hitGate: { preset: "gate", input: "hit" },
      noteGate: { preset: "gate", input: "note" },
      // A tap: a quick rise and fall of energy.
      pulse: { expression: "pulse", in: { beat: "hitGate.on" } },
      // Taps less than 1.2 seconds apart build on each other: every recent tap
      // beyond the first makes the pulse bigger.
      hits: { op: "history", when: "hitGate.on", size: 4 },
      flurry: { preset: "countWithin", from: "hits", size: 4, seconds: 1.2 },
      "flurry.extra": { op: "add", a: "flurry", b: -1 },
      "flurry.clamped": { op: "clamp", x: "flurry.extra", min: 0, max: 3 },
      burst: { op: "multiply", a: "pulse.amount", b: "flurry.clamped" },
      "lively.pulse": { op: "multiply", a: "pulse.amount", b: 0.7 },
      "lively.burst": { op: "multiply", a: "burst", b: 0.35 },
      "lively.both": { op: "add", a: "lively.pulse", b: "lively.burst" },
      // The expression slider adds to it.
      lively: { op: "add", a: "lively.both", b: "expression" },
      // A hold: heat builds slowly, and on release springs back past calm.
      hold: {
        preset: "adsr",
        trigger: { on: "noteGate.on", off: "noteGate.off" },
        attack: { duration: 2.5, curve: "easeOut" },
        sustain: 1,
        release: { duration: 0.8, curve: "elasticOut" },
      },
      // The mod slider makes it smaller.
      smaller: { op: "multiply", a: "mod", b: -1 },
      struck: { op: "multiply", a: "hit", b: 1 },
    },
    gives: { energy: "lively", heat: "hold", size: "smaller", beat: "struck" },
  },
  racks: {
    // One slow cycle every 4.5 seconds: the circle swells 6.4 px and glows a little.
    breathing: { rack: "breathing", about: "swells and glows every 4.5 s", id: "breath", period: 4.5, drives: { radius: 6.4, glow: 0.12 } },
    // The circle's mood. A detection is a hit that completes four evenly spaced
    // hits (a bar of 4/4). It enters "excited", where the hue swings 60 degrees
    // either way, one full swing every two beats of the detected tempo. Excited
    // ends 3 seconds after the last detection, then the hue settles back.
    excitement: {
      about: "a steady beat of four hits swings the hue",
      nodes: {
        "mood.rhythm": { preset: "steadyBeat", from: "hits" },
        "mood.detected": { op: "multiply", a: "beatGate.on", b: "mood.rhythm" },
        // The beat in seconds, latched at the last detection; two beats a swing.
        "mood.beat": { op: "latch", value: "mood.rhythm.interval", when: "mood.detected", initial: 0.5 },
        "mood.swing": { op: "multiply", a: "mood.beat", b: 2 },
        // Seconds since the last detection, up to 3; lapsed as it reaches 3.
        "mood.since": { op: "age", reset: "mood.detected", limit: 3 },
        "mood.lapsed": { preset: "gate", input: "mood.since", threshold: 2.999999999 },
        // The mood's value is a hue offset in degrees, 0 while calm.
        mood: {
          initial: "calm",
          states: {
            calm: { phase: { phase: "hold", value: 0 }, on: { "mood.detected": "excited" } },
            excited: { phase: { phase: "wobble", value: 0, depth: 60, period: "mood.swing" }, on: { "mood.lapsed.on": "settle" } },
            settle: {
              phase: { phase: "ramp", to: 0, duration: 0.4, curve: "easeOut" },
              on: { "mood.detected": "excited", done: "calm" },
            },
          },
        },
        // "mood=excited" reads 1 while the mood is in that state; a gate on it
        // gives the steps it is entered.
        excitedHit: { op: "multiply", a: "beatGate.on", b: "mood=excited" },
        "mood.isExcited": { preset: "gate", input: "mood=excited" },
        "mood.isSettling": { preset: "gate", input: "mood=settle" },
      },
      links: [{ from: "mood", to: "fill.h", scale: 1 }],
      events: {
        // A hit that completes a steady bar of four, carrying the tempo.
        beat: { when: "mood.detected", carry: { tempo: "mood.beat" } },
        // A hit while excited, carrying the radius and the colour (l, c, h).
        "excited hit": { when: "excitedHit", carry: { from: "radius", l: "fill.l", c: "fill.c", h: "fill.h" } },
        // The mood has just become excited, carrying the tempo.
        excited: { when: "mood.isExcited.on", carry: { tempo: "mood.beat" } },
        // The mood has just begun to settle back.
        calming: { when: "mood.isSettling.on" },
      },
    },
  },
  exposes: {
    // Everything the renderer draws it with.
    properties: ["radius", "glow", "fill.l", "fill.c", "fill.h"],
    // A hit landed, carrying the circle's radius at that moment.
    events: { hit: { when: "beatGate.on", carry: { from: "radius" } } },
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
