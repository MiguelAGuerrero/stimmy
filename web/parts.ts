// Components of one's own (docs/slots-plan.md): what was arranged, with its
// motions, kept under a name on this device and used wherever a shape is
// (src/scene/component.ts). Each is a library entry named "part-<n>", which
// is also the name of the scene it is edited in; what it is called is its
// label, which may change without touching what uses it.

import { LIBRARY as BUILT_IN } from "../src/library/index.ts";
import { answering, chartsBy, componentsIn, controlsOf, createScene, expandRepeats, isArrangement, isBehaviour, isEntryUse, isHole, isMapping, isShapeMade, namesIn, SELF, slotsLeft, slotsOfEntry, type Arrangement, type ArrangementRoot, type Chart, type ComponentUse, type EntityDefinition, type EntryUse, type LibraryEntry, type Made, type Motion, type RackDefinition, type ShapeMade, type Registry, type SceneDefinition } from "../src/scene/index.ts";
import { blankScene, broughtForward } from "./scenes/mine.ts";
import { playedVoicesOf, voiceInput, voiceOf, wayTo } from "./ui/voices.ts";
import { madeListed } from "./scenes/listed.ts";
import { rackBy } from "./ui/compose.ts";

/** What a component keeps: one copy of its groups, by their names, and its motions (`SELF` where it is used). */
export interface Part {
  readonly label: string;
  readonly makes: Arrangement;
  readonly racks: Readonly<Record<string, RackDefinition>>;
  /** Its states, by what in it has them: `SELF`, all of it. */
  readonly charts?: Readonly<Record<string, Chart>>;
  /** Kept since the list has been the order things are drawn in (scenes/listed.ts). */
  readonly listed?: true;
}

const KEY = "stimmy.components";

export const isPart = (name: string): boolean => /^part-\d+$/.test(name);

const listedPart = (part: Part): Part => (part.listed === true ? part : { ...part, makes: madeListed(part.makes), listed: true });

/** A component as kept, or read from a file (scenes/file.ts), in today's words; undefined if it is none. */
export function asPart(value: unknown): Part | undefined {
  const part = value as Part | null | undefined;
  return typeof part?.label === "string" && typeof part.makes?.each === "object" && part.makes.each !== null && typeof part.racks === "object" && part.racks !== null ? listedPart(broughtForward(part)) : undefined;
}

function read(): Record<string, Part> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (kept === null || typeof kept !== "object") return {};
    return Object.fromEntries(Object.entries(kept).flatMap(([key, value]): [string, Part][] => {
      const part = isPart(key) ? asPart(value) : undefined;
      return part === undefined ? [] : [[key, part]];
    }));
  } catch {
    return {};
  }
}

let own = read();

/** The library's entries with the person's components: one object, kept up to date, that the registry holds. */
export const PART_ENTRIES: Record<string, LibraryEntry> = {};
export const partEntry = ({ label, makes, racks, charts }: Part): LibraryEntry => ({ group: "component", label, about: "a component of your own", makes, racks, ...(charts === undefined ? {} : { charts }) });
function offer(): void {
  for (const key of Object.keys(PART_ENTRIES)) delete PART_ENTRIES[key];
  Object.assign(PART_ENTRIES, Object.fromEntries(Object.entries(own).map(([key, part]) => [key, partEntry(part)])), BUILT_IN.entries);
}
offer();

/** The person's components, by key, oldest first. */
export const ownParts = (): Readonly<Record<string, Part>> => own;

function keep(next: Record<string, Part>): string | undefined {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (error) {
    return `not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
  own = next;
  offer();
  return undefined;
}

/** A thing kept in a component: what is empty in it a slot, named after the path it is on; a component's slots nothing fills, slots of this one. */
export function withSlots(made: Made, registry: Registry, taken = new Set<string>()): Made {
  const named = (base: string) => {
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    taken.add(name);
    return name;
  };
  const visit = (it: Made): Made => {
    if (isHole(it)) {
      taken.add(it.slot);
      return it;
    }
    if (isArrangement(it)) {
      const held = Object.entries(it.each);
      if (held.length > 0) return { ...it, each: Object.fromEntries(held.map(([key, inner]) => [key, visit(inner)])) };
      const layout = (it.steps ?? []).find((step) => isEntryUse(step) && step.off !== true);
      const name = named(layout !== undefined && isEntryUse(layout) ? layout.use : "slot");
      return { ...it, each: { [name]: { slot: name, fit: "fit" } } };
    }
    if (!isEntryUse(it)) return it;
    const slots = registry.entries?.[it.use]?.group === "component" ? slotsOfEntry(it.use, registry) : [];
    if (slots.length === 0) return it;
    return { ...it, fill: Object.fromEntries(slots.map((slot) => [slot, it.fill?.[slot] === undefined ? { slot: named(slot) } : visit(it.fill[slot]!)])) };
  };
  return visit(made);
}

/** Whether `rack` moves `components` and nothing else, or moves nothing but is on one. */
const isOn = (rack: RackDefinition, has: ReadonlySet<string>): boolean => {
  const to = isBehaviour(rack) ? rack.moves : isMapping(rack) ? rack.targets : [];
  const names = to.map((move) => move.to.slice(0, move.to.indexOf(".")));
  return names.length > 0 ? names.every((name) => has.has(name)) : isBehaviour(rack) && has.has(rack.on);
};

/** What `to` names it by, where it is a voice's loudness or pitch as well, or the states of the whole. */
const alsoHeard = (to: (component: string) => string) => {
  const its = (text: string): string => {
    const voice = voiceOf(text);
    return voice === undefined ? to(text) : voiceInput(to(voice.voice), voice.gives);
  };
  return its;
};
/** Charts with what they are on and read named by `to`: the whole is "*" to it. */
const chartsNamed = (charts: Readonly<Record<string, Chart>>, to: (component: string) => string): Record<string, Chart> => {
  const whole = (on: string) => (on === "" ? "*" : on);
  const heard = Object.fromEntries(Object.entries(charts).map(([on, chart]) => [whole(on), { ...chart, arrows: Object.fromEntries(Object.entries(chart.arrows).map(([id, arrow]) => [id, { ...arrow, when: arrow.when.map((one) => (voiceOf(one.read) === undefined ? one : { ...one, read: to(one.read) })) }])) }]));
  return Object.fromEntries(Object.entries(chartsBy(heard, to)).map(([on, chart]) => [on === "*" ? "" : on, chart]));
};

/** The groups `groups` of an entity as a component, with the voices and states on them (on anything, where they are `all` there is), the motions that are theirs alone, and which those are. */
export function partFrom(definition: EntityDefinition, on: readonly string[], groups: readonly string[], registry: Registry, all = false): { readonly makes: Arrangement; readonly racks: Record<string, RackDefinition>; readonly charts?: Record<string, Chart>; readonly own: readonly string[] } {
  const taken = new Set<string>();
  const each: Record<string, Made> = {};
  /** What a thing of a group is called in the component. */
  const names = new Map<string, string>();
  // As they are in front of each other: that is the order its copies hold them in.
  const listed = definition.order?.filter((name) => groups.includes(name)) ?? [];
  for (const group of [...listed, ...groups.filter((name) => !listed.includes(name))]) {
    const root = definition.arrangements![group]!;
    const { parent: _parent, ...made } = root;
    each[group] = withSlots(made as Made, registry, taken);
    for (const { component } of controlsOf(group, root, registry)) {
      names.set(component, component === group ? `${SELF} › ${group} (each)` : `${SELF} › ${component}`);
      // And whatever a path holds.
      if (component.endsWith(" (path)")) {
        const held = component.replace(/ \(path\)$/, " (held)");
        names.set(held, `${SELF} › ${held}`);
      }
    }
  }
  // Its voices, held as its shapes are: where one is on a part of it, on that part of each copy.
  for (const { name, play } of playedVoicesOf(definition)) {
    const use = definition.components![name]!;
    if (use.made !== undefined || (play.on === undefined ? !all : !groups.includes(wayTo(play.on)[0]!))) continue;
    const { on: at, ...plays } = play;
    each[name] = {
      kind: use.kind,
      plays: at === undefined ? plays : { ...plays, on: `${SELF} › ${at}` },
      ...(use.hears === undefined ? {} : { hears: use.hears }),
      properties: Object.fromEntries(Object.entries(use.properties ?? {}).map(([key, { rest }]) => [key, rest])),
    } as Made;
    names.set(name, `${SELF} › ${name} (each)`);
  }
  const has = new Set(names.keys());
  const to = alsoHeard((component) => (component === "*" && all ? SELF : names.get(component) ?? component));
  const offered = definition.racks ?? {};
  const own = on.filter((name) => offered[name] !== undefined && isOn(offered[name]!, has));
  const taking = new Set(own);
  // What they read of another motion comes with them.
  for (const name of taking) {
    const text = JSON.stringify(offered[name]);
    for (const other of on) if (offered[other] !== undefined && text.includes(`"${other}.`)) taking.add(other);
  }
  const racks = Object.fromEntries([...taking].map((name): [string, RackDefinition] => {
    const rack = rackBy(offered[name]!, to);
    if (own.includes(name) || !isBehaviour(rack)) return [name, rack];
    // It plays one of theirs, and moves things elsewhere too: only the playing comes.
    return [name, { ...rack, on: `${SELF} › ${groups[0]!}${isArrangement(each[groups[0]!]!) ? " (path)" : " (each)"}`, moves: rack.moves.filter((move) => move.to.startsWith(SELF)) }];
  }));
  const charts = chartsNamed(Object.fromEntries(Object.entries(definition.charts ?? {}).filter(([at]) => (at === "" ? all : has.has(at)))), to);
  return { makes: { count: 1, each }, racks, ...(Object.keys(charts).length === 0 ? {} : { charts }), own };
}

/** A voice of the component's own, as the editor makes it: played by touch, its properties numbers. */
const isVoice = (made: Made): boolean => isShapeMade(made) && made.plays !== undefined && Object.values(made.properties ?? {}).every((value) => typeof value === "number");

/** The entity a component is edited as: its groups and motions, as they were arranged. */
export function definitionOf(part: Part, blank: EntityDefinition): { readonly definition: EntityDefinition; readonly racks: readonly string[] } {
  const back = alsoHeard((component) => {
    if (component === SELF) return "*";
    if (!component.startsWith(`${SELF} › `)) return component;
    const name = component.slice(SELF.length + 3);
    const alone = /^(.*) \(each\)$/.exec(name)?.[1];
    return alone !== undefined && Object.hasOwn(part.makes.each, alone) ? alone : name;
  });
  const voices = Object.entries(part.makes.each).filter(([, made]) => isVoice(made));
  const components = Object.fromEntries(voices.map(([name, made]): [string, ComponentUse] => {
    const { kind, plays, hears, properties } = made as ShapeMade;
    const { on, ...play } = plays as { readonly on?: string };
    return [name, { kind, plays: on === undefined ? play : { ...play, on: on.slice(SELF.length + 3) }, ...(hears === undefined ? {} : { hears }), properties: Object.fromEntries(Object.entries(properties ?? {}).map(([key, rest]) => [key, { rest: rest as number }])) }];
  }));
  return {
    definition: {
      ...blank,
      ...(voices.length === 0 ? {} : { components: { ...blank.components, ...components } }),
      ...(part.charts === undefined ? {} : { charts: chartsNamed(part.charts, back) }),
      arrangements: Object.fromEntries(Object.entries(part.makes.each).filter(([, made]) => !isVoice(made))) as unknown as Record<string, ArrangementRoot>,
       racks: Object.fromEntries(Object.entries(part.racks).map(([name, rack]) => [name, rackBy(rack, back)])),
    },
    racks: Object.keys(part.racks),
  };
}

/** The scene a component is edited in: one entity, and it is all there is. */
export function partScene(part: Part): SceneDefinition {
  const { root: _root, ...blank } = blankScene();
  const canvas = blank.entities.canvas!;
  return { ...blank, entities: { canvas: { ...canvas, ...definitionOf(part, canvas.definition) } } };
}

const freshLabel = (label: string): string => {
  const has = new Set(Object.values(own).map((part) => part.label));
  let at = label;
  for (let n = 2; has.has(at); n++) at = `${label} ${n}`;
  return at;
};

/** Keep a new component; its key, or why it could not be. */
export function addPart(label: string, makes: Arrangement = { count: 1, each: {} }, racks: Part["racks"] = {}, charts?: Part["charts"]): { readonly key: string } | { readonly refused: string } {
  let n = 1;
  while (Object.hasOwn(own, `part-${n}`)) n++;
  const key = `part-${n}`;
  const refused = keep({ ...own, [key]: { label: freshLabel(label), makes, racks, ...(charts === undefined ? {} : { charts }), listed: true } });
  return refused === undefined ? { key } : { refused };
}

/** Keep components a file brought, each under a key nothing has. */
export const bringParts = (parts: Readonly<Record<string, Part>>): string | undefined => (Object.keys(parts).length === 0 ? undefined : keep({ ...own, ...parts }));
/** Take back what `bringParts` kept. */
export function dropParts(keys: readonly string[]): void {
  if (keys.some((key) => Object.hasOwn(own, key))) keep(Object.fromEntries(Object.entries(own).filter(([key]) => !keys.includes(key))));
}

/** Keep the component `key` as its scene is now. */
export function savePart(key: string, scene: SceneDefinition, registry: Registry): string | undefined {
  const was = own[key];
  const canvas = scene.entities.canvas;
  if (was === undefined || canvas === undefined) return "not saved: it is gone";
  if (Object.values(canvas.definition.components ?? {}).some(({ plays }) => plays === undefined)) return "not saved: a component is made of groups";
  const { makes, racks, charts } = partFrom(canvas.definition, canvas.racks, Object.keys(canvas.definition.arrangements ?? {}), registry, true);
  return keep({ ...own, [key]: { label: was.label, makes, racks, ...(charts === undefined ? {} : { charts }), listed: true } });
}

export function renamePart(key: string, label: string): string | undefined {
  const was = own[key];
  return was === undefined ? undefined : keep({ ...own, [key]: { ...was, label } });
}

/** What uses the component `key`: the scenes given, and other components. */
export function partUsers(key: string, scenes: readonly { readonly label: string; readonly scene: unknown }[]): string[] {
  const uses = (value: unknown) => JSON.stringify(value)?.includes(`"use":${JSON.stringify(key)}`) === true;
  return [...new Set([...scenes.filter(({ scene }) => uses(scene)).map(({ label }) => label), ...Object.entries(own).filter(([other, part]) => other !== key && uses(part.makes)).map(([, { label }]) => label)])];
}

/** Whether two versions of a component's groups differ in more than their shapes' own values, which break nothing that uses it. */
const builtAlike = (a: unknown, b: unknown): boolean => {
  const built = (it: unknown) => JSON.stringify(it, (key, value: unknown) => (key === "properties" ? undefined : value));
  return built(a) === built(b);
};

/** What would no longer open were the component `key` changed to `definition`, and why; undefined where all that uses it still would. What did not open before is not held against it. */
export function brokenBy(key: string, definition: EntityDefinition, racks: readonly string[], scenes: () => readonly { readonly label: string; readonly scene: SceneDefinition }[], registry: Registry): string | undefined {
  const was = own[key];
  if (was === undefined) return undefined;
  const { makes, racks: its, charts } = partFrom(definition, racks, Object.keys(definition.arrangements ?? {}), registry, true);
  if (builtAlike([makes, charts], [was.makes, was.charts])) return undefined;
  const { charts: _were, ...rest } = was;
  const next: Registry = { ...registry, entries: { ...registry.entries, [key]: partEntry({ ...rest, makes, racks: its, ...(charts === undefined ? {} : { charts }) }) } };
  const refusal = (scene: SceneDefinition, by: Registry): string | undefined => {
    try {
      // A copy: what a definition expands to is kept by the definition itself.
      createScene(structuredClone(scene), by);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };
  const holds = (it: unknown) => componentsIn(it, registry).has(key);
  const using = [
    ...scenes().filter(({ scene }) => holds(scene)),
    ...Object.entries(own).filter(([it, part]) => it !== key && holds(part.makes)).map(([, part]) => ({ label: part.label, scene: partScene(part) })),
  ];
  for (const { label, scene } of using) {
    const why = refusal(scene, next);
    if (why !== undefined && refusal(scene, registry) === undefined) return `${label} uses this and would not open: ${why}`;
  }
  return undefined;
}

/** Delete a component, unless something uses it: then what does. */
export function deletePart(key: string, scenes: readonly { readonly label: string; readonly scene: unknown }[]): string | undefined {
  const users = partUsers(key, scenes);
  if (users.length > 0) return `used in ${users.join(", ")}`;
  const { [key]: _gone, ...rest } = own;
  return keep(rest);
}

/** The components that can go into what is being edited: not itself, nor one that holds it. */
export function partsFor(editing: string | undefined, registry: Registry): [string, LibraryEntry][] {
  return Object.entries(registry.entries ?? {}).filter(([key, entry]) => entry.group === "component" && (editing === undefined || (key !== editing && !componentsIn(entry.makes, registry).has(editing))));
}

export const isPartUse = (made: Made, registry: Registry): boolean => isEntryUse(made) && registry.entries?.[made.use]?.group === "component";

/** A use of a component as it plays: the entity its groups and motions are, as edited, and the group whose Played section says what it does. */
export interface UsePlayed {
  readonly definition: EntityDefinition;
  readonly racks: readonly string[];
  readonly group: string;
}

/** What plays in a use of a component: its own motion, or the component's. Undefined where it has no path of copies to play. */
export function playedIn(use: EntryUse, registry: Registry): UsePlayed | undefined {
  const entry = registry.entries?.[use.use];
  if (entry?.group !== "component") return undefined;
  const makes = answering(entry.makes as Arrangement, use.motion);
  const paths = Object.entries(makes.each).filter((held): held is [string, Arrangement] => isArrangement(held[1]));
  // What its slots are in, first: that is what a template plays.
  const group = (paths.find(([, made]) => slotsLeft(made).length > 0) ?? paths[0])?.[0];
  if (group === undefined) return undefined;
  // The values it takes are known to each of its groups, as in place (component.ts): what the use gives, but for a formula of the copy it is in, which is not known here.
  const takes = Object.fromEntries(Object.entries(entry.knobs ?? {}).map(([key, { default: own }]) => [key, own]));
  const given = Object.fromEntries(Object.entries(use.knobs ?? {}).filter(([, said]) => namesIn(said).length === 0));
  const each = Object.keys(takes).length === 0 ? makes.each : Object.fromEntries(Object.entries(makes.each).map(([key, made]) => [key, isArrangement(made) ? { ...made, open: true as const, takes, given } : made]));
  const part: Part = { label: "", makes: { ...makes, each }, racks: use.motion?.racks ?? entry.racks ?? {} };
  const { definition, racks } = definitionOf(part, blankScene().entities.canvas!.definition);
  return { definition: expandRepeats(definition, registry), racks, group };
}

/** `use` playing as `played`, changed from `playedIn`: its own from then on. */
export function withMotion(use: EntryUse, played: Pick<UsePlayed, "definition" | "racks">, registry: Registry): EntryUse {
  const groups = Object.entries(played.definition.arrangements ?? {});
  const { racks } = partFrom(played.definition, played.racks, groups.map(([group]) => group), registry);
  const reach = Object.fromEntries(groups.flatMap(([group, root]) => (root.reach === undefined ? [] : [[group, root.reach]])));
  const motion: Motion = { racks, ...(Object.keys(reach).length === 0 ? {} : { reach }) };
  return { ...use, motion };
}
