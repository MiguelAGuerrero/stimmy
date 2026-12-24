// The Graph, as the editor (docs/mockups/graph-editor.html; expressions plan,
// step 4). Three levels, opened and closed by the crumbs along its top:
//
//   scene       the scene's inputs, with the sources that give them (switched
//               on and off here), and each entity as a card: its parameters
//               and their values now, its feeds in a line, its routes
//   entity      its feeds as rows (cause → parts → parameter), then what it
//               does: on a desktop a modulation matrix (a row per parameter,
//               own node or rack; a column per property; a link in a cell),
//               on a phone a card per row with its links as chips
//   expression  a use of an expression: what it takes (fed, or its default),
//               its settings, what it gives, and the parts of its inside
//
// At the entity level, edits are made in place (ui/modulation-view.ts): the
// strip, the editor and the knobs; on a desktop the matrix is beside them, and
// a cell or a row selects its tile and knob. Changes go through
// `setDefinition`, which rebuilds the entity.
//
// Live values (review point 9) are read every frame through `update`: meters,
// the values in the column heads, cells lit while their link moves something.

import { CURVES, type Blend } from "../../src/core/index.ts";
import { isBehaviour, isExpressionUse, lookOf, type EntityDefinition, type ExpressionUse, type Json, type LiveEntity, type RackDefinition, type Registry, type Scene } from "../../src/scene/index.ts";
import { cellsAt, editCell, entityGraph, expressionNamed, insideOf, useOfBehaviour, usersOf, writeAt, type Cell, type Column, type Driver, type EntityGraph, type FeedPart, type Path } from "./entity-graph.ts";
import { renderModulation, selectIn } from "./modulation-view.ts";
import { renderResponses } from "./responses-view.ts";
import { el } from "./dom.ts";
import { emptyView, type EmptyAction } from "./empty-view.ts";
import { counted, fallbackScale, numberControl } from "./number.ts";
import { wordOf } from "../vocabulary.ts";

/** A source as the scene level shows it: the input it gives, whether it runs, its settings. */
export interface SourceView {
  readonly name: string;
  readonly drives: string;
  readonly what: string;
  readonly on: boolean;
  readonly settings: readonly { readonly key: string; readonly value: number; readonly min: number; readonly max: number; readonly step: number }[];
}

export interface GraphHooks {
  readonly world: Scene;
  readonly registry: Registry;
  readonly labelOf: (name: string) => string;
  /** The entity the rest of the editor has selected; opening one selects it. */
  readonly selected: () => string;
  readonly select: (name: string) => void;
  /** What puts something in an entity that nothing plays yet. */
  readonly addTo: (name: string) => EmptyAction;
  /** What an entity was given at the last step: the scene's inputs and its sliders. */
  readonly input: (name: string, input: string) => number;
  readonly sources: () => readonly SourceView[];
  readonly switchSource: (name: string, on: boolean) => void;
  readonly setSourceSetting: (name: string, key: string, value: number) => void;
  /** Rebuild an entity with this definition; a message if it was refused. */
  readonly setDefinition: (name: string, definition: EntityDefinition) => string | undefined;
  /** Assign or remove one of its racks; a message if it was refused. */
  readonly assign: (name: string, rack: string, on: boolean) => string | undefined;
}

export interface GraphView {
  /** Build it again, at the level it is at, for the selected entity. */
  render(phone: boolean): void;
  /** Read the live values. */
  update(): void;
  /** After each engine step of `dt` seconds: what must not miss a step (a firing one step long). */
  step(dt: number): void;
}

type Level = { readonly at: "scene" } | { readonly at: "entity" } | { readonly at: "expression"; readonly path: Path };

/** A number in at most a few characters: 40, 0.9, 0.12, 389. */
function format(value: number): string {
  const a = Math.abs(value);
  const fixed = a >= 100 ? value.toFixed(0) : a >= 10 ? value.toFixed(1) : value.toFixed(2);
  const trimmed = fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
  return trimmed === "-0" ? "0" : trimmed;
}

/** A live value, at a fixed number of places so it does not jump about as it moves. */
function live2(value: number): string {
  return Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(2);
}

/** A signed amount: "+40", "−0.9". */
const signed = (value: number) => (value < 0 ? `−${format(-value)}` : `+${format(value)}`);

/** A cell's text: what its links do to that column. */
function cellText(cells: readonly Cell[], column: Column): string {
  if (cells.length === 0) return "·";
  const mixes = cells.filter((cell) => cell.blend === "mix");
  if (column.channels !== undefined && mixes.length === column.channels.length) return "→ ●";
  return cells
    .map((cell) => {
      const channel = column.channels === undefined ? "" : `${cell.property.slice(cell.property.lastIndexOf(".") + 1)} `;
      if (cell.blend === "multiply") return `${channel}×${format(1 + cell.amount)}`;
      if (cell.blend === "mix") return `${channel}→${format(cell.toward!)}`;
      return channel + signed(cell.amount);
    })
    .join(" ");
}

/** The CSS colour a colour column's mixes move toward, if they all do. */
function towardColour(cells: readonly Cell[], column: Column): string | undefined {
  if (column.channels === undefined) return undefined;
  const at = (channel: string) => cells.find((cell) => cell.property === channel && cell.blend === "mix")?.toward;
  const [l, c, h] = column.channels.map(at);
  return l === undefined || c === undefined || h === undefined ? undefined : `oklch(${l} ${c} ${h})`;
}

/** Every number written in `value`, with where. */
function numbersIn(value: Json, path: Path, out: { path: Path; value: number }[] = []): { path: Path; value: number }[] {
  if (typeof value === "number") out.push({ path, value });
  else if (Array.isArray(value)) value.forEach((item, i) => numbersIn(item as Json, [...path, i], out));
  else if (value !== null && typeof value === "object") for (const [key, item] of Object.entries(value)) numbersIn(item as Json, [...path, key], out);
  return out;
}

/** The value at `path` in `value`, if there is one. */
function valueAt(value: Json | undefined, path: Path): Json | undefined {
  let at: Json | undefined = value;
  for (const key of path) {
    if (at === null || typeof at !== "object") return undefined;
    at = (at as Record<string, Json>)[String(key)];
  }
  return at;
}

export function createGraph(section: HTMLElement, hooks: GraphHooks): GraphView {
  let level: Level = { at: "entity" };
  let phone = false;
  let updates: (() => void)[] = [];
  let steps: ((dt: number) => void)[] = [];

  section.replaceChildren();
  section.classList.add("graph", "sheet");
  const top = el("header", "graph-top");
  const crumbs = el("nav", "crumbs");
  crumbs.setAttribute("aria-label", "Where you are");
  const close = el("button", "graph-close", "×");
  Object.assign(close, { type: "button" });
  close.dataset.close = "";
  close.setAttribute("aria-label", "Close the graph");
  top.append(crumbs, close);
  const split = el("div", "graph-split");
  const main = el("div", "graph-main sheet-scroll");
  split.append(main);
  section.append(top, split);

  const live = () => hooks.world.entities[hooks.selected()]!;
  const go = (to: Level) => {
    level = to;
    render();
  };
  /** Apply a change to the selected entity's definition; say so if it was refused. */
  const change = (definition: EntityDefinition, said: HTMLElement) => {
    const refused = hooks.setDefinition(hooks.selected(), definition);
    said.textContent = refused ?? "";
    said.hidden = refused === undefined;
  };
  /** Select a tile, and a knob, in the entity's editor. */
  const pickDriver = (driver: string, knob: string | undefined) => {
    selectIn(hooks.selected(), driver, knob);
    render();
  };

  function crumb(label: string, to: Level | undefined) {
    if (crumbs.childElementCount > 0) crumbs.append(el("i", "", "›"));
    const button = el("button", to === undefined ? "on" : "", label);
    button.type = "button";
    if (to === undefined) button.setAttribute("aria-current", "page");
    else button.addEventListener("click", () => go(to));
    crumbs.append(button);
  }

  /** A meter and its value, kept live. */
  function meter(read: () => number, both: boolean) {
    const bar = el("div", `meter${both ? " both" : ""}`);
    const fill = el("i", "");
    bar.append(fill);
    const value = el("span", "value");
    let shown = "";
    updates.push(() => {
      const v = read();
      const text = live2(v);
      if (text !== shown) value.textContent = shown = text;
      const clamped = Math.max(-1, Math.min(1, v));
      fill.style.transform = both ? `translateX(${clamped < 0 ? 50 * (1 + clamped) : 50}%) scaleX(${Math.abs(clamped) / 2})` : `scaleX(${Math.max(0, Math.min(1, v))})`;
    });
    return { bar, value };
  }

  // ---------------------------------------------------------------- the scene

  function renderScene() {
    const world = hooks.world;
    const heard = [...new Set(Object.values(world.entities).flatMap((entity) => entity.hears.filter((input) => !Object.hasOwn(entity.entity.exposes.parameters ?? {}, input))))];
    const inputs = el("section", "scene-inputs");
    inputs.append(el("h3", "", "The scene's inputs"));
    for (const input of heard) {
      const row = el("div", "scene-input");
      row.append(el("b", "", wordOf(input)?.label ?? input));
      for (const source of hooks.sources().filter((s) => s.drives === input)) {
        const toggle = el("button", "source", `${source.name} ${source.on ? "on" : "off"}`);
        toggle.type = "button";
        toggle.setAttribute("aria-pressed", String(source.on));
        toggle.addEventListener("click", () => {
          hooks.switchSource(source.name, !source.on);
          render();
        });
        row.append(toggle);
        for (const setting of source.settings) {
          const control = numberControl({
            label: `${source.name} ${setting.key}`,
            value: setting.value,
            scale: { min: setting.min, max: setting.max },
            head: [el("span", "num-name", setting.key)],
            set: (v) => {
              hooks.setSourceSetting(source.name, setting.key, Math.min(setting.max, Math.max(setting.min, v)));
              return undefined;
            },
          });
          control.element.classList.add("setting", "graph-num");
          row.append(control.element);
        }
      }
      inputs.append(row);
    }

    const cards = el("section", "entity-cards");
    cards.append(el("h3", "", "Entities"));
    for (const [name, entity] of Object.entries(world.entities)) {
      const card = el("button", "entity-card");
      card.type = "button";
      card.dataset.entity = name;
      if (name === hooks.selected()) card.setAttribute("aria-current", "true");
      const look = lookOf(entity.definition) ?? "";
      card.append(el("header", "", el("b", "", hooks.labelOf(name)), el("em", "", look)));
      const graph = entityGraph(entity, hooks.registry);
      for (const [parameter, range] of Object.entries(entity.entity.exposes.parameters ?? {})) {
        const { bar, value } = meter(() => parameterValue(name, entity, graph, parameter), range.min < 0);
        card.append(el("div", "param-line", el("span", "param", parameter), bar, value));
      }
      if (graph.feeds.length > 0) card.append(el("p", "feeds-line", graph.feeds.map((row) => `${row.causes.map((c) => wordOf(c)?.label ?? c).join(", ")} → ${row.name}`).join(" · ")));
      for (const route of world.routes.filter((r) => r.from === name)) {
        card.append(el("p", "route-line", "spawn" in route ? `${route.on} → spawns ${world.templates[route.spawn]?.label ?? route.spawn}` : "clear" in route ? `${route.on} → clears ${world.templates[route.clear]?.label ?? route.clear}` : `${route.on} → ${hooks.labelOf(route.give.to)}: ${route.give.input} ${typeof route.give.value === "number" ? route.give.value : `= its ${route.give.value}`}`));
      }
      card.addEventListener("click", () => {
        level = { at: "entity" };
        if (name === hooks.selected()) render();
        else hooks.select(name);
      });
      cards.append(card);
    }
    main.append(inputs, cards);
  }

  /** A parameter's value now: what its feeds give, else what it was given. */
  function parameterValue(name: string, entity: LiveEntity, graph: EntityGraph, parameter: string): number {
    const giver = entity.feeds?.gives[parameter];
    const fed = giver === undefined ? undefined : entity.feed?.state.nodes[giver]?.output;
    void graph;
    return (fed ?? 0) + hooks.input(name, parameter);
  }

  // ---------------------------------------------------------------- an entity

  function renderEntity() {
    const name = hooks.selected();
    const entity = live();
    const graph = entityGraph(entity, hooks.registry);
    const { element, updates: live_ } = renderModulation({
      name,
      live: entity,
      current: () => hooks.world.entities[name]!,
      graph,
      registry: hooks.registry,
      phone,
      driverValue: (driver) => driverValue(name, entity, graph, driver),
      input: (input) => hooks.input(name, input),
      change: (definition) => hooks.setDefinition(name, definition),
      assign: (rack, on) => hooks.assign(name, rack, on),
      openPart: (part) => go({ at: "expression", path: ["racks", part.id] }),
      redraw: render,
      ...(phone ? {} : { matrix: matrix(name, entity, graph) }),
    });
    updates.push(...live_);
    const responses = renderResponses({
      name,
      live: entity,
      current: () => hooks.world.entities[name]!,
      input: (input) => hooks.input(name, input),
      graph,
      registry: hooks.registry,
      phone,
      change: (definition) => hooks.setDefinition(name, definition),
      openPart: (part) => go({ at: "expression", path: ["racks", part.id] }),
      redraw: render,
      add: hooks.addTo(name),
    });
    updates.push(...responses.updates);
    steps.push(responses.step);
    main.append(responses.element);
    main.append(element);
  }

  /** The value a driver row shows: a parameter's, an own node's output, a rack's oscillator. */
  function driverValue(name: string, entity: LiveEntity, graph: EntityGraph, driver: Driver): number | undefined {
    if (driver.kind === "parameter") return parameterValue(name, entity, graph, driver.key);
    if (driver.node === undefined || (driver.kind === "rack" && !driver.assigned)) return undefined;
    return hooks.world.entities[name]!.state.nodes[driver.node]?.output;
  }

  /** A driver's heading: its name, what it is, its value; a rack's switch. */
  function driverHead(name: string, entity: LiveEntity, graph: EntityGraph, driver: Driver, tag: "th" | "header") {
    const head = el(tag, `driver ${driver.kind}`);
    const value = el("span", "value");
    const pickButton = el("button", "driver-name", el("span", "line", el("b", "", driver.key), value));
    pickButton.type = "button";
    pickButton.addEventListener("click", () => pickDriver(driver.key, undefined));
    head.append(pickButton);
    if (driver.kind === "rack") {
      const on = el("button", "switch", driver.assigned ? "on" : "off");
      on.type = "button";
      on.setAttribute("aria-pressed", String(driver.assigned));
      on.setAttribute("aria-label", `${driver.key} ${driver.assigned ? "assigned" : "not assigned"}`);
      on.addEventListener("click", () => {
        const refused = hooks.assign(name, driver.key, !driver.assigned);
        if (refused !== undefined) on.title = refused;
      });
      head.append(on);
    }
    let shown = "";
    updates.push(() => {
      const v = driverValue(name, entity, graph, driver);
      const text = v === undefined ? "" : live2(v);
      if (text !== shown) value.textContent = shown = text;
    });
    return head;
  }

  /** Whether any of these cells' links moves its property now. */
  const moving = (name: string, cells: readonly Cell[]) => cells.some((cell) => Math.abs(hooks.world.entities[name]!.state.links[cell.link]?.contribution ?? 0) > 1e-6);

  function matrix(name: string, entity: LiveEntity, graph: EntityGraph) {
    const wrap = el("div", "matrix-wrap scroll-x");
    const table = el("table", "matrix");
    const head = el("thead", "");
    const components = el("tr", "components");
    components.append(el("th", ""));
    const columns = graph.columns;
    for (let i = 0; i < columns.length; ) {
      const component = columns[i]!.component;
      let span = 1;
      while (i + span < columns.length && columns[i + span]!.component === component) span++;
      const th = el("th", "component", component ?? "its own");
      th.colSpan = span;
      components.append(th);
      i += span;
    }
    const properties = el("tr", "properties");
    properties.append(el("th", "", ""));
    for (const column of columns) {
      const th = el("th", "property");
      const value = el("span", "value");
      th.append(el("span", "", column.label), value);
      const swatch = column.channels === undefined ? undefined : el("i", "swatch");
      if (swatch !== undefined) th.append(swatch);
      let shown = "";
      updates.push(() => {
        const values = hooks.world.entities[name]!.state.values;
        if (column.channels !== undefined) {
          const [l, c, h] = column.channels.map((channel) => values[channel] ?? 0);
          swatch!.style.background = `oklch(${l} ${c} ${h})`;
          return;
        }
        const text = live2(values[column.property] ?? 0);
        if (text !== shown) value.textContent = shown = text;
      });
      properties.append(th);
    }
    head.append(components, properties);
    const body = el("tbody", "");
    for (const driver of graph.drivers) {
      const row = el("tr", driver.kind === "rack" && !driver.assigned ? "off" : "");
      row.append(driverHead(name, entity, graph, driver, "th"));
      for (const column of columns) {
        const cells = cellsAt(graph, driver.key, column);
        const td = el("td", "");
        if (cells.length > 0) {
          const button = el("button", "cell", cellText(cells, column));
          button.type = "button";
          button.dataset.cell = `${driver.key}>${column.label}`;
          const toward = towardColour(cells, column);
          if (toward !== undefined) button.style.setProperty("--toward", toward);
          button.addEventListener("click", () => pickDriver(driver.key, column.property));
          updates.push(() => button.classList.toggle("live", moving(name, cells)));
          td.append(button);
        } else td.className = "empty";
        row.append(td);
      }
      body.append(row);
    }
    table.append(head, body);
    wrap.append(table);
    return wrap;
  }

  // ---------------------------------------------------------------- an expression

  /** The use of an expression written at `path`: a node, or one of its behaviours. */
  function useAt(definition: EntityDefinition, path: Path): ExpressionUse | undefined {
    const written = valueAt(definition as unknown as Json, path);
    const rack = written as unknown as RackDefinition | undefined;
    return rack !== undefined && isBehaviour(rack) ? useOfBehaviour(rack) : (written as unknown as ExpressionUse | undefined);
  }

  function renderExpression(path: Path) {
    const name = hooks.selected();
    const entity = live();
    const use = useAt(entity.definition, path);
    const definition = use === undefined ? undefined : expressionNamed(use.expression, hooks.registry);
    if (use === undefined || definition === undefined) {
      main.append(emptyView("This expression was removed", { label: "Back", icon: "back", run: () => go({ at: "entity" }) }));
      return;
    }
    const id = String(path[path.length - 1]);
    const users = usersOf(use.expression, Object.values(hooks.world.entities).map((l) => l.definition));
    if (users > 1) main.append(el("p", "shared", `◆ ${definition.label ?? use.expression} ×${users} in this scene`));
    const node = (local: string) => hooks.world.entities[name]!.state.nodes[`${id}.${local}`]?.output;

    const said = el("p", "refused");
    said.hidden = true;
    const takes = el("section", "ports");
    takes.append(el("h3", "", "Takes"));
    for (const [port, input] of Object.entries(definition.inputs)) {
      const shape = typeof input === "string" ? input : input.shape;
      const fed = use.in?.[port];
      const row = el("div", "port-row", el("span", "", port, el("small", "", typeof input === "string" ? shape : `${shape} · default ${input.default}`)));
      if (typeof fed === "string") row.append(el("span", "wired", `← ${fed}`));
      else if (typeof input !== "string") row.append(numberField(`${port}`, typeof fed === "number" ? fed : input.default, (value) => change(writeAt(entity.definition, [...path, "in", port], value), said)));
      else row.append(el("span", "wired", typeof fed === "number" ? String(fed) : "not fed"));
      takes.append(row);
    }
    main.append(takes);

    const knobs = Object.entries(definition.knobs ?? {});
    if (knobs.length > 0) {
      const settings = el("section", "ports");
      settings.append(el("h3", "", "Settings"));
      for (const [key, knob] of knobs) {
        const value = use.knobs?.[key] ?? knob.default;
        const row = el("div", "port-row", el("span", "", key));
        if (typeof value === "number") row.append(numberField(key, value, (v) => change(writeAt(entity.definition, [...path, "knobs", key], v), said), knob.min, knob.max, knob.whole));
        else if (typeof value === "string" && Object.hasOwn(CURVES, value)) row.append(curveField(key, value, (v) => change(writeAt(entity.definition, [...path, "knobs", key], v), said)));
        else row.append(el("span", "wired", JSON.stringify(value)));
        settings.append(row);
      }
      main.append(settings);
    }

    const gives = el("section", "ports");
    gives.append(el("h3", "", "Gives"));
    for (const [output, shape] of Object.entries(definition.outputs)) {
      const value = el("span", "value");
      updates.push(() => (value.textContent = live2(node(output) ?? 0)));
      gives.append(el("div", "port-row", el("span", "", output, el("small", "", shape)), value));
    }
    main.append(gives);

    const inside = el("section", "inside");
    inside.append(el("h3", "", "Inside"));
    for (const part of insideOf(definition)) {
      const value = el("span", "value");
      const out = part.kind === "expression" ? `${part.id}.amount` : part.id;
      updates.push(() => {
        const v = node(out);
        value.textContent = v === undefined ? "" : live2(v);
      });
      const reads = part.reads.map((read) => (read.port === undefined ? read.from : `${read.port} ← ${read.from}`)).join(" · ");
      inside.append(el("div", "inside-row", el("b", "", part.id), el("em", "", part.name), el("span", "reads", reads), value));
    }
    main.append(inside, said);
  }

  // ---------------------------------------------------------------- the detail

  /** A number on a slider (ui/number.ts), between its min and max where it has them. */
  function numberField(label: string, value: number, set: (value: number) => void, min?: number, max?: number, whole?: boolean) {
    const control = numberControl({
      label,
      value,
      scale: counted(fallbackScale(value, min ?? Math.min(0, value), max), whole),
      set: (v) => {
        if (min !== undefined && v < min) return `at least ${min}`;
        if (max !== undefined && v > max) return `at most ${max}`;
        set(v);
        return undefined;
      },
    });
    control.element.classList.add("graph-num");
    return control.element;
  }

  function curveField(label: string, value: string, set: (value: string) => void) {
    const select = el("select", "field");
    select.setAttribute("aria-label", label);
    for (const curve of Object.keys(CURVES)) select.append(new Option(curve, curve, curve === value, curve === value));
    select.addEventListener("change", () => set(select.value));
    return select;
  }

  function render() {
    updates = [];
    steps = [];
    main.replaceChildren();
    crumbs.replaceChildren();
    const name = hooks.selected();
    if (level.at === "scene") crumb("Scene", undefined);
    else crumb("Scene", { at: "scene" });
    if (level.at === "entity") crumb(hooks.labelOf(name), undefined);
    else if (level.at === "expression") crumb(hooks.labelOf(name), { at: "entity" });
    if (level.at === "expression") {
      const use = useAt(live().definition, level.path);
      crumb(use === undefined ? "?" : (expressionNamed(use.expression, hooks.registry)?.label ?? use.expression), undefined);
    }
    section.dataset.level = level.at;
    if (level.at === "scene") renderScene();
    else if (level.at === "entity") renderEntity();
    else renderExpression(level.path);
    for (const update of updates) update();
  }

  return {
    render(isPhone) {
      phone = isPhone;
      render();
    },
    update() {
      for (const update of updates) update();
    },
    step(dt) {
      for (const each of steps) each(dt);
    },
  };
}
