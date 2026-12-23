// Mandala: three rings of petals round a glowing heart, each ring turning
// the other way from the one inside it, with spokes between, the whole
// breathing slowly. Each ring is a repeat: an arm turned by its share of a
// turn, nested in the ring's wheel, and a petal out along the arm. Turning a
// wheel turns its whole ring.
//
//   a tap     it blooms: the rings open out and the petals swell
//   a hold    it closes in on itself and warms; let go and it opens past rest
//   build-up  the rings turn faster
//
// Relationships tried: radial symmetry (a repeat, each copy a share of a
// turn round), counter-rotation (wheels turning at opposite rates from one
// clock), spinning in place (the middle ring's stars turn on their own as
// they go round), breathing of the whole (one value pushing every petal
// out), and layering (lines, polygons and glows, inner to outer).

import type { Link } from "../../src/core/index.ts";
import type { ComponentUse, EntityDefinition, NodeDefinition, RepeatDefinition, SceneDefinition } from "../../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { colour, HELD, TAPPED, turning } from "./build.ts";

/** A ring of `count` petals on `wheel`, `out` px from the middle: each an arm turned by its share, and a petal of `shape` along it. */
const ring = (count: number, wheel: string, out: number, petal: ComponentUse, size: number, links: readonly Link[] = [], nodes: Readonly<Record<string, NodeDefinition>> = {}): RepeatDefinition => ({
  count,
  components: {
    arm: { kind: "disc", parent: wheel, properties: { radius: { rest: 0 } } },
    petal: { ...petal, parent: "arm", properties: { ...petal.properties, x: { rest: 0, range: { min: -400, max: 400 } } } },
  },
  nodes: { at: { op: "multiply", a: "@share", b: 360 }, ...nodes },
  links: [
    { from: "at", to: "arm.angle", scale: 1 },
    { from: "open", to: "petal.x", scale: out },
    { from: "bloom.amount", to: "petal.radius", scale: size * 0.5 },
    { from: "close.amount", to: "petal.fill.h", scale: -70 },
    { from: "breath", to: "petal.fill.l", scale: 0.08 },
    ...links,
  ],
});

export const MANDALA_ENTITY = {
  // The spokes behind, and the heart's light over the petals.
  order: ["middleWheel", "innerWheel", "outerWheel", "heart"],
  components: {
    heart: { kind: "disc", properties: { radius: { rest: 20, range: { min: 4, max: 80 } }, ...colour("fill", 0.92, 0.09, 60) } },
    heartGlow: { kind: "glow", parent: "heart", anchor: "edge", properties: { strength: { rest: 0.5, maxRate: 4 }, spread: { rest: 50 }, ...colour("fill", 0.8, 0.14, 40) } },
    // The wheels: nothing to see, each turning its ring.
    innerWheel: { kind: "disc", properties: { radius: { rest: 0 } } },
    middleWheel: { kind: "disc", properties: { radius: { rest: 0 } } },
    outerWheel: { kind: "disc", properties: { radius: { rest: 0 } } },
  },
  repeats: {
    // Spokes on the middle wheel, faint, from just outside the heart.
    spokes: {
      count: 12,
      components: { spoke: { kind: "line", parent: "middleWheel", properties: { length: { rest: 0 }, width: { rest: 1.5 }, alpha: { rest: 0.35 }, x: { rest: 0, range: { min: -100, max: 100 } }, ...colour("fill", 0.8, 0.08, 200) } } },
      nodes: { at: { op: "multiply", a: "@share", b: 360 } },
      links: [
        { from: "at", to: "spoke.angle", scale: 1 },
        { from: "open", to: "spoke.length", scale: 110 },
        { from: "bloom.amount", to: "spoke.alpha", scale: 0.4 },
      ],
    },
    // Triangles pointing out (a corner points up at turn 0; a quarter turn points it along the arm).
    inner: ring(8, "innerWheel", 52, { kind: "polygon", properties: { radius: { rest: 11 }, sides: { rest: 3 }, angle: { rest: 90 }, ...colour("fill", 0.75, 0.15, 300) } }, 11),
    // Five-pointed stars, each spinning on its own as the ring turns.
    middle: ring(12, "middleWheel", 96, { kind: "polygon", properties: { radius: { rest: 12 }, sides: { rest: 5 }, star: { rest: 0.5 }, alpha: { rest: 0.9 }, ...colour("fill", 0.8, 0.12, 200) } }, 12, [{ from: "selfSpin", to: "petal.angle", scale: 1 }]),
    // Diamonds.
    outer: ring(16, "outerWheel", 142, { kind: "polygon", properties: { radius: { rest: 8 }, sides: { rest: 4 }, ...colour("fill", 0.78, 0.14, 160) } }, 8),
  },
  properties: {},
  nodes: {
    // A slow breath: 0 to 1 every 6 s.
    breath: { preset: "oscillator", low: 0, high: 1, period: 6 },
    // How open it is: 1, plus a breath of 0.06, plus 0.35 of the bloom, less 0.45 of the close.
    breathes: { op: "multiply", a: "breath", b: 0.06 },
    blooms: { op: "multiply", a: "bloom.amount", b: 0.35 },
    closes: { op: "multiply", a: "close.amount", b: -0.45 },
    open1: { op: "add", a: "breathes", b: "blooms" },
    open2: { op: "add", a: "open1", b: "closes" },
    open: { op: "add", a: "open2", b: 1 },
    // One clock: 0.04 turns a second, up to 0.2 with build-up. Each wheel turns at its own rate of it, in degrees.
    hurry: { op: "multiply", a: "mod", b: 0.16 },
    pace: { op: "add", a: "hurry", b: 0.04 },
    ...turning("clock", "pace"),
    innerTurn: { op: "multiply", a: "clock", b: 360 },
    middleTurn: { op: "multiply", a: "clock", b: -216 },
    outerTurn: { op: "multiply", a: "clock", b: 126 },
    selfSpin: { op: "multiply", a: "clock", b: 900 },
  },
  links: [
    { from: "innerTurn", to: "innerWheel.angle", scale: 1 },
    { from: "middleTurn", to: "middleWheel.angle", scale: 1 },
    { from: "outerTurn", to: "outerWheel.angle", scale: 1 },
  ],
  racks: {
    bloom: { ...TAPPED, on: "heart", moves: [{ to: "heart.radius", scale: 10 }, { to: "heartGlow.strength", scale: 0.4 }] },
    close: { ...HELD, on: "heart", moves: [{ to: "heart.fill.h", scale: -40 }] },
  },
  exposes: { properties: [], events: {} },
} as const satisfies EntityDefinition;

export const MANDALA = {
  inputs: DEFAULT_INPUTS,
  entities: { mandala: { definition: MANDALA_ENTITY, racks: ["bloom", "close"], position: { x: 0, y: 0 } } },
} as const satisfies SceneDefinition;
