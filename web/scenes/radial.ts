// Six radial scenes, each one shape held by a ring and written as formulas of
// which copy it is (docs/mockups/formula-values.html): `index`, `count` and
// `position`, the shape's other values, and functions of the scene's own. Open
// one in Edit, choose its shape, and any value open shows what it is made of.
//
//   sunburst   a wave in the rays' lengths, and it travels
//   tapered    blades cut to fit, whatever their lengths, that trade places
//   iris       blades that lean over the middle, and close it
//   rose       a rose curve drawn by the ends of its lines
//   shell      seeds at the golden angle, each a share larger than the last
//   saw        teeth in three gangs, their lean a sine
//
// A formula runs as the scene does when what it reads moves. `flows` moves the
// copies along their ring and turns the ring back by as much, so each stays
// where it is while its `position` goes on: the design goes round and what it
// is drawn with does not.

import type { BehaviourUse, ComponentUse, EntityDefinition, OwnFunctions, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { BEHAVIOURS } from "../sources/voice.ts";
import { colour, HELD, played, TAPPED } from "./build.ts";

type Moves = BehaviourUse["moves"];
const path = (group: string, property: string) => `${group} (path).${property}`;

/** `moves` of a group's design round it, its copies staying put: by 1, once round. */
const flows = (group: string, scale: number): Moves => [{ to: path(group, "along"), scale }, { to: path(group, "angle"), scale: -360 * scale }];

/** How wide a slice of the ring is `r` out from the middle, each copy having one: what fits there and touches its neighbours. */
const GAP: OwnFunctions = { gap: { params: ["r"], body: "2 * r * tan(pi / count)" } };

const glow = (radius: number, spread: number, strength: number, l: number, c: number, h: number): ComponentUse => ({ kind: "glow", properties: { radius: { rest: radius }, spread: { rest: spread }, strength: { rest: strength }, ...colour("fill", l, c, h) } });
const disc = (radius: number, l: number, c: number, h: number): ComponentUse => ({ kind: "disc", properties: { radius: { rest: radius }, ...colour("fill", l, c, h) } });

/** The scene of one entity, all its motions on. */
const alone = <const T extends EntityDefinition>(name: string, definition: T) => ({
  inputs: DEFAULT_INPUTS,
  entities: { [name]: { definition, racks: Object.keys(definition.racks ?? {}), position: { x: 0, y: 0 } } },
}) as const satisfies SceneDefinition;
const NOTHING = { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} } } as const;

// ---------------------------------------------------------------- sunburst

/**
 *   a tap    the rays leap, from where it lands and on round
 *   a hold   the wave runs faster, and the light behind it grows
 */
export const SUNBURST = alone("sunburst", {
  ...NOTHING,
  components: {
    halo: glow(30, 60, 0.3, 0.72, 0.16, 45),
    heart: disc(25, 0.93, 0.09, 85),
    voice: played(BEHAVIOURS.Tremble!, "rays", { level: 0.55, note: 62, wave: 1, bright: 4200 }),
  },
  order: ["halo", "rays", "heart"],
  arrangements: {
    rays: {
      count: 64,
      steps: [{ use: "ring", knobs: { radius: 36, start: 0.75 } }],
      each: { ray: { kind: "line", properties: { angle: "position * 360 - 90", length: "38 + 66 * wave(position * 8)", width: "2 + 2.5 * wave(position * 8)", "fill.h": "20 + 60 * wave(position * 8)", "fill.l": "0.6 + 0.2 * wave(position * 8)", "fill.c": 0.17, alpha: 0.55 } } },
      reach: { hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.45 }] } } },
    },
  },
  racks: {
    flowing: { behaviour: "drives", on: "rays (path)", in: { by: "note", tap: 0, push: 0.5, rise: 0.8, drag: 0.8 }, moves: flows("rays", 0.25) },
    turning: { behaviour: "spins", on: "rays (path)", in: { speed: 0.02 }, moves: flows("rays", 1) },
    breathing: { behaviour: "breathes", on: "rays (path)", knobs: { period: 7 }, moves: [{ to: path("rays", "scale"), scale: 0.07 }, { to: "heart.radius", scale: 4 }, { to: "halo.strength", scale: 0.12 }] },
    leaps: { ...TAPPED, on: "rays (path)", knobs: { rise: 0.08, fall: 0.6 }, moves: [{ to: "rays › ray (each).length", scale: 34 }, { to: "rays › ray (each).fill.l", scale: 0.12 }] },
    glows: { ...HELD, on: "heart", knobs: { build: 1.8, release: 1 }, moves: [{ to: "heart.radius", scale: 9 }, { to: "halo.spread", scale: 60 }, { to: "halo.strength", scale: 0.25 }] },
  },
});

// ---------------------------------------------------------------- tapered

// A blade's corners, from the lower left clockwise, each `across` and `out`
// from its place on the ring, in shares of its size: `in(r)` is what is `r` out
// from the middle of the design. An even square's are `even` out both ways, and
// what is written is how far each is moved from there.
const BLADES: OwnFunctions = {
  ...GAP,
  long: { params: [], body: "34 + 92 * wave(index / 2)" },
  in: { params: ["r"], body: "(60 - r) / max(radius, 1)" },
  even: { params: [], body: "sqrt(0.5)" },
};

/**
 * Every other blade is long. Moved on by one, each is as its neighbour was,
 * and its corners are worked out again on the way, so the gaps stay even.
 *
 *   a tap    long and short trade places
 *   a hold   they go on trading, and lean
 */
export const TAPERED = alone("tapered", {
  ...NOTHING,
  components: {
    halo: glow(20, 90, 0.16, 0.6, 0.16, 285),
    heart: disc(17, 0.92, 0.07, 210),
    voice: played(BEHAVIOURS.Pluck!, "blades", { level: 0.7, note: 57, wave: 2, bright: 2200 }),
  },
  order: ["halo", "blades", "heart"],
  arrangements: {
    blades: {
      count: 20,
      functions: BLADES,
      steps: [{ use: "ring", knobs: { radius: 60, start: 0.75 } }],
      each: {
        blade: {
          kind: "free",
          properties: {
            angle: "position * 360", radius: 100, corners: 4, rounding: 3,
            x1: "even() - gap(28) * 0.4 / max(radius, 1)", y1: "in(28) - even()",
            x2: "even() - gap(28 + long()) * 0.4 / max(radius, 1)", y2: "in(28 + long()) + even()",
            x3: "gap(28 + long()) * 0.4 / max(radius, 1) - even()", y3: "in(28 + long()) + even()",
            x4: "gap(28) * 0.4 / max(radius, 1) - even()", y4: "in(28) - even()",
            "fill.h": "200 + 95 * wave(index / 2)", "fill.l": "0.62 + 0.16 * wave(index / 2)", "fill.c": 0.14,
          },
        },
      },
    },
  },
  nodes: { landed: { preset: "gate", input: "hit" } },
  racks: {
    // One tap, one place on: a twentieth of the way round.
    trades: { behaviour: "accumulates", on: "blades (path)", in: { by: 0, add: "landed.on", drag: 0 }, moves: [] },
    eased: { behaviour: "eases", on: "blades (path)", in: { to: "trades.amount" }, knobs: { time: 0.14 }, moves: flows("blades", 1 / 20) },
    running: { behaviour: "drives", on: "blades (path)", in: { by: "note", tap: 0, push: 1, rise: 0.5, drag: 1.4 }, moves: flows("blades", 1 / 20) },
    turning: { behaviour: "spins", on: "blades (path)", in: { speed: 0.012 }, moves: [{ to: path("blades", "angle"), scale: 360 }] },
    leans: { ...HELD, on: "blades (path)", knobs: { build: 1.2, release: 0.9 }, moves: [{ to: path("blades", "scale"), scale: 0.12 }, { to: "heart.radius", scale: 7 }, { to: "halo.strength", scale: 0.25 }] },
    breathing: { behaviour: "breathes", on: "blades (path)", knobs: { period: 6 }, moves: [{ to: path("blades", "scale"), scale: 0.06 }, { to: "halo.strength", scale: 0.08 }] },
  },
});

// ---------------------------------------------------------------- iris

/** An even triangle's corners: its base's two, and its tip above. What is written moves each from there. */
const TRIANGLE = { side: { params: [], body: "sqrt(0.75)" } } as const satisfies OwnFunctions;

/**
 * Every blade hangs from the ring and leans past the middle by the same
 * angle; how much is the one number that opens and closes them all.
 *
 *   a hold   it closes, and what is behind it goes dark
 *   a tap    it blinks, one blade after another
 *   a drag   across, it turns
 */
export const IRIS = alone("iris", {
  ...NOTHING,
  components: {
    light: glow(0, 60, 0.9, 0.86, 0.12, 80),
    rim: { kind: "ring", properties: { radius: { rest: 138 }, alpha: { rest: 0.5 }, ...colour("fill", 0.7, 0.13, 300) } },
    voice: played(BEHAVIOURS.Freeze!, "blades", { level: 0.55, note: 50, wave: 1, bright: 2600 }),
  },
  order: ["light", "blades", "rim"],
  arrangements: {
    blades: {
      count: 18,
      functions: { ...GAP, ...TRIANGLE },
      steps: [{ use: "ring", knobs: { radius: 134, start: 0.75 } }],
      each: {
        blade: {
          kind: "free",
          properties: {
            angle: "position * 360 + 200", radius: 100, corners: 3,
            // Hung by its base, its tip as far as the middle and a little more.
            x1: "side() - gap(134) * 0.75 / max(radius, 1)", y1: -0.5,
            x2: 0, y2: "1 - 142 / max(radius, 1)",
            x3: "gap(134) * 0.75 / max(radius, 1) - side()", y3: -0.5,
            curve: 1, bend: 0.12,
            "fill.h": "255 + 90 * wave(position)", "fill.l": "0.42 + 0.14 * wave(position * 2)", "fill.c": 0.15, alpha: 0.72,
            strokeWidth: 1.2, "stroke.h": "255 + 90 * wave(position)", "stroke.l": 0.82, "stroke.c": 0.1,
          },
        },
      },
      reach: { hit: { delay: { along: "order", points: [{ at: 0, value: 0 }, { at: 1, value: 0.4 }] } } },
    },
  },
  racks: {
    closes: { ...HELD, on: "blades (path)", knobs: { build: 1.4, release: 1.2 }, moves: [{ to: "blades › blade (each).angle", scale: -31 }, { to: path("blades", "angle"), scale: 40 }, { to: "light.strength", scale: -0.45 }, { to: "light.spread", scale: -26 }] },
    blinks: { ...TAPPED, on: "blades (path)", knobs: { rise: 0.1, fall: 0.5 }, moves: [{ to: "blades › blade (each).angle", scale: -17 }, { to: "blades › blade (each).fill.l", scale: 0.16 }] },
    breathing: { behaviour: "breathes", on: "blades (path)", knobs: { period: 6 }, moves: [{ to: "blades › blade (each).angle", scale: 14 }, { to: "light.strength", scale: 0.2 }, { to: "light.spread", scale: 16 }] },
    turning: { behaviour: "spins", on: "blades (path)", in: { speed: 0.01 }, moves: [{ to: path("blades", "angle"), scale: 360 }] },
    turned: { behaviour: "eases", on: "blades (path)", in: { to: "dragAcross" }, knobs: { time: 0.2 }, moves: [{ to: path("blades", "angle"), scale: 90 }] },
  },
});

// ---------------------------------------------------------------- rose

/** A rose curve of `k` petals: how far out it is, `x` of the way round. */
const PETAL = { petal: { params: ["x", "k"], body: "abs(cos(k * x * pi))" } } as const satisfies OwnFunctions;

/** Lines from the middle to a rose of `k` petals, and a bead on the end of each. */
const rose = (count: number, k: number, size: number, hue: string) => ({
  count,
  functions: { ...PETAL, out: { params: [], body: `16 + ${size} * petal(position, ${k})` } },
  steps: [{ use: "ring", knobs: { radius: 14, start: 0.75 } }],
  each: {
    stem: { kind: "line", properties: { angle: "position * 360 - 90", length: "out() - 14", width: 1.2, alpha: 0.24, "fill.h": hue, "fill.l": 0.66, "fill.c": 0.16 } },
    bead: { kind: "disc", properties: { x: "(out() - 14) * sin(position * tau)", y: "(14 - out()) * cos(position * tau)", radius: `1 + ${size / 40} * petal(position, ${k})`, "fill.h": hue, "fill.l": `0.68 + 0.2 * petal(position, ${k})`, "fill.c": 0.14 } },
  },
}) as const;

/**
 * Its lines go round and the curve stays: each lengthens and shortens to keep
 * its end on it. A rose of eight inside one of five.
 *
 *   a tap    the beads light
 *   a hold   the inner rose opens through the outer, and the lines run
 *   a drag   across, turns one against the other
 */
export const ROSE = alone("rose", {
  ...NOTHING,
  components: {
    halo: glow(0, 80, 0.2, 0.62, 0.18, 350),
    voice: played(BEHAVIOURS.Sparkle!, "outer", { level: 0.55, note: 69, wave: 0, bright: 6000 }),
  },
  order: ["halo", "outer", "inner"],
  arrangements: {
    outer: rose(75, 5, 140, "325 + 55 * petal(position, 5)"),
    inner: rose(56, 8, 62, "190 + 60 * petal(position, 8)"),
  },
  racks: {
    turning: { behaviour: "spins", on: "outer (path)", in: { speed: 0.012 }, moves: [{ to: path("outer", "along"), scale: 1 }, { to: path("inner", "along"), scale: -1.4 }] },
    running: { behaviour: "drives", on: "outer (path)", in: { by: "note", tap: 0, push: 0.12, rise: 0.8, drag: 0.8 }, moves: [{ to: path("outer", "along"), scale: 1 }, { to: path("inner", "along"), scale: -1.4 }, { to: path("inner", "angle"), scale: 180 }] },
    opens: { ...HELD, on: "inner (path)", knobs: { build: 1.8, release: 1.2 }, moves: [{ to: path("inner", "scale"), scale: 1.1 }, { to: path("outer", "scale"), scale: -0.14 }, { to: "halo.strength", scale: 0.25 }] },
    lit: { ...TAPPED, on: "outer (path)", knobs: { rise: 0.07, fall: 0.7 }, moves: [{ to: "outer › bead (each).radius", scale: 2.6 }, { to: "outer › stem (each).alpha", scale: 0.4 }, { to: "inner › bead (each).radius", scale: 1.6 }, { to: "halo.strength", scale: 0.3 }] },
    breathing: { behaviour: "breathes", on: "outer (path)", knobs: { period: 7 }, moves: [{ to: path("outer", "scale"), scale: 0.06 }, { to: path("inner", "scale"), scale: 0.14 }] },
    twist: { behaviour: "eases", on: "outer (path)", in: { to: "dragAcross" }, knobs: { time: 0.2 }, moves: [{ to: path("outer", "angle"), scale: 72 }, { to: path("inner", "angle"), scale: -45 }] },
  },
});

// ---------------------------------------------------------------- shell

/** How many seeds, and the golden angle, in degrees: what each is turned from the last. */
const SEEDS = 96;
const GOLDEN = 180 * (3 - Math.sqrt(5));
/** `moves` of the shell outward by `scale` of all its seeds, turned back by as much as each is turned: they go straight out, and grow. */
const grows = (scale: number): Moves => [{ to: path("seeds", "along"), scale }, { to: path("seeds", "angle"), scale: -GOLDEN * SEEDS * scale }];

/**
 * Each seed is the golden angle on from the last and a share larger and
 * farther out, so it looks the same at every size, and can grow for ever: the
 * last fades as it leaves and begins again in the middle.
 *
 *   at rest  it grows, slowly
 *   a hold   it goes back the way it came, faster the longer
 *   a tap    light goes out through it from where it lands
 */
export const SHELL = alone("shell", {
  ...NOTHING,
  components: {
    halo: glow(0, 80, 0.25, 0.6, 0.16, 330),
    voice: played(BEHAVIOURS.Rewind!, "seeds", { level: 0.55, note: 55, wave: 1, bright: 3000 }),
  },
  order: ["halo", "seeds"],
  arrangements: {
    seeds: {
      count: SEEDS,
      functions: { out: { params: [], body: "3 * pow(1.044, index)" } },
      steps: [{ let: { out: "3 * pow(1.044, index)", turned: "rad(index * golden)" }, set: { x: "out * sin(turned)", y: "0 - out * cos(turned)" } }],
      each: {
        seed: {
          kind: "disc",
          properties: {
            angle: "index * golden",
            radius: "0.3 * out()", stretch: 0.82,
            "fill.h": "75 - 130 * position", "fill.l": "0.88 - 0.36 * position", "fill.c": 0.15,
            // In at the middle, and out at the edge.
            opacity: "clamp(position * 8, 0, 1) * clamp((1 - position) * 8, 0, 1)",
          },
        },
      },
      reach: { hit: { delay: { along: "touch", points: [{ at: 0, value: 0 }, { at: 1, value: 0.7 }] } } },
    },
  },
  racks: {
    growing: { behaviour: "spins", on: "seeds (path)", in: { speed: 0.03 }, moves: grows(1) },
    back: { behaviour: "drives", on: "seeds (path)", in: { by: "note", tap: 0, push: 0.3, rise: 1, drag: 0.9 }, moves: grows(-1) },
    turning: { behaviour: "spins", on: "seeds (path)", in: { speed: 0.01 }, moves: [{ to: path("seeds", "angle"), scale: 360 }] },
    lit: { ...TAPPED, on: "seeds (path)", knobs: { rise: 0.08, fall: 0.5 }, moves: [{ to: "seeds › seed (each).fill.l", scale: 0.25 }, { to: "seeds › seed (each).stretch", scale: 0.5 }] },
    breathing: { behaviour: "breathes", on: "seeds (path)", knobs: { period: 8 }, moves: [{ to: path("seeds", "scale"), scale: 0.08 }, { to: "halo.strength", scale: 0.2 }] },
  },
});

// ---------------------------------------------------------------- saw

/**
 * Its teeth touch at their roots and rise in six gangs; the gangs run round
 * the wheel against its turn, each tooth growing as they come to it.
 *
 *   a hold   pushes it, faster the longer; let go, it coasts
 *   a tap    a shove
 */
export const SAW = alone("saw", {
  ...NOTHING,
  components: {
    wheel: { kind: "pivot" },
    heat: glow(70, 40, 0.1, 0.7, 0.19, 40),
    plate: { ...disc(75, 0.34, 0.04, 40), parent: "wheel" },
    hub: { ...disc(16, 0.9, 0.09, 70), parent: "wheel" },
    voice: played({ slots: { rest: { how: "Roll", spot: "attack" }, hold: { how: "Roll", spot: "attack" } }, bends: {} }, undefined, { level: 0, note: 45, wave: 3, bright: 900, tempo: 0.5, length: 1.4 }),
  },
  order: ["heat", "teeth", "plate", "cuts", "hub"],
  arrangements: {
    teeth: {
      parent: "wheel",
      count: 30,
      functions: { ...GAP, ...TRIANGLE, high: { params: [], body: "26 + 50 * tri(position * 6)" } },
      steps: [{ use: "ring", knobs: { radius: 72, start: 0.75 } }],
      each: {
        tooth: {
          kind: "free",
          properties: {
            angle: "position * 360", radius: 50, corners: 3,
            x1: "side() - gap(72) / 2 / max(radius, 1)", y1: -0.5,
            // Its tip over its leading edge and past it, farther the higher it is.
            x2: "(gap(72) / 2 + high() * 0.25) / max(radius, 1)", y2: "1 - high() / max(radius, 1)",
            x3: "gap(72) / 2 / max(radius, 1) - side()", y3: -0.5,
            "fill.h": "20 + 55 * tri(position * 6)", "fill.l": "0.6 + 0.22 * tri(position * 6)", "fill.c": 0.17,
          },
        },
      },
    },
    cuts: {
      parent: "wheel",
      count: 6,
      steps: [{ use: "ring", knobs: { radius: 28, start: 0.75 } }],
      each: { cut: { kind: "line", properties: { angle: "position * 360 - 62", length: 38, width: 3, "fill.l": 0.72, "fill.c": 0.13, "fill.h": 45, alpha: 0.8 } } },
    },
  },
  racks: {
    push: { behaviour: "drives", on: "wheel", in: { by: "note", tap: "hit", push: 1, rise: 0.9, drag: 0.55 }, moves: [{ to: "wheel.angle", scale: 150 }, ...flows("teeth", -0.12)] },
    idles: { behaviour: "spins", on: "wheel", in: { speed: 0.03 }, moves: [{ to: "wheel.angle", scale: 360 }, ...flows("teeth", -1)] },
    speed: {
      behaviour: "follows",
      on: "wheel",
      in: { value: "push.speed" },
      moves: [
        { to: "heat.strength", scale: 0.3 }, { to: "heat.spread", scale: 28 }, { to: "hub.radius", scale: 5 },
        { to: "teeth › tooth (each).fill.l", scale: 0.08 }, { to: path("teeth", "scale"), scale: 0.06 },
        { to: "voice.level", scale: 0.35 }, { to: "voice.tempo", scale: 1.5 }, { to: "voice.note", scale: 9 }, { to: "voice.bright", scale: 1800 },
      ],
    },
  },
});
