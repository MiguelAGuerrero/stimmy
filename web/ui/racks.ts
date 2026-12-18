// The racks panel: every rack the selected entity's definition
// offers, each with its description and a switch. Switching one reports the
// new list, in the order the definition lists them.

import type { LiveEntity } from "../../src/scene/index.ts";

export function renderRacks(container: HTMLElement, label: string, live: LiveEntity, assign: (racks: string[]) => void): void {
  container.replaceChildren();
  const heading = document.createElement("h3");
  heading.className = "entity-name";
  heading.textContent = `Racks: ${label}`;
  container.append(heading);
  const offered = Object.entries(live.definition.racks ?? {});
  if (offered.length === 0) {
    const none = document.createElement("p");
    none.className = "hint";
    none.textContent = "No racks to assign.";
    container.append(none);
  }
  for (const [rack, definition] of offered) {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = live.racks.includes(rack);
    box.addEventListener("change", () => {
      const chosen = new Set(live.racks);
      if (box.checked) chosen.add(rack);
      else chosen.delete(rack);
      assign(offered.map(([n]) => n).filter((n) => chosen.has(n)));
    });
    const label = document.createElement("label");
    label.className = "check";
    const about = typeof definition.about === "string" ? `: ${definition.about}` : "";
    label.append(box, ` ${rack}${about}`);
    container.append(label);
  }
}
