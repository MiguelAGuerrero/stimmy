// The Hierarchy, after Unity's Hierarchy and a DAW's track list: the scene's
// entities as a tree, each child under the entity it belongs to.
//
// A row has the entity's shape, in its colour now; its label; a meter of how
// far it is from rest; and an eye to hide it from the scene view while
// editing (it still runs, and Play shows it). A touch on a row selects it.
// Under an entity, each template its routes spawn has a row of its own, with
// how many of its instances that entity has live, of how many it can have
// ("ring 2 of 4"). A template is not selectable: its instances come and go.
//
// It reads entities through their surfaces and their definitions (data), as
// the renderer does.

import { exposedValues, isLive, type LiveEntity, type Scene } from "../../src/scene/index.ts";

export interface HierarchyHooks {
  readonly select: (name: string) => void;
  /** The eye was pressed: hide the entity, or show it again. */
  readonly setHidden: (name: string, hidden: boolean) => void;
}

export interface Hierarchy {
  /** Show the meters, colours and counts as they are now. Call once a frame while it shows. */
  update(world: Scene): void;
}

const GLYPHS: Readonly<Record<string, string>> = { disc: "●", ring: "○" };

/** How far an entity is from rest, 0 to 1: the largest of its ranged properties' distances, each over its range. */
export function activity(live: LiveEntity): number {
  const values = exposedValues(live.entity, live.state);
  let most = 0;
  for (const [name, value] of Object.entries(values)) {
    const property = live.definition.properties[name];
    if (property?.range === undefined) continue;
    const { min, max } = property.range;
    if (max > min) most = Math.max(most, Math.abs(value - property.rest) / (max - min));
  }
  return Math.min(most, 1);
}

/** The entity's fill as a CSS colour, if it exposes one. */
function fill(values: Readonly<Record<string, number>>): string | undefined {
  const [l, c, h] = [values["fill.l"], values["fill.c"], values["fill.h"]];
  return l === undefined || c === undefined || h === undefined ? undefined : `oklch(${l} ${c} ${h})`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function meter(): { root: HTMLElement; set(level: number): void } {
  const root = el("span", "meter");
  root.setAttribute("aria-hidden", "true");
  const bar = el("i", "");
  root.append(bar);
  let shown = -1;
  return {
    root,
    set(level) {
      // Only touch the page when the bar would visibly move.
      if (Math.abs(level - shown) < 0.01) return;
      shown = level;
      bar.style.transform = `scaleX(${level})`;
    },
  };
}

/** Fill `container` with the scene's tree. */
export function renderHierarchy(container: HTMLElement, world: Scene, selected: string, hidden: ReadonlySet<string>, hooks: HierarchyHooks): Hierarchy {
  const updates: ((world: Scene) => void)[] = [];
  const names = Object.keys(world.entities);
  const children = (parent: string | undefined) => names.filter((name) => world.entities[name]!.parent === parent);
  /** The templates each entity's routes spawn. */
  const spawns = (name: string) => [...new Set(world.routes.flatMap((route) => (route.from === name && "spawn" in route ? [route.spawn] : [])))];

  const entityRow = (name: string): HTMLLIElement => {
    const live = world.entities[name]!;
    const label = live.label ?? name;
    const row = el("li", "");
    const line = el("div", "row-line");
    const pick = el("button", "pick");
    pick.type = "button";
    if (name === selected) pick.setAttribute("aria-current", "true");
    const glyph = el("span", "glyph", GLYPHS[live.definition.shape ?? ""] ?? "◇");
    glyph.setAttribute("aria-hidden", "true");
    pick.append(glyph, el("span", "label", label));
    pick.addEventListener("click", () => hooks.select(name));
    const level = meter();
    const eye = el("button", "eye", hidden.has(name) ? "◌" : "◉");
    eye.type = "button";
    eye.setAttribute("aria-pressed", String(hidden.has(name)));
    eye.setAttribute("aria-label", `Hide ${label} in the scene view`);
    eye.title = hidden.has(name) ? "Hidden while editing" : "Shown";
    eye.addEventListener("click", () => hooks.setHidden(name, !hidden.has(name)));
    if (hidden.has(name)) row.classList.add("hidden");
    line.append(pick, level.root, eye);
    row.append(line);
    let tint: string | undefined;
    updates.push((world) => {
      const now = world.entities[name]!;
      level.set(activity(now));
      const colour = fill(exposedValues(now.entity, now.state));
      if (colour !== undefined && colour !== tint) glyph.style.color = tint = colour;
    });

    const below = el("ul", "");
    for (const template of spawns(name)) below.append(templateRow(template, name));
    for (const child of children(name)) below.append(entityRow(child));
    if (below.childElementCount > 0) row.append(below);
    return row;
  };

  const templateRow = (name: string, spawner: string): HTMLLIElement => {
    const template = world.templates[name]!;
    const row = el("li", "template");
    const line = el("div", "row-line");
    line.title = "A template: routes make its instances, which come and go. Live now, of how many it can have.";
    const what = el("span", "pick");
    const glyph = el("span", "glyph", GLYPHS[template.definition.shape ?? ""] ?? "◇");
    glyph.setAttribute("aria-hidden", "true");
    const count = el("span", "count");
    what.append(glyph, el("span", "label", template.label ?? name), count);
    const level = meter();
    line.append(what, level.root, el("span", ""));
    row.append(line);
    let shown = -1;
    updates.push((world) => {
      const { pool, parents } = world.templates[name]!;
      const lit = pool.instances.filter((instance, i) => isLive(pool, instance) && parents[i] === spawner).length;
      level.set(lit / template.size);
      if (lit !== shown) count.textContent = `${(shown = lit)} of ${template.size}`;
    });
    return row;
  };

  const tree = el("ul", "tree");
  for (const root of children(undefined)) tree.append(entityRow(root));
  container.replaceChildren(tree);
  const hierarchy = { update: (world: Scene) => updates.forEach((update) => update(world)) };
  hierarchy.update(world);
  return hierarchy;
}
