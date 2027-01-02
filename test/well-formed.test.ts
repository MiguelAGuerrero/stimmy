// Every formula the library, the editor and the page's scenes bring is well
// formed: a thing added, any value of it changed to either end, and any word
// the formula editor offers written, all come to numbers. So nothing says a
// formula cannot be read that nobody wrote (step 410).

import { test } from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../src/library/index.ts";
import { arrange, controlsOf, controlWritten, copiesAfter, copyCentres, createScene, evaluate, expandRepeats, exposedInto, guideOf, isArrangement, isEntryUse, rackWords, rulesOfEach, type RackWords, sizeOfGroup, slotsOf, stepScene, withControl, withNamed, type ArrangementRoot, type EntityDefinition, type Formula, type Made } from "../src/scene/index.ts";
import { byItself, EMITTERS, filled, rootFor, STARTERS, starterRoot } from "../web/ui/compose.ts";
import { formulaAt, inserted, motionNames, namesAt, refusal, sentText, withFormula } from "../web/ui/formula-edits.ts";
import { SCENES } from "../web/scenes/index.ts";
import { DEFAULT_INPUTS } from "../web/vocabulary.ts";
import { part, sweep } from "./long.ts";

const entries = Object.entries(LIBRARY.entries!);
const holding = (name: string, root: ArrangementRoot): EntityDefinition => ({ components: {}, properties: {}, nodes: {}, links: [], exposes: { properties: [], events: {} }, arrangements: { [name]: root } }) as unknown as EntityDefinition;

/** What went wrong, by what was said, with where it first did: a whole kind of failure is one line. */
function failures(): { try: (where: string, work: () => void) => void; none: () => void } {
  const said = new Map<string, string>();
  return {
    try: (where, work) => {
      try {
        work();
      } catch (error) {
        const why = (error as Error).message;
        if (!said.has(why)) said.set(why, where);
      }
    },
    none: () => assert.deepEqual([...said].map(([why, where]) => `${where}: ${why}`), []),
  };
}
/** The group made, every number of it one. */
function comes(name: string, root: ArrangementRoot, racks?: RackWords, registry = LIBRARY): void {
  for (const [component, use] of Object.entries(arrange(name, root, registry, racks))) for (const [key, value] of Object.entries(use.properties ?? {})) {
    const rest = typeof value === "number" ? value : (value as { rest: number }).rest;
    if (!Number.isFinite(rest)) throw new Error(`${component}.${key} is ${rest}`);
  }
}
/** Every value of every control of the group, as it is and at both its ends. */
function turned(where: string, name: string, root: ArrangementRoot, bad: ReturnType<typeof failures>, only: (property: string) => boolean = () => true, racks?: RackWords, registry = LIBRARY): void {
  for (const { component, slots } of controlsOf(name, root, registry)) for (const { property, kind } of slots) {
    if (!only(property)) continue;
    for (const value of new Set([kind.rest, kind.range?.min ?? kind.rest - 1, kind.range?.max ?? kind.rest + 1])) bad.try(`${where}, ${component}.${property} at ${value}`, () => comes(name, withControl(name, root, component, property, value, registry)!, racks, registry));
  }
}
const LOOK = /^(stroke|shadow|inside|fill|alpha)/;
const ring = (it: Made): ArrangementRoot => ({ count: 6, steps: [{ use: "ring" }], each: { it } });
const strand = (size: Formula): Made => ({ use: "strand", knobs: { size } });

sweep("every shape, layout, composition and emitter comes to numbers as it is added, and with any value at its ends", () => {
  const bad = failures();
  const added: [string, ArrangementRoot][] = [
    ...entries.filter(([, { group }]) => ["shape", "composition", "component", "place"].includes(group)).map(([name, entry]): [string, ArrangementRoot] => {
      const root = byItself(rootFor(name, entry), LIBRARY);
      return [name, isArrangement(root) ? filled(root, { use: "circle" }) : root];
    }),
    ...entries.filter(([, { group }]) => group === "shape").map(([name]): [string, ArrangementRoot] => [`${name} in a ring`, ring({ use: name })]),
    ...STARTERS.map((one): [string, ArrangementRoot] => [one.label, starterRoot(one)]),
    ...EMITTERS.map(({ label, root }): [string, ArrangementRoot] => [label, root]),
  ];
  for (const [name, root] of part(added)) {
    bad.try(name, () => comes("g", root));
    // A shape's look is worked out alike wherever it is: one colour stands for it, but on the shape by itself.
    turned(name, "g", root, bad, (property) => isEntryUse(root) || property === "fill.h" || !LOOK.test(property));
  }
  bad.none();
});

test("every step and selector comes to numbers on one copy and on several, each knob at its ends", () => {
  const bad = failures();
  for (const [use, entry] of entries.filter(([, { group }]) => ["turn", "vary", "motion", "select"].includes(group))) {
    const ends = Object.entries(entry.knobs ?? {}).flatMap(([knob, { min, max }]) => [{ [knob]: min }, { [knob]: max }]);
    for (const count of [1, 6]) for (const knobs of [{}, ...ends]) {
      const step = entry.group === "select" ? { set: { scale: 0.5 }, where: { use, knobs } } : { use, knobs };
      const root = { count, ...(entry.needs === "emits" ? { emits: { life: 2 } } : {}), steps: [{ use: "ring" }, step], each: { it: { use: "circle" } } } as ArrangementRoot;
      bad.try(`${use} ${JSON.stringify(knobs)} on ${count}`, () => comes("g", root));
    }
  }
  bad.none();
});

sweep("every group of the page's scenes takes any size, and any colour, of what it holds", () => {
  const bad = failures();
  const kinds = LIBRARY.components!;
  for (const [scene, { scene: { entities, components = {} } }] of part(Object.entries(SCENES))) for (const { definition } of Object.values(entities)) for (const [name, root] of Object.entries(definition.arrangements ?? {})) {
    turned(`${scene}, ${name}`, name, root, bad, (property) => property === "fill.h" || Object.values(kinds).some(({ reach }) => reach === property), rackWords(definition.racks ?? {}, LIBRARY, { ...definition.nodes, ...definition.rules }, rulesOfEach(definition.rules, definition.arrangements)), withNamed(LIBRARY, components));
  }
  bad.none();
});

test("a shape's box and handles come to numbers with any of its values at its ends", () => {
  const bad = failures();
  for (const [name, kind] of Object.entries(LIBRARY.components!)) {
    const rests = Object.fromEntries(Object.entries({ ...LIBRARY.place, ...kind.properties }).map(([key, { rest }]) => [key, rest]));
    const each = [rests, ...Object.entries(kind.properties).flatMap(([key, { range }]) => (range === undefined ? [] : [{ ...rests, [key]: range.min }, { ...rests, [key]: range.max }]))];
    const formulas = [...Object.values(kind.box ?? {}), ...(kind.handles ?? []).flatMap(({ x, y, when }) => [x, y, when])].filter((one): one is string => typeof one === "string");
    for (const values of each) for (const formula of formulas) bad.try(name, () => void evaluate(formula, values));
  }
  bad.none();
});

sweep("every word the formula editor offers can be written where it offers it", () => {
  const bad = failures();
  const coloured = (root: ArrangementRoot, component: string) => withControl("g", root, component, "fill.h", 200, LIBRARY)!;
  const groups: Record<string, ArrangementRoot> = {
    "a circle": { use: "circle" },
    "a strand, coloured": coloured({ use: "strand" }, "g"),
    "a ring of circles": ring({ use: "circle" }),
    "a ring sized by a formula": ring(strand("10 + 2 * index")),
    "the same, coloured": coloured(ring(strand("10 + 2 * index")), "g › it (each)"),
    "a row": { count: 3, steps: [{ use: "row" }], each: { it: { use: "circle" } } },
    "rings on a ring": { count: 3, steps: [{ use: "ring" }], each: { inner: ring({ use: "circle" }) as Made } },
    "an emitter": EMITTERS[0]!.root,
  };
  for (const [where, root] of part(Object.entries(groups))) {
    const definition = expandRepeats(holding("g", root), LIBRARY);
    for (const { component, slots } of controlsOf("g", root, LIBRARY)) for (const [k, { property }] of slots.entries()) {
      if (property !== "fill.l" && LOOK.test(property)) continue;
      const at = formulaAt(definition, `${component}.${property}`, LIBRARY);
      if (at === undefined) continue;
      const first = at.words.includes("position") ? "position" : at.others[0]?.key ?? "1";
      for (const { name, of, text, takes } of [...namesAt(at), ...(at.scene.length === 0 ? [] : motionNames(LIBRARY))]) {
        // The library's functions are the same everywhere: tried on each thing's first value.
        if (of === "function" && k > 0) continue;
        const formula = inserted("", 0, 0, of === "sent" ? sentText(name, "", 0) : text ?? name, takes, first).text;
        bad.try(`${where}, ${component}.${property}`, () => {
          const no = refusal(at, formula, LIBRARY);
          if (no !== undefined) throw new Error(`${formula}: ${no}`);
        });
      }
    }
  }
  bad.none();
});

test("a shape whose size is a formula keeps its controls, and is the same shape once its colour is picked", () => {
  const root = ring(strand("10 + 2 * index"));
  const component = "g › it (each)";
  assert.equal(controlWritten("g", root, component, "radius", LIBRARY), "10 + 2 * index");
  const coloured = withControl("g", root, component, "fill.h", 200, LIBRARY)!;
  assert.equal(controlWritten("g", coloured, component, "radius", LIBRARY), "10 + 2 * index");
  const [was, now] = [root, coloured].map((one) => arrange("g", one, LIBRARY)["g 4 it"]!.properties as Record<string, { rest: number }>);
  for (const key of ["radius", "rise7", "width4"]) assert.ok(Math.abs(was![key]!.rest - now![key]!.rest) < 0.01, key);
});

test("one shape keeps its own functions once it is written out", () => {
  const root = { use: "circle", knobs: { size: "twice(20)" }, functions: { twice: { params: ["a"], body: "2 * a" } } } as unknown as ArrangementRoot;
  const coloured = withControl("g", root, "g", "fill.h", 200, LIBRARY)!;
  assert.equal((arrange("g", coloured, LIBRARY).g!.properties!.radius as { rest: number }).rest, 40);
});

test("a size that reads how near a finger is follows it", () => {
  const world = createScene({ inputs: DEFAULT_INPUTS, entities: { it: { racks: [], position: { x: 0, y: 0 }, definition: holding("g", ring({ use: "circle", knobs: { size: "10 + 20 * near" } })) } } }, LIBRARY);
  const size = (copy: number) => (exposedInto(world, "it", {}) as Record<string, number>)[`g ${copy} it.radius`]!;
  // The first copy of a ring is at its top: 80 up from the middle.
  for (let k = 0; k < 60; k++) stepScene(world, [{ input: "finger", value: 1 }, { input: "fingerUp", value: 80 / 400 }], 1 / 60);
  assert.ok(size(1) > size(4), `${size(1)} by the finger, ${size(4)} across from it`);
});

test("a size with a motion in it keeps the motion once its colour is picked", () => {
  const coloured = withControl("g", ring(strand("40 + 20 * swell(hold)")), "g › it (each)", "fill.h", 200, LIBRARY)!;
  assert.equal(controlWritten("g", coloured, "g › it (each)", "radius", LIBRARY), "40 + 20 * swell(hold)");
  comes("g", coloured);
});

sweep("a value that moves by a formula leaves the group's drawer, its guide and its marks to be drawn", () => {
  const bad = failures();
  const groups = [
    ...entries.filter(([, { group }]) => ["shape", "composition", "place"].includes(group)).map(([name, entry]): [string, ArrangementRoot] => {
      const root = byItself(rootFor(name, entry), LIBRARY);
      return [name, isArrangement(root) ? filled(root, { use: "circle" }) : root];
    }),
    ...EMITTERS.map(({ label, root }): [string, ArrangementRoot] => [label, root]),
  ];
  const reads: Record<string, (root: ArrangementRoot) => unknown> = {
    controls: (root) => assert.equal(controlsOf("g", root, LIBRARY).length > 0, true, "nothing of it is left to change"),
    guide: (root) => guideOf(root, LIBRARY),
    marks: (root) => copyCentres(root, LIBRARY),
    thumbnail: (root) => copiesAfter(root, 1, LIBRARY),
    size: (root) => sizeOfGroup(root, LIBRARY),
    slots: (root) => slotsOf(root, LIBRARY),
  };
  for (const [name, root] of part(groups)) {
    const definition = holding("g", root);
    const all = expandRepeats(definition, LIBRARY);
    for (const { component, slots } of controlsOf("g", root, LIBRARY)) for (const [k, { property }] of slots.entries()) {
      const at = LOOK.test(property) ? undefined : formulaAt(all, `${component}.${property}`, LIBRARY);
      // Turn about: what the scene is doing, and a motion.
      const formula = k % 2 === 0 ? "2 + time" : "2 + swell(hold)";
      if (at === undefined || refusal(at, formula, LIBRARY) !== undefined) continue;
      const next = withFormula(definition, at, formula, LIBRARY).arrangements!.g!;
      for (const [what, read] of Object.entries(reads)) bad.try(`${name}, ${component}.${property} = ${formula}, its ${what}`, () => void read(next));
    }
  }
  bad.none();
});
