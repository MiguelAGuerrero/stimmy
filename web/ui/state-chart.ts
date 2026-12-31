// A thing's states, as one diagram to draw on (docs/mockups/group-states.html,
// src/scene/chart.ts), in the States view.
//
//   at rest       a row a state, with where it goes and when; where there is
//                 room, the diagram in its place: a pill a state, filled as
//                 far as it is on; one that holds others a box round them,
//                 with a dot for each of a group's copies in the one it is in
//   ＋ dragged     to a state: an arrow. To nowhere: a new state and an arrow
//   dragged       a state moves; into another, it is inside it; out, it is not
//   beside each   what it drives (./drives.ts): the sounds that play in it, then
//                 the shapes it moves, a chip each, lit as they do; and last
//                 the sounds that play in any
//   an arrow      what it waits for, a chip each. The drawer's views are its
//                 own while it is open (`views`): When, what is waited for most
//                 as one would say it (`triggersFor`), Input, then those a thing
//                 has, then States and Time, each with the tiles that view
//                 has. The one touched is what is waited for, and under them
//                 its slider sets the line. Under a number, its last ten
//                 seconds: what it reads against its line, the state the
//                 thing was in, and when the arrow was taken. The line is
//                 dragged, the strip looks back
//   a state       what it moves, and the values it fills and drains, then
//                 where it goes
//   added         under the states, always there and each by its name: a state,
//                 what is ready made, and these saved among it. What is done to
//                 a state open is under it in the same way. Nothing takes the
//                 states away while something is added
//
// What is read is picked in two steps, whose and which: a selector, then one
// of the values of what it finds. Nothing here asks for an event.
//
// It is kept between renders: the panel is drawn afresh, the diagram glides.

import { chartsOf, componentKind, isUnseen, CHART_OVER, chartAt, chartRef, controlsOf, countWord, copyCentres, copyScope, componentProperties, foundFrom, formulaOf, formulaRef, inputOf, isArrangement, isMeeting, machineRef, mainChart, MANY, meetingBy, metBy, MOVING, memoryOf, memoryRead, OFF, ownOf, ownRefs, pathName, refOf, rulesOfEach, ruleWord, SECTIONS, shareRef, statesInside, timesOf, type BehaviourMove, type BehaviourUse, type Chart, type ChartArrow, type ChartState, type Condition, type Meeting, type EntityDefinition, type Fold, type PropertySection, type Reader, type Reading, type Registry, type Scope, type Selector } from "../../src/scene/index.ts";
import { dropMachine, keepMachine, keptMachines } from "../kept-machines.ts";
import { amountOf, boundsOf, calledOf, chartOf, countedOf, distinct, fromCounted, joined, portable, freshCalled, freshId, laid, movedByState, movedInto, moveBy, pointsOf, readingFrom, recipeFits, RECIPES, rectOf, runOf, selectorsFor, sideShown, sourceOf, toCounted, triggersFor, countOf, forGroup, isCount, lineAt, withLooks, type RecipeInputs, type Trigger, withCalled, withCopied, withMoved, withoutArrow, withoutChartState, wordsAt, type Counted, type Points, type Rect } from "./chart-edits.ts";
import { partLabel } from "./compose.ts";
import { el } from "./dom.ts";
import { emptyView } from "./empty-view.ts";
import { hexToOklch, oklchToHex } from "../render/colour.ts";
import type { Knob } from "./entity-graph.ts";
import { alike, drivenBy } from "./drives.ts";
import { componentIcon, icon, type IconName } from "./icons.ts";
import { baseOf, movesOn } from "./links.ts";
import { MEMORIES } from "./history.ts";
import type { ShownValue } from "./measures.ts";
import { reveal } from "./shell.ts";
import { numberControl, type Scale } from "./number.ts";
import { freshRule, readBy, refusedLine, setOf, stateCalled, withBegun, withoutRule, withRule, withRuleCalled } from "./rule-edits.ts";
import { heldAt, type Held } from "./state-lens.ts";

/** A state or an arrow gone into, as the States view's level: "chart:s3". */
export const CHART = "chart:";
export const chartKey = (id: string): string => `${CHART}${id}`;
const idOf = (key: string | undefined): string | undefined => (key?.startsWith(CHART) === true ? key.slice(CHART.length) : undefined);

/** Whose states these are: a component, a group (its copies having their own), or the whole entity. */
export interface Subject {
  readonly on: string;
  readonly group?: string;
  readonly copies: readonly Scope[];
  /** What each is called, where they are a component's instances inside copies of others. */
  readonly names?: readonly string[] | undefined;
}
/** Whose states the level at `scope` shows: anywhere in a group, the group's. */
export function subjectOf(definition: EntityDefinition, scope: string | undefined, registry: Registry): Subject {
  const components = definition.components ?? {};
  const own = Object.entries(components).filter(([, use]) => use.parent === undefined && use.made === undefined);
  const groups = Object.keys(definition.arrangements ?? {});
  // An entity that is one thing: that.
  const at = scope ?? (own.length + groups.length === 1 ? own[0]?.[0] ?? pathName(groups[0]!) : undefined);
  if (at === undefined) return { on: "", copies: [] };
  const group = components[at]?.made ?? groups.find((name) => pathName(name) === at || name === at);
  // A component inside copies of others has its states for each place it is in: there, or anywhere in a group that has no other.
  const nested = definition.reached?.charted?.filter(({ names }) => names !== undefined && names[0]!.startsWith(`${group} `)) ?? [];
  const its = nested.find(({ arrangement, path, names }) => at === path || at.startsWith(`${arrangement} › `) || names!.some((name) => at.startsWith(`${name} `))) ?? (group !== undefined && chartsOf(definition)[pathName(group)] === undefined ? nested[0] : undefined);
  if (its !== undefined) return { on: its.path, group: its.arrangement, copies: its.copies, names: its.names };
  const root = group === undefined ? undefined : definition.arrangements?.[group];
  if (group === undefined || root === undefined || !isArrangement(root) || !Object.hasOwn(components, pathName(group))) return { on: at, copies: [] };
  return { on: pathName(group), group, copies: copyCentres(root, registry).map((one, i, all) => copyScope(one, i, all.length)) };
}
/** What a state or an arrow is called on the trail. */
export function chartWord(definition: EntityDefinition, scope: string | undefined, key: string, registry: Registry): string | undefined {
  const chart = chartsOf(definition)[subjectOf(definition, scope, registry).on];
  const id = idOf(key);
  if (chart === undefined || id === undefined) return undefined;
  const arrow = chart.arrows[id];
  return arrow === undefined ? chart.states[id]?.name : `${chart.states[arrow.from]?.name} → ${chart.states[arrow.to]?.name}`;
}

export interface ChartHooks {
  readonly registry: Registry;
  /** The chosen entity's, expanded. */
  readonly definition: () => EntityDefinition;
  readonly racks: () => readonly string[];
  readonly knobs: () => readonly Knob[];
  /** The values of a component its own views show, as they show them (web/ui/focus.ts). */
  readonly shows: (component: string) => readonly ShownValue[];
  /** The inputs of a tap and a hold, and what they are called. */
  readonly tap: () => { readonly input: string; readonly label: string } | undefined;
  readonly hold: () => { readonly input: string; readonly label: string } | undefined;
  /** The input that comes on every beat of the scene. */
  readonly beat: () => string | undefined;
  /** What a node, a property or an input of the entity is now. */
  readonly now: (name: string) => number | undefined;
  /** Every input the scene has, those of a tap and a hold first: what it is called, and whether it is a moment. */
  readonly inputs: () => readonly { readonly input: string; readonly label: string; readonly moment: boolean }[];
  /** Whether the scene gives an input so called, whatever its shape. */
  readonly isInput: (name: string) => boolean;
  /** Say why something was not done. */
  readonly say: (why: string) => void;
  /** The scene's formulas that take nothing, by name: each a value. */
  readonly formulas: () => readonly string[];
  /** The phase a machine is in. */
  readonly phase: (node: string) => string | undefined;
  /** The scene's clock, in seconds. */
  readonly time: () => number;
  /** How loud a voice of the entity sounds now, 0 to 1; one that is struck, as it rings out. */
  readonly sounding: (voice: string) => number;
  readonly change: (definition: EntityDefinition, racks: readonly string[]) => string | undefined;
  /** A state pressed: the whole of the thing is opened as it is in that state (web/ui/state-lens.ts). */
  readonly enter: (held: Held) => void;
}
export interface ChartAt {
  readonly open?: string;
  readonly scope?: string;
  readonly pick: (key: string | undefined) => void;
  /** Go to a motion. */
  readonly motion: (rack: string) => void;
  /** What is said where there are none; nothing if empty. */
  readonly none: string;
}
export interface StateChart {
  /** The view, drawn for where it is; undefined where nothing can have states. */
  render(at: ChartAt): HTMLElement | undefined;
  /** What is done here, for the drawer's header: what may be added, or done to what is open. */
  readonly tools: HTMLElement;
  /** The views of the arrow that is open, for the drawer's own; none while none is. */
  readonly views: readonly HTMLElement[];
  /** Call the state `id` of the thing drawn `name`. */
  rename(id: string, name: string): void;
  draw(): void;
}

/** The colour a state is drawn in, wherever it is named. */
export const stateColour = (chart: Chart, id: string): string => COLOURS[Math.max(0, Object.keys(chart.states).indexOf(id)) % COLOURS.length]!;
const COLOURS = ["#8a9aff", "#ff9d6b", "#5fd6b0", "#e58cff", "#f1d36a", "#6fc7ff", "#ff8fb1", "#a9dd6c"];
const SVG = "http://www.w3.org/2000/svg";
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Readonly<Record<string, string | number>> = {}, ...children: Node[]): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  set(node, attributes);
  node.append(...children);
  return node;
}
const set = (node: Element, attributes: Readonly<Record<string, string | number>>) => {
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, typeof value === "number" ? value.toFixed(1) : value);
};
const button = (className: string, label: string | undefined, run: () => void, ...children: (Node | string)[]) => {
  const it = el("button", className, ...children);
  it.type = "button";
  if (label !== undefined) it.setAttribute("aria-label", label);
  it.addEventListener("click", run);
  return it;
};
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** Ten seconds, twenty to a second. */
const EVERY = 0.05;
const KEPT = 200;
/** The most an arrow's number of taps, or beats, is slid to; more can be typed. */
const MOST_COUNTED = 16;
/** The most copies drawn as dots; more are only counted. */
const DOTS = 24;
/** The most whose past is kept: past it, only the chosen one's. */
const PASTS = 40;
interface Sample {
  readonly values: ReadonlyMap<string, number>;
  readonly phases: ReadonlyMap<string, string>;
}

/** The views an arrow has: what it may wait for, under the names and in the order the drawer has them. */
const VIEWS = ["When", "Input", "Transform", "Shape", "Appearance", "Voice", "Rules", "Formulas", "States", "Near", "Time"] as const;
type View = (typeof VIEWS)[number];
const VIEW_FACES: Readonly<Record<View, IconName>> = { When: "event", Input: "touch", Transform: "move", Shape: "polygon", Appearance: "colour", Voice: "voice", Rules: "tree", Formulas: "expression", States: "state", Near: "near", Time: "after" };
const VIEW_OF: Readonly<Record<PropertySection, View>> = { transform: "Transform", shape: "Shape", appearance: "Appearance", sound: "Voice" };

/** What a copy is among the rest, in words, and what an arrow first waits for of it. */
const MEETS: Readonly<Record<Meeting, { readonly label: string; readonly min: number; readonly max: number; readonly unit: string; readonly test: ">" | "<"; readonly at: number }>> = {
  "its gap": { label: "gap", min: -50, max: 200, unit: " px", test: "<", at: 20 },
  "its touching": { label: "touches", min: 0, max: 6, unit: "", test: ">", at: 0.5 },
  "its near": { label: "near it", min: 0, max: 12, unit: "", test: ">", at: 2.5 },
  "its across": { label: "across", min: -250, max: 250, unit: " px", test: ">", at: 0 },
  "its down": { label: "down", min: -250, max: 250, unit: " px", test: ">", at: 0 },
};

/** Whose value, as the picker shows it. */
const WHO: Readonly<Record<Selector, string>> = { group: "group", previous: "previous", next: "next", nearest: "nearest", touching: "touching", near: "near", others: "others", copies: "copies" };

export function createStateChart(hooks: ChartHooks): StateChart {
  const board = svg("svg", { class: "chart-board", role: "group", "aria-label": "States" });
  /** What may be added, one line of it, swiped along: as many as there are never move the diagram, nor it them. */
  const pads = el("div", "chart-pads scroll-x");
  /** With no states yet: what every empty view says (ui/empty-view.ts), a first state or one ready made. */
  const blank = el("div", "chart-blank");
  const panel = el("div", "chart-panel");
  const list = el("div", "chart-list");
  const tools = el("span", "chart-tools");
  // The list, until the drawer is known to have room for the diagram.
  /** Under the diagram, what each state drives. */
  const under_ = el("div", "chart-drives");
  const element = el("div", "chart short", list, board, blank, under_, pads, panel);
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  let at: ChartAt;
  let subject: Subject = { on: "", copies: [] };
  let chart: Chart = { states: {}, arrows: {} };
  let whose = "";
  let copy = 0;
  /** The condition, or the motion, of what is open that is being set. */
  let on = 0;
  /** What the picker is open for. */
  let picking: "add" | undefined;
  /** The view of the arrow open, and the thing whose values it shows; that of what it waits for until one is chosen. */
  let view_: View | undefined;
  let thing: string | undefined;
  /** In Time, that how long the crossing takes is what is set. */
  let crossing = false;
  /** What of the header is open, in place of what is under it: what may be added, or what is done to what is open. */
  /** What is ready made, shown; and the states a new arrow may go to. */
  let ready = false;
  let joining = false;
  /** In the list, the state asked where else it goes. */
  let joiningFrom: string | undefined;
  /** The property a state is to change by a value, that value still to be picked. */
  let pending: Knob | undefined;
  let finds: Selector | undefined;

  // ------------------------------------------------------------ reading what is there

  const definition = () => hooks.definition();
  const dotted = () => subject.group !== undefined && subject.copies.length <= DOTS;
  const colourOf = (id: string) => COLOURS[Object.keys(chart.states).indexOf(id) % COLOURS.length]!;
  const own = () => (subject.group === undefined ? [] : ownRefs(subject.on, chart));
  const readerOf = (box: string | undefined, i: number | undefined): Reader => {
    const refs = new Set(own());
    const properties = definition().reached?.properties ?? {};
    return { on: subject.on, ...(box === undefined ? {} : { box }), ...(subject.group === undefined ? {} : { arrangement: subject.group, names: subject.names }), ...(i === undefined || subject.group === undefined ? {} : { copy: i }), isOwn: (name) => refs.has(name), hasOwn: (name) => Object.hasOwn(properties, name) };
  };
  /** What a reading comes to, given what each name is: for the copy `i`, or the whole. */
  const worked = (one: Reading, box: string | undefined, i: number | undefined, value: (name: string) => number | undefined): number | undefined => {
    const is = workedOut(one, box, i, value);
    if (is !== undefined && formulaOf(one.read) !== undefined) {
      const { min, max } = reaching.get(one.read) ?? { min: 0, max: 1 };
      if (is < min || is > max) reaching.set(one.read, { min: Math.min(min, is), max: Math.max(max, is) });
    }
    return is;
  };
  const workedOut = ({ of, read, fold = "most" }: Reading, box: string | undefined, i: number | undefined, value: (name: string) => number | undefined): number | undefined => {
    const bodies = definition().reached?.charted?.find(({ arrangement }) => arrangement === subject.group)?.bodies ?? [];
    if (isMeeting(read) && (of === undefined || of === "group")) return i === undefined || of === "group" ? undefined : meetingBy(read, i, bodies, value);
    if (of === undefined || of === "group" || subject.group === undefined) {
      const ref = refOf(read, of === "group" ? readerOf(undefined, undefined) : readerOf(box, i));
      return ref === undefined ? undefined : value(ref);
    }
    const found = (MOVING.has(of) ? metBy(of, i ?? 0, bodies, value) : foundFrom(of, i ?? 0, subject.copies)).flatMap((j) => {
      if (isMeeting(read)) return meetingBy(read, j, bodies, value) ?? [];
      const ref = refOf(read, readerOf(box, j));
      const is = ref === undefined ? undefined : value(ref);
      return is === undefined ? [] : [is];
    });
    if (found.length === 0) return undefined;
    if (fold === "total") return found.reduce((a, b) => a + b);
    return fold === "least" ? Math.min(...found) : fold === "average" ? found.reduce((a, b) => a + b) / found.length : Math.max(...found);
  };
  /** The copy, or the whole, that the states inside `box` are of. */
  const mine = (box: string | undefined) => (box === undefined || subject.group === undefined ? undefined : copy);
  const machine = (box: string | undefined, i: number | undefined) => (i === undefined || subject.group === undefined ? machineRef(subject.on, box) : ownOf(subject.group, i, machineRef(subject.on, box)));

  // Asked for by every reading shown: worked out once a definition.
  let known: { readonly definition: EntityDefinition; readonly knobs: readonly Knob[]; readonly by: ReadonlyMap<string, Knob>; readonly parts: ReadonlySet<string> } | undefined;
  const knew = () => {
    const now = definition();
    if (known?.definition !== now) {
      const all = hooks.knobs();
      known = { definition: now, knobs: all, by: new Map([...all].reverse().flatMap((one) => [one.property, ...(one.channels ?? [])].map((key) => [key, one] as const))), parts: new Set(all.map((one) => one.component)) };
    }
    return known!;
  };
  const knobs = (): readonly Knob[] => knew().knobs;
  const knobOf = (property: string) => knew().by.get(property);
  /** A component's values as its own views show them, by property. */
  let showing: { readonly definition: EntityDefinition; readonly by: Map<string, ReadonlyMap<string, ShownValue>> } | undefined;
  const showsOf = (component: string): ReadonlyMap<string, ShownValue> => {
    const now = definition();
    if (showing?.definition !== now) showing = { definition: now, by: new Map() };
    let its = showing.by.get(component);
    if (its === undefined) showing.by.set(component, (its = new Map(hooks.shows(component).map((one) => [one.key, one]))));
    return its;
  };
  const shownValue = (read: string): ShownValue | undefined => {
    const component = knobOf(read)?.component;
    return component === undefined ? undefined : showsOf(component).get(read.slice(component.length + 1));
  };
  /** The one part a group's copies have, where that is all: not named beside its values. */
  let onlyOf: { readonly subject: Subject; readonly definition: EntityDefinition; readonly part: string | undefined } | undefined;
  const onlyPart = (): string | undefined => {
    const now = definition();
    if (onlyOf?.subject !== subject || onlyOf.definition !== now) {
      const its = subject.group === undefined ? [] : partsOf(false).filter((component) => knew().parts.has(component));
      onlyOf = { subject, definition: now, part: its.length === 1 ? its[0] : undefined };
    }
    return onlyOf.part;
  };
  const isState = (read: string) => {
    const found = chartAt(chartsOf(definition()), read);
    return found !== undefined && Object.hasOwn(found.chart.states, found.id);
  };
  /** How far each of the scene's formulas has been seen to go: nothing says what one comes to but that. */
  const reaching = new Map<string, { readonly min: number; readonly max: number }>();
  /** So many comings of an input: "3 taps", "1 beat". */
  const timesSaid = (input: string, n: number): string => `${n} ${called(input).replace(/^every /, "")}${n === 1 ? "" : "s"}`;
  /** What is read, in words. */
  const called = (read: string): string => {
    if (read === "time") return "time";
    if (timesOf(read) !== undefined) return timesSaid(timesOf(read)!, 2).slice(2);
    if (isMeeting(read)) return MEETS[read].label;
    if (formulaOf(read) !== undefined) return formulaOf(read)!;
    const memory = memoryOf(read);
    const labelOf = (input: string) => hooks.inputs().find((one) => one.input === input)?.label ?? input;
    if (memory !== undefined) {
      const its = labelOf(memory.input);
      if (memory.expression.endsWith("Recent")) return `since ${its}`;
      const label = hooks.registry.expressions?.[memory.expression]?.label ?? memory.expression;
      // What is remembered of a tap is named for it: of another input, that one's.
      return `${label.replace(/^(tap|hold)\b/, its)}${memory.within === undefined ? "" : ` in ${memory.within} s`}`;
    }
    const input = inputOf(read);
    if (input !== undefined) return labelOf(input);
    const found = chartAt({ ...chartsOf(definition()), [subject.on]: chart }, read);
    if (found !== undefined) return found.chart.states[found.id]?.name ?? found.chart.values?.[found.id]?.name ?? "";
    const knob = knobOf(read);
    const channel = knob?.channels?.indexOf(read) ?? -1;
    return knob === undefined ? read : channel < 0 ? shownValue(read)?.label ?? knob.label : `${knob.label} ${["lightness", "chroma", "hue"][channel]}`;
  };
  /** The other thing whose state or value it is, if it is another's. */
  const readChart = (read: string): string | undefined => Object.entries(chartsOf(definition())).find(([on_, one]) => on_ !== subject.on && [...Object.keys(one.states), ...Object.keys(one.values ?? {})].some((id) => read === chartRef(on_, id)))?.[0];
  /** The part whose property it is, where it is not the thing itself. */
  const partOf = (read: string): string | undefined => {
    const at_ = readChart(read);
    if (at_ !== undefined) return at_ === "" ? undefined : partLabel(definition(), at_).split(" › ").at(-1);
    const knob = knobOf(read);
    if (knob === undefined || knob.component === subject.on) return undefined;
    return onlyPart() === knob.component ? undefined : partLabel(definition(), knob.component).split(" › ").at(-1);
  };
  /** Where a reading may be, for its lane and its line. */
  const spanOf = (read: string): { readonly min: number; readonly max: number } => {
    if (read === "time") return { min: 0, max: 10 };
    if (timesOf(read) !== undefined) return { min: 0, max: MOST_COUNTED };
    if (isMeeting(read)) return MEETS[read];
    if (formulaOf(read) !== undefined) return reaching.get(read) ?? { min: 0, max: 1 };
    const knob = knobOf(read);
    if (knob === undefined) return { min: 0, max: 1 };
    const channel = knob.channels?.indexOf(read) ?? -1;
    if (channel >= 0) return { min: 0, max: [1, 0.4, 360][channel]! };
    const base = baseOf(knob);
    const [min, max] = [knob.min ?? knob.rest - 2 * base, knob.max ?? knob.rest + 2 * base];
    return max - min > 6 * base && base > 0 ? { min: Math.max(min, knob.rest - 3 * base), max: Math.min(max, knob.rest + 3 * base) } : { min, max };
  };
  /** How many seconds back a memory looks, and how far it may; undefined for what looks at none. */
  const lookingBack = (read: string) => {
    const memory = memoryOf(read);
    const knob = memory === undefined ? undefined : hooks.registry.expressions?.[memory.expression]?.knobs?.within;
    return memory === undefined || knob === undefined ? undefined : { memory, within: memory.within ?? Number(knob.default), usual: Number(knob.default), min: knob.min ?? 0.5, max: knob.max ?? 8 };
  };
  const counted = (read: string): Counted => {
    if (read === "time") return { per: 1, unit: "s" };
    if (timesOf(read) !== undefined) return { per: 1, unit: "" };
    if (isMeeting(read)) return { per: 1, unit: MEETS[read].unit };
    if (formulaOf(read) !== undefined) return { per: 1, unit: "" };
    const knob = knobOf(read);
    if (knob === undefined) return countedOf(memoryOf(read)?.expression, lookingBack(read)?.within ?? 4);
    const measure = shownValue(read)?.measure;
    if (measure !== undefined && measure.per > 0) return { ...measure, unit: "" };
    return knob.type === "amount" ? { per: 100, unit: "%" } : { per: 1, unit: knob.type === "angle" || knob.channels?.[2] === read ? "°" : "" };
  };
  /** A number short enough to read at a glance. */
  const brief = (value: number, unit: string) => +value.toFixed(unit === "%" || Math.abs(value) >= 10 ? 0 : unit === "" ? 2 : 1);
  const shown = (read: string, value: number | undefined): string => {
    if (value === undefined) return "none";
    const as = counted(read);
    return `${brief(toCounted(as, value), as.unit)}${as.unit === "s" ? " s" : as.unit}`.replace("-", "−");
  };
  const whoSays = (of: Selector | undefined) => (of === undefined ? "" : `${WHO[of]} `);
  /** Whether it is read as on or off: a state, or something played, at the usual line. */
  const onOff = (one: Condition): boolean => one.fold !== "average" && one.fold !== "total" && ((isState(one.read) && one.at === 0.5) || (inputOf(one.read) === one.read && one.at <= 0.1));
  const says = (one: Condition): string => {
    const [times, few] = [timesOf(one.read), one.test === "<" ? "up to " : ""];
    if (times !== undefined) return `${whoSays(one.of)}${few}${timesSaid(times, countOf(one))}`;
    // How many of a group's copies are in a state.
    if (one.of === "copies" && isState(one.read)) {
      const name = called(one.read);
      if (one.fold === "total") return `${few}${countOf(one)} ${name}`;
      if (one.fold === "average") return `${one.test === ">" ? "over" : "under"} ${shown(one.read, one.at)} ${name}`;
      return one.fold === "least" ? `${one.test === "<" ? "not " : ""}all ${name}` : `${one.test === "<" ? "none" : "any"} ${name}`;
    }
    const part = partOf(one.read);
    const what = `${whoSays(one.of)}${part === undefined ? "" : `${part} `}${called(one.read)}`;
    if (one.rises === true && one.at <= 0.1) return what;
    return onOff(one) ? `${one.test === "<" ? "not " : ""}${what}` : `${what} ${sideShown(counted(one.read), one.test)} ${shown(one.read, one.at)}`;
  };
  const inputsNow = (): RecipeInputs => ({ tap: hooks.tap()?.input, hold: hooks.hold()?.input, beat: hooks.beat() });
  const triggers = (arrow: ChartArrow): Trigger[] => triggersFor(subject.on, chart, arrow, inputsNow(), subject.group !== undefined);
  /** The one of several conditions that `arrow` waits for, if it is just that. */
  const together = (arrow: ChartArrow): Trigger | undefined => (arrow.when.length < 2 ? undefined : triggers(arrow).find(({ when, all }) => all === arrow.all && JSON.stringify(when) === JSON.stringify(arrow.when)));
  const saysAll = (arrow: ChartArrow): string => together(arrow)?.name ?? (arrow.when.length === 0 ? "never" : `${says(arrow.when[0]!)}${arrow.when.length > 1 ? ` +${arrow.when.length - 1}` : ""}`);

  // ------------------------------------------------------------ changing it

  const changed = (next: Chart, more: (definition: EntityDefinition, racks: readonly string[]) => { readonly definition: EntityDefinition; readonly racks: readonly string[] } = (definition, racks) => ({ definition, racks }), held?: string) => {
    const now = definition();
    const put = laid(next, dotted(), saysAll, held);
    const made = more({ ...now, charts: { ...now.charts, [subject.on]: put } }, hooks.racks());
    const refused = hooks.change(made.definition, made.racks);
    if (refused === undefined) return true;
    draft = undefined;
    return false;
  };
  /** The states `ids`, new, each looking like one. */
  const looking = (ids: readonly string[]) => (definition: EntityDefinition, racks: readonly string[]) =>
    withLooks(definition, racks, subject.on, ids, knobs(), subject.group !== undefined ? partsOf(false) : subject.on === "" ? partsOf(true) : [subject.on], (id) => hexToOklch(stateColour(chartsOf(definition)[subject.on]!, id)));
  const withArrowSet = (id: string, arrow: ChartArrow): Chart => ({ ...chart, arrows: { ...chart.arrows, [id]: arrow } });
  const withStateSet = (id: string, state: ChartState): Chart => ({ ...chart, states: { ...chart.states, [id]: state } });
  const open = (id: string | undefined) => {
    // A state pressed is the whole thing in that state, in the views it always has (the owner, step 345): what it is there is changed where anything is.
    if (id !== undefined && chart.states[id] !== undefined) return hooks.enter(heldAt(subject.on, chart, id));
    at.pick(id === undefined ? undefined : chartKey(id));
  };
  const opened = () => idOf(at?.open);

  // ------------------------------------------------------------ the diagram

  interface Drawn {
    readonly node: SVGGElement;
    readonly box?: SVGRectElement;
    readonly fill?: SVGRectElement;
    readonly name?: SVGTextElement;
    readonly port?: SVGGElement;
    readonly line?: SVGPathElement;
    readonly tip?: SVGPathElement;
    readonly hit?: SVGPathElement;
    readonly words?: SVGTextElement;
  }
  let drawn: Record<string, Drawn> = {};
  let dots: SVGCircleElement[] = [];
  const dotAt: { state?: string | undefined; x: number; y: number; fromX: number; fromY: number; way: number }[] = [];
  /** Where each state is drawn now, on its way to where it goes. */
  const gliding: Points = {};
  let view: readonly [number, number, number, number] | undefined;
  /** Where the states are while one is dragged. */
  let draft: Points | undefined;

  const build = () => {
    drawn = {};
    const sayable = (id: string, label: string, node: SVGGElement) => {
      set(node, { role: "button", tabindex: "0", "aria-label": label, "data-id": id });
      node.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        open(id);
      });
      return node;
    };
    const stateNode = (id: string) => {
      const state = chart.states[id]!;
      const [box, fill, name] = [svg("rect", { class: "box" }), svg("rect", { class: "fill" }), svg("text")];
      name.textContent = state.name;
      const node = sayable(id, state.name, svg("g", { class: "state" }, box, fill, name));
      node.style.setProperty("--c", colourOf(id));
      drawn[id] = { node, box, fill, name };
      return node;
    };
    const arrowNode = ([id, arrow]: [string, ChartArrow]) => {
      const [hit, line, tip, words] = [svg("path", { class: "hit" }), svg("path", { class: "line" }), svg("path", { class: "tip" }), svg("text", { class: "words" })];
      words.textContent = saysAll(arrow);
      const node = sayable(id, `${chart.states[arrow.from]!.name} to ${chart.states[arrow.to]!.name}: ${words.textContent}`, svg("g", { class: `arrow${arrow.when.length === 0 ? " never" : ""}` }, hit, line, tip, words));
      node.style.setProperty("--c", colourOf(arrow.to));
      drawn[id] = { node, hit, line, tip, words };
      return node;
    };
    const ids = Object.keys(chart.states);
    const boxes = ids.filter((id) => statesInside(chart, id).length > 0);
    dots = dotted() ? subject.copies.map(() => svg("circle", { r: subject.copies.length > 12 ? 2.4 : 3.6, class: "dot" })) : [];
    const ports = ids.map((id) => {
      const port = svg("g", { class: "port", "aria-hidden": "true", "data-port": id }, svg("circle", { r: 17, class: "grab" }), svg("circle", { r: 7.5 }), svg("path", { d: "M-3.5 0H3.5M0-3.5V3.5" }));
      drawn[id] = { ...drawn[id]!, port };
      return port;
    });
    board.replaceChildren(...boxes.map(stateNode), ...Object.entries(chart.arrows).map(arrowNode), ...ids.filter((id) => !boxes.includes(id)).map(stateNode), ...dots);
    ids.forEach((id, k) => (drawn[id] = { ...drawn[id]!, port: ports[k]! }));
    board.append(...ports);
  };
  const rects = (points: Readonly<Points>): Record<string, Rect> => Object.fromEntries(Object.keys(chart.states).map((id) => [id, rectOf(chart, points, id, dotted(), drag?.kind === "move" && drag.box !== undefined ? drag.box : {})]));
  const runs = (all: Readonly<Record<string, Rect>>) => Object.entries(chart.arrows).map(([id, arrow]) => ({ id, arrow, text: saysAll(arrow), run: runOf(all[arrow.from]!, all[arrow.to]!, Object.values(chart.arrows).some((other) => other.from === arrow.to && other.to === arrow.from)) }));
  /** What the board shows: all of it. */
  const target = (): readonly [number, number, number, number] => {
    const all = rects(pointsOf(chart));
    const lines = runs(all);
    return boundsOf(Object.values(all), lines.filter(({ arrow }) => chart.states[arrow.from]!.in === undefined));
  };
  const place = (dt: number) => {
    const k = still.matches ? 1 : 1 - Math.exp(-dt * 12);
    const goal = draft ?? pointsOf(chart);
    for (const [id, to] of Object.entries(goal)) {
      const from = gliding[id];
      gliding[id] = from === undefined || draft !== undefined ? { ...to } : { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    }
    if (drag === undefined) {
      const to = target();
      board.style.setProperty("--shape", (to[2] / to[3]).toFixed(2));
      view = view === undefined ? to : (to.map((v, i) => view![i]! + (v - view![i]!) * k) as unknown as typeof view);
    }
    if (view === undefined) return;
    set(board, { viewBox: view.map((v) => v.toFixed(2)).join(" ") });
    const all = rects(gliding);
    for (const [id, r] of Object.entries(all)) {
      const { box, fill, name, port } = drawn[id]!;
      const holds = statesInside(chart, id).length > 0;
      const shape = { x: r.x - r.w / 2, y: r.y - r.h / 2, width: r.w, height: r.h, rx: holds ? 26 : r.h / 2 };
      set(box!, shape);
      set(fill!, shape);
      set(name!, { x: r.x, y: holds ? r.y - r.h / 2 + 24 : dots.length > 0 && chart.states[id]!.in !== undefined ? r.y - 9 : r.y });
      set(port!, { transform: `translate(${r.x.toFixed(1)} ${(holds ? r.y + r.h / 2 : r.y - r.h / 2).toFixed(1)})` });
    }
    for (const { id, run, text } of runs(all)) {
      const { line, tip, hit, words } = drawn[id]!;
      const { x1, y1, x2, y2, ux, uy, nx, ny } = run;
      const [hx, hy] = [x2 - ux * 11, y2 - uy * 11];
      const path = (...points: number[]) => `M${points.map((v) => v.toFixed(1)).join(" ")}`;
      set(line!, { d: path(x1, y1, hx, hy) });
      set(hit!, { d: path(x1 + nx * 8, y1 + ny * 8, x2 + nx * 8, y2 + ny * 8) });
      set(tip!, { d: `${path(x2, y2, hx - uy * 6, hy + ux * 6, hx + uy * 6, hy - ux * 6)}z` });
      const word = wordsAt(run, text);
      set(words!, { x: word.x, y: word.y, "text-anchor": word.anchor });
    }
    lit(all, dt);
  };
  /** How far on a state is: of a group's copies, how many. */
  const shareOf = (id: string): number => (chart.states[id]!.in !== undefined && subject.group !== undefined ? subject.copies.reduce((sum, _, i) => sum + (hooks.now(ownOf(subject.group!, i, shareRef(subject.on, id))) ?? 0), 0) / Math.max(1, subject.copies.length) : hooks.now(shareRef(subject.on, id)) ?? 0);
  /** How far on each state is, and which each copy is in. */
  const lit = (all: Readonly<Record<string, Rect>>, dt: number) => {
    for (const id of Object.keys(chart.states)) {
      const share = shareOf(id);
      drawn[id]!.fill!.style.cssText = `fill-opacity:${(0.42 * share * (statesInside(chart, id).length > 0 ? 0.4 : 1)).toFixed(3)};stroke-opacity:${share.toFixed(3)}`;
    }
    dots.forEach((dot, i) => {
      const phase = copyIn(i);
      const it = (dotAt[i] ??= { x: 0, y: 0, fromX: 0, fromY: 0, way: 1 });
      if (phase === undefined || all[phase] === undefined) {
        it.state = undefined;
        dot.style.opacity = "0";
        return;
      }
      const r = all[phase]!;
      const n = subject.copies.length;
      const rows = n > 12 ? 2 : 1;
      const per = Math.ceil(n / rows);
      const gap = Math.min(11, (r.w - 22) / per);
      const [x, y] = [r.x + ((i % per) - (per - 1) / 2) * gap, r.y + 13 + (rows === 1 ? 0 : (Math.floor(i / per) - 0.5) * 8)];
      if (it.state !== phase) {
        const fresh = it.state === undefined;
        Object.assign(it, { state: phase, fromX: fresh ? x : it.x, fromY: fresh ? y : it.y, way: fresh || still.matches ? 1 : 0 });
      }
      it.way = Math.min(1, it.way + dt / 0.35);
      const p = it.way * it.way * (3 - 2 * it.way);
      const far = Math.hypot(x - it.fromX, y - it.fromY) || 1;
      const arc = Math.sin(p * Math.PI) * Math.min(22, far / 6);
      it.x = it.fromX + (x - it.fromX) * p + ((y - it.fromY) / far) * arc;
      it.y = it.fromY + (y - it.fromY) * p - ((x - it.fromX) / far) * arc;
      set(dot, { cx: it.x, cy: it.y });
      dot.style.cssText = `opacity:1;fill:${colourOf(phase)}`;
    });
  };
  /** The state copy `i` is in, of those inside the one the group is in. */
  const copyIn = (i: number): string | undefined => {
    const outer = hooks.phase(machineRef(subject.on));
    if (outer === undefined || statesInside(chart, outer).length === 0) return undefined;
    const phase = hooks.phase(machine(outer, i));
    return phase === OFF ? undefined : phase;
  };

  // ------------------------------------------------------------ drawn on

  type Drag = { readonly kind: "press" | "none" | "arrow" | "move"; readonly pointer: number; readonly id: string | undefined; readonly fromX: number; readonly fromY: number; x: number; y: number; far?: boolean; onto?: string | undefined; box?: Record<string, Rect> };
  let drag: Drag | undefined;
  const guide = svg("path", { class: "guide" });
  const ghost = svg("g", { class: "ghost" }, svg("rect", { x: -40, y: -18, width: 80, height: 36, rx: 18 }), svg("path", { d: "M-6 0H6M0-6V6" }));
  const point = (event: PointerEvent): [number, number] => {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(board.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  const under = (x: number, y: number, asks: (id: string) => boolean) => Object.entries(rects(gliding)).filter(([id]) => asks(id)).find(([, r]) => Math.abs(x - r.x) < r.w / 2 + 8 && Math.abs(y - r.y) < r.h / 2 + 8)?.[0];
  const aim = (id: string | undefined) => {
    for (const [one, { node }] of Object.entries(drawn)) node.classList.toggle("aim", one === id);
  };
  board.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary) return;
    // A touch whose end never came (taken by the system, the board gone from under it) is over once another begins.
    if (drag !== undefined) dropAll();
    const target_ = event.target as Element;
    const port = target_.closest<SVGElement>("[data-port]");
    const [x, y] = point(event);
    drag = { kind: port === null ? "press" : "arrow", pointer: event.pointerId, id: port?.dataset.port ?? target_.closest<SVGElement>("[data-id]")?.dataset.id, fromX: event.clientX, fromY: event.clientY, x, y };
    board.setPointerCapture(event.pointerId);
    if (port === null) return;
    ghost.style.display = "none";
    set(guide, { d: "" });
    board.append(guide, ghost);
  });
  board.addEventListener("pointermove", (event) => {
    if (drag === undefined || event.pointerId !== drag.pointer) return;
    const [x, y] = point(event);
    const far = Math.hypot(event.clientX - drag.fromX, event.clientY - drag.fromY) > 7;
    if (drag.kind === "press" && far) {
      const state = drag.id === undefined ? undefined : chart.states[drag.id];
      if (state !== undefined) {
        draft = pointsOf(chart);
        // Its box stays as it is, so it can be dragged out.
        drag = { ...drag, kind: "move", box: state.in === undefined ? {} : { [state.in]: rectOf(chart, draft, state.in, dotted()) } };
      } else drag = { ...drag, kind: "none" };
    }
    if (drag.kind === "arrow") {
      const from = drag.id!;
      drag.far ||= far;
      drag.onto = under(x, y, (id) => id !== from && chart.states[id]!.in === chart.states[from]!.in);
      aim(drag.onto);
      const all = rects(gliding);
      const [r, to] = [all[from]!, drag.onto === undefined ? { x, y } : all[drag.onto]!];
      const top = statesInside(chart, from).length > 0 ? r.y + r.h / 2 : r.y - r.h / 2;
      set(guide, { d: `M${r.x} ${top}L${to.x} ${to.y}` });
      ghost.style.display = drag.onto === undefined && drag.far === true ? "" : "none";
      set(ghost, { transform: `translate(${x} ${y})` });
    }
    if (drag.kind === "move") {
      const id = drag.id!;
      const [dx, dy] = [x - drag.x, y - drag.y];
      for (const one of [id, ...statesInside(chart, id)]) draft![one] = { x: draft![one]!.x + dx, y: draft![one]!.y + dy };
      const into = statesInside(chart, id).length > 0 ? undefined : under(x, y, (one) => one !== id && chart.states[one]!.in === undefined);
      drag.onto = into;
      aim(into === chart.states[id]!.in ? undefined : into);
    }
    drag.x = x;
    drag.y = y;
  });
  const dropAll = () => {
    guide.remove();
    ghost.remove();
    aim(undefined);
    drag = undefined;
    draft = undefined;
  };
  const dropped = (event: PointerEvent) => {
    if (drag === undefined || event.pointerId !== drag.pointer) return;
    const { kind, id, onto, far } = drag;
    const [x, y] = point(event);
    guide.remove();
    ghost.remove();
    aim(undefined);
    const points = draft;
    drag = undefined;
    draft = undefined;
    if (event.type === "pointercancel") return;
    if (kind === "press") return void (id !== undefined && open(id));
    if (kind === "arrow" && far === true) {
      let next = chart;
      let to = onto;
      if (to === undefined) {
        to = freshId(chart);
        const box = chart.states[id!]!.in;
        next = { ...chart, states: { ...chart.states, [to]: { name: freshCalled("new", Object.values(chart.states).map((state) => state.name)), ...(box === undefined ? {} : { in: box }), x, y } } };
        gliding[to] = { x, y };
      }
      const had = Object.entries(chart.arrows).find(([, arrow]) => arrow.from === id && arrow.to === to)?.[0];
      if (had !== undefined) return open(had);
      const made = freshId(next);
      if (changed({ ...next, arrows: { ...next.arrows, [made]: { from: id!, to, when: [] } } }, onto === undefined ? looking([to]) : undefined, to)) open(made);
      return;
    }
    if (kind === "move" && points !== undefined) {
      let next: Chart = { ...chart, states: Object.fromEntries(Object.entries(chart.states).map(([one, state]) => [one, { ...state, ...points[one]! }])) };
      const alone = chart.states[id!]!.in === undefined && statesInside(chart).length === 1;
      if (statesInside(chart, id).length === 0 && onto !== chart.states[id!]!.in && !alone) next = movedInto(subject.on, next, id!, onto);
      changed(next, undefined, id);
    }
  };
  board.addEventListener("pointerup", dropped);
  board.addEventListener("pointercancel", dropped);
  board.addEventListener("lostpointercapture", (event) => drag !== undefined && event.pointerId === drag.pointer && dropAll());

  // ------------------------------------------------------------ the past

  let past: Sample[] = [];
  let sampledAt = 0;
  /** Looking back: the samples as they were when it began, and which. */
  let back: { readonly samples: readonly Sample[]; at: number } | undefined;
  const sample = () => {
    const now = hooks.time();
    if (now < sampledAt) sampledAt = now;
    if (now - sampledAt < EVERY) return;
    sampledAt = now;
    const [values, phases] = [new Map<string, number>(), new Map<string, string>()];
    const several = subject.copies.length <= PASTS;
    const note = (one: Reading, box: string | undefined, i: number | undefined) => void worked(one, box, i, (name) => {
      const is = values.get(name) ?? hooks.now(name);
      if (is !== undefined) values.set(name, is);
      return is;
    });
    for (const arrow of Object.values(chart.arrows)) {
      const box = chart.states[arrow.from]!.in;
      const each = box === undefined || subject.group === undefined ? [undefined] : several ? subject.copies.map((_, i) => i) : [copy];
      for (const i of each) {
        const node = machine(box, i);
        phases.set(node, hooks.phase(node) ?? OFF);
        for (const one of arrow.when) note(one, box, i);
      }
    }
    past.push({ values, phases });
    if (past.length > KEPT) past.shift();
  };
  /** A moment is over in a step: what the lane keeps of one is the most it was since the last sample. */
  let struck = new Map<string, number>();
  const strikes = () => {
    for (const arrow of Object.values(chart.arrows)) for (const one of arrow.when) {
      if (one.rises !== true) continue;
      const box = chart.states[arrow.from]!.in;
      for (const i of box === undefined || subject.group === undefined ? [undefined] : subject.copies.map((_, k) => k)) {
        const ref = refOf(one.read, readerOf(box, i));
        const is = ref === undefined ? undefined : hooks.now(ref);
        if (ref !== undefined && is !== undefined && is > (struck.get(ref) ?? 0)) struck.set(ref, is);
      }
    }
  };

  // ------------------------------------------------------------ an arrow: its lane

  const lane = el("canvas", "chart-lane");
  lane.tabIndex = 0;
  lane.setAttribute("role", "slider");
  const pen = lane.getContext("2d")!;
  let size = { w: 0, h: 0 };
  /** The line, while it is dragged. */
  let line: number | undefined;
  const STRIP = 26;
  new ResizeObserver(() => {
    const [w, h, by] = [lane.clientWidth, lane.clientHeight, Math.min(devicePixelRatio || 1, 2)];
    size = { w, h };
    lane.width = Math.round(w * by);
    lane.height = Math.round(h * by);
    pen.setTransform(by, 0, 0, by, 0, 0);
  }).observe(lane);
  const arrowOpen = () => {
    const id = opened();
    const arrow = id === undefined ? undefined : chart.arrows[id];
    return arrow === undefined || id === undefined ? undefined : { id, arrow, one: arrow.when[on], box: chart.states[arrow.from]!.in };
  };
  const roundTo = (read: string, value: number): number => {
    const { min, max } = spanOf(read);
    const step = 10 ** Math.floor(Math.log10((max - min) / 20)) * (((max - min) / 20 / 10 ** Math.floor(Math.log10((max - min) / 20))) >= 5 ? 5 : 1);
    return +clamp(Math.round(value / step) * step, min + step, max - step).toFixed(4);
  };
  const setLine = (value: number) => {
    const it = arrowOpen();
    if (it?.one === undefined) return;
    const when = it.arrow.when.map((one, k) => (k === on ? { ...one, at: value } : one));
    changed(withArrowSet(it.id, { ...it.arrow, when }));
  };
  let holding: "line" | "back" | undefined;
  const heard = (event: PointerEvent) => {
    const it = arrowOpen();
    if (it?.one === undefined) return;
    const box = lane.getBoundingClientRect();
    if (holding === "line") {
      const { min, max } = spanOf(it.one.read);
      line = roundTo(it.one.read, min + (1 - clamp((event.clientY - box.top - 10) / (size.h - STRIP - 20), 0, 1)) * (max - min));
    } else if (back !== undefined) back.at = clamp(Math.round(((event.clientX - box.left - 4) / (size.w - 8)) * (KEPT - 1)) - (KEPT - back.samples.length), 0, back.samples.length - 1);
  };
  lane.addEventListener("pointerdown", (event) => {
    lane.setPointerCapture(event.pointerId);
    const strip = event.clientY - lane.getBoundingClientRect().top > size.h - STRIP - 4;
    holding = strip ? "back" : "line";
    if (strip) back = past.length === 0 ? undefined : { samples: [...past], at: 0 };
    heard(event);
  });
  lane.addEventListener("pointermove", (event) => holding !== undefined && heard(event));
  const letGo = (event: PointerEvent) => {
    const at_ = holding === "line" && event.type === "pointerup" ? line : undefined;
    holding = back = line = undefined;
    if (at_ !== undefined) setLine(at_);
  };
  lane.addEventListener("pointerup", letGo);
  lane.addEventListener("pointercancel", letGo);
  lane.addEventListener("keydown", (event) => {
    const it = arrowOpen();
    const way = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (way === undefined || it?.one === undefined) return;
    event.preventDefault();
    const { min, max } = spanOf(it.one.read);
    setLine(roundTo(it.one.read, it.one.at + (way * (max - min)) / 20));
  });
  const paintLane = () => {
    const it = arrowOpen();
    if (it?.one === undefined || !lane.isConnected || size.h < STRIP + 30) return;
    const { one, arrow, box } = it;
    const { w } = size;
    const h = size.h - STRIP;
    const i = mine(box);
    const samples = back?.samples ?? past;
    const { min, max } = spanOf(one.read);
    const late = Math.round((one.ago ?? 0) / EVERY);
    const y = (value: number) => 10 + (1 - clamp((value - min) / (max - min), 0, 1)) * (h - 20);
    const x = (k: number) => 4 + ((KEPT - samples.length + k) * (w - 8)) / (KEPT - 1);
    const read = (k: number) => {
      const was = samples[k - late];
      return was === undefined ? undefined : worked(one, box, i, (name) => was.values.get(name));
    };
    const node = machine(box, i);
    const phase = (k: number) => samples[k]!.phases.get(node);
    const limit = line ?? one.at;
    const colour = colourOf(arrow.to);
    pen.clearRect(0, 0, w, size.h);
    pen.globalAlpha = 0.13;
    pen.fillStyle = colour;
    if (one.test === ">") pen.fillRect(0, 0, w, y(limit));
    else pen.fillRect(0, y(limit), w, h - y(limit));
    // Bright while the state the arrow leaves is on; faint while it is not, and nothing is asked.
    pen.lineWidth = 2;
    pen.strokeStyle = "#e4e6f0";
    let was = samples.length === 0 ? undefined : read(0);
    for (let k = 1; k < samples.length; k++) {
      const is = read(k);
      if (was !== undefined && is !== undefined) {
        pen.globalAlpha = phase(k) === arrow.from ? 1 : 0.3;
        pen.beginPath();
        pen.moveTo(x(k - 1), y(was));
        pen.lineTo(x(k), y(is));
        pen.stroke();
      }
      was = is;
    }
    // The states it was in, each named where there is room.
    pen.font = "600 12px Inter, system-ui, sans-serif";
    pen.textBaseline = "middle";
    for (let k = 0; k < samples.length; ) {
      const state = phase(k);
      let end = k + 1;
      while (end < samples.length && phase(end) === state) end++;
      const known = state !== undefined && chart.states[state] !== undefined;
      const right = x(Math.min(end, samples.length - 1));
      pen.globalAlpha = known && state !== arrow.from ? 0.5 : 1;
      pen.fillStyle = known ? colourOf(state) : "#23263a";
      pen.fillRect(x(k), h + 6, right - x(k), STRIP - 10);
      pen.globalAlpha = 1;
      const name = known ? chart.states[state]!.name : "";
      if (name !== "" && right - x(k) > pen.measureText(name).width + 12) {
        pen.fillStyle = "#0a0b12";
        pen.fillText(name, x(k) + 6, h + 6 + (STRIP - 10) / 2 + 0.5);
      }
      if (k > 0 && phase(k - 1) === arrow.from && state === arrow.to) {
        pen.strokeStyle = pen.fillStyle = "#fff";
        pen.lineWidth = 1.5;
        pen.setLineDash([2, 3]);
        pen.beginPath();
        pen.moveTo(x(k), 6);
        pen.lineTo(x(k), h + 4);
        pen.stroke();
        pen.setLineDash([]);
      }
      k = end;
    }
    pen.strokeStyle = colour;
    pen.lineWidth = 3;
    pen.beginPath();
    pen.moveTo(4, y(limit));
    pen.lineTo(w - 4, y(limit));
    pen.stroke();
    const tag = (text: string, left: number, top: number, fill: string) => {
      pen.font = "600 13px Inter, system-ui, sans-serif";
      const wide = pen.measureText(text).width + 18;
      left = clamp(left, 4, w - 4 - wide);
      top = clamp(top, 13, h - 13);
      pen.fillStyle = fill;
      pen.beginPath();
      pen.roundRect(left, top - 12, wide, 24, 12);
      pen.fill();
      pen.fillStyle = "#0a0b12";
      pen.fillText(text, left + 9, top + 0.5);
    };
    tag(shown(one.read, limit), 10, y(limit), colour);
    if (back !== undefined && back.samples.length > 0) {
      const is = read(back.at);
      pen.strokeStyle = "#fff";
      pen.lineWidth = 2;
      pen.beginPath();
      pen.moveTo(x(back.at), 2);
      pen.lineTo(x(back.at), size.h - 2);
      pen.stroke();
      tag(shown(one.read, is), x(back.at) + 8, is === undefined ? h / 2 : y(is), "#fff");
    }
  };

  // ------------------------------------------------------------ the panel

  /** What follows the scene in the panel. */
  let live: (() => void)[] = [];
  /** The controls of the copies' own things, or of the whole group too. */
  const partsOf = (whole: boolean): string[] => {
    const now = definition();
    if (subject.group === undefined) {
      // A group's copies by what stands for them, never one by one.
      const all = Object.entries(now.components ?? {}).filter(([name, use]) => name !== subject.on && (use.made === undefined || isUnseen(use.kind))).map(([name]) => name);
      return subject.on === "" ? all : [subject.on, ...all];
    }
    return controlsOf(subject.group, now.arrangements![subject.group]!, hooks.registry).map(({ component }) => component).filter((component) => (component === subject.on) === whole);
  };
  const chip = (label: string, pressed: boolean, run: () => void, colour?: string) => {
    const it = button("chart-chip", undefined, run, label);
    it.setAttribute("aria-pressed", String(pressed));
    if (colour !== undefined) it.style.setProperty("--c", colour);
    return it;
  };
  const oneOf = <T extends string>(label: string, all: readonly (readonly [T, string])[], is: T, pick: (value: T) => void) => {
    const it = el("div", "chart-oneof", ...all.map(([value, text]) => {
      const one = button("", undefined, () => pick(value), text);
      one.setAttribute("aria-pressed", String(value === is));
      return one;
    }));
    it.setAttribute("role", "group");
    it.setAttribute("aria-label", label);
    return it;
  };
  const bin = (label: string, run: () => void) => button("chart-bin danger", label, run, icon("trash"));
  /** A picture of whose value it is: this one white, those found lit. */
  const face = (of: Selector | undefined, inside: boolean) => {
    if (of === "group" || (of === undefined && !inside)) return svg("svg", { viewBox: "0 0 58 12", class: "chart-who" }, svg("rect", { x: 3, y: 1.5, width: 52, height: 9, rx: 4.5, class: "all" }));
    const row = Array.from({ length: 7 }, (_, x) => ({ x, y: 0 }));
    // Two that lie on this one, or are by it, wherever they come in the row.
    if (of !== undefined && MOVING.has(of)) return svg("svg", { viewBox: "0 0 58 12", class: "chart-who" }, ...[-1, 1].map((side) => svg("circle", { cx: 29 + side * (of === "near" ? 10 : 5.4), cy: 6, r: 3, class: "found" })), svg("circle", { cx: 29, cy: 6, r: 3.6, class: "this" }));
    const found = new Set(of === undefined ? [] : foundFrom(of, 3, row));
    return svg("svg", { viewBox: "0 0 58 12", class: "chart-who" }, ...row.map((_, k) => svg("circle", { cx: 5 + k * 8, cy: 6, r: inside && k === 3 ? 3.6 : 3, class: inside && k === 3 ? "this" : found.has(k) ? "found" : "" })));
  };
  interface Offer {
    readonly read: string;
    readonly icon: IconName;
    readonly rises?: true;
  }
  /** What can be read of what `of` finds, in groups. */
  const offers = (of: Selector | undefined, inside: boolean): [string, Offer[]][] => {
    const copies = subject.group !== undefined && (of === "copies" || (inside && of !== "group"));
    const [tap, hold] = [hooks.tap(), hooks.hold()];
    const remembered = (kind: "tap" | "hold", input: string): Offer[] => MEMORIES[kind].map((name) => ({ read: `${name}(${input})`, icon: name.endsWith("Recent") ? "after" : "event" }));
    const inputs: Offer[] = hooks.inputs().flatMap(({ input, moment }): Offer[] => [{ read: input, icon: moment ? "moment" : "span", ...(moment ? { rises: true as const } : {}) }, ...(input === tap?.input ? remembered("tap", input) : input === hold?.input ? remembered("hold", input) : [])]);
    const states = Object.keys(chart.states).filter((id) => (subject.group === undefined ? true : (chart.states[id]!.in !== undefined) === copies));
    const values = Object.keys(chart.values ?? {}).filter((id) => subject.group === undefined || (chart.values![id]!.each === true) === copies);
    const parts = partsOf(subject.group !== undefined && !copies);
    // The rest of the scene's, whoever reads: each thing's own values, and the states it is in.
    const mine_ = new Set([...parts, ...partsOf(true), ...partsOf(false)]);
    const others = of === undefined || of === "group" ? [...knew().parts].filter((component) => !mine_.has(component) && definition().components?.[component]?.made === undefined) : [];
    const properties = (component: string): Offer[] => knobs().filter((knob) => knob.component === component).flatMap((knob): Offer[] => (knob.channels ?? [knob.property]).map((read) => ({ read, icon: knob.channels !== undefined ? "colour" : knob.type === "length" ? "size" : knob.type === "angle" ? "turn" : "faders" })));
    const elsewhere = of !== undefined ? [] : Object.entries(chartsOf(definition())).filter(([on_]) => on_ !== subject.on).flatMap(([on_, one]) => [
      ...Object.keys(one.states).filter((id) => one.states[id]!.in === undefined).map((id): Offer => ({ read: chartRef(on_, id), icon: "state" })),
      ...Object.entries(one.values ?? {}).filter(([, value]) => value.each !== true).map(([id]): Offer => ({ read: chartRef(on_, id), icon: "level" }))]);
    // What a touch and a sound give first, as most arrows go by; then each thing's own, no two called the same.
    const all = [...parts, ...others];
    const names = distinct(all.map((component) => partLabel(definition(), component)));
    return [
      ["inputs", inputs],
      ["states", [...(of === undefined ? [{ read: "time", icon: "ago" } as const] : []), ...states.map((id): Offer => ({ read: chartRef(subject.on, id), icon: "state" })), ...elsewhere]],
      ["formulas", hooks.formulas().map((name): Offer => ({ read: formulaRef(name), icon: "expression" }))],
      ["values", values.map((id): Offer => ({ read: chartRef(subject.on, id), icon: "level" }))],
      ...all.map((component, k): [string, Offer[]] => [names[k]!, properties(component)]),
    ];
  };
  /** Which of its thing's views a property is in; none for what is no property. */
  const sectionOf = (read: string): PropertySection | undefined => {
    const component = knobOf(read)?.component;
    const use = component === undefined ? undefined : definition().components?.[component];
    return use === undefined ? undefined : componentProperties(use, hooks.registry)[read.slice(component!.length + 1)]?.section ?? "shape";
  };
  /** A reading as it is offered: however far back it looks. */
  const plainRead = (read: string): string => {
    const memory = memoryOf(read);
    return memory === undefined ? read : memoryRead({ expression: memory.expression, input: memory.input });
  };
  /** What is looked for among them. */
  let sought = "";
  /** The group of them shown: of what is read now, else the first. */
  let shelf: string | undefined;
  /** Whose value, then which. `made` is a new value, already kept. */
  const picker = (inside: boolean, now: Reading | undefined, done: (reading: Reading, rises: true | undefined) => void, fresh?: () => void) => {
    const box = chartBox();
    const who = selectorsFor(subject.group !== undefined, inside);
    if (!who.includes(finds)) finds = undefined;
    const it = el("div", "chart-picker");
    if (who.length > 1) it.append(el("div", "chart-finds scroll-x", ...who.map((of) => {
      const one = button("", undefined, () => {
        finds = of;
        renderPanel();
      }, face(of, inside), of === undefined ? (inside ? "this" : "group") : WHO[of]);
      one.setAttribute("aria-pressed", String(of === finds));
      return one;
    })));
    const find = el("input", "chart-name");
    Object.assign(find, { type: "search", placeholder: "Find", value: sought, autocomplete: "off", spellcheck: false });
    find.setAttribute("aria-label", "Find a value");
    // A group at a time, and every one that has what is looked for.
    const parted: { readonly head: HTMLElement; readonly grid: HTMLElement; readonly chip: HTMLElement }[] = [];
    const seek = () => {
      sought = find.value;
      const word = sought.trim().toLowerCase();
      const one = parted.some(({ head }) => head.textContent === shelf) ? shelf : parted[0]?.head.textContent;
      for (const { head, grid, chip: its } of parted) {
        const whole = word === "" ? head.textContent === one : head.textContent!.toLowerCase().includes(word);
        const tiles = [...grid.querySelectorAll<HTMLElement>("button")];
        for (const tile of tiles) tile.hidden = !whole && (word === "" || !(tile.querySelector("span")?.textContent ?? "").toLowerCase().includes(word));
        for (const section of grid.querySelectorAll<HTMLElement>("h6")) section.hidden = word !== "";
        grid.hidden = tiles.every((tile) => tile.hidden);
        head.hidden = grid.hidden || word === "";
        its.setAttribute("aria-pressed", String(word === "" && whole));
      }
    };
    find.addEventListener("input", seek);
    requestAnimationFrame(() => {
      const now_ = row.querySelector<HTMLElement>(".chart-chip[aria-pressed=\"true\"]");
      if (now_ !== null) row.scrollLeft = now_.offsetLeft + now_.offsetWidth - row.offsetLeft - row.clientWidth + 8;
    });
    const row = el("div", "chart-finds scroll-x", find);
    it.append(row);
    const all_ = offers(finds, inside);
    if (shelf === undefined && now !== undefined) shelf = all_.find(([, its]) => its.some(({ read }) => read === plainRead(now.read)))?.[0];
    for (const [title, all] of all_) {
      const mineToo = title === "values" && finds === undefined && fresh !== undefined;
      if (all.length === 0 && !mineToo) continue;
      const tiles = all.map((offer) => {
        const reading: Reading = { ...(finds === undefined ? {} : { of: finds }), read: offer.read, ...(finds === "copies" ? { fold: "average" as const } : {}) };
        const [meter, value] = [el("i", ""), el("b", "")];
        const part = partOf(offer.read);
        const { min, max } = spanOf(offer.read);
        live.push(() => {
          const is = worked(reading, box, mine(box), hooks.now);
          meter.style.transform = `scaleX(${is === undefined ? 0 : clamp((is - min) / (max - min), 0, 1).toFixed(3)})`;
          value.textContent = is === undefined ? "" : shown(offer.read, is);
        });
        const tile = button("", undefined, () => done(reading, offer.rises), icon(offer.icon), el("span", "", `${part === undefined || readChart(offer.read) === undefined ? "" : `${part} `}${called(offer.read)}`), value, meter);
        tile.setAttribute("aria-pressed", String(now !== undefined && plainRead(now.read) === offer.read && now.of === finds));
        return tile;
      });
      // A thing's own are under the names its views have, in their order.
      const sections = SECTIONS.map((section) => tiles.filter((_, k) => sectionOf(all[k]!.read) === section));
      const loose = tiles.filter((_, k) => sectionOf(all[k]!.read) === undefined);
      const grid = el("div", "chart-tiles", ...loose, ...sections.flatMap((its, k) => (its.length === 0 ? [] : [el("h6", "", SECTIONS[k]!), ...its])));
      if (mineToo) grid.append(button("fresh", undefined, fresh, icon("add"), el("span", "", "New value")));
      const head = el("h5", "", title);
      const its = chip(title, false, () => {
        [shelf, find.value] = [title, ""];
        seek();
      });
      row.append(its);
      parted.push({ head, grid, chip: its });
      it.append(head, grid);
    }
    seek();
    return it;
  };
  const chartBox = (): string | undefined => {
    const id = opened();
    const arrow = id === undefined ? undefined : chart.arrows[id];
    return chart.states[arrow?.from ?? id ?? ""]?.in;
  };
  /** A reading as it stands: whose, which, and what it is now. */
  const reads = (reading: Reading, box: string | undefined): (Node | string)[] => {
    const now = el("output", "");
    live.push(() => {
      const was = back?.samples[back.at];
      now.textContent = shown(reading.read, was === undefined ? worked(reading, box, mine(box), hooks.now) : worked(reading, box, mine(box), (name) => was.values.get(name)));
    });
    const part = partOf(reading.read);
    return [...(reading.of === undefined ? [] : [el("em", "", WHO[reading.of]), " › "]), el("span", "", `${part === undefined ? "" : `${part} `}${called(reading.read)}`), now];
  };
  const folds = (reading: Reading, pick: (fold: Fold) => void) => (reading.of === undefined || !MANY.has(reading.of) ? [] : [oneOf<Fold>("Of several", isState(reading.read) ? [["least", "all"], ["most", "any"], ["total", "how many"], ["average", "share"]] : [["most", "most"], ["average", "average"], ["least", "least"]], reading.fold ?? "most", pick)]);
  /** What several are made as they are first waited for: of states, all of them. */
  const foldFor = (read: string): { readonly fold?: Fold } => (finds !== "copies" ? {} : { fold: isState(read) ? "least" : "average" });
  /** `one` with several made `fold`, its line where that fold's is: a number of them, or half way. */
  const refolded = (one: Condition, fold: Fold): Condition => (!isState(one.read) || fold === one.fold ? { ...one, fold } : { ...one, fold, at: fold === "total" ? lineAt(one.test, Math.min(3, subject.copies.length)) : 0.5 });
  const amount = (label: string, value: number, scale: Scale, unit: string, done: (value: number) => void, ...end: Node[]) => el("div", "chart-amount", numberControl({
    label, key: `chart:${label}`, value, scale, zero: scale.min < 0, head: [el("span", "what", label), el("span", "unit", unit)],
    set: (next, final) => {
      if (final) done(next);
      return undefined;
    },
  }).element, ...end);
  /** The name of a value of the chart's own, to change. */
  const naming = (label: string, name: string, done: (name: string) => void) => {
    const it = el("input", "chart-name");
    Object.assign(it, { type: "text", value: name, autocomplete: "off", spellcheck: false, maxLength: 16 });
    it.setAttribute("aria-label", label);
    it.addEventListener("keydown", (event) => event.key === "Enter" && it.blur());
    it.addEventListener("change", () => (it.value.trim() === "" ? (it.value = name) : done(it.value.trim())));
    return it;
  };
  const valueOf = (read: string) => {
    const found = chartAt({ [subject.on]: chart }, read);
    return found === undefined || found.chart.values?.[found.id] === undefined ? undefined : { id: found.id, value: found.chart.values[found.id]! };
  };
  const named = (id: string) => {
    const value = chart.values![id]!;
    return naming("Value's name", value.name, (name) => changed({ ...chart, values: { ...chart.values, [id]: { ...value, name } } }));
  };
  /** A chart with a value more: a copy's own where `inside`. */
  const withValue = (inside: boolean): { readonly chart: Chart; readonly id: string } => {
    const id = freshId(chart);
    return { id, chart: { ...chart, values: { ...chart.values, [id]: { name: freshCalled("value", Object.values(chart.values ?? {}).map((value) => value.name)), ...(inside && subject.group !== undefined ? { each: true as const } : {}), start: 0 } } } };
  };
  const doing = (one: Chart, id: string, value: string, rate: number): Chart => ({ ...one, states: { ...one.states, [id]: { ...one.states[id]!, does: { ...one.states[id]!.does, [value]: rate } } } });

  const isRule = (name: string) => Object.hasOwn(definition().rules ?? {}, name);
  /** The rule whose line is shown, where what the arrow reads was gone behind; and the way back from it. */
  let behind: string[] = [];
  /** Another was just gone into, or back to: it is shown from its top. */
  let turned = false;
  /** What a word of a rule's line is now. */
  const wordNow = (word: string): number | undefined => countWord(word, definition().arrangements) ?? hooks.now(isRule(word) ? word : ruleWord(word, chartsOf(definition()), hooks.registry.senses) ?? word);
  const numberSaid = (value: number | undefined) => (value === undefined || !Number.isFinite(value) ? "" : String(+value.toFixed(Math.abs(value) >= 10 ? 0 : 2)).replace("-", "\u2212"));
  /** What each of many has of its own now, in a few words: how many of them it is so of, each where they are few, or from the least to the most. */
  const eachSaid = (values: readonly number[]): string =>
    values.every((value) => value === 0 || value === 1) ? `${values.filter((value) => value === 1).length} of ${values.length}`
      : values.length <= 4 ? values.map(numberSaid).join(" ")
      : `${numberSaid(Math.min(...values))} to ${numberSaid(Math.max(...values))}`;
  /** The rule `name` as it is written, and under it what its line reads, each with what it is now: a rule among them is gone into. */
  const ruleRows = (name: string, open_: (name: string) => void, taken: () => void): HTMLElement[] => {
    const put = (next: EntityDefinition | string): boolean => {
      if (typeof next === "string") return hooks.say(next), false;
      return hooks.change(next, hooks.racks()) === undefined;
    };
    const live_ = (word: string, on_: HTMLElement) => {
      const is = el("b", "rule-now");
      const nodes = rulesOfEach(definition().rules, definition().arrangements).get(word);
      live.push(() => {
        if (nodes !== undefined) {
          const values = nodes.map((node) => hooks.now(node) ?? 0);
          is.textContent = eachSaid(values);
          return void on_.classList.toggle("yes", values.some((value) => value !== 0));
        }
        const value = wordNow(word);
        is.textContent = numberSaid(value);
        on_.classList.toggle("yes", value !== undefined && value !== 0);
      });
      return is;
    };
    if (turned) requestAnimationFrame(() => reveal(head));
    turned = false;
    const line = definition().rules![name]!;
    const field = (label: string, value: string, className: string, keep: (typed: string) => boolean) => {
      const it = el("input", className);
      Object.assign(it, { value, autocomplete: "off", spellcheck: false, autocapitalize: "off" });
      it.setAttribute("aria-label", label);
      it.addEventListener("change", () => {
        const typed = it.value.trim();
        if (typed === "" || typed === value || !keep(typed)) it.value = value;
      });
      it.addEventListener("keydown", (event) => event.key === "Enter" && it.blur());
      return it;
    };
    // One too long to be beside its name is under it.
    const head = el("div", `rule-row head${line.length > 24 ? " long" : ""}`);
    head.append(
      ...(behind.length === 0 ? [] : [button("chart-bin back", "Back", () => {
        behind = behind.slice(0, -1);
        turned = true;
        renderPanel();
      }, icon("back"))]),
      el("b", "", name),
      field(`What ${name} is`, line, "formula-field", (typed) => {
        // One of each of many it reads that is not there yet is begun, to be gone into and written.
        const begun = withBegun(definition(), name, typed);
        const refused = refusedLine(begun, name, typed, hooks.registry, hooks.isInput);
        if (refused !== undefined) return hooks.say(refused), false;
        return put(withRule(begun, name, typed));
      }),
      live_(name, head));
    const foot = el("div", "rule-row head", field("Name", name, "chart-name", (typed) => {
      const next = withRuleCalled(definition(), name, typed);
      if (typeof next !== "string") behind = behind.map((one) => (one === name ? typed : one));
      return put(next);
    }), bin(`Remove ${name}`, () => {
      const next = withoutRule(definition(), name);
      if (typeof next !== "string") taken();
      put(next);
    }));
    return [head, ...readBy(definition(), name, line).filter((word) => word !== name).map((word) => {
      const its = definition().rules?.[word];
      const row = its === undefined ? el("div", "rule-row") : button("rule-row", undefined, () => open_(word));
      row.append(el("b", "", word), el("small", "", its ?? ""), live_(word, row), ...(its === undefined ? [] : [icon("chev")]));
      return row;
    }), foot];
  };

  /** The views of the arrow open, each a button of the drawer's own row of them. */
  const views: HTMLElement[] = [];
  /** The arrow those are of. */
  let viewed: string | undefined;
  /** The view a reading is in. */
  const viewOf = (read: string): View => {
    if (read === "time") return "Time";
    if (timesOf(read) !== undefined) return "When";
    if (isMeeting(read)) return "Near";
    if (formulaOf(read) !== undefined) return "Formulas";
    if (isRule(read)) return "Rules";
    const section = sectionOf(read);
    if (section !== undefined) return VIEW_OF[section];
    return chartAt({ ...chartsOf(definition()), [subject.on]: chart }, read) !== undefined ? "States" : "Input";
  };
  /** What an arrow may wait for of what `of` finds, by its view: a thing's own as that thing's views show them. */
  const offered = (of: Selector | undefined, inside: boolean, now: Condition | undefined) => {
    const [[, inputs], [, states], [, formulas], [, values], ...things] = offers(of, inside) as [[string, Offer[]], [string, Offer[]], [string, Offer[]], [string, Offer[]], ...[string, Offer[]][]];
    const kept = things.flatMap(([name, its]) => {
      const component = knobOf(its[0]?.read ?? "")?.component;
      const use = component === undefined ? undefined : definition().components?.[component];
      if (component === undefined || use === undefined) return [];
      const { heard, nowhere } = componentKind(use, hooks.registry);
      const [properties, shows] = [componentProperties(use, hooks.registry), showsOf(component)];
      return [{ name, component, offers: its.filter(({ read }) => {
        if (read === now?.read) return true;
        const key = read.slice(component.length + 1);
        if (Object.hasOwn(hooks.registry.place ?? {}, key)) return heard !== true && nowhere !== true;
        return shows.has(key) && properties[key]?.choices === undefined;
      }) }];
    });
    return { inputs, states: states.filter(({ read }) => read !== "time"), formulas, values, things: kept };
  };
  const conditionFor = (reading: Reading, rises: true | undefined): Condition => {
    if (isMeeting(reading.read)) return { ...reading, test: MEETS[reading.read].test, at: MEETS[reading.read].at };
    const { min, max } = spanOf(reading.read);
    const knob = knobOf(reading.read);
    const start = inputOf(reading.read) === reading.read ? 0.1 : reading.read === "time" ? 1 : knob === undefined || knob.channels !== undefined ? (min + max) / 2 : roundTo(reading.read, knob.rest + (max - Math.max(min, knob.rest)) / 4);
    // A whole number of pixels, where it is in pixels.
    const at_ = shownValue(reading.read)?.measure === undefined ? start : +fromCounted(counted(reading.read), Math.round(toCounted(counted(reading.read), start))).toFixed(4);
    return { ...reading, test: memoryOf(reading.read)?.expression.endsWith("Recent") === true ? "<" : ">", at: at_, ...(rises === undefined ? {} : { rises }) };
  };
  /** What an arrow waits for, a chip each: lit while it is so, pressed to change it. */
  const waits = (id: string, arrow: ChartArrow, box: string | undefined, gone: (k: number) => void): HTMLElement => {
    const adding = picking === "add";
    const row = el("div", "chart-chips scroll-x", ...arrow.when.flatMap((one, k) => {
      const lamp = el("i", "");
      live.push(() => {
        const was = back?.samples[back.at];
        const is = was === undefined ? worked(one, box, mine(box), hooks.now) : worked(one, box, mine(box), (name) => was.values.get(name));
        const phase = was === undefined ? hooks.phase(machine(box, mine(box))) : was.phases.get(machine(box, mine(box)));
        lamp.classList.toggle("yes", is !== undefined && (one.test === ">" ? is > one.at : is < one.at));
        lamp.classList.toggle("off", phase !== arrow.from);
      });
      const it = button("chart-chip wait", undefined, () => {
        [on, picking, view_, thing, finds, crossing] = [k, undefined, undefined, undefined, one.of, false];
        renderPanel();
      }, lamp, says(one));
      const chosen = !adding && k === on;
      it.setAttribute("aria-pressed", String(chosen));
      return chosen && arrow.when.length > 1 ? [it, bin(`Stop reading ${says(one)}`, () => gone(k))] : [it];
    }));
    requestAnimationFrame(() => {
      const it = row.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (it !== null && !adding) row.scrollLeft = it.offsetLeft - row.offsetLeft - 24;
    });
    if (adding) {
      const it = el("span", "chart-chip wait next", arrow.when.length === 0 ? "Goes when …" : arrow.all === true ? "and …" : "or …");
      row.append(it);
      requestAnimationFrame(() => (row.scrollLeft = row.scrollWidth));
      return row;
    }
    row.append(button("chart-chip add", "Another condition", () => {
      picking = "add";
      renderPanel();
    }, icon("add")));
    if (arrow.when.length > 1) row.append(oneOf("How many must be so", [["any", "any"], ["all", "all"]], arrow.all === true ? "all" : "any", (how) => {
      const { all: _all, ...rest } = arrow;
      changed(withArrowSet(id, how === "all" ? { ...rest, all: true } : rest));
    }));
    return row;
  };
  /** One of several, at the head of the tiles: whose values they are. */
  const whoseOf = <T extends string>(label: string, all: readonly (readonly [T, string])[], is: T, pick: (value: T) => void, face?: Node): HTMLElement => {
    const select = el("select", "");
    select.setAttribute("aria-label", label);
    for (const [value, text] of all) select.append(new Option(text, value, false, value === is));
    select.addEventListener("change", () => pick(select.value as T));
    return el("label", "chart-whose", ...(face === undefined ? [] : [face]), select, icon("chev"));
  };
  /** The line `one` must be over or under, or that it is on or off, with its slider as its view has it. */
  const lineOf = (one: Condition, box: string | undefined, swap: (next: Condition) => void): HTMLElement => {
    const as = counted(one.read);
    const turned = (test: ">" | "<") => {
      const { rises: _rises, ...rest } = one;
      const moment = hooks.inputs().some((it) => it.input === one.read && it.moment);
      swap(test === ">" && moment ? { ...rest, test, rises: true } : { ...rest, test });
    };
    if (onOff(one)) return oneOf<">" | "<">("Goes when it is", [[">", "on"], ["<", "off"]], one.test, turned);
    if (isCount(one)) {
      const [n, times] = [countOf(one), timesOf(one.read)];
      const least = button("chart-side", undefined, () => {
        const test = one.test === ">" ? "<" : ">";
        swap({ ...one, test, at: lineAt(test, n) });
      }, one.test === ">" ? "at least" : "at most");
      const control = numberControl({
        label: `${called(one.read)}: ${least.textContent}`, key: `chart:line:${one.read}`,
        value: n, scale: { min: one.test === ">" ? 1 : 0, max: Math.max(n, times === undefined ? subject.copies.length : MOST_COUNTED), whole: true }, zero: false, head: [least],
        set: (next, final) => {
          const at_ = lineAt(one.test, Math.round(next));
          line = final ? undefined : at_;
          if (final) swap({ ...one, at: at_ });
          return undefined;
        },
      });
      live.push(() => control.setNow(worked(one, box, mine(box), hooks.now)));
      return el("div", "chart-amount chart-over", control.element);
    }
    const side = button("chart-side", undefined, () => turned(one.test === ">" ? "<" : ">"), sideShown(as, one.test) === ">" ? "over" : "under");
    side.title = "Over or under the line";
    const { min, max } = spanOf(one.read);
    const measured = shownValue(one.read)?.measure !== undefined;
    const ends = [min, max, one.at].map((value) => (measured ? Math.round(toCounted(as, value)) : toCounted(as, value)));
    const control = numberControl({
      label: `${called(one.read)}: ${side.textContent}`, key: `chart:line:${one.read}`,
      value: toCounted(as, one.at), scale: { min: Math.min(...ends), max: Math.max(...ends), ...(measured ? { whole: true } : {}) }, zero: min < 0, head: [side, ...(as.unit === "" ? [] : [el("span", "unit", as.unit)])],
      set: (next, final) => {
        const at_ = +fromCounted(as, next).toFixed(4);
        line = final ? undefined : at_;
        if (final) swap({ ...one, at: at_ });
        return undefined;
      },
    });
    live.push(() => {
      const is = worked(one, box, mine(box), hooks.now);
      control.setNow(is === undefined ? undefined : toCounted(as, is));
    });
    return el("div", "chart-amount chart-over", control.element);
  };
  const arrowPanel = (id: string, arrow: ChartArrow): Node[] => {
    const box = chart.states[arrow.from]!.in;
    const inside = box !== undefined;
    on = clamp(on, 0, Math.max(0, arrow.when.length - 1));
    if (arrow.when.length === 0) picking = "add";
    const one = picking === "add" ? undefined : arrow.when[on];
    if (viewed !== id) [viewed, finds] = [id, one?.of];
    const who = selectorsFor(subject.group !== undefined, inside);
    if (!who.includes(finds)) finds = undefined;
    const put = (when: readonly Condition[], next = chart) => changed({ ...next, arrows: { ...next.arrows, [id]: { ...arrow, when } } });
    const swap = (next: Condition) => put(arrow.when.map((was, k) => (k === on ? next : was)));
    // What is touched is waited for: in place of the one chosen, or as one more.
    const place = (next: Condition, more = chart) => {
      const when = one === undefined ? [...arrow.when, next] : arrow.when.map((was, k) => (k === on ? next : was));
      if (one === undefined) on = when.length - 1;
      picking = undefined;
      put(when, more);
    };
    const wait = (offer: Offer) => place(conditionFor({ ...(finds === undefined || offer.read === "time" ? {} : { of: finds }), read: offer.read, ...foldFor(offer.read) }, offer.rises));

    // The views there are, whoever is read: those of anything it could wait for.
    const ready_ = triggers(arrow);
    /** Whether `one` is what `trigger` waits for, whatever its number. */
    const isIt = ({ when }: Trigger): boolean => (when.length > 1 ? together(arrow)?.when.length === when.length && together(arrow)!.name === ready_.find((it) => it.when === when)!.name : one !== undefined && together(arrow) === undefined && when[0]!.read === one.read && when[0]!.of === one.of && when[0]!.fold === one.fold && (isCount(one) || one.read === "time" || one.test === when[0]!.test));
    const has = new Set<View>(["When", "Input", ...(inside ? [] : ["Rules" as const]), ...(hooks.formulas().length > 0 || (one !== undefined && formulaOf(one.read) !== undefined) ? ["Formulas" as const] : []), "States", ...(inside && subject.group !== undefined ? ["Near" as const] : []), "Time"]);
    for (const of of who) for (const { offers: its } of offered(of, inside, one).things) for (const { read } of its) has.add(viewOf(read));
    const now: View = view_ !== undefined && has.has(view_) ? view_ : one === undefined || ready_.some(isIt) ? "When" : viewOf(one.read);
    const said = new Set(arrow.when.map((it) => viewOf(it.read)));
    // The same buttons while the same views are there: the drawer keeps them in its row.
    const names = VIEWS.filter((name) => has.has(name));
    if (views.length !== names.length || views.some((it, k) => it.dataset.view !== names[k])) views.splice(0, views.length, ...names.map((name) => {
      const it = button("focus-chip level-action arrow-view", undefined, () => {
        [view_, thing, crossing] = [name, undefined, false];
        renderPanel();
      }, icon(VIEW_FACES[name]), el("small", "", name));
      it.dataset.view = name;
      return it;
    }));
    for (const it of views) {
      it.setAttribute("aria-pressed", String(it.dataset.view === now));
      it.classList.toggle("said", said.has(it.dataset.view as View));
      it.style.setProperty("--state", colourOf(arrow.to));
    }

    const { inputs, states, formulas, values, things } = offered(finds, inside, one);
    const reading = one !== undefined && one.of === finds ? plainRead(one.read) : undefined;
    /** A tile as the views have them: what it is called, what it is now, and how far along. */
    const tile = (label: string, reads_: readonly string[], pick: () => void, value?: () => string): HTMLElement => {
      const [level, is, first] = [el("i", "value-level"), el("b", ""), reads_[0]!];
      const { min, max } = spanOf(first);
      const from: Reading = { ...(finds === undefined || first === "time" ? {} : { of: finds }), read: first, ...(finds === "copies" ? { fold: "average" } : {}) };
      live.push(() => {
        const it = worked(from, box, mine(box), hooks.now);
        level.style.width = `${(100 * (it === undefined ? 0 : clamp((it - min) / (max - min), 0, 1))).toFixed(1)}%`;
        is.textContent = value?.() ?? (it === undefined ? "" : shown(first, it));
      });
      const made = button("value-tile", undefined, pick, el("small", "", label), is, level);
      made.setAttribute("aria-pressed", String(reading !== undefined && reads_.includes(reading)));
      return made;
    };
    const tiles: HTMLElement[] = [];
    /** Which of what one tile holds is read: what is remembered of a tap, a colour's lightness. */
    let which: HTMLElement | undefined;
    const among = (label: string, all: readonly (readonly [string, Offer])[]) => {
      which = whoseOf(label, all.map(([text, { read }]) => [read, text] as const), reading!, (to) => wait(all.find(([, { read }]) => read === to)![1]));
    };
    const whose_: HTMLElement[] = who.length < 2 || now === "Time" || now === "When" || now === "Rules" ? [] : [whoseOf("Whose", who.map((of) => [of ?? "", of === undefined ? (inside ? "this" : "group") : WHO[of]] as const), finds ?? "", (of) => {
      finds = of === "" ? undefined : of;
      thing = undefined;
      renderPanel();
    }, face(finds, inside))];
    if (now === "When") {
      for (const trigger of ready_) {
        const pressed = isIt(trigger);
        const it = button("value-tile when", undefined, () => {
          if (pressed) return;
          const kept = one === undefined ? arrow.when : together(arrow) !== undefined ? [] : arrow.when.filter((_, k) => k !== on);
          on = kept.length;
          picking = undefined;
          finds = trigger.when[0]!.of;
          const { all: _all, ...rest } = arrow;
          changed(withArrowSet(id, { ...rest, ...(trigger.all === true || (kept.length > 0 && arrow.all === true) ? { all: true as const } : {}), when: [...kept, ...trigger.when] }));
        }, el("b", "", pressed && one !== undefined && trigger.when.length === 1 && isCount(one) ? says(one) : trigger.name));
        it.setAttribute("aria-pressed", String(pressed));
        tiles.push(it);
      }
      // One counted that is not among them.
      if (one !== undefined && timesOf(one.read) !== undefined && !ready_.some(isIt)) {
        const it = button("value-tile when", undefined, () => {}, el("b", "", says(one)));
        it.setAttribute("aria-pressed", "true");
        tiles.push(it);
      }
    } else if (now === "Input") {
      for (const offer of inputs.filter(({ read }) => memoryOf(read) === undefined)) {
        const its = [offer, ...inputs.filter(({ read }) => memoryOf(read)?.input === offer.read)];
        const pressed = its.some(({ read }) => read === reading);
        tiles.push(tile(called(offer.read), its.map(({ read }) => read), () => pressed || wait(offer)));
        if (pressed && its.length > 1) among(`What of ${called(offer.read)}`, its.map((it) => [it === offer ? "now" : called(it.read).replace(/^since .*/, "since").replace(`${called(offer.read)} `, ""), it] as const));
      }
    } else if (now === "States") {
      for (const offer of [...states, ...values]) {
        const part = readChart(offer.read) === undefined ? undefined : partOf(offer.read);
        tiles.push(tile(`${part === undefined ? "" : `${part} `}${called(offer.read)}`, [offer.read], () => offer.read === reading || wait(offer)));
      }
      if (finds === undefined) {
        const fresh = button("value-tile fresh", undefined, () => {
          const made = withValue(inside);
          // It moves at once: filled by the state the arrow leaves, drained by the one it goes to.
          place({ read: chartRef(subject.on, made.id), test: ">", at: 0.5 }, doing(doing(made.chart, arrow.from, made.id, 0.4), arrow.to, made.id, -0.3));
        }, icon("add"), el("small", "", "New value"));
        tiles.push(fresh);
      }
    } else if (now === "Rules") {
      // Those the arrows read first: each a thing that is so, rather than what it is worked out from.
      const names = Object.keys(definition().rules ?? {}).filter((name) => setOf(definition(), name) === undefined);
      // Of the whole, whoever else was read before.
      finds = undefined;
      const read = new Set(Object.values(chartsOf(definition())).flatMap((one) => Object.values(one.arrows).flatMap(({ when }) => when.map((it) => it.read))));
      for (const name of [...names.filter((it) => read.has(it)), ...names.filter((it) => !read.has(it))]) {
        const it = tile(name, [name], () => {
          [behind, view_] = [[], undefined];
          if (name === reading) renderPanel();
          else wait({ read: name, icon: "tree" });
        }, () => numberSaid(hooks.now(name)));
        it.querySelector(".value-level")!.remove();
        tiles.push(it);
      }
      tiles.push(button("value-tile fresh", undefined, () => {
        const name = freshRule(definition());
        const tap = hooks.tap()?.input;
        const next = { read: name, test: ">", at: 0.1 } as const;
        const when = one === undefined ? [...arrow.when, next] : arrow.when.map((was, k) => (k === on ? next : was));
        if (one === undefined) on = when.length - 1;
        [picking, behind, view_] = [undefined, [], undefined];
        changed(withArrowSet(id, { ...arrow, when }), (now_, racks) => ({ definition: withRule(now_, name, tap === undefined ? "beat >= 8" : "count(tap.lands, state.beats == 0) >= 3"), racks }));
      }, icon("add"), el("small", "", "New rule")));
    } else if (now === "Formulas") {
      for (const offer of formulas) tiles.push(tile(called(offer.read), [offer.read], () => offer.read === reading || wait(offer)));
    } else if (now === "Near") {
      if (finds !== "group") for (const read of Object.keys(MEETS) as Meeting[]) tiles.push(tile(called(read), [read], () => read === reading || wait({ read, icon: "near" })));
    } else if (now === "Time") {
      const here = tile(`in ${chart.states[arrow.from]!.name}`, ["time"], () => {
        crossing = false;
        if (reading === "time") renderPanel();
        else wait({ read: "time", icon: "ago" });
      });
      // How long the crossing takes, whatever it waits for.
      const over = arrow.over ?? CHART_OVER;
      const takes = button("value-tile", undefined, () => {
        crossing = true;
        renderPanel();
      }, el("small", "", "takes"), el("b", "", `${+over.toFixed(2)} s`));
      if (reading !== "time") crossing = true;
      here.setAttribute("aria-pressed", String(!crossing));
      takes.setAttribute("aria-pressed", String(crossing));
      tiles.push(here, takes);
    } else {
      const those = things.map((it) => ({ ...it, offers: it.offers.filter(({ read }) => viewOf(read) === now) })).filter((it) => it.offers.length > 0);
      const its = those.find(({ component }) => component === thing) ?? those.find(({ offers: all }) => all.some(({ read }) => read === reading)) ?? those[0];
      if (its !== undefined && those.length > 1) whose_.push(whoseOf("On", those.map(({ component, name }) => [component, name] as const), its.component, (component) => {
        thing = component;
        renderPanel();
      }));
      for (const offer of its?.offers ?? []) {
        const knob = knobOf(offer.read);
        const channel = knob?.channels?.indexOf(offer.read) ?? -1;
        if (channel < 0) {
          tiles.push(tile(called(offer.read), [offer.read], () => offer.read === reading || wait(offer)));
          continue;
        }
        // A colour is one value, as in its view: which of its three numbers, once touched.
        if (channel > 0) continue;
        const three = knob!.channels!;
        const swatch = tile(knob!.label, three, () => (reading !== undefined && three.includes(reading)) || wait(offer), () => "");
        const ink = el("i", "value-swatch");
        swatch.classList.add("colour");
        swatch.querySelector("b")!.replaceWith(ink);
        swatch.querySelector(".value-level")!.remove();
        live.push(() => {
          const [l, c, h] = three.map((read) => worked({ ...(finds === undefined ? {} : { of: finds }), read }, box, mine(box), hooks.now) ?? 0);
          ink.style.background = oklchToHex({ l: l!, c: c!, h: h! });
        });
        tiles.push(swatch);
        if (reading !== undefined && three.includes(reading)) among(knob!.label, three.map((read, k) => [["lightness", "chroma", "hue"][k]!, { read, icon: "colour" }] as const));
      }
    }
    const grid = el("div", "value-tiles arrow-tiles scroll-x", ...tiles);
    const row = el("div", "arrow-values", ...whose_, grid);
    const along = panel.querySelector<HTMLElement>(`.arrow-tiles[data-of="${now}"]`)?.scrollLeft;
    grid.dataset.of = now;
    requestAnimationFrame(() => {
      if (along !== undefined) grid.scrollLeft = along;
      // The one waited for is in view.
      const pressed = grid.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (pressed === null) return;
      const [its, all] = [pressed.getBoundingClientRect(), grid.getBoundingClientRect()];
      if (its.left < all.left || its.right > all.right) grid.scrollLeft += its.left - all.left - 24;
    });
    const parts: Node[] = [waits(id, arrow, box, (gone) => put(arrow.when.filter((_, k) => k !== gone))), row];
    if (now === "Time" && crossing) return [...parts, amount("takes", arrow.over ?? CHART_OVER, { min: 0, max: 5 }, "s", (over) => changed(withArrowSet(id, { ...arrow, over: +over.toFixed(2) })))];
    // Under the tiles, what is set of the one touched, where it is among them.
    if (now === "When") return one !== undefined && together(arrow) === undefined && ready_.concat({ name: "", when: [one] }).some(isIt) && (isCount(one) || one.read === "time") ? [...parts, el("div", "chart-row", lineOf(one, box, swap)), lane] : parts;
    if (now === "Rules") {
      // The rule waited for as it is written; the view's own button shows them all, to wait for another.
      if (view_ === "Rules" || reading === undefined || !isRule(reading)) return parts;
      const at_ = behind.at(-1);
      return [parts[0]!, el("div", "rule-rows", ...ruleRows(at_ !== undefined && isRule(at_) ? at_ : reading, (name) => {
        behind = [...behind, name];
        turned = true;
        renderPanel();
      }, () => {
        if (at_ !== undefined) behind = behind.slice(0, -1);
      }))];
    }
    if (one !== undefined && tiles.some((it) => it.getAttribute("aria-pressed") === "true")) {
      const looks = lookingBack(one.read);
      const value = valueOf(one.read);
      lane.setAttribute("aria-label", `${called(one.read)}: its line`);
      lane.setAttribute("aria-valuetext", shown(one.read, one.at));
      parts.push(el("div", "chart-row", ...(which === undefined ? [] : [which]), lineOf(one, box, swap)),
        ...folds(one, (fold) => swap(refolded(one, fold))),
        ...(looks === undefined ? [] : [amount("looks back", looks.within, { min: looks.min, max: looks.max }, "s", (seconds) => {
          const { within: _within, ...memory } = looks.memory;
          const within = +clamp(seconds, looks.min, looks.max).toFixed(2);
          const read = memoryRead(within === looks.usual ? memory : { ...memory, within });
          // Its line stays where people read it: so many seconds since, not so much of how far back it looks.
          swap({ ...one, read, at: +clamp(fromCounted(counted(read), toCounted(counted(one.read), one.at)), 0, 1).toFixed(4) });
        })]),
        ...(one.of === undefined && !one.ago ? [] : [amount("ago", one.ago ?? 0, { min: 0, max: 2 }, "s", (ago) => {
          const { ago: _ago, ...rest } = one;
          swap(ago < 0.01 ? rest : { ...rest, ago: +ago.toFixed(2) });
        })]),
        ...(value === undefined ? [] : [named(value.id)]),
        ...(onOff(one) ? [] : [lane]));
    }
    return parts;
  };
  /** What is done to what is open, each by its name. */
  const removal = (label: string, run: () => void) => button("chart-item danger", undefined, run, icon("trash"), label);
  const item = (name: IconName, label: string, run: () => void) => button("chart-item", undefined, run, icon(name), label);

  /** What a state's motion does on one property: a row, and what it is by. */
  const moveRow = (rack: string, use: BehaviourUse, inside: boolean): HTMLElement[] => {
    const put = (moves: readonly BehaviourMove[]) => {
      const now = definition();
      hooks.change({ ...now, racks: { ...now.racks, [rack]: { ...use, moves } } }, hooks.racks());
    };
    const away = button("chart-bin", `Stop moving ${rack}`, () => {
      const { [rack]: _, ...racks } = definition().racks ?? {};
      hooks.change({ ...definition(), racks }, hooks.racks().filter((one) => one !== rack));
    }, icon("reset"));
    const [move] = use.moves;
    const knob = move === undefined ? undefined : knobs().find((one) => (one.channels ?? [one.property]).includes(move.to));
    const into = button("chart-bin", `Open ${rack}`, () => at.motion(rack), icon("chev"));
    if (move === undefined || knob === undefined) return [el("div", "chart-row", el("span", "what", rack), into, away)];
    const part = partOf(knob.property);
    const label = `${part === undefined ? "" : `${part} `}${knob.label}`;
    if (knob.channels !== undefined) {
      const own = knob.rests![2]!;
      const hue = use.moves.find((one) => one.to === knob.channels![2])?.toward ?? own;
      const row = amount(label, ((hue % 360) + 360) % 360, { min: 0, max: 360 }, "", (to) => put(use.moves.map((one) => (one.to === knob.channels![2] ? { ...one, toward: +nearHue(to, own).toFixed(1) } : one))), away);
      row.classList.add("hue");
      return [row];
    }
    const range = baseOf(knob);
    const rangeOf = (source: string) => {
      const read = readingFrom(source).read;
      const its = knobOf(read);
      return its === undefined ? (read === "time" ? 10 : 1) : baseOf(its);
    };
    const restOf = (source: string) => knobOf(readingFrom(source).read)?.rest ?? 0;
    const { amount: is, from } = amountOf(move, rangeOf);
    const byAt = (much: number, source: string | undefined) => put([moveBy(move, much, source === undefined ? undefined : { from: source, rest: restOf(source), range: rangeOf(source) })]);
    const rows: HTMLElement[] = [amount(label, +is.toPrecision(3), knob.type === "angle" ? { min: -360, max: 360 } : { min: -2 * range, max: 2 * range }, knob.type === "angle" ? "°" : "", (much) => byAt(+much.toPrecision(3), from), away)];
    if (from !== undefined) {
      const reading = readingFrom(from);
      const again = button("chart-reads", undefined, () => {
        finds = reading.of;
        turning = turning === rack ? undefined : rack;
        renderPanel();
      }, ...reads(reading, chartBox()));
      rows.push(el("div", "chart-row by", "×", again), ...folds(reading, (fold) => byAt(is, sourceOf({ ...reading, fold }, inside || reading.of !== undefined ? subject.group : undefined))));
    }
    if (turning === rack) rows.push(picker(inside, from === undefined ? undefined : readingFrom(from), (reading) => {
      turning = undefined;
      byAt(is, sourceOf(reading, inside || reading.of !== undefined ? subject.group : undefined));
    }));
    return rows;
  };
  let turning: string | undefined;

  /** Take the state `id` away, with those inside it and what they move; whether it was. */
  const removed = (id: string): boolean => {
    const all = [id, ...statesInside(chart, id)];
    return changed(withoutChartState(chart, id), (now, racks) => {
      const played = new Set(all.flatMap((one) => movedByState(now, subject.on, one).map(([rack]) => rack)));
      return { definition: { ...now, racks: Object.fromEntries(Object.entries(now.racks ?? {}).filter(([rack]) => !played.has(rack))) }, racks: racks.filter((rack) => !played.has(rack)) };
    });
  };
  const statePanel = (id: string, state: ChartState): Node[] => {
    const inside = state.in !== undefined;
    const moved = movedByState(definition(), subject.on, id);
    /** What is done to the state, each by its name, under what it is. */
    const acts = () => {
      const all = [id, ...statesInside(chart, id)];
      // Pressed again, what it opened is put away.
      const choosing = picking === "add" || pending !== undefined;
      const by = item("link", "Change by a value", () => {
        [picking, pending] = [choosing ? undefined : "add", undefined];
        renderAll();
      });
      by.setAttribute("aria-pressed", String(choosing));
      return el("div", "chart-menu",
        by,
        ...(subject.group === undefined || inside ? [] : [item("state", "State inside", () => addState(id))]),
        ...(all.length > 1 ? [] : [item("duplicate", "Duplicate", () => {
          const made = withCopied(definition(), hooks.racks(), subject.on, id);
          if (changed(made.definition.charts![subject.on]!, () => made)) open(made.id);
        })]),
        removal("Remove", () => {
          if (removed(id)) open(undefined);
        }));
    };
    if (picking === "add") {
      const taken = new Set(moved.flatMap(([, use]) => use.moves.filter((move) => move.by !== undefined).map((move) => move.to)));
      const parts = inside && subject.group !== undefined ? partsOf(false) : [...partsOf(true), ...(subject.group === undefined ? [] : partsOf(false))];
      const free = parts.flatMap((component) => knobs().filter((knob) => knob.component === component && knob.channels === undefined && !taken.has(knob.property)));
      const values = Object.keys(chart.values ?? {}).filter((value) => state.does?.[value] === undefined && (inside || subject.group === undefined || chart.values![value]!.each !== true));
      const tile = (name: IconName, label: string, run: () => void, className = "") => button(className, undefined, run, icon(name), el("span", "", label));
      return [acts(), el("div", "chart-picker",
        el("div", "chart-tiles", ...free.map((knob) => {
          const part = partOf(knob.property);
          return tile(knob.type === "colour" ? "colour" : knob.type === "length" ? "size" : knob.type === "angle" ? "turn" : "faders", `${part === undefined ? "" : `${part} `}${knob.label}`, () => {
            [picking, pending] = [undefined, knob];
            renderPanel();
            element.closest(".sheet-scroll")?.scrollTo(0, 0);
          });
        })),
        el("h5", "", "values"),
        el("div", "chart-tiles", ...values.map((value) => tile("level", chart.values![value]!.name, () => {
          picking = undefined;
          changed(doing(chart, id, value, 0.1));
        })), tile("add", "New value", () => {
          picking = undefined;
          const made = withValue(inside);
          changed(doing(made.chart, id, made.id, 0.2));
        }, "fresh")))];
    }
    // What it is to go by, picked: as much of its own size as that value goes of its range.
    if (pending !== undefined) {
      const knob = pending;
      return [acts(), picker(inside, undefined, (reading) => {
        pending = undefined;
        const its = knobOf(reading.read);
        const by = { from: sourceOf(reading, inside || reading.of !== undefined ? subject.group : undefined), rest: its?.rest ?? 0, range: its === undefined ? (reading.read === "time" ? 10 : 1) : baseOf(its) };
        const having = moved.find(([, use]) => use.moves.length === 1 && use.moves[0]!.to === knob.property);
        if (having !== undefined) {
          const [rack, use] = having;
          const now = definition();
          return void hooks.change({ ...now, racks: { ...now.racks, [rack]: { ...use, moves: [moveBy(use.moves[0]!, amountOf(use.moves[0]!, () => 1).amount, by)] } } }, hooks.racks());
        }
        const made = withMoved(definition(), hooks.racks(), subject.on, id, knob, startingMoves(knob).map((move) => moveBy(move, amountOf(move, () => 1).amount, by)));
        hooks.change(made.definition, made.racks);
      })];
    }
    return [
      // What it is in the state is in the thing's own views; here, only what those cannot say.
      ...moved.filter(([, use]) => use.moves.some((move) => move.by !== undefined)).flatMap(([rack, use]) => moveRow(rack, use, inside)),
      ...Object.entries(state.does ?? {}).filter(([value]) => chart.values?.[value] !== undefined).map(([value, rate]) => {
        const row = amount(chart.values![value]!.name, Math.round(rate * 100), { min: -100, max: 100 }, "%/s", (next) => changed(doing(chart, id, value, Math.round(next) / 100)), bin(`Leave ${chart.values![value]!.name} be`, () => {
          const { [value]: _, ...does } = state.does!;
          changed(withStateSet(id, { ...state, does }));
        }));
        return row;
      }),
      ...ways([id]),
      ...(joining ? [joins(id)] : []),
      acts(),
    ];
  };
  /** Each state's name as a pill of its colour, filled as far as it is on. */
  const pillOf = (id: string): HTMLElement => {
    const fill = el("i", "");
    const pill = button("chart-pill", undefined, () => open(id), fill, el("span", "", chart.states[id]!.name));
    pill.style.setProperty("--c", colourOf(id));
    lights.push(() => {
      if (chart.states[id] !== undefined) fill.style.transform = `scaleX(${clamp(shareOf(id), 0, 1).toFixed(3)})`;
    });
    return pill;
  };
  /** An arrow as it runs: from its state along a line to the next, what takes it written on the line, which fills as that nears and flashes as it is taken. */
  const wayOf = (id: string): HTMLElement => {
    const { from, to, over } = chart.arrows[id]!;
    const near = el("i", "");
    const words = together(chart.arrows[id]!)?.name || chart.arrows[id]!.when.map(says).join(chart.arrows[id]!.all === true ? " and " : " or ") || "never";
    const line = button("chart-line", undefined, () => open(id), el("span", "", words), near);
    line.setAttribute("aria-label", `${chart.states[from]!.name} to ${chart.states[to]!.name}: ${words}`);
    line.style.setProperty("--c", colourOf(to));
    let was: string | undefined;
    lights.push(() => {
      const arrow = chart.arrows[id];
      if (arrow === undefined) return;
      const box = chart.states[arrow.from]!.in;
      const phase = hooks.phase(machine(box, mine(box)));
      if (was === from && phase === to && !still.matches) line.animate([{ background: `color-mix(in srgb, ${colourOf(to)} 60%, transparent)` }, { background: "transparent" }], { duration: Math.max(500, (over ?? CHART_OVER) * 1000) });
      was = phase;
      const each = phase !== from ? [0] : arrow.when.map((one) => {
        const is = worked(one, box, mine(box), hooks.now) ?? 0;
        const { min, max } = spanOf(one.read);
        return clamp(one.test === ">" ? (is - min) / Math.max(1e-6, one.at - min) : (max - is) / Math.max(1e-6, max - one.at), 0, 1);
      });
      near.style.transform = `scaleX(${(each.length === 0 ? 0 : arrow.all === true ? Math.min(...each) : Math.max(...each)).toFixed(3)})`;
    });
    return line;
  };
  /** Takes the arrow `id` away, at the end of its row or over it opened. */
  const arrowBin = (id: string) => {
    const { from, to } = chart.arrows[id]!;
    return bin(`Remove ${chart.states[from]!.name} to ${chart.states[to]!.name}`, () => {
      if (changed(withoutArrow(chart, id)) && opened() === id) open(undefined);
    });
  };
  /** The arrows out of each of `ids`, a row each between the two they join; of one alone, those into it too, and one more to add. */
  const ways = (ids: readonly string[], all = false): HTMLElement[] => {
    const row = (id: string, first: boolean) => el("div", "chart-row-way", first ? pillOf(chart.arrows[id]!.from) : el("span", "chart-again"), wayOf(id), pillOf(chart.arrows[id]!.to), arrowBin(id));
    const [only] = ids;
    const out = ids.flatMap((id) => {
      const its = Object.keys(chart.arrows).filter((arrow) => chart.arrows[arrow]!.from === id);
      // Listed, a state is a row of its own with its bin, and its arrows under it with theirs (step 405).
      // With two, where it goes is there to be said: nothing plays until they are joined.
      const goes = ids.length < 2 ? [el("span", ""), el("span", "")] : [button("chart-line add", `${chart.states[id]!.name} goes to another`, () => {
        joiningFrom = joiningFrom === id ? undefined : id;
        renderList();
      }, icon("add"), "goes to")];
      if (ids.length >= 2) goes[0]!.setAttribute("aria-expanded", String(joiningFrom === id));
      return all ? [el("div", "chart-row-way", pillOf(id), ...goes, bin(`Remove ${chart.states[id]!.name}`, () => void removed(id))), ...(joiningFrom === id && ids.length >= 2 ? [joins(id)] : []), ...drivesOf(id), ...its.map((arrow) => row(arrow, false))] : its.map((arrow, k) => row(arrow, k === 0));
    });
    if (all || only === undefined) return out;
    const more_ = button("chart-line add", "Goes to another", () => {
      joining = !joining;
      renderPanel();
    }, icon("add"), "goes to");
    more_.setAttribute("aria-expanded", String(joining));
    return [...out, el("div", "chart-row-way", out.length === 0 ? pillOf(only) : el("span", "chart-again"), more_), ...Object.keys(chart.arrows).filter((arrow) => chart.arrows[arrow]!.to === only).map((arrow) => row(arrow, true))];
  };
  /** The states a new arrow from `id` may go to: those beside it that it does not go to yet, or a new one. */
  const joins = (id: string): HTMLElement => {
    const box = chart.states[id]!.in;
    const had = new Set(Object.values(chart.arrows).filter(({ from }) => from === id).map(({ to }) => to));
    const to = (next: Chart, other: string, fresh = false) => {
      const made = freshId(next);
      if (changed({ ...next, arrows: { ...next.arrows, [made]: { from: id, to: other, when: [] } } }, fresh ? looking([other]) : undefined, other)) {
        joiningFrom = undefined;
        open(made);
      }
    };
    return el("div", "chart-chips scroll-x",
      ...Object.keys(chart.states).filter((other) => other !== id && chart.states[other]!.in === box && !had.has(other)).map((other) => chip(chart.states[other]!.name, false, () => to(chart, other))),
      button("focus-chip small", undefined, () => {
        const other = freshId(chart);
        const { x, y } = chart.states[id]!;
        to({ ...chart, states: { ...chart.states, [other]: { name: freshCalled("state", Object.values(chart.states).map((state) => state.name)), ...(box === undefined ? {} : { in: box }), x: x + 230, y } } }, other, true);
      }, "＋ State"));
  };
  /** Whether any chip is still going out, though the scene may have come to rest. */
  let ringing = false;
  /** Chips of what plays or is moved, each lit by `lit` as far as it is, 0 to 1. */
  const drivenChips = (names: readonly string[], sound: boolean, lit: (all: readonly string[]) => number): HTMLElement[] =>
    alike(names, (name) => partLabel(definition(), name).split(" › ").at(-1)!.replace(/^.* \d+ (?=\D)/, "")).map(({ name, all }) => {
      const kind = definition().components?.[all[0]!]?.kind ?? "";
      const it = el("span", `chart-driven${sound ? " sound" : ""}`, icon(sound ? "voice" : componentIcon(kind)), el("span", "", name));
      lights.push(() => {
        const is = clamp(lit(all), 0, 1);
        if (sound && is > 0.01) ringing = true;
        it.style.setProperty("--on", is.toFixed(2));
      });
      return it;
    });
  const loudest = (all: readonly string[]) => Math.max(0, ...all.map(hooks.sounding));
  /** What the state `id` drives, sounds first; nothing where it drives nothing. */
  const drivesOf = (id: string): HTMLElement[] => {
    const its = drivenBy(definition(), hooks.racks()).by.get(subject.on)?.get(id);
    if (its === undefined || its.sounds.length + its.shapes.length === 0) return [];
    const share = () => (chart.states[id] === undefined ? 0 : shareOf(id));
    // Of a crowd, a few in the state are enough for what it plays to be its.
    const row = el("div", "chart-driving scroll-x", ...drivenChips(its.sounds, true, (all) => (share() > 0.01 ? loudest(all) : 0)), ...drivenChips(its.shapes, false, () => Math.sqrt(share())));
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", `${chart.states[id]!.name} drives`);
    return [row];
  };
  /** The sounds no state of the entity's has a say in, on a row of their own. */
  const anyRow = (): HTMLElement[] => {
    const { any } = drivenBy(definition(), hooks.racks());
    return any.length === 0 || statesInside(chart).length === 0 ? [] : [el("div", "chart-any", el("span", "chart-pill any", el("span", "", "any state")), el("div", "chart-driving scroll-x", ...drivenChips(any, true, loudest)))];
  };
  const inOrder = () => statesInside(chart).flatMap((id) => [id, ...statesInside(chart, id)]);
  /** What the rows of states and arrows show as it runs. */
  let lights: (() => void)[] = [];
  const renderList = () => {
    lights = [];
    if (opened() !== undefined) return void list.replaceChildren();
    list.replaceChildren(...ways(inOrder(), true), ...anyRow());
  };
  const renderDrives = () => {
    under_.replaceChildren(...(opened() !== undefined ? [] : [...inOrder().flatMap((id) => {
      const its = drivesOf(id);
      return its.length === 0 ? [] : [el("div", "chart-any", pillOf(id), ...its)];
    }), ...anyRow()]));
  };
  const renderTools = () => {
    const id = opened();
    tools.replaceChildren(...(id !== undefined && chart.arrows[id] !== undefined ? [arrowBin(id)] : []));
  };
  const renderAll = () => {
    const empty = statesInside(chart).length === 0;
    element.classList.toggle("open", opened() !== undefined || empty);
    renderTools();
    renderList();
    renderDrives();
    renderPads();
    renderPanel();
  };

  const renderPanel = () => {
    live = [];
    const id = opened();
    if (id !== undefined) lights = [];
    const arrow = id === undefined ? undefined : chart.arrows[id];
    const state = id === undefined ? undefined : chart.states[id];
    panel.hidden = arrow === undefined && state === undefined;
    if (arrow === undefined) views.length = 0;
    panel.replaceChildren(...(arrow !== undefined ? arrowPanel(id!, arrow) : state !== undefined ? statePanel(id!, state) : []));
    // What each shows now, though the scene may be at rest and nothing drawn.
    for (const one of live) one();
  };
  /** What may be added: a state, a machine ready made, one's own; and, under ⋯, the diagram kept as one. */
  const renderPads = () => {
    const along = pads.scrollLeft;
    pads.replaceChildren();
    const empty = Object.keys(chart.states).length === 0;
    /** Nothing at all here: the ways to add are the empty view's own, and the pads only what is ready made. */
    const bare = empty && at.none !== "" && opened() === undefined;
    blank.replaceChildren();
    blank.hidden = !bare;
    if (opened() !== undefined) return;
    const mine = keptMachines();
    // Machines ready made and one's own: one chosen is put beside what is there, a diagram like any other, to be joined by arrows.
    const inputs = inputsNow();
    const put = (piece: Chart, from?: string, fresh = false) => {
      const next = joined(chart, piece, subject.on, from);
      if (!changed(next, fresh ? looking(Object.keys(next.states).filter((id) => chart.states[id] === undefined)) : undefined)) renderAll();
    };
    const fold = button("chart-more", undefined, () => {
      ready = !ready;
      renderPads();
    }, "Ready made", icon("chev"));
    fold.setAttribute("aria-expanded", String(ready));
    if (bare) blank.append(emptyView(at.none, { label: "Add a state", icon: "add", run: () => addState() }, fold));
    pads.append(
      ...(bare ? [] : [button("chart-item", undefined, () => addState(), icon("add"), "State"), fold]),
      ...(!ready ? [] : [...Object.values(RECIPES).filter((recipe) => recipeFits(recipe, inputs) && (subject.group !== undefined || !forGroup(recipe))).map((recipe) =>
        button("focus-chip small", undefined, () => put(chartOf(recipe, inputs, subject.group === undefined ? undefined : recipe.label.toLowerCase()), "", true), recipe.label)),
      // One's own, each with its bin.
      ...Object.entries(mine).map(([key, machine]) => el("span", "chart-kept", button("focus-chip small mine", undefined, () => put((machine.on === subject.on ? machine : portable(machine)).chart, machine.on), machine.label), bin(`Forget ${machine.label}`, () => {
        dropMachine(key);
        renderAll();
      }))),
      ...(empty ? [] : [item("keep", "Save these", () => {
        keepMachine({ label: calledOf(chart, Object.values(mine).map((machine) => machine.label)), on: subject.on, chart });
        renderPads();
      })])]),
    );
    pads.scrollLeft = along;
  };
  // One state, with nothing joined to it, opened to be named: what it is and what leads to it are the person's to say.
  const addState = (box?: string) => {
    const first = Object.keys(chart.states).length === 0;
    const rects_ = Object.values(rects(pointsOf(chart)));
    const id = freshId(chart);
    // Inside a state of a group's: the copies' own (docs/mockups/nested-states.html).
    if (box !== undefined) {
      const inside = statesInside(chart, box).length;
      const { x, y } = chart.states[box]!;
      if (changed(withStateSet(id, { name: freshCalled("state", Object.values(chart.states).map((state) => state.name)), in: box, x: x + inside * 150, y }), looking([id]))) open(id);
      return;
    }
    if (changed(withStateSet(id, { name: freshCalled("state", Object.values(chart.states).map((state) => state.name)), x: rects_.length === 0 ? 0 : Math.max(...rects_.map((r) => r.x + r.w / 2)) + 100, y: 0 }), looking([id]))) {
      // The first is opened to be made something of; another is a row among those there, none of them left.
      if (first) open(id);
      else requestAnimationFrame(() => reveal(pads));
    }
  };

  // As tall as the drawer has room for, over its pads.
  let scroller: Element | null = null;
  const fitted = new ResizeObserver(() => {
    const room = scroller?.clientHeight ?? 0;
    element.style.setProperty("--room", `${room}px`);
    // A low drawer has no room for the diagram: the same states as a list.
    element.classList.toggle("short", room < 260);
  });

  let built: Chart | undefined;
  let drawnAt = 0;
  let again: number | undefined;
  /** Whether the diagram is where it is going. */
  const arrived = (): boolean => {
    if (drag !== undefined) return true;
    const to = target();
    if (view === undefined || to.some((v, i) => Math.abs(v - view![i]!) > 0.25)) return false;
    return Object.entries(pointsOf(chart)).every(([id, at_]) => gliding[id] !== undefined && Math.abs(gliding[id]!.x - at_.x) + Math.abs(gliding[id]!.y - at_.y) < 0.25);
  };
  const chartNow: StateChart = {
    tools,
    views,
    rename(id, name) {
      // The drawer may be on another view of it, and the diagram as it was when last drawn.
      chart = chartsOf(definition())[subject.on] ?? chart;
      const next = withCalled(chart, id, name);
      const was = chart.states[id]?.name;
      if (next !== chart) changed(next, (now, racks) => ({ definition: mainChart(chartsOf(now))?.[0] !== subject.on || was === undefined ? now : stateCalled(now, was, next.states[id]!.name), racks }));
    },
    render(where) {
      // Gone to something else: nothing of what was open there is.
      if (where.open !== at?.open || where.scope !== at?.scope) {
        [picking, pending, turning] = [undefined, undefined, undefined];
        [ready, joining, on, sought, shelf] = [false, false, 0, "", undefined];
        [view_, thing, viewed, crossing, behind] = [undefined, undefined, undefined, false, []];
      }
      at = where;
      const now = definition();
      subject = subjectOf(now, where.scope, hooks.registry);
      const things = Object.keys(now.components ?? {}).length + Object.keys(now.arrangements ?? {}).length;
      if (things === 0) return undefined;
      const mineNow = `${subject.on}`;
      chart = chartsOf(now)[subject.on] ?? { states: {}, arrows: {} };
      if (mineNow !== whose) {
        whose = mineNow;
        copy = Math.floor(subject.copies.length / 2);
        past = [];
        view = undefined;
        dotAt.length = 0;
        for (const id of Object.keys(gliding)) delete gliding[id];
      }
      copy = Math.min(copy, Math.max(0, subject.copies.length - 1));
      dotAt.length = Math.min(dotAt.length, subject.copies.length);
      const none = statesInside(chart).length === 0;
      board.toggleAttribute("hidden", none);
      if (built !== chart) {
        built = chart;
        for (const id of Object.keys(gliding)) if (chart.states[id] === undefined) delete gliding[id];
        build();
      }
      renderAll();
      // Drawn once it is on the page, whether or not the scene is running.
      if (again === undefined) again = requestAnimationFrame(() => {
        again = undefined;
        chartNow.draw();
      });
      return element;
    },
    draw() {
      if (!element.isConnected || element.offsetParent === null) return;
      const sheet = element.closest(".sheet-scroll");
      if (sheet !== scroller) {
        fitted.disconnect();
        scroller = sheet;
        if (sheet !== null) fitted.observe(sheet);
      }
      if (statesInside(chart).length === 0) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - drawnAt) / 1000);
      drawnAt = now;
      strikes();
      const had = past.length;
      const last = past.at(-1);
      sample();
      if (past.at(-1) !== last || past.length !== had) {
        const values = past.at(-1)!.values as Map<string, number>;
        for (const [ref, is] of struck) if (values.has(ref)) values.set(ref, is);
        struck = new Map();
      }
      place(dt);
      ringing = false;
      for (const light of lights) light();
      paintLane();
      for (const one of live) one();
      // The page rests once its scene has settled: what is still gliding here goes on by itself.
      if ((ringing || !arrived()) && again === undefined) again = requestAnimationFrame(() => {
        again = undefined;
        chartNow.draw();
      });
    },
  };
  return chartNow;
}
/** `hue`, the short way round from `own`. */
const nearHue = (hue: number, own: number): number => own + ((((hue - own) % 360) + 540) % 360) - 180;
/** What a state does to a property it is given: seen at once, by a share of what it is. */
function startingMoves(knob: Knob): readonly BehaviourMove[] {
  if (knob.channels === undefined) return movesOn("follows", knob);
  const [l, c, h] = knob.rests as [number, number, number];
  const to = [l, Math.max(c, 0.15), nearHue(h + 150, h)];
  return knob.channels.map((channel, k) => ({ to: channel, blend: "mix" as const, toward: +to[k]!.toFixed(3) }));
}
