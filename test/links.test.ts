// Linking in two touches (web/ui/links.ts, docs/mockups/links.html).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { instantiate, withProperty, type EntityDefinition } from "../src/scene/index.ts";
import { toggled } from "../web/ui/motion-picker.ts";
import { byRecent, followSizes, found, link, linksOn, motionsByPlayer, movedOnWhole, movesOn, soundInput, toMove, toSet, unlink, useOf, usualProperties, withAmount } from "../web/ui/links.ts";
import type { Knob } from "../web/ui/entity-graph.ts";

const size: Knob = { property: "disc.radius", component: "disc", label: "size", type: "length", rest: 80, min: 0, max: 1000 };
const colour: Knob = { property: "disc.fill.l", channels: ["disc.fill.l", "disc.fill.c", "disc.fill.h"], component: "disc", label: "colour", type: "colour", rest: 0.8, rests: [0.8, 0.09, 258] };
const glow: Knob = { property: "glow.strength", component: "glow", label: "brightness", type: "amount", rest: 0, min: 0, max: 1 };
const knobs = [size, colour, glow];
const definition: EntityDefinition = {
  properties: {},
  components: { disc: { kind: "disc" }, glow: { kind: "glow", parent: "disc" } } as EntityDefinition["components"],
  exposes: { properties: [], events: {} },
  nodes: {},
  links: [],
};
const defaults = { moment: "hit", span: "note" };

test("a whole shape: breathing moves its size and the glow hung on it; a tint, its colour", () => {
  assert.deepEqual(usualProperties("breathes", "disc", "disc", knobs, [{ component: "glow", kind: "glow" }]).map((k) => k.property), ["disc.radius", "glow.strength"]);
  assert.deepEqual(usualProperties("pulse", "disc", "disc", knobs, []).map((k) => k.property), ["disc.radius"]);
  assert.deepEqual(usualProperties("tint", "disc", "disc", knobs, []).map((k) => k.property), ["disc.fill.l"]);
  assert.deepEqual(usualProperties("tremble", "glow", "glow", knobs, []).map((k) => k.property), ["glow.strength"], "no spread knob given: its first");
});

test("starting amounts: breathing a fifth of a size, a little of anything else; a colour mixes toward red the short way", () => {
  assert.deepEqual(movesOn("breathes", size), [{ to: "disc.radius", scale: 16 }]);
  assert.deepEqual(movesOn("breathes", glow), [{ to: "glow.strength", scale: 0.08 }]);
  const red = movesOn("tint", colour);
  assert.equal(red[2]!.toward, 389.23, "from a blue hue of 258, through purple");
  assert.deepEqual(movesOn("swing", colour), [{ to: "disc.fill.h" }]);
});

test("an input plays by its shape: a beat pulses, a hold swells, a level is followed; a sound by its own input", () => {
  assert.deepEqual(useOf({ kind: "input", input: "hit", shape: "moment" }, defaults), { behaviour: "pulse", in: { beat: "hit" } });
  assert.deepEqual(useOf({ kind: "input", input: "note", shape: "span" }, defaults), { behaviour: "swell", in: { hold: "note" } });
  assert.deepEqual(useOf({ kind: "input", input: "mod", shape: "level" }, defaults), { behaviour: "follows", in: { value: "mod" } });
  assert.deepEqual(useOf({ kind: "sound", input: soundInput("k1", "hit"), shape: "moment" }, defaults), { behaviour: "pulse", in: { beat: "hit of sound k1" } });
  assert.deepEqual(useOf({ kind: "motion", motion: "tremble", by: "note" }, defaults), { behaviour: "tremble", in: { by: "note" } });
  assert.deepEqual(useOf({ kind: "motion", motion: "pulse" }, {}), undefined, "nothing to play it");
});

test("link, share, set the amount and unlink: the rack goes with its last move", () => {
  const made = link(definition, [], { kind: "motion", motion: "breathes" }, "disc", [size, glow], "breathing", defaults)!;
  assert.equal(made.rack, "breathing");
  assert.deepEqual(made.racks, ["breathing"]);
  assert.doesNotThrow(() => instantiate(made.definition, made.racks, LIBRARY));
  const again = link(made.definition, made.racks, { kind: "motion", motion: "breathes" }, "disc", [size], "breathing", defaults)!;
  assert.equal(again.rack, "breathing 2", "a second breathing, its own");
  const tags = linksOn(again.definition, again.racks, size);
  assert.deepEqual(tags.map((t) => [t.rack, t.amount, t.shared]), [["breathing", 16, true], ["breathing 2", 16, false]]);
  const louder = withAmount(again.definition, "breathing", size, 12);
  assert.equal(linksOn(louder, again.racks, size)[0]!.amount, 12);
  const once = unlink(louder, again.racks, "breathing 2", size);
  assert.deepEqual(once.racks, ["breathing"]);
  assert.equal(once.definition.racks?.["breathing 2"], undefined);
  const kept = unlink(once.definition, once.racks, "breathing", size);
  assert.deepEqual(kept.racks, ["breathing"], "it still moves the glow");
});

test("a shared motion gains a move, not a rack; linking what it already moves does nothing", () => {
  const made = link(definition, [], { kind: "motion", motion: "breathes" }, "disc", [size], "breathing", defaults)!;
  const shared = link(made.definition, made.racks, { kind: "shared", rack: "breathing" }, "glow", [glow], "x", defaults)!;
  assert.deepEqual(Object.keys(shared.definition.racks!), ["breathing"]);
  assert.equal((shared.definition.racks!.breathing as unknown as { moves: unknown[] }).moves.length, 2);
  assert.equal(link(shared.definition, shared.racks, { kind: "shared", rack: "breathing" }, "disc", [size], "x", defaults), undefined);
});

test("a long press: a hold's swell becomes a mapping that sets the size from its rest, and back", () => {
  const made = link(definition, [], { kind: "input", input: "note", shape: "span" }, "disc", [size], "hold swell", defaults)!;
  const set = toSet(made.definition, made.racks, "hold swell", size, () => "span");
  assert.ok(typeof set !== "string");
  assert.deepEqual(set.racks, ["hold swell sets"]);
  assert.deepEqual(set.definition.racks!["hold swell sets"], { map: "note", shape: "span", mode: "set", targets: [{ to: "disc.radius", from: 80, at: 120 }] });
  assert.doesNotThrow(() => instantiate(set.definition, set.racks, LIBRARY));
  const back = toMove(set.definition, set.racks, "hold swell sets", size, (input) => (input === "note" ? "hold" : input));
  assert.ok(typeof back !== "string");
  assert.deepEqual(back.racks, ["hold swell"]);
  assert.deepEqual(back.definition.racks!["hold swell"], { behaviour: "swell", on: "disc", in: { hold: "note" }, moves: [{ to: "disc.radius", scale: 40 }] });
});

test("a motion that plays on its own cannot set, nor can a colour", () => {
  const made = link(definition, [], { kind: "motion", motion: "breathes" }, "disc", [size], "breathing", defaults)!;
  assert.match(toSet(made.definition, made.racks, "breathing", size, () => undefined) as string, /only what an input plays/);
  const tint = link(definition, [], { kind: "input", input: "mod", shape: "level" }, "disc", [colour], "follows", defaults)!;
  assert.match(toSet(tint.definition, tint.racks, "follows", colour, () => "level") as string, /colour/);
});

test("the tray: what was linked last, then the entity's own, then the rest in order", () => {
  const chips = [
    { key: "here:a", group: "here" }, { key: "motion:breathes", group: "motion" }, { key: "motion:pulse", group: "motion" },
    { key: "input:note", group: "input" }, { key: "input:mod", group: "input" },
  ];
  const ordered = byRecent(chips, ["input:mod", "gone", "here:a", "motion:pulse"]);
  assert.deepEqual(ordered.map((c) => c.key), ["input:mod", "motion:pulse", "here:a", "motion:breathes", "input:note"]);
  assert.deepEqual(ordered.map((c) => c.used ?? false), [true, true, false, false, false]);
});

test("the tray finds by name: what starts so, then a word of it, then any part, then what it says of itself", () => {
  const chips = [{ label: "adds up", title: "its drag lets it leak away" }, { label: "tap spot up", title: "" }, { label: "drag", title: "" }, { label: "two drags", title: "" }, { label: "updrag", title: "" }, { label: "pulse", title: "rises" }];
  assert.deepEqual(found(chips, " Drag").map((c) => c.label), ["drag", "two drags", "updrag", "adds up"]);
  assert.deepEqual(found(chips, "").length, 6);
  assert.deepEqual(found(chips, "zz"), []);
});

test("drives: a hold pushes and a tap shoves unless one input is picked; it turns what shows a turn, else moves with its speed", () => {
  const turn: Knob = { property: "wheel.angle", component: "wheel", label: "turn", type: "angle", rest: 0 };
  const radius: Knob = { ...size, property: "wheel.radius", component: "wheel" };
  assert.deepEqual(useOf({ kind: "motion", motion: "drives" }, defaults), { behaviour: "drives", in: { by: "note", tap: "hit" } });
  assert.deepEqual(useOf({ kind: "motion", motion: "drives", by: "hit", shape: "moment" }, defaults), { behaviour: "drives", in: { tap: "hit" } });
  assert.deepEqual(useOf({ kind: "motion", motion: "drives", by: "bend", shape: "direction" }, defaults), { behaviour: "drives", in: { by: "bend" } });
  assert.equal(useOf({ kind: "motion", motion: "drives" }, {}), undefined);
  assert.deepEqual(usualProperties("drives", "wheel", "form", [radius, turn], []), [turn]);
  assert.deepEqual(usualProperties("drives", "disc", "disc", knobs, []), [size]);
  assert.deepEqual(movesOn("drives", turn), [{ to: "wheel.angle", scale: 360 }], "a turn a second");
  assert.deepEqual(movesOn("drives", size), [{ to: "disc.radius", from: "speed", scale: 24 }]);
  assert.ok(movesOn("drives", colour).every((move) => move.from === "speed"));
  const made = link(definition, [], { kind: "motion", motion: "drives" }, "disc", [size], "drive", defaults)!;
  assert.ok(instantiate(made.definition, made.racks, LIBRARY).patch.links.some((l) => l.from === "drive.speed" && l.to === "disc.radius"));
});

test("a motion on a whole group has no usual property, whichever motion it is: which one is asked", () => {
  const path = (name: string, type: Knob["type"], rest: number): Knob => ({ property: `ring (path).${name}`, component: "ring (path)", label: name, type, rest });
  const own = [path("x", "length", 0), path("y", "length", 0), path("scale", "number", 1), path("angle", "angle", 0)];
  for (const motion of ["breathes", "pulse", "swell", "tremble", "swing", "tint", "drives"])
    assert.deepEqual(usualProperties(motion, "ring (path)", "path", own, []), [], motion);
});

test("a link on a size follows it when the size is changed, there and back, and keeps an amount changed by hand", () => {
  const made = link(definition, [], { kind: "motion", motion: "breathes" }, "disc", [size, glow], "breathing", defaults)!.definition;
  const sized = (from: EntityDefinition, rest: number) => followSizes(from, withProperty(from, "disc.radius", { rest, range: { min: 0, max: 1000 } }, LIBRARY), LIBRARY);
  const at = (d: EntityDefinition) => linksOn(d, ["breathing"], size)[0]!.amount;
  const start = sized(made, 80);
  const big = sized(start, 160);
  assert.equal(at(big), 2 * at(start));
  assert.equal(linksOn(big, ["breathing"], glow)[0]!.amount, 0.08, "what is not a size is left");
  assert.ok(Math.abs(at(sized(sized(big, 0), 80)) - at(start)) < 1e-6, "to nothing and back");
  const both = withAmount(withProperty(start, "disc.radius", { rest: 160 }, LIBRARY), "breathing", size, 5);
  assert.equal(at(followSizes(start, both, LIBRARY)), 5);
});

test("a motion picked for a thing as a whole: a path is moved by the like of what a shape is, and tinted only where it has a line or a fill", () => {
  const knob = (name: string, more: Partial<Knob> = {}): Knob => ({ property: `ring.path.${name}`, component: "ring.path", label: name, type: "length", rest: 0, ...more });
  const path = [knob("x"), knob("y"), knob("angle", { type: "angle" }), knob("scale", { type: "amount", rest: 1 }), knob("strokeWidth"), knob("stroke.l", { type: "colour", channels: ["ring.path.stroke.l", "ring.path.stroke.c", "ring.path.stroke.h"], rests: [0.8, 0.09, 258] }),
    knob("fillAmount"), knob("inside.l", { type: "colour", channels: ["ring.path.inside.l", "ring.path.inside.c", "ring.path.inside.h"], rests: [0.8, 0.09, 258] })];
  const moved = (motion: string, on = path) => movedOnWhole(motion, "ring.path", "path", on, []).map((k) => k.property.slice("ring.path.".length));
  assert.deepEqual(moved("breathes"), ["scale"]);
  assert.deepEqual(moved("pulse"), ["scale"]);
  assert.deepEqual(["spins", "drives", "swing", "looksAtFinger"].flatMap((motion) => moved(motion)), ["angle", "angle", "angle", "angle"]);
  assert.deepEqual(["drifts", "followsFinger"].flatMap((motion) => moved(motion)), ["x", "x"]);
  assert.deepEqual(moved("tint"), []);
  assert.deepEqual(moved("tint", path.map((k) => (k.label === "strokeWidth" ? { ...k, rest: 4 } : k))), ["stroke.l"]);
  assert.deepEqual(moved("tint", path.map((k) => (k.label === "fillAmount" ? { ...k, rest: 1 } : k))), ["inside.l"]);
  assert.deepEqual(movedOnWhole("breathes", "disc", "disc", knobs, []).map((k) => k.property), ["disc.radius"], "a shape, as ever");
});

test("the motions to pick from, by what plays them: none that only works a number out", () => {
  const by = motionsByPlayer();
  assert.deepEqual(by.get("itself"), ["spins", "breathes", "tremble", "drifts", "beatCurve"]);
  assert.ok(by.get("tap")!.includes("pulse") && by.get("hold")!.includes("swell") && by.get("finger")!.includes("followsFinger"));
  const all = [...by.values()].flat();
  assert.ok(!all.includes("state") && !all.includes("eases") && !all.includes("tapCount"));
});

test("a motion starts downward on a value at the top of its range, where up would show nothing", () => {
  const opacity: Knob = { property: "disc.opacity", component: "disc", label: "opacity", type: "amount", rest: 1, min: 0, max: 1 };
  assert.ok(movesOn("pulse", opacity)[0]!.scale! < 0);
  assert.ok(movesOn("pulse", { ...opacity, rest: 0.4 })[0]!.scale! > 0);
  assert.ok(movesOn("pulse", { ...opacity, type: "angle" })[0]!.scale! > 0, "what goes round has no top");
});

test("what a motion is aimed at: several values of one thing, each picked and let go of; another thing starts afresh", () => {
  const one = toggled({ values: [] }, "disc", "disc.opacity");
  assert.deepEqual(one, { thing: "disc", values: ["disc.opacity"] });
  const two = toggled(one, "disc", "disc.x");
  assert.deepEqual(two.values, ["disc.opacity", "disc.x"]);
  assert.deepEqual(toggled(two, "disc", "disc.opacity").values, ["disc.x"]);
  assert.deepEqual(toggled(two, "glow", "glow.x"), { thing: "glow", values: ["glow.x"] });
});
