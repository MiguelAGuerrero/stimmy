// Signals plan, step 4: nothing in the app is written for the six default
// inputs. A seventh, added as data only, is bound, marked and heard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, gather, stepScene, type SceneDefinition } from "../src/scene/index.ts";
import { SCENE } from "./circle.ts";
import { DEFAULT_INPUTS, inputNames, isOfBeat, markWords, useInputs } from "../web/vocabulary.ts";
import { played, type Bindings } from "../web/bindings.ts";
import { recordedMarks } from "../web/sources/marks.ts";
import { followClip } from "../web/sources/clip.ts";

const O = { x: 0, y: 0 };
const ZERO_ONE = { min: 0, max: 1 };
/** The page's scene with one more input, "thunder", defined before the defaults, and an entity that listens to it. */
const WITH_THUNDER: SceneDefinition = {
  ...SCENE,
  inputs: { thunder: { shape: "moment", label: "thunder" }, ...DEFAULT_INPUTS },
  entities: {
    ...SCENE.entities,
    cloud: {
      definition: {
        properties: { flash: { rest: 0, range: ZERO_ONE } },
        nodes: {},
        links: [{ from: "thunder", to: "flash", scale: 1 }],
        exposes: { properties: ["flash"], events: {}, parameters: { thunder: ZERO_ONE } },
      },
      racks: [],
      position: O,
    },
  },
};

test("a seventh input, given as data, is bound, marked and heard by whoever listens", () => {
  const world = createScene(WITH_THUNDER, LIBRARY);
  useInputs(world.inputs);
  try {
    // Bound: a tap gives it; it is a pad, not a slider.
    const bindings: Bindings = { touch: { tap: "thunder", hold: "note" }, keys: { t: "thunder" } };
    assert.deepEqual(played(bindings), ["thunder", "note"]);

    // Marked: it is the scene's first moment, so a recording and the wand mark it.
    assert.deepEqual(inputNames("moment").filter((name) => !isOfBeat(name)), ["thunder", "hit", "flick", "doubleTap"]);
    const marks = recordedMarks([{ down: 0.5, up: 0.5, by: "moment" }], 2, markWords());
    assert.deepEqual(marks, [{ word: "thunder", at: 0.5, strength: 1 }]);

    // Heard: a sound playing those marks is broadcast, and reaches the cloud alone.
    const follow = followClip();
    const play = {};
    follow(marks, play, 0.4, 0);
    const values = follow(marks, play, 0.55, 0)!;
    assert.equal(values.thunder, 1);
    const signals = Object.entries(values).map(([input, value]) => ({ input, value }));
    const heard = gather(world, signals);
    assert.deepEqual(heard.cloud, { thunder: 1 });
    assert.equal(heard.circle!.thunder, undefined);
    stepScene(world, signals, 0.01);
    assert.equal(world.entities.cloud!.state.values.flash, 1);
  } finally {
    useInputs(DEFAULT_INPUTS);
  }
});
