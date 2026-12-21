// An entity in the Graph, as a DAW does modulation (docs/mockups/graph-daw.html):
//
//   What moves it   a strip of tiles, one per driver (a parameter, an own node,
//                   a rack), each in its colour with its value over the last
//                   seconds
//   the editor      always open, showing what is selected: a tile shows its
//                   value over time, what feeds it and what it moves; a knob
//                   shows its rest and everything that moves it
//   What you see    a page of knobs per component, each holding its rest, with
//                   a ring per thing that moves it (three at most, then "+n")
//
// Connecting is arm-then-tap: with a tile selected, every knob it can move and
// does not shows a +. A depth is a slider; ✕ takes the link away. On a desktop
// the three are columns, the knob pages all shown, with the matrix beside.
//
// Edits go through `change`, which rebuilds the entity and draws the Graph
// again; what is selected is kept here, by entity, so it survives that.

import type { Blend } from "../../src/core/index.ts";
import type { EntityDefinition, Json, LiveEntity, Registry } from "../../src/scene/index.ts";
import { oklchToHex, hexToOklch } from "../render/colour.ts";
import { canConnect, cellsOn, connect, disconnect, editCell, knobPages, writeAt, type Cell, type Driver, type EntityGraph, type FeedPart, type Knob, type Path } from "./entity-graph.ts";
import { el } from "./dom.ts";
import { fallbackScale, numberControl } from "./number.ts";
import { wordOf } from "../vocabulary.ts";
import { icon } from "./icons.ts";

/** One of the scene's inputs as a person calls it ("hold" for a note). */
const plain = (input: string) => wordOf(input)?.label ?? input;

export interface ModulationContext {
  readonly name: string;
  readonly live: LiveEntity;
  /** The entity as it runs now, for live values. */
  readonly current: () => LiveEntity;
  readonly graph: EntityGraph;
  readonly registry: Registry;
  readonly phone: boolean;
  /** A driver's value now, if it has one. */
  readonly driverValue: (driver: Driver) => number | undefined;
  /** What the entity was given of one of the scene's inputs at the last step. */
  readonly input: (input: string) => number;
  /** Rebuild the entity with this definition; a message if it was refused. */
  readonly change: (definition: EntityDefinition) => string | undefined;
  readonly assign: (rack: string, on: boolean) => string | undefined;
  /** Open a feed's expression. */
  readonly openPart: (part: FeedPart) => void;
  /** Draw the Graph again, after the selection changed. */
  readonly redraw: () => void;
  /** The matrix, on a desktop. */
  readonly matrix?: HTMLElement;
}

interface Selection {
  tile?: string;
  knob?: string;
  page?: string;
}

/** What is selected, by entity: kept across the Graph's redrawing. */
const selections = new Map<string, Selection>();
/** Each driver's recent values, by entity and driver: the tiles' traces. */
const histories = new Map<string, number[]>();
const HISTORY = 150;

/** The drivers' colours, in order (graph-daw.html). */
const COLOURS = ["#7fb0ff", "#ffb36b", "#6bd5df", "#6bdfb0", "#e8e07a", "#ff6b7a", "#c9a0ff", "#ff9ad5", "#a0d070", "#9aa0b8"];

/** The tile, knob or matrix row the matrix asks to select. */
export function selectIn(name: string, tile: string | undefined, knob: string | undefined): void {
  const selection = selections.get(name) ?? {};
  selection.tile = tile;
  selection.knob = knob;
  selections.set(name, selection);
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const SVG = "http://www.w3.org/2000/svg";
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

/** A number in at most a few characters. */
function format(value: number): string {
  const a = Math.abs(value);
  const fixed = a >= 100 ? value.toFixed(0) : a >= 10 ? value.toFixed(1) : value.toFixed(2);
  const trimmed = fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
  return trimmed === "-0" ? "0" : trimmed;
}
const signed = (value: number) => (value < 0 ? `−${format(-value)}` : `+${format(value)}`);

/** A knob's value in its unit: "100 px", "70%", "40°". */
function withUnit(knob: Knob, value: number): string {
  if (knob.type === "length") return `${format(value)} px`;
  if (knob.type === "amount") return `${Math.round(value * 100)}%`;
  if (knob.type === "angle") return `${Math.round(value)}°`;
  return format(value);
}

/** A colour's CSS from three values. */
const css = (l: number, c: number, h: number) => `oklch(${l} ${c} ${h})`;

/** How far a depth slider reaches either way, for an added link on `knob`. */
function reachOf(knob: Knob, amount: number): number {
  if (knob.type === "angle") return Math.max(180, Math.abs(amount));
  if (knob.type === "length" || knob.min === undefined || knob.max === undefined) return Math.max(2 * Math.abs(knob.rest), 2 * Math.abs(amount), 20);
  return Math.max(knob.max - knob.min, Math.abs(amount));
}

export function renderModulation(ctx: ModulationContext): { element: HTMLElement; updates: (() => void)[] } {
  const { name, live, graph } = ctx;
  const updates: (() => void)[] = [];
  const pages = knobPages(live, ctx.registry);
  const colourOf = new Map(graph.drivers.map((driver, i) => [driver.key, COLOURS[i % COLOURS.length]!]));
  const values = () => ctx.current().state.values;

  // What is selected: the last thing chosen, else the driver moving most now, else the first.
  let selection = selections.get(name);
  if (selection === undefined) {
    let best: Driver | undefined;
    let most = 0;
    for (const driver of graph.drivers) {
      const v = Math.abs(ctx.driverValue(driver) ?? 0);
      if (v > most) [best, most] = [driver, v];
    }
    selection = { tile: (best ?? graph.drivers[0])?.key };
    selections.set(name, selection);
  }
  if (selection.tile !== undefined && !graph.drivers.some((d) => d.key === selection!.tile)) selection.tile = undefined;
  const page = pages.find((p) => p.component === selection!.page) ?? pages[0];
  const knobAt = (property: string | undefined) => pages.flatMap((p) => p.knobs).find((k) => k.property === property);
  const selectedKnob = knobAt(selection.knob);
  const selectedTile = selectedKnob === undefined ? graph.drivers.find((d) => d.key === selection!.tile) : undefined;
  const choose = (change: Selection) => {
    Object.assign(selection!, change);
    ctx.redraw();
  };
  const said = el("p", "refused");
  said.hidden = true;
  const commit = (definition: EntityDefinition | undefined) => {
    if (definition === undefined) return;
    const refused = ctx.change(definition);
    said.textContent = refused ?? "";
    said.hidden = refused === undefined;
  };

  // ---------------------------------------------------------------- traces

  const history = (driver: Driver) => {
    const key = `${name}/${driver.key}`;
    if (!histories.has(key)) histories.set(key, []);
    return histories.get(key)!;
  };
  updates.push(() => {
    for (const driver of graph.drivers) {
      const v = ctx.driverValue(driver);
      if (v === undefined) continue;
      const h = history(driver);
      h.push(v);
      if (h.length > HISTORY) h.shift();
    }
  });
  /** The range a driver's trace is drawn in: a parameter's, else what it has been. */
  const rangeOf = (driver: Driver, h: readonly number[]): [number, number] => {
    const p = live.entity.exposes.parameters?.[driver.key];
    if (p !== undefined) return [p.min, p.max];
    const lo = Math.min(0, ...h);
    const hi = Math.max(lo + 1e-6, ...h);
    return [lo, hi];
  };
  /** A path of a driver's recent values, kept live, in a box `w` by `h`. */
  function trace(driver: Driver, w: number, h: number, colour: string, fill: boolean) {
    const box = svg("svg", { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: "none", class: "trace" });
    const area = svg("path", { fill: colour, opacity: fill ? 0.12 : 0 });
    const line = svg("path", { fill: "none", stroke: colour, "stroke-width": fill ? 2 : 1.6, "vector-effect": "non-scaling-stroke" });
    box.append(area, line);
    updates.push(() => {
      const values = history(driver);
      if (values.length < 2) return;
      const [lo, hi] = rangeOf(driver, values);
      const x = (i: number) => ((i + HISTORY - values.length) / (HISTORY - 1)) * w;
      const y = (v: number) => h - 2 - clamp((v - lo) / (hi - lo)) * (h - 4);
      let d = "";
      values.forEach((v, i) => (d += `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`));
      line.setAttribute("d", d);
      if (fill) area.setAttribute("d", `${d}L${x(values.length - 1).toFixed(1)},${h}L${x(0).toFixed(1)},${h}Z`);
    });
    return box;
  }

  // ---------------------------------------------------------------- the strip

  const feedOf = (driver: Driver) => graph.feeds.find((row) => row.parameter === driver.key);
  function subtitle(driver: Driver): string {
    if (driver.kind === "parameter") return feedOf(driver)?.causes.map(plain).join(", ") || driver.about || "set by hand";
    if (driver.kind === "rack") return driver.assigned ? (driver.about ?? "on") : "off";
    return "by itself";
  }
  function strip() {
    const row = el("div", "strip scroll-x");
    row.setAttribute("role", "listbox");
    row.setAttribute("aria-label", "What moves it");
    for (const driver of graph.drivers) {
      const colour = colourOf.get(driver.key)!;
      const tile = el("button", `tile${driver.kind === "rack" && !driver.assigned ? " off" : ""}`, el("b", "", driver.key), el("em", "", subtitle(driver)));
      tile.type = "button";
      tile.dataset.tile = driver.key;
      tile.style.setProperty("--c", colour);
      tile.setAttribute("aria-selected", String(driver === selectedTile));
      tile.append(trace(driver, 80, 18, colour, false));
      tile.addEventListener("click", () => choose({ tile: driver.key, knob: undefined }));
      row.append(tile);
    }
    return row;
  }

  // ---------------------------------------------------------------- knobs

  /** The range a knob is drawn over. */
  function spanOf(knob: Knob, cells: readonly Cell[]): [number, number] {
    if (knob.type === "angle") return [knob.rest - 180, knob.rest + 180];
    if (knob.type !== "length" && knob.min !== undefined && knob.max !== undefined) return [knob.min, knob.max];
    const lo = knob.min ?? 0;
    const reach = cells.filter((c) => c.blend === "add").reduce((sum, c) => sum + Math.abs(c.amount), 0);
    const hi = Math.min(knob.max ?? Infinity, Math.max(2 * knob.rest, knob.rest + reach * 1.2, lo + 1));
    return [lo, hi];
  }

  const A0 = Math.PI * 0.75;
  const SPAN = Math.PI * 1.5;
  const point = (r: number, f: number) => [50 + r * Math.cos(A0 + SPAN * f), 52 + r * Math.sin(A0 + SPAN * f)] as const;
  function arc(r: number, f0: number, f1: number): string {
    if (f1 < f0) [f0, f1] = [f1, f0];
    f0 = clamp(f0);
    f1 = clamp(f1);
    if (f1 - f0 < 0.004) f1 = Math.min(1, f0 + 0.004);
    const [x0, y0] = point(r, f0);
    const [x1, y1] = point(r, f1);
    return `M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${SPAN * (f1 - f0) > Math.PI ? 1 : 0} 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }

  /** What moves `knob`, by driver, the selected tile's first. */
  function movers(knob: Knob): { driver: Driver; cells: Cell[] }[] {
    const out = graph.drivers.map((driver) => ({ driver, cells: cellsOn(graph, knob, driver.key) })).filter((m) => m.cells.length > 0);
    return out.sort((a, b) => Number(b.driver === selectedTile) - Number(a.driver === selectedTile));
  }

  function knobView(knob: Knob) {
    const all = cellsOn(graph, knob);
    const [lo, hi] = spanOf(knob, all);
    const frac = (v: number) => (v - lo) / (hi - lo);
    const box = svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" });
    const colour = knob.channels !== undefined;
    let swatch: SVGCircleElement | undefined;
    let dot: SVGCircleElement | undefined;
    if (colour) {
      swatch = svg("circle", { cx: 50, cy: 52, r: 17, stroke: "#fff3" });
      box.append(swatch);
    } else {
      box.append(svg("path", { d: arc(22, 0, 1), stroke: "#262a3d", "stroke-width": 7, fill: "none", "stroke-linecap": "round" }));
      if (frac(knob.rest) > 0.005) box.append(svg("path", { d: arc(22, 0, frac(knob.rest)), stroke: "#e2e2ea", "stroke-width": 7, fill: "none", "stroke-linecap": "round" }));
      const [kx, ky] = point(11, clamp(frac(knob.rest)));
      box.append(svg("line", { x1: 50, y1: 52, x2: kx, y2: ky, stroke: "#e2e2ea", "stroke-width": 2.5, "stroke-linecap": "round" }));
      dot = svg("circle", { r: 4.2, fill: "#fff" });
      box.append(dot);
    }
    const moving = movers(knob);
    moving.slice(0, 3).forEach(({ driver, cells }, i) => {
      const r = 30 + i * 6.5;
      const opacity = selectedTile === undefined || driver === selectedTile ? 1 : 0.4;
      const stroke = colourOf.get(driver.key)!;
      const mixes = cells.filter((c) => c.blend === "mix");
      if (colour) {
        if (mixes.length > 0) {
          box.append(svg("path", { d: arc(r, 0, 1), stroke, "stroke-width": 4, fill: "none", "stroke-dasharray": "4 4", opacity }));
          const toward = (channel: number) => mixes.find((c) => c.property === knob.channels![channel])?.toward ?? knob.rests![channel]!;
          const [ex, ey] = point(r, 1);
          box.append(svg("circle", { cx: ex, cy: ey, r: 5, fill: css(toward(0), toward(1), toward(2)), stroke: "#000", opacity }));
        } else {
          for (let k = 0; k < 6; k++) box.append(svg("path", { d: arc(r, 0.2 + k * 0.1, 0.3 + k * 0.1), stroke: css(knob.rests![0]!, Math.max(knob.rests![1]!, 0.1), knob.rests![2]! + (k - 2.5) * 30), "stroke-width": 4, fill: "none", opacity }));
        }
        return;
      }
      for (const cell of cells) {
        const to = cell.blend === "multiply" ? knob.rest * (1 + cell.amount) : cell.blend === "mix" ? knob.rest + (cell.toward! - knob.rest) * Math.min(1, cell.amount) : knob.rest + cell.amount;
        box.append(svg("path", { d: arc(r, frac(knob.rest), frac(to)), stroke, "stroke-width": 4, fill: "none", "stroke-linecap": "round", opacity, ...(cell.blend === "mix" ? { "stroke-dasharray": "4 3" } : {}) }));
      }
    });
    if (knob.max !== undefined && !colour && knob.max < hi) {
      const [x0, y0] = point(26, frac(knob.max));
      const [x1, y1] = point(50, frac(knob.max));
      box.append(svg("line", { x1: x0, y1: y0, x2: x1, y2: y1, stroke: "#ff8c9a", "stroke-width": 2 }));
    }
    if (moving.length > 3) {
      const more = svg("text", { x: 94, y: 97, "text-anchor": "end", fill: "#9196ae", "font-size": 12 });
      more.textContent = `+${moving.length - 3}`;
      box.append(more);
    }

    const value = el("span", "val");
    const wrap = el("div", `knob${knob === selectedKnob ? " sel" : ""}`);
    const pick = el("button", "knob-pick", box, el("span", "name", knob.label), value);
    pick.type = "button";
    pick.dataset.knob = knob.property;
    pick.setAttribute("aria-label", `${knob.component} ${knob.label}`);
    pick.addEventListener("click", () => choose({ knob: knob.property, page: knob.component }));
    wrap.append(pick);
    if (selectedTile !== undefined && canConnect(live, graph, selectedTile, knob)) {
      const plus = el("button", "plus", "+");
      plus.type = "button";
      plus.style.background = colourOf.get(selectedTile.key)!;
      plus.setAttribute("aria-label", `${selectedTile.key} moves ${knob.component} ${knob.label}`);
      plus.addEventListener("click", () => commit(connect(live, graph, selectedTile, knob)));
      wrap.append(plus);
    }
    let shown = "";
    updates.push(() => {
      const now = values();
      if (colour) {
        const [l, c, h] = knob.channels!.map((channel) => now[channel] ?? 0);
        swatch!.setAttribute("fill", css(l!, c!, h!));
        return;
      }
      const v = now[knob.property] ?? knob.rest;
      const [x, y] = point(22, clamp(frac(v)));
      dot!.setAttribute("cx", x.toFixed(1));
      dot!.setAttribute("cy", y.toFixed(1));
      const text = withUnit(knob, v);
      if (text !== shown) value.textContent = shown = text;
    });
    return wrap;
  }

  function knobGrid(component: string) {
    const grid = el("div", "knobs");
    for (const knob of pages.find((p) => p.component === component)?.knobs ?? []) grid.append(knobView(knob));
    return grid;
  }

  // ---------------------------------------------------------------- depths

  /** A row for what `driver` does to `knob`: its depth as a slider, its number, ✕. */
  function depthRow(driver: Driver, knob: Knob, cells: readonly Cell[], who: string) {
    const colour = colourOf.get(driver.key)!;
    const row = el("div", "depth");
    row.style.setProperty("--c", colour);
    const label = el("span", "who", who);
    row.append(label);
    const mixes = cells.filter((c) => c.blend === "mix");
    const lead = mixes[0] ?? cells[0]!;
    const blend: Blend = lead.blend;
    let lo: number;
    let hi: number;
    if (blend === "mix") [lo, hi] = [0, 1];
    else if (blend === "multiply") [lo, hi] = [-1, 1];
    else {
      const reach = knob.channels !== undefined ? 180 : reachOf(knob, lead.amount);
      [lo, hi] = [-reach, reach];
    }
    const slider = el("input", "bip");
    Object.assign(slider, { type: "range", min: String(lo), max: String(hi), step: String((hi - lo) / 400), value: String(lead.amount) });
    slider.setAttribute("aria-label", `${who}: how much`);
    slider.style.setProperty("--from", `${(clamp((0 - lo) / (hi - lo)) * 100).toFixed(1)}%`);
    const paint = (v: number) => slider.style.setProperty("--to", `${(clamp((v - lo) / (hi - lo)) * 100).toFixed(1)}%`);
    paint(lead.amount);
    const shownAmount = (v: number) => (blend === "mix" ? `${Math.round(v * 100)}%` : blend === "multiply" ? `×${format(1 + v)}` : knob.type === "length" ? `${signed(v)} px` : signed(v));
    const number = el("span", "num", shownAmount(lead.amount));
    const set = (amount: number) => {
      let definition = live.definition;
      for (const cell of blend === "mix" ? mixes : cells) definition = editCell(definition, cell, { amount });
      commit(definition);
    };
    slider.addEventListener("input", () => {
      paint(slider.valueAsNumber);
      number.textContent = shownAmount(slider.valueAsNumber);
    });
    slider.addEventListener("change", () => set(slider.valueAsNumber));
    slider.addEventListener("dblclick", () => set(0));
    row.append(slider);

    if (knob.channels !== undefined && mixes.length > 0) {
      // A colour it mixes toward: the colour itself.
      const toward = (i: number) => mixes.find((c) => c.property === knob.channels![i])?.toward ?? knob.rests![i]!;
      const pickColour = el("input", "toward");
      Object.assign(pickColour, { type: "color", value: oklchToHex({ l: toward(0), c: toward(1), h: toward(2) }) });
      pickColour.setAttribute("aria-label", `${who}: toward`);
      pickColour.addEventListener("change", () => {
        const { l, c, h } = hexToOklch(pickColour.value);
        let definition = live.definition;
        [l, c, h].forEach((v, i) => {
          const cell = mixes.find((m) => m.property === knob.channels![i]);
          if (cell !== undefined) definition = editCell(definition, cell, { toward: +v.toFixed(4) });
        });
        commit(definition);
      });
      row.append(el("span", "num", pickColour));
    } else row.append(number);

    if (lead.blends && knob.channels === undefined) {
      const how = el("select", "how");
      how.setAttribute("aria-label", `${who}: how`);
      for (const [v, text] of [["add", "adds"], ["multiply", "multiplies"], ["mix", "mixes toward"]] as const) how.append(new Option(text, v, v === blend, v === blend));
      how.addEventListener("change", () => commit(editCell(live.definition, lead, { blend: how.value as Blend, toward: lead.toward ?? knob.rest })));
      label.append(how);
      if (blend === "mix") {
        const now = lead.toward ?? 0;
        const toward = numberControl({
          label: `${who}: toward`,
          value: now,
          scale: knob.min !== undefined && knob.max !== undefined ? { min: knob.min, max: knob.max } : fallbackScale(now, Math.min(0, now)),
          head: [el("span", "num-name dim", "toward")],
          set: (v) => {
            commit(editCell(live.definition, lead, { toward: v }));
            return undefined;
          },
        });
        toward.element.classList.add("toward-n", "graph-num");
        label.append(toward.element);
      }
    }
    const remove = el("button", "rm", "✕");
    remove.type = "button";
    remove.setAttribute("aria-label", `${who}: take away`);
    remove.addEventListener("click", () => commit(disconnect(live.definition, cells)));
    row.append(remove);
    return row;
  }

  // ---------------------------------------------------------------- the editor

  /** Every number written in these parts of the definition, as fields: each named by its setting, after the preset it sets ("a steady beat · tolerance"). */
  function numbers(written: { path: Path; value: Json }[]) {
    const list = el("div", "numbers");
    const walk = (value: Json, path: Path, within: string | undefined) => {
      if (typeof value === "number") {
        const key = String(path[path.length - 1]);
        const label = within === undefined ? key : `${within} · ${key}`;
        // A setting written in the definition: no range is known, so the track runs from 0 to twice it.
        const control = numberControl({
          label,
          value,
          scale: fallbackScale(value, Math.min(0, value)),
          head: [el("span", "num-name", label)],
          set: (v) => {
            commit(writeAt(live.definition, path, v));
            return undefined;
          },
        });
        control.element.classList.add("graph-num");
        list.append(control.element);
      } else if (Array.isArray(value)) value.forEach((item, i) => walk(item as Json, [...path, i], within));
      else if (value !== null && typeof value === "object") {
        const record = value as Readonly<Record<string, Json>>;
        const preset = typeof record.preset === "string" ? (ctx.registry.presets[record.preset]?.label ?? record.preset) : typeof record.phase === "string" ? (ctx.registry.phases[record.phase]?.label ?? record.phase) : within;
        for (const [key, item] of Object.entries(record)) walk(item, [...path, key], preset);
      }
    };
    for (const { path, value } of written) walk(value, path, undefined);
    return list;
  }

  function tileEditor(driver: Driver) {
    const colour = colourOf.get(driver.key)!;
    const box = el("div", "editor");
    box.style.setProperty("--c", colour);
    const head = el("div", "head", el("i", "dot"), el("b", "", driver.key), el("span", "dim", driver.kind === "parameter" ? "over time" : "by itself"));
    if (driver.kind === "rack") {
      const on = el("button", "switch", driver.assigned ? "on" : "off");
      on.type = "button";
      on.setAttribute("aria-pressed", String(driver.assigned));
      on.setAttribute("aria-label", `${driver.key} ${driver.assigned ? "assigned" : "not assigned"}`);
      on.addEventListener("click", () => {
        const refused = ctx.assign(driver.key, !driver.assigned);
        if (refused !== undefined) on.title = refused;
      });
      head.append(on);
    }
    box.append(head, el("div", "over-time", trace(driver, 300, 48, colour, true)));
    if (driver.about !== undefined && driver.kind !== "rack") box.append(el("p", "note", driver.about));
    if (driver.kind === "parameter") {
      const range = live.entity.exposes.parameters?.[driver.key];
      const feed = feedOf(driver);
      const fed = el("div", "fed", "fed by ");
      for (const cause of feed?.causes ?? []) {
        const chip = el("span", "c", plain(cause));
        updates.push(() => chip.classList.toggle("on", ctx.input(cause) !== 0));
        fed.append(chip);
      }
      for (const part of feed?.parts ?? []) {
        if (part.kind === "expression") {
          const open = el("button", "c part", `${part.label} ›`);
          open.type = "button";
          open.dataset.part = part.id;
          open.addEventListener("click", () => ctx.openPart(part));
          fed.append(open);
        } else fed.append(el("span", "c dim", part.label));
      }
      if (feed !== undefined) box.append(fed);
      if (live.placedFeeds !== undefined) box.append(el("p", "note", "This scene gives it its own way of being fed: that is changed in the scene."));
      if (range !== undefined) box.append(el("p", "note", `From ${range.min} to ${range.max}. Its slider in the Scene panel adds to what feeds it.`));
    } else if (driver.kind === "node") {
      const written = Object.entries(live.definition.nodes).filter(([id]) => id === driver.key || id.startsWith(`${driver.key}.`)).map(([id, node]) => ({ path: ["nodes", id] as Path, value: node as Json }));
      box.append(numbers(written));
    } else {
      const use = (live.definition.racks ?? {})[driver.key];
      // Its settings; what it drives is in the depths below.
      if (use !== undefined) box.append(numbers(Object.entries(use).filter(([key]) => key !== "drives" && key !== "links").map(([key, value]) => ({ path: ["racks", driver.key, key] as Path, value: value as Json }))));
    }
    const moves = pages.flatMap((p) => p.knobs).map((knob) => ({ knob, cells: cellsOn(graph, knob, driver.key) })).filter((m) => m.cells.length > 0);
    box.append(el("div", "sub", `${driver.key} moves`));
    const depths = el("div", "depths");
    const many = pages.length > 1;
    for (const { knob, cells } of moves) depths.append(depthRow(driver, knob, cells, many ? `${knob.component} ${knob.label}` : knob.label));
    box.append(depths);
    box.append(el("p", "note", moves.length === 0 ? "Nothing yet: tap a + on a knob to connect it." : "Each knob it does not move shows a + to connect it."));
    return box;
  }

  function knobEditor(knob: Knob) {
    const box = el("div", "editor knob-editor");
    box.append(el("div", "head", el("b", "", knob.label), el("span", "dim", `of the ${knob.component}`)));
    if (knob.about !== undefined) box.append(el("p", "note", knob.about));
    const fields = el("div", "fields");
    const restPath = (key: string) => ["components", knob.component, "properties", key.slice(knob.component.length + 1), "rest"] as Path;
    if (knob.channels !== undefined) {
      const rest = el("input", "toward");
      Object.assign(rest, { type: "color", value: oklchToHex({ l: knob.rests![0]!, c: knob.rests![1]!, h: knob.rests![2]! }) });
      rest.setAttribute("aria-label", `${knob.label}: rests at`);
      rest.addEventListener("change", () => {
        const { l, c, h } = hexToOklch(rest.value);
        let definition = live.definition;
        [l, c, h].forEach((v, i) => (definition = writeAt(definition, restPath(knob.channels![i]!), +v.toFixed(4))));
        commit(definition);
      });
      fields.append(el("label", "field-box", el("small", "", "rests at"), rest));
    } else {
      // Its rest on a slider between its min and max, with a tick at the value now.
      const nowText = el("span", "value");
      const rest = numberControl({
        label: `${knob.label}: rests at`,
        value: knob.rest,
        scale: knob.min !== undefined && knob.max !== undefined ? { min: knob.min, max: knob.max } : fallbackScale(knob.rest, Math.min(0, knob.rest)),
        head: [el("span", "num-name dim", "rests at"), nowText],
        set: (v) => {
          commit(writeAt(live.definition, restPath(knob.property), v));
          return undefined;
        },
      });
      rest.element.classList.add("graph-num", "rest-num");
      updates.push(() => {
        const v = values()[knob.property] ?? knob.rest;
        nowText.textContent = `now ${withUnit(knob, v)}`;
        rest.setNow(v);
      });
      fields.append(rest.element);
    }
    box.append(fields);
    box.append(el("div", "sub", "What moves it"));
    const depths = el("div", "depths");
    for (const { driver, cells } of movers(knob)) depths.append(depthRow(driver, knob, cells, driver.key));
    box.append(depths);
    const others = graph.drivers.filter((driver) => canConnect(live, graph, driver, knob));
    if (others.length > 0) {
      const add = el("div", "add", el("span", "dim", "+ Add what moves it: "));
      for (const driver of others) {
        const chip = el("button", "c", driver.key);
        chip.type = "button";
        chip.style.setProperty("--c", colourOf.get(driver.key)!);
        chip.addEventListener("click", () => commit(connect(live, graph, driver, knob)));
        add.append(chip);
      }
      box.append(add);
    }
    return box;
  }

  // ---------------------------------------------------------------- together

  const view = el("div", `modulation${ctx.phone ? " phone" : ""}`);
  const left = el("div", "mod-col");
  left.append(el("h4", "section-head", icon("move"), "Moves"), strip());
  if (selectedKnob !== undefined) left.append(knobEditor(selectedKnob));
  else if (selectedTile !== undefined) left.append(tileEditor(selectedTile));
  left.append(said);
  const middle = el("div", "mod-col");
  if (ctx.phone) {
    const label = el("h3", "label", "What you see");
    const tabs = el("span", "pages");
    for (const p of pages) {
      const tab = el("button", "", p.component);
      tab.type = "button";
      tab.setAttribute("aria-pressed", String(p === page));
      tab.addEventListener("click", () => choose({ page: p.component }));
      tabs.append(tab);
    }
    label.append(tabs);
    middle.append(label);
    if (page !== undefined) middle.append(knobGrid(page.component));
  } else {
    middle.append(el("h3", "label", "What you see"));
    for (const p of pages) middle.append(el("h4", "page-name", p.component), knobGrid(p.component));
  }
  view.append(left, middle);
  if (ctx.matrix !== undefined) view.append(el("div", "mod-col", el("h3", "label", "Every connection"), ctx.matrix));
  return { element: view, updates };
}
