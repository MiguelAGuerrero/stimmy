// Orchard: a tree, and what each kind of sound does to it (docs/heard-plan.md).
//
//   low     rain: the roots drink, the tree grows, and three twigs bud
//   high    sun: every bud opens, and in a while each flower is fruit
//   rough   wind: what is ripe falls to the basket; a flower not yet fruit is
//           blown off, and its twig is bare again
//
// None of them is the good one: a harvest is all three, in that order. Twelve
// in the basket and the year turns, another fruit on a larger tree.

import type { EntityDefinition } from "../../src/scene/index.ts";
import { chartBy, colour } from "./build.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere, ridge } from "./pictured.ts";
import { heardScene, HERE, less, once, over, scaleOf, set, several, STIMULUS, UNDER, voice } from "./stimulus.ts";

/** Where the twigs are, about the middle of the crown. */
const TWIGS = [[-88, 12], [-62, -46], [-20, -74], [30, -78], [72, -44], [92, 10], [48, 24], [2, -18], [-42, 28]] as const;
const COUNT = TWIGS.length;
const CROWN = -62;
const GROUND = 118;
const BASKET = { x: 128, y: 132 };
const HARVEST = 12;
/** From here up a sound is wind; below it, from here up it is sun, else rain. */
const [ROUGH, HIGH] = [0.5, 0.4];
const sum = (word: string, upTo: number = COUNT) => (upTo === 0 ? "0" : several(upTo, (k) => `${word}${k}`).join(" + "));
const among = (of: 0 | 1) => TWIGS.map((at, k) => `(i == ${k}) * (${at[of]})`).join(" + ");

const ORCHARD_TREE: EntityDefinition = {
  components: {
    reach: everywhere,
    sky: backdrop(0.42, 0.07, 240),
    halo: { kind: "glow", properties: { spread: { rest: 80 }, strength: { rest: 0.7 }, x: { rest: -118 }, y: { rest: -178 }, ...colour("fill", 0.93, 0.13, 85) } },
    sun: { kind: "disc", properties: { radius: { rest: 24 }, x: { rest: -118 }, y: { rest: -178 }, ...colour("fill", 0.95, 0.12, 90) } },
    ground: { kind: "free", properties: { radius: { rest: 700 }, corners: { rest: 4 }, stretch: { rest: 5 }, tall: { rest: 1.4 }, ...colour("fill", 0.32, 0.07, 130) } },
    wet: { kind: "glow", properties: { spread: { rest: 90 }, tall: { rest: 0.35 }, strength: { rest: 0 }, y: { rest: GROUND + 18 }, ...colour("fill", 0.6, 0.12, 230) } },
    trunk: { kind: "form", properties: { y: { rest: 46 }, radius: { rest: 86 }, points: { rest: 4 }, pinch: { rest: 2 }, round: { rest: 1.4 }, stretch: { rest: 0.2 }, ...colour("fill", 0.32, 0.06, 50) } },
    basket: { kind: "free", properties: { x: { rest: BASKET.x }, y: { rest: BASKET.y + 22 }, radius: { rest: 38 }, corners: { rest: 4 }, tall: { rest: 0.62 }, rounding: { rest: 0.6 }, ...colour("fill", 0.5, 0.09, 65), strokeWidth: { rest: 2 }, ...colour("stroke", 0.68, 0.1, 75) } },
    drip: voice("drum", ["rained"], 40, { bright: 1800, strike: 0.75, ring: 0.5, space: 0.2 }),
    drops: voice("water", ["rained"], 57, { bright: 5000, strike: 0.4, ring: 1.1, space: 0.3 }),
    beam: voice("glass", ["shone"], 76, { bright: 8000, strike: 0.75, ring: 1.2, space: 0.4 }),
    gust: voice("shaker", ["blew"], 57, { bright: 7000, strike: 0.6, ring: 0.5, space: 0.2 }),
    blow: voice("wind", [], 60, { bright: 5000, space: 0.3 }),
    caught: voice("marimba", ["caught"], 72, { bright: 9000, strike: 0.9, ring: 0.8, space: 0.25 }),
    caught2: voice("bell", ["caught"], 84, { bright: 9000, strike: 0.5, ring: 0.9, space: 0.35 }),
    ripens: voice("kalimba", ["ripened"], 67, { bright: 5000, strike: 0.4, ring: 0.8, space: 0.3 }),
    year: voice("choir", ["turned"], 55, { bright: 5000, strike: 0.8, ring: 3, space: 0.6 }),
    year2: voice("harp", ["turned"], 84, { bright: 9000, strike: 0.75, ring: 2.4, space: 0.5, echo: 0.5 }),
  },
  order: ["reach", "sky", "halo", "rays", "sun", "hills", "ground", "wet", "trunk", "boughs", "leaves", "twig", "heap", "basket", "rain", "gusts", "burst", "light", "bits"],
  arrangements: {
    ...UNDER,
    rays: {
      count: 14,
      path: { x: -118, y: -178 },
      steps: [{ set: { way: "tau * i / 14 + 0.1 * turned", far: "60 + 70 * shine", x: "far * cos(way)", y: "far * sin(way)", angle: "57.3 * way + 90" } }],
      each: { ray: { kind: "form", blend: "add", properties: { points: 2, pinch: 0.7, round: 0.7, stretch: 0.28, radius: "18 + 90 * shine", alpha: "0.25 + 0.6 * shine", "fill.l": 0.8, "fill.c": 0.12, "fill.h": 85 } } },
    },
    hills: ridge(3, 45, 50, 0.4, 0.07, 150),
    boughs: {
      count: COUNT,
      path: { y: 20 },
      steps: [{ set: { tx: among(0), ty: `(${among(1)}) + ${CROWN} - 20`, x: "0.5 * tx * grown", y: "0.5 * ty * grown", angle: "57.3 * atan2(ty, tx) + 90" } }],
      each: { bough: { kind: "form", properties: { points: 2, pinch: 1.4, round: 1, stretch: 0.13, radius: "sqrt(tx * tx + ty * ty) * grown * 0.5", "fill.l": 0.34, "fill.c": 0.06, "fill.h": 50 } } },
    },
    leaves: {
      count: 46,
      path: { y: CROWN },
      steps: [{ set: { way: "2.39996 * i", far: "18 * sqrt(i) * grown", x: "far * cos(way) * 1.05 + sways * (12 - far * sin(way) * 0.12) + 1.6 * sin(time * 1.3 + i)", y: "far * sin(way) * 0.8" } }],
      each: { leaf: { kind: "form", properties: { radius: "(24 + 9 * hash(i)) * grown", points: 5, pinch: 2.4, round: 2.6, angle: "72 * hash(i + 3) + 40 * sways", "fill.l": "0.42 + 0.13 * hash(i + 6) + 0.1 * shine", "fill.c": 0.12, "fill.h": "leafHue + 16 * hash(i + 8)" } } },
    },
    // Low: rain, for as long as it is loud.
    rain: {
      count: 60,
      emits: { life: 0.75, rate: "80 * wetness" },
      steps: [{ set: { x: "420 * (hash(throw * 3 + 1) - 0.5) - 30 * t", y: "-230 + 370 * t * (0.75 + 0.25 * hash(throw))", angle: 5 } }],
      each: { drop: { kind: "form", properties: { points: 2, pinch: 0.8, round: 0.8, stretch: 0.2, radius: "(6 + 5 * hash(throw + 4)) * (t > 0)", alpha: 0.75, "fill.l": 0.8, "fill.c": 0.09, "fill.h": 230 } } },
    },
    // Rough: leaves on the wind.
    gusts: {
      count: 40,
      emits: { life: 1, rate: "45 * windy" },
      steps: [{ set: { x: "-230 + 480 * t", y: "-190 + 330 * hash(throw * 5) + 26 * sin(6 * t + 9 * hash(throw))", angle: "500 * t + 360 * hash(throw)" } }],
      each: { leaf: { kind: "form", properties: { points: 2, pinch: 0.8, round: 0.8, stretch: 0.5, radius: "9 * wave(t)", "fill.l": 0.68, "fill.c": 0.13, "fill.h": "leafHue - 30 * hash(throw + 2)" } } },
    },
    heap: {
      count: HARVEST,
      steps: [{ set: { row: "floor(i / 4)", x: `${BASKET.x} - 22.5 + 15 * (i % 4) + 6 * (row % 2)`, y: `${BASKET.y} + 6 - 10 * row - yearly * (150 * sin(3.14 * yearly) + 260 * hash(i))` } }],
      each: { fruit: { kind: "form", properties: { radius: 9.5, points: 0, alpha: "i < shown", x: "yearly * 420 * (hash(i + 3) - 0.75)", "fill.l": 0.68, "fill.c": 0.19, "fill.h": "fruitHue + 12 * hash(i)", strokeWidth: 1.2, "stroke.l": 0.85, "stroke.c": 0.12, "stroke.h": "fruitHue" } } },
    },
    burst: {
      count: 40,
      path: { y: CROWN },
      steps: [{ set: { way: "2.39996 * i", far: "40 + 210 * sqrt(yearly) * (0.4 + 0.6 * hash(i))", x: "far * cos(way)", y: "far * sin(way) + 90 * yearly * yearly", angle: "57.3 * way + 400 * yearly" } }],
      each: { petal: { kind: "form", properties: { points: 5, pinch: 1, round: 3, radius: "14 * wave(yearly)", "fill.l": 0.88, "fill.c": 0.1, "fill.h": "fruitHue + 60 * (hash(i + 2) - 0.5)" } } },
    },
  },
  repeats: {
    twig: {
      count: COUNT,
      components: {
        halo: { kind: "glow", blend: "add", properties: { spread: { rest: 20 }, strength: { rest: 0 }, ...colour("fill", 0.88, 0.12, 85) } },
        flower: { kind: "form", properties: { radius: { rest: 0 }, points: { rest: 5 }, pinch: { rest: 1 }, round: { rest: 3 }, ...colour("fill", 0.92, 0.08, 0), strokeWidth: { rest: 1 }, ...colour("stroke", 0.75, 0.14, 0) } },
        fruit: { kind: "disc", properties: { radius: { rest: 0 }, ...colour("fill", 0.68, 0.19, 28), strokeWidth: { rest: 1.4 }, ...colour("stroke", 0.86, 0.12, 40) } },
        ring: { kind: "ring", blend: "add", properties: { radius: { rest: 0 }, width: { rest: 1 }, alpha: { rest: 0 }, ...colour("fill", 0.97, 0.08, 90) } },
      },
      // 0 bare, 1 a bud, 2 a flower, 3 fruit, 4 on its way down.
      nodes: written({
        before: several(COUNT, (k) => `(i == ${k}) * before${k}`).join(" + "),
        bare: "was(is) == 0",
        buds: "rains and bare and before < 3",
        // They open and fall one after another, not all at once.
        late: "0.045 * ((i * 4) % 9)",
        told: "(was(told) or shines and was(is) == 1) and was(is) == 1",
        opens: "was(is) == 1 and told and since(not told) > late",
        ripes: "was(is) == 2 and since(opens) > 1.6 + 3 * late",
        shaken: "(was(shaken) or blows and was(is) == 3) and was(is) == 3",
        drops: "was(is) == 3 and shaken and since(not shaken) > late",
        spoils: "blows and was(is) == 2 and since(opens) > 0.2",
        falling: "since(drops)",
        lands: "was(is) == 4 and falling > 0.62",
        is: "was(is) + buds + opens + ripes + drops - 4 * lands - 2 * spoils",
        restX: `(${among(0)}) * grown + 14 * sways`,
        restY: `(${among(1)}) * grown + ${CROWN}`,
        share: "clamp(falling / 0.62, 0, 1) * (is == 4)",
        // Up a little as it comes away, then down to the basket.
        x: `mix(restX, ${BASKET.x}, share)`,
        y: `restY + (${BASKET.y - 8} - restY) * share * share - 70 * share * (1 - share)`,
        flowerSize: "(is == 1) * (5 + 2 * min(1, 4 * since(buds))) + (is == 2) * (7 + 11 * min(1, 5 * since(opens)) + 7 * max(0, 1 - 4 * since(opens)))",
        flowerHue: "mix(130, fruitHue - 20, is == 2)",
        flowerLight: "mix(0.7, 0.93, is == 2)",
        turn: "(is == 2) * 90 * min(1, 3 * since(opens)) + 30 * sways",
        fruitSize: "(is == 3) * (13 * min(1, 3 * since(ripes)) + 5 * max(0, 1 - 4 * since(ripes))) + (is == 4) * 13",
        hue: "fruitHue",
        glowing: "(is == 2) * 0.35 + (is == 3) * 0.3 + 0.6 * max(0, 1 - 3 * since(opens)) * (is == 2)",
        flash: "max(clamp(1 - 3 * since(opens), 0, 1) * (is == 2), clamp(1 - 3 * since(ripes), 0, 1) * (is == 3))",
        ringSize: "10 + 34 * (1 - flash)",
        ringWide: "1 + 4 * flash",
      }, { i: "@index" }),
      links: [
        set("x", "halo.x"), set("y", "halo.y"), set("glowing", "halo.strength"),
        set("x", "flower.x"), set("y", "flower.y"), set("flowerSize", "flower.radius"), set("flowerHue", "flower.fill.h"), set("flowerLight", "flower.fill.l"), set("flowerHue", "flower.stroke.h"), set("turn", "flower.angle"),
        set("x", "fruit.x"), set("y", "fruit.y"), set("fruitSize", "fruit.radius"), set("hue", "fruit.fill.h"),
        set("restX", "ring.x"), set("restY", "ring.y"), set("ringSize", "ring.radius"), set("ringWide", "ring.width"), set("flash", "ring.alpha"),
      ],
    },
  },
  properties: {},
  charts: {
    "": chartBy({
      growing: { at: [0, 0], goes: [{ to: "harvest", when: [once("twelve in the basket")] }] },
      // Which weather the last sound was.
      rain: { at: [0, 0], in: "growing", comes: 0.3, goes: [{ to: "wind", when: [over("rough", ROUGH)] }, { to: "sun", when: [over("high", HIGH)] }] },
      sun: { at: [240, 0], in: "growing", comes: 0.3, goes: [{ to: "wind", when: [over("rough", ROUGH)] }, { to: "rain", when: [less("high", HIGH)] }] },
      wind: { at: [120, 150], in: "growing", comes: 0.3, goes: [{ to: "rain", when: [less("rough", ROUGH)] }] },
      harvest: { at: [560, 60], goes: [{ to: "growing", when: [once("year turns")] }] },
    }),
  },
  nodes: written({
    ...STIMULUS,
    ...HERE,
    // Which of the three it was.
    blows: `struck and rough > ${ROUGH}`,
    rains: `struck and rough <= ${ROUGH} and high <= ${HIGH}`,
    shines: `struck and rough <= ${ROUGH} and high > ${HIGH}`,
    // And while a sound goes on, the weather is as it is: loud, and of its kind.
    tends: "max(clamp(1.4 * heardLoud, 0, 1), pressed)",
    nowHigh: "mix(heardHigh, high, down)",
    nowRough: "mix(heardRough, rough, down)",
    wetness: "max(max(0, 1 - 1.4 * since(rains)) * (played > 0), tends * (nowRough < 0.5) * clamp(1 - 2.5 * nowHigh, 0, 1))",
    shineTo: "max(max(0, 1 - 1.2 * since(shines)) * (played > 0), tends * (nowRough < 0.5) * clamp(2 * nowHigh - 0.5, 0, 1))",
    shine: "was(shine) + (shineTo - was(shine)) * 0.12",
    windTo: "max(max(0, 1 - 1.3 * since(blows)) * (played > 0), tends * clamp(2 * nowRough - 0.6, 0, 1))",
    windy: "was(windy) + (windTo - was(windy)) * 0.1",
    sways: "windy * (0.7 + 0.5 * sin(26 * since(windy < 0.01)))",
    played: "was(played) + struck",
    drinks: "min(1, 0.55 + 0.06 * was(drunk) + 0.05 * was(years))",
    drunk: "was(drunk) + rains",
    grown: "was(grown) + (drinks - was(grown)) * 0.05 + (was(grown) == 0) * 0.5",
    // How many twigs before each are bare, so three bud whichever they are.
    ...Object.fromEntries(several(COUNT, (k) => [`before${k}`, sum("bare", k)])),
    landed: sum("lands"),
    ripened: `${sum("ripes")} > 0`,
    shown: "(was(shown) + landed) * (1 - was(turnsOver))",
    full: `shown >= ${HARVEST}`,
    turned: "full and not was(full)",
    yearly: "full * clamp(since(not full) / 2.8, 0, 1)",
    turnsOver: "yearly >= 1",
    "twelve in the basket": "turned",
    "year turns": "turnsOver",
    years: "was(years) + was(turnsOver)",
    // Apples, plums, limes, oranges; and the leaves with them.
    fruitTo: "(years % 4 == 0) * 28 + (years % 4 == 1) * 325 + (years % 4 == 2) * 115 + (years % 4 == 3) * 62",
    fruitHue: "was(fruitHue) + (fruitTo - was(fruitHue)) * 0.02 + (was(fruitHue) == 0) * 28",
    leafTo: "(years % 4 == 0) * 135 + (years % 4 == 1) * 165 + (years % 4 == 2) * 95 + (years % 4 == 3) * 40",
    leafHue: "was(leafHue) + (leafTo - was(leafHue)) * 0.02 + (was(leafHue) == 0) * 135",
    skyLight: "0.42 - 0.13 * min(1, wetness) + 0.16 * shine + 0.12 * sin(3.14 * yearly)",
    skyHue: "240 + 25 * min(1, wetness)",
    sunBig: "24 + 14 * shine",
    sunWide: "70 + 90 * shine",
    sunStrong: "0.7 - 0.45 * min(1, wetness) + 0.4 * shine",
    puddle: "0.7 * min(1, wetness)",
    earth: `${GROUND} + 700`,
    tall: "100 * grown",
    trunkY: "118 - 97 * grown",
    basketTall: "0.62 - 0.12 * max(0, 1 - 6 * since(landed > 0))",
    // Heard.
    rainsBy: "rains and byFinger",
    shinesBy: "shines and byFinger",
    blowsBy: "blows and byFinger",
    rainNote: "34 + 30 * high",
    shineNote: scaleOf("floor(high * 12) - 2"),
    howls: "0.14 * windy * byHand",
    byHand: "keep(byFinger, struck)",
    catches: "landed > 0",
    catchNote: scaleOf("max(shown - 1, 0)"),
    catchNote2: "catchNote + 12",
  }, Object.fromEntries(["bare", "lands", "ripes"].flatMap((word) => several(COUNT, (k) => [`${word}${k}`, `twig ${k + 1} ${word}`])))),
  links: [
    set("skyLight", "sky.fill.l"), set("skyHue", "sky.fill.h"), set("sunBig", "sun.radius"), set("sunWide", "halo.spread"), set("sunStrong", "halo.strength"),
    set("earth", "ground.y"), set("puddle", "wet.strength"), set("tall", "trunk.radius"), set("trunkY", "trunk.y"), set("basketTall", "basket.tall"),
    set("rainNote", "drip.note"), set("shineNote", "beam.note"), set("howls", "blow.level"), set("catchNote", "caught.note"), set("catchNote2", "caught2.note"),
  ],
  exposes: {
    properties: [],
    events: { rained: { when: "rainsBy" }, shone: { when: "shinesBy" }, blew: { when: "blowsBy" }, caught: { when: "catches" }, ripened: { when: "ripened" }, turned: { when: "turned" } },
  },
};

export const ORCHARD = heardScene("tree", ORCHARD_TREE);
