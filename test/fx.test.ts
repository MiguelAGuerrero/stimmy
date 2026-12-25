import { test } from "node:test";
import assert from "node:assert/strict";
import { createActs, type Act } from "../web/acts.ts";
import { createHand } from "../web/ui/hand.ts";
import { createFx, due, dueTimed, endRepeat, endRepeats, ECHO_FEEDBACK, ECHO_GAP, ECHOES, echoColour, hear, passes, retune, rolling, ROLL, setRoll, waiting } from "../web/sources/fx.ts";
import { echoGenerator, rollGenerator } from "../web/sources/generate.ts";
import { advance, close, marksOf, play, record, reshape, rollOf, startRecording, type Loop } from "../web/sources/loop.ts";

const hold = (down: boolean, value?: number, owner = "pointer 1"): Act => ({ target: { entity: "circle", input: "hit" }, down, owner, ...(value === undefined ? {} : { value }) });
const pad = (down: boolean): Act => ({ target: { source: "sound:a" }, down, owner: "pad" });
const brief = (acts: readonly Act[]) => acts.map((a) => `${a.down ? "down" : "up"} ${a.owner}${a.down && a.value !== undefined ? ` ${a.value.toFixed(3)}` : ""}`);

test("echo: a tap comes again half a beat apart, weaker each time, until too weak to hear", () => {
  const fx = createFx();
  fx.echo = true;
  hear(fx, hold(true), 0);
  hear(fx, hold(false), 0.1);
  assert.deepEqual(brief(due(fx, ECHO_GAP)), [`down pointer 1 echo 1 ${ECHO_FEEDBACK.toFixed(3)}`]);
  assert.deepEqual(brief(due(fx, ECHO_GAP + 0.1)), ["up pointer 1 echo 1"]);
  const rest = due(fx, 100);
  assert.equal(rest.filter((a) => a.down).length, ECHOES - 1);
  assert.ok(rest.every((a) => a.effect === true));
  assert.equal(waiting(fx), 0);
});

test("echo: what an effect made is not echoed; a hold started under echo has its stops echoed even once echo is off", () => {
  const fx = createFx();
  fx.echo = true;
  hear(fx, { ...hold(true), effect: true }, 0);
  assert.equal(waiting(fx), 0);
  hear(fx, hold(true), 0);
  fx.echo = false;
  hear(fx, hold(false), 1);
  const acts = due(fx, 100);
  assert.equal(acts.filter((a) => !a.down).length, ECHOES, "every echoed start is let go");
});

test("echo: a pad's start echoes, its stop does not", () => {
  const fx = createFx();
  fx.echo = true;
  hear(fx, pad(true), 0);
  hear(fx, pad(false), 0.2);
  assert.ok(due(fx, 100).every((a) => a.down));
});

test("roll: a hold repeats on and off every quarter beat until let go; its changes of strength wait for the next on", () => {
  const fx = createFx();
  setRoll(fx, ROLL);
  hear(fx, hold(true, 0.8), 0);
  assert.deepEqual(brief(due(fx, ROLL / 2)), ["up pointer 1"]);
  assert.equal(passes(fx, hold(true, 0.5)), false, "held back while off");
  hear(fx, hold(true, 0.5), ROLL * 0.6);
  assert.deepEqual(brief(due(fx, ROLL)), ["down pointer 1 0.500"]);
  assert.equal(passes(fx, hold(true, 0.5)), true);
  hear(fx, hold(false), ROLL * 1.2);
  assert.deepEqual(due(fx, ROLL * 3), []);
});

test("roll: ending it while a hold is let go by the roll holds it down again", () => {
  const fx = createFx();
  setRoll(fx, ROLL);
  hear(fx, hold(true), 0);
  due(fx, ROLL / 2);
  assert.deepEqual(brief(setRoll(fx, undefined)), ["down pointer 1"]);
  assert.equal(fx.rolling.size, 0);
});

test("roll: a loop's acts are not repeated here (loops roll on their own)", () => {
  const fx = createFx();
  setRoll(fx, ROLL);
  hear(fx, hold(true, 1, "loop 1 pointer 1"), 0);
  assert.equal(fx.rolling.size, 0);
});

test("the gate holds an act back from the hand, yet listeners hear it", () => {
  const hand = createHand();
  const acts = createActs(hand, () => {});
  const heard: Act[] = [];
  acts.listen((act) => heard.push(act));
  acts.gate((act) => act.down === false);
  acts.apply(hold(true));
  assert.deepEqual(hand.read("circle", "hit"), []);
  assert.equal(heard.length, 1);
});

test("a loop never records what an effect made", () => {
  const recording = startRecording();
  record(recording, { ...hold(true), effect: true }, 0);
  assert.equal(close(recording, 1), undefined);
});

test("a loop roll repeats the next stretch from where it is, and slips back to where the loop would have been", () => {
  const loop: Loop = {
    acts: [
      { ...hold(true), at: 0.1 },
      { ...hold(false), at: 0.2 },
      { ...hold(true), at: 1.1 },
      { ...hold(false), at: 1.5 },
    ],
    length: 2,
    origin: 0,
  };
  const playing = play(loop, 1, 0);
  advance(playing, 1);
  const roll = rollOf(playing, 0.25, 1);
  assert.equal(roll.length, 0.25);
  // The hold from 1.1 to 1.5 is cut at the roll's end.
  assert.deepEqual(roll.acts.map((a) => `${a.down ? "down" : "up"} ${a.at.toFixed(2)}`), ["down 0.10", "up 0.25"]);
  reshape(playing, roll, 1);
  for (let i = 0; i < 6; i++) advance(playing, 0.1);
  reshape(playing, loop, 1.6);
  assert.ok(Math.abs(playing.position - 1.6) < 1e-9, "where the loop would have been");
});

test("stems: a muted stem's acts are not done, the rest play on; muting lets go of what it held there", async () => {
  const { silence, stemsOf } = await import("../web/sources/loop.ts");
  const loop: Loop = {
    acts: [
      { ...hold(true), at: 0.1 },
      { ...pad(true), at: 0.2 },
      { ...hold(false), at: 0.5 },
    ],
    length: 1,
    origin: 0,
  };
  assert.deepEqual(stemsOf(loop).map((t) => ("entity" in t ? t.input : t.source)), ["hit", "sound:a"]);
  const playing = play(loop, 1, 0);
  advance(playing, 0.15);
  assert.equal(playing.held.size, 1);
  const released = silence(playing, { entity: "circle", input: "hit" }, true);
  assert.deepEqual(brief(released), ["up loop 1 pointer 1"]);
  const next = advance(playing, 1);
  assert.deepEqual(next.map((a) => ("entity" in a.target ? a.target.input : a.target.source)), ["sound:a"]);
});

test("Echo Out: a loop's last beat echoes a beat apart, weaker each time; then nothing is pending", async () => {
  const { lastActs } = await import("../web/sources/loop.ts");
  const { echoOut, pending, ECHO_OUT_GAP } = await import("../web/sources/fx.ts");
  const loop: Loop = { acts: [{ ...hold(true), at: 0.5 }, { ...hold(false), at: 0.6 }, { ...hold(true), at: 1.5 }, { ...hold(false), at: 1.6 }], length: 2, origin: 0 };
  const playing = play(loop, 1, 0);
  advance(playing, 1.8);
  const last = lastActs(playing, 1, 10);
  assert.deepEqual(last.map((x) => `${x.act.down ? "down" : "up"} ${x.at.toFixed(1)}`), ["down 9.7", "up 9.8"]);
  const fx = createFx();
  echoOut(fx, last);
  assert.ok(pending(fx, "loop 1 "));
  assert.deepEqual(brief(due(fx, 9.7 + ECHO_OUT_GAP)), [`down loop 1 pointer 1 echo 1 ${ECHO_FEEDBACK.toFixed(3)}`]);
  due(fx, 100);
  assert.equal(pending(fx, "loop 1 "), false);
});

test("conditional trigs: marks given at close; each condition plays on its passes; a stop always plays", async () => {
  const { playsOn } = await import("../web/sources/loop.ts");
  const recording = startRecording();
  record(recording, hold(true), 0);
  record(recording, hold(true, 0.5), 0.05);
  record(recording, hold(false), 0.1);
  record(recording, pad(true), 0.5);
  const loop = close(recording, 1)!;
  assert.deepEqual(loop.acts.map((a) => a.mark), [0, 0, 0, 1]);
  const passes = (c: Parameters<typeof playsOn>[0]) => [0, 1, 2, 3, 4, 5, 6, 7].map((n) => (playsOn(c, n, 0, false) ? 1 : 0)).join("");
  assert.equal(passes("always"), "11111111");
  assert.equal(passes("1:2"), "10101010");
  assert.equal(passes("4th"), "00010001");
  assert.equal(passes("not1st"), "01111111");
  assert.equal(passes("fill"), "00000000");
  assert.equal(passes("half"), passes("half"), "seeded: the same every time");
  const half = passes("half");
  assert.ok(half.includes("1") && half.includes("0"));
  // In a loop: mark 0 on 1 of 2.
  const playing = play(loop, 1, 0);
  playing.conditions.set(0, "1:2");
  const names = (acts: readonly Act[]) => acts.map((a) => `${"entity" in a.target ? "hit" : "pad"} ${a.down ? "down" : "up"}`).join(",");
  assert.equal(names(advance(playing, 0.95)), "hit down,hit down,hit up,pad down");
  assert.equal(names(advance(playing, 0.1)), "", "into pass 1: the hold's start is skipped");
  assert.equal(names(advance(playing, 0.8)), "hit up,pad down", "pass 1: the hold's starts are skipped, its stop is not");
});

test("slices: each beat starts a slice that runs to the next, the last to the part's end; sources name them", async () => {
  const { slicesOf, parseSoundSource, sliceSource } = await import("../web/sources/slices.ts");
  const marks = [
    { word: "hit", at: 0.9, strength: 1 },
    { word: "hit", at: 0.1, strength: 1 },
    { word: "hit", at: 0.105, strength: 1 },
    { word: "note", start: 0.2, end: 0.6, strength: 1 },
    { word: "hit", at: 1.5, strength: 1 },
  ];
  assert.deepEqual(slicesOf(marks, { start: 0, end: 2 }), [{ start: 0.1, end: 0.9 }, { start: 0.9, end: 1.5 }, { start: 1.5, end: 2 }]);
  assert.deepEqual(slicesOf(marks, { start: 0.5, end: 1.2 }), [{ start: 0.9, end: 1.2 }], "within the part that plays");
  assert.deepEqual(parseSoundSource(sliceSource("abc", 2)), { id: "abc", slice: 2 });
  assert.deepEqual(parseSoundSource("sound:abc"), { id: "abc" });
  assert.equal(parseSoundSource("metronome"), undefined);
});

test("XY: across the pad, speeds in steps from half to double; a loop at a rate moves that much faster, and reshape puts it back in step", async () => {
  const { rateAt } = await import("../web/sources/loop.ts");
  assert.deepEqual([0, 0.3, 0.5, 0.7, 1].map(rateAt), [0.5, 0.75, 1, 1.5, 2]);
  const loop: Loop = { acts: [{ ...hold(true), at: 0.5 }, { ...hold(false), at: 0.6 }], length: 2, origin: 0 };
  const playing = play(loop, 1, 0);
  playing.rate = 2;
  assert.equal(advance(playing, 0.32).length, 2, "0.64 beats of the loop in 0.32 of the clock");
  reshape(playing, loop, 0.32);
  assert.ok(Math.abs(playing.position - 0.32) < 1e-9);
});

test("echo: each echo says which it is, and each further one is wetter and darker, never past the most", () => {
  const fx = createFx();
  fx.echo = true;
  hear(fx, hold(true), 0);
  const echoes = due(fx, 100).filter((a) => a.down);
  assert.deepEqual(echoes.map((a) => a.echo), echoes.map((_, i) => i + 1));
  assert.deepEqual(echoColour(0).wet, 0);
  for (let k = 1; k < 8; k++) {
    const [now, next] = [echoColour(k), echoColour(k + 1)];
    assert.ok(next.wet >= now.wet && next.wet <= 0.85 && now.wet > 0);
    assert.ok(next.cutoff < now.cutoff);
  }
});

test("given: each thing has its own roll and echo, and what is given nothing has none", () => {
  const fx = createFx();
  fx.given = (target) => ("entity" in target ? (target.entity === "circle" ? { after: echoGenerator(0.75, 0.35) } : undefined) : { held: rollGenerator(0.5) });
  hear(fx, { target: { entity: "circle", input: "hit" }, down: true, owner: "pad 1" }, 0);
  hear(fx, { target: { entity: "ring", input: "hit" }, down: true, owner: "pad 2" }, 0);
  const echoed = dueTimed(fx, 10);
  assert.deepEqual(echoed.map((m) => m.at), [0.75, 1.5]);
  assert.ok(echoed.every(({ act }) => "entity" in act.target && act.target.entity === "circle"));
  hear(fx, { target: { entity: "circle", input: "note" }, down: true, owner: "pad 1" }, 10);
  hear(fx, { target: { source: "sound:bell" }, down: true, owner: "pad" }, 10);
  assert.deepEqual(rolling(fx).map((t) => ("source" in t ? t.source : "")), ["sound:bell"]);
  const rolls = dueTimed(fx, 11).filter((m) => "source" in m.act.target).map((m) => m.at);
  assert.deepEqual(rolls, [10.5, 11]);
});

test("given: a loop's hit rolls until its next, changes rate as it goes, and stops with its loop", () => {
  const fx = createFx();
  let roll: number | undefined = 0.5;
  fx.given = () => (roll === undefined ? undefined : { held: rollGenerator(roll) });
  due(fx, 0);
  const hit = (slice: string): Act => ({ target: { source: `sound:a${slice}` }, down: true, owner: "loop 2 pad" });
  hear(fx, hit("#0"), 0);
  assert.equal(due(fx, 1).length, 2);
  hear(fx, hit("#1"), 1);
  assert.deepEqual(rolling(fx), [{ source: "sound:a#1" }], "the next slice takes over");
  roll = 0.25;
  assert.deepEqual(retune(fx), []);
  assert.equal(due(fx, 2).length, 4);
  endRepeats(fx, "loop 2 ");
  assert.equal(fx.rolling.size, 0);
  hear(fx, hit(""), 2);
  roll = undefined;
  retune(fx);
  assert.equal(fx.rolling.size, 0, "given no more");
});

test("given: a hold let go by its roll is handed back when the roll is taken off; its echoes keep the gap it started with", () => {
  const fx = createFx();
  let gap = 0.5;
  let roll: number | undefined = 1;
  fx.given = () => ({ ...(roll === undefined ? {} : { held: rollGenerator(roll) }), after: echoGenerator(gap, 0.2) });
  hear(fx, hold(true), 0);
  assert.equal(due(fx, 0.6).filter((a) => a.owner === "pointer 1" && !a.down).length, 1);
  roll = undefined;
  assert.deepEqual(brief(retune(fx)), ["down pointer 1"]);
  gap = 1;
  hear(fx, hold(false), 0.7);
  assert.deepEqual(dueTimed(fx, 5).map((m) => [m.at, m.act.down]), [[1.2, false]]);
});

test("roll kept on one zone: only what it lets through repeats, and a sound's roll ends when its finger lifts", () => {
  const fx = createFx();
  fx.given = (target) => ("source" in target && target.source === "sound:kick" ? { held: rollGenerator() } : undefined);
  hear(fx, { target: { source: "sound:kick" }, down: true, owner: "pad" }, 0);
  hear(fx, { target: { source: "sound:snare" }, down: true, owner: "pad" }, 0);
  assert.equal(fx.rolling.size, 1);
  // A sound gives no release: it would repeat until the roll stops.
  const until = (end: number) => {
    const acts: Act[] = [];
    for (let t = 0; t <= end; t += ROLL / 8) acts.push(...due(fx, t));
    return acts;
  };
  assert.ok(until(ROLL * 2).some((act) => "source" in act.target && act.target.source === "sound:kick" && act.down));
  endRepeat(fx, { source: "sound:kick" }, "pad");
  assert.equal(fx.rolling.size, 0);
  assert.deepEqual(until(ROLL * 4), []);
});

test("a loop's ring marks every hit of a sound, though a sound gives no stop", () => {
  const hit = (at: number) => ({ ...pad(true), at });
  assert.deepEqual(marksOf([hit(0), hit(1), hit(3)], 4).map((m) => m.from), [0, 0.25, 0.75]);
});

test("lined: what is held repeats on the beat's own lines, however it was pressed", () => {
  const fx = createFx();
  fx.lined = true;
  fx.given = () => ({ held: rollGenerator(0.25) });
  due(fx, 1);
  hear(fx, { target: { entity: "circle", input: "note" }, down: true, owner: "pad 1" }, 1.06);
  const on = dueTimed(fx, 2.01).filter(({ act }) => act.down).map(({ at }) => at);
  assert.deepEqual(on, [1.25, 1.5, 1.75, 2]);
});

test("the clock moved: echoes still to come keep their place in time", async () => {
  const { moveClock } = await import("../web/sources/fx.ts");
  const fx = createFx();
  fx.echo = true;
  due(fx, 1);
  hear(fx, { target: { entity: "circle", input: "hit" }, down: true, owner: "pad 1" }, 1);
  // Half a beat on is a quarter beat of one twice as long.
  moveClock(fx, 1, 2, 4);
  assert.equal(due(fx, 5.1).length, 0);
  assert.equal(dueTimed(fx, 5.6)[0]!.at, 5.5);
});
