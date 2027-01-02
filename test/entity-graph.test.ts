// The Graph's model: what plays the circle's motions, its modulation matrix, and edits as paths.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, expandRepeats, instantiate, type EntityDefinition, type Shape } from "../src/scene/index.ts";
import { PAIR } from "./small.ts";
import { SCENES } from "../web/scenes/index.ts";
import { wordOf } from "../web/vocabulary.ts";
import { byEvent, canConnect, cellsAt, cellsOn, connect, defaultDepth, exampleOf, actsAt, feedsWith, handlesOf, disconnect, editCell, entityGraph, knobPages, expressionNamed, feedRows, insideOf, usersOf, reachedBy, writeAt, type FeedRow, type Fed } from "../web/ui/entity-graph.ts";
import { part, sweep } from "./long.ts";

const world = createScene(PAIR, LIBRARY);
const circle = world.entities.circle!;
const graph = entityGraph(circle, LIBRARY);

test("feed rows: each motion an input plays, with the inputs it comes from and the motions it goes through", () => {
  const rows = feedRows(circle, LIBRARY);
  const of = (name: string) => rows.find((r) => r.name === name)!;
  assert.deepEqual([of("pulse").causes, of("pulse").parts], [["hit", "expression"], [{ id: "pulse", name: "pulse", label: "pulse" }]]);
  assert.deepEqual([of("squeeze").causes, of("squeeze").parts.map((p) => p.label)], [["note"], ["swell"]]);
  assert.deepEqual([of("shake").causes, of("shake").parts.map((p) => p.id)], [["note"], ["squeeze", "shake"]], "a hold squeezes it, and the squeeze shakes it");
  assert.ok(!rows.some((r) => r.name === "redness"), "what no input plays has no row");
  const off = feedRows({ ...circle, racks: circle.racks.filter((rack) => rack !== "squeeze") }, LIBRARY);
  assert.ok(!off.some((r) => r.name === "squeeze" || r.name === "shake"), "nor what plays nothing while it is off");
});

test("what a motion reaches: what it moves itself, and what it moves through the entity's own nodes", () => {
  const pages = knobPages(circle, LIBRARY);
  assert.deepEqual(reachedBy(circle, pages, "pulse"), ["size", "brightness", "shows"]);
  const flare = createScene(SCENES.orbitals!.scene, LIBRARY).entities;
  const found = Object.values(flare).flatMap((live) => Object.keys(live.definition.racks ?? {}).map((rack) => reachedBy(live, knobPages(live, LIBRARY), rack)));
  assert.ok(found.length > 0 && found.every((names) => names.length > 0), "in a scene whose expressions drive nodes, each still says what it moves");
});

test("drivers: racks, then own nodes, then what it is given, each assigned or not", () => {
  const kinds = graph.drivers.map((d) => d.kind);
  const order = ["rack", "node", "parameter"];
  assert.deepEqual(kinds, [...kinds].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  assert.ok(!graph.drivers.some((d) => d.kind === "parameter"), "nothing is built in");
  const breathing = graph.drivers.find((d) => d.key === "breathing")!;
  assert.equal(breathing.kind, "rack");
  assert.equal(breathing.assigned, true);
});

test("columns: only driven properties, a colour's channels as one", () => {
  const fill = graph.columns.find((c) => c.component === "disc" && c.label === "fill")!;
  assert.deepEqual(fill.channels?.length, 3);
  assert.ok(graph.columns.every((c) => graph.cells.some((cell) => (c.channels ?? [c.property]).includes(cell.property))), "each column has a cell");
});

test("cells: the pulse drives the disc's radius, written in its moves", () => {
  const radius = graph.columns.find((c) => c.property === "disc.radius")!;
  const [cell] = cellsAt(graph, "pulse", radius);
  assert.ok(cell);
  assert.equal(cell.blend, "add");
  assert.deepEqual(cell.path.slice(0, 3), ["racks", "pulse", "moves"]);
  assert.equal(cell.blends, true);
  const red = cellsAt(graph, "redness", graph.columns.find((c) => c.component === "disc" && c.label === "fill")!);
  assert.ok(red.length === 3 && red.every((c) => c.blend === "mix" && c.toward !== undefined), "the red is three mixes");
});

test("a rack's drives only add, and are written under the rack", () => {
  const drives = graph.cells.filter((c) => c.path[0] === "racks" && c.path[2] === "drives");
  for (const cell of drives) assert.equal(cell.blends, false);
});

test("editCell writes the amount and blend at the cell's path, leaving the rest", () => {
  const movesOf = (definition: EntityDefinition) => (definition.racks!.pulse as unknown as { moves: readonly Record<string, unknown>[] }).moves;
  const cell = cellsAt(graph, "pulse", graph.columns.find((c) => c.property === "disc.radius")!)[0]!;
  const edited = editCell(circle.definition, cell, { amount: 60 });
  const link = movesOf(edited)[cell.path[3] as number]!;
  assert.equal(link.scale, 60);
  assert.equal(entityGraph({ ...circle, definition: edited }, LIBRARY).cells.length, graph.cells.length);
  const mixed = editCell(circle.definition, cell, { blend: "mix", toward: 0 });
  const after = movesOf(mixed)[cell.path[3] as number]!;
  assert.deepEqual([after.blend, after.toward], ["mix", 0]);
  const back = editCell(mixed, cell, { blend: "add" });
  const plain = movesOf(back)[cell.path[3] as number]!;
  assert.ok(!("blend" in plain) && !("toward" in plain), "an add says neither");
  assert.notEqual(edited, circle.definition, "the definition is not changed in place");
});

test("writeAt sets and removes a value at a path", () => {
  const at = ["racks", "pulse", "moves", 0, "scale"];
  const first = (definition: EntityDefinition) => (definition.racks!.pulse as unknown as { moves: readonly Record<string, unknown>[] }).moves[0]!;
  const set = writeAt(circle.definition, at, 7);
  assert.equal(first(set).scale, 7);
  assert.ok(!("scale" in first(writeAt(set, at, undefined))));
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
  assert.deepEqual(pages.map((p) => p.component).filter((name) => !name.startsWith("beads")), ["disc", "glow", "halo"]);
  const disc = pages[0]!.knobs;
  assert.deepEqual(disc.map((k) => k.label), ["size", "stretch across", "stretch up", "fill colour", "fill opacity", "stroke width", "stroke colour", "stroke start", "stroke end", "stroke shift", "stroke taper", "shadow opacity", "shadow colour", "shadow x", "shadow y", "shadow blur"], "plain words, from the kind");
  assert.deepEqual(disc.map((k) => k.property).slice(0, 3), ["disc.radius", "disc.stretch", "disc.tall"]);
  assert.equal(disc[3]!.type, "colour");
  assert.deepEqual(disc[3]!.channels, ["disc.fill.l", "disc.fill.c", "disc.fill.h"]);
  assert.ok(cellsOn(graph, disc[0]!).some((cell) => cell.driver === "pulse"));
});

test("connect: a value it is given, to a knob, adds a link the entity is built with; disconnect takes it away", () => {
  const definition: EntityDefinition = { ...circle.definition, exposes: { ...circle.definition.exposes, parameters: { share: { min: 0, max: 1 } } } };
  const given = { ...circle, definition, entity: instantiate(definition, circle.racks, LIBRARY) };
  const before = entityGraph(given, LIBRARY);
  const halo = knobPages(given, LIBRARY).find((p) => p.component === "halo")!.knobs.find((k) => k.property === "halo.radius")!;
  const share = before.drivers.find((d) => d.key === "share")!;
  assert.equal(share.kind, "parameter");
  // Made again as the scene does an edit: what its beads bring is after its own links.
  const connected = expandRepeats(connect(given, before, share, halo)!, LIBRARY);
  const built = instantiate(connected, circle.racks, LIBRARY);
  assert.ok(built.patch.links.some((l) => l.from === "share" && l.to === "halo.radius" && l.scale === 12));
  const again = entityGraph({ ...given, definition: connected, entity: built }, LIBRARY);
  const removed = disconnect(connected, cellsOn(again, halo, "share"));
  assert.deepEqual(removed.links, definition.links);
});

test("connect: a behaviour adds a move; a colour gets three mixes; a knob already moved is not offered", () => {
  const pages = knobPages(circle, LIBRARY);
  const alpha = pages.find((p) => p.component === "halo")!.knobs.find((k) => k.property === "halo.alpha")!;
  const fill = pages[0]!.knobs.find((k) => k.channels !== undefined)!;
  const breathing = graph.drivers.find((d) => d.key === "breathing")!;
  const withBreath = connect(circle, graph, breathing, alpha)!;
  const moves = (withBreath.racks!.breathing as unknown as { moves: { to: string; scale: number }[] }).moves;
  assert.deepEqual(moves[moves.length - 1], { to: "halo.alpha", scale: defaultDepth(alpha) });
  instantiate(withBreath, circle.racks, LIBRARY);
  const coloured = connect(circle, graph, breathing, fill)!;
  const mixes = (coloured.racks!.breathing as unknown as { moves: { to: string; blend?: string }[] }).moves.filter((m) => m.to.startsWith("disc.fill"));
  assert.equal(mixes.length, 3);
  assert.ok(mixes.every((m) => m.blend === "mix"));
  const energy = graph.drivers.find((d) => d.key === "pulse")!;
  assert.equal(canConnect(circle, graph, energy, pages[0]!.knobs[0]!), false);
  instantiate(coloured, circle.racks, LIBRARY);
});

test("an example, worked out: a pulse as high as each beat; a hold building toward how hard it is held", () => {
  const shapeOf = (input: string) => wordOf(input)?.shape;
  const rows = feedRows(circle, LIBRARY);
  const energy = exampleOf(graph.played, rows.find((r) => r.name === "pulse")!, LIBRARY, shapeOf);
  assert.deepEqual(Object.keys(energy.inputs), ["hit"], "a tap's row is played by taps; the amount slider stays still");
  const peak = (from: number, to: number) => Math.max(...energy.parameter.filter((_, i) => energy.times[i]! >= from && energy.times[i]! < to));
  assert.ok(Math.abs(peak(0, 1) - 1) < 0.02, `the full beat gives a full pulse (${peak(0, 1)})`);
  assert.ok(Math.abs(peak(1.3, 2) - 0.5) < 0.02, `the soft one half (${peak(1.3, 2)})`);
  const heat = exampleOf(graph.played, rows.find((r) => r.name === "squeeze")!, LIBRARY, shapeOf);
  const at = (t: number) => heat.parameter[Math.round(t * 60)]!;
  assert.ok(at(1.15) > 0.5 && at(1.15) < 1, "held at full, it builds");
  assert.ok(Math.abs(at(3.15) - 0.5) < 0.05, `held lighter, it settles at half (${at(3.15)})`);
  assert.ok(Math.min(...heat.parameter.slice(Math.round(3.2 * 60))) < 0, "let go, it springs past calm");
});

test("handles: each time from what starts it, each curve on the time it bends, found where they act", () => {
  const shapeOf = (input: string) => wordOf(input)?.shape;
  const rows = feedRows(circle, LIBRARY);
  const feeds = graph.played;
  const heatRow = rows.find((r) => r.name === "squeeze")!;
  const heat = handlesOf(feeds, heatRow, LIBRARY);
  assert.deepEqual(heat.map((h) => [h.key, h.kind, h.value, h.starts ?? h.bends]), [
    ["build", "time", 2.5, "squeeze.changed"],
    ["release", "time", 0.8, "squeeze.changed"],
    ["easing", "curve", "easeOut", "build"],
    ["springing", "curve", "elasticOut", "release"],
  ]);
  const example = exampleOf(feeds, heatRow, LIBRARY, shapeOf, heat.map((h) => h.starts).filter((s): s is string => s !== undefined));
  const acts = (key: string) => actsAt(feeds, heatRow, LIBRARY, heat.find((h) => h.key === key)!, example, 1 / 60).map((i) => i / 60);
  assert.deepEqual(acts("build"), [0.2], "the build acts as the hold lands, and only then");
  assert.deepEqual(acts("release"), [2, 3.2], "the spring back where it is held lighter and where it is let go");

  const pulse = handlesOf(feeds, rows.find((r) => r.name === "pulse")!, LIBRARY);
  assert.deepEqual(pulse.map((h) => [h.key, h.starts]), [["rise", "hit"], ["fall", "pulse.up.done"]], "a port is read where its use is fed from");

  const quicker = exampleOf(feedsWith(feeds, "squeeze", "build", 1), heatRow, LIBRARY, shapeOf);
  assert.ok(quicker.parameter[60]! > example.parameter[60]!, "a shorter build is higher sooner");
  assert.deepEqual(feedsWith(feedsWith(feeds, "squeeze", "build", 1), "squeeze", "build", undefined).nodes.squeeze, feeds.nodes.squeeze, "undone, it is as written");
});

test("what an entity responds to is grouped by event, with what each feeds under it", () => {
  const shapes: Readonly<Record<string, Shape>> = { hit: "moment", note: "span", expression: "level", mod: "level" };
  const row = (name: string, direct: string[], by: string[] = []): FeedRow => ({ name, causes: direct, parts: [], direct, by });
  const told = (rows: FeedRow[]) => {
    const line = (p: Fed): string => [p.row.name, ...p.beside.map((b) => `+${b}`)].join(" ") + (p.plays.length === 0 ? "" : `(${p.plays.map(line).join(", ")})`);
    return Object.fromEntries(byEvent(rows, (input) => shapes[input]).map(({ event, fed }) => [event, fed.map(line)]));
  };
  assert.deepEqual(told(feedRows(circle, LIBRARY)), { hit: ["pulse +expression", "count", "excitement"], note: ["squeeze(shake)"] }, "a hold squeezes it, and the squeeze shakes it");
  assert.deepEqual(told([row("both", ["hit", "note"])]), { hit: ["both"], note: ["both"] }, "one two events play is under each");
  assert.deepEqual(told([row("follows", ["mod"])]), { mod: ["follows"] }, "a level is an event where nothing else plays it");
  assert.deepEqual(told([row("a", ["hit"], ["b"]), row("b", [], ["a"])]), { hit: ["a(b)"] }, "round and round is told once");
});

sweep("every built-in scene's entities have a graph", () => {
  for (const { scene } of part(Object.values(SCENES))) for (const live of Object.values(createScene(scene, LIBRARY).entities)) assert.ok(entityGraph(live, LIBRARY).columns.length > 0);
});
