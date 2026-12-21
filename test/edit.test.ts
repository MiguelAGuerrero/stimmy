import { test } from "node:test";
import assert from "node:assert/strict";
import type { Target } from "../web/acts.ts";
import { copy, editable, hitsOf, move, quantize, remove, slide, snapped, strengthen, stretch } from "../web/sources/edit.ts";
import { cut, fitBars, resize, type Loop, type TimedAct } from "../web/sources/loop.ts";

const hit = (input: string, down: boolean, at: number, mark: number, value?: number): TimedAct => ({ target: { entity: "circle", input }, down, owner: "pad 1", at, mark, ...(value !== undefined ? { value } : {}) });
const sound = (at: number, mark: number): TimedAct => ({ target: { source: "sound:a" }, down: true, owner: "pad", at, mark });
const holds = (target: Target) => "entity" in target && target.input === "note";
const brief = (loop: Loop) => loop.acts.map((a) => `${"entity" in a.target ? a.target.input : "sound"} ${a.down ? "down" : "up"} ${+a.at.toFixed(4)}`);

test("editable: a loop repeated to fill a bar gets a mark for each copy, and remembers what each was", () => {
  const short: Loop = { origin: 0, length: 2, acts: [hit("hit", true, 0, 0), hit("hit", false, 0.1, 0), sound(1, 1)] };
  const filled = fitBars(short, 4);
  const { loop, was } = editable(filled);
  assert.equal(loop.made, undefined, "what it was made from is forgotten");
  const marks = loop.acts.map((a) => a.mark);
  assert.deepEqual(marks, [0, 0, 1, 2, 2, 3]);
  assert.deepEqual([...was.values()], [0, 1, 0, 1]);
});

test("hits: a tap that became a hold is one hit; a group's copies are one hit; a sound has no end", () => {
  const { loop } = editable({ origin: 0, length: 4, acts: [
    hit("hit", true, 0, 0), hit("hit", false, 0.3, 0), hit("note", true, 0.3, 1), hit("note", false, 2, 1),
    { target: { entity: "tile 1", input: "hit" }, down: true, owner: "pad 2", at: 3, mark: 2 },
    { target: { entity: "tile 2", input: "hit" }, down: true, owner: "pad 2", at: 3, mark: 3 },
    { target: { entity: "tile 1", input: "hit" }, down: false, owner: "pad 2", at: 3.1, mark: 2 },
    { target: { entity: "tile 2", input: "hit" }, down: false, owner: "pad 2", at: 3.1, mark: 3 },
    sound(2.5, 4),
  ] });
  const hits = hitsOf(loop, holds);
  assert.equal(hits.length, 3);
  assert.deepEqual(hits[0], { marks: [0, 1], target: { entity: "circle", input: "note" }, from: 0, to: 2, value: 1, hold: true });
  assert.deepEqual(hits[1]!.to, undefined);
  assert.deepEqual(hits[2]!.marks.length, 2);
});

test("move: a hit and its stop move together, its start wraps, its stop never passes the end", () => {
  const { loop } = editable({ origin: 0, length: 4, acts: [hit("note", true, 0.9, 0), hit("note", false, 2, 0), sound(3, 1)] });
  assert.deepEqual(brief(move(loop, [0], 0.1)), ["note down 1", "note up 2.1", "sound down 3"]);
  // Moved to 3.5, it would end at 4.6: let go at the end.
  assert.deepEqual(brief(move(loop, [0], 2.6)), ["sound down 3", "note down 3.5", "note up 4"]);
  // A sound past the end wraps to the start.
  assert.deepEqual(brief(move(loop, [1], 1.5)), ["sound down 0.5", "note down 0.9", "note up 2"]);
});

test("stretch, remove, copy and strength", () => {
  const { loop } = editable({ origin: 0, length: 4, acts: [hit("note", true, 1, 0, 0.8), hit("note", true, 1.5, 0, 0.4), hit("note", false, 2, 0), sound(3, 1)] });
  assert.deepEqual(brief(stretch(loop, [0], 3, holds)), ["note down 1", "note down 1.5", "note up 3", "sound down 3"]);
  assert.deepEqual(brief(stretch(loop, [0], 1.2, holds)), ["note down 1", "note up 1.2", "sound down 3"], "a change after its new end goes");
  assert.deepEqual(brief(stretch(loop, [0], 0, holds)).slice(0, 2), ["note down 1", "note up 1.0625"], "never shorter than a sixteenth");
  assert.deepEqual(brief(remove(loop, [1])), ["note down 1", "note down 1.5", "note up 2"]);
  const copied = copy(loop, [1], 0.5);
  assert.deepEqual(copied.marks, [2]);
  assert.deepEqual(brief(copied.loop)[0], "sound down 0.5");
  const strong = strengthen(loop, [0], 0.4);
  assert.deepEqual(strong.acts.filter((a) => a.down && a.mark === 0).map((a) => +a.value!.toFixed(3)), [0.4, 0.2], "a change keeps its share");
});

test("quantize on the clock's grid, by an amount; snap; slide moves the origin", () => {
  const { loop } = editable({ origin: 10.25, length: 4, acts: [sound(0.85, 0), sound(1.7, 1)] });
  // On the clock, 11.1 and 11.95: sixteenths 11 and 12.
  assert.ok(Math.abs(snapped(loop, 0.85, 0.25) - 0.75) < 1e-9);
  const hits = hitsOf(loop, holds);
  assert.deepEqual(quantize(loop, hits, 0.25, 1).acts.map((a) => +a.at.toFixed(4)), [0.75, 1.75]);
  assert.deepEqual(quantize(loop, hits, 0.25, 0.5).acts.map((a) => +a.at.toFixed(4)), [0.8, 1.725]);
  assert.equal(slide(loop, 0.25).origin, 10.5);
});

test("cut: shorter by a bar drops what starts past it; longer is silence", () => {
  const loop: Loop = { origin: 0, length: 8, acts: [sound(1, 0), hit("note", true, 3, 1), hit("note", false, 6, 1), sound(5, 2)] };
  assert.deepEqual(brief(cut(loop, 4)), ["sound down 1", "note down 3", "note up 4"]);
  assert.equal(cut(loop, 12).length, 12);
  // An edited loop halves from itself.
  const { loop: edited } = editable(fitBars({ origin: 0, length: 2, acts: [sound(0, 0)] }, 4));
  assert.equal(resize(edited, 0.5)!.acts.length, 1);
});

