// State machines written in an entity's nodes, as the States view reads them (web/ui/machines.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, type SceneDefinition } from "../src/scene/index.ts";
import { SCENES } from "../web/scenes/index.ts";
import { machineAt, machinesIn, turnedOnIn, waysOut } from "../web/ui/machines.ts";

const live = (scene: string, entity: string) => createScene(SCENES[scene]!.scene as SceneDefinition, LIBRARY).entities[entity]!.definition;
/** What each state of `node` turns on: motions by name, the entity's own links as what they move. */
const turned = (definition: ReturnType<typeof live>, node: string) => {
  const machine = machinesIn(definition).find((one) => one.node === node)!;
  return Object.fromEntries(Object.keys(machine.definition.states).map((phase) => [phase, turnedOnIn(definition, machine, phase, LIBRARY, (property) => property.replace(".", " ")).map(({ rack, title }) => rack ?? `link ${title}`)]));
};

test("Pebble's mood: each state turns on the motion that says how it looks, and says where it goes", () => {
  const pebble = live("pebble", "pebble");
  const looks = turned(pebble, "mood");
  for (const mood of ["asleep", "stirring", "drowsy", "startled", "wary", "soothed", "content", "dancing"]) assert.deepEqual(looks[mood], [mood]);
  const { machine } = machineAt(pebble, "mood=stirring")!;
  assert.deepEqual(waysOut(machine, "stirring"), [{ says: "landed", to: "awake" }, { says: "long", to: "asleep" }, { says: "after 1.8 s", to: "asleep" }]);
  for (const none of ["mood", "mood=angry", "breathing=asleep"]) assert.equal(machineAt(pebble, none), undefined);
});

test("Locket's rings read the machine's value: each is on from the state that opens it", () => {
  const { sealed, warm, tuned, open } = turned(live("locket", "locket"), "stage");
  const rings = (racks: string[] | undefined) => racks!.filter((rack) => rack.endsWith("opens"));
  assert.deepEqual([sealed, warm, tuned, open].map(rings), [[], ["first opens"], ["first opens", "second opens"], ["first opens", "second opens", "third opens"]]);
});

test("Seasons' three machines are apart, and copies of a block say what they do once", () => {
  const tree = live("seasons", "tree");
  assert.deepEqual(machinesIn(tree).map(({ node }) => node), ["season", "weather", "light"]);
  assert.deepEqual(turned(tree, "season"), { spring: [], summer: ["summer"], autumn: ["autumn", "link flake opacity"], winter: ["winter", "link flake opacity"] });
  assert.deepEqual(turned(tree, "weather").storm, ["blows", "leans", "link flake opacity"]);
  assert.deepEqual(turned(tree, "light"), { day: [], dusk: ["darkens"], night: ["darkens"], dawn: [] });
});
