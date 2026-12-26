// Overtone (web/scenes/overtone.ts, docs/visual-grammar.md): one instrument,
// with guardrails and without.
import { test } from "node:test";
import assert from "node:assert/strict";

Object.assign(globalThis, { location: { search: "", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem: () => {} } });
const { BUILT_IN } = await import("../web/scenes/index.ts");
const { FINGER_FAR, LIBRARY } = await import("../src/library/index.ts");
const { createScene, stepScene } = await import("../src/scene/index.ts");
type Signal = import("../src/scene/index.ts").Signal;

interface Touch { readonly from: number; readonly to: number; readonly at: readonly [x: number, y: number]; readonly ends?: readonly [x: number, y: number] }
function play(name: string, seconds: number, touches: readonly Touch[]) {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const read = (node: string) => world.entities.bodies!.state.nodes[node]!.output;
  const heard: { name: string; at: number }[] = [];
  for (let k = 0; k < seconds * 120; k++) {
    const now = k / 120;
    const touch = touches.find((it) => now >= it.from && now < it.to);
    const signals: Signal[] = [];
    const give = (input: string, value: number) => signals.push({ input, value, to: ["bodies"] });
    if (touch !== undefined) {
      const [x, y] = touch.at;
      give(now - touch.from < 0.25 ? "hit" : "note", 0.8);
      give("tapAcross", x / FINGER_FAR);
      give("tapUp", -y / FINGER_FAR);
      if (touch.ends !== undefined) {
        // There before it lifts, as a careful hand is.
        const gone = Math.min(1, (now - touch.from) / (touch.to - touch.from - 0.5));
        give("finger", 1);
        give("fingerAcross", (x + (touch.ends[0] - x) * gone) / FINGER_FAR);
        give("fingerUp", -(y + (touch.ends[1] - y) * gone) / FINGER_FAR);
      }
    }
    for (const { name: event } of stepScene(world, signals, 1 / 120).events) heard.push({ name: event, at: now });
  }
  return { read, heard };
}
const tap = (from: number, x: number, y: number): Touch => ({ from, to: from + 0.1, at: [x, y] });
const drag = (from: number, to: number, at: readonly [number, number], ends: readonly [number, number]): Touch => ({ from, to, at, ends });
/** How large a body of so many waves is. */
const size = (waves: number) => 42 + 10 * (waves - 4);
const BOTH = ["overtone", "overtoneGuided"];

for (const name of BOTH) {
  test(`${name}: nothing, until it is touched; then one body, one note`, () => {
    assert.deepEqual(play(name, 4, []).heard, []);
    const { read, heard } = play(name, 4, [tap(0.5, 40, 30)]);
    assert.deepEqual([read("alive0"), read("alive1"), heard.length], [1, 0, 1]);
    assert.ok(Math.abs(read("tone0") - (36 + 12 * Math.log2(6))) < 0.01);
  });
  test(`${name}: touched so far from its middle, it has so many waves, and is heard as that overtone`, () => {
    for (const waves of [4, 5, 8, 9, 12]) {
      const { read } = play(name, 3, [tap(0.5, 0, 0), tap(1.2, size(waves), 0)]);
      // Past where it can be touched, it is another body.
      if (size(waves) > size(6) + 26) continue;
      assert.equal(read("count0"), waves);
      assert.ok(Math.abs(read("tone0") - (36 + 12 * Math.log2(waves))) < 0.02, `${read("tone0")}`);
    }
  });
  test(`${name}: drawn in to nothing, it is gone`, () => {
    assert.equal(play(name, 4, [tap(0.5, 0, 0), drag(1, 2.5, [62, 0], [4, 0])]).read("alive0"), 0);
  });
}

test("with guardrails it rests at whole waves, and without where it was left", () => {
  const between = [tap(0.5, 0, 0), tap(1.2, size(7.4), 0)];
  assert.equal(play("overtoneGuided", 4, between).read("waves0"), 7);
  const { read } = play("overtone", 4, between);
  assert.ok(Math.abs(read("waves0") - 7.4) < 0.02 && read("deep0") < play("overtoneGuided", 4, between).read("deep0"));
});

/** One body; another by it, laid on it; and the first drawn to so many waves. */
const laid = (waves: number): Touch[] => [tap(0.5, -60, -60), tap(1.2, -60 + size(8), -60), tap(2.2, 60, 110), drag(3, 5, [60, 110], [-60, -60]), tap(6.5, -60 + size(waves), -60)];

test("with guardrails one laid on another comes to a form that fits it, and without it shivers", () => {
  // Nine waves over six, which are far from fitting eight or ten.
  const [free, guided] = BOTH.map((name) => play(name, 10, [tap(0.5, 0, 0), tap(1.5, 100, 180), tap(2.2, 100 + size(8), 180), drag(3, 5, [100, 180], [0, 0]), tap(6.2, size(7) + 3, 0)]).read);
  assert.ok(guided!("clash01") < 0.46, `guided ${guided!("count0")} ${guided!("count1")}`);
  assert.ok(free!("clash01") > 0.6 && free!("uneasy01") > 0.2, `free ${free!("waves0")} ${free!("waves1")} ${free!("clash01")}`);
});

test("without guardrails a hand can come to all that it can with them", () => {
  for (const waves of [8, 9, 10]) {
    const [free, guided] = BOTH.map((name) => play(name, 12, laid(waves)));
    for (const what of ["waves0", "waves1", "x0", "y0", "x1", "y1", "size0", "size1", "tone0", "tone1", "light0", "light1", "deep0", "deep1", "clash01", "joined01"])
      // Places in pixels, to one.
      assert.ok(Math.abs(free!.read(what) - guided!.read(what)) < (/^[xy]/.test(what) ? 1 : 0.05), `${waves} waves, ${what}: ${free!.read(what)}, ${guided!.read(what)}`);
    const told = (it: typeof free) => it!.heard.map(({ name }) => name);
    assert.deepEqual(told(free), told(guided));
    for (const [k, { at }] of free!.heard.entries()) assert.ok(Math.abs(at - guided!.heard[k]!.at) < 0.1);
  }
});

test("two that fit make a third between them: as many points as crests that meet", () => {
  const { read, heard } = play("overtone", 9, laid(10));
  assert.deepEqual([read("count0"), read("count1"), read("shares01")], [10, 6, 2]);
  assert.ok(heard.some((it) => it.name === "met"));
});

test("a wave from one is answered by what fits it, when it gets there", () => {
  const { heard } = play("overtone", 7, [tap(0.5, -100, -100), tap(2, 100, 100), tap(4.4, -100, -100)]);
  const answer = heard.find((it) => it.name === "struck 2" && it.at > 4.4);
  assert.ok(answer !== undefined && answer.at > 5 && answer.at < 8, JSON.stringify(heard));
});

test("what shivers most is what is roughest to hear", () => {
  // Sethares' curve, for six partials.
  const rough = (a: number, b: number) => {
    let sum = 0;
    for (let i = 1; i <= 6; i++) for (let j = 1; j <= 6; j++) {
      const [x, y] = [65.4 * a * i, 65.4 * b * j];
      const s = 0.24 / (0.0207 * Math.min(x, y) + 18.96);
      sum += 0.88 ** (i + j - 2) * (Math.exp(-3.51 * s * Math.abs(x - y)) - Math.exp(-5.75 * s * Math.abs(x - y)));
    }
    return sum;
  };
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const pairs = Array.from({ length: 9 }, (_, i) => i + 4).flatMap((a) => Array.from({ length: 12 - a }, (_, i) => [a, a + 1 + i] as const));
  const clash = ([a, b]: readonly [number, number]) => Math.min(1, Math.max(0, ((a * b) / gcd(a, b) ** 2 - 20) / 52));
  const mean = (all: number[]) => all.reduce((x, y) => x + y, 0) / all.length;
  const [still, shivers] = [pairs.filter((it) => clash(it) < 0.1), pairs.filter((it) => clash(it) > 0.9)].map((it) => mean(it.map(([a, b]) => rough(a, b))));
  assert.ok(shivers! > still! * 1.3, `${still} still, ${shivers} shivering`);
});
