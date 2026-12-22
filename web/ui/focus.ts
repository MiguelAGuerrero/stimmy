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

import { addedAt, emptyPath, entriesIn, fitted, heldLabel, madeCount, pathAt, spacing, takenOffAt, withPathAt, movedInto, movedStep, removeLabel, repeatGroup, withArrangement } from "./compose.ts";
import { addPanel, applyStrip, knobRows, madeBody, pathPreview, stepRow, uiFor, verbOf } from "./components.ts";
import { switched } from "./compose.ts";
import { el } from "./dom.ts";
import { lookAfter, reachOf, thumb } from "./thumbs.ts";
import { icon } from "./icons.ts";
import { fallbackScale, numberControl } from "./number.ts";
import { ARRANGEMENT_BUDGET, entryOf, slotsOf, isArrangement, isEntryUse, isMoveStep, pathName, type Arrangement, type ArrangementRoot, type EntityDefinition, type Made, type Registry, type Step } from "../../src/scene/index.ts";

export type Focus =
  | { readonly at: "none" }
  | { readonly at: "adding" }
  | { readonly at: "group"; readonly group: string; readonly inner?: readonly string[] }
  | { readonly at: "applying"; readonly group: string; readonly inner?: readonly string[] }
  | { readonly at: "filling"; readonly group: string; readonly inner?: readonly string[]; readonly replace?: string }
  | { readonly at: "step"; readonly group: string; readonly inner?: readonly string[]; readonly step: number | "count" | "use" | "along" }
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
  /** The first crumbs, each going back to nothing chosen: the scene's name, and the chosen thing's when the scene holds more than one. */
  readonly where: () => readonly string[];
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
  /** The path the bar is on: the group itself (`[]`), or one nested in its copies. */
  const levelOf = (root: ArrangementRoot, inner: readonly string[]): ArrangementRoot | undefined => (inner.length === 0 ? root : pathAt(root, inner));
  /** A change to that path, written back into the group. */
  const setLevel = (group: string, inner: readonly string[], next: ArrangementRoot, said?: string) => {
    if (inner.length === 0) return setRoot(group, next, said);
    if (!isArrangement(next)) return "a nested path stays a path";
    return setRoot(group, withPathAt(rootOf(group)!, inner, next), said);
  };
  const setRoot = (group: string, root: ArrangementRoot, said?: string) => {
    const definition = hooks.definition();
    return edit(withArrangement(definition, group, root), said, definition);
  };
  /**
   * Where the bar is, as crumbs (after Unity's and Unreal's hierarchy
   * breadcrumbs): the entity, the group, each path nested in it, then what is
   * open; every crumb but the last goes back up to it in one tap.
   */
  const crumbs = (items: readonly Crumb[], line?: string) => {
    const nav = el("nav", "focus-crumbs scroll-x");
    nav.setAttribute("aria-label", "Where you are: tap a step to go back up");
    items.forEach((crumb, k) => {
      if (k > 0) nav.append(el("span", "focus-crumb-sep", "›"));
      if (crumb.to !== undefined && k < items.length - 1) {
        const b = el("button", "focus-crumb", crumb.label);
        b.type = "button";
        b.title = `Back to ${crumb.label}`;
        const to = crumb.to;
        b.addEventListener("click", () => go(to));
        nav.append(b);
      } else nav.append(el("b", "focus-crumb here", crumb.label));
    });
    // The last crumb in view, however deep.
    requestAnimationFrame(() => (nav.scrollLeft = nav.scrollWidth));
    const box = el("div", "focus-title focus-where", nav);
    if (line !== undefined && line !== "") box.append(el("small", "", line));
    return box;
  };
  const roots = (): Crumb[] => hooks.where().map((label) => ({ label, to: { at: "none" } }));
  /** The crumbs down to a group's path at `inner`: the entity, the group, each nested path. */
  const trail = (definition: EntityDefinition, group: string, inner: readonly string[]): Crumb[] => {
    const root = definition.arrangements?.[group];
    const out: Crumb[] = [...roots(), { label: groupLabel(definition, group), to: { at: "group", group } }];
    inner.forEach((key, k) => {
      const path = root === undefined ? undefined : pathAt(root, inner.slice(0, k + 1));
      out.push({ label: path === undefined ? key : heldLabel(key, path), to: { at: "group", group, inner: inner.slice(0, k + 1) } });
    });
    return out;
  };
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
      const inner = at.inner ?? [];
      // A nested path taken away (or changed by an undo): back to the group itself.
      const level = levelOf(root, inner);
      if (level === undefined || (inner.length > 0 && !isArrangement(level))) return { at: "group", group: at.group };
      if (at.at === "filling" && (!isArrangement(level) || (at.replace !== undefined && !Object.hasOwn(level.each, at.replace)))) return { at: "group", group: at.group, inner };
      if (at.at === "step" && typeof at.step === "number" && (!isArrangement(level) || (level.steps ?? [])[at.step] === undefined)) return { at: "group", group: at.group, inner };
    }
    if (at.at === "part" && definition.components?.[at.component] === undefined) return { at: "none" };
    return at;
  };

  /**
   * The stack (docs/mockups/group-scoped.html, A): how many, then each step as a
   * thumbnail of the group after it, then ＋. A touch opens one, its knobs alone
   * below; a tile dragged sideways moves its step in the order.
   */
  const stack = (definition: EntityDefinition, group: string, inner: readonly string[], level: Arrangement, chosen: number | "count" | "along" | undefined): HTMLElement => {
    const row = el("div", "focus-stack scroll-x");
    const steps = level.steps ?? [];
    const looks = lookAfter(level as ArrangementRoot, steps.length, hooks.registry);
    const reach = reachOf(looks);
    const tile = (content: Node[], label: string, title: string, then: () => void, className: string) => {
      const b = el("button", `stack-tile ${className}`.trim(), ...content, el("span", "stack-name", label));
      b.type = "button";
      b.title = title;
      b.addEventListener("click", then);
      return b;
    };
    row.append(tile([el("span", "stack-count", `×${typeof level.count === "number" ? level.count : "…"}`)], "how many", "How many copies", () => go({ at: "step", group, inner, step: "count" }), chosen === "count" ? "on" : ""));
    steps.forEach((step, index) => {
      const name = isEntryUse(step) ? step.use : verbOf(step, hooks.registry);
      const about = isEntryUse(step) ? entryOf(step.use, hooks.registry).about : verbOf(step, hooks.registry);
      const b = tile([thumb(looks[index + 1] ?? [], reach, isMoveStep(step))], name, `${name}: ${about}`, () => go({ at: "step", group, inner, step: index }), `${chosen === index ? "on" : ""}${step.off === true ? " off" : ""}`);
      b.dataset.step = String(index);
      // Dragged sideways, it moves in the order: a tile's width a place.
      b.addEventListener("pointerdown", (event) => {
        const start = event.clientX;
        const width = b.getBoundingClientRect().width + 6;
        let by = 0;
        let dragging = false;
        const move = (e: PointerEvent) => {
          const dx = e.clientX - start;
          if (!dragging && Math.abs(dx) < 10) return;
          if (!dragging) {
            dragging = true;
            b.setPointerCapture?.(event.pointerId);
            b.classList.add("dragged");
          }
          by = Math.max(-index, Math.min(steps.length - 1 - index, Math.round(dx / width)));
          b.style.transform = `translateX(${dx}px)`;
        };
        const up = () => {
          b.removeEventListener("pointermove", move);
          b.removeEventListener("pointerup", up);
          b.removeEventListener("pointercancel", up);
          if (!dragging) return;
          // The click a drag ends in is not a touch.
          b.addEventListener("click", (e) => e.stopImmediatePropagation(), { capture: true, once: true });
          b.style.transform = "";
          b.classList.remove("dragged");
          if (by === 0) return;
          if (setLevel(group, inner, { ...level, steps: movedStep(steps, index, by) } as ArrangementRoot, `${name} moved`) === undefined) go({ at: "step", group, inner, step: index + by });
        };
        b.addEventListener("pointermove", move);
        b.addEventListener("pointerup", up);
        b.addEventListener("pointercancel", up);
      });
      row.append(b);
    });
    if (inner.length === 0 && Object.hasOwn(definition.components ?? {}, pathName(group))) {
      const along = rootOf(group)?.path?.along ?? 0;
      row.append(tile([el("span", "stack-count small", along === 0 ? "0" : along.toFixed(2))], "along", "How far along its path the copies sit", () => go({ at: "step", group, inner, step: "along" }), chosen === "along" ? "on" : "ghost"));
    }
    row.append(tile([icon("add")], "add", "Apply a layout, a turn, a variation or a motion to it", () => go({ at: "applying", group, inner }), "add"));
    return row;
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
        head.append(crumbs([...roots(), { label: "Add" }], "from the library"));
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
        const inner = focus.inner ?? [];
        const root = rootOf(group)!;
        const level = levelOf(root, inner)!;
        const top = inner.length === 0;
        if (top) head.append(crumbs(trail(definition, group, inner), isArrangement(level) && Object.keys(level.each).length === 0 ? "a path, nothing on it yet" : Object.hasOwn(definition.components ?? {}, pathName(group)) ? "a group · its path" : "a group"), bin(group, `Remove ${groupLabel(definition, group)}`));
        else {
          // A path nested in the group: back to the one holding it; its bin takes it off every copy there.
          const up = inner.slice(0, -1);
          const takeOff = el("button", "focus-back danger", icon("trash"));
          takeOff.type = "button";
          takeOff.title = takeOff.ariaLabel = `Take ${inner.at(-1)} off every copy`;
          takeOff.addEventListener("click", () => {
            if (setRoot(group, takenOffAt(root, up, inner.at(-1)!), `${inner.at(-1)} taken off`) === undefined) go({ at: "group", group, inner: up });
          });
          head.append(crumbs(trail(definition, group, inner), Object.keys((level as Arrangement).each).length === 0 ? "a path on each copy, nothing on it yet" : "a path on each copy"), takeOff);
        }
        let row: HTMLElement;
        if (isArrangement(level)) row = stack(definition, group, inner, level, undefined);
        else {
          row = el("div", "focus-chips");
          if (isEntryUse(level)) row.append(chip(level.use, entryOf(level.use, hooks.registry).about, () => go({ at: "step", group, step: "use" }), "", VERB_COLOURS.layout));
          if (top && Object.hasOwn(definition.components ?? {}, pathName(group))) row.append(chip(`along ${root.path?.along ?? 0}`, "How far along its path the copies sit", () => go({ at: "step", group, step: "along" }), root.path?.along ? "" : "ghost"));
          row.append(chip("＋", "Apply a layout, a turn, a variation or a motion to it", () => go({ at: "applying", group, inner }), "add"));
        }
        // What each copy holds: a nested path opens as a level of its own; a shape, to change or take off; ＋ Fill puts something more on each.
        const holds = el("div", "focus-holds");
        if (isArrangement(level)) {
          holds.append(el("span", "focus-holds-name", "holds"));
          for (const [key, held] of Object.entries(level.each)) {
            if (isArrangement(held)) {
              const empty = Object.keys(held.each).length === 0;
              holds.append(chip(`${heldLabel(key, held)}${empty ? " · empty" : ""} ›`, `Open ${key}: its copies, its steps, what it holds`, () => go({ at: "group", group, inner: [...inner, key] }), "path"));
            } else holds.append(chip(key, `Change ${key}, or take it off`, () => go({ at: "filling", group, inner, replace: key })));
          }
          const empty = Object.keys(level.each).length === 0;
          holds.append(chip(empty ? "＋ Fill" : "＋", empty ? "Put a shape, another path or a group of the scene on each copy" : "Put something more on each copy, beside what it holds", () => go({ at: "filling", group, inner }), empty ? "fill" : "add"));
        }
        const tools = el("div", "focus-tools");
        if (top) tools.append(allLink("All properties", pathName(group)));
        body.append(row, ...(holds.childElementCount > 0 ? [holds] : []), ...(tools.childElementCount > 0 ? [tools] : []));
        break;
      }
      case "filling": {
        const group = focus.group;
        const inner = focus.inner ?? [];
        const replace = focus.replace;
        const root = rootOf(group)!;
        const level = levelOf(root, inner) as Arrangement;
        head.append(crumbs([...trail(definition, group, inner), { label: replace === undefined ? "Fill" : `Change ${replace}` }], replace === undefined ? "something more on each copy" : "on each copy"));
        // What fills it sized to its copies (`fitted`): how far apart they are.
        const room = spacing(slotsOf(root, hooks.registry, inner).slots);
        const fit = (made: Made) => fitted(made, room, hooks.registry);
        const fill = (made: Made, said: string, name?: string) => {
          if (setRoot(group, addedAt(root, inner, fit(made), name, replace), said) === undefined) go({ at: "group", group, inner });
        };
        const box = el("div", "add-body");
        if (replace !== undefined) {
          const off = el("button", "focus-all danger", `Take ${replace} off`);
          off.type = "button";
          off.addEventListener("click", () => {
            if (setRoot(group, takenOffAt(root, inner, replace), `${replace} taken off`) === undefined) go({ at: "group", group, inner });
          });
          box.append(el("div", "focus-tools", off));
        }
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
        const where = heldLabel(inner.at(-1) ?? group, level);
        section("Shapes", entriesIn(hooks.registry, "shape").map(([name, entry]) => libChip(name, entry.about, () => fill({ use: name }, `${name} on each of ${where}`))));
        section("Paths", entriesIn(hooks.registry, "place").map(([name, entry]) => libChip(name, `An empty ${name} on each copy, to fill in turn: ${entry.about}`, () => fill(emptyPath(name), `a ${name} on each of ${where}`, name), pathPreview(name, hooks.registry))));
        section("Compositions", entriesIn(hooks.registry, "composition").map(([name, entry]) => libChip(name, entry.about, () => fill({ use: name }, `${name} on each of ${where}`))));
        // Groups already in the scene, moved in: each copy then holds that group, one thing edited once.
        if (replace === undefined) {
          const others = Object.keys(definition.arrangements ?? {}).filter((name) => name !== group);
          section("In the scene", others.map((name) => libChip(groupLabel(definition, name), `Move ${name} into ${where}: each copy holds it`, () => {
            const before = hooks.definition();
            if (edit(movedInto(before, group, name, fit, inner), `${name} moved into ${where}`, before) === undefined) go({ at: "group", group, inner });
          })));
        }
        body.append(box);
        break;
      }
      case "applying": {
        const group = focus.group;
        const inner = focus.inner ?? [];
        const root = rootOf(group)!;
        const level = levelOf(root, inner)!;
        head.append(crumbs([...trail(definition, group, inner), { label: "Apply" }], "a step is added and opened"));
        body.append(applyStrip(level, ui(group), (next) => {
          const refused = setLevel(group, inner, next, `applied to ${inner.at(-1) ?? group}`);
          // The step just added, opened.
          if (refused === undefined) go(isArrangement(next) ? { at: "step", group, inner, step: (next.steps ?? []).length - 1 } : { at: "group", group, inner });
          return refused;
        }, () => {
          if (setLevel(group, inner, repeatGroup(level), `${inner.at(-1) ?? group} repeated`) === undefined) go({ at: "group", group, inner });
        }));
        break;
      }
      case "step": {
        const group = focus.group;
        const inner = focus.inner ?? [];
        const root = rootOf(group)!;
        const level = levelOf(root, inner)!;
        const at = focus.step;
        const keep = (next: ArrangementRoot) => setLevel(group, inner, next);
        const here = (label: string) => {
          head.append(crumbs([...trail(definition, group, inner), { label }]));
          if (isArrangement(level) && at !== "use") body.append(stack(definition, group, inner, level, at as number | "count" | "along"));
        };
        if (at === "count" && isArrangement(level)) {
          here("count");
          const count = typeof level.count === "number" ? level.count : 12;
          body.append(numberControl({
            label: "count",
            value: count,
            scale: fallbackScale(count, 1, Math.min(ARRANGEMENT_BUDGET, Math.max(64, count * 4))),
            key: `focus-count:${group}/${inner.join("/")}`,
            head: [el("span", "knob-name", "count")],
            set: (value, final) => (final || ui(group).live ? keep({ ...level, count: Math.max(1, Math.round(value)) }) : undefined),
          }).element);
        } else if (at === "along") {
          here("along");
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
              return setRoot(group, { ...root, path: next === 0 ? rest : { ...rest, along: next } });
            },
          }).element, el("p", "focus-hint", "Every copy moved on along the path by this share of it, the count kept."));
        } else if (at === "use" && isEntryUse(level)) {
          here(level.use);
          body.append(knobRows(level, ui(group), (knobs) => keep({ ...level, knobs }), `focus:${group}`));
        } else if (typeof at === "number" && isArrangement(level)) {
          const steps = level.steps ?? [];
          const step = steps[at]!;
          here(isEntryUse(step) ? step.use : verbOf(step, hooks.registry));
          const set = (changed: Step | undefined) => {
            const next: Arrangement = { ...level, steps: changed === undefined ? steps.filter((_, i) => i !== at) : steps.map((s, i) => (i === at ? changed : s)) };
            const refused = keep(next as ArrangementRoot);
            if (refused === undefined && changed === undefined) go({ at: "group", group, inner });
            return refused;
          };
          // Only its knobs: the stack above says which and shows it; off and remove beside them, small.
          const onOff = el("button", `focus-chip small${step.off === true ? " off" : ""}`, step.off === true ? "off" : "on");
          onOff.type = "button";
          onOff.title = step.off === true ? "Switch this step on" : "Switch this step off";
          onOff.setAttribute("aria-pressed", String(step.off !== true));
          onOff.addEventListener("click", () => set(switched(step, step.off === true)));
          const drop = el("button", "focus-back danger", icon("trash"));
          drop.type = "button";
          drop.title = drop.ariaLabel = "Remove this step";
          drop.addEventListener("click", () => set(undefined));
          head.append(onOff, drop);
          body.append(stepRow(step, ui(group), { index: at, count: steps.length }, {
            set,
            move: (by) => {
              const refused = keep({ ...level, steps: movedStep(steps, at, by) } as ArrangementRoot);
              if (refused === undefined) go({ at: "step", group, inner, step: Math.min(steps.length - 1, Math.max(0, at + by)) });
              return refused;
            },
          }, `focus:${group}/${inner.join("/")}/${at}`, true));
        } else {
          // What the group holds, for a root that is a shape or what each copy holds.
          here("what it holds");
          body.append(madeBody(root as Made, ui(group), (made) => setRoot(group, { ...(made as ArrangementRoot), ...(root.parent === undefined ? {} : { parent: root.parent }), ...(root.path === undefined ? {} : { path: root.path }) }), `focus:${group}`));
        }
        break;
      }
      case "part": {
        const component = focus.component;
        const use = definition.components?.[component];
        const made = use?.made;
        if (made === undefined) head.append(crumbs([...roots(), { label: component }], use?.kind ?? ""));
        else {
          // A copy: the paths it sits in, read from its name, each a crumb to go up to.
          const root = definition.arrangements?.[made];
          const found = root === undefined ? undefined : located(root, made, component);
          head.append(crumbs([...trail(definition, made, found?.inner ?? []), { label: found?.label ?? copyLabel(component, made) }], use?.kind ?? ""));
        }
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

/** A crumb: what it says, and where a tap on it goes (none for the last, which is where the bar is). */
interface Crumb {
  readonly label: string;
  readonly to?: Focus;
}

/**
 * Where a made component sits in its group, read from its name ("ring 3 ring
 * 2 star" in the group ring: copy 3's ring, its copy 2's star): the nested
 * paths down to it, and how it reads ("star · copy 3.2").
 */
function located(root: ArrangementRoot, group: string, component: string): { inner: string[]; label: string } | undefined {
  if (!component.startsWith(`${group} `)) return undefined;
  let rest = component.slice(group.length + 1);
  let made: Made | undefined = pathAt(root, []);
  const inner: string[] = [];
  const copies: string[] = [];
  let last = group;
  while (made !== undefined && isArrangement(made)) {
    const match = /^(\d+)(?: (.+))?$/.exec(rest);
    if (match === null) return undefined;
    copies.push(match[1]!);
    const after = match[2];
    if (after === undefined) break;
    // The longest name the copy holds that the rest begins with.
    const key: string | undefined = Object.keys(made.each).filter((name) => after === name || after.startsWith(`${name} `)).sort((a, b) => b.length - a.length)[0];
    if (key === undefined) return undefined;
    last = key;
    const held: Made = made.each[key]!;
    if (!isArrangement(held)) break;
    inner.push(key);
    made = held;
    rest = after.slice(key.length + 1);
  }
  return { inner, label: `${last} · copy ${copies.join(".")}` };
}
