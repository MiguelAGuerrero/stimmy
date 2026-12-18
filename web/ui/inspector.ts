// The Inspector: the selected entity, after Unity's Inspector and Unreal's
// Details panel, with Bitwig's modulation display.
//
//   header      its label, its shape, and what it belongs to
//   transform   where it is, relative to its parent (or the scene's origin)
//   properties  one modulation bar each: its range, a mark at rest, a segment
//               for what each link adds now in its group's colour, and the
//               value. A legend names what drives it. Opening a row shows its
//               rest and range as fields; a change edits the entity's
//               definition, which the scene rebuilds while it runs
//   inputs      a slider for each input not given by gesture, and a pad for
//               each one that is (tap, press), with any generator on it
//   events      the routes this entity starts, read-only
//
// It only builds the panel and reports changes; the page owns the values. A
// rebuild keeps the focused field, the open rows and the scroll position, so
// an edit does not lose the editor's place (finding 28.1).

import { SHAPE_COLOURS, wordOf } from "../vocabulary.ts";
import type { Property, Range } from "../../src/core/index.ts";
import type { EntityDefinition, LiveEntity, Position } from "../../src/scene/index.ts";
import { GROUP_COLOURS, type Modulation } from "./patch-graph.ts";

export interface InspectorHooks {
  /** What the editor calls the entity, and the entity it belongs to, if any. */
  readonly label: string;
  readonly parentLabel?: string;
  /** The inputs given by gesture, which get a pad in place of a slider. */
  readonly gestures: readonly string[];
  /** A slider's current value. */
  readonly inputValue: (input: string) => number;
  readonly setInput: (input: string, value: number) => void;
  /** A pad was pressed or let go. */
  readonly pad: (input: string, down: boolean) => void;
  /** The generators wired to an input, and whether each is on. */
  readonly generators: (input: string) => readonly { name: string; on: boolean }[];
  /** The links into its properties, with the group that brought each, and the groups in order. */
  readonly modulation: { readonly groups: readonly string[]; readonly links: readonly Modulation[] };
  /** The routes this entity starts, as sentences ("excited tap → spawn ring"). */
  readonly routes: readonly string[];
  /** The definition was edited: rebuild the entity from it. */
  readonly setDefinition: (definition: EntityDefinition) => void;
  /** The definition the entity started with, for the reset button. */
  readonly original: EntityDefinition;
  /** The position was edited: move the entity there. */
  readonly setPosition: (position: Position) => void;
}

export interface Inspector {
  /** Show the values the entity has now. Call once a frame while it shows. */
  update(live: LiveEntity): void;
}

/** An element with a class (or none) and children. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

const decimals = (range: Range | undefined) => (range === undefined || range.max - range.min > 10 ? 1 : 3);

function format(value: number): string {
  const a = Math.abs(value);
  return a >= 100 ? value.toFixed(0) : a >= 10 ? value.toFixed(1) : value.toFixed(2);
}

/**
 * An input's word: its name (if `named`), its shape tagged in the shape's
 * colour, and what it is for; or "private" for an input outside the vocabulary.
 */
function wordLabel(input: string, named: boolean): HTMLElement {
  const word = wordOf(input);
  const tag = el("span", "shape", word?.shape ?? "private");
  if (word !== undefined) tag.style.color = tag.style.borderColor = SHAPE_COLOURS[word.shape];
  else tag.classList.add("private");
  const label = el("span", "word", ...(named ? [el("b", "", input), " "] : []), tag);
  label.append(el("small", "", word?.meaning ?? "only this entity's"));
  return label;
}

/** What a link reads, shortened to the device or input it comes from. */
const device = (from: string) => from.split(".")[0]!;

/** Fill `container` with the inspector for the entity `name`. */
export function renderInspector(container: HTMLElement, name: string, live: LiveEntity, hooks: InspectorHooks): Inspector {
  // Keep the editor's place across a rebuild of the same entity.
  const same = container.dataset.entity === name;
  container.dataset.entity = name;
  const active = document.activeElement;
  const focused = active instanceof HTMLElement && container.contains(active) ? active.getAttribute("aria-label") : null;
  const opened = new Set([...container.querySelectorAll<HTMLDetailsElement>("details[open]")].map((d) => d.dataset.property));
  // The panel's body scrolls, not the container it fills.
  const scroller = container.closest<HTMLElement>(".body") ?? container;
  const scroll = same ? scroller.scrollTop : 0;
  if (!same) opened.clear();

  const definition = live.definition;
  const updates: ((live: LiveEntity) => void)[] = [];
  container.replaceChildren();

  // Header.
  const header = el("div", "inspector-head");
  header.append(el("h3", "entity-name", hooks.label));
  const about = [definition.shape ?? "no shape", ...(hooks.label === name ? [] : [`“${name}” in the scene`]), ...(hooks.parentLabel === undefined ? [] : [`in ${hooks.parentLabel}`])];
  header.append(el("p", "hint", about.join(" · ")));
  container.append(header);

  // Transform.
  container.append(el("h4", "", live.parent === undefined ? "Transform (px from the centre)" : `Transform (px from ${hooks.parentLabel ?? live.parent})`));
  const place = el("div", "pair");
  let position = live.position;
  for (const axis of ["x", "y"] as const) {
    const input = el("input", "field");
    Object.assign(input, { type: "number", step: "1", inputMode: "decimal" });
    input.setAttribute("aria-label", `position ${axis}`);
    input.value = String(live.position[axis]);
    input.addEventListener("change", () => {
      const value = input.valueAsNumber;
      input.setAttribute("aria-invalid", String(!Number.isFinite(value)));
      if (!Number.isFinite(value)) return;
      position = { ...position, [axis]: value };
      hooks.setPosition(position);
    });
    place.append(el("label", "", `${axis} `, input));
  }
  container.append(place);

  // Properties, as modulation bars.
  container.append(el("h4", "", "Properties"));
  const colour = (group: string) => GROUP_COLOURS[Math.max(hooks.modulation.groups.indexOf(group), 0) % GROUP_COLOURS.length]!;
  for (const [property, spec] of Object.entries(definition.properties)) {
    const links = hooks.modulation.links.filter((link) => link.to === property);
    const row = el("details", "modulation");
    row.dataset.property = property;
    row.open = opened.has(property);
    const value = el("span", "value");
    const summary = el("summary", "", el("span", "line", el("span", "name", property), value));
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
    const legend = el("div", "legend");
    const chips = links.map((link) => {
      const amount = el("span", "");
      const chip = el("span", "chip", device(link.from), " ", amount);
      chip.style.borderColor = colour(link.group);
      chip.title = `${link.from} → ${property}, from ${link.group}`;
      legend.append(chip);
      return { chip, amount };
    });
    if (links.length > 0) summary.append(legend);

    // Rest and range, as fields.
    const fields = el("div", "pair edit");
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
        const edited = edit(spec, key, input.valueAsNumber);
        input.setAttribute("aria-invalid", String(edited === undefined));
        if (edited === undefined) return;
        // After the change has finished moving focus (Tab), so the rebuild keeps it where it went.
        setTimeout(() => hooks.setDefinition({ ...definition, properties: { ...definition.properties, [property]: edited } }));
      });
      return el("label", "", `${key} `, input);
    };
    fields.append(field(spec.rest, "rest"), field(range?.min, "min"), field(range?.max, "max"));
    row.append(fields);
    container.append(row);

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
        amount.amount.textContent = (c >= 0 ? "+" : "") + format(c);
        amount.chip.classList.toggle("quiet", Math.abs(c) < 1e-6);
        if (range === undefined) return;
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

  if (definition !== hooks.original) {
    const reset = el("button", "reset", "Reset to the definition");
    reset.type = "button";
    reset.setAttribute("aria-label", "Reset to the definition");
    reset.addEventListener("click", () => hooks.setDefinition(hooks.original));
    container.append(reset);
  }

  // Inputs: sliders, and pads for gestures.
  const inputs = Object.entries(live.entity.exposes.inputs ?? {});
  container.append(el("h4", "", "Inputs"));
  for (const [input, range] of inputs) {
    const generators = hooks.generators(input);
    const wiring = () => `← ${hooks.generators(input).map((g) => `${g.name} ${g.on ? "on" : "off"}`).join(", ")}`;
    const wired = generators.length === 0 ? [] : [el("span", "wired", wiring())];
    // A sound turns itself on and off: the line follows it in place, without a rebuild.
    if (wired.length > 0) updates.push(() => {
      const text = wiring();
      if (wired[0]!.textContent !== text) wired[0]!.textContent = text;
    });
    if (hooks.gestures.includes(input)) {
      const pad = el("button", "pad", input);
      const about = wordLabel(input, false);
      pad.type = "button";
      pad.setAttribute("aria-label", `${input} pad: hold to ${input === "note" ? "hold a note" : "hit"}`);
      const let_go = () => {
        pad.classList.remove("down");
        hooks.pad(input, false);
      };
      pad.addEventListener("pointerdown", (event) => {
        pad.setPointerCapture(event.pointerId);
        pad.classList.add("down");
        hooks.pad(input, true);
      });
      pad.addEventListener("pointerup", let_go);
      pad.addEventListener("pointercancel", let_go);
      pad.addEventListener("keydown", (event) => {
        if ((event.key !== " " && event.key !== "Enter") || event.repeat) return;
        event.preventDefault();
        pad.classList.add("down");
        hooks.pad(input, true);
      });
      pad.addEventListener("keyup", (event) => {
        if (event.key === " " || event.key === "Enter") let_go();
      });
      pad.addEventListener("blur", let_go);
      container.append(el("div", "pad-row", pad, about, ...wired));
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
    container.append(el("label", "row", wordLabel(input, true), slider, output));
    if (wired.length > 0) container.append(el("p", "hint", ...wired));
  }
  if (inputs.some(([input]) => hooks.gestures.includes(input))) container.append(el("p", "hint", `Or touch the ${hooks.label} in the scene: a touch is a hit; keep holding for a note.`));

  // Events.
  container.append(el("h4", "", "Events"));
  if (hooks.routes.length === 0) container.append(el("p", "hint", "Starts no routes."));
  else container.append(el("ul", "routes", ...hooks.routes.map((route) => el("li", "", route))));

  // Back to where the editor was.
  if (same && focused !== null) container.querySelector<HTMLElement>(`[aria-label="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  scroller.scrollTop = scroll;

  return { update: (now) => updates.forEach((update) => update(now)) };
}

/** The property with one field changed, or undefined if the result makes no sense. */
function edit(spec: Property, key: "rest" | "min" | "max", value: number): Property | undefined {
  if (!Number.isFinite(value)) return undefined;
  if (key === "rest") return { ...spec, rest: value };
  if (spec.range === undefined) return undefined;
  const range = { ...spec.range, [key]: value };
  if (!(range.min < range.max)) return undefined;
  return { ...spec, range };
}
