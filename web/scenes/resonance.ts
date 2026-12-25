// Resonance: a field that rings (docs/heard-plan.md). Abstract on purpose:
// only shapes, and four rules.
//
//   1. What lands has a place: high is up, rough is to the right. A ring goes
//      out from there as large and as sharp as it was, quick if high, slow if low.
//   2. A seed a ring crosses opens, and trembles. A ring from somewhere else
//      crossing it then takes it, a note higher each time. One from the same
//      place only opens it again: a sound answers another, never itself.
//   3. The same sound again at once, as strong (a roll), winds its ring up where
//      it stands; let go, it goes out faster, and what it opens stays open.
//      Again and weaker (an echo), it comes from further round each time, so
//      an echo answers the sound it is of.
//   4. Twelve taken, the field bursts, and the seeds are sown in another figure.
//
// Nothing says where rings meet or in what order seeds go: that is all the
// player's sounds and when they play them.

import { chartRef, type EntityDefinition } from "../../src/scene/index.ts";
import { after, chartBy, colour } from "./build.ts";
import { written } from "./lines.ts";
import { backdrop, everywhere } from "./pictured.ts";
import { heardScene, hueOf, over, ROUGH, scaleOf, set, several as each, SIDE, STIMULUS, TOP, TOUCHES, voice } from "./stimulus.ts";

/** How many rings there may be at once, and seeds. */
const RINGS = 4;
const SEEDS = 12;
const sum = (n: number, of: (k: number) => string) => each(n, of).join(" + ");
/** How far a ring goes, in scene pixels. */
const REACH = 170;
/** Where the counted go, all round. */
const RIM = 182;

/** The three figures the seeds are sown in, as formulas of `i`. */
const figure = [
  { far: "66 + 62 * (i % 2)", way: "tau * i / 12" },
  { far: "56 + 44 * (i % 3)", way: "tau * i / 12 + 0.26" },
  { far: "128 - 56 * ((i % 4) == 0) - 24 * ((i % 4) == 2)", way: "tau * i / 12 + 0.4" },
] as const;
const drawn = (of: "far" | "way") => figure.map((one, k) => `(figure == ${k}) * (${one[of].replace(/tau/g, String(2 * Math.PI))})`).join(" + ");

const BURSTING = { bursting: chartRef("", "bursting") };
const FIELD_NODES = {
  ...written({
    ...STIMULUS,
    placeX: `${2 * SIDE} * (rough - 0.5)`,
    placeY: `${2 * TOP} * (0.5 - high)`,
    // Rings since the last seed went: each goes further than the one before, so whatever the sounds are, the field can be cleared.
    waited: "unless(was(taken) > 0) * (was(waited) + begins)",
    // Whether it is the last sound again, and as strong or weaker.
    gap: "since(was(struck))",
    again: "struck and was(played) > 0 and abs(high - was(high)) + abs(rough - was(rough)) < 0.12",
    rolls: "again and gap < 0.36 and hard >= 0.93 * was(hard)",
    echoes: "again and heardHit > 0 and gap < 1.5 and hard < 0.93 * was(hard)",
    begins: "struck and not rolls",
    wound: "unless(begins) * min(was(wound) + rolls, 12)",
    rolling: "wound > 0 and since(struck) < 0.4",
    walked: "unless(struck and not echoes) * (was(walked) + echoes)",
    fromX: "placeX * cos(walked * 0.9) - placeY * sin(walked * 0.9)",
    fromY: "placeX * sin(walked * 0.9) + placeY * cos(walked * 0.9)",
    played: "was(played) + begins",
    ...Object.fromEntries(each(RINGS, (k) => [
      [`sets${k}`, `begins and was(played) % ${RINGS} == ${k}`],
      [`x${k}`, `keep(fromX, sets${k})`],
      [`y${k}`, `keep(fromY, sets${k})`],
      [`high${k}`, `keep(high, sets${k})`],
      [`rough${k}`, `keep(rough, sets${k})`],
      // How far it has been wound up, and whether it is held there now.
      [`last${k}`, `played % ${RINGS} == ${(k + 1) % RINGS} and played > 0`],
      [`gain${k}`, `unless(sets${k}) * max(was(gain${k}), last${k} * wound)`],
      [`front${k}`, `unless(sets${k}) * min(was(front${k}) + ${1 / 120} * unless(last${k} and rolling) * (170 + 130 * high${k}) * (1 + 0.07 * gain${k}), 999)`],
      // It goes only so far: a sound opens what is about its place, and wound up, more.
      [`reach${k}`, `keep(${REACH} + 36 * min(was(waited), 8), sets${k})`],
      [`left${k}`, `keep(0.4 + 0.6 * hard, sets${k}) * (1 + 0.06 * gain${k}) * clamp(1.15 - front${k} / (reach${k} + 32 * gain${k}), 0, 1) * (played > ${k})`],
    ] as const).flat()),
    taken: each(SEEDS, (k) => `p${k}`).join(" + "),
    opened: each(SEEDS, (k) => `o${k}`).join(" + "),
    // Its states (`FIELD.charts`) say whether it bursts; as that is over, it is sown again.
    total: "(was(total) + taken) * unless(sows)",
    filled: `total / ${SEEDS}`,
    bursts: "bursting and not was(bursting)",
    sows: "was(bursting) and not bursting",
    figure: "(was(figure) + was(sows)) % 3",
    // What is heard: a scale gone up as they are taken, and each opening a breath of the note to come.
    chimes: "taken > 0",
    chimeNote: scaleOf("max(total - 1, 0)"),
    opens: "opened > 0",
    openNote: scaleOf("total"),
    // The finger's own sound: a tone where it is pure, a knock where it is rough.
    tones: `byFinger and rough <= ${ROUGH}`,
    knocks: `byFinger and rough > ${ROUGH}`,
    toneNote: scaleOf("floor(high * 12) - 5"),
    knockNote: "40 + 34 * high",
    heardTall: "heardHigh + 0",
    glows: "clamp(1.6 * heardLoud, 0, 1)",
    heardX: `${2 * SIDE} * (heardRough - 0.5)`,
    heardY: `${2 * TOP} * (0.5 - heardHigh)`,
  }, { ...BURSTING, ...Object.fromEntries(each(SEEDS, (k) => [[`p${k}`, `seed ${k + 1} takes`], [`o${k}`, `seed ${k + 1} opens`]]).flat()) }),
};

/** One seed: where it is, which ring last crossed it, whether it is open, and its way to the rim once taken. */
const SEED_NODES = written({
  busy: "bursting + 0",
  resown: "was(sows)",
  far: drawn("far"),
  way: drawn("way"),
  sx: "far * cos(way)",
  sy: "far * sin(way)",
  ...Object.fromEntries(each(RINGS, (k) => [
    [`off${k}`, `sqrt((sx - x${k}) * (sx - x${k}) + (sy - y${k}) * (sy - y${k}))`],
    [`hit${k}`, `front${k} >= off${k} and was(front${k}) < off${k} and left${k} > 0.1`],
  ] as const).flat()),
  crossed: sum(RINGS, (k) => `hit${k}`),
  fromX: `(${sum(RINGS, (k) => `hit${k} * x${k}`)}) / max(crossed, 1)`,
  fromY: `(${sum(RINGS, (k) => `hit${k} * y${k}`)}) / max(crossed, 1)`,
  tone: `keep((${sum(RINGS, (k) => `hit${k} * high${k}`)}) / max(crossed, 1), crossed > 0)`,
  // Whose place opened it, and whether this is another.
  wasX: "keep(fromX, crossed > 0)",
  wasY: "keep(fromY, crossed > 0)",
  other: "abs(fromX - was(wasX)) + abs(fromY - was(wasY)) > 40",
  here: "unless(was(gone))",
  takes: "crossed > 0 and was(open) and other and here and not busy",
  opens: "crossed > 0 and not was(open) and here and not busy",
  open: "here and not takes and not resown and (opens or was(open)) and since(crossed > 0) < 6 + 100 * held",
  held: `keep((${sum(RINGS, (k) => `hit${k} * gain${k}`)}) >= 3, crossed > 0)`,
  gone: "(was(gone) or takes) and not resown",
  ago: "since(takes)",
  flies: "gone * clamp(ago / 0.42, 0, 1)",
  goes: "flies * flies * (3 - 2 * flies)",
  turn: `i * ${(2 * Math.PI) / SEEDS} - ${Math.PI / 2}`,
  // Out past the rim and back on to it.
  x: `mix(sx, ${RIM} * cos(turn), goes)`,
  y: `mix(sy, ${RIM} * sin(turn), goes)`,
  shakes: "open * sin(played + 60 * since(not open)) * 2.4",
  pops: "gone * clamp(1 - ago / 0.3, 0, 1)",
  size: "mix(9 + 8 * open + 20 * pops, 8, goes) + 5 * bursting * clamp(1 - since(bursts) / 1.2, 0, 1)",
  hue: hueOf("tone"),
  hued: "mix(75, hue, max(open, gone))",
  light: "0.72 + 0.2 * open + 0.1 * gone",
  spin: "90 * open * since(not open) + 360 * goes",
  sharp: "mix(1.1, 0.55, open)",
  shine: "0.25 + 0.5 * open + 0.7 * pops",
  spreads: "13 + 14 * open + 44 * pops",
  // The flash left where it was.
  flashes: "clamp(1 - ago / 0.45, 0, 1) * gone",
  flashSize: "14 + 60 * (1 - flashes)",
  flashWide: "7 * flashes + 0.5",
}, { i: "@index", ...BURSTING });

/** How much of ring `k` is at a copy: a crest as wide as it is low. */
const crest = (k: number) => {
  const wide = `(34 - 16 * high${k})`;
  return `clamp(1 - abs(sqrt((x - x${k}) * (x - x${k}) + (y - y${k}) * (y - y${k})) - front${k}) / ${wide}, 0, 1) * left${k}`;
};

const FIELD: EntityDefinition = {
  components: {
    reach: everywhere,
    dark: backdrop(0.13, 0.045, 285),
    middle: { kind: "glow", properties: { spread: { rest: 150 }, strength: { rest: 0.2 }, ...colour("fill", 0.42, 0.14, 290) } },
    rim: { kind: "ring", properties: { radius: { rest: RIM }, width: { rest: 1.2 }, alpha: { rest: 0.35 }, ...colour("fill", 0.7, 0.1, 300) } },
    // Where what is heard now is, for as long as it sounds.
    cursor: { kind: "glow", blend: "add", properties: { radius: { rest: 3 }, spread: { rest: 20 }, strength: { rest: 0 }, ...colour("fill", 0.92, 0.09, 80) } },
    ...Object.fromEntries(each(RINGS, (k) => [`wave ${k}`, { kind: "form", blend: "add", properties: { radius: { rest: 0 }, points: { rest: 0 }, pinch: { rest: 1 }, round: { rest: 1 }, alpha: { rest: 0 }, fillAmount: { rest: 0 }, strokeWidth: { rest: 3 }, ...colour("stroke", 0.7, 0.18, 300) } }])),
    ...Object.fromEntries(each(RINGS, (k) => [`strike ${k}`, { kind: "form", blend: "add", properties: { radius: { rest: 0 }, points: { rest: 0 }, pinch: { rest: 1 }, round: { rest: 1 }, alpha: { rest: 0 }, ...colour("fill", 0.8, 0.16, 300) } }])),
    tone: voice("kalimba", ["toned"], 60, { bright: 6000, strike: 0.75, ring: 1.2, space: 0.35 }),
    knock: voice("drum", ["knocked"], 50, { bright: 5200, strike: 0.7, ring: 0.3, space: 0.15 }),
    chime: voice("bell", ["chimed"], 72, { bright: 8000, strike: 0.85, ring: 1.3, space: 0.4, echo: 0.15 }),
    breath: voice("glass", ["opened"], 60, { bright: 3600, strike: 0.2, ring: 0.5, space: 0.5 }),
    swell: voice("choir", ["burst"], 48, { bright: 4200, strike: 0.8, ring: 3.2, space: 0.7 }),
    shine: voice("harp", ["burst"], 84, { bright: 9000, strike: 0.7, ring: 2.4, space: 0.6, echo: 0.5 }),
    deep: voice("drum", ["burst"], 30, { bright: 1800, strike: 0.9, ring: 1.4, space: 0.3 }),
  },
  order: ["reach", "dark", "middle", "field", ...each(RINGS, (k) => `wave ${k}`), "trail", "cursor", ...each(RINGS, (k) => `strike ${k}`), "rim", "places", "petals"],
  arrangements: {
    field: {
      count: 91,
      steps: [{ use: "hex", knobs: { gap: 33 } }, { set: {
        ...Object.fromEntries(each(RINGS, (k) => [`c${k}`, crest(k)])),
        lit: sum(RINGS, (k) => `c${k}`),
        most: "max(max(c0, c1), max(c2, c3))",
        // Where two meet: more there than the larger of them.
        meets: "min(1, 3 * (lit - most))",
        tone: `(${sum(RINGS, (k) => `c${k} * high${k}`)}) / max(lit, 0.001)`,
        sharp: `(${sum(RINGS, (k) => `c${k} * rough${k}`)}) / max(lit, 0.001)`,
        out: "sqrt(x * x + y * y)",
        burst: "blooms * wave(clamp(blooming * 1.5 - out / 330, 0, 1))",
      } }],
      each: {
        cell: { kind: "form", properties: {
          radius: "4.5 + 15 * min(lit, 1.25) + 15 * burst",
          points: 6,
          pinch: "mix(8, 0.6, min(1, sharp * lit * 2 + burst))",
          round: 1,
          angle: "60 * lit + 120 * burst + 9 * figure",
          "fill.l": "0.27 + (0.2 + 0.4 * tone) * min(lit, 1) + 0.25 * meets + 0.5 * burst",
          "fill.c": "0.08 + 0.14 * min(lit, 1) - 0.1 * meets + 0.08 * burst",
          "fill.h": "290 + 155 * tone * min(1, 4 * lit) + burst * (360 * i / 91)",
        } },
      },
    },
    // Where the taken will sit, to be filled.
    places: {
      count: SEEDS,
      steps: [{ set: { way: "tau * i / 12 - tau / 4", x: `${RIM} * cos(way)`, y: `${RIM} * sin(way)` } }],
      each: { place: { kind: "disc", properties: { radius: 5, "fill.l": 0.2, "fill.c": 0.06, "fill.h": 290, strokeWidth: 1.2, "stroke.l": 0.6, "stroke.c": 0.1, "stroke.h": 300 } } },
    },
    // What a sound leaves as it goes up or down.
    trail: {
      count: 40,
      emits: { life: 1, rate: "40 * glows" },
      steps: [{ set: { x: "thrown(heardX) + 7 * (hash(throw) - 0.5)", y: "thrown(heardY) + 7 * (hash(throw * 3) - 0.5)" } }],
      each: { spark: { kind: "form", properties: { radius: "4.5 * (1 - t) * thrown(glows)", points: 0, alpha: "thrown(glows) > 0.02", "fill.l": 0.86, "fill.c": 0.13, "fill.h": "285 + 160 * thrown(heardTall)" } } },
    },
    petals: {
      count: 24,
      steps: [{ set: { way: "tau * i / 24", far: "250 * sqrt(clamp(blooming * 1.3, 0, 1))", x: "far * cos(way)", y: "far * sin(way)", angle: "360 * i / 24 + 90" } }],
      each: { petal: { kind: "form", blend: "add", properties: { points: 2, pinch: 0.7, round: 0.7, stretch: 0.5, radius: "34 * blooms * (1 - blooming)", "fill.l": 0.85, "fill.c": 0.15, "fill.h": "360 * i / 24" } } },
    },
  },
  repeats: {
    seed: {
      count: SEEDS,
      components: {
        flash: { kind: "ring", blend: "add", properties: { radius: { rest: 0 }, width: { rest: 1 }, alpha: { rest: 0 }, ...colour("fill", 0.95, 0.09, 85) } },
        halo: { kind: "glow", blend: "add", properties: { spread: { rest: 14 }, strength: { rest: 0.2 }, ...colour("fill", 0.85, 0.15, 75) } },
        seed: { kind: "form", properties: { radius: { rest: 9 }, points: { rest: 4 }, pinch: { rest: 1.1 }, round: { rest: 1.3 }, ...colour("fill", 0.8, 0.15, 75), strokeWidth: { rest: 1.6 }, ...colour("stroke", 0.98, 0.05, 90) } },
      },
      nodes: SEED_NODES,
      links: [
        set("sx", "flash.x"), set("sy", "flash.y"), set("flashSize", "flash.radius"), set("flashWide", "flash.width"), set("flashes", "flash.alpha"),
        set("x", "halo.x"), set("y", "halo.y"), set("spreads", "halo.spread"), set("shine", "halo.strength"), set("hued", "halo.fill.h"),
        set("x", "seed.x"), set("y", "seed.y"), { from: "shakes", to: "seed.x", scale: 1 }, set("size", "seed.radius"), set("spin", "seed.angle"), set("sharp", "seed.pinch"), set("hued", "seed.fill.h"), set("light", "seed.fill.l"),
      ],
    },
  },
  properties: {},
  charts: {
    "": chartBy({
      sowing: { at: [0, 0], goes: [{ to: "bursting", when: [over("filled", 0.99)] }] },
      ...TOUCHES([0, 0], "sowing"),
      bursting: { at: [560, 0], comes: 0.1, goes: [{ to: "sowing", when: [after(3)] }] },
    }),
  },
  nodes: {
    ...FIELD_NODES,
    ...written({
      blooms: "bursting",
      blooming: "bursting * clamp(since(bursts) / 2.4, 0, 1)",
      ...Object.fromEntries(each(RINGS, (k) => [
        [`points${k}`, `(rough${k} > 0.2) * (5 + round(11 * rough${k}))`],
        [`pinch${k}`, `mix(9, 0.75, rough${k})`],
        [`hue${k}`, hueOf(`high${k}`)],
        [`wide${k}`, `1 + (7 - 4 * high${k}) * left${k}`],
        [`shows${k}`, `0.85 * left${k}`],
        [`flash${k}`, `max(clamp(1 - since(sets${k}) / (0.55 - 0.25 * high${k}), 0, 1) * (played > ${k}), last${k} * rolling * (0.6 - since(struck)))`],
        [`size${k}`, `(66 - 40 * high${k}) * (0.4 + 0.6 * flash${k}) + 3 * last${k} * wound`],
      ] as const).flat()),
    }, BURSTING),
  },
  links: [
    ...each(RINGS, (k) => [
      set(`x${k}`, `wave ${k}.x`), set(`y${k}`, `wave ${k}.y`), set(`front${k}`, `wave ${k}.radius`), set(`points${k}`, `wave ${k}.points`), set(`pinch${k}`, `wave ${k}.pinch`), set(`hue${k}`, `wave ${k}.stroke.h`), set(`wide${k}`, `wave ${k}.strokeWidth`), set(`shows${k}`, `wave ${k}.alpha`),
      set(`x${k}`, `strike ${k}.x`), set(`y${k}`, `strike ${k}.y`), set(`size${k}`, `strike ${k}.radius`), set(`points${k}`, `strike ${k}.points`), set(`pinch${k}`, `strike ${k}.pinch`), set(`hue${k}`, `strike ${k}.fill.h`), set(`flash${k}`, `strike ${k}.alpha`),
    ]).flat(),
    set("heardX", "cursor.x"), set("heardY", "cursor.y"), set("glows", "cursor.strength"),
    set("toneNote", "tone.note"), set("knockNote", "knock.note"), set("chimeNote", "chime.note"), set("openNote", "breath.note"),
  ],
  racks: {
    bursts: { behaviour: "pulse", on: "middle", in: { beat: "bursts" }, knobs: { rise: 0.05, fall: 2.2 }, moves: [{ to: "middle.strength", scale: 0.6 }, { to: "middle.spread", scale: 120 }, { to: "rim.width", scale: 7 }, { to: "rim.alpha", scale: 0.6 }] },
    struck: { behaviour: "pulse", on: "middle", in: { beat: "struck" }, knobs: { rise: 0.02, fall: 0.35 }, moves: [{ to: "middle.strength", scale: 0.14 }] },
  },
  exposes: {
    properties: [],
    events: { toned: { when: "tones" }, knocked: { when: "knocks" }, chimed: { when: "chimes" }, opened: { when: "opens" }, burst: { when: "bursts" } },
  },
};

export const RESONANCE = heardScene("field", FIELD);
