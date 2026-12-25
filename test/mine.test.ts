// Scenes of one's own, kept on the device (web/scenes/mine.ts, docs/stack-plan.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene } from "../src/scene/index.ts";
import { blankScene, CANVAS, broughtForward, deleteMine, isMine, mineScenes, newMine, plainly, renameMine, restoreMine, saveMine } from "../web/scenes/mine.ts";

const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
});

test("a blank scene runs, with nothing to see and what a tap, a hold and a build-up give", () => {
  const scene = createScene(blankScene(), LIBRARY);
  assert.deepEqual(Object.keys(scene.entities), ["canvas", "scene"]);
  assert.equal(scene.root, "scene", "and the scene as a whole, for effects");
  assert.equal(Object.keys(scene.entities.canvas!.definition.components ?? {}).length, 0);
});

test("new scenes are kept, numbered and labelled in turn; saved, renamed and deleted", () => {
  kept.clear();
  const one = newMine();
  assert.equal(newMine(), one, "one left with nothing in it is opened again, not another made");
  const shaped = { ...blankScene(), entities: { canvas: { ...blankScene().entities.canvas!, definition: { ...CANVAS, components: { disc: { kind: "disc" } } } } } };
  saveMine(one, shaped);
  const two = newMine();
  saveMine(two, shaped);
  assert.deepEqual([one, two], ["mine-1", "mine-2"]);
  assert.ok(isMine(one) && !isMine("circle") && !isMine("mine-x"));
  assert.deepEqual(Object.values(mineScenes()).map((e) => e.label), ["Scene 1", "Scene 2"]);
  const scene = blankScene();
  const changed = { ...scene, entities: { canvas: { ...scene.entities.canvas!, definition: { ...scene.entities.canvas!.definition, arrangements: { f: { use: "flower" } } } } } };
  assert.equal(saveMine(one, changed), undefined);
  assert.deepEqual(mineScenes()[one]!.scene.entities.canvas!.definition.arrangements, { f: { use: "flower" } });
  renameMine(one, "Petals");
  assert.equal(mineScenes()[one]!.label, "Petals");
  const was = deleteMine(one)!;
  assert.equal(restoreMine(one, was), one, "put back under its own name");
  assert.deepEqual(mineScenes()[one], was);
  assert.equal(restoreMine(one, was), "mine-3", "or the next free one, if that has been taken");
  deleteMine("mine-3");
  deleteMine(one);
  assert.deepEqual(Object.keys(mineScenes()), [two]);
  assert.equal(newMine(), "mine-1", "a freed number is used again");
  kept.set("stimmy.mine", "not json");
  assert.deepEqual(mineScenes(), {}, "what cannot be read is none");
});

test("a scene kept with a spiral's old angle opens still, as the seeds it was; a spiral of today's is left as it is", () => {
  const scene = blankScene();
  const withSteps = (steps: readonly object[]) => ({ ...scene, entities: { ...scene.entities, canvas: { ...scene.entities.canvas!, definition: { ...scene.entities.canvas!.definition, arrangements: { s: { count: 12, steps, each: { dot: { use: "circle" } } } } } } } }) as typeof scene;
  const old = withSteps([{ use: "spiral", knobs: { spread: 10, angle: 140 } }]);
  assert.throws(() => createScene(old, LIBRARY), /no knob "angle"/);
  kept.set("stimmy.mine", JSON.stringify({ "mine-1": { label: "Old", scene: old, changed: 1 } }));
  const read = mineScenes()["mine-1"]!.scene;
  assert.deepEqual(read, withSteps([{ use: "seeds", knobs: { spread: 10, angle: 140 } }]));
  createScene(read, LIBRARY);
  const now = withSteps([{ use: "spiral", knobs: { turn: 30 } }]);
  assert.deepEqual(broughtForward(now), now);
});

// Every version: the names a kept scene may use, as of step 172. Adding to the library needs no change here.
// If this fails, a name was taken out: bring kept scenes forward (`broughtForward`), then take it off the list.
test("no entry, knob or property a kept scene may use has gone from the library", () => {
  const names = (): string[] => [
    ...Object.entries(LIBRARY.entries!).flatMap(([name, entry]) => [`entry ${name}`, ...Object.keys(entry.knobs ?? {}).map((knob) => `entry ${name}.${knob}`)]),
    ...Object.entries(LIBRARY.expressions!).flatMap(([name, use]) => [`expression ${name}`, ...Object.keys(use.knobs ?? {}).map((knob) => `expression ${name}.${knob}`)]),
    ...Object.entries(LIBRARY.effects!).flatMap(([name, kind]) => [`effect ${name}`, ...Object.keys(kind.properties).map((property) => `effect ${name}.${property}`)]),
    ...Object.entries(LIBRARY.components!).flatMap(([name, kind]) => [`kind ${name}`, ...Object.keys(kind.properties).map((property) => `kind ${name}.${property}`)]),
  ];
  const listed = JSON.parse(readFileSync(new URL("./kept-names.json", import.meta.url), "utf8")) as string[];
  const now = new Set(names());
  assert.deepEqual(listed.filter((name) => !now.has(name)), []);
});

test("a scene kept before there were roots is given one as it is read, and keeps its own once it has effects", () => {
  kept.clear();
  const at = { x: 0, y: 0 };
  const old = { entities: { canvas: { definition: CANVAS, racks: [], position: at }, scene: { definition: CANVAS, racks: [], position: at } } };
  assert.equal(saveMine("mine-1", old), undefined);
  const read = mineScenes()["mine-1"]!.scene;
  assert.equal(read.root, "scene~", "a name nothing has");
  assert.deepEqual(read.entities.canvas, old.entities.canvas);
  createScene(read, LIBRARY);
  saveMine("mine-1", read);
  assert.deepEqual(mineScenes()["mine-1"]!.scene, read, "once");
});

// A scene as step 204 kept it, with what its properties were every third of a second over eight, as step 204 ran it.
test("a scene kept when energy, heat and build were built in opens without them, and moves as it did", () => {
  const { scene, seen } = JSON.parse(readFileSync(new URL("kept-scene-204.json", import.meta.url), "utf8")) as { scene: ReturnType<typeof blankScene>; seen: Record<string, Record<string, number>>[] };
  kept.set("stimmy.mine", JSON.stringify({ "mine-1": { label: "Old", scene, changed: 1 } }));
  const read = mineScenes()["mine-1"]!.scene;
  for (const { definition } of Object.values(read.entities)) {
    assert.equal(definition.feeds, undefined);
    assert.equal(definition.exposes.parameters, undefined);
    assert.doesNotMatch(JSON.stringify(definition), /"(energy|heat|build)"(?!:)/);
  }
  assert.deepEqual(plainly(read), read, "once is enough");
  const world = createScene(read, LIBRARY);
  let worst = 0;
  for (let i = 0; i < 120 * 8; i++) {
    const t = i / 120;
    const signals = [
      ...(i === 60 || i === 600 ? [{ input: "hit", value: i === 600 ? 0.5 : 1 }] : []),
      ...(t > 2 && t < 4.5 ? [{ input: "note", value: 1 }] : []),
      ...(t > 3 && t < 6 ? [{ input: "mod", value: 0.7 }] : []),
      ...(t > 5.5 && t < 7 ? [{ input: "expression", value: 0.6 }] : []),
    ];
    stepScene(world, signals, 1 / 120);
    if (i % 40 !== 39) continue;
    for (const [name, values] of Object.entries(seen[(i - 39) / 40]!)) for (const [property, value] of Object.entries(values)) {
      const off = Math.abs(world.entities[name]!.state.values[property]! - value);
      // Its petals' own pulse was as high for the soft second beat as for a full one, until step 216: now it is as high as the beat is strong.
      if (name === "canvas" && property === "petals.radius" && t > 5) continue;
      // A turn, in degrees, is a step behind the hold that hurries it.
      if (off > (property.endsWith(".angle") ? 1 : 1e-5)) assert.fail(`${name} ${property} at ${t.toFixed(2)}: ${world.entities[name]!.state.values[property]} was ${value}`);
      worst = Math.max(worst, off);
    }
  }
  assert.ok(worst < 1);
});

test("a pulse whose height was its beat's strength hears it once", () => {
  const forward = (use: object) => broughtForward(use);
  assert.deepEqual(forward({ behaviour: "pulse", in: { beat: "hit", height: "hit", base: "expression" } }), { behaviour: "pulse", in: { beat: "hit", base: "expression" } });
  assert.deepEqual(forward({ expression: "pulse", in: { beat: "a", height: "a" } }), { expression: "pulse", in: { beat: "a" } }, "inside an expression of one's own");
  assert.deepEqual(forward({ behaviour: "pulse", in: { beat: "hit", height: 0 }, adds: { height: [{ from: "hit", amount: 0.6 }] } }), { behaviour: "pulse", in: { beat: "hit", height: 0.6 } }, "at an amount");
  for (const kept of [{ behaviour: "pulse", in: { beat: "hit", height: "mod" } }, { behaviour: "pulse", in: { beat: "hit", height: 0.5 } }, { behaviour: "pulse", in: { beat: "hit" } }]) assert.deepEqual(forward(kept), kept, "anything else is as it was");
});

test("a scene is never called what another is: it is numbered", () => {
  kept.clear();
  const name = newMine();
  assert.equal(renameMine(name, "Circle", ["Circle", "Rose"]), "Circle 2");
  assert.equal(mineScenes()[name]!.label, "Circle 2");
  assert.equal(renameMine(name, "Circle 2", ["Circle", "Rose"]), "Circle 2", "its own name is no other's");
  assert.equal(renameMine(name, "Circle 2", ["Circle", "Circle 2"]), "Circle 3", "on from its number");
  assert.equal(renameMine(name, "Dusk", ["Circle"]), "Dusk");
});

test("a scene kept when every scene was given a tap in time, and how early or late it was, is given them still", () => {
  assert.ok(!["inTime", "offBeat"].some((input) => Object.hasOwn(blankScene().inputs!, input)), "a new one is not");
  const inputs = { ...blankScene().inputs, inTime: { shape: "moment", meaning: "a tap, as strong as it is on the beat", label: "tap in time", beat: { tells: "on", of: "hit" } }, offBeat: { shape: "direction", meaning: "how far the last tap was from the beat", label: "early or late", beat: { tells: "off", of: "hit" } } };
  const { flick: _, ...older } = inputs as Record<string, unknown>;
  const definition = { ...CANVAS, components: { disc: { kind: "disc" } }, nodes: { off: { op: "add", a: "offBeat", b: 0 }, on: { op: "latch", value: "inTime", when: "hit" } }, racks: { beats: { behaviour: "pulse", on: "disc", in: { beat: "inTime" }, moves: [{ to: "disc.radius", scale: 30 }] } } };
  const scene = { ...blankScene(), inputs: older, entities: { canvas: { definition, racks: ["beats"], position: { x: 0, y: 0 } } } };
  kept.set("stimmy.mine", JSON.stringify({ "mine-1": { label: "Old", scene, changed: 1 } }));
  const world = createScene(mineScenes()["mine-1"]!.scene, LIBRARY);
  const { state } = world.entities.canvas!;
  const rest = createScene(mineScenes()["mine-1"]!.scene, LIBRARY).entities.canvas!.state.values["disc.radius"]!;
  let most = 0;
  for (let i = 0; i < 300; i++) {
    stepScene(world, i === 228 ? [{ input: "hit", value: 1, to: ["canvas"] }] : [], 1 / 120);
    most = Math.max(most, state.values["disc.radius"]!);
  }
  assert.ok(Math.abs(state.nodes.off!.output + 0.2) < 0.03, "a tenth of a second early");
  assert.ok(state.nodes.on!.output > 0.6);
  assert.ok(most > rest + 5, "and its motion plays");
});
