// Three scenes that are choreographed (docs/choreography.md): each goes through
// the same five parts, and what takes it from one to the next is a trigger, a
// fact its own rule comes to, never a time. All are drawn as the ten made of
// patterns are (./grammar.ts), and one sign is added: in the drop, everything
// is turned over, dark for light and orange for blue.
//
//   scene    what sets things off
//   carry    a count: three make one of the next ring out, four of those one of the next
//   breach   a way through: a shot goes as far as what is open lets it
//   corps    imitation: what one does, the next does after it
//
//   playing > breath     its rule says it is full
//   breath > drop        two beats of nothing
//   drop > settles       eight beats
//   settles > playing    four beats, and it is begun again

import { BEATS, chartRef, type ArrangementRoot, type Chart, type ComponentUse, type EntityDefinition, type LibraryEntry, type Made, type SceneDefinition } from "../../src/scene/index.ts";
import { FINGER_FAR } from "../../src/library/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { chartBy } from "./build.ts";
import { BONE, ground, solid, THEIRS, waits, YOURS } from "./grammar.ts";
import { written } from "./lines.ts";
import { at, bar, made, PART, TAP } from "./patterned.ts";
import { everywhere } from "./pictured.ts";
import { once, scaleOf, set, several, voice } from "./stimulus.ts";

// ---------------------------------------------------------------- the parts

/** How many beats each lasts that lasts so many. */
const LASTS = { breath: 2, drop: 8, settles: 4 } as const;
/** What takes a scene from one part to the next, as its States view says it, and the line that says so. */
const TRIGGERS = { "it is full": "full and into > 0.5", "two beats of nothing": `into > ${LASTS.breath}`, "eight beats of it": `into > ${LASTS.drop}`, "four beats": `into > ${LASTS.settles}` } as const;
const goes = (to: string, when: keyof typeof TRIGGERS) => [{ to, when: [once(when)] }];
const PARTS: Chart = chartBy({
  playing: { at: [0, 0], comes: 0.3, goes: goes("breath", "it is full") },
  breath: { at: [260, 0], comes: 0.1, goes: goes("drop", "two beats of nothing") },
  drop: { at: [260, 200], comes: 0.05, goes: goes("settles", "eight beats of it") },
  settles: { at: [0, 200], comes: 0.4, goes: goes("playing", "four beats") },
});
const READS = { beats: BEATS, isPlaying: chartRef("", "playing"), isBreath: chartRef("", "breath"), isDrop: chartRef("", "drop"), isSettling: chartRef("", "settles") };

/** `from` gone toward `to`, a share of what is left each step. */
const toward = (name: string, to: string, share: number, first = 0) => `was(${name}, ${first}) + (${to} - was(${name}, ${first})) * ${share}`;
/** From 0 to 1, slow at both ends. */
const ease = (x: string) => `(clamp(${x}, 0, 1) ^ 2 * (3 - 2 * clamp(${x}, 0, 1)))`;

/** What every one of them counts by. `full` is its own to say. */
const TIME: Readonly<Record<string, string>> = {
  ...TAP,
  part: "isBreath + 2 * isDrop + 3 * isSettling",
  into: "beats - keep(beats, part != was(part))",
  whole: "floor(beats)",
  ticks: "whole != was(whole, -1)",
  quarter: "floor(beats * 4)",
  fourths: "quarter != was(quarter, -1)",
  begins: "isPlaying and not was(isPlaying, 1)",
  drops: "isDrop and not was(isDrop)",
  // A beat, as it is seen: at once, and gone before the next.
  thump: "max(was(thump) * 0.965, ticks)",
  // How far each part has come in: drawn in, thrown open, turned over, gone.
  tight: toward("tight", "isBreath", 0.05),
  open: toward("open", "isDrop", 0.035),
  over: "clamp(was(over) + mix(-0.012, 0.022, isDrop), 0, 1)",
  gone: "clamp(was(gone) + mix(-0.03, 0.01, isSettling), 0, 1)",
  pressed: toward("pressed", "(note > 0.3)", 0.06),
  held: "note > 0.3",
  hereY: `keep(mix(tapY, fingerUp * ${-FINGER_FAR}, finger > 0), taps or finger > 0)`,
  hereX: `keep(mix(tapX, fingerAcross * ${FINGER_FAR}, finger > 0), taps or finger > 0)`,
  beats64: "beats + 64",
  // In four, the first the hardest; and in the drop, all of them.
  beaten: "ticks and not isBreath",
  low: "36 + 5 * (whole % 8 >= 4)",
};
/** The last thing drawn: a disc that turns over all it covers, out from the middle as it drops and back as it settles. */
const TURNS_OVER: ArrangementRoot = { count: 1, path: { blend: "difference" }, steps: [{ set: { covers: `1500 * ${ease("over")}` } }], each: { it: { kind: "disc", properties: { ...solid(), radius: "covers" } } } };
/** Bone, orange or blue, whichever of two flags is up: the colour of a fill, or a stroke. */
const coloured = (what: "fill" | "stroke", yours: string, theirs = "0") => Object.fromEntries((["l", "c", "h"] as const).map((x) => [`${what}.${x}`, `mix(mix(${BONE[x]}, ${THEIRS[x]}, ${theirs}), ${YOURS[x]}, ${yours})`]));
/** Where it is touched: solid as it lands and for as long as it is held, then a line, thinner until it is gone. */
const UNDER: Readonly<Record<string, ArrangementRoot>> = {
  landed: { count: 4, emits: { life: 1, on: "tap" }, steps: [{ set: { x: "thrown(tap.x)", y: "thrown(tap.y)" } }], each: { mark: { kind: "disc", properties: { radius: "16 + 22 * (1 - (1 - t) ^ 3)", ...solid(YOURS), fillAmount: "max(0, 1 - 5 * t)", strokeWidth: "9 * (1 - t) ^ 1.5", ...coloured("stroke", "1") } } } },
  pressing: { count: 1, steps: [{ set: { x: "hereX", y: "hereY" } }], each: { it: { kind: "disc", properties: { radius: "pressed * (24 + 7 * max(0, 1 - 2 * fract(beats64 * 4)))", ...solid(YOURS) } } } },
};
const LOUD = {
  you: voice("harp", ["you"], 60, { level: 0, bright: 4600, strike: 0.5, ring: 1.4, space: 0.4 }),
  them: voice("glass", ["them"], 72, { level: 0, bright: 5200, strike: 0.26, ring: 1.2, space: 0.6 }),
  beat: voice("drum", ["beat"], 36, { level: 0, bright: 900, strike: 0.45, ring: 0.3 }),
  boom: voice("drum", ["drop"], 28, { level: 0, bright: 1800, strike: 0.9, ring: 2, space: 0.5 }),
  opens: voice("bell", ["drop"], 48, { level: 0, bright: 4200, strike: 0.5, ring: 3, space: 0.6 }),
} satisfies Record<string, ComponentUse>;

interface Dance {
  readonly bpm: number;
  readonly arrangements: Readonly<Record<string, ArrangementRoot>>;
  readonly own?: Readonly<Record<string, LibraryEntry>>;
  /** Its rule: `full`, `answers` (one of them did something by itself) and `theirNote` among them. */
  readonly lines: Readonly<Record<string, string>>;
  readonly more?: Partial<EntityDefinition>;
}
function dance(name: string, { bpm, arrangements, own, lines, more = {} }: Dance): SceneDefinition {
  const all = { ...arrangements, ...UNDER, "turned over": TURNS_OVER };
  const definition: EntityDefinition = {
    components: { reach: everywhere, ground, ...LOUD },
    order: ["reach", "ground", ...Object.keys(all)],
    arrangements: all,
    properties: {},
    racks: {},
    ...more,
    nodes: { ...written({ ...TIME, ...lines, ...TRIGGERS }, READS), ...more.nodes },
    charts: { "": PARTS, ...more.charts },
    links: [set("tapNote", "you.note"), set("theirNote", "them.note"), set("low", "beat.note"), ...(more.links ?? [])],
    exposes: { properties: [], events: { you: { when: "taps" }, them: { when: "answers" }, beat: { when: "beaten" }, drop: { when: "drops" } } },
  };
  return { inputs: DEFAULT_INPUTS, beat: { bpm }, ...(own === undefined ? {} : { components: own }), entities: { [name]: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } } };
}

// ---------------------------------------------------------------- carry
//
// A count that is seen. A triangle comes for each beat, and one for each tap,
// to the ring in the middle. Three of them are full: the ring goes, whole, to
// be one of four round it; those four, full, go to be one of the four round
// them. Forty-eight, and it is all full. So the outermost is a score of it: an
// orange one is where you were.
const [THREE, FOUR] = [3, 4];
const FULL = THREE * FOUR * FOUR;
/** How far out each ring is, in the measure of what it is in; and how large what is in it is there. */
const CARRY = { inner: 20, middle: 57, outer: 127, asOne: 0.76, asOneOf: 0.56 } as const;
const triangle = (looks: object): Made => ({ kind: "polygon", properties: { sides: 3, rounding: 0.1, ...looks } });
export const CARRY_SCENE = dance("carry", {
  bpm: 116,
  arrangements: {
    // What it is all in: one in another, gone into by one each time a ring of four is carried, and in the drop without end.
    tunnel: at(made("droste", { many: 7, size: 1500, ratio: 1.55, speed: 0, along: "through", twist: 120, fade: 4 }, triangle({ radius: 750, ...waits("9 + 12 * open"), "stroke.l": "0.32 + 0.3 * open" }))),
    // The places there are to fill.
    "places out": at(made("orbits", { many: FOUR, radius: `${CARRY.outer} * wide`, size: 90, speed: 0, along: "turn3 / 360 - 0.25" }, { kind: "disc", properties: { radius: "46 * (1 - tight) * (1 - open)", ...waits(1.6), "stroke.l": 0.5 } })),
    "places in": at(made("orbits", { many: FOUR, radius: CARRY.middle, size: 30, speed: 0, along: "turn2 / 360 - 0.25" }, { kind: "disc", properties: { radius: "23 * (1 - tight) * (1 - open) * (1 + 0.12 * thump)", ...waits(1.6), "stroke.l": 0.62 } })),
    "places here": at(made("orbits", { many: THREE, radius: CARRY.inner, size: 30, speed: 0, along: "0 - 0.25" }, triangle({ radius: "(12 + 2 * thump) * (1 - tight) * (1 - open)", ...waits(2) }))),
    // The drop: what was counted comes by, ring after ring, as many of them orange as were yours.
    rush: at(made("droste", { many: 6, size: 1300, ratio: 1.75, speed: 0, along: "through * 2", twist: 100, fade: 3 }, made("orbits", { many: 8, radius: 520, size: 200, speed: 0 }, triangle({ radius: "125 * open * (1 + 0.35 * thump)", strokeWidth: 0, ...coloured("fill", "floor(mine / 2 ^ (i + 8 * parent.i)) % 2") })))),
    counted: {
      count: FOUR,
      steps: [{ set: {
        c: "i",
        far: ease("run3 - i"),
        way: "rad(turn3 + 90 * i)",
        x: `${CARRY.outer} * wide * far * sin(way)`,
        y: `0 - ${CARRY.outer} * wide * far * cos(way)`,
        scale: `mix(1, ${CARRY.asOneOf}, far) * (1 - 0.5 * tight + 0.5 * open) * (1 - gone)`,
        // As it fills it turns, so the next always comes to the top.
        angle: "turned * far + 260 * spun - 90 * clamp(run2 - 4 * i, 0, 4)",
      } }],
      each: { four: {
        count: FOUR,
        steps: [{ set: {
          g: "4 * c + i",
          near: ease("run2 - (4 * c + i)"),
          round: "rad(90 * i)",
          x: `${CARRY.middle} * near * sin(round)`,
          y: `0 - ${CARRY.middle} * near * cos(round)`,
          scale: `mix(1, ${CARRY.asOne}, near) * (1 + 0.25 * open + 0.16 * thump * open)`,
          angle: "90 * i - 420 * spun + 120 * near",
          moving: "near > 0.01 and near < 0.99 or far > 0.01 and far < 0.99",
        } }],
        each: { three: {
          count: THREE,
          steps: [{ set: {
            which: "3 * g + i",
            on: "clamp(run1 - which, 0, 1)",
            side: "tau * i / 3",
            x: `${CARRY.inner} * sin(side)`,
            y: `0 - ${CARRY.inner} * cos(side)`,
            angle: "120 * i",
            yours: "floor(mine / 2 ^ which) % 2",
          } }],
          each: { leaf: triangle({ radius: "on * (13 + 9 * (1 - on)) * (1 + 0.2 * near + 0.25 * far + 0.5 * open)", strokeWidth: 0, ...coloured("fill", "yours", "moving") }) },
        } },
      } },
    },
    // Yours, on its way from the finger to the ring.
    sent: {
      count: 6,
      emits: { life: 0.28, on: "tap" },
      steps: [{ set: { x: "thrown(tap.x) * (1 - t * t)", y: "thrown(tap.y) * (1 - t * t)", angle: "240 * t" } }],
      each: { seed: triangle({ radius: "26 - 10 * t", ...solid(YOURS) }) },
    },
  },
  lines: {
    // One a step at most, so each has a bit of its own.
    byBeat: "isPlaying and ticks",
    byYou: "isPlaying and (taps or was(owed) > 0.5 or (held and fourths and not ticks))",
    owed: "taps and byBeat",
    adds: "(byBeat or byYou) and was(count) < 48",
    count: "(was(count) + adds) * unless(begins)",
    mine: "(was(mine) + adds * byYou * 2 ^ was(count)) * unless(begins)",
    run1: "min(count, was(run1) + 0.075) * unless(begins)",
    run2: `min(floor(run1 / ${THREE} + 0.001), was(run2) + 0.026) * unless(begins)`,
    run3: `min(floor(run2 / ${FOUR} + 0.001), was(run3) + 0.016) * unless(begins)`,
    turn2: "0 - 90 * (run2 % 4)",
    turn3: "0 - 45 * run3",
    turned: "turn3",
    wide: "1 - 0.6 * tight + 0.42 * open",
    spun: "(was(spun) + open * 0.0016 * (1 + 2 * thump)) * unless(begins)",
    through: "0.03 + run3 / 7 + was(poured)",
    poured: "was(poured) + 0.0016 * open + 0.00012",
    carried2: "floor(run2 + 0.001)",
    carried3: "floor(run3 + 0.001)",
    full: "carried3 >= 4",
    answers: "(carried2 > was(carried2) or carried3 > was(carried3) or (isDrop and fourths and not ticks)) and isPlaying + isDrop > 0",
    theirNote: `${scaleOf("mix(4 + carried2 % 4 + 3 * carried3, floor(12 * hash(quarter)), isDrop)")}`,
  },
});

// ---------------------------------------------------------------- breach
//
// Five rings of doors, turning a door a beat, each the other way from the one
// inside it. A shot goes out from the middle until it meets a door that is
// shut, and opens it. All twelve of a ring open, and it goes off: six shots at
// once from where it is, and it turns the other way. The first shot of any
// that finds a way out through all five is the drop: so what is wanted is a
// line of open doors, and they do not stand still.
const [DOORS, SHOTS, VOLLEY] = [12, 4, 6];
const RING = 196;
const RATIO = 1.36;
/** How far out each ring is: what a droste has them at. */
const OUT = several(5, (k) => RING * RATIO ** (k - 4.5));
const EDGE = 200;
const door = (long: number, thick: number, looks: object): Made => bar(String(long), thick, { x: 0, ...looks });
const nth = (name: string, of: string, count: number) => `pick(${of} + 1, ${several(8, (k) => (k < count ? `${name}${k}` : "0")).join(", ")})`;
const sumOf = (parts: readonly string[]) => (parts.length === 0 ? "0" : parts.join(" + "));
export const BREACH = dance("breach", {
  bpm: 104,
  arrangements: {
    // The drop: doors, all of them open, going by.
    rush: at(made("droste", { many: 5, size: 1500, ratio: 1.75, speed: 0, along: "poured", twist: 60, fade: 3 }, made("orbits", { many: DOORS, radius: 640, size: 200, speed: 0, along: "0.5 * poured * (1 - 2 * (i % 2))" }, door(230, 70, { scale: "open * (1 + 0.3 * thump)", angle: 90, ...coloured("fill", `floor(${nth("mine", "(parent.i % 5)", 5)} / 2 ^ i) % 2`, "i % 3 == 0") })))),
    // The rings go on, past the last that turns, to the edge of any window.
    beyond: {
      ...at(made("droste", { many: 7, size: 1160, ratio: RATIO, speed: 0, along: 0.07, twist: 0, fade: 1000 }, made("orbits", { many: DOORS, radius: "580 * (1 + 0.03 * thump)", size: 270, speed: 0, along: `(stepped / ${2 * DOORS}) * (1 - 2 * (i % 2))` }, door(236, 71, { scale: 1, ...waits(7), "stroke.l": "0.27 + 0.05 * thump" })))),
      path: { scale: (RING * RATIO ** 7) / 580 },
    },
    rings: at(made("droste", { many: 5, size: 2 * RING, ratio: RATIO, speed: 0, along: 0.1, twist: 0, fade: 1000 }, made("orbits", { many: DOORS, radius: `${RING} * (1 - 0.3 * tight + 2.6 * open) * (1 - gone)`, size: 90, speed: 0, along: nth("spin", "i", 5) }, door(80, 24, {
      angle: `90 * eases(floor(${nth("mask", "parent.i", 5)} / 2 ^ i) % 2, time: 0.12)`,
      scale: `(1 - gone) * (1 + 0.1 * thump * ${nth("full", "parent.i", 5)})`,
      fillAmount: `floor(${nth("mask", "parent.i", 5)} / 2 ^ i) % 2`,
      ...coloured("fill", `floor(${nth("mine", "parent.i", 5)} / 2 ^ i) % 2`, `floor(${nth("blue", "parent.i", 5)} / 2 ^ i) % 2`),
      strokeWidth: `4 * (1 - floor(${nth("mask", "parent.i", 5)} / 2 ^ i) % 2)`,
      ...coloured("stroke", "0"),
    })))),
    volleys: {
      count: 4,
      steps: [{ set: { v: "i", flying: nth("volleyFar", "i", 4), from: nth("volleyWay", "i", 4) } }],
      each: { six: { count: VOLLEY, steps: [{ set: { live: "floor(" + nth("volleyLive", "v", 4) + " / 2 ^ i) % 2", way: `tau * (from + i / ${VOLLEY})`, x: "flying * cos(way)", y: "flying * sin(way)", angle: "deg(way) - 180" } }], each: { tail: bar("26", 5, { opacity: "live", ...solid(THEIRS) }), shot: { kind: "disc", properties: { radius: "6 * live", ...solid(THEIRS) } } } } },
    },
    shots: {
      count: SHOTS,
      steps: [{ set: { live: nth("live", "i", SHOTS), flying: nth("far", "i", SHOTS), byYou: nth("yours", "i", SHOTS), way: `tau * ${nth("way", "i", SHOTS)}`, x: "flying * cos(way)", y: "flying * sin(way)", angle: "deg(way) - 180" } }],
      each: { tail: bar("min(flying, 40)", 6, { opacity: "live", ...coloured("fill", "byYou") }), shot: { kind: "disc", properties: { radius: "(7 + 3 * byYou) * live", strokeWidth: 0, ...coloured("fill", "byYou") } } },
    },
    // Where they come from, turned to where the last one went.
    middle: { count: 1, steps: [{ set: { angle: "360 * eases(aimed, time: 0.05) + 90", scale: "(1 + 0.3 * thump) * (1 - 0.8 * tight) * (1 + open)" } }], each: { it: triangle({ radius: 19, ...waits(2.6), fillAmount: "thump", ...coloured("fill", "aimedByYou") }) } },
  },
  lines: {
    hereWay: `atan2(hereY, hereX) / ${2 * Math.PI}`,
    owed: "taps and ticks",
    byYou: "isPlaying and (taps or (held and fourths and not ticks))",
    byBeat: "isPlaying and ticks and not byYou",
    fires: "byYou or byBeat",
    serial: "was(serial) + fires",
    slot: `serial % ${SHOTS}`,
    aimed: "keep(mix(hash(whole + 3), hereWay, byYou), fires)",
    aimedByYou: "keep(byYou, fires)",
    // As a clock's hand goes: quickly, then it is still.
    stepped: "whole + clamp((beats - whole) * 3, 0, 1) ^ 2 * (3 - 2 * clamp((beats - whole) * 3, 0, 1))",
    went: "clamp(stepped - was(stepped), 0, 1)",
    ...Object.assign({}, ...OUT.map((_, k) => ({
      [`full${k}`]: `mask${k} >= ${2 ** DOORS - 1}`,
      [`goesOff${k}`]: `full${k} and not was(full${k}) and isPlaying`,
      [`spin${k}`]: `was(spin${k}) + went * ${(k % 2 === 0 ? 1 : -1) / DOORS} * (1 - 2 * was(full${k}))`,
    }))),
    ...Object.assign({}, ...several(SHOTS, (s) => ({
      [`goes${s}`]: `fires and slot == ${s}`,
      [`way${s}`]: `keep(aimed, goes${s})`,
      [`yours${s}`]: `keep(byYou, goes${s})`,
      [`far${s}`]: `min(900, was(far${s}, 900) + 3.4) * unless(goes${s})`,
      [`live${s}`]: `(goes${s} or (was(live${s}) and not stopped${s} and far${s} < 880)) and not isSettling`,
      [`stopped${s}`]: sumOf(OUT.map((_, k) => `stop${s}_${k}`)),
      [`out${s}`]: `was(live${s}) and far${s} > ${EDGE} and was(far${s}) <= ${EDGE}`,
      ...Object.assign({}, ...OUT.map((r, k) => ({
        [`seg${s}_${k}`]: `floor((way${s} - spin${k}) * ${DOORS} + 0.5) % ${DOORS}`,
        [`stop${s}_${k}`]: `was(live${s}) and was(far${s}, 900) < ${r} and far${s} >= ${r} and floor(was(mask${k}) / 2 ^ seg${s}_${k}) % 2 == 0`,
      }))),
    }))),
    // A ring that goes off: six from it, each until a door that is shut.
    ...Object.assign({}, ...several(4, (v) => ({
      [`volleyWay${v}`]: `keep(spin${v}, goesOff${v})`,
      [`volleyFar${v}`]: `min(900, was(volleyFar${v}, 900) + 3.4) * unless(goesOff${v}) + ${OUT[v]} * goesOff${v}`,
      [`volleyLive${v}`]: sumOf(several(VOLLEY, (j) => `vLive${v}_${j} * ${2 ** j}`)),
      ...Object.assign({}, ...several(VOLLEY, (j) => ({
        [`vLive${v}_${j}`]: `(goesOff${v} or (was(vLive${v}_${j}) and not (${sumOf(several(4 - v, (n) => `vStop${v}_${j}_${v + 1 + n}`))}) and volleyFar${v} < 880)) and not isSettling`,
        ...Object.assign({}, ...several(4 - v, (n) => {
          const k = v + 1 + n;
          return {
            [`vSeg${v}_${j}_${k}`]: `floor((volleyWay${v} + ${j / VOLLEY} - spin${k}) * ${DOORS} + 0.5) % ${DOORS}`,
            [`vStop${v}_${j}_${k}`]: `was(vLive${v}_${j}) and was(volleyFar${v}, 900) < ${OUT[k]} and volleyFar${v} >= ${OUT[k]} and floor(was(mask${k}) / 2 ^ vSeg${v}_${j}_${k}) % 2 == 0`,
          };
        })),
      }))),
    }))),
    ...Object.assign({}, ...OUT.map((_, k) => {
      const shots = several(SHOTS, (s) => [`stop${s}_${k}`, `2 ^ seg${s}_${k}`, `yours${s}`] as const);
      const volley = several(Math.min(k, 4), (v) => several(VOLLEY, (j) => `vStop${v}_${j}_${k} * 2 ^ vSeg${v}_${j}_${k}`)).flat();
      return {
        [`mask${k}`]: `(was(mask${k}) + ${sumOf([...shots.map(([stop, bit]) => `${stop} * ${bit}`), ...volley])}) * unless(begins)`,
        [`mine${k}`]: `(was(mine${k}) + ${sumOf(shots.map(([stop, bit, yours]) => `${stop} * ${bit} * ${yours}`))}) * unless(begins)`,
        [`blue${k}`]: `(was(blue${k}) + ${sumOf(volley)}) * unless(begins)`,
      };
    })),
    outs: sumOf([...several(SHOTS, (s) => `out${s}`), ...several(4, (v) => `(volleyLive${v} > 0 and volleyFar${v} > ${EDGE} and was(volleyFar${v}, 900) <= ${EDGE})`)]),
    full: "(was(full) or outs > 0) and isPlaying",
    opened: sumOf(OUT.flatMap((_, k) => [`(mask${k} != was(mask${k}))`])),
    openedAt: `keep(${OUT.map((_, k) => `${k} * (mask${k} != was(mask${k}))`).join(" + ")}, opened > 0)`,
    answers: "(opened > 0 and isPlaying) or (isDrop and fourths and not ticks)",
    theirNote: scaleOf("mix(3 + 2 * openedAt, floor(12 * hash(quarter)), isDrop)"),
    poured: "was(poured) + 0.0018 * open * (1 + thump)",
  },
});

// ---------------------------------------------------------------- corps
//
// Sixteen dancers, and a phrase of eight moves they all know. One does it on
// the beat, and each other a while after, by how far off it stands: so it goes
// through them, whatever they are standing in. A tap says who leads and gives
// the move, by where it lands, and from then on it is in the phrase. They go
// from one figure to another, each a figure of four in one of four; and the
// longer they dance the less behind they are, until they are one. That is the
// drop.
const MOVES = [
  // Each arm from hanging, a leg from straight, how low, how high off the ground, and how far it leans.
  { left: 22, right: 22, legs: 9, low: 0, up: 0, lean: 0 },
  { left: 160, right: 160, legs: 14, low: -0.1, up: 14, lean: 0 },
  { left: 92, right: 92, legs: 34, low: 0.35, up: 0, lean: 0 },
  { left: 98, right: 165, legs: 24, low: 0.15, up: 0, lean: -14 },
  { left: 165, right: 98, legs: 24, low: 0.15, up: 0, lean: 14 },
  { left: 48, right: 48, legs: 46, low: 0.95, up: 0, lean: 0 },
] as const;
const [REST, UP, WIDE, LEFT, RIGHT, LOW] = [0, 1, 2, 3, 4, 5];
/** The phrase they know, before you. A move is a digit of eight. */
const PHRASE = [REST, LEFT, REST, RIGHT, WIDE, UP, LOW, REST];
const known = PHRASE.reduce((sum, move, k) => sum + move * 8 ** k, 0);
const moved = (what: keyof (typeof MOVES)[number]) => `eases(pick(move + 1, ${several(8, (k) => MOVES[k]?.[what] ?? 0).join(", ")}), time: 0.075)`;
/** A limb, from where it is joined, `long`, at `way` degrees clockwise from the right. */
const limb = (x: string, y: string, long: string, way: string, thick: number): Made => {
  const { properties = {} } = bar(long, thick) as Extract<Made, { kind: string }>;
  return { kind: "free", properties: { ...properties, rounding: 3, x: `${x} + (${long}) / 2 * cos(rad(${way}))`, y: `${y} + (${long}) / 2 * sin(rad(${way}))`, angle: way, ...coloured("fill", "yours") } };
};
const DANCER: LibraryEntry = {
  group: "component",
  label: "Dancer",
  about: "does the move it is given, one of six",
  knobs: {
    move: { default: 0, min: 0, max: 5, whole: true, about: "rest, up, wide, left, right, low" },
    yours: { default: 0, min: 0, max: 1, about: "whether the move is one you gave" },
    fresh: { default: 0, min: 0, max: 1, about: "how lately it moved" },
    size: { default: 1, min: 0, max: 10 },
  },
  makes: {
    count: 1,
    steps: [{ set: { hip: `7 + 13 * ${moved("low")}`, legs: moved("legs"), leftArm: moved("left"), rightArm: moved("right"), y: `0 - ${moved("up")}`, angle: moved("lean"), scale: "size", leg: "(31 - hip) / cos(rad(legs))" } }],
    each: {
      "left leg": limb("-3", "hip", "leg", "90 + legs", 5),
      "right leg": limb("3", "hip", "leg", "90 - legs", 5),
      "left arm": limb("-7", "hip - 21", "22", "90 + leftArm", 4.5),
      "right arm": limb("7", "hip - 21", "22", "90 - rightArm", 4.5),
      body: { kind: "polygon", properties: { sides: 3, radius: 14, angle: 180, rounding: 0.2, y: "hip - 14", ...waits(2.4), "stroke.l": `mix(${BONE.l}, ${YOURS.l}, yours)`, "stroke.c": `mix(${BONE.c}, ${YOURS.c}, yours)`, "stroke.h": `mix(${BONE.h}, ${YOURS.h}, yours)`, fillAmount: "fresh", ...coloured("fill", "yours") } },
      head: { kind: "disc", properties: { radius: "7 + 1.5 * fresh", y: "hip - 34", strokeWidth: 0, ...coloured("fill", "yours") } },
    },
  },
};
/** Where each four is, and each of a four in it, in four figures: rows, rings, a cross, one ring. */
const between = (of: readonly string[], by: string) => `mix(pick(figureWas + 1, ${[...of, ...of].join(", ")}), pick(figure + 1, ${[...of, ...of].join(", ")}), ${by})`;
const TALL = 1.28;
export const CORPS = dance("corps", {
  bpm: 112,
  own: { [PART]: DANCER },
  arrangements: {
    // The floor, which keeps the beat.
    floor: at(made("cascade", { columns: 22, rows: 12, gap: 62, speed: 112 / 60 / 4, late: 0.0625, least: 0.4 }, { kind: "disc", fit: "own", properties: { radius: "4.5 * (1 + 0.8 * open)", ...solid(), "fill.l": 0.42 } } as Made)),
    // The drop: more of them, coming by.
    rush: { ...at(made("droste", { many: 3, size: 2400, ratio: 1.62, speed: 0, along: "poured", twist: 45, fade: 3 }, made("orbits", { many: 8, radius: 590, size: 300, speed: 0, along: "0.25 * poured" }, { use: PART, fit: "own", knobs: { move: "danced", yours: "floor(ours / 2 ^ (i % 8)) % 2", fresh: "thump", size: "3.3 * open" } } as Made))), path: { scale: 1.35 } },
    corps: {
      count: 4,
      steps: [{ set: {
        g: "i",
        by: ease("morph * 1.5 - 0.15 * i"),
        corner: "rad(90 * i + 45)",
        fourX: `(${between(["(g - 1.5) * 84", "118 * cos(corner)", "0", "0"], "by")}) * (1 - 0.75 * tight) + 0.5 * pressed * hereX`,
        fourY: `(${between(["0", `${118 * TALL} * sin(corner)`, "0", "0"], "by")}) * (1 - 0.75 * tight) + 0.5 * pressed * hereY`,
        x: "fourX",
        y: "fourY",
      } }],
      each: { four: {
        count: 4,
        steps: [{ set: {
          m: "i",
          then: ease("morph * 1.6 - 0.15 * i"),
          spoke: "rad(90 * i + 45 * turning)",
          place: "rad(22.5 * (4 * i + g) + 11.25 * turning)",
          x: `(${between(["0", "50 * cos(spoke)", "(42 + 50 * m) * cos(corner)", "142 * cos(place)"], "then")}) * (1 - 0.75 * tight) * (1 - 0.25 * pressed) * (1 + 0.12 * open)`,
          y: `(${between(["(m - 1.5) * 98", "50 * sin(spoke)", `(42 + 50 * m) * ${TALL} * sin(corner)`, `${142 * TALL} * sin(place)`], "then")}) * (1 - 0.75 * tight) * (1 - 0.25 * pressed) * (1 + 0.12 * open)`,
          scale: "(1 + 0.25 * open) * (1 - gone)",
          // How long after the one who leads: a beat for so far.
          behind: `canon * sqrt((fourX + x - leadX) ^ 2 + (fourY + y - leadY) ^ 2) / 105`,
          when: "beats64 - behind",
          at8: "floor(when) % 8",
          move: "mix(floor(phrase / 8 ^ at8) % 8, danced, alone)",
          isYours: "floor(ours / 2 ^ mix(at8, (g + i) % 8, alone)) % 2",
          fresh: "max(0, 1 - 2.2 * fract(when)) ^ 2",
        } }],
        each: { dancer: { use: PART, knobs: { move: "move", yours: "isYours", fresh: "fresh" } } },
      } },
    },
  },
  lines: {
    went: "clamp(beats - was(beats), 0, 0.1)",
    danced8: "whole % 8",
    // Which move, by where it lands: up, low, to a side, or wide in the middle.
    wanted: `mix(mix(mix(mix(${WIDE}, ${LEFT}, tapX < -55), ${RIGHT}, tapX > 55), ${LOW}, tapY > 130), ${UP}, tapY < -130)`,
    gives: "taps and isPlaying",
    old: `floor(was(phrase, ${known}) / 8 ^ danced8) % 8`,
    phrase: `mix(was(phrase, ${known}) + gives * (wanted - old) * 8 ^ danced8, ${known}, begins)`,
    ours: "(was(ours) + gives * (floor(was(ours) / 2 ^ danced8) % 2 == 0) * 2 ^ danced8) * unless(begins)",
    leads: "keep(1, taps)",
    leadX: toward("leadX", "tapX", 0.05),
    leadY: toward("leadY", "tapY", 0.05),
    progress: "(was(progress) + isPlaying * (went * (1 + 2 * held) + 0.5 * taps)) * unless(begins)",
    full: "progress >= 32",
    figure: "min(3, floor(progress / 8))",
    changes: "figure != was(figure)",
    figureWas: "keep(was(figure), changes)",
    morph: "min(1, was(morph, 1) + 0.0075) * unless(changes)",
    turning: "was(turning) + went * (1 + 2 * open)",
    canon: toward("canon", "(clamp((30 - progress) / 9, 0, 1) * isPlaying * unless(held))", 0.02, 1),
    // All as one: up and down in the drop, low before it, held wide under a finger.
    alone: "isBreath or isDrop or isSettling or pressed > 0.4",
    danced: `mix(mix(mix(${UP}, ${LOW}, whole % 2 == 0), ${WIDE}, whole % 4 == 3), mix(${LOW}, ${UP}, held), isBreath or isPlaying)`,
    now: "floor(phrase / 8 ^ danced8) % 8",
    // Heard as those a beat behind do it.
    lately: "floor(phrase / 8 ^ ((danced8 + 7) % 8)) % 8",
    answers: "(isPlaying and ticks and lately > 0) or (isDrop and fourths and quarter % 2 == 0)",
    theirNote: scaleOf("mix(2 * lately, floor(12 * hash(quarter)), isDrop)"),
    poured: "was(poured) + 0.0012 * open * (1 + thump)",
  },
});
