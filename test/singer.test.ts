// A component that comes with values of its own, its states and its voice, held
// by a layout's copies (src/scene/component.ts, web/scenes/singer.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { SINGER } from "../web/scenes/singer.ts";
import { chartsOf, createScene, shareRef, stepScene, valuesTaken, type Arrangement, type BehaviourUse, type Chart, type Condition, type EntryUse, type EntityDefinition, type LibraryEntry, type Made, type Registry, type Scene } from "../src/scene/index.ts";
import { CHOIR } from "../web/scenes/choir.ts";
import type { Play } from "../web/sources/voice.ts";
import { playedIn } from "../web/parts.ts";
import { pruned } from "../web/ui/compose.ts";
import { grouped } from "../web/ui/layer-edits.ts";
import { playedVoicesOf } from "../web/ui/voices.ts";

const DOT: LibraryEntry = {
  group: "component",
  label: "Dot",
  about: "a dot",
  knobs: { hue: { default: 25, min: 0, max: 360 }, size: { default: 10, min: 1, max: 100 } },
  makes: { count: 1, each: { dot: { kind: "disc", properties: { radius: "size", "fill.h": "hue" } } } },
};
const REGISTRY: Registry = { ...LIBRARY, entries: { ...LIBRARY.entries, singer: SINGER, dot: DOT } };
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

test("one copy has a value of its own over what its slot gives, and the rest stay as they were", () => {
  const use: EntryUse = { use: "dot", knobs: { size: "20 + i" }, over: [{ name: "copy 2", where: "i == 1", set: { size: 50 } }] };
  const scene = sceneOf({ row: { count: 3, each: { dot: use } } });
  stepScene(scene, [], 1 / 60);
  assert.deepEqual([1, 2, 3].map((i) => value(scene, `row ${i} dot 1 dot.radius`)), [20, 50, 22]);
  assert.deepEqual([0, 1].map((i) => valuesTaken(use, { i, n: 3 }, REGISTRY)), [
    { hue: { value: 25, from: "component" }, size: { value: 20, from: "use" } },
    { hue: { value: 25, from: "component" }, size: { value: 50, from: "copy" } },
  ]);
  assert.throws(() => sceneOf({ row: { count: 3, each: { dot: { ...use, over: [{ name: "copy 2", where: "i == 1", set: { sise: 5 } }] } } } }), /takes no "sise"/);
});

test("states said where a component is used are in place of its own", () => {
  const { definition } = sceneOf(singers(3)).entities.it!;
  const [[on, chart]] = Object.entries(chartsOf(definition)) as [[string, Chart]];
  assert.equal(definition.charts, undefined);
  const arrows = { ...chart.arrows, joins: { ...chart.arrows.joins!, when: chart.arrows.joins!.when.slice(0, 1) } };
  const next = createScene({ entities: { it: { definition: { ...definition, charts: { [on]: { ...chart, arrows } } }, racks: [], position: { x: 0, y: 0 } } } }, REGISTRY);
  assert.deepEqual(startsIn(next, 6, "row 2 singer 1 body 1 led"), ["2"], "nobody joins in");
});

test("a motion played by a component's state is kept by an edit", () => {
  const { definition } = sceneOf(singers(3)).entities.it!;
  const [on] = Object.keys(chartsOf(definition));
  const grows: BehaviourUse = { behaviour: "follows", on: "row › singer (path)", in: { value: shareRef(on!, "singing") }, moves: [{ to: "row › singer (path).scale", scale: 0.3 }] };
  const gone: BehaviourUse = { ...grows, in: { value: shareRef(on!, "shouting") } };
  const { definition: next, racks } = pruned({ ...definition, racks: { grows, gone } }, ["grows", "gone"], REGISTRY);
  assert.deepEqual([Object.keys(next.racks!), racks], [["grows"], ["grows"]]);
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

test("a singer keeps its states in a group of one inside each copy", () => {
  const scene = sceneOf(singers(3, { each: { pair: { count: 1, each: { singer: { use: "singer", knobs: { part: 0 } } } } } }));
  for (let k = 0; k < 8 * 30; k++) stepScene(scene, k < 30 ? [{ input: "level of voice row 2 pair 1 singer 1 body 1 led", value: 1, to: ["it"] }] : [], 1 / 30);
  assert.ok([1, 2, 3].every((i) => value(scene, `row ${i} pair 1 singer 1 body 1 joined.level`)! > 0.3));
});

const slotted = (label: string, count: number, set: Record<string, string>): LibraryEntry => ({ group: "component", label, about: label, makes: { count: 1, each: { all: { count, steps: [{ set }], each: { it: { slot: "it" } } } } } });
const orbit = slotted("Orbit", 4, { x: "80 * cos(t * tau + time)", y: "80 * sin(t * tau + time)" });
const nest = slotted("Nest", 3, { scale: "0.5 ^ i" });
const PATTERNS: Registry = { ...REGISTRY, entries: { ...REGISTRY.entries, orbit, nest } };
const patterned = (use: Made, more: Partial<EntityDefinition> = {}): Scene =>
  createScene({ inputs: { hit: { shape: "moment" } }, entities: { it: { definition: { components: {}, arrangements: { g: { count: 1, each: { it: use } } }, nodes: {}, links: [], properties: {}, exposes: { properties: [], events: {} }, ...more }, racks: [], position: { x: 0, y: 0 } } } }, PATTERNS);
const IN = "g 1 it 1 all";

test("a singer in a pattern has its states at each place, and the nearest joins in, however deep it is", () => {
  const singer: EntryUse = { use: "singer", knobs: { part: 0 } };
  const one = patterned({ use: "orbit", fill: { it: singer } });
  const level = (scene: Scene, name: string) => value(scene, `${name} it 1 body 1 joined.level`)!;
  const begin = (scene: Scene, name: string, seconds: number) => {
    for (let k = 0; k < seconds * 30; k++) stepScene(scene, k < 30 ? [{ input: `level of voice ${name} it 1 body 1 led`, value: 1, to: ["it"] }] : [], 1 / 30);
  };
  begin(one, `${IN} 2`, 1.5);
  assert.ok(level(one, `${IN} 2`) > 0.25);
  assert.ok([1, 3, 4].every((i) => level(one, `${IN} ${i}`) < 0.05), "only the one sung to, at first");
  begin(one, "nobody", 8);
  assert.ok([1, 2, 3, 4].every((i) => level(one, `${IN} ${i}`) > 0.3));
  const two = patterned({ use: "nest", fill: { it: { use: "orbit", fill: { it: singer } } } });
  begin(two, `${IN} 2 it 1 all 3`, 1.5);
  const names = [1, 2, 3].flatMap((i) => [1, 2, 3, 4].map((j) => `${IN} ${i} it 1 all ${j}`));
  assert.deepEqual(names.filter((name) => level(two, name) > 0.2), [`${IN} 2 it 1 all 3`]);
});

const lamp = (when: Condition): LibraryEntry => ({
  group: "component", label: "Lamp", about: "a lamp",
  makes: { count: 1, each: { disc: { kind: "disc", properties: { radius: 10, "fill.l": 0 } } } },
  racks: { lit: { behaviour: "follows", on: "@ (path)", in: { value: shareRef("@", "on") }, moves: [{ to: "@ › disc (each).fill.l", scale: 1 }] } },
  charts: { "@": { states: { dark: { name: "dark", x: 0, y: 0 }, on: { name: "on", x: 1, y: 0 } }, arrows: { goes: { from: "dark", to: "on", over: 0.1, when: [when] } } } },
});
const lampsIn = (when: Condition, use: string): Scene => {
  const entries = { ...PATTERNS.entries, lamp: lamp(when) };
  return createScene({ inputs: { hit: { shape: "moment" } }, entities: { it: { definition: { components: {}, arrangements: { g: { count: 1, each: { it: { use, fill: { it: { use: "orbit", fill: { it: { use: "lamp" } } } } } } } }, nodes: {}, links: [], properties: {}, exposes: { properties: [], events: {} } }, racks: [], position: { x: 0, y: 0 } } } }, { ...PATTERNS, entries });
};
const lit = (scene: Scene): string[] => Object.entries(scene.entities.it!.state.values).filter(([key, now]) => !key.startsWith("~") && key.endsWith(" disc.fill.l") && now > 0.5).map(([key]) => key.slice(IN.length + 1));

test("a touch changes the state of the one it lands on, where it has got to", () => {
  const scene = lampsIn({ read: "hit", test: ">", at: 0.5 }, "nest");
  // A quarter of the way round, the second is where the third was.
  const steps = Math.round((Math.PI / 2) * 60);
  for (let k = 0; k < steps; k++) stepScene(scene, [], 1 / 60);
  stepScene(scene, [{ input: "hit", value: 1, by: "finger", to: ["it"], place: { x: -40, y: 0 } }], 1 / 60);
  for (let k = 0; k < 60; k++) stepScene(scene, [], 1 / 60);
  assert.deepEqual(lit(scene), ["2 it 1 all 2 it 1 disc.fill.l"]);
});

test("what one touches is told from where they all are, one inside another", () => {
  // Side by side, 80 √2 apart in the largest ring; 28 in the smallest, whose discs are 2.5 from middle to edge: none touch.
  assert.deepEqual(lit((() => { const it = lampsIn({ read: "its touching", test: ">", at: 0.5 }, "nest"); for (let k = 0; k < 60; k++) stepScene(it, [], 1 / 60); return it; })()), []);
  // The closest to the smallest ring's are the next ring's, 20 out from them.
  const near = lampsIn({ read: "its gap", test: "<", at: 14 }, "nest");
  for (let k = 0; k < 60; k++) stepScene(near, [], 1 / 60);
  assert.deepEqual(lit(near).map((name) => name[0]), ["2", "2", "2", "2", "3", "3", "3", "3"]);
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
  const { definition, racks } = createScene(CHOIR, REGISTRY).entities.choir!;
  const { definition: next } = pruned(grouped(definition, { in: { group: "singers", inner: [] }, key: "singer" }, REGISTRY).definition, racks, REGISTRY);
  assert.deepEqual(Object.keys((next.arrangements!.singers as Arrangement).each), ["group"]);
});

test("one added by itself shows how it plays: its groups know the values it takes, given or its own", () => {
  const hue = (use: EntryUse) => {
    const plays = playedIn(use, REGISTRY)!;
    assert.equal(plays.group, "body");
    const scene = createScene({ entities: { it: { definition: plays.definition, racks: [], position: { x: 0, y: 0 } } } }, REGISTRY);
    stepScene(scene, [], 1 / 60);
    return Object.entries(scene.entities.it!.state.values).find(([key]) => key.endsWith("robe.fill.h"))?.[1];
  };
  assert.equal(hue({ use: "singer" }), 25);
  assert.equal(hue({ use: "singer", knobs: { hue: 200 } }), 200);
  // By which copy it is, in a layout: not known here, so its own.
  assert.equal(hue({ use: "singer", knobs: { hue: "40 * i" } }), 25);
});
