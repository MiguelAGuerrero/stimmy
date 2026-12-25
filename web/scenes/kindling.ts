// Kindling: a state that passes by touch (docs/meetings.md). Thirty-odd seeds
// drift, gather and brush against one another. One alight lights what it
// touches; then it is spent, and cannot be lit again until it has rested.
//
// That is all there is. A fire runs through a crowd, leaps where two crowds
// brush, and goes out at a gap; those lit fly apart, so a fire breaks up the
// crowd it ran through, and what drifts back together is what it can run
// through next. One too long in the thick of a crowd lights of its own accord.
//
//   a tap     lights the one touched
//   a hold    draws them in, close enough to catch
//   enough    alight at once, and the whole of it is, for a while

import { chartRef, type Chart, type EntityDefinition } from "../../src/scene/index.ts";
import { after, chartBy, colour, looks, TAPS } from "./build.ts";
import { came, crowd } from "./crowd.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere } from "./pictured.ts";
import { heardScene, HERE, scaleOf, set, STIMULUS, voice } from "./stimulus.ts";

const GROUP = "motes";
const MOTES = `${GROUP} (path)`;
const COUNT = 34;
const MOTE = "motes › mote (each)";
const HALO = "motes › halo (each)";

const FIRE: Chart = (() => {
  const chart = chartBy({
    all: { at: [0, 0] },
    asleep: { at: [0, 0], in: "all", comes: 2, goes: [
      { to: "alight", when: [TAPS, { of: "touching", read: chartRef(MOTES, "alight"), test: ">", at: 0.5, ago: 0.12 }] },
      { to: "alight", when: [{ read: "its near", test: ">", at: 4.5 }, after(5)], all: true },
    ] },
    alight: { at: [240, 0], in: "all", comes: 0.12, goes: [{ to: "spent", when: [after(1)] }] },
    spent: { at: [120, 160], in: "all", comes: 0.9, goes: [{ to: "asleep", when: [after(3.2)] }] },
  });
  return {
    ...chart,
    states: { ...chart.states, all: { ...chart.states.all!, does: { heat: -0.22 } }, alight: { ...chart.states.alight!, does: { heat: 0.075 } } },
    values: { heat: { name: "heat", start: 0 } },
  };
})();

const MOVES = crowd({
  group: GROUP, part: "mote", with: ["halo"], count: COUNT, room: [152, 230], states: ["alight", "spent"],
  feels: 3.2,
  pair: {
    // Asleep they gather, a few at a time; alight, they are flung apart.
    force: "0.5 * (1 - alight) * (gap > 1) * max(0, 1 - gap / 3.2) - 5 * max(alight, their.alight) * max(0, 1 - gap / 2.6)",
  },
  each: {
    size: "9 + 8 * hash(i + 2) ^ 2",
    toX: "hereX - was(px)",
    toY: "hereY - was(py)",
    pushX: "pressed * toX / 60",
    pushY: "pressed * toY / 60",
    turn: `was(turn) + (12 + 1.3 * was(speed)) * (1 - 2 * (hash(i + 5) > 0.5)) / 120`,
  },
  sets: { angle: "turn", radius: "size" },
});
const lit = came({ group: GROUP, count: COUNT }, "alight");

const FIELD: EntityDefinition = {
  components: {
    reach: everywhere,
    dark: backdrop(0.13, 0.045, 285),
    glow: { kind: "glow", properties: { spread: { rest: 190 }, stretch: { rest: 1.6 }, strength: { rest: 0.35 }, ...colour("fill", 0.4, 0.12, 300) } },
    bloom: { kind: "bloom", properties: { amount: { rest: 0.35 } } },
    note: voice("kalimba", ["lit"], 60, { bright: 6800, strike: 0.5, ring: 1.3, space: 0.45, echo: 0.1 }),
    low: voice("bowl", ["all alight"], 43, { bright: 3600, strike: 0.7, ring: 3, space: 0.7 }),
    air: voice("choir", [], 55, { bright: 2400, space: 0.7 }),
  },
  order: ["reach", "dark", "glow", GROUP, "bloom"],
  arrangements: {
    [GROUP]: {
      count: COUNT,
      each: {
        mote: { kind: "form", properties: { radius: 12, points: "3 + floor(5 * hash(i + 8))", pinch: 1.6, round: 2.4, "fill.l": "0.46 + 0.1 * hash(i)", "fill.c": 0.13, "fill.h": "265 + 60 * hash(i + 4)", strokeWidth: 1.2, "stroke.l": 0.72, "stroke.c": 0.12, "stroke.h": "285 + 50 * hash(i + 4)" } }, halo: { kind: "glow", blend: "add", properties: { spread: 14, strength: 0.12, "fill.l": 0.72, "fill.c": 0.17, "fill.h": "300 + 40 * hash(i + 4)" } },
      },
    },
  },
  properties: {},
  charts: {
    [MOTES]: FIRE,
    "": chartBy({
      dark: { at: [0, 0], comes: 4, goes: [{ to: "ablaze", when: [{ read: chartRef(MOTES, "heat"), test: ">", at: 0.62 }] }] },
      ablaze: { at: [260, 0], comes: 0.8, goes: [{ to: "dark", when: [{ read: chartRef(MOTES, "heat"), test: "<", at: 0.08 }] }] },
    }),
  },
  nodes: {
    ...MOVES.nodes,
    ...written({
      ...STIMULUS,
      ...HERE,
      ...lit.lines,
      blaze: "ablazeOn > was(ablazeOn)",
      tone: scaleOf("alightWho % 13 - 4"),
      hardness: "keep(0.3 + 0.5 * hash(alightWho) + 0.2 * (since(byFinger) < 0.2), alightCame)",
    }, { ...lit.reads, ablazeOn: chartRef("", "ablaze") }),
  },
  links: [...MOVES.links, set("tone", "note.note"), set("hardness", "note.strike")],
  racks: {
    burns: looks(MOTES, "alight", MOTE, [{ to: `${MOTE}.fill.l`, scale: 0.42 }, { to: `${MOTE}.fill.c`, scale: 0.03 }, { to: `${MOTE}.fill.h`, scale: 125 }, { to: `${MOTE}.stroke.l`, scale: 0.25 }, { to: `${MOTE}.stroke.h`, scale: 125 }, { to: `${MOTE}.scale`, scale: 0.55 }]),
    shines: looks(MOTES, "alight", MOTE, [{ to: `${HALO}.spread`, scale: 13 }, { to: `${HALO}.strength`, scale: 0.42 }, { to: `${HALO}.fill.h`, scale: 90 }]),
    ash: looks(MOTES, "spent", MOTE, [{ to: `${MOTE}.fill.l`, scale: -0.2 }, { to: `${MOTE}.fill.h`, scale: -70 }, { to: `${MOTE}.stroke.h`, scale: -90 }, { to: `${MOTE}.stroke.l`, scale: -0.1 }, { to: `${MOTE}.scale`, scale: -0.35 }]),
    whole: looks("", "ablaze", "glow", [{ to: "glow.strength", scale: 0.35 }, { to: "glow.fill.h", scale: 85 }, { to: "glow.fill.l", scale: 0.16 }, { to: "air.level", scale: 0.22 }, { to: "dark.fill.l", scale: 0.05 }]),
  },
  exposes: { properties: [], events: { lit: { when: "alightCame" }, "all alight": { when: "blaze" } } },
};
export const KINDLING = heardScene("field", FIELD);
