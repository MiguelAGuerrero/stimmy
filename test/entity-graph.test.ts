// The Graph's model: the circle's feeds, its modulation matrix, and edits as paths.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, instantiate } from "../src/scene/index.ts";
import { SCENE } from "../web/scene.ts";
import { wordOf } from "../web/vocabulary.ts";
import { canConnect, cellsAt, cellsOn, connect, defaultDepth, exampleOf, actsAt, feedsWith, handlesOf, disconnect, editCell, entityGraph, knobPages, expressionNamed, feedRows, insideOf, usersOf, writeAt } from "../web/ui/entity-graph.ts";

const world = createScene(SCENE, LIBRARY);
const circle = world.entities.circle!;
const graph = entityGraph(circle, LIBRARY);

test("feed rows: each parameter with the inputs it reads and the parts it goes through", () => {
  const rows = feedRows(circle);
  const energy = rows.find((r) => r.parameter === "energy")!;
  assert.ok(energy.causes.includes("hit"));
  assert.ok(energy.parts.some((p) => p.kind === "expression" && p.name === "pulse"), "energy goes through the pulse");
  const size = rows.find((r) => r.parameter === "size")!;
  assert.deepEqual(size.parts.map((p) => [p.kind, p.name]), [["op", "× −1"]], "a feed with no expression or preset shows its step");
  assert.ok(!rows.flatMap((r) => r.parts).some((p) => p.name === "gate"), "a gate is quiet");
  assert.equal(size.parts[0]!.label, "reversed", "a step in words");
  const named = feedRows(circle, LIBRARY).flatMap((r) => r.parts);
  assert.ok(named.some((p) => p.name === "pulse" && p.label === "a pulse"), "an expression by its label");
  assert.ok(named.some((p) => p.name === "swell" && p.label === "builds while held"));
  // One simple expression per input: a tap → a pulse → energy; a hold → a swell → heat.
  const simple = feedRows(circle, LIBRARY);
  assert.deepEqual(simple.find((r) => r.parameter === "energy")!.parts.map((p) => p.label), ["a pulse"]);
  assert.deepEqual(simple.find((r) => r.parameter === "heat")!.parts.map((p) => p.label), ["builds while held"]);
});

test("drivers: parameters, then own nodes, then racks, each assigned or not", () => {
  const kinds = graph.drivers.map((d) => d.kind);
  assert.deepEqual(kinds, [...kinds].sort((a, b) => ["parameter", "node", "rack"].indexOf(a) - ["parameter", "node", "rack"].indexOf(b)));
  assert.ok(graph.drivers.some((d) => d.key === "energy" && d.kind === "parameter"));
  const breathing = graph.drivers.find((d) => d.key === "breathing")!;
  assert.equal(breathing.kind, "rack");
  assert.equal(breathing.assigned, true);
});

test("columns: only driven properties, a colour's channels as one", () => {
  const fill = graph.columns.find((c) => c.component === "disc" && c.label === "fill")!;
  assert.deepEqual(fill.channels?.length, 3);
  assert.ok(graph.columns.every((c) => graph.cells.some((cell) => (c.channels ?? [c.property]).includes(cell.property))), "each column has a cell");
});

test("cells: energy drives the disc's radius, written in the definition's links", () => {
  const radius = graph.columns.find((c) => c.property === "disc.radius")!;
  const [cell] = cellsAt(graph, "energy", radius);
  assert.ok(cell);
  assert.equal(cell.blend, "add");
  assert.equal(cell.path[0], "links");
  assert.equal(cell.blends, true);
  const red = cellsAt(graph, "redness", graph.columns.find((c) => c.component === "disc" && c.label === "fill")!);
  assert.ok(red.length === 3 && red.every((c) => c.blend === "mix" && c.toward !== undefined), "the red is three mixes");
});

test("a rack's drives only add, and are written under the rack", () => {
  const drives = graph.cells.filter((c) => c.path[0] === "racks" && c.path[2] === "drives");
  for (const cell of drives) assert.equal(cell.blends, false);
});

test("editCell writes the amount and blend at the cell's path, leaving the rest", () => {
  const cell = cellsAt(graph, "energy", graph.columns.find((c) => c.property === "disc.radius")!)[0]!;
  const edited = editCell(circle.definition, cell, { amount: 60 });
  const link = (edited.links as unknown as readonly Record<string, unknown>[])[cell.path[1] as number]!;
  assert.equal(link.scale, 60);
  assert.equal(entityGraph({ ...circle, definition: edited }, LIBRARY).cells.length, graph.cells.length);
  const mixed = editCell(circle.definition, cell, { blend: "mix", toward: 0 });
  const after = (mixed.links as unknown as readonly Record<string, unknown>[])[cell.path[1] as number]!;
  assert.deepEqual([after.blend, after.toward], ["mix", 0]);
  const back = editCell(mixed, cell, { blend: "add" });
  const plain = (back.links as unknown as readonly Record<string, unknown>[])[cell.path[1] as number]!;
  assert.ok(!("blend" in plain) && !("toward" in plain), "an add says neither");
  assert.notEqual(edited, circle.definition, "the definition is not changed in place");
});

test("writeAt sets and removes a value at a path", () => {
  const set = writeAt(circle.definition, ["links", 0, "scale"], 7);
  assert.equal((set.links as unknown as readonly Record<string, unknown>[])[0]!.scale, 7);
  const removed = writeAt(set, ["links", 0, "scale"], undefined);
  assert.ok(!("scale" in (removed.links as unknown as readonly Record<string, unknown>[])[0]!));
});

test("an expression: who uses it, and what it holds inside", () => {
  const definitions = Object.values(world.entities).map((l) => l.definition);
  assert.ok(usersOf("pulse", definitions) >= 2, "the circle and the small circle both pulse");
  const pulse = expressionNamed("pulse", LIBRARY)!;
  assert.ok(pulse);
  assert.ok(insideOf(pulse).length > 0);
});

test("knobs: a page per component, each property a knob, a colour as one, the place only when driven", () => {
  const pages = knobPages(circle, LIBRARY);
  assert.deepEqual(pages.map((p) => p.component), ["disc", "glow", "halo"]);
  const disc = pages[0]!.knobs;
  assert.deepEqual(disc.map((k) => k.label), ["size", "colour"], "plain words, from the kind");
  assert.deepEqual(disc.map((k) => k.property), ["disc.radius", "disc.fill.l"]);
  assert.equal(disc[1]!.type, "colour");
  assert.deepEqual(disc[1]!.channels, ["disc.fill.l", "disc.fill.c", "disc.fill.h"]);
  assert.ok(cellsOn(graph, disc[0]!).some((cell) => cell.driver === "energy"));
});

test("connect: a parameter to a knob adds a link the entity is built with; disconnect takes it away", () => {
  const halo = knobPages(circle, LIBRARY).find((p) => p.component === "halo")!.knobs.find((k) => k.property === "halo.radius")!;
  const energy = graph.drivers.find((d) => d.key === "energy")!;
  const connected = connect(circle, graph, energy, halo)!;
  const built = instantiate(connected, circle.racks, LIBRARY);
  assert.ok(built.patch.links.some((l) => l.from === "energy" && l.to === "halo.radius" && l.scale === 12));
  const again = entityGraph({ ...circle, definition: connected, entity: built }, LIBRARY);
  const removed = disconnect(connected, cellsOn(again, halo, "energy"));
  assert.deepEqual(removed.links, circle.definition.links);
});

test("connect: a behaviour adds a move; a colour gets three mixes; a knob already moved is not offered", () => {
  const pages = knobPages(circle, LIBRARY);
  const alpha = pages.find((p) => p.component === "halo")!.knobs.find((k) => k.property === "halo.alpha")!;
  const fill = pages[0]!.knobs[1]!;
  const breathing = graph.drivers.find((d) => d.key === "breathing")!;
  const withBreath = connect(circle, graph, breathing, alpha)!;
  const moves = (withBreath.racks!.breathing as unknown as { moves: { to: string; scale: number }[] }).moves;
  assert.deepEqual(moves[moves.length - 1], { to: "halo.alpha", scale: defaultDepth(alpha) });
  instantiate(withBreath, circle.racks, LIBRARY);
  const size = graph.drivers.find((d) => d.key === "size")!;
  const coloured = connect(circle, graph, size, fill)!;
  const mixes = coloured.links.filter((l) => l.from === "size");
  assert.equal(mixes.length - circle.definition.links.filter((l) => l.from === "size").length, 3);
  assert.ok(mixes.filter((l) => l.to.startsWith("disc.fill")).every((l) => l.blend === "mix"));
  const energy = graph.drivers.find((d) => d.key === "energy")!;
  assert.equal(canConnect(circle, graph, energy, pages[0]!.knobs[0]!), false);
  instantiate(coloured, circle.racks, LIBRARY);
});

test("an example, worked out: a pulse as high as each beat; a hold building toward how hard it is held", () => {
  const shapeOf = (input: string) => wordOf(input)?.shape;
  const rows = feedRows(circle, LIBRARY);
  const energy = exampleOf(circle.feeds!, rows.find((r) => r.parameter === "energy")!, LIBRARY, shapeOf);
  assert.deepEqual(Object.keys(energy.inputs), ["hit"], "a tap's row is played by taps; the amount slider stays still");
  const peak = (from: number, to: number) => Math.max(...energy.parameter.filter((_, i) => energy.times[i]! >= from && energy.times[i]! < to));
  assert.ok(Math.abs(peak(0, 1) - 1) < 0.02, `the full beat gives a full pulse (${peak(0, 1)})`);
  assert.ok(Math.abs(peak(1.3, 2) - 0.5) < 0.02, `the soft one half (${peak(1.3, 2)})`);
  const heat = exampleOf(circle.feeds!, rows.find((r) => r.parameter === "heat")!, LIBRARY, shapeOf);
  const at = (t: number) => heat.parameter[Math.round(t * 60)]!;
  assert.ok(at(1.15) > 0.5 && at(1.15) < 1, "held at full, it builds");
  assert.ok(Math.abs(at(3.15) - 0.5) < 0.05, `held lighter, it settles at half (${at(3.15)})`);
  assert.ok(Math.min(...heat.parameter.slice(Math.round(3.2 * 60))) < 0, "let go, it springs past calm");
});

test("handles: each time from what starts it, each curve on the time it bends, found where they act", () => {
  const shapeOf = (input: string) => wordOf(input)?.shape;
  const rows = feedRows(circle, LIBRARY);
  const feeds = circle.feeds!;
  const heatRow = rows.find((r) => r.parameter === "heat")!;
  const heat = handlesOf(feeds, heatRow, LIBRARY);
  assert.deepEqual(heat.map((h) => [h.key, h.kind, h.value, h.starts ?? h.bends]), [
    ["build", "time", 2.5, "swell.changed"],
    ["release", "time", 0.8, "swell.changed"],
    ["easing", "curve", "easeOut", "build"],
    ["springing", "curve", "elasticOut", "release"],
  ]);
  const example = exampleOf(feeds, heatRow, LIBRARY, shapeOf, heat.map((h) => h.starts).filter((s): s is string => s !== undefined));
  const acts = (key: string) => actsAt(feeds, heatRow, LIBRARY, heat.find((h) => h.key === key)!, example, 1 / 60).map((i) => i / 60);
  assert.deepEqual(acts("build"), [0.2], "the build acts as the hold lands, and only then");
  assert.deepEqual(acts("release"), [2, 3.2], "the spring back where it is held lighter and where it is let go");

  const pulse = handlesOf(feeds, rows.find((r) => r.parameter === "energy")!, LIBRARY);
  assert.deepEqual(pulse.map((h) => [h.key, h.starts]), [["rise", "hitGate.on"], ["fall", "pulse.up.done"]], "a port is read where its use is fed from");

  const quicker = exampleOf(feedsWith(feeds, "swell", "build", 1), heatRow, LIBRARY, shapeOf);
  assert.ok(quicker.parameter[60]! > example.parameter[60]!, "a shorter build is higher sooner");
  assert.deepEqual(feedsWith(feedsWith(feeds, "swell", "build", 1), "swell", "build", undefined).nodes.swell, feeds.nodes.swell, "undone, it is as written");
});
