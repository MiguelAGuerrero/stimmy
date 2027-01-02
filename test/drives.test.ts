// What a state is said to drive (web/ui/drives.ts) is what plays in it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { chartRef, createScene, stepScene, type SceneDefinition } from "../src/scene/index.ts";
import { SCENES } from "../web/scenes/index.ts";
import { alike, drivenBy } from "../web/ui/drives.ts";
import { long } from "./long.ts";

const DT = 1 / 120;
const open = (name: string) => createScene(SCENES[name]!.scene as SceneDefinition, LIBRARY);
const driven = (name: string, entity: string) => {
  const { definition, racks } = open(name).entities[entity]!;
  const { by, any } = drivenBy(definition, racks);
  return { any, of: (on: string, state: string) => by.get(on)!.get(state)! };
};

test("drives: a state that moves a voice and shapes drives them, and one its copies are struck by", () => {
  const { of, any } = driven("kindling", "field");
  assert.deepEqual(of("", "ablaze").sounds, ["low", "air"]);
  assert.ok(of("", "ablaze").shapes.includes("glow"));
  assert.deepEqual(of("motes (path)", "alight").sounds, ["note"]);
  assert.deepEqual(of("motes (path)", "asleep"), { sounds: [], shapes: [] });
  assert.deepEqual(any, []);
});

test("drives: a component's own states drive what each of its copies has", () => {
  const { of, any } = driven("choir", "choir");
  const singing = of("singers (path)", "singing");
  assert.equal(singing.sounds.length, 6);
  assert.ok(singing.sounds.every((name) => name.endsWith(" joined")) && singing.shapes.includes("singers 1 singer 1 body 1 robe"));
  assert.ok(any.includes("singers 1 singer 1 body 1 led"), "a touch plays that one, whatever its state");
});

test("drives: Downbeat says which sounds join at each level, and the tap that drops is the drop's", () => {
  const { of, any } = driven("downbeat", "wheel");
  const joined = ["kick", "echo", "hats", "bass", "roll"].map((state) => of("", state).sounds.filter((name) => !["riser", "climbs"].includes(name)));
  assert.deepEqual(joined.map((all) => [...all].sort()), [["kick"], ["echo", "kick"], ["echo", "hat", "kick"], ["bass", "echo", "hat", "kick"], ["bass", "clap", "echo", "hat", "kick"]]);
  assert.ok(["boom", "crash", "lead"].every((name) => of("", "drop").sounds.includes(name) && !of("", "breath").sounds.includes(name)));
  assert.ok(!of("", "release").sounds.includes("riser"), "it needs building too");
  assert.deepEqual(any, ["touch"]);
});

test("drives: a state left as a number passes a line tells the sounds that ask the same", () => {
  const { of } = driven("orchard", "tree");
  assert.deepEqual(["rain", "sun", "wind"].map((state) => of("", state).sounds), [["drip", "drops"], ["beam"], ["gust"]]);
});

test("drives: a sound no state has a say in is any's", () => {
  assert.ok(driven("confluence", "field").any.includes("turn"));
});

long("drives: whatever is struck, as each is played, is struck in a state that says so", () => {
  // Taps all over, a run of them in time, then none.
  for (const [name, entity, seconds] of [["downbeat", "wheel", 27], ["resonance", "field", 14], ["orchard", "tree", 14], ["leap", "land", 10], ["morph", "shape", 10], ["confluence", "field", 6]] as const) {
    const world = open(name);
    const { definition, racks } = world.entities[entity]!;
    const { by, any } = drivenBy(definition, racks);
    const voices = Object.entries(definition.components!).filter(([, use]) => use.kind === "voice" && use.strikes !== undefined);
    const on = () => [...by].flatMap(([chart, states]) => [...states].filter(([id]) => world.entities[entity]!.state.nodes[chartRef(chart, id)]!.output > 0).map(([, drives]) => drives));
    // The states of the last few steps: an arrow is taken a step or two after what takes it.
    let lately = [on()];
    const struck: { voice: string; k: number }[] = [];
    for (let k = 0; k < seconds / DT; k++) {
      const beat = Math.floor((k - 60) / 60);
      const down = k >= 60 && (k - 60) % 60 < 6;
      const { events } = stepScene(world, down ? [{ input: "hit", value: 0.8, to: [entity], by: "one" }, { input: "tapAcross", value: Math.sin(beat * 2) * 0.2, to: [entity], by: "one" }, { input: "tapUp", value: Math.cos(beat * 3) * 0.2, to: [entity], by: "one" }] : [], DT);
      lately = [...lately.slice(-5), on()];
      for (const [voice, use] of voices) if (!any.includes(voice) && events.some((event) => use.strikes!.includes(event.name))) struck.push({ voice, k });
      while (struck.length > 0 && struck[0]!.k <= k - 3) {
        const { voice, k: at } = struck.shift()!;
        assert.ok(lately.some((states) => states.some(({ sounds }) => sounds.includes(voice))), `${name}: ${voice} at ${(at * DT).toFixed(2)}`);
      }
    }
  }
});

test("drives: many alike are said once", () => {
  assert.deepEqual(alike(["wheel 0", "wheel 1", "sky"], (name) => name).map(({ name }) => name), ["wheel ×2", "sky"]);
  assert.deepEqual(alike(["lamp 1"], (name) => name).map(({ name }) => name), ["lamp 1"]);
});
