import { test } from "node:test";
import assert from "node:assert/strict";
import { SCENE } from "../web/scene.ts";
import { VOCABULARY, rangeOf, wordOf } from "../web/vocabulary.ts";
import { metronomePatch, holderPatch } from "../web/sources/index.ts";

test("every input of the scene's entities is a word of the vocabulary, with its shape's range", () => {
  // A template's inputs are the settings its spawn route gives (the ring's
  // `from`): private to it, as the vocabulary allows.
  const definitions = Object.values(SCENE.entities).map((p) => p.definition);
  for (const definition of definitions) {
    for (const [input, range] of Object.entries(definition.exposes.inputs ?? {})) {
      const word = wordOf(input);
      assert.ok(word, `${input} is not a word`);
      assert.deepEqual(range, rangeOf(word.shape), input);
    }
  }
});

test("the generators drive words: the metronome hits, the holder holds a note", () => {
  assert.deepEqual(Object.keys(metronomePatch.properties), ["hit"]);
  assert.deepEqual(Object.keys(holderPatch.properties), ["note"]);
  assert.equal(VOCABULARY.hit.shape, "moment");
  assert.equal(VOCABULARY.note.shape, "span");
});

test("an input outside the vocabulary is private, and a direction ranges from -1 to 1", () => {
  assert.equal(wordOf("wobble"), undefined);
  assert.equal(wordOf("toString"), undefined);
  assert.deepEqual(rangeOf(VOCABULARY.bend.shape), { min: -1, max: 1 });
});
