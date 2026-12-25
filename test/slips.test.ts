// The slips a scene as data can hold that making it does not refuse
// (web/scenes/slips.ts, docs/scene-check.md): each is said, and no built-in
// scene has any.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createScene, exposedInto, stepScene, type SceneDefinition } from "../src/scene/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { slipsIn } from "../web/scenes/slips.ts";

for (const [name, { scene }] of Object.entries(BUILT_IN)) test(`the ${name} scene has no slips`, () => assert.deepEqual(slipsIn(scene, LIBRARY), []));

/** Eclipse as anyone may write it, one thing changed. */
const changed = (change: (definition: any, placed: any) => void): SceneDefinition => {
  const scene = JSON.parse(JSON.stringify(BUILT_IN.eclipse!.scene));
  change(scene.entities.eclipse.definition, scene.entities.eclipse);
  return scene;
};
const SLIPS: Readonly<Record<string, [Parameters<typeof changed>[0], RegExp]>> = {
  "a blend that is not there": [(it) => (it.components.cyan.blend = "multply"), /cyan has the blend "multply"/],
  "a field misspelt on a component": [(it) => (it.components.cyan.blnd = "multiply"), /cyan has a field "blnd"/],
  "a field misspelt on a motion": [(it) => (it.racks.gather.move = []), /the motion gather has a field "move"/],
  "a field misspelt on a group": [(it) => (it.arrangements.flower.cuont = 9), /flower has a field "cuont"/],
  "a field misspelt on what a group holds": [(it) => (it.arrangements.flower.each.petal.propertys = {}), /flower › petal has a field "propertys"/],
  "an input nobody gives": [(it) => (it.racks.gather.in = { hold: "noet" }), /listens to "noet"/],
  "a layer that is not there": [(it) => (it.order[0] = "hallo"), /the order names hallo/],
  "a number written as text": [(it) => (it.components.sun.properties.radius = { rest: "80" }), /sun.radius is "80", not a number/],
  "a value past its range": [(it) => (it.arrangements.corona.path.opacity = 40), /opacity is 40, past its range/],
  "a motion never switched on": [(_, placed) => placed.racks.pop(), /the motion follows is written and never switched on/],
  "what cannot be made": [(it) => (it.components.sun.kind = "dsic"), /cannot be made: no component kind is called "dsic"/],
};
for (const [what, [change, says]] of Object.entries(SLIPS)) test(`${what} is said, once`, () => {
  const slips = slipsIn(changed(change), LIBRARY);
  assert.equal(slips.length, 1, slips.join("\n"));
  assert.match(slips[0]!, says);
});

test("a film goes round for as long as its scene runs", () => {
  const world = createScene(BUILT_IN.campfire!.scene, LIBRARY);
  const plays = () => Object.keys(world.entities).flatMap((name) => Object.entries(exposedInto(world, name, {})).filter(([key]) => key === "flames 1 body.plays").map(([, value]) => value as number))[0]!;
  const run = (seconds: number) => {
    for (let k = 0; k < seconds * 120; k++) stepScene(world, [], 1 / 120);
    return plays();
  };
  const [ten, eleven] = [run(10), run(1)];
  assert.ok(ten > 1 && eleven > ten, `${ten}, then ${eleven}`);
});
