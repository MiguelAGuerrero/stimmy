// Light show: a mirror ball in a theatre, and nothing in the room is lit but
// by it. Two lamps shine on the ball; every mirror on it sends its own spot
// out, worked out as a real one does: which way it faces, as the ball turns,
// is what it shows, where its spot falls (the curtain, or the floor) and
// whether it flashes at whoever looks. So the spots go round the room with the
// ball, twice as fast, in the lamps' colours, and none is placed by hand.
//
//   a tap     anywhere, the ball sends a beam there, and it lands as a pool of light
//             on the ball, lights the mirror touched, and its spot with it; that lights the ones beside it on
//             the ball's one long winding row, so light runs round the ball both ways and round the room
//   a hold    haze: the ball spins up, and the rays are seen in it
//   a drag    turns the ball on its cord; let go, it unwinds
//   in time   four even taps, and it dances: the lamps change colour, and the ball swings to the beat
//   enough    mirrors lit within a while, and the curtain opens on a night the spots go out into

import { soundNumber } from "../../src/library/index.ts";
import { chartRef, type Arrangement, type Chart, type Condition, type EntityDefinition } from "../../src/scene/index.ts";
import { after, chartBy, colour, heldFor, IN_TIME, LETS_GO, looks, played, TAPPED, TAPS } from "./build.ts";
import { backdrop, each, everywhere, sceneOf, sounding, surface } from "./pictured.ts";

const R = 66;
/** Where the ball hangs, and where the wall meets the floor. */
const BALL = -84;
const FLOOR = 128;

// ---------------------------------------------------------------- the ball
//
// Rows of mirrors from its top to its bottom, as many in each as go round
// there; only the half that faces us is made, a mirror that goes out of sight
// on the right coming in on the left. Which way one faces is `nx`, `ny`, `nz`:
// right, down, and at us.

const ROWS = [2, 5, 7, 9, 10, 10, 9, 7, 5, 2] as const;
const MIRRORS = ROWS.reduce((sum, n) => sum + n, 0);
const DEEP = 180 / ROWS.length;
const starts = ROWS.map((_, row) => ROWS.slice(0, row).reduce((sum, n) => sum + n, 0));
/** `of` each row, picked by `row`. */
const byRow = (of: (row: number) => number) => ROWS.map((_, row) => `(row == ${row}) * ${of(row)}`).join(" + ");
/** Where a lamp's light comes from, as `lx`, `ly`, `lz`: high on the left, and lower on the right. A mirror is given one of the two. */
const LAMPS = { lx: [-0.66, 0.74], ly: [-0.5, -0.24], lz: [0.56, 0.63] } as const;

/** Which way mirror `at` faces, and where the light of its lamp goes from it: `rx`, `ry`, `rz`. What does not move is worked out once. */
const faces = (at: string) => {
  const lamp = (name: keyof typeof LAMPS) => `mix(${LAMPS[name][0]}, ${LAMPS[name][1]}, lamp)`;
  return {
    at,
    row: starts.slice(1).map((from) => `(at >= ${from})`).join(" + "),
    from: byRow((row) => starts[row]!),
    many: byRow((row) => ROWS[row]!),
    down: `rad(${DEEP} * (row + 0.5) - 90)`,
    flat: "cos(down)",
    ny: "sin(down)",
    round: "pi * fract((at - from + 0.5) / many + turned) - pi / 2",
    sl: "sin(round)",
    cl: "cos(round)",
    lamp: "hash(at * 3 + 1) > 0.5",
    lx: lamp("lx"),
    ly: lamp("ly"),
    lz: lamp("lz"),
    // Twice how squarely its lamp is on it.
    lit: "(2 * flat * lx) * sl + (2 * flat * lz) * cl + 2 * ny * ly",
    rx: "(flat * sl) * lit - lx",
    ry: "ny * lit - ly",
    rz: "(flat * cl) * lit - lz",
    // How far it goes before it meets the wall behind the ball or the floor under it, and how far out from the wall that is.
    goes: `min(700, min(deep / max(-rz, 0.02), ${FLOOR - BALL} / max(ry, 0.02)))`,
    out: "max(0, deep + goes * rz)",
    // Out in the room it is nearer us, so farther out and lower.
    sx: "goes * rx * (1 + out / 420)",
    sy: "goes * ry + 0.62 * out",
    // None from a mirror its lamp is behind, nor from one that sends it over our heads.
    // Nor one the ball itself is in front of.
    shows: `clamp(3 * lit, 0, 1) * clamp(3.45 - goes / 200, 0, 1) * clamp((sx * sx + sy * sy) / 900 - ${(R * R) / 900}, 0, 1)`,
  };
};
/** How far the ball has turned, by itself and on its cord, and how far behind it the wall is, or the night. */
const MOVING = { turned: "turn + 0.6 * wound", deep: "150 + 130 * opens" };

/** A corner of a mirror, half a mirror off its middle each way, as the ball's own curve has it. */
const HALF = 0.93 / 2;
const SIZE = 14;
const corner = (n: number, across: 1 | -1, below: 1 | -1) => {
  const level = `down + rad(${DEEP * HALF * below})`;
  const beside = `(pi / many * ${HALF})`;
  return {
    [`x${n}`]: `(${R / SIZE} * (cos(${level}) * cos${beside} - flat)) * sl + (${(across * R) / SIZE} * cos(${level}) * sin${beside}) * cl - ${across * Math.SQRT1_2}`,
    [`y${n}`]: `${R / SIZE} * (sin(${level}) - ny) - ${below * Math.SQRT1_2}`,
  };
};

const MIRROR = "mirrors › mirror (each)";
const SPOT = "mirrors › spot (each)";
/** The lamps' two colours, gold and rose; as it dances they go by way of magenta to blue, and back. */
const COOLS = "(130 * dances) * sways";
const HUE = `mix(68, 350, lamp) - ${COOLS}`;
/** Where on the ball lamp `k` is seen from here: halfway between it and us. */
const seen = (k: 0 | 1) => {
  const way = [LAMPS.lx[k], LAMPS.ly[k], LAMPS.lz[k] + 1] as const;
  return way.map((one) => one / Math.hypot(...way)) as unknown as readonly [number, number, number];
};
/** How much of lamp `k` a mirror shows: no two are set quite alike, so they flash as they pass it. */
const shine = (k: 0 | 1) => {
  const [x, y, z] = seen(k);
  return `max(0, (flat * (${x} + 0.2 * (hash(i + 0.3) - 0.5))) * sl + (flat * ${z}) * cl + ny * ${y} + 0.05 * (hash(i + 0.7) - 0.5)) ^ 16`;
};
const mirrors: Arrangement = {
  count: MIRRORS,
  path: { y: BALL },
  steps: [{ set: { ...MOVING, ...faces("i"), x: `(${R} * flat) * sl`, y: `${R} * ny`, warm: shine(0), cool: shine(1) } }],
  each: {
    // Soft at its edge, as light is; on the curtain it falls in the folds.
    spot: { kind: "disc", properties: {
      x: "sx - x", y: "sy - y", radius: "4 + 0.012 * goes", tall: "1 - 0.6 * min(1, out / 20)", fillAmount: "0.62 * shows", shadowAmount: "0.55 * shows", shadowY: 0, shadowBlur: 9,
      "fill.l": 0.86, "fill.c": 0.1, "fill.h": HUE, "shadow.l": 0.7, "shadow.c": 0.16, "shadow.h": HUE,
    } },
    mirror: { kind: "free", properties: {
      radius: SIZE, corners: 4, ...corner(1, -1, 1), ...corner(2, -1, -1), ...corner(3, 1, -1), ...corner(4, 1, 1),
      "fill.l": "min(1, 0.3 + 0.13 * hash(i + 0.5) - 0.16 * cl + 0.7 * (warm + cool))", "fill.c": "0.035 + 0.09 * (warm + cool)", "fill.h": `(320 + 50 * hash(i + 0.9)) + 90 * warm + 20 * cool - ${COOLS}`,
    } },
  },
};

/** The rays the haze shows: some of the mirrors', from the ball to where their spots are. */
const RAYS = 16;
const rays: Arrangement = {
  count: RAYS,
  path: { y: BALL, opacity: 0.22 },
  steps: [{ set: { ...MOVING, ...faces(`floor((i + 0.5) * ${MIRRORS / RAYS})`), far: "sqrt(sx * sx + sy * sy)", angle: "deg(atan2(sy, sx))" } }],
  each: { ray: each("streak", [0.82, 0.1, HUE], [0.5, 0.15, HUE], { frame: 3, x: "0.55 * far", angle: 90, radius: "0.8 * far", stretch: 0.26, alpha: "shows" }) },
};

/** One sent where the finger is, from the ball: lying on the floor as the spots do, round on the curtain. */
const beams: Arrangement = {
  count: 6,
  emits: { life: 1.6, on: "tap", rate: 0 },
  path: { y: BALL },
  steps: [{ set: { tx: "thrown(tap.x)", ty: "thrown(tap.y)", far: "sqrt(tx * tx + ty * ty)", tint: "360 * hash(throw * 3)", shown: `min(1, t * 16) * (1 - t) ^ 1.5 * clamp(far / 20 - ${R / 20}, 0, 1)`, low: `ty > ${FLOOR - BALL}` } }],
  each: {
    beam: { ...each("streak", [0.88, 0.12, "tint"], [0.5, 0.18, "tint"], { frame: 3, x: "0.5 * tx", y: "0.5 * ty", angle: "deg(atan2(ty, tx)) + 90", radius: "0.72 * far", stretch: 0.4, alpha: "min(1, 1.4 * shown)" }), blend: "add" },
    pool: { kind: "disc", blend: "add", properties: { x: "tx", y: "ty", radius: "24 + 14 * sqrt(t)", tall: "1 - 0.6 * low", fillAmount: "0.7 * shown", shadowAmount: "0.8 * shown", shadowY: 0, shadowBlur: 34, "fill.l": 0.85, "fill.c": 0.11, "fill.h": "tint", "shadow.l": 0.7, "shadow.c": 0.17, "shadow.h": "tint" } },
  },
};

// ---------------------------------------------------------------- the house

/** Half of the curtain, from the middle out. */
const curtain = (side: 1 | -1) => surface("velvet", [0.36, 0.14, 12], [0.07, 0.035, 345], { repeat: 330, stretch: 2, x: side * 1400, y: FLOOR - 700 });
/** And the same in the floor's polish. */
const reflected = (side: 1 | -1) => ({ ...curtain(side), properties: { ...curtain(side).properties, y: { rest: FLOOR + 700 }, alpha: { rest: 0.2 } } });

const LIT = "mirrors (path)";
/** One that is touched, or beside one lit on the winding row, is lit in turn, then spent for a while: a run of light each way, and two that meet put each other out. */
const RUNS: Chart = (() => {
  const beside = (of: "previous" | "next"): Condition => ({ of, read: chartRef(LIT, "lit"), test: ">", at: 0.5, ago: 0.04 });
  const chart = chartBy({
    all: { at: [0, 0] },
    quiet: { at: [0, 0], in: "all", comes: 0.8, goes: [{ to: "lit", when: [TAPS, beside("previous"), beside("next")] }] },
    lit: { at: [240, 0], in: "all", comes: 0.05, goes: [{ to: "spent", when: [after(0.22)] }] },
    spent: { at: [120, 160], in: "all", comes: 0.7, goes: [{ to: "quiet", when: [after(1)] }] },
  });
  return { ...chart, states: { ...chart.states, all: { ...chart.states.all!, does: { charge: -0.03 } }, lit: { ...chart.states.lit!, does: { charge: 0.022 } } }, values: { charge: { name: "charge", start: 0 } } };
})();
const ENOUGH: Condition = { read: chartRef(LIT, "charge"), test: ">", at: 0.8 };

export const RIG = {
  components: {
    reach: everywhere,
    night: backdrop(0.15, 0.06, 275),
    stars: surface("stars", [0.95, 0.03, 80], [0.5, 0.13, 290], { repeat: 330, alpha: 0 }),
    dawn: { kind: "glow", properties: { spread: { rest: 120 }, stretch: { rest: 4 }, strength: { rest: 0.7 }, y: { rest: FLOOR }, ...colour("fill", 0.45, 0.14, 330) } },
    left: curtain(-1),
    right: curtain(1),
    floor: { kind: "free", properties: { radius: { rest: 700 }, corners: { rest: 4 }, stretch: { rest: 5 }, tall: { rest: 0.6 }, y: { rest: FLOOR + 297 }, ...colour("fill", 0.1, 0.03, 330) } },
    "left below": reflected(-1),
    "right below": reflected(1),
    // The ball in the floor's polish.
    polish: { kind: "glow", properties: { spread: { rest: 34 }, tall: { rest: 2.6 }, strength: { rest: 0.22 }, y: { rest: FLOOR + 110 }, ...colour("fill", 0.5, 0.08, 340) } },
    haze: { kind: "glow", properties: { spread: { rest: 120 }, radius: { rest: 40 }, strength: { rest: 0.16 }, y: { rest: BALL }, ...colour("fill", 0.45, 0.1, 345) } },
    cord: { kind: "line", properties: { length: { rest: 700 }, width: { rest: 1.5 }, angle: { rest: -90 }, y: { rest: BALL - R }, alpha: { rest: 0.35 }, ...colour("fill", 0.5, 0.03, 340) } },
    ball: { kind: "disc", properties: { radius: { rest: R }, y: { rest: BALL }, ...colour("fill", 0.07, 0.03, 320) } },
    glass: played({ slots: { touch: { how: "Once", spot: "hit" }, go: { how: "Echo", spot: "hit" } }, bends: { across: [{ to: "pitch", amount: 0.5 }], up: [{ to: "brightness", amount: 0.4 }] } }, undefined, { level: 0.42, note: 69, wave: soundNumber("glass"), bright: 9000, space: 0.8, echo: 0.4 }),
    bowed: sounding("strings", 0.05, 1600, 45),
    choir: sounding("choir", 0, 2600, 57),
    drum: { kind: "voice", strikes: ["step"], properties: { level: { rest: 0 }, note: { rest: 50 }, wave: { rest: soundNumber("drum") }, bright: { rest: 2600 }, strike: { rest: 0 }, ring: { rest: 0.6 } } },
  },
  order: ["reach", "night", "stars", "dawn", "left", "right", "floor", "left below", "right below", "polish", "haze", "rays", "beams", "cord", "ball", "mirrors"],
  arrangements: { rays, beams, mirrors },
  properties: {},
  nodes: { landed: { preset: "gate", input: "hit" } },
  charts: {
    "": chartBy({
      house: { at: [0, 0], comes: 2.5, goes: [{ to: "hazy", when: [heldFor(0.3)] }, { to: "dancing", when: [IN_TIME] }, { to: "open", when: [ENOUGH] }] },
      hazy: { at: [260, 0], comes: 1.4, goes: [{ to: "house", when: [LETS_GO] }, { to: "open", when: [ENOUGH] }] },
      dancing: { at: [0, 190], comes: 0.6, goes: [{ to: "open", when: [ENOUGH] }, { to: "house", when: [after(14)] }] },
      open: { at: [260, 190], comes: 3.2, goes: [{ to: "house", when: [after(20)] }] },
    }),
    [LIT]: RUNS,
  },
  links: [],
  racks: {
    runs: looks(LIT, "lit", MIRROR, [{ to: `${MIRROR}.fill.l`, scale: 0.8 }, { to: `${SPOT}.radius`, scale: 9 }, { to: `${SPOT}.fill.l`, scale: 0.14 }, { to: `${SPOT}.shadowBlur`, scale: 14 }]),
    mists: looks("", "hazy", "haze", [{ to: "rays (path).opacity", scale: 0.4 }, { to: "haze.strength", scale: 0.12 }, { to: "haze.spread", scale: 50 }, { to: "bowed.level", scale: 0.3 }, { to: "bowed.bright", scale: 1800 }]),
    dances: looks("", "dancing", "haze", [{ to: "rays (path).opacity", scale: 0.25 }, { to: "drum.strike", scale: 0.9 }, { to: "bowed.level", scale: 0.1 }]),
    opens: looks("", "open", "stars", [{ to: "stars.alpha", scale: 0.9 }, ...["left.x", "left below.x"].map((to) => ({ to, scale: -160 })), ...["right.x", "right below.x"].map((to) => ({ to, scale: 160 })), { to: "floor.fill.h", scale: -50 }, { to: "floor.fill.l", scale: 0.03 }, { to: "haze.fill.h", scale: -60 }, { to: "polish.strength", scale: 0.1 }, { to: "choir.level", scale: 0.3 }]),
    turn: { behaviour: "spins", on: "ball", in: { speed: 0.02 }, adds: { speed: [{ from: "mists.amount", amount: 0.09 }, { from: "dances.amount", amount: 0.05 }, { from: "mod", amount: 0.1 }] }, moves: [{ to: "stars.slideX", scale: 60 }] },
    wound: { behaviour: "eases", on: "ball", in: { to: "dragAcross" }, knobs: { time: 0.5 }, moves: [{ to: "cord.width", scale: 0.2 }] },
    sways: { behaviour: "breathes", on: "haze", knobs: { period: 7 }, moves: [{ to: "haze.fill.h", scale: -40 }, { to: "haze.strength", scale: 0.03 }] },
    beat: { ...TAPPED, on: "ball", knobs: { rise: 0.04, fall: 0.6 }, moves: [{ to: "haze.strength", scale: 0.12 }, { to: "polish.strength", scale: 0.12 }] },
    swings: { behaviour: "swing", on: "ball", in: { beat: "hit" }, knobs: { depth: 1, lapse: 2.5, settle: 0.8 }, moves: [...["ball.x", "mirrors (path).x", "rays (path).x", "haze.x"].map((to) => ({ to, scale: 16 })), { to: "polish.x", scale: 12 }, { to: "cord.x", scale: 16 }, { to: "cord.angle", scale: 1.3 }] },
  },
  exposes: { properties: [], events: { step: { when: "landed.on" } } },
} as const satisfies EntityDefinition;

export const LIGHT_SHOW = sceneOf("rig", RIG);
