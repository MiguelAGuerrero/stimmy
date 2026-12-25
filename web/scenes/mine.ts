// Scenes of one's own (docs/stack-plan.md): made blank with New scene, kept
// on this device as they are edited, listed beside the built-in scenes,
// renamed and deleted. Each is a scene as plain data, the same as the
// built-in ones (scene.ts, scenes/*.ts), kept in localStorage under one key;
// its name in the address and the scene menu is "mine-<n>".

import { LIBRARY } from "../../src/library/index.ts";
import type { Arrangement, Chart, EntityDefinition, RackDefinition, Registry, SceneDefinition } from "../../src/scene/index.ts";
import type { PadEntry } from "../sources/folders.ts";
import { DEFAULT_INPUTS } from "../vocabulary.ts";
import { sceneAsDrawn } from "./listed.ts";
import { withoutPresets } from "./plain.ts";

export interface MineEntry {
  readonly label: string;
  readonly scene: SceneDefinition;
  /** When it was last changed, in ms since 1970. */
  readonly changed: number;
  /** Kept since the list has been the order things are drawn in (listed.ts). */
  readonly listed?: true;
  /** The built-in scene it is a copy of, made when that was edited (`copyBuiltIn`). */
  readonly of?: string;
  /** Its own sounds (sounds.ts). Missing in scenes kept before step 239: never given any. */
  readonly sounds?: readonly PadEntry[];
  /** Its tempo, in beats a minute, once set. */
  readonly tempo?: number;
}

const KEY = "stimmy.mine";

/** Whether a scene's name is one of the person's own. */
export const isMine = (name: string): boolean => /^mine-\d+$/.test(name);

/**
 * What was kept, in today's library's words. A knob or an entry taken out of
 * the library, or renamed, must be brought forward here, or the scenes kept
 * with it cannot be opened (test/mine.test.ts, "every version").
 *
 *   spiral with an angle   the golden-angle layout, called seeds since step 167
 *   energy, heat, build    built into every scene until step 212 (plain.ts)
 *   the hit called beat    called tap since step 212
 *   no drag among the inputs   the defaults since step 218
 *   an entry not `listed`  drawn by kind until step 240, its order written out (listed.ts)
 *   a pulse's height fed by its own beat   the beat's strength is heard on its own since step 216
 */
export function broughtForward<T>(value: T): T {
  if (Array.isArray(value)) return value.map(broughtForward) as T;
  if (value === null || typeof value !== "object") return value;
  const out = Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, broughtForward(inner)]));
  if (out.use === "spiral" && Object.hasOwn((out.knobs ?? {}) as object, "angle")) out.use = "seeds";
  if (out.behaviour === "pulse" || out.expression === "pulse") heardOnce(out);
  return out as T;
}

/** A pulse whose height was its beat's strength: at full height, as it now hears that itself, and would twice. */
function heardOnce(pulse: Record<string, unknown>): void {
  const { height, ...fed } = (pulse.in ?? {}) as Record<string, unknown>;
  const { height: added, ...adds } = (pulse.adds ?? {}) as Record<string, { from: string; amount: number; by?: unknown }[]>;
  if (typeof fed.beat !== "string") return;
  const [only] = added ?? [];
  if (height === fed.beat && added === undefined) pulse.in = fed;
  // The same, at an amount.
  else if (height === 0 && added?.length === 1 && only!.from === fed.beat && only!.by === undefined) {
    pulse.in = { ...fed, height: only!.amount };
    if (Object.keys(adds).length === 0) delete pulse.adds;
    else pulse.adds = adds;
  }
}

/** `scene` with nothing built into its entities (plain.ts). */
export function plainly(scene: SceneDefinition): SceneDefinition {
  const hit = scene.inputs?.hit;
  if (hit?.label === "beat") scene = { ...scene, inputs: { ...scene.inputs, hit: DEFAULT_INPUTS.hit! } };
  if (hit !== undefined && Object.keys(DEFAULT_INPUTS).some((name) => !Object.hasOwn(scene.inputs!, name))) scene = { ...scene, inputs: { ...DEFAULT_INPUTS, ...scene.inputs } };
  if (typeof scene.entities !== "object" || scene.entities === null) return scene;
  return { ...scene, entities: Object.fromEntries(Object.entries(scene.entities).map(([name, placement]) => [name, withoutPresets(placement)])) };
}

/** The library with the components kept on this device, as they are written: what a scene made before layers may use. (web/parts.ts reads with this file, so not from there.) */
function withParts(): Registry {
  const parts = JSON.parse(localStorage.getItem("stimmy.components") ?? "{}") as Record<string, { readonly makes: Arrangement; readonly racks: Record<string, RackDefinition>; readonly charts?: Record<string, Chart> }> | null;
  return { ...LIBRARY, entries: { ...LIBRARY.entries, ...Object.fromEntries(Object.entries(parts ?? {}).map(([key, { makes, racks, charts }]) => [key, { group: "component" as const, about: "", makes, racks, ...(charts === undefined ? {} : { charts }) }])) } };
}

/** What was kept as `entry`, in today's words, its components' found in `registry`. */
export function readEntry(entry: MineEntry, registry: Registry): MineEntry {
  const scene = rooted(entry.of === undefined ? plainly(broughtForward(entry.scene)) : broughtForward(entry.scene));
  return { ...entry, listed: true, scene: entry.listed === true ? scene : sceneAsDrawn(scene, registry) };
}

/** The person's scenes, by name, oldest first; none if storage is refused or what it holds cannot be read. */
export function mineScenes(): Record<string, MineEntry> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (kept === null || typeof kept !== "object" || Array.isArray(kept)) return {};
    const registry = withParts();
    return Object.fromEntries(Object.entries(kept as Record<string, MineEntry>).filter(([name, entry]) => isMine(name) && typeof entry?.label === "string" && typeof entry.scene === "object").map(([name, entry]) => [name, readEntry(entry, registry)]));
  } catch {
    return {};
  }
}

/** Change every scene kept by `change`, and keep those it changes, when they were last edited left as it was. What cannot be kept stays as it is. */
export function rewriteMine(change: (scene: SceneDefinition) => SceneDefinition): void {
  const all = mineScenes();
  let changed = false;
  for (const [name, entry] of Object.entries(all)) {
    try {
      const scene = change(entry.scene);
      if (scene === entry.scene) continue;
      all[name] = { ...entry, scene };
      changed = true;
    } catch { /* one that cannot be read is left */ }
  }
  try {
    if (changed) keep(all);
  } catch { /* storage full or refused: tried again when it is next opened */ }
}

function keep(all: Record<string, MineEntry>): void {
  localStorage.setItem(KEY, JSON.stringify(all));
}

/** The entity a blank scene holds: nothing to see yet, and nothing that reacts: what plays a shape is what is linked to it. */
export const CANVAS: EntityDefinition = {
  components: {},
  properties: {},
  nodes: {},
  links: [],
  exposes: { properties: [], events: {} },
};

/** The scene as a whole, with no effects yet (docs/effects-plan.md). */
const WHOLE: EntityDefinition = {
  effects: {},
  properties: {},
  nodes: {},
  links: [],
  exposes: { properties: [], events: {} },
};

/** The scene with a root, for effects to be added to: a scene kept before there were roots is given one as it is read, and one that names a root it lost, that root. */
export function rooted(scene: SceneDefinition): SceneDefinition {
  const hit = scene.inputs?.hit;
  if (hit?.label === "beat") scene = { ...scene, inputs: { ...scene.inputs, hit: DEFAULT_INPUTS.hit! } };
  if (typeof scene.entities !== "object" || scene.entities === null) return scene;
  if (scene.root !== undefined && Object.hasOwn(scene.entities, scene.root)) return scene;
  let root = scene.root ?? "scene";
  while (Object.hasOwn(scene.entities, root) || Object.hasOwn(scene.templates ?? {}, root)) root += "~";
  return { ...scene, root, entities: { ...scene.entities, [root]: { definition: WHOLE, racks: [], position: { x: 0, y: 0 }, label: "whole scene" } } };
}

/** A blank scene: the canvas in the middle, and the root. */
export function blankScene(): SceneDefinition {
  return rooted({ inputs: DEFAULT_INPUTS, entities: { canvas: { definition: CANVAS, racks: [], position: { x: 0, y: 0 } } } });
}

/** A name no scene has yet. */
function freeName(all: Readonly<Record<string, MineEntry>>): string {
  let n = 1;
  while (Object.hasOwn(all, `mine-${n}`)) n++;
  return `mine-${n}`;
}

/**
 * The built-in scene `of`, called `label`, as it has been edited: kept as one
 * of the person's own, "Circle 2", with its own sounds and tempo, and the
 * built-in one left as it is. Its energy and heat are its own definition's,
 * not what scenes were once made with, so they are read as written. Throws
 * where storage is full or refused.
 */
export function copyBuiltIn(of: string, label: string, scene: SceneDefinition, own: Pick<MineEntry, "sounds" | "tempo"> = {}): { readonly name: string; readonly entry: MineEntry } {
  const all = mineScenes();
  const labels = new Set(Object.values(all).map((entry) => entry.label));
  let k = 2;
  while (labels.has(`${label} ${k}`)) k++;
  const name = freeName(all);
  const entry: MineEntry = { label: `${label} ${k}`, of, scene, changed: Date.now(), listed: true, ...own };
  keep({ ...all, [name]: entry });
  return { name, entry };
}

/** Whether nothing was ever put in a scene made blank: no shape, effect, sound or name of its own. */
const untouched = ({ label, scene, sounds }: MineEntry): boolean =>
  /^Scene \d+$/.test(label) && (sounds ?? []).length === 0 && Object.values(scene.entities).every(({ definition }) => typeof definition === "object"
    && [definition.components, definition.arrangements, definition.effects, definition.racks].every((held) => Object.keys(held ?? {}).length === 0));

/** A new blank scene, kept, and its name; "Scene 1", "Scene 2" … for its label. One made before and left with nothing in it is that one again, so empty ones never pile up. */
export function newMine(): string {
  const all = mineScenes();
  const empty = Object.keys(all).find((name) => untouched(all[name]!));
  if (empty !== undefined) return empty;
  const name = freeName(all);
  const labels = new Set(Object.values(all).map((entry) => entry.label));
  let k = 1;
  while (labels.has(`Scene ${k}`)) k++;
  keep({ ...all, [name]: { label: `Scene ${k}`, scene: blankScene(), changed: Date.now(), sounds: [], listed: true } });
  return name;
}

/** Keep the scene `name` as it is now. A message if it could not be kept (storage full or refused). */
export function saveMine(name: string, scene: SceneDefinition): string | undefined {
  const all = mineScenes();
  const was = all[name];
  try {
    keep({ ...all, [name]: { ...was, label: was?.label ?? name, scene, changed: Date.now(), listed: true } });
    return undefined;
  } catch (error) {
    return `not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** Keep the scene `name`'s own sounds (sounds.ts). Throws where storage is full or refused. */
export function saveMineSounds(name: string, sounds: readonly PadEntry[]): void {
  const all = mineScenes();
  const was = all[name];
  if (was !== undefined) keep({ ...all, [name]: { ...was, sounds, changed: Date.now() } });
}

/** Keep the scene `name`'s tempo. Throws where storage is full or refused. */
export function saveMineTempo(name: string, tempo: number): void {
  const all = mineScenes();
  const was = all[name];
  if (was !== undefined) keep({ ...all, [name]: { ...was, tempo } });
}

/** `label`, numbered where one of `labels` is that already ("Circle 2"). */
function freeLabel(label: string, labels: readonly string[]): string {
  const taken = new Set(labels.map((it) => it.toLowerCase()));
  // One numbered already goes on from its number: "Circle 3", not "Circle 2 2".
  const [, base = label, n = "1"] = /^(.+) (\d{1,6})$/.exec(label) ?? [];
  let free = label;
  for (let k = Number(n) + 1; taken.has(free.toLowerCase()); k++) free = `${base} ${k}`;
  return free;
}

/** Keep `entry`, read from a file (file.ts), as a new scene: its name, and what it is called, numbered as `renameMine` does. Throws where storage is full or refused. */
export function bringMine(entry: MineEntry, labels: readonly string[] = []): { readonly name: string; readonly label: string } {
  const all = mineScenes();
  const name = freeName(all);
  const label = freeLabel(entry.label, [...labels, ...Object.values(all).map((it) => it.label)]);
  keep({ ...all, [name]: { ...entry, label } });
  return { name, label };
}

/** Call the scene `name` `label`, numbered where another in `labels` is called so already ("Circle 2"). What it is called now. */
export function renameMine(name: string, label: string, labels: readonly string[] = []): string {
  const all = mineScenes();
  const was = all[name];
  if (was === undefined) return label;
  const free = freeLabel(label, [...labels, ...Object.keys(all).filter((it) => it !== name).map((it) => all[it]!.label)]);
  keep({ ...all, [name]: { ...was, label: free } });
  return free;
}

/** Delete the scene `name`; what it was, so it can be put back (`restoreMine`). */
export function deleteMine(name: string): MineEntry | undefined {
  const all = mineScenes();
  const was = all[name];
  delete all[name];
  keep(all);
  return was;
}

/** Put a deleted scene back, under its own name, or the next free one if a new scene has taken it since. Its name. */
export function restoreMine(name: string, entry: MineEntry): string {
  const all = mineScenes();
  let at = name;
  for (let n = 1; Object.hasOwn(all, at); n++) at = `mine-${n}`;
  keep({ ...all, [at]: entry });
  return at;
}

const DELETED = "stimmy.mineDeleted";

/** Keep a scene about to be deleted over the reload that follows, for its Undo; false if it could not be. */
export function stashDeleted(name: string): boolean {
  try {
    sessionStorage.setItem(DELETED, JSON.stringify({ name, entry: mineScenes()[name] }));
    return true;
  } catch {
    return false;
  }
}

/** The scene deleted just before this page opened, read once. */
export function takeDeleted(): { readonly name: string; readonly entry: MineEntry } | undefined {
  try {
    const it = JSON.parse(sessionStorage.getItem(DELETED) ?? "null") as { name: string; entry?: MineEntry } | null;
    sessionStorage.removeItem(DELETED);
    return it?.entry === undefined || !isMine(it.name) ? undefined : { name: it.name, entry: it.entry };
  } catch {
    return undefined;
  }
}
