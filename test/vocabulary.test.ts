import { test } from "node:test";
import assert from "node:assert/strict";
import { SCENE } from "../web/scene.ts";
import { DEFAULT_INPUTS, inputNames, rangeOf, useInputs, wordOf } from "../web/vocabulary.ts";
import { metronomePatch, holderPatch, OUT } from "../web/sources/index.ts";

test("every input of the scene's entities is a defined input, with its shape's range", () => {
  // A template's inputs are the settings its spawn route gives (the ring's
  // `from`): private to it, as the vocabulary allows.
  const definitions = Object.values(SCENE.entities).map((p) => p.definition);
  for (const definition of definitions) {
    for (const [input, range] of Object.entries(definition.exposes.inputs ?? {})) {
      const word = wordOf(input);
      assert.ok(word, `${input} is not defined`);
      assert.deepEqual(range, rangeOf(word.shape), input);
    }
  }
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
    assert.deepEqual(inputNames("moment"), ["hit", "thunder"]);
  } finally {
    useInputs(DEFAULT_INPUTS);
  }
});
