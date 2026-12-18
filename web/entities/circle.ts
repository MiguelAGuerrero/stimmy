// The circle: one entity, written as plain data and nothing else. It holds no
// code: presets, phases and behaviours are named with their settings, and the
// scene module builds them (`instantiate` in src/scene/entity.ts, with the
// library's registry, LIBRARY).
//
//   properties  what the renderer draws it with
//   nodes       what it does with its inputs (press, tap, loudness, charge)
//   links       how much each node moves each property
//   behaviours  what can be assigned to it: breathing, from the library, and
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
    // One gate per button, shared by everything the button drives.
    pressGate: { preset: "gate", input: "press" },
    tapGate: { preset: "gate", input: "tap" },
    // Anticipation and drop: holding slowly compresses the circle and builds its
    // glow; releasing cuts the build and springs it back out past rest. While
    // held at full compression it trembles, to show the tension.
    buildAndSpring: {
      preset: "adsr",
      trigger: { on: "pressGate.on", off: "pressGate.off" },
      attack: { duration: 2.5, curve: "easeOut" },
      sustain: 1,
      release: { duration: 0.8, curve: "elasticOut" },
      sustainPhase: { phase: "wobble", value: 1, depth: 0.05, period: 0.16 },
    },
    buildAndFade: {
      preset: "adsr",
      trigger: { on: "pressGate.on", off: "pressGate.off" },
      attack: { duration: 2.5, curve: "easeIn" },
      sustain: 1,
      release: { duration: 0.25, curve: "easeOut" },
    },
    // A pulse: sustain 0, so it rises and returns whether the tap is short or
    // held. One envelope, shared by radius and glow.
    pulse: {
      preset: "adsr",
      trigger: { on: "tapGate.on", off: "tapGate.off" },
      attack: { duration: 0.06, curve: "easeOut" },
      decay: { duration: 0.45, curve: "easeOut" },
      sustain: 0,
      release: { duration: 0.45, curve: "easeOut" },
    },
    // History: the last four taps. Taps less than 1.2 seconds apart build on
    // each other: every recent tap beyond the first makes the pulse bigger.
    taps: { op: "history", when: "tapGate.on", size: 4 },
    flurry: { preset: "countWithin", from: "taps", size: 4, seconds: 1.2 },
    "flurry.extra": { op: "add", a: "flurry", b: -1 },
    "flurry.clamped": { op: "clamp", x: "flurry.extra", min: 0, max: 3 },
    burst: { op: "multiply", a: "pulse", b: "flurry.clamped" },
    // Big while the radius, as drawn, is above 115 px. It reads the radius
    // property itself, after its range.
    big: { op: "compare", a: "radius", test: ">", b: 115 },
    // Fades in and out over 0.3 seconds, and drives every colour channel.
    redness: { preset: "transition", input: "big", duration: 0.3, curve: "easeInOut" },
  },
  links: [
    { from: "loudness", to: "radius", scale: 40 },
    { from: "loudness", to: "glow", scale: 1 },
    { from: "charge", to: "radius", scale: -20 },
    { from: "buildAndSpring", to: "radius", scale: -40 },
    { from: "buildAndFade", to: "glow", scale: 0.9 },
    { from: "pulse", to: "radius", scale: 28 },
    { from: "pulse", to: "glow", scale: 0.4 },
    { from: "burst", to: "radius", scale: 14 },
    { from: "burst", to: "glow", scale: 0.1 },
    { from: "redness", to: "fill.l", scale: -0.18404463938544846 },
    { from: "redness", to: "fill.c", scale: 0.17168330773615673 },
    { from: "redness", to: "fill.h", scale: 131.0338851923426 },
  ],
  behaviours: {
    // One slow cycle every 4.5 seconds: the circle swells 6.4 px and glows a little.
    breathing: { behaviour: "breathing", about: "swells and glows every 4.5 s", id: "breath", period: 4.5, drives: { radius: 6.4, glow: 0.12 } },
    // The circle's mood. A detection is a tap that completes four evenly spaced
    // taps (a bar of 4/4). It enters "excited", where the hue swings 60 degrees
    // either way, one full swing every two beats of the detected tempo. Excited
    // ends 3 seconds after the last detection, then the hue settles back.
    excitement: {
      about: "a steady beat of four taps swings the hue",
      nodes: {
        "mood.rhythm": { preset: "steadyBeat", from: "taps" },
        "mood.detected": { op: "multiply", a: "tapGate.on", b: "mood.rhythm" },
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
        excitedTap: { op: "multiply", a: "tapGate.on", b: "mood=excited" },
        "mood.isExcited": { preset: "gate", input: "mood=excited" },
        "mood.isSettling": { preset: "gate", input: "mood=settle" },
      },
      links: [{ from: "mood", to: "fill.h", scale: 1 }],
      events: {
        // A tap that completes a steady bar of four, carrying the tempo.
        beat: { when: "mood.detected", carry: { tempo: "mood.beat" } },
        // A tap while excited, carrying the radius and the colour (l, c, h).
        "excited tap": { when: "excitedTap", carry: { from: "radius", l: "fill.l", c: "fill.c", h: "fill.h" } },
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
    // A tap landed, carrying the circle's radius at that moment.
    events: { tap: { when: "tapGate.on", carry: { from: "radius" } } },
    // What it can be given, each from 0 to 1. A page gives tap and press by
    // gesture, and the others by slider.
    inputs: {
      loudness: { min: 0, max: 1 },
      charge: { min: 0, max: 1 },
      tap: { min: 0, max: 1 },
      press: { min: 0, max: 1 },
    },
  },
} as const satisfies EntityDefinition;

/** The behaviours the circle can have, by name. */
export type CircleBehaviour = keyof typeof CIRCLE.behaviours;
