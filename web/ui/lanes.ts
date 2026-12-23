// The Inspector as lanes, like MIDI tracks (docs/mockups/lanes.html): what
// the lanes are, and how they are grouped and filtered, kept apart from the
// DOM so the tests can read it.
//
//   folder    a component, a track folder: its sections inside it, as in
//             Unity, where each component is a foldout
//   section   Transform, Shape, Appearance, Sound, after Unreal's Details
//             categories; what a person looks for, not where it is stored.
//             Rare properties fold under Advanced
//   lane      one property: a colour is one lane of its three channels
//
// Which section a property is in is data: `section` and `advanced` on each
// property of its kind (src/library/components.ts). A property says nothing,
// and it is in Shape.

import { componentProperties, EACH, PATH, SECTIONS, type ComponentUse, type EntityDefinition, type PropertySection, type Registry } from "../../src/scene/index.ts";
import type { Property } from "../../src/core/index.ts";
import type { Knob } from "./entity-graph.ts";

export interface LanePlan {
  readonly knob: Knob;
  readonly section: PropertySection;
  readonly advanced: boolean;
}

export interface SectionPlan {
  readonly section: PropertySection;
  readonly lanes: readonly LanePlan[];
}

export interface FolderPlan {
  readonly component: string;
  readonly kind: string;
  /** How deep it hangs: 0 for a component of the entity, 1 for one nested in it ... */
  readonly depth: number;
  readonly sections: readonly SectionPlan[];
}

/** What the Inspector calls each section. */
export const SECTION_LABELS: Readonly<Record<PropertySection, string>> = { transform: "Transform", shape: "Shape", appearance: "Appearance", sound: "Sound" };

/**
 * Whether a component has lanes of its own. What an arrangement made is its
 * folder's (web/ui/components.ts), not a folder each; but its path is a folder
 * of its own, its place, turn and scale lanes that can be linked like any
 * (docs/path-plan.md); so is what its copies hold, and a group that is one shape.
 */
export const hasLanes = (component: string, use: ComponentUse): boolean => use.made === undefined || use.kind === PATH || use.kind === EACH || use.made === component;

/**
 * The entity's components as folders, each nested one after the component it
 * hangs off, its knobs (every one, its place included) in sections in the
 * Inspector's order, each section's lanes in its kind's order.
 */
export function planLanes(components: Readonly<Record<string, ComponentUse>>, knobs: readonly Knob[], registry: Registry): FolderPlan[] {
  const out: FolderPlan[] = [];
  const children = (parent: string | undefined) => Object.entries(components).filter(([component, use]) => use.parent === parent && hasLanes(component, use));
  const visit = (parent: string | undefined, depth: number) => {
    for (const [component, use] of children(parent)) {
      const properties = componentProperties(use, registry);
      // A kind heard, not seen (a voice), is placed nowhere: it has no Transform.
      const heard = registry.components?.[use.kind]?.heard === true;
      const lanes = knobs.filter((knob) => knob.component === component).map((knob): LanePlan => {
        const own = properties[knob.property.slice(component.length + 1)];
        return { knob, section: own?.section ?? "shape", advanced: own?.advanced === true || (own?.with !== undefined && !(properties[own.with]!.rest > 0)) };
      }).filter((lane) => !(heard && lane.section === "transform"));
      const sections = SECTIONS.map((section) => ({ section, lanes: lanes.filter((lane) => lane.section === section) })).filter((s) => s.lanes.length > 0);
      out.push({ component, kind: use.kind, depth, sections });
      visit(component, depth + 1);
    }
  };
  visit(undefined, 0);
  // Anything nested in what is not there yet (a definition the engine would refuse) still shows.
  for (const [component, use] of Object.entries(components)) {
    if (!hasLanes(component, use) || out.some((f) => f.component === component)) continue;
    const lanes = knobs.filter((knob) => knob.component === component).map((knob): LanePlan => ({ knob, section: "shape", advanced: false }));
    out.push({ component, kind: use.kind, depth: 0, sections: lanes.length === 0 ? [] : [{ section: "shape", lanes }] });
  }
  return out;
}

/** A property as `definition` writes it: on its component's or effect's use, or the entity's own; undefined where it keeps its kind's. */
export function written(definition: EntityDefinition, property: string): Partial<Property> | undefined {
  const dot = property.indexOf(".");
  const component = dot < 0 ? undefined : property.slice(0, dot);
  if (component !== undefined && Object.hasOwn(definition.components ?? {}, component)) return definition.components![component]!.properties?.[property.slice(dot + 1)];
  if (component !== undefined && Object.hasOwn(definition.effects ?? {}, component)) return definition.effects![component]!.properties?.[property.slice(dot + 1)];
  return definition.properties?.[property];
}

/** Whether a lane was changed: any of its properties written otherwise than in what the entity started as. */
export function changed(definition: EntityDefinition, original: EntityDefinition, properties: readonly string[]): boolean {
  return properties.some((property) => JSON.stringify(written(definition, property)) !== JSON.stringify(written(original, property)));
}

/** What the filters show: every lane, those something moves, or those changed (a DAW's "show only tracks with automation"). */
export type LaneFilter = "all" | "moving" | "changed";

/** Whether a lane shows under `filter` and the search `text` (lower case), which matches its name or its component's. */
export function shows(lane: { readonly label: string; readonly component: string; readonly moving: boolean; readonly changed: boolean }, filter: LaneFilter, text: string): boolean {
  if (filter === "moving" && !lane.moving) return false;
  if (filter === "changed" && !lane.changed) return false;
  return text === "" || lane.label.toLowerCase().includes(text) || lane.component.toLowerCase().includes(text);
}

/** A number short enough for a folded line: "80", "0.6", "−12". */
export function brief(value: number): string {
  const a = Math.abs(value);
  const text = a >= 100 ? value.toFixed(0) : a >= 10 ? String(+value.toFixed(1)) : String(+value.toFixed(2));
  return text.replace("-", "−");
}

/** A folded Transform in one line: "x 0 · y 0 · 0° · ×1". */
export function placeLine(values: { readonly x: number; readonly y: number; readonly angle?: number; readonly scale?: number }): string {
  const parts = [`x ${brief(values.x)}`, `y ${brief(values.y)}`];
  if (values.angle !== undefined) parts.push(`${brief(values.angle)}°`);
  if (values.scale !== undefined) parts.push(`×${brief(values.scale)}`);
  return parts.join(" · ");
}

/** A folded section in one line: its lanes' names and values, the first few. */
export function sectionLine(lanes: readonly { readonly label: string; readonly value?: number }[], most = 3): string {
  const said = lanes.slice(0, most).map((lane) => (lane.value === undefined ? lane.label : `${lane.label} ${brief(lane.value)}`));
  return said.join(" · ") + (lanes.length > most ? ` +${lanes.length - most}` : "");
}

/** A lane's last few seconds, for its trace: a ring of samples. */
export class Trace {
  readonly samples: Float32Array;
  private at = 0;
  private count = 0;
  constructor(size = 120) {
    this.samples = new Float32Array(size);
  }
  push(value: number): void {
    this.samples[this.at] = value;
    this.at = (this.at + 1) % this.samples.length;
    this.count = Math.min(this.count + 1, this.samples.length);
  }
  /** The samples, oldest first. */
  values(): number[] {
    const n = this.samples.length;
    const out: number[] = [];
    for (let i = n - this.count; i < n; i++) out.push(this.samples[(this.at + i) % n]!);
    return out;
  }
  /**
   * The samples as heights from 0 (bottom) to 1 (top), framed by their own
   * low and high, but never narrower than `least`, so a still value lies
   * flat in the middle rather than its noise filling the lane.
   */
  heights(least: number): number[] {
    const values = this.values();
    if (values.length === 0) return [];
    let low = Math.min(...values);
    let high = Math.max(...values);
    if (high - low < least) {
      const mid = (high + low) / 2;
      low = mid - least / 2;
      high = mid + least / 2;
    }
    return values.map((v) => (v - low) / (high - low));
  }
}
