// What is being made and not yet kept (web/ui/drafts.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { draftsFrom, withDraft, withoutDraft, type Drafts } from "../web/ui/drafts.ts";

test("one draft of each thing, the latest last, and the oldest forgotten past eight", () => {
  let drafts: Drafts = [];
  for (let i = 0; i < 10; i++) drafts = withDraft(drafts, `sound ${i}`, { i });
  assert.deepEqual(drafts.map(([of]) => of), [2, 3, 4, 5, 6, 7, 8, 9].map((i) => `sound ${i}`));
  drafts = withDraft(drafts, "sound 2", { i: "again" });
  assert.equal(drafts.length, 8);
  assert.deepEqual(drafts.at(-1), ["sound 2", { i: "again" }]);
  assert.equal(withoutDraft(drafts, "sound 2").length, 7);
});

test("drafts read back are as they were, and what cannot be read is none", () => {
  const drafts = withDraft([], "new", { note: 60 });
  assert.deepEqual(draftsFrom(JSON.stringify(drafts)), drafts);
  for (const text of [null, "", "{", "3", "[1, [2, {}], [\"a\", null]]"]) assert.deepEqual(draftsFrom(text), []);
});
