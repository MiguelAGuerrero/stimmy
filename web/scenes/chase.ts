// Chase: the hunt of Pursuit (./pursuit.ts) set to a piece of music
// (./score.ts, docs/visual-grammar.md). How they go is still theirs: each kind
// after the one it catches and from the one that catches it. What is not is
// when. A kind is a part, and moves only on its notes, landing as each sounds;
// what is caught is caught on a beat; and for the first beat of a bar all of
// them come to the figure of its chord, and then are off again.
//
//   a tap     the one touched changes kind, and those round it scatter
//   a hold    calls them to the finger

import { chartRef, type Chart } from "../../src/scene/index.ts";
import { after, chartBy, looks, TAPS } from "./build.ts";
import { crowd } from "./crowd.ts";
import { COLOUR, LIGHT, OFF, PARTS, seen, table, type Part } from "./score.ts";

const GROUP = "pack";
const PACK = `${GROUP} (path)`;
const COUNT = 27;
/** Each part, and the one that catches it: the ground the middle, the middle the lead, the lead the ground. */
const KINDS: Readonly<Record<Part, Part>> = { ground: "lead", middle: "ground", lead: "middle" };
const ONE = "pack › one (each)";
const SHINE = "pack › light (each)";

const HUNT: Chart = chartBy({
  all: { at: [0, 0] },
  // Which each begins as is where it stands.
  new: { at: [0, 0], in: "all", goes: [
    { to: "ground", when: [{ read: "its across", test: "<", at: -48 }], over: 0.1 },
    { to: "lead", when: [{ read: "its across", test: ">", at: 48 }], over: 0.1 },
    { to: "middle", when: [after(0.05)], over: 0.1 },
  ] },
  ...Object.fromEntries((Object.entries(KINDS) as [Part, Part][]).map(([part, by], k) => [part, {
    at: [220 * k - 220, 170], in: "all", comes: 0.15,
    goes: [{ to: by, when: [{ of: "touching", read: chartRef(PACK, by), test: ">", at: 0.5 }, { read: "onBeat", test: ">", at: 0.5 }, { read: "time", test: ">", at: 3 }], all: true }, { to: by, when: [TAPS] }],
  }] as const)),
});

/** Where `share` of the way round a chord's figure is, in kind `p`'s part of it. */
const FIGURES: readonly (readonly [x: string, y: string])[] = [
  // Three rings, one in another.
  ["(170 - 57 * p) * cos(round)", "(170 - 57 * p) * sin(round)"],
  // Three apart.
  ["95 * cos(6.28318 * p / 3 - 1.5708) + 62 * cos(round)", "120 * sin(6.28318 * p / 3 - 1.5708) + 62 * sin(round)"],
  // Three across one another.
  ["175 * cos(round) * cos(6.28318 * p / 6) - 58 * sin(round) * sin(6.28318 * p / 6)", "175 * cos(round) * sin(6.28318 * p / 6) + 58 * sin(round) * cos(6.28318 * p / 6)"],
  // Off the middle, and no ring whole.
  ["26 + (160 - 48 * p) * (0.72 + 0.34 * cos(5 * round + p)) * cos(round + 0.35 * p)", "0 - 22 + (160 - 48 * p) * (0.72 + 0.34 * cos(5 * round + p)) * sin(round + 0.35 * p)"],
];
const share = (what: (part: Part) => string) => PARTS.map((part) => `${part} * ${what(part)}`).join(" + ");

const MOVES = crowd({
  group: GROUP, part: "one", with: ["light"], count: COUNT, room: [150, 225], states: [...PARTS],
  feels: 7,
  pair: {
    prey: "ground * their.middle + middle * their.lead + lead * their.ground",
    hunter: "middle * their.ground + lead * their.middle + ground * their.lead",
    alike: "ground * their.ground + middle * their.middle + lead * their.lead",
    close: "1 / (0.6 + (gap / 2.4) ^ 2) - 0.11",
    force: "1.05 * prey * close - 1.25 * hunter * close + 0.16 * alike * (gap > 1.6) * close - 1.2 * alike * max(0, 1.5 - gap)",
  },
  each: {
    size: "10 * (1.8 * ground + 1.3 * middle + lead) + 5",
    // Its place in the figure, by which it is.
    p: "i % 3",
    round: "6.28318 * (floor(i / 3) / 9 + bar / 36) - 1.5708",
    figX: table("then", FIGURES.map(([x]) => x)),
    figY: table("then", FIGURES.map(([, y]) => y)),
    // Drawn to it through a bar's last beat.
    call: "max(0, q - 2.6) / 1.4",
    toX: "hereX - was(px)",
    toY: "hereY - was(py)",
    away: "sqrt(toX * toX + toY * toY) + 20",
    burst: "9 * struckBy * max(0, 1 - away / 150)",
    pushX: "call * (figX - was(px)) / 7 + pressed * toX / 30 - burst * toX / away",
    pushY: "call * (figY - was(py)) / 7 + pressed * toY / 30 - burst * toY / away",
    more: "1 - call",
    // On its way to its part's next note it goes from where it was seen to where it then is: the figure's place itself, on the first of a bar.
    way: share((part) => `${part}Go`),
    off: "way > 0.001 and way < 0.999",
    sets: "off and not was(off)",
    one: "nearOne * (1 - pressed)",
    fromX: "keep(was(seenX), sets)",
    fromY: "keep(was(seenY), sets)",
    begun: "was(begun) or sets",
    seenX: "mix(homeX, keep(mix(fromX, mix(px, figX, one), way), off), begun)",
    seenY: "mix(homeY, keep(mix(fromY, mix(py, figY, one), way), off), begun)",
    facing: "atan2(seenX, 0 - seenY) * 57.2958",
    hit: share((part) => `${part}Hit`),
    big: "size * (1 + 0.45 * hit)",
    lit: share((part) => `min(0.97, ${LIGHT[part]} + 0.2 * ${part}Hit)`),
    strong: share((part) => `${COLOUR[part]}`),
    tinted: `hue + ${share((part) => `${OFF[part]}`).replaceAll("* -", "* 0 - 1 * ")}`,
  },
  at: ["seenX", "seenY"],
  sets: { angle: "facing", radius: "big", "fill.l": "lit", "fill.c": "strong", "fill.h": "tinted" },
  drag: 0.22,
});

export const CHASE = seen({
  lines: {
    struckBy: "max(was(struckBy) * 0.93, struck)",
    nearOne: "q > 3",
  },
  arrangements: {
    halo: { count: 1, each: { halo: { kind: "glow", properties: { spread: "200 + 30 * groundHit", strength: 0.36, "fill.l": 0.34, "fill.c": 0.11, "fill.h": "hue" } } } },
    [GROUP]: {
      count: COUNT,
      each: {
        light: { kind: "glow", blend: "add", properties: { spread: 14, strength: 0.4, "fill.l": 0.6, "fill.c": 0.14, "fill.h": "hue" } },
        one: { kind: "form", properties: { radius: 12, points: 3, pinch: 2, round: 2, "fill.l": 0.7, "fill.c": 0.1, "fill.h": 260, strokeWidth: 0, "stroke.l": 0.9, "stroke.c": 0.1, "stroke.h": "hue + 28" } },
      },
    },
  },
  charts: { [PACK]: HUNT },
  nodes: MOVES.nodes,
  links: MOVES.links,
  racks: {
    grounds: looks(PACK, "ground", ONE, [{ to: `${ONE}.pinch`, scale: -1.35 }, { to: `${ONE}.round`, scale: -1.1 }, { to: `${ONE}.stretch`, scale: -0.2 }, { to: `${SHINE}.spread`, scale: 10 }]),
    middles: looks(PACK, "middle", ONE, [{ to: `${ONE}.stretch`, scale: -0.45 }]),
    leads: looks(PACK, "lead", ONE, [{ to: `${ONE}.points`, scale: -3 }, { to: `${ONE}.fillAmount`, scale: -0.85 }, { to: `${ONE}.strokeWidth`, scale: 2.6 }]),
  },
});
