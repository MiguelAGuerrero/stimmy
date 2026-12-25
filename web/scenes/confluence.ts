// Confluence: twelve shapes that change one another by what they are, and
// nothing else (docs/mingling.md). No pair is named, and none has a part to
// play. A shape has a place, a size, a hue and an outline, and:
//
//   1. Hues alike draw together, hues opposite push apart; the larger, the harder.
//   2. Where two outlines touch, they are one: a note, by the size and hue of
//      who met, in a voice by its outline; and while they touch each takes a
//      little of the other's hue.
//   3. Company fills a shape. Full, it turns: its hue goes to the far side of
//      the wheel and it throws off what is round it. What it was drawn to it now flees.
//
// So groups gather, agree, and break up, and where and when is written
// nowhere. A finger or a sound is one more shape by the same rules: up is high
// and gold, right is rough and ragged (STIMULUS), and it draws its own hues and
// sends the others off. Two fingers stir them all, or part and gather them.
//
// They are lights, and what is seen is a map of all their light together
// (`contour`), so two outlines near each other are one outline.

import type { EntityDefinition } from "../../src/scene/index.ts";
import { chartBy, colour } from "./build.ts";
import { among, written } from "./lines.ts";
import { everywhere } from "./pictured.ts";
import { heardScene, HERE, hueOf, scaleOf, set, several, ROUGH, SIDE, STIMULUS, TOP, TOUCHES, voice } from "./stimulus.ts";

const COUNT = 12;
const STEP = 1 / 120;
/** How many of its spreads out a shape's edge is, alone, at the map's level. */
const EDGE = 1.75;
/** How far from the middle they go, in scene pixels. */
const [WIDE, HIGH] = [150, 215];
const RAD = Math.PI / 180;

/** What each gives the rest to go by: where it was a step ago, how large, its hue, its outline, how much of it is there, and how hard it pushes now. */
const FACTS = ["px", "py", "rad", "hued", "lobes", "wavy", "spun", "there", "shove"] as const;
const facts = (of: (name: string) => string) => Object.fromEntries(FACTS.map((name) => [name, of(name)]));
const OTHERS = [...several(COUNT, (k) => facts((name) => `one ${k + 1} ${name}`)), facts((name) => `guest ${name}`)];

/** Of two: how far apart, by their real outlines, and what comes of it. */
const PAIR = {
  dx: "their.px - px",
  dy: "their.py - py",
  far: "sqrt(dx * dx + dy * dy) + 0.01",
  // Clockwise from up, as a shape is turned.
  way: "atan2(dx, 0 - dy)",
  mine: "rad * (1 + wavy * cos(lobes * (way - spun)))",
  theirs: `their.rad * (1 + their.wavy * cos(their.lobes * (way + ${Math.PI} - their.spun)))`,
  // 1 where their outlines touch.
  gap: "far / (mine + theirs)",
  apart: `(their.hued - hued) * ${RAD}`,
  close: "max(0, 1 - gap / 0.62)",
  // Never one on top of another; else by their hues, less the farther off.
  pull: "(gap > 0.62) * cos(apart) / (1 + 0.9 * (gap - 0.62) ^ 2) - 7 * close",
  force: "(pull - 9 * their.shove * max(0, 1 - gap / 3.4)) * their.there * sqrt(their.rad / rad)",
  toX: "force * dx / far",
  toY: "force * dy / far",
  // How much company it is.
  company: "their.there * max(0, 1.1 - gap)",
  touch: "gap < 1 and their.there > 0.3",
  lean: "touch * sin(apart)",
};

const ONE = {
  ...among(OTHERS, PAIR, { pullX: "toX", pullY: "toY", crowd: "company", touches: "touch", leans: "lean" }),
  ...written({
    // What it is, by which it is: a size and an outline of its own, its hues spread evenly round the wheel.
    small: "hash(i * 3 + 5)",
    kind: "i % 4",
    spread: "15 + 15 * (1 - small) ^ 1.5",
    homeX: `${WIDE * 0.95} * sqrt((i + 0.5) / ${COUNT}) * cos(i * 2.4 + 0.5)`,
    homeY: `${HIGH * 0.95} * sqrt((i + 0.5) / ${COUNT}) * sin(i * 2.4 + 0.5)`,
    homeHue: "i * 222.5",
    lobes: "2 * (kind == 1) + 5 * (kind == 2) + 8 * (kind == 3)",
    wavy: "0.2 * (kind == 1) + 0.17 * (kind == 2) + 0.13 * (kind == 3)",
    turns: "(hash(i + 40) - 0.5) * 0.9",
    // Where it is: what it has gone since it began, so all of it starts from nothing.
    px: "homeX + was(goneX)",
    py: "homeY + was(goneY)",
    spun: "i + was(goneRound)",
    hued: "homeHue + was(hueGone)",
    rad: `${EDGE} * spread * (1 + 0.16 * was(flash))`,
    there: "1",
    // Kept in the room, drifting a little, stirred and parted by two fingers.
    byWallX: `0 - max(0, abs(px) - ${WIDE}) * (2 * (px > 0) - 1) / 14`,
    byWallY: `0 - max(0, abs(py) - ${HIGH}) * (2 * (py > 0) - 1) / 14`,
    driftX: "0.22 * sin(clock * 0.43 + i * 9)",
    driftY: "0.22 * cos(clock * 0.36 + i * 7)",
    forceX: "pullX + byWallX + driftX + stirs * (0 - py) / 45 + parts * px / 45",
    forceY: "pullY + byWallY + driftY + stirs * px / 45 + parts * py / 45",
    speedX: `(was(speedX) + forceX * 40 * ${STEP}) * 0.9918`,
    speedY: `(was(speedY) + forceY * 40 * ${STEP}) * 0.9918`,
    goneX: `was(goneX) + clamp(speedX, -420, 420) * ${STEP}`,
    goneY: `was(goneY) + clamp(speedY, -420, 420) * ${STEP}`,
    speed: "sqrt(speedX * speedX + speedY * speedY)",
    goneRound: `was(goneRound) + turns * (1 + speed / 40) * ${STEP}`,
    // Company fills it, and full, it turns.
    fed: `unless(was(full)) * max(0, was(fed) + (0.34 * min(crowd, 1.6) - 0.035) * ${STEP})`,
    full: "fed >= 1",
    aim: `was(aim) + full * (140 + 80 * hash(i + round(clock))) + leans * 16 * ${STEP}`,
    hueGone: `was(hueGone) + (aim - was(hueGone)) * 2.4 * ${STEP}`,
    shove: "max(was(shove) * 0.955, full)",
    // Met: its outline has touched another's that it did not.
    meets: "touches > was(touches) and since(was(meets)) > 0.3",
    flash: "max(was(flash) * 0.978, max(0.6 * meets, full))",
    hard: "clamp(0.25 + speed / 90, 0, 1)",
    tone: scaleOf("round(7 * small) - 5 + floor(((hued % 360 + 360) % 360) / 120)"),
    light: "0.66 + 0.1 * flash + 0.1 * clamp(fed, 0, 1)",
    shows: "0.78 + 0.22 * flash",
    turned: `spun * ${1 / RAD}`,
  }, { i: "@index" }),
};

/** Of what the shapes do, by which of four voices they have: that one met, its note, and how hard. */
const heard = (k: number): Record<string, string> => {
  const mine = several(COUNT, (n) => n).filter((n) => n % 4 === k).map((n) => n + 1);
  const total = (what: string) => mine.map((n) => (what === "" ? `m${n}` : `m${n} * ${what}${n}`)).join(" + ");
  return {
    [`met${k}`]: total(""),
    [`strikes${k}`]: `met${k} > 0 and since(was(strikes${k})) > 0.14`,
    [`tone${k}`]: `keep((${total("t")}) / max(met${k}, 1), strikes${k}, 60)`,
    // Quietly by itself; as itself once it is played.
    [`hard${k}`]: `keep((0.3 + 0.7 * awake) * (${total("h")}) / max(met${k}, 1), strikes${k})`,
  };
};
const names = Object.fromEntries(several(COUNT, (k) => k + 1).flatMap((n) => [[`m${n}`, `one ${n} meets`], [`t${n}`, `one ${n} tone`], [`h${n}`, `one ${n} hard`], [`f${n}`, `one ${n} full`]]));

const FIELD: EntityDefinition = {
  components: {
    reach: everywhere,
    guest: { kind: "glow", properties: { spread: { rest: 20 }, strength: { rest: 0 }, lobes: { rest: 0 }, wavy: { rest: 0 }, ...colour("fill", 0.74, 0.19, 300) } },
    map: { kind: "contour", properties: { level: { rest: 0.05 }, lines: { rest: 2.4 } } },
    ring: { kind: "ring", blend: "add", properties: { radius: { rest: 0 }, width: { rest: 2 }, alpha: { rest: 0 }, ...colour("fill", 0.9, 0.09, 300) } },
    smooth: voice("glass", ["met0"], 60, { bright: 5200, strike: 0.5, ring: 1.3, space: 0.45 }),
    pebble: voice("kalimba", ["met1"], 60, { bright: 5600, strike: 0.5, ring: 1.1, space: 0.35 }),
    star: voice("harp", ["met2"], 60, { bright: 7000, strike: 0.5, ring: 1.5, space: 0.4 }),
    burr: voice("bell", ["met3"], 60, { bright: 7600, strike: 0.4, ring: 1.2, space: 0.45, echo: 0.12 }),
    turn: voice("choir", ["turned"], 48, { bright: 2600, strike: 0.4, ring: 2.2, space: 0.7 }),
    // The finger's own: a tone where it is smooth, a knock where it is rough.
    tone: voice("kalimba", ["toned"], 60, { bright: 6000, strike: 0.75, ring: 1.2, space: 0.35 }),
    knock: voice("drum", ["knocked"], 50, { bright: 5200, strike: 0.7, ring: 0.3, space: 0.15 }),
  },
  order: ["reach", ...several(COUNT, (k) => `one ${k + 1} body`), "guest", "map", "ring"],
  repeats: {
    one: {
      count: COUNT,
      components: { body: { kind: "glow", properties: { spread: { rest: 20 }, strength: { rest: 0.8 }, lobes: { rest: 0 }, wavy: { rest: 0 }, ...colour("fill", 0.68, 0.2, 0) } } },
      nodes: ONE,
      links: [set("px", "body.x"), set("py", "body.y"), set("spread", "body.spread"), set("shows", "body.strength"), set("lobes", "body.lobes"), set("wavy", "body.wavy"), set("turned", "body.angle"), set("hued", "body.fill.h"), set("light", "body.fill.l")],
    },
  },
  properties: {},
  charts: { "": chartBy(TOUCHES([0, 0])) },
  nodes: {
    ...written({
      ...STIMULUS,
      ...HERE,
      clock: `was(clock) + ${STEP}`,
      // The guest: a finger where it is, a sound where it would be.
      sounds: "heardLoud > 0.02",
      nowHigh: "mix(high, heardHigh, sounds)",
      nowRough: "mix(rough, heardRough, sounds)",
      guestX: `mix(hereX, ${2 * SIDE} * (nowRough - 0.5), was(fromSound))`,
      guestY: `mix(hereY, ${1.25 * 2 * TOP} * (0.5 - nowHigh), was(fromSound))`,
      fromSound: "keep(byFinger == 0, struck or sounds)",
      here: "max(down, sounds)",
      arrives: "max(here, since(struck) < 0.45)",
      stays: "was(stays) + (arrives - was(stays)) * mix(0.02, 0.14, arrives)",
      // Held, it grows.
      held: `clamp(was(held) + (here * 0.5 - (1 - here) * 1.2) * ${STEP}, 0, 1)`,
      isHigh: `mix(clamp(0.5 - guestY / ${2 * TOP}, 0, 1), nowHigh, fromSound)`,
      isRough: `mix(clamp(0.5 + guestX / ${2 * SIDE}, 0, 1), nowRough, fromSound)`,
      guestHue: hueOf("isHigh"),
      guestLobes: "3 + round(9 * isRough)",
      guestWavy: "0.4 * max(0, isRough - 0.2)",
      guestSpread: "17 + 8 * hard + 16 * held + 8 * heardLoud",
      guestTurn: `was(guestTurn) + (20 + 160 * isRough) * ${STEP}`,
      guestShove: "max(was(guestShove) * 0.95, struck * (0.5 + 0.5 * hard))",
      guestShows: "clamp(stays, 0, 1)",
      awake: "clamp(1.6 - since(arrives > 0) / 6, 0, 1)",
      stirred: "(pinching > 0 and was(pinching) > 0) * (twist - was(twist))",
      parted: "(pinching > 0 and was(pinching) > 0) * (pinch - was(pinch))",
      stirs: "was(stirs) * 0.985 + stirred * 5",
      parts: "was(parts) * 0.97 + parted * 5",
      ...Object.assign({}, ...several(4, heard)),
      fulls: several(COUNT, (k) => `f${k + 1}`).join(" + "),
      turnsOver: "fulls > 0 and since(was(turnsOver)) > 0.5",
      turnTone: "keep(36 + 12 * (met0 > 0) + 7 * (round(clock) % 2), turnsOver, 43)",
      turnHard: "keep(0.2 + 0.4 * awake, turnsOver)",
      tones: `byFinger and rough <= ${ROUGH}`,
      knocks: `byFinger and rough > ${ROUGH}`,
      toneNote: scaleOf("floor(high * 12) - 5"),
      knockNote: "40 + 34 * high",
      // The map goes outward, and quicker with what happens in it.
      stir: "was(stir) * 0.99 + 0.02 * (met0 + met1 + met2 + met3) + 0.06 * fulls + 0.1 * struck",
      slides: `was(slides) + (0.1 + 0.5 * min(stir, 1) + 0.35 * held) * ${STEP}`,
      ago: "since(struck)",
      ringSize: "30 + 190 * sqrt(clamp(ago / 0.8, 0, 1))",
      ringShows: "(was(stays) > 0) * clamp(1 - ago / 0.8, 0, 1) * 0.6",
      slid: "0 - slides",
    }, names),
    ...written(Object.fromEntries(Object.entries({ px: "was(guestX)", py: "was(guestY)", rad: `${EDGE} * was(guestSpread) + 1`, hued: "was(guestHue)", lobes: "was(guestLobes)", wavy: "was(guestWavy)", spun: `was(guestTurn) * ${RAD}`, there: "2.2 * was(guestShows)", shove: "was(guestShove) * 0.9" }).map(([name, line]) => [`guest ${name}`, line]))),
  },
  links: [
    set("guestX", "guest.x"), set("guestY", "guest.y"), set("guestSpread", "guest.spread"), set("guestShows", "guest.strength"), set("guestLobes", "guest.lobes"), set("guestWavy", "guest.wavy"), set("guestTurn", "guest.angle"), set("guestHue", "guest.fill.h"),
    set("slid", "map.slide"),
    set("guestX", "ring.x"), set("guestY", "ring.y"), set("ringSize", "ring.radius"), set("ringShows", "ring.alpha"), set("guestHue", "ring.fill.h"),
    ...["smooth", "pebble", "star", "burr"].flatMap((name, k) => [set(`tone${k}`, `${name}.note`), set(`hard${k}`, `${name}.strike`)]),
    set("turnTone", "turn.note"), set("turnHard", "turn.strike"), set("toneNote", "tone.note"), set("knockNote", "knock.note"),
  ],
  exposes: {
    properties: [],
    events: { ...Object.fromEntries(several(4, (k) => [`met${k}`, { when: `strikes${k}` }])), turned: { when: "turnsOver" }, toned: { when: "tones" }, knocked: { when: "knocks" } },
  },
};

export const CONFLUENCE = heardScene("field", FIELD);
