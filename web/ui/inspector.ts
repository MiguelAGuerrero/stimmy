// The Inspector: the selected entity, after Unity's Inspector and Unreal's
// Details panel, with Bitwig's modulation display.
//
// Laid out on the editor's grid with its icons (docs/mockups/ui-cleanup.html):
// a word or two and an icon say what each thing is, not a sentence.
//
//   header      its icon, its label, its components as icons
//   position    where it is, relative to its parent (or the scene's origin)
//   components  each of its components, nested as they hang off each other
//               (docs/mockups/inspector-behaviours.html), with:
//     properties  one modulation bar each (a colour is one row, its swatch): its range, a mark at rest, a segment
//                 for what each link adds now in its group's colour, and the
//                 value. Its tags name what moves it: a parameter, or a
//                 behaviour, whose card a tap on the tag opens. Opening a row
//                 shows its rest and range as fields; a change edits the
//                 entity's definition, which the scene rebuilds while it runs
//     behaviours  a card each (ui/behaviours.ts): a library expression added
//                 to the component, what drives it and what it moves
//     + Add behaviour
//   inputs      a slider for each input not given by gesture, and a pad for
//               each one that is (tap, press), with any generator on it
//   events      the routes this entity starts, read-only; a spawn with how many
//               of its template's instances this entity has live ("2 / 4")
//
// It only builds the panel and reports changes; the page owns the values. A
// rebuild keeps the focused field, the open rows and the scroll position, so
// an edit does not lose the editor's place (finding 28.1).

import { SHAPE_COLOURS, wordOf } from "../vocabulary.ts";
import { componentIcon, expressionIcon, icon, propertyIcon, shapeIcon, type IconName } from "./icons.ts";
import { componentKind, isBehaviour, isMapping, lookOf, rangeOfShape, withProperty, type Registry } from "../../src/scene/index.ts";
import type { Property, Range } from "../../src/core/index.ts";
import type { EntityDefinition, LiveEntity, Position } from "../../src/scene/index.ts";
import { GROUP_COLOURS, type Modulation } from "./patch-graph.ts";
import { el } from "./dom.ts";
import { levelOf, renderCrumbs, setLevel, type Level } from "./drill.ts";
import { fallbackScale, grab, numberControl, type NumberControl } from "./number.ts";
import { amountSpan, linksOn, toMove, toSet, unlink, withAmount } from "./links.ts";
import { behaviourCard, behavioursOn, type BehaviourContext } from "./behaviours.ts";
import { reveal } from "./shell.ts";
import { knobPages, type Knob } from "./entity-graph.ts";
import { addMapping, wordName, feedRowsOf, learn, learningFor, mappable, mappingCard, mappingsIn, sets, toggleTarget, withMapping, type MappingContext } from "./mappings.ts";

export interface InspectorHooks {
  /** What the editor calls the entity, and the entity it belongs to, if any. */
  readonly label: string;
  readonly parentLabel?: string;
  /** For a copy in a group: how many copies, and which is watched. Edits change every copy; moving one moves them all. */
  readonly group?: { readonly count: number; readonly watching: string };
  /** The inputs given by gesture, which get a pad in place of a slider. */
  readonly gestures: readonly string[];
  /** A slider's current value. */
  readonly inputValue: (input: string) => number;
  readonly setInput: (input: string, value: number) => void;
  /** A pad was pressed or let go. */
  /** A pad pressed or let go, by `owner`: each finger and the keyboard hold separately. */
  readonly pad: (input: string, down: boolean, owner: string) => void;
  /** Whether anyone holds an input now: a pad, a key or a finger on the entity. */
  readonly held: (input: string) => boolean;
  /** The generators wired to an input, and whether each is on. */
  readonly generators: (input: string) => readonly { name: string; on: boolean }[];
  /** The links into its properties, with the group that brought each, and the groups in order. */
  readonly modulation: { readonly groups: readonly string[]; readonly links: readonly Modulation[] };
  /** The routes this entity starts, as sentences ("excited tap → spawn ring"); a spawn with its live count now ("2 / 4"). */
  readonly routes: readonly { readonly text: string; readonly live?: () => string }[];
  /** The definition was edited: rebuild the entity from it. */
  readonly setDefinition: (definition: EntityDefinition) => void;
  /** The names the definition uses: its behaviours' expressions and its components' kinds. */
  readonly registry: Registry;
  /** Rebuild the entity with this definition and these racks running; a message if it was refused. */
  readonly change: (definition: EntityDefinition, racks: readonly string[]) => string | undefined;
  /** The entity's definition as it is now, which a drag's edits have moved on from the one shown. */
  readonly definitionNow?: () => EntityDefinition;
  /** The definition the entity started with, for the reset button. */
  readonly original: EntityDefinition;
  /** The position was edited: move the entity there. */
  readonly setPosition: (position: Position) => void;
  /** Where the scene first placed the entity, for Reset. */
  readonly home: Position;
  /** How far the scene view reaches from its centre now, in px: a position's slider goes to its edges. */
  readonly extent: { readonly x: number; readonly y: number };
  /**
   * On a phone: the Inspector a level at a time under crumbs (ui/drill.ts).
   * `crumbs` is the bar, `holder` the drawer its menus open over, `tree` fills
   * the entity menu with the scene's entities, and `moved` is told of each move.
   */
  /**
   * A driver armed in the tray (web/ui/tray.ts, docs/mockups/links.html): every
   * property row is a target, and a touch on one links it. A message if refused.
   */
  readonly linking?: { readonly label: string; readonly link: (property: string) => string | undefined };
  /** Say what an edit did along the scene's top, with Undo back to `before` if given (docs/mockups/links.html). */
  readonly announce?: (text: string, before?: { readonly definition: EntityDefinition; readonly racks: readonly string[] }) => void;
  readonly drill?: {
    readonly crumbs: HTMLElement;
    readonly holder: HTMLElement;
    readonly tree: (into: HTMLElement) => void;
    readonly pick?: { readonly on: boolean; readonly toggle: () => void };
    readonly moved: () => void;
  };
}

export interface Inspector {
  /** Show the values the entity has now. Call once a frame while it shows. */
  update(live: LiveEntity): void;
}

const decimals = (range: Range | undefined) => (range === undefined || range.max - range.min > 10 ? 1 : 3);

function format(value: number): string {
  const a = Math.abs(value);
  return a >= 100 ? value.toFixed(0) : a >= 10 ? value.toFixed(1) : value.toFixed(2);
}

/** An input's name with its shape's icon in the shape's colour (a parameter's dial for one of the entity's own); what it means is its title. */
function wordLabel(input: string, parameter: boolean, about?: string): HTMLElement {
  const word = wordOf(input);
  const mark = icon(parameter ? "param" : shapeIcon(word?.shape));
  const label = el("span", "word", mark, el("span", "", input));
  if (!parameter && word !== undefined) mark.style.color = SHAPE_COLOURS[word.shape];
  label.title = parameter ? about ?? "one of its parameters" : word?.meaning ?? "only this entity's";
  return label;
}

/** A section's heading: an icon and a word or two. */
const heading = (name: IconName, text: string, title?: string, part?: string) => {
  const h = el("h4", "section-head", icon(name), text);
  if (title !== undefined) h.title = title;
  if (part !== undefined) h.dataset.part = part;
  return h;
};

/** A small button that is only an icon, named for screen readers and as a tooltip. */
function iconButton(name: IconName, label: string, className = "icon-button"): HTMLButtonElement {
  const button = el("button", className, icon(name));
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.title = label;
  return button;
}

/** From this many components, the tiles and the crumb menu get a search. */
const SEARCH_FROM = 12;

/** A search field: `filter` is told what was typed, in lower case, as it is typed. */
export function searchField(label: string, filter: (text: string) => void): HTMLElement {
  const input = el("input", "search");
  Object.assign(input, { type: "search", placeholder: label, autocomplete: "off", spellcheck: false });
  input.setAttribute("aria-label", label);
  input.addEventListener("input", () => filter(input.value.trim().toLowerCase()));
  const box = el("label", "search-box", icon("zoomIn"), input);
  return box;
}

/** What a link reads, shortened to the device or input it comes from. */
const device = (from: string) => from.split(".")[0]!;

/** The behaviour cards and add boxes open, by entity: kept across rebuilds. */
const openCards = new Map<string, Set<string>>();
/** A behaviour card to bring into view once the Inspector is next built: one just added. */
let revealNext: string | undefined;

/** Open the card of the behaviour `rack` of `entity` when the Inspector is next built, and bring it into view: a link just made, its Change. */
export function openBehaviour(entity: string, rack: string): void {
  if (!openCards.has(entity)) openCards.set(entity, new Set());
  openCards.get(entity)!.add(rack);
  revealNext = rack;
}

/** Fill `container` with the inspector for the entity `name`. */
export function renderInspector(container: HTMLElement, name: string, live: LiveEntity, hooks: InspectorHooks): Inspector {
  // Keep the editor's place across a rebuild of the same entity.
  const same = container.dataset.entity === name;
  container.dataset.entity = name;
  const active = document.activeElement;
  // Focus is found again by a stable key: a field's label, or a row's property (38.M2).
  const focused = active instanceof HTMLElement && container.contains(active) ? active.dataset.key ?? active.getAttribute("aria-label") : null;
  const opened = new Set([...container.querySelectorAll<HTMLDetailsElement>("details[open]")].map((d) => d.dataset.property));
  // The panel's body scrolls, not the container it fills.
  const scroller = container.closest<HTMLElement>(".body") ?? container;
  const scroll = same ? scroller.scrollTop : 0;
  if (!same) opened.clear();

  const definition = live.definition;
  const updates: ((live: LiveEntity) => void)[] = [];
  container.replaceChildren();

  // Header.
  // Header: what it is, its name, and its components as icons.
  const header = el("div", "inspector-head");
  const parts = el("small", "entity-parts");
  // One icon a kind, counted where there are several (a repeat makes many).
  const byKind = new Map<string, string[]>();
  for (const [component, use] of Object.entries(definition.components ?? {})) byKind.set(use.kind, [...(byKind.get(use.kind) ?? []), component]);
  for (const [kind, components] of byKind) {
    const part = el("span", "", icon(componentIcon(kind)), ...(components.length > 1 ? [`×${components.length}`] : []));
    part.title = components.length > 4 ? `${components.length} ${kind}s` : components.join(", ");
    parts.append(part);
  }
  if (hooks.parentLabel !== undefined) parts.append(el("span", "", `in ${hooks.parentLabel}`));
  if (hooks.group !== undefined) {
    const watching = el("span", "", `watching ${hooks.group.watching}`);
    watching.title = `Edits change all ${hooks.group.count} copies; moving it moves them all. Tap a copy in the scene to watch it.`;
    parts.append(watching);
  }
  header.append(el("span", "entity-glyph", icon("entity")), el("div", "", el("h3", "entity-name", hooks.label), parts));
  header.title = [lookOf(definition) ?? "no shape", ...(hooks.label === name ? [] : [`“${name}” in the scene`])].join(" · ");
  const drill = hooks.drill;
  // A level at a time, the crumb names it: the header is the desktop's.
  header.dataset.part = drill === undefined ? "entity" : "never";
  container.append(header);
  /** Where the drill-down is: kept by entity; one that names what is gone goes back to the entity. */
  let level: Level = levelOf(name);
  const sectionFor = (component: string) => container.querySelector<HTMLElement>(`:scope > section.component[data-component="${CSS.escape(component)}"]`);
  /** Go to a level: show it, its crumbs, from its top. */
  function go(next: Level): void {
    level = next;
    setLevel(name, next);
    apply();
    scroller.scrollTop = 0;
    drill?.moved();
  }
  /** Show the nodes of the level, and its crumbs; on a desktop, everything. */
  function apply(): void {
    if (drill === undefined) return;
    if ((level.at === "component" || level.at === "property") && sectionFor(level.component) === null) level = { at: "entity" };
    if (level.at === "property" && container.querySelector(`[data-property="${CSS.escape(level.property)}"]`) === null) level = { at: "component", component: level.component };
    const wanted = level.at === "entity" ? "entity" : level.at === "part" ? level.part : `component:${level.component}`;
    for (const child of container.children as HTMLCollectionOf<HTMLElement>) child.hidden = !(child.dataset.part === "always" || child.dataset.part === wanted);
    // A property alone: its row, opened; its siblings and the component's behaviours set aside.
    for (const section of container.querySelectorAll<HTMLElement>(":scope > section.component")) {
      for (const child of section.children as HTMLCollectionOf<HTMLElement>) {
        child.hidden = child.matches(".component-head") || (level.at === "property" && child.dataset.property !== level.property);
        if (level.at === "property" && child.dataset.property === level.property && child instanceof HTMLDetailsElement) child.open = true;
      }
    }
    container.dataset.level = level.at;
    const debug = container.parentElement?.querySelector<HTMLElement>("#debugFold");
    if (debug) debug.hidden = level.at !== "entity";
    const components = [...container.querySelectorAll<HTMLElement>(":scope > section.component")]
      .filter((section) => section.querySelector(".modulation, details.behaviour") !== null || section.dataset.component !== "")
      .map((section) => {
        const key = section.dataset.component!;
        const use = definition.components?.[key];
        return { key, label: key === "" ? "its own" : key, icon: (use === undefined ? "param" : componentIcon(use.kind)) as IconName };
      });
    renderCrumbs(drill.crumbs, drill.holder, {
      entity: { label: hooks.label, icon: "entity", tree: drill.tree },
      components,
      properties: (component) => [...(sectionFor(component)?.querySelectorAll<HTMLElement>(":scope > .modulation[data-property]") ?? [])].map((row) => ({
        key: row.dataset.property!,
        label: row.querySelector(".name")?.textContent ?? row.dataset.property!,
        icon: (row.classList.contains("colour") ? "colour" : propertyIcon(row.dataset.property!)) as IconName,
        note: row.querySelector(".value")?.textContent ?? undefined,
      })),
      level,
      go,
      ...(drill.pick === undefined ? {} : { pick: drill.pick }),
    });
  }
  /** The entity level: its parts as tiles, each saying what it holds now. */
  function buildTiles(): void {
    const tile = (iconName: IconName, label: string, to: Level, wide = false): { tile: HTMLButtonElement; lines: HTMLElement[] } => {
      const lines = [el("small", ""), el("small", "")];
      const button = el("button", wide ? "tile wide" : "tile", icon(iconName, "tile-icon"), el("b", "", label), ...lines);
      button.type = "button";
      button.addEventListener("click", () => go(to));
      tiles.append(button);
      return { tile: button, lines };
    };
    const position = tile("move", "Position", { at: "part", part: "position" }, true);
    position.lines[0]!.textContent = `x ${+live.position.x.toFixed(1)} · y ${+live.position.y.toFixed(1)}`;
    position.lines[1]!.textContent = live.parent === undefined ? "from the centre" : `from ${hooks.parentLabel ?? live.parent}`;
    const sections = [...container.querySelectorAll<HTMLElement>(":scope > section.component")].filter((section) => section.querySelector(".modulation, details.behaviour") !== null);
    if (sections.length > 0) tiles.append(el("p", "tiles-head", "Components"));
    // Many components (the Mandala's petals and arms): a search narrows the tiles; pick finds one in the scene.
    const componentTiles: HTMLElement[] = [];
    if (sections.length > SEARCH_FROM) tiles.append(searchField(`Find among ${sections.length} components`, (text) => {
      for (const t of componentTiles) t.hidden = text !== "" && !(t.querySelector("b")?.textContent ?? "").toLowerCase().includes(text);
    }));
    for (const section of sections) {
      const key = section.dataset.component!;
      const use = definition.components?.[key];
      const { tile: made, lines } = tile(use === undefined ? "param" : componentIcon(use.kind), key === "" ? "its own" : key, { at: "component", component: key });
      componentTiles.push(made);
      const rows = [...section.querySelectorAll<HTMLElement>(":scope > div.modulation[data-property]")].slice(0, 2);
      const behaviours = section.querySelectorAll(":scope > details.behaviour").length;
      // The first property or two, as they are now; then how many behaviours.
      updates.push(() => {
        const said = rows.map((row) => `${row.querySelector(".name")?.textContent ?? ""} ${row.querySelector(".value")?.textContent ?? ""}`);
        const first = said[0] ?? "";
        if (lines[0]!.textContent !== first) lines[0]!.textContent = first;
        const second = behaviours > 0 ? `${behaviours} behaviour${behaviours === 1 ? "" : "s"}` : said[1] ?? "";
        if (lines[1]!.textContent !== second) lines[1]!.textContent = second;
      });
    }
    tiles.append(el("p", "tiles-head", "In and out"));
    const mapped = tile("map", "Mappings", { at: "part", part: "mappings" });
    const feeds = container.querySelectorAll(":scope > .feed-row").length;
    mapped.lines[0]!.textContent = `${mappings.length} mapping${mappings.length === 1 ? "" : "s"}`;
    mapped.lines[1]!.textContent = `${feeds} feed${feeds === 1 ? "" : "s"}`;
    const given = tile("param", "Inputs", { at: "part", part: "inputs" });
    const padNames = [...container.querySelectorAll<HTMLElement>(":scope > .pad-row .pad")].map((pad) => pad.textContent ?? "");
    const sliders = container.querySelectorAll(":scope > .num[data-part='inputs']").length;
    given.lines[0]!.textContent = padNames.join(", ") || "no pads";
    given.lines[1]!.textContent = `${sliders} slider${sliders === 1 ? "" : "s"}`;
    const events = tile("event", "Events", { at: "part", part: "events" });
    events.lines[0]!.textContent = hooks.routes.length === 0 ? "none" : hooks.routes[0]!.text.replace(/^.*→ /, "→ ");
    const spawn = hooks.routes.find((route) => route.live !== undefined);
    if (spawn !== undefined) updates.push(() => {
      const text = `${spawn.live!()} live`;
      if (events.lines[1]!.textContent !== text) events.lines[1]!.textContent = text;
    });
    else events.lines[1]!.textContent = hooks.routes.length > 1 ? `+${hooks.routes.length - 1} more` : "";
  }
  /** The entity level's tiles, filled once the parts are built. */
  const tiles = el("div", "tiles");
  tiles.dataset.part = "entity";
  if (drill !== undefined) container.append(tiles);
  // Learning a mapping: tap the properties it should change (docs/mockups/mappings.html, 3).
  const learnUse = (() => {
    const which = learningFor(name);
    const use = which === undefined ? undefined : definition.racks?.[which];
    return which !== undefined && use !== undefined && isMapping(use) ? { which, use } : undefined;
  })();
  if (learnUse !== undefined) {
    const done = el("button", "reset", "Done");
    done.type = "button";
    done.addEventListener("click", () => {
      learn(name, undefined);
      hooks.change(definition, live.racks);
    });
    const banner = el("div", "learn-banner", icon("learn"), el("span", "", "Map ", el("b", "", wordName(learnUse.use.map)), ": tap what it changes"), done);
    banner.setAttribute("role", "status");
    banner.dataset.part = "always";
    container.append(banner);
  }
  // Why an edit was refused, in words a phone shows (28.4).
  const status = el("p", "inspector-status");
  status.setAttribute("role", "status");
  status.dataset.part = "always";
  container.append(status);
  /** A refused field shows its last value again, and the status says why. */
  const refuse = (input: HTMLInputElement, was: string, why: string) => {
    input.value = was;
    status.textContent = `${input.getAttribute("aria-label")}: ${why}`;
  };

  // Position: x and y, each a number on a slider across the scene as it shows now, and reset.
  container.append(heading("move", "Position", live.parent === undefined ? "px from the centre" : `px from ${hooks.parentLabel ?? live.parent}`, "position"));
  const place = el("div", "xy");
  let position = live.position;
  const axes = (["x", "y"] as const).map((axis) => {
    // The track reaches the scene's edges, and further if it is already past them; a field takes up to FARTHEST.
    const half = Math.max(Math.round(hooks.extent[axis]), Math.ceil(Math.abs(position[axis])), 40);
    const control = numberControl({
      label: `position ${axis}`,
      key: `position:${axis}`,
      value: position[axis],
      scale: { min: -half, max: half },
      zero: true,
      sign: true,
      home: hooks.home[axis],
      head: [el("em", "num-axis", axis)],
      set: (value) => {
        if (Math.abs(value) > FARTHEST) return `keep it within ${FARTHEST} px`;
        position = { ...position, [axis]: Math.round(value * 10) / 10 };
        hooks.setPosition(position);
        return undefined;
      },
    });
    place.append(control.element);
    return control;
  });
  const home = iconButton("reset", "Reset position");
  home.addEventListener("click", () => {
    position = hooks.home;
    hooks.setPosition(position);
    axes[0]!.setValue?.(position.x);
    axes[1]!.setValue?.(position.y);
  });
  place.append(home);
  container.append(place);

  // Its mappings: an input straight to properties, in a mode (docs/mappings-plan.md).
  // Under Position, as one mapping may reach several components; its feeds below them, as rows.
  if (!openCards.has(name)) openCards.set(name, new Set());
  const mappingContext: MappingContext = {
    name, live, registry: hooks.registry, change: hooks.change,
    isOpen: (card) => openCards.get(name)!.has(card),
    setOpen: (card, on) => (on ? openCards.get(name)!.add(card) : openCards.get(name)!.delete(card)),
  };
  const learning = learningFor(name);
  const learned = learning === undefined ? undefined : definition.racks?.[learning];
  if (learning !== undefined && (learned === undefined || !isMapping(learned))) learn(name, undefined);
  const mappings = mappingsIn(definition);
  container.append(heading("map", "Mappings", undefined, "mappings"));
  for (const [mapping, use] of mappings) {
    const card = mappingCard(mapping, use, mappingContext);
    container.append(card.element);
    updates.push(card.update);
  }
  for (const row of feedRowsOf(live, hooks.registry)) container.append(row);
  container.append(addMapping(mappingContext));

  // Its components, each with its properties, its behaviours and + Add.
  const colour = (group: string) =>
    hooks.modulation.groups.includes(group) ? GROUP_COLOURS[hooks.modulation.groups.indexOf(group) % GROUP_COLOURS.length]! : "#8a8f98";
  const racks = definition.racks ?? {};
  const behaviourOf = (group: string) => (Object.hasOwn(racks, group) && isBehaviour(racks[group]!) ? group : undefined);
  if (!openCards.has(name)) openCards.set(name, new Set());
  const open = openCards.get(name)!;
  const context: BehaviourContext = {
    live,
    registry: hooks.registry,
    colour,
    change: hooks.change,
    isOpen: (card) => open.has(card),
    setOpen: (card, on) => (on ? open.add(card) : open.delete(card)),
    show: (card) => (revealNext = card),
  };
  /** Open a behaviour's card and bring it into view, once its inside is built. */
  const showCard = (behaviour: string) => {
    const card = container.querySelector<HTMLDetailsElement>(`details.behaviour[data-behaviour="${CSS.escape(behaviour)}"]`);
    if (card === null) return;
    const on = card.closest<HTMLElement>("section.component")?.dataset.component;
    if (drill !== undefined && on !== undefined) go({ at: "component", component: on });
    if (card.open) return reveal(card);
    card.addEventListener("toggle", () => requestAnimationFrame(() => reveal(card)), { once: true });
    card.open = true;
  };
  // What a person calls each property: its kind's label, under its component's heading.
  const labels = new Map<string, string>();
  const types = new Map<string, string>();
  /** A colour's three channels, shown as one row, by its first channel. */
  const colours = new Map<string, Knob>();
  const inColour = new Set<string>();
  /** Each knob by its property (a colour by its first channel, and by each channel): what a link's tag moves. */
  const knobOf = new Map<string, Knob>();
  for (const page of knobPages(live, hooks.registry)) {
    for (const knob of page.knobs) {
      for (const key of knob.channels ?? [knob.property]) knobOf.set(key, knob);
      types.set(knob.property, knob.type);
      if (knob.channels === undefined) labels.set(knob.property, knob.label);
      else {
        colours.set(knob.property, knob);
        for (const channel of knob.channels) inColour.add(channel);
      }
    }
  }
  const components = definition.components ?? {};
  const sections = new Map<string, HTMLElement>();
  const sectionOf = (property: string): HTMLElement => {
    const component = property.split(".")[0]!;
    return sections.get(Object.hasOwn(components, component) ? component : "") ?? sections.get("")!;
  };
  if (Object.keys(components).length > 0) container.append(heading("entity", "Components", undefined, "components"));
  for (const [component, use] of Object.entries(components)) {
    const kind = componentKind(use, hooks.registry);
    const section = el("section", "component");
    section.dataset.component = component;
    const head = el("h4", "component-head", icon(componentIcon(use.kind)), el("b", "", component));
    head.title = kind.about;
    section.append(head);
    // Nested under the component it hangs off; a level at a time, each on its own.
    (drill === undefined && use.parent !== undefined && sections.has(use.parent) ? sections.get(use.parent)! : container).append(section);
    sections.set(component, section);
  }
  const loose = el("section", "component");
  loose.dataset.component = "";
  loose.append(el("h4", "component-head", icon("param"), el("b", "", Object.keys(components).length === 0 ? "properties" : "its own")));
  sections.set("", loose);
  /** A tag for what moves a property: a behaviour (its icon, and a tap opens its card) or a parameter. */
  const tagFor = (link: Modulation, property: string) => {
    const amount = el("span", "amount");
    const mapped = Object.hasOwn(racks, link.group) && isMapping(racks[link.group]!) ? link.group : undefined;
    if (mapped !== undefined) {
      // A mapping sets the value: its tag is outlined, and a tap opens its card.
      const chip = el("span", "tag map-tag", icon("map"), el("span", "", wordName((racks[mapped] as { map: string }).map)), amount);
      chip.style.setProperty("--c", SHAPE_COLOURS[(racks[mapped] as { shape?: keyof typeof SHAPE_COLOURS }).shape ?? "level"]);
      chip.title = `${mapped} sets ${property}`;
      chip.setAttribute("role", "button");
      chip.tabIndex = 0;
      // Held still, it moves by an amount again: a link (web/ui/links.ts, `toMove`).
      const knob = knobOf.get(property);
      let held = false;
      let hold = 0;
      let at = { x: 0, y: 0 };
      if (knob !== undefined && knob.channels === undefined) {
        chip.title += ". Hold to move it by an amount instead";
        chip.addEventListener("pointerdown", (event) => {
          held = false;
          at = { x: event.clientX, y: event.clientY };
          clearTimeout(hold);
          hold = window.setTimeout(() => {
            held = true;
            const before = { definition, racks: live.racks };
            const made = toMove(definition, live.racks, mapped, knob, (input) => wordOf(input)?.label ?? input);
            if (typeof made === "string") return hooks.announce?.(made);
            const refused = hooks.change(made.definition, made.racks);
            hooks.announce?.(refused ?? `${made.rack} now moves ${knob.label} by an amount`, refused === undefined ? before : undefined);
          }, 550);
        });
        chip.addEventListener("pointermove", (event) => {
          if (Math.hypot(event.clientX - at.x, event.clientY - at.y) > 6) clearTimeout(hold);
        });
        for (const type of ["pointerup", "pointercancel"]) chip.addEventListener(type, () => clearTimeout(hold));
        chip.addEventListener("contextmenu", (event) => event.preventDefault());
      }
      chip.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (held) return void (held = false);
        mappingContext.setOpen(`map:${mapped}`, true);
        if (drill !== undefined) go({ at: "part", part: "mappings" });
        const card = container.querySelector<HTMLDetailsElement>(`details.mapping[data-mapping="${CSS.escape(mapped)}"]`);
        if (card !== null) {
          card.open = true;
          requestAnimationFrame(() => reveal(card));
        }
      });
      return { chip, amount };
    }
    const behaviour = behaviourOf(link.group);
    const use = behaviour === undefined ? undefined : racks[behaviour];
    const mark = icon(use !== undefined && isBehaviour(use) ? expressionIcon(use.behaviour) : "param");
    const chip = el("span", behaviour === undefined ? "tag" : "tag behaviour-tag", mark, el("span", "", behaviour ?? device(link.from)), amount);
    chip.style.setProperty("--c", behaviour === undefined ? "var(--param)" : colour(link.group));
    let liveAmount = amount;
    chip.title = `${link.from} → ${property}, from ${link.group}` + (link.blend === "add" ? "" : link.blend === "mix" ? `, mixing toward ${format(link.toward!)}` : ", multiplying");
    if (behaviour !== undefined) {
      chip.setAttribute("role", "button");
      chip.tabIndex = 0;
      chip.setAttribute("aria-label", `${behaviour}: drag sideways for how much, tap to open`);
      chip.title += ". Drag sideways for how much; tap to open it";
      const go = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        showCard(behaviour);
      };
      chip.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") go(event);
      });
      // How much: the tag dragged sideways, as a DAW's modulation ring on a knob (docs/mockups/links.html, 4).
      const knob = knobOf.get(property);
      const tag = knob === undefined ? undefined : linksOn(definition, live.racks, knob).find((t) => t.rack === behaviour);
      if (knob === undefined || tag === undefined) chip.addEventListener("click", go);
      else {
        chip.classList.add("draggable");
        // The tag shows the amount it is set to, which a drag changes; what it adds now is the bar's segment.
        const shown = (value: number) => (tag.mixes ? `${Math.round(100 * Math.min(Math.abs(value), 1))}%` : `±${format(Math.abs(value))}`);
        amount.textContent = shown(tag.amount);
        // The frame's updates write what it adds now into a span no one sees.
        liveAmount = el("span", "amount");
        // The press is handled on its own (a tap opens, a drag sets): a click never reaches the row's summary.
        chip.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
        });
        // A press: a tap opens the card; sideways sets how much; up or down past a finger's width unlinks;
        // held still, it switches to setting the value (docs/mockups/links.html, 4 and question 3).
        let start: { x: number; y: number; amount: number; span: number; way?: "amount" | "away"; release?: () => void; held?: boolean } | undefined;
        let frame = 0;
        let hold = 0;
        let next = tag.amount;
        const AWAY = 36;
        chip.addEventListener("pointerdown", (event) => {
          if (event.button !== 0) return;
          event.stopPropagation();
          chip.setPointerCapture(event.pointerId);
          start = { x: event.clientX, y: event.clientY, amount: tag.amount, span: tag.mixes ? 1 : amountSpan(knob, tag.amount) };
          const pressed = start;
          clearTimeout(hold);
          hold = window.setTimeout(() => {
            if (start !== pressed || pressed.way !== undefined) return;
            pressed.held = true;
            const before = { definition, racks: live.racks };
            const made = toSet(definition, live.racks, behaviour, knob, (input) => wordOf(input)?.shape);
            if (typeof made === "string") return hooks.announce?.(made);
            const refused = hooks.change(made.definition, made.racks);
            hooks.announce?.(refused ?? `${behaviour} now sets ${knob.label}: hold the tag again to move it by an amount`, refused === undefined ? before : undefined);
          }, 550);
        });
        chip.addEventListener("pointermove", (event) => {
          if (start === undefined || start.held) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (start.way === undefined) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
            clearTimeout(hold);
            start.way = Math.abs(dx) >= Math.abs(dy) ? "amount" : "away";
            start.release = grab();
            chip.classList.add(start.way === "amount" ? "drag" : "leaving");
          }
          if (start.way === "away") {
            chip.style.transform = `translateY(${dy}px)`;
            const gone = Math.abs(dy) >= AWAY;
            chip.classList.toggle("gone", gone);
            amount.textContent = gone ? "unlink" : shown(tag.amount);
            return;
          }
          // 160 px a whole span; a colour's mix keeps to 0 to 1.
          const raw = start.amount + (dx / 160) * start.span;
          const value = tag.mixes ? Math.min(Math.max(raw, 0), 1) : raw;
          next = +value.toPrecision(Math.abs(value) >= 1 ? 3 : 2);
          amount.textContent = shown(next);
          if (frame === 0) frame = requestAnimationFrame(() => {
            frame = 0;
            hooks.change(withAmount(hooks.definitionNow?.() ?? definition, behaviour, knob, next), live.racks);
          });
        });
        const end = (event: PointerEvent) => {
          clearTimeout(hold);
          if (start === undefined) return;
          const was = start;
          start = undefined;
          chip.classList.remove("drag", "leaving", "gone");
          chip.style.transform = "";
          if (was.held) return;
          if (was.way === undefined) return go(event);
          if (was.way === "away") {
            const gone = Math.abs(event.clientY - was.y) >= AWAY;
            amount.textContent = shown(tag.amount);
            was.release!();
            if (!gone) return;
            const before = { definition: hooks.definitionNow?.() ?? definition, racks: live.racks };
            const left = unlink(before.definition, live.racks, behaviour, knob);
            const refused = hooks.change(left.definition, left.racks);
            hooks.announce?.(refused ?? `${behaviour} no longer moves ${knob.label}` + (left.racks.includes(behaviour) ? "" : `; ${behaviour} is gone`), refused === undefined ? before : undefined);
            return;
          }
          cancelAnimationFrame(frame);
          frame = 0;
          hooks.change(withAmount(hooks.definitionNow?.() ?? definition, behaviour, knob, next), live.racks);
          was.release!();
        };
        chip.addEventListener("contextmenu", (event) => event.preventDefault());
        chip.addEventListener("pointerup", end);
        chip.addEventListener("pointercancel", (event) => {
          clearTimeout(hold);
          if (start?.release !== undefined) end(event);
          start = undefined;
        });
      }
    }
    return { chip, amount: liveAmount };
  };
  /** Where a mapping's link starts: its target's value at 0. */
  const offsetOf = (link: Modulation) => {
    const use = racks[link.group];
    return use !== undefined && isMapping(use) ? use.targets.find((t) => t.to === link.to)?.from ?? 0 : 0;
  };
  /** An edit to one property, into the definition: at once while a thumb is dragged, else once focus has moved on (Tab). */
  const commitProperty = (property: string, next: Property, final: boolean) => {
    const changed = withProperty(definition, property, next);
    if (final) setTimeout(() => hooks.setDefinition(changed));
    else hooks.setDefinition(changed);
  };
  /**
   * A property's rest on a slider between its min and max, the ends fields of
   * their own (docs/mockups/inspector-drill.html). A rest typed past an end
   * takes the range with it. A property with no range gets fixed ends.
   */
  const propertyControl = (property: string, spec: Property, head: readonly (Node | string)[]): NumberControl => {
    const range = spec.range;
    return numberControl({
      label: property,
      key: `rest:${property}`,
      value: spec.rest,
      scale: range ?? fallbackScale(spec.rest, Math.min(0, spec.rest)),
      head,
      ...(range === undefined ? {} : {
        setEnd: (end: "min" | "max", value: number) => {
          const edited = edit(spec, end, value);
          if (typeof edited === "string") return edited;
          commitProperty(property, edited, true);
          return undefined;
        },
      }),
      set: (value, final) => {
        if (!Number.isFinite(value)) return "not a number";
        const next = range !== undefined && (value < range.min || value > range.max)
          ? { ...spec, rest: value, range: { min: Math.min(range.min, value), max: Math.max(range.max, value) } }
          : { ...spec, rest: value };
        commitProperty(property, next, final);
        return undefined;
      },
    });
  };
  const putRow = (row: HTMLElement, property: string) => {
    const section = sectionOf(property);
    section.insertBefore(row, section.querySelector(":scope > section.component"));
  };

  // A colour: one row, its swatch, the tags of everything that moves any channel.
  for (const [first, knob] of colours) {
    const channels = knob.channels!;
    const links = hooks.modulation.links.filter((link) => channels.includes(link.to));
    const row = el("details", "modulation colour");
    row.dataset.property = first;
    row.open = opened.has(first);
    const swatch = el("span", "swatch");
    const named = el("span", "name", knob.label);
    named.title = channels.join(", ");
    const summary = el("summary", "", el("span", "line", icon("colour", "kind"), named, swatch));
    summary.dataset.key = `summary:${first}`;
    row.append(summary);
    const groups = new Map<string, { link: Modulation; tag: ReturnType<typeof tagFor>; links: Modulation[] }>();
    for (const link of links) {
      const known = groups.get(link.group);
      if (known !== undefined) known.links.push(link);
      else groups.set(link.group, { link, tag: tagFor(link, first), links: [link] });
    }
    if (groups.size > 0) summary.append(el("div", "legend", ...[...groups.values()].map((g) => g.tag.chip)));
    const body = el("div", "channels");
    for (const channel of channels) body.append(propertyControl(channel, live.entity.patch.properties[channel]!, [el("em", "channel", channel.slice(channel.lastIndexOf(".") + 1))]).element);
    row.append(body);
    putRow(row, first);
    let shown = "";
    updates.push((now) => {
      const [l, c, h] = channels.map((channel) => now.state.values[channel] ?? 0);
      const css = `oklch(${l} ${c} ${h})`;
      if (css !== shown) swatch.style.background = shown = css;
      for (const { tag, links } of groups.values()) {
        const most = Math.max(...links.map((link) => Math.abs(now.state.links[link.link]?.contribution ?? 0)));
        const first = links[0]!;
        tag.amount.textContent = first.blend === "set" ? `${Math.round(100 * Math.min(Math.max(now.state.nodes[first.group]?.output ?? 0, 0), 1))}%` : first.blend === "mix" ? `${Math.round(100 * Math.min(most, 1))}%` : (most === 0 ? "" : `±${format(most)}`);
        tag.chip.classList.toggle("quiet", most < 1e-6);
      }
    });
  }

  for (const [property, spec] of Object.entries(live.entity.patch.properties)) {
    if (inColour.has(property)) continue;
    const links = hooks.modulation.links.filter((link) => link.to === property);
    // A component's place (x, y, scale) shows only while something moves it: Position edits where it is.
    if (Object.hasOwn(components, property.split(".")[0]!) && !labels.has(property) && links.length === 0) continue;
    const row = el("div", "modulation");
    row.dataset.property = property;
    const value = el("span", "value");
    const component = property.split(".")[0]!;
    const named = el("span", "num-name name", labels.get(property) ?? (Object.hasOwn(components, component) ? property.slice(component.length + 1) : property));
    named.title = property;
    // Its rest on a slider; what each link adds lies on the rail, and a tick shows the value now.
    const control = propertyControl(property, spec, [icon(propertyIcon(property, types.get(property)), "kind"), named, value]);
    value.title = "now";
    row.append(control.element);
    const range = spec.range;
    const segments = links.map((link) => {
      const segment = el("i", "segment");
      segment.style.background = colour(link.group);
      return segment;
    });
    control.rail.prepend(...segments);
    const chips = links.map((link) => tagFor(link, property));
    if (links.length > 0) row.append(el("div", "legend", ...chips.map((c) => c.chip)));
    putRow(row, property);

    const fraction = control.fraction;
    let shownValue = "";
    updates.push((now) => {
      const v = now.state.values[property];
      if (v === undefined) return;
      const text = v.toFixed(decimals(range));
      if (text !== shownValue) value.textContent = shownValue = text;
      // Positive contributions stack rightwards from rest, negative leftwards.
      let up = 0;
      let down = 0;
      links.forEach((link, i) => {
        const c = now.state.links[link.link]?.contribution ?? 0;
        const amount = chips[i]!;
        // An add shows what it adds; a multiply, its factor; a mix, how far toward its value.
        amount.amount.textContent =
          link.blend === "set" ? `= ${format(offsetOf(link) + c)}` : link.blend === "multiply" ? `×${format(1 + c)}` : link.blend === "mix" ? `→${format(link.toward!)} ${Math.round(100 * Math.min(Math.max(c, 0), 1))}%` : (c >= 0 ? "+" : "") + format(c);
        amount.chip.classList.toggle("quiet", Math.abs(c) < 1e-6);
        // Only adds stack on the bar; the marker shows where the rest have taken it.
        if (link.blend !== "add") {
          segments[i]!.style.width = "0";
          return;
        }
        const from = c >= 0 ? spec.rest + up : spec.rest + down + c;
        if (c >= 0) up += c;
        else down += c;
        const left = fraction(from);
        const segment = segments[i]!.style;
        segment.left = `${100 * left}%`;
        segment.width = `${100 * (fraction(from + Math.abs(c)) - left)}%`;
      });
      control.setNow(v);
    });
  }

  // Each component's behaviours, after its properties and before what hangs off it.
  for (const [component, section] of sections) {
    if (component === "") continue;
    const nested = section.querySelector(":scope > section.component");
    for (const [behaviour, use] of behavioursOn(definition, component)) {
      const card = behaviourCard(behaviour, use, context);
      section.insertBefore(card.element, nested);
      updates.push(card.update);
    }
  }
  if (loose.childElementCount > 1) container.append(loose);
  // A driver armed in the tray: every property row is a target, and a touch links it (docs/mockups/links.html, 5).
  const linking = hooks.linking;
  if (linking !== undefined) {
    container.classList.add("linking");
    for (const row of container.querySelectorAll<HTMLElement>(".modulation[data-property]")) {
      const property = row.dataset.property!;
      if (!knobOf.has(property)) continue;
      row.classList.add("link-target");
      (row.querySelector("summary") ?? row.querySelector(".num-head"))!.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const refused = linking.link(property);
        if (refused !== undefined) status.textContent = refused;
      }, { capture: true });
    }
  }
  // Learning: every property row is outlined; a tap sets it, or stops setting it.
  if (learnUse !== undefined) {
    container.classList.add("learning");
    const knobs = mappable(live, hooks.registry);
    for (const row of container.querySelectorAll<HTMLElement>(".modulation[data-property]")) {
      const knob = knobs.find((k) => k.property === row.dataset.property);
      if (knob === undefined) continue;
      row.classList.add(sets(learnUse.use, knob) ? "learned" : "learnable");
      (row.querySelector("summary") ?? row.querySelector(".num-head"))!.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const racksNow = live.racks.includes(learnUse.which) ? live.racks : [...live.racks, learnUse.which];
        const refused = hooks.change(withMapping(definition, learnUse.which, toggleTarget(learnUse.use, knob)), racksNow);
        if (refused !== undefined) status.textContent = refused;
      }, { capture: true });
    }
  } else container.classList.remove("learning");
  if (revealNext !== undefined) {
    const card = container.querySelector<HTMLElement>(`details.behaviour[data-behaviour="${CSS.escape(revealNext)}"]`);
    revealNext = undefined;
    const on = card?.closest<HTMLElement>("section.component")?.dataset.component;
    if (card !== null && drill !== undefined && on !== undefined) go({ at: "component", component: on });
    if (card !== null) requestAnimationFrame(() => reveal(card));
  }

  if (definition !== hooks.original) {
    const reset = el("button", "reset", icon("reset"), "Reset changes");
    reset.type = "button";
    reset.setAttribute("aria-label", "Reset to the definition");
    reset.addEventListener("click", () => hooks.setDefinition(hooks.original));
    reset.dataset.part = "entity";
    container.append(reset);
  }

  // What it hears: its parameters, and the scene's inputs its feeds read.
  // Sliders, and pads for gestures.
  const parameters = live.entity.exposes.parameters ?? {};
  const inputs = live.hears.map((input): [string, Range] => [input, Object.hasOwn(parameters, input) ? parameters[input]! : rangeOfInput(input)]);
  container.append(heading("param", "Inputs", undefined, "inputs"));
  const pads = el("div", "pad-row");
  container.append(pads);
  for (const [input, range] of inputs) {
    const generators = hooks.generators(input);
    const wiring = () => `${hooks.generators(input).map((g) => `${g.name} ${g.on ? "on" : "off"}`).join(", ")}`;
    const wired = generators.length === 0 ? [] : [el("span", "wired", wiring())];
    // A sound turns itself on and off: the line follows it in place, without a rebuild.
    if (wired.length > 0) updates.push(() => {
      const text = wiring();
      if (wired[0]!.textContent !== text) wired[0]!.textContent = text;
    });
    if (hooks.gestures.includes(input)) {
      const pad = el("button", "pad", icon(shapeIcon(wordOf(input)?.shape)), input);
      pad.title = wordOf(input)?.meaning ?? "";
      pad.type = "button";
      pad.setAttribute("aria-label", `${input} pad: hold to give ${input}`);
      pad.setAttribute("aria-pressed", "false");
      const shown = (down: boolean) => {
        pad.classList.toggle("down", down);
        pad.setAttribute("aria-pressed", String(down));
      };
      // Each finger holds on its own, and is let go of when it lifts anywhere:
      // the pad may be rebuilt meanwhile, by an edit, and keep the hold (38.M1, 38.L4).
      pad.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        const owner = `pad ${event.pointerId}`;
        pad.setPointerCapture(event.pointerId);
        shown(true);
        hooks.pad(input, true, owner);
        const lift = (up: PointerEvent) => {
          if (up.pointerId !== event.pointerId) return;
          window.removeEventListener("pointerup", lift, true);
          window.removeEventListener("pointercancel", lift, true);
          hooks.pad(input, false, owner);
          if (pad.isConnected) shown(false);
        };
        window.addEventListener("pointerup", lift, true);
        window.addEventListener("pointercancel", lift, true);
      });
      const keyUp = () => {
        hooks.pad(input, false, "pad key");
        shown(false);
      };
      pad.addEventListener("keydown", (event) => {
        if ((event.key !== " " && event.key !== "Enter") || event.repeat) return;
        event.preventDefault();
        shown(true);
        hooks.pad(input, true, "pad key");
      });
      pad.addEventListener("keyup", (event) => {
        if (event.key === " " || event.key === "Enter") keyUp();
      });
      pad.addEventListener("blur", keyUp);
      // A rebuilt pad, or one held some other way, shows as held.
      let showing = false;
      updates.push(() => {
        const now = hooks.held(input);
        if (now !== showing) shown((showing = now));
      });
      pads.append(el("div", "pad-cell", pad, ...wired));
      continue;
    }
    // A slider with its field: what it gives this entity while nothing else does.
    const control = numberControl({
      label: input,
      key: `input:${input}`,
      value: hooks.inputValue(input),
      scale: range,
      head: [wordLabel(input, Object.hasOwn(parameters, input), parameters[input]?.about)],
      set: (value) => {
        hooks.setInput(input, Math.min(Math.max(value, range.min), range.max));
        return undefined;
      },
    });
    container.append(control.element);
    if (wired.length > 0) container.append(el("p", "hint", ...wired));
  }
  if (pads.childElementCount === 0) pads.remove();
  else pads.title = `Or touch the ${hooks.label} in the scene; keys F holds and J taps`;

  // Events.
  container.append(heading("event", "Events", undefined, "events"));
  if (hooks.routes.length === 0) container.append(el("p", "none", "none"));
  else container.append(el("ul", "routes", ...hooks.routes.map((route) => {
    const row = el("li", "", route.text);
    if (route.live !== undefined) {
      const count = el("span", "count");
      count.title = "Live now, of how many it can have";
      row.append(" ", count);
      let shown = "";
      const read = route.live;
      updates.push(() => {
        const now = read();
        if (now !== shown) count.textContent = shown = now;
      });
    }
    return row;
  })));

  // A level at a time (ui/drill.ts): each top-level node says which level shows it.
  let current = "entity";
  for (const child of container.children as HTMLCollectionOf<HTMLElement>) {
    if (child.matches("section.component")) child.dataset.part = `component:${child.dataset.component ?? ""}`;
    else if (child.dataset.part !== undefined) current = child.dataset.part;
    else child.dataset.part = current;
  }
  if (drill !== undefined) buildTiles();
  apply();

  // Back to where the editor was.
  if (same && focused !== null) container.querySelector<HTMLElement>(`[aria-label="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  scroller.scrollTop = scroll;

  return { update: (now) => updates.forEach((update) => update(now)) };
}

/** The property with one field changed, or undefined if the result makes no sense. */
/** A property with one of its numbers changed, or why it can't be (28.4, 28.5). */
function edit(spec: Property, key: "rest" | "min" | "max", value: number): Property | string {
  if (!Number.isFinite(value)) return "not a number";
  const range = spec.range === undefined || key === "rest" ? spec.range : { ...spec.range, [key]: value };
  const rest = key === "rest" ? value : spec.rest;
  if (range !== undefined && !(range.min < range.max)) return "min must be below max";
  if (range !== undefined && (rest < range.min || rest > range.max)) return `the rest, ${rest}, must be between ${range.min} and ${range.max}`;
  return key === "rest" ? { ...spec, rest } : { ...spec, range: range! };
}

/** How far an entity may be placed from its parent or the centre, in px, so it can't be lost (30.3). */
const FARTHEST = 2000;

/** The values a scene's input takes, by its shape; 0 to 1 if the scene does not define it. */
function rangeOfInput(input: string): Range {
  const word = wordOf(input);
  return word === undefined ? { min: 0, max: 1 } : rangeOfShape(word.shape);
}
