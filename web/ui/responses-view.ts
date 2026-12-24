// The top of an entity's Graph: the events it responds to, and under each the
// expressions it feeds, what each moves, and what each plays in turn:
//
//   tap
//     pulse + amount › size, brightness        ╱╲__╱╲__
//   hold
//     squeeze › size, shake                    __╱‾‾╲__
//       shake › x
//
// Tapping a line opens it to one big phase diagram (docs/mockups/expression-phase.html):
// time across, what comes in (a band for a hold, a stroke per tap, as tall as
// its value) and what the expression answers. Nothing else is drawn.
//
//   live      while the inputs it reads move, it draws the last few seconds
//             of what is actually happening
//   example   otherwise, the entity's own expressions run alone on an example (two
//             beats, the second half as hard; a hold, then lighter, then let
//             go): the engine is pure, so it is the same calculation
//
// The expression's times and curves are handles on it, where its knobs say
// they act (`starts`, `bends`): drag a time's end to lengthen it, a curve's
// point up or down to step through the curves. The answer redraws as you drag,
// the expression's own dashed behind; letting go writes the knob on this
// entity's use of the expression ("changed here"), and ↺ takes it back.

import { CURVES } from "../../src/core/index.ts";
import type { EntityDefinition, Feeds, Json, LiveEntity, Registry } from "../../src/scene/index.ts";
import { actsAt, byEvent, reachedBy, exampleOf, feedsAsWritten, feedsWith, firings, handlesOf, knobPages, playedBy, runOn, writeAt, EXAMPLE_SECONDS, type EntityGraph, type Example, type FeedPart, type FeedRow, type Handle, type Fed } from "./entity-graph.ts";
import { playedBy as playedRacks } from "./motion-links.ts";
import { el } from "./dom.ts";
import { emptyView, type EmptyAction } from "./empty-view.ts";
import { expressionIcon, icon, shapeIcon } from "./icons.ts";
import { reveal } from "./shell.ts";
import { SHAPE_COLOURS, wordOf } from "../vocabulary.ts";

export interface ResponsesContext {
  readonly name: string;
  readonly live: LiveEntity;
  /** The entity as it runs now, for live values. */
  readonly current: () => LiveEntity;
  /** What the entity was given of one of the scene's inputs at the last step. */
  readonly input: (input: string) => number;
  readonly graph: EntityGraph;
  readonly registry: Registry;
  readonly phone: boolean;
  /** Rebuild the entity with this definition; a message if it was refused. */
  readonly change: (definition: EntityDefinition) => string | undefined;
  /** Open an expression. */
  readonly openPart: (part: FeedPart) => void;
  readonly redraw: () => void;
  /** What is pressed where it answers nothing yet. */
  readonly add?: EmptyAction;
}

/** The line open, by entity: kept across the Graph's redrawing. */
const opened = new Map<string, string | undefined>();
/** A line just opened, to be brought into view once drawn. */
let justOpened: string | undefined;

/** What actually happened, by entity and line, over the last few seconds. */
interface Recording {
  /** Seconds between steps. */
  dt: number;
  times: number[];
  inputs: Record<string, number[]>;
  parameter: number[];
  watched: Record<string, number[]>;
}
const recordings = new Map<string, Recording>();
/** How recently an input must have moved for a diagram to show what is happening. */
const LIVE_FOR = 3;

const plain = (input: string) => wordOf(input)?.label ?? input;
const shapeOf = (input: string) => wordOf(input)?.shape;
/** The curves, in the order a handle steps through them: from bending late to springing. */
const CURVE_ORDER = ["easeIn", "easeInOut", "linear", "easeOut", "backOut", "elasticOut"].filter((name) => Object.hasOwn(CURVES, name));

const SVG = "http://www.w3.org/2000/svg";
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

/** What an expression moves, as a person calls each ("size, brightness"), then the expressions it plays. */
function targetsOf(context: ResponsesContext, rack: string): string[] {
  const out = reachedBy(context.live, knobPages(context.live, context.registry), rack);
  for (const played of playedRacks(context.live.definition, rack)) if (played.rack !== rack && !out.includes(played.rack)) out.push(played.rack);
  return out;
}

function spark(values: readonly number[]): SVGSVGElement {
  const box = svg("svg", { viewBox: "0 0 100 40", class: "response-spark", preserveAspectRatio: "none", "aria-hidden": "true" });
  let lo = 0, hi = 1;
  for (const v of values) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  box.append(svg("path", { class: "answer", d: values.map((v, i) => `${i ? "L" : "M"}${(i / (values.length - 1) * 100).toFixed(1)},${(40 - (v - lo) / (hi - lo) * 40).toFixed(1)}`).join("") }));
  return box;
}

/** Seconds stepped while a Graph recorded: the recordings' clock. */
let clock = 0;

export function renderResponses(context: ResponsesContext): { element: HTMLElement; updates: (() => void)[]; step: (dt: number) => void } {
  const { name, registry } = context;
  const section = el("section", "responses");
  const updates: (() => void)[] = [];
  const recorders: ((now: number, dt: number) => void)[] = [];
  const step = (dt: number) => {
    clock += dt;
    for (const record of recorders) record(clock, dt);
  };
  section.append(el("h4", "section-head", icon("param"), "Responds to"));
  const feeds = context.graph.played;
  const rows = context.graph.feeds;
  if (rows.length === 0) {
    section.append(emptyView("Nothing plays this yet", context.add));
    return { element: section, updates, step };
  }
  const open = opened.get(name);
  const handles = new Map(rows.map((row) => [row.name, handlesOf(feeds, row, registry)]));
  for (const row of rows) recorders.push(recorder(context, feeds, row, handles.get(row.name)!));
  // One expression can answer two events: the line that was tapped is the one that opens.
  const line = (event: string, { row, beside, plays }: Fed, depth: number): HTMLElement[] => {
    const key = `${event}\u0000${row.name}`;
    const isOpen = open === key;
    const item = el("div", `response${isOpen ? " open" : ""}`);
    item.style.setProperty("--depth", String(depth));
    const button = el("button", "response-line");
    button.type = "button";
    button.setAttribute("aria-expanded", String(isOpen));
    const itself = row.parts[row.parts.length - 1]!;
    const words = el("span", "response-words", el("span", "expr", icon(expressionIcon(itself.name)), itself.id));
    words.title = itself.label;
    for (const input of beside) words.append(el("span", "sep", "+"), el("span", "cause", icon(shapeIcon(shapeOf(input))), plain(input)));
    const targets = targetsOf(context, row.name);
    if (targets.length > 0) words.append(icon("chev", "sep"), el("b", "parameter", targets.join(", ")));
    button.append(words);
    if (!isOpen) button.append(spark(exampleOf(feeds, row, registry, shapeOf, [], 3).parameter));
    button.addEventListener("click", () => {
      opened.set(name, isOpen ? undefined : key);
      justOpened = isOpen ? undefined : `${name}\u0000${key}`;
      context.redraw();
    });
    item.append(button);
    if (isOpen) {
      const { element, update } = diagram(context, feeds, row, handles.get(row.name)!);
      item.append(element);
      updates.push(update);
      if (justOpened === `${name}\u0000${key}`) {
        justOpened = undefined;
        requestAnimationFrame(() => reveal(item));
      }
    }
    return [item, ...plays.flatMap((played) => line(event, played, depth + 1))];
  };
  for (const { event, fed } of byEvent(rows, shapeOf)) {
    const shape = shapeOf(event);
    const head = el("h5", "response-event", icon(shapeIcon(shape)), plain(event));
    if (shape !== undefined) head.style.setProperty("--c", SHAPE_COLOURS[shape]);
    section.append(el("div", "response-group", head, ...fed.flatMap((it) => line(event, it, 0))));
  }
  return { element: section, updates, step };
}

/**
 * Each engine step: what the row's inputs, its parameter and what starts its
 * handles are, kept for a few seconds. Every step, not every frame: a firing
 * lasts one step, and two steps can pass between frames.
 */
function recorder(context: ResponsesContext, feeds: Feeds, row: FeedRow, handles: readonly Handle[]): (now: number, dt: number) => void {
  const key = `${context.name}\u0000${row.name}`;
  const played = playedBy(row, shapeOf);
  const watch = [...new Set(handles.flatMap((h) => (h.starts === undefined ? [] : [h.starts])))];
  const giver = feeds.gives[row.name]!;
  return (now, dt) => {
    let at = recordings.get(key);
    if (at === undefined || Object.keys(at.inputs).join() !== played.join() || Object.keys(at.watched).join() !== watch.join()) {
      at = { dt, times: [], inputs: Object.fromEntries(played.map((p) => [p, []])), parameter: [], watched: Object.fromEntries(watch.map((w) => [w, []])) };
      recordings.set(key, at);
    }
    const nodes = context.current().state.nodes;
    at.dt = dt;
    at.times.push(now);
    for (const p of played) at.inputs[p]!.push(context.input(p));
    at.parameter.push(nodes[giver]?.output ?? 0);
    for (const w of watch) at.watched[w]!.push(nodes[w]?.output ?? context.input(w));
    let drop = 0;
    while (drop < at.times.length && at.times[drop]! < now - EXAMPLE_SECONDS) drop++;
    if (drop > 0) {
      at.times.splice(0, drop);
      at.parameter.splice(0, drop);
      for (const list of [...Object.values(at.inputs), ...Object.values(at.watched)]) list.splice(0, drop);
    }
  };
}

/** What the diagram draws: samples over a window of `seconds` from `t0`. */
interface Frame {
  readonly t0: number;
  readonly times: readonly number[];
  readonly inputs: Readonly<Record<string, readonly number[]>>;
  readonly parameter: readonly number[];
  readonly watched: Readonly<Record<string, readonly number[]>>;
}
const asFrame = (example: Example): Frame => ({ t0: 0, ...example });

function diagram(context: ResponsesContext, feeds: Feeds, row: FeedRow, handles: readonly Handle[]): { element: HTMLElement; update: () => void } {
  const { live, registry } = context;
  const W = context.phone ? 340 : 640, H = context.phone ? 250 : 300;
  const top = 66, bottom = H - 20, left = 26, right = W - 6;
  const seconds = EXAMPLE_SECONDS;
  const key = `${context.name}\u0000${row.name}`;
  const editable = live.placedFeeds === undefined;
  const watch = [...new Set(handles.flatMap((h) => (h.starts === undefined ? [] : [h.starts])))];

  const box = el("div", "response-detail");
  const head = el("div", "response-head");
  const mode = el("span", "badge", "example");
  head.append(mode);
  const changed = handles.some((h) => h.value !== h.original);
  if (changed) {
    head.append(el("span", "badge changed", "changed here"));
    const back = el("button", "badge back", "↺");
    back.type = "button";
    back.title = "back to the expression's own";
    back.setAttribute("aria-label", "back to the expression's own");
    back.disabled = !editable;
    back.addEventListener("click", () => {
      let definition = live.definition;
      for (const h of handles) if (h.value !== h.original) definition = writeAt(definition, ["racks", h.part, "knobs", h.key], undefined);
      context.change(definition);
    });
    head.append(back);
  }
  const part = row.parts[row.parts.length - 1];
  if (part !== undefined) {
    const inside = el("button", "inside", "inside ›");
    inside.type = "button";
    inside.addEventListener("click", () => context.openPart(part));
    head.append(inside);
  }
  box.append(head);

  const plot = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "response-plot", role: "img", "aria-label": `${row.name} over time` });
  plot.style.aspectRatio = `${W} / ${H}`;
  box.append(plot);
  const played = playedBy(row, shapeOf);
  const legend = el("div", "legend");
  for (const input of played) legend.append(el("span", "", el("i", "given"), plain(input)));
  legend.append(el("span", "", el("i", "answer"), row.name));
  box.append(legend);
  if (!editable && handles.length > 0) box.append(el("p", "note", "Set in the scene"));
  const said = el("p", "refused");
  said.hidden = true;
  box.append(said);

  // The example as it is, as the expression writes it, and where each time starts in it.
  let example = exampleOf(feeds, row, registry, shapeOf, watch);
  const written = feedsAsWritten(feeds, handles);
  let asWritten = changed ? exampleOf(written, row, registry, shapeOf) : undefined;
  // In the example, a time starts at the first firing it acts at (actsAt).
  const starts = new Map<Handle, number | undefined>(handles.filter((h) => h.kind === "time").map((h) => [h, actsAt(feeds, row, registry, h, example, 1 / 60)[0]]));
  // Live, at the last it acted at, in seconds on the recordings' clock: worked out again when a new firing comes in.
  const liveStarts = new Map<Handle, number | undefined>();
  let liveFirings = "";
  /** A handle's value while it is dragged. */
  const dragged = new Map<Handle, number | string>();
  const valueOf = (h: Handle) => dragged.get(h) ?? h.value;

  let isLive = false;
  let drag: { handle: Handle; x0: number; y0: number; from: number } | undefined;

  const X = (t: number) => left + t / seconds * (right - left);

  function draw(frame: Frame, ghost?: readonly number[]) {
    plot.replaceChildren();
    let lo = 0, hi = 1;
    for (const list of [frame.parameter, ...(ghost ? [ghost] : []), ...Object.values(frame.inputs)]) for (const v of list) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const pad = (hi - lo) * 0.06;
    lo -= pad; hi += pad;
    const Y = (v: number) => bottom - (v - lo) / (hi - lo) * (bottom - top);
    const at = (i: number) => X(frame.times[i]! - frame.t0);
    for (const v of [0.5, 1]) {
      plot.append(svg("line", { x1: left, x2: right, y1: Y(v), y2: Y(v), class: "grid" }));
      plot.append(svg("text", { x: 2, y: Y(v) + 3, class: "tick" }, String(v)));
    }
    plot.append(svg("line", { x1: left, x2: right, y1: Y(0), y2: Y(0), class: "zero" }));
    plot.append(svg("text", { x: 8, y: Y(0) + 3, class: "tick" }, "0"));
    if (!isLive) for (let s = 1; s < seconds; s++) plot.append(svg("text", { x: X(s) - 5, y: H - 6, class: "tick" }, `${s}s`));
    const n = frame.times.length;
    if (n < 2) return;
    for (const [input, values] of Object.entries(frame.inputs)) {
      if (shapeOf(input) === "moment") {
        values.forEach((v, i) => {
          if (v === 0) return;
          plot.append(svg("line", { x1: at(i), x2: at(i), y1: Y(0), y2: Y(v), class: "given-stroke" }));
          plot.append(svg("circle", { cx: at(i), cy: Y(v), r: 3.5, class: "given-dot" }));
        });
      } else {
        const d = `M${at(0)},${Y(0)}` + values.map((v, i) => `L${at(i).toFixed(1)},${Y(v).toFixed(1)}`).join("") + `L${at(n - 1)},${Y(0)}Z`;
        plot.append(svg("path", { d, class: "given-band" }));
      }
    }
    const line = (values: readonly number[]) => values.map((v, i) => `${i ? "L" : "M"}${at(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
    if (ghost) plot.append(svg("path", { d: line(ghost), class: "ghost" }));
    plot.append(svg("path", { d: line(frame.parameter), class: "answer" }));
    if (isLive) {
      plot.append(svg("line", { x1: at(n - 1), x2: at(n - 1), y1: top - 8, y2: bottom, class: "now" }));
      plot.append(svg("circle", { cx: at(n - 1), cy: Y(frame.parameter[n - 1]!), r: 5, class: "now-dot" }));
    }

    // Times as spans above the plot from where they start, curves as a point on the span they bend.
    const spans = new Map<string, { from: number; value: number }>();
    let rowAt = 0;
    for (const h of handles) {
      if (h.kind !== "time") continue;
      const index = startIn(frame, h);
      if (index === undefined) continue;
      const from = frame.times[index]! - frame.t0;
      const value = valueOf(h) as number;
      spans.set(`${h.part}.${h.key}`, { from, value });
      const x0 = X(from), x1 = Math.min(right, X(from + value));
      const label = `${h.key} ${value.toFixed(2)} s`;
      if (x1 - x0 < 24) {
        // Too short to grab as a span: a point where it ends, on the answer, dragged sideways.
        let i = index;
        while (i < n - 1 && frame.times[i]! - frame.t0 < from + value) i++;
        const cy = Y(frame.parameter[i]!);
        plot.append(svg("text", { x: x1 + 14, y: cy - 10, class: "handle-label" }, label));
        plot.append(knob(h, x1, cy));
        continue;
      }
      const y = top - 46 + (rowAt++ % 2) * 24;
      plot.append(svg("line", { x1: x0, x2: x0, y1: y - 6, y2: y + 6, class: "span" }));
      plot.append(svg("line", { x1: x0, x2: x1, y1: y, y2: y, class: "span" }));
      plot.append(svg("line", { x1: x1, x2: x1, y1: y, y2: bottom, class: "span-drop" }));
      const end = x1 > right - 90;
      plot.append(svg("text", { x: end ? x1 - 14 : x1 + 14, y: end ? y - 8 : y + 4, class: "handle-label", "text-anchor": end ? "end" : "start" }, label));
      plot.append(knob(h, x1, y));
    }
    for (const h of handles) {
      if (h.kind !== "curve") continue;
      const span = spans.get(`${h.part}.${h.bends}`);
      if (span === undefined) continue;
      const t = span.from + span.value / 2 + frame.t0;
      let i = 0;
      while (i < n - 1 && frame.times[i]! < t) i++;
      if (frame.times[i]! < t - 0.05) continue;
      const cx = at(i), cy = Y(frame.parameter[i]!);
      plot.append(svg("text", { x: cx, y: cy - 14, class: "handle-label", "text-anchor": "middle" }, String(valueOf(h))));
      plot.append(knob(h, cx, cy));
    }
  }

  /** A handle: what shows, and around it a circle a finger can find (44 px across on a phone). */
  function knob(h: Handle, cx: number, cy: number): SVGGElement {
    const group = svg("g", { class: `knob-at${editable ? "" : " fixed"}`, tabindex: editable ? 0 : -1, role: "slider", "aria-label": `${h.key}: ${valueOf(h)}` });
    group.append(svg("circle", { cx, cy, r: 22, class: "knob-target" }));
    group.append(svg("circle", { cx, cy, r: drag?.handle === h ? 11 : 9, class: `knob${drag?.handle === h ? " dragging" : ""}${editable ? "" : " fixed"}` }));
    if (editable) group.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      const p = pointIn(event);
      const span = h.kind === "time" ? spanOf(h) : undefined;
      drag = { handle: h, x0: p.x, y0: p.y, from: span ?? 0 };
      plot.setPointerCapture(event.pointerId);
    });
    return group;
  }

  /** Where a time handle starts now, in seconds from the window's start. */
  function spanOf(h: Handle): number {
    const frame = current();
    const index = startIn(frame, h);
    return index === undefined ? 0 : frame.times[index]! - frame.t0;
  }

  /**
   * Where a time handle starts in a frame: in the example, the first firing of
   * what starts it at which it acts; live, the last, found by running the
   * recorded inputs again (actsAt), as a build and a spring back both start
   * when a hold changes, each at the changes it shapes.
   */
  function startIn(frame: Frame, h: Handle): number | undefined {
    if (!isLive) return starts.get(h);
    const at = recordings.get(key)!;
    const fired = watch.map((ref) => firings(at.watched[ref] ?? []).map((i) => at.times[i]!.toFixed(3)).join()).join("|");
    if (fired !== liveFirings) {
      liveFirings = fired;
      const replay = runOn(feeds, row, registry, at.inputs, at.dt, watch);
      for (const handle of handles) {
        if (handle.kind !== "time") continue;
        const acts = actsAt(feeds, row, registry, handle, replay, at.dt);
        liveStarts.set(handle, acts.length > 0 ? at.times[acts[acts.length - 1]!] : undefined);
      }
    }
    const when = liveStarts.get(h);
    if (when === undefined) return undefined;
    const index = frame.times.findIndex((t) => t >= when - 1e-6);
    return index < 0 ? undefined : index;
  }

  function pointIn(event: PointerEvent): { x: number; y: number } {
    const matrix = plot.getScreenCTM();
    if (matrix === null) return { x: 0, y: 0 };
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  }

  plot.addEventListener("pointermove", (event) => {
    if (drag === undefined) return;
    const p = pointIn(event);
    const h = drag.handle;
    if (h.kind === "time") {
      const seconds_ = (p.x - X(drag.from)) / (right - left) * seconds;
      dragged.set(h, Math.max(h.min ?? 0.01, Math.round(seconds_ * 100) / 100));
    } else {
      const from = CURVE_ORDER.indexOf(String(h.value));
      const steps = Math.round((drag.y0 - p.y) / 22);
      dragged.set(h, CURVE_ORDER[Math.max(0, Math.min(CURVE_ORDER.length - 1, (from < 0 ? 2 : from) + steps))]!);
    }
    if (!isLive) example = exampleOf(feedsWith(feeds, h.part, h.key, dragged.get(h) as Json), row, registry, shapeOf, watch);
    redrawNow();
  });
  const release = () => {
    if (drag === undefined) return;
    const h = drag.handle;
    drag = undefined;
    const value = dragged.get(h);
    dragged.delete(h);
    if (value === undefined || value === h.value) { redrawNow(); return; }
    const message = context.change(writeAt(live.definition, ["racks", h.part, "knobs", h.key], value === h.original ? undefined : value));
    said.hidden = message === undefined;
    said.textContent = message ?? "";
  };
  plot.addEventListener("pointerup", release);
  plot.addEventListener("pointercancel", release);

  function recorded(): Frame | undefined {
    const at = recordings.get(key);
    if (at === undefined || at.times.length < 2) return undefined;
    const now = at.times[at.times.length - 1]!;
    const moving = Object.values(at.inputs).some((values) => values.some((v, i) => v !== 0 && at.times[i]! > now - LIVE_FOR));
    return moving ? { ...at, t0: now - seconds } : undefined;
  }
  const current = (): Frame => recorded() ?? asFrame(example);
  function redrawNow() {
    const frame = recorded();
    isLive = frame !== undefined;
    mode.textContent = isLive ? "live" : "example";
    mode.classList.toggle("live", isLive);
    const showGhost = !isLive && (changed || dragged.size > 0);
    if (showGhost && asWritten === undefined) asWritten = exampleOf(written, row, registry, shapeOf);
    const ghost = showGhost ? asWritten!.parameter : undefined;
    draw(frame ?? asFrame(example), ghost);
  }
  redrawNow();

  let wasLive = isLive;
  return {
    element: box,
    update: () => {
      const nowLive = recorded() !== undefined;
      if (nowLive || nowLive !== wasLive) redrawNow();
      wasLive = nowLive;
    },
  };
}
