import { test } from "node:test";
import assert from "node:assert/strict";
import { createActs, type Act } from "../web/acts.ts";
import { createHand } from "../web/ui/hand.ts";
import { advance, close, letGo, marksOf, play, record, SHORTEST_LOOP, startRecording } from "../web/sources/loop.ts";

const tap = (down: boolean, owner = "pointer 1"): Act => ({ target: { entity: "circle", input: "hit" }, down, owner });
const pad = (down: boolean): Act => ({ target: { source: "sound:a" }, down, owner: "pad" });
const brief = (acts: readonly Act[]) => acts.map((a) => `${"entity" in a.target ? a.target.input : a.target.source} ${a.down ? "down" : "up"} ${a.owner}`);

test("acts are applied and heard; the hand's holds are acts", () => {
  const hand = createHand();
  const started: string[] = [];
  const acts = createActs(hand, (name, down) => started.push(`${name} ${down}`));
  const heard: Act[] = [];
  acts.listen((act) => heard.push(act));
  acts.hand.set("circle", "hit", "pointer 1", true);
  acts.apply(pad(true));
  assert.equal(hand.read("circle", "hit"), 1);
  assert.deepEqual(started, ["sound:a true"]);
  assert.deepEqual(brief(heard), ["hit down pointer 1", "sound:a down pad"]);
});

test("a recording starts at the first act, and a stop before any start is not one", () => {
  const recording = startRecording();
  record(recording, tap(false), 1);
  assert.equal(recording.start, undefined, "a finger lifting that was down before");
  record(recording, tap(true), 2);
  record(recording, tap(false), 2.1);
  record(recording, pad(true), 2.5);
  const loop = close(recording, 3)!;
  assert.equal(loop.length, 1);
  assert.deepEqual(loop.acts.map((a) => a.at.toFixed(2)), ["0.00", "0.10", "0.50"]);
});

test("a loop's own acts are never recorded", () => {
  const recording = startRecording();
  record(recording, tap(true, "loop 1 pointer 1"), 0);
  assert.equal(close(recording, 1), undefined);
});

test("a hold still down is let go at the loop's end; a sound started plays out", () => {
  const recording = startRecording();
  record(recording, tap(true), 0);
  record(recording, pad(true), 0.2);
  const loop = close(recording, 1)!;
  assert.deepEqual(brief(loop.acts), ["hit down pointer 1", "sound:a down pad", "hit up pointer 1"]);
  assert.equal(loop.acts.at(-1)!.at, 1);
});

test("a stop with no start in the recording is dropped", () => {
  const recording = startRecording();
  record(recording, pad(true), 0);
  record(recording, tap(false, "pointer 2"), 0.1);
  assert.deepEqual(brief(close(recording, 1)!.acts), ["sound:a down pad"]);
});

test("a loop closed at once is still the shortest length", () => {
  const recording = startRecording();
  record(recording, tap(true), 5);
  assert.equal(close(recording, 5)!.length, SHORTEST_LOOP);
});

test("playing gives each act once a pass, under the loop's own owner, wrapping", () => {
  const recording = startRecording();
  record(recording, tap(true), 0);
  record(recording, tap(false), 0.1);
  record(recording, tap(true), 0.5);
  record(recording, tap(false), 0.6);
  const playing = play(close(recording, 1)!, 2);
  const given: string[] = [];
  for (let i = 0; i < 240; i++) for (const act of advance(playing, 1 / 120)) given.push(`${act.down ? "down" : "up"} ${act.owner}`);
  // Two passes of four acts.
  assert.equal(given.length, 8);
  assert.equal(given[0], "down loop 2 pointer 1");
  assert.equal(given.filter((g) => g.startsWith("down")).length, 4);
});

test("the end's let-go comes before the next pass's start", () => {
  const recording = startRecording();
  record(recording, tap(true), 0);
  const playing = play(close(recording, 0.5)!, 1);
  const order: string[] = [];
  for (let i = 0; i < 70; i++) for (const act of advance(playing, 1 / 120)) order.push(act.down ? "down" : "up");
  assert.deepEqual(order, ["down", "up", "down"]);
});

test("muted, a loop keeps its time and gives nothing; letting go stops what it holds", () => {
  const recording = startRecording();
  record(recording, tap(true), 0);
  record(recording, tap(false), 0.4);
  const playing = play(close(recording, 1)!, 1);
  advance(playing, 0.1);
  assert.equal(playing.held.size, 1);
  assert.deepEqual(brief(letGo(playing)), ["hit up loop 1 pointer 1"]);
  playing.muted = true;
  assert.deepEqual(advance(playing, 1), []);
  assert.ok(Math.abs(playing.position - 0.1) < 1e-9, "a whole pass later, at the same place");
});

test("a ring's marks: a hold from its start to its stop, a source a point", () => {
  const recording = startRecording();
  record(recording, tap(true), 0);
  record(recording, tap(false), 0.5);
  record(recording, pad(true), 0.75);
  const loop = close(recording, 1)!;
  assert.deepEqual(marksOf(loop.acts, loop.length), [
    { target: { entity: "circle", input: "hit" }, from: 0, to: 0.5 },
    { target: { source: "sound:a" }, from: 0.75 },
  ]);
});

test("an act's strength is held, the strongest read, and a soft tap replays soft", () => {
  const hand = createHand();
  const acts = createActs(hand, () => {});
  acts.hand.set("circle", "hit", "pointer 1", true, 0.4);
  assert.equal(hand.read("circle", "hit"), 0.4);
  acts.hand.set("circle", "hit", "key j", true);
  assert.equal(hand.read("circle", "hit"), 1, "the strongest holder");
  acts.hand.set("circle", "hit", "key j", false);
  acts.hand.set("circle", "hit", "pointer 1", false);
  hand.read("circle", "hit");
  // A soft tap that starts and ends between two reads still reads at its strength, once.
  acts.hand.set("circle", "hit", "pointer 2", true, 0.3);
  acts.hand.set("circle", "hit", "pointer 2", false);
  assert.equal(hand.read("circle", "hit"), 0.3);
  assert.equal(hand.read("circle", "hit"), 0);

  const recording = startRecording();
  record(recording, { ...tap(true), value: 0.4 }, 0);
  record(recording, tap(false), 0.1);
  const playing = play(close(recording, 1)!, 1);
  const [down] = advance(playing, 0.01);
  assert.equal(down!.value, 0.4);
  acts.apply(down!);
  assert.equal(hand.read("circle", "hit"), 0.4);
});

test("a strength from a touch's properties: terms added, kept within 0 and 1", async () => {
  const { strengthOf } = await import("../web/bindings.ts");
  const { measureTouch } = await import("../web/ui/gestures.ts");
  const strength = [{ of: "centre", from: 0.4, to: 1 }, { of: "rise", from: 0, to: 0.6 }];
  assert.equal(strengthOf(undefined, {}), 1, "no strength: always full");
  const entity = { x: 100, y: 100, reach: 50 };
  const middle = measureTouch({ landed: { x: 100, y: 100 }, now: { x: 100, y: 100 }, entity });
  assert.deepEqual(middle, { centre: 1, rise: 0 });
  assert.equal(strengthOf(strength, middle), 1);
  const edge = measureTouch({ landed: { x: 150, y: 100 }, now: { x: 150, y: 100 }, entity });
  assert.ok(Math.abs(strengthOf(strength, edge) - 0.4) < 1e-9, "at the edge, soft");
  const slidUp = measureTouch({ landed: { x: 150, y: 100 }, now: { x: 150, y: 20 }, entity });
  assert.ok(Math.abs(strengthOf(strength, slidUp) - 0.7) < 1e-9, "half a slide up adds 0.3");
  const slidDown = measureTouch({ landed: { x: 150, y: 100 }, now: { x: 150, y: 400 }, entity });
  assert.equal(strengthOf(strength, slidDown), 0, "a long slide down: none");
  assert.equal(strengthOf([{ of: "unknown", from: 0.5, to: 1 }], middle), 0.5, "a property not measured counts as 0");
});

test("a hold's strength changing is recorded and replayed, as one mark", () => {
  const recording = startRecording();
  record(recording, { ...tap(true), value: 0.4 }, 0);
  record(recording, { ...tap(true), value: 0.8 }, 0.2);
  record(recording, tap(false), 0.5);
  const loop = close(recording, 1)!;
  assert.equal(marksOf(loop.acts, loop.length).length, 1);
  const hand = createHand();
  const acts = createActs(hand, () => {});
  const playing = play(loop, 1);
  for (const act of advance(playing, 0.1)) acts.apply(act);
  assert.equal(hand.read("circle", "hit"), 0.4);
  for (const act of advance(playing, 0.2)) acts.apply(act);
  assert.equal(hand.read("circle", "hit"), 0.8);
});

test("aligned to 1/16: acts land on the grid, the length rounds to whole beats, play keeps the clock's phase", async () => {
  const { snap } = await import("../web/sources/loop.ts");
  const align = { grid: 0.25, beat: 1 };
  const recording = startRecording();
  // On a clock in beats: taps a little off the sixteenths, from beat 10.07.
  record(recording, tap(true), 10.07);
  record(recording, tap(false), 10.12);
  record(recording, tap(true), 10.83);
  record(recording, tap(false), 10.9);
  record(recording, tap(true), 11.46);
  const loop = close(recording, 12.2, align)!;
  assert.equal(loop.origin, 10);
  assert.equal(loop.length, 2, "2.2 beats rounds to 2");
  assert.deepEqual(loop.acts.map((a) => `${a.down ? "down" : "up"} ${a.at}`), ["down 0", "up 0", "down 0.75", "up 1", "down 1.5", "up 2"]);
  // Played from beat 12.2, it is 0.2 into its second pass, in step with the grid.
  const playing = play(loop, 1, 12.2);
  assert.ok(Math.abs(playing.position - 0.2) < 1e-9);
  assert.equal(snap(0.37, 0.25), 0.25);
});

test("aligned, an act after a length rounded down comes round to the start", () => {
  const recording = startRecording();
  record(recording, tap(true), 0);
  record(recording, tap(false), 0.1);
  record(recording, pad(true), 1.02);
  const loop = close(recording, 1.3, { grid: 0.25, beat: 1 })!;
  assert.equal(loop.length, 1);
  assert.deepEqual(loop.acts.map((a) => a.at), [0, 0, 0], "the pad at beat 1 is the next pass's start");
});

test("tempo: the sixteenth of the measure, and tap tempo from the run of taps", async () => {
  const { sixteenthOf, tapTempo, bpm } = await import("../web/sources/tempo.ts");
  assert.equal(sixteenthOf(0), 0);
  assert.equal(sixteenthOf(1.3), 5);
  assert.equal(sixteenthOf(4), 0, "the next measure");
  assert.equal(sixteenthOf(7.99), 15);
  assert.equal(tapTempo([0, 0.5]), undefined, "two taps are not enough");
  assert.equal(tapTempo([0, 0.5, 1]), 0.5);
  assert.equal(tapTempo([0, 0.5, 1, 10, 10.7]), undefined, "a long gap starts again");
  assert.ok(Math.abs(tapTempo([10, 10.7, 11.4, 12.1])! - 0.7) < 1e-9);
  assert.equal(bpm(0.5), 120);
});
