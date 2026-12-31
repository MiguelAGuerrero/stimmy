// Edits of a thing's states (src/scene/chart.ts), as data in and data out, and
// where its diagram's parts are drawn (web/ui/state-chart.ts).
//
// What a state moves is a motion like any other, `follows` played by how far
// on the state is (`shareRef`): it shows under Motions, and its amounts are
// linked as any. Its move may be by what a selector reads too: "size, by the
// nearest one's size" is the amount changed by that reading, from its rest.

import { chartsOf, chartAt, chartRef, formulaOf, inputOf, isMeeting, isBehaviour, readingOf, shareRef, sourcesOf, statesInside, timesOf, timesRead, written, type BehaviourMove, type BehaviourUse, type BehaviourWire, type Chart, type ChartArrow, type ChartState, type Condition, type EntityDefinition, type RackDefinition, type Reading, type Selector } from "../../src/scene/index.ts";
import type { Knob } from "./entity-graph.ts";
import { freshRack } from "./links.ts";

/** The state `id` called `name`, numbered where another is called that; as it was, where that is nothing or what it is called already. */
export function withCalled(chart: Chart, id: string, name: string): Chart {
  const [state, called] = [chart.states[id], name.trim()];
  if (state === undefined || called === "" || called === state.name) return chart;
  const others = Object.entries(chart.states).filter(([other]) => other !== id).map(([, other]) => other.name);
  return { ...chart, states: { ...chart.states, [id]: { ...state, name: freshCalled(called, others) } } };
}
/** Names along a trail ("ring › circle") as short as still tells them apart: the last of each, the whole trail where that is another's too, a number where even that is. */
export function distinct(trails: readonly string[]): string[] {
  const shared = (all: readonly string[], one: string) => all.filter((other) => other === one).length > 1;
  const last = trails.map((trail) => trail.split(" › ").at(-1)!);
  const names = trails.map((trail, k) => (shared(last, last[k]!) ? trail : last[k]!));
  return names.map((name, k) => (names.indexOf(name) === k ? name : `${name} ${names.slice(0, k + 1).filter((other) => other === name).length}`));
}
/** An id no state, arrow or value of `chart` has. */
export function freshId(chart: Chart): string {
  const taken = { ...chart.states, ...chart.arrows, ...chart.values };
  let n = 1;
  while (Object.hasOwn(taken, `s${n}`)) n++;
  return `s${n}`;
}
export function freshCalled(base: string, names: readonly string[]): string {
  let name = base;
  for (let n = 2; names.includes(name); n++) name = `${base} ${n}`;
  return name;
}

/**
 * Machines ready made (the owner, step 337): chosen on purpose, then changed as any
 * diagram. Each is data: its states in order, the first where it starts, and its
 * arrows, reading `tap`, `hold` and `beat` for whatever the scene calls those, and
 * `state 2` for the third of its own. One with states inside its states is for a
 * group: those are its copies'.
 */
export interface ChartRecipe {
  readonly label: string;
  readonly states: readonly (string | { readonly name: string; readonly in: number })[];
  readonly arrows: readonly { readonly from: number; readonly to: number; readonly all?: true; readonly when: readonly Condition[] }[];
}
/** The names an input has in a recipe, and what the scene calls each. */
export interface RecipeInputs {
  readonly tap?: string | undefined;
  readonly hold?: string | undefined;
  readonly beat?: string | undefined;
}
const TAPPED: Condition = { read: "tap", test: ">", at: 0.1, rises: true };
export const RECIPES: Readonly<Record<string, ChartRecipe>> = {
  // Energy: up at a touch, down once left alone.
  excite: { label: "Excite", states: ["idle", "excited"], arrows: [{ from: 0, to: 1, when: [TAPPED] }, { from: 1, to: 0, when: [{ read: "tapRecent(tap)", test: "<", at: 0.5 }] }] },
  // A switch: a tap each way.
  toggle: { label: "Toggle", states: ["off", "on"], arrows: [{ from: 0, to: 1, when: [TAPPED] }, { from: 1, to: 0, when: [TAPPED] }] },
  // Pressure: one way for as long as it is held.
  hold: { label: "Hold", states: ["rest", "held"], arrows: [{ from: 0, to: 1, when: [{ read: "hold", test: ">", at: 0.1 }] }, { from: 1, to: 0, when: [{ read: "hold", test: "<", at: 0.1 }] }] },
  // Anticipation and follow-through: wound up while held, let go, and settled.
  charge: {
    label: "Charge",
    states: ["idle", "charging", "released"],
    arrows: [{ from: 0, to: 1, when: [{ read: "hold", test: ">", at: 0.1 }] }, { from: 1, to: 2, when: [{ read: "hold", test: "<", at: 0.1 }] }, { from: 2, to: 0, when: [{ read: "holdRecent(hold)", test: "<", at: 0.5 }] }],
  },
  // A sequence: each tap the next, round again.
  cycle: { label: "Cycle", states: ["one", "two", "three"], arrows: [{ from: 0, to: 1, when: [TAPPED] }, { from: 1, to: 2, when: [TAPPED] }, { from: 2, to: 0, when: [TAPPED] }] },
  // Counting that is seen: each tap on the group turns the next of its copies, and all of them turn the group.
  fill: {
    label: "Fill",
    states: ["filling", "full", { name: "empty", in: 0 }, { name: "lit", in: 0 }],
    arrows: [
      { from: 2, to: 3, all: true, when: [{ ...TAPPED, of: "group" }, { of: "previous", read: "state 3", test: ">", at: 0.5, orNone: true }] },
      { from: 0, to: 1, when: [{ of: "copies", read: "state 3", fold: "least", test: ">", at: 0.5 }] },
      { from: 1, to: 0, when: [{ read: "times(beat)", test: ">", at: 3.5 }] },
    ],
  },
  // Contagion: one that is touched, or beside one that is lit, is lit; then it is spent for a while.
  spread: {
    label: "Spread",
    states: ["spreading", { name: "quiet", in: 0 }, { name: "lit", in: 0 }, { name: "spent", in: 0 }],
    arrows: [
      { from: 1, to: 2, when: [TAPPED, { of: "nearest", read: "state 2", test: ">", at: 0.5, ago: 0.12 }] },
      { from: 2, to: 3, when: [{ read: "time", test: ">", at: 0.4 }] },
      { from: 3, to: 1, when: [{ read: "time", test: ">", at: 1.5 }] },
    ],
  },
  // Fading over time: awake at a tap, drowsy and then asleep as it is left.
  sleep: {
    label: "Sleep",
    states: ["asleep", "awake", "drowsy"],
    arrows: [{ from: 0, to: 1, when: [TAPPED] }, { from: 1, to: 2, when: [{ read: "tapRecent(tap)", test: "<", at: 0.6 }] }, { from: 2, to: 0, when: [{ read: "tapRecent(tap)", test: "<", at: 0.2 }] }, { from: 2, to: 1, when: [TAPPED] }],
  },
};
const insideOf = (state: ChartRecipe["states"][number]): number | undefined => (typeof state === "string" ? undefined : state.in);
/** Whether `recipe` is of a group and its copies. */
export const forGroup = (recipe: ChartRecipe): boolean => recipe.states.some((state) => insideOf(state) !== undefined);
const RECIPE_INPUT = /(^|\()(tap|hold|beat)(?=\)|$)/;
/** Whether `recipe` can be made with what the scene has: one that reads a hold needs one. */
export const recipeFits = (recipe: ChartRecipe, inputs: RecipeInputs): boolean =>
  recipe.arrows.every(({ when }) => when.every(({ read }) => {
    const word = RECIPE_INPUT.exec(read)?.[2];
    return word === undefined || inputs[word as keyof RecipeInputs] !== undefined;
  }));
/** `recipe` as a chart of `""`, for the scene's own tap, hold and beat; `inside`, in one state that holds it, so that a group's copies each have their own. */
export function chartOf(recipe: ChartRecipe, inputs: RecipeInputs, inside?: string): Chart {
  const named = (read: string) => read.replace(RECIPE_INPUT, (_, before: string, word: string) => before + (inputs[word as keyof RecipeInputs] ?? word)).replace(/^state (\d+)$/, (_, i: string) => chartRef("", `s${Number(i) + 1}`));
  const n = recipe.states.length;
  const nested = forGroup(recipe);
  const beside = (i: number) => recipe.states.slice(0, i).filter((other) => insideOf(other) === insideOf(recipe.states[i]!)).length;
  // Two side by side; more, round a circle, the first at the left. With states inside, each level in a row, the rest under it.
  const at = (i: number) => (nested ? { x: beside(i) * 230, y: insideOf(recipe.states[i]!) === undefined && beside(i) > 0 ? 200 : 0 } : n === 2 ? { x: i * 230, y: 0 } : { x: Math.round(-150 * Math.cos((i / n) * 2 * Math.PI)), y: Math.round(-130 * Math.sin((i / n) * 2 * Math.PI)) });
  const boxed = inside !== undefined && !nested;
  const states = Object.fromEntries(recipe.states.map((state, i) => {
    const box = insideOf(state);
    return [`s${i + 1}`, { name: typeof state === "string" ? state : state.name, ...at(i), ...(boxed ? { in: "s0" } : box === undefined ? {} : { in: `s${box + 1}` }) }];
  }));
  return {
    states: boxed ? { s0: { name: inside, x: 0, y: 0 }, ...states } : states,
    arrows: Object.fromEntries(recipe.arrows.map(({ from, to, when, all }, i) => [`s${n + 1 + i}`, { from: `s${from + 1}`, to: `s${to + 1}`, ...(all === undefined ? {} : { all }), when: when.map((one) => ({ ...one, read: named(one.read) })) }])),
  };
}

/** A diagram kept to be used again: the chart, and what it was on, so that what it reads of itself can be found. */
export interface KeptMachine {
  readonly label: string;
  readonly on: string;
  readonly chart: Chart;
}
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * `chart` with `piece` beside it: another machine in the same diagram, to be
 * joined by arrows or moved inside a state. The piece's states, arrows and values
 * get ids of their own, and what it read of itself (on `from`) reads those.
 */
export function joined(chart: Chart, piece: Chart, on: string, from: string = on): Chart {
  const ids: Record<string, string> = {};
  let grown: Chart = chart;
  for (const id of [...Object.keys(piece.states), ...Object.keys(piece.arrows), ...Object.keys(piece.values ?? {})]) {
    ids[id] = freshId(grown);
    grown = { ...grown, states: { ...grown.states, [ids[id]!]: { name: "", x: 0, y: 0 } } };
  }
  const own = new RegExp(`${escaped(chartRef(from, ""))}(${Object.keys(ids).map(escaped).join("|")})(?![\\w])`, "g");
  const reads = (read: string) => read.replace(own, (_, id: string) => chartRef(on, ids[id]!));
  // To the right of what is there, level with it.
  const had = Object.values(chart.states).filter((state) => state.in === undefined);
  const mine = Object.values(piece.states).filter((state) => state.in === undefined);
  const dx = had.length === 0 ? 0 : Math.max(...had.map((state) => state.x)) + 260 - Math.min(...mine.map((state) => state.x));
  const names = Object.values(chart.states).map((state) => state.name);
  const values = Object.values(chart.values ?? {}).map((value) => value.name);
  return {
    states: { ...chart.states, ...Object.fromEntries(Object.entries(piece.states).map(([id, state]) => [ids[id]!, {
      ...state,
      name: state.in === undefined ? freshCalled(state.name, names) : state.name,
      x: state.x + dx,
      ...(state.in === undefined ? {} : { in: ids[state.in]! }),
      ...(state.does === undefined ? {} : { does: Object.fromEntries(Object.entries(state.does).filter(([value]) => ids[value] !== undefined).map(([value, rate]) => [ids[value]!, rate])) }),
    }])) },
    arrows: { ...chart.arrows, ...Object.fromEntries(Object.entries(piece.arrows).map(([id, arrow]) => [ids[id]!, { ...arrow, from: ids[arrow.from]!, to: ids[arrow.to]!, when: arrow.when.map((one) => ({ ...one, read: reads(one.read) })) }])) },
    ...(chart.values === undefined && piece.values === undefined ? {} : { values: { ...chart.values, ...Object.fromEntries(Object.entries(piece.values ?? {}).map(([id, value]) => [ids[id]!, { ...value, name: freshCalled(value.name, values) }])) } }),
  };
}
/** `piece` reading only what every thing has: an input, what is remembered of one, the time, and itself. For a thing it was not made on. */
export function portable({ label, on, chart }: KeptMachine): KeptMachine {
  const mine = chartRef(on, "");
  const stays = ({ read }: Condition) => read === "time" || isMeeting(read) || formulaOf(read) !== undefined || read.startsWith(mine) || inputOf(read) !== undefined;
  return { label, on, chart: { ...chart, arrows: Object.fromEntries(Object.entries(chart.arrows).map(([id, arrow]) => [id, { ...arrow, when: arrow.when.filter(stays) }])) } };
}
/** What a diagram is called when kept: its one outer state's name, or its first and how many more. */
export function calledOf(chart: Chart, taken: readonly string[]): string {
  const outer = statesInside(chart).map((id) => chart.states[id]!.name);
  return freshCalled(outer.length === 1 ? outer[0]! : `${outer[0]} +${outer.length - 1}`, taken);
}

const without = <T>(all: Readonly<Record<string, T>>, gone: (id: string) => boolean): Record<string, T> => Object.fromEntries(Object.entries(all).filter(([id]) => !gone(id)));
/** `chart` without the state `id`, what is inside it and every arrow on those. */
export function withoutChartState(chart: Chart, id: string): Chart {
  const gone = new Set([id, ...statesInside(chart, id)]);
  return { ...chart, states: without(chart.states, (one) => gone.has(one)), arrows: Object.fromEntries(Object.entries(chart.arrows).filter(([, { from, to }]) => !gone.has(from) && !gone.has(to))) };
}
export const withoutArrow = (chart: Chart, id: string): Chart => ({ ...chart, arrows: without(chart.arrows, (one) => one === id) });

/** `chart` with the state `id` inside `box`, or outermost: an arrow joins two of one level, so those it leaves behind go, and so does what its new level cannot read. */
export function movedInto(on: string, chart: Chart, id: string, box: string | undefined): Chart {
  const { in: _in, ...state } = chart.states[id]!;
  const states = { ...chart.states, [id]: { ...state, ...(box === undefined ? {} : { in: box }) } };
  const arrows = Object.fromEntries(Object.entries(chart.arrows).filter(([, { from, to }]) => states[from]!.in === states[to]!.in).map(([key, arrow]) => [key, arrow.from !== id ? arrow : { ...arrow, when: arrow.when.filter((one) => readable(on, { ...chart, states }, one, box !== undefined)) }]));
  return { ...chart, states, arrows };
}
/** Whether what is inside (a copy's) or outermost (the group's) can read `what`. */
function readable(on: string, chart: Chart, { of, read }: Reading, inside: boolean): boolean {
  if (inside ? of === "copies" : of !== undefined && of !== "copies") return false;
  const id = read.startsWith(chartRef(on, "")) ? read.slice(chartRef(on, "").length) : undefined;
  return inside || of === "copies" || id === undefined || chart.states[id]?.in === undefined;
}

/** The selectors offered: in a group, a copy's or the group's own; a thing alone has only itself, and the others by name. */
export const selectorsFor = (group: boolean, inside: boolean): readonly (Selector | undefined)[] =>
  !group ? [undefined] : inside ? [undefined, "group", "previous", "next", "nearest", "touching", "near", "others"] : [undefined, "copies"];

/** An arrow's conditions as a person would say them, ready to wait for, with the one number each has. */
export interface Trigger {
  readonly name: string;
  readonly when: readonly Condition[];
  /** Taken once all of `when` are so. */
  readonly all?: true;
}
/**
 * What an arrow of the chart on `on` may wait for at one touch: `inside`, an arrow
 * of a group's copies; `from`, the state it leaves. Of the whole group, its
 * copies' states; of a copy, the state it would go `to`.
 */
export function triggersFor(on: string, chart: Chart, arrow: ChartArrow, inputs: RecipeInputs, group: boolean): Trigger[] {
  const { from, to } = arrow;
  const box = chart.states[from]?.in;
  const tapped = (tap: string): Condition => ({ read: tap, test: ">", at: 0.1, rises: true });
  const { tap, hold, beat } = inputs;
  const theirs = group && box === undefined ? statesInside(chart, from).slice(1) : [];
  return [
    ...theirs.flatMap((id): Trigger[] => {
      const [name, read] = [chart.states[id]!.name, chartRef(on, id)];
      return [
        { name: `all ${name}`, when: [{ of: "copies", read, fold: "least", test: ">", at: 0.5 }] },
        { name: `3 ${name}`, when: [{ of: "copies", read, fold: "total", test: ">", at: 2.5 }] },
      ];
    }),
    ...(tap === undefined ? [] : [{ name: "tap", when: [tapped(tap)] }, { name: "3 taps", when: [{ read: timesRead(tap), test: ">", at: 2.5 } as const] }]),
    ...(tap === undefined || !group || box === undefined ? [] : [{ name: "tap, in turn", all: true as const, when: [{ ...tapped(tap), of: "group" as const }, { of: "previous" as const, read: chartRef(on, to), test: ">" as const, at: 0.5, orNone: true as const }] }]),
    ...(!group || box === undefined ? [] : [{ name: `beside one ${chart.states[to]!.name}`, when: [{ of: "nearest", read: chartRef(on, to), test: ">", at: 0.5, ago: 0.12 } as const] }]),
    ...(hold === undefined ? [] : [{ name: "held", when: [{ read: hold, test: ">", at: 0.1 } as const] }, { name: "let go", when: [{ read: hold, test: "<", at: 0.1 } as const] }]),
    ...(beat === undefined ? [] : [{ name: "2 beats", when: [{ read: timesRead(beat), test: ">", at: 1.5 } as const] }]),
    { name: "2 seconds", when: [{ read: "time", test: ">", at: 2 }] },
  ];
}
/** Whether `one` waits for so many of something, a whole number: how often an input came, or how many copies are in a state. */
export const isCount = (one: Condition): boolean => timesOf(one.read) !== undefined || one.fold === "total";
/** The number `one` is so from, as people count: over 2.5 is 3. Under it, the most there may be. */
export const countOf = ({ at, test }: Condition): number => (test === ">" ? Math.floor(at) + 1 : Math.ceil(at) - 1);
export const lineAt = (test: ">" | "<", count: number): number => (test === ">" ? count - 0.5 : count + 0.5);

type Edit = { readonly definition: EntityDefinition; readonly racks: readonly string[] };
/** The motions that `state` of the chart on `on` plays, by rack: what it moves. */
export const movedByState = (definition: EntityDefinition, on: string, state: string): [string, BehaviourUse][] =>
  Object.entries(definition.racks ?? {}).filter((entry): entry is [string, BehaviourUse] => isBehaviour(entry[1]) && entry[1].in?.value === shareRef(on, state));

/** `definition` with `state` moving `knob`, by `moves`. */
export function withMoved(definition: EntityDefinition, racks: readonly string[], on: string, state: string, knob: Knob, moves: readonly BehaviourMove[]): Edit & { readonly rack: string } {
  const rack = freshRack(definition, `${chartsOf(definition)[on]!.states[state]!.name} ${knob.label}`);
  return { definition: { ...definition, racks: { ...definition.racks, [rack]: { behaviour: "follows", on: knob.component, in: { value: shareRef(on, state) }, moves } } }, racks: [...racks, rack], rack };
}
/** The most shapes a new state colours by itself: in more, it is not plain what it is of. */
const COLOURED = 4;
/** Hidden or faint: a colour nobody would see change. */
const isSeen = (knobs: readonly Knob[], component: string, colour: string): boolean => {
  const amount = knobs.find((knob) => knob.property === `${component}.${colour === "fill" ? "fillAmount" : `${colour}Width`}`);
  return amount === undefined ? colour === "fill" : amount.rest > 0.05;
};
/**
 * `definition` with each of `states` looking like one: what it is of goes to the
 * colour the state has in the diagram (`colourOf`), its fill or, hollow, its
 * stroke; or, with no colour to see, grows. Changed as anything is in a state.
 * `parts` are the components it is of; the first state of a level is the thing as it is.
 */
export function withLooks(definition: EntityDefinition, racks: readonly string[], on: string, states: readonly string[], knobs: readonly Knob[], parts: readonly string[], colourOf: (state: string) => { readonly l: number; readonly c: number; readonly h: number }): Edit {
  const chart = chartsOf(definition)[on];
  if (chart === undefined) return { definition, racks };
  const ofColour = parts.flatMap((component) => {
    const its = knobs.filter((knob) => knob.component === component && knob.channels !== undefined);
    const one = ["fill", "stroke"].flatMap((colour) => (isSeen(knobs, component, colour) ? its.filter((knob) => knob.property === `${component}.${colour}.l`) : []))[0];
    return one === undefined ? [] : [one];
  });
  const sizes = parts.flatMap((component) => knobs.filter((knob) => knob.property === `${component}.scale`)).slice(0, 1);
  let edit: Edit = { definition, racks };
  for (const id of states) {
    if (chart.states[id] === undefined || statesInside(chart, chart.states[id]!.in)[0] === id) continue;
    if (ofColour.length > 0 && ofColour.length <= COLOURED) for (const knob of ofColour) {
      const { l, c, h } = colourOf(id);
      const own = knob.rests![2]!;
      const near = own + ((((h - own) % 360) + 540) % 360) - 180;
      edit = withMoved(edit.definition, edit.racks, on, id, knob, [l, c, near].map((toward, k) => ({ to: knob.channels![k]!, blend: "mix", toward: +toward.toFixed(3) })));
    } else for (const knob of sizes) edit = withMoved(edit.definition, edit.racks, on, id, knob, [{ to: knob.property, scale: +(0.25 * (knob.rest || 1)).toFixed(3) }]);
  }
  return { definition: edit.definition, racks: edit.racks };
}
/** `move` by `amount`, or by that much of `source` once it has gone `range` from `rest`. */
export function moveBy(move: BehaviourMove, amount: number, by?: { readonly from: string; readonly rest: number; readonly range: number }): BehaviourMove {
  const { by: _by, ...plain } = move;
  if (by === undefined) return { ...plain, scale: amount };
  const much = amount / by.range;
  return { ...plain, scale: -much * by.rest || 0, by: [{ from: by.from, amount: much }] };
}
/** The amount a move was given by `moveBy`, and what it is by. */
export const amountOf = (move: BehaviourMove, rangeOf: (source: string) => number): { readonly amount: number; readonly from?: string } => {
  const [wire] = move.by ?? [];
  return wire === undefined ? { amount: move.scale ?? 1 } : { amount: wire.amount * rangeOf(wire.from), from: wire.from };
};
/** A reading as a motion takes it: through its group's selectors, or, of a thing alone, by name. */
export const sourceOf = (reading: Reading, group: string | undefined): string => (group === undefined ? reading.read : written(reading, group));
export const readingFrom = (source: string): Reading => readingOf(source)?.reading ?? { read: source };

/**
 * `definition` with nothing left in its states of what it no longer has: a
 * chart on a component that went, an arrow's reading of a property that did,
 * and motions played by a state that is gone. The same object where there is
 * nothing to drop. `brought`, the states its components come with.
 */
export function chartsTidied(definition: EntityDefinition, racks: readonly string[], components: Readonly<Record<string, unknown>>, properties: Readonly<Record<string, unknown>>, brought: Readonly<Record<string, Chart>> = {}): Edit {
  const all = definition.charts;
  const text = JSON.stringify(definition.racks ?? {});
  if (all === undefined && !text.includes(" states.") && !text.includes("› ")) return { definition, racks };
  let cut = false;
  const charts = Object.fromEntries(Object.entries(all ?? {}).filter(([on]) => on === "" || Object.hasOwn(components, on) || ((cut = true), false)));
  const found = (read: string): boolean => read === "time" || isMeeting(read) || formulaOf(read) !== undefined || inputOf(read) !== undefined || Object.hasOwn(properties, read) || Object.hasOwn(definition.properties, read) || chartAt({ ...brought, ...charts }, read) !== undefined;
  for (const [on, chart] of Object.entries(charts)) {
    const arrows = Object.fromEntries(Object.entries(chart.arrows).map(([id, arrow]): [string, ChartArrow] => {
      const when = arrow.when.filter((one) => found(one.read));
      return [id, when.length === arrow.when.length ? arrow : { ...arrow, when }];
    }));
    const states = Object.fromEntries(Object.entries(chart.states).map(([id, state]): [string, ChartState] => {
      const does = without(state.does ?? {}, (value) => !Object.hasOwn(chart.values ?? {}, value));
      return [id, Object.keys(does).length === Object.keys(state.does ?? {}).length ? state : { ...state, does }];
    }));
    if (Object.entries(arrows).every(([id, arrow]) => arrow === chart.arrows[id]) && Object.entries(states).every(([id, state]) => state === chart.states[id])) continue;
    cut = true;
    charts[on] = { ...chart, arrows, states };
  }
  // Only what a chart or a selector gives is this's business: the rest a motion reads is `pruned`'s.
  const lost = (from: string): boolean => {
    const read = readingOf(from)?.reading.read ?? from;
    return (read !== from || / states\./.test(read)) && !found(read);
  };
  const kept: Record<string, RackDefinition> = {};
  for (const [rack, use] of Object.entries(definition.racks ?? {})) {
    if (!isBehaviour(use) || !sourcesOf(use).some(lost)) {
      kept[rack] = use;
      continue;
    }
    cut = true;
    if (Object.values(use.in ?? {}).some((from) => typeof from === "string" && lost(from))) continue;
    const wires = <T extends BehaviourWire>(these: readonly T[]) => these.filter(({ from }) => !lost(from));
    const eased = <T extends { readonly by?: readonly BehaviourWire[] }>(it: T): T => (it.by === undefined || wiresKept(it.by, lost) ? it : { ...it, by: wires(it.by) });
    kept[rack] = { ...use, moves: use.moves.map(eased), ...(use.adds === undefined ? {} : { adds: Object.fromEntries(Object.entries(use.adds).map(([port, adds]) => [port, wires(adds).map(eased)])) }) };
  }
  if (!cut) return { definition, racks };
  const { charts: _charts, ...rest } = definition;
  return { definition: { ...rest, ...(Object.keys(charts).length === 0 ? {} : { charts }), ...(definition.racks === undefined ? {} : { racks: kept }) }, racks: racks.filter((rack) => definition.racks?.[rack] === undefined || Object.hasOwn(kept, rack)) };
}
const wiresKept = (by: readonly BehaviourWire[], lost: (from: string) => boolean) => !by.some(({ from }) => lost(from));

// ---------------------------------------------------------------- where it is drawn

export interface Rect {
  /** Its middle. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
export type Points = Record<string, { x: number; y: number }>;
export const pointsOf = (chart: Chart): Points => Object.fromEntries(Object.entries(chart.states).map(([id, { x, y }]) => [id, { x, y }]));
const PILL = { w: 116, h: 46 };
/** One that holds a dot for each copy in it. */
const HOLDS = { w: 104, h: 64 };

/** Where the state `id` is drawn: a pill, or a box round those inside it. `fixed` keeps a box as it was while one of its own is dragged. */
export function rectOf(chart: Chart, at: Readonly<Points>, id: string, dotted: boolean, fixed: Readonly<Record<string, Rect>> = {}): Rect {
  if (fixed[id] !== undefined) return fixed[id]!;
  const inside = statesInside(chart, id);
  if (inside.length === 0) return { ...at[id]!, ...(dotted && chart.states[id]!.in !== undefined ? HOLDS : PILL) };
  const rects = inside.map((one) => rectOf(chart, at, one, dotted, fixed));
  const [left, right] = [Math.min(...rects.map((r) => r.x - r.w / 2)) - 12, Math.max(...rects.map((r) => r.x + r.w / 2)) + 12];
  const [top, bottom] = [Math.min(...rects.map((r) => r.y - r.h / 2)) - 46, Math.max(...rects.map((r) => r.y + r.h / 2)) + 24];
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
}

const wide = (text: string) => text.length * 7.2;
/**
 * Where the states go so that none lies on another, nor on an arrow, each with
 * room for what its arrows say (`says`). They stay where they are otherwise;
 * `held`, the one just put down, stays there and the others make way.
 */
export function settled(chart: Chart, dotted: boolean, says: (arrow: ChartArrow) => string, held?: string): Points {
  const at = pointsOf(chart);
  const rect = (id: string) => rectOf(chart, at, id, dotted);
  const shift = (id: string, dx: number, dy: number) => {
    at[id] = { x: at[id]!.x + dx, y: at[id]!.y + dy };
    for (const one of statesInside(chart, id)) shift(one, dx, dy);
  };
  const arrows = Object.values(chart.arrows);
  // What is inside first: a box is as large as what it holds.
  for (const box of [...statesInside(chart).filter((id) => statesInside(chart, id).length > 0), undefined]) {
    const list = statesInside(chart, box);
    for (let round = 0; round < 40; round++) {
      let moved = false;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const [one, other] = [list[i]!, list[j]!];
        const [a, b] = [rect(one), rect(other)];
        const between = arrows.filter(({ from, to }) => (from === one && to === other) || (from === other && to === one));
        const room = between.length > 0 ? Math.max(116, ...between.map((arrow) => wide(says(arrow)) + 24)) : 30;
        const gx = (a.w + b.w) / 2 + room - Math.abs(a.x - b.x);
        const gy = (a.h + b.h) / 2 + (between.length > 0 ? 66 : 26) - Math.abs(a.y - b.y);
        if (gx <= 0.01 || gy <= 0.01) continue;
        moved = true;
        const across = gx - (room - 30) < gy;
        const [dx, dy] = across ? [b.x >= a.x ? gx : -gx, 0] : [0, b.y >= a.y ? gy : -gy];
        const stays = one === held ? 0 : other === held ? 1 : 0.5;
        shift(one, -dx * stays, -dy * stays);
        shift(other, dx * (1 - stays), dy * (1 - stays));
      }
      for (const id of list) {
        if (statesInside(chart, id).length > 0) continue;
        for (const { from, to } of arrows) {
          if (from === id || to === id || chart.states[from]!.in !== box) continue;
          const [r, a, b] = [rect(id), rect(from), rect(to)];
          const [dx, dy] = [b.x - a.x, b.y - a.y];
          const len = Math.hypot(dx, dy) || 1;
          const along = ((r.x - a.x) * dx + (r.y - a.y) * dy) / len;
          if (along < 0 || along > len) continue;
          const [nx, ny] = [-dy / len, dx / len];
          const off = (r.x - a.x) * nx + (r.y - a.y) * ny;
          const need = (r.w * Math.abs(nx) + r.h * Math.abs(ny)) / 2 + 44;
          if (Math.abs(off) >= need - 1) continue;
          moved = true;
          const by = (off < 0 ? -1 : 1) * (need - Math.abs(off));
          shift(id, nx * by, ny * by);
        }
      }
      if (!moved) break;
    }
  }
  for (const id of statesInside(chart)) if (statesInside(chart, id).length > 0) at[id] = { x: rect(id).x, y: rect(id).y };
  return at;
}

/** `chart` with its states where `settled` puts them. */
export function laid(chart: Chart, dotted: boolean, says: (arrow: ChartArrow) => string, held?: string): Chart {
  const at = settled(chart, dotted, says, held);
  return { ...chart, states: Object.fromEntries(Object.entries(chart.states).map(([id, state]) => [id, { ...state, x: Math.round(at[id]!.x), y: Math.round(at[id]!.y) }])) };
}

/** An arrow from one edge to the other: its ends, the way it goes, and the side its words are on. One of a pair keeps to its side. */
export interface Run {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly ux: number;
  readonly uy: number;
  readonly nx: number;
  readonly ny: number;
}
export function runOf(a: Rect, b: Rect, pair: boolean): Run {
  let [ax, ay, bx, by] = [a.x, a.y, b.x, b.y];
  // Straight up or across where the two are level that way.
  const lap = (p: number, pw: number, q: number, qw: number) => [Math.max(p - pw / 2, q - qw / 2), Math.min(p + pw / 2, q + qw / 2)] as const;
  const [left, right] = lap(a.x, a.w, b.x, b.w);
  const [top, bottom] = lap(a.y, a.h, b.y, b.h);
  if (right - left > 60 && right - left >= bottom - top) ax = bx = (left + right) / 2;
  else if (bottom - top > 36) ay = by = (top + bottom) / 2;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
  const [nx, ny] = [uy, -ux];
  const off = pair ? 11 + 11 * Math.abs(uy) : 0;
  ax += nx * off;
  bx += nx * off;
  ay += ny * off;
  by += ny * off;
  const out = (r: Rect, x: number, y: number, dx: number, dy: number) => Math.min(
    dx === 0 ? Infinity : (dx > 0 ? r.x + r.w / 2 - x : x - r.x + r.w / 2) / Math.abs(dx),
    dy === 0 ? Infinity : (dy > 0 ? r.y + r.h / 2 - y : y - r.y + r.h / 2) / Math.abs(dy),
  );
  const [p, q] = [out(a, ax, ay, ux, uy) + 2, out(b, bx, by, -ux, -uy) + 3];
  return { x1: ax + ux * p, y1: ay + uy * p, x2: bx - ux * q, y2: by - uy * q, ux, uy, nx, ny };
}
/** Where an arrow's words go. */
export function wordsAt({ x1, y1, x2, y2, uy, nx, ny }: Run, text: string): { readonly x: number; readonly y: number; readonly anchor: "start" | "middle" | "end" } {
  const side = Math.abs(nx) > 0.5;
  const off = side ? 12 : 17 + Math.abs(uy) * text.length * 3.6;
  return { x: (x1 + x2) / 2 + nx * off, y: (y1 + y2) / 2 + ny * off, anchor: !side ? "middle" : nx > 0 ? "start" : "end" };
}
/** What is shown of the whole diagram, its words included: left, top, width, height. */
export function boundsOf(rects: readonly Rect[], runs: readonly { readonly run: Run; readonly text: string }[]): readonly [number, number, number, number] {
  let left = Math.min(...rects.map((r) => r.x - r.w / 2));
  let right = Math.max(...rects.map((r) => r.x + r.w / 2));
  for (const { run, text } of runs) {
    const { x, anchor } = wordsAt(run, text);
    if (anchor === "start") right = Math.max(right, x + wide(text));
    if (anchor === "end") left = Math.min(left, x - wide(text));
  }
  const [top, bottom] = [Math.min(...rects.map((r) => r.y - r.h / 2)), Math.max(...rects.map((r) => r.y + r.h / 2))];
  const w = Math.max(right - left + 12, 340);
  return [(left + right) / 2 - w / 2, top - 12, w, bottom - top + 24];
}

/**
 * How a reading is shown and given: what is kept (from 0 to 1, or a property's own
 * number) as people count it. `falls` is one that is kept falling as what is shown
 * rises (how recent a tap is, shown as how long since), so over and under change places.
 */
export interface Counted {
  readonly per: number;
  /** What it is shown as at 0, where that is not 0: a width in pixels. */
  readonly base?: number;
  readonly unit: string;
  readonly falls?: true;
}
const LONGEST_HOLD = 4;
const MOST_TIMES = 8;
const FASTEST_PACE = 6;
/** How what is remembered of an input, or a value from 0 to 1, is counted; `within` is how far back `recent` looks, in seconds. */
export function countedOf(expression: string | undefined, within: number): Counted {
  if (expression?.endsWith("Recent") === true) return { per: within, unit: "s", falls: true };
  if (expression?.endsWith("Length") === true) return { per: LONGEST_HOLD, unit: "s" };
  if (expression?.endsWith("Count") === true) return { per: MOST_TIMES, unit: "" };
  if (expression?.endsWith("Pace") === true) return { per: FASTEST_PACE, unit: "/s" };
  return { per: 100, unit: "%" };
}
export const toCounted = ({ per, base = 0, falls }: Counted, value: number): number => (falls === true ? 1 - value : value) * per + base;
export const fromCounted = ({ per, base = 0, falls }: Counted, shown: number): number => (falls === true ? 1 - (shown - base) / per : (shown - base) / per);
/** The side of its line a reading is on as it is shown. */
export const sideShown = ({ falls }: Counted, test: ">" | "<"): ">" | "<" => (falls !== true ? test : test === ">" ? "<" : ">");

/** `definition` with a second state like `id` beside it: what it moves and fills, and no arrows. What is inside it is not copied. */
export function withCopied(definition: EntityDefinition, racks: readonly string[], on: string, id: string): Edit & { readonly id: string } {
  const chart = chartsOf(definition)[on]!;
  const [made, state] = [freshId(chart), chart.states[id]!];
  const name = freshCalled(state.name, Object.values(chart.states).map((one) => one.name));
  let next: EntityDefinition = { ...definition, charts: { ...definition.charts, [on]: { ...chart, states: { ...chart.states, [made]: { ...state, name, y: state.y + 90 } } } } };
  const more: string[] = [];
  for (const [rack, use] of movedByState(definition, on, id)) {
    const called = freshRack(next, rack.startsWith(state.name) ? `${name}${rack.slice(state.name.length)}` : `${name} ${rack}`);
    next = { ...next, racks: { ...next.racks, [called]: { ...use, in: { ...use.in, value: shareRef(on, made) } } } };
    if (racks.includes(rack)) more.push(called);
  }
  return { definition: next, racks: [...racks, ...more], id: made };
}
