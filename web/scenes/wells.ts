// Wells: a field, and what bends it (docs/meetings.md). Needles over the whole
// of the scene, each lying the way it is pulled, by the sum of a few wells
// that draw in or send out, and never by one another. The wells feel one
// another too: one that draws and one that sends come together, two alike keep
// apart.
//
// When a drawing one and a sending one touch, both are spent: the field goes
// slack there. After a rest each is a well again, and which sort is where it
// has got to: above the middle it draws, below it sends. So the lines are
// always being drawn afresh, by wells that seek what puts them out.
//
//   a tap     turns the one touched from drawing to sending, or back
//   a hold    is a well itself, for as long and as deep as it is held

import { chartRef, type EntityDefinition } from "../../src/scene/index.ts";
import { after, chartBy, looks, TAPS } from "./build.ts";
import { came, crowd } from "./crowd.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere } from "./pictured.ts";
import { heardScene, HERE, set, several, STIMULUS, voice } from "./stimulus.ts";

const GROUP = "wells";
const WELLS = `${GROUP} (path)`;
const COUNT = 6;
const WELL = "wells › well (each)";
const LIGHT = "wells › light (each)";
/** The needles: so many across and down, this far apart. */
const [ACROSS, DOWN, APART] = [11, 19, 37] as const;

const SORTS = chartBy({
  all: { at: [0, 0] },
  spent: { at: [0, 0], in: "all", comes: 0.5, goes: [
    { to: "draws", when: [{ read: "its down", test: "<", at: 0 }, after(2.2)], all: true },
    { to: "sends", when: [{ read: "its down", test: ">", at: 0 }, after(2.2)], all: true },
  ] },
  draws: { at: [-160, 170], in: "all", comes: 1.1, goes: [{ to: "spent", when: [{ of: "touching", read: chartRef(WELLS, "sends"), test: ">", at: 0.5 }] }, { to: "sends", when: [TAPS], over: 0.4 }] },
  sends: { at: [160, 170], in: "all", comes: 1.1, goes: [{ to: "spent", when: [{ of: "touching", read: chartRef(WELLS, "draws"), test: ">", at: 0.5 }] }, { to: "draws", when: [TAPS], over: 0.4 }] },
});

const MOVES = crowd({
  group: GROUP, part: "well", with: ["light"], count: COUNT, room: [135, 210], states: ["draws", "sends"],
  feels: 99,
  pair: {
    sort: "draws - sends",
    other: "their.draws - their.sends",
    force: "0 - 1.5 * sort * other / (0.5 + (gap / 2.2) ^ 2)",
  },
  each: {
    size: "17 + 7 * hash(i + 6)",
    toX: "hereX - was(px)",
    toY: "hereY - was(py)",
    // The finger draws: what sends comes to it, what draws goes off.
    felt: "3 * pressed * (sends - draws) / (1 + (toX * toX + toY * toY) / 9000)",
    pushX: "felt * toX / 70",
    pushY: "felt * toY / 70",
    more: "2.2",
  },
  drag: 0.35,
});
const spent = came({ group: GROUP, count: COUNT }, "spent", 0.12);
const drew = came({ group: GROUP, count: COUNT }, "draws", 0.12);
const sent = came({ group: GROUP, count: COUNT }, "sends", 0.12);

/** How hard each well pulls where a needle is, and the finger, the last. */
const all = several(COUNT + 1, (k) => k);
const total = (what: string) => all.map((k) => `${what}${k}`).join(" + ");
const FIELD: EntityDefinition = {
  components: {
    reach: everywhere,
    dark: backdrop(0.12, 0.05, 255),
    chord: voice("bowl", ["spent"], 45, { bright: 3600, strike: 0.6, ring: 2.4, space: 0.6 }),
    in: voice("glass", ["draws"], 64, { bright: 5200, strike: 0.4, ring: 1.6, space: 0.5 }),
    out: voice("harp", ["sends"], 57, { bright: 6400, strike: 0.42, ring: 1.6, space: 0.5 }),
    air: voice("choir", [], 50, { bright: 1900, space: 0.7 }),
  },
  order: ["reach", "dark", "field", GROUP],
  arrangements: {
    field: {
      count: ACROSS * DOWN,
      steps: [{
        set: {
          x: `${APART} * (i % ${ACROSS} - ${(ACROSS - 1) / 2}) + ${APART / 2} * (floor(i / ${ACROSS}) % 2 - 0.5)`,
          y: `${APART * 0.95} * (floor(i / ${ACROSS}) - ${(DOWN - 1) / 2})`,
          ...Object.assign({}, ...all.map((k) => ({ [`ax${k}`]: `wx${k} - x`, [`ay${k}`]: `wy${k} - y`, [`by${k}`]: `ws${k} / (ax${k} * ax${k} + ay${k} * ay${k} + 500)` }))),
          // Drawn in, or sent out, and a little round.
          pullX: all.map((k) => `by${k} * (ax${k} - 0.45 * ay${k})`).join(" + "),
          pullY: all.map((k) => `by${k} * (ay${k} + 0.45 * ax${k})`).join(" + "),
          pull: "sqrt(pullX * pullX + pullY * pullY)",
          sort: `clamp(420 * (${total("by")}), -1, 1)`,
          angle: "deg(atan2(pullY, pullX)) + 90",
        },
      }],
      each: {
        needle: {
          kind: "form", blend: "add",
          properties: { points: 2, pinch: 0.8, round: 0.8, stretch: 0.2, radius: "5 + 17 * min(1, 55 * pull)", alpha: "(0.22 + 0.7 * min(1, 45 * pull)) * clamp(1.9 - 1.9 * ((x / 225) ^ 2 + (y / 375) ^ 2), 0, 1)", "fill.l": "0.6 + 0.2 * min(1, 40 * pull)", "fill.c": 0.17, "fill.h": "300 - 95 * sort" },
        },
      },
    },
    [GROUP]: {
      count: COUNT,
      each: {
        well: { kind: "disc", properties: { radius: "17 + 7 * hash(i + 6)", "fill.l": 0.3, "fill.c": 0.05, "fill.h": 290, strokeWidth: 1.5, "stroke.l": 0.6, "stroke.c": 0.08, "stroke.h": 290 } },
        light: { kind: "glow", blend: "add", properties: { spread: 22, strength: 0.12, "fill.l": 0.7, "fill.c": 0.15, "fill.h": 290 } },
      },
    },
  },
  properties: {},
  charts: { [WELLS]: SORTS },
  nodes: {
    ...MOVES.nodes,
    ...written({
      ...STIMULUS,
      ...HERE,
      ...spent.lines, ...drew.lines, ...sent.lines,
      ...Object.assign({}, ...several(COUNT, (k) => ({ [`wx${k}`]: `x${k}`, [`wy${k}`]: `y${k}`, [`ws${k}`]: `draws${k} - sends${k}` }))),
      [`wx${COUNT}`]: "hereX", [`wy${COUNT}`]: "hereY", [`ws${COUNT}`]: "deep",
      deep: "was(deep) + (pressed * (1 + 1.6 * held) - was(deep)) * 0.06",
      held: `clamp(was(held) + (pressed - 0.5) / 120, 0, 1)`,
      spentTone: "keep(38 + 5 * (spentWho % 2) + 7 * (spentWho % 3 == 1), spentCame)",
      drawsTone: "62 + 5 * (drawsWho % 3) - (drawsWho % 3 == 2)",
      sendsTone: "50 + 7 * (sendsWho % 3) - 2 * (sendsWho % 3 == 2)",
      hum: "0.05 * min(1, was(lively) + 0.3 * deep)",
      lively: `max(was(lively) * 0.996, spentCame)`,
    }, {
      ...spent.reads, ...drew.reads, ...sent.reads,
      ...Object.assign({}, ...several(COUNT, (k) => ({ [`x${k}`]: `wells ${k + 1} px`, [`y${k}`]: `wells ${k + 1} py`, [`draws${k}`]: `wells ${k + 1} draws`, [`sends${k}`]: `wells ${k + 1} sends` }))),
    }),
  },
  links: [...MOVES.links, set("spentTone", "chord.note"), set("drawsTone", "in.note"), set("sendsTone", "out.note"), { from: "hum", to: "air.level", scale: 1 }],
  racks: {
    // A dark mouth, rimmed; or a light.
    mouths: looks(WELLS, "draws", WELL, [{ to: `${WELL}.fill.l`, scale: -0.24 }, { to: `${WELL}.stroke.l`, scale: 0.28 }, { to: `${WELL}.stroke.c`, scale: 0.08 }, { to: `${WELL}.stroke.h`, scale: -85 }, { to: `${WELL}.strokeWidth`, scale: 2 }, { to: `${LIGHT}.fill.h`, scale: -85 }, { to: `${LIGHT}.strength`, scale: 0.4 }]),
    springs: looks(WELLS, "sends", WELL, [{ to: `${WELL}.fill.l`, scale: 0.6 }, { to: `${WELL}.fill.c`, scale: 0.05 }, { to: `${WELL}.fill.h`, scale: 105 }, { to: `${WELL}.stroke.l`, scale: 0.3 }, { to: `${WELL}.stroke.h`, scale: 105 }, { to: `${WELL}.scale`, scale: -0.35 }, { to: `${LIGHT}.fill.h`, scale: 105 }, { to: `${LIGHT}.strength`, scale: 0.75 }, { to: `${LIGHT}.spread`, scale: 14 }]),
  },
  exposes: { properties: [], events: { spent: { when: "spentCame" }, draws: { when: "drawsCame" }, sends: { when: "sendsCame" } } },
};
export const WELLS_SCENE = heardScene("field", FIELD);
