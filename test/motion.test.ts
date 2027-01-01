// How the app itself moves (web/ui/motion.ts): one set of speeds, kept by the styles and the code alike, and where a list's rows go.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { changeOf, EASE, PACE, type Spot } from "../web/ui/motion.ts";

const at = (tops: Readonly<Record<string, number>>) => new Map(Object.entries(tops).map(([id, top]): [string, Spot] => [id, { left: 0, top }]));

test("a list changed: what stays goes from where it was, what is new comes, what is gone fades", () => {
  assert.deepEqual(changeOf(at({ a: 0, b: 44, c: 88 }), at({ c: 0, a: 44, d: 88 })), {
    goes: [{ id: "c", by: { left: 0, top: 88 } }, { id: "a", by: { left: 0, top: -44 } }], comes: ["d"], gone: ["b"],
  });
  assert.deepEqual(changeOf(at({ a: 0 }), at({ a: 0.4 })), { goes: [], comes: [], gone: [] });
  assert.deepEqual(changeOf(at({ a: 0 }), at({})).gone, ["a"]);
});

test("another list altogether, or the first, is only there", () => {
  const none = { goes: [], comes: [], gone: [] };
  assert.deepEqual(changeOf(at({}), at({ a: 0 })), none);
  assert.deepEqual(changeOf(at({ a: 0 }), at({ b: 0 })), none);
});

test("the styles have the code's speeds", () => {
  const styles = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
  for (const [name, ms] of Object.entries(PACE)) assert.match(styles, new RegExp(`--${name}: ${ms / 1000}s;`));
  assert.ok(styles.includes(`--ease: ${EASE};`));
});

test("no panel has a speed of its own: what moves one goes through ui/motion.ts", () => {
  const ui = new URL("../web/ui/", import.meta.url);
  // A loop's own length, and a state's light as long as its arrow takes, are what they say rather than how the app moves.
  const own = new Set(["motion.ts", "state-chart.ts", "layers-panel.ts"]);
  const found = readdirSync(ui).filter((file) => file.endsWith(".ts") && !own.has(file) && /\.animate\(|transition = .*\d+m?s/.test(readFileSync(new URL(file, ui), "utf8")));
  assert.deepEqual(found, []);
});
