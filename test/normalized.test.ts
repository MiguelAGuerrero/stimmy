// Every motion takes its inputs on one scale, 0 to 1, however they are
// given: half as strong an input moves it half as far, so one can be swapped
// for another without retuning. Linking picks where each shape goes in
// (`useOf`), so each is tried as it is linked.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, step, type Patch } from "../src/core/index.ts";
import { LIBRARY } from "../src/library/index.ts";
import { buildNodes, type NodeDefinition, type Shape } from "../src/scene/index.ts";
import { remembers } from "../web/ui/history.ts";
import { MOTIONS, useOf } from "../web/ui/links.ts";

const dt = 1 / 60;
/** What a source gives at step `i`, `s` strong: a tap one step, a hold a second, a build-up rising over one. */
const SOURCES: Readonly<Record<string, { shape: Shape; at: (i: number, s: number) => number }>> = {
  tap: { shape: "moment", at: (i, s) => (i === 6 ? s : 0) },
  hold: { shape: "span", at: (i, s) => (i >= 6 && i < 66 ? s : 0) },
  "build-up": { shape: "level", at: (i, s) => (i >= 6 && i < 66 ? (s * (i - 5)) / 60 : 0) },
};

/** The farthest `behaviour`'s output goes in four seconds, played by `source`, `s` strong. */
function reach(use: { behaviour: string; in?: object; knobs?: object }, source: string, s: number, output: string): number {
  const nodes = { x: { expression: use.behaviour, ...(use.in ? { in: use.in } : {}), ...(use.knobs ? { knobs: use.knobs } : {}) } as NodeDefinition };
  const patch: Patch = { properties: {}, nodes: buildNodes(nodes, LIBRARY), links: [] };
  const state = createState(patch);
  let most = 0;
  for (let i = 0; i < 240; i++) {
    step(patch, state, { given: SOURCES[source]!.at(i, s) }, dt);
    most = Math.max(most, Math.abs(state.nodes[`x.${output}`]!.output));
  }
  return most;
}

test("half as strong an input moves a motion half as far, whichever input it is", () => {
  // Breathes hears nothing, and what lands on the beat only that; a swing and a ramp hear when they are played and a tint whether a line is passed, a state whether it was played enough, not how strongly; what goes to the finger, or to a touch, hears where it is, what flies off, which way it was flicked, and leads and draws, when it is tapped. A memory says how many, when, how long or where; only its strength is how strongly.
  const heard = MOTIONS.filter((motion) => !["breathes", "beatCurve", "swing", "tint", "ramp", "state", "followsFinger", "looksAtFinger", "goesToTouch", "fliesOff", "leads", "draws"].includes(motion) && (remembers(motion) === undefined || motion.endsWith("Strength")));
  for (const [source, { shape }] of Object.entries(SOURCES)) {
    const uses = [useOf({ kind: "input", input: "given", shape }, {})!, ...heard.map((motion) => useOf({ kind: "motion", motion, by: "given", shape }, {})!)];
    for (const use of uses) {
      // A pulse is struck as a beat lands: a build-up lands at almost nothing.
      if ((use.behaviour === "pulse" || use.behaviour === "tapStrength") && source === "build-up") continue;
      const output = Object.keys(LIBRARY.expressions![use.behaviour]!.outputs).at(use.behaviour === "drives" ? 1 : 0)!;
      const full = reach(use, source, 1, output);
      assert.ok(full > 0, `${use.behaviour} hears a ${source}`);
      for (const s of [0.5, 0.25]) assert.ok(Math.abs(reach(use, source, s, output) - s * full) < 0.002, `${use.behaviour} by a ${source} at ${s}: ${reach(use, source, s, output)} of ${full}`);
    }
  }
});

test("a pulse is never struck harder than full", () => {
  const use = { behaviour: "pulse", in: { beat: "given" } };
  assert.ok(Math.abs(reach(use, "tap", 3, "amount") - reach(use, "tap", 1, "amount")) < 1e-9);
});
