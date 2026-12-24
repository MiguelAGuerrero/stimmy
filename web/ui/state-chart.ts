// A thing's states, as one diagram to draw on (docs/mockups/group-states.html,
// src/scene/chart.ts), in the States view.
//
//   at rest       the diagram alone: a pill a state, filled as far as it is
//                 on; one that holds others a box round them, with a dot for
//                 each of a group's copies in the one it is in; each arrow
//                 saying what takes it. Under it a pad for each copy, to play it
//   ＋ dragged     to a state: an arrow. To nowhere: a new state and an arrow
//   dragged       a state moves; into another, it is inside it; out, it is not
//   an arrow      its last ten seconds: what it reads against its line, the
//                 state the thing was in under it, and when the arrow was
//                 taken. The line is dragged, the strip looks back
//   a state       what it moves, and the values it fills and drains
//
// What is read is picked in two steps, whose and which: a selector, then one
// of the values of what it finds. Nothing here asks for an event.
//
// It is kept between renders: the panel is drawn afresh, the diagram glides.

import { CHART_OVER, chartAt, chartRef, controlsOf, copyCentres, copyScope, foundFrom, inputOf, isArrangement, machineRef, MANY, memoryOf, OFF, ownOf, ownRefs, pathName, refOf, shareRef, statesInside, type BehaviourMove, type BehaviourUse, type Chart, type ChartArrow, type ChartState, type Condition, type EntityDefinition, type Fold, type Reader, type Reading, type Registry, type Scope, type Selector } from "../../src/scene/index.ts";
import { dropMachine, keepMachine, keptMachines } from "../kept-machines.ts";
import { amountOf, boundsOf, calledOf, chartOf, joined, portable, freshCalled, freshId, laid, movedByState, movedInto, moveBy, pointsOf, readingFrom, recipeFits, RECIPES, rectOf, runOf, selectorsFor, sourceOf, withMoved, withoutArrow, withoutChartState, wordsAt, type Points, type Rect } from "./chart-edits.ts";
import { partLabel } from "./compose.ts";
import { el } from "./dom.ts";
import type { Knob } from "./entity-graph.ts";
import { icon, type IconName } from "./icons.ts";
import { baseOf, movesOn } from "./links.ts";
import { numberControl, type Scale } from "./number.ts";

/** A state or an arrow gone into, as the States view's level: "chart:s3". */
export const CHART = "chart:";
const chartKey = (id: string): string => `${CHART}${id}`;
const idOf = (key: string | undefined): string | undefined => (key?.startsWith(CHART) === true ? key.slice(CHART.length) : undefined);

/** Whose states these are: a component, a group (its copies having their own), or the whole entity. */
export interface Subject {
  readonly on: string;
  readonly group?: string;
  readonly copies: readonly Scope[];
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
  const root = group === undefined ? undefined : definition.arrangements?.[group];
  if (group === undefined || root === undefined || !isArrangement(root) || !Object.hasOwn(components, pathName(group))) return { on: at, copies: [] };
  return { on: pathName(group), group, copies: copyCentres(root, registry).map((one, i, all) => copyScope(one, i, all.length)) };
}
/** What a state or an arrow is called on the trail. */
export function chartWord(definition: EntityDefinition, scope: string | undefined, key: string, registry: Registry): string | undefined {
  const chart = definition.charts?.[subjectOf(definition, scope, registry).on];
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
  /** The inputs of a tap and a hold, and what they are called. */
  readonly tap: () => { readonly input: string; readonly label: string } | undefined;
  readonly hold: () => { readonly input: string; readonly label: string } | undefined;
  /** What a node, a property or an input of the entity is now. */
  readonly now: (name: string) => number | undefined;
  /** The phase a machine is in. */
  readonly phase: (node: string) => string | undefined;
  /** The scene's clock, in seconds. */
  readonly time: () => number;
  readonly change: (definition: EntityDefinition, racks: readonly string[]) => string | undefined;
  /** Play it, a tap or a hold, on one of a group's copies. */
  readonly press: (down: boolean, path?: string, copy?: Scope) => void;
}
export interface ChartAt {
  readonly open?: string;
  readonly scope?: string;
  readonly pick: (key: string | undefined) => void;
  /** Go to a motion. */
  readonly motion: (rack: string) => void;
}
export interface StateChart {
  /** The view, drawn for where it is; undefined where nothing can have states. */
  render(at: ChartAt): HTMLElement | undefined;
  draw(): void;
}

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
/** The most copies drawn as dots; more are only counted. */
const DOTS = 24;
/** The most whose past is kept: past it, only the chosen one's. */
const PASTS = 40;
interface Sample {
  readonly values: ReadonlyMap<string, number>;
  readonly phases: ReadonlyMap<string, string>;
}

/** Whose value, as the picker shows it. */
const WHO: Readonly<Record<Selector, string>> = { group: "group", previous: "previous", next: "next", nearest: "nearest", others: "others", copies: "copies" };

export function createStateChart(hooks: ChartHooks): StateChart {
  const board = svg("svg", { class: "chart-board", role: "group", "aria-label": "States" });
  const pads = el("div", "chart-pads");
  const panel = el("div", "chart-panel");
  const element = el("div", "chart", board, pads, panel);
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  let at: ChartAt;
  let subject: Subject = { on: "", copies: [] };
  let chart: Chart = { states: {}, arrows: {} };
  let whose = "";
  let copy = 0;
  /** The condition, or the motion, of what is open that is being set. */
  let on = 0;
  /** What the picker is open for. */
  let picking: "add" | "from" | undefined;
  /** Whether the machines to add are shown in place of the pads. */
  let choosing = false;
  let finds: Selector | undefined;

  // ------------------------------------------------------------ reading what is there

  const definition = () => hooks.definition();
  const dotted = () => subject.group !== undefined && subject.copies.length <= DOTS;
  const colourOf = (id: string) => COLOURS[Object.keys(chart.states).indexOf(id) % COLOURS.length]!;
  const own = () => (subject.group === undefined ? [] : ownRefs(subject.on, chart));
  const readerOf = (box: string | undefined, i: number | undefined): Reader => {
    const refs = new Set(own());
    const properties = definition().reached?.properties ?? {};
    return { on: subject.on, ...(box === undefined ? {} : { box }), ...(subject.group === undefined ? {} : { arrangement: subject.group }), ...(i === undefined || subject.group === undefined ? {} : { copy: i }), isOwn: (name) => refs.has(name), hasOwn: (name) => Object.hasOwn(properties, name) };
  };
  /** What a reading comes to, given what each name is: for the copy `i`, or the whole. */
  const worked = ({ of, read, fold = "most" }: Reading, box: string | undefined, i: number | undefined, value: (name: string) => number | undefined): number | undefined => {
    if (of === undefined || of === "group" || subject.group === undefined) {
      const ref = refOf(read, of === "group" ? readerOf(undefined, undefined) : readerOf(box, i));
      return ref === undefined ? undefined : value(ref);
    }
    const found = foundFrom(of, i ?? 0, subject.copies).flatMap((j) => {
      const ref = refOf(read, readerOf(box, j));
      const is = ref === undefined ? undefined : value(ref);
      return is === undefined ? [] : [is];
    });
    if (found.length === 0) return undefined;
    return fold === "least" ? Math.min(...found) : fold === "average" ? found.reduce((a, b) => a + b) / found.length : Math.max(...found);
  };
  /** The copy, or the whole, that the states inside `box` are of. */
  const mine = (box: string | undefined) => (box === undefined || subject.group === undefined ? undefined : copy);
  const machine = (box: string | undefined, i: number | undefined) => (i === undefined || subject.group === undefined ? machineRef(subject.on, box) : ownOf(subject.group, i, machineRef(subject.on, box)));

  const knobs = () => hooks.knobs();
  const knobOf = (property: string) => knobs().find((one) => one.property === property);
  const isState = (read: string) => {
    const found = chartAt(definition().charts, read);
    return found !== undefined && Object.hasOwn(found.chart.states, found.id);
  };
  /** What is read, in words. */
  const called = (read: string): string => {
    if (read === "time") return "time";
    const memory = memoryOf(read);
    if (memory !== undefined) return hooks.registry.expressions?.[memory.expression]?.label ?? memory.expression;
    const input = inputOf(read);
    if (input !== undefined) return [hooks.tap(), hooks.hold()].find((one) => one?.input === input)?.label ?? input;
    const found = chartAt({ ...definition().charts, [subject.on]: chart }, read);
    if (found !== undefined) return found.chart.states[found.id]?.name ?? found.chart.values?.[found.id]?.name ?? "";
    return knobOf(read)?.label ?? read;
  };
  /** The part whose property it is, where it is not the thing itself. */
  const partOf = (read: string): string | undefined => {
    const knob = knobOf(read);
    if (knob === undefined || knob.component === subject.on) return undefined;
    const held = new Set(knobs().map((one) => one.component));
    const its = subject.group === undefined ? [] : partsOf(false).filter((component) => held.has(component));
    return its.length === 1 && its[0] === knob.component ? undefined : partLabel(definition(), knob.component).split(" › ").at(-1);
  };
  /** Where a reading may be, for its lane and its line. */
  const spanOf = (read: string): { readonly min: number; readonly max: number } => {
    if (read === "time") return { min: 0, max: 10 };
    const knob = knobOf(read);
    if (knob === undefined) return { min: 0, max: 1 };
    const base = baseOf(knob);
    const [min, max] = [knob.min ?? knob.rest - 2 * base, knob.max ?? knob.rest + 2 * base];
    return max - min > 6 * base && base > 0 ? { min: Math.max(min, knob.rest - 3 * base), max: Math.min(max, knob.rest + 3 * base) } : { min, max };
  };
  const shown = (read: string, value: number | undefined): string => {
    if (value === undefined) return "none";
    if (read === "time") return `${+value.toFixed(1)} s`;
    const knob = knobOf(read);
    if (knob === undefined || knob.type === "amount") return `${Math.round(value * 100)}%`;
    return `${+value.toFixed(Math.abs(value) < 10 ? 2 : 0)}${knob.type === "angle" ? "°" : ""}`.replace("-", "−");
  };
  const whoSays = (of: Selector | undefined) => (of === undefined ? "" : `${WHO[of]} `);
  const says = (one: Condition): string => {
    const part = partOf(one.read);
    const what = `${whoSays(one.of)}${part === undefined ? "" : `${part} `}${called(one.read)}`;
    if (one.rises === true && one.at <= 0.1) return what;
    return isState(one.read) && one.fold !== "average" ? `${one.test === "<" ? "not " : ""}${what}` : `${what} ${one.test} ${shown(one.read, one.at)}`;
  };
  const saysAll = (arrow: ChartArrow): string => (arrow.when.length === 0 ? "never" : `${says(arrow.when[0]!)}${arrow.when.length > 1 ? ` +${arrow.when.length - 1}` : ""}`);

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
  const withArrowSet = (id: string, arrow: ChartArrow): Chart => ({ ...chart, arrows: { ...chart.arrows, [id]: arrow } });
  const withStateSet = (id: string, state: ChartState): Chart => ({ ...chart, states: { ...chart.states, [id]: state } });
  const open = (id: string | undefined) => {
    on = 0;
    picking = undefined;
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
        open(opened() === id ? undefined : id);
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
    mark();
  };
  /** What is open stands out, and what it has nothing to do with is dimmed. */
  const mark = () => {
    const id = opened();
    const arrow = id === undefined ? undefined : chart.arrows[id];
    const state = id === undefined ? undefined : chart.states[id];
    element.classList.toggle("open", id !== undefined);
    for (const [one, { node }] of Object.entries(drawn)) {
      const near = id === undefined || one === id || (arrow !== undefined && (one === arrow.from || one === arrow.to || one === chart.states[arrow.from]!.in)) || (state !== undefined && (one === state.in || chart.states[one]?.in === id));
      node.classList.toggle("chosen", one === id);
      node.classList.toggle("far", !near);
    }
  };
  const rects = (points: Readonly<Points>): Record<string, Rect> => Object.fromEntries(Object.keys(chart.states).map((id) => [id, rectOf(chart, points, id, dotted(), drag?.kind === "move" && drag.box !== undefined ? drag.box : {})]));
  const runs = (all: Readonly<Record<string, Rect>>) => Object.entries(chart.arrows).map(([id, arrow]) => ({ id, arrow, text: saysAll(arrow), run: runOf(all[arrow.from]!, all[arrow.to]!, Object.values(chart.arrows).some((other) => other.from === arrow.to && other.to === arrow.from)) }));
  /** What the board shows: all of it, or what is open. */
  const target = (): readonly [number, number, number, number] => {
    const all = rects(pointsOf(chart));
    const id = opened();
    const [w, h] = [board.clientWidth || 360, board.clientHeight || 240];
    const lines = runs(all);
    const around = (x: number, y: number, wide: number): readonly [number, number, number, number] => [x - wide / 2, y - (wide * h) / w / 2, wide, (wide * h) / w];
    const line = lines.find((one) => one.id === id);
    if (line !== undefined) {
      const { x1, y1, x2, y2 } = line.run;
      return around((x1 + x2) / 2, (y1 + y2) / 2, Math.max(340, Math.abs(x2 - x1) + 230, ((Math.abs(y2 - y1) + 84) * w) / h));
    }
    if (id !== undefined && all[id] !== undefined) return around(all[id]!.x, all[id]!.y, Math.max(300, all[id]!.w + 20, ((all[id]!.h + 20) * w) / h));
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
  /** How far on each state is, and which each copy is in. */
  const lit = (all: Readonly<Record<string, Rect>>, dt: number) => {
    for (const id of Object.keys(chart.states)) {
      const inside = chart.states[id]!.in !== undefined;
      const each = inside && subject.group !== undefined;
      const share = each ? subject.copies.reduce((sum, _, i) => sum + (hooks.now(ownOf(subject.group!, i, shareRef(subject.on, id))) ?? 0), 0) / Math.max(1, subject.copies.length) : hooks.now(shareRef(subject.on, id)) ?? 0;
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
      dot.style.cssText = `opacity:1;fill:${i === copy && opened() !== undefined ? "#fff" : colourOf(phase)}`;
    });
    [...pads.querySelectorAll<HTMLElement>("[data-copy]")].forEach((pad) => {
      const phase = subject.group === undefined ? hooks.phase(machine(undefined, undefined)) : copyIn(Number(pad.dataset.copy));
      pad.style.setProperty("--c", phase === undefined || chart.states[phase] === undefined ? "var(--line2)" : colourOf(phase));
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
    const port = opened() === undefined ? target_.closest<SVGElement>("[data-port]") : null;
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
      if (opened() === undefined && state !== undefined) {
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
    if (kind === "press") return open(id === opened() ? undefined : id);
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
      if (changed({ ...next, arrows: { ...next.arrows, [made]: { from: id!, to, when: [] } } }, undefined, to)) open(made);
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
    if (subject.group === undefined) return subject.on === "" ? Object.keys(now.components ?? {}) : [subject.on, ...Object.keys(now.components ?? {}).filter((name) => name !== subject.on)];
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
  const bin = (label: string, run: () => void) => button("chart-bin", label, run, icon("trash"));
  /** A picture of whose value it is: this one white, those found lit. */
  const face = (of: Selector | undefined, inside: boolean) => {
    if (of === "group" || (of === undefined && !inside)) return svg("svg", { viewBox: "0 0 58 12", class: "chart-who" }, svg("rect", { x: 3, y: 1.5, width: 52, height: 9, rx: 4.5, class: "all" }));
    const row = Array.from({ length: 7 }, (_, x) => ({ x, y: 0 }));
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
    const inputs: Offer[] = [
      ...(tap === undefined ? [] : [{ read: tap.input, icon: "moment", rises: true } as const, { read: `tapRecent(${tap.input})`, icon: "after" } as const, { read: `tapCount(${tap.input})`, icon: "event" } as const]),
      ...(hold === undefined ? [] : [{ read: hold.input, icon: "span" } as const, { read: `holdLength(${hold.input})`, icon: "swell" } as const]),
    ];
    const states = Object.keys(chart.states).filter((id) => (subject.group === undefined ? true : (chart.states[id]!.in !== undefined) === copies));
    const values = Object.keys(chart.values ?? {}).filter((id) => subject.group === undefined || (chart.values![id]!.each === true) === copies);
    const parts = partsOf(subject.group !== undefined && !copies);
    const properties = parts.flatMap((component) => knobs().filter((knob) => knob.component === component && knob.channels === undefined));
    return [
      ["inputs", inputs],
      ["states", [...(of === undefined ? [{ read: "time", icon: "ago" } as const] : []), ...states.map((id): Offer => ({ read: chartRef(subject.on, id), icon: "state" }))]],
      ["values", values.map((id): Offer => ({ read: chartRef(subject.on, id), icon: "level" }))],
      ["properties", properties.map((knob): Offer => ({ read: knob.property, icon: knob.type === "length" ? "size" : knob.type === "angle" ? "turn" : "faders" }))],
    ];
  };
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
    for (const [title, all] of offers(finds, inside)) {
      const mineToo = title === "values" && finds === undefined && fresh !== undefined;
      if (all.length === 0 && !mineToo) continue;
      const grid = el("div", "chart-tiles", ...all.map((offer) => {
        const reading: Reading = { ...(finds === undefined ? {} : { of: finds }), read: offer.read, ...(finds === "copies" ? { fold: "average" as const } : {}) };
        const meter = el("i", "");
        const part = partOf(offer.read);
        const { min, max } = spanOf(offer.read);
        live.push(() => {
          const is = worked(reading, box, mine(box), hooks.now);
          meter.style.transform = `scaleX(${is === undefined ? 0 : clamp((is - min) / (max - min), 0, 1).toFixed(3)})`;
        });
        const tile = button("", undefined, () => done(reading, offer.rises), icon(offer.icon), el("span", "", `${part === undefined ? "" : `${part} `}${called(offer.read)}`), meter);
        tile.setAttribute("aria-pressed", String(now?.read === offer.read && now.of === finds));
        return tile;
      }));
      if (mineToo) grid.append(button("fresh", undefined, fresh, icon("add"), el("span", "", "New value")));
      it.append(el("h5", "", title), grid);
    }
    return it;
  };
  const chartBox = (): string | undefined => {
    const id = opened();
    const arrow = id === undefined ? undefined : chart.arrows[id];
    return chart.states[arrow?.from ?? id ?? ""]?.in;
  };
  /** A reading as it stands: whose, which, and what it is now; pressed, picked again. */
  const reads = (reading: Reading, box: string | undefined) => {
    const now = el("output", "");
    live.push(() => {
      const was = back?.samples[back.at];
      now.textContent = shown(reading.read, was === undefined ? worked(reading, box, mine(box), hooks.now) : worked(reading, box, mine(box), (name) => was.values.get(name)));
    });
    const part = partOf(reading.read);
    const it = button("chart-reads", undefined, () => {
      finds = reading.of;
      picking = picking === "from" ? undefined : "from";
      renderPanel();
    }, ...(reading.of === undefined ? [] : [el("em", "", WHO[reading.of]), " › "]), el("span", "", `${part === undefined ? "" : `${part} `}${called(reading.read)}`), now);
    it.setAttribute("aria-expanded", String(picking === "from"));
    return it;
  };
  const folds = (reading: Reading, pick: (fold: Fold) => void) => (reading.of === undefined || !MANY.has(reading.of) ? [] : [oneOf<Fold>("Of several", [["most", "most"], ["average", "average"], ["least", "least"]], reading.fold ?? "most", pick)]);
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

  const arrowPanel = (id: string, arrow: ChartArrow): Node[] => {
    const box = chart.states[arrow.from]!.in;
    const inside = box !== undefined;
    on = clamp(on, 0, Math.max(0, arrow.when.length - 1));
    if (arrow.when.length === 0) picking = "add";
    const put = (when: readonly Condition[], next = chart) => changed({ ...next, arrows: { ...next.arrows, [id]: { ...arrow, when } } });
    const chips = el("div", "chart-chips scroll-x", ...arrow.when.map((one, k) => {
      const it = chip("", picking !== "add" && k === on, () => {
        on = k;
        picking = undefined;
        renderPanel();
      });
      const dot = el("i", "");
      it.append(dot, says(one));
      live.push(() => {
        const was = back?.samples[back.at];
        const is = was === undefined ? worked(one, box, mine(box), hooks.now) : worked(one, box, mine(box), (name) => was.values.get(name));
        const phase = was === undefined ? hooks.phase(machine(box, mine(box))) : was.phases.get(machine(box, mine(box)));
        dot.classList.toggle("yes", phase === arrow.from && is !== undefined && (one.test === ">" ? is > one.at : is < one.at));
      });
      return it;
    }), chipAdd("Read something more"));
    if (arrow.when.length > 1) chips.append(oneOf("How many must be so", [["any", "any"], ["all", "all"]], arrow.all === true ? "all" : "any", (how) => {
      const { all: _all, ...rest } = arrow;
      changed(withArrowSet(id, how === "all" ? { ...rest, all: true } : rest));
    }));
    chips.append(el("span", "gap"), bin("Remove this arrow", () => {
      if (changed(withoutArrow(chart, id))) open(undefined);
    }));
    if (picking !== undefined) {
      const now = picking === "from" ? arrow.when[on] : undefined;
      const place = (one: Condition, next = chart) => {
        const when = picking === "from" ? arrow.when.map((was, k) => (k === on ? one : was)) : [...arrow.when, one];
        if (picking !== "from") on = when.length - 1;
        picking = undefined;
        put(when, next);
      };
      return [chips, picker(inside, now, (reading, rises) => {
        const { min, max } = spanOf(reading.read);
        const knob = knobOf(reading.read);
        const start = inputOf(reading.read) === reading.read ? 0.1 : reading.read === "time" ? 1 : knob === undefined ? 0.5 : roundTo(reading.read, knob.rest + (max - Math.max(min, knob.rest)) / 4);
        place({ ...reading, test: ">", at: start, ...(rises === undefined ? {} : { rises }) });
      }, () => {
        const made = withValue(inside);
        // It moves at once: filled by the state the arrow leaves, drained by the one it goes to.
        place({ read: chartRef(subject.on, made.id), test: ">", at: 0.5 }, doing(doing(made.chart, arrow.from, made.id, 0.4), arrow.to, made.id, -0.3));
      })];
    }
    const one = arrow.when[on]!;
    lane.setAttribute("aria-label", `${called(one.read)}: its line`);
    lane.setAttribute("aria-valuetext", shown(one.read, one.at));
    const value = valueOf(one.read);
    const swap = (next: Condition) => put(arrow.when.map((was, k) => (k === on ? next : was)));
    return [chips, lane,
      el("div", "chart-row", reads(one, box), oneOf("Which side", [[">", "over"], ["<", "under"]], one.test, (test) => {
        const { rises: _rises, ...rest } = one;
        swap(test === ">" && inputOf(one.read) === one.read && one.read === hooks.tap()?.input ? { ...rest, test, rises: true } : { ...rest, test });
      }), bin(`Stop reading ${called(one.read)}`, () => put(arrow.when.filter((_, k) => k !== on)))),
      ...folds(one, (fold) => swap({ ...one, fold })),
      ...(one.of === undefined && !one.ago ? [] : [amount("ago", one.ago ?? 0, { min: 0, max: 2 }, "s", (ago) => {
        const { ago: _ago, ...rest } = one;
        swap(ago < 0.01 ? rest : { ...rest, ago: +ago.toFixed(2) });
      })]),
      ...(value === undefined ? [] : [named(value.id)]),
      amount("takes", arrow.over ?? CHART_OVER, { min: 0, max: 5 }, "s", (over) => changed(withArrowSet(id, { ...arrow, over: +over.toFixed(2) }))),
    ];
  };
  const chipAdd = (label: string) => {
    const it = button("chart-chip add", label, () => {
      picking = picking === "add" ? undefined : "add";
      finds = undefined;
      renderPanel();
    }, icon("add"));
    it.setAttribute("aria-pressed", String(picking === "add"));
    return it;
  };

  /** What a state's motion does on one property: a row, and what it is by. */
  const moveRow = (rack: string, use: BehaviourUse, inside: boolean): HTMLElement[] => {
    const put = (moves: readonly BehaviourMove[]) => {
      const now = definition();
      hooks.change({ ...now, racks: { ...now.racks, [rack]: { ...use, moves } } }, hooks.racks());
    };
    const away = bin(`Stop moving ${rack}`, () => {
      const { [rack]: _, ...racks } = definition().racks ?? {};
      hooks.change({ ...definition(), racks }, hooks.racks().filter((one) => one !== rack));
    });
    const [move] = use.moves;
    const knob = move === undefined ? undefined : knobs().find((one) => (one.channels ?? [one.property]).includes(move.to));
    const more = button("chart-bin", `Open ${rack}`, () => at.motion(rack), icon("chev"));
    if (move === undefined || knob === undefined) return [el("div", "chart-row", el("span", "what", rack), more, away)];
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
    const scale = knob.type === "angle" ? { min: -360, max: 360 } : { min: -2 * range, max: 2 * range };
    const byAt = (much: number, source: string | undefined) => put([moveBy(move, much, source === undefined ? undefined : { from: source, rest: restOf(source), range: rangeOf(source) })]);
    const rows: HTMLElement[] = [amount(label, +is.toPrecision(3), scale, knob.type === "angle" ? "°" : "", (much) => byAt(+much.toPrecision(3), from), button("chart-bin times", from === undefined ? `${label}: by a value` : `${label}: by itself`, () => {
      if (from !== undefined) return byAt(is, undefined);
      finds = undefined;
      turning = turning === rack ? undefined : rack;
      picking = undefined;
      renderPanel();
    }, "×"), away)];
    if (from !== undefined) {
      const reading = readingFrom(from);
      const it = reads(reading, chartBox());
      rows[0]!.querySelector(".times")!.setAttribute("aria-pressed", "true");
      const again = button("chart-reads", undefined, () => {
        finds = reading.of;
        turning = turning === rack ? undefined : rack;
        renderPanel();
      }, ...it.childNodes);
      rows.push(el("div", "chart-row by", "×", again), ...folds(reading, (fold) => byAt(is, sourceOf({ ...reading, fold }, inside || reading.of !== undefined ? subject.group : undefined))));
    }
    if (turning === rack) rows.push(picker(inside, from === undefined ? undefined : readingFrom(from), (reading) => {
      turning = undefined;
      byAt(is, sourceOf(reading, inside || reading.of !== undefined ? subject.group : undefined));
    }));
    return rows;
  };
  let turning: string | undefined;

  const statePanel = (id: string, state: ChartState): Node[] => {
    const inside = state.in !== undefined;
    const head = el("div", "chart-row", naming("State's name", state.name, (name) => changed(withStateSet(id, { ...state, name }))), chipAdd("Something it does"));
    if (Object.keys(chart.states).length > 1) head.append(bin(`Remove ${state.name}`, () => {
      const gone = [id, ...statesInside(chart, id)];
      const done = changed(withoutChartState(chart, id), (now, racks) => {
        const played = new Set(gone.flatMap((one) => movedByState(now, subject.on, one).map(([rack]) => rack)));
        return { definition: { ...now, racks: Object.fromEntries(Object.entries(now.racks ?? {}).filter(([rack]) => !played.has(rack))) }, racks: racks.filter((rack) => !played.has(rack)) };
      });
      if (done) open(undefined);
    }));
    const moved = movedByState(definition(), subject.on, id);
    if (picking === "add") {
      const taken = new Set(moved.flatMap(([, use]) => use.moves.map((move) => move.to)));
      const parts = inside && subject.group !== undefined ? partsOf(false) : [...partsOf(true), ...(subject.group === undefined ? [] : partsOf(false))];
      const free = parts.flatMap((component) => knobs().filter((knob) => knob.component === component && !taken.has(knob.property)));
      const values = Object.keys(chart.values ?? {}).filter((value) => state.does?.[value] === undefined && (inside || subject.group === undefined || chart.values![value]!.each !== true));
      const tile = (name: IconName, label: string, run: () => void, className = "") => button(className, undefined, run, icon(name), el("span", "", label));
      return [head, el("div", "chart-picker",
        el("div", "chart-tiles", ...free.map((knob) => {
          const part = partOf(knob.property);
          return tile(knob.type === "colour" ? "colour" : knob.type === "length" ? "size" : knob.type === "angle" ? "turn" : "faders", `${part === undefined ? "" : `${part} `}${knob.label}`, () => {
            picking = undefined;
            const made = withMoved(definition(), hooks.racks(), subject.on, id, knob, startingMoves(knob));
            hooks.change(made.definition, made.racks);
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
    // What leads from it and to it: each opens its arrow.
    const way = (arrow: string, { from, to }: ChartArrow) => {
      const out = from === id;
      const it = button("chart-way", undefined, () => open(arrow), icon(out ? "chev" : "back"), el("span", "what", chart.states[out ? to : from]!.name), el("span", "unit", saysAll(chart.arrows[arrow]!)));
      it.setAttribute("aria-label", `${out ? "To" : "From"} ${chart.states[out ? to : from]!.name}: ${saysAll(chart.arrows[arrow]!)}`);
      return it;
    };
    const ways = Object.entries(chart.arrows).filter(([, arrow]) => arrow.from === id || arrow.to === id).sort(([, a], [, b]) => +(b.from === id) - +(a.from === id));
    return [head,
      ...ways.map(([arrow, one]) => way(arrow, one)),
      ...moved.flatMap(([rack, use]) => moveRow(rack, use, inside)),
      ...Object.entries(state.does ?? {}).filter(([value]) => chart.values?.[value] !== undefined).map(([value, rate]) => {
        const row = amount(chart.values![value]!.name, Math.round(rate * 100), { min: -100, max: 100 }, "%/s", (next) => changed(doing(chart, id, value, Math.round(next) / 100)), bin(`Leave ${chart.values![value]!.name} be`, () => {
          const { [value]: _, ...does } = state.does!;
          changed(withStateSet(id, { ...state, does }));
        }));
        return row;
      }),
    ];
  };

  const renderPanel = () => {
    live = [];
    const id = opened();
    const arrow = id === undefined ? undefined : chart.arrows[id];
    const state = id === undefined ? undefined : chart.states[id];
    panel.hidden = arrow === undefined && state === undefined;
    panel.replaceChildren(...(arrow !== undefined ? arrowPanel(id!, arrow) : state !== undefined ? statePanel(id!, state) : []));
  };
  const renderPads = () => {
    const several = subject.group === undefined ? [undefined] : subject.copies.map((_, i) => i);
    pads.replaceChildren(el("div", "chart-play scroll-x", ...several.map((i) => {
      const pad = el("button", "chart-pad", i === undefined ? icon("moment") : String(i + 1));
      pad.type = "button";
      pad.dataset.copy = String(i ?? 0);
      pad.setAttribute("aria-label", i === undefined ? "Play it" : `Play copy ${i + 1}`);
      if (i === copy && i !== undefined) pad.setAttribute("aria-current", "true");
      let down = false;
      const press = (is: boolean) => {
        if (is === down) return;
        down = is;
        if (is && i !== undefined) {
          copy = i;
          for (const other of pads.querySelectorAll("[data-copy]")) other.toggleAttribute("aria-current", other === pad);
        }
        hooks.press(is, subject.group === undefined ? undefined : subject.on, i === undefined ? undefined : subject.copies[i]);
      };
      pad.addEventListener("pointerdown", () => press(true));
      for (const end of ["pointerup", "pointercancel", "lostpointercapture", "pointerleave"]) pad.addEventListener(end, () => press(false));
      pad.addEventListener("keydown", (event) => (event.key === " " || event.key === "Enter") && press(true));
      pad.addEventListener("keyup", () => press(false));
      pad.addEventListener("contextmenu", (event) => event.preventDefault());
      return pad;
    })));
    if (opened() !== undefined) return;
    const empty = Object.keys(chart.states).length === 0;
    if (!empty && !choosing) {
      pads.append(button("focus-chip small", undefined, addState, "＋ State"), button("focus-chip small", undefined, () => {
        choosing = true;
        renderPads();
      }, "＋ Machine"));
      return;
    }
    // Machines ready made and one's own: one chosen is put beside what is there, a diagram like any other, to be joined by arrows.
    const inputs = { tap: hooks.tap()?.input, hold: hooks.hold()?.input };
    const put = (piece: Chart, from?: string) => {
      choosing = false;
      if (!changed(joined(chart, piece, subject.on, from))) renderPads();
    };
    const mine = keptMachines();
    const chips = el("div", "chart-recipes scroll-x",
      ...Object.values(RECIPES).filter((recipe) => recipeFits(recipe, inputs)).map((recipe) =>
        button("focus-chip small", undefined, () => put(chartOf(recipe, inputs, subject.group === undefined ? undefined : recipe.label.toLowerCase())), recipe.label)),
      ...Object.entries(mine).flatMap(([key, machine]) => [
        button("focus-chip small mine", undefined, () => put((machine.on === subject.on ? machine : portable(machine)).chart, machine.on), machine.label),
        bin(`Forget ${machine.label}`, () => {
          dropMachine(key);
          renderPads();
        }),
      ]));
    pads.replaceChildren(
      empty ? button("focus-chip small", undefined, addState, "＋ State") : button("chart-bin", "Close", () => {
        choosing = false;
        renderPads();
      }, icon("x")),
      chips,
      ...(empty ? [] : [button("focus-chip small mine", undefined, () => {
        keepMachine({ label: calledOf(chart, Object.values(mine).map((machine) => machine.label)), on: subject.on, chart });
        renderPads();
      }, "Save")]),
    );
  };
  // One state, with nothing joined to it, opened to be named: what it is and what leads to it are the person's to say.
  const addState = () => {
    const rects_ = Object.values(rects(pointsOf(chart)));
    const id = freshId(chart);
    if (changed(withStateSet(id, { name: freshCalled("state", Object.values(chart.states).map((state) => state.name)), x: rects_.length === 0 ? 0 : Math.max(...rects_.map((r) => r.x + r.w / 2)) + 100, y: 0 }))) open(id);
  };

  // As tall as the drawer has room for, over its pads.
  let scroller: Element | null = null;
  const fitted = new ResizeObserver(() => {
    const room = scroller?.clientHeight ?? 0;
    element.style.setProperty("--room", `${room}px`);
    // A low drawer has no room for both: what is open is there alone, the trail saying which.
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
    render(where) {
      at = where;
      const now = definition();
      subject = subjectOf(now, where.scope, hooks.registry);
      const things = Object.keys(now.components ?? {}).length + Object.keys(now.arrangements ?? {}).length;
      if (things === 0) return undefined;
      const mineNow = `${subject.on}`;
      chart = now.charts?.[subject.on] ?? { states: {}, arrows: {} };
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
      pads.classList.toggle("none", none);
      if (built !== chart) {
        built = chart;
        for (const id of Object.keys(gliding)) if (chart.states[id] === undefined) delete gliding[id];
        build();
      } else mark();
      renderPads();
      renderPanel();
      // Drawn once it is on the page, whether or not the scene is running.
      if (again === undefined) again = requestAnimationFrame(() => {
        again = undefined;
        chartNow.draw();
      });
      return element;
    },
    draw() {
      if (!element.isConnected || element.offsetParent === null || statesInside(chart).length === 0) return;
      const sheet = element.closest(".sheet-scroll");
      if (sheet !== scroller) {
        fitted.disconnect();
        scroller = sheet;
        if (sheet !== null) fitted.observe(sheet);
      }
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
      paintLane();
      for (const one of live) one();
      // The page rests once its scene has settled: what is still gliding here goes on by itself.
      if (!arrived() && again === undefined) again = requestAnimationFrame(() => {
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
