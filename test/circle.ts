// The circle as it was until step 343, kept as what the tests hold the engine
// and the editor by: its own scene has moved on (web/entities/circle.ts).
//
// The circle: one entity, written as plain data and nothing else. It holds no
// code: presets, phases and racks are named with their settings, and the
// scene module builds them (`instantiate` in src/scene/entity.ts, with the
// library's registry, LIBRARY).
//
//   components  what it is made of: a disc, and a ring around it as a halo;
//               each gives it properties ("disc.radius") the renderer draws
//   arrangements  four beads round it, one lit by each tap in turn: the bar
//               of four beats that excites it, seen as it is counted
//   nodes       a gate on a tap, announced as "hit"
//   racks       its expressions, from the library, each with what plays it and
//               what it moves: pulse (a tap), squeeze (a hold), breathing,
//               redness, shake and excitement (its mood), and the beads' count and hug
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

import type { EntityDefinition, SceneDefinition } from "../src/scene/index.ts";
import { RING } from "../web/entities/ring.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";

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
  arrangements: {
    // The bar, counted: four beads from the top, clockwise. A tap reaches one
    // of them, the next each time (`along: "next"`).
    beads: {
      count: 4,
      steps: [{ use: "ring", knobs: { radius: 118, start: 0.75 } }],
      path: { scale: 0.5 },
      each: { bead: { kind: "disc", properties: { radius: 5, opacity: 0.22 } } },
      reach: { hit: { strength: { along: "next", points: [{ at: 0, value: 1, curve: "step" }, { at: 0.1, value: 0 }] } } },
    },
  },
  properties: {},
  nodes: {
    // A tap, announced as "hit".
    beatGate: { preset: "gate", input: "hit" },
  },
  links: [],
  // Its behaviours: library behaviours (src/library/expressions) added to
  // the disc, each with what drives it and what it moves, the disc or what
  // hangs off it. Assigned and removed as racks.
  racks: {
    // A tap: it swells and glows, and its halo shows, as much as the tap is
    // hard; the amount slider holds it there.
    pulse: {
      behaviour: "pulse",
      on: "disc",
      in: { beat: "hit", base: "expression" },
      moves: [{ to: "disc.radius", scale: 40 }, { to: "glow.strength", scale: 1 }, { to: "halo.alpha", scale: 0.6 }],
    },
    // A hold: it tightens slowly and glows, and on release springs back past
    // calm.
    squeeze: {
      behaviour: "swell",
      on: "disc",
      in: { hold: "note" },
      moves: [{ to: "disc.radius", scale: -40 }, { to: "glow.strength", scale: 0.9 }],
    },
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
    // The squeeze makes it tremble: a quick shake, from nothing when let go to
    // 2 px either way when fully squeezed.
    shake: {
      behaviour: "tremble",
      on: "disc",
      in: { by: "squeeze.amount" },
      knobs: { period: 0.16 },
      moves: [{ to: "disc.radius", scale: 4 }],
    },
    // A tap lights a bead, and it fades slowly: four in a steady row are all
    // still lit as the last lands, and that is what excites it.
    count: {
      behaviour: "pulse",
      on: "beads (path)",
      in: { beat: "hit" },
      knobs: { rise: 0.05, fall: 5 },
      moves: [{ to: "beads › bead (each).opacity", scale: 0.78 }, { to: "beads › bead (each).scale", scale: 0.7 }],
    },
    // The beads keep outside the disc, drawn in and pushed out with it.
    hug: {
      behaviour: "follows",
      on: "beads (path)",
      in: { value: "disc.radius" },
      // At its rest, 80 px, the path is as it is: its own scale is 0.5, and this gives the rest.
      moves: [{ to: "beads (path).scale", scale: 0.00625 }],
    },
    // Its mood. A detection is a beat that completes four evenly spaced
    // beats (a bar of 4/4). Then the hue swings 60 degrees either way, and the
    // beads turn with it, one full swing every two beats, until 3 s pass
    // without one; then it settles.
    excitement: {
      behaviour: "swing",
      on: "disc",
      in: { beat: "hit" },
      knobs: { depth: 60, lapse: 3, settle: 0.4 },
      moves: [{ to: "disc.fill.h" }, { to: "glow.fill.h" }, { to: "halo.fill.h" }, { to: "beads › bead (each).fill.h" }, { to: "beads (path).angle", scale: 0.75 }],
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
  },
} as const satisfies EntityDefinition;

/** The racks the circle can have, by name. */
export type CircleRack = keyof typeof CIRCLE.racks;

/** The page's scene as it was: that circle, and the ring it sends out. */
export const SCENE = {
  // The inputs it defines: the six defaults, as data (docs/signals-plan.md).
  inputs: DEFAULT_INPUTS,
  entities: {
    // At the centre of the scene.
    circle: { definition: CIRCLE, racks: ["pulse", "squeeze", "rise", "breathing", "redness", "shake", "count", "hug", "excitement"], position: { x: 0, y: 0 } },
  },
  templates: {
    // Four rings at most at once, each live for a second, centred on the
    // entity that spawned it, and following it.
    ring: { definition: RING, racks: [], position: { x: 0, y: 0 }, size: 4, life: 1 },
  },
  routes: [
    // A hit while excited sends a ring out from the circle's edge. The event
    // carries the circle's radius as "from", the ring's starting radius.
    { from: "circle", on: "excited hit", spawn: "ring" },
  ],
} as const satisfies SceneDefinition;
