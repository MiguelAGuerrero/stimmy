// The "Played" section's edits: who, order and what a group's copies do (web/ui/reach.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, exposedInto, stepScene, type ArrangementRoot, type EntityDefinition } from "../src/scene/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { DOES, movesOf, playing, PLAYED_MOTIONS, toggled as toggledOf, withPlayed as withPlayedOf, withReach, type Heard, type Played } from "../web/ui/reach.ts";

/** As the page keeps an edit: the group made again. */
const kept = (played: Played): Played => ({ ...played, definition: expandRepeats(played.definition, LIBRARY) });
const toggled = (...args: Parameters<typeof toggledOf>) => kept(toggledOf(...args));
const withPlayed = (...args: Parameters<typeof withPlayedOf>) => kept(withPlayedOf(...args)!);

const TAP: Heard = { input: "hit", label: "tap", shape: "moment" };
const HOLD: Heard = { input: "note", label: "hold", shape: "span" };

const group = (each: object, steps: object[] = [{ use: "ring", knobs: { radius: 100 } }]): EntityDefinition =>
  expandRepeats({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { g: { count: 6, steps, each } as ArrangementRoot } }, LIBRARY);

/** Every value the entity shows, at each of 60 steps after `heard` begins. */
function run(definition: EntityDefinition, racks: readonly string[], heard: Heard, place = { x: 0, y: 0 }) {
  const scene = createScene({ inputs: DEFAULT_INPUTS, entities: { e: { definition, racks: [...racks], position: { x: 0, y: 0 } } } }, LIBRARY);
  return Array.from({ length: 60 }, (_, k) => {
    stepScene(scene, heard.shape === "span" || k < 4 ? [{ input: heard.input, value: 1, to: ["e"], place }] : [], 0.01);
    return { ...exposedInto(scene, "e", {}) };
  });
}

test("each thing the copies can do moves them, by a tap and by a hold, and is taken off again whole", () => {
  for (const heard of [TAP, HOLD]) {
    // Push is a row's and a column's (test/slots.test.ts): here there is no length to share.
    for (const does of DOES.filter((one) => one !== "push")) {
      const start = group({ d: { use: "circle" } });
      const on = toggled(start, [], "g", heard, does, LIBRARY);
      assert.deepEqual(playing(on.definition, on.racks, "g", heard.input, LIBRARY).map((one) => one.does), [does]);
      const frames = run(on.definition, on.racks, heard);
      const name = { height: "g 1 d.tall", width: "g 1 d.stretch", turn: "g 1 d.angle", opacity: "g 1 d.opacity", swell: "g 1 d.scale", flash: "g 1 d.fill.l", colour: "g 1 d.fill.h", jump: "g 1 d.y", leave: "g 1 d.x", push: "" }[does];
      const values = frames.map((frame) => frame[name]!);
      assert.ok(Math.max(...values) - Math.min(...values) > 0.05, `${heard.label} ${does}: ${name}`);
      const off = toggled(on.definition, on.racks, "g", heard, does, LIBRARY);
      assert.deepEqual(off.racks, []);
      assert.deepEqual(off.definition.racks, {});
    }
  }
});

test("two things at once, on copies answering in turn; one tap's expressions are not a hold's", () => {
  let now = toggled(group({ d: { use: "circle" } }), [], "g", TAP, "swell", LIBRARY);
  now = toggled(now.definition, now.racks, "g", TAP, "colour", LIBRARY);
  now = toggled(now.definition, now.racks, "g", HOLD, "swell", LIBRARY);
  assert.deepEqual(playing(now.definition, now.racks, "g", "hit", LIBRARY).map((one) => one.does), ["swell", "colour"]);
  const definition = expandRepeats(withReach(now.definition, "g", "hit", { order: { use: "in turn" }, over: 0.6 }), LIBRARY);
  const first = (name: string) => {
    const frames = run(definition, now.racks, TAP).map((frame) => frame[name]!);
    return frames.findIndex((v) => Math.abs(v - frames[0]!) > 1e-6);
  };
  assert.ok(first("g 6 d.scale") - first("g 1 d.scale") >= 45);
  assert.equal(first("g 4 d.scale"), first("g 4 d.fill.h"));
});

test("what a group's copies hold need not be a shape: a nested path swells and jumps as one", () => {
  const nested = group({ star: { count: 4, steps: [{ use: "ring", knobs: { radius: 20 } }], each: { d: { use: "circle" } } } });
  const on = toggled(nested, [], "g", TAP, "swell", LIBRARY);
  const definition = expandRepeats(withReach(on.definition, "g", "hit", { who: { use: "touched" } }), LIBRARY);
  const frames = run(definition, on.racks, TAP, { x: 100, y: 0 });
  const moved = Object.keys(frames[0]!).filter((name) => /\.(scale|x)$/.test(name) && frames.some((frame) => Math.abs(frame[name]! - frames[0]![name]!) > 1e-3) && !name.startsWith("~") && !name.includes("(each)") && !name.includes("(path)"));
  assert.ok(moved.length > 0 && moved.every((name) => name.startsWith("g 1 ")), moved.join());
  assert.deepEqual(movesOf(nested, "g", "flash", LIBRARY), []);
});

test("tap ripple and burst are who, order and an expression: put on once, whatever was there", () => {
  for (const motion of Object.keys(PLAYED_MOTIONS)) {
    const start = group({ d: { use: "circle" } });
    const once = withPlayed(start, [], "g", TAP, motion, LIBRARY);
    const twice = withPlayed(once.definition, once.racks, "g", TAP, motion, LIBRARY);
    assert.deepEqual(twice.racks, once.racks);
    assert.deepEqual(twice.definition.arrangements, once.definition.arrangements);
    assert.deepEqual(once.definition.arrangements!.g!.reach!.hit, PLAYED_MOTIONS[motion]!.reach);
  }
});

test("a reach taken away leaves the group as it was", () => {
  const start = group({ d: { use: "circle" } });
  const with_ = withReach(start, "g", "hit", { who: { use: "next" } });
  assert.deepEqual(withReach(with_, "g", "hit", undefined).arrangements, start.arrangements);
});

test("a tap's first expression answers as a wave: the copy touched, then a growing circle, wherever it is touched", () => {
  const start = group({ d: { use: "circle" } }, [{ use: "line", knobs: { length: 500 } }]);
  const on = toggled(start, [], "g", TAP, "swell", LIBRARY);
  const starts = (x: number) => {
    const frames = run(on.definition, on.racks, TAP, { x, y: 0 });
    return [1, 2, 3, 4, 5, 6].map((i) => frames.findIndex((frame) => frame[`g ${i} d.scale`]! > 1.001));
  };
  const end = starts(-250);
  assert.deepEqual([...end].filter((k) => k >= 0), [...end].filter((k) => k >= 0).sort((a, b) => a - b));
  assert.ok(end[0]! >= 0 && end[1]! > end[0]! && end[2]! > end[1]!);
  const middle = starts(0);
  assert.equal(middle[2], middle[3]);
  assert.ok(middle[1]! > middle[2]! && middle[0]! > middle[1]!);
  assert.equal(middle[0], middle[5]);
});
