import { test } from "node:test";
import assert from "node:assert/strict";
import { createActs, type Act } from "../web/acts.ts";
import { createHand, type Hand } from "../web/ui/hand.ts";
import { advance, asPlayFades, close, fitBars, resize, letGo, marksOf, play, record, setDecay, SHORTEST_LOOP, startRecording } from "../web/sources/loop.ts";

const tap = (down: boolean, owner = "pointer 1"): Act => ({ target: { entity: "circle", input: "hit" }, down, owner });
const pad = (down: boolean): Act => ({ target: { source: "sound:a" }, down, owner: "pad" });
const brief = (acts: readonly Act[]) => acts.map((a) => `${"entity" in a.target ? a.target.input : a.target.source} ${a.down ? "down" : "up"} ${a.owner}`);

const strongest = (hand: Hand) => Math.max(0, ...hand.read("circle", "hit").map((hold) => hold.value));

test("acts are applied and heard; the hand's holds are acts", () => {
  const hand = createHand();
  const started: string[] = [];
  const acts = createActs(hand, (name, down) => started.push(`${name} ${down}`));
  const heard: Act[] = [];
  acts.listen((act) => heard.push(act));
  acts.hand.set("circle", "hit", "pointer 1", true);
  acts.apply(pad(true));
  assert.equal(strongest(hand), 1);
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
  assert.equal(strongest(hand), 0.4);
  acts.hand.set("circle", "hit", "key j", true);
  assert.equal(strongest(hand), 1, "the strongest holder");
  acts.hand.set("circle", "hit", "key j", false);
  acts.hand.set("circle", "hit", "pointer 1", false);
  hand.read("circle", "hit");
  // A soft tap that starts and ends between two reads still reads at its strength, once.
  acts.hand.set("circle", "hit", "pointer 2", true, 0.3);
  acts.hand.set("circle", "hit", "pointer 2", false);
  assert.equal(strongest(hand), 0.3);
  assert.equal(strongest(hand), 0);

  const recording = startRecording();
  record(recording, { ...tap(true), value: 0.4 }, 0);
  record(recording, tap(false), 0.1);
  const playing = play(close(recording, 1)!, 1);
  const [down] = advance(playing, 0.01);
  assert.equal(down!.value, 0.4);
  acts.apply(down!);
  assert.equal(strongest(hand), 0.4);
});

test("a strength from a touch's properties: terms added, kept within 0 and 1", async () => {
  const { strengthOf } = await import("../web/bindings.ts");
  const { measureTouch } = await import("../web/ui/gestures.ts");
  const strength = [{ of: "centre", from: 0.4, to: 1 }];
  assert.equal(strengthOf(undefined, {}), 1, "no strength: always full");
  const entity = { x: 100, y: 100, reach: 50 };
  const middle = measureTouch({ landed: { x: 100, y: 100 }, entity });
  assert.deepEqual(middle, { centre: 1 });
  assert.equal(strengthOf(strength, middle), 1);
  assert.ok(Math.abs(strengthOf(strength, measureTouch({ landed: { x: 150, y: 100 }, entity })) - 0.4) < 1e-9, "at the edge, soft");
  assert.equal(strengthOf([{ of: "centre", from: 1, to: 3 }], middle), 1, "never past 1");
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
  assert.equal(strongest(hand), 0.4);
  for (const act of advance(playing, 0.2)) acts.apply(act);
  assert.equal(strongest(hand), 0.8);
});

test("the adaptive grid: each beat chooses the plainest grid its taps fit", async () => {
  const { alignAdaptive } = await import("../web/sources/tempo.ts");
  const tol = 0.06;
  const all = (n: number) => Array.from({ length: n }, () => true);
  // Eighths, a little off: 1/8.
  let r = alignAdaptive([0.02, 0.47], all(2), tol);
  assert.deepEqual(r.times, [0, 0.5]);
  assert.equal(r.grids.get(0), "1/8");
  // A tap on a sixteenth needs 1/16, for that beat only.
  r = alignAdaptive([1.01, 1.27, 2.03, 2.52], all(4), tol);
  assert.deepEqual(r.times, [1, 1.25, 2, 2.5]);
  assert.equal(r.grids.get(1), "1/16");
  assert.equal(r.grids.get(2), "1/8");
  // Three even taps: triplets, exactly a third apart in ticks.
  r = alignAdaptive([3, 3.35, 3.65], all(3), tol);
  assert.equal(r.grids.get(3), "1/3");
  assert.deepEqual(r.times, [3, 40 / 12, 44 / 12]);
  // A tap far from every line stays where it was played.
  r = alignAdaptive([4, 4.13], all(2), tol);
  assert.deepEqual(r.times, [4, 4.13]);
  // A tap just before a beat is that beat's, early.
  r = alignAdaptive([4.97], all(1), tol);
  assert.deepEqual(r.times, [5]);
  // A release does not choose the grid; it follows its beat's.
  r = alignAdaptive([6, 6.26], [true, false], tol);
  assert.equal(r.grids.get(6), "1/8");
  assert.deepEqual(r.times, [6, 6.26], "a release far from the beat's eighths stays");
});

test("aligned: acts placed on the shared clock, the length in whole beats, play keeps the clock's phase", async () => {
  const { alignAdaptive } = await import("../web/sources/tempo.ts");
  const align = { place: (times: readonly number[], votes: readonly boolean[]) => alignAdaptive(times, votes, 0.06), beat: 1 };
  const recording = startRecording();
  record(recording, tap(true), 10.02);
  record(recording, tap(false), 10.07);
  record(recording, tap(true), 10.73);
  record(recording, tap(false), 10.8);
  record(recording, tap(true), 11.48);
  const loop = close(recording, 12.2, align)!;
  assert.equal(loop.origin, 10);
  assert.equal(loop.length, 2, "2.2 beats rounds to 2");
  assert.deepEqual(loop.acts.map((a) => `${a.down ? "down" : "up"} ${+a.at.toFixed(4)}`), ["down 0", "up 0.07", "down 0.75", "up 0.75", "down 1.5", "up 2"]);
  assert.equal(loop.grids?.get(0), "1/16");
  assert.equal(loop.grids?.get(1), "1/8");
  const playing = play(loop, 1, 12.2);
  assert.ok(Math.abs(playing.position - 0.2) < 1e-9, "0.2 into its second pass, in step with the clock");
});

test("aligned, an act after a length rounded down comes round to the start", async () => {
  const { alignAdaptive } = await import("../web/sources/tempo.ts");
  const recording = startRecording();
  record(recording, tap(true), 0);
  record(recording, tap(false), 0.1);
  record(recording, pad(true), 1.02);
  const loop = close(recording, 1.3, { place: (t, v) => alignAdaptive(t, v, 0.06), beat: 1 })!;
  assert.equal(loop.length, 1);
  assert.deepEqual(loop.acts.map((a) => +a.at.toFixed(4)), [0, 0, 0.1], "the pad at beat 1 is the next pass's start");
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

test("a fading loop gives each pass weaker, and ends by itself, letting go of what it holds", async () => {
  const { play: playLoop, advance: step, setDecay: fadeBy, levelOf, FADED } = await import("../web/sources/loop.ts");
  const tap = { target: { entity: "circle", input: "hit" }, owner: "touch" };
  const loop = { acts: [{ ...tap, down: true, value: 0.8, at: 0 }, { ...tap, down: false, at: 0.5 }], length: 1, origin: 0 };
  const p = playLoop(loop, 1);
  fadeBy(p, 0.5);
  const first = step(p, 0.25).filter((a) => a.down);
  assert.equal(first[0]!.value, 0.8, "the first pass at full strength");
  step(p, 0.9); // round once: pass 1
  const second = step(p, 0.1);
  assert.ok(second.length === 0 || second.every((a) => !a.down));
  assert.equal(levelOf(p), 0.5);
  // On round: the start of pass 1 was given at half.
  const p2 = playLoop(loop, 2);
  fadeBy(p2, 0.5);
  const round = step(p2, 1.1).filter((a) => a.down);
  assert.deepEqual(round.map((a) => a.value), [0.8, 0.4]);
  // Faded below FADED: it ends, and gives nothing more.
  const p3 = playLoop({ ...loop, acts: [{ ...tap, down: true, at: 0.9 }] }, 3);
  fadeBy(p3, 0.9);
  step(p3, 0.95); // holds at 0.9
  const last = step(p3, 0.1); // round: 0.1 < FADED? 0.1 > 0.05, so once more
  assert.equal(p3.faded, false, `level ${levelOf(p3)} is above ${FADED}`);
  step(p3, 0.9);
  const end = step(p3, 0.2);
  assert.equal(p3.faded, true);
  assert.ok(end.some((a) => !a.down && "entity" in a.target), "what it held is let go");
  assert.deepEqual(step(p3, 1), []);
  void last;
  // Set again, it is whole again.
  fadeBy(p, 0.1);
  assert.equal(levelOf(p), 1);
});

test("halving plays a loop's first half; doubling brings back the rest, then the recording again", async () => {
  const { resize, windowOf, SHORTEST_LOOP } = await import("../web/sources/loop.ts");
  const hit = { target: { entity: "circle", input: "hit" }, owner: "touch" };
  const note = { target: { entity: "circle", input: "note" }, owner: "touch" };
  const loop = {
    acts: [
      { ...hit, down: true, at: 0 }, { ...hit, down: false, at: 0.1 },
      { ...note, down: true, at: 1 },
      { ...hit, down: true, at: 2.5 }, { ...hit, down: false, at: 2.6 },
      { ...note, down: false, at: 3 },
    ],
    length: 4,
    origin: 10,
  };
  const half = resize(loop, 0.5)!;
  assert.equal(half.length, 2);
  assert.equal(half.origin, 10, "on the same clock");
  assert.deepEqual(half.acts.map((a) => [(a.target as { input: string }).input, a.down, a.at]), [["hit", true, 0], ["hit", false, 0.1], ["note", true, 1], ["note", false, 2]], "the hold cut at the end is let go there");
  const quarter = resize(half, 0.5)!;
  assert.deepEqual(quarter.acts.map((a) => [(a.target as { input: string }).input, a.down, a.at]), [["hit", true, 0], ["hit", false, 0.1]]);
  const back = resize(resize(quarter, 2)!, 2)!;
  assert.equal(back.length, 4);
  assert.deepEqual(back.acts, loop.acts, "doubled back, the whole recording");
  const twice = resize(back, 2)!;
  assert.equal(twice.length, 8);
  assert.equal(twice.acts.length, 12, "past the recording, the recording again");
  assert.equal(twice.acts[6]!.at, 4);
  // Limits: never shorter than SHORTEST_LOOP, never longer than four times what it was made from.
  assert.equal(resize({ ...loop, length: SHORTEST_LOOP, made: { acts: loop.acts, length: 4 } }, 0.5), undefined);
  assert.equal(resize(resize(twice, 2)!, 2), undefined, "16 beats is four times 4");
  // A beat's grid follows its beat round.
  const made = { acts: [], length: 2, grids: new Map([[1, "1/16"]]) };
  assert.deepEqual([...windowOf(made, 4).grids!], [[1, "1/16"], [3, "1/16"]]);
});

test("strict: every start lands on its beat's grid however far off; a release far from a line stays", async () => {
  const { alignAdaptive } = await import("../web/sources/tempo.ts");
  // 4.13 is far from every eighth: left as played before, now on the nearest line.
  let r = alignAdaptive([4, 4.13], [true, true], 0.06, true);
  assert.ok(r.times.every((t) => Number.isInteger(t * 12)), "on whole ticks");
  assert.notEqual(r.times[1], 4, "not onto the hit before it");
  assert.equal(r.times[1], 4.25, "the nearest line of the grid nearest it: a sixteenth");
  // A release keeps the old rule: only when close.
  r = alignAdaptive([6, 6.26], [true, false], 0.06, true);
  assert.deepEqual(r.times, [6, 6.26]);
});

test("whole bars: a long loop rounds to the nearest bar, dropping the pattern played again past the end", async () => {
  const { alignAdaptive } = await import("../web/sources/tempo.ts");
  const align = { place: (t: readonly number[], v: readonly boolean[]) => alignAdaptive(t, v, 0.06, true), beat: 1, bar: 4 };
  const recording = startRecording();
  for (const b of [0, 1, 2, 3, 4]) {
    record(recording, tap(true), b);
    record(recording, tap(false), b + 0.1);
  }
  // Let go late: five beats, a bar and a beat.
  const loop = close(recording, 5.2, align)!;
  assert.equal(loop.length, 4);
  assert.deepEqual(loop.acts.filter((a) => a.down).map((a) => a.at), [0, 1, 2, 3], "the fifth hit is the pattern again, and goes");
  // Let go early: seven beats is two bars, the end silent.
  const r2 = startRecording();
  record(r2, pad(true), 0);
  record(r2, pad(true), 3);
  assert.equal(close(r2, 7, align)!.length, 8);
});

test("whole bars: a hold past a shortened end is let go there", () => {
  const loop = fitBars({ origin: 0, length: 5, acts: [
    { ...pad(true), at: 0, mark: 0 },
    { ...tap(true), at: 3, mark: 1 },
    { ...tap(true), at: 4.5, mark: 1 },
    { ...tap(false), at: 4.8, mark: 1 },
  ] }, 4);
  assert.equal(loop.length, 4);
  assert.deepEqual(loop.acts.map((a) => `${a.down ? "down" : "up"} ${a.at}`), ["down 0", "down 3", "up 4"], "its change past the end goes, its stop is at the end");
});

test("whole bars: a loop of 1 or 2 beats repeats to fill a bar, and ½ brings it back", () => {
  const short = { origin: 0, length: 2, acts: [{ ...pad(true), at: 0, mark: 0 }, { ...pad(true), at: 1, mark: 1 }] };
  const loop = fitBars(short, 4);
  assert.equal(loop.length, 4);
  assert.deepEqual(loop.acts.map((a) => a.at), [0, 1, 2, 3]);
  const halved = resize(loop, 0.5)!;
  assert.equal(halved.length, 2);
  assert.deepEqual(halved.acts.map((a) => a.at), [0, 1]);
  // Three beats is no part of a bar: it becomes one, its last beat silent.
  assert.equal(fitBars({ ...short, length: 3 }, 4).length, 4);
});

test("a sound pressed twice in a loop is two marks, and both land on the grid", async () => {
  const { alignAdaptive } = await import("../web/sources/tempo.ts");
  const align = { place: (t: readonly number[], v: readonly boolean[]) => alignAdaptive(t, v, 0.06, true), beat: 1, bar: 4 };
  const recording = startRecording();
  record(recording, pad(true), 0);
  record(recording, pad(true), 1.93);
  const loop = close(recording, 4, align)!;
  assert.deepEqual(loop.acts.map((a) => [a.at, a.mark]), [[0, 0], [2, 1]]);
});

test("where a touch landed is kept by a loop, and given again; its stop, landing nowhere, still ends it", () => {
  const hand = createHand();
  const acts = createActs(hand, () => {});
  const recording = startRecording();
  let now = 0;
  acts.listen((act) => record(recording, act, now));
  acts.hand.set("circle", "hit", "pad 1", true, 1, { x: 40, y: -10 });
  now = 0.2;
  acts.hand.set("circle", "hit", "pad 1", false);
  hand.read("circle", "hit");
  const playing = play(close(recording, 2)!, 1, 2);
  for (const act of advance(playing, 0.1)) acts.apply(act);
  assert.deepEqual(hand.read("circle", "hit").map((hold) => hold.place), [{ x: 40, y: -10 }]);
  for (const act of advance(playing, 0.3)) acts.apply(act);
  assert.equal(hand.isHeld("circle", "hit"), false);
});

test("as Play fades out, loops and effects start softer, then loops start nothing; stops and the person's own acts are left alone", () => {
  const hit: Act = { target: { source: "sound:a" }, down: true, owner: "loop 1 pad", value: 0.8 };
  assert.equal(asPlayFades(hit, 1), hit, "in Play, as it is");
  assert.equal(asPlayFades(hit, 0.5)?.value, 0.4);
  assert.equal(asPlayFades(hit, 0), undefined);
  const stop: Act = { target: { entity: "circle", input: "expression" }, down: false, owner: "loop 1 pointer 1" };
  assert.equal(asPlayFades(stop, 0), stop, "nothing stays held");
  const key: Act = { target: { entity: "circle", input: "hit" }, down: true, owner: "key f" };
  assert.equal(asPlayFades(key, 0), key);
  assert.equal(asPlayFades({ ...hit, owner: "pad echo 1", effect: true }, 0.5)?.value, 0.4, "an echo of the pad fades too");
});

test("a loop the XY pad fades lasts: silent, letting go of what it holds, and whole again when put back", () => {
  const tap = { target: { entity: "circle", input: "hit" }, owner: "touch" };
  const p = play({ acts: [{ ...tap, down: true, value: 1, at: 0.9 }], length: 1, origin: 0 }, 1);
  p.lasts = true;
  setDecay(p, 0.9);
  advance(p, 0.95);
  advance(p, 0.1);
  advance(p, 0.9);
  const silent = advance(p, 0.2);
  assert.equal(p.faded, false, "it is not to be removed");
  assert.ok(silent.some((a) => !a.down), "what it held is let go");
  for (let i = 0; i < 20; i++) assert.deepEqual(advance(p, 0.5), [], "it gives nothing");
  setDecay(p, 0);
  p.lasts = false;
  assert.ok([...advance(p, 0.6), ...advance(p, 0.6)].some((a) => a.down && a.value === 1));
});
