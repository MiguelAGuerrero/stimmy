// A flick (step 473): a finger still going as it lifts, how fast and which way,
// and `flies off`, the motion that goes with it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step, type Patch } from "../src/core/index.ts";
import { FINGER_FAR, LIBRARY } from "../src/library/index.ts";
import { buildNodes, createScene, stepScene, type NodeDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { BINDINGS } from "../web/bindings.ts";
import { createSceneTouch } from "../web/scene-touch.ts";
import { createSurfaces } from "../web/surfaces.ts";
import { createDoubles, FLICK_FROM, FULL_FLICK, giveFlick, startDrag } from "../web/ui/gestures.ts";
import { createHand } from "../web/ui/hand.ts";
import { DEFAULT_INPUTS, isLanding, soundWords } from "../web/vocabulary.ts";

const DT = 1 / 120;
const near = (a: number, b: number, by = 0.02) => assert.ok(Math.abs(a - b) < by, `${a} is ${b}`);
/** A finger going at `pace` pixels a second for `lasts`, at rest for `rests`, then lifted. */
function lifted(pace: number, { up = 0, lasts = 0.2, rests = 0 } = {}) {
  const drag = startDrag({ x: 0, y: 0, across: 50, up: 50 }, 0, 0, 0, () => {});
  for (let t = DT; t <= lasts + 1e-9; t += DT) drag.move(pace * t, -up * t, t);
  return drag.end(lasts + rests);
}

test("a flick is a finger still going as it lifts, as strong as it was fast, and which way", () => {
  const right = lifted(1000)!;
  near(right.speed, 1000 / FULL_FLICK);
  assert.deepEqual([right.across, right.up], [1, 0]);
  const slant = lifted(600, { up: 800 })!;
  near(slant.across, 0.6);
  near(slant.up, 0.8);
  near(slant.speed, 1000 / FULL_FLICK);
  assert.equal(lifted(FULL_FLICK * 2)!.speed, 1);
});

test("no flick: slow, come to rest first, a tremble, or a touch taken away", () => {
  assert.equal(lifted(FLICK_FROM * 0.8), undefined);
  assert.equal(lifted(1000, { rests: 0.1 }), undefined);
  assert.equal(lifted(700, { lasts: DT }), undefined);
  const drag = startDrag({ x: 0, y: 0, across: 50, up: 50 }, 0, 0, 0, () => {});
  drag.move(60, 0, 0.03);
  assert.equal(drag.end(), undefined);
});

test("a flick is heard by what it is on, once, with its way; it is linked, its way is not, and no sound is marked with it", () => {
  const scene: SceneDefinition = {
    inputs: DEFAULT_INPUTS, routes: [], templates: {},
    entities: Object.fromEntries(["one", "two"].map((name, k) => [name, {
      position: { x: k * 300, y: 0 },
      racks: ["off"],
      definition: { properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, components: { disc: { kind: "disc", properties: { radius: { rest: 40 } } } }, racks: { off: { behaviour: "fliesOff", on: "disc", in: { flick: "flick", x: "flickAcross", y: "flickUp" }, moves: [{ to: "disc.x", from: "across", scale: FINGER_FAR }, { to: "disc.y", from: "up", scale: -FINGER_FAR }] } } },
    }])),
  };
  const world = createScene(scene, LIBRARY);
  const hand = createHand();
  const touch = createSceneTouch(world, LIBRARY, createSurfaces(world, LIBRARY), hand);
  giveFlick(hand, "one", BINDINGS.touch.flick, "finger", { across: -0.6, up: 0.8, speed: 0.5 }, { x: 0, y: 0 }, 5);
  const first = touch.signals(false, undefined, undefined, 10).filter(({ input, value }) => input.startsWith("flick") && value !== 0);
  assert.deepEqual(first.map(({ input, value, to }) => [input, value, to]), [["flick", 0.5, ["one"]], ["flickAcross", -0.3, ["one"]], ["flickUp", 0.4, ["one"]]]);
  stepScene(world, first, DT);
  let [x, y] = [0, 0];
  for (let i = 0; i < 480; i++) {
    stepScene(world, touch.signals(), DT);
    const values = world.entities.one!.state.values;
    [x, y] = [Math.min(x, values["disc.x"]!), Math.min(y, values["disc.y"]!)];
  }
  assert.ok(x < -40 && y < -55, `up and to the left: ${x}, ${y}`);
  near(world.entities.one!.state.values["disc.x"]!, 0, 0.5);
  assert.equal(world.entities.two!.state.values["disc.x"] ?? 0, 0);
  assert.ok(!isLanding("flick") && isLanding("flickAcross") && isLanding("flickUp"));
  assert.ok(!soundWords().some((word) => word.startsWith("flick")));
});

test("flies off: as far as the flick was fast, home again, or, at away 0, it stays", () => {
  const sent = (x: number, knobs: object = {}) => {
    const patch: Patch = { properties: {}, nodes: buildNodes({ it: { expression: "fliesOff", in: { flick: "flick", x: "x", y: "y" }, knobs: { bounce: 0, ...knobs } } as NodeDefinition }, LIBRARY), links: [] };
    const state = createState(patch);
    let most = 0;
    for (let i = 0; i < 600; i++) {
      step(patch, state, i === 10 ? { flick: Math.abs(x), x, y: 0 } : { flick: 0, x: 0, y: 0 }, DT);
      most = Math.max(most, Math.abs(state.nodes["it.across"]!.output));
    }
    return { most, ends: state.nodes["it.across"]!.output };
  };
  near(sent(1, { away: 1 }).most, 0.5);
  near(sent(0.5, { away: 1 }).most, 0.25);
  assert.equal(sent(1).ends, 0);
  near(sent(-0.5, { away: 0 }).ends, -0.25);
});

test("a double tap is a second one on the same thing, near and soon, the first let go of; a third begins again", () => {
  const twice = ([on, x, at]: [string, number, number], lifts: number | undefined = 0) => {
    const doubles = createDoubles();
    assert.ok(!doubles.landed("one", 0, 0, 0));
    if (lifts !== undefined) doubles.lifted(lifts, 0);
    return { was: doubles.landed(on, x, 0, at), doubles };
  };
  const { was, doubles } = twice(["one", 20, 0.2]);
  assert.ok(was);
  doubles.lifted(20, 0);
  assert.ok(!doubles.landed("one", 20, 0, 0.4), "three are a double and one");
  assert.ok(!twice(["two", 0, 0.2]).was, "another thing");
  assert.ok(!twice(["one", 0, 0.5]).was, "late");
  assert.ok(!twice(["one", 60, 0.2]).was, "far");
  assert.ok(!twice(["one", 0, 0.2], 90).was, "the first was dragged off");
  const both = createDoubles();
  both.landed("one", 0, 0, 0);
  assert.ok(!both.landed("one", 20, 0, 0.1), "two fingers at once");
  assert.ok(!soundWords().includes("doubleTap") && !isLanding("doubleTap"));
});
