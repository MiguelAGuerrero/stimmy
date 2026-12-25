// The Inspector's Components (docs/components-plan.md, docs/mockups/components.html):
// an entity's arrangements, each a folder in the lanes, and the library to
// add from. Inside a folder:
//
//   Apply                 rows of chips (Layout, Turn, Vary, Motion, Group): a
//                         touch adds the step to the group, a lone shape or
//                         composition wrapped so it can take it (docs/stack-plan.md)
//   a use of an entry     its knobs, each a number on a slider (or its formula),
//                         Dice and Mutate, and the entry's line
//   an arrangement        its count (fixed: worked out when the scene is made),
//                         its stack of steps in order, each a card folded under
//                         its head (on or off, up, down, a bin): an entry's knobs or
//                         a set of formulas, and "only", the copies it acts on;
//                         and what each copy holds, nested
//   a shape               its kind and its properties' formulas
//
// and Open as components (written out as plain components). Remove is the bin
// on the folder's head. An
// edit rebuilds the entity from the changed definition (`change`); a slider
// changes it as it is dragged for a small group, and when it is let go of for
// a large one, since every copy is made again.

import { ARRANGEMENT_BUDGET, componentKind, isShapeMade, entryOf, guideOf, pathName, isArrangement, isHole, isEntryUse, linedBy, isMoveStep, openShape, parseFormula, sizedAsBefore, type Arrangement, type LibraryEntry, type ArrangementRoot, type EntityDefinition, type EntryUse, type Formula, type Made, type Registry, type SetStep, type ShapeMade, type Step } from "../../src/scene/index.ts";
import { entryPicture, imagePicture } from "./add-columns.ts";
import { el } from "./dom.ts";
import { componentIcon, icon } from "./icons.ts";
import { measuredRows, shownAs, type Measure, type Measuring } from "./measures.ts";
import { counted, fallbackScale, numberControl, placeScale, type NumberControl, type Scale } from "./number.ts";
import { givesRooms, applyEntry, byItself, curveOf, EMITTERS, entriesIn, entryLabel, pathsIn, shapesIn, imagesOffered, spreadsIn, formulaOf, freshName, hued, knobNumber, madeCount, movedStep, openAsComponents, repeatGroup, rollRoot, rootFor, STARTERS, starterRoot, selected, switched, withArrangement } from "./compose.ts";

export interface ComponentsContext {
  readonly definition: EntityDefinition;
  readonly registry: Registry;
  /** Rebuild the entity from this definition; a message if it was refused. */
  readonly change: (definition: EntityDefinition) => string | undefined;
  /** Say what an edit did, with Undo back to `before` if given. */
  readonly announce?: (text: string, before?: EntityDefinition) => void;
  /** Open the folder of the arrangement `name` once the Inspector is built again. */
  readonly reveal: (name: string, root: ArrangementRoot) => void;
  /** The person's own components that may go here (web/parts.ts). */
  readonly parts?: () => readonly (readonly [string, LibraryEntry])[];
  /** How many things the scene holds: a shape added over them is in a colour of its own. */
  readonly things?: () => number;
  /** The effects it may be given, each to press. */
  readonly effects?: () => HTMLElement[];
  /** Add a voice, a sound played by touch (ui/voices.ts), where one can be. */
  readonly voice?: () => void;
}

/** A component's name as a group's: without what names inside a group are read by. */
export const partName = (label: string): string => label.replace(/[.›()[\]@~"]/g, " ").replace(/\s+/g, " ").trim() || "component";

/** The line a folder's head shows: what it is and how many it made. */
export function arrangementLine(name: string, root: ArrangementRoot, definition: EntityDefinition): string {
  const made = madeCount(definition, name);
  const what = isEntryUse(root) ? root.use : isArrangement(root) ? `${typeof root.count === "number" ? root.count : root.count} copies` : "";
  return `${what} · ${made} shape${made === 1 ? "" : "s"}`;
}

/** A field for a formula: refused (and kept as it was) until it reads. */
export function formulaField(label: string, value: Formula, set: (formula: Formula) => string | undefined): HTMLElement {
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

/** How the controls are built: the library, and whether a slider changes the picture as it is dragged (a small group) or once let go. */
export interface Ui {
  readonly registry: Registry;
  readonly live: boolean;
  /** A slider's row, by what it sets (a knob, a property): given, it adds what links it (web/ui/link-rows.ts). */
  readonly row?: (key: string, control: NumberControl) => HTMLElement;
  /** The property a key sets, as the views name it: given, a value written as a formula is a value of its view like any other (web/ui/expression-view.ts). */
  readonly property?: (key: string) => string;
  /** Told the measure a row is shown in (its pixels), by what it sets: a formula on it is typed in that too. */
  readonly measured?: (key: string, measure: Measure | undefined, label: string) => void;
  /** Whether a rare property has a row here all the same: it is linked, or being linked. */
  readonly wanted?: (key: string) => boolean;
  /** What is known of the shape whose rows these are, to show its width and height in pixels (measures.ts), and what goes after them. */
  readonly measuring?: Pick<Measuring, "free" | "fitted" | "edge" | "sized">;
  readonly lock?: () => HTMLElement;
}
/** A slider as its row. */
/** A formula's field as a value of its view, like any slider's row: found by the views (web/ui/value-tiles.ts) by the property it sets. */
export function asValue(ui: Ui, key: string, field: HTMLElement): HTMLElement {
  const property = ui.property?.(key);
  if (property === undefined) return field;
  field.classList.add("num", "fx-row");
  field.dataset.property = property;
  field.querySelector(".formula-name")?.classList.add("knob-name");
  return field;
}
const rowOf = (ui: Ui, key: string, control: NumberControl) => ui.row?.(key, control) ?? control.element;

/** How a group's controls are built: live while it is small enough to make afresh as a slider moves. */
export function uiFor(definition: EntityDefinition, name: string, registry: Registry): Ui {
  return { registry, live: madeCount(definition, name) <= LIVE_UP_TO };
}

/** The most shapes a group may make and still follow a slider as it is dragged: making it again costs about half a millisecond a shape on a laptop. */
const LIVE_UP_TO = 60;

/** A row of controls for an entry's knobs, as a use gives them. */
export function knobRows(use: EntryUse, ui: Ui, set: (knobs: Record<string, Formula>) => string | undefined, path: string, without: readonly string[] = []): HTMLElement {
  const entry = entryOf(use.use, ui.registry);
  const box = el("div", "knobs");
  for (const [knob, spec] of Object.entries(entry.knobs ?? {})) {
    if (without.includes(knob)) continue;
    const now = knobNumber(entry, use.knobs, knob);
    const write = (value: Formula) => set({ ...(use.knobs ?? {}), [knob]: value });
    if (now === undefined) {
      box.append(asValue(ui, knob, formulaField(spec.label ?? knob, use.knobs![knob]!, write)));
      continue;
    }
    const control = numberControl({
      label: `${use.use} ${knob}`,
      value: now,
      scale: counted(fallbackScale(now, spec.min, spec.max), spec.whole),
      home: spec.default,
      key: `knob:${path}:${knob}`,
      head: [el("span", "knob-name", spec.label ?? knob), ...(spec.whole ? [el("span", "fixed-badge", "fixed")] : [])],
      set: (value, final) => (final || ui.live ? write(spec.whole ? Math.round(value) : +value.toFixed(3)) : undefined),
    });
    box.append(rowOf(ui, knob, control));
  }
  return box;
}

/** A small button with a word or a glyph. */
function smallButton(label: string, aria: string, then: () => void, className = "step-button"): HTMLButtonElement {
  const b = el("button", className, label);
  b.type = "button";
  b.setAttribute("aria-label", aria);
  if (className === "step-button") b.title = aria;
  b.addEventListener("click", then);
  return b;
}

/** A step's selector: every copy, one of the library's selectors with its knobs, or a formula. */
function onlyRow(step: Step, ui: Ui, set: (step: Step) => string | undefined, path: string): HTMLElement {
  const where = step.where;
  const pick = el("select", "only-pick");
  pick.setAttribute("aria-label", "Which copies it acts on");
  pick.dataset.key = `only:${path}`;
  pick.append(new Option("every copy", ""));
  for (const [name, entry] of entriesIn(ui.registry, "select")) {
    const option = new Option(name, name, false, typeof where === "object" && where.use === name);
    pick.append(option);
  }
  pick.append(new Option("a formula …", "~", false, where !== undefined && typeof where !== "object"));
  if (where === undefined) pick.value = "";
  pick.addEventListener("change", () => {
    if (pick.value === "") set(selected(step, undefined));
    else if (pick.value === "~") set(selected(step, "i % 2 == 0"));
    else set(selected(step, { use: pick.value }));
  });
  const row = el("div", "only", el("span", "only-name", "only"), pick);
  const box = el("div", "only-box", row);
  if (typeof where === "object") box.append(knobRows(where, ui.row === undefined ? ui : { ...ui, row: (key, control) => ui.row!(`only.${key}`, control) }, (knobs) => set(selected(step, { ...where, knobs })), `${path}~where`));
  else if (where !== undefined) box.append(formulaField("where", where, (formula) => set(selected(step, formula))));
  return box;
}

/** What a step does, as its head says it: its entry's group, or set or move. */
export function verbOf(step: Step, registry: Registry): string {
  if (isEntryUse(step)) {
    const group = entryOf(step.use, registry).group;
    return group === "place" ? "layout" : group;
  }
  return isMoveStep(step) ? "move" : "set";
}

/** Which steps' cards are open, by where they are, across the Inspector being built again; the last step's is open unless closed. */
const openSteps = new Map<string, boolean>();

/** One step of a stack: on or off, up, down, a bin; its knobs or formulas and which copies it acts on, folded under its head. */
export function stepRow(step: Step, ui: Ui, at: { index: number; count: number }, edit: { set: (step: Step | undefined) => string | undefined; move: (by: number) => string | undefined }, path: string, forceOpen = false): HTMLElement {
  const on = step.off !== true;
  const toggle = smallButton(on ? "on" : "off", on ? "Switch this step off" : "Switch this step on", () => edit.set(switched(step, !on)), `step-toggle${on ? " on" : ""}`);
  toggle.setAttribute("aria-pressed", String(on));
  const up = smallButton("↑", "Move this step up", () => edit.move(-1));
  up.disabled = at.index === 0;
  const down = smallButton("↓", "Move this step down", () => edit.move(1));
  down.disabled = at.index === at.count - 1;
  const remove = el("button", "icon-button", icon("trash"));
  remove.type = "button";
  remove.setAttribute("aria-label", "Remove this step");
  remove.addEventListener("click", () => edit.set(undefined));
  const name = isEntryUse(step) ? step.use : "";
  const open = forceOpen || (openSteps.get(path) ?? at.index === at.count - 1);
  const fold = el("button", "step-fold", icon("down", "sec-chev"), el("span", "step-verb", verbOf(step, ui.registry)), el("b", "", name), ...(typeof step.where === "object" ? [el("span", "step-where", step.where.use)] : step.where !== undefined ? [el("span", "step-where", "where …")] : []));
  fold.type = "button";
  fold.setAttribute("aria-expanded", String(open));
  const head = el("div", "step-head", fold, toggle, up, down, remove);
  const card = el("div", `chain-step${on ? "" : " off"}${open ? "" : " folded"}`, head);
  fold.addEventListener("click", () => {
    const now = card.classList.toggle("folded");
    openSteps.set(path, !now);
    fold.setAttribute("aria-expanded", String(!now));
  });
  if (isEntryUse(step)) {
    card.append(knobRows(step, ui, (knobs) => edit.set({ ...step, knobs }), path));
  } else if (isMoveStep(step)) {
    const body = el("div", "knobs");
    for (const [key, spec] of Object.entries(step.move)) {
      for (const field of ["amount", "period", "phase"] as const) {
        const value = spec[field];
        if (value === undefined) continue;
        body.append(formulaField(`${key} ${field}`, value, (formula) => edit.set({ ...step, move: { ...step.move, [key]: { ...spec, [field]: formula } } })));
      }
    }
    card.append(body);
  } else {
    const body = el("div", "knobs");
    const own = step as SetStep;
    for (const [key, formula] of Object.entries(own.set)) {
      body.append(formulaField(key, formula, (value) => edit.set({ ...own, set: { ...own.set, [key]: value } })));
    }
    card.append(body);
  }
  if (on) card.append(onlyRow(step, ui, (next) => edit.set(next), path));
  return card;
}

/** What a copy holds, or a root: an entry's use, an arrangement, or a shape. */
export function madeBody(made: Made, ui: Ui, set: (made: Made) => string | undefined, path: string): HTMLElement {
  if (isEntryUse(made)) {
    const looks = shapeBody(made, ui, set, path);
    if (looks !== undefined) return looks;
    return el("div", "made", el("p", "made-about", el("b", "", made.use)), knobRows(made, ui, (knobs) => set({ ...made, knobs }), path));
  }
  if (isArrangement(made)) return arrangementBody(made, ui, (a) => set(a), path);
  const shape = made as ShapeMade;
  const looks = shapeBody(shape, ui, set, path);
  if (looks !== undefined) return looks;
  const box = el("div", "made", el("p", "made-about", icon(componentIcon(shape.kind)), el("b", "", shape.kind)));
  const props = el("div", "knobs");
  for (const [key, formula] of Object.entries(shape.properties ?? {})) {
    props.append(formulaField(key, formula, (value) => set({ ...shape, properties: { ...(shape.properties ?? {}), [key]: value } })));
  }
  box.append(props);
  return box;
}

/** A property's range as a slider shows it: an angle round the circle. */
const rangeOf = (spec: { readonly type: string; readonly range?: { readonly min: number; readonly max: number } }) => spec.range ?? (spec.type === "angle" ? { min: 0, max: 360 } : { min: 0, max: 1 });

/** What a property is called on a slider: a colour's channel by its hue, lightness or chroma, and which colour when there are several. */
export function propertyLabel(key: string, spec: { readonly label?: string }, labels: Readonly<Record<string, string>>): string {
  const dot = key.lastIndexOf(".");
  if (dot > 0) {
    const channel = { l: "lightness", c: "chroma", h: "hue" }[key.slice(dot + 1)] ?? key.slice(dot + 1);
    // With one colour, or for the shape's own, its channel says it.
    return Object.keys(labels).length <= 1 || labels[key.slice(0, dot)] === "colour" ? channel : `${labels[key.slice(0, dot)] ?? key.slice(0, dot)} ${channel}`;
  }
  return spec.label ?? key;
}

/**
 * A shape held by a path's copies, edited (docs/path-plan.md, "What a copy
 * holds"): its own properties, its size, points, colour …, a slider each,
 * one edit for every copy. A library shape (petal) keeps its name while only
 * its knobs change (a property that is a knob, its size, sets the knob); a
 * change to any other property makes it a shape of its own, its values
 * written out. Undefined for what is not a shape (a composition).
 */
/** A held shape resolved: the shape its entry makes, its properties as numbers where they can be, and which of them are a knob by name (a petal's size). */
export interface ShapeOf {
  readonly shape: ShapeMade;
  readonly fromKnob: Readonly<Record<string, string>>;
  readonly kind: { readonly properties: Readonly<Record<string, { readonly type: string; readonly rest: number; readonly range?: { readonly min: number; readonly max: number }; readonly label?: string; readonly advanced?: boolean; readonly inner?: true; readonly with?: string; readonly whole?: boolean; readonly choices?: readonly string[] }>>; readonly colourLabels?: Readonly<Record<string, string>> };
}
export function shapeOf(made: Made, registry: Registry): ShapeOf | undefined {
  const opened = openShape(made, registry);
  if (opened === undefined) return undefined;
  const { shape, fromKnob } = opened;
  try {
    return { shape, fromKnob, kind: componentKind({ kind: shape.kind }, registry) as unknown as ShapeOf["kind"] };
  } catch {
    return undefined;
  }
}

/** The properties a held shape's sliders show: its kind's, the advanced left out unless wanted. */
export function shapeRowsOf(of: ShapeOf, wanted: (key: string) => boolean = () => false): { key: string; label: string; base: Formula; rest: number; range: { min: number; max: number }; whole?: boolean; choices?: readonly string[] }[] {
  const labels = of.kind.colourLabels ?? {};
  // What only goes with another shows once that one does something, or may.
  const idle = (other: string | undefined) => other !== undefined && Number(of.shape.properties?.[other] ?? of.kind.properties[other]!.rest) <= 0 && !wanted(other);
  return Object.entries(of.kind.properties)
    .filter(([key, spec]) => spec.inner !== true && ((spec.advanced !== true && !idle(spec.with)) || wanted(key)))
    .map(([key, spec]) => ({ key, label: propertyLabel(key, spec, labels), base: of.shape.properties?.[key] ?? spec.rest, rest: spec.rest, range: rangeOf(spec), ...(spec.whole === true ? { whole: true } : {}), ...(spec.choices === undefined ? {} : { choices: spec.choices }) }));
}

/** One property's slider, or its formula when it is not a number. */
function propertyRow(row: { key: string; label: string; rest: number; range: { min: number; max: number }; whole?: boolean; /** A place: it has no ends. */ open?: boolean; choices?: readonly string[]; measure?: Measure }, value: Formula, ui: Ui, write: (value: Formula) => string | undefined, key: string, head: Node[] = []): HTMLElement {
  // A formula's row is not measured (how large it comes out is not one number): it keeps the measure and the name it had as a number.
  if (typeof value === "number") ui.measured?.(row.key, row.measure, row.label);
  if (typeof value !== "number") {
    return asValue(ui, row.key, formulaField(row.label, value, (formula) => write(formula)));
  }
  const { to, from } = shownAs(row);
  const made = rowOf(ui, row.key, numberControl({
    label: row.label,
    value: to(value),
    scale: rowScale(row, value),
    home: to(row.rest),
    key,
    ...(row.choices === undefined ? {} : { choices: row.choices }),
    head: [...head, el("span", "knob-name", row.label)],
    set: (v, final) => (final || ui.live ? write(from(v)) : undefined),
  }));
  return withLock(row, made, ui);
}

/** Where a property's slider goes: a wide range (a size up to 1000) narrowed to around the value, so a small one is not jammed at the start. */
export function rowScale(row: { readonly range: { readonly min: number; readonly max: number }; readonly whole?: boolean; readonly open?: boolean; readonly measure?: Measure }, value: number): Scale {
  if (row.open === true) return placeScale(value);
  const { to } = shownAs(row);
  const [now, min, max] = [to(value), to(row.range.min), to(row.range.max)];
  const wide = max >= 500;
  return counted({ ...fallbackScale(now, min, wide ? Math.min(max, Math.max(60, Math.abs(now) * 4)) : max), ...(wide ? { loose: true } : {}) }, row.whole);
}

/** A height with what locks it to its width after it. */
export const withLock = (row: { readonly key: string; readonly measure?: Measure }, made: HTMLElement, ui: Ui): HTMLElement => (row.measure === undefined || row.key !== "tall" || ui.lock === undefined ? made : el("div", "measured", made, ui.lock()));

/** The rows of a held shape, its width and height in pixels where the panel knows how large it comes out. */
const rowsShown = (of: ShapeOf, ui: Ui) => {
  const rows: (ReturnType<typeof shapeRowsOf>[number] & { sets?: string; measure?: Measure })[] = shapeRowsOf(of, ui.wanted);
  return ui.measuring === undefined ? rows : measuredRows(rows, { ...ui.measuring, kind: componentKind({ kind: of.shape.kind }, ui.registry) });
};

/** What a body's rows write: each onto what the last one left, so two moved by one finger are both kept. */
export interface Written<T extends Made> {
  made: T;
  readonly set: (made: Made) => string | undefined;
}
export const writing = <T extends Made>(made: T, set: (made: Made) => string | undefined): Written<T> => {
  const its: Written<T> = { made, set: (next) => {
    const refused = set(next);
    if (refused === undefined) its.made = next as T;
    return refused;
  } };
  return its;
};

/** Writes a held shape's property `key`: its knob's, for a library shape that has one, else the shape written out, as large in its room as it was. */
const writer = (its: Written<EntryUse | ShapeMade>, ui: Ui, key: string) => (value: Formula): string | undefined => {
  const { made, set } = its;
  const of = shapeOf(made, ui.registry)!;
  if (isEntryUse(made) && of.fromKnob[key] !== undefined && typeof value === "number") return set({ ...made, knobs: { ...(made.knobs ?? {}), [of.fromKnob[key]!]: value } });
  return set(sizedAsBefore(made, { ...of.shape, properties: { ...(of.shape.properties ?? {}), [key]: value }, ...(made.over === undefined ? {} : { over: made.over }) }, ui.registry));
};

/**
 * A shape held by a path's copies, its base (docs/mockups/fill-groups.html, 1):
 * its own properties, size, points, colour …, a slider each, one edit for
 * every copy. A library shape (petal) keeps its name while only its knobs
 * change (a property that is a knob, its size, sets the knob); a change to
 * any other property makes it a shape of its own, its values written out,
 * its groups kept. Undefined for what is not a shape (a composition).
 */
export function shapeBody(made: EntryUse | ShapeMade, ui: Ui, set: (made: Made) => string | undefined, path: string): HTMLElement | undefined {
  const of = shapeOf(made, ui.registry);
  if (of === undefined) return undefined;
  const box = el("div", "made shape-body");
  const its = writing(made, set);
  for (const row of rowsShown(of, ui)) box.append(propertyRow(row, row.base, ui, writer(its, ui, row.sets ?? row.key), `shape:${path}/${row.key}`));
  return box;
}

/**
 * Where what a path's copies hold is in each copy, turned and scaled there, and how much of it shows: what every
 * level has (the owner, step 297: "For them to lose anything that's general to their status as a component doesn't
 * make sense"), over where the layout puts it. Kept where the engine reads it (`controlsOf`): a shape written out
 * has them among its properties, a library shape or a layout in its `path`.
 */
export function placeRows(made: ShapeMade | EntryUse | Arrangement, ui: Ui, set: (made: Made) => string | undefined, path: string, its: Written<ShapeMade | EntryUse | Arrangement> = writing(made, set)): { readonly transform: HTMLElement[]; readonly opacity: HTMLElement[] } {
  const out = { transform: [] as HTMLElement[], opacity: [] as HTMLElement[] };
  const place = ui.registry.place ?? {};
  const own = isShapeMade(made) ? made.properties ?? {} : ((made as EntryUse | Arrangement).path ?? {}) as Readonly<Record<string, Formula | undefined>>;
  for (const key of ["angle", "scale", "x", "y", "opacity"]) {
    const spec = place[key];
    if (spec === undefined) continue;
    const value = own[key] ?? spec.rest;
    const open = key === "x" || key === "y";
    const range = key === "scale" ? { min: 0, max: Math.max(2, typeof value === "number" ? 2 * value : 2) } : spec.range ?? (key === "angle" ? { min: -180, max: 180 } : { min: -100, max: 100 });
    const write = (next: Formula): string | undefined => (isShapeMade(its.made) ? its.set({ ...its.made, properties: { ...(its.made.properties ?? {}), [key]: next } }) : typeof next !== "number" ? "a number" : its.set({ ...its.made, path: { ...((its.made as EntryUse | Arrangement).path ?? {}), [key]: next } } as Made));
    (key === "opacity" ? out.opacity : out.transform).push(propertyRow({ key, label: spec.label ?? key, rest: spec.rest, range, ...(open ? { open } : {}) }, value, ui, write, `place:${path}/${key}`));
  }
  return out;
}

/**
 * A held shape's values as every level's are: its place in each copy (Transform), its form (Shape) and how it looks,
 * its opacity with it (Appearance).
 */
export function shapeSections(made: EntryUse | ShapeMade, ui: Ui, set: (made: Made) => string | undefined, path: string): { readonly transform: HTMLElement[]; readonly shape: HTMLElement[]; readonly appearance: HTMLElement[]; /** Of those, its first colour. */ readonly colour: HTMLElement[] } | undefined {
  const of = shapeOf(made, ui.registry);
  if (of === undefined) return undefined;
  const its = writing(made, set);
  const placed = placeRows(made, ui, set, path, its as Written<ShapeMade | EntryUse | Arrangement>);
  const out = { transform: placed.transform, shape: [] as HTMLElement[], appearance: [] as HTMLElement[], colour: [] as HTMLElement[] };
  let first: string | undefined;
  const sections = of.kind.properties as Readonly<Record<string, { readonly section?: string }>>;
  for (const row of rowsShown(of, ui)) {
    const line = propertyRow(row, row.base, ui, writer(its, ui, row.sets ?? row.key), `shape:${path}/${row.key}`);
    (sections[row.key]?.section === "appearance" ? out.appearance : out.shape).push(line);
    const colour = /^(.+)\.[lch]$/.exec(row.key)?.[1];
    if (colour !== undefined && colour === (first ??= colour)) out.colour.push(line);
  }
  // Its opacity after its colours.
  out.appearance.push(...placed.opacity);
  return out;
}

/**
 * A group over a held shape (docs/mockups/fill-groups.html, 2): every
 * property's slider, those the group sets marked ● with ↺ to give them
 * back, the rest dimmed, showing the base; moving a dimmed one makes the
 * group set it.
 */
export function groupBody(made: EntryUse | ShapeMade, index: number, ui: Ui, set: (made: Made) => string | undefined, path: string): HTMLElement | undefined {
  const of = shapeOf(made, ui.registry);
  const group = made.over?.[index];
  if (of === undefined || group === undefined) return undefined;
  const withSet = (next: Readonly<Record<string, Formula>>) => set({ ...made, over: made.over!.map((g, k) => (k === index ? { ...g, set: next } : g)) });
  const box = el("div", "made shape-body group-body");
  for (const row of rowsShown(of, ui)) {
    const key = row.sets ?? row.key;
    const sets = Object.hasOwn(group.set, key);
    const head: Node[] = [];
    if (sets) {
      head.push(Object.assign(el("span", "group-mark", "●"), { title: `${group.name} sets this` }));
      const back = el("button", "group-revert", "↺");
      back.type = "button";
      back.title = back.ariaLabel = `Give ${row.label} back to the base`;
      back.addEventListener("click", (event) => {
        event.stopPropagation();
        const { [key]: _gone, ...rest } = group.set;
        withSet(rest);
      });
      head.push(back);
    }
    const line = propertyRow(row, sets ? group.set[key]! : row.base, ui, (value) => withSet({ ...group.set, [key]: value }), `group:${path}/${index}/${row.key}`, head);
    if (!sets) line.classList.add("from-base");
    box.append(line);
  }
  return box;
}

/** The groups a step can come from, as the stack names them. */
export const STEP_GROUPS = [["place", "Layout"], ["turn", "Turn"], ["vary", "Vary"], ["motion", "Motion"]] as const;

/** Which held things' folders are open, by their place in the group: kept while the panel is drawn again. */
const openHolds = new Map<string, boolean>();

function arrangementBody(arrangement: Arrangement, ui: Ui, set: (a: Arrangement) => string | undefined, path: string): HTMLElement {
  const box = el("div", "made arrangement");
  // Its count: fixed, a whole number, or a formula of the knobs around it.
  if (typeof arrangement.count === "number") {
    const count = arrangement.count;
    box.append(numberControl({
      label: "count",
      value: count,
      scale: counted(fallbackScale(count, 1, Math.min(ARRANGEMENT_BUDGET, Math.max(64, count * 4))), true),
      key: `count:${path}`,
      head: [el("span", "knob-name", "count"), el("span", "fixed-badge", "fixed")],
      set: (value, final) => (final || ui.live ? set({ ...arrangement, count: Math.max(1, Math.round(value)) }) : undefined),
    }).element);
  } else box.append(formulaField("count", arrangement.count, (count) => set({ ...arrangement, count })));
  // Its steps, in order: the stack.
  const steps = arrangement.steps ?? [];
  const chain = el("div", "chain");
  steps.forEach((step, index) => {
    chain.append(stepRow(step, ui, { index, count: steps.length }, {
      set: (changed) => set({ ...arrangement, steps: changed === undefined ? steps.filter((_, i) => i !== index) : steps.map((s, i) => (i === index ? changed : s)) }),
      move: (by) => set({ ...arrangement, steps: movedStep(steps, index, by) }),
    }, `${path}/${index}`));
  });
  const add = el("select", "add-step");
  add.setAttribute("aria-label", "Add a step");
  add.append(new Option("+ step", ""));
  for (const [group, label] of STEP_GROUPS) {
    const options = el("optgroup", "");
    options.label = label;
    for (const [name, entry] of entriesIn(ui.registry, group)) if (entry.needs !== "emits" || arrangement.emits !== undefined) options.append(new Option(name, name));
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
  // Each a folder of its own, under a line from the one holding it: a nested path open, a shape folded, as it was left.
  for (const [child, inner] of Object.entries(arrangement.each)) {
    const key = `${path}>${child}`;
    const holds = el("details", "holds");
    holds.open = openHolds.get(key) ?? isArrangement(inner);
    holds.addEventListener("toggle", () => openHolds.set(key, holds.open));
    const line = isArrangement(inner) ? `${typeof inner.count === "number" ? inner.count : "…"} copies` : isEntryUse(inner) ? inner.use : isHole(inner) ? inner.slot : inner.kind;
    holds.append(el("summary", "holds-name", icon("down", "sec-chev"), icon(isArrangement(inner) ? "arrange" : "form"), el("b", "", child === "" ? "(unnamed)" : child), el("small", "", line)));
    holds.append(madeBody(inner, ui, (changed) => set({ ...arrangement, each: { ...arrangement.each, [child]: changed } }), key));
    box.append(holds);
  }
  return box;
}

/** Apply: a row of chips for each kind of step; a touch adds it to the group (a lone shape wrapped so it can take it). */
/** A layout's path in little, drawn on its chip (docs/stack-plan.md, Guides): the shape its copies follow, before it is applied. */
export function pathPreview(name: string, registry: Registry, root = { count: 12, steps: [{ use: name }], each: { dot: { kind: "disc" } } } as unknown as ArrangementRoot): SVGSVGElement | undefined {
  let lines;
  try {
    lines = guideOf(root, registry, 8);
  } catch {
    return undefined;
  }
  const points = lines.flat();
  if (points.length < 2) return undefined;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const size = Math.max(Math.max(...xs) - left, Math.max(...ys) - top, 1e-6);
  const [cx, cy] = [(Math.max(...xs) - left) / 2, (Math.max(...ys) - top) / 2];
  const at = (p: { x: number; y: number }) => `${(10 + ((p.x - left - cx) / size) * 16).toFixed(1)} ${(10 + ((p.y - top - cy) / size) * 16).toFixed(1)}`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("class", "path-preview");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", lines.map((line) => `M${line.map(at).join("L")}`).join(""));
  svg.append(path);
  return svg;
}

/** Steps whose values the Slots view gives instead, by a curve: those a group has are kept, and no more are offered. */
const BY_SLOTS = ["oval", "grow", "swell", "alternate", "hues", "fade"];

export function applyStrip(root: ArrangementRoot, ui: Ui, apply: (next: ArrangementRoot) => string | undefined, repeat: () => void, instead: (entry: string) => boolean = () => false, some = false): HTMLElement {
  const box = el("div", "apply");
  // For some of its copies (`some`): what changes each, not where they all go or what a touch plays.
  for (const [group, label] of STEP_GROUPS) {
    if (some && group !== "turn" && group !== "vary") continue;
    const row = el("div", "apply-row", el("span", "apply-name", label));
    for (const [name, entry] of entriesIn(ui.registry, group)) {
      if (!some && BY_SLOTS.includes(name)) continue;
      if (entry.needs === "rooms" && !(isArrangement(root) && givesRooms(root, ui.registry))) continue;
      if (entry.former === true || (entry.needs === "line" && linedBy(root, ui.registry) === undefined)) continue;
      if (entry.needs === "emits" && !(isArrangement(root) && root.emits !== undefined)) continue;
      const chip = smallButton(name, `${label}: ${entry.about}`, () => void (instead(name) || apply(applyEntry(root, name, ui.registry))), "chip apply-chip");
      if (group === "place") {
        const preview = pathPreview(name, ui.registry);
        if (preview !== undefined) chip.prepend(preview);
      }
      row.append(chip);
    }
    box.append(row);
  }
  if (some) return box;
  const more = el("div", "apply-row", el("span", "apply-name", "Group"), smallButton("repeat ×6", "Six of this group round a ring, each with its own steps", repeat, "chip apply-chip"));
  box.append(more);
  return box;
}

/** The inside of an arrangement's folder: Apply, its stack and what it holds, and its tools. */
export function arrangementPanel(name: string, root: ArrangementRoot, context: ComponentsContext): HTMLElement {
  const { definition, registry } = context;
  const ui: Ui = { registry, live: madeCount(definition, name) <= LIVE_UP_TO };
  const status = el("p", "inspector-status");
  status.setAttribute("role", "status");
  const apply = (next: ArrangementRoot) => {
    const refused = context.change(withArrangement(definition, name, next));
    status.textContent = refused ?? "";
    return refused;
  };
  const { parent, path, reach, ...made } = root;
  const keep = (changed: Made) => apply({ ...(changed as ArrangementRoot), ...(parent === undefined ? {} : { parent }), ...(path === undefined ? {} : { path }), ...(reach === undefined ? {} : { reach }) });
  // Its path (docs/path-plan.md): how far along it the copies sit; its place, turn and scale are its own lanes.
  const pathBox = el("div", "path-settings");
  if (Object.hasOwn(definition.components ?? {}, pathName(name))) {
    const along = path?.along ?? 0;
    const control = numberControl({
      label: `${name} along its path`,
      value: along,
      scale: { min: 0, max: 1 },
      home: 0,
      key: `along:${name}`,
      head: [el("span", "knob-name", "along")],
      set: (value, final) => {
        if (!final && !ui.live) return undefined;
        const { along: _along, ...rest } = path ?? {};
        const next = +(((value % 1) + 1) % 1).toFixed(3);
        return apply({ ...root, path: next === 0 ? rest : { ...rest, along: next } });
      },
    });
    pathBox.append(el("div", "sub-h", "Path"), control.element);
  }
  const strip = applyStrip(root, ui, (next) => {
    const refused = apply(next);
    if (refused === undefined) context.announce?.(`applied to ${name}`, definition);
    return refused;
  }, () => {
    if (apply(repeatGroup(root, registry)) === undefined) context.announce?.(`${name} repeated`, definition);
  });
  const body = madeBody(made as Made, ui, keep, name);
  const tools = el("div", "chips arrangement-tools");
  const button = (label: string, title: string, then: () => void) => {
    const b = el("button", "chip act", label);
    b.type = "button";
    b.ariaDescription = title;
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
  // Apply, the library of steps, last and folded: what is on the group comes first.
  const applying = el("details", "apply-fold");
  applying.open = openHolds.get(`apply:${name}`) ?? false;
  applying.addEventListener("toggle", () => openHolds.set(`apply:${name}`, applying.open));
  applying.append(el("summary", "add-step", "＋ Apply a step"), strip);
  // Its steps' knobs, closed until asked for, as every property is (step 222).
  const layout = el("details", "apply-fold");
  layout.open = openHolds.get(`layout:${name}`) ?? false;
  layout.addEventListener("toggle", () => openHolds.set(`layout:${name}`, layout.open));
  layout.append(el("summary", "add-step", isArrangement(root) ? "Layout" : "Look"), pathBox, body);
  return el("div", "arrangement-panel", status, layout, applying, tools);
}

/** A layout's rooms in small: side by side, one under another, a grid, or one on another. */
function roomsPicture({ use, count, columns }: { readonly use: string; readonly count: number; readonly columns?: number }): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("class", "icon rooms");
  svg.setAttribute("aria-hidden", "true");
  const [across, down] = use === "row" ? [count, 1] : use === "column" ? [1, count] : use === "cells" ? [columns ?? 3, Math.ceil(count / (columns ?? 3))] : [1, 1];
  const boxes = use === "stack"
    ? Array.from({ length: count }, (_, k) => [3 + k * 3, 3 + k * 3, 14 - (count - 1) * 3, 14 - (count - 1) * 3])
    : Array.from({ length: count }, (_, k) => [2 + (k % across) * (16 / across) + 0.75, 2 + Math.floor(k / across) * (16 / down) + 0.75, 16 / across - 1.5, 16 / down - 1.5]);
  for (const [x, y, width, height] of boxes) {
    const rect = document.createElementNS(NS, "rect");
    for (const [name, value] of Object.entries({ x, y, width, height, rx: 1 })) rect.setAttribute(name, String(value));
    svg.append(rect);
  }
  return svg;
}
/** A library entry in little, as Add shows it wherever it is offered: a layout's rooms, else what it makes. */
export function entryFace(name: string, entry: LibraryEntry, registry: Registry): SVGSVGElement {
  const picture = imagePicture(entry);
  if (picture !== undefined) return picture;
  if (entry.container !== undefined) return roomsPicture({ use: name, count: Number((rootFor(name, entry) as Arrangement).count) });
  const own = entry.group === "component";
  const face = own ? "keep" : entry.group === "shape" ? componentIcon((entry.makes as ShapeMade).kind) : "arrange";
  // One of one's own is another thing once it is changed.
  return entryPicture(own ? `${name} ${JSON.stringify(entry)}` : name, () => rootFor(name, entry), registry, icon(face));
}

/** The library to add from: one's own components, shapes, layouts that give rooms and paths (compositions were here until step 343: the owner). */
export function addPanel(context: ComponentsContext): HTMLElement {
  const { definition, registry } = context;
  const box = el("div", "add-body components-add");
  const status = el("p", "inspector-status");
  status.setAttribute("role", "status");
  box.append(status);
  const add = (entryName: string, root: ArrangementRoot, called = entryName, k = 0) => {
    const name = freshName(definition, called);
    // Marked open first: the change redraws the inspector at once.
    context.reveal(name, root);
    const refused = context.change(hued(withArrangement(definition, name, root), name, k, registry));
    if (refused !== undefined) return void (status.textContent = refused);
    context.announce?.(`${name} added`, definition);
  };
  const group = (title: string, items: HTMLElement[]) => {
    if (items.length === 0) return;
    const kind = el("section", "add-kind", el("div", "sub-h", title), el("div", "chips", ...items));
    kind.dataset.kind = title;
    box.append(kind);
  };
  const chip = (label: string, title: string, iconName: Parameters<typeof icon>[0], then: () => void, root?: () => ArrangementRoot, key = label) => {
    const b = el("button", "chip lib", root === undefined ? icon(iconName) : entryPicture(key, root, registry, icon(iconName)), el("span", "", label));
    b.type = "button";
    b.title = b.ariaLabel = label;
    b.ariaDescription = title;
    b.addEventListener("click", then);
    return b;
  };
  group("Yours", (context.parts?.() ?? []).map(([name, entry]) => chip(entry.label ?? name, entry.about, "keep", () => add(name, rootFor(name, entry), partName(entry.label ?? name)))));
  // Layouts: rooms to fill, and the designs (sunburst, mandala), each a layout whose slots shape what is put in them (the owner, step 343: they were Compositions).
  group("Layouts", [
    ...STARTERS.filter((starter) => registry.entries?.[starter.use]?.container !== undefined).map((starter) => {
      const b = chip(starter.label, registry.entries![starter.use]!.about, "arrange", () => add(starter.use, starterRoot(starter)));
      b.firstElementChild!.replaceWith(roomsPicture(starter));
      return b;
    }),
    ...entriesIn(registry, "composition").map(([name, entry]) => chip(name, entry.about, "arrange", () => add(name, rootFor(name, entry)), () => rootFor(name, entry))),
    ...spreadsIn(registry).map(([name, entry]) => chip(name, entry.about, "arrange", () => add(name, rootFor(name, entry)), () => rootFor(name, entry))),
  ]);
  group("Shapes", shapesIn(registry).map(([name, entry]) => chip(name, entry.about, componentIcon((entry.makes as ShapeMade).kind), () => add(name, byItself(rootFor(name, entry), registry), name, context.things?.() ?? 0), () => rootFor(name, entry))));
  group("Images", imagesOffered(registry).map(([name, entry]) => {
    const b = chip(entry.label!, entry.about, "image", () => add(entry.label!, byItself(rootFor(name, entry), registry), entry.label!, context.things?.() ?? 0));
    b.firstElementChild!.replaceWith(entryFace(name, entry, registry));
    return b;
  }));
  group("Emitters", EMITTERS.map(({ label, about, root }) => chip(label, about, "arrange", () => add(label, root), () => root)));
  if (context.voice !== undefined) group("Sounds", [chip("voice", "A sound played by touch", "voice", context.voice)]);
  group("Paths", pathsIn(registry).map(([name, entry]) => {
    const called = entryLabel(name, registry);
    return chip(called, entry.about, "arrange", () => add(called, curveOf(name) as ArrangementRoot), () => curveOf(name) as ArrangementRoot, `path ${name}`);
  }));
  group("Effects", context.effects?.() ?? []);
  return box;
}
