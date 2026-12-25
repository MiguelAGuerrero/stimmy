// Sculpt (web/scenes/sculpt.ts, docs/visual-grammar.md): hands shape a figure,
// and what is heard is read off it.
import { test } from "node:test";
import assert from "node:assert/strict";

Object.assign(globalThis, { location: { search: "", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem: () => {} } });
const { BUILT_IN } = await import("../web/scenes/index.ts");
const { FINGER_FAR, LIBRARY } = await import("../src/library/index.ts");
const { createScene, stepScene } = await import("../src/scene/index.ts");
type Signal = import("../src/scene/index.ts").Signal;

const TICK = 1 / 120;
const PETALS = 16;
interface Touch { readonly from: number; readonly to: number; readonly at: readonly [x: number, y: number]; readonly ends?: readonly [x: number, y: number] }
/** Run for so long under these touches, as a hand gives them: what sounds, at which beat and note. */
function play(name: string, seconds: number, touches: readonly Touch[] = []) {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const read = (node: string) => world.entities.figure!.state.nodes[node]!.output;
  const heard: { name: string; beat: number; note: number; petal: number }[] = [];
  for (let k = 0; k < seconds * 120; k++) {
    const now = k * TICK;
    const touch = touches.find((it) => now >= it.from && now < it.to);
    const signals: Signal[] = [];
    const give = (input: string, value: number) => signals.push({ input, value, to: ["figure"] });
    if (touch !== undefined) {
      const [x, y] = touch.at;
      give(now - touch.from < 0.25 ? "hit" : "note", 0.8);
      give("tapAcross", x / FINGER_FAR);
      give("tapUp", -y / FINGER_FAR);
      if (touch.ends !== undefined) {
        const gone = (now - touch.from) / (touch.to - touch.from);
        give("finger", 1);
        give("fingerAcross", (x + (touch.ends[0] - x) * gone) / FINGER_FAR);
        give("fingerUp", -(y + (touch.ends[1] - y) * gone) / FINGER_FAR);
      }
    }
    for (const { name: event } of stepScene(world, signals, TICK).events) heard.push({ name: event, beat: world.beat.at, note: read("tone"), petal: read("at16") });
  }
  return { heard, read, tune: heard.filter((it) => it.name === "plays"), of: (what: string) => Array.from({ length: PETALS }, (_, k) => read(`${what}${k}`)) };
}
/** Where a petal is, so far out. */
const petal = (k: number, far: number) => [far * Math.sin((k / PETALS) * 2 * Math.PI), -far * Math.cos((k / PETALS) * 2 * Math.PI)] as const;
const tap = (k: number, far: number, from: number): Touch => ({ from, to: from + 0.1, at: petal(k, far) });
const CARELESS: readonly Touch[] = [
  { from: 0.4, to: 0.5, at: [37, 91] }, { from: 0.83, to: 0.93, at: [-88, -41] }, { from: 1.3, to: 2.4, at: [120, 30], ends: [-70, 95] },
  { from: 2.71, to: 2.8, at: [-14, 77] }, { from: 3.2, to: 6.1, at: [-60, 20] }, { from: 6.6, to: 7.3, at: [-110, -90], ends: [60, -61] }, { from: 7.9, to: 8, at: [71, -23] },
];
const open = (all: number[]) => all.flatMap((it, k) => (it > 0.5 ? [k] : []));

for (const name of ["sculpt", "sculptFree"]) test(`${name}: left alone, there is nothing, and nothing is heard`, () => {
  const { heard, of } = play(name, 8);
  assert.deepEqual([heard, open(of("open"))], [[], []]);
});

test("a tap is one note, heard at once, and then as the light passes it; another is a rest", () => {
  const { tune, heard, of } = play("sculpt", 5, [tap(4, 100, 0.4)]);
  assert.deepEqual(open(of("open")), [4]);
  assert.ok(heard[0]!.name === "felt" && heard[0]!.beat < 0.7);
  assert.ok(tune.length === 2 && tune.every((it) => it.petal === 4 && Math.abs((it.beat % 4) - 1) < 0.02), JSON.stringify(tune));
  assert.ok(!heard.some((it) => it.name === "ground" || it.name === "chorded"), "with nothing added to it");
  assert.deepEqual(play("sculpt", 6, [tap(4, 100, 0.4), tap(4, 100, 1.4)]).of("open").filter((it) => it > 0.5), []);
});

test("the further out it is touched, the higher the note", () => {
  const notes = [70, 95, 120, 145].map((far) => play("sculpt", 4, [tap(4, far, 0.4)]).tune.at(-1)!.note);
  assert.ok(notes.every((it, k) => k === 0 || it > notes[k - 1]!), notes.join(" "));
});

test("a drag draws petals out, which rest on rings, those beside one another near", () => {
  const drawn = play("sculpt", 6, [{ from: 0.4, to: 2.6, at: petal(3, 70), ends: petal(7, 150) }]);
  const opened = open(drawn.of("open"));
  assert.ok(opened.length >= 4, opened.join(" "));
  const rings = drawn.of("long").map((it) => (it - 64) / 11);
  for (const k of opened) {
    assert.ok(Math.abs(rings[k]! - Math.round(rings[k]!)) < 0.25, `petal ${k} at ${rings[k]}`);
    if (opened.includes(k + 1)) assert.ok(Math.abs(rings[k]! - rings[k + 1]!) < 4.1, `petal ${k} by the next`);
  }
});

test("a hold is a chord, even from nothing; held on it goes from home, and let go comes back on a half bar", () => {
  const hold = (to: number): Touch => ({ from: 0.4, to, at: [60, 0] });
  const short = play("sculpt", 0.9, [hold(9)]);
  assert.ok(short.heard.some((it) => it.name === "chorded") && short.read("chord") === 0);
  const [on, far] = [play("sculpt", 2, [hold(9)]), play("sculpt", 6, [hold(9)])];
  assert.ok(on.read("tense") > 0.1 && far.read("tense") > on.read("tense") + 0.4);
  assert.ok(far.read("wentOn0") > 0.9 && Math.abs(far.read("left0Of1") - 3.86) < 0.1, "home is still to be seen");
  const { heard, read } = play("sculpt", 9, [hold(4)]);
  const home = heard.filter((it) => it.name === "home");
  assert.equal(home.length, 1);
  assert.ok(home[0]!.beat % 2 < 0.02 && read("chord") === 0 && Math.abs(read("tense")) < 0.02 && read("wentOn0") < 0.05);
});

test("three notes bring out the chord, its corners each pointing to its note", () => {
  const two = [tap(0, 100, 0.4), tap(5, 100, 0.8)];
  assert.ok(play("sculpt", 4, two).read("chordOn") < 0.01);
  const { read } = play("sculpt", 4, [...two, tap(10, 100, 1.2)]);
  assert.ok(read("chordOn") > 0.95);
  for (const [c, tone] of ["groundTone", "thirdTone", "fifthTone"].entries()) {
    const points = ((Math.atan2(read(`cornerX${c}`), -read(`cornerY${c}`)) / (2 * Math.PI)) * 12 + 12) % 12;
    assert.ok(Math.abs(((points - read(tone) + 126) % 12) - 6) < 0.1, `corner ${c} at ${points}, its note ${read(tone)}`);
  }
});

test("a tap in the middle puts what was made round it, to be played over, and with nothing made takes it in again", () => {
  const made = [tap(2, 90, 0.4), tap(7, 110, 0.8)];
  const middle = (from: number): Touch => ({ from, to: from + 0.1, at: [5, 5] });
  const round = play("sculpt", 6, [...made, middle(1.4)]);
  assert.deepEqual([open(round.of("open")), open(round.of("roundOpen"))], [[], [2, 7]]);
  assert.ok(round.heard.some((it) => it.name === "follows"));
  const back = play("sculpt", 6, [...made, middle(1.4), middle(2.4)]);
  assert.deepEqual([open(back.of("open")), open(back.of("roundOpen"))], [[2, 7], []]);
  assert.ok(Math.abs(back.of("long")[7]! - round.of("roundLong")[7]!) < 2);
});

test("nothing comes of time alone: a figure left is the same figure", () => {
  const [soon, late] = [play("sculpt", 6, CARELESS.slice(0, 4)), play("sculpt", 30, CARELESS.slice(0, 4))];
  assert.deepEqual(open(late.of("open")), open(soon.of("open")));
  for (const [k, long] of late.of("long").entries()) assert.ok(!open(late.of("open")).includes(k) || Math.abs(long - soon.of("long")[k]!) < 3, `petal ${k}`);
});

test("careless hands keep time with the rules, and not without", () => {
  const on = (name: string) => { const { tune } = play(name, 10, CARELESS); return tune.filter(({ beat }) => (beat * 4) % 1 < 0.08).length / tune.length; };
  assert.equal(on("sculpt"), 1);
  assert.ok(on("sculptFree") < 0.6);
});
