// The piece six scenes are pictures of (web/scenes/score.ts, docs/visual-grammar.md):
// the same in each, on the beat, and a crowd that lands where its chord says.
import { test } from "node:test";
import assert from "node:assert/strict";

Object.assign(globalThis, { location: { search: "", href: "http://localhost/" }, localStorage: { getItem: () => null, setItem: () => {} } });
const { BUILT_IN } = await import("../web/scenes/index.ts");
const { CHANGED, CHORDS, FIGURE } = await import("../web/scenes/score.ts");
const { LIBRARY } = await import("../src/library/index.ts");
const { createScene, stepScene } = await import("../src/scene/index.ts");
type Signal = import("../src/scene/index.ts").Signal;

const SIX = ["rings", "arms", "chase", "strands", "canon", "measure"];
const TICK = 1 / 120;
/** Run for so many beats: what it announces, at which beat, and what `each` step sees. */
function play(name: string, beats: number, given: (beat: number) => Signal[] = () => [], each: (beat: number, read: (node: string) => number) => void = () => {}) {
  const world = createScene(BUILT_IN[name]!.scene, LIBRARY);
  const read = (node: string) => world.entities.piece!.state.nodes[node]!.output;
  const told: { name: string; beat: number }[] = [];
  while (world.beat.at < beats) {
    for (const { name: event } of stepScene(world, given(world.beat.at), TICK).events) told.push({ name: event, beat: world.beat.at });
    each(world.beat.at, read);
  }
  return told;
}

for (const name of SIX) test(`${name}: the piece, as written, each note on its beat`, () => {
  const told = play(name, 15.9).filter((it) => it.name.endsWith("lands"));
  const due = [0, 1, 2, 3].flatMap((bar) => [
    { part: "ground", beat: 4 * bar }, { part: "middle", beat: 4 * bar }, { part: "middle", beat: 4 * bar + 2 },
    ...(bar === 3 ? CHANGED : FIGURE).map(([at]) => ({ part: "lead", beat: 4 * bar + at })),
  ]);
  assert.equal(told.length, due.length);
  for (const { part, beat } of due) assert.ok(told.some((it) => it.name === `${part} lands` && it.beat >= beat - 1e-6 && it.beat < beat + 0.05), `${part} at ${beat}`);
});

test("a chord is there on its bar line, and the last goes home", () => {
  const at = new Map<number, { hue: number; tense: number }>();
  play("arms", 33, undefined, (beat, read) => { const whole = Math.floor(beat); if (whole % 8 === 0 && !at.has(whole)) at.set(whole, { hue: read("hue"), tense: read("tense") }); });
  for (const [k, beat] of [0, 8, 16, 24, 32].entries()) {
    const chord = CHORDS[k % CHORDS.length]!;
    assert.ok(Math.abs(at.get(beat)!.hue - chord.hue) < 0.5 && Math.abs(at.get(beat)!.tense - chord.tense) < 0.01, `beat ${beat}: ${JSON.stringify(at.get(beat))}`);
  }
});

test("chase: roaming inside the bar, all in the chord's figure on its first beat", () => {
  type Read = (node: string) => number;
  const places = (read: Read, what: string) => Array.from({ length: 27 }, (_, k) => [read(`pack ${k + 1} ${what}X`), read(`pack ${k + 1} ${what}Y`)] as const);
  const off = (seen: ReturnType<typeof places>, figure: ReturnType<typeof places>) => Math.max(...seen.map(([x, y], k) => Math.hypot(x - figure[k]![0], y - figure[k]![1])));
  const on: number[] = [];
  let between = 0;
  // Where a bar called them to, as it ended: the next has a figure of its own.
  let called: ReturnType<typeof places> = [];
  play("chase", 24.5, undefined, (beat, read) => {
    if (beat % 4 > 3.95) called = places(read, "fig");
    if (beat > 7 && beat % 4 < 0.02) on.push(off(places(read, "seen"), called));
    if (beat > 8 && beat % 4 > 2.4 && beat % 4 < 2.6) between = Math.max(between, off(places(read, "seen"), places(read, "fig")));
  });
  assert.ok(on.length >= 4 && Math.max(...on) < 2, `on the line, ${on}`);
  assert.ok(between > 40, `between, ${between}`);
});

test("a touch sounds at once, as a note of the chord there is", () => {
  const tones: number[] = [];
  const told = play("canon", 10, (beat) => (beat > 9.3 && beat < 9.5 ? [{ input: "hit", value: 0.8, to: ["piece"] }, { input: "tapUp", value: 0.2, to: ["piece"] }] : []), (beat, read) => { if (beat > 9.4) tones.push(read("tapTone")); });
  const touch = told.find((it) => it.name === "touched");
  assert.ok(touch !== undefined && touch.beat < 9.35);
  assert.ok(CHORDS[1]!.notes.some((note) => (tones.at(-1)! - note) % 12 === 0), `${tones.at(-1)}`);
});
