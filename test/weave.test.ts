// Weave (web/scenes/weave.ts, docs/visual-grammar.md): two instruments that
// know nothing of each other.
import { test } from "node:test";
import assert from "node:assert/strict";

Object.assign(globalThis, { location: { search: "", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem: () => {} } });
const { BUILT_IN } = await import("../web/scenes/index.ts");
const { APART, CLOSE, LOWEST } = await import("../web/scenes/weave.ts");
const { FINGER_FAR, LIBRARY } = await import("../src/library/index.ts");
const { createScene, stepScene } = await import("../src/scene/index.ts");
type Signal = import("../src/scene/index.ts").Signal;

interface Touch { readonly from: number; readonly to: number; readonly at: readonly [x: number, y: number]; readonly ends?: readonly [x: number, y: number] }
function play(seconds: number, touches: readonly Touch[], seen?: (read: (node: string) => number, at: number) => void) {
  const world = createScene(BUILT_IN.weave!.scene, LIBRARY);
  const read = (node: string) => world.entities.patterns!.state.nodes[node]!.output;
  const heard: { name: string; at: number }[] = [];
  for (let k = 0; k < seconds * 120; k++) {
    const now = k / 120;
    const touch = touches.find((it) => now >= it.from && now < it.to);
    const signals: Signal[] = [];
    const give = (input: string, value: number) => signals.push({ input, value, to: ["patterns"] });
    if (touch !== undefined) {
      const [x, y] = touch.at;
      give(now - touch.from < 0.25 ? "hit" : "note", 0.8);
      give("tapAcross", x / FINGER_FAR);
      give("tapUp", -y / FINGER_FAR);
      if (touch.ends !== undefined) {
        // There before it lifts, as a careful hand is.
        const gone = Math.min(1, (now - touch.from) / (touch.to - touch.from - 0.2));
        give("finger", 1);
        give("fingerAcross", (x + (touch.ends[0] - x) * gone) / FINGER_FAR);
        give("fingerUp", -(y + (touch.ends[1] - y) * gone) / FINGER_FAR);
      }
    }
    for (const { name } of stepScene(world, signals, 1 / 120).events) heard.push({ name, at: now });
    seen?.(read, now);
  }
  return { read, heard };
}
const tap = (from: number, x: number, y: number): Touch => ({ from, to: from + 0.1, at: [x, y] });
const pull = (from: number, at: readonly [number, number], ends: readonly [number, number]): Touch => ({ from, to: from + 1, at, ends });
const noteOf = (gap: number) => LOWEST + 12 * Math.log2(APART / gap);

test("weave: nothing until it is touched; a tap is ripples, and a pull threads, heard once let go", () => {
  assert.deepEqual(play(3, []).heard, []);
  const { read, heard } = play(3, [tap(0.5, -40, -100), pull(1, [0, 120], [96, 120])]);
  assert.deepEqual(heard.map(({ name }) => name), ["struck 1", "struck 4"]);
  assert.ok(heard[0]!.at < 0.65 && heard[1]!.at >= 1.99);
  assert.deepEqual([read("x0"), read("y0"), read("x3"), read("y3")].map(Math.round), [-40, -100, 0, 120]);
});

test("weave: how close its lines are is its note, exactly", () => {
  for (const [far, gap] of [[96, 32], [48, 16], [64, 64 / 3], [120, 40], [180, 60]] as const) {
    const { read } = play(2.2, [pull(0.5, [-100, 120], [far - 100, 120])]);
    assert.ok(Math.abs(read("gap3") - gap) < 0.01, `${read("gap3")}`);
    assert.ok(Math.abs(read("tone3") - noteOf(gap)) < 0.01, `${read("tone3")}, ${noteOf(gap)}`);
  }
  for (const gap of [CLOSE, 20, 24, 28, 40, 48, APART]) {
    const { read } = play(2.2, [tap(0.2, 0, 0), pull(0.5, [100, 0], [(100 * gap) / 32, 0])]);
    assert.ok(Math.abs(read("tone0") - noteOf(gap)) < 0.01, `${gap}: ${read("tone0")}`);
  }
});

test("weave: pulled round its heart, clockwise, it sharpens and brightens, its note as it was", () => {
  const { read } = play(3, [tap(0.5, 0, 0), pull(1, [80, 0], [0, 80])]);
  assert.ok(read("sharp0") > 0.8 && read("bright0") > 3000);
  assert.ok(Math.abs(read("tone0") - noteOf(32)) < 0.01);
});

test("weave: neither reads the other: ripples are the same with threads over them and without", () => {
  const [alone, over] = [[], [pull(3, [0, 200], [60, 200])]].map((more) => play(6, [tap(0.5, 0, 0), pull(1, [80, 0], [60, 20]), ...more]));
  for (const what of ["x0", "y0", "gap0", "sharp0", "light0", "tone0", "on0"]) assert.equal(alone!.read(what), over!.read(what), what);
  assert.deepEqual(alone!.heard, over!.heard.filter(({ name }) => name === "struck 1"));
});

test("weave: a crossing goes along one curve, and how many curves there are is the ratio of the two", () => {
  const curves = (far: number) => {
    const all = new Set<number>();
    play(12, [tap(0.5, 0, -60), pull(1, [0, 120], [far, 120])], (read, at) => {
      if (at < 4) return;
      // Ring i crosses thread j where its distance out less the thread's across is this, wherever along both that is.
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) all.add(Math.round((i + read("on0")) * read("gap0") - (j + read("on3")) * read("gap3")));
    });
    // Within one spacing of the ripples.
    const [first] = all;
    return new Set([...all].map((it) => (((it - first! + 1) % 32) + 32) % 32 >> 1)).size;
  };
  const [unison, octave, fifth, tritone] = [96, 48, 64, 96 / Math.SQRT2].map(curves);
  assert.ok(unison! <= 2 && octave! <= 3 && fifth! <= 5 && tritone! > fifth!, `${unison} ${octave} ${fifth} ${tritone}`);
});

test("weave: left alone it dies away, and there is nothing again", () => {
  const { read } = play(130, [tap(0.5, 0, 0), pull(1, [0, 160], [90, 160])]);
  assert.deepEqual([read("light0"), read("light3")], [0, 0]);
  assert.ok(read("none") > 0.99);
});

const { perform } = await import("../web/performed.ts");
const { createHand } = await import("../web/ui/hand.ts");
/** The scene as its performance plays it, through a hand's own signals. */
function performed(seconds: number, stopped = Infinity) {
  const { scene, performance } = BUILT_IN.weavePlayed!;
  const world = createScene(scene, LIBRARY);
  const hand = createHand();
  const player = perform(performance!, hand, () => ({ scale: 1, reach: 400 }));
  const read = (node: string) => world.entities.patterns!.state.nodes[node]!.output;
  const heard: { name: string; at: number; tones: number[] }[] = [];
  for (let k = 0; k < seconds * 120; k++) {
    if (k === stopped * 120) player.stop();
    player.step(1 / 120);
    const signals: Signal[] = [];
    for (const input of ["hit", "note", "drag"]) for (const { value, place, way } of hand.read("patterns", input)) {
      signals.push(...(input === "drag" ? [{ input: "finger", value: 1 }, { input: "fingerAcross", value: way!.at!.x / FINGER_FAR }, { input: "fingerUp", value: -way!.at!.y / FINGER_FAR }] : [{ input, value }, { input: "tapAcross", value: place!.x / FINGER_FAR }, { input: "tapUp", value: -place!.y / FINGER_FAR }]).map((it) => ({ ...it, to: ["patterns"] })));
    }
    for (const { name } of stepScene(world, signals, 1 / 120).events) heard.push({ name, at: k / 120, tones: [0, 1, 3].map((it) => read(`tone${it}`)) });
  }
  return { read, heard };
}
test("weave, played: its tune is the notes written, on the beat, and it ends with all three alike", () => {
  const { read, heard } = performed(61);
  const tune = heard.filter(({ name, at }) => name === "struck 4" && at < 16);
  assert.deepEqual(tune.map(({ tones }) => +(tones[2]! - 60).toFixed(1)), [0, 12, 7, 3.9, 5, 7, 3.9, 2, 0]);
  for (const { at } of tune) assert.ok(Math.abs(at / 0.75 - Math.round(at / 0.75)) < 0.06, `${at}`);
  assert.deepEqual(["gap0", "gap1", "gap3"].map((it) => +read(it).toFixed(2)), [32, 32, 32]);
  assert.deepEqual(["sharp0", "sharp1", "sharp3"].map(read), [0, 0, 0]);
});
test("weave, played: stopped, it does nothing more", () => {
  assert.equal(performed(20, 5).heard.filter(({ at }) => at > 5.1).length, 0);
});
