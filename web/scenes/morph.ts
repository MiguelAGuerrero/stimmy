// Morph: one shape that is what is heard (docs/heard-plan.md), all along it and
// not only as it lands.
//
//   high    more corners, warmer, lighter, quicker round
//   rough   its corners drawn out to spikes
//   loud    larger
//
// Its outline goes out from it as it was, so a sound that rises leaves its rise
// written round it, a line a moment. What moved far enough before it ended is
// kept, as the shape it ended in, round the rim: a kick held flat leaves
// nothing, a riser a star. Six kept, they go in and it opens.
//
// A finger plays it by where it is, up for high and right for rough. Two
// fingers shape it, and its voice with it: apart is higher and brighter, round
// is rougher, and what they did to it stays for the next sound. A sound of
// one's own that is playing they bend as it plays (`tape`, web/audio/bend.ts),
// and the shape follows what it has become.

import { FINGER_FAR } from "../../src/library/index.ts";
import { chartRef, type EntityDefinition } from "../../src/scene/index.ts";
import { chartBy, colour } from "./build.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere } from "./pictured.ts";
import { heardScene, hueOf, less, lightOf, once, over, set, SIDE, STIMULUS, TOP, voice } from "./stimulus.ts";

const KEPT = 6;
const RIM = 168;
/** Towards `to`, by so much of the way a step up and down. */
const towards = (it: string, to: string, up: number, down = up) => `was(${it}) + (${to} - was(${it})) * mix(${down}, ${up}, ${to} > was(${it}))`;

const SHAPE: EntityDefinition = {
  components: {
    reach: everywhere,
    dark: backdrop(0.14, 0.05, 275),
    halo: { kind: "glow", properties: { spread: { rest: 90 }, strength: { rest: 0.3 }, ...colour("fill", 0.6, 0.17, 290) } },
    outer: { kind: "form", properties: { radius: { rest: 50 }, points: { rest: 4 }, pinch: { rest: 5 }, round: { rest: 1 }, ...colour("fill", 0.5, 0.17, 290), strokeWidth: { rest: 2 }, ...colour("stroke", 0.95, 0.06, 90) } },
    inner: { kind: "form", properties: { radius: { rest: 30 }, points: { rest: 4 }, pinch: { rest: 5 }, round: { rest: 1 }, ...colour("fill", 0.7, 0.17, 290) } },
    core: { kind: "form", blend: "add", properties: { radius: { rest: 12 }, points: { rest: 4 }, pinch: { rest: 5 }, round: { rest: 1 }, ...colour("fill", 0.9, 0.08, 90) } },
    flash: { kind: "glow", blend: "add", properties: { radius: { rest: 10 }, spread: { rest: 80 }, strength: { rest: 0 }, ...colour("fill", 0.95, 0.08, 85) } },
    // The finger's: strings that open as they rise, and a rasp that comes in with the roughness.
    line: voice("strings", [], 48, { bright: 1200, space: 0.3 }),
    rasp: voice("sawtooth", [], 36, { bright: 900, space: 0.1 }),
    air: voice("wind", [], 60, { bright: 6000, space: 0.3 }),
    // The sounds played over it, bent by the two fingers.
    tape: { kind: "bend", properties: {} },
    caught: voice("bell", ["kept"], 72, { bright: 9000, strike: 0.85, ring: 1.6, space: 0.4 }),
    thump: voice("drum", ["kept"], 38, { bright: 2600, strike: 0.8, ring: 0.6, space: 0.2 }),
    opens: voice("choir", ["opened"], 52, { bright: 5000, strike: 0.8, ring: 3.4, space: 0.7 }),
    shines: voice("harp", ["opened"], 88, { bright: 9000, strike: 0.7, ring: 2.6, space: 0.6, echo: 0.5 }),
  },
  order: ["reach", "dark", "halo", "past", "sockets", "burst", "petals", "outer", "inner", "core", "flash"],
  arrangements: {
    // As it was, going out: what is heard, written round it.
    past: {
      count: 44,
      emits: { life: 3, rate: "4 + 10 * loud" },
      steps: [{ set: { far: "thrown(size) * (1 - 0.3 * t) + 190 * t" } }],
      each: { line: { kind: "form", properties: {
        radius: "far", points: "thrown(points)", pinch: "max(0.2, thrown(spikes))", round: 1, angle: "thrown(turn) + 24 * t * (0.3 + thrown(high))",
        fillAmount: 0, strokeWidth: "(0.6 + 4.5 * thrown(loud)) * (1 - 0.7 * t)", alpha: "(1 - t) * (0.12 + 0.88 * thrown(loud))",
        "stroke.l": "thrown(light)", "stroke.c": 0.17, "stroke.h": "thrown(hue)",
      } } },
    },
    sockets: {
      count: KEPT,
      steps: [{ set: { way: `tau * i / ${KEPT} - tau / 4`, x: `${RIM} * cos(way)`, y: `${RIM} * sin(way)` } }],
      each: { socket: { kind: "ring", properties: { radius: 13, width: 1.2, alpha: 0.4, "fill.l": 0.7, "fill.c": 0.08, "fill.h": 290 } } },
    },
    // What is let go of as one is kept, and more the more there was.
    burst: {
      count: 28,
      steps: [{ set: { way: "tau * i / 28", far: "size + gone * (90 + 130 * hash(i)) * (0.5 + kept)", x: "far * cos(way)", y: "far * sin(way)", angle: "360 * i / 28 + 90" } }],
      each: { shard: { kind: "form", blend: "add", properties: { points: 2, pinch: 0.7, round: 0.7, stretch: 0.45, radius: "(1 - gone) * (7 + 15 * kept)", "fill.l": 0.86, "fill.c": 0.15, "fill.h": "keptHue + 50 * (hash(i + 9) - 0.5)" } } },
    },
    petals: {
      count: 24,
      steps: [{ set: { way: "tau * i / 24 + 0.6 * opening", far: "150 * sqrt(opening)", x: "far * cos(way)", y: "far * sin(way)", angle: "360 * i / 24 + 90 + 34 * opening" } }],
      each: { petal: { kind: "form", blend: "add", properties: { points: 2, pinch: 0.8, round: 0.8, stretch: 0.5, radius: "76 * wave(min(opening * 1.2, 1))", "fill.l": 0.62, "fill.c": 0.2, "fill.h": "360 * i / 24 + 200 * opening" } } },
    },
  },
  repeats: {
    one: {
      count: KEPT,
      components: { star: { kind: "form", properties: { radius: { rest: 0 }, points: { rest: 4 }, pinch: { rest: 1 }, round: { rest: 1 }, ...colour("fill", 0.8, 0.17, 90), strokeWidth: { rest: 1.4 }, ...colour("stroke", 0.98, 0.04, 90) } } },
      nodes: written({
        mine: "keeps and was(count) == i",
        is: "(was(is) or mine) and not was(ends)",
        its: "keep(was(points), mine, 4)",
        itsSpikes: "keep(was(spikes), mine, 4)",
        itsHue: "keep(was(hue), mine)",
        itsLight: "keep(was(light), mine)",
        big: "keep(was(climb), mine)",
        came: "is * clamp(since(mine) / 0.5, 0, 1)",
        goes: "came * came * (3 - 2 * came) * (1 - opening * opening)",
        way: `${(2 * Math.PI) / KEPT} * i - ${Math.PI / 2} + 5 * opening`,
        x: `${RIM} * goes * cos(way)`,
        y: `${RIM} * goes * sin(way)`,
        size: "is * mix(60, 13 + 9 * big, goes)",
        round: "40 * since(mine) + 500 * opening",
      }, { i: "@index" }),
      links: [set("x", "star.x"), set("y", "star.y"), set("size", "star.radius"), set("its", "star.points"), set("itsSpikes", "star.pinch"), set("itsHue", "star.fill.h"), set("itsLight", "star.fill.l"), set("round", "star.angle")],
    },
  },
  properties: {},
  charts: {
    "": chartBy({
      gathering: { at: [0, 0], goes: [{ to: "opening", when: [once("six kept")] }] },
      still: { at: [0, 0], in: "gathering", goes: [{ to: "sounding", when: [over("heard", 0.05)] }] },
      sounding: { at: [240, 0], in: "gathering", comes: 0.1, goes: [{ to: "still", when: [less("heard", 0.05)] }, { to: "climbing", when: [over("climb", 0.32)] }] },
      // Gone far enough: ended now, it is kept.
      climbing: { at: [120, 150], in: "gathering", comes: 0.2, goes: [{ to: "still", when: [less("heard", 0.05)] }] },
      opening: { at: [560, 60], goes: [{ to: "gathering", when: [once("all let go")] }] },
    }),
  },
  nodes: written({
    ...STIMULUS,
    // The finger: where it came down, and where it has gone.
    touched: "note > 0.02 or hit > 0.02 and heardHit == 0 and heardLoud < 0.02 or finger > 0 or pinching > 0",
    // Two fingers never land or lift as one: over a sound, one alone is only heard once it is plain that it is alone.
    playing: "since(heardLoud > 0.02) < 0.25",
    alone: "pinching == 0 and since(not touched) > 0.15 and since(pinching > 0) > 0.3",
    down: "touched and (not playing or alone)",
    fromTap: `clamp(0.5 + tapUp * ${FINGER_FAR / 2 / TOP}, 0, 1)`,
    fromTapAcross: `clamp(0.5 + tapAcross * ${FINGER_FAR / 2 / SIDE}, 0, 1)`,
    landsAt: "keep(fromTap, byFinger, 0.4)",
    landsAcross: "keep(fromTapAcross, byFinger, 0.2)",
    isUp: `keep(mix(landsAt, clamp(0.5 + fingerUp * ${FINGER_FAR / 2 / TOP}, 0, 1), finger > 0), down and pinching == 0, 0.4)`,
    isAcross: `keep(mix(landsAcross, clamp(0.5 + fingerAcross * ${FINGER_FAR / 2 / SIDE}, 0, 1), finger > 0), down and pinching == 0, 0.2)`,
    // Two fingers: added to what they did before, and kept.
    apart: "clamp(was(apart) + (pinching > 0) * (pinch - was(pinch)), -1, 1)",
    round: "clamp(was(round) + (pinching > 0) * (twist - was(twist)), -1, 1)",
    bentTo: "14 * apart",
    // What is heard, whichever it is of.
    loudTo: "max(heardLoud, 0.75 * down)",
    highTo: "keep(clamp(mix(heardHigh + 0.35 * apart, isUp + 0.6 * apart, down), 0, 1), loudTo > 0.04, 0.3)",
    roughTo: "keep(clamp(mix(heardRough + 0.5 * round, isAcross + 0.8 * round, down), 0, 1), loudTo > 0.04, 0.05)",
    loud: towards("loud", "loudTo", 0.2, 0.035),
    high: towards("high", "highTo", 0.09),
    rough: towards("rough", "roughTo", 0.09),
    // How far it has gone since it began: what is held back, to be let go of.
    level: "1.1 * high + 0.6 * rough",
    sounds: "loudTo > 0.05",
    heard: "loudTo + 0",
    lasting: "sounds * (was(lasting) + 1 / 120)",
    from: "keep(level, sounds and lasting < 0.12)",
    climb: "sounds * min(max(was(climb), abs(level - from) * (lasting > 0.12)), 1.4)",
    keeps: `sounds == 0 and climbing and was(count) < ${KEPT}`,
    kept: "keep(was(climb), keeps)",
    keptHue: "keep(was(hue), keeps)",
    gone: "clamp(since(keeps) / 0.9, 0, 1) * (kept > 0) + (kept == 0)",
    count: "(was(count) + keeps) * (1 - was(ends))",
    full: `count >= ${KEPT}`,
    unfolds: "full and since(not full) > 0.7 and not (was(unfolded))",
    unfolded: "full and (was(unfolded) or unfolds)",
    opening: "unfolded * clamp(since(not unfolded) / 3, 0, 1)",
    ends: "opening >= 1",
    "six kept": "unfolds",
    "all let go": "ends",
    // What it looks like.
    points: "3 + round(13 * high)",
    spikes: "9 * (0.55 / 9) ^ rough",
    size: "34 + 62 * loud + 20 * climb + 30 * unfolded * (1 - opening)",
    turn: "was(turn) + (12 + 150 * high * loud) / 120 + 90 * (round - was(round))",
    turnBack: "-0.7 * turn",
    shakes: "climb * climb * 3.4 * sin(since(0) * 90)",
    hue: hueOf("high"),
    light: lightOf("high"),
    fillLight: "light - 0.12",
    middle: "size * (0.62 - 0.1 * rough)",
    heart: "size * (0.2 + 0.3 * climb)",
    haloWide: "50 + 90 * loud + 70 * climb",
    haloStrong: "0.18 + 0.5 * loud",
    dark: "0.15 - 0.09 * min(climb, 1) + 0.05 * (1 - gone)",
    flashes: "(1 - gone) * (1 - gone) * (0.2 + 0.35 * kept) * (kept > 0)",
    hears: "max(0.001, loud) * down",
    lineLevel: "0.34 * hears * (1 - 0.5 * rough)",
    lineNote: "38 + 46 * high",
    lineBright: "500 + 7500 * high * high + 900 * rough",
    raspLevel: "0.2 * hears * rough",
    raspNote: "lineNote - 12",
    raspBright: "500 + 5000 * rough * (0.3 + high)",
    airLevel: "0.3 * hears * rough * (0.3 + high)",
    keptNote: "keep(60 + 12 * floor(was(count) / 5) + 2 * (was(count) % 5) + (was(count) % 5 >= 3), keeps, 60)",
  }, { climbing: chartRef("", "climbing") }),
  links: [
    ...["outer", "inner", "core"].flatMap((it) => [set("points", `${it}.points`), set("spikes", `${it}.pinch`)]),
    set("size", "outer.radius"), set("middle", "inner.radius"), set("heart", "core.radius"),
    set("turn", "outer.angle"), set("turnBack", "inner.angle"), set("turn", "core.angle"),
    set("hue", "outer.fill.h"), set("fillLight", "outer.fill.l"), set("hue", "inner.fill.h"), set("light", "inner.fill.l"),
    ...["outer", "inner", "core"].map((it) => ({ from: "shakes", to: `${it}.x`, scale: 1 })),
    set("haloWide", "halo.spread"), set("haloStrong", "halo.strength"), set("hue", "halo.fill.h"), set("dark", "dark.fill.l"), set("flashes", "flash.strength"),
    set("lineLevel", "line.level"), set("lineNote", "line.note"), set("lineBright", "line.bright"),
    set("raspLevel", "rasp.level"), set("raspNote", "rasp.note"), set("raspBright", "rasp.bright"), set("airLevel", "air.level"),
    set("keptNote", "caught.note"), set("bentTo", "tape.pitch"), set("apart", "tape.bright"), set("round", "tape.rough"),
  ],
  exposes: { properties: [], events: { kept: { when: "keeps" }, opened: { when: "unfolds" } } },
};

export const MORPH = heardScene("shape", SHAPE);
