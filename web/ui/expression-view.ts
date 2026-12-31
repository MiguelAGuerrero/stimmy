// A value's one formula (docs/mockups/one-expression.html), as rows and as
// text, the same thing either way:
//
//   the row        its number, its slider, and the button that adds a part
//   a part         what is added, by how much: a motion linked to it, or what
//                  each copy reads (a wave along them); its name opens its
//                  settings, what plays it, what multiplies it, a name of its own
//   the picture    what each copy has now
//   the line       all of it written; touched, it is typed in, every name known
//                  one unit, boxed. The field and what it comes to stay at the
//                  top while what may be put in scrolls under them: a row each
//                  for the properties, inputs, copies, motions and maths, or
//                  while a word is typed, what it could become
//   what it is     its result in its own unit, and how fast that is changing
//
// What is typed is kept as it is typed while it can be worked out (the scene
// follows), and whatever cannot is said under the field and not kept. What is
// written where is web/ui/expression-edits.ts.

import { componentProperties, CONSTANTS, formulaOf, FUNCTIONS, playedInput, readFunction, writtenFunction, type BehaviourUse, type EntityDefinition, type Json, type OwnFunction, type Registry, type Sense } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { calledPart, callOfUse, EVENT_INPUTS, expressionOf, isNamed, movesInside, racksByWord, shapedAs, shapedText, withBase, withPart, type Expression, type Part, type Shaped, type Value } from "./expression-edits.ts";
import { across, formulaAt, isCurve, inserted, keptAs, shownAs, type Shown, motionNames, namesAt, sentText, tidied, withFunction, type FormulaAt, type Named } from "./formula-edits.ts";
import { inUnit, isSeconds, meantBy, Pace, paceSaid, rangeOf, unitOf, type Unit } from "./formula-units.ts";
import { icon, type IconName } from "./icons.ts";
import { linkedRow, type Picking, type RowLinks } from "./link-rows.ts";
import { amountScale, fallbackScale, numberControl } from "./number.ts";
import { amountMost } from "./links.ts";
import { reveal } from "./shell.ts";

export interface ExpressionHooks {
  readonly registry: Registry;
  /** The value `property`, as it is; undefined for what is none. */
  readonly value: (property: string, measure?: Shown) => Value | undefined;
  /** Write it whole; what it says is why it was refused. */
  readonly write: (value: Value, text: string) => string | undefined;
  /** Change a motion of the entity where it is. */
  readonly motion: (rack: string, change: (use: BehaviourUse) => BehaviourUse) => string | undefined;
  /** Name the motion of factor `f` of part `k`, or name it anew; without a name again where `name` is undefined. */
  readonly named: (value: Value, k: number, f: number, then: (name: string) => void) => void;
  readonly unname: (rack: string) => string | undefined;
  /** All a motion's settings, where they are a level of their own. */
  readonly open: (rack: string) => void;
  /** What could be added to a value, or multiply a part of it (`timesKey`), to put under its row. */
  readonly strip: (key: string) => HTMLElement;
  /** Seconds the scene has run: a speed is told by it. */
  readonly clock: () => number;
  readonly look: (behaviour: string) => { readonly icon: IconName; readonly colour: string };
  /** Keep an edit of the group's functions. */
  readonly change: (definition: EntityDefinition) => string | undefined;
  /** The formulas of the scene's own, and the library's it has none of. */
  readonly formulas: {
    readonly scene: () => readonly { readonly name: string; readonly fn: OwnFunction; readonly publish: boolean; readonly update: boolean }[];
    readonly library: () => readonly { readonly name: string; readonly fn: OwnFunction }[];
    /** Make `was` (none, a new one) `next` (none, taken away); why not. */
    readonly change: (was: string | undefined, next?: { readonly name: string; readonly fn: OwnFunction }) => string | undefined;
    readonly publish: (name: string) => void;
    readonly update: (name: string) => void;
    /** Take one out of the library. */
    readonly forget: (name: string) => void;
  };
  /** The field is being typed in, or no longer: nothing around it is drawn again meanwhile. */
  readonly typing: (on: boolean) => void;
  /** Draw the view again, where it is. */
  readonly again: () => void;
}

/** What names a part as something to be multiplied, where a property is named. */
export const timesKey = (property: string, k: number): string => `${property}\n×${k}`;
export const timesOf = (key: string): { readonly property: string; readonly k: number } | undefined => {
  const [, property, k] = /^(.*)\n×(\d+)$/s.exec(key) ?? [];
  return property === undefined ? undefined : { property, k: Number(k) };
};

/** The formula `property` is written as, for its tile; undefined for a number and what is linked to it, which the tile says by itself. */
export function formulaText(definition: EntityDefinition, property: string, registry: Registry, measure?: Shown): string | undefined {
  const written = formulaAt(definition, property, registry)?.written;
  return typeof written === "string" ? String(shownAs(written, measure)) : undefined;
}

/** The value being typed in, and the part whose settings are open. */
let writing: string | undefined;
let opened: { readonly property: string; readonly part: string } | undefined;
/** A formula of one's own that was not changed as asked: its line as it was typed, and why, until something is. */
let refusedFormula: { readonly name: string; readonly line: string; readonly why: string } | undefined;

/** Whether `property` is of every copy, each with its own: the scene then shows them all. */
export const asFormula = (definition: EntityDefinition, property: string | undefined, registry: Registry): boolean => property !== undefined && (writing === property || formulaText(definition, property, registry) !== undefined);

/** What a value's view is made of: its rows, what is under them, whether it is a number alone, and how it follows the scene. */
export interface ExpressionView {
  readonly element: HTMLElement;
  readonly under: readonly HTMLElement[];
  readonly plain: boolean;
  readonly pictured: boolean;
  readonly now: (values: Readonly<Record<string, number>>) => void;
}

const COPY = "#f1d36a";
const WAVES: Readonly<Record<string, number>> = { sin: 2 * Math.PI, cos: 2 * Math.PI, tan: 1.2, wave: 2, tri: 2, saw: 2, pulse: 2, abs: 1, sqrt: 1, fract: 2, floor: 3 };
const KEYS = ["sin", "cos", "tan", "wave", "tri", "saw", "pulse", "abs", "sqrt", "fract", "floor", "hash", "pow", "mix", "clamp", "min", "max", "step"];
const WORD = /[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*/;

/** A small curve of `fn` from 0 to `to`. */
function sketch(fn: (x: number) => number, to: number, colour: string): HTMLCanvasElement {
  const canvas = el("canvas", "");
  [canvas.width, canvas.height] = [76, 36];
  const pen = canvas.getContext("2d");
  if (pen === null) return canvas;
  const values = Array.from({ length: 39 }, (_, k) => fn((k / 38) * to)).map((v) => (Number.isFinite(v) ? Math.max(-4, Math.min(4, v)) : 0));
  const [low, high] = [Math.min(...values), Math.max(...values)];
  pen.strokeStyle = colour;
  pen.lineWidth = 2;
  pen.beginPath();
  values.forEach((v, k) => pen[k === 0 ? "moveTo" : "lineTo"](k * 2, 32 - ((v - low) / (high - low || 1)) * 28));
  pen.stroke();
  return canvas;
}

/** Each word of `text` that is known boxed in its colour, the rest as it is. */
function boxed(text: string, known: ReadonlyMap<string, Named>): Node[] {
  return text.split(new RegExp(`(${WORD.source})`)).map((part, k) => (k % 2 === 1 && known.has(part) ? el("b", `fx-${known.get(part)!.of}`, part) : document.createTextNode(part)));
}

/** Every name that may be written in `value`. */
function namesOf(value: Value, registry: Registry): Named[] {
  const own = value.at === undefined ? Object.keys(CONSTANTS).map((name): Named => ({ name, of: "constant" })) : namesAt(value.at);
  const events = Object.keys(EVENT_INPUTS).filter((name) => !own.some((one) => one.name === name)).map((name): Named => ({ name, of: "scene" }));
  const racks = value.knob === undefined ? [] : [...racksByWord(value).keys()].filter((name) => !own.some((one) => one.name === name)).map((name): Named => ({ name, of: "named" }));
  // A square wave is `pulse` too: the motion is offered, and a tap or a hold given to it makes it one.
  const motions = value.knob === undefined && !movesInside(value) ? [] : motionNames(registry);
  const has = new Set(motions.map(({ name }) => name));
  return [...own.filter(({ name }) => !has.has(name)), ...events, ...racks, ...motions];
}

/** The view of the value `property`, with `plain` its number's row as it is anywhere; undefined for what is no value of its own. */
export function expressionView(hooks: ExpressionHooks, property: string, plain: HTMLElement, links: RowLinks, picking: Picking, measure?: Shown): ExpressionView | undefined {
  const value = hooks.value(property, measure);
  if (value === undefined) return undefined;
  const expression = expressionOf(value);
  // Named as its row is: a circle's size is its width there.
  const label = measure?.label ?? (plain.querySelector(".knob-name")?.textContent?.trim() || value.at?.label || property.slice(property.lastIndexOf(".") + 1));
  if (writing !== undefined && writing !== property) writing = undefined;
  const picture = value.at === undefined ? undefined : pictureOf(hooks, value, label);
  if (writing === property) {
    const { element, now } = fieldOf(hooks, value, expression, label, picture);
    return { element, under: [], plain: false, pictured: picture !== undefined, now };
  }
  const { parts } = expression;
  const { element, moving } = rowsOf(hooks, value, expression, label, plain, links, picking);
  const known = new Map(namesOf(value, hooks.registry).map((named) => [named.name, named]));
  const line = el("button", "fx-line", el("span", "", el("i", "", `${label} = `), ...boxed(String(expression.text), known)), icon("edit"));
  line.type = "button";
  line.setAttribute("aria-label", `Write ${label}: ${expression.text}`);
  line.addEventListener("click", () => {
    writing = property;
    refusedFormula = undefined;
    hooks.again();
  });
  const pictured = picture !== undefined && picture.many && parts.length > 0;
  if (pictured) picture.draw(expression.text);
  // What is only a number says so in its own row.
  const result = parts.length === 0 && typeof value.at?.written !== "string" ? undefined : resultOf(hooks, value, label);
  return { element, under: [...(pictured ? [picture.element] : []), line, ...(result === undefined ? [] : [result.element])], plain: parts.length === 0, pictured, now: (values) => {
    if (pictured) picture.now(values);
    result?.now(values);
    moving?.();
  } };
}

/** Its rows: the number, then a row for each part. */
function rowsOf(hooks: ExpressionHooks, value: Value, expression: Expression, label: string, plain: HTMLElement, links: RowLinks, picking: Picking): { readonly element: HTMLElement; readonly moving?: () => void } {
  const { registry } = hooks;
  const { property, knob, measure } = value;
  const { base, parts } = expression;
  const why = el("p", "num-why");
  const write = (text: string | number) => {
    const refused = hooks.write(value, String(text));
    why.textContent = refused ?? "";
    return refused;
  };
  const ends = knob?.min !== undefined && knob.max !== undefined && measure === undefined ? { min: Math.min(knob.min, base), max: Math.max(knob.max, base) } : { ...fallbackScale(base, Math.min(0, 2 * base)), most: 1000 };
  let box = plain;
  let moving: (() => void) | undefined;
  if (typeof value.at?.written === "string") {
    // Its number is the one in what is written.
    const control = numberControl({ label, key: `expression:${property}`, value: base, scale: ends, head: [el("span", "knob-name", label)], set: (next, final) => (final ? write(withBase(expression, +next.toFixed(4))) : undefined) });
    if (links.has(property)) {
      const linked = linkedRow(property, label, control, links, picking, false);
      box = linked.element;
      moving = () => linked.now?.(NaN);
    } else box = control.element;
  }
  if (!box.classList.contains("linked-row")) {
    const row = box;
    box = el("div", "linked-row", row);
    box.dataset.property = property;
  }
  box.append(why);
  const row = box.querySelector<HTMLElement>(":scope > .num")!;
  // A layout's own number has no button of links: what can be added to it is asked for the same way.
  if (row.querySelector(":scope > .row-link") === null && value.at !== undefined && value.at.scene.length + value.at.words.length > 0) {
    const open = picking.property === property;
    const button = el("button", "row-link", icon("link"));
    button.type = "button";
    button.setAttribute("aria-label", `Link ${label}`);
    button.setAttribute("aria-expanded", String(open));
    button.addEventListener("click", () => picking.set(open ? undefined : property));
    row.append(button);
    if (open) row.after(el("div", "row-pick", hooks.strip(property)));
  }
  const span = Math.max(1, Math.abs(base), ends.max - ends.min, ...parts.map(({ amount }) => 1.5 * Math.abs(amount)));
  const most = knob === undefined ? undefined : Math.max(span, amountMost(knob) * (measure === undefined ? 1 : Math.abs(measure.per)));
  parts.forEach((part, k) => {
    const { name, by } = calledPart(part, registry);
    const id = part.rack ?? `${k}`;
    const open = opened?.property === property && opened.part === id;
    let line: HTMLElement;
    let named: HTMLElement;
    const linked = part.rack === undefined ? undefined : [...box.querySelectorAll<HTMLElement>(":scope > .row-tag")].find((one) => one.dataset.tag === part.rack);
    if (part.rack !== undefined && linked === undefined) return;
    if (linked !== undefined) {
      line = linked;
      named = line.querySelector<HTMLElement>(".row-tag-name") ?? el("span", "");
      // One nobody named is called what it is, as in the line.
      const use = value.definition.racks![part.rack!] as BehaviourUse;
      if (!isNamed(part.rack!, use, registry)) named.querySelector("span")?.replaceChildren(registry.expressions?.[use.behaviour]?.label ?? use.behaviour);
    } else {
      const look = lookOf(hooks, part);
      named = el("button", "row-tag-name", icon(look.icon), el("span", "", name));
      (named as HTMLButtonElement).type = "button";
      const amount = numberControl({
        label: `${name} on ${label}`, key: `expression-amount:${k}:${property}`, value: part.amount, scale: amountScale(span, most), zero: true, head: [named],
        set: (next, final) => (final ? write(withPart(expression, k, { ...part, amount: +next.toFixed(4) })) : undefined),
      });
      line = amount.element;
      const cut = el("button", "row-link cut", icon("unlink"));
      cut.type = "button";
      cut.setAttribute("aria-label", `Remove ${name} from ${label}`);
      cut.addEventListener("click", () => void write(withPart(expression, k, undefined)));
      line.append(cut);
      line.classList.add("row-tag", "row-part");
      line.style.setProperty("--c", look.colour);
      why.before(line);
    }
    named.setAttribute("aria-label", `Open ${name}`);
    named.setAttribute("aria-expanded", String(open));
    // What plays each of its inputs is under it, to be chosen (web/ui/link-rows.ts).
    const inputs = linked !== undefined && line.nextElementSibling?.classList.contains("row-inputs") === true ? line.nextElementSibling : undefined;
    // Where there is no room for that, it is said beside its name, which opens it.
    const said = inputs === undefined ? playedBy(value, part, by) : [...inputs.querySelectorAll(".row-by .focus-chip > span")].map((one) => one.textContent).join(", ");
    named.querySelector("span")?.append(el("small", inputs === undefined ? "" : "said-under", said));
    // Its settings unfold here, rather than on a level of their own.
    named.addEventListener("click", (event) => {
      event.stopImmediatePropagation();
      opened = open ? undefined : { property, part: id };
      // What else could move it is put away: they would be over its settings.
      if (picking.property === property) picking.set(undefined);
      hooks.again();
    }, { capture: true });
    if (open) {
      const settings = settingsOf(hooks, value, expression, k, label, picking, write, inputs !== undefined);
      settings.style.setProperty("--c", line.style.getPropertyValue("--c"));
      let above: Element = inputs ?? line;
      if (above.nextElementSibling?.classList.contains("row-over") === true) above = above.nextElementSibling;
      above.after(settings);
    }
  });
  return { element: box, ...(moving === undefined ? {} : { moving }) };
}
/** What plays a part, in a word or two. */
function playedBy({ definition, registry }: Value, part: Part, by: string): string {
  const use = part.rack === undefined ? undefined : (definition.racks?.[part.rack] as BehaviourUse | undefined);
  if (use === undefined) return by;
  const one = registry.expressions?.[use.behaviour];
  const from = use.in?.[(one === undefined ? undefined : playedInput(one)) ?? ""];
  if (typeof from !== "string") return "by itself";
  return Object.keys(EVENT_INPUTS).find((word) => EVENT_INPUTS[word] === from) ?? formulaOf(from) ?? from.split(/ of sound |[./]/)[0]!;
}
/** A part's picture and colour: its motion's, or that of what a copy reads. */
function lookOf(hooks: ExpressionHooks, { factors }: Part): { readonly icon: IconName; readonly colour: string } {
  for (const text of factors) {
    const shaped = shapedAs(text, hooks.registry);
    if (shaped.is === "motion") return hooks.look(shaped.behaviour);
  }
  return { icon: "arrange", colour: COPY };
}

/** The settings of part `k`, each thing multiplied in it in turn; `chosen`, what plays its motion is chosen over them. */
function settingsOf(hooks: ExpressionHooks, value: Value, expression: Expression, k: number, label: string, picking: Picking, write: (text: string | number) => string | undefined, chosen: boolean): HTMLElement {
  const { registry } = hooks;
  const part = expression.parts[k]!;
  const { rack } = part;
  const box = el("div", "fx-open");
  const put = (f: number, text: string | undefined) => write(withPart(expression, k, { amount: part.amount, factors: part.factors.flatMap((one, i) => (i !== f ? [one] : text === undefined ? [] : [text])) }));
  const button = (text: string, press: () => void, className = "focus-chip") => {
    const b = el("button", className, text);
    b.type = "button";
    b.addEventListener("click", press);
    return b;
  };
  const acts = el("div", "fx-acts");
  part.factors.forEach((text, f) => {
    const words = racksByWord(value);
    const named = rack ?? words.get(text);
    const use = named === undefined ? undefined : (value.definition.racks?.[named] as BehaviourUse | undefined);
    const shaped: Shaped = use === undefined ? shapedAs(text, registry) : { is: "motion", behaviour: use.behaviour, by: undefined, named: {} };
    if (f > 0) {
      const cut = button("", () => void put(f, undefined), "row-link cut");
      cut.append(icon("unlink"));
      cut.setAttribute("aria-label", `No longer times ${calledPart({ amount: 1, factors: [text] }, registry).name}`);
      box.append(el("div", "fx-times", el("span", "", `× ${named !== undefined && rack === undefined ? text : calledPart({ amount: 1, factors: [text] }, registry).name}`), cut));
    }
    if (shaped.is === "wave") {
      box.append(numberControl({ label: `${shaped.fn} on ${label}: times`, key: `expression-times:${k}:${f}`, value: shaped.times, scale: { min: 0, max: Math.max(12, 2 * shaped.times), loose: true, most: 200 }, home: 1, head: [el("span", "knob-name", "repeats")], set: (next, final) => (final ? put(f, shapedText({ ...shaped, times: next }, registry)) : undefined) }).element);
      return;
    }
    if (shaped.is !== "motion") return;
    const one = registry.expressions![shaped.behaviour]!;
    const port = playedInput(one);
    if (port !== undefined && !(chosen && use !== undefined && use === value.definition.racks?.[rack ?? ""]) && !(typeof one.takes?.[port] === "number" && use?.in?.[port] === undefined && shaped.by === undefined)) {
      const now = use === undefined ? shaped.by : Object.keys(EVENT_INPUTS).find((word) => EVENT_INPUTS[word] === use.in?.[port]);
      const near = value.at?.scene.includes("near") === true && (use === undefined || (rack !== undefined && callOfUse(use, registry) !== undefined && !words.has(text)));
      const chips = el("div", "fx-by scroll-x", ...[...Object.keys(EVENT_INPUTS), ...(near ? ["near"] : [])].map((word) => {
        const chip = button(word, () => {
          if (use !== undefined && word !== "near") return void hooks.motion(named!, (was) => ({ ...was, in: { ...was.in, [port]: EVENT_INPUTS[word]! } }));
          const called: Shaped = use === undefined ? shaped : shapedAs(text, registry);
          if (called.is === "motion") void put(f, shapedText({ ...called, by: word }, registry));
        });
        chip.setAttribute("aria-pressed", String(word === now));
        return chip;
      }));
      chips.setAttribute("role", "group");
      chips.setAttribute("aria-label", "Played by");
      box.append(el("small", "fx-head", "Played by"), chips);
    }
    for (const [key, spec] of Object.entries(one.knobs ?? {})) {
      if (typeof spec.default !== "number") continue;
      const written = use === undefined ? Number(shaped.named[key] ?? spec.default) : (use.knobs?.[key] ?? spec.default);
      // One that changes from copy to copy is changed in the line.
      if (typeof written !== "number" || !Number.isFinite(written)) continue;
      const time = spec.starts !== undefined || /^seconds/.test(spec.about ?? "");
      const scale = fallbackScale(written, spec.min, spec.max, time);
      box.append(numberControl({
        label: `${one.label ?? shaped.behaviour} ${key}`, key: `expression-knob:${named ?? k}:${key}`, value: written, scale: spec.whole === true ? { ...scale, whole: true } : scale, home: spec.default, head: [el("span", "knob-name", key)],
        set: (next, final) => {
          if (spec.min !== undefined && next < spec.min) return `at least ${spec.min}`;
          if (spec.max !== undefined && next > spec.max) return `at most ${spec.max}`;
          if (!final) return undefined;
          const { [key]: _was, ...others } = shaped.named;
          const kept: Record<string, Json> = { ...use?.knobs, [key]: next };
          return use === undefined ? put(f, shapedText({ ...shaped, named: next === spec.default ? others : { ...others, [key]: String(next) } }, registry)) : hooks.motion(named!, (was) => ({ ...was, knobs: kept }));
        },
      }).element);
    }
    const has = named !== undefined && isNamed(named, use!, registry);
    acts.append(button(has ? "Rename" : "Name it", () => hooks.named(value, k, f, (name) => {
      if (rack !== undefined) opened = { property: value.property, part: name };
      hooks.again();
    })));
    if (has && rack !== undefined && use!.moves.length === 1) acts.append(button("Undo naming", () => void write_(hooks.unname(named))));
    if (named !== undefined) acts.append(button("More", () => hooks.open(named)));
  });
  const write_ = (refused: string | undefined) => (refused === undefined ? hooks.again() : undefined);
  const key = timesKey(value.property, k);
  const asking = picking.property === key;
  if (movesInside(value)) {
    const times = button("× by…", () => picking.set(asking ? undefined : key));
    times.setAttribute("aria-expanded", String(asking));
    acts.prepend(times);
  }
  box.append(acts);
  if (asking) box.append(hooks.strip(key));
  return box;
}

/** What `value` is measured in, as its row shows it. */
function measuredIn({ definition, registry, property, at, measure }: Value): Unit {
  if (measure !== undefined) return "px";
  if (at !== undefined) return at.unit;
  const component = Object.keys(definition.components ?? {}).filter((name) => property.startsWith(`${name}.`)).sort((a, b) => b.length - a.length)[0];
  const kind = component === undefined ? undefined : componentProperties(definition.components![component]!, registry)[property.slice(component.length + 1)];
  return kind === undefined ? "" : unitOf(kind);
}

/** The properties of the scene that show `key` of what `at` is on, one for each copy: none for what is only counted, a layout's knob or a place each copy works out. */
const shownBy = (at: FormulaAt, key: string): string[] => (at.context === "layout" || (at.context === "place" && at.copies[0] !== at.component) ? [] : at.copies.map((name) => `${name}.${key}`));

interface Result {
  readonly element: HTMLElement;
  /** What is written changed, to `text`. */
  readonly write: (text: string | number) => void;
  readonly now: (values: Readonly<Record<string, number>>) => void;
}
/** What a value comes to as the scene runs, "= 12.4°", and how fast it changes, "+1° each second"; what no property shows (a layout's knob, a curve) as it is at rest. */
function resultOf(hooks: ExpressionHooks, value: Value, label: string): Result {
  const { property, measure } = value;
  const unit = measuredIn(value);
  const is = el("b", "");
  const goes = el("span", "");
  const element = el("p", "fx-is", is, goes);
  const pace = new Pace();
  let read: readonly string[] = [];
  const say = (what: string, how = "") => {
    if (is.textContent !== what) is.textContent = what;
    if (goes.textContent !== how) goes.textContent = how;
  };
  const write = (text: string | number) => {
    pace.clear();
    const at = hooks.value(property, measure)?.at ?? value.at;
    if (at === undefined) return void (read = [property]);
    try {
      const formula = keptAs(tidied(String(text)), measure);
      const curve = isCurve(at, formula);
      read = curve ? [] : shownBy(at, at.key);
      if (read.length === 0) say(`= ${rangeOf(across(at, formula, hooks.registry).map((one) => (measure === undefined ? one : measure.base + measure.per * one)), unit)}`, curve ? "along it, at rest" : "at rest");
    } catch {
      read = [];
      say("");
    }
  };
  let shown = 0;
  const now = (values: Readonly<Record<string, number>>) => {
    const each = read.map((name) => values[name]);
    if (each.length === 0 || each.some((one) => one === undefined)) return;
    const numbers = each.map((one) => (measure === undefined ? one! : measure.base + measure.per * one!));
    pace.hear(hooks.clock(), numbers);
    // Slow enough to be read.
    const at = performance.now();
    if (at - shown < 100) return;
    shown = at;
    const speed = pace.now;
    say(`= ${rangeOf(numbers, unit)}`, speed === undefined ? "" : paceSaid(speed, unit));
  };
  element.setAttribute("aria-label", `What ${label} is now`);
  write(expressionOf(value).text);
  return { element, write, now };
}

interface Picture {
  readonly element: HTMLCanvasElement;
  /** Whether there is more than one thing to compare. */
  readonly many: boolean;
  /** Draw what `text` gives each copy at rest. */
  readonly draw: (text: string | number) => void;
  /** Draw what each has now. */
  readonly now: (values: Readonly<Record<string, number>>) => void;
}
/** What the value is for each copy, or along the shape: at rest as it is written, then as it goes. */
function pictureOf(hooks: ExpressionHooks, value: Value, label: string): Picture {
  const { measure } = value;
  const inMeasure = (one: number): number => (measure === undefined ? one : measure.base + measure.per * one);
  const graph = el("canvas", "fx-graph");
  graph.setAttribute("role", "img");
  let at = value.at!;
  let shown: number[] = [];
  let ends: readonly [string, string] = ["", ""];
  let limits: readonly [number, number] = [0, 0];
  const paint = (each: readonly number[]) => {
    const by = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [graph.clientWidth, graph.clientHeight];
    if (w === 0) return;
    if (graph.width !== Math.round(w * by) || graph.height !== Math.round(h * by)) [graph.width, graph.height] = [Math.round(w * by), Math.round(h * by)];
    const pen = graph.getContext("2d");
    if (pen === null) return;
    pen.setTransform(by, 0, 0, by, 0, 0);
    pen.clearRect(0, 0, w, h);
    const n = each.length;
    // One shape has nothing to compare: its result says it.
    if (n < 2) return;
    let [low, high] = [Math.min(limits[0], ...each), Math.max(limits[1], ...each)];
    if (high - low < 1e-9) high = low + 1;
    const [L, R, T, B] = [10, 10, 18, 18];
    const X = (i: number) => L + (n > 1 ? i / (n - 1) : 0.5) * (w - L - R);
    const Y = (v: number) => h - B - ((v - low) / (high - low)) * (h - T - B);
    pen.strokeStyle = "#2f3350";
    pen.beginPath();
    pen.moveTo(L, Y(0));
    pen.lineTo(w - R, Y(0));
    pen.stroke();
    const bar = Math.max(1.5, Math.min(12, ((w - L - R) / n) * 0.55));
    pen.fillStyle = "#4a57b8";
    each.forEach((v, i) => pen.fillRect(X(i) - bar / 2, Math.min(Y(v), Y(0)), bar, Math.max(1.5, Math.abs(Y(v) - Y(0)))));
    pen.strokeStyle = "#aab4ff";
    pen.lineWidth = 1.5;
    pen.beginPath();
    each.forEach((v, i) => pen[i === 0 ? "moveTo" : "lineTo"](X(i), Y(v)));
    pen.stroke();
    const say = (v: number) => String(+v.toFixed(Math.abs(v) < 10 ? 2 : Math.abs(v) < 100 ? 1 : 0));
    pen.fillStyle = "#8a90a8";
    pen.font = "11px Inter, system-ui, sans-serif";
    pen.textAlign = "left";
    pen.fillText(say(high), L, 11);
    pen.fillText(ends[0], L, h - 4);
    pen.textAlign = "right";
    pen.fillText(say(low), w - R, 11);
    pen.fillText(ends[1], w - R, h - 4);
    graph.setAttribute("aria-label", `${label} for each copy, from ${say(Math.min(...each))} to ${say(Math.max(...each))}`);
  };
  const draw = (text: string | number) => {
    try {
      const now = formulaAt(hooks.value(value.property, measure)?.definition ?? value.definition, value.property, hooks.registry);
      if (now !== undefined) at = now;
      const formula = keptAs(tidied(String(text)), measure);
      shown = across(at, formula, hooks.registry).map(inMeasure);
      ends = isCurve(at, formula) ? ["along 0", "along 1"] : ["index 0", `index ${shown.length - 1}`];
      limits = [Math.min(0, ...shown), Math.max(0, ...shown)];
    } catch {
      return;
    }
    graph.hidden = shown.length < 2;
    paint(shown);
  };
  new ResizeObserver(() => paint(shown)).observe(graph);
  return {
    element: graph,
    many: at.copies.length > 1 || at.curve !== undefined,
    draw,
    now: (values) => {
      if (at.context !== "copies" || at.copies.length < 2 || isCurve(at, at.written)) return;
      const each = at.copies.map((name) => values[`${name}.${at.key}`]);
      if (each.some((one) => one === undefined)) return;
      const now = each.map((one) => inMeasure(one!));
      if (now.every((one, i) => Math.abs(one - (shown[i] ?? NaN)) < 1e-3)) return;
      shown = now;
      // It grows to hold what comes, and does not jump back.
      limits = [Math.min(limits[0], ...now), Math.max(limits[1], ...now)];
      paint(now);
    },
  };
}

/** The value as a field: what is written, typed in. */
function fieldOf(hooks: ExpressionHooks, value: Value, expression: Expression, label: string, picture: Picture | undefined): Pick<ExpressionView, "element" | "now"> {
  const { property, measure } = value;
  const { registry } = hooks;
  let at = value;
  const input = el("textarea", "fx-input");
  Object.assign(input, { value: String(expression.text), autocomplete: "off", spellcheck: false, autocapitalize: "off", inputMode: "text", rows: 1 });
  input.setAttribute("autocorrect", "off");
  input.setAttribute("enterkeyhint", "done");
  input.setAttribute("aria-label", `${label} =`);
  const shown = el("div", "fx-shown");
  shown.setAttribute("aria-hidden", "true");
  const keep = el("button", "fx-keep", "f(x)");
  keep.type = "button";
  keep.setAttribute("aria-label", "Save as a formula");
  const done = el("button", "fx-done", icon("check"));
  done.type = "button";
  done.setAttribute("aria-label", "Done");
  const field = el("div", "fx-field", el("div", "fx-typed", shown, input), keep, done);
  const result = resultOf(hooks, value, label);
  const suggest = el("div", "fx-suggest");
  const why = el("p", "fx-why");
  why.setAttribute("role", "alert");
  const keys = el("div", "fx-keys");
  const own = el("div", "fx-functions");

  const names = (): Named[] => namesOf(at, registry);
  const classOf = (named: Named) => `fx-${named.of}`;
  /** Whether a copy reads how far through them it is: what a function's key is then given. */
  const reads = at.at?.words.includes("position") === true;

  /** The field as it reads: each name that is known, boxed. */
  const chips = () => {
    // A line that ends in a space or a new one is as tall as it will be.
    shown.replaceChildren(...boxed(input.value, new Map(names().map((named) => [named.name, named]))), "\u200b");
  };

  /** Keep what is written, if it can be worked out; say why where it cannot. */
  let kept = input.value;
  const commit = () => {
    const text = input.value;
    // Always from what the value was as the field opened: a motion half typed away and typed again is the same one, with its settings.
    const refused = text === kept ? undefined : hooks.write(value, text);
    why.textContent = refused ?? "";
    field.classList.toggle("bad", refused !== undefined);
    result.element.hidden = refused !== undefined;
    if (refused !== undefined) return;
    kept = text;
    at = hooks.value(property, measure) ?? at;
    // A function of one's own reads no motion linked beside it: what is kept as the formula alone is saved.
    keep.hidden = !reads || !expressionOf(at).parts.every(({ rack }) => rack === undefined);
  };
  const typed = () => {
    chips();
    commit();
    picture?.draw(input.value);
    if (!field.classList.contains("bad")) result.write(input.value);
    completions();
  };

  /** Put a name in where the caret is, in place of `word` characters before it. */
  const put = (named: Named, word = 0) => {
    // The word being typed becomes the name, rather than what a function is given.
    if (word > 0) input.setRangeText("", (input.selectionStart ?? 0) - word, input.selectionStart ?? 0, "end");
    const [from, to] = [input.selectionStart ?? input.value.length, input.selectionEnd ?? input.value.length];
    const next = inserted(input.value, from, to, named.of === "sent" ? sentText(named.name, input.value, from) : named.text ?? named.name, named.takes, reads ? "position" : at.at?.others[0]?.key ?? "1");
    input.value = next.text;
    input.focus({ preventScroll: true });
    input.setSelectionRange(next.from, next.to);
    typed();
  };

  /** What each key says under its name, as the scene runs. */
  let telling: { readonly says: HTMLElement; readonly now: (values: Readonly<Record<string, number>>) => string | undefined }[] = [];
  /** What `named` gives, in a word or two under its name: what it is measured in, or what it is now. */
  const meaning = (named: Named): { readonly text: string; readonly now?: (values: Readonly<Record<string, number>>) => string | undefined } | undefined => {
    const { name, of } = named;
    const where = at.at;
    if (of === "value") {
      const other = where?.others.find(({ key }) => key === name);
      if (where === undefined || other === undefined) return undefined;
      const given = where.given?.[name];
      const names = shownBy(where, name);
      return {
        text: given !== undefined ? inUnit(given, other.unit) : other.unit === "" ? "a number" : other.unit,
        now: (values) => {
          const each = names.map((one) => values[one]).filter((one) => one !== undefined);
          return each.length === 0 ? undefined : rangeOf(each, other.unit);
        },
      };
    }
    if (of === "copy" || of === "scene" || of === "sent") {
      const text = meantBy(name, where?.copies.length);
      const node = registry.senses?.words[name as Sense];
      // It runs only once something reads it: until then, what it is measured in.
      if (text !== undefined && where !== undefined && node !== undefined && isSeconds(name)) return { text, now: (values) => {
        const seconds = values[`~${where.group}/sense ${node}`];
        return seconds === undefined ? text : inUnit(seconds, "s");
      } };
      return text === undefined ? undefined : { text };
    }
    if (of === "constant") return { text: inUnit(CONSTANTS[name]!, "") };
    if (of === "selector") return { text: `the ${name.slice(0, name.indexOf("."))} copy's` };
    if (of === "motion") {
      const by = /\((.+)\)$/.exec(named.text ?? "")?.[1];
      return { text: by === undefined ? "by itself" : `by ${by}` };
    }
    return undefined;
  };
  const keyOf = (named: Named, press: () => void, says: string): HTMLElement => {
    const wave = named.of === "function" ? WAVES[named.name] : undefined;
    const means = meaning(named);
    const under = el("small", "", means?.text ?? "");
    const it = el("button", `fx-key ${classOf(named)}`, ...(wave === undefined ? [] : [sketch(FUNCTIONS[named.name]!.fn, wave, "#8fe0d0")]), el("span", "", named.name), ...(means === undefined ? [] : [under]));
    it.type = "button";
    it.setAttribute("aria-label", `${says} ${named.name}`);
    if (means?.now !== undefined) telling.push({ says: under, now: means.now });
    // The field keeps the keyboard.
    it.addEventListener("pointerdown", (event) => event.preventDefault());
    it.addEventListener("click", press);
    return it;
  };
  /** A row of keys under what they all are; none where it would be empty. */
  const rowOf = (title: string, of: Named["of"], keys: readonly HTMLElement[]): HTMLElement[] => {
    if (keys.length === 0) return [];
    const strip = el("div", "fx-strip scroll-x", ...keys);
    const row = el("div", `fx-row fx-${of}`, el("span", "fx-row-name", title), strip);
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", title);
    return [row];
  };

  /** What the word being typed could become, in place of the rows; with no word, the rows. */
  function completions(): void {
    const caret = input.selectionStart ?? input.value.length;
    const word = input.selectionEnd === caret ? new RegExp(`${WORD.source}$`).exec(input.value.slice(0, caret))?.[0] ?? "" : "";
    const low = word.toLowerCase();
    const all = names();
    const starts = all.filter((named) => named.name.toLowerCase().startsWith(low));
    // One written whole is chosen already.
    const found = word === "" || all.some((named) => named.name === word) ? [] : [...starts, ...all.filter((named) => !starts.includes(named) && named.name.toLowerCase().includes(low))];
    telling = telling.filter(({ says }) => keys.contains(says));
    suggest.replaceChildren(...rowOf("Matches", "constant", found.slice(0, 12).map((named) => keyOf(named, () => put(named, word.length), "Complete"))));
    keys.hidden = found.length > 0;
  }

  const palette = () => {
    const all = names();
    const some = (of: Named["of"], keep: (named: Named) => boolean = () => true) => all.filter((named) => named.of === of && keep(named));
    const row = (title: string, of: Named["of"], named: readonly Named[]) => rowOf(title, of, named.map((one) => keyOf(one, () => put(one), "Insert")));
    const library = new Map(some("function").map((named) => [named.name, named]));
    telling = [];
    keys.replaceChildren(
      ...row("Properties", "value", some("value")),
      ...row("Inputs", "scene", some("scene")),
      // A neighbour's value: one of each as a key, the rest found by typing.
      ...row("Copies", "copy", [...some("copy"), ...["previous.", "next.", "nearest."].flatMap((which) => some("selector", ({ name }) => name.startsWith(which)).slice(0, 1))]),
      ...row("Sent", "sent", some("sent")),
      ...row("Motions", "motion", [...some("named", ({ name, text }) => !name.includes(".") || text !== undefined), ...some("motion")]),
      ...row("Maths", "function", [...some("own"), ...KEYS.flatMap((name) => library.get(name) ?? []), ...Object.keys(CONSTANTS).filter((name) => name !== "e").map((name): Named => ({ name, of: "constant" }))]),
    );
  };

  /** The formulas of one's own, each written whole and changed in place: the group's, from before a scene had its own, then the scene's, then the library's. */
  const functions = () => {
    const group = at.at?.group;
    if (group === undefined) return void (keep.hidden = true);
    const definition = () => hooks.value(property, measure)!.definition;
    // Pressed, a button leaves the keyboard where it is: a field left draws all of this again, and the press would be of nothing.
    const small = (name: IconName, label: string, press: () => void) => {
      const it = el("button", "fx-bin", icon(name));
      it.type = "button";
      it.title = label.split(" ")[0]!;
      it.setAttribute("aria-label", label);
      it.addEventListener("pointerdown", (event) => event.preventDefault());
      it.addEventListener("click", press);
      return it;
    };
    const after = (act: () => void) => () => {
      act();
      hooks.again();
    };
    const rowFor = (name: string, fn: OwnFunction, change: (next?: { readonly name: string; readonly fn: OwnFunction }) => string | undefined, more: readonly HTMLElement[] = []) => {
      const refused = refusedFormula?.name === name ? refusedFormula : undefined;
      const line = el("input", "fx-fn");
      Object.assign(line, { value: refused?.line ?? writtenFunction(name, fn), autocomplete: "off", spellcheck: false, autocapitalize: "off" });
      line.setAttribute("autocorrect", "off");
      line.setAttribute("enterkeyhint", "done");
      line.setAttribute("aria-label", `Formula ${name}`);
      const refusal = el("p", "fx-why", refused?.why ?? "");
      refusal.setAttribute("role", "alert");
      const tell = (why: string | undefined) => {
        refusedFormula = why === undefined ? undefined : { name, line: line.value, why };
        hooks.again();
      };
      const row = el("div", `fx-fn-row${refused === undefined ? "" : " bad"}`, line, el("div", "fx-fn-acts", ...more, small("x", `Remove ${name}`, () => tell(change()))), refusal);
      line.addEventListener("focus", () => hooks.typing(true));
      line.addEventListener("keydown", (event) => event.key === "Enter" && line.blur());
      line.addEventListener("blur", () => {
        try {
          const read = readFunction(String(tidied(line.value)));
          tell(read.name === name && read.fn.body === fn.body && read.fn.params.join() === fn.params.join() ? undefined : change(read));
        } catch (error) {
          tell(error instanceof Error ? error.message : String(error));
        }
      });
      return row;
    };
    const old = at.at!.root.functions ?? {};
    const [mine, theirs] = [hooks.formulas.scene(), hooks.formulas.library()];
    const rows = [
      ...Object.entries(old).map(([name, fn]) => rowFor(name, fn, (next) => {
        const without = withFunction(definition(), group, name, undefined);
        return hooks.change(next === undefined ? without : withFunction(without, group, next.name, next.fn));
      })),
      ...mine.map(({ name, fn, publish, update }) => rowFor(name, fn, (next) => hooks.formulas.change(name, next), [
        ...(update ? [small("reset", `Update ${name} from the library`, after(() => hooks.formulas.update(name)))] : []),
        ...(publish ? [small("keep", `Publish ${name} to the library`, after(() => hooks.formulas.publish(name)))] : []),
      ])),
      // The library's, put in where it is touched: the scene has its own from then on.
      ...theirs.map(({ name, fn }) => {
        const use = el("button", "fx-fn library", writtenFunction(name, fn));
        use.type = "button";
        use.setAttribute("aria-label", `Insert ${name}, from the library`);
        use.addEventListener("pointerdown", (event) => event.preventDefault());
        use.addEventListener("click", () => put({ name, of: "own", takes: fn.params.length }));
        return el("div", "fx-fn-row", use, el("div", "fx-fn-acts", small("x", `Remove ${name} from the library`, after(() => hooks.formulas.forget(name)))));
      }),
    ];
    const taken = new Set([...Object.keys(old), ...mine.map(({ name }) => name), ...theirs.map(({ name }) => name)]);
    const fresh = (): string => {
      for (let n = 1; ; n++) if (!taken.has(`f${n}`)) return `f${n}`;
    };
    const add = el("button", "fx-add", "＋ formula");
    add.type = "button";
    add.addEventListener("pointerdown", (event) => event.preventDefault());
    add.addEventListener("click", () => {
      if (hooks.formulas.change(undefined, { name: fresh(), fn: { params: ["x"], body: "wave(x * 3)" } }) === undefined) hooks.again();
    });
    own.replaceChildren(...rows, add);
    // What is written, made a formula of `x` where it reads how far through the copies it is, and called in its place.
    keep.onclick = () => {
      const name = fresh();
      const refused = hooks.formulas.change(undefined, { name, fn: { params: ["x"], body: String(tidied(input.value)).replace(/\bposition\b/g, "x") } }) ?? hooks.write(hooks.value(property, measure)!, `${name}(position)`);
      if (refused === undefined) hooks.again();
      else why.textContent = refused;
    };
  };

  input.addEventListener("input", typed);
  for (const on of ["keyup", "click"]) input.addEventListener(on, completions);
  input.addEventListener("focus", () => {
    hooks.typing(true);
    completions();
  });
  // Left as it can be kept: what could not be is not what the value is.
  // Gone to a formula of one's own, it is still typing: drawn again, that field would be gone from under the finger.
  input.addEventListener("blur", (event) => event.relatedTarget instanceof Node && own.contains(event.relatedTarget) || hooks.typing(false));
  const finish = () => {
    // What cannot be kept is not left behind unsaid.
    if (field.classList.contains("bad")) return;
    writing = undefined;
    input.blur();
    hooks.again();
  };
  // Return finishes: the keyboard goes.
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    if (event.key === "Escape") {
      input.value = String(expression.text);
      typed();
    }
    finish();
  });
  // A name is one unit: back selects all of it, and back again takes it.
  input.addEventListener("beforeinput", (event) => {
    if (event.inputType !== "deleteContentBackward" || input.selectionStart !== input.selectionEnd) return;
    const caret = input.selectionStart ?? 0;
    const word = new RegExp(`${WORD.source}$`).exec(input.value.slice(0, caret))?.[0];
    if (word === undefined || /^\w/.test(input.value.slice(caret)) || !names().some((named) => named.name === word)) return;
    event.preventDefault();
    input.setSelectionRange(caret - word.length, caret);
  });
  // The first touch finishes, rather than only putting the keyboard away.
  done.addEventListener("pointerdown", (event) => event.preventDefault());
  done.addEventListener("click", finish);

  chips();
  completions();
  palette();
  functions();
  keep.hidden = !reads || !expression.parts.every(({ rack }) => rack === undefined);
  requestAnimationFrame(() => {
    if (!input.isConnected) return;
    picture?.draw(input.value);
    reveal(field);
    if (document.activeElement === input) return;
    input.focus({ preventScroll: true });
    input.setSelectionRange(input.value.length, input.value.length);
  });
  let told = 0;
  return {
    element: el("div", "fx", el("div", "fx-top", field, result.element, why), suggest, keys, ...(picture === undefined ? [] : [picture.element]), own),
    now: (values) => {
      picture?.now(values);
      result.now(values);
      const time = performance.now();
      if (time - told < 100) return;
      told = time;
      for (const { says, now } of telling) {
        const text = now(values);
        if (text !== undefined && text !== says.textContent) says.textContent = text;
      }
    },
  };
}
