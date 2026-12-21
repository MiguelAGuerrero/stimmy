// The Hierarchy, after Unity's Hierarchy and a DAW's track list: the scene's
// entities as a tree, each child under the entity it belongs to. It is pinned
// at the top of the Inspector, which shows the entity selected in it: one
// panel, not two (step 142).
//
// With one entity, and nothing under it, the strip hides: the Inspector's
// header already names it.
//
// A row has the entity's shape, in its colour now; its label; and an eye to
// hide it from the scene view while editing (it still runs, and Play shows
// it). A touch on a row selects it. How far an entity is from rest shows in
// the Inspector's bars, and the templates its routes spawn, with how many are
// live, in its Events.
//
// A repeated placement whose copies run as one group (docs/performance-plan.md,
// B) is one row, "tile ×61", after Niagara's emitter and a prefab: a touch
// selects the copy being watched (the one last picked, else the first), and
// the Inspector's edits go to every copy. Its colour is the watched copy's;
// its eye hides them all. What belongs to any copy is listed under it.
//
// It reads entities through their surfaces and their definitions (data), as
// the renderer does.

import { icon } from "./icons.ts";
import { colourOf, exposedValues, type Registry, type Scene } from "../../src/scene/index.ts";

export interface HierarchyHooks {
  /** Where component kinds are found: their glyphs and colours. */
  readonly registry: Registry;
  readonly select: (name: string) => void;
  /** The eye was pressed: hide the entity (or the group, by its name), or show it again. */
  readonly setHidden: (name: string, hidden: boolean) => void;
}

export interface Hierarchy {
  /** Show the colours as they are now. Call once a frame while it shows. */
  update(world: Scene): void;
}

/** A colour as CSS, or undefined. */
function css(colour: { l: number; c: number; h: number } | undefined): string | undefined {
  return colour === undefined ? undefined : `oklch(${colour.l} ${colour.c} ${colour.h})`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Fill `container` with the scene's tree; `always` shows it with one row too (the crumb menu, ui/drill.ts). */
export function renderHierarchy(container: HTMLElement, world: Scene, selected: string, hidden: ReadonlySet<string>, hooks: HierarchyHooks, always = false): Hierarchy {
  const updates: ((world: Scene) => void)[] = [];
  const names = Object.keys(world.entities);
  /** A copy in a group, other than its first, has no row: its group's row stands for it. */
  const listed = (name: string) => world.copies[name] === undefined || world.copies[name]!.lane === 0;
  /** A group's copies, or the entity alone. */
  const members = (name: string) => (world.copies[name] === undefined ? [name] : world.groups[world.copies[name]!.group]!.copies);
  const children = (parent: string | undefined) => names.filter((name) => listed(name) && world.entities[name]!.parent === parent);

  const entityRow = (first: string, hiddenBy?: string): HTMLLIElement => {
    const copy = world.copies[first];
    const group = copy === undefined ? undefined : world.groups[copy.group]!;
    // A group's row selects, and shows, the copy watched: the selected one if it is a copy, else the first.
    const name = group !== undefined && group.copies.includes(selected) ? selected : first;
    // What the eye hides: the entity, or the whole group.
    const key = copy === undefined ? first : copy.group;
    const live = world.entities[name]!;
    const label = group === undefined ? live.label ?? name : `${group.label ?? copy!.group} ×${group.copies.length}`;
    const row = el("li", "");
    // A child of a hidden entity is hidden with it: dimmed, and saying so (37.M1).
    if (hiddenBy !== undefined) {
      row.classList.add("hidden", "by-parent");
      row.title = `Hidden with ${hiddenBy}`;
    }
    const line = el("div", "row-line");
    const pick = el("button", "pick");
    pick.type = "button";
    pick.dataset.key = `pick:${name}`;
    if (hiddenBy !== undefined) pick.setAttribute("aria-description", `hidden with ${hiddenBy}`);
    if (name === selected) pick.setAttribute("aria-current", "true");
    // What it is, as an icon in its own colour.
    const glyph = el("span", "glyph");
    glyph.append(icon("entity"));
    pick.append(glyph, el("span", "label", label));
    if (group !== undefined) {
      pick.title = `${group.copies.length} copies, running as one: edits change them all`;
      if (name === selected) pick.append(el("span", "count", live.label ?? name));
    }
    pick.addEventListener("click", () => hooks.select(name));
    const eye = el("button", "eye");
    eye.append(icon(hidden.has(key) ? "eyeOff" : "eye"));
    eye.type = "button";
    eye.dataset.key = `eye:${key}`;
    eye.setAttribute("aria-pressed", String(hidden.has(key)));
    eye.setAttribute("aria-label", `Hide ${label} in the scene view`);
    eye.title = hidden.has(key) ? "Hidden while editing" : "Shown";
    eye.addEventListener("click", () => hooks.setHidden(key, !hidden.has(key)));
    if (hidden.has(key)) row.classList.add("hidden");
    line.append(pick, eye);
    row.append(line);
    let tint: string | undefined;
    updates.push((world) => {
      const now = world.entities[name]!;
      const colour = css(colourOf(now.definition, exposedValues(now.entity, now.state), hooks.registry));
      if (colour !== undefined && colour !== tint) glyph.style.color = tint = colour;
    });

    const below = el("ul", "");
    const hides = hidden.has(key) ? label : hiddenBy;
    for (const member of members(first)) for (const child of children(member)) below.append(entityRow(child, hides));
    if (below.childElementCount > 0) row.append(below);
    return row;
  };

  const tree = el("ul", "tree");
  for (const root of children(undefined)) tree.append(entityRow(root));
  // Focus stays on the same row's button across a rebuild (36.M3).
  const focused = (document.activeElement as HTMLElement | null)?.closest?.("[data-key]") as HTMLElement | null;
  const key = focused !== null && container.contains(focused) ? focused.dataset.key : undefined;
  container.replaceChildren(tree);
  // One row says nothing the Inspector's header below it does not: the strip shows from two.
  container.hidden = !always && tree.querySelectorAll("li").length < 2;
  if (key !== undefined) tree.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  const hierarchy = { update: (world: Scene) => updates.forEach((update) => update(world)) };
  hierarchy.update(world);
  return hierarchy;
}
