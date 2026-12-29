// A component edited where it is used (web/in-place.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import type { EntityDefinition } from "../src/scene/index.ts";

Object.assign(globalThis, { localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } });
const { createScene, registryOf } = await import("../src/scene/index.ts");
const { drawnOf, editedIn, folded, openedAt, withMain } = await import("../web/in-place.ts");
const { fromMains } = await import("../web/parts.ts");
const { unmade } = await import("../web/ui/compose.ts");
const { blankScene } = await import("../web/scenes/mine.ts");

const motion = (on: string) => ({ behaviour: "swell", on, in: { hold: "note" }, moves: [{ to: `${on}.scale`, scale: 0.5 }] });
const PATHS = {
  // Filling a layout, in a group of its own, and by itself.
  row: ["Lantern"],
  whole: [],
};
/** A lantern, its main in the scene, and two groups that use it. */
function scene(disc = 20) {
  const canvas = blankScene().entities.canvas!;
  const definition = {
    ...canvas.definition,
    arrangements: {
      lantern: { count: 1, main: "part-9", path: { x: 90 }, each: { disc: { use: "circle", knobs: { size: disc } }, ring: { count: 3, steps: [{ use: "ring" }], each: { star: { use: "star" } } } } },
      row: { count: 4, steps: [{ use: "ring" }], each: { Lantern: { use: "part-9", fit: "fit" } } },
      whole: { use: "part-9", path: { y: 40 }, sets: { "lantern › disc": { "fill.h": 10 } } },
    },
    racks: { ...canvas.definition.racks, glows: motion("lantern › disc (each)"), sways: motion("row › Lantern (path)") },
  } as unknown as EntityDefinition;
  const racks = [...canvas.racks, "glows", "sways"];
  const components = fromMains(definition, racks, { "part-9": { group: "component", label: "Lantern", about: "", makes: { count: 1, each: {} }, racks: {} } as never }, LIBRARY)!;
  const registry = registryOf({ components }, LIBRARY);
  const world = createScene({ ...blankScene(), root: undefined, components, entities: { canvas: { ...canvas, definition, racks } } } as never, LIBRARY);
  return { live: world.entities.canvas!, components, registry, run: (its: { definition: EntityDefinition; racks: readonly string[] }) => createScene({ ...blankScene(), root: undefined, components, entities: { canvas: { ...canvas, definition: structuredClone(unmade(its.definition)), racks: [...its.racks] } } } as never, LIBRARY).entities.canvas! };
}
const sorted = (value: unknown): unknown => (value === null || typeof value !== "object" ? value : Array.isArray(value) ? value.map(sorted) : Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, one]) => [key, sorted(one)])));

for (const [group, inner] of Object.entries(PATHS)) test(`opened in ${group} and shut, the scene and the component are as they were`, () => {
  const { live, components, registry, run } = scene();
  const made = openedAt(live, "canvas", group, inner, registry);
  assert.ok(typeof made !== "string", String(made));
  const open = run(made);
  // Its copies are drawn as they were, but for the instance's own values: those are not the component's.
  const drawn = (definition: EntityDefinition) => Object.fromEntries(Object.entries(definition.components!).filter(([name, use]) => use.made !== undefined && / \d+( |$)/.test(name) && !(use.made === "whole" && group === "whole")).map(([name, use]) => [name, use.properties]));
  assert.deepEqual(drawn(open.definition), drawn(live.definition));
  assert.deepEqual(editedIn(open, made.open), { makes: components["part-9"]!.makes, racks: components["part-9"]!.racks });
  const back = folded(open, made.open);
  assert.deepEqual(sorted(unmade(back.definition)), sorted(unmade(live.definition)));
  assert.deepEqual([...back.racks].sort(), [...live.racks].sort());
  assert.equal(drawnOf(live.definition, "part-9"), 6);
  assert.equal(drawnOf(open.definition, "part-9", made.open), 6);
});

test("edited where it is, the component has the change, a motion put on it too, and its main follows", () => {
  const { live, components, registry, run } = scene();
  const made = openedAt(live, "canvas", "row", ["Lantern"], registry);
  assert.ok(typeof made !== "string");
  const text = JSON.stringify(unmade(made.definition));
  const at = text.indexOf('"row":{');
  const definition = JSON.parse(text.slice(0, at) + text.slice(at).replace('"size":20', '"size":33')) as EntityDefinition;
  const on = "row › Lantern › lantern › ring › star (each)";
  const next = run({ definition: { ...definition, racks: { ...definition.racks, beats: motion(on) } } as never, racks: [...made.racks, "beats"] });
  const its = editedIn(next, made.open);
  assert.ok(JSON.stringify(its.makes).includes('"size":33'));
  assert.deepEqual(its.racks["beats 2"], motion("@ › lantern › ring › star (each)"));
  assert.ok(!Object.hasOwn(its.racks, "sways"), "the instance's own motion is not the component's");
  const entry = { ...components["part-9"]!, ...its } as never;
  const main = withMain(next, "lantern", entry, registry);
  assert.deepEqual(main.definition.racks!["beats 2"], motion("lantern › ring › star (each)"));
  assert.deepEqual(main.definition.arrangements!.lantern!.path, { x: 90 });
  assert.equal(main.definition.arrangements!.lantern!.main, "part-9");
  const all = { "part-9": entry };
  assert.equal(fromMains(main.definition, main.racks, all, LIBRARY), undefined, "the main says the same");
  assert.deepEqual(unmade(folded(main, made.open).definition).arrangements!.row, unmade(live.definition).arrangements!.row);
});
