// Pursuit: three kinds that hunt one another round and round
// (docs/meetings.md). A kind is a state, so what is caught changes sides:
// thorns catch leaves, leaves catch rings, rings catch thorns, and one caught
// is one more of what caught it.
//
// Which kind each begins as is where it stands: the left thorns, the right
// leaves, those between rings. After that each goes for the nearest it can
// catch and from the nearest that can catch it, and the rest is what comes of
// it: packs, chases that close into spirals, a kind that is nearly gone and
// so has nothing behind it, and comes back.
//
//   a tap     the one touched changes kind, and those round it scatter
//   a hold    all of them circle the finger
//   untouched one long in the thick of a pack changes by itself, so none has it for good

import { chartRef, type Chart, type EntityDefinition } from "../../src/scene/index.ts";
import { after, chartBy, looks, TAPS } from "./build.ts";
import { came, crowd } from "./crowd.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere } from "./pictured.ts";
import { heardScene, HERE, set, STIMULUS, voice } from "./stimulus.ts";

const GROUP = "pack";
const PACK = `${GROUP} (path)`;
const COUNT = 27;
/** Each kind, and the kind that catches it. */
const KINDS = { thorn: "ring", leaf: "thorn", ring: "leaf" } as const;
type Kind = keyof typeof KINDS;

const HUNT: Chart = chartBy({
  all: { at: [0, 0] },
  new: { at: [0, 0], in: "all", goes: [
    { to: "thorn", when: [{ read: "its across", test: "<", at: -48 }], over: 0.3 },
    { to: "leaf", when: [{ read: "its across", test: ">", at: 48 }], over: 0.3 },
    { to: "ring", when: [after(0.05)], over: 0.3 },
  ] },
  ...Object.fromEntries((Object.entries(KINDS) as [Kind, Kind][]).map(([kind, by], k) => [kind, {
    at: [220 * k - 220, 170], in: "all", comes: 0.35,
    // Not at once again: what has just turned has a moment to get clear.
    goes: [{ to: by, when: [{ of: "touching", read: chartRef(PACK, by), test: ">", at: 0.5 }, after(0.7)], all: true }, { to: by, when: [{ read: "its near", test: ">", at: 5.5 }, after(3.5)], all: true }, { to: by, when: [TAPS] }],
  }] as const)),
});

const MOVES = crowd({
  group: GROUP, part: "one", with: ["light"], count: COUNT, room: [140, 225], states: ["thorn", "leaf", "ring"],
  feels: 7,
  pair: {
    prey: "thorn * their.leaf + leaf * their.ring + ring * their.thorn",
    hunter: "leaf * their.thorn + ring * their.leaf + thorn * their.ring",
    alike: "thorn * their.thorn + leaf * their.leaf + ring * their.ring",
    close: "1 / (0.6 + (gap / 2.4) ^ 2) - 0.11",
    // They run a little harder than they hunt, or it would soon be over.
    force: "1.05 * prey * close - 1.25 * hunter * close + 0.16 * alike * (gap > 1.6) * close - 1.2 * alike * max(0, 1.5 - gap)",
  },
  each: {
    size: "13 + 5 * hash(i + 3)",
    toX: "hereX - was(px)",
    toY: "hereY - was(py)",
    away: "sqrt(toX * toX + toY * toY) + 20",
    burst: "9 * struckBy * max(0, 1 - away / 150)",
    // Off the edges, and round: none is left with its back to a wall.
    edge: "max(0, (was(px) / 150) ^ 2 + (was(py) / 235) ^ 2 - 0.35)",
    pushX: "edge * (0 - was(px) / 90 - was(py) / 130) + pressed * (toX / 40 - 2.2 * toY / away) - burst * toX / away",
    pushY: "edge * (0 - was(py) / 130 + was(px) / 90) + pressed * (toY / 40 + 2.2 * toX / away) - burst * toY / away",
    // Pointed the way it goes, turning no quicker than it can.
    turnX: "was(turnX) + (was(speedX) - was(turnX)) * 0.09",
    turnY: "was(turnY) + (was(speedY) - was(turnY)) * 0.09",
    turn: "atan2(turnX, 0 - turnY) * 57.2958",
  },
  sets: { angle: "turn", radius: "size" },
  drag: 0.22,
});
const kinds = Object.keys(KINDS) as Kind[];
const comes = kinds.map((kind) => came({ group: GROUP, count: COUNT }, kind, 0.14));
/** What each kind is heard as, and its notes. */
const HEARD = { thorn: ["harp", 62], leaf: ["marimba", 57], ring: ["glass", 69] } as const;
const ONE = "pack › one (each)";
const LIGHT = "pack › light (each)";

const FIELD: EntityDefinition = {
  components: {
    reach: everywhere,
    dark: backdrop(0.1, 0.03, 265),
    trails: { kind: "trails", properties: { length: { rest: 0.7 } } },
    ...Object.fromEntries(kinds.map((kind) => [`${kind}s`, voice(HEARD[kind][0], [`${kind} more`], HEARD[kind][1], { bright: 6400, strike: 0.45, ring: 1.1, space: 0.4 })])),
  },
  order: ["reach", "dark", GROUP, "trails"],
  arrangements: {
    [GROUP]: {
      count: COUNT,
      each: {
        // Between kinds it is a pebble: a form with its points drawn in.
        one: { kind: "form", properties: { radius: 12, points: 3, pinch: 2, round: 2, "fill.l": 0.7, "fill.c": 0.05, "fill.h": 60, strokeWidth: 0, "stroke.l": 0.72, "stroke.c": 0.13, "stroke.h": 250 } },
        light: { kind: "glow", blend: "add", properties: { spread: 13, strength: 0.4, "fill.l": 0.6, "fill.c": 0.16, "fill.h": 60 } },
      },
    },
  },
  properties: {},
  charts: { [PACK]: HUNT },
  nodes: {
    ...MOVES.nodes,
    ...written({
      ...STIMULUS,
      ...HERE,
      struckBy: "max(was(struckBy) * 0.93, struck)",
      ...Object.assign({}, ...comes.map(({ lines }) => lines)),
      // Up its chord, by which it is.
      ...Object.fromEntries(kinds.flatMap((kind) => [[`${kind}Tone`, `${HEARD[kind][1]} + 12 * floor(${kind}Who / 14) + 5 * (${kind}Who % 3 == 1) + 7 * (${kind}Who % 3 == 2)`], [`${kind}Hard`, `keep(0.22 + 0.4 * hash(${kind}Who) + 0.3 * (since(byFinger) < 0.3), ${kind}Came)`]])),
      begun: `was(begun) + ${1 / 120}`,
      // As they first take sides, nothing is heard.
      ...Object.fromEntries(kinds.map((kind) => [`${kind}Heard`, `${kind}Came and begun > 0.5`])),
    }, Object.assign({}, ...comes.map(({ reads }) => reads))),
  },
  links: [...MOVES.links, ...kinds.flatMap((kind) => [set(`${kind}Tone`, `${kind}s.note`), set(`${kind}Hard`, `${kind}s.strike`)])],
  racks: {
    thorns: looks(PACK, "thorn", ONE, [{ to: `${ONE}.pinch`, scale: -1.35 }, { to: `${ONE}.round`, scale: -1.1 }, { to: `${ONE}.stretch`, scale: -0.25 }, { to: `${ONE}.scale`, scale: 0.35 }, { to: `${ONE}.fill.c`, scale: 0.17 }, { to: `${ONE}.fill.h`, scale: -40 }, { to: `${LIGHT}.fill.h`, scale: -40 }]),
    leaves: looks(PACK, "leaf", ONE, [{ to: `${ONE}.stretch`, scale: -0.5 }, { to: `${ONE}.fill.c`, scale: 0.13 }, { to: `${ONE}.fill.l`, scale: 0.12 }, { to: `${ONE}.fill.h`, scale: 95 }, { to: `${LIGHT}.fill.h`, scale: 95 }]),
    rings: looks(PACK, "ring", ONE, [{ to: `${ONE}.pinch`, scale: 6 }, { to: `${ONE}.round`, scale: 6 }, { to: `${ONE}.scale`, scale: -0.15 }, { to: `${ONE}.fillAmount`, scale: -0.85 }, { to: `${ONE}.strokeWidth`, scale: 3 }, { to: `${ONE}.fill.c`, scale: 0.1 }, { to: `${ONE}.fill.h`, scale: 190 }, { to: `${LIGHT}.fill.h`, scale: 190 }]),
  },
  exposes: { properties: [], events: Object.fromEntries(kinds.map((kind) => [`${kind} more`, { when: `${kind}Heard` }])) },
};
export const PURSUIT = heardScene("field", FIELD);
