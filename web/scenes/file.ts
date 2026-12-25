// A scene of one's own as a file, to keep, send or work on elsewhere, and a
// file read back as one of one's own (ui/launcher.ts: Export and Import).
//
// The file is JSON: the scene as it is kept (mine.ts), with all it uses that
// is not in the scene itself, or it would be broken on another device: the
// components (../parts.ts) and motions (../library.ts) of one's own, and the
// sounds (../audio/store.ts) with their audio.
//
// Those are named by number ("part-1", "pulse#1"), so another device may have
// others of the same names. Each brought takes a free name, and what uses it
// is changed to match; one that is here already is used as it is, so a file
// imported twice brings them once. The scene is made and run before anything
// is kept, so a file that cannot be opened leaves nothing behind.

import { createScene, motionWords, stepScene, wordsOfMotion, type Registry } from "../../src/scene/index.ts";
import type { SoundRecord, SoundStore } from "../audio/store.ts";
import { asOwnExpression, bringExpressions, dropExpressions, LIBRARY, ownExpressions, usesExpression, type OwnExpression } from "../library.ts";
import { asPart, bringParts, dropParts, isPart, ownParts, partEntry, type Part } from "../parts.ts";
import { checkPad, clampTempo } from "../sources/folders.ts";
import { bringMine, readEntry, type MineEntry } from "./mine.ts";

/** What the file is written as. Raised when an older app could not read it; what was kept in older words is brought forward by itself (`broughtForward`). */
export const VERSION = 1;

/** A sound with its audio, in base 64. */
type SoundInFile = Omit<SoundRecord, "bytes"> & { readonly audio: { readonly type: string; readonly base64: string } };

export interface SceneFile {
  readonly stimmy: "scene";
  readonly version: number;
  readonly label: string;
  /** The rest as `MineEntry` has it. */
  readonly of?: string;
  readonly tempo?: number;
  readonly pad?: readonly { readonly sound: string }[];
  readonly scene: MineEntry["scene"];
  readonly components: Readonly<Record<string, Part>>;
  readonly motions: Readonly<Record<string, OwnExpression>>;
  readonly sounds: readonly SoundInFile[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Where a formula calls one of `words`: "swell2(hold)", "spin.speed(tap)". */
const callsOf = (words: readonly string[]) => new RegExp(`(?<![A-Za-z0-9_.])(${words.map(escaped).join("|")})(?=(?:\\.\\w+)?\\s*\\()`, "g");

/** Every string in `value`, with the key it is under; an array's items have the array's. */
function mapped<T>(value: T, to: (text: string, key: string) => string, key = ""): T {
  if (typeof value === "string") return to(value, key) as T;
  if (Array.isArray(value)) return value.map((item) => mapped(item, to, key)) as T;
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([at, inner]) => [at, mapped(inner, to, at)])) as T;
}

// ---------------------------------------------------------------- out

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  // In pieces: a call takes only so many arguments.
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

/** `all` that `from` uses, and what those use in turn. */
function reached<T>(all: Readonly<Record<string, T>>, from: unknown, uses: (value: unknown, key: string, it: T) => boolean): Record<string, T> {
  const found: Record<string, T> = {};
  const look = [from];
  while (look.length > 0) {
    const value = look.pop();
    for (const [key, it] of Object.entries(all)) {
      if (Object.hasOwn(found, key) || !uses(value, key, it)) continue;
      found[key] = it;
      look.push(it);
    }
  }
  return found;
}

/** The scene `entry` as a file, with what it uses of `sounds`, those on this device, and how many sounds its voices play that are not there. */
export async function writeSceneFile(entry: MineEntry, sounds: readonly SoundRecord[]): Promise<{ readonly text: string; readonly missing: number }> {
  const { label, of, tempo, scene } = entry;
  const components = reached(ownParts(), scene, (value, key) => JSON.stringify(value).includes(`"use":${JSON.stringify(key)}`));
  const motions = reached(ownExpressions(), { scene, components }, (value, key, { definition }) =>
    usesExpression(value, key) || callsOf(wordsOfMotion(key, definition)).test(JSON.stringify(value)));
  // A sound made as a sequence of another comes with the other, to be made again from it.
  const used = reached(Object.fromEntries(sounds.map((it) => [it.id, it])), { scene, components, pad: entry.sounds }, (value, id) => JSON.stringify(value).includes(JSON.stringify(id)));
  const played = new Set<string>();
  mapped({ scene, components }, (text, key) => {
    if (key === "sound" && !Object.hasOwn(used, text)) played.add(text);
    return text;
  });
  const file: SceneFile = {
    stimmy: "scene", version: VERSION, label,
    ...(of === undefined ? {} : { of }),
    ...(tempo === undefined ? {} : { tempo }),
    ...(entry.sounds === undefined ? {} : { pad: entry.sounds.filter(({ sound }) => Object.hasOwn(used, sound)) }),
    scene, components, motions,
    sounds: await Promise.all(Object.values(used).map(async ({ bytes, ...rest }) => ({ ...rest, audio: { type: bytes.type, base64: await toBase64(bytes) } }))),
  };
  return { text: JSON.stringify(file), missing: played.size };
}

/** What the file of a scene called `label` is called. */
export const fileName = (label: string): string => `${label.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/^[.\s]+|[.\s]+$/g, "") || "Scene"}.stimmy.json`;

// ---------------------------------------------------------------- in

/** What a file brings: the scene, and what is to be kept with it that is not here yet, each under the name it is used by. */
export interface Brought {
  readonly entry: MineEntry;
  readonly components: Readonly<Record<string, Part>>;
  readonly motions: Readonly<Record<string, OwnExpression>>;
  readonly sounds: readonly SoundRecord[];
}

const damaged = (what: string) => new Error(`${what} cannot be read`);

/** The names of inputs, theirs and those a sound's marks give, go into the sound editor's markup: none may hold any. */
function withoutMarkup(value: unknown, what: string): void {
  const text = (it: string) => {
    if (/[<"]/.test(it)) throw damaged(what);
    return it;
  };
  const look = (it: unknown): void => {
    if (typeof it === "string") text(it);
    else if (typeof it === "object" && it !== null) for (const [key, inner] of Object.entries(it)) {
      text(key);
      look(inner);
    }
  };
  look(value);
}

function soundFrom(value: unknown): SoundRecord {
  const { audio, target: _target, ...rest } = (isObject(value) ? value : {}) as Partial<SoundInFile>;
  const what = typeof rest.name === "string" ? `the sound "${rest.name}"` : "a sound";
  const { id, name, length, peaks, marks } = rest;
  if (typeof id !== "string" || typeof name !== "string" || typeof length !== "number" || !(length > 0) || typeof audio?.base64 !== "string" || !Array.isArray(marks) || !marks.every((mark: unknown) => typeof mark === "object" && mark !== null)
    || !Array.isArray(peaks) || !peaks.every((peak) => typeof peak === "number")) throw damaged(what);
  if (![rest.levels, rest.fills, rest.markers, rest.dip, rest.parts].every((list) => list === undefined || Array.isArray(list))) throw damaged(what);
  const { name: _name, made: _made, ...edited } = rest;
  withoutMarkup(edited, what);
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = Uint8Array.from(atob(audio.base64), (letter) => letter.charCodeAt(0));
  } catch {
    throw damaged(what);
  }
  return { ...rest, id, name, length, peaks, marks: marks as SoundRecord["marks"], auto: rest.auto === true, added: Date.now(), bytes: new Blob([bytes], { type: typeof audio.type === "string" ? audio.type : "" }) };
}

/** Whether two sounds are the same, their audio by its size, whenever each was imported. */
function sameSound(a: SoundRecord, b: SoundRecord): boolean {
  const told = ({ bytes, added: _added, target: _target, ...rest }: SoundRecord) => JSON.stringify([bytes.size, Object.entries(rest).filter(([, value]) => value !== undefined).sort(([x], [y]) => (x < y ? -1 : 1))]);
  return told(a) === told(b);
}

/** `all`, each after those of them it uses. Throws where one is inside itself. */
function inOrder<T>(all: Readonly<Record<string, T>>, uses: (it: T, key: string) => boolean): [string, T][] {
  const out = new Map<string, T>();
  const visit = (key: string, within: readonly string[]) => {
    if (out.has(key)) return;
    if (within.includes(key)) throw new Error(`"${key}" is inside itself`);
    for (const other of Object.keys(all)) if (uses(all[key]!, other)) visit(other, [...within, key]);
    out.set(key, all[key]!);
  };
  for (const key of Object.keys(all)) visit(key, []);
  return [...out];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What the file `text` brings to a device that has `sounds`. Throws, in words, where it is no scene or would not open. */
export function readSceneFile(text: string, sounds: readonly SoundRecord[]): Brought {
  let file: Partial<SceneFile>;
  try {
    file = JSON.parse(text) as Partial<SceneFile>;
  } catch {
    throw new Error("it is not a scene");
  }
  if (!isObject(file) || file.stimmy !== "scene" || typeof file.version !== "number") throw new Error("it is not a scene");
  if (file.version > VERSION) throw new Error("it was made by a newer version of stimmy");
  if (typeof file.label !== "string" || !isObject(file.scene) || !isObject(file.scene.entities)) throw damaged("its scene");
  if (![file.components, file.motions].every((it) => it === undefined || isObject(it)) || !(file.sounds === undefined || Array.isArray(file.sounds))) throw damaged("what it uses");
  withoutMarkup(file.scene.inputs, "its inputs");

  /** What each thing of the file's is called here. */
  const called = { components: new Map<string, string>(), motions: new Map<string, string>(), sounds: new Map<string, string>(), words: new Map<string, string>() };
  const renamed = <T>(value: T): T => {
    const calls = called.words.size === 0 ? undefined : callsOf([...called.words.keys()]);
    return mapped(value, (it, key) => {
      if (key === "use") return called.components.get(it) ?? it;
      if (key === "behaviour" || key === "expression") return called.motions.get(it) ?? it;
      if (key === "label" || key === "about") return it;
      return called.sounds.get(it) ?? (calls === undefined ? it : it.replace(calls, (word) => called.words.get(word)!));
    });
  };

  // Sounds: one already here keeps its place; one changed since, here or in the file, comes beside it.
  const newSounds: SoundRecord[] = [];
  const read = (file.sounds ?? []).map(soundFrom);
  for (const it of read) {
    const here = sounds.find(({ id }) => id === it.id);
    if (here !== undefined && sameSound(here, it)) continue;
    called.sounds.set(it.id, here === undefined ? it.id : crypto.randomUUID());
    newSounds.push(it);
  }
  const broughtSounds = newSounds.map((it): SoundRecord => ({ ...it, id: called.sounds.get(it.id)!, ...(it.made === undefined ? {} : { made: renamed(it.made) }) }));

  // Motions: a formula calls one by what it is called, so that is made its own too.
  const motions: Record<string, OwnExpression> = {};
  const inFile = Object.fromEntries(Object.entries(file.motions ?? {}).map(([key, value]): [string, OwnExpression] => {
    const one = asOwnExpression(value);
    if (one === undefined || !/^\w+#\d+$/.test(key)) throw damaged(`the motion "${key}"`);
    return [key, one];
  }));
  const fileWords = [...motionWords({ expressions: Object.fromEntries(Object.entries(inFile).map(([key, { definition }]) => [key, definition])) })];
  for (const [key, value] of inOrder(inFile, usesExpression)) {
    const one = renamed(value);
    const bare = ({ definition: { label: _label, ...definition }, takes }: OwnExpression) => [definition, takes];
    const all = { ...ownExpressions(), ...motions };
    let at = Object.keys(all).find((it) => same(bare(all[it]!), bare(one)));
    let label = at === undefined ? one.definition.label! : all[at]!.definition.label!;
    if (at === undefined) {
      const kind = key.slice(0, key.indexOf("#"));
      let n = 1;
      while (Object.hasOwn(all, `${kind}#${n}`)) n++;
      at = `${kind}#${n}`;
      const taken = motionWords({ expressions: { ...LIBRARY.expressions, ...Object.fromEntries(Object.entries(motions).map(([it, { definition }]) => [it, definition])) } });
      for (let k = 2; taken.has(wordsOfMotion(at, { ...one.definition, label })[0]!); k++) label = `${one.definition.label} ${k}`;
      motions[at] = { ...one, definition: { ...one.definition, label } };
    }
    called.motions.set(key, at);
    const word = wordsOfMotion(at, { ...one.definition, label })[0]!;
    for (const [was, of] of fileWords) if (of === key) called.words.set(was, word);
  }

  const components: Record<string, Part> = {};
  const partsInFile = Object.fromEntries(Object.entries(file.components ?? {}).map(([key, value]): [string, Part] => {
    const part = isPart(key) ? asPart(value) : undefined;
    if (part === undefined) throw damaged(`the component "${key}"`);
    return [key, part];
  }));
  for (const [key, value] of inOrder(partsInFile, (part, other) => JSON.stringify(part).includes(`"use":${JSON.stringify(other)}`))) {
    const part = renamed(value);
    const all = { ...ownParts(), ...components };
    let at = Object.keys(all).find((it) => same([all[it]!.makes, all[it]!.racks, all[it]!.charts], [part.makes, part.racks, part.charts]));
    if (at === undefined) {
      let n = 1;
      while (Object.hasOwn(all, `part-${n}`)) n++;
      at = `part-${n}`;
      const labels = new Set(Object.values(all).map((it) => it.label));
      let label = part.label;
      for (let k = 2; labels.has(label); k++) label = `${part.label} ${k}`;
      components[at] = { ...part, label };
    }
    called.components.set(key, at);
  }

  const registry: Registry = {
    ...LIBRARY,
    expressions: { ...LIBRARY.expressions, ...Object.fromEntries(Object.entries(motions).map(([key, { definition }]) => [key, definition])) },
    entries: { ...LIBRARY.entries, ...Object.fromEntries(Object.entries(components).map(([key, part]) => [key, partEntry(part)])) },
  };
  const has = new Set([...sounds, ...read].map(({ id }) => id));
  const pad = checkPad(file.pad)?.filter(({ sound }) => has.has(sound));
  const entry = readEntry({
    label: file.label.trim() || "Scene",
    scene: renamed(file.scene as MineEntry["scene"]),
    changed: Date.now(),
    listed: true,
    ...(typeof file.of === "string" ? { of: file.of } : {}),
    ...(typeof file.tempo === "number" ? { tempo: clampTempo(file.tempo) } : {}),
    ...(pad === undefined ? {} : { sounds: renamed(pad) }),
  }, registry);

  // Made and played for a moment, as it would be opened.
  try {
    const world = createScene(entry.scene, registry);
    for (let i = 0; i < 30; i++) stepScene(world, i === 0 ? [{ input: "hit", value: 1 }] : [], 1 / 120);
  } catch (error) {
    // Something it should hold is not there: what the engine then says means nothing to a person.
    throw error instanceof TypeError || error instanceof RangeError ? damaged("its scene") : error;
  }
  return { entry, components, motions, sounds: broughtSounds };
}

/** Keep what a file brought: the scene's name here, and what it is called, numbered where one of `labels` or another of one's own is called so. Throws where it cannot all be kept, and then none of it is. */
export async function keepBrought({ entry, components, motions, sounds }: Brought, store: SoundStore | undefined, labels: readonly string[]): Promise<{ readonly name: string; readonly label: string }> {
  if (sounds.length > 0 && store === undefined) throw new Error("its sounds could not be kept");
  const put: string[] = [];
  try {
    for (const sound of sounds) {
      await store!.put(sound);
      put.push(sound.id);
    }
    const refused = bringParts(components) ?? bringExpressions(motions);
    if (refused !== undefined) throw new Error(refused);
    return bringMine(entry, labels);
  } catch (error) {
    dropParts(Object.keys(components));
    dropExpressions(Object.keys(motions));
    await Promise.all(put.map((id) => store!.remove(id).catch(() => {})));
    throw error;
  }
}
