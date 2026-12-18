// The behaviours panel: every behaviour the selected entity's definition
// offers, each with its description and a switch. Switching one reports the
// new list, in the order the definition lists them.

import type { LiveEntity } from "../../src/scene/index.ts";

export function renderBehaviours(container: HTMLElement, name: string, live: LiveEntity, assign: (behaviours: string[]) => void): void {
  container.replaceChildren();
  const heading = document.createElement("h3");
  heading.className = "entity-name";
  heading.textContent = name;
  container.append(heading);
  const offered = Object.entries(live.definition.behaviours ?? {});
  if (offered.length === 0) {
    const none = document.createElement("p");
    none.className = "hint";
    none.textContent = "No behaviours to assign.";
    container.append(none);
  }
  for (const [behaviour, definition] of offered) {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = live.behaviours.includes(behaviour);
    box.addEventListener("change", () => {
      const chosen = new Set(live.behaviours);
      if (box.checked) chosen.add(behaviour);
      else chosen.delete(behaviour);
      assign(offered.map(([n]) => n).filter((n) => chosen.has(n)));
    });
    const label = document.createElement("label");
    label.className = "check";
    const about = typeof definition.about === "string" ? `: ${definition.about}` : "";
    label.append(box, ` ${behaviour}${about}`);
    container.append(label);
  }
}
