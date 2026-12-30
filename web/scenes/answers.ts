// Answers: touches that build on one another (docs/memory-plan.md). A field of
// hexagons that share their sides, and on five of them a shape that answers.
//
// A touch sends a contour out from the tile it lands on. Nothing draws the
// contour: every tile asks, of all that was ever sent and is still on its way,
// what is passing it now, and leans to it. So any number may be under way at
// once, and where two cross, both are seen.
//
// An answerer sends a contour of its own as one reaches it, weaker, and those
// it reaches answer that, each on its own note, until they are too weak to be
// heard. The rhythm is how far apart the five stand and nothing else: move
// them, and it is another.
//
//   a tap     a contour from the tile touched; tap again before it is gone
//   a hold    one a second, for as long
//   a drag    moves the five over the field: another rhythm

import type { ArrangementRoot, EntityDefinition } from "../../src/scene/index.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere, sceneOf } from "./pictured.ts";
import { several, voice } from "./stimulus.ts";

/** From one tile's middle to the next, and to its corner. */
const GAP = 42;
const CORNER = GAP / Math.sqrt(3);
/** Pixels a second a contour goes. */
const SPEED = 190;
const HEX = { use: "hex", knobs: { gap: GAP } } as const;
/** How much of what `whose` sent is passing, 0 to 1: the most of any, a band of a tile or so. */
const passing = (whose: string) => `most(${whose} * sent.strength * max(0, 1 - abs(${SPEED} * sent.ago - sent.far) / ${GAP * 0.6}))`;
/** Nothing sent by it for a while: it answers once, then rests. */
const RESTED = "(sum(sent.mine * (sent.ago < 0.55)) == 0)";

const field: ArrangementRoot = {
  count: 61,
  steps: [HEX, { set: { near: `max(0, 1 - sqrt(x * x + y * y) / ${GAP * 7})` } }],
  each: {
    tile: {
      kind: "polygon",
      properties: {
        sides: 6,
        radius: CORNER,
        // What was touched, and what was answered: pale, or warm, whichever is the stronger there.
        rounding: `1.2 * ${passing("sent.kin")}`,
        star: `0.52 * ${passing("(1 - sent.kin)")}`,
        "fill.l": "0.27 + 0.05 * near + 0.5 * max(rounding, 2.6 * star)",
        "fill.c": "0.04 + 0.03 * rounding + 0.42 * star",
        "fill.h": "48 + 217 * (rounding >= 2.9 * star)",
        sends: `(tap + hold * (fract(time) < 0.5)) * (tap.far < ${CORNER.toFixed(1)})`,
      },
    },
  },
};

/** The tiles the five stand on, in steps along two sides of the honeycomb: no two as far from each other as any other two. */
const STAND = [[-3, -1], [1, -4], [3, 0], [-1, 1], [-1, 4]] as const;
const NOTES = [57, 64, 69, 60, 52] as const;
const placed = (side: 0 | 1) => STAND.map(([a, b]) => (side === 0 ? GAP * (a + b / 2) : (GAP * b * Math.sqrt(3)) / 2).toFixed(1)).join(", ");
const five: ArrangementRoot = {
  count: STAND.length,
  steps: [{ set: { x: `pick(i + 1, ${placed(0)}, 0, 0, 0)`, y: `pick(i + 1, ${placed(1)}, 0, 0, 0)` } }],
  each: {
    shape: {
      kind: "polygon",
      properties: {
        sides: 6,
        // As it answers it fills the tiles round it, and closes again.
        radius: `${CORNER * 0.72} + ${CORNER} * most(sent.mine * sqrt(sent.strength) * max(0, 1 - 1.8 * sent.ago) ^ 2)`,
        rounding: 0.12,
        ...{ "fill.l": 0.7, "fill.c": 0.17, "fill.h": "34 + 9 * i" },
        // Touched, it is heard as any tile is; reached, it answers the strongest that reaches it, unless that is too weak to hear.
        sends: `0.62 * most((sent.strength > 0.1) * sent.strength * arrives(${SPEED})) * ${RESTED}`,
      },
    },
  },
};

const FIELD: EntityDefinition = {
  components: {
    reach: everywhere,
    ground: backdrop(0.19, 0.03, 265),
    ...Object.fromEntries(several(STAND.length, (k) => [`tone ${k + 1}`, voice("glass", [`answered${k + 1}`], NOTES[k]!, { bright: 5200, strike: 0.4, ring: 1.6, space: 0.5 })])),
    knock: voice("harp", ["knocked"], 45, { bright: 4200, strike: 0.4, ring: 1.2, space: 0.35 }),
  },
  order: ["reach", "ground", "field", "five"],
  arrangements: { field, five },
  properties: {},
  nodes: written({ ...Object.fromEntries(several(STAND.length, (k) => [`answer${k + 1}`, `s${k + 1} > 0.02`])), knock: "hit > 0.05" }, Object.fromEntries(several(STAND.length, (k) => [`s${k + 1}`, `five ${k + 1} shape.sends`]))),
  links: [],
  racks: {
    across: { behaviour: "eases", on: "five (path)", in: { to: "dragAcross" }, knobs: { time: 0.2 }, moves: [{ to: "five (path).x", scale: 300 }] },
    up: { behaviour: "eases", on: "five (path)", in: { to: "dragUp" }, knobs: { time: 0.2 }, moves: [{ to: "five (path).y", scale: -300 }] },
  },
  exposes: { properties: [], events: { knocked: { when: "knock" }, ...Object.fromEntries(several(STAND.length, (k) => [`answered${k + 1}`, { when: `answer${k + 1}` }])) } },
};
export const ANSWERS = sceneOf("field", FIELD);
