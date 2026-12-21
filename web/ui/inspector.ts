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
import { addBehaviour, behaviourCard, behavioursOn, type BehaviourContext } from "./behaviours.ts";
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
  /** The definition the entity started with, for the reset button. */
  readonly original: EntityDefinition;
  /** The position was edited: move the entity there. */
  readonly setPosition: (position: Position) => void;
  /** Where the scene first placed the entity, for Reset. */
  readonly home: Position;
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
const heading = (name: IconName, text: string, title?: string) => {
  const h = el("h4", "section-head", icon(name), text);
  if (title !== undefined) h.title = title;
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

/** What a link reads, shortened to the device or input it comes from. */
const device = (from: string) => from.split(".")[0]!;

/** The behaviour cards and add boxes open, by entity: kept across rebuilds. */
const openCards = new Map<string, Set<string>>();
/** A behaviour card to bring into view once the Inspector is next built: one just added. */
let revealNext: string | undefined;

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
  container.append(header);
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
    container.append(banner);
  }
  // Why an edit was refused, in words a phone shows (28.4).
  const status = el("p", "inspector-status");
  status.setAttribute("role", "status");
  container.append(status);
  /** A refused field shows its last value again, and the status says why. */
  const refuse = (input: HTMLInputElement, was: string, why: string) => {
    input.value = was;
    status.textContent = `${input.getAttribute("aria-label")}: ${why}`;
  };

  // Position: x and y, each with its sign inside the field, and reset.
  container.append(heading("move", "Position", live.parent === undefined ? "px from the centre" : `px from ${hooks.parentLabel ?? live.parent}`));
  const place = el("div", "xy");
  let position = live.position;
  for (const axis of ["x", "y"] as const) {
    const input = el("input", "");
    // Text with a number pattern, not a number field: the iOS decimal keypad has no minus (30.2).
    Object.assign(input, { type: "text", inputMode: "text", pattern: "-?[0-9]*\\.?[0-9]*", autocomplete: "off" });
    input.setAttribute("aria-label", `position ${axis}`);
    input.value = String(live.position[axis]);
    const set = (value: number) => {
      const was = String(position[axis]);
      if (!Number.isFinite(value)) return refuse(input, was, "not a number");
      if (Math.abs(value) > FARTHEST) return refuse(input, was, `keep it within ${FARTHEST} px`);
      status.textContent = "";
      position = { ...position, [axis]: value };
      input.value = String(value);
      hooks.setPosition(position);
    };
    input.addEventListener("change", () => set(input.value.trim() === "" ? NaN : Number(input.value)));
    // A sign button: a phone's number keys may have no minus.
    const sign = el("button", "sign", "±");
    sign.type = "button";
    sign.setAttribute("aria-label", `flip the sign of position ${axis}`);
    sign.addEventListener("click", () => set(-position[axis]));
    place.append(el("label", "field-box", el("em", "", axis), input, sign));
  }
  const home = iconButton("reset", "Reset position");
  home.addEventListener("click", () => {
    position = hooks.home;
    hooks.setPosition(position);
    place.querySelectorAll<HTMLInputElement>("input").forEach((input, i) => (input.value = String(i === 0 ? position.x : position.y)));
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
  container.append(heading("map", "Mappings"));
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
  for (const page of knobPages(live, hooks.registry)) {
    for (const knob of page.knobs) {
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
  if (Object.keys(components).length > 0) container.append(heading("entity", "Components"));
  for (const [component, use] of Object.entries(components)) {
    const kind = componentKind(use, hooks.registry);
    const section = el("section", "component");
    section.dataset.component = component;
    const head = el("h4", "component-head", icon(componentIcon(use.kind)), el("b", "", component));
    head.title = kind.about;
    section.append(head);
    // Nested under the component it hangs off.
    (use.parent !== undefined && sections.has(use.parent) ? sections.get(use.parent)! : container).append(section);
    sections.set(component, section);
  }
  const loose = el("section", "component");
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
      chip.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        mappingContext.setOpen(`map:${mapped}`, true);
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
    chip.title = `${link.from} → ${property}, from ${link.group}` + (link.blend === "add" ? "" : link.blend === "mix" ? `, mixing toward ${format(link.toward!)}` : ", multiplying");
    if (behaviour !== undefined) {
      chip.setAttribute("role", "button");
      chip.tabIndex = 0;
      chip.setAttribute("aria-label", `open ${behaviour}`);
      const go = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        showCard(behaviour);
      };
      chip.addEventListener("click", go);
      chip.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") go(event);
      });
    }
    return { chip, amount };
  };
  /** Where a mapping's link starts: its target's value at 0. */
  const offsetOf = (link: Modulation) => {
    const use = racks[link.group];
    return use !== undefined && isMapping(use) ? use.targets.find((t) => t.to === link.to)?.from ?? 0 : 0;
  };
  /** Rest and range as fields, for `property`, labelled `prefix` if there are several. */
  const fieldsFor = (property: string, spec: Property, prefix = "") => {
    const range = spec.range;
    const fields = el("div", "pair edit");
    if (prefix !== "") fields.append(el("em", "channel", prefix));
    const field = (current: number | undefined, key: "rest" | "min" | "max") => {
      const input = el("input", "field");
      Object.assign(input, { type: "number", step: "any", inputMode: "decimal" });
      input.setAttribute("aria-label", `${property} ${key}`);
      if (current === undefined) {
        input.disabled = true;
        input.placeholder = "none";
      } else {
        input.value = String(+current.toFixed(decimals(range)));
      }
      input.addEventListener("change", () => {
        const edited = edit(spec, key, input.value.trim() === "" ? NaN : input.valueAsNumber);
        if (typeof edited === "string") {
          input.setAttribute("aria-invalid", "true");
          return refuse(input, current === undefined ? "" : String(+current.toFixed(decimals(range))), edited);
        }
        input.setAttribute("aria-invalid", "false");
        // After the change has finished moving focus (Tab), so the rebuild keeps it where it went.
        setTimeout(() => hooks.setDefinition(withProperty(definition, property, edited)));
      });
      return el("label", "", el("span", "", key), input);
    };
    fields.append(field(spec.rest, "rest"), field(range?.min, "min"), field(range?.max, "max"));
    return fields;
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
    for (const channel of channels) row.append(fieldsFor(channel, live.entity.patch.properties[channel]!, channel.slice(channel.lastIndexOf(".") + 1)));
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
    const row = el("details", "modulation");
    row.dataset.property = property;
    row.open = opened.has(property);
    const value = el("span", "value");
    const component = property.split(".")[0]!;
    const named = el("span", "name", labels.get(property) ?? (Object.hasOwn(components, component) ? property.slice(component.length + 1) : property));
    named.title = property;
    const summary = el("summary", "", el("span", "line", icon(propertyIcon(property, types.get(property)), "kind"), named, value));
    summary.dataset.key = `summary:${property}`;
    row.append(summary);

    const range = spec.range;
    const bar = el("div", "bar");
    bar.setAttribute("aria-hidden", "true");
    const segments = links.map((link) => {
      const segment = el("i", "segment");
      segment.style.background = colour(link.group);
      return segment;
    });
    const marker = el("b", "marker");
    if (range !== undefined) {
      const rest = el("span", "rest");
      rest.style.left = `${(100 * (spec.rest - range.min)) / (range.max - range.min)}%`;
      bar.append(...segments, rest, marker);
      summary.append(bar);
    }
    const chips = links.map((link) => tagFor(link, property));
    if (links.length > 0) summary.append(el("div", "legend", ...chips.map((c) => c.chip)));
    row.append(fieldsFor(property, spec));
    putRow(row, property);

    const fraction = (v: number) => (range === undefined ? 0 : Math.min(Math.max((v - range.min) / (range.max - range.min), 0), 1));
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
        if (range === undefined || link.blend !== "add") {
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
      if (range !== undefined) marker.style.left = `${100 * fraction(v)}%`;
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
    section.insertBefore(addBehaviour(component, context), nested);
  }
  if (loose.childElementCount > 1) container.append(loose);
  // Learning: every property row is outlined; a tap sets it, or stops setting it.
  if (learnUse !== undefined) {
    container.classList.add("learning");
    const knobs = mappable(live, hooks.registry);
    for (const row of container.querySelectorAll<HTMLDetailsElement>("details.modulation[data-property]")) {
      const knob = knobs.find((k) => k.property === row.dataset.property);
      if (knob === undefined) continue;
      row.classList.add(sets(learnUse.use, knob) ? "learned" : "learnable");
      row.querySelector("summary")!.addEventListener("click", (event) => {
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
    if (card !== null) requestAnimationFrame(() => reveal(card));
  }

  if (definition !== hooks.original) {
    const reset = el("button", "reset", icon("reset"), "Reset changes");
    reset.type = "button";
    reset.setAttribute("aria-label", "Reset to the definition");
    reset.addEventListener("click", () => hooks.setDefinition(hooks.original));
    container.append(reset);
  }

  // What it hears: its parameters, and the scene's inputs its feeds read.
  // Sliders, and pads for gestures.
  const parameters = live.entity.exposes.parameters ?? {};
  const inputs = live.hears.map((input): [string, Range] => [input, Object.hasOwn(parameters, input) ? parameters[input]! : rangeOfInput(input)]);
  container.append(heading("param", "Inputs"));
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
    const output = el("output", "", hooks.inputValue(input).toFixed(2));
    const slider = el("input", "");
    Object.assign(slider, { type: "range", min: String(range.min), max: String(range.max), step: String((range.max - range.min) / 100) });
    slider.setAttribute("aria-label", input);
    slider.value = String(hooks.inputValue(input));
    slider.addEventListener("input", () => {
      hooks.setInput(input, slider.valueAsNumber);
      output.textContent = slider.valueAsNumber.toFixed(2);
    });
    container.append(el("label", "row", wordLabel(input, Object.hasOwn(parameters, input), parameters[input]?.about), slider, output));
    if (wired.length > 0) container.append(el("p", "hint", ...wired));
  }
  if (pads.childElementCount === 0) pads.remove();
  else pads.title = `Or touch the ${hooks.label} in the scene; keys F holds and J taps`;

  // Events.
  container.append(heading("event", "Events"));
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
