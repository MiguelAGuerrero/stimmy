// A scene as a file, and a file as a scene (web/scenes/file.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { part, sweep } from "./long.ts";

const kept = new Map<string, string>();
let full = "";
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => { if (k === full) throw new Error("storage is full"); kept.set(k, v); },
    removeItem: (k: string) => void kept.delete(k),
  },
});
const { createScene, stepScene } = await import("../src/scene/index.ts");
const { memorySoundStore } = await import("../web/audio/store.ts");
const { LIBRARY, bringExpressions, dropExpressions, ownExpressions } = await import("../web/library.ts");
const { addPart, keepParts, ownParts, partEntry } = await import("../web/parts.ts");
const { BUILT_IN, rooted } = await import("../web/scenes/index.ts");
const { blankScene, CANVAS, mineScenes } = await import("../web/scenes/mine.ts");
const { fileName, keepBrought, readSceneFile, VERSION, writeSceneFile } = await import("../web/scenes/file.ts");
type SceneDefinition = ReturnType<typeof blankScene>;
type SoundRecord = Awaited<ReturnType<ReturnType<typeof memorySoundStore>["list"]>>[number];

/** The next device: nothing kept on it. */
function wiped() {
  keepParts({});
  dropExpressions(Object.keys(ownExpressions()));
  kept.clear();
  full = "";
}
const played = (scene: SceneDefinition) => {
  const world = createScene(scene, LIBRARY);
  for (let i = 0; i < 90; i++) stepScene(world, [...(i === 10 ? [{ input: "hit", value: 1 }] : []), ...(i > 30 ? [{ input: "note", value: 1 }] : [])], 1 / 120);
  return JSON.stringify(Object.fromEntries(Object.entries(world.entities).map(([name, { state }]) => [name, state.values])));
};
const entry = (scene: SceneDefinition, more = {}) => ({ label: "Dusk", scene, changed: 1, listed: true as const, ...more });
const sound = (id: string, name: string, more: Partial<SoundRecord> = {}): SoundRecord => ({ id, name, bytes: new Blob([new Uint8Array([0, 255, 128, 7])], { type: "audio/wav" }), length: 1, peaks: [0, 1], marks: [], auto: false, added: 5, ...more });

sweep("every built-in scene, edited and so one's own, comes back from its file and plays as it did", async () => {
  wiped();
  for (const [name, { scene }] of part(Object.entries(BUILT_IN))) {
    const { text, missing } = await writeSceneFile(entry(rooted(scene), { of: name }), []);
    assert.equal(missing, 0, name);
    const back = readSceneFile(text, []);
    assert.deepEqual([back.motions, back.sounds, back.entry.of], [{}, [], name]);
    assert.equal(played(back.entry.scene), played(rooted(scene)), name);
  }
});

const pulse = LIBRARY.expressions!.pulse!;
/** A motion of one's own, a pulse of another height. */
const thump = (label: string, height: number) => ({ definition: { ...pulse, label, about: `${height}` }, takes: { beat: "moment" as const } });
/** A scene that uses the component `part`, the motion `motion` by a link and, by the word `word`, in a formula, and a sound. */
const using = (part: string, motion: string, word: string, plays: string): SceneDefinition => {
  const scene = blankScene();
  return { ...scene, entities: { ...scene.entities, canvas: { ...scene.entities.canvas!, racks: ["beats"], definition: {
    ...CANVAS,
    components: { disc: { kind: "disc" }, voice: { kind: "voice", plays: { sound: plays } } },
    arrangements: { g: { use: part }, h: { count: 2, steps: [{ set: { x: `10 + 5 * ${word}(tap)` } }], each: { c: { use: "circle" } } } },
    racks: { beats: { behaviour: motion, on: "disc", in: { beat: "hit" }, moves: [{ to: "disc.radius", amount: 20 }] } },
  } } } } as unknown as SceneDefinition;
};

test("what it uses comes with it, under names of its own where another device has others of the same", async () => {
  wiped();
  assert.equal(bringExpressions({ "pulse#1": thump("Thump", 1), "pulse#2": thump("Unused", 2) }), undefined);
  const inner = addPart("Petal", { count: 1, each: { p: { use: "petal" } } }) as { key: string };
  const outer = addPart("Flower", { count: 3, steps: [{ use: "ring" }], each: { it: { use: inner.key } } }) as { key: string };
  const scene = using(outer.key, "pulse#1", "Thump", "s-seq");
  const sounds = [sound("s-kick", "Kick"), sound("s-seq", "Beat", { made: { kind: "sequence", from: "s-kick", sequence: {}, parts: [] } as never }), sound("s-other", "Other")];
  const { text, missing } = await writeSceneFile(entry(scene, { sounds: [{ sound: "s-seq" }, { sound: "gone" }], tempo: 80 }), sounds);
  assert.equal(missing, 0);
  const was = played(scene);

  // Another device, with a motion and components of the same keys and names, and the kick changed.
  wiped();
  bringExpressions({ "pulse#1": thump("Thump", 9) });
  const another = { label: "Petal", makes: { count: 1, each: { p: { use: "circle" } } }, racks: {}, listed: true as const };
  keepParts({ [inner.key]: another });
  const store = memorySoundStore();
  await store.put(sound("s-kick", "Kick", { gain: 3 }));
  const brought = await keepBrought(readSceneFile(text, await store.list()), store, ["Dusk"]);
  assert.deepEqual(brought, { name: "mine-1", label: "Dusk 2" });
  assert.deepEqual(Object.entries(ownExpressions()).map(([key, { definition }]) => [key, definition.label]), [["pulse#1", "Thump"], ["pulse#2", "Thump 2"]]);
  assert.deepEqual(ownParts(), { [inner.key]: another }, "its components are its own, not the library's");
  const all = await store.list();
  assert.deepEqual(all.map(({ name }) => name).sort(), ["Beat", "Kick", "Kick"], "the changed kick is left as it is");
  const beat = all.find(({ name }) => name === "Beat")!;
  const kick = all.find(({ id }) => id === (beat.made as { from: string }).from)!;
  assert.deepEqual([beat.id, kick.gain, kick.id === "s-kick"], ["s-seq", undefined, false]);
  assert.deepEqual([...new Uint8Array(await beat.bytes.arrayBuffer())], [0, 255, 128, 7]);
  const mine = mineScenes()["mine-1"]!;
  assert.deepEqual([mine.tempo, mine.sounds], [80, [{ sound: "s-seq" }]]);
  const { [outer.key]: flower, ...others } = mine.scene.components!;
  const [[petal, own]] = Object.entries(others) as unknown as [[string, { label: string }]];
  assert.deepEqual([own.label, petal === inner.key, (flower!.makes as { each: unknown }).each], ["Petal", false, { it: { use: petal } }], "one the library has another of is called anew");
  assert.match(JSON.stringify(mine.scene), /Thump2\(tap\)/, "a formula calls it by what it is called here");
  assert.equal(played(mine.scene), was);

  // Again: the scene once more, and nothing else twice.
  const again = readSceneFile((await writeSceneFile(mine, all)).text, all);
  assert.deepEqual([again.motions, again.sounds], [{}, []]);
  assert.equal(played(again.entry.scene), was);
});

test("a file from before components were a scene's own brings them into the scene", async () => {
  wiped();
  const petal = { label: "Petal", makes: { count: 1, each: { p: { use: "petal" } } }, racks: {} };
  const good = JSON.parse((await writeSceneFile(entry(using("petal", "pulse", "pulse", "x")), [])).text) as Record<string, unknown>;
  const read = readSceneFile(JSON.stringify({ ...good, version: 1, scene: using("part-1", "pulse", "pulse", "x"), components: { "part-1": petal } }), []);
  assert.deepEqual(Object.values(read.entry.scene.components!).map(({ label }) => label), ["Petal"]);
  assert.deepEqual(ownParts(), {});
  assert.equal(played(read.entry.scene), played({ ...using("part-1", "pulse", "pulse", "x"), components: { "part-1": partEntry(petal) } }));
});

test("a voice's sound no longer on the device is counted, and the scene goes without it", async () => {
  wiped();
  bringExpressions({ "pulse#1": thump("Thump", 1) });
  assert.equal((await writeSceneFile(entry(using("circle", "pulse#1", "Thump", "gone")), [])).missing, 1);
});

test("what is no scene, or would not open, says so and leaves nothing behind", async () => {
  wiped();
  const good = JSON.parse((await writeSceneFile(entry(blankScene()), [sound("a", "A")])).text) as Record<string, unknown>;
  const refuses = (change: object, says: RegExp) => assert.throws(() => readSceneFile(JSON.stringify({ ...good, ...change }), []), says);
  assert.throws(() => readSceneFile("not json", []), /not a scene/);
  for (const text of ["null", "[]", "3", "{}"]) assert.throws(() => readSceneFile(text, []), /not a scene/);
  refuses({ version: VERSION + 1 }, /newer version/);
  refuses({ scene: {} }, /cannot be read/);
  refuses({ scene: using("part-7", "pulse", "pulse", "x") }, /part-7/);
  refuses({ components: { "part-1": { label: "A", racks: {}, makes: { count: 1, each: { a: { use: "part-1" } } } } } }, /inside itself/);
  refuses({ components: { "part-1": 3 } }, /cannot be read/);
  refuses({ motions: { "pulse#1": {} } }, /cannot be read/);
  refuses({ sounds: [{ id: "a", name: "A" }] }, /"A" cannot be read/);
  refuses({ scene: { ...blankScene(), inputs: { hit: { shape: "moment", label: "<img src=x onerror=alert(1)>" } } } }, /inputs cannot be read/);
  assert.equal(kept.size, 0);
});

test("a file that cannot all be kept is not kept in part", async () => {
  wiped();
  bringExpressions({ "pulse#1": thump("Thump", 1) });
  const { text } = await writeSceneFile(entry(using("petal", "pulse#1", "Thump", "a")), [sound("a", "A")]);
  wiped();
  const store = memorySoundStore();
  full = "stimmy.mine";
  await assert.rejects(keepBrought(readSceneFile(text, []), store, []), /full/);
  assert.deepEqual([ownParts(), ownExpressions(), await store.list(), mineScenes()], [{}, {}, [], {}]);
  full = "";
  await assert.rejects(keepBrought(readSceneFile(text, []), undefined, []), /sounds/);
});

test("its file is named after it, with nothing a device refuses in a name", () => {
  assert.deepEqual(["Dusk", "a/b: c?", " .. "].map(fileName), ["Dusk.stimmy.json", "a-b- c-.stimmy.json", "Scene.stimmy.json"]);
});
