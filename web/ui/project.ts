// The Project panel, after Unity's Project panel, Unreal's Content Browser
// and a DAW's browser: what the scene is made from. Read-only.
//
//   entities    the running scene's entities: their shape, the racks assigned
//               to them and those offered but not assigned; the selected one
//               marked; choosing one selects it
//   templates   entities made many times, like prefabs: how many at once, and
//               how long each lives
//   racks       the library's racks, with their kind and settings
//   presets     the library's presets by kind (generators, detectors,
//               responses), with their settings
//   phases      the phases state machines and envelopes are built from
//
// It is built from the running scene, so a rack assigned since shows; `update`
// rebuilds it only when what it shows has changed.

import { lookOf, type Registry, type Scene } from "../../src/scene/index.ts";
import { el } from "./dom.ts";

export interface Project {
  /** Show the scene as it runs now, with `selected` marked. Cheap when nothing changed: call while it shows. */
  update(world: Scene, selected: string): void;
}

/** What an entity's racks line says: those assigned, then those offered and not. */
export function racksLine(offered: readonly string[], assigned: readonly string[]): string {
  if (offered.length === 0) return "no racks";
  const on = offered.filter((rack) => assigned.includes(rack));
  const off = offered.filter((rack) => !assigned.includes(rack));
  return [on.length ? `racks: ${on.join(", ")}` : "no racks assigned", ...(off.length ? [`offered: ${off.join(", ")}`] : [])].join(" · ");
}

export function attachProject(container: HTMLElement, registry: Registry, select: (entity: string) => void): Project {
  const section = (title: string, ...items: HTMLElement[]) => el("section", "", el("h4", "", title), el("ul", "items", ...items));
  const item = (name: string, kind: string, about: string) => el("li", "", el("b", "", name), el("span", "kind-of", kind), el("span", "about", about));

  // The library does not change while the page runs: built once.
  const racks = section("Library racks", ...Object.entries(registry.racks).map(([name, entry]) => item(name, entry.kind ?? "rack", entry.settings.join(", "))));
  const kinds = ["generator", "detector", "response"] as const;
  const presets = kinds.map((kind) =>
    section(`${kind[0]!.toUpperCase()}${kind.slice(1)}s`, ...Object.entries(registry.presets).filter(([, entry]) => entry.kind === kind).map(([name, entry]) => item(name, kind, entry.settings.join(", ")))));
  const phases = section("Phases", ...Object.entries(registry.phases).map(([name, entry]) => item(name, "phase", entry.settings.join(", "))));
  const entities = el("section", "", el("h4", "", "Entities"));
  const templates = el("section", "", el("h4", "", "Templates"));
  container.replaceChildren(
    el("p", "hint", "What the scene is made from. Read-only for now; choose an entity to select it."),
    el("div", "project", entities, templates, racks, ...presets, phases),
  );

  let shown = "";
  return {
    update(world, selected) {
      const lines = Object.entries(world.entities).map(([name, live]) => ({
        name,
        label: live.label ?? name,
        shape: lookOf(live.definition) ?? "no shape",
        racks: racksLine(Object.keys(live.definition.racks ?? {}), live.racks),
      }));
      const made = Object.entries(world.templates).map(([name, template]) => ({
        label: template.label ?? name,
        shape: lookOf(template.definition) ?? "no shape",
        about: `${template.size} at once, each for ${template.pool.lifetime} s`,
      }));
      const key = JSON.stringify([selected, lines, made]);
      if (key === shown) return;
      shown = key;
      // A button chosen keeps the focus through the rebuild its choice causes.
      const focused = entities.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.entity : undefined;
      entities.replaceChildren(
        el("h4", "", "Entities"),
        el("ul", "items", ...lines.map((line) => {
          const pick = el("button", "", line.label);
          pick.type = "button";
          pick.dataset.entity = line.name;
          if (line.name === selected) pick.setAttribute("aria-current", "true");
          pick.addEventListener("click", () => select(line.name));
          return el("li", line.name === selected ? "current" : "", pick, el("span", "kind-of", line.shape), el("span", "about", line.racks));
        })),
      );
      if (focused !== undefined) entities.querySelector<HTMLElement>(`[data-entity="${CSS.escape(focused)}"]`)?.focus();
      templates.replaceChildren(el("h4", "", "Templates"), el("ul", "items", ...made.map((t) => item(t.label, t.shape, t.about))));
    },
  };
}
