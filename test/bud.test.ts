// Bud, the rhythm game (docs/rhythm-game.md): played in time it is won, played
// badly it is lost, and what is between is told apart.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene, type Signal } from "../src/scene/index.ts";
import { BUILT_IN } from "../web/scenes/index.ts";
import { written } from "../web/scenes/lines.ts";
import { createLandings } from "../web/landings.ts";
import { useInputs } from "../web/vocabulary.ts";

const DT = 1 / 120;
const MOODS = ["asleep", "hum", "skip", "dance", "storm", "morning"];

/** Wakes it, then touches each ring `off` seconds from when it is due, unless `skips` it; a hold for `keeps` of its length. Until `until`, or `seconds` at most. */
function played({ off = () => 0, skips = () => false, keeps = 1, mash = false, seconds, until }: { off?: (k: number) => number; skips?: (k: number) => boolean; keeps?: number; mash?: boolean; seconds: number; until?: string }) {
  const world = createScene(BUILT_IN.bud!.scene, LIBRARY);
  const read = (node: string) => world.entities.face!.state.nodes[node]!.output;
  const due: { at: number; beats: number; k: number }[] = [];
  const count: Record<string, number> = {};
  const moods: string[] = [];
  let [cues, down, up] = [0, 0, 0];
  for (let k = 0; k < seconds / DT; k++) {
    const t = k * DT;
    const press = (lasts: number) => { down = t; up = t + lasts; };
    if (k === 60 || (mash && t > 4 && k % 18 === 0)) press(0.06);
    const next = due[0];
    if (!mash && next !== undefined && read("beat") >= next.at + off(next.k) * read("pace")) {
      due.shift();
      if (!skips(next.k)) press(next.beats > 0 ? (keeps * next.beats) / read("pace") + 0.03 : 0.06);
    }
    // A finger's touch is a tap for a quarter of a second, then a hold in its place.
    const signals: Signal[] = t < up ? [{ input: t - down < 0.25 ? "hit" : "note", value: 0.8, to: ["flower"], by: "one" }] : [];
    for (const event of stepScene(world, signals, DT).events) {
      if (event.entity !== "face") continue;
      count[event.name] = (count[event.name] ?? 0) + 1;
      if (event.name === "cue") due.push({ at: event.values.due!, beats: event.values.beats!, k: cues++ });
      if (event.name === "mood") moods.push(MOODS[Math.round(event.values.mood! * 7 - 1)]!);
    }
    if (until !== undefined && moods.at(-1) === until) break;
  }
  return { read, count, moods };
}

test("bud: every ring touched in time, all four parts are gone through to a morning of three stars", () => {
  const { read, count, moods } = played({ seconds: 70, until: "morning" });
  assert.deepEqual(moods, ["hum", "skip", "dance", "storm", "morning"]);
  assert.equal(count.slipped, undefined);
  assert.equal(read("stars"), 3);
  assert.ok(count.chimed! > 10, "it glows, and what is played then chimes");
});

test("bud: a tap a little early or late still counts, for less", () => {
  const near = played({ seconds: 18 });
  const wide = played({ seconds: 18, off: (k) => (k % 2 === 0 ? 0.13 : -0.09) });
  assert.equal(wide.count.slipped, undefined);
  assert.ok(wide.read("petals") > 1 && wide.read("petals") < 0.75 * near.read("petals"), `${wide.read("petals")} of ${near.read("petals")}`);
});

test("bud: missed, petals fold; and nothing played, it falls asleep", () => {
  const some = played({ seconds: 18, skips: (k) => k % 3 === 2 });
  assert.ok(some.read("petals") < 0.6 * played({ seconds: 18 }).read("petals"));
  assert.ok(some.read("run") < 3);
  assert.deepEqual(played({ seconds: 14, skips: () => true }).moods, ["hum", "asleep"]);
});

test("bud: tapping all the time wins nothing, and a hold let go early is a slip", () => {
  const { read, count } = played({ seconds: 25, mash: true });
  assert.ok(read("petals") < 4, `${read("petals")}`);
  assert.ok(count.slipped! > 20);
  assert.ok(played({ seconds: 14, keeps: 0.3 }).count.slipped! >= 1);
});

test("a line is worked out as its formula says, and remembers", () => {
  const nodes = written({ n: "was(n) + 1", odd: "n % 2 == 1 and not (n > 5)", kept: "keep(n, odd, -1)" });
  const definition = { components: {}, properties: {}, nodes, links: [], exposes: { properties: [], events: {} } };
  const world = createScene({ entities: { one: { definition, racks: [], position: { x: 0, y: 0 } } } }, LIBRARY);
  const kept: number[] = [];
  for (let k = 0; k < 8; k++) {
    stepScene(world, [], DT);
    kept.push(world.entities.one!.state.nodes.kept!.output);
  }
  assert.deepEqual(kept, [1, 1, 3, 3, 5, 5, 5, 5]);
  assert.throws(() => written({ n: "tan(n)" }), /cannot/);
});

test("bud: a finger that lands before the last has lifted is a tap of its own, during a hold too", () => {
  const world = createScene(BUILT_IN.bud!.scene, LIBRARY);
  useInputs(world.inputs);
  const landed = createLandings(world);
  let slips = 0;
  // Well into the count-in's end, where nothing is asked: each landing is a slip.
  const fingers = [[0.5, 0.56, "one"], [4.2, 4.6, "one"], [4.3, 4.5, "two"], [4.55, 4.7, "three"]] as const;
  for (let k = 0; k < 5 / DT; k++) {
    const t = k * DT;
    const signals = fingers.filter(([from, to]) => t >= from && t < to).map(([from, , by]): Signal => ({ input: t - from < 0.25 ? "hit" : "note", value: 0.8, to: ["flower"], by }));
    for (const event of stepScene(world, landed(signals), DT).events) if (event.name === "slipped" && t < 4.7) slips++;
  }
  assert.ok(slips >= 2, `${slips}`);
});
