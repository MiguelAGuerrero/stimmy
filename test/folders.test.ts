// The library's folders (web/sources/folders.ts): named groups of sounds, imported into a scene whole or a sound at a time.

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkFolder, clampTempo, foldersWith, PRESET_FOLDERS, presetSounds, withoutSound, withSounds, yourFolders, type Folder } from "../web/sources/folders.ts";
import { PRESETS } from "../web/audio/synth.ts";

const folder = (id: string, sounds: string[], more: Partial<Folder> = {}): Folder => ({ id, name: id, pad: sounds.map((sound) => ({ sound })), added: 0, ...more });

test("a folder imported whole adds what the scene has not, in its order, once each", () => {
  const scene = [{ sound: "b" }];
  assert.deepEqual(withSounds(scene, ["a", "b", "c", "a"]).map((entry) => entry.sound), ["b", "a", "c"]);
  assert.equal(withSounds(scene, ["b"]), scene, "nothing new: the same");
  assert.deepEqual(withoutSound(scene, "b"), []);
});

test("the presets are apart from the person's own; the person's folders are listed oldest first", () => {
  const soft = folder("soft", ["chime", "pop"], { starter: "soft" });
  const night = folder("night", ["chime", "knock"], { added: 2 });
  const day = folder("day", [], { added: 1 });
  assert.deepEqual([...presetSounds([soft, night])], ["chime", "pop"]);
  assert.deepEqual(yourFolders([night, soft, day]).map((it) => it.id), ["day", "night"]);
  assert.deepEqual(foldersWith([soft, night], "chime").map((it) => it.id), ["night"]);
});

test("every preset exists, at a tempo it can be baked at", () => {
  for (const presets of PRESET_FOLDERS) {
    for (const preset of presets.presets) assert.ok(Object.hasOwn(PRESETS, preset), preset);
    assert.equal(clampTempo(presets.tempo), presets.tempo);
  }
});

test("a folder read from storage is made safe, and a kit kept before step 250 is a folder of its sounds", () => {
  assert.equal(checkFolder(null), undefined);
  assert.equal(checkFolder({ id: "x", name: "X" }), undefined);
  const kit = { id: "x", name: "X", scene: "circle", tempo: 90, pad: [{ sound: "a", starts: true }, { sound: "a" }, { sound: 3 }, null], added: 4 };
  assert.deepEqual(checkFolder(kit), folder("x", ["a"], { name: "X", added: 4 }));
});
