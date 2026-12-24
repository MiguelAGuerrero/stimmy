// The States view's reading of an entity (web/ui/states.ts): state machines written in its nodes, as Vigil and copies kept from before have them (web/ui/machines.ts), and whose charts it has.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, shareRef, type BehaviourUse, type EntityDefinition, type SceneDefinition } from "../src/scene/index.ts";
import { colour, whileIn } from "../web/scenes/build.ts";
import { SCENES } from "../web/scenes/index.ts";
import { movedByState } from "../web/ui/chart-edits.ts";
import { machineAt, machinesIn, turnedOnIn, waysOut } from "../web/ui/machines.ts";
import { elsewhere } from "../web/ui/states.ts";

const live = (scene: string, entity: string) => createScene(SCENES[scene]!.scene as SceneDefinition, LIBRARY).entities[entity]!.definition;
/** What each state of `node` turns on: motions by name, the entity's own links as what they move. */
const turned = (definition: EntityDefinition, node: string) => {
  const machine = machinesIn(definition).find((one) => one.node === node)!;
  return Object.fromEntries(Object.keys(machine.definition.states).map((phase) => [phase, turnedOnIn(definition, machine, phase, LIBRARY, (property) => property.replace(".", " ")).map(({ rack, title }) => rack ?? `link ${title}`)]));
};
/** A machine read each way: a state by name, its value, and by a link of the entity's own. */
const LAMP: EntityDefinition = {
  components: { disc: { kind: "disc", properties: colour("fill", 0.5, 0.1, 0) } },
  properties: {},
  nodes: {
    landed: { preset: "gate", input: "hit" },
    mode: {
      initial: "off",
      states: {
        off: { phase: { phase: "hold", value: 0 }, on: { "landed.on": "low" } },
        low: { phase: { phase: "ramp", to: 1, duration: 1.8, curve: "linear" }, on: { "landed.on": "high", done: "off" } },
        high: { phase: { phase: "hold", value: 2 }, on: { "landed.on": "off" } },
      },
    },
    over: { op: "add", a: "mode", b: -1 },
    bright: { op: "clamp", x: "over", min: 0, max: 1 },
  },
  links: [{ from: "mode=low", to: "disc.x", scale: 9 }],
  racks: { warm: whileIn("mode", "low", "disc", 0.2, [{ to: "disc.radius", scale: 5 }]), glare: { behaviour: "follows", on: "disc", in: { value: "bright" }, moves: [{ to: "disc.fill.l", scale: 0.4 }] } },
  exposes: { properties: [], events: {} },
};

test("a machine in an entity's nodes: what each state turns on, by name or by its value, and where it goes", () => {
  assert.deepEqual(turned(LAMP, "mode"), { off: [], low: ["warm", "link disc x"], high: ["glare"] });
  const { machine } = machineAt(LAMP, "mode=low")!;
  assert.deepEqual(waysOut(machine, "low"), [{ says: "landed", to: "high" }, { says: "after 1.8 s", to: "off" }]);
  for (const none of ["mode", "mode=angry", "landed=off"]) assert.equal(machineAt(LAMP, none), undefined);
});

test("Pebble, Locket and Seasons have charts and no machine, and each state that looks like something has its motion", () => {
  for (const [scene, entity, on, bare] of [["pebble", "pebble", "", ["awake"]], ["locket", "locket", "", ["sealed", "none", "refused"]], ["seasons", "tree", "leaves (path)", ["spring"]], ["seasons", "tree", "trunk", ["clear"]], ["seasons", "tree", "sky", ["day", "dawn"]]] as const) {
    const definition = live(scene, entity);
    assert.deepEqual(machinesIn(definition), [], scene);
    const states = Object.keys(definition.charts![on]!.states);
    assert.deepEqual(states.filter((state) => movedByState(definition, on, state).length === 0), bare, `${scene} ${on}`);
    for (const state of states.filter((one) => !(bare as readonly string[]).includes(one))) assert.equal((definition.racks![state] as BehaviourUse | undefined)?.in?.value, shareRef(on, state));
  }
});

test("whose states an entity has besides those shown: the whole's first", () => {
  assert.deepEqual(elsewhere(live("pebble", "pebble"), "body"), [""]);
  assert.deepEqual(elsewhere(live("pebble", "pebble"), ""), []);
  assert.deepEqual(elsewhere(live("seasons", "tree"), "sky"), ["leaves (path)", "trunk"]);
});
