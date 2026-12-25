// A component that comes with values of its own, its states and its voice, held
// by a layout's copies (src/scene/component.ts, src/library/singer.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY, SINGER } from "../src/library/index.ts";
import { createScene, stepScene, type Arrangement, type EntityDefinition, type LibraryEntry, type Registry, type Scene } from "../src/scene/index.ts";
import { CHOIR } from "../web/scenes/choir.ts";
import type { Play } from "../web/sources/voice.ts";
import { pruned } from "../web/ui/compose.ts";
import { grouped } from "../web/ui/layer-edits.ts";
import { playedVoicesOf } from "../web/ui/voices.ts";

const DOT: LibraryEntry = {
  group: "component",
  label: "Dot",
  about: "a dot",
  makes: { count: 1, takes: { hue: 25, size: 10 }, each: { dot: { kind: "disc", properties: { radius: "size", "fill.h": "hue" } } } },
};
const REGISTRY: Registry = { ...LIBRARY, entries: { ...LIBRARY.entries, dot: DOT } };
const sceneOf = (arrangements: EntityDefinition["arrangements"]): Scene =>
  createScene({ entities: { it: { definition: { components: {}, arrangements, nodes: {}, links: [], properties: {}, exposes: { properties: [], events: {} } }, racks: [], position: { x: 0, y: 0 } } } }, REGISTRY);
const value = (scene: Scene, key: string) => scene.entities.it!.state.values[key];
const singers = (count: number, more: Partial<Arrangement> = {}): EntityDefinition["arrangements"] => ({ row: { count, steps: [{ set: { x: "100 * i" } }], each: { singer: { use: "singer", ...(count === 1 ? {} : { knobs: { part: "i", hue: "40 * i" } }) } }, ...more } });

/** Which copies are singing by themselves, for `seconds`, each as it starts. */
function startsIn(scene: Scene, seconds: number, led?: string): string[] {
  const starts: string[] = [];
  for (let k = 0; k < seconds * 30; k++) {
    stepScene(scene, led !== undefined && k < 30 ? [{ input: `level of voice ${led}`, value: 1, to: ["it"] }] : [], 1 / 30);
    for (const [key, now] of Object.entries(scene.entities.it!.state.values)) {
      const which = /^row (\d+) singer 1 body 1 joined\.level$/.exec(key)?.[1];
      if (which !== undefined && now > 0.21 && !starts.includes(which)) starts.push(which);
    }
  }
  return starts;
}

test("a component reads its own values, those handed down by name, and those its use gives, in that order", () => {
  const scene = sceneOf({
    alone: { use: "dot" },
    row: { count: 2, steps: [{ set: { hue: "100 + i" } }], each: { dot: { use: "dot", knobs: { size: "20 + i" } } } },
  });
  stepScene(scene, [], 1 / 60);
  assert.deepEqual([value(scene, "alone 1 dot.fill.h"), value(scene, "alone 1 dot.radius")], [25, 10]);
  assert.deepEqual([1, 2].map((i) => value(scene, `row ${i} dot 1 dot.fill.h`)), [100, 101]);
  assert.deepEqual([1, 2].map((i) => value(scene, `row ${i} dot 1 dot.radius`)), [20, 21]);
});

test("a value a component does not take is refused, by its name", () => {
  assert.throws(() => sceneOf({ row: { use: "dot", knobs: { sise: 4 } } }), /"Dot" takes no "sise"/);
});

test("each copy has its voices, with a part of its own, played by a touch on it", () => {
  const { definition } = sceneOf(singers(3)).entities.it!;
  const its = playedVoicesOf(definition).filter(({ name }) => name.endsWith(" led"));
  assert.deepEqual(its.map(({ play }) => play.on), [1, 2, 3].map((i) => `row ${i} singer 1 body 1`));
  assert.ok(its.every(({ play }) => (play as Play).tunes!.length === 6));
  assert.deepEqual(its.map(({ name }) => definition.components![name]!.properties!.part), [0, 1, 2].map((rest) => ({ rest })));
});

test("the one a voice of its own sounds from sings, and the others by who is nearest", () => {
  // No one in it has the highest part, so it starts with the one touched, and goes along them.
  const scene = sceneOf(singers(4, { each: { singer: { use: "singer", knobs: { part: 0 } } } }));
  assert.deepEqual(startsIn(scene, 10, "row 2 singer 1 body 1 led").slice(1).sort(), ["1", "3", "4"]);
});

test("a singer keeps its states in a group of one inside each copy; where each copy has several, it is refused", () => {
  const inside = (count: number) => singers(3, { each: { pair: { count, each: { singer: { use: "singer", knobs: { part: 0 } } } } } });
  const scene = sceneOf(inside(1));
  for (let k = 0; k < 8 * 30; k++) stepScene(scene, k < 30 ? [{ input: "level of voice row 2 pair 1 singer 1 body 1 led", value: 1, to: ["it"] }] : [], 1 / 30);
  assert.ok([1, 2, 3].every((i) => value(scene, `row ${i} pair 1 singer 1 body 1 joined.level`)! > 0.3));
  assert.throws(() => sceneOf(inside(2)), /"Singer" has states, and is in a group inside "row" that has several/);
});

test("a singer by itself works, its states its own", () => {
  const scene = sceneOf({ one: { use: "singer" } });
  for (let k = 0; k < 16 * 30; k++) stepScene(scene, [], 1 / 30);
  assert.ok(value(scene, "one 1 body 1 joined.level")! > 0.3);
});

test("the choir is one Singer, held six times", () => {
  const { arrangements } = CHOIR.entities.choir.definition;
  assert.equal((arrangements!.singers as Arrangement).count, 6);
  assert.deepEqual(Object.keys(SINGER.charts!), ["@"]);
  // Begun by the highest, joined by those beside, and all are singing before it is out of breath.
  const scene = createScene(CHOIR, LIBRARY);
  const level = (i: number) => scene.entities.choir!.state.values[`singers ${i} singer 1 body 1 joined.level`]!;
  const starts = new Map<number, number>();
  for (let k = 0; k < 20 * 30; k++) {
    stepScene(scene, [], 1 / 30);
    for (let i = 1; i <= 6; i++) if (level(i) > 0.21 && !starts.has(i)) starts.set(i, k / 30);
  }
  assert.deepEqual([...starts.keys()][0], 2);
  assert.equal(starts.size, 6);
  assert.ok(scene.entities.choir!.state.values["shafts (path).opacity"]! > 0.5);
});

test("a singer grouped in the editor is still there, its voices with it", () => {
  const { definition, racks } = createScene(CHOIR, LIBRARY).entities.choir!;
  const { definition: next } = pruned(grouped(definition, { in: { group: "singers", inner: [] }, key: "singer" }, LIBRARY).definition, racks, LIBRARY);
  assert.deepEqual(Object.keys((next.arrangements!.singers as Arrangement).each), ["group"]);
});
