// The inspector: the selected entity, as an editor shows it.
//
//   position    where it is, relative to its parent (or the scene's origin)
//   inputs      each input on its surface that is not given by gesture, as a
//               live slider over its declared range
//   properties  each property's value now, and its rest value and range as
//               fields; a change edits the entity's definition, which the
//               scene rebuilds while it runs
//
// It only builds the panel and reports changes; the page owns the values.

import type { Property, Range } from "../../src/core/index.ts";
import type { EntityDefinition, LiveEntity, Position } from "../../src/scene/index.ts";

export interface InspectorHooks {
  /** The inputs given by gesture, which get no slider. */
  readonly gestures: readonly string[];
  /** A slider's current value. */
  readonly inputValue: (input: string) => number;
  readonly setInput: (input: string, value: number) => void;
  /** The definition was edited: rebuild the entity from it. */
  readonly setDefinition: (definition: EntityDefinition) => void;
  /** The definition the entity started with, for the reset button. */
  readonly original: EntityDefinition;
  /** The position was edited: move the entity there. */
  readonly setPosition: (position: Position) => void;
}

export interface Inspector {
  /** Show the values the entity has now. Call once a frame while it is open. */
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

/** Fill `container` with the inspector for the entity `name`. */
export function renderInspector(container: HTMLElement, name: string, live: LiveEntity, hooks: InspectorHooks): Inspector {
  const definition = live.definition;
  container.replaceChildren();
  container.append(el("h3", "entity-name", name));

  // Position.
  container.append(el("h4", "", live.parent === undefined ? "Position (px from the centre)" : `Position (px from ${live.parent})`));
  const place = el("div", "pair");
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
  let position = live.position;
  container.append(place);

  // Inputs.
  const inputs = Object.entries(live.entity.exposes.inputs ?? {});
  const sliders = inputs.filter(([input]) => !hooks.gestures.includes(input));
  const touched = inputs.filter(([input]) => hooks.gestures.includes(input)).map(([input]) => input);
  container.append(el("h4", "", "Inputs"));
  for (const [input, range] of sliders) {
    const output = el("output", "", hooks.inputValue(input).toFixed(2));
    const slider = el("input", "");
    Object.assign(slider, { type: "range", min: String(range.min), max: String(range.max), step: String((range.max - range.min) / 100) });
    slider.value = String(hooks.inputValue(input));
    slider.addEventListener("input", () => {
      hooks.setInput(input, slider.valueAsNumber);
      output.textContent = slider.valueAsNumber.toFixed(2);
    });
    container.append(el("label", "row", el("span", "", input), slider, output));
  }
  if (touched.length > 0) container.append(el("p", "hint", `${touched.join(" and ")}: touch the ${name} (a touch taps; keep holding to hold)`));

  // Properties.
  container.append(el("h4", "", "Properties"));
  const table = el("table", "properties");
  table.append(el("tr", "", el("th", ""), el("th", "", "now"), el("th", "", "rest"), el("th", "", "min"), el("th", "", "max")));
  const nowCells = new Map<string, HTMLTableCellElement>();
  for (const [property, spec] of Object.entries(definition.properties)) {
    const field = (value: number | undefined, key: "rest" | "min" | "max") => {
      const input = el("input", "field");
      Object.assign(input, { type: "number", step: "any", inputMode: "decimal" });
      input.setAttribute("aria-label", `${property} ${key}`);
      if (value === undefined) {
        input.disabled = true;
        input.placeholder = "none";
      } else {
        input.value = String(+value.toFixed(decimals(spec.range)));
      }
      input.addEventListener("change", () => {
        const edited = edit(spec, key, input.valueAsNumber);
        input.setAttribute("aria-invalid", String(edited === undefined));
        if (edited === undefined) return;
        hooks.setDefinition({ ...definition, properties: { ...definition.properties, [property]: edited } });
      });
      return el("td", "", input);
    };
    const now = el("td", "now");
    nowCells.set(property, now);
    const head = el("th", "", property);
    head.scope = "row";
    table.append(el("tr", "", head, now, field(spec.rest, "rest"), field(spec.range?.min, "min"), field(spec.range?.max, "max")));
  }
  container.append(table);

  if (definition !== hooks.original) {
    const reset = el("button", "reset", "Reset to the definition");
    reset.type = "button";
    reset.addEventListener("click", () => hooks.setDefinition(hooks.original));
    container.append(reset);
  }

  return {
    update(current) {
      for (const [property, cell] of nowCells) {
        const value = current.state.values[property];
        cell.textContent = value === undefined ? "" : value.toFixed(decimals(definition.properties[property]?.range));
      }
    },
  };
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
