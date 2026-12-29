// The Blend pictures (web/ui/blend-section.ts): each is the entity as it runs, blended otherwise, and everything in it stays where it is.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { expandRepeats, layout, withBlend, type EntityDefinition, type Registry } from "../src/scene/index.ts";
import { reblended } from "../web/ui/blend-section.ts";

const registry: Registry = { ...LIBRARY, entries: { ...LIBRARY.entries, target: { group: "component", about: "", makes: { count: 1, each: { ring: { use: "solid ring" }, dot: { use: "circle", path: { x: 4 } } } } } } };
const definition = { nodes: {}, links: [], exposes: { properties: [], events: {} }, components: {}, arrangements: { wave: { count: 3, steps: [{ use: "ring", knobs: { radius: 90 } }], each: { target: { use: "target", path: { scale: 0.5 } } } } } } as unknown as EntityDefinition;
const TARGET = "wave › target (path)";
/** What runs: the values of the components it has, as its renderer reads them. */
const running = (it: EntityDefinition) => Object.fromEntries(Object.entries(it.components!).flatMap(([name, use]) => Object.entries(use.properties ?? {}).map(([key, { rest }]) => [`${name}.${key}`, rest!])));

test("a component in a layout is pictured in every blend where it is, whichever it has", () => {
  for (const [was, to] of [[undefined, "multiply"], ["multiply", undefined], ["multiply", "screen"]] as const) {
    const live = expandRepeats(withBlend(definition, TARGET, was, registry), registry);
    const values = running(live);
    const next = expandRepeats(withBlend(live, TARGET, to, registry), registry);
    const shown = reblended(live, next);
    const [before, after] = [layout(live, values, registry), layout(shown, values, registry)];
    for (const name of Object.keys(before)) assert.deepEqual(after[name], before[name], `${was} to ${to}: ${name}`);
    const blends = Object.values(shown.components!).flatMap(({ blend }) => (blend === undefined ? [] : [blend]));
    assert.deepEqual([...new Set(blends)], to === undefined ? [] : [to]);
    // Each copy is blended as one: what it holds is in what is blended.
    if (to !== undefined) for (const shape of ["ring", "dot"]) {
      const name = Object.keys(shown.components!).find((it) => it.endsWith(` ${shape}`))!;
      assert.equal(shown.components![shown.components![name]!.parent!]!.blend, to);
    }
  }
});
