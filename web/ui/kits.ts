// Kits (docs/mockups/kits.html, web/sources/kits.ts): a named preset that
// loads a whole session: its scene, its sounds in the pad's order, and its
// tempo. A kit is a group of sounds played in a session, and it scopes what
// the Sounds panel lists (the owner, after step 144): no view of its own.
//
//   the toolbar     in the Sounds panel: the kit picker (choosing one loads
//                   it, and the list shows its sounds in its order), and ⋯,
//                   its settings: name, scene, tempo, its sounds ticked from
//                   the library, Delete
//   the tools       over the list, for the chosen sound: earlier, later,
//                   starts playing with the kit, take out of it
//   the chip        first in the pad's row of modifiers, in Play: the loaded
//                   kit's name; tapped, the picker
//   the picker      a sheet over the pad: every kit, one tap to load, and a
//                   warning first if loops are playing
//
// A scene's own sounds (step 238, web/scenes/sounds.ts) are "This scene" in
// the picker: the library's sounds are ticked into them, a sound imported or
// made joins them, and a scene that has any opens with them, until a kit or
// a view of the library is loaded over them there ("stimmy.kitOver").
//
// One kit is loaded at a time, kept in the page's storage ("stimmy.kit"); with
// none, the pad has Your sounds (imported or made) or Presets. A kit on another scene loads
// by moving the page to that scene; what it then does (its tempo, the sounds
// it starts, the loops it stopped) is carried across the reload in the
// session's storage. Loading a kit offers no Undo: it changes what is in
// view, not the person's things, and the picker is the way back. Undo is kept
// for what deleting or changing takes away (a kit deleted).

import { changed, checkKit, clampTempo, colourOf, listed, MINE, moved, movedAmong, padSounds, presetSounds, SCENE, STARTERS, TEMPO, withoutSound, withSound, withStart, type Kit, type KitPad, type Starter } from "../sources/kits.ts";
import type { SoundStore } from "../audio/store.ts";
import { icon } from "./icons.ts";

export interface KitsHooks {
  /** The library: each sound's id and name as the Sounds panel lists it. */
  sounds(): readonly { readonly id: string; readonly name: string }[];
  /** The scenes a kit can load, and the one the page runs. */
  readonly scenes: readonly { readonly name: string; readonly label: string }[];
  readonly scene: string;
  /** The running scene's own sounds, and how to keep them (a message if they could not be). Missing where there are none to have (a component being edited). */
  readonly own?: { read(): readonly KitPad[] | undefined; keep(pad: readonly KitPad[]): string | undefined };
  /** Whether a scene has sounds of its own. */
  hasOwn(scene: string): boolean;
  /** Hear a sound of the library, or stop it. */
  hear(sound: string): void;
  playing(sound: string): boolean;
  /** What the running scene puts on the pad, before any sound: its shapes, by name. */
  shapes(): readonly string[];
  /** The tempo now, in beats a minute. */
  tempo(): number;
  setTempo(bpm: number): void;
  /** Make a sound from one of the synthesizer's presets, at a tempo, and keep it in the library: its id. */
  bake(preset: string, tempo: number): Promise<string | undefined>;
  /** How many loops play now. */
  loops(): number;
  /** Load a kit, or none, on the running scene: loops stopped, sounds stopped, its tempo set and its starting sounds played. */
  apply(kit: Kit | undefined): void;
  /** Play these sounds as a kit loaded across a reload starts them: at the first touch, if the page has had none. */
  start(ids: readonly string[]): void;
  /** Move the page to another scene: it reloads. */
  switchScene(name: string): void;
  /** Kits, or the loaded kit's pad, changed: the pad and the library show it. */
  changed(): void;
}

export interface Kits {
  /** The kit picker and its settings button, for the Sounds panel's toolbar: choosing a kit loads it and scopes the list. */
  readonly bar: HTMLElement;
  /** The kit's settings, opened from the toolbar: name, scene, tempo and its sounds. */
  readonly menu: HTMLElement;
  /** The chosen sound's place in the loaded kit, a toolbar over the list. */
  readonly tools: HTMLElement;
  /** The sound chosen in the list. */
  choose(sound: string | undefined): void;
  /** The loaded kit's chip, for the pad's row of modifiers. */
  readonly chip: HTMLElement;
  /** Read the kits once the store is open and the sounds are read; a new person, with no sound and no kit, starts with Soft. */
  ready(store: SoundStore): Promise<void>;
  /** The loaded kit, if any. */
  loaded(): Kit | undefined;
  /** Whether what is loaded is the scene's own sounds. */
  own(): boolean;
  /** Take a sound out of the scene's own; it stays in the library. Gives back a way to put it back where it was. */
  takeOut(sound: string): () => void;
  /** Every kit kept: the person's and the starters made so far. */
  all(): readonly Kit[];
  /** The sounds the pad plays and the list shows, in order: the scene's own, the loaded kit's, the person's own, or the presets. */
  pad(): string[];
  /** Whether a sound came with the app, rather than imported or made. */
  preset(sound: string): boolean;
  /** A sound imported or made: it joins the scene's own sounds or the loaded kit (a starter is copied first); with Presets, Your sounds is loaded, where it is. */
  joined(sound: string): void;
  /** A sound deleted: taken out of the person's kits at once. Gives back a way to put it back where it was, for Undo. */
  forget(sound: string): () => void;
  /** The tempo was set (the top bar, tap tempo): kept in the loaded kit, if it is the person's. */
  tempoChanged(bpm: number): void;
  /** Another scene was picked from the menu: unless it has sounds of its own, kept in the loaded kit, if it is the person's, before the page moves. */
  sceneChosen(name: string): Promise<void>;
  /** Draw the view, the chip and the picker again: the sounds changed. */
  show(): void;
}

const LOADED = "stimmy.kit";
/** The scene a kit or a view of the library was loaded over the sounds of. */
const OVER = "stimmy.kitOver";
const ARRIVING = "stimmy.kitArriving";
/** Seconds the toast (and a delete's Undo) stays. */
const TOAST_FOR = 6000;

/** What a kit loaded across a reload carries: the mode it was loaded in, and how many loops stopped. */
interface Arriving {
  readonly mode: "edit" | "play";
  readonly loops: number;
}
const readArriving = (): Arriving | undefined => {
  try {
    const raw = sessionStorage.getItem(ARRIVING);
    if (raw === null) return undefined;
    const it = JSON.parse(raw) as Arriving;
    return it.mode === "edit" || it.mode === "play" ? it : undefined;
  } catch {
    return undefined;
  }
};
/** The mode a kit was loaded in, if the page has just moved to its scene: the page opens in it again. */
export const arrivingMode = (): "edit" | "play" | undefined => readArriving()?.mode;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function createKits(hooks: KitsHooks): Kits {
  let store: SoundStore | undefined;
  let kits: Kit[] = [];
  let loadedId: string | undefined;
  /** The sound chosen in the list: the tools move it in the loaded kit. */
  let picked: string | undefined;
  /** A load under way (a starter being made): one at a time. */
  let busy = false;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
    const it = document.createElement(tag);
    it.className = className;
    if (text !== undefined) it.textContent = text;
    if (it instanceof HTMLButtonElement) it.type = "button";
    return it;
  };
  const sceneLabel = (name: string) => hooks.scenes.find((scene) => scene.name === name)?.label ?? name;
  const nameOf = (id: string) => hooks.sounds().find((sound) => sound.id === id)?.name;
  const byId = (id: string | undefined | null) => (id == null ? undefined : kits.find((kit) => kit.id === id));
  const loaded = () => byId(loadedId);
  /** What is loaded, by name. */
  const loadedName = () => loaded()?.name ?? (loadedId === SCENE ? "This scene" : loadedId === MINE ? "Your sounds" : "Presets");
  /** The library's ids that a view of it has. */
  const padOf = (view: Kit | typeof MINE | undefined) => padSounds(view, hooks.sounds().map((sound) => sound.id), presetSounds(kits));
  /** The scene's own sounds: read once, as they are asked for at every drawing of the pad. */
  let ownKept = hooks.own?.read();
  const ownPad = (): readonly KitPad[] => ownKept ?? [];
  const here = () => new Set(hooks.sounds().map((sound) => sound.id));
  const ownSounds = () => {
    const kept = here();
    return ownPad().map((entry) => entry.sound).filter((id) => kept.has(id));
  };
  const pad = () => (loadedId === SCENE ? ownSounds() : padOf(loaded() ?? (loadedId === MINE ? MINE : undefined)));
  const setLoaded = (id: string | undefined) => {
    loadedId = id;
    try {
      // The scene's own is not kept as the one loaded: a scene without any falls back to the kit or view before it.
      if (id === SCENE) return localStorage.removeItem(OVER);
      localStorage.setItem(OVER, byId(id)?.scene ?? hooks.scene);
      localStorage.setItem(LOADED, id ?? "");
    } catch {
      /* storage refused: for this visit */
    }
  };
  const put = (kit: Kit) => store?.putKit(kit).catch(() => toast(`Couldn't keep ${kit.name}: this device's storage may be full.`));

  // ---- The toast: what was lost or went wrong; Undo only for a delete ----
  const toastBox = el("div", "kit-toast");
  toastBox.setAttribute("role", "status");
  toastBox.hidden = true;
  document.body.append(toastBox);
  let toastTimer = 0;
  const toast = (text: string, undo?: () => void) => {
    window.clearTimeout(toastTimer);
    toastBox.replaceChildren(el("span", "", text));
    if (undo !== undefined) {
      const button = el("button", "kit-undo", "Undo");
      button.addEventListener("click", () => {
        toastBox.hidden = true;
        undo();
      });
      toastBox.append(button);
    }
    toastBox.hidden = false;
    const expire = () => {
      // Undo stays while it has focus, so a keyboard user is not timed out.
      if (toastBox.contains(document.activeElement)) toastTimer = window.setTimeout(expire, TOAST_FOR);
      else toastBox.hidden = true;
    };
    toastTimer = window.setTimeout(expire, TOAST_FOR);
  };

  /** Change the scene's own sounds: kept, and shown. */
  const editOwn = (change: (pad: readonly KitPad[]) => readonly KitPad[]) => {
    ownKept = change(ownPad());
    const refused = hooks.own?.keep(ownKept);
    if (refused !== undefined) toast(refused);
    show();
    hooks.changed();
  };
  const joinOwn = (sound: string) => editOwn((pad) => (pad.some((entry) => entry.sound === sound) ? pad : [...pad, { sound }]));
  const leaveOwn = (sound: string) => editOwn((pad) => pad.filter((entry) => entry.sound !== sound));

  // ---- Loading ----

  /** A starter's sounds made, those already made kept, and the kit kept: the starter as a kit. */
  const make = async (starter: Starter, quiet = false): Promise<Kit | undefined> => {
    const existing = kits.find((kit) => kit.starter === starter.key);
    const have = new Set(hooks.sounds().map((sound) => sound.id));
    const ids: string[] = [];
    for (const [i, preset] of starter.presets.entries()) {
      const was = existing?.pad[i]?.sound;
      if (was !== undefined && have.has(was)) {
        ids.push(was);
        continue;
      }
      if (!quiet) toast(`Making ${starter.name}… ${i + 1} of ${starter.presets.length}`);
      const id = await hooks.bake(preset, starter.tempo);
      if (id === undefined) {
        toast(`Couldn't make ${starter.name}'s sounds.`);
        return undefined;
      }
      ids.push(id);
    }
    const kit: Kit = { id: existing?.id ?? crypto.randomUUID(), name: starter.name, scene: starter.scene, tempo: starter.tempo, pad: ids.map((sound) => ({ sound })), starter: starter.key, added: existing?.added ?? Date.now() };
    if (existing !== undefined && existing.pad.every((entry, i) => entry.sound === ids[i]) && existing.pad.length === ids.length) return existing;
    kits = [...kits.filter((it) => it.id !== kit.id), kit];
    await put(kit);
    return kit;
  };
  const starterOf = (kit: Kit) => STARTERS.find((starter) => starter.key === kit.starter);

  /** Load a kit, a starter (made first if need be), the scene's own sounds, the person's own or none. A kit on another scene moves the page there. */
  const load = async (target: Kit | Starter | typeof MINE | typeof SCENE | undefined, quiet = false) => {
    if (busy) return;
    busy = true;
    try {
      let kit: Kit | undefined;
      if (target === undefined || target === MINE || target === SCENE) kit = undefined;
      else if ("presets" in target) kit = await make(target, quiet);
      else {
        const starter = starterOf(target);
        kit = starter === undefined ? target : await make(starter);
      }
      if (target !== undefined && target !== MINE && target !== SCENE && kit === undefined) return;
      const loops = hooks.loops();
      setLoaded(target === MINE || target === SCENE ? target : kit?.id);
      if (kit !== undefined && kit.scene !== hooks.scene) {
        try {
          sessionStorage.setItem(ARRIVING, JSON.stringify({ mode: document.body.dataset.mode === "play" ? "play" : "edit", loops } satisfies Arriving));
        } catch {
          /* storage refused: it loads without its note or mode */
        }
        hooks.switchScene(kit.scene);
        return;
      }
      hooks.apply(kit);
      show();
      hooks.changed();
      // The chip and the list say what is loaded: a note only for what was lost, the loops stopped.
      if (!quiet && loops > 0) toast(`${loadedName()} loaded · ${plural(loops, "loop")} stopped`);
    } finally {
      busy = false;
    }
  };

  /** Change a kit: the person's in place, a starter as a copy (loaded and open in its place, if it was). */
  const edit = (given: Kit, change: (kit: Kit) => Kit) => {
    // As it is now: a control drawn before a change elsewhere (the tempo set from the top bar) holds the kit as it was.
    const kit = byId(given.id) ?? given;
    const next = changed(kit, change, kits, crypto.randomUUID(), Date.now());
    if (next === kit) return kit;
    if (next.id === kit.id) kits = kits.map((it) => (it.id === kit.id ? next : it));
    else {
      kits = [...kits, next];
      if (loadedId === kit.id) setLoaded(next.id);
      toast(`${kit.name} copied to ${next.name}`);
    }
    void put(next);
    if (loadedId === next.id) {
      if (next.tempo !== kit.tempo) hooks.setTempo(next.tempo);
      hooks.changed();
    }
    show();
    return next;
  };

  // ---- A card: a kit's pad in miniature, its name and what it loads ----

  const cover = (colours: readonly string[]) => {
    const it = el("span", "kit-cover");
    it.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 4; i++) {
      const square = el("i", "");
      square.style.background = colours[i] ?? "#23263a";
      it.append(square);
    }
    return it;
  };
  const about = (entry: Kit | Starter) => {
    if ("presets" in entry) return `${sceneLabel(entry.scene)} · ${entry.presets.join(", ")} · ${entry.tempo} BPM`;
    const here = entry.pad.filter((pad) => nameOf(pad.sound) !== undefined).length;
    return `${sceneLabel(entry.scene)} · ${plural(here, "sound")} · ${entry.tempo} BPM`;
  };
  const coloursOf = (entry: Kit | Starter) => ("presets" in entry ? entry.presets.map((preset) => colourOf(preset)) : entry.pad.map((pad) => colourOf(pad.sound)));
  /** The card's face: its cover, its name and what it loads. */
  const face = (into: HTMLElement, entry: Kit | Starter) => {
    const meta = el("span", "kit-meta");
    meta.append(el("b", "", entry.name), el("small", "", about(entry)));
    into.append(cover(coloursOf(entry)), meta);
  };
  const isLoaded = (entry: Kit | Starter) => !("presets" in entry) && entry.id === loadedId;
  const isStarter = (entry: Kit | Starter) => "presets" in entry || entry.starter !== undefined;

  // ---- The toolbar, in the Sounds panel: the kit, its settings, and the chosen sound's place in it ----

  /** The kit picker: choosing one loads it, and the list shows its sounds. */
  const select = el("select", "kit-select");
  select.setAttribute("aria-label", "Kit: the sounds this session plays, and the list shows");
  const menuButton = el("button", "kit-menu-button icon-button");
  menuButton.append(icon("more"));
  menuButton.setAttribute("aria-label", "The kit: its name, scene, tempo and sounds");
  menuButton.setAttribute("aria-expanded", "false");
  const bar = el("span", "kit-bar");
  const dot = el("i", "kit-dot");
  dot.setAttribute("aria-hidden", "true");
  bar.append(dot, select, menuButton);
  const NONE = "";
  const NEW = "new";
  const starterValue = (key: string) => `starter:${key}`;
  select.addEventListener("change", () => {
    const value = select.value;
    // Shown as loaded until the load is done (a starter is made first, or the page moves).
    select.value = loadedId ?? NONE;
    if (value === NEW) return newKit();
    if (value === NONE) return void load(undefined);
    if (value === MINE || value === SCENE) return void load(value);
    if (value.startsWith("starter:")) {
      const key = value.slice("starter:".length);
      const starter = STARTERS.find((it) => it.key === key)!;
      return void load(kits.find((kit) => kit.starter === key) ?? starter);
    }
    void load(byId(value));
  });

  const newKit = () => {
    const from = loaded()?.pad ?? pad().map((sound) => ({ sound }));
    const kit: Kit = { id: crypto.randomUUID(), name: freeKitName(), scene: hooks.scene, tempo: clampTempo(hooks.tempo()), pad: from, added: Date.now() };
    kits = [...kits, kit];
    void put(kit);
    // It is what plays now: it is loaded as it is made, with nothing stopped, and its settings open to name it.
    setLoaded(kit.id);
    menuOpen = true;
    show();
    hooks.changed();
    menu.querySelector<HTMLInputElement>(".kit-name")?.select();
  };
  const freeKitName = () => {
    const taken = new Set(kits.map((kit) => kit.name));
    for (let n = 1; ; n++) if (!taken.has(`Kit ${n}`)) return `Kit ${n}`;
  };

  /** The kit's settings, under the toolbar: its name, scene and tempo, its sounds ticked from the library, and Delete. */
  const menu = el("div", "kit-menu");
  let menuOpen = false;
  menuButton.addEventListener("click", () => {
    menuOpen = !menuOpen;
    show();
    if (menuOpen) menu.querySelector<HTMLElement>("input, select")?.focus();
  });
  /**
   * The library, each sound to hear and to tick into the kit or the scene:
   * the person's own, then every preset, one not made yet made as it is
   * ticked or heard (with the starter it comes from).
   */
  const library = (has: ReadonlySet<string>, set: (sound: string, on: boolean) => void): HTMLElement => {
    const sounds = hooks.sounds();
    const kept = here();
    const presets = presetSounds(kits);
    interface Row {
      readonly name: string;
      readonly id?: string;
      /** Its id, made first if it is not yet. */
      get(): Promise<string | undefined>;
    }
    const yours = sounds.filter((sound) => !presets.has(sound.id)).map((sound): Row => ({ ...sound, get: async () => sound.id }));
    const came = STARTERS.flatMap((starter) => starter.presets.map((preset, i): Row => {
      const id = kits.find((kit) => kit.starter === starter.key)?.pad[i]?.sound;
      if (id !== undefined && kept.has(id)) return { name: nameOf(id)!, id, get: async () => id };
      return { name: preset, get: async () => (await make(starter))?.pad[i]?.sound };
    }));
    const box = el("div", "kit-adding");
    for (const [title, its] of [["Your sounds", yours], ["Presets", came]] as const) {
      if (its.length === 0) continue;
      const head = el("div", "kit-section");
      head.append(el("span", "", title), el("span", "kit-count", `${its.filter((row) => row.id !== undefined && has.has(row.id)).length} of ${its.length}`));
      box.append(head);
      for (const it of its) {
        const row = el("div", "kit-pick");
        const on = it.id !== undefined && hooks.playing(it.id);
        const play = el("button", "kit-hear");
        play.append(icon(on ? "stop" : "play"));
        play.setAttribute("aria-label", `${on ? "Stop" : "Play"} ${it.name}`);
        const label = el("label", "");
        const check = el("input", "");
        check.type = "checkbox";
        check.checked = it.id !== undefined && has.has(it.id);
        label.append(el("span", "", it.name), check);
        /** One at a time: a preset is made once, however often it is asked for. */
        const withId = async (then: (id: string) => void) => {
          if (busy) return void (check.checked = it.id !== undefined && has.has(it.id));
          busy = it.id === undefined;
          try {
            const id = await it.get();
            // Made: the note that it was being made would cover the list.
            if (busy && id !== undefined) toastBox.hidden = true;
            if (id === undefined) check.checked = false;
            else then(id);
          } finally {
            busy = false;
          }
        };
        play.addEventListener("click", () => void withId((id) => hooks.hear(id)));
        check.addEventListener("change", () => {
          const wanted = check.checked;
          void withId((id) => set(id, wanted));
        });
        row.append(play, label);
        box.append(row);
      }
    }
    return box;
  };
  /** The settings drawn again, where they were scrolled to and with the focus they had. */
  const showMenu = (kit: Kit | undefined) => {
    const at = menu.querySelector(".kit-adding")?.scrollTop ?? 0;
    const controls = () => [...menu.querySelectorAll<HTMLElement>("button, input, select")];
    const focused = controls().indexOf(document.activeElement as HTMLElement);
    drawMenu(kit);
    const box = menu.querySelector(".kit-adding");
    if (box !== null) box.scrollTop = at;
    if (focused >= 0) controls()[focused]?.focus({ preventScroll: true });
  };
  const drawMenu = (kit: Kit | undefined) => {
    menu.hidden = !menuOpen;
    menuButton.setAttribute("aria-expanded", String(menuOpen));
    if (!menuOpen) return menu.replaceChildren();
    if (loadedId === SCENE) return menu.replaceChildren(library(new Set(ownSounds()), (id, on) => (on ? joinOwn(id) : leaveOwn(id))));
    if (kit === undefined) {
      const make = el("button", "kit-go", "New kit from what plays");
      make.addEventListener("click", newKit);
      return menu.replaceChildren(make);
    }
    const field = (label: string, control: HTMLElement, after?: string) => {
      const it = el("label", "kit-field");
      it.append(el("em", "", label), control);
      if (after !== undefined) it.append(el("small", "", after));
      return it;
    };
    const name = el("input", "kit-name");
    name.value = kit.name;
    name.addEventListener("change", () => {
      const value = name.value.trim();
      if (value === "" || value === kit.name) name.value = kit.name;
      else edit(kit, (it) => ({ ...it, name: value }));
    });
    const scene = el("select", "kit-scene");
    for (const option of hooks.scenes) scene.append(new Option(option.label, option.name, false, option.name === kit.scene));
    scene.addEventListener("change", () => edit(kit, (it) => ({ ...it, scene: scene.value })));
    const tempo = el("input", "kit-tempo");
    Object.assign(tempo, { type: "number", min: String(TEMPO.min), max: String(TEMPO.max), step: "1", value: String(kit.tempo) });
    tempo.addEventListener("change", () => {
      const bpm = clampTempo(Number(tempo.value));
      tempo.value = String(bpm);
      if (bpm !== kit.tempo) edit(kit, (it) => ({ ...it, tempo: bpm }));
    });
    const parts: HTMLElement[] = [];
    parts.push(field("Name", name), field("Scene", scene), field("Tempo", tempo, "BPM"));
    if (kit.scene !== hooks.scene) {
      const go = el("button", "kit-go", `Go to ${sceneLabel(kit.scene)}`);
      go.addEventListener("click", () => void load(kit));
      parts.push(go);
    }
    // Its sounds, ticked from the library: a sound imported or made while it is loaded joins it on its own.
    parts.push(library(new Set(kit.pad.map((entry) => entry.sound)), (id, on) => edit(kit, (it) => (on ? withSound(it, id) : withoutSound(it, id)))));
    if (kit.starter === undefined) {
      const del = el("button", "kit-delete", "Delete kit");
      del.addEventListener("click", () => {
        kits = kits.filter((it) => it.id !== kit.id);
        void store?.removeKit(kit.id);
        const was = loadedId === kit.id;
        if (was) setLoaded(ownKept === undefined ? undefined : SCENE);
        menuOpen = false;
        show();
        if (was) hooks.changed();
        toast(`${kit.name} deleted; its sounds stay.`, () => {
          kits = [...kits, kit];
          void put(kit);
          if (was) setLoaded(kit.id);
          show();
          hooks.changed();
        });
      });
      const foot = el("div", "kit-foot");
      foot.append(del);
      parts.push(foot);
    }
    menu.replaceChildren(...parts);
  };

  /** The chosen sound's place in the loaded kit: earlier, later, starting with it, or out of it. */
  const tools = el("div", "kit-tools");
  tools.setAttribute("role", "toolbar");
  const tool = (iconName: Parameters<typeof icon>[0] | undefined, text: string, label: string) => {
    const it = el("button", "kit-tool");
    if (iconName !== undefined) it.append(icon(iconName));
    if (text !== "") it.append(el("span", "", text));
    it.setAttribute("aria-label", label);
    it.title = label;
    tools.append(it);
    return it;
  };
  const earlier = tool(undefined, "↑", "Earlier on the pad");
  const later = tool(undefined, "↓", "Later on the pad");
  const starts = tool("play", "Starts", "Starts with the kit");
  const takeOut = tool(undefined, "Take out", "Take out of the kit");
  const toolsLabel = el("span", "kit-tools-label");
  tools.prepend(toolsLabel);
  const move = (by: number) => {
    const sound = picked;
    if (sound === undefined) return;
    if (loadedId === SCENE) editOwn((pad) => movedAmong(pad, here(), sound, by));
    else if (loaded() !== undefined) edit(loaded()!, (it) => moved(it, sound, by));
  };
  earlier.addEventListener("click", () => move(-1));
  later.addEventListener("click", () => move(1));
  starts.addEventListener("click", () => {
    const kit = loaded();
    const entry = kit?.pad.find((it) => it.sound === picked);
    if (kit !== undefined && entry !== undefined) edit(kit, (it) => withStart(it, entry.sound, !entry.starts));
  });
  takeOut.addEventListener("click", () => {
    const kit = loaded();
    if (kit !== undefined && picked !== undefined) edit(kit, (it) => withoutSound(it, picked!));
  });
  const showTools = (kit: Kit | undefined) => {
    starts.hidden = takeOut.hidden = loadedId === SCENE;
    if (loadedId === SCENE) {
      const its = ownSounds();
      const at = picked === undefined ? -1 : its.indexOf(picked);
      tools.hidden = at < 0;
      toolsLabel.textContent = at < 0 ? "" : nameOf(its[at]!) ?? "";
      earlier.disabled = at <= 0;
      later.disabled = at === its.length - 1;
      return;
    }
    const entry = kit?.pad.find((it) => it.sound === picked);
    tools.hidden = kit === undefined || entry === undefined;
    if (kit === undefined || entry === undefined) return;
    const index = kit.pad.indexOf(entry);
    toolsLabel.textContent = nameOf(entry.sound) ?? "";
    earlier.disabled = index === 0;
    later.disabled = index === kit.pad.length - 1;
    starts.setAttribute("aria-pressed", String(entry.starts === true));
  };

  const showBar = (kit: Kit | undefined) => {
    const { yours, starters } = listed(kits);
    const options: HTMLElement[] = [...(hooks.own === undefined ? [] : [new Option("This scene", SCENE)]), new Option("Your sounds", MINE), new Option("Presets", NONE)];
    if (yours.length > 0) {
      const group = el("optgroup", "");
      group.label = "Your kits";
      group.append(...yours.map((it) => new Option(it.name, it.id)));
      options.push(group);
    }
    const group = el("optgroup", "");
    group.label = "Starters";
    group.append(...starters.map((it) => new Option(it.name, "presets" in it ? starterValue(it.key) : it.id)));
    options.push(group, new Option("+ New kit from what plays", NEW));
    select.replaceChildren(...options);
    select.value = loadedId ?? NONE;
    dot.style.background = kit === undefined ? "#5a6080" : colourOf(kit.id);
    // The scene has no settings but its sounds: the button is the library they come from.
    const said = loadedId === SCENE ? "Library" : "";
    if (menuButton.dataset.said !== said) {
      menuButton.dataset.said = said;
      menuButton.replaceChildren(icon(said === "" ? "more" : "project"), ...(said === "" ? [] : [el("span", "label", said)]));
      menuButton.setAttribute("aria-label", said === "" ? "The kit: its name, scene, tempo and sounds" : said);
    }
  };

  // ---- The chip and the picker, in Play ----

  const chip = el("button", "pad-kit");
  chip.addEventListener("click", () => openPicker());
  const picker = el("section", "kit-picker sheet");
  picker.hidden = true;
  picker.setAttribute("aria-label", "Load a kit");
  const pickerHead = el("div", "kit-picker-head");
  const closeButton = el("button", "kit-picker-close", "✕");
  closeButton.setAttribute("aria-label", "Close");
  closeButton.addEventListener("click", () => closePicker());
  pickerHead.append(el("b", "", "Load a kit"), closeButton);
  const warn = el("p", "kit-warn");
  const pickerList = el("div", "kit-picker-list sheet-scroll");
  const grab = el("div", "mix-grab");
  grab.setAttribute("aria-hidden", "true");
  picker.append(grab, pickerHead, warn, pickerList);
  document.body.append(picker);
  const openPicker = () => {
    // The toast would cover the first kits.
    toastBox.hidden = true;
    showPicker();
    picker.hidden = false;
    chip.setAttribute("aria-expanded", "true");
    pickerList.querySelector<HTMLElement>("button")?.focus();
  };
  const closePicker = () => {
    if (picker.hidden) return;
    picker.hidden = true;
    chip.setAttribute("aria-expanded", "false");
    chip.focus();
  };
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !picker.hidden) closePicker();
  });
  const showPicker = () => {
    const loops = hooks.loops();
    warn.hidden = loops === 0;
    warn.textContent = `${plural(loops, "loop")} ${loops === 1 ? "is" : "are"} playing. Loading another kit stops ${loops === 1 ? "it" : "them"}.`;
    const { yours, starters } = listed(kits);
    const card = (entry: Kit | Starter | typeof MINE | typeof SCENE | undefined) => {
      const on = entry === undefined || entry === MINE || entry === SCENE ? loadedId === entry : isLoaded(entry);
      const it = el("button", `kit-card${on ? " on" : ""}`);
      if (entry === undefined || entry === MINE || entry === SCENE) {
        const its = entry === SCENE ? ownSounds() : padOf(entry);
        const meta = el("span", "kit-meta");
        meta.append(el("b", "", entry === SCENE ? "This scene" : entry === MINE ? "Your sounds" : "Presets"), el("small", "", plural(its.length, "sound")));
        it.append(cover(its.map(colourOf)), meta);
      } else face(it, entry);
      if (on) it.append(el("span", "kit-badge", "loaded"));
      else if (entry !== undefined && entry !== MINE && entry !== SCENE && isStarter(entry)) it.append(el("span", "kit-badge star", "starter"));
      it.addEventListener("click", () => {
        closePicker();
        if (!on) void load(entry);
      });
      return it;
    };
    pickerList.replaceChildren(...(hooks.own === undefined ? [] : [card(SCENE)]), card(MINE), ...yours.map(card), ...starters.map(card), card(undefined));
  };

  const show = () => {
    const now = loaded();
    showBar(now);
    showMenu(now);
    showTools(now);
    const dot = el("i", "kit-dot");
    dot.style.background = now === undefined ? "#5a6080" : colourOf(now.id);
    const name = el("span", "pad-kit-name", loadedId === SCENE ? "Scene" : loadedName());
    chip.replaceChildren(dot, name, el("span", "pad-kit-more", "▾"));
    chip.setAttribute("aria-label", `Kit: ${loadedName()}. Load another`);
    if (!picker.hidden) showPicker();
  };

  /** Write the loaded kit's tempo a moment after it stops changing (a drag of the tempo sets it many times). */
  let tempoTimer = 0;

  return {
    bar,
    menu,
    tools,
    chip,
    choose(sound) {
      if (picked === sound) return;
      picked = sound;
      showTools(loaded());
    },
    async ready(opening) {
      store = opening;
      try {
        kits = (await store.kits()).map(checkKit).filter((kit): kit is Kit => kit !== undefined);
      } catch {
        kits = [];
      }
      let kept: string | null = null;
      let over: string | null = null;
      try {
        kept = localStorage.getItem(LOADED);
        over = localStorage.getItem(OVER);
      } catch {
        /* storage refused: no kit */
      }
      loadedId = kept === MINE ? MINE : byId(kept)?.id;
      // Presets with no preset made yet, as before step 205: the person's own, so the pad is not empty.
      if (loadedId === undefined && hooks.sounds().length > 0 && pad().length === 0) setLoaded(MINE);
      // A scene with sounds of its own opens with them, unless something else was loaded over them here.
      if (ownKept !== undefined && over !== hooks.scene) setLoaded(SCENE);
      const arriving = readArriving();
      try {
        sessionStorage.removeItem(ARRIVING);
      } catch {
        /* nothing to clear */
      }
      const kit = loaded();
      if (kit !== undefined) hooks.setTempo(kit.tempo);
      show();
      hooks.changed();
      if (arriving !== undefined && kit !== undefined) {
        const starting = kit.pad.filter((entry) => entry.starts && nameOf(entry.sound) !== undefined).map((entry) => entry.sound);
        if (starting.length > 0) hooks.start(starting);
        if (arriving.loops > 0) toast(`${kit.name} loaded · ${plural(arriving.loops, "loop")} stopped`);
      } else if (loadedId !== SCENE && kept === null && kits.length === 0 && hooks.sounds().length === 0) {
        // A new person: Soft, so the pad is never empty. Only on its own scene: a page asked for another stays on it.
        const soft = STARTERS[0]!;
        if (soft.scene === hooks.scene) await load(soft, true);
      }
    },
    loaded,
    own: () => loadedId === SCENE,
    takeOut(sound) {
      const before = ownPad();
      leaveOwn(sound);
      return () => editOwn((pad) => {
        if (pad.some((entry) => entry.sound === sound)) return pad;
        const at = before.findIndex((entry) => entry.sound === sound);
        return [...pad.slice(0, at), before[at] ?? { sound }, ...pad.slice(at)];
      });
    },
    all: () => kits,
    pad,
    preset: (sound) => presetSounds(kits).has(sound),
    joined(sound) {
      const kit = loaded();
      if (loadedId === SCENE) joinOwn(sound);
      else if (kit !== undefined) edit(kit, (it) => withSound(it, sound));
      else if (loadedId !== MINE) void load(MINE);
    },
    forget(sound) {
      const before: { was: Kit; next: Kit }[] = [];
      for (const kit of kits) {
        // A starter keeps its sounds: loaded again, it makes the one missing.
        if (kit.starter !== undefined) continue;
        const next = withoutSound(kit, sound);
        if (next === kit) continue;
        before.push({ was: kit, next });
        kits = kits.map((it) => (it.id === kit.id ? next : it));
        void put(next);
      }
      show();
      return () => {
        // Each kit as it was, unless it has changed since.
        let back = false;
        for (const { was, next } of before) {
          if (byId(next.id) !== next) continue;
          kits = kits.map((it) => (it.id === was.id ? was : it));
          void put(was);
          back = true;
        }
        if (!back) return;
        show();
        if (before.some(({ was }) => was.id === loadedId)) hooks.changed();
      };
    },
    tempoChanged(bpm) {
      const kit = loaded();
      const tempo = clampTempo(bpm);
      if (kit === undefined || kit.starter !== undefined || kit.tempo === tempo) return;
      const next = { ...kit, tempo };
      kits = kits.map((it) => (it.id === kit.id ? next : it));
      window.clearTimeout(tempoTimer);
      tempoTimer = window.setTimeout(() => void put(byId(next.id) ?? next), 300);
      if (menuOpen) {
        const field = menu.querySelector<HTMLInputElement>(".kit-tempo");
        if (field !== null && document.activeElement !== field) field.value = String(tempo);
      }
    },
    async sceneChosen(name) {
      try {
        localStorage.removeItem(OVER);
      } catch {
        /* storage refused: nothing was kept */
      }
      // It opens with its own sounds, not this kit.
      if (hooks.hasOwn(name)) return;
      const kit = loaded();
      if (kit === undefined || kit.starter !== undefined || kit.scene === name) return;
      const next = { ...kit, scene: name };
      kits = kits.map((it) => (it.id === kit.id ? next : it));
      await put(next);
    },
    show,
  };
}
