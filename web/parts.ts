// Components of one's own (docs/slots-plan.md): what was arranged, with its
// motions, kept under a name on this device and used wherever a shape is
// (src/scene/component.ts). Each is a library entry named "part-<n>", which
// is also the name of the scene it is edited in; what it is called is its
// label, which may change without touching what uses it.
//
// Those kept here are the library's, published from a scene (named.ts). A
// scene has its own, and a copy of each of the library's it uses: they are in
// the scene (`SceneDefinition.components`), and the one being edited is
// `partName(scene, key)`, "mine-3~part-17".

import { LIBRARY as BUILT_IN } from "../src/library/index.ts";
import { answering, chartsBy, componentsIn, controlsOf, createScene, expandRepeats, isArrangement, isBehaviour, isEntryUse, isHole, isMapping, isShapeMade, namesIn, SELF, slotsLeft, slotsOfEntry, withNamed, type Arrangement, type ArrangementRoot, type Chart, type ComponentUse, type EntityDefinition, type InputDefinitions, type EntryUse, type KnobSpec, type LibraryEntry, type Made, type Motion, type OwnFunctions, type RackDefinition, type ShapeMade, type Registry, type SceneDefinition } from "../src/scene/index.ts";
import { libraryFormulas } from "./kept-formulas.ts";
import { blankScene, broughtForward, mineScenes, saveMine } from "./scenes/mine.ts";
import { inputsBrought, reached, strings, withInputsOf } from "./reads.ts";
import { SINGER } from "./scenes/singer.ts";
import { playedVoicesOf, voiceInput, voiceOf, wayTo } from "./ui/voices.ts";
import { madeListed } from "./scenes/listed.ts";
import { pathSplit, rackBy } from "./ui/compose.ts";

/** What a component keeps: one copy of its groups, by their names, and its motions (`SELF` where it is used). */
export interface Part {
  readonly label: string;
  readonly makes: Arrangement;
  readonly racks: Readonly<Record<string, RackDefinition>>;
  /** Its states, by what in it has them: `SELF`, all of it. */
  readonly charts?: Readonly<Record<string, Chart>>;
  /** The formulas it came with, which only it knows. */
  readonly functions?: OwnFunctions;
  /** The inputs it reads that not every scene has, of the scene its main is in: a scene that takes it is given those it lacks. */
  readonly inputs?: InputDefinitions;
  /** The values it takes, and what it is: only for one made in code. */
  readonly knobs?: Readonly<Record<string, KnobSpec>>;
  readonly about?: string;
  /** The scene its main is in (scenes/mine.ts), where it is changed: this is a copy of it. Where that is gone, or it says none, it is changed here. */
  readonly home?: string;
  /** Here only because another uses it, so it is not offered by itself. */
  readonly carried?: true;
  /** Kept since the list has been the order things are drawn in (scenes/listed.ts). */
  readonly listed?: true;
}

const KEY = "stimmy.components";

/** Entries the library once offered and a scene has of its own now: what still names one is given a copy. */
export const FORMER: Readonly<Record<string, LibraryEntry>> = { singer: SINGER };

/** Whether `key` is what a component goes by. */
export const isPartKey = (key: string): boolean => /^part-\d+$/.test(key) || Object.hasOwn(FORMER, key);
/** The components `value` holds, by key: not what those hold. */
export function componentsUsed(value: unknown): Set<string> {
  const out = new Set<string>();
  strings(value, (text, key) => key === "use" && isPartKey(text) && out.add(text));
  return out;
}
/** Whether `name` is the scene a component is edited in. */
export const isPart = (name: string): boolean => /^(mine-\d+~)?part-\d+$/.test(name);
/** The scene the component `key` of the scene `host` is edited in. */
export const partName = (host: string, key: string): string => `${host}~${key}`;
/** The component edited in the scene `name`, and the scene it is of; no scene for one of the library's. */
export function partAt(name: string): { readonly key: string; readonly host?: string } {
  const at = name.indexOf("~");
  return at < 0 ? { key: name } : { host: name.slice(0, at), key: name.slice(at + 1) };
}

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
      const part = isPartKey(key) ? asPart(value) : undefined;
      return part === undefined ? [] : [[key, part]];
    }));
  } catch {
    return {};
  }
}

/** `parts` with those of `FORMER` they use and lack. */
function complete(parts: Record<string, Part>): Record<string, Part> {
  const text = JSON.stringify(parts);
  const lacks = Object.entries(FORMER).filter(([key]) => !Object.hasOwn(parts, key) && text.includes(`"use":${JSON.stringify(key)}`));
  return lacks.length === 0 ? parts : { ...parts, ...Object.fromEntries(lacks.map(([key, entry]): [string, Part] => [key, { ...partOf(entry), carried: true }])) };
}

/** An entry as a component kept. */
export function partOf({ label = "Component", makes, racks = {}, charts, functions, knobs, about }: LibraryEntry): Part {
  return { label, makes: makes as Arrangement, racks, ...(charts === undefined ? {} : { charts }), ...(functions === undefined ? {} : { functions }), ...(knobs === undefined ? {} : { knobs, about }), listed: true };
}

let own = complete(read());

/** The library's entries with the person's components: one object, kept up to date, that the registry holds. */
export const PART_ENTRIES: Record<string, LibraryEntry> = {};
export const partEntry = ({ label, makes, racks, charts, functions, knobs, about }: Part): LibraryEntry => ({ group: "component", label, about: about ?? "a component of your own", makes, racks, ...(charts === undefined ? {} : { charts }), ...(functions === undefined ? {} : { functions }), ...(knobs === undefined ? {} : { knobs }) });

/** What a scene names for itself. */
export type Named = Pick<SceneDefinition, "components" | "formulas" | "inputs">;
/** The scene the page edits: what it names is over the library's (`editedNames`). */
let here: Named | undefined;
let functions: OwnFunctions = {};
/** The formulas known everywhere, beside the entries: another object whenever they change. */
export const partFormulas = (): OwnFunctions => functions;
function offer(): void {
  const kept = withNamed({ entries: {} } as Registry, Object.fromEntries(Object.entries(own).map(([key, part]) => [key, partEntry(part)])));
  const all = here === undefined ? kept : withNamed(kept, here.components ?? {}, { ...libraryFormulas(), ...here.formulas });
  functions = all.functions ?? {};
  for (const key of Object.keys(PART_ENTRIES)) delete PART_ENTRIES[key];
  Object.assign(PART_ENTRIES, all.entries, BUILT_IN.entries);
}
offer();
/** The page edits a scene that names `named` for itself: the library, as the page runs on it, knows them too, and the library's formulas. */
export function editedNames(named: Named): void {
  here = named;
  offer();
}

/** The library's components, by key, oldest first. */
export const ownParts = (): Readonly<Record<string, Part>> => own;

/** `scene` with the inputs that the components it uses read and it lacks: each as it was where that was made. One it has, whatever it is, stays its own. The same scene where it lacks none. */
export function givenInputs(scene: SceneDefinition): SceneDefinition {
  const { components = {}, ...rest } = scene;
  const all = { ...Object.fromEntries(Object.entries(own).map(([key, part]) => [key, partEntry(part)])), ...components };
  let inputs = scene.inputs ?? {};
  for (const [key, { makes, racks, charts, functions: its }] of Object.entries(reached(all, rest, componentsUsed))) inputs = withInputsOf(inputs, [makes, racks, charts, its], own[key]?.inputs);
  return inputs === (scene.inputs ?? inputs) ? scene : { ...scene, inputs };
}

/** Keep `next` as all the library's there are; a message if they could not be. */
export function keepParts(next: Record<string, Part>): string | undefined {
  next = complete(next);
  // One here for another goes with the last that uses it.
  for (let spare = true; spare;) {
    const gone = Object.keys(next).find((key) => next[key]!.carried === true && !Object.entries(next).some(([other, part]) => other !== key && JSON.stringify(part.makes).includes(`"use":${JSON.stringify(key)}`)));
    spare = gone !== undefined;
    if (gone !== undefined) next = Object.fromEntries(Object.entries(next).filter(([key]) => key !== gone));
  }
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
    const { parent: _parent, main: _main, ...made } = root;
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

/** `definition` with its group `group` where a component has it: its place is the whole's, not the component's. */
export function withoutPlace(definition: EntityDefinition, group: string): EntityDefinition {
  const { path, ...root } = definition.arrangements![group]!;
  const { shape } = pathSplit(path);
  return { ...definition, arrangements: { ...definition.arrangements, [group]: { ...root, ...(shape === undefined ? {} : { path: shape }) } as ArrangementRoot } };
}
/** The group of `definition` that is the main of the component `key`, if one is. */
export const mainGroup = (definition: EntityDefinition, key: string): string | undefined => Object.entries(definition.arrangements ?? {}).find(([, { main }]) => main === key)?.[0];
/** `components`, a scene's, as the mains among an entity's groups have them now: undefined where that is as they are. */
export function fromMains(definition: EntityDefinition, on: readonly string[], components: NonNullable<Named["components"]>, registry: Registry): NonNullable<Named["components"]> | undefined {
  let next: NonNullable<Named["components"]> | undefined;
  for (const [group, { main }] of Object.entries(definition.arrangements ?? {})) {
    if (main === undefined || mainGroup(definition, main) !== group || !Object.hasOwn(components, main)) continue;
    const { makes, racks, charts } = partFrom(withoutPlace(definition, group), on, [group], registry);
    const { charts: _charts, ...was } = components[main]!;
    const now = { ...was, makes, racks, ...(charts === undefined ? {} : { charts }) } as LibraryEntry;
    if (JSON.stringify([now.makes, now.racks, now.charts]) !== JSON.stringify([was.makes, was.racks, _charts])) next = { ...(next ?? components), [main]: now };
  }
  return next;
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

/** The scene a component is edited in: one entity, and it is all there is; with what the scene it is of names, `named`, its own formulas over that's, and the inputs of that scene, or, for one of the library's, those it brings. */
export function partScene(part: Part, named: Named = {}): SceneDefinition {
  const { root: _root, ...blank } = blankScene();
  const canvas = blank.entities.canvas!;
  const formulas = { ...named.formulas, ...part.functions };
  const inputs = withInputsOf(named.inputs ?? blank.inputs!, [part.makes, part.racks, part.charts, part.functions], part.inputs);
  return givenInputs({ ...blank, inputs, ...(named.components === undefined ? {} : { components: named.components }), ...(Object.keys(formulas).length === 0 ? {} : { formulas }), entities: { canvas: { ...canvas, ...definitionOf(part, canvas.definition) } } });
}
/** Whether a component can be edited as a scene of its own: not one made in code, with values it takes. */
export const isEditable = ({ knobs }: Pick<LibraryEntry, "knobs">): boolean => knobs === undefined;

let lastKey = 0;
/** A key no component has, here or in another scene. */
export const freshKey = (): string => `part-${(lastKey = Math.max(lastKey + 1, Date.now()))}`;

/** `label`, numbered where a component of the library's or one of `more` is called that. */
export const freshLabel = (label: string, more: readonly (string | undefined)[] = []): string => {
  const has = new Set([...Object.values(own).map((part) => part.label), ...more]);
  let at = label;
  for (let n = 2; has.has(at); n++) at = `${label} ${n}`;
  return at;
};

/** Keep a new component in the library; its key, or why it could not be. */
export function addPart(label: string, makes: Arrangement = { count: 1, each: {} }, racks: Part["racks"] = {}, charts?: Part["charts"]): { readonly key: string } | { readonly refused: string } {
  const key = freshKey();
  const refused = keepParts({ ...own, [key]: { label: freshLabel(label), makes, racks, ...(charts === undefined ? {} : { charts }), listed: true } });
  return refused === undefined ? { key } : { refused };
}

/** Keep the component edited in the scene `name` as that is now: in the library, or in the scene it is of. */
export function savePart(name: string, scene: SceneDefinition, registry: Registry): string | undefined {
  const { key, host } = partAt(name);
  const its = host === undefined ? undefined : mineScenes()[host]?.scene;
  const was = host === undefined ? own[key] : its?.components?.[key];
  const canvas = scene.entities.canvas;
  if (was === undefined || canvas === undefined) return "not saved: it is gone";
  if (Object.values(canvas.definition.components ?? {}).some(({ plays }) => plays === undefined)) return "not saved: a component is made of groups";
  const { makes, racks, charts } = partFrom(canvas.definition, canvas.racks, Object.keys(canvas.definition.arrangements ?? {}), registry, true);
  const { charts: _charts, functions: had = {}, ...rest } = was;
  const formulas = Object.entries(scene.formulas ?? {});
  // One of the library's knows no formulas but its own.
  const mine = Object.fromEntries(formulas.filter(([it]) => host === undefined || Object.hasOwn(had, it)));
  const made = { ...rest, makes, racks, ...(charts === undefined ? {} : { charts }), ...(Object.keys(mine).length === 0 ? {} : { functions: mine }) };
  if (its === undefined) {
    // Changed here, it is the library's from now on, though its scene come back.
    const { home: _home, inputs: _inputs, ...part } = made as Part;
    const inputs = inputsBrought([makes, racks, charts, mine], scene.inputs);
    return keepParts({ ...own, [key]: { ...part, ...(Object.keys(inputs).length === 0 ? {} : { inputs }), listed: true } });
  }
  const others = Object.fromEntries(formulas.filter(([it]) => !Object.hasOwn(had, it)));
  // One of the scene's that the component's own stands over is not seen here: it stays as it is.
  for (const [it, fn] of Object.entries(its.formulas ?? {})) if (Object.hasOwn(had, it)) others[it] = fn;
  const { formulas: _formulas, ...bare } = its;
  return saveMine(host!, givenInputs({ ...bare, ...(Object.keys(others).length === 0 ? {} : { formulas: others }), components: { ...its.components, ...scene.components, [key]: made as LibraryEntry } }));
}

/** Call the component edited in the scene `name` `label`. */
export function renamePart(name: string, label: string): string | undefined {
  const { key, host } = partAt(name);
  if (host === undefined) {
    const was = own[key];
    return was === undefined ? undefined : keepParts({ ...own, [key]: { ...was, label } });
  }
  const scene = mineScenes()[host]?.scene;
  const was = scene?.components?.[key];
  return was === undefined ? undefined : saveMine(host, { ...scene!, components: { ...scene!.components, [key]: { ...was, label } } });
}

/** Whether the component edited in the scene `name` is still kept. */
export function isPartKept(name: string): boolean {
  const { key, host } = partAt(name);
  return host === undefined ? Object.hasOwn(own, key) : Object.hasOwn(mineScenes()[host]?.scene.components ?? {}, key);
}

/** What uses the component edited in the scene `name`: the library's others, or the scene it is of and what else that has. */
export function partUsers(name: string): string[] {
  const { key, host } = partAt(name);
  const uses = (value: unknown) => JSON.stringify(value)?.includes(`"use":${JSON.stringify(key)}`) === true;
  if (host === undefined) return [...new Set(Object.entries(own).filter(([other, part]) => other !== key && uses(part.makes)).map(([, { label }]) => label))];
  const entry = mineScenes()[host];
  if (entry === undefined) return [];
  const { components = {}, ...rest } = entry.scene;
  return [...new Set([...(uses(rest) ? [entry.label] : []), ...Object.entries(components).filter(([other, it]) => other !== key && uses(it.makes)).map(([, { label = "" }]) => label)])];
}

/** Whether two versions of a component's groups differ in more than their shapes' own values, which break nothing that uses it. */
const builtAlike = (a: unknown, b: unknown): boolean => {
  const built = (it: unknown) => JSON.stringify(it, (key, value: unknown) => (key === "properties" ? undefined : value));
  return built(a) === built(b);
};

/** What would no longer open were the component edited in the scene `name` changed to `definition`, and why; undefined where all that uses it still would. What did not open before is not held against it. */
export function brokenBy(name: string, definition: EntityDefinition, racks: readonly string[], registry: Registry): string | undefined {
  const { key, host } = partAt(name);
  const entry = host === undefined ? undefined : mineScenes()[host];
  const was = entry === undefined ? (host === undefined ? own[key] : undefined) : entry.scene.components?.[key];
  if (was === undefined) return undefined;
  const { makes, racks: its, charts } = partFrom(definition, racks, Object.keys(definition.arrangements ?? {}), registry, true);
  if (builtAlike([makes, charts], [was.makes, was.charts])) return undefined;
  const { charts: _were, ...rest } = was;
  const changed = { ...rest, makes, racks: its, ...(charts === undefined ? {} : { charts }) };
  const refusal = (scene: SceneDefinition, by: Registry): string | undefined => {
    try {
      // A copy: what a definition expands to is kept by the definition itself.
      createScene(structuredClone(scene), by);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };
  const said = (label: string, why: string) => `${label} uses this and would not open: ${why}`;
  if (entry !== undefined) {
    const { scene } = entry;
    const components = { ...scene.components, [key]: changed as LibraryEntry };
    // The scene, and what else of its own holds it, whether or not it is in use.
    const using = [
      { label: entry.label, scene },
      ...Object.entries(components).filter(([it, { makes: held }]) => it !== key && componentsIn(held, registry).has(key)).map(([, it]) => ({ label: it.label ?? "", scene: partScene(partOf(it), scene) })),
    ];
    for (const { label, scene: it } of using) {
      const why = refusal({ ...it, components }, registry);
      if (why !== undefined && refusal(it, registry) === undefined) return said(label, why);
    }
    return undefined;
  }
  const next = withNamed(registry, { [key]: partEntry(changed as Part) });
  for (const [, part] of Object.entries(own).filter(([it, part]) => it !== key && componentsIn(part.makes, registry).has(key))) {
    const scene = partScene(part);
    const why = refusal(scene, next);
    if (why !== undefined && refusal(scene, registry) === undefined) return said(part.label, why);
  }
  return undefined;
}

/** Delete the component edited in the scene `name`, unless something uses it: then what does. */
export function deletePart(name: string): string | undefined {
  const users = partUsers(name);
  if (users.length > 0) return `used in ${users.join(", ")}`;
  const { key, host } = partAt(name);
  if (host === undefined) {
    const { [key]: _gone, ...rest } = own;
    return keepParts(rest);
  }
  const scene = mineScenes()[host]?.scene;
  if (scene === undefined) return undefined;
  const { [key]: _gone, ...rest } = scene.components ?? {};
  return saveMine(host, { ...scene, components: rest });
}

/** Whether a component is there only for another that uses it. */
const isCarried = (key: string): boolean => ((here?.components?.[key] ?? own[key]) as Part | undefined)?.carried === true;

/** The components that can go into what is being edited: not itself, nor one that holds it. */
export function partsFor(editing: string | undefined, registry: Registry): [string, LibraryEntry][] {
  return Object.entries(registry.entries ?? {}).filter(([key, entry]) => entry.group === "component" && !isCarried(key) && (editing === undefined || (key !== editing && !componentsIn(entry.makes, registry).has(editing))));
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
