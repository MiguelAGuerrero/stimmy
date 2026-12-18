// The Project panel, after Unity's Project panel, Unreal's Content Browser
// and a DAW's browser: what the scene is made from. Read-only.
//
//   entities    the scene's entities: their shape and the racks they offer
//               (assigned ones marked); choosing one selects it
//   templates   entities made many times, like prefabs: how many at once, and
//               how long each lives
//   racks       the library's racks, with their kind and settings
//   presets     the library's presets by kind (generators, detectors,
//               responses), with their settings
//   phases      the phases state machines and envelopes are built from

import type { Registry, SceneDefinition } from "../../src/scene/index.ts";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function renderProject(container: HTMLElement, scene: SceneDefinition, registry: Registry, select: (entity: string) => void): void {
  const section = (title: string, ...items: HTMLElement[]) => el("section", "", el("h4", "", title), el("ul", "items", ...items));
  const item = (name: string, kind: string, about: string) => el("li", "", el("b", "", name), el("span", "kind-of", kind), el("span", "about", about));

  const entities = Object.entries(scene.entities).map(([name, placement]) => {
    const offered = Object.keys(placement.definition.racks ?? {});
    const racks = offered.map((rack) => (placement.racks.includes(rack) ? rack : `(${rack})`)).join(", ");
    const pick = el("button", "", placement.label ?? name);
    pick.type = "button";
    pick.addEventListener("click", () => select(name));
    return el("li", "", pick, el("span", "kind-of", placement.definition.shape ?? "no shape"), el("span", "about", offered.length ? `racks: ${racks}` : "no racks"));
  });
  const templates = Object.entries(scene.templates ?? {}).map(([name, template]) =>
    item(template.label ?? name, template.definition.shape ?? "no shape", `${template.size} at once, each for ${template.life} s`));
  const racks = Object.entries(registry.racks).map(([name, entry]) => item(name, entry.kind ?? "rack", entry.settings.join(", ")));
  const kinds = ["generator", "detector", "response"] as const;
  const presets = kinds.map((kind) =>
    section(`${kind[0]!.toUpperCase()}${kind.slice(1)}s`, ...Object.entries(registry.presets).filter(([, entry]) => entry.kind === kind).map(([name, entry]) => item(name, kind, entry.settings.join(", ")))));
  const phases = Object.entries(registry.phases).map(([name, entry]) => item(name, "phase", entry.settings.join(", ")));

  container.replaceChildren(
    el("p", "hint", "What the scene is made from. Read-only for now; choose an entity to select it."),
    el("div", "project", section("Entities", ...entities), section("Templates", ...templates), section("Library racks", ...racks), ...presets, section("Phases", ...phases)),
  );
}
