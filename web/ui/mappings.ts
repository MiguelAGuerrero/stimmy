// Mappings in the Inspector (docs/mockups/mappings.html, docs/mappings-plan.md):
// one of the scene's inputs straight to properties, each over its own range,
// in a mode, after a DAW's controller mapping. They sit under Position, one
// card each, because one mapping may reach several components:
//
//   closed   the input (its shape's icon) › what it changes, its mode, on/off
//   opened   From    the input, picked from the scene's words
//            Mode    set, nudge, toggle or hold
//            glide, and for a nudge its amount
//            To      each target with its range (a colour from one colour to
//                    another); ✕ takes one off; + Target and Learn add one
//            Now     where it is in its ranges, live
//            remove
//
// Learn, after MIDI Map mode: the Inspector outlines every property; a tap
// adds it as a target over its whole range, or takes it off; Done ends it.
//
// The helpers at the top are pure, for the tests; the cards below build DOM.

import { isMapping, type EntityDefinition, type LiveEntity, type MappingMode, type MappingTarget, type MappingUse, type Registry } from "../../src/scene/index.ts";
import { feedRows, knobPages, type Knob } from "./entity-graph.ts";
import { el } from "./dom.ts";
import { icon, shapeIcon, propertyIcon, expressionIcon } from "./icons.ts";
import { inputNames, plainName, SHAPE_COLOURS, wordOf } from "../vocabulary.ts";
import { hexToOklch, hueTowards, oklchToHex } from "../render/colour.ts";

// ---------------------------------------------------------------- pure

/** What a person calls an input, shortly: its label ("build-up"), else its name. */
export const wordName = (input: string): string => wordOf(input)?.label ?? input;

export const MODES: readonly MappingMode[] = ["set", "nudge", "toggle", "hold"];

/** The entity's mappings, in the order written. */
export function mappingsIn(definition: EntityDefinition): [string, MappingUse][] {
  return Object.entries(definition.racks ?? {}).filter((entry): entry is [string, MappingUse] => isMapping(entry[1]));
}

/** `definition` with the mapping `name` written as `use`, or taken away if undefined. */
export function withMapping(definition: EntityDefinition, name: string, use: MappingUse | undefined): EntityDefinition {
  const racks = { ...(definition.racks ?? {}) };
  if (use === undefined) delete racks[name];
  else racks[name] = use;
  return { ...definition, racks };
}

/** A name for a new mapping of `input` that no rack has yet. */
export function freshMappingName(definition: EntityDefinition, input: string): string {
  // "map" after the word: a bare word ("beat") can be a parameter or an input of the entity.
  const base = `${wordName(input)} map`;
  const taken = new Set(Object.keys(definition.racks ?? {}));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Every property a mapping can set: each component's, a colour as one. */
export function mappable(live: LiveEntity, registry: Registry): Knob[] {
  return knobPages(live, registry).flatMap((page) => page.knobs);
}

/** The properties a knob stands for: its channels, or itself. */
export const channelsOf = (knob: Knob): readonly string[] => knob.channels ?? [knob.property];

/** Whether `use` sets every one of the knob's properties. */
export const sets = (use: MappingUse, knob: Knob): boolean => channelsOf(knob).every((p) => use.targets.some((t) => t.to === p));

/**
 * The targets a knob adds over its whole range: from its rest to its range's
 * far end (its max, else half as much again); a colour from its rest to red,
 * the shorter way round.
 */
export function targetsFor(knob: Knob): MappingTarget[] {
  if (knob.channels !== undefined) {
    const [l, c, h] = knob.rests!;
    const ends = [0.66, 0.2, hueTowards(h!, 25)];
    return knob.channels.map((to, i) => ({ to, from: [l, c, h][i]!, at: +ends[i]!.toFixed(4) }));
  }
  const at = knob.max !== undefined && knob.max !== knob.rest ? knob.max : knob.rest === 0 ? 1 : knob.rest * 1.5;
  return [{ to: knob.property, from: knob.rest, at }];
}

/** `use` with the knob added as a target if it has none of it, else taken off. */
export function toggleTarget(use: MappingUse, knob: Knob): MappingUse {
  const channels = channelsOf(knob);
  if (use.targets.some((t) => channels.includes(t.to))) return { ...use, targets: use.targets.filter((t) => !channels.includes(t.to)) };
  return { ...use, targets: [...use.targets, ...targetsFor(knob)] };
}

/** A new mapping of `input`, set, with no targets yet. */
export function newMapping(input: string): MappingUse {
  return { map: input, shape: wordOf(input)?.shape ?? "level", mode: "set", targets: [] };
}

// ---------------------------------------------------------------- learn

/** The mapping being learned, by entity: the Inspector outlines what it can set. */
let learning: { entity: string; mapping: string } | undefined;
export const learningFor = (entity: string): string | undefined => (learning?.entity === entity ? learning.mapping : undefined);
export const learn = (entity: string, mapping: string | undefined) => (learning = mapping === undefined ? undefined : { entity, mapping });

// ---------------------------------------------------------------- the cards

export interface MappingContext {
  readonly name: string;
  readonly live: LiveEntity;
  readonly registry: Registry;
  /** Rebuild with this definition and these racks running; a message if refused. */
  readonly change: (definition: EntityDefinition, racks: readonly string[]) => string | undefined;
  readonly isOpen: (card: string) => boolean;
  readonly setOpen: (card: string, open: boolean) => void;
}

const MODE_TITLES: Readonly<Record<MappingMode, string>> = {
  set: "follows the input across each range; a tap puts it at its strength's place",
  nudge: "moves along each range: a step per tap, a speed while held",
  toggle: "flips between the ends of each range at each press",
  hold: "at the far end while the input is on, back when it lets go",
};

/** A short label for a target: its word, with its component where it is not the first. */
const labelOf = (knob: Knob) => `${knob.component} ${knob.label}`;

const oklch = (l: number, c: number, h: number) => ({ l, c, h: ((h % 360) + 360) % 360 });

/** A mapping's card: closed, a row; opened, its input, mode, numbers and targets. */
export function mappingCard(mapping: string, use: MappingUse, context: MappingContext): { element: HTMLElement; update: (live: LiveEntity) => void } {
  const { live, registry } = context;
  const knobs = mappable(live, registry);
  const running = live.racks.includes(mapping);
  const shape = use.shape ?? "level";
  const mode = use.mode ?? "set";
  const card = el("details", "behaviour mapping");
  card.dataset.mapping = mapping;
  card.style.setProperty("--c", SHAPE_COLOURS[shape]);
  if (!running) card.classList.add("off");
  const status = el("p", "behaviour-status");
  status.setAttribute("role", "status");
  const commit = (definition: EntityDefinition, racks: readonly string[] = live.racks) => {
    const refused = context.change(definition, racks);
    if (refused !== undefined) status.textContent = refused;
  };
  const set = (next: MappingUse) => commit(withMapping(live.definition, mapping, next));

  // Closed: the input › what it changes; its mode; on/off.
  const targeted = knobs.filter((knob) => sets(use, knob));
  const line = el("small", "", icon("sound"), "any sound", icon("chev", "sep"), el("span", "to", targeted.length === 0 ? "nothing yet" : targeted.map((k) => k.label).join(", ")));
  line.title = targeted.map(labelOf).join(", ");
  const badge = el("span", "badge", icon(shapeIcon(shape)));
  const what = el("span", "what", el("b", "", wordName(use.map)), line);
  const modeBadge = el("span", "mode-badge", mode);
  modeBadge.title = MODE_TITLES[mode];
  const toggle = el("input", "switch");
  toggle.type = "checkbox";
  toggle.checked = running;
  toggle.setAttribute("aria-label", `${mapping} on`);
  toggle.addEventListener("click", (event) => event.stopPropagation());
  toggle.addEventListener("change", () => {
    const offered = Object.keys(live.definition.racks ?? {});
    const racks = toggle.checked ? offered.filter((r) => r === mapping || live.racks.includes(r)) : live.racks.filter((r) => r !== mapping);
    commit(live.definition, racks);
  });
  const summary = el("summary", "", badge, what, modeBadge, toggle);
  summary.dataset.key = `mapping:${mapping}`;
  card.append(summary);
  card.open = context.isOpen(`map:${mapping}`);
  card.addEventListener("toggle", () => {
    context.setOpen(`map:${mapping}`, card.open);
    if (card.open) fill();
  });

  const now = el("div", "rangebar");
  const nowMark = el("b", "");
  now.append(nowMark);
  let filled = false;
  const fill = () => {
    if (filled) return;
    filled = true;
    // From: the input.
    const from = el("div", "behaviour-sec", el("h5", "", "From"));
    const pick = el("select", "pick");
    pick.setAttribute("aria-label", `${mapping} from`);
    const names = inputNames();
    if (!names.includes(use.map)) names.unshift(use.map);
    for (const input of names) pick.append(new Option(`${plainName(input)} · ${wordOf(input)?.shape ?? "private"}`, input, false, input === use.map));
    pick.addEventListener("change", () => set({ ...use, map: pick.value, shape: wordOf(pick.value)?.shape ?? "level" }));
    from.append(pick);

    // Mode, and its numbers.
    const how = el("div", "behaviour-sec", el("h5", "", "Mode"));
    const modes = el("div", "segmented full");
    modes.setAttribute("role", "radiogroup");
    modes.setAttribute("aria-label", `${mapping} mode`);
    for (const m of MODES) {
      const button = el("button", "", m);
      button.type = "button";
      button.title = MODE_TITLES[m];
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(m === mode));
      button.addEventListener("click", () => m !== mode && set({ ...use, mode: m }));
      modes.append(button);
    }
    how.append(modes);
    const numbers = el("div", "knobs");
    const number = (key: "glide" | "amount", value: number, unit: string, title: string) => {
      const input = el("input", "field");
      Object.assign(input, { type: "number", step: "any", min: "0", inputMode: "decimal", value: String(value) });
      input.setAttribute("aria-label", `${mapping} ${key}`);
      input.addEventListener("change", () => {
        const v = input.valueAsNumber;
        if (!Number.isFinite(v) || v < 0) {
          input.value = String(value);
          status.textContent = `${key}: at least 0`;
          return;
        }
        set({ ...use, [key]: v });
      });
      const label = el("label", "knob-field", el("em", "", unit === "" ? key : `${key} (${unit})`), input);
      label.title = title;
      numbers.append(label);
    };
    number("glide", use.glide ?? 0, "s", "how long each target takes to reach a new value");
    if (mode === "nudge") number("amount", use.amount ?? 0.25, "", "how far a tap moves it, or how far it moves in a second, as a share of each range");
    how.append(numbers);

    // To: each target with its range.
    const to = el("div", "behaviour-sec", el("h5", "", "To"));
    for (const knob of targeted) {
      const remove = el("button", "rm", icon("x"));
      remove.type = "button";
      remove.setAttribute("aria-label", `stop setting ${labelOf(knob)}`);
      remove.addEventListener("click", () => set(toggleTarget(use, knob)));
      const ends = el("div", "ends");
      const channels = channelsOf(knob);
      const of = channels.map((p) => use.targets.find((t) => t.to === p)!);
      if (knob.channels !== undefined) {
        // A colour: from one colour to another, each a colour picker.
        const swatch = (end: "from" | "at") => {
          const input = el("input", "colour-end");
          input.type = "color";
          input.value = oklchToHex(oklch(of[0]![end], of[1]![end], of[2]![end]));
          input.setAttribute("aria-label", `${labelOf(knob)} ${end === "from" ? "at 0" : "at 1"}`);
          input.addEventListener("change", () => {
            const picked = hexToOklch(input.value);
            const other = end === "from" ? "at" : "from";
            // The hue goes the shorter way from the other end.
            const h = hueTowards(of[2]![other], picked.h);
            const values = [picked.l, picked.c, h];
            set({ ...use, targets: use.targets.map((t) => (channels.includes(t.to) ? { ...t, [end]: +values[channels.indexOf(t.to)]!.toFixed(4) } : t)) });
          });
          return input;
        };
        const ramp = el("div", "rangebar");
        ramp.style.background = `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map((k) => `oklch(${of[0]!.from + k * (of[0]!.at - of[0]!.from)} ${of[1]!.from + k * (of[1]!.at - of[1]!.from)} ${of[2]!.from + k * (of[2]!.at - of[2]!.from)})`).join(", ")})`;
        ends.append(swatch("from"), ramp, swatch("at"));
      } else {
        const field = (end: "from" | "at") => {
          const input = el("input", "field");
          Object.assign(input, { type: "number", step: "any", inputMode: "decimal", value: String(+of[0]![end].toFixed(3)) });
          input.setAttribute("aria-label", `${labelOf(knob)} ${end === "from" ? "at 0" : "at 1"}`);
          input.addEventListener("change", () => {
            const v = input.valueAsNumber;
            if (!Number.isFinite(v)) return void (input.value = String(of[0]![end]));
            set({ ...use, targets: use.targets.map((t) => (t.to === knob.property ? { ...t, [end]: v } : t)) });
          });
          return input;
        };
        ends.append(field("from"), el("span", "arrow", "→"), field("at"));
      }
      to.append(el("div", "target map-target", icon(propertyIcon(knob.property, knob.type)), el("span", "", labelOf(knob)), remove, ends));
    }
    // + Target, and Learn.
    const others = knobs.filter((knob) => !sets(use, knob));
    const adding = el("div", "map-add");
    if (others.length > 0) {
      const add = el("select", "pick also");
      add.setAttribute("aria-label", `${mapping}: add a target`);
      add.append(new Option("+ Target", ""));
      for (const knob of others) add.append(new Option(labelOf(knob), knob.property));
      add.addEventListener("change", () => {
        const knob = others.find((k) => k.property === add.value);
        if (knob !== undefined) set(toggleTarget(use, knob));
      });
      adding.append(add);
    }
    const learnButton = el("button", "reset learn-button", icon("learn"), "Learn");
    learnButton.type = "button";
    learnButton.title = "Tap the properties it should change";
    learnButton.addEventListener("click", () => {
      learn(context.name, mapping);
      commit(live.definition);
    });
    adding.append(learnButton);
    to.append(adding);

    // Now: where it is in its ranges.
    const nowSec = el("div", "behaviour-sec", el("h5", "", "Now"), now);
    const removeAll = el("button", "reset", icon("x"), "Remove");
    removeAll.type = "button";
    removeAll.addEventListener("click", () => commit(withMapping(live.definition, mapping, undefined), live.racks.filter((r) => r !== mapping)));
    card.append(from, how, to, nowSec, el("div", "behaviour-foot", removeAll), status);
  };
  if (card.open) fill();

  let shown = -1;
  return {
    element: card,
    update: (current) => {
      const at = current.state.nodes[mapping]?.output ?? 0;
      const rounded = Math.round(at * 200) / 200;
      if (rounded === shown) return;
      shown = rounded;
      nowMark.style.left = `${100 * Math.min(Math.max(at, 0), 1)}%`;
    },
  };
}

/** "+ Mapping": the scene's inputs as chips; one picked becomes a mapping, and Learn starts. */
export function addMapping(context: MappingContext): HTMLElement {
  const { live } = context;
  const box = el("details", "add-behaviour add-mapping");
  const summary = el("summary", "add", icon("add"), "Mapping");
  summary.setAttribute("aria-label", "Add a mapping");
  summary.dataset.key = "add:mapping";
  box.append(summary);
  box.open = context.isOpen("+mapping");
  box.addEventListener("toggle", () => context.setOpen("+mapping", box.open));
  const chips = el("div", "chips add-body");
  for (const input of inputNames()) {
    const shape = wordOf(input)?.shape ?? "level";
    const chip = el("button", "chip", icon(shapeIcon(shape)), wordName(input));
    chip.style.color = SHAPE_COLOURS[shape];
    chip.type = "button";
    chip.title = wordOf(input)?.meaning ?? input;
    chip.addEventListener("click", () => {
      const name = freshMappingName(live.definition, input);
      context.setOpen("+mapping", false);
      context.setOpen(`map:${name}`, true);
      learn(context.name, name);
      const refused = context.change(withMapping(live.definition, name, newMapping(input)), [...live.racks, name]);
      if (refused !== undefined) learn(context.name, undefined);
    });
    chips.append(chip);
  }
  box.append(chips);
  return box;
}

/** The entity's feeds, shown among its mappings as the rows they will become: input › device › macro. Edited in the Graph. */
export function feedRowsOf(live: LiveEntity, registry: Registry): HTMLElement[] {
  return feedRows(live, registry).map((row) => {
    const first = row.causes[0];
    const shape = (first === undefined ? undefined : wordOf(first)?.shape) ?? "level";
    const line = el("small", "");
    for (const part of row.parts) line.append(icon(part.kind === "expression" ? expressionIcon(part.name) : "param"), part.kind === "op" ? part.name : part.name, icon("chev", "sep"));
    line.append(el("span", "to", row.parameter));
    const badge = el("span", "badge", icon(shapeIcon(shape)));
    const item = el("div", "feed-row", badge, el("span", "what", el("b", "", row.causes.length === 0 ? "nothing" : row.causes.map(wordName).join(" + ")), line), el("span", "mode-badge quiet", "feed"));
    item.style.setProperty("--c", SHAPE_COLOURS[shape]);
    item.title = `${row.parts.map((p) => p.label).join(", ")} → ${row.parameter}: a feed into one of its parameters, edited in the Graph`;
    return item;
  });
}
