// Reed (web/scenes/reed.ts, docs/visual-grammar.md): one instrument whose hand
// says two things only, whether it sounds and which note.
import { test } from "node:test";
import assert from "node:assert/strict";

Object.assign(globalThis, { location: { search: "", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem: () => {} } });
const { BUILT_IN } = await import("../web/scenes/index.ts");
const { EACH, LOWEST, NOTES, TURN } = await import("../web/scenes/reed.ts");
const { BEAT } = await import("../web/scenes/reed-played.ts");
const { perform } = await import("../web/performed.ts");
const { FINGER_FAR, LIBRARY } = await import("../src/library/index.ts");
const { createScene, stepScene } = await import("../src/scene/index.ts");
type Signal = import("../src/scene/index.ts").Signal;

const SCALE = [0, 2, 4, 5, 7, 9, 11, 12];
const heightOf = (note: number) => EACH * ((NOTES - 1) / 2 - note);
interface Press { readonly at: number; readonly lasts: number; readonly note: number; readonly to?: number; readonly across?: number; readonly hard?: number }

/** Each change of what sounds, in order: the note, or nothing for a rest. */
function play(seconds: number, presses: readonly Press[]) {
  const world = createScene(BUILT_IN.reed!.scene, LIBRARY);
  const read = (node: string) => world.entities.reed!.state.nodes[node]!.output;
  const changes: { note: number | undefined; at: number }[] = [];
  let [loudest, quietest] = [0, 1];
  for (let k = 0; k < seconds * 120; k++) {
    const now = k / 120;
    const press = presses.find((it) => now >= it.at && now < it.at + it.lasts);
    const signals: Signal[] = [];
    const give = (input: string, value: number) => signals.push({ input, value, to: ["reed"] });
    if (press !== undefined) {
      const { at, lasts, note, to = note, across = 60, hard = 0.7 } = press;
      give(now - at < 0.25 ? "hit" : "note", hard);
      give("tapAcross", across / FINGER_FAR);
      give("tapUp", -heightOf(note) / FINGER_FAR);
      if (to !== note) {
        give("finger", 1);
        give("fingerAcross", across / FINGER_FAR);
        give("fingerUp", -heightOf(note + ((to - note) * (now - at)) / lasts) / FINGER_FAR);
      }
    }
    stepScene(world, signals, 1 / 120);
    if (read("changes") > 0) changes.push({ note: read("begins") > 0 ? read("tone") : undefined, at: now });
    if (press !== undefined && now > press.at + press.lasts - 0.05) [loudest, quietest] = [Math.max(loudest, read("loud")), Math.min(quietest, read("loud"))];
  }
  return { read, changes, loudest, quietest };
}

test("reed: silent until it is pressed; each height is a note of the scale, and lifted it stops", () => {
  assert.deepEqual(play(2, []).changes, []);
  const { changes } = play(5, SCALE.map((_, note) => ({ at: 0.5 + note * 0.5, lasts: 0.4, note })));
  assert.deepEqual(changes.map(({ note }) => note), SCALE.flatMap((up) => [LOWEST + up, undefined]));
});

test("reed: a slide goes through every note between, with no rest", () => {
  const { changes } = play(4, [{ at: 0.5, lasts: 3, note: 0, to: 7 }]);
  assert.deepEqual(changes.map(({ note }) => note), [...SCALE.map((up) => LOWEST + up), undefined]);
});

test("reed: nothing else about a touch changes anything: not where across, nor how hard", () => {
  const of = (across: number, hard: number) => {
    const { changes, loudest, quietest } = play(2, [{ at: 0.5, lasts: 1, note: 3, across, hard }]);
    return { changes, loudest, quietest };
  };
  assert.deepEqual(of(-150, 0.2), of(150, 1));
});

test("reed: a note is a turn, an octave the shape on itself, and what was played keeps its turn as it goes out", () => {
  const { read } = play(3, [{ at: 0.5, lasts: 0.3, note: 0 }, { at: 1, lasts: 0.3, note: 4 }, { at: 1.5, lasts: 0.3, note: 7 }]);
  // The newest first, a beginning and an end by turns.
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((k) => read(`on${k}`)), [0, 1, 0, 1, 0, 1]);
  assert.deepEqual([1, 3, 5].map((k) => read(`way${k}`)), [12 * TURN, 7 * TURN, 0]);
  assert.equal((12 * TURN * 3) % 360, 0);
  const between = [read("ago3") - read("ago1"), read("ago5") - read("ago3")];
  for (const seconds of between) assert.ok(Math.abs(seconds - 0.5) < 0.01, `${seconds}`);
});

test("reed, played: the tune is the notes written, on the beat, and stopped it does nothing more", () => {
  const { scene, performance } = BUILT_IN.reedPlayed!;
  const run = (seconds: number, stops = Infinity) => {
    const world = createScene(scene, LIBRARY);
    const given = new Map<string, Signal>();
    const hand = {
      set(on: string, input: string, _owner: string, held: boolean, hard: number, at?: { x: number; y: number }) {
        given.delete(input);
        if (held) given.set(input, { input, value: hard, to: [on] });
        if (held && at !== undefined) place = at;
      },
    };
    let place = { x: 0, y: 0 };
    const player = perform(performance!, hand as never, () => ({ scale: 1, reach: FINGER_FAR }));
    const begun: { note: number; at: number }[] = [];
    for (let k = 0; k < seconds * 120; k++) {
      if (k === Math.round(stops * 120)) player.stop();
      player.step(1 / 120);
      const signals = [...given.values(), { input: "tapAcross", value: place.x / FINGER_FAR, to: ["reed"] }, { input: "tapUp", value: -place.y / FINGER_FAR, to: ["reed"] }];
      stepScene(world, signals, 1 / 120);
      const node = (name: string) => world.entities.reed!.state.nodes[name]!.output;
      if (node("begins") > 0) begun.push({ note: SCALE.indexOf(node("tone") - LOWEST), at: k / 120 / BEAT });
    }
    return begun;
  };
  const begun = run(20);
  assert.deepEqual(begun.map(({ note }) => note), [2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2, 2, 1, 1, 2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2, 1, 0, 0]);
  for (const { at } of begun.slice(0, 12)) assert.ok(Math.abs(at - Math.round(at)) < 0.06, `${at}`);
  assert.equal(run(20, 3).length, 4);
});
