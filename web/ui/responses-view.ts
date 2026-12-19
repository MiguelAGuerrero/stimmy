// The top of an entity's Graph: what it responds to, one line per parameter its
// feeds give, in plain words:
//
//   beat › a pulse › energy → size, brightness        ╱╲__╱╲__
//
// What comes in, the expression that answers it, the parameter it gives and
// what that moves, with a small graph of the answer. Tapping a line opens it in
// place: the graph larger, worked out on an example (two beats, the second half
// as hard; a hold, then held lighter, then let go), so it shows how strength
// shapes the answer; the expression's settings as sliders; and "inside ›" to
// the expression itself, where the graph is rich (docs/expressions-plan.md).
//
// The example is the entity's own feeds run alone (exampleOf): the engine is
// pure, so the picture is the same calculation as the scene's.

import type { EntityDefinition, LiveEntity, Registry } from "../../src/scene/index.ts";
import { cellsOn, exampleOf, expressionNamed, knobPages, writeAt, type EntityGraph, type Example, type FeedPart, type FeedRow } from "./entity-graph.ts";
import { el } from "./dom.ts";
import { wordOf } from "../vocabulary.ts";

export interface ResponsesContext {
  readonly name: string;
  readonly live: LiveEntity;
  readonly graph: EntityGraph;
  readonly registry: Registry;
  /** Rebuild the entity with this definition; a message if it was refused. */
  readonly change: (definition: EntityDefinition) => string | undefined;
  /** Open a feed's expression. */
  readonly openPart: (part: FeedPart) => void;
  readonly redraw: () => void;
}

/** The line open, by entity: kept across the Graph's redrawing. */
const opened = new Map<string, string | undefined>();

const plain = (input: string) => wordOf(input)?.label ?? input;
const shapeOf = (input: string) => wordOf(input)?.shape;

/** What the example plays, in words, by the shape of what it plays. */
const SAID: Readonly<Record<string, string>> = {
  moment: "two {x}s, the second half as hard",
  span: "a {x} held, then held lighter, then let go",
  level: "the {x} rising, then falling",
  direction: "the {x} leaning one way and back",
};

const SVG = "http://www.w3.org/2000/svg";
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

/** A line through `values` in a `w`×`h` box, from `lo` to `hi`. */
function path(values: readonly number[], w: number, h: number, lo: number, hi: number): string {
  const span = hi - lo || 1;
  return values.map((v, i) => `${i === 0 ? "M" : "L"}${(i / Math.max(1, values.length - 1) * w).toFixed(1)},${(h - (v - lo) / span * h).toFixed(1)}`).join("");
}

/** The range a plot needs: 0 to 1 at least, wider if the values go past it. */
function rangeOf(example: Example): [number, number] {
  let lo = 0, hi = 1;
  for (const v of example.parameter) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return [lo, hi];
}

function plot(example: Example, w: number, h: number, big: boolean): SVGSVGElement {
  const box = svg("svg", { viewBox: `0 0 ${w} ${h}`, class: big ? "response-plot" : "response-spark", preserveAspectRatio: "none", "aria-hidden": "true" });
  const [lo, hi] = rangeOf(example);
  const zero = h - (0 - lo) / (hi - lo) * h;
  box.append(svg("line", { x1: 0, x2: w, y1: zero, y2: zero, class: "zero" }));
  // What comes in: a bar per moment, a band for the rest, faint, behind.
  for (const [input, values] of Object.entries(example.inputs)) {
    if (shapeOf(input) === "moment") {
      values.forEach((v, i) => {
        if (v === 0) return;
        const x = i / Math.max(1, values.length - 1) * w;
        box.append(svg("line", { x1: x, x2: x, y1: zero, y2: zero - v / (hi - lo) * h, class: "given" }));
      });
    } else box.append(svg("path", { d: path(values, w, h, lo, hi), class: "given" }));
  }
  box.append(svg("path", { d: path(example.parameter, w, h, lo, hi), class: "answer" }));
  return box;
}

/** What a parameter moves, as a person calls each: "size, brightness". */
function targetsOf(context: ResponsesContext, parameter: string): string[] {
  const out: string[] = [];
  for (const page of knobPages(context.live, context.registry))
    for (const knob of page.knobs) if (cellsOn(context.graph, knob, parameter).length > 0 && !out.includes(knob.label)) out.push(knob.label);
  return out;
}

export function renderResponses(context: ResponsesContext): HTMLElement {
  const { name, live, registry } = context;
  const section = el("section", "responses");
  section.append(el("h3", "", "What it responds to"));
  const rows = live.feeds === undefined ? [] : context.graph.feeds;
  if (rows.length === 0) {
    section.append(el("p", "note", "Nothing: it is not fed any of the scene's inputs."));
    return section;
  }
  const open = opened.get(name);
  for (const row of rows) {
    const example = exampleOf(live, row, registry, shapeOf);
    const isOpen = open === row.parameter;
    const item = el("div", `response${isOpen ? " open" : ""}`);
    const line = el("button", "response-line");
    line.type = "button";
    line.setAttribute("aria-expanded", String(isOpen));
    const words = el("span", "response-words");
    const causes = row.causes.length > 0 ? row.causes.map(plain).join(" + ") : "nothing";
    words.append(el("span", "cause", causes));
    for (const part of row.parts) words.append(el("span", "sep", "›"), el("span", part.kind === "expression" ? "expr" : "step", part.label));
    words.append(el("span", "sep", "›"), el("b", "parameter", row.parameter));
    const targets = targetsOf(context, row.parameter);
    if (targets.length > 0) words.append(el("small", "targets", `→ ${targets.join(", ")}`));
    line.append(words, plot(example, 96, 30, false));
    line.addEventListener("click", () => {
      opened.set(name, isOpen ? undefined : row.parameter);
      context.redraw();
    });
    item.append(line);
    if (isOpen) item.append(detail(context, row, example));
    section.append(item);
  }
  return section;
}

function detail(context: ResponsesContext, row: FeedRow, example: Example): HTMLElement {
  const { live } = context;
  const box = el("div", "response-detail");
  const played = Object.keys(example.inputs);
  const said = played.map((input) => (SAID[shapeOf(input) ?? ""] ?? "the {x}").replace("{x}", plain(input))).join("; ");
  box.append(plot(example, 320, 110, true));
  box.append(el("p", "caption", played.length > 0 ? `Worked out on ${said}. Faint: what comes in. Bright: ${row.parameter}.` : `${row.parameter}, with nothing coming in.`));
  const refused = el("p", "refused");
  refused.hidden = true;
  for (const part of row.parts) {
    if (part.kind !== "expression") continue;
    const definition = expressionNamed(part.name, context.registry);
    if (definition === undefined) continue;
    const head = el("div", "response-part", el("b", "", part.label));
    const inside = el("button", "inside", "inside ›");
    inside.type = "button";
    inside.addEventListener("click", () => context.openPart(part));
    head.append(inside);
    box.append(head);
    if (definition.about !== undefined) box.append(el("p", "about", definition.about));
    const use = live.definition.feeds?.nodes[part.id] as { knobs?: Record<string, unknown> } | undefined;
    for (const [key, knob] of Object.entries(definition.knobs ?? {})) {
      const value = use?.knobs?.[key] ?? knob.default;
      if (typeof value !== "number" || typeof knob.default !== "number") continue;
      const min = knob.min ?? 0;
      const max = knob.max ?? Math.max(knob.default * 4, value * 1.5);
      const slider = el("input", "");
      slider.type = "range";
      slider.min = String(min);
      slider.max = String(max);
      slider.step = "any";
      slider.value = String(value);
      slider.disabled = live.placedFeeds !== undefined;
      const shown = el("span", "num", value.toFixed(2));
      slider.setAttribute("aria-label", knob.about ?? key);
      slider.addEventListener("input", () => { shown.textContent = Number(slider.value).toFixed(2); });
      slider.addEventListener("change", () => {
        const message = context.change(writeAt(live.definition, ["feeds", "nodes", part.id, "knobs", key], Number(slider.value)));
        refused.hidden = message === undefined;
        refused.textContent = message ?? "";
      });
      box.append(el("label", "response-knob", el("span", "", knob.about ?? key), shown, slider));
    }
  }
  if (live.placedFeeds !== undefined) box.append(el("p", "note", "This scene gives it its own way of being fed: that is changed in the scene."));
  box.append(refused);
  return box;
}
