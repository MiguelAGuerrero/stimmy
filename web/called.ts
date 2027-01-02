// What the parts of an entity are called to a person, and what each motion of it
// moves and is set to, read from its definition alone.

import { componentKind, componentProperties, isBehaviour, SECTIONS, type BehaviourUse, type LiveEntity } from "../src/scene/index.ts";
import { LIBRARY } from "./library.ts";
import { propertyLabel as propertyName } from "./ui/components.ts";
import { partLabel } from "./ui/compose.ts";
import { effectKnobs, knobPages, type Knob } from "./ui/entity-graph.ts";
import { propertyIcon, valueIcon } from "./ui/icons.ts";
import { hasLanes } from "./ui/lanes.ts";
import { kindOf, linksOn, movedOnWhole, suits, useOf, type Driver } from "./ui/links.ts";
import { type MotionAim, type MotionThing } from "./ui/motion-picker.ts";
import { type TimelineProperty } from "./ui/timeline.ts";
import { type Armed } from "./ui/tray.ts";
import { markWords, wordOf } from "./vocabulary.ts";

/**
 * The Timeline's property lanes: each component's properties by its kind's
 * words, under the component, a colour as one lane, a place left out until
 * something moves it (as All lists them). Properties outside any
 * component follow by their names.
 */
export function timelineProperties(live: LiveEntity): TimelineProperty[] {
  const specs = live.entity.patch.properties;
  const rangeOf = (property: string) => (specs[property]?.range === undefined ? {} : { range: specs[property]!.range! });
  const components = live.definition.components ?? {};
  // A group's hundreds of copies would be thousands of lanes, each recorded every step: its path and what its copies hold stand for them.
  const lanes: TimelineProperty[] = knobPages(live, LIBRARY).filter((page) => hasLanes(page.component, components[page.component]!)).flatMap((page) => page.knobs.map((knob) => ({
    name: knob.property, label: knob.label, group: knob.component,
    ...(knob.channels === undefined ? rangeOf(knob.property) : { colour: knob.channels }),
  })));
  for (const property of Object.keys(specs)) if (!Object.hasOwn(components, property.split(".")[0]!)) lanes.push({ name: property, ...rangeOf(property) });
  return lanes;
}

/** An input of the scene, and what it is called; none where the scene has none of the name. */
export const calledNow = (input: string) => {
  const word = wordOf(input);
  return word === undefined ? undefined : { input, label: word.label };
};

/** The formulas that take nothing, the scene's and the library's, by name: each a value a link or an arrow can read. */
export const formulaValues = (): string[] => Object.entries(LIBRARY.functions ?? {}).filter(([name, { params }]) => params.length === 0 && /^\w+$/.test(name)).map(([name]) => name);

/** What a motion is called, and what a link made of it is named. */
export const expressionLabel = (behaviour: string): string => LIBRARY.expressions?.[behaviour]?.label ?? behaviour;

/** The sound's word a link hears: its first beat, else its first hold, else a level. */
export function soundWord(words: readonly string[]): { word: string; shape: NonNullable<ReturnType<typeof wordOf>>["shape"] } | undefined {
  const shaped = words.map((word) => ({ word, shape: wordOf(word)?.shape })).filter((w): w is { word: string; shape: NonNullable<typeof w.shape> } => w.shape !== undefined);
  return shaped.find((w) => w.shape === "moment") ?? shaped.find((w) => w.shape === "span") ?? shaped[0];
}

/** What a new behaviour from `armed` is called. */
export function rackName(armed: Armed): string {
  const driver = armed.driver;
  if (driver.kind === "motion") {
    const base = expressionLabel(driver.motion);
    return driver.by === undefined || !Object.values(useOf(driver, {})?.in ?? {}).includes(driver.by) ? base : `${base} by ${wordOf(driver.by)?.label ?? driver.by}`;
  }
  if (driver.kind === "input" || driver.kind === "sound") {
    const label = expressionLabel(useOf(driver, {})!.behaviour);
    return driver.shape === "moment" || driver.shape === "span" ? `${armed.chip.label} ${label}` : `${label} ${armed.chip.label}`;
  }
  return armed.chip.label;
}

/** What the editor calls a component (`partLabel`): a group's path by its group ("ring"), the rest by name. */
export const groupLabel = (live: LiveEntity, component: string): string => partLabel(live.definition, component);

/** What the editor calls a property: its component and its kind's label for it ("disc size"). */
export function propertyLabel(live: LiveEntity, property: string): string {
  for (const page of knobPages(live, LIBRARY, true)) for (const knob of page.knobs) if ((knob.channels ?? [knob.property]).includes(property)) return `${groupLabel(live, page.component)} ${knob.label}`;
  return property;
}

/** One property of `live` as a knob by itself: a colour's hue alone, not the colour. */
export function knobOf(live: LiveEntity, property: string): Knob | undefined {
  const dot = property.indexOf(".");
  const component = property.slice(0, dot);
  if (live.definition.effects?.[component] !== undefined) return effectKnobs(live.definition, LIBRARY).find((knob) => knob.property === property);
  const use = live.definition.components?.[component];
  const spec = use === undefined ? undefined : componentProperties(use, LIBRARY)[property.slice(dot + 1)];
  if (use === undefined || spec === undefined) return undefined;
  return {
    property, component, label: propertyName(property.slice(dot + 1), spec, componentKind(use, LIBRARY).colourLabels ?? {}), type: spec.type, rest: spec.rest,
    ...(spec.range === undefined ? {} : { min: spec.range.min, max: spec.range.max }), ...(spec.wraps === true ? { wraps: true } : {}),
  };
}

/** The whole colour `property` is a channel of, if it is one. */
export const colourOf = (live: LiveEntity, property: string): Knob | undefined => knobPages(live, LIBRARY).flatMap((page) => page.knobs).find((knob) => knob.channels?.includes(property) === true);

/** The motion a driver plays, by name; undefined where nothing can play it. */
export function motionOf(live: LiveEntity, driver: Driver): string | undefined {
  if (driver.kind !== "shared") return useOf(driver, markWords())?.behaviour;
  const use = live.definition.racks?.[driver.rack];
  return use !== undefined && isBehaviour(use) ? use.behaviour : undefined;
}

/** Whether `driver` has something to do on `property`: a tint, on the colour it is part of. */
export function reaches(live: LiveEntity, driver: Driver, property: string): boolean {
  const motion = motionOf(live, driver);
  const knob = knobOf(live, property);
  if (motion === undefined || knob === undefined) return false;
  const on = kindOf(motion) === "tint" ? colourOf(live, property) : knob;
  if (on === undefined || !suits(motion, on)) return false;
  return driver.kind !== "shared" || !linksOn(live.definition, live.racks, on).some((tag) => tag.rack === driver.rack);
}

/** What of `use`'s says a copy on another entity keeps: those of the scene's inputs, as the entity's motions stay with it. */
export function copiedAdds(use: BehaviourUse): { adds?: BehaviourUse["adds"] } {
  const adds = Object.fromEntries(Object.entries(use.adds ?? {}).map(([port, list]) => [port, list.filter((add) => !add.from.includes(".")).map(({ by: _, ...add }) => add)]).filter(([, list]) => list!.length > 0));
  return Object.keys(adds).length === 0 ? {} : { adds };
}

/** What `rack`'s link on `property` is an amount of: for a colour mixed, all of it. */
export function linkedKnob(live: LiveEntity, property: string, rack: string): Knob | undefined {
  const knob = knobOf(live, property);
  const mixes = knob !== undefined && linksOn(live.definition, live.racks, knob).some((tag) => tag.rack === rack && tag.mixes);
  return mixes ? colourOf(live, property) ?? knob : knob;
}

/** The components a motion of `scope` can be put on: itself, or all that the entity holds by itself. */
export const onOf = (live: LiveEntity, scope: string | undefined): readonly string[] =>
  scope !== undefined ? [scope] : knobPages(live, LIBRARY, true).map((page) => page.component).filter((component) => ((use) => use.parent === undefined && use.kind !== "voice")(live.definition.components![component]!));

/** What a motion of `scope` can be aimed at: each component with every value it has, its place first (`SECTIONS`). */
export function aimsOf(live: LiveEntity, scope: string | undefined): MotionThing[] {
  const pages = knobPages(live, LIBRARY, true);
  return onOf(live, scope).flatMap((component) => {
    const use = live.definition.components?.[component];
    const page = pages.find((one) => one.component === component);
    if (use === undefined || page === undefined) return [];
    const specs = componentProperties(use, LIBRARY);
    const section = (knob: Knob) => SECTIONS.indexOf(specs[knob.property.slice(component.length + 1)]?.section ?? "shape");
    const values = [...page.knobs].sort((a, b) => section(a) - section(b)).map((knob) => ({ key: knob.property, label: knob.label, icon: valueIcon(knob.label) ?? propertyIcon(knob.property, knob.type) }));
    return [{ key: component, label: groupLabel(live, component), values }];
  });
}

/** What `motion` would move of what is aimed at: the values picked, if it suits them all; with none picked, what it usually moves. */
export function movedBy(live: LiveEntity, scope: string | undefined, motion: string, aim: MotionAim): Knob[] {
  const components = live.definition.components ?? {};
  const knobs = knobPages(live, LIBRARY, true).flatMap((page) => page.knobs);
  if (aim.values.length > 0) {
    const chosen = knobs.filter((knob) => aim.values.includes(knob.property));
    return chosen.every((knob) => suits(motion, knob)) ? chosen : [];
  }
  return onOf(live, aim.thing ?? scope).flatMap((component) => movedOnWhole(motion, component, components[component]?.kind ?? "", knobs, Object.entries(components).filter(([, use]) => use.parent === component).map(([child, use]) => ({ component: child, kind: use.kind }))));
}
