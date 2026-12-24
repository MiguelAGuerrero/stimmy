// The circle: one entity, written as plain data and nothing else. It holds no
// code: presets, phases and racks are named with their settings, and the
// scene module builds them (`instantiate` in src/scene/entity.ts, with the
// library's registry, LIBRARY).
//
//   components  what it is made of: a disc, and a ring around it as a halo;
//               each gives it properties ("disc.radius") the renderer draws.
//               Clipped inside the disc, what makes it round: a light, a
//               shade at its foot, and a wave that a tap sends across it
//   arrangements  four beads round it, one lit by each tap in turn: the bar
//               of four beats that excites it, seen as it is counted; and a
//               corona behind it, short petals that answer a tap one after
//               another and stand out once it is excited
//   nodes       a gate on a tap, announced as "hit"
//   racks       its expressions, from the library, each with what plays it and
//               what it moves: pulse (a tap), squeeze (a hold), breathing,
//               redness, shake and excitement (its mood), the beads' count and hug,
//               the corona, and the lead of a finger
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
    // Its foot, in shade: a cooler body behind the light, seen where the light is not.
    shade: {
      kind: "glow",
      parent: "disc",
      clip: "inside",
      blend: "multiply",
      properties: { radius: { rest: 0 }, spread: { rest: 70 }, strength: { rest: 0.7 }, y: { rest: 100 }, "fill.l": { rest: 0.45 }, "fill.c": { rest: 0.16 }, "fill.h": { rest: 285 } },
    },
    // The light on it, from above; it goes to the finger.
    sheen: {
      kind: "glow",
      parent: "disc",
      clip: "inside",
      properties: { radius: { rest: 0 }, spread: { rest: 46 }, strength: { rest: 0.42 }, x: { rest: -24 }, y: { rest: -32 }, "fill.l": { rest: 0.97 }, "fill.c": { rest: 0.03 }, "fill.h": { rest: 220 } },
    },
    // What a tap sends across it, from the middle to its edge.
    wave: {
      kind: "ring",
      parent: "disc",
      clip: "inside",
      properties: { radius: { rest: 0 }, alpha: { rest: 0 }, "fill.l": { rest: 0.97 }, "fill.c": { rest: 0.03 }, "fill.h": { rest: 220 } },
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
  order: ["corona", "disc", "shade", "sheen", "wave", "glow", "halo", "beads"],
  arrangements: {
    // Behind it, petals that just show: a tap goes round them from where it lands.
    corona: {
      parent: "disc",
      count: 36,
      path: { scale: 0.2, opacity: 0.4 },
      steps: [{ use: "ring", knobs: { radius: 90, start: 0.75 } }, { use: "face out" }],
      each: { petal: { kind: "form", properties: { radius: 13, stretch: 0.8, points: 2, pinch: 0.8, round: 0.8, "fill.l": 0.72, "fill.c": 0.13, "fill.h": 265 } } },
      gives: { height: { along: "every other", points: [{ at: 0, value: 1 }, { at: 1, value: 0.72 }] } },
      reach: { hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.35 }] } } },
    },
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
      moves: [{ to: "disc.radius", scale: -40 }, { to: "glow.strength", scale: 0.9 }, { to: "corona › petal (each).radius", scale: -5 }],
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
      moves: [{ to: "disc.radius", scale: 6.4 }, { to: "glow.strength", scale: 0.12 }, { to: "corona › petal (each).radius", scale: 4 }],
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
          { to: "corona › petal (each).fill.h", blend: "mix", toward: 389.2338851923426 },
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
    // So does the corona, just past its edge.
    wreath: {
      behaviour: "follows",
      on: "disc",
      in: { value: "disc.radius" },
      moves: [{ to: "corona (path).scale", scale: 0.01 }],
    },
    // A tap goes across it, and out through the petals.
    crossing: {
      behaviour: "pulse",
      on: "disc",
      in: { beat: "hit" },
      knobs: { rise: 0.8, fall: 0.5 },
      moves: [{ to: "wave.radius", scale: 115 }],
    },
    glint: {
      behaviour: "pulse",
      on: "disc",
      in: { beat: "hit" },
      knobs: { rise: 0.04, fall: 0.6 },
      moves: [{ to: "wave.alpha", scale: 0.9 }, { to: "sheen.strength", scale: 0.3 }],
    },
    petals: {
      behaviour: "pulse",
      on: "corona (path)",
      in: { beat: "hit" },
      knobs: { rise: 0.1, fall: 0.7 },
      moves: [{ to: "corona › petal (each).radius", scale: 15 }, { to: "corona › petal (each).fill.l", scale: 0.12 }],
    },
    // A finger leads it a little way, with some bounce, and the light on it further.
    lead: {
      behaviour: "followsFinger",
      on: "disc",
      in: { finger: "drag", x: "dragAcross", y: "dragUp" },
      knobs: { quick: 12, bounce: 0.45 },
      moves: [
        { to: "disc.x", from: "across", scale: 34 }, { to: "disc.y", from: "up", scale: -34 },
        { to: "sheen.x", from: "across", scale: 46 }, { to: "sheen.y", from: "up", scale: -46 },
      ],
    },
    // Four even beats: the corona opens, and stays until they stop.
    opens: {
      behaviour: "state",
      on: "disc",
      in: { tap: "hit" },
      knobs: { steady: 1, quiet: 3, ease: 0.7 },
      moves: [{ to: "corona (path).opacity", scale: 0.65 }, { to: "corona (path).scale", scale: 0.2 }],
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
      moves: [{ to: "disc.fill.h" }, { to: "glow.fill.h" }, { to: "halo.fill.h" }, { to: "beads › bead (each).fill.h" }, { to: "beads (path).angle", scale: 0.75 }, { to: "corona (path).angle", scale: -0.5 }, { to: "corona › petal (each).fill.h" }],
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
