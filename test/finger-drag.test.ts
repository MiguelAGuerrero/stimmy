// A finger's drag: the same event a sound's marks give, one act that loops and echoes carry whole (step 218).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createActs, type Act } from "../web/acts.ts";
import { BINDINGS } from "../web/bindings.ts";
import { caught, catchAct, pressesOf, startCatch } from "../web/sources/catch.ts";
import { createFx, due, hear } from "../web/sources/fx.ts";
import { advance, play } from "../web/sources/loop.ts";
import { FULL_SPEED } from "../web/sources/path.ts";
import { createScene, isSceneSettled, stepScene } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { DRAG_AFTER, startDrag } from "../web/ui/gestures.ts";
import { createHand, type Way } from "../web/ui/hand.ts";

const frame = { x: 100, y: 100, across: 50, up: 50 };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is ${b}`);

test("a finger drags once it has moved, from -1 to 1 across the shape, up positive, and never past its edges", () => {
  const given: Way[] = [];
  const drag = startDrag(frame, 100, 100, 0, (way) => given.push(way));
  drag.move(100 + DRAG_AFTER - 1, 100, 0.02);
  assert.equal(given.length, 0, "a tremble is no drag");
  drag.move(125, 75, 0.05);
  near(given.at(-1)!.across, 0.5);
  near(given.at(-1)!.up, 0.5);
  drag.move(0, 400, 0.1);
  assert.deepEqual([given.at(-1)!.across, given.at(-1)!.up, given.at(-1)!.speed], [-1, -1, 1]);
  drag.end();
});

test("a drag's speed is a share of full speed, and 0 once the finger rests", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const given: Way[] = [];
    const drag = startDrag(frame, 50, 100, 0, (way) => given.push(way));
    // Half of full speed: FULL_SPEED / 2 radii, 50 pixels each, a second.
    for (let i = 1; i <= 30; i++) drag.move(50 + (i / 60) * 50 * (FULL_SPEED / 2), 100, i / 60);
    near(given.at(-1)!.speed, 0.5);
    const { across } = given.at(-1)!;
    mock.timers.tick(200);
    assert.deepEqual(given.at(-1), { across, up: 0, speed: 0 });
    drag.end();
  } finally {
    mock.timers.reset();
  }
});

test("the hand keeps a drag's latest place, on either side", () => {
  const hand = createHand();
  hand.set("a", "drag", "pointer 1", true, 1, undefined, { across: 0.5, up: 0, speed: 0 });
  hand.set("a", "drag", "pointer 1", true, 1, undefined, { across: -0.8, up: 0, speed: 1 });
  assert.equal(hand.read("a", "drag")[0]!.way!.across, -0.8);
});

test("a loop plays a drag back whole, as one mark, and it is no press of its own", () => {
  const catching = startCatch(0);
  const acts = createActs(createHand(), () => {});
  let now = 0;
  acts.listen((act) => catchAct(catching, act, now));
  const { hold, drag } = BINDINGS.touch;
  acts.hand.set("a", hold, "pointer 1", true, 0.5);
  for (const across of [-1, 0, 1]) {
    now += 0.5;
    acts.hand.set("a", drag!, "pointer 1", true, 1, undefined, { across, up: 0.2, speed: 0.4 });
  }
  now = 1.8;
  for (const input of [hold, drag!]) acts.hand.set("a", input, "pointer 1", false);
  assert.deepEqual(pressesOf(catching.acts), [0]);
  const loop = caught(catching, 2, () => "a")!.get("a")!;
  const dragged = loop.acts.filter((act) => "entity" in act.target && act.target.input === drag);
  assert.equal(new Set(dragged.map((act) => act.mark)).size, 1);
  const played: Act[] = advance(play(loop, 1, loop.origin), 1.9);
  assert.deepEqual(played.filter((act) => act.way !== undefined && act.down).map((act) => act.way!.across), [-1, 0, 1]);
});

test("an echo of a drag goes where the drag went", () => {
  const fx = createFx();
  fx.echo = true;
  const way = { across: 0.6, up: -0.3, speed: 0.1 };
  hear(fx, { target: { entity: "a", input: "drag" }, down: true, value: 1, owner: "pointer 1", way }, 0);
  assert.deepEqual(due(fx, 1).find((act) => act.down)?.way, way);
});

test("a shape slides to where a drag is and back when it ends, then rests", () => {
  const scene = createScene({
    inputs: DEFAULT_INPUTS,
    entities: { a: { position: { x: 0, y: 0 }, racks: [], definition: { properties: { x: { rest: 0, range: { min: -1, max: 1 } } }, nodes: {}, links: [{ from: "dragAcross", to: "x", scale: 1 }], exposes: { properties: ["x"], events: {}, parameters: { dragAcross: { min: -1, max: 1 } } } } } },
  }, LIBRARY);
  const x = () => scene.entities.a!.state.values.x!;
  const run = (value: number, seconds: number) => {
    for (let i = 0; i < seconds * 100; i++) stepScene(scene, [{ input: "dragAcross", value }], 0.01);
  };
  run(0.9, 0.05);
  assert.ok(x() > 0.2 && x() < 0.4, `on its way: ${x()}`);
  run(0.9, 0.2);
  near(x(), 0.9);
  run(0, 0.05);
  assert.ok(x() > 0.5, `on its way back: ${x()}`);
  run(0, 0.3);
  near(x(), 0);
  assert.ok(isSceneSettled(scene));
});
