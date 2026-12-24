// A value's own view when it may be a formula (docs/mockups/formula-values.html):
// ƒ beside its number makes it one. Then a field where every name known is one
// unit, boxed; what the word being typed could become, under it, over the
// keyboard; what the formula gives each copy, drawn; keys for what may be read
// and called; and the group's functions, written `name(x) = formula`.
//
// What is written is kept as it is typed while it can be worked out (the scene
// follows), and whatever cannot is said under the field and not kept.

import { CONSTANTS, FUNCTIONS, readFunction, writtenFunction, type EntityDefinition, type Formula, type Registry } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { across, formulaAt, isCurve, inserted, keptAs, shownAs, type Shown, namesAt, refusal, said, tidied, withFormula, withFunction, type FormulaAt, type Named } from "./formula-edits.ts";
import { icon } from "./icons.ts";

export interface FormulaHooks {
  readonly registry: Registry;
  readonly definition: () => EntityDefinition;
  /** Keep an edit; what it says is why it was refused. */
  readonly change: (definition: EntityDefinition) => string | undefined;
  /** The field is being typed in, or no longer: nothing around it is drawn again meanwhile. */
  readonly typing: (on: boolean) => void;
  /** Draw the view again, where it is. */
  readonly again: () => void;
}

/** The formula `property` is written as, for its tile; undefined for a number. */
export function formulaText(definition: EntityDefinition, property: string, registry: Registry, measure?: Shown): string | undefined {
  const written = formulaAt(definition, property, registry)?.written;
  return typeof written === "string" ? String(shownAs(written, measure)) : undefined;
}

/** The values shown as formulas though a number is all that is written yet: ƒ was pressed on them. */
const opened = new Set<string>();

/** Whether `property` is shown as a formula: one is written, or ƒ was pressed on it. A formula is of every copy, so the scene shows them all. */
export const asFormula = (definition: EntityDefinition, property: string | undefined, registry: Registry): boolean => property !== undefined && (opened.has(property) ? formulaAt(definition, property, registry) !== undefined : formulaText(definition, property, registry) !== undefined);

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

/**
 * The view of the value `property`, with `plain` its number's row; undefined for a value that cannot be a formula,
 * which is then shown as it always was.
 */
export function formulaView(hooks: FormulaHooks, property: string, plain: HTMLElement, measure?: Shown): HTMLElement | undefined {
  const found = formulaAt(hooks.definition(), property, hooks.registry);
  if (found === undefined) return undefined;
  let at: FormulaAt = found;
  // Named as its row is: a circle's size is its width there.
  const label = measure?.label ?? (plain.querySelector(".knob-name")?.textContent?.trim() || found.label);
  const toggle = el("button", "fx-toggle", "ƒ");
  toggle.type = "button";
  toggle.setAttribute("aria-label", `${label}: a formula`);
  const asFormula = typeof at.written === "string" || opened.has(property);
  toggle.setAttribute("aria-pressed", String(asFormula));
  if (!asFormula) {
    // A number: its row as ever, and ƒ to write it as a formula.
    toggle.addEventListener("click", () => {
      opened.add(property);
      hooks.again();
    });
    return el("div", "fx fx-plain", plain, toggle);
  }

  // Typed and read in the row's own measure (a circle's width), kept in the engine's (its radius).
  let text = String(shownAs(at.written, measure));
  const typedNow = (): Formula => keptAs(tidied(input.value), measure);
  const inMeasure = (value: number): number => (measure === undefined ? value : measure.base + measure.per * value);
  const input = el("input", "fx-input");
  Object.assign(input, { value: text, autocomplete: "off", spellcheck: false, autocapitalize: "off", inputMode: "text" });
  input.setAttribute("autocorrect", "off");
  input.setAttribute("enterkeyhint", "done");
  input.setAttribute("aria-label", `${label} =`);
  const shown = el("div", "fx-shown");
  shown.setAttribute("aria-hidden", "true");
  const keep = el("button", "fx-keep", "ƒ+");
  keep.type = "button";
  keep.hidden = !at.words.includes("position");
  keep.setAttribute("aria-label", "Save as a function");
  const field = el("div", "fx-field", el("label", "", `${label} =`), el("div", "fx-typed", shown, input), keep);
  const suggest = el("div", "fx-suggest scroll-x");
  suggest.setAttribute("role", "group");
  suggest.setAttribute("aria-label", "Complete");
  const why = el("p", "fx-why");
  why.setAttribute("role", "alert");
  const graph = el("canvas", "fx-graph");
  graph.setAttribute("role", "img");
  const keys = el("div", "fx-keys scroll-x");
  keys.setAttribute("role", "group");
  keys.setAttribute("aria-label", "Insert");
  const own = el("div", "fx-functions");

  const names = (): Named[] => namesAt(at);
  const classOf = (named: Named) => `fx-${named.of}`;

  /** The field as it reads: each name that is known, boxed. */
  const chips = () => {
    const known = new Map(names().map((named) => [named.name, named]));
    shown.replaceChildren(...input.value.split(new RegExp(`(${WORD.source})`)).map((part, k) => (k % 2 === 1 && known.has(part) ? el("b", classOf(known.get(part)!), part) : document.createTextNode(part))));
    shown.scrollLeft = input.scrollLeft;
  };

  /** What the formula gives each copy. */
  const draw = () => {
    graph.classList.toggle("one", at.copies.length < 2 && at.curve === undefined);
    const by = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [graph.clientWidth, graph.clientHeight];
    if (w === 0) return;
    [graph.width, graph.height] = [Math.round(w * by), Math.round(h * by)];
    const pen = graph.getContext("2d");
    if (pen === null) return;
    pen.setTransform(by, 0, 0, by, 0, 0);
    let each: number[];
    let ends: readonly [string, string];
    try {
      each = across(at, typedNow(), hooks.registry).map(inMeasure);
      ends = isCurve(at, typedNow()) ? ["along 0", "along 1"] : ["index 0", `index ${each.length - 1}`];
    } catch {
      return;
    }
    pen.clearRect(0, 0, w, h);
    const n = each.length;
    if (n < 2) {
      // One shape: what it comes to, and nothing to compare it with.
      const is = `= ${+(each[0] ?? 0).toFixed(3)}`;
      pen.fillStyle = "#aab4ff";
      pen.font = "600 20px ui-monospace, SFMono-Regular, Menlo, monospace";
      pen.textAlign = "left";
      pen.fillText(is, 10, h / 2 + 7);
      graph.setAttribute("aria-label", `${label} ${is}`);
      return;
    }
    let [low, high] = [Math.min(0, ...each), Math.max(0, ...each)];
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

  /** Keep what is written, if it can be worked out; say why where it cannot. */
  let kept = text;
  const commit = () => {
    const next = typedNow();
    const refused = refusal(at, next, hooks.registry) ?? (String(next) === kept ? undefined : said(hooks.change(withFormula(hooks.definition(), at, next, hooks.registry)) ?? "") || undefined);
    why.textContent = refused ?? "";
    field.classList.toggle("bad", refused !== undefined);
    if (refused !== undefined) return;
    kept = String(next);
    const now = formulaAt(hooks.definition(), property, hooks.registry);
    if (now !== undefined) at = now;
  };
  const typed = () => {
    text = input.value;
    chips();
    commit();
    draw();
    completions();
  };

  /** Put a name in where the caret is, in place of `word` characters before it. */
  const put = (named: Named, word = 0) => {
    // The word being typed becomes the name, rather than what a function is given.
    if (word > 0) input.setRangeText("", (input.selectionStart ?? 0) - word, input.selectionStart ?? 0, "end");
    const [from, to] = [input.selectionStart ?? input.value.length, input.selectionEnd ?? input.value.length];
    const next = inserted(input.value, from, to, named.name, named.takes, at.words.includes("position") ? "position" : at.others[0]?.key ?? "1");
    input.value = next.text;
    input.focus({ preventScroll: true });
    input.setSelectionRange(next.from, next.to);
    typed();
  };

  /** What the word at the caret could become. */
  function completions(): void {
    const caret = input.selectionStart ?? input.value.length;
    const word = input.selectionEnd === caret ? new RegExp(`${WORD.source}$`).exec(input.value.slice(0, caret))?.[0] ?? "" : "";
    const low = word.toLowerCase();
    const all = names();
    const near = all.filter((named) => named.of === "copy" || named.of === "value" || named.of === "own");
    const starts = all.filter((named) => named.name.toLowerCase().startsWith(low));
    const found = word === "" ? [] : [...starts, ...all.filter((named) => !starts.includes(named) && named.name.toLowerCase().includes(low))].filter((named) => named.name !== word || named.takes !== undefined);
    suggest.replaceChildren(...(found.length > 0 ? found : near).slice(0, 12).map((named) => {
      const chip = el("button", `fx-sug ${classOf(named)}`, named.takes === undefined ? named.name : `${named.name}( )`);
      chip.type = "button";
      chip.setAttribute("aria-label", `Complete ${named.name}`);
      // The field keeps the keyboard.
      chip.addEventListener("pointerdown", (event) => event.preventDefault());
      chip.addEventListener("click", () => put(named, found.length > 0 ? word.length : 0));
      return chip;
    }));
  }

  const palette = () => {
    const key = (named: Named, picture?: HTMLCanvasElement) => {
      const it = el("button", `fx-key ${classOf(named)}`, ...(picture === undefined ? [] : [picture]), named.name);
      it.type = "button";
      it.setAttribute("aria-label", `Insert ${named.name}`);
      it.addEventListener("pointerdown", (event) => event.preventDefault());
      it.addEventListener("click", () => put(named));
      return it;
    };
    const all = names();
    const sep = () => el("span", "fx-sep");
    const library = new Map(all.filter((named) => named.of === "function").map((named) => [named.name, named]));
    keys.replaceChildren(
      ...all.filter((named) => named.of === "copy").map((named) => key(named)),
      ...all.filter((named) => named.of === "scene").map((named) => key(named)),
      // A neighbour's value: one of each as a key, the rest found by typing.
      ...["previous.", "next."].flatMap((which) => all.filter((named) => named.of === "selector" && named.name.startsWith(which)).slice(0, 1)).map((named) => key(named)),
      sep(),
      ...all.filter((named) => named.of === "own").map((named) => key(named)),
      ...KEYS.filter((name) => library.has(name)).map((name) => key(library.get(name)!, WAVES[name] === undefined ? undefined : sketch(FUNCTIONS[name]!.fn, WAVES[name]!, "#8fe0d0"))),
      sep(),
      ...Object.keys(CONSTANTS).filter((name) => name !== "e").map((name) => key({ name, of: "constant" })),
      sep(),
      ...all.filter((named) => named.of === "value").map((named) => key(named)),
    );
  };

  /** The group's functions, each written whole and changed in place. */
  const functions = () => {
    const rows = Object.entries(at.root.functions ?? {}).map(([name, fn]) => {
      const line = el("input", "fx-fn");
      Object.assign(line, { value: writtenFunction(name, fn), autocomplete: "off", spellcheck: false, autocapitalize: "off" });
      line.setAttribute("autocorrect", "off");
      line.setAttribute("enterkeyhint", "done");
      line.setAttribute("aria-label", `Function ${name}`);
      const bin = el("button", "fx-bin", icon("x"));
      bin.type = "button";
      bin.setAttribute("aria-label", `Remove ${name}`);
      const row = el("div", "fx-fn-row", line, bin);
      line.addEventListener("focus", () => hooks.typing(true));
      line.addEventListener("keydown", (event) => event.key === "Enter" && line.blur());
      line.addEventListener("blur", () => {
        hooks.typing(false);
        try {
          const read = readFunction(String(tidied(line.value)));
          let next = withFunction(hooks.definition(), at.group, name, undefined);
          next = withFunction(next, at.group, read.name, read.fn);
          const refused = read.name === name && read.fn.body === fn.body && read.fn.params.join() === fn.params.join() ? undefined : hooks.change(next);
          row.classList.toggle("bad", refused !== undefined);
          if (refused === undefined) hooks.again();
        } catch {
          row.classList.add("bad");
        }
      });
      bin.addEventListener("click", () => {
        if (hooks.change(withFunction(hooks.definition(), at.group, name, undefined)) === undefined) hooks.again();
        else row.classList.add("bad");
      });
      return row;
    });
    const fresh = (): string => {
      for (let n = 1; ; n++) if (!Object.hasOwn(at.root.functions ?? {}, `f${n}`)) return `f${n}`;
    };
    const add = el("button", "fx-add", "＋ function");
    add.type = "button";
    add.addEventListener("click", () => {
      if (hooks.change(withFunction(hooks.definition(), at.group, fresh(), { params: ["x"], body: "wave(x * 3)" })) === undefined) hooks.again();
    });
    own.replaceChildren(...rows, add);
    // The formula as it is, made a function of `x` where it reads how far through the copies it is, and called in its place.
    keep.onclick = () => {
      const name = fresh();
      const body = input.value.replace(/\bposition\b/g, "x");
      let next = withFunction(hooks.definition(), at.group, name, { params: ["x"], body });
      next = withFormula(next, formulaAt(next, property, hooks.registry) ?? at, keptAs(`${name}(position)`, measure), hooks.registry);
      if (hooks.change(next) === undefined) hooks.again();
    };
  };

  input.addEventListener("input", typed);
  input.addEventListener("scroll", () => (shown.scrollLeft = input.scrollLeft));
  for (const on of ["keyup", "click"]) input.addEventListener(on, completions);
  input.addEventListener("focus", () => {
    hooks.typing(true);
    completions();
  });
  input.addEventListener("blur", () => {
    // Left as it can be kept: what could not be is not what the value is.
    hooks.typing(false);
  });
  // Return finishes: the keyboard goes.
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    input.blur();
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
  // ƒ again: a number once more, what the first copy has.
  toggle.addEventListener("click", () => {
    let first = 0;
    try {
      first = across(at, typedNow(), hooks.registry)[0] ?? 0;
    } catch {
      first = 0;
    }
    hooks.typing(false);
    opened.delete(property);
    hooks.change(withFormula(hooks.definition(), at, +first.toFixed(3), hooks.registry));
    hooks.again();
  });

  chips();
  completions();
  palette();
  functions();
  const refused = refusal(at, tidied(text), hooks.registry);
  why.textContent = refused ?? "";
  field.classList.toggle("bad", refused !== undefined);
  const element = el("div", "fx", el("div", "fx-top", field, toggle), suggest, why, graph, keys, own);
  requestAnimationFrame(draw);
  new ResizeObserver(draw).observe(graph);
  return element;
}
