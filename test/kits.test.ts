// Kits (web/sources/kits.ts, docs/mockups/kits.html): a scene, sounds in the
// pad's order and a tempo, loaded as one; starters copied when changed.

import { test } from "node:test";
import assert from "node:assert/strict";
import { changed, checkKit, clampTempo, freeName, kitsWith, listed, MINE, moved, padSounds, presetSounds, STARTERS, withoutSound, withSound, withStart, type Kit } from "../web/sources/kits.ts";
import { PRESETS } from "../web/audio/synth.ts";
import { SCENES } from "../web/scenes/index.ts";

const kit = (id: string, sounds: string[], more: Partial<Kit> = {}): Kit => ({ id, name: id, scene: "circle", tempo: 90, pad: sounds.map((sound) => ({ sound })), added: 0, ...more });

test("the pad plays the loaded kit's sounds in its order, only those on this device", () => {
  assert.deepEqual(padSounds(kit("k", ["c", "gone", "a"]), ["a", "b", "c"], new Set()), ["c", "a"]);
  assert.deepEqual(padSounds(kit("k", []), ["a"], new Set()), []);
});

test("with no kit, the person's own sounds and the presets are apart: a preset is a sound a starter was baked into", () => {
  const starter = kit("soft", ["chime", "pop"], { starter: "soft" });
  // The person's copy of a starter, with an import: the import is not a preset for being beside them.
  const copy = kit("soft (yours)", ["chime", "knock"]);
  const presets = presetSounds([starter, copy]);
  assert.deepEqual([...presets], ["chime", "pop"]);
  const sounds = ["knock", "chime", "made", "pop"];
  assert.deepEqual(padSounds(undefined, sounds, presets), ["chime", "pop"]);
  assert.deepEqual(padSounds(MINE, sounds, presets), ["knock", "made"]);
  assert.deepEqual(padSounds(copy, sounds, presets), ["chime", "knock"]);
});

test("a kit points at sounds: one sound in two kits, added once, moved, set to start and taken out", () => {
  const night = kit("night", ["a", "b"]);
  const drums = kit("drums", ["b", "c"]);
  assert.deepEqual(kitsWith([night, drums], "b").map((it) => it.id), ["night", "drums"]);
  assert.equal(withSound(night, "a"), night);
  assert.deepEqual(withSound(night, "c").pad.map((entry) => entry.sound), ["a", "b", "c"]);
  assert.deepEqual(moved(night, "b", -1).pad.map((entry) => entry.sound), ["b", "a"]);
  assert.equal(moved(night, "a", -1), night);
  assert.deepEqual(withStart(night, "a", true).pad[0], { sound: "a", starts: true });
  assert.deepEqual(withStart(withStart(night, "a", true), "a", false).pad[0], { sound: "a" });
  assert.deepEqual(withoutSound(night, "a").pad.map((entry) => entry.sound), ["b"]);
  assert.equal(withoutSound(night, "z"), night);
});

test("a starter is copied when changed, under a free name, and the starter stays as it came", () => {
  const drums = kit("drums", ["k"], { name: "Drums", starter: "drums" });
  const kits = [drums, kit("x", [], { name: "Drums (yours)" })];
  const copy = changed(drums, (it) => withSound(it, "s"), kits, "new", 5);
  assert.equal(copy.id, "new");
  assert.equal(copy.name, "Drums (yours) 2");
  assert.equal(copy.starter, undefined);
  assert.deepEqual(copy.pad.map((entry) => entry.sound), ["k", "s"]);
  assert.deepEqual(drums.pad.map((entry) => entry.sound), ["k"]);
  // Nothing changed: no copy.
  assert.equal(changed(drums, (it) => it, kits, "new", 5), drums);
  // The person's own kit is changed in place.
  const mine = kit("mine", []);
  assert.equal(changed(mine, (it) => withSound(it, "s"), kits, "new", 5).id, "mine");
  assert.equal(freeName("Night", []), "Night");
});

test("kits are listed: the person's oldest first, then each starter, baked or not", () => {
  const baked = kit("b", [], { starter: "drums" });
  const { yours, starters } = listed([kit("two", [], { added: 2 }), baked, kit("one", [], { added: 1 })]);
  assert.deepEqual(yours.map((it) => it.id), ["one", "two"]);
  assert.equal(starters.length, STARTERS.length);
  assert.equal(starters[1], baked);
  assert.equal(starters[0], STARTERS[0]);
});

test("every starter's scene and presets exist", () => {
  for (const starter of STARTERS) {
    assert.ok(Object.hasOwn(SCENES, starter.scene), starter.scene);
    for (const preset of starter.presets) assert.ok(Object.hasOwn(PRESETS, preset), preset);
    assert.equal(clampTempo(starter.tempo), starter.tempo);
  }
});

test("a kit read from storage is made safe", () => {
  assert.equal(checkKit(null), undefined);
  assert.equal(checkKit({ id: "x" }), undefined);
  const safe = checkKit({ id: "x", name: "X", scene: "circle", tempo: 999, pad: [{ sound: "a", starts: true }, { sound: "a" }, { sound: 3 }, null] });
  assert.deepEqual(safe, { id: "x", name: "X", scene: "circle", tempo: 200, pad: [{ sound: "a", starts: true }], added: 0 });
});
