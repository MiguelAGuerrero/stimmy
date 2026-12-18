// The Hierarchy, as little as the shell needs: one row per entity in the scene,
// the selected one marked, a touch on a row selects it. The tree, meters,
// show/hide and template instances come in slice 2 (docs/editor-plan.md).

import type { Scene } from "../../src/scene/index.ts";

export function renderHierarchy(container: HTMLElement, world: Scene, selected: string, select: (name: string) => void): void {
  const list = document.createElement("ul");
  list.className = "rows";
  for (const name of Object.keys(world.entities)) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    if (name === selected) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => select(name));
    const row = document.createElement("li");
    row.append(button);
    list.append(row);
  }
  container.replaceChildren(list);
}
