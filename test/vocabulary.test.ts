import { test } from "node:test";
import assert from "node:assert/strict";
import { SCENE } from "./circle.ts";
import { createScene } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { DEFAULT_INPUTS, inputNames, isOfBeat, rangeOf, useInputs, wordOf } from "../web/vocabulary.ts";
import { metronomePatch, holderPatch, OUT } from "../web/sources/index.ts";

test("every input the scene's entities hear is a defined input; their parameters are their own", () => {
  // An entity hears the scene's inputs its motions read; a template's
  // parameters (the ring's `from`) are what its spawn route gives.
  useInputs(SCENE.inputs);
  const world = createScene(SCENE, LIBRARY);
  for (const live of Object.values(world.entities)) {
    const parameters = live.entity.exposes.parameters ?? {};
    for (const input of live.hears.filter((name) => !Object.hasOwn(parameters, name))) assert.ok(wordOf(input), `${input} is not defined`);
    for (const [name, range] of Object.entries(parameters)) {
      const word = wordOf(name);
      if (word !== undefined) assert.deepEqual({ min: range.min, max: range.max }, rangeOf(word.shape), name);
    }
  }
  assert.deepEqual([...world.entities.circle!.hears].sort(), ["expression", "hit", "mod", "note"]);
});

test("the generators give one value, whichever input they are set to drive", () => {
  assert.deepEqual(Object.keys(metronomePatch.properties), [OUT]);
  assert.deepEqual(Object.keys(holderPatch.properties), [OUT]);
  assert.equal(DEFAULT_INPUTS.hit!.shape, "moment");
  assert.equal(DEFAULT_INPUTS.note!.shape, "span");
});

test("an input the scene does not define is private, and a direction ranges from -1 to 1", () => {
  assert.equal(wordOf("wobble"), undefined);
  assert.equal(wordOf("toString"), undefined);
  assert.deepEqual(rangeOf(DEFAULT_INPUTS.bend!.shape), { min: -1, max: 1 });
});

test("the inputs are read from the scene: a seventh, given as data, is a word like the rest", () => {
  try {
    useInputs({ ...DEFAULT_INPUTS, thunder: { shape: "moment" } });
    assert.deepEqual(wordOf("thunder"), { shape: "moment", label: "thunder", meaning: "" });
    assert.deepEqual(inputNames("moment").filter((name) => !isOfBeat(name)), ["hit", "flick", "doubleTap", "thunder"]);
  } finally {
    useInputs(DEFAULT_INPUTS);
  }
});
