// The circle: one component, described as plain data. Its properties are what
// the renderer draws; its nodes are what it does with its inputs; its links say
// how much each moves each property. Two behaviours can be assigned to it:
// breathing, from the library, and excitement, its own mood. `circleWith`
// builds the circle with the ones chosen.
//
// What the rest of the scene may use is its surface (`exposes`): the
// properties it is drawn with, and the events it announces. Its mood is not
// readable from outside; entering and leaving excitement are announced.

import type { Envelope, Patch } from "../src/link.ts";
import type { Node, Ref } from "../src/graph.ts";
import { adsr, countWithin, gate, hold, ramp, steadyBeat, transition, wobble } from "../src/presets/index.ts";
import { breathing, drive, type Behaviour, type Drives } from "../src/behaviour.ts";
import { assemble, type Component } from "../src/component.ts";
import { colourChange, hexToOklch } from "./colour.ts";

const PULSE: Envelope = {
  attack: { duration: 0.06, curve: "easeOut" },
  decay: { duration: 0.45, curve: "easeOut" },
  sustain: 0,
  release: { duration: 0.45, curve: "easeOut" },
};

/** The circle's resting colour, a soft blue, and red, both as OKLCH. */
export const BLUE = { l: 0.812, c: 0.086, h: 258.2 };
const RED = hexToOklch("#ff0000");
/** Blue to red: hue turns the short way, through purple, not through green. */
const TO_RED = colourChange(BLUE, RED);
/** Red above this radius, in CSS pixels. */
const BIG = 115;

const PRESS = { on: "pressGate.on", off: "pressGate.off" };
const TAP = { on: "tapGate.on", off: "tapGate.off" };

/** The circle with no behaviours assigned. */
export const circleBase: Patch = {
  properties: {
    // CSS pixels.
    radius: { rest: 80, range: { min: 20, max: 160 } },
    // The rate limit stands in for a safety rule: no link can make it flash.
    glow: { rest: 0, range: { min: 0, max: 1 }, maxRate: 4 },
    // The fill colour in OKLCH, one property per channel. Hue has no range: it
    // goes round a circle, and the renderer reads it that way.
    "fill.l": { rest: BLUE.l, range: { min: 0, max: 1 } },
    "fill.c": { rest: BLUE.c, range: { min: 0, max: 0.37 } },
    "fill.h": { rest: BLUE.h },
  },
  // Every node below is a preset that expands into primitives.
  nodes: {
    // One gate per button, shared by everything the button drives.
    ...gate("pressGate", "press"),
    ...gate("tapGate", "tap"),
    // Anticipation and drop: holding slowly compresses the circle and builds its
    // glow; releasing cuts the build and springs it back out past rest. The two
    // envelopes differ in shape, so they stay separate.
    // While held at full compression it trembles, to show the tension.
    ...adsr("buildAndSpring", PRESS, {
      attack: { duration: 2.5, curve: "easeOut" }, sustain: 1, release: { duration: 0.8, curve: "elasticOut" },
    }, { sustain: wobble(1, 0.05, 0.16) }),
    ...adsr("buildAndFade", PRESS, {
      attack: { duration: 2.5, curve: "easeIn" }, sustain: 1, release: { duration: 0.25, curve: "easeOut" },
    }),
    // A pulse: sustain 0, so it rises and returns whether the tap is short or
    // held. One envelope, shared by radius and glow.
    ...adsr("pulse", TAP, PULSE),
    // History: the last four taps. Taps less than 1.2 seconds apart build on
    // each other: every recent tap beyond the first makes the pulse bigger.
    taps: { op: "history", when: "tapGate.on", size: 4 },
    ...countWithin("flurry", "taps", 4, 1.2),
    "flurry.extra": { op: "add", a: "flurry", b: -1 },
    "flurry.clamped": { op: "clamp", x: "flurry.extra", min: 0, max: 3 },
    burst: { op: "multiply", a: "pulse", b: "flurry.clamped" },
    // A derived state: big while the radius, as drawn, is above BIG. It reads
    // the radius property itself, after its range.
    big: { op: "compare", a: "radius", test: ">", b: BIG },
    // Fades in and out over 0.3 seconds, and drives every colour channel.
    ...transition("redness", "big", 0.3, "easeInOut"),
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
    { from: "redness", to: "fill.l", scale: TO_RED.l },
    { from: "redness", to: "fill.c", scale: TO_RED.c },
    { from: "redness", to: "fill.h", scale: TO_RED.h },
  ],
};

/** The behaviours the circle can have, by name. */
export const CIRCLE_BEHAVIOURS = {
  // One slow cycle every 4.5 seconds: the circle swells 6.4 px and glows a little.
  breathing: breathing("breath", { period: 4.5, drives: { radius: 6.4, glow: 0.12 } }),
  // A tap that completes four evenly spaced taps (a bar of 4/4) enters
  // "excited", where the hue swings 60 degrees either way in time with the
  // beat. Excited ends 3 seconds after the last detection, then settles back.
  excitement: excitement("mood", { taps: "taps", tapOn: "tapGate.on", drives: { "fill.h": 1 } }),
} satisfies Record<string, Behaviour>;

export type CircleBehaviour = keyof typeof CIRCLE_BEHAVIOURS;

/** The circle with no behaviours: its patch, and the surface it shows the scene. */
const circleAlone: Component = {
  patch: circleBase,
  exposes: {
    // Everything the renderer draws it with.
    properties: ["radius", "glow", "fill.l", "fill.c", "fill.h"],
    // A tap landed, carrying the circle's radius at that moment.
    events: { tap: { when: "tapGate.on", carry: { from: "radius" } } },
  },
};

/** The circle with the named behaviours assigned. */
export function circleWith(names: readonly CircleBehaviour[]): Component {
  return assemble(circleAlone, names.map((name) => CIRCLE_BEHAVIOURS[name]));
}

// ---------------------------------------------------------------- the circle's states

/**
 * Excitement: the circle's mood (`excitedState`) driving `drives`. It
 * announces:
 *
 *   beat         a tap that completes a steady bar of four, carrying the tempo
 *   excited tap  a tap while excited, carrying the radius
 *   excited      the mood has just become excited, carrying the tempo
 *   calming      the mood has just begun to settle back
 *
 * "id=excited" reads 1 while the group is in that phase; a gate on it gives
 * the steps it is entered.
 */
function excitement(
  id: string,
  { drives, ...options }: { taps: string; tapOn: Ref; depth?: number; lasts?: number; drives: Drives },
): Behaviour {
  return {
    nodes: {
      ...excitedState(id, options),
      excitedTap: { op: "multiply", a: options.tapOn, b: `${id}=excited` },
      ...gate(`${id}.isExcited`, `${id}=excited`),
      ...gate(`${id}.isSettling`, `${id}=settle`),
    },
    links: drive(id, drives),
    events: {
      beat: { when: `${id}.detected`, carry: { tempo: `${id}.beat` } },
      "excited tap": { when: "excitedTap", carry: { from: "radius" } },
      excited: { when: `${id}.isExcited.on`, carry: { tempo: `${id}.beat` } },
      calming: { when: `${id}.isSettling.on` },
    },
  };
}

/**
 * `id`: a group with phases calm, excited and settle; its value is a hue
 * offset in degrees, 0 while calm.
 *
 * A detection is a tap (`tapOn`) that completes a steady bar in `taps`. It
 * moves calm (or settle) to excited, where the hue swings `depth` degrees
 * either way, one full swing every two beats of the detected tempo. Excited
 * ends `lasts` seconds after the last detection, and settle eases the hue back
 * to 0.
 *
 * Also: `id.detected` (1 on a detecting tap), `id.beat` (seconds, latched at
 * the last detection), `id.since` (seconds since it, up to `lasts`).
 */
export function excitedState(
  id: string,
  { taps, tapOn, depth = 60, lasts = 3 }: { taps: string; tapOn: Ref; depth?: number; lasts?: number },
): Record<string, Node> {
  return {
    ...steadyBeat(`${id}.rhythm`, taps),
    [`${id}.detected`]: { op: "multiply", a: tapOn, b: `${id}.rhythm` },
    [`${id}.beat`]: { op: "latch", value: `${id}.rhythm.interval`, when: `${id}.detected`, initial: 0.5 },
    [`${id}.swing`]: { op: "multiply", a: `${id}.beat`, b: 2 },
    [`${id}.since`]: { op: "age", reset: `${id}.detected`, limit: lasts },
    ...gate(`${id}.lapsed`, `${id}.since`, lasts - 1e-9),
    [id]: {
      op: "group",
      start: "calm",
      phases: {
        calm: hold(0),
        excited: wobble(0, depth, `${id}.swing`),
        settle: ramp(0, { duration: 0.4, curve: "easeOut" }),
      },
      switches: [
        { from: ["calm", "settle"], when: `${id}.detected`, to: "excited" },
        { from: "excited", when: `${id}.lapsed.on`, to: "settle" },
        { from: "settle", when: "done", to: "calm" },
      ],
    },
  };
}
