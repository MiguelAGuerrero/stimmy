// Library entries: everything with a name that an arrangement uses
// (docs/components-plan.md, "The library"), written as data in formulas:
// steps that place, turn, vary and move copies, selectors of which copies a
// step acts on, a form's presets as shapes, and whole compositions. Only formulas and their expansion are code
// (src/scene/formula.ts, src/scene/arrange.ts); a new tool or composition is
// a new entry here, or one a person keeps.
//
// Inside an entry, a formula reads the entry's knobs, the copy's numbers
// (i, n, t, u, depth, hash, parent.*) and the values steps before it set (x, y,
// angle, scale, "fill.h" ...). Angles in formulas are radians (`rad`, `deg`
// convert); a component's `angle` is degrees, clockwise.

import type { KnobSpec, LibraryEntry, Made, Step } from "../scene/index.ts";
import { cornersTo } from "./corners.ts";
import { FORMS } from "./forms.ts";
import { FILMS, IMAGES, SURFACES } from "./images.ts";

/** Each copy in the middle of the room the layout gives it. */
const ROOM: Step = { set: { x: "cell.x", y: "cell.y", "slot.w": "cell.w", "slot.h": "cell.h" } };

/** The most points a free curve has. */
export const CURVE_POINTS = 8;
/** Where a new one's points are: the rest wait in the middle until there are as many. */
const CURVE_FROM = [[-110, 45], [-40, -55], [40, 55], [110, -45]] as const;

/**
 * A smooth line through points of its own (`x1`, `y1` ...), one after another, and back to the first where its ends
 * meet. `want` is how far along it a copy is, by the straight lines between the points, so copies are about as far
 * apart whatever the points are; between two of them it is a Hermite curve whose slope at each leans to the ones either side.
 */
function throughPoints(): LibraryEntry {
  const all = Array.from({ length: CURVE_POINTS }, (_, k) => k + 1);
  const at = (index: string, of: (m: number) => string) => `pick(${index}, ${all.map(of).join(", ")})`;
  const far = (a: string, b: string) => `sqrt((x${b} - x${a}) ^ 2 + (y${b} - y${a}) ^ 2)`;
  const spots = { a: "k - 1 + (k == 1) * mix(1, points, meets)", b: "k", c: "k % points + 1", d: "mix(min(k + 2, points), (k + 1) % points + 1, meets)" };
  const sides = Object.keys(spots);
  const curved = (axis: "x" | "y") => `${axis}b + (${axis}c - ${axis}b) * f + bend * (${axis}from * (f ^ 3 - 2 * f ^ 2 + f) + ${axis}to * (f ^ 3 - f ^ 2) + (${axis}c - ${axis}b) * (3 * f ^ 2 - 2 * f ^ 3 - f))`;
  // How far along the piece it is at `f`, by how fast it goes at its ends and its middle, brought to `share` of it: so copies do not crowd where it bends.
  const nearer = (f: string) => `clamp(${f} - (${f} * (v0 + ${f} * (v1 + ${f} * v2)) - share * (v0 + v1 + v2)) / max(v0 + ${f} * (2 * v1 + ${f} * 3 * v2), 0.1), 0, 1)`;
  const point = (n: number, axis: "x" | "y", rest: number): [string, KnobSpec] => [`${axis}${n}`, { default: rest, min: -400, max: 400, point: n, label: `point ${n} ${axis === "x" ? "across" : "down"}` }];
  return {
    group: "place",
    line: 12,
    about: "along a curve of one's own, through points put anywhere",
    knobs: {
      bend: { default: 1, min: 0, max: 1, about: "how round it goes through its points: 0 straight from one to the next" },
      meets: { default: 0, min: 0, max: 1, whole: true, label: "ends meet", about: "whether it goes on from its last point to its first" },
      points: { default: CURVE_FROM.length, min: 2, max: CURVE_POINTS, whole: true },
      ...Object.fromEntries(all.flatMap((n) => [point(n, "x", CURVE_FROM[n - 1]?.[0] ?? 0), point(n, "y", CURVE_FROM[n - 1]?.[1] ?? 0)])),
    },
    makes: {
      let: {
        // How far it is from each point to the next, and to each from the start.
        ...Object.fromEntries(all.map((m) => [`d${m}`, `${m < CURVE_POINTS ? `(${m} < points) * ${far(String(m), String(m + 1))} + ` : ""}(${m} == points) * meets * ${far(String(m), "1")}`])),
        ...Object.fromEntries(all.map((m) => [`c${m}`, m === 1 ? "d1" : `c${m - 1} + d${m}`])),
        want: `mix(u, fract(t), meets) * c${CURVE_POINTS}`,
        // The point it has last gone through.
        k: `1 + ${all.slice(0, -1).map((m) => `(want >= c${m} and ${m} < points - 1 + meets)`).join(" + ")}`,
        far: at("k", (m) => `d${m}`),
        share: `(want - (${at("k", (m) => `c${m}`)}) + far) / max(far, 0.001)`,
        ...Object.fromEntries(sides.map((side) => [`i${side}`, spots[side as keyof typeof spots]])),
        ...Object.fromEntries(sides.flatMap((side) => (["x", "y"] as const).map((axis) => [`${axis}${side}`, at(`i${side}`, (m) => `${axis}${m}`)]))),
        ab: far("a", "b"),
        cd: far("c", "d"),
        // Its slope as it leaves the one point and comes to the next, leaning to the ones either side.
        ...Object.fromEntries((["x", "y"] as const).flatMap((axis) => [[`${axis}from`, `(${axis}c - ${axis}a) * far / max(ab + far, 0.001)`], [`${axis}to`, `(${axis}d - ${axis}b) * far / max(far + cd, 0.001)`]])),
        s0: "mix(far, sqrt(xfrom ^ 2 + yfrom ^ 2), bend)",
        s1: "mix(far, sqrt(xto ^ 2 + yto ^ 2), bend)",
        sm: "mix(far, sqrt((1.5 * (xc - xb) - (xfrom + xto) / 4) ^ 2 + (1.5 * (yc - yb) - (yfrom + yto) / 4) ^ 2), bend)",
        v0: "s0",
        v1: "(4 * sm - 3 * s0 - s1) / 2",
        v2: "(2 * s0 - 4 * sm + 2 * s1) / 3",
        f1: nearer("share"),
        f2: nearer("f1"),
        f: nearer("f2"),
      },
      set: { x: curved("x"), y: curved("y") },
    },
  };
}

const PLACE: Readonly<Record<string, LibraryEntry>> = {
  curve: throughPoints(),
  ring: {
    group: "place",
    line: true,
    about: "copies evenly round a circle",
    knobs: { radius: { default: 80, min: 0, max: 800, about: "from the middle" }, start: { default: 0, min: 0, max: 1, wraps: true, about: "where the first sits, a share of a turn from the right" } },
    makes: { let: { a: "(t + start) * tau" }, set: { x: "radius * cos(a)", y: "radius * sin(a)" } },
  },
  // By how far round and out it goes, so it is as long however many sit on it (the owner, step 416).
  coil: {
    group: "place",
    line: true,
    label: "spiral",
    about: "one curve winding out from the middle",
    knobs: {
      radius: { default: 110, min: 0, max: 800, about: "how far out it ends" },
      turns: { default: 3, min: 0.25, max: 12, about: "how many times round it goes" },
      inner: { default: 8, min: 0, max: 400, about: "how far out it starts" },
    },
    makes: { let: { r: "sqrt(inner ^ 2 + (radius ^ 2 - inner ^ 2) * u)", a: "turns * tau * (r - inner) / (radius - inner + (radius == inner) * 0.001)" }, set: { x: "r * sin(a)", y: "-r * cos(a)" } },
  },
  spiral: {
    group: "place",
    line: true,
    former: true,
    about: "one curve winding out from the middle: each copy turned a little from the last and a little farther out",
    knobs: {
      turn: { default: 40, min: 1, max: 180, about: "the turn from one to the next, in degrees" },
      spread: { default: 7, min: 0, max: 60, about: "how much farther out each one sits" },
      start: { default: 20, min: 0, max: 400, about: "how far out the first sits" },
    },
    makes: { let: { a: "rad(i * turn)", r: "start + spread * i" }, set: { x: "r * cos(a)", y: "r * sin(a)" } },
  },
  seeds: {
    group: "place",
    about: "a sunflower's seeds: each copy turned the golden angle from the last, farther out as the square root of its index; they sit on arms that wind both ways, not on one curve, so no guide is drawn",
    guide: false,
    knobs: { spread: { default: 8, min: 1, max: 40, about: "how far apart they sit" }, angle: { default: 137.508, min: 0, max: 360, about: "the turn from one to the next, in degrees" } },
    makes: { let: { a: "rad(i * angle)", r: "spread * sqrt(i + 0.5)" }, set: { x: "r * cos(a)", y: "r * sin(a)" } },
  },
  grid: {
    group: "place",
    about: "rows and columns, centred",
    knobs: { columns: { default: 5, min: 1, max: 40, whole: true }, gap: { default: 40, min: 1, max: 400 } },
    makes: {
      let: { across: "min(columns, n)", column: "i % across", row: "floor(i / across)", rows: "ceil(n / across)" },
      set: { x: "(column - (across - 1) / 2) * gap", y: "(row - (rows - 1) / 2) * gap" },
    },
  },
  hex: {
    group: "place",
    about: "a honeycomb: one in the middle, then rings of 6, 12, 18 … round it",
    knobs: { gap: { default: 40, min: 1, max: 400 } },
    makes: {
      let: {
        ring: "ceil((sqrt(9 + 12 * i) - 3) / 6)",
        step: "max(ring, 1)",
        along: "i - 3 * ring * (ring - 1) - 1",
        side: "floor(along / step)",
        f: "(along - side * step) / step",
        a: "side * tau / 6",
      },
      set: { x: "ring * gap * (cos(a) * (1 - f) + cos(a + tau / 6) * f)", y: "ring * gap * (sin(a) * (1 - f) + sin(a + tau / 6) * f)" },
    },
  },
  line: {
    group: "place",
    line: true,
    about: "evenly along a line, across",
    knobs: { length: { default: 200, min: 0, max: 2000 } },
    makes: { set: { x: "(u - 0.5) * length" } },
  },
  row: {
    group: "place",
    container: "row",
    about: "side by side, sharing the width: evenly, or by how much each grows",
    knobs: { width: { default: 300, min: 10, max: 2000 }, height: { default: 200, min: 10, max: 2000 }, gap: { default: 12, min: 0, max: 200 }, padding: { default: 0, min: 0, max: 200 } },
    makes: ROOM,
  },
  column: {
    group: "place",
    container: "column",
    about: "one under another, sharing the height: evenly, or by how much each grows",
    knobs: { width: { default: 200, min: 10, max: 2000 }, height: { default: 240, min: 10, max: 2000 }, gap: { default: 12, min: 0, max: 200 }, padding: { default: 0, min: 0, max: 200 } },
    makes: ROOM,
  },
  cells: {
    group: "place",
    container: "cells",
    about: "a grid of rooms, all the same",
    knobs: { columns: { default: 3, min: 1, max: 40, whole: true }, width: { default: 240, min: 10, max: 2000 }, height: { default: 240, min: 10, max: 2000 }, gap: { default: 12, min: 0, max: 200 }, padding: { default: 0, min: 0, max: 200 } },
    makes: ROOM,
  },
  stack: {
    group: "place",
    container: "stack",
    guide: false,
    about: "one on another, each the whole room",
    knobs: { width: { default: 240, min: 10, max: 2000 }, height: { default: 240, min: 10, max: 2000 }, padding: { default: 0, min: 0, max: 200 } },
    makes: ROOM,
  },
  wave: {
    group: "place",
    line: true,
    about: "along a line that waves",
    knobs: { length: { default: 300, min: 0, max: 2000 }, height: { default: 40, min: 0, max: 400 }, cycles: { default: 1, min: 0, max: 8 } },
    makes: { set: { x: "(u - 0.5) * length", y: "height * sin(u * cycles * tau)" } },
  },
  scatter: {
    group: "place",
    about: "scattered evenly over a circle; the same seed always scatters them the same way",
    knobs: { radius: { default: 150, min: 0, max: 800 }, seed: { default: 0, min: 0, max: 1000, whole: true } },
    makes: { let: { a: "hash(i * 2 + seed * 7919) * tau", r: "radius * sqrt(hash(i * 2 + 1 + seed * 7919))" }, set: { x: "r * cos(a)", y: "r * sin(a)" } },
  },
  "rose curve": {
    group: "place",
    line: true,
    about: "along a rose curve: petals of a flower drawn in one line",
    knobs: { radius: { default: 140, min: 0, max: 800 }, petals: { default: 3.5, min: 0.5, max: 12 }, wraps: { default: 2, min: 1, max: 12, whole: true } },
    makes: { let: { a: "t * tau * wraps", r: "radius * cos(a * petals)" }, set: { x: "r * cos(a)", y: "r * sin(a)" } },
  },
  // An emitter's own (docs/particles-plan.md): where each is by how long ago it was thrown. What a knob was as it was thrown it
  // keeps, so a link on one turns or hurries what is thrown from then on, not what is already in the air.
  flies: {
    group: "place",
    needs: "emits",
    about: "each thrown from the middle, straight on, or falling as it goes",
    knobs: {
      speed: { default: 120, min: 0, max: 1000, about: "pixels a second" },
      aim: { default: 0, min: -360, max: 360, wraps: true, about: "which way, in degrees from straight up" },
      spread: { default: 360, min: 0, max: 360, about: "how far apart they may go, in degrees" },
      uneven: { default: 0.4, min: 0, max: 1, about: "how much slower the slowest is" },
      fall: { default: 0, min: -1000, max: 1000, about: "pixels a second faster down, each second" },
    },
    makes: {
      let: { way: "rad(thrown(aim) + (hash(throw * 7 + 1) - 0.5) * spread)", v: "thrown(speed) * (1 - uneven * hash(throw * 7 + 2))" },
      set: { x: "v * age * sin(way)", y: "age * (fall * age / 2 - v * cos(way))", angle: "deg(atan2(fall * age - v * cos(way), v * sin(way))) + 90" },
    },
  },
  winds: {
    group: "place",
    needs: "emits",
    about: "each thrown a little round from the last, and that little more each time: arms, then scatter, then arms",
    knobs: {
      speed: { default: 100, min: 0, max: 1000, about: "pixels a second" },
      turn: { default: 0, min: -180, max: 180, about: "degrees from one to the next, at first" },
      grows: { default: 0.3, min: -5, max: 5, about: "how many degrees more, each time" },
    },
    makes: {
      let: { way: "rad((throw * turn + grows * throw * (throw + 1) / 2) % 360)", out: "thrown(speed) * age" },
      set: { x: "out * sin(way)", y: "-out * cos(way)", angle: "deg(way)" },
    },
  },
  falls: {
    group: "place",
    needs: "emits",
    about: "each let go somewhere along a line, and down from there",
    knobs: {
      speed: { default: 160, min: -1000, max: 1000, about: "pixels a second down" },
      width: { default: 360, min: 0, max: 2000, about: "how wide the line is" },
      height: { default: 320, min: -2000, max: 2000, about: "how far above the middle it is" },
      sway: { default: 0, min: 0, max: 200, about: "how far each goes from side to side" },
      uneven: { default: 0.4, min: 0, max: 1, about: "how much slower the slowest is" },
    },
    makes: { set: { x: "(hash(throw * 7 + 1) - 0.5) * width + sway * sin(tau * (age / 3 + hash(throw * 7 + 3)))", y: "speed * (1 - uneven * hash(throw * 7 + 2)) * age - height" } },
  },
  jitter: {
    group: "place",
    about: "each copy moved a little, a scattered way",
    knobs: { amount: { default: 10, min: 0, max: 200 }, seed: { default: 0, min: 0, max: 1000, whole: true } },
    makes: { set: { x: "x + (hash(i * 3 + seed * 7919) - 0.5) * amount", y: "y + (hash(i * 3 + 1 + seed * 7919) - 0.5) * amount" } },
  },
};

const TURN: Readonly<Record<string, LibraryEntry>> = {
  "face out": {
    group: "turn",
    about: "each copy turned to face away from the middle",
    knobs: { offset: { default: 90, min: -180, max: 180, about: "added, in degrees: 90 points a form's or polygon's tip outward" } },
    makes: { set: { angle: "deg(atan2(y, x)) + offset" } },
  },
  // With the line it is on, as a train on its track (step 416).
  "face along": {
    group: "turn",
    needs: "line",
    about: "each copy turned the way the path goes there",
    knobs: { offset: { default: 0, min: -180, max: 180, about: "added, in degrees" } },
    makes: { set: { angle: "deg(atan2(way.y, way.x)) + offset" } },
  },
  spin: {
    group: "turn",
    about: "each copy turned a little more than the last",
    knobs: { by: { default: 10, min: -180, max: 180, about: "degrees from one to the next" } },
    makes: { set: { angle: "angle + i * by" } },
  },
};

const VARY: Readonly<Record<string, LibraryEntry>> = {
  oval: {
    group: "vary",
    needs: "rooms",
    about: "a layout's rooms cut down to an oval: the tallest or widest in the middle",
    makes: { set: { "slot.h": "slot.h * sqrt(max(1 - (2 * cell.x / box.w) ^ 2, 0))", "slot.w": "slot.w * sqrt(max(1 - (2 * cell.y / box.h) ^ 2, 0))" } },
  },
  // How large what is in a layout's rooms comes out (step 282): a share of its own room, or one size for all, whatever their rooms.
  size: {
    group: "vary",
    needs: "rooms",
    about: "how much of its room each takes",
    knobs: { share: { default: 0.7, min: 0.05, max: 1 } },
    makes: { set: { "slot.w": "slot.w * share", "slot.h": "slot.h * share" } },
  },
  "same size": {
    group: "vary",
    needs: "rooms",
    about: "all one size, whatever their rooms",
    knobs: { size: { default: 60, min: 1, max: 1000 } },
    makes: { set: { "slot.w": "size", "slot.h": "size" } },
  },
  "comes and goes": {
    group: "vary",
    needs: "emits",
    about: "each small as it is thrown, whole, and small again as its life ends",
    knobs: { in: { default: 0.1, min: 0, max: 1, about: "how much of its life it takes to come" }, out: { default: 0.4, min: 0, max: 1, about: "and to go" } },
    makes: { set: { scale: "scale * min(1, t / max(in, 0.001)) * min(1, (1 - t) / max(out, 0.001))" } },
  },
  grow: {
    group: "vary",
    about: "sizes from small to large along the copies",
    knobs: { from: { default: 0.5, min: 0, max: 10 }, to: { default: 1.5, min: 0, max: 10 } },
    makes: { set: { scale: "scale * mix(from, to, u)" } },
  },
  swell: {
    group: "vary",
    about: "sizes in waves round the copies",
    knobs: { low: { default: 0.7, min: 0, max: 10 }, high: { default: 1, min: 0, max: 10 }, waves: { default: 2, min: 0, max: 24, whole: true } },
    makes: { set: { scale: "scale * mix(low, high, wave(t * waves))" } },
  },
  alternate: {
    group: "vary",
    about: "every other copy a different size",
    knobs: { other: { default: 0.6, min: 0, max: 10 } },
    makes: { set: { scale: "scale * mix(1, other, i % 2)" } },
  },
  hues: {
    group: "vary",
    about: "colours across the copies, from one hue to another",
    knobs: { from: { default: 200, min: 0, max: 720 }, to: { default: 320, min: 0, max: 720 }, chroma: { default: 0.13, min: 0, max: 0.37 } },
    makes: { set: { "fill.h": "mix(from, to, u)", "fill.c": "chroma" } },
  },
  // Handed down (docs/slots-plan.md, step 280): one value for all a path or a layout holds, however deeply, unless what is held has its own.
  colour: {
    group: "vary",
    about: "one colour for all it holds, but what has its own",
    knobs: { lightness: { default: 0.8, min: 0, max: 1 }, chroma: { default: 0.13, min: 0, max: 0.37 }, hue: { default: 200, min: 0, max: 360, wraps: true } },
    makes: { set: { "fill.l": "lightness", "fill.c": "chroma", "fill.h": "hue" } },
  },
  sheen: {
    group: "vary",
    about: "each copy lit by the way it lies, as hair or silk is",
    knobs: { from: { default: 0.3, min: 0, max: 1 }, to: { default: 0.9, min: 0, max: 1 }, light: { default: 60, min: 0, max: 360, wraps: true, about: "the turn that shines, in degrees" }, sharp: { default: 3, min: 0.5, max: 12, about: "how narrow the shine is" } },
    makes: { set: { "fill.l": "mix(from, to, (0.5 + 0.5 * cos(2 * rad(angle - light))) ^ sharp)" } },
  },
  outline: {
    group: "vary",
    about: "one stroke for all it holds, but what has its own",
    knobs: { width: { default: 3, min: 0, max: 40 }, lightness: { default: 0.97, min: 0, max: 1 }, chroma: { default: 0.02, min: 0, max: 0.37 }, hue: { default: 258, min: 0, max: 360, wraps: true } },
    makes: { set: { strokeWidth: "width", "stroke.l": "lightness", "stroke.c": "chroma", "stroke.h": "hue" } },
  },
  shadow: {
    group: "vary",
    about: "one shadow behind all it holds, but what has its own",
    knobs: { amount: { default: 0.6, min: 0, max: 1 }, across: { default: 0, min: -60, max: 60 }, down: { default: 8, min: -60, max: 60 } },
    makes: { set: { shadowAmount: "amount", shadowX: "across", shadowY: "down" } },
  },
  fade: {
    group: "vary",
    about: "from clear to faint along the copies",
    knobs: { from: { default: 1, min: 0, max: 1 }, to: { default: 0.3, min: 0, max: 1 } },
    makes: { set: { alpha: "mix(from, to, u)" } },
  },
};

/**
 * Motion (docs/stack-plan.md): steps that make a value move while the scene
 * runs. `ripple` is how far apart the copies are in a cycle, from one end to
 * the other: 0 moves them together, 1 sends a whole wave through them.
 */
const MOTION: Readonly<Record<string, LibraryEntry>> = {
  rotate: {
    group: "motion",
    about: "each copy turning on the spot, for ever",
    knobs: { speed: { default: 30, min: -720, max: 720, about: "degrees a second; less than 0 turns the other way" } },
    makes: { move: { angle: { by: "turn", amount: "speed" } } },
  },
  sway: {
    group: "motion",
    about: "each copy rocking to and fro",
    knobs: { degrees: { default: 15, min: 0, max: 180 }, period: { default: 3, min: 0.1, max: 60, about: "seconds a cycle" }, ripple: { default: 1, min: 0, max: 8 } },
    makes: { move: { angle: { amount: "degrees", period: "period", phase: "u * ripple" } } },
  },
  pulse: {
    group: "motion",
    about: "each copy swelling and shrinking",
    knobs: { amount: { default: 0.15, min: 0, max: 1, about: "how much bigger and smaller, as a share" }, period: { default: 2, min: 0.1, max: 60 }, ripple: { default: 0, min: 0, max: 8 } },
    makes: { move: { scale: { amount: "amount", period: "period", phase: "u * ripple" } } },
  },
  ripple: {
    group: "motion",
    about: "a swell travelling out from the middle, ring by ring",
    knobs: { amount: { default: 0.25, min: 0, max: 1 }, period: { default: 2, min: 0.1, max: 60 }, length: { default: 160, min: 10, max: 2000, about: "how far out one wave reaches" } },
    makes: { move: { scale: { amount: "amount", period: "period", phase: "-sqrt(x * x + y * y) / length" } } },
  },
  "tap ripple": {
    group: "motion",
    about: "a swell out from the middle at each tap",
    knobs: { amount: { default: 0.6, min: 0, max: 3, about: "how much bigger, as a share" }, seconds: { default: 0.6, min: 0.05, max: 10, about: "how long each copy swells" }, speed: { default: 250, min: 10, max: 3000, about: "how fast it travels, in pixels a second" } },
    makes: { move: { scale: { by: "once", on: "hit", way: "swell", amount: "amount", period: "seconds", phase: "sqrt(x * x + y * y) / speed" } } },
  },
  burst: {
    group: "motion",
    about: "copies thrown outward at each tap, fading",
    knobs: { distance: { default: 160, min: 0, max: 2000 }, seconds: { default: 0.9, min: 0.05, max: 10, about: "how long they fly" } },
    makes: {
      // Away from the middle, one that is there a scattered way; some farther than others.
      let: { off: "x * x + y * y > 0.01", a: "off * atan2(y, x) + (1 - off) * hash * tau", d: "distance * mix(0.6, 1, hash(i + 0.5))" },
      move: {
        x: { by: "once", on: "hit", way: "leave", amount: "d * cos(a)", period: "seconds" },
        y: { by: "once", on: "hit", way: "leave", amount: "d * sin(a)", period: "seconds" },
        alpha: { by: "once", on: "hit", way: "fade", amount: -1, period: "seconds" },
      },
    },
  },
  bob: {
    group: "motion",
    about: "each copy rising and falling",
    knobs: { height: { default: 10, min: 0, max: 200 }, period: { default: 2.5, min: 0.1, max: 60 }, ripple: { default: 1, min: 0, max: 8 } },
    makes: { move: { y: { amount: "height", period: "period", phase: "u * ripple" } } },
  },
  orbit: {
    group: "motion",
    about: "each copy circling round where it sits",
    knobs: { radius: { default: 8, min: 0, max: 200 }, period: { default: 4, min: 0.1, max: 60 }, ripple: { default: 1, min: 0, max: 8 } },
    makes: { move: { x: { amount: "radius", period: "period", phase: "u * ripple" }, y: { amount: "radius", period: "period", phase: "u * ripple + 0.25" } } },
  },
  twinkle: {
    group: "motion",
    about: "each copy fading and brightening at a time of its own",
    knobs: { amount: { default: 0.4, min: 0, max: 1 }, period: { default: 1.6, min: 0.1, max: 60 } },
    makes: { move: { alpha: { amount: "amount", period: "period", phase: "hash" } } },
  },
  "colour cycle": {
    group: "motion",
    about: "each copy's colour turning round the wheel of hues",
    knobs: { speed: { default: 40, min: -360, max: 360, about: "degrees of hue a second" } },
    makes: { move: { "fill.h": { by: "turn", amount: "speed" } } },
  },
  // What a texture is made of (step 361): a field every copy reads where it is, so neighbours nearly agree.
  flow: {
    group: "motion",
    about: "each copy turned to lie along slow waves that bend one another, as hair or grass does",
    knobs: { degrees: { default: 60, min: 0, max: 360 }, size: { default: 90, min: 10, max: 1000, about: "how wide a wave is, in pixels" }, bend: { default: 1.5, min: 0, max: 6, about: "how far one wave bends the other" }, speed: { default: 0.4, min: -5, max: 5 } },
    makes: { set: { angle: "angle + degrees * sin(x / size + time * speed + 0.7 * y / size + bend * sin(1.2 * y / size - 0.6 * time * speed))" } },
  },
  billow: {
    group: "motion",
    about: "each copy carried by slow waves that bend one another, as cloth is",
    knobs: { amount: { default: 14, min: 0, max: 200, about: "how far, in pixels" }, size: { default: 60, min: 10, max: 1000, about: "how wide a wave is, in pixels" }, bend: { default: 1, min: 0, max: 6, about: "how far one wave bends the other" }, speed: { default: 0.5, min: -5, max: 5 } },
    makes: {
      let: { across: "x / size", down: "y / size", at: "time * speed" },
      set: { x: "x + amount * sin(down + at + bend * sin(0.8 * across - 0.6 * at))", y: "y + amount * sin(1.1 * across - 0.8 * at + bend * sin(0.9 * down + 0.5 * at))" },
    },
  },
  "tap push": {
    group: "motion",
    about: "copies pushed away from where a tap lands, and let back; less than 0 draws them in",
    knobs: { amount: { default: 40, min: -300, max: 300, about: "how far, in pixels" }, reach: { default: 90, min: 10, max: 1000 }, seconds: { default: 1.6, min: 0.1, max: 10, about: "how long they take to come back" } },
    makes: {
      let: { across: "x - tap.x", down: "y - tap.y", near: "1.65 * amount / reach * min(1, tap.ago / 0.12) * max(0, 1 - tap.ago / seconds) ^ 2 * e ^ (-(across * across + down * down) / (2 * reach * reach))" },
      set: { x: "x + near * across", y: "y + near * down" },
    },
  },
  "tap turn": {
    group: "motion",
    about: "a ring that goes out from where a tap lands, turning the copies it passes",
    knobs: { degrees: { default: 90, min: -360, max: 360 }, speed: { default: 230, min: 10, max: 3000, about: "how fast it goes, in pixels a second" }, width: { default: 45, min: 5, max: 500 }, seconds: { default: 2, min: 0.1, max: 10, about: "how long it lasts" } },
    makes: { let: { off: "(sqrt((x - tap.x) ^ 2 + (y - tap.y) ^ 2) - speed * tap.ago) / width" }, set: { angle: "angle + degrees * max(0, 1 - tap.ago / seconds) * e ^ (-off * off)" } },
  },
  "finger push": {
    group: "motion",
    about: "copies parted by a finger as it moves; less than 0 draws them to it",
    knobs: { amount: { default: 40, min: -300, max: 300, about: "how far, in pixels" }, reach: { default: 80, min: 10, max: 1000 } },
    makes: {
      let: { across: "x - finger.x", down: "y - finger.y", near: "1.65 * amount / reach * finger.on * e ^ (-(across * across + down * down) / (2 * reach * reach))" },
      set: { x: "x + near * across", y: "y + near * down" },
    },
  },
  slip: {
    group: "motion",
    about: "slabs of copies that slip sideways all at once, each at a time of its own",
    knobs: { amount: { default: 60, min: 0, max: 600, about: "how far, in pixels" }, height: { default: 60, min: 5, max: 1000, about: "how tall a slab is, in pixels" }, often: { default: 0.4, min: 0, max: 3, about: "slips a second" } },
    makes: { let: { slab: "floor(y / height)" }, set: { x: "x + amount * (hash(floor(time * often + hash(slab)) + slab * 13) - 0.5)" } },
  },
};

/**
 * Who answers an input a group hears, and in what order (src/scene/reach.ts):
 * formulas of a copy and of the touch. Any selector says who too.
 */
const REACH: Readonly<Record<string, LibraryEntry>> = {
  touched: { group: "who", about: "the copy touched", makes: { where: "i == nearest" } },
  near: { group: "who", about: "the copies near the touch", knobs: { reach: { default: 80, min: 5, max: 2000 } }, makes: { where: "(x - tx) ^ 2 + (y - ty) ^ 2 <= reach ^ 2" } },
  next: { group: "who", about: "one copy, the next each time", makes: { where: "i == tap % n" } },
  random: { group: "who", about: "a share of the copies, others each time", knobs: { share: { default: 0.3, min: 0, max: 1 } }, makes: { where: "hash(i * 5 + 1 + tap * 7919) < share" } },
  "touch wave": { group: "order", about: "a circle growing from the touch: the nearest first", makes: { order: "sqrt((x - tx) ^ 2 + (y - ty) ^ 2) / (2 * far)" } },
  "from middle": { group: "order", about: "outward from the middle", makes: { order: "sqrt(x * x + y * y) / far" } },
  inward: { group: "order", about: "from the edge to the middle", makes: { order: "1 - sqrt(x * x + y * y) / far" } },
  around: { group: "order", about: "clockwise from the top", makes: { order: "(x * x + y * y > 0.01) * ((atan2(x, -y) / tau) % 1)" } },
  "in turn": { group: "order", about: "one after another", makes: { order: "t" } },
  scattered: { group: "order", about: "in no order, the same each time", makes: { order: "hash(i * 3 + 1)" } },
};

/** Selectors: which copies a step acts on, as its `where` (docs/stack-plan.md). Indexes count from 1, as the copies' names do. */
const SELECT: Readonly<Record<string, LibraryEntry>> = {
  "every other": {
    group: "select",
    about: "one copy in every few: every 2nd, 3rd …",
    knobs: { every: { default: 2, min: 2, max: 24, whole: true }, start: { default: 1, min: 1, max: 24, whole: true, about: "which of each few, from 1" } },
    makes: { where: "i % every == (start - 1) % every" },
  },
  "first part": {
    group: "select",
    about: "the copies from the start, a share of them",
    knobs: { share: { default: 0.5, min: 0, max: 1 } },
    makes: { where: "n == 1 or i < n * share" },
  },
  "last part": {
    group: "select",
    about: "the copies to the end, a share of them",
    knobs: { share: { default: 0.5, min: 0, max: 1 } },
    makes: { where: "n == 1 or i >= n * (1 - share)" },
  },
  range: {
    group: "select",
    about: "copies by number, from one to another",
    knobs: { from: { default: 1, min: 1, max: 2000, whole: true }, to: { default: 6, min: 1, max: 2000, whole: true } },
    makes: { where: "i + 1 >= from and i + 1 <= to" },
  },
  "random part": {
    group: "select",
    about: "a scattered share of the copies, the same ones each time for a seed",
    knobs: { share: { default: 0.5, min: 0, max: 1 }, seed: { default: 0, min: 0, max: 1000, whole: true } },
    makes: { where: "hash(i * 5 + 3 + seed * 7919) < share" },
  },
  outside: {
    group: "select",
    about: "the copies farther from the middle than a distance, where they are placed so far",
    knobs: { radius: { default: 100, min: 0, max: 2000 } },
    makes: { where: "sqrt(x * x + y * y) > radius" },
  },
  inside: {
    group: "select",
    about: "the copies nearer the middle than a distance, where they are placed so far",
    knobs: { radius: { default: 100, min: 0, max: 2000 } },
    makes: { where: "sqrt(x * x + y * y) <= radius" },
  },
};

/** The straight-sided shapes: a line, and polygons whose every corner can be moved. "line" is a layout's name, so the shape's is longer. */
const STRAIGHT: Readonly<Record<string, LibraryEntry>> = {
  "straight line": {
    group: "shape",
    about: "a stroke from its place outward, along its turn",
    knobs: { size: { default: 24, min: 0, max: 500, label: "length" } },
    makes: { kind: "line", properties: { length: "size" } },
  },
  triangle: {
    group: "shape",
    about: "three corners, each its own to move",
    knobs: { size: { default: 12, min: 0, max: 500 } },
    makes: { kind: "free", properties: { radius: "size", corners: 3 } },
  },
  box: {
    group: "shape",
    about: "four corners: a square, a rectangle, or each corner moved to where it is wanted",
    fit: "fill",
    knobs: { size: { default: 12, min: 0, max: 500 } },
    makes: { kind: "free", properties: { radius: "size", corners: 4 } },
  },
  // A square and a rectangle were two until step 420: either could be made the other.
  square: {
    group: "shape",
    former: true,
    about: "four corners, each its own to move",
    knobs: { size: { default: 12, min: 0, max: 500 } },
    makes: { kind: "free", properties: { radius: "size", corners: 4 } },
  },
  rectangle: {
    group: "shape",
    former: true,
    about: "a square drawn wide, each corner its own to move",
    fit: "fill",
    knobs: { size: { default: 12, min: 0, max: 500 } },
    makes: { kind: "free", properties: { radius: "size", ...cornersTo([{ x: -0.85, y: 0.53 }, { x: -0.85, y: -0.53 }, { x: 0.85, y: -0.53 }, { x: 0.85, y: 0.53 }]) } },
  },
  polygon: {
    group: "shape",
    about: "three to eight corners, each its own to move",
    knobs: { size: { default: 12, min: 0, max: 500 } },
    makes: { kind: "free", properties: { radius: "size", corners: 6 } },
  },
  ribbon: {
    group: "shape",
    about: "a band that waves from side to side: its height is a formula along it",
    knobs: { size: { default: 12, min: 0, max: 500 } },
    makes: { kind: "ribbon", properties: { radius: "size", width: "size * 0.45", rise: "size * 0.35 * sin(2 * pi * along)" } },
  },
  strand: {
    group: "shape",
    about: "a hair, thick in the middle and drawn to a point at each end",
    knobs: { size: { default: 12, min: 0, max: 500 } },
    makes: { kind: "ribbon", properties: { radius: "size", width: "size * 0.45 * sin(pi * along)", rise: "size * 0.2 * sin(pi * along)" } },
  },
  "sharp star": {
    group: "shape",
    about: "a star with straight sides: how many points, and how far in they are drawn",
    knobs: { size: { default: 12, min: 0, max: 500 } },
    makes: { kind: "polygon", properties: { radius: "size", sides: 5, star: 0.53 } },
  },
};

/** A circle with no fill, its stroke all there is. "ring" is a path's name, so the shape's is longer. */
const RING: LibraryEntry = {
  group: "shape",
  about: "a circle with no fill: a line as thick as its stroke, seen through",
  knobs: { size: { default: 12, min: 0, max: 500 } },
  makes: { kind: "disc", properties: { radius: "size", fillAmount: 0, strokeWidth: "min(40, size * 0.25)", "stroke.l": 0.812, "stroke.c": 0.086, "stroke.h": 258.2 } },
};

/** A form's presets, each a shape with a size knob, and the ring beside the circle. */
const ROUNDED: Record<string, LibraryEntry> = Object.fromEntries(
  Object.entries(FORMS).flatMap(([name, form]) => [[
    name,
    {
      group: "shape",
      about: `a form: ${form.about}`,
      knobs: { size: { default: 12, min: 0, max: 500 } },
      makes: { kind: "form", properties: { radius: "size", points: form.points, pinch: form.pinch, round: form.round } },
    } satisfies LibraryEntry,
  ], ...(name === "circle" ? [["solid ring", RING] as [string, LibraryEntry]] : [])]),
);

/** What a composition holds until something else is put there, fitted where it was; `called`, its name for a person, where scenes already kept fill it by another. */
const slot = (name: string, otherwise: Made, called?: string): Made => ({ slot: name, ...(called === undefined ? {} : { called }), else: otherwise, fit: "fit" });

/** Templates: each a layout with slots, holding shapes of its own until they are filled. */
const COMPOSITIONS: Readonly<Record<string, LibraryEntry>> = {
  sunflower: {
    group: "composition",
    about: "seeds at the golden angle, growing outward",
    knobs: {
      seeds: { default: 300, min: 12, max: 1200, whole: true },
      spread: { default: 7.4, min: 2, max: 20 },
      grow: { default: 0.8, min: 0, max: 2 },
      hue: { default: 40, min: 0, max: 360 },
      hues: { default: 90, min: 0, max: 360 },
    },
    makes: {
      count: "seeds",
      steps: [{ use: "seeds", knobs: { spread: "spread" } }, { set: { scale: "0.5 + grow * u", "fill.h": "hue + hues * u", "fill.c": 0.14, "fill.l": 0.78 } }],
      each: { seed: slot("seed", { kind: "form", properties: { radius: 3.4, points: 0 } }) },
    },
  },
  sunburst: {
    group: "composition",
    about: "rays outward from a middle, longer and shorter by a sine going round",
    knobs: {
      rays: { default: 48, min: 5, max: 180, whole: true },
      radius: { default: 36, min: 0, max: 300, about: "from the middle to where the rays begin" },
      length: { default: 110, min: 1, max: 500 },
      waves: { default: 8, min: 0, max: 60, whole: true, about: "how many times the rays go long and short, once round" },
      dip: { default: 0.5, min: 0, max: 1, about: "how much shorter the shortest are" },
      thickness: { default: 3, min: 0.5, max: 60 },
      hue: { default: 60, min: 0, max: 360 },
    },
    makes: {
      count: "rays",
      steps: [
        { use: "ring", knobs: { radius: "radius", start: 0.75 } },
        // By how far round, not by its place: a ray may begin at the very middle.
        { set: { angle: "(t - 0.25) * 360", "fill.h": "hue", "fill.c": 0.13, "fill.l": 0.8, "slot.w": "length * (1 - dip * wave(t * waves))", "slot.h": "length * 0.2" } },
      ],
      each: { ray: slot("ray", { kind: "line", properties: { length: "length * (1 - dip * wave(t * waves))", width: "thickness" } }) },
    },
  },
  mandala: {
    group: "composition",
    about: "rings of petals and stars round a flower, spokes between",
    knobs: {
      petals: { default: 12, min: 3, max: 36, whole: true },
      radius: { default: 64, min: 20, max: 300 },
      hue: { default: 330, min: 0, max: 360 },
    },
    makes: {
      count: 1,
      steps: [{ set: { "fill.c": 0.13, "fill.l": 0.78 } }],
      each: {
        spokes: {
          count: "petals * 2",
          steps: [{ use: "ring", knobs: { radius: "radius * 0.45" } }, { use: "face out", knobs: { offset: 0 } }, { set: { "fill.h": "hue + 230" } }],
          each: { spoke: slot("spoke", { kind: "line", properties: { length: "radius * 1.7", width: 1.2, alpha: 0.5 } }) },
        },
        petals: {
          count: "petals",
          steps: [{ use: "ring", knobs: { radius: "radius" } }, { use: "face out" }, { use: "swell", knobs: { low: 0.75, high: 1, waves: 3 } }, { set: { "fill.h": "hue + 40 * wave(t * 3)", "slot.w": "radius * 0.72", "slot.h": "radius * 0.72" } }],
          each: { petal: slot("petal", { use: "petal", knobs: { size: "radius * 0.36" } }) },
        },
        stars: {
          count: "petals + 4",
          steps: [{ use: "ring", knobs: { radius: "radius * 2.15" } }, { use: "face out" }, { set: { "fill.h": "hue + 190", "slot.w": "radius * 0.36", "slot.h": "radius * 0.36" } }],
          each: { star: slot("star", { use: "star", knobs: { size: "radius * 0.11" } }) },
        },
        heart: { count: 1, steps: [{ set: { "fill.h": "hue + 60", "slot.w": "radius * 0.84", "slot.h": "radius * 0.84" } }], each: { "": slot("heart", { use: "flower", knobs: { size: "radius * 0.42" } }) } },
      },
    },
  },
  bloom: {
    group: "composition",
    about: "rings of rings of petals: one arrangement inside another, three deep",
    knobs: { each: { default: 6, min: 2, max: 12, whole: true }, radius: { default: 92, min: 10, max: 400 }, hue: { default: 300, min: 0, max: 360 } },
    makes: {
      count: "each",
      steps: [{ use: "ring", knobs: { radius: "radius" } }, { use: "face out", knobs: { offset: 0 } }, { set: { "fill.c": 0.14, "fill.l": 0.8 } }],
      each: {
        ring: {
          count: "each",
          steps: [{ use: "ring", knobs: { radius: "radius * 0.33" } }, { use: "face out", knobs: { offset: 0 } }, { set: { "fill.h": "hue + 90 * parent.t" } }],
          each: {
            dot: {
              count: "each",
              steps: [{ use: "ring", knobs: { radius: "radius * 0.1" } }, { use: "face out" }, { set: { "slot.w": "radius * 0.14", "slot.h": "radius * 0.14" } }],
              each: { petal: slot("petal", { use: "petal", knobs: { size: "radius * 0.07" } }) },
            },
          },
        },
      },
    },
  },
  tunnel: {
    group: "composition",
    about: "squircles inside each other, each turned a little more",
    knobs: { count: { default: 14, min: 2, max: 60, whole: true }, size: { default: 160, min: 10, max: 600 }, twist: { default: 6, min: -45, max: 45 }, hue: { default: 190, min: 0, max: 360 } },
    makes: {
      count: "count",
      steps: [
        { set: { scale: "mix(1, 0.1, u)" } },
        { use: "spin", knobs: { by: "twist" } },
        { set: { "fill.h": "hue + 60 * u", "fill.c": 0.12, "fill.l": "mix(0.35, 0.85, u)", "slot.w": "size * 2", "slot.h": "size * 2" } },
      ],
      each: { square: slot("shape", { use: "squircle", knobs: { size: "size" } }) },
    },
  },
  constellation: {
    group: "composition",
    about: "scattered stars of many sizes inside faint rings",
    knobs: { stars: { default: 70, min: 1, max: 600, whole: true }, radius: { default: 160, min: 10, max: 800 }, seed: { default: 3, min: 0, max: 1000, whole: true } },
    makes: {
      count: 1,
      each: {
        stars: {
          count: "stars",
          steps: [{ use: "scatter", knobs: { radius: "radius", seed: "seed" } }, { set: { "fill.h": "200 + 60 * hash(i + 17)", "fill.c": 0.1, "slot.w": "6 + 14 * hash(i * 5 + 1)", "slot.h": "6 + 14 * hash(i * 5 + 1)" } }],
          each: { star: slot("star", { kind: "glow", properties: { radius: "0.6 + 1.6 * hash(i * 5 + 1)", strength: "0.2 + 0.5 * hash(i * 5 + 3)", spread: "1 + 2.5 * hash(i * 7 + 2)" } }) },
        },
        rings: {
          count: 3,
          steps: [{ set: { scale: "mix(0.45, 1, u)", "slot.w": "radius * 2", "slot.h": "radius * 2" } }],
          each: { ring: slot("ring", { kind: "ring", properties: { radius: "radius", alpha: 0.25 } }) },
        },
      },
    },
  },
  rose: {
    group: "composition",
    about: "dots along a rose curve, their colour and size in waves",
    knobs: { dots: { default: 240, min: 12, max: 1200, whole: true }, radius: { default: 140, min: 10, max: 600 }, petals: { default: 3.5, min: 0.5, max: 12 }, hue: { default: 280, min: 0, max: 360 } },
    makes: {
      count: "dots",
      steps: [
        { use: "rose curve", knobs: { radius: "radius", petals: "petals" } },
        { use: "swell", knobs: { low: 0.5, high: 1.2, waves: 4 } },
        { set: { "fill.h": "hue + 120 * wave(t * 2)", "fill.c": 0.15, "fill.l": 0.8 } },
      ],
      each: { dot: slot("dot", { kind: "disc", properties: { radius: 2.6 } }) },
    },
  },
  tiles: {
    group: "composition",
    about: "a honeycomb of soft triangles, smaller and turned further out from the middle",
    knobs: { rings: { default: 4, min: 1, max: 12, whole: true }, gap: { default: 34, min: 5, max: 200 }, hue: { default: 160, min: 0, max: 360 } },
    makes: {
      count: "1 + 3 * rings * (rings + 1)",
      steps: [
        { use: "hex", knobs: { gap: "gap" } },
        { let: { out: "sqrt(x * x + y * y) / (gap * rings)" }, set: { angle: "out * 120", scale: "mix(1, 0.45, out)", "fill.h": "hue + 90 * out", "fill.c": 0.12, "fill.l": 0.75 } },
      ],
      each: { tile: slot("tile", { use: "blob", knobs: { size: "gap * 0.45" } }) },
    },
  },
};

/**
 * Layouts that move: each a pattern of motion with a slot (docs/patterns.md), so what fills it, a shape or another of
 * them, goes as it says. Each hands down `phase`, how far on a copy is (0 to 1): a component that has a value of that
 * name takes it, and so each copy of it may do the same thing at a time of its own.
 */
const PATTERNS: Readonly<Record<string, LibraryEntry>> = {
  orbits: {
    group: "composition",
    about: "round and round a middle, evenly apart",
    knobs: {
      many: { default: 6, min: 1, max: 48, whole: true },
      radius: { default: 100, min: 0, max: 600 },
      speed: { default: 0.05, min: -2, max: 2, about: "turns a second; below 0, the other way" },
      along: { default: 0, min: -1000, max: 1000, about: "how far on it has been moved, in turns" },
      size: { default: 44, min: 1, max: 600 },
      tilt: { default: 1, min: -1, max: 1, about: "how high the way round is beside its width: 0, seen from its edge" },
    },
    makes: {
      count: "many",
      steps: [{ set: { way: "(t + time * speed + along) * tau", x: "radius * cos(way)", y: "tilt * radius * sin(way)", angle: "deg(way) + 90", phase: "t", "slot.w": "size", "slot.h": "size" } }],
      each: { it: slot("it", { use: "petal", knobs: { size: "size / 2" } }, "orbiting") },
    },
  },
  droste: {
    group: "composition",
    about: "each inside a larger one, all of them growing, without end",
    knobs: {
      many: { default: 6, min: 2, max: 16, whole: true },
      size: { default: 900, min: 10, max: 4000, about: "how large the largest gets" },
      ratio: { default: 1.8, min: 1.05, max: 6, about: "how much larger each is than the one in it" },
      speed: { default: 0.06, min: -2, max: 2, about: "how fast it is gone into, in times through them all a second; below 0, out of" },
      along: { default: 0, min: -1000, max: 1000, about: "how far on it has been moved, in times through them all" },
      twist: { default: 0, min: -360, max: 360, about: "degrees each turns as it grows from the least to the largest" },
      fade: { default: 6, min: 1, max: 1000, about: "how sharply each comes and goes: the most, at once" },
    },
    makes: {
      count: "many",
      steps: [{ set: { d: "fract(t + time * speed + along)", scale: "ratio ^ ((d - 1) * many)", angle: "d * twist", opacity: "min(1, d * fade) * min(1, (1 - d) * fade)", phase: "t", "slot.w": "size", "slot.h": "size" } }],
      each: { it: slot("it", { use: "square", knobs: { size: "size / 2" } }, "nested") },
    },
  },
  scroll: {
    group: "composition",
    about: "a line of them going by, those that leave one end coming in at the other",
    knobs: {
      many: { default: 7, min: 2, max: 60, whole: true },
      gap: { default: 70, min: 2, max: 600 },
      speed: { default: 0.4, min: -10, max: 10, about: "how many go by a second; below 0, the other way" },
      along: { default: 0, min: -1000, max: 1000, about: "how far on it has been moved, in how many have gone by" },
      size: { default: 48, min: 1, max: 1000 },
      heading: { default: 0, min: -360, max: 360, about: "which way it goes, in degrees clockwise from the right" },
    },
    makes: {
      count: "many",
      steps: [{ set: {
        at: "(many * fract((i + 0.5 + time * speed + along) / many) - many / 2) * gap",
        x: "at * cos(rad(heading))", y: "at * sin(rad(heading))", angle: "heading", phase: "t",
        // The two at the ends come and go, so none is seen to jump.
        opacity: "min(1, (many / 2) - abs(at) / gap)",
        "slot.w": "size", "slot.h": "size",
      } }],
      each: { it: slot("it", { use: "circle", knobs: { size: "size / 2" } }, "passing") },
    },
  },
  cascade: {
    group: "composition",
    about: "a grid in which each does what the first does, later the further from it",
    knobs: {
      columns: { default: 7, min: 1, max: 24, whole: true },
      rows: { default: 7, min: 1, max: 24, whole: true },
      gap: { default: 42, min: 4, max: 300 },
      speed: { default: 0.3, min: -4, max: 4, about: "waves a second" },
      late: { default: 0.09, min: 0, max: 1, about: "how much later each is than the one before it" },
      least: { default: 0.35, min: 0, max: 1, about: "how small each gets" },
    },
    makes: {
      count: "columns * rows",
      steps: [{ set: {
        column: "i % columns", row: "floor(i / columns)",
        x: "(column - (columns - 1) / 2) * gap", y: "(row - (rows - 1) / 2) * gap",
        phase: "(column + row) * late", scale: "mix(least, 1, wave(time * speed - phase))",
        "slot.w": "gap * 0.9", "slot.h": "gap * 0.9",
      } }],
      each: { it: slot("it", { use: "square", knobs: { size: "gap * 0.45" } }, "cell") },
    },
  },
  mirror: {
    group: "composition",
    about: "what is in it seen in a ring of mirrors",
    knobs: {
      folds: { default: 6, min: 1, max: 24, whole: true },
      size: { default: 260, min: 1, max: 2000 },
      sweep: { default: 8, min: -180, max: 180, about: "degrees a second the mirrors turn" },
      turned: { default: 0, min: -100000, max: 100000, about: "how far they have been turned, in degrees" },
    },
    makes: {
      count: 1,
      path: { blend: "normal" },
      steps: [{ set: { "slot.w": "size", "slot.h": "size" } }],
      each: { it: slot("it", { use: "orbits", knobs: { radius: "size * 0.3", size: "size * 0.3" } }, "mirrored"), mirrors: { kind: "kaleidoscope", properties: { folds: "folds", angle: "time * sweep + turned" } } },
    },
  },
  depth: {
    group: "composition",
    about: "three layers, far, middle and close: moved past, the close one goes by the fastest",
    knobs: {
      side: { default: 0, min: -1000, max: 1000, about: "how far to one side it is seen from" },
      up: { default: 0, min: -1000, max: 1000 },
      near: { default: 0, min: 0, max: 0.9, about: "how far in it has been gone" },
      lens: { default: 1, min: 0.1, max: 4, about: "how much it is magnified: less as it is gone into, and only what is far changes" },
      size: { default: 200, min: 1, max: 2000 },
    },
    makes: {
      count: 3,
      steps: [{ set: { off: "max(0.1, 3 - i - near)", scale: "lens / off", x: "0 - side / off", y: "0 - up / off", phase: "i / 3", "slot.w": "size", "slot.h": "size" } }],
      each: {
        far: { ...slot("far", { use: "circle", knobs: { size: "size / 2" } }), where: "i == 0" } as Made,
        middle: { ...slot("middle", { use: "squircle", knobs: { size: "size / 2" } }), where: "i == 1" } as Made,
        close: { ...slot("close", { use: "solid ring", knobs: { size: "size / 2" } }), where: "i == 2" } as Made,
      },
    },
  },
  strips: {
    group: "composition",
    about: "one thing cut into strips, each a little later than the one above it",
    knobs: {
      many: { default: 9, min: 2, max: 32, whole: true },
      tall: { default: 24, min: 2, max: 200 },
      wide: { default: 400, min: 10, max: 4000 },
      slide: { default: 30, min: 0, max: 600, about: "how far each slides" },
      speed: { default: 0.3, min: -4, max: 4 },
      late: { default: 0.06, min: 0, max: 1, about: "how much later each is than the one before it" },
    },
    makes: {
      count: "many",
      steps: [{ set: { phase: "i * late", down: "(i - (many - 1) / 2) * tall", slid: "slide * sin(tau * (time * speed - phase))" } }],
      each: {
        // Its corners drawn far out to the sides: wider than a stretch alone goes.
        cut: { kind: "free", mask: true, properties: { corners: 4, radius: "(tall + 0.6) / sqrt(2)", stretch: "wide / (tall + 0.6) / (1 + 2 * sqrt(2))", x1: -2, x2: -2, x3: 2, x4: 2, y: "down" } },
        what: {
          count: 1,
          path: { clip: "inside", blend: "normal" },
          steps: [{ set: { x: "slid", "slot.w": "many * tall", "slot.h": "many * tall" } }],
          each: { it: slot("it", { use: "circle", knobs: { size: "many * tall / 2" } }, "sliced") },
        },
      },
    },
  },
};

/** A surface repeats at three times its size, so a piece of it is all one. A film plays from the start, over and over, at the pace and the width it was made. */
const filmed = (name: (typeof IMAGES)[number]): Readonly<Record<string, string | number>> => {
  const film = FILMS[name];
  if (SURFACES[name] !== undefined) return { repeat: "size * 3" };
  return film === undefined ? {} : { plays: `(time / ${film.lasts}) % 1`, ...(film.wide === undefined ? {} : { stretch: film.wide }) };
};
/** Each image, as a shape to put wherever one goes; called by its own name where they are listed. */
const PICTURED: Readonly<Record<string, LibraryEntry>> = Object.fromEntries(IMAGES.map((name, picture) => [`${name} image`, {
  group: "shape",
  label: name,
  about: `a picture of ${name}, in two colours`,
  knobs: { size: { default: 12, min: 0, max: 500 } },
  makes: { kind: "image", properties: { radius: "size", picture, ...filmed(name) } },
}]));

/** Every entry, by name: one name, one entry, whatever it makes. */
export const ENTRIES: Readonly<Record<string, LibraryEntry>> = (() => {
  const all: Record<string, LibraryEntry> = {};
  for (const group of [PLACE, TURN, VARY, MOTION, REACH, SELECT, STRAIGHT, ROUNDED, PICTURED, COMPOSITIONS, PATTERNS]) {
    for (const [name, entry] of Object.entries(group)) {
      if (Object.hasOwn(all, name)) throw new Error(`two library entries are called "${name}"`);
      all[name] = entry;
    }
  }
  return all;
})();
