// Import (the owner, step 251: "You have to import the sounds, whether from
// the library or from file. If you import from file, it enters the library.
// Presets are just named groups, so think folders, that you can import as a
// whole"). The Sounds panel lists the scene's own sounds and nothing else;
// Import, in its place in the panel, brings more in, a level at a time:
//
//   Import            From a file; then the library's folders: Your sounds,
//                     the person's own folders, and the presets', each
//                     opened by its name or imported whole
//   Import › Drums    a folder's sounds, each to hear and to import; one of
//                     the person's is renamed and deleted here, and a sound
//                     of theirs deleted from the library in Your sounds
//
// Its name and ‹ stay at the top as it scrolls; a swipe to the right goes back
// too, and one to the left to the folder left (./swipe.ts).
//
// This keeps the scene's sounds (web/scenes/sounds.ts) and the folders
// (web/sources/folders.ts); the panel (sounds.ts) keeps the sounds themselves.

import { emptyView } from "./empty-view.ts";
import { checkFolder, foldersWith, movedAmong, PRESET_FOLDERS, presetSounds, withoutSound, withSounds, yourFolders, type Folder, type PadEntry, type Presets } from "../sources/folders.ts";
import type { SoundStore } from "../audio/store.ts";
import { redrawn } from "./motion.ts";
import { icon } from "./icons.ts";
import { arrive } from "./layers-panel.ts";
import { swipes } from "./swipe.ts";

export interface LibraryHooks {
  /** The library: each sound's id and name. */
  sounds(): readonly { readonly id: string; readonly name: string }[];
  /** The scene's own sounds as kept, and how to keep them (a message if they could not be). */
  readonly own: { read(): readonly PadEntry[]; keep(pad: readonly PadEntry[]): string | undefined; /** The presets it starts with, by name, where it was never given any (web/scenes/index.ts). */ readonly starts?: readonly string[] | undefined };
  /** Make a sound from one of the synthesizer's presets, at a tempo, and keep it in the library: its id. */
  bake(preset: string, tempo: number): Promise<string | undefined>;
  /** Hear a sound, or stop it. */
  hear(sound: string): void;
  playing(sound: string): boolean;
  /** Choose a file to import. */
  file(): void;
  /** Delete a sound from the library. */
  remove(sound: string): void;
  say(text: string, ...actions: { label: string; act: () => void }[]): void;
  /** Import was opened or closed. */
  opened(on: boolean): void;
  /** The scene's sounds changed. */
  changed(): void;
}

export interface SoundLibrary {
  /** Import, shown in place of the scene's sounds while it is open. */
  readonly view: HTMLElement;
  open(): void;
  close(): void;
  isOpen(): boolean;
  /** Read the folders once the store is open and the sounds are read. */
  ready(store: SoundStore): Promise<void>;
  /** The scene's sounds, in the pad's order: those on this device. */
  scene(): string[];
  /** A sound imported or made: into the scene. */
  joined(sound: string): void;
  /** Take a sound out of the scene; it stays in the library. Gives back a way to put it back where it was. */
  takeOut(sound: string): () => void;
  /** Move a sound along the pad. */
  move(sound: string, by: number): void;
  /** The names of the person's folders a sound is in. */
  foldersWith(sound: string): string[];
  /** Draw Import again, if it is open: the sounds, or what plays, changed. */
  show(): void;
}

/** What is open in Import: its folders, or one of them. */
type Level = "folders" | "yours" | { readonly folder: string } | { readonly presets: string };

/** A sound in a folder; a preset has no id until it is made. */
interface Row {
  readonly name: string;
  readonly id?: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function createSoundLibrary(hooks: LibraryHooks): SoundLibrary {
  let store: SoundStore | undefined;
  let folders: Folder[] = [];
  /** Read once: it is asked for at every drawing of the pad. */
  let own = hooks.own.read();
  let level: Level | undefined;
  /** Presets are being made: one folder at a time. */
  let making: string | undefined;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
    const it = document.createElement(tag);
    it.className = className;
    if (text !== undefined) it.textContent = text;
    if (it instanceof HTMLButtonElement) it.type = "button";
    return it;
  };
  const button = (className: string, iconName: Parameters<typeof icon>[0] | undefined, text: string, label: string, act: () => void) => {
    const it = el("button", className);
    if (iconName !== undefined) it.append(icon(iconName));
    if (text !== "") it.append(el("span", "", text));
    it.setAttribute("aria-label", label);
    it.addEventListener("click", act);
    return it;
  };

  const names = () => new Map(hooks.sounds().map((sound) => [sound.id, sound.name]));
  const scene = () => {
    const kept = names();
    return own.map((entry) => entry.sound).filter((id) => kept.has(id));
  };
  const edit = (next: readonly PadEntry[]) => {
    if (next === own) return;
    own = next;
    const refused = hooks.own.keep(own);
    if (refused !== undefined) hooks.say(refused);
    show();
    hooks.changed();
  };
  const putFolder = (folder: Folder) => {
    folders = [...folders.filter((it) => it.id !== folder.id), folder];
    void store?.putFolder(folder).catch(() => hooks.say(`Couldn't keep ${folder.name}: this device's storage may be full.`));
  };

  // ---- What a folder holds -------------------------------------------------

  const baked = (presets: Presets) => folders.find((folder) => folder.starter === presets.key);
  const rowsOf = (at: Exclude<Level, "folders">): Row[] => {
    const kept = names();
    if (at === "yours") {
      const came = presetSounds(folders);
      return hooks.sounds().filter((sound) => !came.has(sound.id));
    }
    if ("folder" in at) return (folders.find((folder) => folder.id === at.folder)?.pad ?? []).flatMap(({ sound: id }) => (kept.has(id) ? [{ id, name: kept.get(id)! }] : []));
    const presets = PRESET_FOLDERS.find((it) => it.key === at.presets)!;
    return presets.presets.map((name, i) => {
      const id = baked(presets)?.pad[i]?.sound;
      return id !== undefined && kept.has(id) ? { id, name: kept.get(id)! } : { name };
    });
  };
  /** The presets' sounds, those not made yet made and kept: their ids. */
  const make = async (presets: Presets): Promise<string[] | undefined> => {
    if (making !== undefined) return undefined;
    const existing = baked(presets);
    const kept = names();
    const ids: string[] = [];
    making = presets.key;
    show();
    try {
      for (const [i, preset] of presets.presets.entries()) {
        const was = existing?.pad[i]?.sound;
        const id = was !== undefined && kept.has(was) ? was : await hooks.bake(preset, presets.tempo);
        if (id === undefined) {
          hooks.say(`Couldn't make ${preset}.`);
          return undefined;
        }
        ids.push(id);
      }
      putFolder({ id: existing?.id ?? crypto.randomUUID(), name: presets.name, pad: ids.map((sound) => ({ sound })), starter: presets.key, added: existing?.added ?? Date.now() });
      return ids;
    } finally {
      making = undefined;
      show();
    }
  };
  /** The ids of a folder's sounds, a preset's made first if it is not yet. */
  const idsOf = async (at: Exclude<Level, "folders">): Promise<readonly (string | undefined)[] | undefined> => {
    const rows = rowsOf(at);
    if (rows.every((row) => row.id !== undefined)) return rows.map((row) => row.id);
    return typeof at === "object" && "presets" in at ? make(PRESET_FOLDERS.find((it) => it.key === at.presets)!) : undefined;
  };
  const importAll = async (at: Exclude<Level, "folders">) => {
    const ids = await idsOf(at);
    if (ids !== undefined) edit(withSounds(own, ids.filter((id) => id !== undefined)));
  };
  /** Do something with one sound of a folder. */
  const withOne = async (at: Exclude<Level, "folders">, index: number, act: (id: string) => void) => {
    const id = rowsOf(at)[index]?.id ?? (await idsOf(at))?.[index];
    if (id !== undefined) act(id);
  };

  // ---- Showing -------------------------------------------------------------

  const view = el("section", "import-view");
  view.setAttribute("aria-label", "Import");
  view.hidden = true;
  const head = el("div", "import-head");
  /** All but its name and ‹: what a swipe takes aside. */
  const body = el("div", "import-body");
  view.append(head, body);
  /** The folder a swipe went back from; gone to any other way, there is none. */
  let left: Level | undefined;
  /** Up from a level: to the folders, and from those to the scene's sounds. */
  const above = (at: Level | undefined): Level | undefined => (at === "folders" ? undefined : "folders");
  const go = (to: Level | undefined) => {
    const was = level;
    level = to;
    left = undefined;
    view.hidden = to === undefined;
    if ((was === undefined) !== (to === undefined)) hooks.opened(to !== undefined);
    show();
    const scroller = view.closest(".sheet-scroll");
    if (scroller !== null) scroller.scrollTop = 0;
    view.querySelector<HTMLElement>(".import-back")?.focus({ preventScroll: true });
  };
  swipes(view, {
    slide: () => body,
    not: "input",
    can: (way) => way === -1 || left !== undefined,
    go: (way, from) => {
      // What left is as far down as it was, while what comes starts at its top.
      const ghost = body.nextElementSibling as HTMLElement;
      ghost.style.top = `${body.offsetTop - (view.closest(".sheet-scroll")?.scrollTop ?? 0)}px`;
      const was = level;
      go(way === -1 ? above(was) : left);
      if (way === -1 && level !== undefined) left = was;
      arrive(body, from, way);
    },
  });

  /** Import, or that it is in the scene already. */
  const importButton = (inScene: boolean, name: string, busy: boolean, act: () => void) => {
    if (inScene) {
      const it = el("span", "import-in");
      it.append(icon("check"));
      it.setAttribute("role", "img");
      it.setAttribute("aria-label", `${name} is in the scene`);
      return it;
    }
    const it = button("import-one", undefined, busy ? "Making…" : "Import", `Import ${name}`, act);
    it.disabled = making !== undefined;
    return it;
  };
  const folderRow = (name: string, at: Exclude<Level, "folders">) => {
    const rows = rowsOf(at);
    const has = new Set(scene());
    const row = el("li", "import-row");
    const into = button("import-into", "project", name, `${name}, ${plural(rows.length, "sound")}`, () => go(at));
    into.append(el("small", "", String(rows.length)), icon("chev"));
    row.append(into);
    if (rows.length > 0) row.append(importButton(rows.every((it) => it.id !== undefined && has.has(it.id)), name, typeof at === "object" && "presets" in at && making === at.presets, () => void importAll(at)));
    return row;
  };
  const drawFolders = (): HTMLElement[] => {
    const file = button("import-file", "import", "From a file", "From a file", hooks.file);
    const list = el("ul", "import-list");
    // Yours is there from the start: a preset imported puts its sounds in it, and the rows stay where they are.
    list.append(folderRow("Your sounds", "yours"), ...yourFolders(folders).map((folder) => folderRow(folder.name, { folder: folder.id })), ...PRESET_FOLDERS.map((presets) => folderRow(presets.name, { presets: presets.key })));
    const its = scene();
    if (its.length === 0) return [file, list];
    // A folder of what the scene has, to import into another.
    const fresh = button("import-new", "add", "Folder from this scene", "New folder from this scene's sounds", () => {
      const taken = new Set([...folders.map((folder) => folder.name), ...PRESET_FOLDERS.map((presets) => presets.name)]);
      let n = 1;
      while (taken.has(`Folder ${n}`)) n++;
      const folder: Folder = { id: crypto.randomUUID(), name: `Folder ${n}`, pad: its.map((sound) => ({ sound })), added: Date.now() };
      putFolder(folder);
      go({ folder: folder.id });
      view.querySelector<HTMLInputElement>(".import-name")?.select();
    });
    return [file, list, fresh];
  };
  const drawFolder = (at: Exclude<Level, "folders">): HTMLElement[] => {
    const has = new Set(scene());
    const list = el("ul", "import-list");
    const made = new Map<string, HTMLElement>();
    rowsOf(at).forEach((it, i) => {
      const row = el("li", "import-row");
      const on = it.id !== undefined && hooks.playing(it.id);
      const hear = button("import-hear", on ? "stop" : "play", "", `${on ? "Stop" : "Play"} ${it.name}`, () => void withOne(at, i, hooks.hear));
      hear.disabled = making !== undefined && it.id === undefined;
      row.append(hear, el("span", "import-of", it.name));
      if (at === "yours") row.append(button("import-delete", "trash", "", `Delete ${it.name}`, () => hooks.remove(it.id!)));
      row.append(importButton(it.id !== undefined && has.has(it.id), it.name, making !== undefined && it.id === undefined, () => void withOne(at, i, (id) => edit(withSounds(own, [id])))));
      list.append(row);
      made.set(it.id ?? `${i} ${it.name}`, row);
    });
    redrawn(`sounds ${JSON.stringify(at)}`, made);
    if (list.childElementCount === 0) return [at === "yours"
      ? emptyView("No sounds of your own yet", { label: "Import from a file", icon: "import", run: hooks.file })
      : emptyView("The sounds in this folder were deleted", { label: "Import others", icon: "import", run: () => go("folders") })];
    return [list];
  };
  const draw = (at: Level) => {
    head.replaceChildren(button("import-back", "back", "", at === "folders" ? "Back to the scene's sounds" : "Back to Import", () => go(above(at))));
    if (at === "folders") {
      head.append(el("b", "", "Import"));
      return body.replaceChildren(...drawFolders());
    }
    const folder = typeof at === "object" && "folder" in at ? folders.find((it) => it.id === at.folder) : undefined;
    if (folder !== undefined) {
      const name = el("input", "import-name");
      name.value = folder.name;
      name.setAttribute("aria-label", "Folder name");
      name.addEventListener("change", () => {
        const value = name.value.trim();
        if (value === "") name.value = folder.name;
        else putFolder({ ...folder, name: value });
      });
      head.append(
        name,
        button("import-delete", "trash", "", `Delete ${folder.name}`, () => {
          const was = folders.find((it) => it.id === folder.id) ?? folder;
          folders = folders.filter((it) => it.id !== folder.id);
          void store?.removeFolder(folder.id);
          go("folders");
          hooks.say(`${was.name} deleted; its sounds stay.`, {
            label: "Undo",
            act: () => {
              putFolder(was);
              hooks.say("");
              show();
            },
          });
        }),
      );
    } else head.append(el("b", "", at === "yours" ? "Your sounds" : PRESET_FOLDERS.find((it) => typeof at === "object" && "presets" in at && it.key === at.presets)?.name ?? ""));
    const rows = rowsOf(at);
    const has = new Set(scene());
    if (rows.length > 0 && !rows.every((it) => it.id !== undefined && has.has(it.id))) {
      const all = button("import-all", undefined, "Import all", "Import all", () => void importAll(at));
      all.disabled = making !== undefined;
      head.append(all);
    }
    body.replaceChildren(...drawFolder(at));
  };
  /** Drawn again with the focus it had, by what the control is called. */
  const show = () => {
    if (level === undefined) return body.replaceChildren();
    const label = view.contains(document.activeElement) ? document.activeElement!.getAttribute("aria-label") : null;
    draw(level);
    if (label !== null) [...view.querySelectorAll<HTMLElement>("[aria-label]")].find((it) => it.getAttribute("aria-label") === label)?.focus({ preventScroll: true });
  };

  return {
    view,
    open: () => go("folders"),
    close: () => {
      if (level !== undefined) go(undefined);
    },
    isOpen: () => level !== undefined,
    async ready(opening) {
      store = opening;
      try {
        folders = (await store.folders()).map(checkFolder).filter((folder): folder is Folder => folder !== undefined);
      } catch {
        folders = [];
      }
      show();
      hooks.changed();
      const { starts } = hooks.own;
      if (starts === undefined) return;
      const ids: string[] = [];
      for (const name of starts) {
        const presets = PRESET_FOLDERS.find((folder) => folder.presets.includes(name));
        const id = presets === undefined ? undefined : (await idsOf({ presets: presets.key }))?.[presets.presets.indexOf(name)];
        if (id !== undefined) ids.push(id);
      }
      edit(withSounds(own, ids));
    },
    scene,
    joined: (sound) => edit(withSounds(own, [sound])),
    takeOut(sound) {
      const before = own;
      edit(withoutSound(own, sound));
      return () => {
        if (own.some((entry) => entry.sound === sound)) return;
        const at = before.findIndex((entry) => entry.sound === sound);
        edit([...own.slice(0, at), { sound }, ...own.slice(at)]);
      };
    },
    move: (sound, by) => edit(movedAmong(own, new Set(names().keys()), sound, by)),
    foldersWith: (sound) => foldersWith(folders, sound).map((folder) => folder.name),
    show,
  };
}
