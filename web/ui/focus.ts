// The focus bar (docs/mockups/focus-edit.html): editing from the scene, in
// levels. What a touch in the scene picks decides what the bar shows, and it
// shows only what is on that thing; what could be added, and every property,
// are a deliberate tap away.
//
//   none      nothing chosen: Add, and the groups and things of the scene as chips
//   adding    the library, to add a group
//   group     a group touched: its count, its steps (or its entry), its path's along, ＋
//   applying  ＋ on a group: Apply's chips, a step added and opened
//   step      one of its steps: only that step's knobs, which copies, on, order, ✕
//   filling   Fill on a group: what its innermost path's copies hold, a shape, another
//             path (nested) or a group of the scene moved in (docs/path-plan.md)
//   part      one thing touched again (a copy) or a component of its own: what moves it
//
// "All properties ›" opens the Scene drawer (today's lanes) on what is chosen:
// the escape hatch. The bar is a sheet (web/index.html, "Sheets"): it scrolls
// within its own height, the scene above it.

import { emptied, emptyPath, entriesIn, filled, fitted, spacing, holdings, holdsNothing, madeCount, movedInto, movedStep, removeLabel, repeatGroup, withArrangement } from "./compose.ts";
import { addPanel, applyStrip, knobRows, madeBody, pathPreview, stepRow, uiFor, verbOf } from "./components.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { fallbackScale, numberControl } from "./number.ts";
import { ARRANGEMENT_BUDGET, entryOf, slotsOf, isArrangement, isEntryUse, pathName, type Arrangement, type ArrangementRoot, type EntityDefinition, type Made, type Registry, type Step } from "../../src/scene/index.ts";

export type Focus =
  | { readonly at: "none" }
  | { readonly at: "adding" }
  | { readonly at: "group"; readonly group: string }
  | { readonly at: "applying"; readonly group: string }
  | { readonly at: "filling"; readonly group: string }
  | { readonly at: "step"; readonly group: string; readonly step: number | "count" | "use" | "along" }
  | { readonly at: "part"; readonly component: string };

/** A property of the chosen part, as it is now. */
export interface PartRow {
  readonly property: string;
  readonly label: string;
  readonly value: number;
  readonly rest: number;
  readonly min: number;
  readonly max: number;
  /** What moves it, if the page can tell. */
  readonly by?: string;
}

export interface FocusHooks {
  readonly registry: Registry;
  /** The chosen entity's definition, expanded, as it runs. */
  readonly definition: () => EntityDefinition;
  /** Rebuild the chosen entity from this definition; a message if it was refused. */
  readonly change: (definition: EntityDefinition) => string | undefined;
  /** Say what an edit did. */
  readonly announce: (text: string, before?: EntityDefinition) => void;
  /** The scene's other things, to go to one without touching it. */
  readonly others: () => readonly { readonly name: string; readonly label: string }[];
  readonly chooseEntity: (name: string) => void;
  /** The part's properties that move or differ from their rest, and how many it has in all. */
  readonly part: (component: string) => { readonly rows: readonly PartRow[]; readonly all: number };
  /** Open the Scene drawer, every property, on this component (or the entity). */
  readonly openAll: (component?: string) => void;
  /** The focus moved: the scene redraws what it marks. */
  readonly moved: (focus: Focus) => void;
  /** Take a component or a group away, with what is nested in it and the links on it, and say so; a message if refused. */
  readonly remove: (name: string) => string | undefined;
}

export interface FocusBar {
  readonly element: HTMLElement;
  readonly focus: Focus;
  set(focus: Focus): void;
  /** The entity changed (an edit, undo): draw again, the focus kept if what it names is still there. */
  refresh(): void;
}

/** Each kind of step's colour, on its chip and dot: a layout as its guide. */
const VERB_COLOURS: Readonly<Record<string, string>> = { layout: "#ffd27a", turn: "#7fb0ff", vary: "#6bdfb0", motion: "#b08cff", set: "#8a90a8", move: "#b08cff" };

export function attachFocus(hooks: FocusHooks): FocusBar {
  const element = el("section", "focus-bar sheet");
  element.setAttribute("aria-label", "What is chosen, and what is on it");
  const head = el("div", "focus-head");
  const body = el("div", "focus-body sheet-scroll");
  const status = el("p", "focus-status");
  status.setAttribute("role", "status");
  element.append(head, status, body);
  let focus: Focus = { at: "none" };

  const chip = (label: string | Node, title: string, then: () => void, className = "", colour?: string): HTMLButtonElement => {
    const b = el("button", `focus-chip ${className}`.trim());
    b.type = "button";
    b.title = title;
    if (colour !== undefined) b.append(Object.assign(el("span", "focus-dot"), { style: `background:${colour}` }));
    b.append(label);
    b.addEventListener("click", then);
    return b;
  };
  const go = (next: Focus) => {
    focus = next;
    status.textContent = "";
    draw();
    hooks.moved(focus);
  };
  /** An edit to the chosen entity: refused edits say why, kept ones redraw through the page (`refresh`). */
  const edit = (next: EntityDefinition, said?: string, before?: EntityDefinition) => {
    const refused = hooks.change(next);
    status.textContent = refused ?? "";
    if (refused === undefined && said !== undefined) hooks.announce(said, before);
    return refused;
  };
  const rootOf = (group: string) => hooks.definition().arrangements?.[group];
  const setRoot = (group: string, root: ArrangementRoot, said?: string) => {
    const definition = hooks.definition();
    return edit(withArrangement(definition, group, root), said, definition);
  };
  const back = (to: Focus, label: string) => {
    const b = el("button", "focus-back", icon("back"));
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.title = label;
    b.addEventListener("click", () => go(to));
    return b;
  };
  const close = () => {
    const b = el("button", "focus-back", icon("x"));
    b.type = "button";
    b.setAttribute("aria-label", "Choose nothing");
    b.addEventListener("click", () => go({ at: "none" }));
    return b;
  };
  const title = (name: string, line: string) => el("div", "focus-title", el("b", "", name), el("small", "", line));
  const allLink = (label: string, component?: string) => {
    const b = el("button", "focus-all", label, " ›");
    b.type = "button";
    b.addEventListener("click", () => hooks.openAll(component));
    return b;
  };
  /** Take `name` (a group or a component) away, then nothing is chosen. */
  const removes = (b: HTMLButtonElement, name: string) => {
    b.type = "button";
    b.addEventListener("click", () => {
      const refused = hooks.remove(name);
      if (refused === undefined) go({ at: "none" });
      else status.textContent = refused;
    });
    return b;
  };
  /** The bin in the header, for what the header names. */
  const bin = (name: string, label: string) => {
    const b = removes(el("button", "focus-back danger", icon("trash")), name);
    b.setAttribute("aria-label", label);
    b.title = label;
    return b;
  };
  const groupLabel = (definition: EntityDefinition, group: string) => {
    const count = madeCount(definition, group);
    return count > 1 ? `${group} ×${count}` : group;
  };

  /** Still names something: a group, step or part an edit or undo took away falls back to what holds it. */
  const valid = (definition: EntityDefinition, at: Focus): Focus => {
    if (at.at === "group" || at.at === "applying" || at.at === "filling" || at.at === "step") {
      const root = definition.arrangements?.[at.group];
      if (root === undefined) return { at: "none" };
      if (at.at === "step" && typeof at.step === "number" && (!isArrangement(root) || (root.steps ?? [])[at.step] === undefined)) return { at: "group", group: at.group };
    }
    if (at.at === "part" && definition.components?.[at.component] === undefined) return { at: "none" };
    return at;
  };

  const draw = () => {
    const definition = hooks.definition();
    focus = valid(definition, focus);
    element.dataset.at = focus.at;
    head.replaceChildren();
    body.replaceChildren();
    const ui = (group: string) => uiFor(definition, group, hooks.registry);
    switch (focus.at) {
      case "none": {
        const row = el("div", "focus-chips");
        row.append(chip(el("span", "", "＋ Add"), "Add a shape, a layout of copies or a composition from the library", () => go({ at: "adding" }), "add"));
        for (const group of Object.keys(definition.arrangements ?? {})) row.append(chip(groupLabel(definition, group), `Choose ${group}`, () => go({ at: "group", group })));
        for (const other of hooks.others()) row.append(chip(other.label, `Choose ${other.label}`, () => hooks.chooseEntity(other.name), "ghost"));
        body.append(row, el("p", "focus-hint", "Touch something in the scene to edit it."));
        break;
      }
      case "adding": {
        head.append(back({ at: "none" }, "Back"), title("Add", "from the library"));
        body.append(addPanel({
          definition,
          registry: hooks.registry,
          change: (next) => edit(next),
          announce: hooks.announce,
          // What is added is chosen: its steps next.
          reveal: (name) => (focus = { at: "group", group: name }),
        }));
        break;
      }
      case "group": {
        const group = focus.group;
        const root = rootOf(group)!;
        head.append(close(), title(groupLabel(definition, group), holdsNothing(root) ? "a path, nothing on it yet" : Object.hasOwn(definition.components ?? {}, pathName(group)) ? "a group · its path" : "a group"), bin(group, `Remove ${groupLabel(definition, group)}`));
        const row = el("div", "focus-chips");
        if (isArrangement(root)) {
          row.append(chip(`×${typeof root.count === "number" ? root.count : "…"}`, "How many copies", () => go({ at: "step", group, step: "count" })));
          (root.steps ?? []).forEach((step, index) => {
            const verb = verbOf(step, hooks.registry);
            const name = isEntryUse(step) ? step.use : verb;
            const where = typeof step.where === "object" ? ` · ${step.where.use}` : step.where !== undefined ? " · where …" : "";
            row.append(chip(`${name}${where}`, `${verb}: open its knobs`, () => go({ at: "step", group, step: index }), step.off === true ? "off" : "", VERB_COLOURS[verb]));
          });
        } else if (isEntryUse(root)) {
          row.append(chip(root.use, entryOf(root.use, hooks.registry).about, () => go({ at: "step", group, step: "use" }), "", VERB_COLOURS.layout));
        }
        // What each copy holds, level by level, down to the innermost path: empty, Fill; else what fills it, to change.
        const levels = holdings(root);
        const holds = el("div", "focus-holds");
        if (levels.length > 1 || levels[0]?.empty === true) {
          holds.append(el("span", "focus-holds-name", "holds"));
          // The levels inside the group's own: nested paths, then what ends the chain.
          const inside = levels.slice(1);
          const last = levels.at(-1)!;
          for (const level of last.empty === true ? inside : inside.slice(0, -1)) holds.append(el("span", "focus-level", level.label), el("span", "focus-level-sep", "›"));
          if (last.empty === true) holds.append(chip("＋ Fill", "Put a shape, another path or a group of the scene on each copy", () => go({ at: "filling", group }), "fill"));
          else holds.append(chip(last.label, "Change what fills it", () => go({ at: "filling", group })));
        }
        if (Object.hasOwn(definition.components ?? {}, pathName(group))) row.append(chip(`along ${root.path?.along ?? 0}`, "How far along its path the copies sit", () => go({ at: "step", group, step: "along" }), root.path?.along ? "" : "ghost"));
        row.append(chip("＋", "Apply a layout, a turn, a variation or a motion to it", () => go({ at: "applying", group }), "add"));
        const tools = el("div", "focus-tools");
        tools.append(allLink("All properties", pathName(group)));
        body.append(row, ...(holds.childElementCount > 0 ? [holds] : []), tools);
        break;
      }
      case "filling": {
        const group = focus.group;
        const root = rootOf(group)!;
        const levels = holdings(root);
        // The innermost path: the last level when it holds nothing, else the one holding what ends the chain.
        const into = levels.at(-1)?.empty === true ? levels.at(-1)! : (levels.at(-2) ?? levels[0]!);
        head.append(back({ at: "group", group }, "Back to the group"), title(`Fill ${into.label}`, `in ${group}`));
        // What fills it sized to its slots (`fitted`): how far apart they are with nothing in them.
        const room = spacing(slotsOf(emptied(root), hooks.registry).slots);
        const fit = (made: Made) => fitted(made, room, hooks.registry);
        const fill = (made: Made, said: string, name?: string) => {
          if (setRoot(group, filled(root, fit(made), name), said) === undefined) go({ at: "group", group });
        };
        const box = el("div", "add-body");
        const section = (label: string, items: HTMLElement[]) => {
          if (items.length > 0) box.append(el("div", "sub-h", label), el("div", "chips", ...items));
        };
        const libChip = (name: string, about: string, then: () => void, preview?: Element) => {
          const b = el("button", "chip lib");
          b.type = "button";
          b.title = about;
          if (preview !== undefined) b.append(preview);
          b.append(name);
          b.addEventListener("click", then);
          return b;
        };
        section("Shapes", entriesIn(hooks.registry, "shape").map(([name, entry]) => libChip(name, entry.about, () => fill({ use: name }, `${group} filled with ${name}`))));
        section("Paths", entriesIn(hooks.registry, "place").map(([name, entry]) => libChip(name, `An empty ${name} on each copy, to fill in turn: ${entry.about}`, () => fill(emptyPath(name), `a ${name} on each of ${group}`), pathPreview(name, hooks.registry))));
        section("Compositions", entriesIn(hooks.registry, "composition").map(([name, entry]) => libChip(name, entry.about, () => fill({ use: name }, `${group} filled with ${name}`))));
        // Groups already in the scene, moved in: each copy then holds that group, one thing edited once.
        const others = Object.keys(definition.arrangements ?? {}).filter((name) => name !== group);
        section("In the scene", others.map((name) => libChip(groupLabel(definition, name), `Move ${name} into ${group}: each copy holds it`, () => {
          const before = hooks.definition();
          if (edit(movedInto(before, group, name, fit), `${name} moved into ${group}`, before) === undefined) go({ at: "group", group });
        })));
        body.append(box);
        break;
      }
      case "applying": {
        const group = focus.group;
        const root = rootOf(group)!;
        head.append(back({ at: "group", group }, "Back to the group"), title(`Apply to ${groupLabel(definition, group)}`, "a step is added and opened"));
        body.append(applyStrip(root, ui(group), (next) => {
          const refused = setRoot(group, next, `applied to ${group}`);
          // The step just added, opened.
          if (refused === undefined) go(isArrangement(next) ? { at: "step", group, step: (next.steps ?? []).length - 1 } : { at: "group", group });
          return refused;
        }, () => {
          if (setRoot(group, repeatGroup(root), `${group} repeated`) === undefined) go({ at: "group", group });
        }));
        break;
      }
      case "step": {
        const group = focus.group;
        const root = rootOf(group)!;
        const at = focus.step;
        const keep = (next: ArrangementRoot) => setRoot(group, next);
        head.append(back({ at: "group", group }, "Back to the group"));
        if (at === "count" && isArrangement(root)) {
          head.append(title("count", `of ${group}`));
          const count = typeof root.count === "number" ? root.count : 12;
          body.append(numberControl({
            label: "count",
            value: count,
            scale: fallbackScale(count, 1, Math.min(ARRANGEMENT_BUDGET, Math.max(64, count * 4))),
            key: `focus-count:${group}`,
            head: [el("span", "knob-name", "count")],
            set: (value, final) => (final || ui(group).live ? keep({ ...root, count: Math.max(1, Math.round(value)) }) : undefined),
          }).element);
        } else if (at === "along") {
          head.append(title("along", `its path, ${group}`));
          const along = root.path?.along ?? 0;
          body.append(numberControl({
            label: "along",
            value: along,
            scale: { min: 0, max: 1 },
            home: 0,
            key: `focus-along:${group}`,
            head: [el("span", "knob-name", "along")],
            set: (value, final) => {
              if (!final && !ui(group).live) return undefined;
              const { along: _along, ...rest } = root.path ?? {};
              const next = +(((value % 1) + 1) % 1).toFixed(3);
              return keep({ ...root, path: next === 0 ? rest : { ...rest, along: next } });
            },
          }).element, el("p", "focus-hint", "Every copy moved on along the path by this share of it, the count kept."));
        } else if (at === "use" && isEntryUse(root)) {
          head.append(title(root.use, `on ${group}`));
          body.append(knobRows(root, ui(group), (knobs) => keep({ ...root, knobs }), `focus:${group}`));
        } else if (typeof at === "number" && isArrangement(root)) {
          const steps = root.steps ?? [];
          const step = steps[at]!;
          head.append(title(isEntryUse(step) ? step.use : verbOf(step, hooks.registry), `on ${groupLabel(definition, group)}`));
          const set = (changed: Step | undefined) => {
            const next: Arrangement = { ...root, steps: changed === undefined ? steps.filter((_, i) => i !== at) : steps.map((s, i) => (i === at ? changed : s)) };
            const refused = keep(next as ArrangementRoot);
            if (refused === undefined && changed === undefined) go({ at: "group", group });
            return refused;
          };
          body.append(stepRow(step, ui(group), { index: at, count: steps.length }, {
            set,
            move: (by) => {
              const refused = keep({ ...root, steps: movedStep(steps, at, by) } as ArrangementRoot);
              if (refused === undefined) go({ at: "step", group, step: Math.min(steps.length - 1, Math.max(0, at + by)) });
              return refused;
            },
          }, `focus:${group}/${at}`, true));
        } else {
          // What the group holds, for a root that is a shape or what each copy holds.
          head.append(title(group, "what it holds"));
          body.append(madeBody(root as Made, ui(group), (made) => keep({ ...(made as ArrangementRoot), ...(root.parent === undefined ? {} : { parent: root.parent }), ...(root.path === undefined ? {} : { path: root.path }) }), `focus:${group}`));
        }
        break;
      }
      case "part": {
        const component = focus.component;
        const use = definition.components?.[component];
        const made = use?.made;
        head.append(made === undefined ? close() : back({ at: "group", group: made }, `Back to ${made}`), title(made === undefined ? component : copyLabel(component, made), made === undefined ? (use?.kind ?? "") : `in ${groupLabel(definition, made)}`));
        const { rows, all } = hooks.part(component);
        if (rows.length === 0) body.append(el("p", "focus-hint", "Nothing moves it now."));
        else body.append(el("div", "focus-sub", "What moves it"));
        for (const row of rows) {
          const share = row.max > row.min ? Math.min(1, Math.max(0, (row.value - row.min) / (row.max - row.min))) : 0.5;
          const track = el("span", "focus-track", Object.assign(el("i", ""), { style: `width:${(share * 100).toFixed(0)}%` }));
          body.append(el("div", "focus-row", el("span", "focus-name", row.label), track, el("span", `focus-value${row.by === undefined ? "" : " linked"}`, row.by ?? row.value.toFixed(row.max - row.min > 10 ? 0 : 2))));
        }
        const tools = el("div", "focus-tools", allLink(`All ${all} properties`, component));
        // One of several copies is made by its group, so it is the group that goes: said in words, not a bin beside the copy's name.
        if (made !== undefined && madeCount(definition, made) > 1) tools.append(removes(el("button", "focus-all danger", `Remove ${groupLabel(definition, made)}`), component));
        else head.append(bin(component, removeLabel(definition, component)));
        body.append(tools);
        break;
      }
    }
  };

  draw();
  return {
    element,
    get focus() {
      return focus;
    },
    set(next) {
      go(next);
    },
    refresh() {
      const before = JSON.stringify(focus);
      draw();
      if (JSON.stringify(focus) !== before) hooks.moved(focus);
    },
  };
}

/** A made component's name as a person reads it: "circle 8 dot" in the group circle is copy 8's dot. */
function copyLabel(component: string, group: string): string {
  if (!component.startsWith(`${group} `)) return component;
  const match = /^(\d+)(?: (.+))?$/.exec(component.slice(group.length + 1));
  if (match === null) return component;
  return match[2] === undefined || match[2] === group ? `copy ${match[1]}` : `copy ${match[1]} · ${match[2]}`;
}
