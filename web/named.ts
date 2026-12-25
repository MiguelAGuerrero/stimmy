// What a scene names for itself, and the library (docs/scene-local-plan.md).
//
// A scene's components and formulas are its own: used anywhere in it, seen in
// no other. One is published to the library with what it needs; the library's
// are offered in every scene, and a scene that uses one is given a copy
// (`withCopies`), so that nothing done to the library changes it. Each copy
// remembers how the library's was as it was taken (`took`, a print of it):
// where the library's is another now, that is an update, offered and never
// applied by itself.
//
// A component has one main, in the scene it was made in: the only place it is
// changed. It is a group there (`ArrangementRoot.main`) or a page of its own.
// Everything that uses it is an instance. Put in the library, the library's is
// a copy of the main and knows where that is (`Part.home`), and follows it
// (`shareMains`); another scene has a copy that remembers what it took, and
// is changed only by an update. A main whose scene is gone is the library's.
//
// A copy goes by the library's key, so what uses it reads the same whichever
// it is, and the scene's stands over the library's.

import { FUNCTIONS, withOwn, type LibraryEntry, type OwnFunction, type OwnFunctions, type SceneDefinition } from "../src/scene/index.ts";
import { keepFormulas, libraryFormulas } from "./kept-formulas.ts";
import { FORMER, freshKey, freshLabel, isPartKey, keepParts, ownParts, partEntry, partOf, type Named, type Part } from "./parts.ts";
import { mineScenes } from "./scenes/mine.ts";

/** How the library's was when the scene's copy was last the same as it. */
interface Copied {
  readonly took?: string;
}
type Component = LibraryEntry & Copied;
type SceneFormula = OwnFunction & Copied;

/** How one of the scene's components stands to the library's. */
export interface ComponentStanding {
  /** Its main is this scene's: it is changed here. */
  readonly main: boolean;
  /** It is in the library. */
  readonly library: boolean;
  /** The library's has changed since this one was taken from it. */
  readonly update: boolean;
}
/** How one of the scene's formulas stands to the library's of its name. */
export interface InLibrary {
  /** It is there, the same as here or another version. */
  readonly library: boolean;
  /** The library's has changed since this one was taken from it. */
  readonly update: boolean;
  /** This one is not in the library as it is. */
  readonly publish: boolean;
}

// ---------------------------------------------------------------- what is used

/** Every string in `value`, with the key it is under. */
function strings(value: unknown, on: (text: string, key: string) => void, key = ""): void {
  if (typeof value === "string") on(value, key);
  else if (Array.isArray(value)) for (const one of value) strings(one, on, key);
  else if (value !== null && typeof value === "object") for (const [at, inner] of Object.entries(value)) strings(inner, on, at);
}
/** The components `value` holds, by key: not what those hold. */
function componentsUsed(value: unknown): Set<string> {
  const out = new Set<string>();
  strings(value, (text, key) => key === "use" && isPartKey(text) && out.add(text));
  return out;
}
/** The names `value` calls, or reads as the scene's formulas. */
function formulasUsed(value: unknown): Set<string> {
  const out = new Set<string>();
  strings(value, (text, key) => {
    if (key === "label" || key === "about") return;
    for (const [, name] of text.matchAll(/(?<![\w.])([A-Za-z_]\w*)\s*\(/g)) out.add(name!);
    const read = /(?:^|› )formula ([A-Za-z_]\w*)$/.exec(text)?.[1];
    if (read !== undefined) out.add(read);
  });
  return out;
}
/** Those of `all` that `value` uses, and what they use in turn. */
function reached<T>(all: Readonly<Record<string, T>>, value: unknown, used: (value: unknown) => Set<string>): Record<string, T> {
  const out: Record<string, T> = {};
  const look: unknown[] = [value];
  while (look.length > 0) for (const name of used(look.pop())) {
    if (!Object.hasOwn(all, name) || Object.hasOwn(out, name)) continue;
    out[name] = all[name]!;
    look.push(all[name]);
  }
  return out;
}

// ---------------------------------------------------------------- prints

/** A short print of a text: two alike are the same, for all that matters here. */
function printOf(told: unknown): string {
  const text = JSON.stringify(told);
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`;
}
const byName = <T>(all: Readonly<Record<string, T>>): [string, T][] => Object.entries(all).sort(([x], [y]) => (x < y ? -1 : 1));
const functionTold = ({ params, body }: OwnFunction) => [params, body];

/** The formulas a component needs: its own, and those of the scene's it calls, which it is given as it is published. */
function functionsOf(entry: LibraryEntry, formulas: OwnFunctions): OwnFunctions {
  const known = { ...formulas, ...entry.functions };
  return Object.fromEntries(byName({ ...reached(known, [entry.makes, entry.racks, entry.charts], formulasUsed), ...entry.functions }).map(([name, { params, body }]) => [name, { params, body }]));
}
/** A component with all that it is made of, whatever it is called: what its print is of. */
function told(key: string, { components = {}, formulas = {} }: Named, within: readonly string[] = []): unknown {
  const entry = components[key];
  if (entry === undefined || within.includes(key)) return key;
  const held = [...componentsUsed(entry.makes)].sort().map((it) => [it, told(it, { components, formulas }, [...within, key])]);
  return [entry.makes, entry.racks ?? {}, entry.charts ?? {}, entry.knobs ?? {}, byName(functionsOf(entry, formulas)).map(([name, fn]) => [name, functionTold(fn)]), held];
}
const componentPrint = (key: string, named: Named): string => printOf(told(key, named));
const formulaPrint = (name: string, formulas: OwnFunctions): string =>
  printOf(byName({ ...reached(formulas, formulas[name], formulasUsed), [name]: formulas[name]! }).map(([it, fn]) => [it, functionTold(fn)]));

/** The library, as a scene names things. */
const library = (): Named => ({ components: Object.fromEntries(Object.entries(ownParts()).map(([key, part]) => [key, { ...partEntry(part), ...(part.carried === true ? { carried: true } : {}) }])), formulas: libraryFormulas() });

const standingOf = (here: string, there: string | undefined, took: string | undefined): InLibrary =>
  there === undefined ? { library: false, update: false, publish: true }
  : here === there ? { library: true, update: false, publish: false }
  : { library: true, update: took !== undefined && took !== there, publish: took === undefined || took !== here };
/** Whether the main of the component `key` is in `scene`, called `name`: made in it, or its scene and the library's both gone. */
function isMain(key: string, scene: Named, name: string, its: Named = library()): boolean {
  const entry = scene.components?.[key] as Component | undefined;
  if (entry === undefined) return false;
  const there = its.components![key] === undefined ? undefined : componentPrint(key, its);
  if (entry.took === undefined || there === undefined || ownParts()[key]!.home === name) return true;
  // Changed by hand while every copy could be: it is one of the scene's own.
  const now = componentPrint(key, scene);
  return now !== entry.took && now !== there;
}
/** How the component `key` of `scene`, called `name`, stands to the library's. */
export function componentStanding(key: string, scene: Named, name: string): ComponentStanding {
  const its = library();
  if (isMain(key, scene, name, its)) return { main: true, library: ownParts()[key]?.home === name, update: false };
  const there = componentPrint(key, its);
  return { main: false, library: true, update: there !== componentPrint(key, scene) };
}
/** Where the main of the component `key` is, seen from the scene `name`: that scene, another, or, with none, the library. */
export function mainAt(key: string, scene: Named, name: string): { readonly scene?: string } {
  if (isMain(key, scene, name)) return { scene: name };
  const home = ownParts()[key]?.home;
  const there = home === undefined ? undefined : mineScenes()[home]?.scene;
  return there !== undefined && isMain(key, there, home!) ? { scene: home! } : {};
}
/** How the scene's formula `name` stands to the library's. */
export function formulaStanding(name: string, { formulas = {} }: Named): InLibrary {
  const its = libraryFormulas();
  return standingOf(formulaPrint(name, formulas), its[name] === undefined ? undefined : formulaPrint(name, its), (formulas[name] as SceneFormula | undefined)?.took);
}

// ---------------------------------------------------------------- a scene's copies

/**
 * `scene` with a copy of each of the library's components and formulas it uses
 * and has none of, and without those copies nothing in it uses any more. What
 * was made in it stays, used or not. The same scene where that is all so. With
 * `only` formulas, for a component of the library's, which uses its others.
 */
export function withCopies(scene: SceneDefinition, only?: "formulas"): SceneDefinition {
  const { components: had = {}, formulas: knew = {}, ...rest } = scene;
  const its = library();
  let components: Record<string, LibraryEntry> = { ...had };
  if (only === undefined) {
    const made = Object.entries(had).filter(([key, entry]) => {
      const { took } = entry as Component;
      return took === undefined || took !== componentPrint(key, scene);
    });
    const all = { ...FORMER, ...its.components, ...had };
    const used = reached(all, [rest, made.map(([, entry]) => entry.makes)], componentsUsed);
    const stay = new Set([...made.map(([key]) => key), ...Object.keys(used)]);
    components = Object.fromEntries([
      ...Object.entries(had).filter(([key]) => stay.has(key)),
      ...Object.entries(used).filter(([key]) => !Object.hasOwn(had, key)).map(([key, entry]): [string, LibraryEntry] => [key, Object.hasOwn(its.components!, key) ? { ...entry, took: componentPrint(key, its) } as Component : entry]),
    ]);
  }
  const all = { ...its.formulas, ...knew };
  const madeHere = Object.entries(knew).filter(([name, fn]) => {
    const { took } = fn as SceneFormula;
    return took === undefined || took !== formulaPrint(name, knew);
  });
  const calls = { ...reached(all, [rest, components, Object.fromEntries(madeHere)], formulasUsed), ...Object.fromEntries(madeHere) };
  const formulas: Record<string, OwnFunction> = Object.fromEntries([
    ...Object.entries(knew).filter(([name]) => Object.hasOwn(calls, name)),
    ...Object.entries(calls).filter(([name]) => !Object.hasOwn(knew, name)).map(([name, fn]): [string, SceneFormula] => [name, { ...fn, took: formulaPrint(name, its.formulas!) }]),
  ]);
  const same = (a: object, b: object) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => Object.hasOwn(b, key));
  if (same(components, had) && same(formulas, knew)) return scene;
  return { ...rest, ...(Object.keys(components).length === 0 ? {} : { components }), ...(Object.keys(formulas).length === 0 ? {} : { formulas }) } as SceneDefinition;
}

/** `scene` with its component `from` called `to`. */
export function rekeyed(scene: SceneDefinition, from: string, to: string): SceneDefinition {
  const walk = (value: unknown, key = ""): unknown =>
    typeof value === "string" ? ((key === "use" || key === "main") && value === from ? to : value)
    : Array.isArray(value) ? value.map((one) => walk(one, key))
    : value !== null && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([at, inner]) => [at, walk(inner, at)]))
    : value;
  const next = walk(scene) as SceneDefinition;
  return { ...next, components: Object.fromEntries(Object.entries(next.components ?? {}).map(([key, entry]) => [key === from ? to : key, entry])) };
}

/**
 * `scene`, from a file, as it can be kept on this device: a component of the
 * library's here that only happens to go by the same key as one of its own is
 * another, so that one is called anew.
 */
export function settledIn(scene: SceneDefinition): SceneDefinition {
  let out = scene;
  const its = library();
  for (const [key, entry] of Object.entries(scene.components ?? {})) {
    const { took, ...bare } = entry as Component;
    const there = its.components![key] === undefined ? undefined : componentPrint(key, its);
    // The same as here, or made from the one here.
    if (there !== undefined && (there === componentPrint(key, scene) || there === took)) continue;
    // What it was taken from is on another device.
    out = { ...out, components: { ...out.components, [key]: { ...bare, makes: out.components![key]!.makes } } };
    if (there !== undefined) out = rekeyed(out, key, freshKey());
  }
  const formulas = Object.fromEntries(Object.entries(out.formulas ?? {}).map(([name, fn]) => {
    const { took, ...bare } = fn as SceneFormula;
    const known = its.formulas!;
    return [name, took !== undefined && (known[name] === undefined || formulaPrint(name, known) !== took) ? bare : fn];
  }));
  return Object.keys(formulas).length === 0 ? out : { ...out, formulas };
}

// ---------------------------------------------------------------- publish, update

/** What publishing gives: the scene, its copy the library's now, or why it was not. */
export type Done = { readonly scene: SceneDefinition; /** What a component goes by now. */ readonly key?: string } | { readonly refused: string };

/** Put the component `key`, whose main is in `scene`, called `name`, in the library, with the components and the formulas it uses. One of the library's that is another's of the same key stays, and this goes under a key of its own. */
export function publishComponent(key: string, scene: SceneDefinition, name: string): Done {
  const stale = Object.keys(reached(scene.components ?? {}, { use: key }, componentsUsed)).find((it) => it !== key && componentStanding(it, scene, name).update);
  if (stale !== undefined) return { refused: `${scene.components![stale]!.label ?? stale}, which it uses, has an update to take first` };
  return put(key, scene, name);
}
function put(key: string, scene: SceneDefinition, name: string): Done {
  const all = ownParts();
  // Those it uses whose main is elsewhere are the library's already.
  let going = Object.keys(reached(scene.components ?? {}, { use: key }, componentsUsed)).filter((it) => isMain(it, scene, name));
  for (const it of [...going]) {
    if (all[it] === undefined || all[it].home === name) continue;
    const to = freshKey();
    scene = rekeyed(scene, it, to);
    going = going.map((one) => (one === it ? to : one));
    if (it === key) key = to;
  }
  const parts: Record<string, Part> = { ...all };
  const labels = Object.entries(all).filter(([it]) => !going.includes(it)).map(([, { label }]) => label);
  for (const it of going) {
    const functions = functionsOf(scene.components![it]!, scene.formulas ?? {});
    const { functions: _own, ...part } = partOf(scene.components![it]!);
    const carried = it !== key && (all[it] === undefined || all[it].carried === true);
    parts[it] = { ...part, home: name, label: numbered(part.label, labels), ...(Object.keys(functions).length === 0 ? {} : { functions }), ...(carried ? { carried: true } : {}) };
  }
  const refused = keepParts(parts);
  if (refused !== undefined) return { refused };
  // The main took nothing: it is what the others take.
  const components = { ...scene.components };
  for (const it of going) {
    const { took: _took, ...bare } = components[it] as Component;
    components[it] = bare;
  }
  return { scene: { ...scene, components }, key };
}
/** The library's copies of the mains in the scene `name` made as those are in `scene`; why not, where they could not be kept. */
export function shareMains(name: string, scene: SceneDefinition): string | undefined {
  for (const [key, part] of Object.entries(ownParts())) {
    if (part.home !== name || scene.components?.[key] === undefined) continue;
    if (componentPrint(key, scene) === componentPrint(key, library()) && part.label === (scene.components[key].label ?? part.label)) continue;
    const done = put(key, scene, name);
    if ("refused" in done) return done.refused;
  }
  return undefined;
}
/** `label`, numbered where one of `labels` is that. */
function numbered(label: string, labels: readonly string[]): string {
  let at = label;
  for (let n = 2; labels.includes(at); n++) at = `${label} ${n}`;
  return at;
}

/** `scene`, called `name`, with the library's component `key` as it is now, and those it uses; and those copied here that use it, which hold it. */
export function updateComponent(key: string, scene: SceneDefinition, name: string): SceneDefinition {
  const its = library();
  const holding = Object.keys(scene.components ?? {}).filter((it) => it !== key && !isMain(it, scene, name, its) && Object.hasOwn(reached(its.components!, { use: it }, componentsUsed), key));
  const taking = Object.assign({}, ...[key, ...holding].map((it) => reached(its.components!, { use: it }, componentsUsed))) as Record<string, LibraryEntry>;
  const taken = Object.fromEntries(Object.entries(taking).filter(([it]) => !isMain(it, scene, name, its)).map(([it, entry]): [string, Component] => [it, { ...entry, took: componentPrint(it, its) }]));
  return { ...scene, components: { ...scene.components, ...taken } };
}

/** Publish the formula `name` of `scene`, with those it calls. */
export function publishFormula(name: string, scene: SceneDefinition): Done {
  const formulas = scene.formulas ?? {};
  const going = { ...reached(formulas, formulas[name], formulasUsed), [name]: formulas[name]! };
  const next: Record<string, OwnFunction> = { ...libraryFormulas() };
  for (const [it, fn] of Object.entries(going)) {
    const { library: there, publish, update } = formulaStanding(it, scene);
    if (there && publish && (fn as SceneFormula).took === undefined) return { refused: `the library has another ${it}` };
    if (it !== name && update) return { refused: `${it}, which it calls, has an update to take first` };
    next[it] = { params: fn.params, body: fn.body };
  }
  const refused = keepFormulas(next);
  if (refused !== undefined) return { refused };
  return { scene: { ...scene, formulas: { ...formulas, ...Object.fromEntries(Object.entries(going).map(([it, fn]) => [it, { ...fn, took: formulaPrint(it, formulas) }])) } } };
}
/** Take the library's formula `name` as it is now, with those it calls. */
export function updateFormula(name: string, scene: SceneDefinition): SceneDefinition {
  const its = libraryFormulas();
  const taken = { ...reached(its, its[name], formulasUsed), [name]: its[name]! };
  return { ...scene, formulas: { ...scene.formulas, ...Object.fromEntries(Object.entries(taken).map(([it, fn]) => [it, { ...fn, took: formulaPrint(it, its) }])) } };
}
/** Take the formula `name` out of the library: scenes that use it have their own. Refused while another there calls it. */
export function unpublishFormula(name: string): string | undefined {
  const { [name]: _gone, ...rest } = libraryFormulas();
  const user = Object.entries(rest).find(([, fn]) => formulasUsed(fn.body).has(name))?.[0];
  return user !== undefined ? `used in ${user}` : keepFormulas(rest);
}

/** What of `scene` uses its formula `name`: the scene, called `label`, its components and its other formulas. */
export function formulaUsers(name: string, { components = {}, formulas = {}, ...rest }: SceneDefinition, label: string): string[] {
  return [
    ...(formulasUsed(rest).has(name) ? [label] : []),
    ...Object.values(components).filter(({ functions, ...it }) => !Object.hasOwn(functions ?? {}, name) && formulasUsed([it.makes, it.racks, it.charts, functions]).has(name)).map((it) => it.label ?? "a component"),
    ...Object.entries(formulas).filter(([other, fn]) => other !== name && formulasUsed(fn).has(name)).map(([other]) => other),
  ];
}

/** Why `name` cannot name a formula of the scene's; undefined where it can. `motions`, the words formulas call motions by. */
export const badName = (name: string, motions: ReadonlyMap<string, string>): string | undefined =>
  Object.hasOwn(FUNCTIONS, name) || motions.has(name) ? `"${name}" is already a name` : undefined;

/** Why the formulas call one another in a round; undefined where none does. */
export function goesRound(formulas: OwnFunctions): string | undefined {
  try {
    for (const [name, { params }] of Object.entries(formulas)) withOwn(`${name}(${params.map(() => "0").join(", ")})`, formulas);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** A component put in `scene` as its own: its key, and the scene. */
export function addedComponent(scene: Named, part: Omit<Part, "label" | "listed">, label: string): { readonly key: string; readonly components: NonNullable<Named["components"]> } {
  const key = freshKey();
  const called = freshLabel(label, Object.values(scene.components ?? {}).map((it) => it.label));
  return { key, components: { ...scene.components, [key]: partEntry({ ...part, label: called }) } };
}
