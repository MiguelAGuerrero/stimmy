// Work done a piece at a time (src/core/pieces.ts): a scene made while another is played.
import assert from "node:assert/strict";
import { createScene, creatingScene, stepScene, type Scene } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { rooted, SCENES } from "../web/scenes/index.ts";
import { JOURNEY } from "../web/session.ts";
import { part, sweep } from "./long.ts";

const valuesOf = (scene: Scene) => Object.fromEntries(Object.entries(scene.entities).map(([name, { state }]) => [name, { ...state.values }]));

sweep("a scene made in pieces, with another run between them, is the one made at once", () => {
  const other = createScene(rooted(SCENES.ripples!.scene), LIBRARY);
  for (const name of part(JOURNEY)) {
    const written = rooted(SCENES[name]!.scene);
    const work = creatingScene(written, LIBRARY);
    let pieces = 0;
    let made: Scene | undefined;
    while (made === undefined) {
      const { done, value } = work.next();
      if (done === true) made = value;
      else if (++pieces % 50 === 0) stepScene(other, [], 1 / 120);
    }
    assert.ok(pieces > 10, `${name} is made in ${pieces} pieces`);
    const whole = createScene(written, LIBRARY);
    for (let k = 0; k < 30; k++) for (const scene of [made, whole]) stepScene(scene, [], 1 / 120);
    assert.deepEqual(valuesOf(made), valuesOf(whole), name);
  }
});
