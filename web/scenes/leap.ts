// Leap: a game of when, played with sounds (docs/heard-plan.md).
//
//   a sound    a leap, as high as the sound is: a kick hops, a chime soars
//   its rough  what leaps has spikes, and only spikes break a block
//   again      a leap from wherever it is: a roll hovers, an echo comes down
//              by bounces, each lower
//
// Coins and blocks come over a hill at heights of their own. Each one taken
// chimes a note above the last and goes up to its place in the sky; sixteen,
// and the sun comes up on another country.

import type { EntityDefinition } from "../../src/scene/index.ts";
import { chartBy, colour } from "./build.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere } from "./pictured.ts";
import { heardScene, HERE, hueOf, once, ROUGH, scaleOf, set, several, STIMULUS, TOUCHES, UNDER, voice } from "./stimulus.ts";

const ITEMS = 6;
/** Between one thing that comes and the next, in scene pixels, and how fast they come. */
const APART = 128;
const SPEED = 118;
const WAY = ITEMS * APART;
/** Where the ball is, and the ground. */
const BALL = -84;
const GROUND = 146;
/** How long a leap takes, how high the lowest is, and how much higher the highest. */
const LASTS = 0.74;
const [LEAST, MORE] = [34, 212];
const PLACES = 16;
const sum = (word: string) => several(ITEMS, (k) => `${word}${k}`).join(" + ");
/** The place of the `k`th taken, along an arc over it all. */
const placeX = (k: string) => `(-168 + 336 * (${k}) / ${PLACES - 1})`;
const placeY = (k: string) => `(-158 - 34 * (1 - ((${k}) / ${(PLACES - 1) / 2} - 1) ^ 2))`;

const LAND: EntityDefinition = {
  components: {
    reach: everywhere,
    sky: backdrop(0.2, 0.08, 280),
    halo: { kind: "glow", properties: { spread: { rest: 90 }, strength: { rest: 0.7 }, x: { rest: 60 }, y: { rest: 60 }, ...colour("fill", 0.85, 0.14, 70) } },
    sun: { kind: "disc", properties: { radius: { rest: 38 }, x: { rest: 60 }, y: { rest: 60 }, ...colour("fill", 0.93, 0.13, 85) } },
    ground: { kind: "free", properties: { radius: { rest: 700 }, corners: { rest: 4 }, stretch: { rest: 5 }, tall: { rest: 1.4 }, y: { rest: 0 }, ...colour("fill", 0.24, 0.08, 285) } },
    shadow: { kind: "disc", properties: { radius: { rest: 16 }, tall: { rest: 0.25 }, x: { rest: BALL }, y: { rest: GROUND + 4 }, ...colour("fill", 0.05, 0.03, 285) } },
    glow: { kind: "glow", blend: "add", properties: { x: { rest: BALL }, spread: { rest: 30 }, strength: { rest: 0.4 }, ...colour("fill", 0.8, 0.16, 60) } },
    ball: { kind: "form", properties: { x: { rest: BALL }, radius: { rest: 17 }, points: { rest: 9 }, pinch: { rest: 9 }, round: { rest: 1 }, ...colour("fill", 0.8, 0.17, 60), strokeWidth: { rest: 2 }, ...colour("stroke", 0.98, 0.04, 90) } },
    hop: voice("marimba", ["hopped"], 60, { bright: 6000, strike: 0.7, ring: 0.5, space: 0.12 }),
    smash: voice("drum", ["smashed"], 50, { bright: 5200, strike: 0.7, ring: 0.3, space: 0.12 }),
    coin: voice("bell", ["took"], 72, { bright: 10000, strike: 0.9, ring: 0.8, space: 0.25 }),
    coin2: voice("bell", ["took2"], 77, { bright: 10000, strike: 0.9, ring: 1.4, space: 0.3 }),
    crack: voice("wood", ["cracked"], 52, { bright: 7000, strike: 0.9, ring: 0.4, space: 0.2 }),
    knock: voice("wood", ["bumped"], 40, { bright: 1500, strike: 0.6, ring: 0.2 }),
    thud: voice("drum", ["landed"], 34, { bright: 900, strike: 0.35, ring: 0.2 }),
    dawn: voice("choir", ["dawned"], 55, { bright: 5000, strike: 0.8, ring: 3, space: 0.6 }),
    shine: voice("harp", ["dawned"], 84, { bright: 9000, strike: 0.75, ring: 2.4, space: 0.5, echo: 0.5 }),
  },
  order: ["reach", "sky", "halo", "rays", "sun", "far", "near", "ground", "tufts", "shadow", "trail", "places", "item", "glow", "ball", "burst", "light", "bits"],
  arrangements: {
    ...UNDER,
    rays: {
      count: 18,
      path: { x: 60, y: 60 },
      steps: [{ set: { way: "tau * i / 18", far: "90 + 150 * dawns", x: "far * cos(way)", y: "far * sin(way) + sunY - 60", angle: "360 * i / 18 + 90" } }],
      each: { ray: { kind: "form", blend: "add", properties: { points: 2, pinch: 0.7, round: 0.7, stretch: 0.3, radius: "110 * wave(dawns)", "fill.l": 0.7, "fill.c": 0.14, "fill.h": "70 + 40 * hash(i)" } } },
    },
    far: {
      count: 14,
      path: { y: GROUND },
      steps: [{ set: { x: "(i * 200 + 100000 - 0.18 * travel) % 2800 - 1400", y: "70 + 40 * hash(i)" } }],
      each: { hill: { kind: "disc", properties: { radius: "150 + 40 * hash(i + 5)", "fill.l": 0.3, "fill.c": 0.09, "fill.h": "land + 20" } } },
    },
    near: {
      count: 16,
      path: { y: GROUND },
      steps: [{ set: { x: "(i * 175 + 100000 - 0.45 * travel) % 2800 - 1400", y: "78 + 26 * hash(i + 3)" } }],
      each: { hill: { kind: "disc", properties: { radius: "100 + 30 * hash(i + 9)", "fill.l": 0.24, "fill.c": 0.09, "fill.h": "land" } } },
    },
    // The ground going by, at the pace things come.
    tufts: {
      count: 48,
      path: { y: GROUND },
      steps: [{ set: { x: "(i * 58 + 40 * hash(i) + 100000 - travel) % 2800 - 1400", y: "16 + 60 * hash(i + 2)" } }],
      each: { tuft: { kind: "disc", properties: { radius: "2 + 3 * hash(i + 7)", stretch: 3, "fill.l": 0.36, "fill.c": 0.1, "fill.h": "land" } } },
    },
    // Where the ball has been, in the colour of its sound.
    trail: {
      count: 26,
      emits: { life: 0.6, rate: "4 + 36 * flying" },
      steps: [{ set: { x: `${BALL} - ${SPEED} * age`, y: "thrown(ballY)" } }],
      each: { dot: { kind: "form", properties: { radius: "(1 - t) * 11 * thrown(flying)", points: 9, pinch: "max(0.2, thrown(spikes))", round: 1, alpha: 0.75, "fill.l": 0.76, "fill.c": 0.16, "fill.h": "thrown(hue)" } } },
    },
    places: {
      count: PLACES,
      steps: [{ set: { x: placeX("i"), y: placeY("i"), full: "i < shown" } }],
      each: {
        halo: { kind: "glow", blend: "add", properties: { spread: 14, strength: "0.5 * full + dawns * wave(dawns * 6 - i / 16)", "fill.l": 0.85, "fill.c": 0.14, "fill.h": 85 } },
        place: { kind: "disc", properties: { radius: "5 + 2.5 * full + 5 * wave(dawns)", "fill.l": "0.3 + 0.58 * full", "fill.c": "0.05 + 0.11 * full", "fill.h": 85, strokeWidth: 1.2, "stroke.l": "0.55 + 0.42 * full", "stroke.c": 0.07, "stroke.h": 85 } },
      },
    },
    // What flies from each one taken, or broken.
    burst: {
      count: 16,
      steps: [{ set: { way: "tau * i / 16 + hash(i)", far: "12 + (50 + 40 * hash(i + 4)) * sqrt(min(1, since0 / 0.5))", x: "burstX + far * cos(way)", y: "burstY + far * sin(way) + 130 * since0 * since0", angle: "360 * i / 16 + 90 + 300 * since0" } }],
      each: { shard: { kind: "form", blend: "add", properties: { points: "2 + 2 * burstRough", pinch: 0.8, round: 0.8, stretch: "0.5 + 0.5 * burstRough", radius: "11 * max(0, 1 - since0 / 0.6)", alpha: "score > 0 and since0 < 0.6", "fill.l": 0.9, "fill.c": 0.13, "fill.h": "mix(88, 30, burstRough)" } } },
    },
  },
  repeats: {
    item: {
      count: ITEMS,
      components: {
        halo: { kind: "glow", blend: "add", properties: { spread: { rest: 22 }, strength: { rest: 0.4 }, ...colour("fill", 0.85, 0.15, 85) } },
        coin: { kind: "form", properties: { radius: { rest: 13 }, points: { rest: 0 }, pinch: { rest: 9 }, round: { rest: 9 }, ...colour("fill", 0.84, 0.17, 85), strokeWidth: { rest: 2.5 }, ...colour("stroke", 0.97, 0.07, 95) } },
        mark: { kind: "form", properties: { radius: { rest: 6 }, points: { rest: 4 }, pinch: { rest: 0.7 }, round: { rest: 0.8 }, ...colour("fill", 0.97, 0.07, 95) } },
        ring: { kind: "ring", blend: "add", properties: { radius: { rest: 0 }, width: { rest: 1 }, alpha: { rest: 0 }, ...colour("fill", 0.97, 0.08, 90) } },
      },
      nodes: written({
        gone_: `travel + i * ${APART}`,
        lap: `floor(gone_ / ${WAY})`,
        comes: `${WAY / 2 + 60} - (gone_ - lap * ${WAY})`,
        which: `lap * ${ITEMS} + i`,
        block: "hash(which + 50) > 0.74 and which > 4",
        up: `${LEAST} + ${MORE} * (0.06 + 0.3 * floor(3.99 * hash(which + 11)))`,
        isY: `${GROUND} - 13 - up`,
        isThere: `clamp(1 - (abs(comes) - ${WAY / 2 - 60}) / 50, 0, 1)`,
        // The gap between it and the ball, which is caught from a little way off.
        meets: `abs(comes - ${BALL}) < 27 and abs(isY - ballY) < 30`,
        here: "unless(was(gone))",
        takes: "meets and here and (not block or rough > 0.45)",
        breaks: "takes and block",
        hits: "meets and here and block and rough <= 0.45 and not was(meets)",
        gone: "(was(gone) or takes) and lap == was(lap)",
        ago: "since(takes)",
        flies: "gone * clamp(ago / 0.45, 0, 1)",
        goes: "flies * flies * (3 - 2 * flies)",
        slot: "keep(was(shown), takes)",
        fromX: "keep(comes, takes)",
        x: `mix(mix(comes, fromX, gone), ${placeX("slot")}, goes) + 3 * sin(90 * since(hits)) * max(0, 1 - 3 * since(hits)) * block`,
        y: `mix(isY + 4 * sin(gone_ * 0.03) * unless(block), ${placeY("slot")}, goes)`,
        shows: "isThere * (goes < 1)",
        size: "mix(13, 7, goes) + 9 * gone * max(0, 1 - ago / 0.2)",
        // It turns as a coin does, edge on and back; a block is square and still.
        turning: "mix(abs(cos(gone_ * 0.022)) * 0.8 + 0.2, 1, max(block, gone))",
        corners: "4 * block * unless(gone)",
        tilt: "45 * block",
        hue: "mix(85, 25, block * unless(gone))",
        light: "mix(0.84, 0.5, block * unless(gone))",
        shine: "isThere * (0.4 * unless(block) + 0.9 * gone) * (goes < 1)",
        flash: "clamp(1 - ago / 0.4, 0, 1) * gone",
        ringSize: "14 + 58 * (1 - flash)",
        ringWide: "1 + 7 * flash",
      }, { i: "@index" }),
      links: [
        set("x", "halo.x"), set("y", "halo.y"), set("shine", "halo.strength"),
        set("x", "coin.x"), set("y", "coin.y"), set("shows", "coin.alpha"), set("size", "coin.radius"), set("turning", "coin.stretch"), set("corners", "coin.points"), set("tilt", "coin.angle"), set("hue", "coin.fill.h"), set("light", "coin.fill.l"),
        set("x", "mark.x"), set("y", "mark.y"), set("shows", "mark.alpha"), set("turning", "mark.stretch"),
        set("fromX", "ring.x"), set("isY", "ring.y"), set("ringSize", "ring.radius"), set("ringWide", "ring.width"), set("flash", "ring.alpha"),
      ],
    },
  },
  properties: {},
  charts: {
    "": chartBy({
      day: { at: [0, 0], goes: [{ to: "dawn", when: [once("sixteen taken")] }] },
      ...TOUCHES([0, 0], "day"),
      dawn: { at: [560, 0], goes: [{ to: "day", when: [once("sun up")] }] },
    }),
  },
  nodes: written({
    ...STIMULUS,
    ...HERE,
    travel: `was(travel) + ${SPEED} / 120 * (1 + 0.08 * was(stage))`,
    // The leap: from where it is, up as far as the sound is high, and down.
    leapt: "was(leapt) or struck",
    isUp: "keep(was(ballUp), struck)",
    apex: `keep((${LEAST} + ${MORE} * high) * (0.45 + 0.55 * hard), struck)`,
    share: `clamp(since(struck) / ${LASTS}, 0, 1)`,
    ballUp: "leapt * (isUp * (1 - share) * (1 - share) + max(apex - 0.25 * isUp, 0) * 4 * share * (1 - share))",
    ballY: `${GROUND} - 15 - ballUp`,
    flying: "leapt and share < 1",
    lands: "was(flying) and not flying",
    hue: hueOf("high"),
    spikes: "9 * (0.5 / 9) ^ rough",
    squash: "1 + 0.35 * max(0, 1 - 6 * since(lands)) * (since(lands) < since(struck)) - 0.25 * flying * max(0, 1 - 4 * since(struck))",
    squat: "2 - squash",
    big: "16 + 5 * rough + 5 * max(0, 1 - 8 * since(struck))",
    turns: "(rough > 0.3) * (was(turns) + (150 + 500 * flying) / 120)",
    shadowBig: "18 - 8 * min(1, ballUp / 200)",
    glowing: "0.25 + 0.5 * flying",
    // What was taken: counted, a row of sixteen, and then the sun.
    taken: sum("t"),
    broken: sum("b"),
    score: "was(score) + taken",
    shown: `(was(shown) + taken) * (1 - was(turnsOver))`,
    full: `shown >= ${PLACES}`,
    dawned: "full and not was(full)",
    dawns: "full * clamp(since(not full) / 2.6, 0, 1)",
    turnsOver: "dawns >= 1",
    "sixteen taken": "dawned",
    "sun up": "turnsOver",
    stage: "was(stage) + dawned",
    // A country a dawn, its colours going over to it.
    landTo: "285 - 75 * (stage % 4)",
    land: "was(land) + (landTo - was(land)) * 0.012 + (was(land) == 0) * 285",
    skyHue: "land - 10",
    skyLight: `0.17 + 0.16 * shown / ${PLACES} + 0.3 * sin(3.14159 * dawns)`,
    sunY: `118 - 130 * shown / ${PLACES} * (1 - dawns) - 90 * sin(3.14159 * dawns)`,
    sunWide: `60 + 60 * shown / ${PLACES} + 120 * sin(3.14159 * dawns)`,
    earth: `${GROUND} + 700`,
    // Where the last was, for what flies from it.
    burstX: `keep(${BALL + 6}, taken > 0)`,
    burstY: "keep(ballY, taken > 0)",
    burstRough: "keep(broken > 0, taken > 0)",
    since0: "since(taken > 0)",
    // Heard.
    hops: `byFinger and rough <= ${ROUGH}`,
    smashes: `byFinger and rough > ${ROUGH}`,
    hopNote: scaleOf("floor(high * 12) - 5"),
    smashNote: "38 + 30 * high",
    takes: "taken > 0",
    coinNote: scaleOf("4 + max(shown - 1, 0) % 12"),
    // A coin's two notes, the second a fourth up.
    takes2: "since(takes) >= 0.07 and was(waits)",
    waits: "(was(waits) or takes) and not was(takes2)",
    coinNote2: "coinNote + 5",
    cracks: "broken > 0",
    bumps: `${sum("h")} > 0`,
  }, Object.fromEntries(several(ITEMS, (k) => [[`t${k}`, `item ${k + 1} takes`], [`b${k}`, `item ${k + 1} breaks`], [`h${k}`, `item ${k + 1} hits`]]).flat())),
  links: [
    set("skyHue", "sky.fill.h"), set("skyLight", "sky.fill.l"), set("sunY", "sun.y"), set("sunY", "halo.y"), set("sunWide", "halo.spread"), set("land", "ground.fill.h"), set("earth", "ground.y"),
    set("shadowBig", "shadow.radius"), set("ballY", "glow.y"), set("hue", "glow.fill.h"), set("glowing", "glow.strength"),
    set("ballY", "ball.y"), set("big", "ball.radius"), set("spikes", "ball.pinch"), set("hue", "ball.fill.h"), set("squash", "ball.stretch"), set("squat", "ball.tall"), set("turns", "ball.angle"),
    set("hopNote", "hop.note"), set("smashNote", "smash.note"), set("coinNote", "coin.note"), set("coinNote2", "coin2.note"),
  ],
  exposes: {
    properties: [],
    events: { hopped: { when: "hops" }, smashed: { when: "smashes" }, took: { when: "takes" }, took2: { when: "takes2" }, cracked: { when: "cracks" }, bumped: { when: "bumps" }, landed: { when: "lands" }, dawned: { when: "dawned" } },
  },
};

export const LEAP = heardScene("land", LAND);
