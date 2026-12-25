// Crossing: waves that meet (docs/meetings.md). Five pools, each sending rings
// out from where it is, and an edge drawn round wherever the light of two is
// more than either has: so what is seen most is what neither pool is, the
// beads and lattices between them.
//
// Alone, a pool goes at a pace and in a colour of its own. Near another, it
// quickens. Touching, the two fall into step, one pace and one hue, until they
// have been so for a while, and part.
//
//   a tap     a stone dropped: the pool touched starts afresh, and is thrown clear
//   a hold    draws them together under the finger

import type { EntityDefinition } from "../../src/scene/index.ts";
import { after, chartBy, looks, TAPS } from "./build.ts";
import { came, crowd } from "./crowd.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere } from "./pictured.ts";
import { heardScene, HERE, set, several, STIMULUS, voice } from "./stimulus.ts";

const GROUP = "pools";
const POOLS = `${GROUP} (path)`;
const COUNT = 5;
const RINGS = 9;
/** From one ring to the next. */
const APART = 15;
const HEART = "pools › heart (each)";

const STEPS = chartBy({
  all: { at: [0, 0] },
  alone: { at: [0, 0], in: "all", comes: 2.4, goes: [{ to: "stirred", when: [{ read: "its near", test: ">", at: 0.5 }] }] },
  stirred: { at: [240, 0], in: "all", comes: 1.4, goes: [{ to: "together", when: [{ read: "its touching", test: ">", at: 0.5 }] }, { to: "alone", when: [{ read: "its near", test: "<", at: 0.5 }, after(1)], all: true }, { to: "parting", when: [TAPS] }] },
  together: { at: [240, 170], in: "all", comes: 1.2, goes: [{ to: "parting", when: [after(6), TAPS] }] },
  parting: { at: [0, 170], in: "all", comes: 0.5, goes: [{ to: "alone", when: [after(3)] }] },
});

const MOVES = crowd({
  group: GROUP, part: "heart", count: COUNT, room: [120, 210], states: ["together", "parting"], through: true,
  gives: ["hue", "phase"],
  feels: 4,
  pair: { force: "0.9 * (1 - max(parting, their.parting)) * max(0, 1 - gap / 4) * (gap > 0.94) - 5 * max(0, 0.9 - gap) - 4.5 * max(parting, their.parting) * max(0, 1 - gap / 2.6)" },
  each: {
    size: "48 + 10 * hash(i + 4)",
    hue: "150 + 47 * i",
    toX: "hereX - was(px)",
    toY: "hereY - was(py)",
    pushX: "pressed * toX / 45",
    pushY: "pressed * toY / 45",
    phase: `was(phase) + (0.26 + 0.1 * hash(i + 2)) * (1 + 0.8 * together + 1.6 * parting) / 120`,
  },
  drag: 0.3,
});
const met = came({ group: GROUP, count: COUNT }, "together", 0.15);
const parted = came({ group: GROUP, count: COUNT }, "parting", 0.15);

/** The rings of the `k`th pool: each born at its heart and gone at its rim. */
const rings = (k: number) => ({
  count: RINGS,
  steps: [{ set: { out: `i + fract(p${k})`, share: `out / ${RINGS}`, x: `x${k}`, y: `y${k}` } }],
  each: { ring: { kind: "ring", blend: "add", properties: { radius: `4 + ${APART} * out`, width: `${APART * 0.62}`, alpha: `0.62 * min(1, 2 * out) * (1 - share) ^ 0.8`, "fill.l": 0.68, "fill.c": 0.17, "fill.h": `h${k} + 40 * share` } } },
}) as const;

const FIELD: EntityDefinition = {
  components: {
    reach: everywhere,
    dark: backdrop(0.09, 0.04, 260),
    lattice: { kind: "contour", properties: { level: { rest: 0.55 }, lines: { rest: 0 }, opacity: { rest: 0.75 } } },
    drop: voice("water", ["met"], 57, { bright: 6000, strike: 0.6, ring: 1.4, space: 0.5 }),
    tone: voice("glass", ["met"], 60, { bright: 6000, strike: 0.45, ring: 2, space: 0.6 }),
    leave: voice("harp", ["parted"], 52, { bright: 5200, strike: 0.4, ring: 1.6, space: 0.5 }),
  },
  order: ["reach", "dark", GROUP, ...several(COUNT, (k) => `rings ${k}`), "lattice"],
  arrangements: {
    [GROUP]: { count: COUNT, each: { heart: { kind: "disc", properties: { radius: "48 + 10 * hash(i + 4)", "fill.l": 0.3, "fill.c": 0.1, "fill.h": "150 + 47 * i", opacity: 0.22 } } } },
    ...Object.fromEntries(several(COUNT, (k) => [`rings ${k}`, rings(k)])),
  },
  properties: {},
  charts: { [POOLS]: STEPS },
  nodes: {
    ...MOVES.nodes,
    ...written({
      ...STIMULUS,
      ...HERE,
      ...met.lines, ...parted.lines,
      // In step: all that are together lean on one clock and one hue.
      clock: "was(clock) + 0.46 / 120",
      many: several(COUNT, (k) => `t${k}`).join(" + ") + " + 0.001",
      hueOfAll: `was(hueOfAll) + ((${several(COUNT, (k) => `t${k} * hue${k}`).join(" + ")} + 0.24) / many - was(hueOfAll)) * 0.02`,
      ...Object.assign({}, ...several(COUNT, (k) => ({
        [`p${k}`]: `phase${k} + t${k} * lean${k}`,
        [`lean${k}`]: `was(lean${k}) + (clock - phase${k} + round(phase${k} - clock) - was(lean${k})) * 0.05`,
        [`h${k}`]: `mix(hue${k}, hueOfAll, t${k})`,
        [`x${k}`]: `at${k}x`,
        [`y${k}`]: `at${k}y`,
      }))),
      metTone: "keep(57 + 5 * (togetherWho % 2) + 7 * (togetherWho % 3 == 1) + 12 * (togetherWho > 2), togetherCame)",
      partedTone: "keep(45 + 7 * (partingWho % 2) + 12 * (partingWho % 3 == 2), partingCame)",
    }, {
      ...met.reads, ...parted.reads,
      ...Object.assign({}, ...several(COUNT, (k) => ({ [`t${k}`]: `pools ${k + 1} together`, [`phase${k}`]: `pools ${k + 1} phase`, [`hue${k}`]: `pools ${k + 1} hue`, [`at${k}x`]: `pools ${k + 1} px`, [`at${k}y`]: `pools ${k + 1} py` }))),
    }),
  },
  links: [...MOVES.links, set("metTone", "tone.note"), set("metTone", "drop.note"), set("partedTone", "leave.note")],
  racks: {
    joins: looks(POOLS, "together", HEART, [{ to: `${HEART}.fill.l`, scale: 0.45 }, { to: `${HEART}.scale`, scale: -0.3 }]),
    leaves: looks(POOLS, "parting", HEART, [{ to: `${HEART}.scale`, scale: -0.6 }]),
    stirs: looks(POOLS, "stirred", HEART, [{ to: `${HEART}.fill.l`, scale: 0.16 }]),
  },
  exposes: { properties: [], events: { met: { when: "togetherCame" }, parted: { when: "partingCame" } } },
};
export const CROSSING = heardScene("field", FIELD);
