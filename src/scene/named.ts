// What a scene names for itself (docs/scene-local-plan.md): formulas and
// components that are its own, used anywhere in it and nowhere else.
//
//   formulas    functions of one's own (formula.ts, `OwnFunction`), called
//               wherever the scene writes a formula: `gap(i)`, `early()`. They
//               are written out where they are called, so what works a formula
//               out needs to know nothing of them (`writtenOut`). One that
//               takes nothing is a value too: a link or a state's arrow reads
//               it as "formula early" (`formulaRef`), each copy its own.
//   components  library entries of the scene's, over the library's of the same
//               name: a scene holds a copy of each one it uses, so that nothing
//               done elsewhere changes it.
//
// A component may carry formulas (`LibraryEntry.functions`). Its own come before
// the scene's, and what holds it neither sees them nor lends it any.

import type { Registry } from "./entity.ts";
import type { LibraryEntry } from "./arrange.ts";
import { withOwn, type OwnFunctions } from "./formula.ts";
import { readingOf } from "./chart.ts";
import type { SceneDefinition } from "./scene.ts";

/** What a formula of the scene's is read by, where something other than a formula reads it: a link, an arrow. */
export const formulaRef = (name: string): string => `formula ${name}`;
/** The formula `read` names, if it does. */
export const formulaOf = (read: string): string | undefined => (read.startsWith("formula ") && !/[.›(]/.test(read) ? read.slice("formula ".length) : undefined);
/** The formula a source reads, straight or through a selector ("@nearest(row) most › formula early"). */
export const formulaIn = (source: string): string | undefined => formulaOf(source) ?? (source.startsWith("@") ? formulaOf(readingOf(source)?.reading.read ?? "") : undefined);

/** Fields whose text is a name, never a formula. */
const NAMES = new Set(["use", "kind", "slot", "parent", "on", "as", "id", "blend", "by", "shape", "way", "fit", "align", "type"]);
/** What is not a group's formulas: its motions and what plays it, which name things. */
const ASIDE = new Set(["functions", "racks", "motion", "reach", "plays", "hears", "charts"]);
const none = (functions: OwnFunctions | undefined): boolean => functions === undefined || Object.keys(functions).length === 0;

/** `value` with every call to one of `functions` written out, and to those a group inside it has, which come before them; the same value where there is none. */
export function writtenOut<T>(value: T, functions: OwnFunctions | undefined): T {
  if (typeof value === "string") return none(functions) ? value : withOwn(value, functions) as T;
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    const next = value.map((one) => writtenOut(one, functions));
    return next.some((one, i) => one !== value[i]) ? next as T : value;
  }
  const own = (value as { readonly functions?: OwnFunctions }).functions;
  const known = own === undefined ? functions : { ...functions, ...own };
  let changed = own !== undefined;
  const next = Object.entries(value).flatMap(([key, inner]): [string, unknown][] => {
    if (key === "functions") return [];
    if (ASIDE.has(key) || (typeof inner === "string" && NAMES.has(key))) return [[key, inner]];
    const out = writtenOut(inner, known);
    if (out !== inner) changed = true;
    return [[key, out]];
  });
  return changed ? Object.fromEntries(next) as T : value;
}

const NONE = {};
const known = new WeakMap<object, WeakMap<object, object>>();
/** A group as it is worked out: its calls to the scene's formulas and to its own written out. Kept by the group, so whatever asks shares one. */
export function rootWritten<T extends object>(root: T, registry: Pick<Registry, "functions">): T {
  const functions = registry.functions ?? NONE;
  let by = known.get(functions);
  if (by === undefined) known.set(functions, (by = new WeakMap()));
  let out = by.get(root);
  if (out === undefined) {
    by.set(root, (out = writtenOut(root, registry.functions)));
    by.set(out, out);
  }
  return out as T;
}

/** `value`, motions or states, reading each formula `to` names by that. */
function readingBy<T>(value: T, to: (formula: string) => string | undefined): T {
  if (typeof value === "string") return value.replace(/(^|› )formula ([A-Za-z_][A-Za-z0-9_]*)$/, (all, before: string, name: string) => {
    const other = to(name);
    return other === undefined ? all : `${before}${formulaRef(other)}`;
  }) as T;
  if (Array.isArray(value)) return value.map((one) => readingBy(one, to)) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, readingBy(inner, to)])) as T;
}

/** `registry` with `entries` over its own and `functions` known everywhere in them: each component ready to be put in place, its formulas its own. */
export function withNamed(registry: Registry, entries: Readonly<Record<string, LibraryEntry>>, functions: OwnFunctions = {}): Registry {
  const all: Record<string, OwnFunctions[string]> = { ...functions };
  const ready = Object.fromEntries(Object.entries(entries).map(([key, entry]): [string, LibraryEntry] => {
    if (entry.group !== "component") return [key, entry];
    const { functions: own = {}, ...rest } = entry;
    const seen = { ...functions, ...own };
    for (const [name, fn] of Object.entries(own)) if (fn.params.length === 0) all[`${key} ${name}`] = { params: [], body: withOwn(`${name}()`, seen) };
    const to = (name: string) => (Object.hasOwn(own, name) ? `${key} ${name}` : undefined);
    return [key, {
      ...rest,
      makes: writtenOut(entry.makes, seen),
      ...(entry.racks === undefined || none(own) ? {} : { racks: readingBy(entry.racks, to) }),
      ...(entry.charts === undefined || none(own) ? {} : { charts: readingBy(entry.charts, to) }),
    }];
  }));
  return { ...registry, entries: { ...registry.entries, ...ready }, functions: { ...registry.functions, ...all } };
}

/** The registry `scene` runs on: `registry`, with what the scene names for itself. */
export const registryOf = ({ components, formulas }: Pick<SceneDefinition, "components" | "formulas">, registry: Registry): Registry =>
  components === undefined && formulas === undefined ? registry : withNamed(registry, components ?? {}, formulas);
