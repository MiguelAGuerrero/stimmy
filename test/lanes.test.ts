// The sections a kind's properties are in, and which values were changed (web/ui/lanes.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPONENTS, LIBRARY } from "../src/library/index.ts";
import { withProperty, type EntityDefinition } from "../src/scene/index.ts";
import { changed } from "../web/ui/lanes.ts";

test("every property of a kind says its section; place is Transform, colour is Appearance", () => {
  for (const [kind, spec] of Object.entries(COMPONENTS)) {
    for (const [key, property] of Object.entries(spec.properties)) {
      if (key.startsWith("fill.")) assert.equal(property.section, "appearance", `${kind}.${key}`);
      if (spec.heard === true) assert.equal(property.section, "sound", `${kind}.${key}`);
    }
  }
  for (const [key, property] of Object.entries(LIBRARY.place ?? {})) assert.equal(property.section, key === "opacity" ? "appearance" : "transform");
});

test("a value is changed when the definition writes it otherwise than it started", () => {
  const original: EntityDefinition = { properties: {}, components: { disc: { kind: "disc", properties: { radius: { rest: 80, range: { min: 20, max: 160 } } } } }, exposes: { properties: [], events: {} }, nodes: {}, links: [] };
  assert.equal(changed(original, original, ["disc.radius"]), false);
  const edited = withProperty(original, "disc.radius", { rest: 90, range: { min: 20, max: 160 } });
  assert.equal(changed(edited, original, ["disc.radius"]), true);
  assert.equal(changed(edited, original, ["disc.fill.l", "disc.fill.c", "disc.fill.h"]), false, "its colour was not touched");
  assert.equal(changed(withProperty(original, "disc.fill.h", { rest: 20 }), original, ["disc.fill.l", "disc.fill.c", "disc.fill.h"]), true, "a colour is changed by any channel");
});
