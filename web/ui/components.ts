// The Inspector's Components (docs/components-plan.md, docs/mockups/components.html):
// an entity's arrangements, each a folder in the lanes, and the library to
// add from. Inside a folder:
//
//   a use of an entry     its knobs, each a number on a slider (or its formula),
//                         Dice and Mutate, and the entry's line
//   an arrangement        its count (fixed: worked out when the scene is made),
//                         its steps in order, each an entry's knobs or a set of
//                         formulas, and what each copy holds, nested
//   a shape               its kind and its properties' formulas
//
// and Open as components (written out as plain components) and Remove. An
// edit rebuilds the entity from the changed definition (`change`); a slider
// changes it when it is let go of, since every copy is made again.

import { ARRANGEMENT_BUDGET, entryOf, isArrangement, isEntryUse, isSetStep, parseFormula, type Arrangement, type ArrangementRoot, type EntityDefinition, type EntryUse, type Formula, type Made, type Registry, type SetStep, type ShapeMade, type Step } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { componentIcon, icon } from "./icons.ts";
import { fallbackScale, numberControl } from "./number.ts";
import { entriesIn, formulaOf, freshName, knobNumber, madeCount, openAsComponents, rollRoot, rootFor, withArrangement } from "./compose.ts";

export interface ComponentsContext {
  readonly definition: EntityDefinition;
  readonly registry: Registry;
  /** Rebuild the entity from this definition; a message if it was refused. */
  readonly change: (definition: EntityDefinition) => string | undefined;
  /** Say what an edit did, with Undo back to `before` if given. */
  readonly announce?: (text: string, before?: EntityDefinition) => void;
  /** Open the folder of the arrangement `name` once the Inspector is built again. */
  readonly reveal: (name: string) => void;
}

/** The line a folder's head shows: what it is and how many it made. */
export function arrangementLine(name: string, root: ArrangementRoot, definition: EntityDefinition): string {
  const made = madeCount(definition, name);
  const what = isEntryUse(root) ? root.use : isArrangement(root) ? `${typeof root.count === "number" ? root.count : root.count} copies` : "";
  return `${what} · ${made} shape${made === 1 ? "" : "s"}`;
}

/** A field for a formula: refused (and kept as it was) until it reads. */
function formulaField(label: string, value: Formula, set: (formula: Formula) => string | undefined): HTMLElement {
  const input = el("input", "formula-field");
  Object.assign(input, { type: "text", value: String(value), autocomplete: "off", spellcheck: false });
  input.setAttribute("aria-label", label);
  input.dataset.key = `formula:${label}`;
  const why = el("p", "num-why");
  input.addEventListener("change", () => {
    const formula = formulaOf(input.value);
    try {
      if (typeof formula === "string") parseFormula(formula);
    } catch (error) {
      why.textContent = (error as Error).message;
      input.setAttribute("aria-invalid", "true");
      return;
    }
    const refused = set(formula);
    why.textContent = refused ?? "";
    if (refused === undefined) input.removeAttribute("aria-invalid");
    else input.setAttribute("aria-invalid", "true");
  });
  return el("label", "formula", el("span", "formula-name", label), input, why);
}

/** A row of controls for an entry's knobs, as a use gives them. */
function knobRows(use: EntryUse, registry: Registry, set: (knobs: Record<string, Formula>) => string | undefined, path: string): HTMLElement {
  const entry = entryOf(use.use, registry);
  const box = el("div", "knobs");
  for (const [knob, spec] of Object.entries(entry.knobs ?? {})) {
    const now = knobNumber(entry, use.knobs, knob);
    const write = (value: Formula) => set({ ...(use.knobs ?? {}), [knob]: value });
    if (now === undefined) {
      box.append(formulaField(knob, use.knobs![knob]!, write));
      continue;
    }
    const control = numberControl({
      label: `${use.use} ${knob}`,
      value: now,
      scale: fallbackScale(now, spec.min, spec.max),
      home: spec.default,
      key: `knob:${path}:${knob}`,
      head: [el("span", "knob-name", spec.label ?? knob), ...(spec.whole ? [el("span", "fixed-badge", "fixed")] : [])],
      set: (value, final) => (final ? write(spec.whole ? Math.round(value) : +value.toFixed(3)) : undefined),
    });
    if (spec.about !== undefined) control.element.title = spec.about;
    box.append(control.element);
  }
  return box;
}

/** One step of a chain: an entry's knobs, or its formulas; and ✕. */
function stepRow(step: Step, registry: Registry, set: (step: Step | undefined) => string | undefined, path: string): HTMLElement {
  const remove = el("button", "icon-button", icon("x"));
  remove.type = "button";
  remove.setAttribute("aria-label", "Remove this step");
  remove.addEventListener("click", () => set(undefined));
  if (isEntryUse(step)) {
    const entry = entryOf(step.use, registry);
    const head = el("div", "step-head", el("span", "step-verb", entry.group), el("b", "", step.use), el("span", "grow"), remove);
    head.title = entry.about;
    return el("div", "chain-step", head, knobRows(step, registry, (knobs) => set({ ...step, knobs }), path));
  }
  const head = el("div", "step-head", el("span", "step-verb", "set"), el("span", "grow"), remove);
  const body = el("div", "knobs");
  for (const [key, formula] of Object.entries((step as SetStep).set)) {
    body.append(formulaField(key, formula, (value) => set({ ...(step as SetStep), set: { ...(step as SetStep).set, [key]: value } })));
  }
  return el("div", "chain-step", head, body);
}

/** What a copy holds, or a root: an entry's use, an arrangement, or a shape. */
function madeBody(made: Made, registry: Registry, set: (made: Made) => string | undefined, path: string): HTMLElement {
  if (isEntryUse(made)) {
    const entry = entryOf(made.use, registry);
    return el("div", "made", el("p", "made-about", el("b", "", made.use), ` ${entry.about}`), knobRows(made, registry, (knobs) => set({ ...made, knobs }), path));
  }
  if (isArrangement(made)) return arrangementBody(made, registry, (a) => set(a), path);
  const shape = made as ShapeMade;
  const box = el("div", "made", el("p", "made-about", icon(componentIcon(shape.kind)), el("b", "", shape.kind)));
  const props = el("div", "knobs");
  for (const [key, formula] of Object.entries(shape.properties ?? {})) {
    props.append(formulaField(key, formula, (value) => set({ ...shape, properties: { ...(shape.properties ?? {}), [key]: value } })));
  }
  box.append(props);
  return box;
}

function arrangementBody(arrangement: Arrangement, registry: Registry, set: (a: Arrangement) => string | undefined, path: string): HTMLElement {
  const box = el("div", "made arrangement");
  // Its count: fixed, a whole number, or a formula of the knobs around it.
  if (typeof arrangement.count === "number") {
    const count = arrangement.count;
    box.append(numberControl({
      label: "count",
      value: count,
      scale: fallbackScale(count, 1, Math.min(ARRANGEMENT_BUDGET, Math.max(64, count * 4))),
      key: `count:${path}`,
      head: [el("span", "knob-name", "count"), el("span", "fixed-badge", "fixed")],
      set: (value, final) => (final ? set({ ...arrangement, count: Math.max(1, Math.round(value)) }) : undefined),
    }).element);
  } else box.append(formulaField("count", arrangement.count, (count) => set({ ...arrangement, count })));
  // Its steps, in order, and one more from the library.
  const steps = arrangement.steps ?? [];
  const chain = el("div", "chain");
  steps.forEach((step, index) => {
    chain.append(stepRow(step, registry, (changed) => {
      const next = changed === undefined ? steps.filter((_, i) => i !== index) : steps.map((s, i) => (i === index ? changed : s));
      return set({ ...arrangement, steps: next });
    }, `${path}/${index}`));
  });
  const add = el("select", "add-step");
  add.setAttribute("aria-label", "Add a step");
  add.append(new Option("+ step", ""));
  for (const group of ["place", "turn", "vary"] as const) {
    const options = el("optgroup", "");
    options.label = group[0]!.toUpperCase() + group.slice(1);
    for (const [name] of entriesIn(registry, group)) options.append(new Option(name, name));
    add.append(options);
  }
  add.addEventListener("change", () => {
    if (add.value === "") return;
    set({ ...arrangement, steps: [...steps, { use: add.value }] });
  });
  chain.append(add);
  box.append(el("div", "sub-h", "Steps"), chain);
  // What each copy holds.
  box.append(el("div", "sub-h", "Each copy holds"));
  for (const [child, inner] of Object.entries(arrangement.each)) {
    const holds = el("div", "holds", el("div", "holds-name", icon(isArrangement(inner) ? "arrange" : "form"), el("b", "", child === "" ? "(unnamed)" : child)));
    holds.append(madeBody(inner, registry, (changed) => set({ ...arrangement, each: { ...arrangement.each, [child]: changed } }), `${path}>${child}`));
    box.append(holds);
  }
  return box;
}

/** The inside of an arrangement's folder: what it is, its controls, and its tools. */
export function arrangementPanel(name: string, root: ArrangementRoot, context: ComponentsContext): HTMLElement {
  const { definition, registry } = context;
  const status = el("p", "inspector-status");
  status.setAttribute("role", "status");
  const apply = (next: ArrangementRoot) => {
    const refused = context.change(withArrangement(definition, name, next));
    status.textContent = refused ?? "";
    return refused;
  };
  const { parent, layer, ...made } = root;
  const keep = (changed: Made) => apply({ ...(changed as ArrangementRoot), ...(parent === undefined ? {} : { parent }), ...(layer === undefined ? {} : { layer }) });
  const body = madeBody(made as Made, registry, keep, name);
  const tools = el("div", "chips arrangement-tools");
  const button = (label: string, title: string, then: () => void) => {
    const b = el("button", "chip act", label);
    b.type = "button";
    b.title = title;
    b.addEventListener("click", then);
    tools.append(b);
  };
  if (isEntryUse(root)) {
    button("⚄ Dice", "Every knob rolled within its range", () => apply(rollRoot(root, registry, 1, Math.random)));
    button("≈ Mutate", "Every knob nudged a little", () => apply(rollRoot(root, registry, 0.12, Math.random)));
  }
  button("Open as components", "Write what it made out as plain components, each changed by itself; the arrangement goes", () => {
    const refused = context.change(openAsComponents(definition, name));
    if (refused !== undefined) status.textContent = refused;
    else context.announce?.(`${name} opened as ${madeCount(definition, name)} components`, definition);
  });
  button("Remove", "Take it away, and what it made", () => {
    const refused = context.change(withArrangement(definition, name, undefined));
    if (refused !== undefined) status.textContent = refused;
    else context.announce?.(`${name} removed`, definition);
  });
  return el("div", "arrangement-panel", status, body, tools);
}

/** The library to add from: shapes, arrangements (a place entry's copies) and compositions. */
export function addPanel(context: ComponentsContext): HTMLElement {
  const { definition, registry } = context;
  const box = el("div", "add-body components-add");
  const status = el("p", "inspector-status");
  status.setAttribute("role", "status");
  box.append(status);
  const add = (entryName: string, root: ArrangementRoot) => {
    const name = freshName(definition, entryName);
    // Marked open first: the change redraws the inspector at once.
    context.reveal(name);
    const refused = context.change(withArrangement(definition, name, root));
    if (refused !== undefined) return void (status.textContent = refused);
    context.announce?.(`${name} added`, definition);
  };
  const group = (title: string, items: HTMLElement[]) => {
    if (items.length > 0) box.append(el("div", "sub-h", title), el("div", "chips", ...items));
  };
  const chip = (label: string, title: string, iconName: Parameters<typeof icon>[0], then: () => void) => {
    const b = el("button", "chip lib", icon(iconName), label);
    b.type = "button";
    b.title = title;
    b.addEventListener("click", then);
    return b;
  };
  group("Shapes", entriesIn(registry, "shape").map(([name, entry]) => chip(name, entry.about, "form", () => add(name, rootFor(name, entry)))));
  group("Arrangements", entriesIn(registry, "place").map(([name, entry]) => chip(name, `12 dots, ${entry.about}`, "arrange", () => add(name, rootFor(name, entry)))));
  group("Compositions", entriesIn(registry, "composition").map(([name, entry]) => chip(name, entry.about, "arrange", () => add(name, rootFor(name, entry)))));
  return box;
}
